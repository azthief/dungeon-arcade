import Phaser from 'phaser';
import { Ink, gold, ink, steel } from '../boss/Ink';
import { elemental, elementalWake, type Design } from './ElementalWake';
import { eyeSize, eyeTexture, trailTexture } from './CultistEye';
import { houndArt, houndJaw, houndOrbSize, paintHoundTrail } from './HoundOrb';
import { lichArt, lichSkullSize, paintLichTrail } from './LichSkull';
import { ossianArt, ossianSkullSize, ossianSpread, paintOssianTrail } from './OssianSkull';
import { carmillaArt, paintCarmillaBlade, paintCarmillaTrail } from './CarmillaWave';
import { CARMILLA_WEB, carmillaWebSize, isCarmillaWeb, paintCarmillaWeb } from './CarmillaWeb';
import { ignisArt, ignisLayout, paintIgnisSurface, paintIgnisWave } from './IgnisWave';
import { ignisOrbArt, ignisOrbSize, paintIgnisOrbTrail } from './IgnisOrb';
import { ashvaelArt, paintAshvaelBlade, paintAshvaelTrail } from './AshvaelSlash';
import { ASHVAEL_SLASH, CARMILLA_WAVE, IGNIS_ORB } from '../../systems/BossTactics';
import { paintTrapBolt, paintTrapTrail, revealTrapArrow, trapArt } from './TrapArrow';
import { paintWebHead, paintWebTrail, silkTexture, webTexture } from './MagmaWeb';
import { HOUND_ORB, MAGMA_WEB, webSize } from '../../systems/EnemyTactics';

// The opaque head stays on the gameplay coordinate. Its translucent wake pivots
// separately, so a spinning flask or an angled shot never sweeps the trail around.
const soulColors: [string, string, string] = ['#004db0', '#1cf5e5', '#eeffff'];
const palette: Record<Design, [string, string, string]> = {
  dagger: ['#3162a8', '#8fc8ef', '#fff6c1'],
  silver_bolt: ['#2746cf', '#26caff', '#f2ffff'],
  holy_flask: ['#1b5ce0', '#48eeff', '#fff7c4'],
  oil_flask: ['#b8240a', '#ff7b14', '#fff5a6'],
  war_hammer: ['#8c4c18', '#ffcf54', '#fff9d6'],
  trap_arrow: ['#7d1b2e', '#ff4c5e', '#ffe0a8'],
  holy_orb: ['#7425ce', '#d080ff', '#ffec87'],
  cultist_orb: ['#870127', '#ff1435', '#ffb638'],
  boss_shockwave: ['#ad310c', '#ff9418', '#fff5b0'],
  cultist_soul: soulColors,
  soul_orb: soulColors,
  lich_skull: ['#432486', '#1ce6b7', '#d8fff7'],
  ossian_skull: ['#40008c', '#b254ff', '#70f8ff'],
  cursed_coin: ['#8c4608', '#ffba22', '#fff7ba'],
  blood_wave: ['#800028', '#ff1045', '#ffdab1'],
  carmilla_wave: ['#720020', '#ff0b3e', '#ffd796'],
  carmilla_web: ['#28133d', '#79ff23', '#f4ffac'],
  carmilla_snare: ['#380524', '#ff093e', '#ffe197'],
  magma_web: ['#b22e0f', '#ff8b16', '#fff5b9'],
  venom_web: ['#237638', '#78ff13', '#f0ff89'],
  lava_wave: ['#a8120c', '#ff5500', '#ffdd42'],
  ignis_wave: ['#80121b', '#ff510b', '#ffef86'],
  ignis_orb: ['#891911', '#ff610b', '#fff99e'],
  magma_orb: ['#b51122', '#ff590d', '#ffe93b'],
  hound_orb: ['#bd1804', '#ff560b', '#ffeb68'],
  storm_bolt: ['#2c33fe', '#249cff', '#ceffff'],
  eclipse_slash: ['#8c0c97', '#ff1969', '#f8aaff'],
  ashvael_slash: ['#711743', '#ff3518', '#ffe694'],
};
const turn = Math.PI * 2;

function star(d: Ink, x: number, y: number, size: number, color: string) {
  d.at(
    x,
    y,
    0,
    () => {
      d.glow(0, 0, 1.3, color, 0.67);
      d.path('M-1 0Q-.1 -.1 0 -1.5Q.1 -.1 1 0Q.1 .1 0 1.5Q-.1 .1 -1 0', '#ffffed', null);
    },
    size
  );
}

function glass(d: Ink, r: number, colors: string[]) {
  const gradient = d.c.createRadialGradient(-r * 0.25, -r * 0.3, 0, 0, 0, r);
  colors.forEach((c, i) => gradient.addColorStop(i / (colors.length - 1), c));
  d.oval(0, 0, r, r, gradient, ink, 1.3);
}

// Draw a loaded high-res external icon PNG directly onto the HiDPI projectile head when available,
// keeping dropped items, UI icons, and thrown bottles/weapons 100% visually unified.
function drawExternalIconHead(scene: Phaser.Scene, d: Ink, extKey: string, size: number, glowColor?: string, rot = 0): boolean {
  if (!scene.textures.exists(extKey)) return false;
  const src = scene.textures.get(extKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
  if (!src || !('width' in src) || src.width <= 1) return false;
  if (glowColor) d.glow(0, 0, size * 0.62, glowColor, 0.72);
  d.at(0, 0, rot, () => {
    d.c.drawImage(src, -size / 2, -size / 2, size, size);
  });
  return true;
}

function silver(d: Ink, bolt: boolean) {
  if (!bolt) {
    d.glow(2, 0, 13, '#72c8ff', 0.45);
    d.path('M-9 -3.2L3 -4.4L21 0L4 4.4H-10Z', d.grad(0, -4.5, 0, 9, steel), ink, 1.3);
    d.path('M-8 -2.2L3 -3.2L20 0L-8 0Z', '#f0feff', null);
    d.stroke('M-5 1.2H9', '#4a5f96', 1.1);
    d.path('M-20 -2.2H-8V2.2H-20Z', d.metal(-2.2, 4.4, gold), ink, 1.3);
    d.path('M-9 -3L-12 -7.5L-7 -5L-6 4.5L-11 7.5L-9 2Z', d.metal(-7, 14, gold), ink, 1.2);
    d.jewel(-9, 0, 2.8, '#ff365a');
    star(d, 4, -3, 3.4, '#c7feff');
    return;
  }
  d.glow(8, 0, 17, '#2fdaff', 0.82);
  d.path('M-8 0L-15 -5.5L-24 -5.5L-19 0L-24 5.5L-15 5.5Z', d.metal(-5.5, 11, ['#eaffff', '#69c9ff', '#753c98']), '#121836', 1.5);
  d.stroke('M-21 0H17', '#1f225b', 4.2);
  d.stroke('M-21 0H17', '#d6faff', 2.1);
  d.path('M-1 -7.5L11 -4.2L24 0L11 4.2L-1 7.5L4 0Z', d.metal(-6.5, 13, ['#ffffff', '#13c4fe', '#235cc9']), '#132a72', 1.3);
  d.path('M1 -5.2L21 0L7 1.2Z', '#dcfdff', null);
  d.stroke('M-2 0H24', '#ffffff', 1.6);
  d.jewel(5, 0, 3.2, '#3bc4ff');
  star(d, 13, 0, 5.2, '#44cfff');
}

function flask(d: Ink, scene: Phaser.Scene) {
  if (drawExternalIconHead(scene, d, 'ext_icon_holy_water', 34, '#24d2ff')) {
    star(d, -5, -5, 4.2, '#a8f8ff');
    return;
  }
  d.glow(0, 0, 19, '#00c7ff', 0.85);
  d.path(
    'M-4.5 -11V-15H4.5V-11L3.5 -7.5L10 -2L9 7L4 12H-4L-9 7L-10 -2L-3.5 -7.5Z',
    d.grad(-9, -6, 18, 14, ['#ffffff', '#8ce8ff', '#1062d8', '#082568', '#22a8ff']),
    ink,
    1.5
  );
  d.path('M-8.5 0Q-4 2.5 0 0T8.5 0L5.5 9.5H-5.5Z', d.grad(0, 0, 0, 10, ['#f4ffff', '#24f0ff', '#0c76eb']), null);
  d.path('M-5.5 -12H5.5V-7.5H-5.5ZM-7 8L0 10.5L7 8L5 12.5H-5Z', d.metal(-12, 11, gold), ink, 1.2);
  d.stroke('M0 -4.5V6M-3.5 -1H3.5', '#7a3f18', 3.4);
  d.stroke('M0 -4.5V6M-3.5 -1H3.5', '#fff5b0', 1.9);
  d.stroke('M-7.5 -2Q-8.5 2 -6 6', '#ffffffcc', 1.5);
  star(d, -5, -4, 3.6, '#71eaff');
}

function oilJug(d: Ink, scene: Phaser.Scene) {
  if (drawExternalIconHead(scene, d, 'ext_icon_burning_oil', 36, '#ff6a14')) {
    d.glow(0, -13, 14, '#ffae2b', 0.85);
    star(d, 1, -15, 5.2, '#fff5a6');
    return;
  }
  // Ornate gothic firebomb flask with riveted brass cage, swirling amber oil, and roaring cloth wick
  d.glow(0, -4, 21, '#ff5c10', 0.82);
  d.glow(0, -14, 15, '#ffb536', 0.9);
  // Faceted amber glass vessel
  d.path(
    'M-4.5 -10V-13.5H4.5V-10L3.5 -6.5L11 -1L10 7.5L5 12H-5L-10 7.5L-11 -1L-3.5 -6.5Z',
    d.grad(-10, -5, 20, 14, ['#fff0c2', '#e8781f', '#82230e', '#2e0b14', '#c44512']),
    ink,
    1.6
  );
  // Glowing molten oil fill + shimmering liquid wave
  d.path('M-9 1Q-4 3.5 0 1T9 1L6 9.8H-6Z', d.grad(0, 0, 0, 10, ['#fff6b0', '#ff8014', '#b81a08']), null);
  d.stroke('M-7.5 1Q-3 2.5 0 1T7.5 1', '#fff8c8', 1.2);
  // Gothic brass filigree straps & collar
  d.path('M-6 -11H6V-7H-6Z', d.metal(-11, 4, gold), ink, 1.2);
  d.path('M-10.5 3.5H10.5V6H-10.5Z', d.metal(3, 3, ['#ffe598', '#a86526', '#4a2112']), ink, 1.0);
  d.stroke('M-7.5 -2Q-9 2 -6.5 6.5', '#fff4d8cc', 1.6);
  // Twisted soaked cloth wick + multi-layered Molotov flame
  d.path('M-2.2 -10.5Q0 -15 3.5 -13.5Q1.5 -11 -2.2 -10.5Z', '#d6b484', ink, 1);
  d.path('M-4 -13Q-6 -20 1 -24Q7 -19 4 -12Q0 -10 -4 -13Z', d.grad(0, -24, 0, 14, ['#fff9ba', '#ff921a', '#d9220a']), '#8f1708', 1);
  d.path('M-2 -14Q-2 -19 1 -21Q3.5 -18 2 -14Z', '#fffde0', null);
  star(d, 0, -17, 5, '#ffbe38');
}

function hammerHead(d: Ink, scene: Phaser.Scene) {
  if (drawExternalIconHead(scene, d, 'ext_icon_war_hammer', 38, '#ffb938')) {
    star(d, 9, -9, 4.2, '#fff4b8');
    return;
  }
  d.glow(0, 0, 21, '#ffb938', 0.78);
  d.path('M-3 -9H3V16H-3Z', d.metal(-9, 25, ['#c78446', '#7b4120', '#381915']), ink, 1.4);
  d.path('M-16 -15H16L14 -2H-14Z', d.grad(-16, 0, 32, 0, ['#343a54', '#c9daee', '#ffffff', '#6d7e9e', '#262b42']), ink, 1.6);
  d.path('M-16 -15L-19 -8.5L-16 -2H-10V-15ZM16 -15L19 -8.5L16 -2H10V-15Z', d.metal(-15, 13, gold), ink, 1.3);
  d.path('M-4.2 -16H4.2V-1H-4.2Z', d.metal(-16, 15, gold), ink, 1.2);
  d.jewel(0, -8.5, 3.2, '#ff6d1f');
  star(d, 10, -11, 4, '#fff4b8');
}

function trapDart(d: Ink) {
  // Heavy barbed gothic crossbow bolt with crimson feathered fletching & blood-forged broadhead
  d.glow(6, 0, 16, '#ff2e4e', 0.72);
  // Triple crimson-gold fletching vanes
  d.path('M-22 -7L-9 -2.5L-14 0L-9 2.5L-22 7L-17 0Z', d.metal(-7, 14, ['#ff9ca8', '#d91c3e', '#59081b']), ink, 1.3);
  d.stroke('M-19 -5L-12 -2M-19 5L-12 2', '#ffe0a8', 1);
  // Dark-rimmed forged steel shaft with highlight
  d.stroke('M-19 0H14', '#1d0a12', 4.6);
  d.stroke('M-19 0H14', '#a8969e', 2.4);
  d.stroke('M-16 -0.8H13', '#fff0e2', 1.0);
  // Barbed crimson-steel broadhead + gilded collar
  d.path('M2 -2.6H6V2.6H2Z', d.metal(-2.6, 5.2, gold), ink, 1);
  d.path('M3 -7L11 -3.5L23 0L11 3.5L3 7L8 0Z', d.metal(-7, 14, ['#fff4e6', '#ff4764', '#7a0c26', '#2b0510']), ink, 1.4);
  d.path('M6 -4.5L21 0L9 0.5Z', '#ffe8e8', null);
  star(d, 14, 0, 4.4, '#ff7088');
}

function relic(d: Ink) {
  d.glow(0, 0, 26, '#bd56ff', 0.9);
  glass(d, 13.5, ['#ffffff', '#ffec7b', '#9650df', '#582584', '#ffce5a']);
  for (let i = 0; i < 8; i++) {
    d.at(0, 0, (i * turn) / 8, () => {
      if (i % 2) {
        d.path('M-2.2 -11.5L0 -18.5L2.2 -11.5L0 -8Z', '#fff098', '#763666', 1.1);
      } else {
        d.path('M-1.2 0L-3.2 -9L-5.5 -11.5L-2.2 -12.5L0 -21L2.2 -12.5L5.5 -11.5L3.2 -9L1.2 0Z', d.metal(-21, 18, gold), '#54216b', 1.1);
        d.stroke('M0 -2V-17', '#fffde6', 1.8);
      }
    });
  }
  d.oval(0, 0, 8.5, 8.5, null, '#fff1b6', 1.2);
  d.glow(0, 0, 14, '#ff9f23', 0.88);
  star(d, 0, 0, 10.5, '#ffec9a');
}

function eye(d: Ink) {
  // Sinister Blood-Eclipse Demonic Eye-Orb with spiked gothic corona and fiery slit pupil
  d.glow(0, 0, 26, '#ff1249', 0.92);
  d.glow(0, 0, 16, '#8a12cc', 0.55);
  // Spiked obsidian-crimson eclipse halo ring
  for (let i = 0; i < 6; i++) {
    d.at(0, 0, (i * turn) / 6 + 0.28, () => {
      d.path(
        'M-3.5 -11L0 -21L3.5 -11Q0 -8 -3.5 -11Z',
        d.metal(-21, 13, ['#ffbe73', '#d91644', '#380928']),
        ink,
        1.15
      );
    });
  }
  // Dark abyssal outer orb shell
  glass(d, 13.5, ['#ff809a', '#8c0d3d', '#2b0622', '#ff2957']);
  // Swept crimson flame wings flanking the eye
  d.pair(() => {
    d.path('M8 9Q14 0 9 -8L16 -15L14 -7L20 -9L14 2Z', d.metal(-12, 20, ['#ffc078', '#c81442', '#2e0820']), ink, 1.2);
  });
  // Almond-shaped fiery eye sclera & golden-crimson iris
  d.path('M-12.5 0Q0 -11.5 12.5 0Q0 11.5 -12.5 0Z', d.grad(0, -8, 0, 16, ['#ff2a1f', '#ffea75', '#fffde0', '#ff541a']), '#2a051b', 2.2);
  d.oval(0, 0, 6.2, 6.2, d.grad(0, -6, 0, 12, ['#fff8b8', '#ff8c1a', '#b80c32']), '#4f071f', 1.1);
  // Razor vertical slit pupil + twin wet specular glints
  d.path('M0 -7.2Q3.8 0 0 7.2Q-3.8 0 0 -7.2Z', '#140310', null);
  d.oval(-2.2, -2.6, 1.8, 1.8, '#ffffff', null);
  d.oval(2.4, 2.2, 1.0, 1.0, '#fff2c4', null);
  // Luminous inner rim & cross flare
  d.stroke('M-10.5 -1Q0 -9.5 10.5 -1', '#fff5b8', 1.1);
  d.at(0, 0, 0, () => d.glow(0, 0, 1, '#ff9842', 0.62), 34, 2.4);
  star(d, -4, -5, 4.4, '#ffda80');
}

function skull(d: Ink) {
  // Haunting painted Spectral Wraith-Skull engulfed in layered cyan-emerald ghost fire
  d.glow(0, 0, 28, '#02f8eb', 0.9);
  d.glow(-4, 0, 20, '#005eff', 0.58);
  // Sweeping layered ectoplasm ghost-flame mane
  d.path(
    'M-12 12C-24 4 -22 -12 -10 -15L-15 -22L-4 -16L2 -24L5 -15C16 -17 18 -3 14 4L20 -2C19 9 9 12 0 17Z',
    d.grad(-22, -18, 42, 34, ['#04286e', '#0888c4', '#22fff0', '#d4ffff']),
    '#66fffd',
    1.1
  );
  d.path(
    'M-8 10Q-17 0 -9 -10L-3 -17L3 -11Q13 -11 11 2L2 13Z',
    d.grad(-14, -14, 28, 26, ['#0a529c', '#20e8e6', '#ffffff']),
    null
  );
  // Sculpted bone cranium & shadowed brow/jaw
  d.path(
    'M-8 6L-12 2.5L-11 -3.5C-14.5 -17.5 13.5 -18.5 12 -4.5L11 2.5L7.5 6L5.5 13.5L-5.5 12.5Z',
    d.metal(-15, 29, ['#ffffff', '#d8fff8', '#68cbd4', '#39689c', '#182f5c']),
    '#052b47',
    1.65
  );
  // Cranium highlight & cheekbone shadow contour
  d.path('M-7 -9Q-2 -14 6 -10Q2 -11 -5 -7Z', '#ffffff', null);
  d.stroke('M-9 2Q-6 4.5 -5 7M9 2Q6 4.5 5 7', '#235982', 1.3);
  // Hollow blazing eye sockets + trailing ghost flame
  d.pair(() => {
    d.path('M2 -1.5L10 -5.5Q9.5 4.5 4.5 3.5L2 2Z', '#041840', '#1674a8', 0.8);
    d.glow(5.5, -0.5, 6.5, '#38ffff', 0.9);
    d.path('M3.2 0.2L8.2 -2.2L6.2 1.8Z', '#f0ffff', null);
    d.stroke('M2.2 12.2V7.8', '#062c54', 1.4);
  });
  d.stroke('M0 12.8V7.8', '#062c54', 1.4);
  d.path('M0 1.2L-2.4 5.5L2.4 5.5Z', '#082d4c', null);
  star(d, 6, -8, 3.8, '#b8ffef');
}

function cursedCoin(d: Ink) {
  // Heavy antique gold Mimic coin with notched milled rim, cursed jade-gold aura & skull embossing.
  d.glow(0, 0, 24, '#ffae1a', 0.86);
  d.glow(0, 0, 15, '#50ffd2', 0.38);
  d.oval(0, 0, 14, 14, d.metal(-14, 28, ['#fff8bd', '#f5b838', '#a35812', '#4a1f10']), ink, 1.8);
  for (let i = 0; i < 12; i++) {
    d.at(0, 0, (i * turn) / 12, () => d.stroke('M0 -13.5V-11.3', '#66300e', 1.1));
  }
  d.oval(0, 0, 10.6, 10.6, d.metal(-11, 22, ['#ffe580', '#d1801a', '#7c390c', '#c77f22']), '#fff2a6', 1.2);
  // Embossed cursed skull mark with glowing jade eyes
  d.path('M-4.6 1Q-5.8 -6.2 0 -6.2Q5.8 -6.2 4.6 1L3.2 5.2H-3.2Z', '#4d1e10', '#ffd96e', 0.9);
  d.oval(-2, -1.5, 1.4, 1.4, '#58ffe0', null);
  d.oval(2, -1.5, 1.4, 1.4, '#58ffe0', null);
  d.stroke('M-7.5 -6Q0 -11.5 7.5 -6', '#fffbe0', 1.5);
  star(d, -6, -7, 5.5, '#ffe97a');
}

function web(d: Ink, venom: boolean) {
  // Organic viscous magma-silk / acid-venom web cluster (replaces old geometric 8-spoke wheel)
  const [rim, mid, hot] = palette[venom ? 'venom_web' : 'magma_web'];
  const dark = venom ? '#10381a' : '#4a0d0a';
  d.glow(0, 0, 25, mid, 0.84);

  // Irregular organic radial silk tendrils + sagging sticky web loops
  const rays = 7;
  const radii = [21, 17, 22, 16, 20, 18, 22];
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < rays; i++) {
    const a = (i * turn) / rays + (i % 2 ? 0.14 : -0.09);
    pts.push([Math.cos(a) * radii[i], Math.sin(a) * radii[i]]);
  }
  // Dark outline + glowing sagging silk catenaries connecting adjacent strands
  for (let i = 0; i < rays; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % rays];
    for (const frac of [0.48, 0.82]) {
      const mx = (x0 + x1) * frac * 0.38;
      const my = (y0 + y1) * frac * 0.38;
      const curve = `M${(x0 * frac).toFixed(1)} ${(y0 * frac).toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${(x1 * frac).toFixed(1)} ${(y1 * frac).toFixed(1)}`;
      d.stroke(curve, dark, 3.2);
      d.stroke(curve, mid, 1.8);
      d.stroke(curve, hot, 0.85);
    }
  }
  // Tapered organic radiating silk spines with glowing viscous globule tips
  for (let i = 0; i < rays; i++) {
    const [tx, ty] = pts[i];
    const cx = tx * 0.5 - ty * 0.12;
    const cy = ty * 0.5 + tx * 0.12;
    const spine = `M0 0Q${cx.toFixed(1)} ${cy.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}`;
    d.stroke(spine, dark, 3.4);
    d.stroke(spine, mid, 2.0);
    d.stroke(spine, hot, 0.9);
    // Sticky glowing droplet on tip
    d.oval(tx, ty, 2.8, 2.8, hot, rim, 0.9);
  }
  // Pulsing viscous molten/toxic core sac with bright specular highlight
  glass(d, 8.8, ['#ffffff', hot, mid, rim, dark]);
  d.path('M-4 -4Q0 -7 5 -3Q2 0 -3 3Q-6 1 -4 -4Z', hot, null);
  d.oval(-2.5, -2.8, 2.2, 1.6, '#ffffff', null);
  star(d, -2, -2, 5.2, hot);
}

function meteor(d: Ink) {
  d.glow(0, 0, 27, '#ff4f09', 0.88);
  glass(d, 16, ['#fffff0', '#ffd020', '#ff6e0c', '#dc2210', '#ffae24']);
  const crust = [
    'M-14 -4L-9.5 -12L-4 -13L-8.5 -5.5L-9.5 0Z',
    'M-5.5 -5.5L1 -14L10 -10.5L6.5 -4L0 -2Z',
    'M9.5 -7.5L14 -4L15 4.5L9.5 8.5L6.5 1Z',
    'M-14 2.5L-7.5 3.5L-4 12L-13 7.5Z',
    'M-4.5 3.5L2.5 2L7.5 10L1 14L-2.5 10.5Z',
  ];
  for (const shard of crust)
    d.path(shard, d.metal(-15, 29, ['#d75f40', '#541826', '#220b24', '#100816']), '#6e1410', 1.0);
  const fissure = 'M-1 -14L-6.5 -4.5L-4 1L4.5 0L7.5 6.5M-4 1L-8.5 4.5L-5 11M4.5 0L7.5 -3.5L6.5 -6.5L11.5 -9.5M6.5 5.5L12 8.5';
  d.stroke(fissure, '#ff4706bb', 3.6);
  d.stroke(fissure, '#fff89c', 1.55);
  d.oval(0, 0, 16, 16, null, '#ffb830', 1.4);
  for (let i = 0; i < 5; i++) {
    d.at(0, 0, i * turn / 5, () => {
      d.glow(13, 1, 10, '#ff4c07', 0.62);
      d.stroke('M13.5 -5Q17 0 14.5 3.5', '#fffca8', 1.0);
    });
  }
  d.glow(-6, -1, 16, '#ff6000', 0.68);
  star(d, -5, -1, 5.6, '#ffcf2a');
}

function lightning(d: Ink) {
  d.at(0, 0, 0, () => d.glow(0, 0, 26, '#1840ff', 0.88), 1.4, 1);
  d.path('M-43 1Q-25 -2 -13 -9C10 -19 14 -5 24 0C11 3 6 15 -14 8Q-27 4 -43 1Z',
    d.grad(-43, 0, 67, 0, ['#1a28ff00', '#304dffbb', '#219bff', '#b2ffff']), null);
  d.at(5, 0, 0, () => d.glow(0, 0, 14, '#7afaff', 0.83), 1.6, 1);
  d.path('M-33 2L-13 -5L-18 -1Q-5 -10 6 -4L21 0L1 5L-9 3L-18 5L-15 2Z',
    d.grad(-32, 0, 45, 0, ['#50d6ff00', '#b8ffff', '#ffffff']), null);
  d.stroke('M-21 -13Q4 -21 19 -3L11 -12L17 -11M-15 11Q-1 17 11 10L6 14L20 6',
    d.grad(-22, 0, 40, 0, ['#0967ff00', '#56bcff', '#e8ffff']), 1.2);
  d.at(10, 0, -0.18, () => {
    d.glow(0, 0, 19, '#28dfff', 0.91);
    d.path('M-54 0Q-2 -1 -2 -2L1 -20L2 -2Q3 -1 31 0Q3 1 2 2L-1 16L-2 2Q-3 1 -54 0Z', '#f8ffff', null);
  });
}

function blade(d: Ink, eclipse: boolean) {
  const glow = eclipse ? '#a23cff' : '#ff1243';
  d.glow(0, 0, 32, glow, 0.92);
  if (eclipse) {
    d.path(
      'M-23 -40Q18 -27 23 -1Q18 25 -23 40Q10 0 -23 -40Z',
      d.grad(-16, 0, 38, 0, ['#38004c33', '#9e25fc', '#240c2c', '#ef1b7a']),
      '#d280ff',
      1.4
    );
    d.stroke('M-12 -30L3 -22L-1 -17L15 -8M-12 30L3 22L-1 17L15 8', '#ffb8ff', 1.4);
    glass(d, 10.5, ['#380230', '#16062c', '#12051a', '#ff4564', '#fff493']);
    star(d, 8, -5, 6.5, '#ff5087');
  }
  // Dark abyssal backing edge for razor silhouette contrast
  d.path(
    'M-15 -34Q12 -25 22 0Q12 26 -15 34Q-4 24 -2 13L-11 18Q6 4 0 -9L-6 -19L1 -16Z',
    d.grad(-10, 0, 30, 0, ['#28041240', '#9e0028', '#ff1847', '#ff8b72']),
    '#4a0622',
    1.5
  );
  // Incandescent cutting crescent
  d.path(
    'M-13 -33Q12 -24 22 0Q12 25 -13 33C6 19 12 11 14 0Q9 -21 -13 -33Z',
    d.grad(0, -33, 0, 66, [glow, '#ff8a70', '#ffffff', '#fb7082', glow]),
    null
  );
  d.stroke('M-5 -29Q13 -18 20.5 0Q14 19 -5 29', '#fff4f0', 1.8);
  d.stroke('M4 -10Q10 0 3 14', eclipse ? '#ef93ff' : '#ffaf72', 1.6);
  d.glow(15, 1, 20, glow, 0.7);
  d.at(19, 0, 0, () => d.glow(0, 0, 1, '#ffbc84', 0.68), 22, 5.5);
  star(d, 18, 0, eclipse ? 6.5 : 4.8, '#ff4556');
}

function ground(d: Ink, lava: boolean) {
  const [edge, mid, hot] = palette[lava ? 'lava_wave' : 'boss_shockwave'];
  d.at(0, 8, 0, () => d.glow(0, 0, 34, mid, 0.9), 1.35, 0.36);
  if (lava) {
    // Surging molten magma wave crest with dark volcanic basalt chunks & incandescent lip
    d.path(
      'M-35 11Q-18 6 -18 -11L-11 -4C-9 -29 12 -38 26 -24Q9 -23 13 -11L17 -15Q31 -14 33 10Z',
      d.metal(-28, 40, ['#fff8b0', '#ff981a', '#cc180c', '#6e0910', '#ff6e12']),
      '#5c0c0a',
      1.7
    );
    // Dark cooling basalt crust slivers riding the crest
    d.path('M-12 -14L-3 -23L4 -19L-5 -11Z', '#2d0c16', '#ff6c14', 0.9);
    d.path('M11 -24L20 -22L16 -16L9 -19Z', '#2d0c16', '#ff961a', 0.9);
    d.path(
      'M-26 10Q-9 6 -11 -4L-6 1Q-3 -23 11 -24Q0 -15 4 -6L8 -11Q11 1 20 -7Q17 2 28 10Z',
      d.metal(-23, 33, ['#ffffff', hot, mid, '#ffe066']),
      null
    );
    d.stroke('M-11 -11Q1 -35 23 -24Q7 -25 11 -10M18 -14Q26 -10 30 1', '#fff288', 2.4);
    d.path('M-12 10L-1 -4L2 2L10 -2L6 6L19 9Z', '#fff9c0', null);
    star(d, 19, -20, 4.8, '#ffea75');
  } else {
    // Shattered obsidian earth-spikes erupting forward with magma veins + razor shock arc
    for (const [x, y, scale] of [
      [-23, 12, 0.68],
      [-9, 12, 1.12],
      [7, 12, 0.92],
      [22, 12, 0.62],
    ]) {
      d.at(
        x,
        y,
        0,
        () => {
          d.path(
            'M-13 -2L-8 -18L2 -35L9 -22L13 -3Z',
            d.metal(-35, 34, ['#ffbe64', '#8f392a', '#381628', '#1c0c1f']),
            ink,
            1.4
          );
          d.path('M-11 -5L-6 -18L2 -34L0 -15Z', '#ffc45e', null);
          d.stroke('M6 -20L-1 -12L3 -10L-4 -1', '#ff5818', 2.8);
          d.stroke('M6 -20L-1 -12L3 -10L-4 -1', hot, 1.15);
        },
        scale
      );
    }
    d.path('M-32 6C-8 -38 23 -36 33 9C19 -20 3 -29 -32 6Z', hot, edge, 1.3);
    d.stroke('M-25 -3Q9 -41 30 2', '#fffee0', 1.6);
    star(d, 20, -14, 4.6, '#ffe880');
  }
  d.path('M-36 11L-15 6L-9 9L4 5L-2 9L21 6L34 11L1 14Z', mid, edge, 1.3);
  d.stroke('M-26 11L-4 9L4 11L30 10', hot, 1.9);
}

function head(d: Ink, kind: Design, scene: Phaser.Scene) {
  switch (kind) {
    case 'dagger':
      return silver(d, false);
    case 'silver_bolt':
      return silver(d, true);
    case 'holy_flask':
      return flask(d, scene);
    case 'oil_flask':
      return oilJug(d, scene);
    case 'war_hammer':
      return hammerHead(d, scene);
    case 'trap_arrow':
      if (scene.textures.exists(trapArt.bolt)) {
        return paintTrapBolt(d, scene.textures.get(trapArt.bolt).getSourceImage() as HTMLImageElement);
      }
      return trapDart(d);
    case 'holy_orb':
      return relic(d);
    case 'cultist_orb':
      if (drawExternalIconHead(scene, d, eyeTexture, eyeSize, '#ff1636')) return;
      return eye(d);
    case 'cultist_soul':
    case 'soul_orb':
      return skull(d);
    case 'lich_skull':
      if (drawExternalIconHead(scene, d, lichArt.skull, lichSkullSize, '#1bf1cc')) return;
      return skull(d);
    case 'ossian_skull':
      d.c.imageSmoothingQuality = 'high';
      if (drawExternalIconHead(scene, d, ossianArt.skull, ossianSkullSize, '#8d47ff')) return;
      return skull(d);
    case 'cursed_coin':
      return cursedCoin(d);
    case 'magma_orb':
      return meteor(d);
    case 'ignis_orb':
      d.c.imageSmoothingQuality = 'high';
      if (drawExternalIconHead(scene, d, ignisOrbArt.orb, ignisOrbSize, '#ff7c0b')) return;
      return meteor(d);
    case 'hound_orb':
      if (drawExternalIconHead(scene, d, houndArt.orb, houndOrbSize, '#ff6209')) return;
      return meteor(d);
    case 'magma_web':
      if (scene.textures.exists(webTexture)) {
        return paintWebHead(d, scene.textures.get(webTexture).getSourceImage() as HTMLImageElement);
      }
      return web(d, false);
    case 'venom_web':
      return web(d, true);
    case 'storm_bolt':
      return lightning(d);
    case 'ashvael_slash':
      if (scene.textures.exists(ashvaelArt.slash)) {
        return paintAshvaelBlade(d, scene.textures.get(ashvaelArt.slash).getSourceImage() as HTMLImageElement);
      }
      return blade(d, true);
    case 'carmilla_wave':
      if (scene.textures.exists(carmillaArt.wave)) {
        return paintCarmillaBlade(d, scene.textures.get(carmillaArt.wave).getSourceImage() as HTMLImageElement);
      }
      return blade(d, false);
    case 'blood_wave':
    case 'eclipse_slash':
      return blade(d, kind === 'eclipse_slash');
    case 'ignis_wave':
      if (scene.textures.exists(ignisArt.wave)) {
        return paintIgnisWave(d, scene.textures.get(ignisArt.wave).getSourceImage() as HTMLImageElement);
      }
      return ground(d, true);
    case 'boss_shockwave':
    case 'lava_wave':
      return ground(d, kind === 'lava_wave');
  }
}

function wake(d: Ink, kind: Design, phase: number) {
  const [rim, mid, hot] = palette[kind];
  const low = kind === 'boss_shockwave' || kind === 'lava_wave';
  const narrow = kind === 'dagger' || kind === 'silver_bolt';
  const tiny = kind === 'holy_flask' || kind === 'oil_flask' || kind === 'dagger';
  const wave = Math.sin(phase * turn);
  const end = tiny ? -44 : narrow ? -78 : -68;
  const spread = low ? 6 : narrow ? 3.4 : tiny ? 5 : 11;
  const y = low ? 6 : 0;
  // A soft fringe behind a hard-edged comet. The broad bands expand towards the head.
  d.at(-12, y, 0, () => d.glow(0, 0, 22, mid, 0.58), 1.9, spread / 14);
  for (const side of [-1, 1]) {
    if (low && side === 1) continue;
    const drift = side * (spread * 0.7 + wave * spread * 0.31);
    const h = side * spread;
    d.at(0, y, 0, () => {
      const stream = d.grad(end, 0, -end, 0, [rim + '00', rim + '58', mid + 'd2', hot + 'f2']);
      d.path(`M${end} ${drift}Q-36 ${-drift} -4 ${h}L10 0L-8 ${-h * 0.42}Q-42 ${drift} ${end} ${drift}`, stream, null);
      if (!tiny) {
        const line = `M${end + 6} ${drift * 1.3}C-32 ${-h * 0.4} -24 ${drift * 2} 4 ${h * 0.52}`;
        d.stroke(line, d.grad(end, 0, -end, 0, [mid + '00', mid + 'b8', hot]), 1.5);
      }
    });
  }
  // Repeatable airborne sparks and angular debris. No per-particle game objects.
  const count = tiny ? 7 : low ? 17 : 12;
  for (let i = 0; i < count; i++) {
    const p = (phase + i * 0.618034) % 1;
    const q = Math.sin(43 * i + 1);
    const x = (low ? 18 : -6) + p * end * (0.8 + 0.17 * q);
    const sy = low ? 6 - Math.sin(p * Math.PI) * (28 + q * 14) : y + q * (spread + 5) * (0.4 + p);
    d.at(x, sy, 0, () => {
      d.c.globalAlpha = 0.85 * Math.sin(Math.PI * p);
      if ((i % 3 === 0 || kind === 'cursed_coin') && !low) {
        star(d, 0, 0, (kind === 'cursed_coin' ? 3.4 : 2.8) + q, kind === 'cursed_coin' && i % 3 === 0 ? '#6effdf' : hot);
      } else {
        d.oval(0, 0, low ? 1.5 : 3.1 + q, low ? 1.5 : 1.0, i % 2 ? hot : mid, null);
      }
    });
  }
}

// Bake once per kind. The immutable atlas avoids CanvasTexture's full-size
// ImageData readback, and all live instances use the same nine frames.
export function projectileAtlas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (d: Ink, frame: number) => void
): string {
  if (scene.textures.exists(key)) return key;
  const canvas = document.createElement('canvas');
  canvas.width = width * 6;
  canvas.height = height * 6;
  const c = canvas.getContext('2d')!;
  c.scale(2, 2);
  c.lineJoin = c.lineCap = 'round';
  const d = new Ink(c);
  for (let frame = 0; frame < 9; frame++) {
    d.at(width * (frame % 3), height * Math.floor(frame / 3), 0, () => {
      c.beginPath();
      c.rect(1, 1, width - 2, height - 2);
      c.clip();
      draw(d, frame);
    });
  }
  const sheet = scene.textures.create(key, canvas)!;
  sheet.add('__BASE', 0, 0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 9; i++)
    sheet.add(i, 0, (i % 3) * width * 2, Math.floor(i / 3) * height * 2, width * 2, height * 2);
  sheet.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return key;
}

const shortTrail = { width: 120, pivot: 80 };
const longTrail = { width: 176, pivot: 132 };
const trailLayout = (kind: Design) => kind === 'ignis_wave' ? ignisLayout
  : elemental.has(kind) || kind === 'trap_arrow' ? longTrail : shortTrail;
export function projectileTint(design: Design): number | undefined {
  return elemental.has(design) ? parseInt(palette[design][1].slice(1), 16) : undefined;
}

function texture(scene: Phaser.Scene, design: Design): string {
  if (isCarmillaWeb(design)) {
    // Full-size silk at 1:1, staying within 1200px for the entire atlas.
    const side = CARMILLA_WEB.diameter / 2;
    return projectileAtlas(scene, 'fx_missile_' + design, side, side, (d, frame) => {
      d.at(side / 2, side / 2, 0, () => paintCarmillaWeb(d, design, frame), 0.5);
    });
  }
  const magic = elemental.has(design);
  const { width, pivot } = trailLayout(design);
  const tall = magic || design === 'boss_shockwave' || design === 'lava_wave';
  // Allow room for the weighted tips and their glow above and below the rim.
  const height = design === 'ignis_wave' ? ignisLayout.height
    : design === 'magma_web' ? MAGMA_WEB.diameter + 16 : tall ? 96 : 64;
  // Don't cache a procedural fallback under a later stage's illustrated key.
  const fallback = (design === 'magma_web' && !scene.textures.exists(webTexture)) ||
    (design === 'trap_arrow' && !scene.textures.exists(trapArt.bolt)) ||
    (design === 'lich_skull' && (!scene.textures.exists(lichArt.skull) || !scene.textures.exists(lichArt.trail))) ||
    (design === 'ossian_skull' && (!scene.textures.exists(ossianArt.skull) || !scene.textures.exists(ossianArt.trail))) ||
    (design === 'carmilla_wave' && (!scene.textures.exists(carmillaArt.wave) || !scene.textures.exists(carmillaArt.trail))) ||
    (design === 'ashvael_slash' && (!scene.textures.exists(ashvaelArt.slash) || !scene.textures.exists(ashvaelArt.trail))) ||
    (design === 'ignis_wave' && (!scene.textures.exists(ignisArt.wave) || !scene.textures.exists(ignisArt.trail))) ||
    (design === 'ignis_orb' && (!scene.textures.exists(ignisOrbArt.orb) || !scene.textures.exists(ignisOrbArt.trail))) ||
    (design === 'hound_orb' && (!scene.textures.exists(houndArt.orb) || !scene.textures.exists(houndArt.trail)));
  const key = 'fx_missile_' + design + (fallback ? '_fallback' : '');
  return projectileAtlas(scene, key, width, height, (d, frame) => {
    d.c.translate(frame === 0 ? width / 2 : pivot, height * (design === 'ignis_wave' ? ignisLayout.originY : 0.5));
    if (frame === 0) head(d, design, scene);
    else if (design === 'trap_arrow') paintTrapTrail(d, (frame - 1) / 8);
    else if (design === 'magma_web' && scene.textures.exists(silkTexture)) {
      paintWebTrail(d, scene.textures.get(silkTexture).getSourceImage() as HTMLImageElement, (frame - 1) / 8);
    } else if (design === 'hound_orb' && scene.textures.exists(houndArt.trail)) {
      paintHoundTrail(d, scene.textures.get(houndArt.trail).getSourceImage() as HTMLImageElement, (frame - 1) / 8);
    } else if (design === 'ignis_orb' && scene.textures.exists(ignisOrbArt.trail)) {
      paintIgnisOrbTrail(d, scene.textures.get(ignisOrbArt.trail).getSourceImage() as HTMLImageElement, (frame - 1) / 8);
    } else if (design === 'lich_skull' && scene.textures.exists(lichArt.trail)) {
      paintLichTrail(d, scene.textures.get(lichArt.trail).getSourceImage() as HTMLImageElement, (frame - 1) / 8);
    } else if (design === 'ossian_skull' && scene.textures.exists(ossianArt.trail)) {
      paintOssianTrail(d, scene.textures.get(ossianArt.trail).getSourceImage() as HTMLImageElement, (frame - 1) / 8);
    } else if (design === 'carmilla_wave' && scene.textures.exists(carmillaArt.trail)) {
      paintCarmillaTrail(d, scene.textures.get(carmillaArt.trail).getSourceImage() as HTMLImageElement, (frame - 1) / 8);
    } else if (design === 'ashvael_slash' && scene.textures.exists(ashvaelArt.trail)) {
      paintAshvaelTrail(d, scene.textures.get(ashvaelArt.trail).getSourceImage() as HTMLImageElement, (frame - 1) / 8);
    } else if (design === 'ignis_wave') {
      if (scene.textures.exists(ignisArt.trail)) {
        paintIgnisSurface(d, scene.textures.get(ignisArt.trail).getSourceImage() as HTMLImageElement, (frame - 1) / 8);
      } else elementalWake(d, 'lava_wave', (frame - 1) / 8, palette.lava_wave);
    } else if (magic) {
      const trail = design === 'cultist_orb' && scene.textures.exists(trailTexture)
        ? scene.textures.get(trailTexture).getSourceImage() as HTMLImageElement : undefined;
      elementalWake(d, design, (frame - 1) / 8, palette[design], trail);
    } else wake(d, design, (frame - 1) / 8);
  });
}

export class ProjectileArt {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly shadow: Phaser.GameObjects.Image;
  private readonly trail: Phaser.GameObjects.Image;
  private readonly luminous: boolean;
  private readonly launchY: number;
  private travel = 0;
  private phase: number;
  private poisoned = false;
  private lastX: number;
  private lastY: number;

  constructor(
    scene: Phaser.Scene,
    readonly kind: Design,
    x: number,
    groundY: number,
    z: number
  ) {
    const key = texture(scene, kind);
    this.luminous = elemental.has(kind);
    const { width, pivot } = trailLayout(kind);
    this.lastX = x;
    this.launchY = groundY;
    this.lastY = groundY - z;
    this.phase = Math.abs(x * 0.03 + z * 0.15) % 8;
    const tint = projectileTint(kind);
    this.shadow = tint !== undefined
      ? scene.add.image(x, groundY, 'fx_soft_glow').setScale(0.93, 0.22).setTint(tint)
      : scene.add.image(x, groundY, 'fx_shadow').setScale(0.45).setAlpha(0.5);
    this.trail = scene.add.image(x, this.lastY, key, 1).setOrigin(isCarmillaWeb(kind) ? 0.5 : pivot / width, 0.5);
    this.sprite = scene.add.sprite(x, this.lastY, key, 0).setScale(0.5);
    if (kind === 'ignis_wave') {
      this.sprite.setOrigin(0.5, ignisLayout.originY);
      this.trail.setOrigin(pivot / width, ignisLayout.originY);
    }
  }

  sync(dtSec: number, x: number, groundY: number, z: number, vx: number, fromPlayer: boolean, poison = false,
    webProgress?: number): void {
    const y = groundY - z;
    const dir = vx < 0 ? -1 : 1;
    const bossSkull = this.kind === 'lich_skull' || this.kind === 'ossian_skull';
    const px = Math.round(x),
      py = Math.round(y);
    if (isCarmillaWeb(this.kind)) {
      const t = webProgress ?? 0;
      const { width, height } = carmillaWebSize(t);
      const sx = width / CARMILLA_WEB.diameter, sy = height / CARMILLA_WEB.diameter;
      const frame = 1 + Math.floor(t * 20) % 8;
      this.sprite.setPosition(px, py).setScale(sx, sy).setAlpha(0.92 - 0.18 * t).setDepth(groundY + 24);
      // The second layer is a highlight pass over the mesh, not a directional tail.
      this.trail.setPosition(px, py).setScale(sx, sy).setDepth(groundY + 24.1);
      if (Number(this.trail.frame.name) !== frame) this.trail.setFrame(frame);
      this.shadow.setPosition(px, groundY).setTint(0x15071a).setAlpha(0.42 - 0.0015 * z)
        .setDisplaySize(width, width * 0.45).setDepth(groundY - 1);
      return;
    }
    if (this.kind === 'magma_web' && this.poisoned !== poison) {
      this.poisoned = poison;
      const design = poison ? 'venom_web' : 'magma_web';
      const key = texture(this.sprite.scene, design);
      this.sprite.setTexture(key, 0).clearTint();
      this.trail.setTexture(key, 1);
      this.shadow.setTint(projectileTint(design));
    }
    if (!fromPlayer && (this.kind === 'dagger' || this.kind === 'silver_bolt')) {
      this.sprite.setTint(0x9cf8ff);
      this.trail.setTint(0x86efff);
    }
    this.phase = (this.phase + dtSec * (this.kind === 'storm_bolt' ? 32 : 21)) % 8;
    const dx = Math.abs(x - this.lastX);
    if (dx > 0.1) {
      const angle = dir * Math.atan2(y - this.lastY, dx);
      this.trail.setRotation(angle);
      // Offset each fork of a simultaneous fan instead of flashing together.
      if (this.travel === 0 && (this.kind === 'storm_bolt' || bossSkull)) {
        this.phase = (this.phase + 8 + 4 * Math.sin(angle * 3)) % 8;
      }
      if (this.kind === 'storm_bolt') this.sprite.setRotation(angle);
      this.travel += dx;
    } else if (dtSec === 0) this.trail.setRotation(this.sprite.rotation);
    this.lastX = x;
    this.lastY = y;
    this.shadow.setPosition(px, Math.round(groundY + 2));
    this.sprite.setPosition(px, py);
    // Mirror the clipped geometry around the outlet, just like the trail.
    if (this.kind === 'trap_arrow') this.sprite.setScale(dir * 0.5, 0.5);
    else this.sprite.setFlipX(dir < 0);
    // Grow the wake behind the hand during the first few frames of flight.
    let extent = this.luminous ? Math.min(1, 0.2 + this.travel / 91) : 1;
    let thickness = 1;
    if (bossSkull) {
      // The charged skull splits in the flash. Keep the wakes narrow
      // until the individual jaws clear each other.
      const spread = this.kind === 'ossian_skull' ? ossianSpread(this.travel, vx) : Math.min(1, this.travel / 290);
      thickness = 0.36 + 0.64 * spread ** 1.35;
      this.sprite.setScale(0.5 * thickness);
      this.trail.setAlpha(0.26 + 0.74 * spread);
    } else if (this.kind === 'carmilla_wave') {
      // The two low crescents skim the floor after landing.
      const low = z === CARMILLA_WAVE.landing.height;
      thickness = (low ? 0.76 : 1) * Math.min(1, 0.6 + this.travel / 110);
      this.sprite.setScale(0.5, 0.5 * thickness);
      extent = Math.min(1, this.travel / 120);
    } else if (this.kind === 'ashvael_slash') {
      // Split the leading arc along the actual headings. The angle is stable
      // even on guests that interpolate rounded positions between snapshots.
      const heavy = Math.abs(vx) === ASHVAEL_SLASH.heavy.speed;
      const wave = z === ASHVAEL_SLASH.wave.height;
      const center = this.sprite.rotation === 0;
      const spread = Math.min(1, this.travel / (wave ? 310 : 195));
      const size = heavy ? 1.1 : Math.max(center ? 1 - this.travel / 273 : 0, 0.33 + 0.51 * spread);
      thickness = size;
      extent = Math.min(1, this.travel / 121) * (heavy ? 1.04 : 0.88);
      const along = dir * x / Math.cos(this.sprite.rotation);
      this.phase = ((along / 115 + this.sprite.rotation) % 1 + 1) % 1 * 8;
      this.sprite.setScale(0.5 * Math.sqrt(size), 0.5 * size).setAlpha(center ? 1 : Math.min(1, 0.24 + this.travel / 82));
      this.trail.setRotation(this.sprite.rotation).setAlpha(heavy ? 1 : 0.52 + 0.48 * spread);
      this.shadow.setDisplaySize(84 * size, 19 * size);
    } else if (this.kind === 'ignis_orb') {
      // The five-shot fan is tighter. Unfold each core as its lane clears
      // the next one, without shifting any head off its collision point.
      const fan = Math.abs(vx) === IGNIS_ORB[5].speed ? IGNIS_ORB[5] : IGNIS_ORB[3];
      const spacing = this.travel * (fan.vy[1] - fan.vy[0]) / fan.speed;
      const spread = Math.min(1, spacing / (ignisOrbSize + 3));
      thickness = 0.18 + 0.82 * spread;
      extent = Math.min(1, this.travel / 130);
      const dy = groundY - this.launchY;
      // Average the slope from launch to suppress jitter from rounded network positions.
      this.trail.setRotation(dir * Math.atan2(dy, this.travel));
      this.phase = ((dir * x / 98 + dy / 97) % 1 + 1) % 1 * 8;
      // Carry the charged shell through the flash. Its satellites emerge
      // through the spray as they clear the centre, even in the tighter fan.
      const center = Math.abs(dy) < 0.01;
      const size = Math.max(center ? 1 - 0.63 * extent : 0.3, spread);
      this.sprite.setScale(0.5 * size).setAlpha(center ? 1 : Math.min(1, 0.12 + this.travel / 102));
      this.trail.setAlpha(0.35 + 0.65 * spread);
      this.shadow.setDisplaySize(82 * size, 22 * size);
    } else if (this.kind === 'ignis_wave') {
      // Pin the foot of the wave to the lane as the crest surges out of the vent.
      // Position drives the glints so the two lanes and network clients stay in step.
      const cycle = (dir * x / 118 + groundY * 0.006) % 1;
      this.phase = 8 * (cycle < 0 ? cycle + 1 : cycle);
      const rise = Math.min(1, this.travel / 48);
      thickness = (1 - 0.56 * (1 - rise) ** 2) * (1 + 0.04 * Math.sin(cycle * turn));
      extent = Math.min(1, 0.23 + this.travel / 119);
      const cy = Math.round(groundY - z * thickness);
      // The raised fist sits at depth 490 regardless of lane. Show the lip
      // over it until the wave has cleared the furnace.
      const depth = this.travel < 160 ? 491 : groundY + 18;
      this.sprite.setPosition(px, cy).setScale(0.5, 0.5 * thickness).setDepth(depth);
      this.trail.setPosition(px, cy).setScale(dir * 0.5 * extent, 0.5 * thickness).setDepth(depth + 0.1);
      const frame = Math.floor(this.phase) + 1;
      if (Number(this.trail.frame.name) !== frame) this.trail.setFrame(frame);
      this.shadow.setDisplaySize(108, 28).setAlpha(0.55 * thickness).setDepth(groundY - 1);
      return;
    } else if (this.kind === 'hound_orb') {
      // Both renderers see the current velocity. Stretch only the fire behind the core.
      const gap = this.travel - (houndJaw - HOUND_ORB.forward);
      const speedRatio = Math.abs(vx) / HOUND_ORB.speed;
      const heat = Math.max(0, Math.min(1, (speedRatio - 1) / (HOUND_ORB.maxSpeedMult - 1)));
      extent = Math.max(0, Math.min(1 + 0.55 * heat, gap / 118));
      this.sprite.setAlpha(Math.max(0, Math.min(1, (gap + 11) / 14)));
    }
    this.trail.setPosition(px, py).setScale(dir * 0.5 * extent, 0.5 * thickness);
    if (webProgress !== undefined) {
      const { width, height } = webSize(webProgress);
      const diameter = MAGMA_WEB.diameter * 2;
      const spread = width / MAGMA_WEB.diameter;
      // Roll as the rim opens. Stop rotating as the net levels out.
      this.sprite.setScale(width / diameter, height / diameter)
        .setRotation(dir * (0.15 - 0.85 * (1 - webProgress) ** 2));
      this.trail.setAlpha(0.85 * (1 - webProgress ** 2));
      this.shadow.setTint(0x100611).setAlpha(0.92 - z / 650).setScale(1.18 * spread, spread * 0.43);
    } else if (this.luminous) {
      this.shadow.setAlpha(Math.max(0, 0.45 - z / 210) * (0.9 + 0.1 * Math.sin(this.phase * turn / 8)));
    }
    const frame = Math.floor(this.phase) + 1;
    if (Number(this.trail.frame.name) !== frame) this.trail.setFrame(frame);
    if (this.kind === 'trap_arrow') {
      revealTrapArrow(this.sprite, this.travel);
      revealTrapArrow(this.trail, this.travel);
    }
    // Keep the upper skulls in front of the extended eye stalks on release.
    const lane = this.kind === 'ossian_skull' && this.travel < 110 ? this.launchY : groundY;
    const depth = this.kind === 'ignis_orb' && this.travel < 160 ? 493 - Math.abs(groundY - this.launchY) / 60
      : this.kind === 'ashvael_slash' && this.travel < 135 ? this.launchY + 32 + (this.sprite.rotation ? 0 : 0.05)
      : lane + (this.kind === 'carmilla_wave' ? 29 : bossSkull ? 17 : 12);
    if (this.sprite.depth !== depth) {
      this.sprite.setDepth(depth);
      // Her three venom webs pass over the ribbons but behind the bright blade.
      this.trail.setDepth(this.kind === 'carmilla_wave' ? lane + 11.9 : depth - 0.1);
    }
    if (this.shadow.depth !== groundY - 1) this.shadow.setDepth(groundY - 1);
  }

  destroy(): void {
    this.trail.destroy();
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
