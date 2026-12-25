import { VESPER_BREATH, VESPER_SCALE } from '../../data/vesper';
import { eclipse } from './Anatomy';
import { Ink, ink } from './Ink';
import { lichAura } from './Lich';
import { wheel } from './Spells';
import { bossFrame, layouts, vesperWingStroke, type IllustratedKind } from './BossFrames';
import type { BossPose, FistPose } from './Pose';

function draw(d: Ink, art: HTMLImageElement, kind: IllustratedKind, frame: number, dy = 0): void {
  const { width, height, columns, feet } = layouts[kind];
  d.c.drawImage(
    art,
    (frame % columns) * width,
    Math.floor(frame / columns) * height,
    width,
    height,
    -width / 4,
    dy - feet / 2,
    width / 2,
    height / 2
  );
}

// The open-jaw cel supplies the two wings, torso and neck independently.
// Rotate the neck about the same vertebra that anchors the beam.
function drawVesperBreath(d: Ink, art: HTMLImageElement, stroke: number, neckAngle: number) {
  const { width, height, feet } = layouts.vesper;
  const { pivotX, pivotY } = VESPER_BREATH;
  // Masks and pivots in native atlas pixels, ordered back to front.
  d.at(-width / 4, -feet / 2, 0, () => {
    const part = (mask: string, x = 0, y = 0, angle = 0, scale = 1) => {
      d.at(x, y, angle, () => {
        d.c.translate(-x, -y);
        d.c.clip(new Path2D(mask));
        d.c.drawImage(art, width, height, width, height, 0, 0, width, height);
      }, scale);
    };
    const span = 1 - stroke * 0.2;
    part('M335 228 L369 179 L389 76 H610 V278 L409 277 L405 302 L390 297 Q380 221 335 228 Z',
      399, 298, 2 * stroke, span);
    part('M42 335 H199 L216 370 L289 323 L307 327 L312 334 L323 317 L334 307 L350 297 L349 275 L368 290 L381 292 L377 274 L395 298 L406 301 L407 279 H428 V316 L435 322 L436 332 L431 343 L425 352 V516 H42 Z');
    part('M421 283 V314 Q421 321 430 321 Q412 326 414 335 Q413 344 424 346 L424 438 H660 V277 H421 Z',
      width / 2 + 2 * pivotX, feet + 2 * pivotY, neckAngle);
    part('M55 72 H379 V161 L322 235 L316 259 L351 291 Q364 303 356 313 Q343 322 333 308 L325 319 L313 334 L307 326 L224 366 L204 342 L191 332 H55 Z',
      347, 302, -1.08 * stroke, span);
  }, 0.5);
}

function incantation(d: Ink, t: number, x: number, y: number, color: string, r = 13) {
  const pulse = Math.sin(t * 17);
  d.glow(x, y, r * 2 + 3 * pulse, color, 0.7);
  d.glow(x, y, r + 2 * pulse, '#ffefcd', 0.4);
}

// The giant's hands are independent targets. Their trajectory and charge
// indicator follow the simulation even when a hit freezes the torso.
export function ironHand(d: Ink, art: HTMLImageElement, h: FistPose, surge: boolean) {
  const broken = h.state === 'broken';
  const exposed = h.state === 'embedded';
  const charge = h.state === 'windup' || h.state === 'sweep_windup';
  const color = exposed ? '#ffe45b' : '#ff5a16';
  if (charge || exposed) d.glow(0, 3, 45, color, 0.8);
  d.c.save();
  if (broken) d.c.globalAlpha *= 0.68;
  draw(d, art, 'ignis', broken ? 3 : 2, 8);
  d.c.restore();
  if (broken) return;
  if (charge) {
    const sweep = h.state === 'sweep_windup';
    const a = h.windup;
    d.glow(sweep ? -26 : -7, sweep ? 0 : 15, 20 + 20 * a, color, 0.5 + 0.5 * a);
    // Trace the individual knuckle plates, following the painted silhouette.
    const edge = sweep
      ? 'M-13 -27 Q-22 -26 -24 -19 M-28 -20 Q-35 -15 -35 -8 L-37 2 Q-37 7 -30 9 M-28 4 Q-29 13 -22 16'
      : 'M-36 2 Q-36 7 -30 9 M-29 7 Q-28 14 -22 16 M-21 16 L-20 21 Q-16 26 -12 26 M-11 24 L-10 29 Q-6 33 1 29 L6 24';
    d.stroke(edge, '#ff5416', 2.5 + a * 2.5);
    d.stroke(edge, a > 0.76 ? '#fffece' : '#ffb42f', 1 + a * 1.4);
  }
  if (exposed || surge) d.glow(-7, 8, 33, color, exposed ? 0.76 : 0.27);
  d.c.fillStyle = ink;
  d.c.fillRect(-33, -46, 66, 7);
  d.c.fillStyle = exposed ? '#fff377' : '#ff7036';
  d.c.fillRect(-32, -45, 64 * h.hp, 5);
}

export function illustrate(d: Ink, p: BossPose, art: HTMLImageElement) {
  const { kind, t, state, phase } = p;
  if (kind === 'corona' || kind === 'malakor') return;
  const frame = bossFrame(p);
  if (kind === 'lich') {
    const { bob, color, lift } = lichAura(d, p);
    d.at(0, bob * 3 - lift * 5, 0, () => {
      draw(d, art, kind, frame);
      if (state === 'raise_dead') {
        incantation(d, t, 59, -190, color, 10 + 7 * lift);
        d.at(0, -5, 0, () => wheel(d, -t * 2.4, 41 + 35 * lift, color, 9), 1, 0.24);
      } else if (state === 'soul_volley') {
        incantation(d, t, 111, -143, color, 12 + 14 * lift);
      } else if (state === 'grave_curse') {
        incantation(d, t, 71, -56, color, 7 + 12 * lift);
        d.at(71, -56, 0, () => wheel(d, t * 3.4, 10 + 20 * lift, color));
      } else if (state === 'phase2_roar') {
        incantation(d, t, 10, -160, '#c253ff', 15);
      }
    });
    return;
  }
  const stone = kind === 'gargoyle' && frame === 7;
  const azure = kind === 'gargoyle' && p.azure;
  const energy = azure ? '#3cceff' : '#ff3357';
  if (kind === 'archdemon') eclipse(d, 4, -181, 69, t, '#ff3b25');
  if (kind === 'gargoyle') d.glow(0, -72, 107, energy, stone ? 0.25 : 0.57);
  if (phase > 1 && !('tongue' in p)) {
    d.glow(0, -76, 114, kind === 'vesper' || kind === 'ossian' ? '#a853ff' : '#ff3123', 0.57);
  }
  d.c.save();
  if (azure) d.c.filter = 'hue-rotate(219deg) saturate(1.55)';
  else if (kind === 'griffin' && p.enthralled) d.c.filter = 'hue-rotate(62deg) saturate(1.35)';
  else if (kind === 'vesper' && phase === 2 && frame !== 7) d.c.filter = 'hue-rotate(45deg)';
  if (kind === 'vesper' && frame === 4) drawVesperBreath(d, art, vesperWingStroke(p) ?? 0, p.neckAngle ?? 0);
  else draw(d, art, kind, frame, kind === 'ignis' ? 13 : 0);
  d.c.restore();

  switch (p.kind) {
    case 'mimic': {
      if (p.tongue <= 8) break;
      const reach = Math.max(22, p.tongue);
      const path = `M20 -64 C${reach * 0.41} -76 ${reach * 0.69} -35 ${reach} -48`;
      d.stroke(path, ink, 13);
      d.stroke(path, '#b81545', 10);
      d.stroke(path, '#ff7f93', 3);
      d.oval(reach, -48, 7, 6, '#ee345f', ink, 1.3);
      break;
    }
    case 'gargoyle':
      if (state === 'stone_break') {
        d.at(0, -60, 0, () => {
          d.c.globalAlpha = 0.75 + 0.25 * Math.sin(25 * t);
          for (const crack of [
            'M4 -53 L-9 -27 L-3 -21 L-13 -1 L-7 1 L-23 28',
            'M-11 -5 L9 -15 L21 3 L16 14 L29 36',
            'M-5 -20 L-27 -25 L-38 -39',
          ]) {
            d.stroke(crack, energy, 5);
            d.stroke(crack, '#fff1ad', 1.6);
          }
          incantation(d, t, 0, -13, energy, 29);
        });
      } else if (stone) d.glow(0, -60, 54, energy, 0.16);
      break;
    case 'cerberus':
      if (frame === 6) {
        const mouths = [
          [74, -127],
          [48, -97],
          [92, -86],
        ];
        const [x, y] = mouths[Math.floor(t / 0.24) % 3];
        incantation(d, t, x, y, '#ff660e', 18);
      }
      break;
    case 'chimera':
      if (frame === 6) incantation(d, t, 94, -124, '#6bff42', 19);
      if (frame === 5) incantation(d, t, 93, -129, '#ff423b', 15);
      break;
    case 'vesper':
      if (frame === 4 && state !== 'wing_charge') {
        const { pivotX, pivotY, mouthX, mouthY } = VESPER_BREATH;
        d.at(pivotX, pivotY, p.neckAngle ?? 0, () => {
          incantation(d, t, mouthX / VESPER_SCALE - pivotX, -mouthY / VESPER_SCALE - pivotY, '#4ae5ff', 23);
        });
      }
      break;
    case 'crimson_dragon':
      if (frame === 3 && state === 'breath_windup') {
        const charge = p.windup ?? 0.5;
        incantation(d, t, 56, -142, '#ff6814', 18 + 12 * charge);
        d.glow(12, -96, 38 + 14 * charge, '#ff8e24', 0.45 + 0.35 * charge);
      } else if (frame === 4 && state === 'breath_fire') {
        incantation(d, t, 102, -62, '#ff8220', 26);
      } else if (frame === 7) {
        incantation(d, t, 36, -158, '#ff5c18', 24);
      }
      if (phase >= 2) {
        for (let i = 0; i < 10; i++) {
          const k = (t * 0.92 + i * 0.37) % 1;
          const ex = -80 + ((i * 43) % 168) + Math.sin(t * 4 + i) * 14;
          const ey = -40 - k * 140;
          d.glow(ex, ey, 4.5, i % 2 ? '#ff9d32' : '#ff4614', Math.sin(k * Math.PI) * 0.85);
        }
      }
      break;
    case 'ossian': {
      const color = frame === 5 ? '#ffad28' : phase === 2 ? '#bb78ff' : '#33ffff';
      if (frame === 4 || frame === 5) incantation(d, t, 24, -55, color, 26);
      if (frame < 3) d.glow(17 + p.lookX * 5, -58 + p.lookY * 5, 12, color, 0.56);
      if (p.barrier > 0)
        d.at(2, -59, t, () => {
          d.c.globalAlpha *= p.barrier;
          for (let i = 0; i < 6; i++)
            d.at(0, 0, (i * Math.PI) / 3, () => {
              d.stroke('M-39 -68L39 -68', '#e6f9ff', 2.5);
              d.jewel(0, -68, 5, color);
            });
        });
      break;
    }
    case 'ignis':
      if (p.open) {
        d.glow(-42, -70, 69, '#ff4c05', 0.76);
        incantation(d, t, -42, -70, '#ffde39', 25);
        d.oval(-42, -70, 45 + 3 * Math.sin(t * 9), 50 + 3 * Math.sin(t * 9), null, '#fff0ac', 1.7);
      }
      if (p.flash) d.glow(-42, -70, 85, '#fff1c8', 1);
      for (let i = 0; i < 12; i++) {
        const k = (t * 0.84 + i * 0.372) % 1;
        const x = 32 + Math.cos(t * 3 + i) * 47;
        d.glow(x, -217 - k * 86, 3, '#ff9732', Math.sin(k * Math.PI));
      }
      break;
    case 'archdemon':
      if (frame === 0 || frame === 1) incantation(d, t, 16, -150, '#ff3915', 16);
      break;
  }
}
