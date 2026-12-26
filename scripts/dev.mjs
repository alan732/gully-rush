import { spawn } from 'node:child_process';

function start(name, cmd, args) {
  const proc = spawn(cmd, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: process.env,
  });
  proc.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return proc;
}

console.log('Starting GULLY RUSH server (2567) and client (5173)...');
const server = start('server', 'npm', ['--workspace=@gully-rush/server', 'run', 'dev']);
const client = start('client', 'npm', ['--workspace=@gully-rush/client', 'run', 'dev']);

const shutdown = () => {
  server.kill();
  client.kill();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
