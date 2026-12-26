import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { request as httpsRequest } from 'node:https';
import type { IncomingMessage } from 'node:http';
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { Transform } from 'node:stream';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isIP } from 'node:net';
import { pipeline } from 'node:stream/promises';
import type { Pool } from 'pg';

const SAMPLE_RATE = 8_000;
const PEAK_COUNT = 1_600;
const MAX_AUDIO_BYTES = 128 * 1024 * 1024;
const MAX_DURATION_SECONDS = 2 * 60 * 60;
const DOWNLOAD_TIMEOUT_MS = 120_000;

type EpisodeAudioJob = { episodeId: string; audioUrl: string; durationSeconds: number | null };

function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b, c] = address.split('.').map(Number);
    return !(a! === 0 || a! === 10 || a! === 127 || a! >= 224 ||
      (a === 100 && b! >= 64 && b! <= 127) ||
      (a === 169 && b === 254) || (a === 172 && b! >= 16 && b! <= 31) ||
      (a === 192 && (b === 168 || b === 0 || (b === 0 && c === 2) || (b === 88 && c === 99))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113) || a === 255);
  }
  if (isIP(address) === 6) {
    const normalized = address.toLowerCase();
    return normalized !== '::1' && normalized !== '::' && !normalized.startsWith('fc') &&
      !normalized.startsWith('fd') && !normalized.startsWith('fe80:') &&
      !normalized.startsWith('ff') && !normalized.startsWith('::ffff:') &&
      !normalized.startsWith('2001:db8:') && !normalized.startsWith('2002:') &&
      !normalized.startsWith('2001:0000:');
  }
  return false;
}

async function resolvePublicHost(hostname: string): Promise<{ address: string; family: number }> {
  const addresses = isIP(hostname)
    ? [{ address: hostname, family: isIP(hostname) }]
    : await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((item) => !isPublicAddress(item.address))) {
    throw new Error('Waveform source resolves to a non-public address');
  }
  const selected = addresses[0];
  if (!selected) throw new Error('Waveform source host could not be resolved');
  return { address: selected.address, family: selected.family };
}

async function requestPinned(url: URL): Promise<IncomingMessage> {
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const resolved = await resolvePublicHost(hostname);
  return new Promise((resolve, reject) => {
    const request = httpsRequest({
      protocol: 'https:', hostname, port: url.port || 443,
      path: `${url.pathname}${url.search}`, method: 'GET',
      headers: { 'user-agent': 'Castaminofen-Waveform/1.0', accept: 'audio/*,application/octet-stream;q=0.9,*/*;q=0.1' },
      ...(isIP(hostname) ? {} : { servername: hostname }),
      lookup: (_hostname, _options, callback) => callback(null, resolved.address, resolved.family)
    }, (response) => resolve(response));
    request.setTimeout(DOWNLOAD_TIMEOUT_MS, () => request.destroy(new Error('Audio download timed out')));
    request.once('error', reject);
    request.end();
  });
}

async function downloadAudio(initialUrl: string, destination: string): Promise<void> {
  let current = initialUrl;
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    const url = new URL(current);
    if (url.protocol !== 'https:' || url.username || url.password || !url.hostname ||
      url.hostname === 'localhost' || url.hostname.endsWith('.localhost') || url.hostname.endsWith('.local')) {
      throw new Error('Waveform source must be a credential-free HTTPS URL on a public host');
    }
    const response = await requestPinned(url);
    const status = response.statusCode ?? 0;
    if ([301, 302, 303, 307, 308].includes(status)) {
      const location = response.headers.location;
      response.resume();
      if (!location || redirects === 3) throw new Error('Too many or invalid audio redirects');
      current = new URL(location, url).toString();
      continue;
    }
    if (status < 200 || status >= 300) {
      response.resume();
      throw new Error(`Audio download failed with HTTP ${status}`);
    }
    const length = Number(response.headers['content-length'] ?? 0);
    if (length > MAX_AUDIO_BYTES) {
      response.destroy();
      throw new Error('Audio file exceeds the 128 MB waveform processing limit');
    }
    let received = 0;
    const limiter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        received += chunk.length;
        if (received > MAX_AUDIO_BYTES) {
          callback(new Error('Audio file exceeds the 128 MB waveform processing limit'));
          return;
        }
        callback(null, chunk);
      }
    });
    await pipeline(response, limiter, createWriteStream(destination));
    return;
  }
}

function runCommand(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => { stderr = `${stderr}${chunk}`.slice(-8_000); });
    child.once('error', reject);
    child.once('close', (code) => code === 0 ? resolve(stdout.trim()) : reject(new Error(`${command} exited ${code}: ${stderr.slice(-2_000)}`)));
  });
}

export async function assertWaveformTools(): Promise<void> {
  await runCommand('ffmpeg', ['-version']);
  await runCommand('ffprobe', ['-version']);
}

export async function extractWaveformPeaks(filePath: string, knownDuration: number | null): Promise<number[]> {
  const probeOutput = await runCommand('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath]);
  const probed = Number(probeOutput);
  const duration = Number.isFinite(probed) && probed > 0 ? probed : knownDuration;
  if (!duration || !Number.isFinite(duration) || duration <= 0 || duration > MAX_DURATION_SECONDS) throw new Error('Audio duration is missing or exceeds the 2-hour waveform limit');
  const expectedSamples = Math.max(1, Math.ceil(duration * SAMPLE_RATE));
  const peaks = new Float64Array(PEAK_COUNT);
  let samplesSeen = 0;
  await new Promise<void>((resolve, reject) => {
    const child = spawn('ffmpeg', ['-nostdin', '-v', 'error', '-i', filePath, '-vn', '-ac', '1', '-ar', String(SAMPLE_RATE), '-f', 's16le', 'pipe:1'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    let carry: Buffer = Buffer.alloc(0);
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => { stderr = `${stderr}${chunk}`.slice(-8_000); });
    child.stdout.on('data', (chunk: Buffer) => {
      const data = carry.length ? Buffer.concat([carry, chunk]) : chunk;
      const usableLength = data.length - (data.length % 2);
      for (let offset = 0; offset < usableLength; offset += 2) {
        const amplitude = Math.abs(data.readInt16LE(offset)) / 32768;
        const index = Math.min(PEAK_COUNT - 1, Math.floor((samplesSeen / expectedSamples) * PEAK_COUNT));
        if (amplitude > peaks[index]!) peaks[index] = amplitude;
        samplesSeen += 1;
      }
      carry = usableLength < data.length ? data.subarray(usableLength) : Buffer.alloc(0);
    });
    child.once('error', reject);
    child.once('close', (code) => {
      if (code !== 0) return reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-2_000)}`));
      if (samplesSeen < SAMPLE_RATE) return reject(new Error('Audio stream contains insufficient decodable samples'));
      resolve();
    });
  });
  const normalized = Array.from(peaks, (value) => Math.round(Math.min(1, value) * 1000) / 1000);
  if (Math.max(...normalized) === 0) throw new Error('Decoded audio is silent');
  return normalized;
}

export async function processEpisodeWaveform(pool: Pool, job: EpisodeAudioJob): Promise<{ episodeId: string; peaks: number; durationSeconds: number; skipped?: 'stale-source' }> {
  const current = await pool.query<{ audioUrl: string | null; durationSeconds: number | null }>(
    'SELECT "audioUrl", "durationSeconds" FROM "episodes" WHERE "id" = $1 AND "status" = \'PUBLISHED\'', [job.episodeId]
  );
  const episode = current.rows[0];
  // A queued job may outlive an RSS refresh that replaces the episode audio URL.
  // Treat that job as obsolete instead of retrying it; the periodic scanner will enqueue
  // a fresh job using the current audio URL.
  if (!episode?.audioUrl || episode.audioUrl !== job.audioUrl) {
    return { episodeId: job.episodeId, peaks: 0, durationSeconds: 0, skipped: 'stale-source' };
  }
  const directory = await mkdtemp(join(tmpdir(), 'castaminofen-waveform-'));
  const filePath = join(directory, 'source-audio');
  try {
    await downloadAudio(job.audioUrl, filePath);
    const file = await stat(filePath);
    if (file.size <= 0 || file.size > MAX_AUDIO_BYTES) throw new Error('Downloaded audio file size is invalid');
    const peaks = await extractWaveformPeaks(filePath, episode.durationSeconds ?? job.durationSeconds);
    const saved = await pool.query(
      `UPDATE "episodes" SET "waveformPeaks" = $2::jsonb, "waveformAudioUrl" = $3, "waveformGeneratedAt" = NOW()
       WHERE "id" = $1 AND "audioUrl" = $3`, [job.episodeId, JSON.stringify(peaks), job.audioUrl]
    );
    if (!saved.rowCount) {
      return { episodeId: job.episodeId, peaks: 0, durationSeconds: 0, skipped: 'stale-source' };
    }
    const durationSeconds = episode.durationSeconds ?? job.durationSeconds ?? 0;
    return { episodeId: job.episodeId, peaks: peaks.length, durationSeconds };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export function waveformJobId(episodeId: string, audioUrl: string): string {
  return `wave-${episodeId}-${createHash('sha256').update(audioUrl).digest('hex').slice(0, 16)}`;
}
