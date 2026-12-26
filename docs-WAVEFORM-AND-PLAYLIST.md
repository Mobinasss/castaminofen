# Waveform and Playlist Discovery — Operations

## Waveform worker prerequisites

The `@castaminofen/worker` process now consumes the BullMQ queue `audio-waveform`. The host/container running the worker must provide:

- `ffmpeg` (PCM decoding)
- `ffprobe` (duration probing when the catalog has no duration)
- PostgreSQL connectivity through `DATABASE_URL`
- Redis connectivity through `REDIS_URL`
- Outbound HTTPS access to public podcast audio hosts

For Debian/Ubuntu worker images:

```bash
apt-get update && apt-get install -y --no-install-recommends ffmpeg
```

For Alpine worker images:

```bash
apk add --no-cache ffmpeg
```

Apply the new migration before deploying the API/worker code:

```bash
pnpm --filter @castaminofen/api db:migrate
```

The worker automatically scans published episodes in batches of 250. Each generated waveform contains 1,600 normalized peak buckets. Source URL changes invalidate the old waveform automatically. A failed source is not retried by the scanner for 24 hours after BullMQ exhausts its attempts; a changed source is eligible immediately.

## Processing limits and behavior

- HTTPS only; credentials in URLs are rejected.
- Private/local destination addresses are rejected; redirects are revalidated and limited to three hops.
- Maximum download size: 128 MiB.
- Maximum duration: two hours.
- Decode format: mono, 8 kHz, signed 16-bit PCM.
- Per-worker concurrency: two waveform jobs; queue limiter: four jobs per minute.
- Temporary source files are removed after each processing attempt.

The player polls while a waveform is pending. If a source cannot be processed, it retains the normal progress timeline rather than fabricating amplitude data.

## Playlist discovery

The playlist editor searches the public episode catalog with a 280 ms debounce. Results can be previewed through the shared Global Player or added directly. Duplicate items are disabled in the result list; the API remains authoritative and still rejects duplicate playlist entries.
