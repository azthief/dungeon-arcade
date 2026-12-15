#!/usr/bin/env node
// node scripts/opening/nave.mjs [frame numbers ...]
// A private loopback page renders exact times, independent of screen refresh.
// Requires Chrome and the Three.js dependency already used by the game.
import fs from 'node:fs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = root + '.cache/opening/nave/';
const chrome = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && fs.existsSync(p));
if (!chrome) throw Error('Chrome is required. Set CHROME_PATH.');
const args = process.argv.slice(2);
const frames = args.length ? args.map(Number) : Array.from({ length: 72 }, (_, i) => i);
if (frames.some((n) => !Number.isInteger(n) || n < 0 || n >= 72))
  throw Error('Pass integer frame indices from 0 to 71.');
fs.mkdirSync(out, { recursive: true });
const profile = fs.mkdtempSync(out + '.profile-');
const js = new Map();
for (const file of ['three.module.js', 'three.core.js']) js.set('/' + file, root + 'node_modules/three/build/' + file);
for (const file of ['nave-shot.js', 'nave-art.js']) js.set('/' + file, root + 'scripts/opening/' + file);
const html = `<!doctype html><html><body><script type="module">
const send = (path,body)=>fetch(path,{method:'POST',body});
try {
  const { draw } = await import('./nave-shot.js');
  await send('/log',window.driver);
  for (const n of ${JSON.stringify(frames)}) {
    const canvas = draw(n);
    const file = await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.985));
    if (!file) throw Error('Could not encode frame '+n);
    if (!(await send('/'+n,file)).ok) throw Error('Could not store frame '+n);
  }
} catch (e) { await send('/error', String(e)+'\\n'+e.stack); }
</script></body></html>`;
const done = Promise.withResolvers();
let count = 0,
  started = Date.now();
const server = createServer(async (req, res) => {
  if (req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(html);
    return;
  }
  if (js.has(req.url)) {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    res.end(fs.readFileSync(js.get(req.url)));
    return;
  }
  if (req.method !== 'POST') {
    res.writeHead(404);
    res.end();
    return;
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const bytes = Buffer.concat(chunks);
  if (req.url === '/log') {
    console.log(bytes.toString());
    res.end();
    return;
  }
  if (req.url === '/error') {
    res.end();
    done.reject(Error(bytes.toString()));
    return;
  }
  if (req.url !== '/' + frames[count] || bytes[0] !== 255 || bytes[1] !== 216) {
    res.writeHead(400);
    res.end();
    return;
  }
  const name = String(frames[count]).padStart(3, '0') + '.jpg';
  fs.writeFileSync(out + name, bytes);
  console.log(name, Math.round(bytes.length / 1024) + ' KiB', ((Date.now() - started) / 1000).toFixed(2) + 's');
  res.end();
  if (++count === frames.length) done.resolve();
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const child = spawn(
  chrome,
  [
    '--headless=new',
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--no-first-run',
    '--no-default-browser-check',
    '--user-data-dir=' + profile,
    'http://127.0.0.1:' + server.address().port + '/',
  ],
  { stdio: 'ignore' }
);
child.on('exit', (code) => done.reject(Error('Browser stopped with code ' + code)));
const timeout = setTimeout(() => done.reject(Error('Render timed out')), 600000);
try {
  await done.promise;
} finally {
  clearTimeout(timeout);
  if (child.exitCode === null && !child.signalCode) {
    child.kill('SIGTERM');
    await once(child, 'exit');
  }
  server.close();
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 8 });
}
