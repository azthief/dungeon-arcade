import type Phaser from 'phaser';
import { STAGE1_CONFIG } from '../../data/stage1';
import { VESPER_EYE } from '../../data/vesper';
import { boltPath, type Point } from '../fx/Bolt';
import type { Ink } from './Ink';
import type { StormEyePose } from './Pose';
import { flare } from './Spells';

export const vesperArt = { bolt: 'vesper_bolt', trail: 'vesper_trail', burst: 'vesper_burst' } as const;
const { rx, ry } = VESPER_EYE;
const { walkMinY, walkMaxY, screenWidth } = STAGE1_CONFIG;
const half = screenWidth / 2;
const tau = Math.PI * 2;

function source(scene: Phaser.Scene, key: string) {
  return scene.textures.exists(key) ? scene.textures.get(key).getSourceImage() as HTMLImageElement : undefined;
}

// The clock and coordinates come from the host. No random particle history
// is needed to pause, interrupt or join the storm while it is moving.
function lightning(d: Ink, from: Point, to: Point, seed: number, color: string, weight: number) {
  const points = boltPath(from, to, seed);
  const path = new Path2D('M' + points.join('L'));
  for (const i of [3, 7, 12, 19, 22]) {
    if (!points[i]) break;
    const [x, y] = points[i];
    const side = i % 2 ? -1 : 1;
    const dx = side * (18 + 35 * Math.abs(Math.cos(i + seed)));
    path.addPath(new Path2D('M' + boltPath(points[i], [x + dx, y + 38], seed + i).join('L')));
  }
  for (const [width, tint] of [[16, color + '27'], [7, color + '81'], [3, color], [1.4, '#efffff']] as const) {
    d.c.lineWidth = weight * width;
    d.c.strokeStyle = tint;
    d.c.stroke(path);
  }
}

// The rim, safety test and moving arrows all use the same projected ellipse.
function sanctuary(d: Ink, t: number, active: boolean) {
  const c = d.c;
  d.at(0, 0, 0, () => {
    const pool = c.createRadialGradient(0, 0, 0, 0, 0, rx);
    pool.addColorStop(0, '#61351056');
    pool.addColorStop(0.72, '#ffae2033');
    pool.addColorStop(0.94, '#ffba38a0');
    pool.addColorStop(1, '#fffccd');
    d.oval(0, 0, rx, rx, pool, '#58250b', 6);
    d.oval(0, 0, rx, rx, null, '#ffb030', 5);
    d.oval(0, 0, rx, rx, null, '#fffadd', 2.5);
    d.oval(0, 0, rx - 17, rx - 17, null, '#ffe896cc', 2);
    d.oval(0, 0, rx - 23, rx - 23, null, '#ffbc5f99', 1.3);
    for (let i = 0; i < 32; i++) {
      d.at(0, 0, tau * i / 32 + t * 0.38, () => {
        if (i % 4 === 0) {
          d.path('M82 0L102 -6L111 0L102 6Z', '#fff4ac', '#c86c07', 1.6);
          d.poly([96, 0, 103, -3, 107, 0, 103, 3], '#99500c', null);
        } else {
          d.stroke('M99 -3L106 0L99 3', '#fff6ba', 2.4);
        }
      });
    }
    d.at(0, 0, -t * 0.26, () => {
      for (let i = 0; i < 8; i++) {
        d.at(0, 0, i * tau / 8, () => {
          d.path('M20 0L50 -9L79 0L50 9Z', '#ffd45444', '#ffe590b5', 1.5);
          d.stroke('M50 -9L69 -28L50 9', '#ffeab59e', 1.2);
        });
      }
    });
  }, 1, ry / rx);
  // A shield in the centre distinguishes shelter from an incoming strike.
  d.glow(0, -4, 39, '#ffaa22', 0.52);
  d.path('M0 -26Q10 -18 20 -18L18 0Q17 11 0 21Q-17 11 -18 0L-20 -18Q-10 -18 0 -26Z',
    d.metal(-20, 40, ['#381820', '#895216', '#411923']), '#ffedab', 2.2);
  d.path('M0 -19L14 -12L12 2L0 14L-12 2L-14 -12Z', '#ffb644', '#fff4ba', 1);
  d.path('M0 -19L14 -12L12 2L0 14Z', '#ab590e', null);
  d.stroke('M-9 -4H9M0 -12V7', '#fffadb', 3);
  for (let i = 0; i < 20; i++) {
    const a = i * 2.4 + t * 0.52;
    const u = (i * 0.618 + t * 0.86) % 1;
    const x = rx * Math.cos(a), y = ry * Math.sin(a);
    d.at(x, y, 0, () => {
      c.globalAlpha *= Math.sin(u * Math.PI);
      d.stroke('M0 0V' + -(active ? 66 : 44) * u, d.grad(0, 0, 0, -55 * u, ['#ffd37caa', '#ffb63700']), 4);
      flare(d, 0, -50 * u, 4, '#ffb52f');
    });
  }
}

export function stormFloor(scene: Phaser.Scene, d: Ink, eye: StormEyePose, phase: number) {
  const c = d.c;
  const x = eye.x - eye.centerX, y = eye.y;
  const t = eye.elapsedMs / 1000;
  const active = eye.elapsedMs >= eye.warningMs;
  const charge = Math.min(1, eye.elapsedMs / eye.warningMs);
  const color = phase === 2 ? '#ad59ff' : '#328aff';
  const burst = source(scene, vesperArt.burst);
  const trail = source(scene, vesperArt.trail);
  c.save();
  c.fillStyle = d.grad(0, 70, 0, 415, ['#0306261a', '#110c3d90', '#070d32a0', '#13174845']);
  c.fillRect(-half, 66, screenWidth, walkMaxY - 66);
  // Cut an actual hole out of the storm, including the lightning trails.
  const field = new Path2D();
  field.rect(-half, 0, screenWidth, walkMaxY + 12);
  field.ellipse(x, y, rx, ry, 0, 0, tau);
  c.clip(field, 'evenodd');
  c.fillStyle = d.grad(0, walkMinY - 10, 0, 196, [color + '00', color + '44', '#340c7270', color + '35']);
  c.fillRect(-half, walkMinY - 10, screenWidth, 196);
  c.globalCompositeOperation = 'lighter';
  // Forks form in the clouds first, then make contact across the bridge.
  for (let i = 0; i < 9; i++) {
    const step = t * 2.7 + i * 0.618;
    const u = step % 1, seed = 1193 * Math.floor(step) + i * 431;
    const sx = (i + 0.5) * screenWidth / 9 - half + 29 * Math.sin(seed);
    const gy = y + 67 * Math.sin(5 * seed);
    const sy = active ? gy : 165 + 116 * charge + 22 * Math.sin(seed);
    // Never put a visible descending bolt through the protective dome.
    if (Math.abs(sx - x) < rx + 25) continue;
    d.at(sx, sy, 0, () => {
      c.globalAlpha = (active ? 1 : 0.54 * charge) * (0.08 + 0.7 * (1 - u) ** 2);
      lightning(d, [64 * Math.sin(seed * 3), -sy], [0, 0], seed, color, 1.1);
      if (!active) return;
      d.at(0, 0, 0, () => d.glow(0, 0, 1, color, 0.89), 58, 26);
      if (burst) d.at(0, 0, -Math.PI / 2, () => c.drawImage(burst, -19, -52, 148, 94));
      d.at(0, 0, 0, () => flare(d, 0, 0, 26, '#9bdeff'), 1.4, 0.49);
      for (let j = 0; j < 8; j++) {
        const spread = (j - 3.5) * 18;
        const lift = 18 + 56 * Math.abs(Math.cos(j + seed));
        d.at(spread * u, -lift * 4 * u * (1 - u), Math.atan2(lift * (2 * u - 1), spread), () => {
          d.path('M-8 0L0 -1.3L4 0L0 1.3Z', '#eafcff', null);
        });
      }
    });
  }
  for (let i = 0; i < 27; i++) {
    const dir = i % 2 ? 1 : -1;
    const f = (t * (active ? 1.35 : 0.62) + i * 0.382) % 1;
    const px = dir * (f * (screenWidth + 248) - half - 124);
    const py = walkMinY + 10 + (i * 67 % 148);
    d.at(px, py, 0.09 * Math.sin(i + t * 2), () => {
      c.globalAlpha = Math.sin(Math.PI * f) * (active ? 0.8 : 0.19 + charge * 0.27);
      d.glow(0, 0, 47, color, 0.64);
      if (trail) c.drawImage(trail, -159, -14, 165, 28);
      else lightning(d, [-130, -6], [0, 0], i, color, 0.6);
    }, dir, 1);
  }
  c.restore();
  d.at(x, y, 0, () => sanctuary(d, t, active));
}

// A separate foreground pass keeps the near rim readable under the feet
// of a full party, without tinting the characters or masking their actions.
export function stormSky(scene: Phaser.Scene, d: Ink, eye: StormEyePose) {
  const c = d.c;
  const t = eye.elapsedMs / 1000;
  const active = eye.elapsedMs >= eye.warningMs;
  const moving = eye.fromX !== eye.toX;
  const progress = active ? 1 - (eye.elapsedMs - eye.warningMs) / eye.durationMs : eye.elapsedMs / eye.warningMs;
  const x = eye.x - eye.centerX, y = eye.y;
  const gold = '#ffd567';
  c.save();
  for (let i = 0; i < 80; i++) {
    const px = ((i * 137 + t * 165) % (screenWidth + 70)) - half - 35;
    const py = 86 + (i * 319 + t * 555) % 354;
    if (Math.abs(px - x) < rx && py > y - 128) continue;
    c.globalAlpha = 0.06 + 0.18 * (i % 7) / 7;
    c.strokeStyle = '#bbcaff';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(px, py);
    c.lineTo(px + 9, py + 27);
    c.stroke();
  }
  c.restore();
  d.at(x, y, 0, () => {
    const dome = c.createRadialGradient(0, -10, 33, 0, -10, rx);
    dome.addColorStop(0, '#fff6bc00');
    dome.addColorStop(0.78, '#ffcb460a');
    dome.addColorStop(1, '#ffdb6a55');
    const outline = `M-${rx} 0A${rx} 128 0 0 1 ${rx} 0`;
    d.path(outline + `A${rx} ${ry} 0 0 1 -${rx} 0Z`, dome, null);
    d.stroke(outline, d.grad(0, -128, 0, 128, ['#ffe7882b', '#ffe6779f', '#fffcc4']), 1.6);
    const rim = `M-${rx} 0A${rx} ${ry} 0 0 0 ${rx} 0`;
    d.stroke(rim, '#e67910a1', 6);
    d.stroke(rim, '#fffac5', 2);
    for (const side of [-1, 1]) {
      flare(d, side * rx, 0, 9 + 3 * Math.sin(7 * t), '#ffbf18');
    }
    if (moving && Math.abs(eye.toX - eye.x) > 8) {
      d.at(0, 0, 0, () => {
        for (let i = 0; i < 3; i++) {
          d.at(43 + i * 17, 0, 0, () => {
            c.globalAlpha = 0.65 + 0.35 * Math.cos(9 * t - 1.8 * i);
            d.path('M-8 -10L1 -10L12 0L1 10L-8 10L2 0Z', '#fff9ae', '#7e4206', 2);
          });
        }
      }, Math.sign(eye.toX - eye.fromX), 1);
    }
  });

  // Show the instruction below the permanent HUD for the entire cast.
  const fang = source(scene, vesperArt.bolt);
  d.at(0, 130, 0, () => {
    d.path('M-146 -17H146L164 0L146 17H-146L-164 0Z',
      d.grad(0, -17, 0, 34, ['#302541', '#0d1126', '#131427']), '#ca995b', 1.4);
    if (fang) d.pair(() => c.drawImage(fang, 139, -12, 48, 24));
    c.font = 'bold 16px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    c.textAlign = 'center';
    c.fillStyle = gold;
    c.fillText('폭풍의 눈', -96, 5);
    c.fillStyle = '#fffae4';
    c.fillText(!active ? '금빛 원 안으로!' : moving ? '원을 따라 이동!' : '원 안에 머무르세요', 49, 5);
    d.path('M-50 -4L-47 0L-50 4L-53 0Z', gold, null);
    c.fillStyle = '#110e24';
    c.fillRect(-139, 12, 278, 4);
    c.fillStyle = active ? '#9eeaff' : gold;
    c.fillRect(-139, 12, 278 * progress, 3);
    flare(d, -139 + 278 * progress, 13, 7, active ? '#6dceff' : '#ff9f12');
  });
}
