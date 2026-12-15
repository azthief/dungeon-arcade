import * as T from './three.module.js';

// Leadwork, enamel and damask painted onto the geometry at render time.
let seed = 0x1d5eab3;
export function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}

function paint(width, height, painter) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d');
  c.lineJoin = 'round';
  c.lineCap = 'round';
  painter(c);
  const tex = new T.CanvasTexture(canvas);
  tex.anisotropy = 8;
  return tex;
}

function path(c, data, fill, pen, w = 1) {
  const p = new Path2D(data);
  if (fill) {
    c.fillStyle = fill;
    c.fill(p);
  }
  if (pen) {
    c.strokeStyle = pen;
    c.lineWidth = w;
    c.stroke(p);
  }
}

function ring(c, x, y, r, fill, edge, w = 1) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = w;
    c.stroke();
  }
}

function radial(c, n, fn) {
  c.save();
  for (let k = 0; k < n; k++) {
    fn(k);
    c.rotate((2 * Math.PI) / n);
  }
  c.restore();
}

function rosette(c, x, y, s) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  ring(c, 0, 0, 102, '#100f2d', '#091326', 6);
  radial(c, 12, (k) => {
    path(c, 'M0 -20C-3 -35 -35 -64 0 -96C35 -64 3 -35 0 -20Z', k % 2 ? '#287fea' : '#52ddff', '#172033', 4);
    path(c, 'M0 -44L-10 -70L0 -87L10 -70Z', k % 2 ? '#8acbff' : '#fff0b2', '#1e4261', 2);
    path(c, 'M0 -24V-80', null, '#2c3751', 2);
    ring(c, -16, -58, 3, '#ffc469');
  });
  ring(c, 0, 0, 30, '#ffaf51', '#23152b', 5);
  ring(c, -6, -3, 22, '#7e153d');
  ring(c, -8, -5, 17, '#171631');
  ring(c, 0, 0, 103, null, '#e2b376', 3);
  c.restore();
}

export function lancet() {
  return paint(384, 1024, (c) => {
    c.save();
    const outside = 'M12 1015V261Q26 91 192 10Q355 91 372 261V1015Z';
    c.clip(new Path2D(outside));
    c.fillStyle = '#111938';
    c.fillRect(0, 0, 384, 1024);
    const glass = [
      '#205cc9',
      '#2d82e5',
      '#4bcbff',
      '#5299ff',
      '#2c4dbc',
      '#1b3498',
      '#3779cd',
      '#6d5bb0',
      '#713177',
      '#89386f',
      '#2d92fb',
    ];
    for (let i = 0; i < 34; i++)
      for (let j = -1; j < 10; j++) {
        c.save();
        c.translate(j * 44 + (i % 2) * 22, i * 32);
        path(c, 'M0 -32L22 0L0 32L-22 0Z', glass[Math.floor(random() * glass.length)], '#132138', 3);
        path(c, 'M-16 0L0 -24L14 -4L0 -12Z', '#ffffff31');
        c.restore();
      }
    rosette(c, 192, 209, 1.17);
    for (const x of [58, 326]) rosette(c, x, 308, 0.4);
    for (let j = 0; j < 3; j++) {
      c.save();
      c.translate(74 + 118 * j, j === 1 ? -33 : 0);
      path(c, 'M-56 1024V485Q-53 403 0 361Q53 403 56 485V1024', null, '#071226', 14);
      path(c, 'M-46 1030V496Q-43 409 0 378Q43 409 46 496V1030', null, '#efbe79', 4);
      for (let y = 520; y < 990; y += 202) {
        c.save();
        c.translate(0, y);
        path(c, 'M0 -94Q-76 -5 0 90Q76 -5 0 -94Z', j === 1 ? '#af2252' : '#3986e3', '#181e38', 5);
        path(c, 'M0 -82L7 -37L24 -18L8 1L0 78L-8 1L-24 -18L-7 -37Z', '#ffcb73', '#17213b', 3);
        ring(c, 0, -3, 12, '#ffdba1', '#2e2236', 3);
        c.restore();
      }
      c.restore();
    }
    path(c, outside, null, '#faab66', 17);
    c.restore();
    path(c, outside, null, '#0a111b', 12);
  });
}

export function pennant() {
  return paint(384, 1024, (c) => {
    const shape = 'M3 0H381V931L316 998L306 937L192 1024L76 937L67 998L3 931Z';
    c.clip(new Path2D(shape));
    const grad = c.createLinearGradient(0, 0, 384, 0);
    const colors = ['#5e0726', '#cf0c30', '#6c051a', '#b61731', '#5a061c', '#981027', '#740416', '#bb1234'];
    colors.forEach((s, i) => grad.addColorStop(i / (colors.length - 1), s));
    c.fillStyle = grad;
    c.fillRect(0, 0, 384, 1024);
    for (const inset of [14, 28]) {
      c.save();
      c.translate(inset, 0);
      c.scale(1 - inset / 192, 0.96);
      path(c, shape, null, '#e99c54', inset === 14 ? 8 : 2);
      c.restore();
    }
    c.translate(192, 435);
    const gold = '#f7b85d';
    path(
      c,
      'M0 -307L16 -188L49 -162L12 -159L0 -94L-12 -159L-49 -162L-16 -188ZM0 440L-18 198L-44 154L0 90L44 154L18 198Z',
      gold
    );
    ring(c, 0, 0, 112, null, gold, 5);
    radial(c, 16, (k) => {
      path(c, 'M0 -152L11 -112L0 -78L-11 -112Z', k % 2 ? gold : '#f2c172');
    });
    ring(c, 0, 0, 79, '#270927', gold, 8);
    ring(c, 13, -5, 69, gold);
    ring(c, -2, -12, 63, '#340d29');
    for (const y of [-331, 271, 322]) ring(c, 0, y, 7, gold);
  });
}

export function sigil() {
  return paint(1024, 1024, (c) => {
    c.translate(512, 512);
    const hot = '#fff69e',
      flame = '#f43b19',
      brass = '#c37b37';
    ring(c, 0, 0, 475, '#1d0b11', flame, 11);
    for (const r of [463, 450, 416, 372, 355, 300, 253])
      ring(c, 0, 0, r, null, r === 355 ? hot : brass, r === 355 ? 8 : 4);
    radial(c, 96, (k) => {
      path(c, k % 4 ? 'M-3 -443L4 -443L0 -425Z' : 'M0 -461L10 -439L0 -416L-10 -439Z', k % 4 ? brass : hot);
    });
    radial(c, 24, (k) => {
      path(c, 'M0 -411L22 -382L0 -342L-22 -382Z', null, k % 2 ? brass : hot, 4);
      path(c, 'M0 -335L26 -270L0 -204L-26 -270Z', k % 2 ? flame : '#cb4c18', hot, 4);
      path(c, 'M0 -331L6 -263L0 -242L-6 -263Z', hot);
      ring(c, 0, -381, 8, flame, hot, 2);
    });
    ring(c, 0, 0, 227, flame, hot, 11);
    ring(c, 0, 0, 190, '#fffbae');
    ring(c, -26, -14, 169, '#000105', '#ff9020', 7);
  });
}

// Tileable stone grain with independent channels for pitting, soot and veins.
export function stoneTexture() {
  const tex = paint(512, 512, (c) => {
    const data = c.createImageData(512, 512);
    const fields = [4, 8, 16, 32, 64, 128, 256, 512].map((n) => {
      const a = Float32Array.from({ length: n * n }, random);
      return (x, y) => {
        const fx = (x * n) / 512,
          fy = (y * n) / 512;
        const i = fx | 0,
          j = fy | 0,
          xx = fx - i,
          yy = fy - j;
        const nx = (i + 1) % n,
          ny = (j + 1) % n;
        return (
          (a[i + n * j] * (1 - xx) + a[nx + n * j] * xx) * (1 - yy) +
          (a[i + n * ny] * (1 - xx) + a[nx + n * ny] * xx) * yy
        );
      };
    });
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++) {
        let r = 0,
          g = 0;
        for (let k = 0; k < fields.length; k++) {
          const s = fields[k](x, y);
          if (k >= 3) r += s;
          if (k <= 4) g += s;
        }
        const i = 4 * (x + 512 * y);
        data.data[i] = r * 51;
        data.data[i + 1] = g * 51;
        data.data[i + 2] = random() * 255;
        data.data[i + 3] = 255;
      }
    c.putImageData(data, 0, 0);
  });
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  return tex;
}
