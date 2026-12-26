import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

let apiProcess = null;
let shuttingDown = false;

function stopApi() {
  if (apiProcess && apiProcess.exitCode === null && !apiProcess.killed) {
    apiProcess.kill('SIGTERM');
  }
  apiProcess = null;
}

function startApi() {
  if (shuttingDown || apiProcess) return;
  const child = spawn(process.execPath, ['dist/main.js'], {
    stdio: 'inherit',
    env: process.env
  });
  apiProcess = child;
  child.once('exit', () => {
    if (apiProcess === child) apiProcess = null;
  });
}

const compilerCommand = process.platform === 'win32' ? 'tsc.cmd' : 'tsc';
const compiler = spawn(
  compilerCommand,
  ['-p', 'tsconfig.json', '--watch', '--preserveWatchOutput'],
  {
    stdio: ['inherit', 'pipe', 'inherit'],
    shell: process.platform === 'win32',
    env: process.env
  }
);

compiler.once('error', (error) => {
  process.stderr.write(`[api] Could not start TypeScript compiler: ${error.message}\\n`);
  process.exitCode = 1;
});

const output = createInterface({ input: compiler.stdout });
output.on('line', (line) => {
  process.stdout.write(`[api:tsc] ${line}\n`);

  if (/Starting compilation in watch mode|Starting incremental compilation/.test(line)) {
    stopApi();
  }

  const result = line.match(/Found (\d+) errors?\./);
  if (!result) return;

  if (Number(result[1]) === 0) {
    startApi();
  } else {
    stopApi();
    process.stderr.write('[api] Server is stopped because TypeScript compilation failed.\n');
  }
});

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  stopApi();
  compiler.kill('SIGTERM');
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
compiler.once('exit', (code) => {
  shuttingDown = true;
  stopApi();
  process.exitCode = code ?? 1;
});
