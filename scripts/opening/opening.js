// The timeline is frame-accurate. At 24 fps the pickups, the four impacts and
// the last bell fall at frames 144/228/312/396, 198/282/366/450 and 648.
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
const heroes = [
  {
    id: 'paladin',
    role: '몰락한 성기사',
    name: '세르 바렌',
    en: 'SER VAREN',
    color: '#ffcf69',
    eyes: [225, 280, 171],
    focus: [0.61, 0.32],
    side: 1,
  },
  {
    id: 'mercenary',
    role: '핏빛 용병',
    name: '카르그',
    en: 'KARG THE RED',
    color: '#ff8347',
    eyes: [261, 311, 161],
    focus: [0.32, 0.27],
    side: -1,
  },
  {
    id: 'witchhunter',
    role: '이단 사냥꾼',
    name: '실비아 노크트',
    en: 'SYLVIA NOCT',
    color: '#70caff',
    eyes: [206, 277, 179],
    focus: [0.67, 0.33],
    side: 1,
  },
  {
    id: 'cleric',
    role: '검은 수도사',
    name: '아즈라엘 수녀',
    en: 'SISTER AZRAEL',
    color: '#ebb2ff',
    eyes: [227, 290, 170],
    focus: [0.35, 0.33],
    side: -1,
  },
];
async function load(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
export async function init() {
  const urls = {
    demon: '/backgrounds/stillcut_ashvael_demon.png',
    castle: '/art/castle.webp',
    party: '/art/party.webp',
  };
  for (const { id } of heroes) {
    urls[id] = '/art/' + id + '.webp';
    urls[id + 'cut'] = '/art/' + id + 'cut.webp';
    urls[id + 'face'] = '/portraits/' + id + '.png';
  }
  await Promise.all(
    Object.entries(urls).map(async ([k, v]) => {
      art[k] = await load(v);
    })
  );
  await document.fonts.ready;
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
function birds(t) {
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
          '#120918'
        );
      }
      poly(
        [-0.09, 0.06, 0.13, -0.015, 0.225, 0.06, 0.105, 0.053, 0.014, 0.14, -0.24, 0.238, -0.11, 0.11],
        '#120918'
      );
    });
  }
}
function castle(t) {
  const travel = smooth(0, 2.6, t);
  const z = 1.01 + 0.43 * (1 - out(t / 2.5)) + 0.16 * smooth(2.6, 3.5, t);
  camera('castle', z, 0.5, 0.16, () => {
    // A shrinking solar crescent converges on the eclipse painted in the sky.
    const offset = 111 * (1 - smooth(-0.65, 2.23, t));
    const lit = 1 - smooth(1.9, 2.31, t);
    const x = 960,
      y = 245;
    layer(lit, () => {
      c.beginPath();
      c.arc(x, y, 131, 0, tau);
      c.clip();
      c.beginPath();
      c.arc(x, y, 131, 0, tau);
      c.arc(x + offset, y - offset * 0.23, 131, 0, tau);
      c.fillStyle = '#fff9bc';
      c.fill('evenodd');
      ring(x + offset, y - offset * 0.23, 131, 2, '#ff9645');
    });
    const a = 3.78 + travel * 0.44,
      sx = x + 131 * Math.cos(a),
      sy = y + 131 * Math.sin(a);
    glow(sx, sy, 360, '#ff6819', lit * 0.96);
    glint(sx, sy, 480, '#ffd054', 0.4 * lit + peak(t - 2.12, 0.19), -0.12);
    const pulse = 0.68 + 0.21 * Math.sin(8 * t);
    for (let i = 0; i < 90; i++) {
      const k = i * 25.89;
      const a = k + 0.07 * t,
        r = 8 + noise(k + 1) * 37;
      glow(x + 134 * Math.cos(a), y + 134 * Math.sin(a), r, '#ff3c17', pulse * (0.58 + 0.4 * Math.sin(5 * t + k)));
    }
    glow(962, 783, 140 + 15 * Math.sin(t * 5), '#ff7916', 0.88);
    glow(962, 783, 75, '#ff2a14', smooth(2, 3.5, t), 6);
  });
  birds(t);
  vignette(0.86);
  embers(t, '#ff8733', 132, 0.65);
  narration(
    smooth(0.35, 0.7, t) * smooth(3.22, 2.92, t),
    '백 년 만에 태양이 피로 물든 밤',
    'THE BLOOD ECLIPSE RETURNS'
  );
  wash('#08040e', 1 - smooth(-0.1, 0.5, t));
  wash('#4c0318', smooth(3.22, 3.5, t) * 0.38);
}
function demon(t) {
  const ignite = smooth(0.12, 0.55, t),
    shake = peak(t - 0.26, 0.2);
  camera(
    'demon',
    1.03 + 0.17 * t + 0.48 * smooth(1.93, 2.5, t),
    0.5,
    0.3,
    () => {
      const pulse = 0.7 + 0.17 * Math.sin(t * 10);
      wash('#0b0214', 0.56 * (1 - ignite) + 0.13);
      glow(960, 390, 190, '#f3002c', pulse);
      glow(960, 546, 260, '#fd1010', pulse * ignite);
      for (const side of [-1, 1]) {
        const x = 960 + side * 23;
        glow(x, 340, 51, '#ff3514', 0.85);
        glow(x, 340, 18, '#ff7224', ignite, 9);
        glint(x, 340, 195, '#ff1105', peak(t - 0.41, 0.22), side * -0.055);
        bolt(
          960,
          398,
          960 + side * 620,
          358 + side * 67,
          t,
          (peak(t - 0.36, 0.18) + peak(t - 1.6, 0.26)) * 0.8,
          side,
          '#f42263'
        );
      }
    },
    0.002 * shake,
    Math.sin(45 * t) * 9 * shake,
    Math.sin(64 * t) * 18 * shake
  );
  vignette(0.92);
  burst(t - 0.22, 960, 463, '#ff5732', 110, true);
  embers(t, '#ff4a46', 200, -0.65, 1.4);
  narration(smooth(0.22, 0.51, t) * smooth(2.38, 2.09, t), '성채의 주인 아슈바엘이 눈을 떴다', 'ASHVAEL AWAKENS');
  wash('#ff5943', 0.34 * peak(t - 0.29, 0.062));
}
function speedLines(t, intensity, color, angle, dir) {
  layer(intensity, () => {
    c.translate(960, 540);
    c.rotate(angle);
    c.scale(dir, 1);
    for (let i = 1; i < 120; i++) {
      const k = i * 6.888,
        h = (noise(k) - 0.5) * 1430;
      const x = frac(noise(k + 3) + t * (0.87 + noise(k + 2))) * 3700 - 2100;
      if (Math.abs(h) < 220 && Math.abs(x) < 550) continue;
      const w = 1 + noise(k + 1) ** 4 * 14;
      poly(
        [x, h, x + 840 * noise(k + 6) + 120, h + w, x + 95, h + w * 0.9],
        i % 6 === 0 ? color + '83' : '#100713ad'
      );
    }
  });
}
function gaze(t, h) {
  const {
    eyes: [l, r, y],
    side,
    color,
  } = h;
  const center = (l + r) * 0.5;
  const s = 4.58 + out(t / 0.75) * 0.69;
  const cx = 960 + side * mix(-156, 78, out(t / 0.77)),
    cy = 527;
  const height = 20 + out(t / 0.29) * 324 - 300 * smooth(0.48, 0.72, t);
  fill('#0a0612');
  glow(cx, cy, 775, color, 0.26, 2);
  layer(1, () => {
    c.translate(cx, cy);
    c.rotate(-side * 0.078);
    c.save();
    c.beginPath();
    c.rect(-1400, -height, 2800, 2 * height);
    c.clip();
    c.drawImage(art[h.id + 'face'], -center * s, -y * s, 512 * s, 512 * s);
    c.fillStyle = gradient(0, -height, 0, height, [
      [0, '#0b0813fa'],
      [0.39, '#08041719'],
      [0.63, '#14072222'],
      [1, '#0d0617fa'],
    ]);
    c.fillRect(-1400, -height, 2800, 2 * height);
    for (let x of [l, r]) {
      const p = 0.22 + peak(t - 0.46, 0.105) * 0.68;
      glow((x - center) * s, 0, 119, color, p * 0.4);
      glint((x - center) * s - 14, -3, 150, color, p * 0.91);
    }
    c.restore();
    for (let sign of [-1, 1]) {
      const py = height * sign;
      poly([-1250, py, 1250, py], color, 3);
      glow(sign * (1460 - 4300 * t), py, 64, color, 0.85, 6);
    }
  });
  speedLines(t, 0.85, color, -0.078 * side, side);
  vignette(0.88);
  embers(t, color, 140, side, 3);
}
function characterName(h, t) {
  const side = h.side,
    eased = out(t / 0.31);
  const progress = eased * smooth(1.54, 1.33, t);
  layer(progress, () => {
    const x = (side > 0 ? 386 : 1515) - side * 76 * (1 - eased);
    const y = h.id === 'paladin' ? 505 : 835;
    c.translate(x, y);
    const g = c.createRadialGradient(0, 0, 8, 0, 0, 225);
    g.addColorStop(0, '#090611ed');
    g.addColorStop(0.5, '#070311bc');
    g.addColorStop(1, '#08051300');
    c.save();
    c.scale(2.46, 1.13);
    c.fillStyle = g;
    c.fillRect(-242, -242, 484, 484);
    c.restore();
    c.shadowColor = '#09020f';
    c.shadowBlur = 10;
    type(h.role, 0, -99, 36, 8, h.color, serif, 800, 'center', 3);
    const metallic = gradient(0, -60, 0, 33, [
      [0, '#fffef4'],
      [0.5, '#fff5db'],
      [1, h.color],
    ]);
    type(h.name, 0, -16, 84, 5, metallic, serif, 800, 'center', 5);
    c.shadowBlur = 0;
    for (let sign of [-1, 1]) {
      poly([sign * 14, 49, sign * 295 * eased, 51, sign * 14, 53], h.color);
      diamond(sign * 258 * eased, 51, 4.7, h.color);
    }
    diamond(0, 51, 7, '#ffecbb');
    type(h.en, 0, 91, 24, 7, '#ffecc9', roman, 600, 'center', 2);
    glint(-side * (310 - 620 * clamp(t / 0.66)), 51, 120, h.color, 0.85 * peak(t - 0.36, 0.19));
  });
}

// The diagonal rush reverses direction with the actor's stance.
function charge(t, h) {
  const {
    side,
    color,
    id,
    focus: [u, v],
  } = h;
  const a = out(t / 0.36),
    late = smooth(1.22, 1.54, t);
  const z = 1.018 + (id === 'witchhunter' ? 0.047 : 0.095) * t + 0.46 * (1 - a) + late * 0.15;
  camera(
    id,
    z,
    u,
    v,
    () => {
      if (id === 'paladin') {
        const p = clamp((t - 0.32) / 1.11);
        const x = mix(1078, 64, p);
        glow(706, 160, 330, '#ffb753', 0.23 + 0.27 * Math.sin(t * 4));
        glint(x, 672 + x * 0.204, 385, '#ff9e28', smooth(0.24, 0.48, t), 0.197);
        const rise = curve(t);
        glow(x, 672 + x * 0.204, 230, '#ffac2d', rise * 1.2);
        layer(
          rise,
          () => {
            poly([1154, 901, x, 669 + x * 0.2, 0, 650, 0, 769, x, 703 + x * 0.2], '#ff9425bd');
            poly([1040, 886, 0, 667, 0, 690], '#ffe4b2');
          },
          true
        );
      } else if (id === 'mercenary') {
        for (let i = 0; i < 12; i++) {
          const q = frac(t * 0.86 + i / 12);
          glow(
            1899 - 434 * q * q,
            52 + 438 * q,
            50 + 77 * q,
            '#ff5c00',
            (0.22 + 0.13 * Math.sin(q * 9 + t * 12)) * a
          );
        }
        glow(1580, 342, 385, '#ff6e00', 0.27 + curve(t) * 0.9);
        burst(t - 0.37, 1672, 313, '#ff8414', 94, false, -336);
      } else if (id === 'witchhunter') {
        const p = curve(t);
        for (const j of [-1, 1]) {
          bolt(168, 328, 532, 375 + j * 150, t, p * 0.98, j);
          bolt(145, 334, 30 + 240 * p, 330 + j * 410, t, 0.31 + 0.52 * p, j + 9);
        }
        glow(152, 335, 420, '#2265ff', 0.45 + p * 0.45);
        glint(152, 335, 444, '#76dbff', 0.41 + p * 0.5, 0.12);
        glow(158, 336, 79, '#a5ffff', p * 1.3, 4);
      } else {
        const p = curve(t);
        tracery(1082, 397, 52 + p * 184, t, '#ffcc67', p * 0.76);
        glint(1082, 397, 170 + 217 * p, '#ff7dff', 0.65 + 0.3 * Math.sin(t * 13), t * 0.56);
        glow(1082, 397, 300, '#e8afff', 0.3 + p * 0.69);
        glow(1082, 397, 97, '#fdcdff', p, 2.8);
      }
    },
    side * (1 - a) * 0.041,
    (1 - a) * 128 * side,
    70 * (1 - a)
  );
  function curve(s) {
    return smooth(0.34, 1.55, s);
  }
  vignette(0.72);
  embers(t + 0.2, color, 173, side * 2.4, 1.9);
  if (id === 'cleric') petals(t, 60);
  speedLines(t, (1 - a) * 0.87 + late * 0.35, color, 0.17 * side, side);
  characterName(h, t);
  if (late > 0) lightCut(late * 0.54, color, side);
}
function lightCut(u, color, sign) {
  layer(
    1,
    () => {
      c.translate(960, 540);
      c.rotate(sign * -0.34);
      const y = mix(1560, -1440, u);
      const grad = gradient(0, y - 770, 0, y + 220, [
        [0, color + '00'],
        [0.66, color + '57'],
        [0.773, '#fffff7dd'],
        [0.78, '#ffffff'],
        [1, color + '00'],
      ]);
      c.fillStyle = grad;
      c.fillRect(-1600, y - 770, 3200, 1000);
    },
    true
  );
}
function petals(t, n) {
  for (let i = 0; i < n; i++) {
    const k = i * 6.219,
      z = 0.53 + noise(k) * 1.83;
    const x = frac(noise(k + 22) - (0.188 * t) / z) * 2320 - 200;
    const y = frac(noise(k + 2) + (0.14 * t) / z) * 1270 - 96 + 32 * Math.cos(k + t * 4.5);
    const s = (0.26 + noise(k + 6) ** 2) / z;
    layer(0.82, () => {
      c.translate(x, y);
      c.rotate(k + 0.91 * t);
      c.scale(s, s * Math.sin(5 * t + k));
      c.fillStyle = i % 2 ? '#fedefe' : '#fff6ce';
      c.beginPath();
      c.moveTo(-29, 0);
      c.bezierCurveTo(6, 5, 14, -1, 31, -7);
      c.quadraticCurveTo(2, 27, -29, 0);
      c.fill();
      glow(0, 0, 44, '#ffacf8', 0.29);
    });
  }
}
function impact(t, h) {
  const { color, side, id } = h;
  const shake = 12 * Math.exp(-t * 6.5);
  const pull = 1 - out(t / 0.54);
  const z = 1.012 + pull * 0.27 + t * 0.067;
  camera(
    id + 'cut',
    z,
    0.5,
    0.5,
    () => {
      if (id === 'paladin') {
        // Trace the sweep back along the blade's arc into the column.
        layer(
          smooth(0.59, 0.02, t),
          () => {
            const reach = out(t / 0.33);
            c.translate(175, 301);
            c.beginPath();
            c.moveTo(960, 213);
            c.bezierCurveTo(682, 236, -350, 278, -20, 94);
            c.quadraticCurveTo(72, 51, 302 * reach, 69);
            c.bezierCurveTo(23, 75, -176, 174, 960, 213);
            c.fillStyle = '#ffe9b0';
            c.fill();
          },
          true
        );
        glow(121, 412, 400, color, 0.36 + 0.55 * pull);
        glint(171, 395, 460, color, 0.75 * peak(t - 0.22, 0.19));
        burst(t, 113, 410, color, 146, true, 350);
      } else if (id === 'mercenary') {
        glow(1004, 885, 662, '#ff5903', 0.65 + 0.35 * Math.sin(t * 11));
        for (let i = 0; i < 4; i++) {
          const q = frac(t * 1.5 + i * 0.25);
          glow(1100 + 580 * q, 850 - 633 * q, 290, '#ff7b13', 0.4 * (1 - q));
        }
        burst(t, 1057, 871, color, 173, true, 336);
        burst(t, 1057, 879, '#ffcd43', 114, false, 700);
      } else if (id === 'witchhunter') {
        [
          [148, 691],
          [477, 732],
          [913, 836],
        ].forEach(([x, y], j) => {
          const wave = t - 0.057 * j;
          const p = peak(wave - 0.15, 0.23) + 0.7 * peak(wave - 0.71, 0.16);
          bolt(1040, 311, 690, 395, t, p, j);
          bolt(690, 395, x, y, t, p, j * 15);
          glow(x, y, 230, '#5a95ff', p);
          glint(x, y, 220, '#77cbff', p, -0.35);
          burst(wave, x, y, '#85eaff', 43, false);
        });
        glow(1040, 311, 140, '#296aff', 0.8);
      } else {
        const r = 150 + out(t / 1.15) * 1120;
        tracery(993, 484, r, t, '#ffd686', 0.83 * smooth(1.17, 0.31, t));
        glow(993, 484, 382, '#ffb4ff', 0.38 + 0.28 * Math.cos(t * 6));
        glint(993, 484, 330, '#ffe8b0', 0.82, t * 0.18);
        layer(
          0.75,
          () => {
            c.translate(960, 911);
            c.scale(1, 0.095);
            ring(0, 0, r, 15, '#fff59c');
            ring(0, 0, r + 51, 6, '#f991ef');
          },
          true
        );
      }
    },
    0.039 * side * pull,
    -side * pull * 72 + Math.cos(t * 107) * shake,
    Math.sin(t * 96) * shake
  );
  vignette(0.58);
  embers(t, color, 196, -side * 2.7, 2.7);
  if (id === 'cleric') petals(t, 94);
  speedLines(t, pull * 0.82, color, side * 0.17, side);
  if (t < 0.18) lightCut(0.54 + t * 3, color, side);
  wash('#fff6e8', 0.65 * peak(t, 0.063));
  if (id === 'cleric') wash('#fff3e1', smooth(0.91, 1.25, t) * 0.96);
}
function gathering(t) {
  const p = out(t / 0.89),
    push = smooth(3.35, 4, t);
  camera('party', 1.01 + 0.24 * (1 - p) + 0.021 * t + push * 0.48, 0.51, 0.19, () => {
    const pulse = 0.7 + 0.16 * Math.cos(5 * t);
    glow(986, 231, 211, '#ff3f11', 0.48 * pulse);
    glow(260, 580, 450, '#ff6114', 0.21);
    glow(1745, 525, 390, '#ff5022', 0.2);
    const glintAt = (k, x, y, angle) => glint(x, y, 125, '#ffc350', 0.9 * peak(t - k, 0.18), angle);
    glintAt(0.64, 412, 170, 0.17);
    glintAt(0.96, 876, 461, -0.27);
    glintAt(1.24, 1218, 262, 0.47);
    glintAt(1.58, 1661, 527, -0.17);
  });
  vignette(0.59);
  embers(t + 5, '#ff8633', 227, 1.61, 1.72);
  narration(smooth(0.64, 1.05, t) * smooth(3.68, 3.28, t), '동이 트기까지, 여섯 시간', 'SIX HOURS UNTIL DAWN');
  wash('#fff3de', 0.97 * (1 - out(t / 0.52)));
  wash('#090410', push ** 2);
}

function emblem(t) {
  const settle = out(t / 0.75);
  const alpha = smooth(0.03, 0.53, t);
  c.save();
  c.translate(960, 465);
  c.scale(1.31 - 0.31 * settle, 1.31 - 0.31 * settle);
  glow(0, -68, 651, '#ed1913', 0.48);
  layer(0.9 * alpha, () => {
    const gold = '#ffc567';
    c.rotate(t * 0.031);
    tracery(0, -38, 322, t * 0.27, gold, 0.61);
    for (let j = 0; j < 48; j++) {
      const k = j * 17.45;
      const len = (j % 4 === 0 ? 142 : 14) + noise(k) * 35;
      c.save();
      c.translate(0, -38);
      c.rotate((tau * j) / 48);
      poly([-6, -335, 0, -335 - len, 6, -335, 0, -352], j % 4 === 0 ? '#ffc361' : '#f56e39');
      c.restore();
    }
  });
  ellipse(0, -38, 267, 267, '#100314');
  for (let i = 0; i < 190; i++) {
    const a = (tau * i) / 190 + 0.055 * t,
      r = 264 + 8 * noise(i * 26.1);
    glow(
      Math.cos(a) * r,
      Math.sin(a) * r - 38,
      27 + 57 * noise(i + 0.82),
      '#f8310c',
      (0.4 + 0.25 * Math.sin(a * 22 + t * 5)) * alpha
    );
  }
  ring(0, -38, 267, 5, '#ff6e19');
  ring(0, -38, 268, 2, '#ffedab');
  glint(
    267 * Math.cos(-1.93 + 0.46 * t),
    267 * Math.sin(-1.93 + 0.46 * t) - 38,
    422,
    '#ff8611',
    alpha * (0.55 + 0.4 * Math.sin(2 * t)),
    0.05
  );
  c.restore();
}
function title(t) {
  camera('castle', 1.02 + t * 0.026, 0.5, 0.5);
  wash('#0a020f', 0.81);
  vignette(0.82);
  emblem(t);
  embers(t + 2, '#fb641a', 265, -0.8, 1.6);
  layer(smooth(0.05, 0.53, t), () => {
    fill(
      gradient(0, 240, 0, 900, [
        [0, '#07020a00'],
        [0.36, '#06020acc'],
        [0.59, '#09020bd7'],
        [1, '#09020b00'],
      ])
    );
    c.translate(960, 543);
    const scale = 1.38 - 0.38 * out(t / 0.86) + 0.009 * t;
    c.scale(scale, scale);
    const label = '붉은 일식의 성채';
    const textStyle = gradient(0, -102, 0, 92, [
      [0, '#ffe1a6'],
      [0.21, '#fffbe2'],
      [0.42, '#ffd375'],
      [0.5, '#d57d38'],
      [0.54, '#ffce69'],
      [0.79, '#ffd492'],
      [1, '#ab4418'],
    ]);
    c.shadowColor = '#26000b';
    c.shadowBlur = 26;
    type(label, 0, 7, 178, 8, '#6c220e', serif, 900, 'center', 17);
    type(label, 0, 4, 178, 8, '#9b500f', serif, 900);
    type(label, 0, -1, 178, 8, textStyle, serif, 900);
    c.shadowBlur = 0;
    layer(
      0.88,
      () => {
        const x = mix(-1090, 1090, smooth(0.64, 2.31, t));
        const gloss = gradient(x - 250, -160, x + 250, 60, [
          [0, '#fffcd400'],
          [0.52, '#fff2cfce'],
          [0.97, '#ffb45100'],
        ]);
        type(label, 0, -1, 178, 8, gloss, serif, 900);
      },
      true
    );
    const reveal = out((t - 0.29) / 0.69);
    layer(reveal, () => {
      for (let sign of [-1, 1]) {
        poly([sign * 30, 128, sign * 735 * reveal, 131, sign * 30, 134], '#ecbe64');
        diamond(sign * 606 * reveal, 131, 6, '#fbce8c');
      }
      diamond(0, 131, 12, '#fff0a9');
      type('CITADEL OF THE BLOOD ECLIPSE', 0, 202, 40, 11, '#ffe4a8', roman, 600, 'center', 4);
    });
    glint(-526, -75, 210, '#ffb659', peak(t - 1.02, 0.24));
    glint(433, 36, 190, '#ffa440', peak(t - 1.75, 0.21));
  });
  wash('#fff2d3', 1 - smooth(0, 0.58, t));
  wash('#060109', smooth(4.05, 4.92, t));
}
export async function render(frame) {
  const t = frame / fps;
  c.save();
  c.imageSmoothingQuality = 'high';
  fill('#06020a');
  if (frame < 84) castle(t);
  else if (frame < 144) demon(t - 3.5);
  else if (frame < 480) {
    const i = Math.floor((frame - 144) / 84),
      f = (frame - 144) % 84,
      hero = heroes[i];
    if (f < 16) gaze(f / fps, hero);
    else if (f < 54) charge((f - 16) / fps, hero);
    else impact((f - 54) / fps, hero);
  } else if (frame < 576) gathering(t - 20);
  else if (frame < 648) {
    const src = await load('/nave/' + String(frame - 576).padStart(3, '0') + '.jpg');
    c.drawImage(src, 0, 0, W, H);
    wash('#090410', 1 - out((t - 24) / 0.34));
  } else title(t - 27);
  c.restore();
  return screen;
}
