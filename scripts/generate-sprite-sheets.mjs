#!/usr/bin/env node
/**
 * Generates enemy and boss sprite sheets into public/assets/sprites/<id>_sheet.png
 * using headless Chrome's native Skia Canvas 2D renderer (zero external npm dependencies).
 *
 * Usage:
 *   node scripts/generate-sprite-sheets.mjs [--enemies-only] [--preview-dir /tmp/dungeon-arcade-anim]
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'sprites');
const RENDERER_JS_PATH = path.join(__dirname, 'sprite-rig-renderer.js');

const previewDirArgIdx = process.argv.indexOf('--preview-dir');
const PREVIEW_DIR =
  previewDirArgIdx >= 0 && process.argv[previewDirArgIdx + 1]
    ? path.resolve(process.argv[previewDirArgIdx + 1])
    : '/tmp/dungeon-arcade-anim';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

function findChrome() {
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Could not find Chrome/Chromium binary. Set CHROME_PATH env var.');
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function dataUrlToBuffer(dataUrl) {
  const idx = dataUrl.indexOf(',');
  if (idx < 0) throw new Error('Invalid PNG data URL');
  return Buffer.from(dataUrl.slice(idx + 1), 'base64');
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', () => resolve());
      this.ws.addEventListener('error', (err) => reject(err));
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

async function main() {
  const chromeBin = findChrome();
  const rendererJs = fs.readFileSync(RENDERER_JS_PATH, 'utf8');
  const html = `<!doctype html><html><head><meta charset="utf-8"></head><body><script>${rendererJs}</script></body></html>`;

  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const pageUrl = `http://127.0.0.1:${addr.port}/`;

  const debugPort = 9300 + Math.floor(Math.random() * 400);
  const userDataDir = `/tmp/dungeon-arcade-spritegen-${debugPort}`;
  fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5 });

  const chrome = spawn(
    chromeBin,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu-sandbox',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      pageUrl,
    ],
    { stdio: 'ignore' }
  );

  let cdp = null;
  try {
    let target = null;
    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
        if (res.ok) {
          const list = await res.json();
          target = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
          if (target) break;
        }
      } catch {
        // wait
      }
      await sleep(150);
    }
    if (!target) throw new Error('Headless Chrome page target did not appear');

    cdp = new CdpClient(target.webSocketDebuggerUrl);
    await cdp.send('Runtime.enable');

    // Wait until renderer script has loaded
    for (let i = 0; i < 30; i++) {
      const check = await cdp.send('Runtime.evaluate', {
        expression: 'typeof window.__generateAllSpriteSheets === "function"',
        returnByValue: true,
      });
      if (check.result?.value === true) break;
      await sleep(100);
    }

    const evalRes = await cdp.send('Runtime.evaluate', {
      expression: `JSON.stringify(window.__generateAllSpriteSheets(true, ${process.argv.includes('--enemies-only')}))`,
      returnByValue: true,
    });
    if (evalRes.exceptionDetails) {
      throw new Error(`Renderer exception: ${JSON.stringify(evalRes.exceptionDetails)}`);
    }

    const payload = JSON.parse(evalRes.result.value);
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.mkdirSync(PREVIEW_DIR, { recursive: true });

    // The original rig still offers hero poses in its preview. Only scripts/heroes/pack.mjs
    // exports playable heroes, using the registered illustrations for each class.
    const sheets = payload.sheets.filter(s => s.kind !== 'hero');
    for (const s of sheets) {
      const outPath = path.join(OUT_DIR, `${s.id}_sheet.png`);
      const buf = dataUrlToBuffer(s.dataUrl);
      fs.writeFileSync(outPath, buf);
      console.log(
        `[spritegen] Wrote ${path.relative(ROOT, outPath)} (${s.frameW}x${s.frameH} x ${s.frameCount} frames = ${
          s.frameW * s.columns
        }x${s.frameH * Math.ceil(s.frameCount / s.columns)}, ${(buf.length / 1024).toFixed(1)} KB)`
      );
    }

    if (payload.previewDataUrl) {
      const previewPath = path.join(PREVIEW_DIR, 'spritesheet_preview.png');
      fs.writeFileSync(previewPath, dataUrlToBuffer(payload.previewDataUrl));
      console.log(`[spritegen] Wrote contact sheet preview -> ${previewPath}`);
    }

    console.log(`[spritegen] Done! Generated ${sheets.length} sprite sheets.`);
  } finally {
    if (cdp) cdp.close();
    if (chrome.exitCode === null && chrome.signalCode === null) {
      const stopped = new Promise(resolve => chrome.once('exit', resolve));
      chrome.kill('SIGKILL');
      await stopped;
    }
    server.close();
    fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5 });
  }
}

main().catch((err) => {
  console.error('[spritegen] FAILED:', err);
  process.exit(1);
});
