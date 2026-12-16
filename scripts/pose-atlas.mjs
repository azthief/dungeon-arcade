/** Register unmodified, transparent pose drawings into one fixed-grid Phaser atlas. */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Runs in a fresh offline Chromium document. Source and output coordinates use pixels.
// Only the preview uses in-game coordinates, at 50% of the atlas resolution.
function pack(config, images, previewOnly) {
  const { width: W, height: H, feet, columns, count, previewColumns = columns } = config.grid;
  function canvas(width, height) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }
  const atlas = canvas(W * columns, H * Math.ceil(count / columns));
  const preview = canvas((W / 2) * previewColumns, (H / 2) * Math.ceil(count / previewColumns));
  const dst = atlas.getContext('2d');
  dst.imageSmoothingQuality = 'high';
  const view = preview.getContext('2d');
  view.font = 'bold 12px monospace';
  const sources = new Map();
  const report = { width: W, height: H, columns, anchor: [W / 2, feet], frames: {}, missing: [] };
  const round = (n) => Math.round(n * 1000) / 1000;

  // Seek the quietest gutter near each expected seam. Cost includes the adjacent
  // two pixels to avoid splitting a thin edge. Find columns for each row separately.
  function gutters(weights, n) {
    const step = weights.length / n;
    const edges = [0];
    for (let i = 1; i < n; i++) {
      const center = step * i;
      let best = Infinity,
        at;
      for (let j = Math.ceil(center - step * 0.26); j <= center + step * 0.26; j++) {
        let cost = Math.abs(j - center) / step;
        for (let k = -2; k <= 2; k++) cost += weights[j + k] * (3 - Math.abs(k));
        if (cost < best) {
          best = cost;
          at = j;
        }
      }
      edges.push(at);
    }
    return [...edges, weights.length];
  }

  for (const [page, sheet] of config.sheets.entries()) {
    const image = images[page];
    if (!image) continue;
    const { file, cols, rows, frames } = sheet;
    const w = image.naturalWidth,
      h = image.naturalHeight;
    if (!w || !h) throw Error('Invalid image: ' + file);
    if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1 || frames.length > cols * rows)
      throw Error(file + ': invalid grid or frame count');
    const src = canvas(w, h).getContext('2d');
    src.drawImage(image, 0, 0);
    const rgba = src.getImageData(0, 0, w, h).data;
    const alpha = (x, y) => rgba[4 * (x + w * y) + 3];
    function projectRows(x0, x1) {
      const weights = new Uint32Array(h);
      for (let y = 0; y < h; y++) {
        for (let x = x0; x < x1; x++) if (alpha(x, y) >= 8) weights[y]++;
      }
      return weights;
    }
    const rowWeights = projectRows(0, w);
    if (rowWeights.every((n) => n === w)) throw Error(file + ': expected transparent background');
    const ys = gutters(rowWeights, rows);
    const items = [];
    for (let row = 0; row < rows; row++) {
      const colWeights = new Uint32Array(w);
      for (let y = ys[row]; y < ys[row + 1]; y++) {
        for (let x = 0; x < w; x++) if (alpha(x, y) >= 8) colWeights[x]++;
      }
      const xs = gutters(colWeights, cols);
      for (let col = 0; col < cols; col++) {
        const id = frames[col + row * cols];
        if (id == null || id === -1) continue;
        if (!Number.isInteger(id) || id < 0 || id >= count || sources.has(id))
          throw Error(file + ': duplicate or invalid frame ' + id);
        // A high staff and a low cape in adjacent columns may overlap vertically.
        // Refine the horizontal seams using only this cell's column.
        const seams = gutters(projectRows(xs[col], xs[col + 1]), rows);
        const crop = config.poses?.[id]?.crop ?? [
          xs[col],
          seams[row],
          xs[col + 1] - xs[col],
          seams[row + 1] - seams[row],
        ];
        const [cx, cy, cw, ch] = crop;
        if (!crop.every(Number.isInteger) || cx < 0 || cy < 0 || cx + cw > w || cy + ch > h)
          throw Error(file + ': crop outside image at frame ' + id);
        // A neighboring blade may reach into this cell without touching its
        // silhouette. Use the same compound crop for measurements and packing.
        const exclude = config.poses?.[id]?.exclude ?? [];
        for (const r of exclude) {
          if (r.length !== 4 || !r.every(Number.isInteger) || r[2] <= 0 || r[3] <= 0)
            throw Error(file + ': invalid exclusion at frame ' + id);
        }
        const included = (x, y) => !exclude.some(([a, b, u, v]) => x >= a && x < a + u && y >= b && y < b + v);
        let left = w,
          top = h,
          right = 0,
          bottom = 0,
          sole = 0;
        for (let y = cy; y < cy + ch; y++) {
          let solid = 0;
          for (let x = cx; x < cx + cw; x++) {
            const a = alpha(x, y);
            if (a < 8 || !included(x, y)) continue;
            if (a > 112) solid++;
            left = Math.min(left, x);
            right = Math.max(right, x + 1);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y + 1);
          }
          if (solid >= 3) sole = y + 1;
        }
        if (!sole) throw Error(file + ': empty crop for frame ' + id);
        // The median of opaque upper torso pixels tracks the body across steps.
        const mass = new Uint32Array(w);
        let total = 0;
        for (let y = Math.floor(top + (sole - top) * 0.18); y < top + (sole - top) * 0.54; y++) {
          for (let x = left; x < right; x++)
            if (alpha(x, y) > 128 && included(x, y)) {
              mass[x]++;
              total++;
            }
        }
        let axis = left;
        let massLeft = mass[axis];
        while (axis < right && massLeft < total / 2) massLeft += mass[++axis];
        const edges = left === cx || top === cy || right === cx + cw || bottom === cy + ch;
        left = Math.max(cx, left - 2);
        top = Math.max(cy, top - 2);
        right = Math.min(cx + cw, right + 2);
        bottom = Math.min(cy + ch, bottom + 2);
        const bounds = [left, top, right - left, bottom - top];
        const item = { image, id, sheet, crop, bounds, axis, sole, edges, exclude };
        items.push(item);
        sources.set(id, item);
      }
    }
    // Lock one scale per source sheet, even when a figure ducks or falls.
    const upright = items.filter((f) => f.id < 14 || f.id === 22);
    const heights = (upright.length ? upright : items).map((f) => f.sole - f.bounds[1] - 2).sort((a, b) => a - b);
    for (const item of items) item.body = sheet.body ?? heights[Math.floor(heights.length / 2)];
  }

  for (let id = 0; id < count; id++) {
    const vx = ((id % previewColumns) * W) / 2,
      vy = (Math.floor(id / previewColumns) * H) / 2;
    view.fillStyle = '#202739';
    view.fillRect(vx + 1, vy + 1, W / 2 - 2, H / 2 - 2);
    view.fillStyle = '#405266';
    view.fillRect(vx + W / 4, vy + 1, 1, H / 2 - 2);
    view.fillRect(vx + 1, vy + feet / 2, W / 2 - 2, 1);
    const source = config.copies?.[id] ?? id;
    const item = sources.get(source);
    if (!item) {
      report.missing.push(id);
      view.fillStyle = '#7d8b9a';
      view.fillText('' + id, vx + 5, vy + 15);
      continue;
    }
    const { image, sheet, crop, bounds, axis, sole } = item;
    const pose = { ...config.poses?.[source], ...config.poses?.[id] };
    const x = pose.x ?? axis,
      y = pose.y ?? sole;
    const body = pose.body ?? item.body;
    const dx = pose.dx ?? 0,
      dy = pose.dy ?? 0;
    const flip = pose.flip ?? sheet.flip ?? false;
    const scale = ((2 * (config.height ?? 112)) / body) * (sheet.scale ?? 1) * (pose.scale ?? 1);
    const [left, top, width, height] = bounds;
    const tx = W / 2 + dx * 2,
      ty = feet + dy * 2;
    const l = flip ? left + width - x : x - left;
    const available = (space, extent) => (extent > 0 ? (space - 3) / extent : Infinity);
    const s = Math.min(
      scale,
      available(tx, l),
      available(W - tx, width - l),
      available(ty, y - top),
      available(H - ty, height - y + top)
    );
    if (!(s > 0) || !Number.isFinite(s)) throw Error('Invalid registration for frame ' + id);
    const u = tx - l * s,
      v = ty - (y - top) * s;
    const ax = (id % columns) * W,
      ay = Math.floor(id / columns) * H;
    dst.save();
    dst.translate(ax + u + (flip ? width * s : 0), ay + v);
    if (flip) dst.scale(-1, 1);
    for (const [a, b, w, h] of item.exclude) {
      dst.beginPath();
      dst.rect(-3, -3, width * s + 6, height * s + 6);
      dst.rect((a - left) * s, (b - top) * s, w * s, h * s);
      dst.clip('evenodd');
    }
    dst.drawImage(image, ...bounds, 0, 0, width * s, height * s);
    dst.restore();
    const warnings = [];
    if (item.edges) warnings.push('edge');
    if (s < scale * 0.999) warnings.push('fit ' + Math.round((100 * s) / scale) + '%');
    report.frames[id] = {
      file: sheet.file,
      source,
      crop,
      exclude: item.exclude,
      bounds,
      x,
      y,
      body,
      dx,
      dy,
      flip,
      scale: round(s / 2),
      drawn: [u / 2, v / 2, (width * s) / 2, (height * s) / 2].map(round),
      warnings,
    };
    view.drawImage(atlas, ax, ay, W, H, vx, vy, W / 2, H / 2);
    view.fillStyle = warnings.length ? '#ffb268' : '#9ad7ee';
    view.fillText(id + ' ' + warnings.join(' '), vx + 5, vy + 15);
  }
  const png = (c) => c.toDataURL('image/png').split(',')[1];
  return { report, preview: png(preview), atlas: !previewOnly && !report.missing.length && png(atlas) };
}

export function packAtlas({ root, id, config, cache, output, sources, previewOnly }) {
  fs.mkdirSync(cache, { recursive: true });
  const binary = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].find((p) => p && fs.existsSync(p));
  if (!binary) throw Error('Chrome/Chromium required. Set CHROME_PATH.');
  const sourceTags = config.sheets
    .map(({ file }, i) => {
      const source = path.join(sources, file);
      if (!fs.existsSync(source) && previewOnly) return '';
      const type = file.endsWith('.webp') ? 'image/webp' : 'image/png';
      return '<img id="page' + i + '" src="data:' + type + ';base64,' + fs.readFileSync(source, 'base64') + '">';
    })
    .join('');
  const temp = fs.mkdtempSync(path.join(cache, '.pack-'));
  try {
    const page = path.join(temp, 'index.html');
    fs.writeFileSync(
      page,
      `<!doctype html><body>${sourceTags}<script>
      window.onload = () => {
        try {
          const config = ${JSON.stringify(config).replaceAll('<', '\\u003c')};
          const images = config.sheets.map((s, i) => document.getElementById('page' + i));
          document.body.textContent = JSON.stringify((${pack})(config, images, ${previewOnly}));
        } catch (e) { document.body.textContent = JSON.stringify({error: e.stack}); }
      };
    </script></body>`
    );
    const dom = execFileSync(
      binary,
      [
        '--headless=new',
        '--disable-gpu',
        '--disable-background-networking',
        '--disable-extensions',
        '--no-first-run',
        '--no-default-browser-check',
        '--user-data-dir=' + path.join(temp, 'profile'),
        '--dump-dom',
        pathToFileURL(page).href,
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 96 * 1024 * 1024, timeout: 60000 }
    );
    const result = JSON.parse(dom.match(/<body>(.*?)<\/body>/s)?.[1] ?? '{}');
    if (result.error || !result.report) throw Error(result.error || 'No Chromium output');
    const { report, atlas, preview } = result;
    fs.writeFileSync(path.join(cache, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    fs.writeFileSync(path.join(cache, 'preview.png'), Buffer.from(preview, 'base64'));
    console.log(id, 'preview:', path.relative(root, cache) + '/preview.png');
    for (const [index, f] of Object.entries(report.frames)) {
      if (f.warnings.length) console.warn('Frame', index, f.warnings.join(', '));
    }
    if (report.missing.length) {
      console.warn('Missing frames:', report.missing.join(', '));
      if (!previewOnly) process.exitCode = 1;
    } else if (!previewOnly) {
      const buffer = Buffer.from(atlas, 'base64');
      fs.mkdirSync(path.dirname(output), { recursive: true });
      if (output.endsWith('.webp')) {
        // Encode before replacing the game asset, so a failed conversion cannot corrupt it.
        const webp = execFileSync('cwebp', ['-quiet', '-q', '94', '-alpha_q', '100', '-o', '-', '--', '-'], {
          input: buffer,
          maxBuffer: 32 * 1024 * 1024,
        });
        fs.writeFileSync(output, webp);
      } else fs.writeFileSync(output, buffer);
      console.log('Wrote', path.relative(root, output));
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 4 });
  }
}
