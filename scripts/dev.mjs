import { spawn } from 'node:child_process';

const server = spawn(process.execPath, ['--watch', 'server.mjs'], {
  env: { ...process.env, PORT: '8787', HOST: '127.0.0.1' },
  stdio: 'inherit',
});
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', ...process.argv.slice(2)], {
  stdio: 'inherit',
});

function shutdown(code) {
  server.kill();
  vite.kill();
  process.exitCode = code;
}

server.on('exit', (code) => shutdown(code ?? 0));
vite.on('exit', (code) => shutdown(code ?? 0));
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
