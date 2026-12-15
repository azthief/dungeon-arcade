import type { MidBossPose } from './Pose';
import { Ink, bone, gold, obsidian, ink, steel } from './Ink';
import { beastLeg, featherWing, wing } from './Anatomy';

const ember = ['#ff9b52', '#a53d2d', '#51202c', '#230f22'];
const violet = ['#eb83bb', '#9a367a', '#51265b', '#29142f'];
const sky = ['#f1fcff', '#aedbeb', '#517aab', '#1e264c'];

// Heads and jaws have separate pivots so that a single Cerberus head
// can breathe without the other two snapping to the same pose.
function muzzle(d: Ink, palette: string[], color: string, open: number, t: number, lion: boolean): void {
  d.at(0, 0, 0, () => {
    const points = lion ? 13 : 8;
    for (let i = 0; i < points; i++) {
      d.at(-6, 0, 0.8 + (i * 4.36) / (points - 1), () => {
        const tip = 26 + (i % 3) * 4 + Math.sin(t * 6 + i) * 2.3;
        d.poly([5, -8, tip * 0.85, -7, tip, 1, tip * 0.64, 6, 6, 10], d.grad(28, -6, -18, 5, palette), ink, 1.45);
      });
    }
    d.path('M-18 0L-22 -25L-6 -16L3 -19L14 -14L16 -5L27 0L24 7L4 17L-12 13Z', d.metal(-21, 36, palette));
    d.path('M-16 -17L-10 -12L-15 -6Z', color, null);
    d.path('M-6 -9L8 -6L13 -11L11 -3L4 -2Z', color);
    d.glow(7, -5, 11, color);
    d.stroke('M3 -6L9 -5', '#fff3bf', 1.7);
    d.at(2, 8, open, () => {
      d.path('M-5 0Q9 9 23 4L21 10Q1 17 -9 6Z', d.metal(0, 14, palette));
      d.poly([14, 7, 20, -2, 20, 7], bone[0], ink, 1.3);
      d.stroke('M0 5L10 6', color, 2.6);
    });
    d.path('M1 1L23 -1L27 5L10 6L1 4Z', d.metal(-2, 10, bone), ink, 1.4);
    d.poly([19, -1, 29, -2, 24, 4], ink);
    d.poly([10, 5, 16, 5, 13, 14], bone[0], ink, 1.2);
    d.poly([2, 4, 7, 5, 5, 10], bone[0], ink, 1.1);
    if (lion) d.jewel(0, -14, 6, color);
  });
}

function eagle(d: Ink, t: number, casting: boolean): void {
  d.path(
    'M-11 -10L-38 -4L-28 0L-39 13L-25 11L-32 26L-12 18L-7 31L9 18L22 26L19 7L23 -3L16 -14L-2 -24L-25 -28Z',
    d.metal(-27, 49, sky)
  );
  d.path('M-31 5L-11 -4L-22 9L-10 4L-14 16L-3 9L-5 -10Z', '#e7fcff', null);
  d.stroke('M-17 -16L-6 -11L-10 -23L5 -15', '#fffada', 2);
  d.path('M1 -10L20 -7L13 0L6 -2Z', '#13daff');
  d.oval(11, -5, 2, 3, '#152846', null);
  d.glow(12, -5, 12, '#71eaff');
  d.at(9, 4, casting ? 0.51 : 0.15 + Math.sin(t * 6) * 0.06, () => {
    d.path('M0 0L23 0L17 7L4 10Z', d.metal(0, 11, gold));
  });
  d.path('M12 2Q18 -9 30 -3Q42 0 33 15L28 6L12 6Z', d.metal(-6, 18, gold));
  d.stroke('M20 -2L29 0L34 4', '#fff6aa', 1.6);
  d.path('M-15 -16L-26 -34L-6 -22L0 -32L8 -18L22 -14L13 -8Z', d.metal(-32, 26, gold));
  d.jewel(3, -17, 5, '#47eeff');
}

function serpent(d: Ink, t: number, venom: boolean): void {
  const x = venom ? 19 : -69 + Math.sin(t * 4) * 8,
    y = venom ? -130 : -102 + Math.sin(t * 6) * 10;
  const line = `M-36 -42C-110 -54 -101 -144 ${x} ${y}`;
  d.stroke(line, ink, 16);
  d.stroke(line, '#13584c', 12);
  d.stroke(line, '#81d457', 4);
  d.at(x, y, venom ? 0.1 : 0.4, () => {
    d.path(
      'M-13 -7L-18 -23L-6 -18L-2 -24L3 -15Q22 -16 25 -4L11 5L0 11L-14 6Z',
      d.metal(-23, 36, ['#e6ff9c', '#63c66e', '#1e6153', '#152241'])
    );
    d.path('M1 -9L13 -6L9 -2L3 -3Z', '#fffc68', ink, 1.3);
    d.poly([7, 0, 23, -4, 15, 6, 32, 11, 11, 10], ink);
    d.poly([12, 0, 17, -1, 16, 6], bone[0], null);
    d.stroke('M15 6L31 3L36 0M31 3L36 6', '#ff5c88');
    if (venom) d.glow(24, 5, 28, '#6eff29');
  });
}

export function beast(d: Ink, p: MidBossPose): void {
  const { kind, t, state } = p;
  const bird = kind === 'griffin',
    dog = kind === 'cerberus',
    chimera = kind === 'chimera';
  const skin = bird ? sky : dog ? ember : violet;
  const color = bird ? '#49e4ff' : dog ? '#ff6217' : '#ff47a5';
  const running = p.moving || state === 'hound_pounce';
  const stride = t * (running ? 13 : 3.6);
  const y = -45 + Math.sin(stride) * 2;
  if (chimera) {
    serpent(d, t, state === 'serpent_venom');
    d.at(-11, y - 15, -0.06, () => wing(d, 0.79, Math.sin(t * 6), color, obsidian, true), -1, 1);
  } else {
    const ty = -64 + Math.sin(t * 5) * 12;
    const tail = `M-30 ${y}C-74 -18 -53 ${ty + 16} -84 ${ty}`;
    d.stroke(tail, ink, 10);
    d.stroke(tail, skin[1], 6);
    if (dog) d.flame(-84, ty, 1, t, color);
    else d.at(-85, ty, -1.3, () => d.path('M-5 -2L-3 -22L7 -13L7 0Z', d.metal(-25, 27, gold)));
  }
  if (bird) d.at(15, y - 12, 0.45, () => featherWing(d, Math.sin(t * 8 - 0.6)), -0.86, 0.86);
  const legs = (near: boolean) => {
    for (const front of [true, false]) {
      const phase = stride + (front === near ? 0 : Math.PI);
      const reach = Math.sin(phase) * (running ? 13 : 1) + (near ? 3 : -5);
      const foot = (near ? 0 : -7) - Math.max(0, Math.cos(phase)) * (running ? 15 : 1);
      beastLeg(
        d,
        (front ? 25 : -34) + (near ? 0 : -8),
        y + 4,
        reach,
        foot,
        front,
        near,
        near ? skin : obsidian,
        bird ? gold : steel
      );
    }
  };
  legs(false);
  d.at(0, y, 0, () => {
    d.path(
      'M-57 -4Q-48 -29 -16 -23Q12 -42 34 -22Q50 -13 41 11Q27 25 4 16L-34 18Q-58 17 -57 -4Z',
      d.metal(-30, 55, skin)
    );
    for (let i = 0; i < 5; i++)
      d.at(-38 + i * 13, -20 - Math.sin(i * 0.55) * 4, -0.3, () => {
        d.poly([-9, 0, -13, -13, 6, 0, 10, 17, 0, 28, -9, 12], d.metal(-15, 44, obsidian));
        d.stroke('M-7 1L2 5L7 13', color, 1.5);
      });
    d.path('M-6 -28L4 -30L1 21L-11 20Z', d.metal(-30, 50, gold));
    d.jewel(-3, -3, 9, color);
  });
  legs(true);
  if (!bird)
    d.at(-35, y + 3, -0.35, () => {
      d.path('M-19 1Q-14 -24 7 -17L18 -4L8 1L-1 -5L-12 5Z', d.metal(-17, 22, obsidian));
      d.stroke('M-15 -6L-2 -14L11 -10', gold[1], 1.6);
      d.jewel(-2, -8, 6, color);
      d.stroke('M-9 7L-2 2L-7 12M3 9L8 5', skin[2], 1.5);
    });
  if (bird) {
    d.at(-4, y - 16, -0.25, () => featherWing(d, Math.sin(t * (state === 'gale_flap' ? 15 : 7))), -1.04, 1.04);
    d.limb(23, y + 2, 39, y - 35, 19, 14, sky);
    d.at(41, y - 37 + Math.sin(t * 5) * 2, state === 'storm_swoop' ? 0.31 : 0, () =>
      eagle(d, t, state === 'thunder_call')
    );
  } else if (dog) {
    for (const [index, x, dy] of [
      [0, 17, -62],
      [2, 59, -36],
      [1, 31, -5],
    ]) {
      const a = t * 6 + index * 1.8;
      const fire = state === 'tri_breath' && Math.cos(t * 9 - index * 2) > 0;
      d.limb(13, y - 5, x, y + dy, 15, 12, skin);
      d.at(
        x + (fire ? 8 : 0),
        y + dy + Math.sin(a) * 3,
        -0.18 + index * 0.13,
        () => {
          d.flame(-8, -14, 0.78, t + index, color);
          muzzle(d, skin, color, fire ? 0.62 : 0.12 + 0.08 * Math.sin(a), t + index, false);
          if (fire) d.glow(25, 7, 20, '#ff9933');
        },
        0.84
      );
    }
  } else {
    d.at(10, y - 53 + Math.sin(t * 4) * 3, -0.18, () => {
      d.horn(-6, -8, -1.5, 0.86);
      d.path('M-11 17L-16 -5L0 -16L15 -8L20 11L11 15L7 26L2 13Z', d.metal(-16, 40, bone));
      d.path('M0 -6L11 -4L7 1L4 0Z', color);
      d.horn(-7, -8, -0.8, 0.72);
    });
    const roar = state.startsWith('lion_roar');
    d.at(
      45,
      y - 19 + Math.sin(t * 5) * 2,
      roar ? -0.37 : 0,
      () => muzzle(d, skin, color, roar ? 0.61 : 0.15, t, true),
      1.08
    );
  }
}
