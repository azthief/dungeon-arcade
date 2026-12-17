// All five films share a clock with their scores.
import {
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
  embers,
  bolt,
  birds,
} from '../film/canvas.js';

import { stories } from './stories.js';

let hero, story;
export async function init(id) {
  hero = id;
  story = stories[id];
  const urls = { castle: '/opening/art/castle.webp', dawn: '/art/dawn.webp' };
  if (id === 'mage') {
    urls.portrait = '/portraits/mage.png';
    urls.archmage = '/procession/mage.webp';
  } else {
    for (const shot of ['a', 'b', 'c']) urls[shot] = '/art/' + id + shot + '.webp';
  }
  await Promise.all(
    Object.entries(urls).map(async ([k, url]) => {
      art[k] = await load(url);
    })
  );
  await document.fonts.ready;
}
function rayFan(x, y, t, spread, strength, angle = 0, color = '#ffe7ac') {
  layer(
    strength,
    () => {
      c.translate(x, y);
      const shafts = gradient(0, 0, 0, 1540, [
        [0, color + 'b0'],
        [0.35, color + '58'],
        [1, color + '00'],
      ]);
      for (let i = 0; i < 32; i++) {
        const k = i * 17.91;
        layer(0.09 + 0.106 * (0.5 + 0.5 * Math.sin(1.4 * t + k)), () => {
          c.rotate(angle + spread * ((noise(k) - 0.5) * 2 + 0.029 * Math.sin(t * 0.74 + k)));
          const w = 5 + noise(k + 1) ** 3 * 230;
          poly([-9, -8, 11, -8, w, 1620, -w, 1620], shafts);
        });
      }
    },
    true
  );
}

// Voronoi fracture of the eclipse. Each shard starts in an exact tessellation
// of the disc, then spins about its own centre and projects through a pinhole.
function fracture() {
  const seeds = Array.from({ length: 102 }, (_, i) => {
    const r = Math.sqrt(noise(3 * i + 1)) * 129,
      a = noise(3 * i + 2) * tau;
    return [r * Math.cos(a), r * Math.sin(a)];
  });
  const disc = Array.from({ length: 96 }, (_, i) => [
    Math.cos((tau * i) / 96) * 130,
    Math.sin((tau * i) / 96) * 130,
  ]);
  return seeds
    .map(([x, y], i) => {
      let pts = disc;
      for (const [u, v] of seeds) {
        const dx = u - x,
          dy = v - y;
        const dist = ([px, py]) => (px - (x + u) / 2) * dx + (py - (y + v) / 2) * dy;
        const clipped = [];
        for (let j = 0; j < pts.length; j++) {
          const a = pts[j],
            b = pts[(j + 1) % pts.length];
          const da = dist(a),
            db = dist(b);
          if (da <= 0) clipped.push(a);
          if (da <= 0 !== db <= 0) {
            const f = da / (da - db);
            clipped.push([mix(a[0], b[0], f), mix(a[1], b[1], f)]);
          }
        }
        pts = clipped;
      }
      const theta = Math.atan2(y, x),
        speed = 110 + noise(i + 734) * 310;
      return {
        points: pts.map(([a, b]) => [a - x, b - y]),
        x,
        y,
        vx: Math.cos(theta) * speed,
        vy: Math.sin(theta) * speed,
        start: 0.95 + Math.hypot(x, y) * 0.0014 + noise(i) * 0.07,
        depth: 170 + noise(i + 55) * 570,
        spin: noise(i + 43) * 11 - 5.5,
      };
    })
    .sort((a, b) => a.depth - b.depth);
}
const shards = fracture();
function breakingSun(t) {
  for (const part of shards) {
    const { points, x, y, vx, vy, start, depth, spin } = part;
    const dt = Math.max(0, t - start);
    const z = 900 - depth * dt;
    if (z < 85) continue;
    const near = 1 / (1 - (dt * depth) / 900);
    const px = 960 + (x + vx * dt) * near,
      py = 244 + (y + (vy - 65) * dt + dt * dt * 208) * near;
    const a = dt * spin,
      b = dt * (spin + 3.13);
    const crack = smooth(start - 0.61, start - 0.07, t);
    layer(smooth(1.18, 0.58, dt) * smooth(0.09, 0.54, t), () => {
      c.translate(px, py);
      c.rotate(a);
      const outline = [];
      for (const [u, v] of points) {
        const d = 900 / (z + u * Math.sin(b));
        outline.push(u * Math.cos(b) * d, v * d);
      }
      poly(outline, Math.cos(b) > 0 ? '#190812' : '#872b14');
      layer(crack, () => {
        poly([...outline, ...outline.slice(0, 2)], '#ffc275', 0.24 + crack * 0.88);
        if (dt > 0) poly(outline.slice(0, 4), '#ffeda2', 2 * near);
      });
    });
  }
}
function prologue(t) {
  const reveal = smooth(1.05, 1.86, t);
  const z = 1.014 + 1.91 * (1 - smooth(-1.45, 2.45, t)) + 0.077 * smooth(1.9, 4, t);
  const dy = (1 - reveal) * Math.min((z - 1) * 170, 228);
  camera(
    'castle',
    z,
    0.5,
    0.226,
    () => {
      if (t > 1.06) layer(reveal, () => c.drawImage(art.dawn, 0, 0, W, H));
      const x = 960,
        y = 244 + reveal * 131;
      glow(x, y, 180 + reveal * 511, '#ff5b0b', 0.44 * (1 - reveal));
      glow(x, y, 182 + 558 * smooth(0.91, 1.32, t), '#fff19a', smooth(0.74, 1.12, t) * (1 - 0.85 * reveal));
      breakingSun(t);
      glint(x, y, 570, '#ffc25b', peak(t - 1.07, 0.21), -0.12);
      rayFan(x, y, t, 1.38, 0.38 * reveal);
      glow(960, 780, 131, '#ffcc6a', 0.33 + 0.12 * Math.cos(6 * t));
    },
    0,
    0,
    dy
  );
  if (t > 1.4) birds((t - 1.41) * 1.1, '#282042');
  embers(t, '#ffa44d', 100, 1.2, 1.05);
  wash('#ffeac5', 0.79 * peak(t - 1.385, 0.178));
  vignette(0.62);
  wash('#0f0311', 1 - smooth(0, 0.38, t));
}

// Silk, leaves and feathers turn edge-on in the wind. A change in depth
// alters their scale, speed and flight path together.
function drift(t, kind, count = 54, wind = 1) {
  const feather = kind === 'feather';
  const palette = {
    feather: ['#fff9f6', '#e8c6f7'],
    rose: ['#e82c3b', '#6d0824'],
    green: ['#ceee76', '#77902e'],
    ash: ['#352039', '#0b0b17'],
    lily: ['#fffbea', '#e9badf'],
  }[kind];
  for (let i = 0; i < count; i++) {
    const k = i * 11.527;
    const life = frac(noise(k) + t * (0.07 + 0.11 * noise(k + 6)) * Math.abs(wind));
    const distance = 1.81 + noise(k + 11) * 1.64 - life * 1.51;
    const z = 1 / distance;
    const x = 960 + (wind / Math.abs(wind)) * (life - 0.5) * 3350 + 44 * z * Math.sin(k + t * 2.6);
    const y = 540 + z * ((noise(k + 1) - 0.5) * 3000 + 260 * life + 86 * Math.sin(k + 3 * life));
    if (x < -200 || x > W + 200 || y < -160 || y > H + 160) continue;
    const roll = 2.8 * k + 3 * t;
    const tilt = Math.cos(roll * noise(k + 3));
    const scale = z * (0.12 + 1.25 * noise(k + 5) ** 3) * (feather ? 1.7 : 1);
    layer(0.88 * smooth(0, 0.15, life) * smooth(1, 0.8, life), () => {
      c.translate(x, y);
      c.rotate(k * 0.6 + 1.3 * Math.sin(t * 1.7 + k) + t * 1.4);
      c.scale(scale * (feather ? 1.6 : 1), scale * (0.05 + 0.95 * Math.abs(tilt)));
      const [a, b] = tilt > 0 ? palette : [palette[1], palette[0]];
      c.fillStyle = gradient(-10, 0, 11, 0, [
        [0, b],
        [1, a],
      ]);
      c.beginPath();
      c.moveTo(-23, -3);
      c.bezierCurveTo(-14, -10, 4, -15, 22, 4);
      c.quadraticCurveTo(8, 9, 2, 5);
      c.quadraticCurveTo(-11, 9, -23, -3);
      c.fill();
      if (feather) {
        c.beginPath();
        c.moveTo(-26, -2);
        c.quadraticCurveTo(-4, -7, 20, 4);
        c.lineWidth = 0.98;
        c.strokeStyle = '#ffffe8';
        c.stroke();
        poly([-8, 1, -3, 11, 2, 9], '#efd9fd');
      }
    });
  }
}
// A clutch of motes leaves an object, hesitates and is caught in the updraft.
function souls(t, x, y, w, height, wind, color, n = 133) {
  for (let i = 0; i < n; i++) {
    const k = 22 * i + 1.1;
    const g = frac(noise(k) + t * (0.12 + 0.18 * noise(k + 9)));
    const u = x + w * (noise(k + 1) - 0.5) + wind * g + g * (85 * Math.cos(k + g * 6) + 45 * Math.sin(t + k));
    const v = y - height * g * (0.65 + 0.47 * g) - 60 * noise(k + 2);
    const r = 0.58 + noise(k + 3) ** 3 * 4.7;
    const a = Math.sin(g * Math.PI) * (0.74 + 0.23 * Math.cos(t * 6.8 + k));
    layer(
      a,
      () => {
        glow(u, v, r * 7, color, 0.84);
        ellipse(u, v, r * 0.73, r * 1.13, '#fffbea');
        if (i % 21 === 0) glint(u, v, 42, color, peak(g - 0.58, 0.068), -0.6);
      },
      true
    );
  }
}
function windVeil(t, x, y, dx, dy, col, amount) {
  layer(
    amount,
    () => {
      c.translate(x, y);
      c.rotate(Math.atan2(dy, dx));
      const len = Math.hypot(dx, dy);
      for (let i = 0; i < 15; i++) {
        c.save();
        const phase = t * 1.7 + i;
        c.translate(0, Math.sin(phase * 0.4) * 56);
        const j = frac(0.17 * t + noise(i));
        const gradientLine = gradient(0, 0, len, 0, [
          [0, col + '00'],
          [j, col + '9a'],
          [1, col + '00'],
        ]);
        c.beginPath();
        c.moveTo(0, 2 * i);
        c.bezierCurveTo(len * 0.26, 125 * Math.sin(phase * 0.6), len * 0.67, 148 * Math.cos(phase * 0.8), len, 0);
        c.lineWidth = 0.55 + noise(i * 19) * 1.65;
        c.strokeStyle = gradientLine;
        c.stroke();
        c.restore();
      }
    },
    true
  );
}
function candles(t) {
  for (const [x, y, h] of [
    [1192, 770, 36],
    [1275, 697, 53],
    [1364, 622, 45],
    [1892, 627, 43],
  ]) {
    const bright = 0.64 + 0.13 * Math.sin(x + t * 21) + 0.15 * Math.cos(t * 13);
    glow(x, y, h * 2.8, '#ff8a16', bright * 0.8);
    layer(
      bright,
      () => {
        c.beginPath();
        c.moveTo(x, y + 11);
        c.quadraticCurveTo(x + 10, y, x + 3 * Math.sin(9 * t + x), y - h * bright);
        c.quadraticCurveTo(x - 12, y + 1, x, y + 11);
        c.fillStyle = '#ffe286';
        c.fill();
      },
      true
    );
  }
}
function lightPath(t, start, x, y, X, Y, col) {
  const p = clamp((t - start) / 0.95);
  const k = Math.sin(p * Math.PI);
  if (k < 0.001) return;
  const xx = mix(x, X, p),
    yy = mix(y, Y, p);
  glow(xx, yy, 55, col, k);
  glint(xx, yy, 133, col, k, -0.24);
}
// The last point on Leonis's star chart is absent until the answering note.
const stars = [[-242, 18], [-115, -152], [3, -26], [186, -97], [122, 154]];
function chart(t, complete) {
  const gold = '#ffd284';
  for (const r of [278, 303, 315]) ring(0, 0, r, r === 303 ? 3 : 1, gold);
  layer(0.72, () => {
    c.rotate(t * 0.037);
    for (let i = 0; i < 120; i++) {
      c.rotate(tau / 120);
      poly([0, 302, 0, i % 10 ? 291 : 279], gold, i % 10 ? 1 : 3);
      if (!(i % 10)) diamond(0, 315, 7, gold);
    }
    for (const tilt of [-0.48, 0.48]) {
      layer(0.43, () => {
        c.rotate(tilt);
        c.scale(1, 0.51);
        ring(0, 0, 278, 2, story.color);
      });
    }
  });
  for (const [i, [x, y]] of stars.entries()) {
    const age = t - 0.35 - 0.56 * i;
    const a = smooth(-0.28, 0, age);
    const last = i === stars.length - 1;
    if (last) ring(x, y, 22, 1.7, gold);
    if (last && !complete) break;
    if (i) {
      const [u, v] = stars[i - 1];
      poly([u, v, mix(u, x, a), mix(v, y, a)], story.color, 2.4);
    }
    const size = last ? 148 : 72;
    glow(x, y, size, story.color, 0.6 * a);
    glint(x, y, size * (1 + peak(age, 0.21)), gold, a, t * 0.13);
    if (last) rayFan(x, y, t, 2.9, peak(age, 0.64) * 0.7);
  }
}
function constellation(t, shot) {
  const p = smooth(-0.7, 6.6, t);
  camera('dawn', 1.35 - 0.25 * p, 0.64, 0.42);
  wash('#051a2b', shot === 2 ? 0.26 : 0.87);
  if (shot === 2) {
    rayFan(960, 366, t, 1.35, 0.42);
    birds(t, '#341f32');
    const h = 1150 - p * 329;
    const w = h * art.archmage.width / art.archmage.height;
    const x = 1335 - w / 2;
    const y = 1010 - h * (0.80 + 0.2 * p);
    ellipse(1335, 1001, 317, 30, '#160c16ad');
    c.drawImage(art.archmage, x, y, w, h);
    const originX = x + w * 0.81;
    const originY = y + h * 0.12;
    const release = out(t / 4.2);
    const sx = originX - release * 1090;
    const sy = originY - release * 68 - 130 * Math.sin(Math.PI * release);
    glint(sx, sy, 177, '#ffce65', 0.99, -0.35);
    glow(sx, sy, 265, story.color, 0.39);
    windVeil(t, sx, sy, 588, 86, story.color, 0.48);
    meadow(t, -1);
    return;
  }
  for (let i = 0; i < 300; i++) {
    const x = noise(i + 3) * W, y = noise(i + 718) * H;
    const radius = 1.5 + 1.2 * Math.sin(i + t * 1.8);
    ellipse(x, y, radius, radius, i % 3 ? '#cfedffba' : '#ffc870bd');
  }
  if (shot === 1) {
    const size = 1224 + p * 100;
    c.drawImage(art.portrait, -110 - 55 * p, -18 - 42 * p, size, size);
    fill(gradient(680, 0, 1550, 0, [[0, '#051a2b00'], [0.48, '#051a2b'], [0.65, '#051a2b'], [1, '#051a2b00']]));
  }
  layer(1, () => {
    c.translate(shot === 1 ? 1400 : 960, 444);
    const scale = shot === 1 ? 1 + p * 0.12 : 1.56 - p * 0.43;
    c.scale(scale, scale);
    c.rotate((0.5 - p) * 0.32);
    chart(t, shot === 1);
  });
}

function first(t) {
  const p = smooth(-1.75, 7, t);
  switch (hero) {
    case 'paladin':
      camera(
        'a',
        1.33 - 0.304 * p,
        0.45,
        0.41,
        () => {
          rayFan(228, 133, t, 0.55, 0.66, -0.86);
          lightPath(t, 0.75, 445, 445, 688, 401, '#ffad3b');
          glow(665, 519, 135, '#ff4908', 0.24 + 0.15 * Math.sin(t * 4));
          glint(1348, 367, 51, '#ffe9a5', peak(t - 2.75, 0.38), -0.41);
          const f = smooth(1.3, 4.1, t);
          glow(665, 415, 243, '#ffaa22', 0.48 * f);
          layer(f, () => souls(t, 661, 421, 299, 437, 122, '#ffa647', 105));
        },
        0,
        -104 * (1 - p),
        63 * (1 - p)
      );
      drift(t, 'rose', 18, 1.27);
      break;
    case 'mercenary':
      camera(
        'a',
        1.057 + 0.156 * (1 - p),
        0.43,
        0.32,
        () => {
          rayFan(728, 182, t, 0.65, 0.44, -0.42);
          const blaze = smooth(1, 5.9, t);
          for (const [i, x] of [970, 1265, 1560].entries()) {
            const q = smooth(0.58 + i * 0.4, 4.8, t);
            glow(x, 544 - i * 19, 520, '#ffa35c', 0.14 + blaze * 0.37);
            layer(q, () => souls(t, x, 720, 344, 830, 282, '#ffd288', 91));
          }
          windVeil(t, 771, 621, 1132, -341, '#ffcb8a', 0.66 * blaze);
          glint(479, 299, 44, '#ffcf65', peak(t - 3.54, 0.35), -0.51);
        },
        0,
        (1 - p) * 143 - p * 29,
        (1 - p) * 26
      );
      break;
    case 'witchhunter':
      camera(
        'a',
        1.04 + 0.233 * p,
        0.373,
        0.491,
        () => {
          const pulse = 0.34 + peak(t - 1.19, 0.161) * 0.66 + 0.31 * peak(t - 3.98, 0.24);
          glow(672, 565, 283, '#e91130', pulse);
          glow(987, 445, 134, '#fb103f', pulse * 0.38, 2.55);
          glint(765, 553, 98, '#ff3616', pulse, -0.21);
          layer(smooth(1.1, 1.43, t) * smooth(4.61, 2.16, t), () =>
            souls(t, 755, 625, 120, 368, -195, '#ff1837', 79)
          );
          rayFan(218, 337, t, 0.78, 0.25, -0.53);
          lightPath(t, 3.53, 970, 441, 1143, 415, '#838aff');
        },
        0,
        54 * p,
        -68 * p
      );
      drift(t, 'ash', 22, -1.6);
      break;
    case 'cleric':
      camera(
        'a',
        1.025 + 0.18 * p,
        0.34,
        0.3,
        () => {
          candles(t);
          const lift = smooth(2.4, 5.88, t);
          glow(818, 840, 150, '#ffb344', lift * 0.7);
          glint(816, 840, 179, '#ffcf5b', lift * 0.8, -0.21);
          glint(682, 454, 28, '#fff6bf', peak(t - 2, 0.57));
          rayFan(1376, 354, t, 0.33, 0.55 + lift * 0.37, 0.78, '#fff6de');
          layer(lift, () => souls(t, 1516, 730, 278, 731, -165, '#ffefb1', 92));
        },
        0,
        102 * p,
        35 * p
      );
      drift(t, 'lily', 21, 0.85);
      break;
  }
}
function second(t) {
  const p = smooth(-1.8, 7.1, t);
  if (hero === 'paladin') {
    camera(
      'b',
      1.061 + 0.165 * (1 - p),
      0.47,
      0.43,
      () => {
        rayFan(635, 279, t, 0.63, 0.71, -0.57);
        for (const [j, x] of [281, 441, 598, 789, 884, 957].entries()) {
          glint(x, [365, 664, 644, 703, 669, 762][j], 189, '#ffca6e', peak(t - 1.48 - 0.37 * j, 0.29), -0.12);
        }
        glow(1378, 477, 165, '#ff8420', 0.72 * smooth(3.48, 5.33, t));
        glint(1376, 479, 182, '#ffc74a', peak(t - 4.89, 0.36));
        layer(smooth(1, 3.1, t), () => souls(t, 703, 793, 911, 533, 233, '#ffdc74'));
      },
      0,
      62 - 116 * p,
      26 * (1 - p)
    );
    drift(t, 'rose', 64, 1.65);
  } else if (hero === 'mercenary') {
    const j = peak(t - 0.34, 0.12) * Math.sin(t * 42) * 8;
    camera(
      'b',
      1.04 + 0.212 * p,
      0.54,
      0.644,
      () => {
        rayFan(775, 286, t, 0.48, 0.47, -0.31);
        for (const [n, x, y] of [
          [0, 912, 676],
          [0.15, 1147, 676],
          [0.56, 1028, 811],
        ]) {
          const f = peak(t - 2.14 - n, 0.18);
          glint(x, y, 240, '#ffca71', f, -0.37);
          glow(x, y, 117, '#ffaa4e', f * 0.56);
        }
        layer(0.81, () => souls(t, 270, 739, 370, 364, 40, '#ffaf4e', 37));
      },
      0,
      -69 * p,
      j - 63 * p
    );
    drift(t, 'green', 26, 0.75);
  } else if (hero === 'witchhunter') {
    const q = smooth(3.92, 6.76, t);
    camera(
      'b',
      1.028 + 0.11 * p + 0.51 * q,
      0.836,
      0.39,
      () => {
        const a = 0.24 + 0.7 * peak(t - 1.5, 0.38) + 0.57 * peak(t - 4.69, 0.38);
        glow(1606, 415, 91, '#ff1441', a);
        glint(1606, 420, 126, '#ff183c', a, -0.33);
        rayFan(1546, 302, t, 0.59, 0.31, 0.77);
        windVeil(t, 408, 711, 1266, -297, '#a2c6ff', 0.2 + 0.26 * q);
      },
      0,
      -169 * q,
      27 * p
    );
    layer(0.68, () => birds(t * 1.04, '#1e162a'));
    drift(t, 'ash', 28, -1.62);
  } else {
    camera(
      'b',
      1.42 - 0.396 * p,
      0.545,
      0.454,
      () => {
        const lift = 0.67 + 0.31 * Math.sin(2.5 * t);
        rayFan(1198, 101, t, 0.71, 0.67 + 0.31 * lift, 0.21);
        glow(1198, 87, 594, '#ffca65', 0.24 + 0.29 * lift);
        for (let j = 0; j < 7; j++) {
          const q = t - 0.43 * j;
          const x = 122 + 280 * j;
          const v = peak(q - 2.39, 0.51);
          glint(x, 460 - 156 * Math.cos(j), 150, '#ffe8f6', v, -0.34);
          souls(t, x, 798, 158, 998, (960 - x) * 0.69, '#fcceff', 48);
        }
        windVeil(t, 311, 900, 888, -767, '#ffd18c', 0.47);
        windVeil(t, 1625, 779, -445, -692, '#f8d5ff', 0.37);
      },
      0,
      -33 * (1 - p),
      -103 * (1 - p)
    );
    drift(t, 'feather', 83, -1.18);
  }
}

// A separate plane of backlit grass passes the lens as it pulls away.
function meadow(t, wind) {
  for (let i = 0; i < 148; i++) {
    const k = i * 43.84;
    const d = 0.24 + 0.84 * noise(k + 1);
    const x = frac(noise(k) + t * wind * 0.009 * d) * 2300 - 190;
    const h = (50 + noise(k + 3) * 181) * d * (0.25 + (0.84 * Math.abs(x - 960)) / 960);
    const sway = wind * (0.29 + 0.28 * Math.sin(t * 2 + x * 0.004) + noise(k + 2) * 0.33);
    layer(0.81, () => {
      c.translate(x, 1100);
      c.rotate(sway);
      c.fillStyle = gradient(0, 0, 0, -h, [
        [0, '#140e1a'],
        [0.7, '#624323'],
        [1, '#ffda74'],
      ]);
      c.beginPath();
      c.moveTo(-6 * d, 0);
      c.quadraticCurveTo(-2, -h * 0.59, sway * h * 0.48, -h);
      c.quadraticCurveTo(5, -h * 0.57, 6 * d, 0);
      c.fill();
    });
  }
}
function leap(t) {
  const p = out(t / 1.56);
  const q = smooth(1, 7.91, t);
  camera(
    'c',
    1.084 + 0.37 * (1 - p) + 0.234 * q,
    0.58,
    0.38,
    () => {
      rayFan(1587, 444, t, 0.68, 0.61, 0.94);
      const charge = 0.46 + 0.35 * Math.cos(3.2 * t);
      glow(310, 158, 175, '#197dff', charge);
      glint(286, 160, 184, '#70caff', charge, -0.26);
      for (const b of [0, 0.61, 1.88, 3.43, 4.69]) {
        const pulse = peak(t - b, 0.12);
        bolt(279, 154, 0, 142 + 71 * Math.sin(b * 2), t, pulse, 12, '#71afff');
        bolt(286, 152, 26, 401, t, pulse * 0.76, 13, '#639eff');
      }
      windVeil(t, 1307, 546, -1496, 207, '#74a2ff', 0.49);
      windVeil(t, 324, 151, -512, 177, '#bdeaff', 0.74);
      lightPath(t, 2.5, 1090, 126, 1274, 148, '#abefff');
    },
    0.054 * (1 - p) - q * 0.019,
    -244 * (1 - p) + q * 130,
    133 * (1 - p) - q * 37
  );
  layer(
    0.52 * (1 - p) + 0.16,
    () => {
      for (let i = 0; i < 127; i++) {
        const k = i * 7.26;
        const x = 2600 * frac(noise(k) - t * (1 + noise(k + 5))) - 370;
        const y = noise(k + 1) * 1520 - 100 - x * 0.18;
        const w = 260 + noise(k + 2) * 267;
        if (Math.abs(y - 439) < 271) continue;
        poly([x, y, x - w, y + w * 0.18 - 2, x - w * 0.82, y + w * 0.18 + 1], '#b3dcff');
      }
    },
    true
  );
  drift(t, 'ash', 69, -2.38);
}
function third(t) {
  const p = smooth(-1.33, 8.93, t);
  if (hero === 'witchhunter') return leap(t);
  if (hero === 'cleric') {
    camera(
      'c',
      1.28 - 0.274 * p,
      0.51,
      0.29,
      () => {
        rayFan(1494, 332, t, 0.76, 0.51, 0.61);
        for (const strike of [0.11, 1.62, 3.98]) {
          const pulse = peak(t - strike, 0.413);
          glow(1812, 220, 234, '#ffbe53', pulse * 0.61);
          glint(1651, 370, 218, '#ffd582', pulse, -0.34);
          glint(614, 547, 106, '#d281ff', peak(t - strike - 0.62, 0.36), -0.27);
        }
        layer(0.72, () => souls(t, 797, 661, 162, 423, 373, '#ffeac3', 41));
      },
      0,
      52 * (1 - p),
      62 * (1 - p)
    );
    layer(0.86, () => {
      c.translate(570, -108);
      c.scale(0.64, 0.64);
      birds(t * 0.86, '#fffde6');
    });
    drift(t, 'lily', 91, -1.32);
    return;
  }
  const rider = hero === 'paladin';
  const wind = rider ? -1 : 1;
  const [x, y] = rider ? [1627, 259] : [1188, 375];
  camera(
    'c',
    1.34 - 0.326 * p,
    rider ? 0.56 : 0.71,
    0.48,
    () => {
      rayFan(x, y, t, 0.63, 0.68, 0.31);
      glint(x, y, 285, '#ffc66b', 0.63 + 0.22 * Math.cos(t * 4), -0.18);
      if (rider) {
        lightPath(t, 0.59, 511, 235, 602, 296, '#ffdd9d');
        glint(1714, 475, 99, '#ffd06e', peak(t - 3.12, 0.31), -0.28);
        glint(1597, 793, 152, '#ffe98a', 0.64 + 0.19 * Math.sin(t * 7));
      } else {
        lightPath(t, 0.98, 1386, 286, 1312, 410, '#ffce77');
        glint(1217, 528, 94, '#ffe1a3', peak(t - 2.94, 0.29), -0.42);
      }
      windVeil(t, 944 + 1050 * wind, 690, -1432 * wind, -90, '#fff7c2', 0.17);
    },
    0,
    (rider ? -24 : -249) * (1 - p),
    116 * (1 - p)
  );
  layer(0.77, () => {
    c.translate(rider ? 305 : -162, -24);
    c.scale(0.72, 0.71);
    birds(t * 0.83, '#391f31');
  });
  meadow(t, wind);
  drift(t, rider ? 'rose' : 'green', 91, wind * 1.22);
}

// Each final seal is drawn in local coordinates. The outer orbit writes
// clockwise, then a reflection travels across the gilded chapter name.
function seal(t) {
  const a = out(t / 1.17),
    ink = story.color;
  const metal = gradient(-15, -77, 15, 73, [
    [0, '#f5ca81'],
    [0.36, '#ffffe4'],
    [0.6, ink],
    [1, '#bc7441'],
  ]);
  const trace = tau * a;
  ring(0, 0, 108, 1.5, metal, -tau / 4, trace - tau / 4);
  ring(0, 0, 99, 3, metal, tau / 4 - trace, tau / 4);
  for (let i = 0; i < Math.floor(80 * a); i++) {
    layer(0.84, () => {
      c.rotate((i * tau) / 80);
      diamond(0, -104, i % 5 === 0 ? 3.8 : 1.4, ink);
      if (i % 10 === 0) diamond(0, -118, 6.4, metal);
    });
  }
  if (hero === 'mage') {
    for (const tilt of [-0.64, 0.64]) {
      layer(1, () => {
        c.rotate(tilt + t * 0.14);
        c.scale(1, 0.41);
        ring(0, 0, 82, 4, metal);
        ellipse(82, 0, 5, 12, ink);
      });
    }
    diamond(0, 0, 32, metal);
    poly([-44, 0, 0, -12, 44, 0, 0, 12], metal);
    diamond(0, 0, 11, '#075965');
  } else if (hero === 'paladin') {
    for (let i = 0; i < 12; i++) {
      layer(1, () => {
        c.rotate((i * tau) / 12);
        const edge = i % 2 === 0 ? -86 : -69;
        poly([0, edge, -10, -39, 0, -45, 10, -39], metal);
        poly([0, edge, 0, -45, 10, -39], '#ae5d30');
      });
    }
    ring(0, 0, 36, 3, metal);
    ellipse(0, 0, 30, 30, metal);
  } else if (hero === 'mercenary') {
    for (let i = -1; i <= 1; i++) {
      layer(1, () => {
        c.rotate(i * 0.56);
        c.translate(0, -14 - Math.abs(i) * 11);
        const shape = [0, -49, 17, -36, 17, 36, 0, 49, -17, 36, -17, -36, 0, -49];
        poly(shape, '#1c1219');
        poly(shape, metal, 4);
        ring(0, -28, 4, 2, ink);
        diamond(0, 8, 15, metal);
      });
    }
    diamond(0, 65, 9, ink);
  } else if (hero === 'witchhunter') {
    c.fillStyle = metal;
    c.beginPath();
    c.arc(0, 0, 71, -1.35, 1.35, true);
    c.arc(32, 0, 71, 1.8, -1.8, false);
    c.fill();
    layer(1, () => {
      c.translate(29, 0);
      c.rotate(0.25);
      diamond(0, 0, 37, metal);
      c.rotate(tau / 4);
      diamond(0, 0, 25, ink);
    });
  } else {
    for (const side of [-1, 1]) {
      layer(1, () => {
        c.scale(side, 1);
        for (let i = 0; i < 4; i++) {
          const x = 24 + i * 12,
            y = 27 - i * 6;
          poly([20, 43, x + 16, y, x + 23, y - 11, x + 18, y + 6], metal);
        }
      });
    }
    for (let i = 0; i < 4; i++) {
      layer(1, () => {
        c.rotate((tau * i) / 4);
        const end = i === 2 ? -81 : -58;
        poly([0, end, -16, end + 17, -7, end + 24, -7, 0, 7, 0, 7, end + 24, 16, end + 17], metal);
      });
    }
    ellipse(0, 0, 15, 15, '#421575');
    ring(0, 0, 15, 3, metal);
    diamond(0, 0, 7, ink);
  }
  glint(108 * Math.sin(trace), -108 * Math.cos(trace), 167, ink, smooth(1.57, 0.64, t), -0.25);
}
function finale(t) {
  const gold = '#ffd992';
  const a = smooth(-0.5, 0.52, t);
  wash('#0c0715', 0.76 * a);
  layer(a, () => {
    glow(960, 345, 293, story.color, 0.206);
    layer(1, () => {
      c.translate(960, 345);
      const z = 0.79 + 0.21 * out(t / 0.98);
      c.scale(z, z);
      seal(t);
    });
    for (const side of [-1, 1]) {
      const w = 418 * out(t / 0.87);
      layer(1, () => {
        c.translate(960, 345);
        c.scale(side, 1);
        poly([138, 0, 166, -2, 154 + w, 0, 166, 2], gold);
        diamond(138 + w, 0, 4.6, gold);
        diamond(157 + w, 0, 2.7, gold);
      });
    }
    layer(smooth(0.14, 0.72, t), () => {
      c.shadowBlur = 19;
      c.shadowColor = '#050108';
      const letters = gradient(0, 498, 0, 645, [
        [0, '#e3b783'],
        [0.36, '#fff7db'],
        [0.57, '#fff2cf'],
        [1, '#d78a48'],
      ]);
      type(story.title, 968, 575 + (1 - out(t / 0.87)) * 38, 103, 13, letters, serif, 800, 'center', 3);
      glint(491 + 927 * smooth(0.39, 1.98, t), 610, 128, story.color, 0.53 * peak(t - 1.25, 0.51), -0.17);
    });
    layer(smooth(0.38, 1.08, t), () => {
      type(story.name, 962, 714, 42, 6, '#fff3dd', serif, 600, 'center', 2);
      type(story.en, 964, 780, 25, 8, story.color, roman, 500);
      diamond(960, 856, 8, gold);
      for (const dx of [-36, 36]) diamond(960 + dx, 856, 3, gold);
    });
  });
}
function caption(t, i) {
  const [ko, en] = story.lines[i];
  const start = i === 0 && hero === 'cleric' ? 1.42 : 0.36;
  const end = i === 2 ? 4.64 : 5.71;
  const a = smooth(start, start + 0.43, t) * smooth(end, end - 0.41, t);
  layer(a, () => {
    fill(
      gradient(0, 619, 0, H, [
        [0, '#08040b00'],
        [0.61, '#06020cd3'],
        [1, '#03020aea'],
      ])
    );
    c.translate(0, (1 - a) * 14);
    c.shadowColor = '#030108';
    c.shadowBlur = 9;
    type(ko, 962, 866, 51, 3, '#fff7e3', serif, 800, 'center', 3);
    type(en, 960, 936, 31, 1.44, '#ffdeaa', roman, 500, 'center', 1.5);
  });
}

export async function render(frame) {
  const t = frame / fps;
  c.save();
  c.imageSmoothingQuality = 'high';
  fill('#06020a');
  if (t < 4) prologue(t);
  else {
    const i = Math.min(2, Math.floor((t - 4) / 6)),
      u = t - (4 + i * 6);
    if (hero === 'mage') constellation(u, i);
    else [first, second, third][i](u);
    vignette(0.54);
    if (t >= 20.12) finale(t - 20.63);
    embers(t, story.color, 101, hero === 'witchhunter' ? -2.41 : 0.96, 0.9);
    caption(u, i);
  }
  for (const [cut, tint, duration] of [
    [4, '#fff1d5', 0.24],
    [10, hero === 'mercenary' ? '#190b15' : story.color, 0.19],
    [16, hero === 'witchhunter' ? '#b5d9ff' : '#fff4e4', 0.253],
  ]) {
    wash(tint, 0.87 * peak(t - cut, duration));
  }
  wash('#030108', smooth(22.97, 23.94, t));
  c.restore();
  return screen;
}
