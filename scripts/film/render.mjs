import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '../..');
export async function renderFilm({ ending, frames: list }) {
  const scene = ending ? 'ending' : 'opening';
  const base = path.join(root, 'scripts', scene);
  const length = (ending ? 24 : 32) * 24;
  const output = path.join(root, '.cache', scene, ending || '', 'frames');
  await mkdir(output, { recursive: true });
  const executable = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].find((p) => p && existsSync(p));
  if (!executable) throw Error('Set CHROME_PATH to a Chrome or Chromium executable');

  const frames = list.length ? list : Array.from({ length }, (_, i) => i);
  if (frames.some((f) => !Number.isInteger(f) || f < 0 || f >= length))
    throw Error('Frame index must be 0..' + (length - 1));
  const html = `<!doctype html><meta charset="utf-8"><script type="module">
try {
  const { init, render } = await import('/${scene}/${scene}.js');
  await init(${JSON.stringify(ending)});
  for (const frame of ${JSON.stringify(frames)}) {
    const canvas = await render(frame);
    const body = await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.984));
    if (!body) throw Error('Cannot encode frame ' + frame);
    if (!(await fetch('/frame/'+frame,{method:'POST',body})).ok) throw Error('Cannot save frame '+frame);
  }
} catch(e) { await fetch('/error',{method:'POST',body:e.stack||String(e)}); }
</script>`;
  let count = 0;
  const { promise: complete, resolve, reject } = Promise.withResolvers();
  const server = createServer(async (req, res) => {
    const url = req.url;
    try {
      if (url === '/') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
      if (req.method === 'POST' && (url === '/error' || /^\/frame\/\d+$/.test(url))) {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        if (url === '/error') throw Error(Buffer.concat(chunks).toString());
        const frame = Number(url.split('/').at(-1));
        if (frame !== frames[count]) throw Error('Frame sequence error');
        await writeFile(path.join(output, String(frame).padStart(4, '0') + '.jpg'), Buffer.concat(chunks));
        res.end();
        count++;
        if (count % 48 === 0 || count === frames.length) console.log('Rendered', count, '/', frames.length);
        if (count === frames.length) resolve();
        return;
      }
      if (url === '/' + scene + '/' + scene + '.js' || url === '/film/canvas.js' || url === '/ending/stories.js') {
        const script = await readFile(path.join(root, 'scripts', url));
        return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(script);
      }
      const src = /^\/art\/[a-z]+\.webp$/.test(url)
        ? path.join(base, url)
        : url === '/opening/art/castle.webp'
          ? path.join(root, 'scripts', url)
          : /^\/portraits\/[a-z]+\.png$/.test(url) || url === '/backgrounds/stillcut_ashvael_demon.png' || url === '/procession/mage.webp'
            ? path.join(root, 'public/assets', url)
            : /^\/nave\/\d{3}\.jpg$/.test(url)
              ? path.join(root, '.cache/opening', url)
              : null;
      if (!src) return res.writeHead(404).end();
      const file = await readFile(src);
      res.writeHead(200, { 'Content-Type': 'image/' + path.extname(src).slice(1) }).end(file);
    } catch (e) {
      res.writeHead(500).end();
      reject(e);
    }
  });
  const profile = await mkdtemp(path.join(os.tmpdir(), 'eclipse-render-'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const chrome = spawn(
    executable,
    [
      '--headless=new',
      '--no-first-run',
      '--disable-extensions',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-gpu',
      '--user-data-dir=' + profile,
      'http://127.0.0.1:' + server.address().port + '/',
    ],
    { stdio: 'ignore' }
  );
  chrome.on('error', reject);
  chrome.on('exit', () => reject(Error('Renderer closed early')));
  const timeout = setTimeout(() => reject(Error('Render timed out at ' + count)), 600000);
  try {
    await complete;
  } finally {
    clearTimeout(timeout);
    server.close();
    if (chrome.exitCode === null && chrome.signalCode === null) {
      const stopped = once(chrome, 'exit');
      if (chrome.kill()) await stopped;
    }
    await rm(profile, { recursive: true, force: true, maxRetries: 4 });
  }
}
