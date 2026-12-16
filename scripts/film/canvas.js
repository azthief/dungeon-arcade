// Shared tools for painting the opening and epilogues on a fixed 1080p, 24 fps timeline.
const W = 1920,
  H = 1080,
  fps = 24,
  tau = Math.PI * 2;
const screen = document.createElement('canvas');
screen.width = W;
screen.height = H;
const c = screen.getContext('2d', { alpha: false, willReadFrequently: true });
const art = {};
const serif = '"Nanum Myeongjo", AppleMyungjo, "Noto Serif CJK KR", serif';
const roman = 'Baskerville, "Times New Roman", serif';

async function load(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

const clamp = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, t) => a + (b - a) * t;
function smooth(a, b, v) {
  const p = clamp((v - a) / (b - a));
  return p * p * (3 - 2 * p);
}
const out = (v) => 1 - Math.pow(1 - clamp(v), 3);
const peak = (v, w) => Math.exp(-(v * v) / (w * w));
const frac = (n) => n - Math.floor(n);
const noise = (i) => frac(Math.sin(i * 42.937 + 6.78) * 47851.1234);
function layer(a, draw, add = false) {
  if (a <= 0) return;
  c.save();
  c.globalAlpha *= clamp(a);
  if (add) c.globalCompositeOperation = 'lighter';
  draw();
  c.restore();
}
function fill(paint) {
  c.fillStyle = paint;
  c.fillRect(0, 0, W, H);
}
function wash(color, a) {
  layer(a, () => fill(color));
}
function gradient(x, y, X, Y, stops) {
  const g = c.createLinearGradient(x, y, X, Y);
  for (const [at, col] of stops) g.addColorStop(at, col);
  return g;
}
function ellipse(x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, tau);
  c.fill();
}
function ring(x, y, r, width, color, start = 0, end = tau) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.arc(x, y, r, start, end);
  c.stroke();
}
function poly(points, ink, stroke = 0) {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  if (stroke) {
    c.strokeStyle = ink;
    c.lineWidth = stroke;
    c.stroke();
  } else {
    c.closePath();
    c.fillStyle = ink;
    c.fill();
  }
}
function glow(x, y, r, color, power = 1, stretch = 1) {
  if (r < 0.2 || power < 0.001) return;
  layer(
    power,
    () => {
      c.translate(x, y);
      c.scale(stretch, 1);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, color);
      g.addColorStop(0.17, color + '92');
      g.addColorStop(0.54, color + '24');
      g.addColorStop(1, color + '00');
      c.fillStyle = g;
      c.fillRect(-r, -r, 2 * r, 2 * r);
    },
    true
  );
}
function glint(x, y, r, col, p = 1, a = 0) {
  if (p <= 0 || r < 1) return;
  glow(x, y, r * 0.4, col, p);
  layer(
    p,
    () => {
      c.translate(x, y);
      c.rotate(a);
      const icy = col === '#76dbff' || col === '#70caff';
      c.fillStyle = gradient(-r, 0, r, 0, [
        [0, col + '00'],
        [0.48, icy ? '#cbeaff' : '#ffecc7'],
        [0.52, '#ffffff'],
        [1, col + '00'],
      ]);
      c.fillRect(-r, -1.2, 2 * r, 2.4);
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        const reach = i % 2 ? r * 0.17 : r * 0.41;
        c.lineTo(reach, 0);
        c.quadraticCurveTo(4.7, 1, 3, 4);
        c.rotate(tau / 4);
      }
      c.closePath();
      c.fillStyle = icy ? '#ddfbff' : '#fff5de';
      c.fill();
      ellipse(0, 0, 6, 6, '#fff');
    },
    true
  );
}
// Apply one perspective-camera framing to art and registered lighting together.
// The focal plane always remains rigid.
function camera(id, z = 1, u = 0.5, v = 0.5, fn, angle = 0, dx = 0, dy = 0) {
  c.save();
  c.translate(W * u + dx, H * v + dy);
  c.rotate(angle);
  c.scale(z, z);
  c.translate(-W * u, -H * v);
  c.drawImage(art[id], 0, 0, W, H);
  fn?.();
  c.restore();
}
function vignette(p) {
  layer(p, () => {
    const g = c.createRadialGradient(960, 485, 345, 960, 485, 1170);
    g.addColorStop(0, '#03010b00');
    g.addColorStop(0.55, '#05041044');
    g.addColorStop(1, '#04030be8');
    fill(g);
  });
}
function type(msg, x, y, size, spacing, color, font = serif, weight = 800, align = 'center', stroke = 0) {
  c.save();
  c.font = weight + ' ' + size + 'px ' + font;
  c.textBaseline = 'middle';
  c.textAlign = align;
  c.letterSpacing = spacing + 'px';
  c.fillStyle = color;
  if (stroke) {
    c.lineWidth = stroke;
    c.strokeStyle = '#15070c';
    c.lineJoin = 'round';
    c.strokeText(msg, x, y);
  }
  c.fillText(msg, x, y);
  c.restore();
}
function diamond(x, y, r, ink) {
  poly([x, y - r * 1.7, x + r * 0.7, y, x, y + r * 1.7, x - r * 0.7, y], ink);
}
function narration(a, ko, en) {
  layer(a, () => {
    fill(
      gradient(0, 620, 0, H, [
        [0, '#00000a00'],
        [0.7, '#06020cba'],
        [1, '#03020aee'],
      ])
    );
    c.translate(0, (1 - a) * 12);
    c.shadowColor = '#000';
    c.shadowBlur = 9;
    type(ko, 960, 870, 51, 4, '#fff6df', serif, 800, 'center', 3);
    type(en, 960, 940, 22, 5.5, '#ffd396', roman, 600);
  });
}
// Float embers through a camera frustum, projecting the distance travelled
// during the shutter interval as a short streak.
function embers(t, col, count = 170, wind = 1, speed = 1) {
  layer(
    0.94,
    () => {
      for (let i = 1; i <= count; i++) {
        const k = i * 13.7;
        const life = frac(noise(k) + t * speed * (0.08 + 0.21 * noise(k + 1)));
        const depth = (1.85 - 1.42 * life) * (0.83 + noise(k + 3) * 1.4);
        const d = 1 / depth,
          turn = t * 2.4 + i * 19.5;
        const x = 960 + d * ((noise(k + 4) - 0.5) * 3450 + wind * 580 * (life - 0.5) + 28 * Math.cos(turn));
        const y = 540 + d * (1520 * (0.6 - life) + (noise(k + 2) - 0.5) * 1540 + 30 * Math.sin(turn));
        if (x < -50 || x > 1970 || y < -50 || y > 1130) continue;
        const size = (0.4 + noise(k + 7) ** 4 * 4) * d;
        const opacity = clamp(4 * Math.min(life, 1 - life)) * (0.66 + 0.32 * Math.sin(i * 1.2 + t * 5));
        layer(opacity, () => {
          c.translate(x, y);
          c.rotate(-0.98 + wind * 0.31 + 0.28 * Math.sin(turn));
          const len = size * (1.9 + 0.6 * speed);
          poly([-len, 0, 0, -size * 0.7, len, 0.1, size * 0.4, size], noise(k + 9) > 0.78 ? '#fff4cf' : col);
          if (size > 2) glow(0, 0, size * 6, col, 0.55);
        });
      }
    },
    true
  );
}
// Ballistic stone and metallic fragments. The pieces tumble individually
// and accelerate towards the lens.
function burst(t, x, y, color, n = 100, stones = false, bias = 0) {
  if (t < 0) return;
  for (let i = 1; i <= n; i++) {
    const k = i * 3.783,
      angle = noise(k) * tau;
    const u = t - noise(k + 4) * 0.18;
    if (u < 0) continue;
    const r = 100 + noise(k + 2) * 1150;
    const z = 1 - u * (0.12 + 0.67 * noise(k + 3));
    if (z < 0.1) continue;
    const vx = r * Math.cos(angle) + bias,
      vy = r * Math.sin(angle) - 170;
    const px = x + (vx * u) / z,
      py = y + (vy * u + 258 * u * u) / z;
    if (px < -90 || py < -90 || px > 2010 || py > 1170) continue;
    const s = (0.4 + noise(k + 1) ** 3 * (stones ? 18 : 4)) / z;
    layer(1 - smooth(0.6, 1.46, u), () => {
      c.translate(px, py);
      if (stones && i % 3 !== 1) {
        c.rotate(k + u * 5.1);
        c.scale(s * (0.15 + 0.85 * Math.abs(Math.sin(k + u * 7))), s);
        poly([-1, -0.5, 0.18, -1, 1.15, -0.5, 0.55, 0.5, -0.5, 0.9], '#170f1c');
        poly([-1, -0.5, 0.18, -1, 1.15, -0.5, 0.25, -0.4, -0.53, 0.05], color);
        poly([0.25, -0.4, 1.15, -0.5, 0.55, 0.5, -0.5, 0.9], '#412533');
      } else {
        c.rotate(Math.atan2(vy + 516 * u, vx));
        const len = Math.min(80, 16 / z + 4 * s);
        poly([-len, 0, 0, -s, 2, 0, 0, s], color);
        if (s > 1.5) glow(0, 0, s * 9, color, 0.7);
      }
    });
  }
}

// Midpoint displacement holds the branches of a discharge for two frames.
function bolt(x, y, X, Y, t, strength, seed = 0, col = '#698bff', branches = true) {
  if (strength < 0.03) return;
  const nodes = [x, y];
  const stamp = Math.floor(t * 12) * 331 + seed * 107;
  function split(ax, ay, bx, by, n, index) {
    if (!n) {
      nodes.push(bx, by);
      return;
    }
    const d = (noise(stamp + index) - 0.5) * 0.38;
    const mx = (ax + bx) * 0.5 + (by - ay) * d,
      my = (ay + by) * 0.5 - (bx - ax) * d;
    split(ax, ay, mx, my, n - 1, index * 2);
    split(mx, my, bx, by, n - 1, index * 2 + 1);
  }
  split(x, y, X, Y, 5, 1);
  layer(
    strength,
    () => {
      c.lineJoin = 'round';
      poly(nodes, col + '33', 19);
      poly(nodes, col + '99', 7);
      poly(nodes, '#e3faff', 2.6);
    },
    true
  );
  if (branches)
    for (let i of [12, 28, 48]) {
      const dx = (X - x) * 0.23,
        dy = (Y - y) * 0.23;
      const sign = noise(i + seed * 3) > 0.5 ? 1 : -1;
      bolt(
        nodes[i],
        nodes[i + 1],
        nodes[i] + dx - sign * dy,
        nodes[i + 1] + dy + sign * dx,
        t,
        strength * 0.43,
        seed + i,
        col,
        false
      );
    }
}
function tracery(x, y, r, t, color, power) {
  layer(
    power,
    () => {
      c.translate(x, y);
      c.rotate(t * 0.25);
      c.scale(r, r);
      ring(0, 0, 1, 2 / r, color);
      ring(0, 0, 1.025, 1 / r, color);
      ring(0, 0, 0.912, 1.5 / r, color);
      for (let i = 0; i < 24; i++) {
        c.rotate(tau / 24);
        const small = i % 3 !== 0;
        const b = small ? 0.052 : 0.095;
        poly([0, -1.025 - b, b * 0.3, -0.991, 0, -0.925, -b * 0.3, -0.991, 0, -1.025 - b], color, 1.6 / r);
        diamond(0, -0.963, small ? 0.008 : 0.02, '#fff3ad');
        ring(0, -0.99, 0.087, 1.15 / r, color, 0.42, Math.PI - 0.42);
        ring(0, -0.99, 0.083, 1.15 / r, color, 0.42, Math.PI - 0.42);
        for (let j = 0; j < 5; j++) {
          c.rotate(tau / 120);
          poly([0, -1, 0, -1.013], color, 1 / r);
        }
      }
    },
    true
  );
}
function birds(t, ink = '#120918') {
  // The leading and trailing sections of each wing flex out of phase.
  for (let i = 0; i < 31; i++) {
    const k = i * 8.947,
      p = (t - noise(k) * 1.47) * 0.35;
    if (p < 0 || p > 1.2) continue;
    const z = 1.9 - 1.43 * p,
      w = (12 + 22 * noise(k + 2)) / z;
    const phase = t * (9 + noise(k + 1) * 5) + k;
    const x = 960 + (-620 + noise(k + 3) * 360 + p * 1640) / z,
      y = 468 + (noise(k + 4) * 190 - 68 - p * 365) / z + 6 * Math.cos(phase);
    layer(smooth(0, 0.07, p) * 0.91, () => {
      c.translate(x, y);
      c.scale(w, w);
      c.rotate(0.12 * Math.sin(phase * 0.27));
      for (let s of [-1, 1]) {
        const bend = -0.15 + 0.4 * Math.sin(phase),
          tip = bend + 0.52 * Math.sin(phase - 0.91);
        poly(
          [
            0,
            0.02,
            s * 0.395,
            bend - 0.09,
            s * 0.59,
            bend - 0.07,
            s,
            tip,
            s * 0.73,
            tip * 0.6 + bend * 0.4 + 0.11,
            s * 0.76,
            tip * 0.6 + bend * 0.4 + 0.15,
            s * 0.45,
            bend + 0.08,
            0,
            0.14,
          ],
          ink
        );
      }
      poly([-0.09, 0.06, 0.13, -0.015, 0.225, 0.06, 0.105, 0.053, 0.014, 0.14, -0.24, 0.238, -0.11, 0.11], ink);
    });
  }
}

export {
  W,
  H,
  fps,
  tau,
  screen,
  c,
  art,
  serif,
  roman,
  load,
  clamp,
  mix,
  smooth,
  out,
  peak,
  frac,
  noise,
  layer,
  fill,
  wash,
  gradient,
  ellipse,
  ring,
  poly,
  glow,
  glint,
  camera,
  vignette,
  type,
  diamond,
  narration,
  embers,
  burst,
  bolt,
  tracery,
  birds,
};
