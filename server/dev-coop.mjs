#!/usr/bin/env node
/**
 * Starts the local WebSocket co-op relay server and Vite dev server together.
 * Both child processes terminate cleanly on SIGINT/SIGTERM.
 */
import { spawn } from 'node:child_process';

const relay = spawn(process.execPath, ['server/relay.mjs'], {
  stdio: 'inherit',
  env: { ...process.env },
});

const vite = spawn('npx', ['vite'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env },
});

let exiting = false;
function cleanup(code = 0) {
  if (exiting) return;
  exiting = true;
  if (!relay.killed) relay.kill('SIGTERM');
  if (!vite.killed) vite.kill('SIGTERM');
  setTimeout(() => process.exit(code), 200).unref();
}

relay.on('exit', (code) => cleanup(code ?? 0));
vite.on('exit', (code) => cleanup(code ?? 0));
process.on('SIGINT', () => cleanup(0));
process.on('SIGTERM', () => cleanup(0));
