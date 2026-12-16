import { fixtureSprite, paintedFixture, plates } from './FixtureArt';
import type Phaser from 'phaser';
import type { HazardType, StageGimmickType } from '../types/game';
import { Ink, gold, ink, steel } from './boss/Ink';

const bronze = ['#4e2b23', '#ce7e3b', '#fff1af', '#d08b41', '#753622', '#b96b39', '#45231f'];
const iron = ['#292033', '#a39ca9', '#454154', '#1c1627', '#554254'];
const aqua = ['#d9fffe', '#61e6f4', '#376c89', '#1a2136'];
const ruby = ['#fff09d', '#ff4d50', '#ae0e42', '#330826'];

// Small reusable parts. Each design is rasterized once per game, independent
// of how many copies of a trap there are in the room.
function relief(
  scene: Phaser.Scene,
  name: string,
  x: number,
  y: number,
  depth: number,
  w: number,
  h: number,
  pivotY: number,
  draw: (d: Ink) => void
) {
  const key = 'fixture-' + name;
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, w * 2, h * 2)!;
    const ctx = texture.getContext();
    ctx.setTransform(2, 0, 0, 2, w, pivotY * 2);
    ctx.lineJoin = ctx.lineCap = 'round';
    draw(new Ink(ctx));
    texture.refresh();
  }
  return scene.add
    .image(x, y, key)
    .setOrigin(0.5, pivotY / h)
    .setScale(0.5)
    .setDepth(depth);
}

function stud(d: Ink, x: number, y: number, r = 1.5): void {
  d.oval(x, y, r, r, d.grad(x, y - r, 0, 2 * r, gold), ink, 0.9);
}

function band(d: Ink, y: number, r: number, h = 5, colors = bronze): void {
  d.poly(
    [-r, y - h + 1, -r + 2, y - h, r - 2, y - h, r, y - h + 1, r, y - 1, r - 2, y, 2 - r, y, -r, y - 1],
    d.grad(-r, 0, 2 * r, 0, colors),
    ink,
    1.4
  );
  d.c.fillStyle = '#ffedbf82';
  d.c.fillRect(-r + 1, y - h + 1, r * 2 - 2, 0.7);
}

function pedestal(d: Ink, r: number): void {
  d.path(`M${-r} -6 l7 -10 v-13 h${2 * r - 14} v13 l7 10Z`, d.grad(-r, 0, r * 2, 0, iron));
  band(d, -1, r + 2, 7, iron);
  band(d, -7, r, 4);
  band(d, -24, r - 5, 5);
  d.jewel(0, -17, 5, '#e8b755');
  for (const side of [-1, 1]) stud(d, side * (r - 4), -4, 1.6);
}

function frame(d: Ink, type: StageGimmickType): void {
  d.oval(0, 2, type === 'cathedral_bell' ? 44 : 32, 7, '#05041598', null);
  if (type === 'cathedral_bell') {
    d.pair(() => {
      d.at(30, 0, 0, () => {
        d.path('M-5 -83H5V-8H-5Z', d.grad(-5, 0, 10, 0, iron));
        d.path('M-7 -89L0 -108L7 -89L0 -84Z', d.metal(-107, 22, gold));
        d.stroke('M-2 -72V-17', '#bf894b', 1.3);
        d.stroke('M2 -73V-18', '#150e19', 1.5);
        band(d, 1, 11, 7, iron);
        band(d, -6, 9, 5);
        band(d, -11, 7, 6, iron);
        d.path('M-5 -17L0 -29L5 -17L0 -11Z', d.metal(-28, 16, gold), ink, 1);
        band(d, -70, 6, 4);
        band(d, -77, 9, 7);
        band(d, -88, 8, 5);
      });
      d.path('M22 -67L6 -84V-89L27 -83V-60Z', d.metal(-89, 30, gold));
      d.path('M0 -92L29 -83V-89L0 -106Z', d.metal(-104, 20, steel));
      d.stroke('M0 -103L25 -90', '#edb36a', 1.6);
    });
    band(d, -82, 39, 8, iron);
    d.jewel(0, -91, 10, '#ff9635');
    d.pair(() => {
      for (let i = 0; i < 3; i++) stud(d, 14 + i * 8, -86);
    });
    return;
  }

  if (type === 'steam_valve') {
    d.pair((side) =>
      d.at(15, side > 0 ? 0 : -5, 0, () => {
        d.path('M-6 -4V-36L-15 -47L-10 -53L6 -38V-3Z', d.grad(-6, 0, 12, 0, bronze));
        band(d, -10, 8, 6, iron);
        band(d, -27, 8, 5, iron);
        stud(d, -3, -13);
      })
    );
    d.path('M-10 -9V-52Q0 -65 10 -52V-9Z', d.grad(-10, 0, 20, 0, iron));
    band(d, -1, 28, 8, iron);
    band(d, -8, 25);
    band(d, -19, 13, 5);
    d.path('M-4 -15H4V-27H-4Z', d.metal(-27, 12, aqua));
    d.oval(0, -55, 17, 17, d.metal(-72, 34, gold));
    d.oval(0, -55, 14, 14, '#1b1b2d');
    d.glow(0, -55, 24, '#41dbfe', 0.45);
    return;
  }

  pedestal(d, type === 'blood_altar' ? 29 : 20);
  if (type === 'lightning_rod') {
    d.path('M-7 -25L-3 -91H3L7 -25Z', d.grad(-6, 0, 12, 0, iron));
    for (let i = 0; i < 5; i++) band(d, -34 - i * 7, 10 - i * 0.6, 4, i % 2 ? iron : bronze);
    d.pair(() => {
      d.path('M2 -66Q25 -75 16 -103L12 -90L8 -95Q12 -78 1 -77Z', d.metal(-102, 34, steel));
      d.stroke('M6 -71L15 -83L16 -94', '#95e5ff');
    });
    d.path('M-4 -84L0 -111L4 -84L0 -72Z', d.metal(-108, 36, gold));
  } else if (type === 'blood_altar') {
    d.pair(() => {
      d.path('M4 -29L7 -47L18 -55L28 -88L33 -58L27 -43L31 -32L22 -23Z', d.metal(-85, 54, iron));
      d.path('M23 -54L29 -72L29 -55L20 -39L14 -36Z', d.metal(-70, 35, ruby), ink, 1.2);
      d.stroke('M15 -50L25 -60L28 -77', '#edbf78', 1.4);
    });
    band(d, -26, 28, 7);
    d.path('M-13 -32H13L0 -12Z', d.metal(-32, 20, steel));
    d.jewel(0, -25, 6, '#ff2443');
    d.glow(0, -53, 34, '#ff183f', 0.55);
  } else if (type === 'soul_brazier') {
    d.path('M-15 -27L-24 -49L-28 -62L-18 -54L0 -45L18 -54L28 -62L23 -46L15 -27Z', d.metal(-60, 36, steel));
    band(d, -40, 23, 6);
    d.oval(0, -47, 23, 6, '#130b19', '#f0b357', 2);
    d.pair(() => {
      d.path('M5 -27L9 -45L18 -36L15 -29Z', d.metal(-43, 15, gold));
      d.oval(16, -47, 3, 1, '#ffdca6', null);
    });
    d.jewel(0, -34, 7, '#42eeff');
  } else {
    d.path('M-11 -27V-66L0 -78L11 -66V-27Z', d.grad(-11, -34, 22, 0, iron));
    band(d, -30, 14, 6);
    d.pair(() => {
      d.path('M6 -67L21 -79L17 -61L8 -51Z', d.metal(-79, 30, gold));
    });
    d.jewel(0, -70, 5, '#ffa634');
  }
}

function mechanism(d: Ink, type: StageGimmickType): void {
  if (type === 'cathedral_bell') {
    d.glow(0, 27, 35, '#e68328', 0.32);
    d.path('M-2 5H2V49H-2Z', d.grad(-2, 0, 4, 0, bronze));
    d.oval(0, 49, 5, 6, d.metal(43, 13, gold));
    d.oval(0, 43, 22, 5, '#4d251d', '#ffc679', 1.8);
    d.oval(0, 5, 6, 7, null, ink, 5);
    d.oval(0, 5, 6, 7, null, '#f5c269', 2.5);
    d.path('M-23 43Q-15 38 -15 25Q-15 10 -4 9H4Q15 11 15 25Q15 38 23 43Q0 48 -23 43Z', d.grad(-18, 0, 36, 0, bronze));
    d.stroke('M-22 42Q0 46 22 42M-17 37Q0 40 17 37M-14 21Q0 24 14 21', '#ffda80', 1.7);
    d.stroke('M-16 35Q0 38 16 35M-14 19Q0 22 14 19', '#64221b', 1.5);
    d.stroke('M-10 18Q-7 10 -3 12M-10 24L-11 32', '#fff6cc', 2);
    d.jewel(0, 29, 5.6, '#ff5a24');
    band(d, 12, 7, 4);
  } else if (type === 'steam_valve' || type === 'chandelier_drop') {
    const valve = type === 'steam_valve',
      r = valve ? 20 : 16;
    const rim = valve ? aqua : gold;
    for (let i = 0; i < 6; i++)
      d.at(0, 0, (i * Math.PI) / 3, () => {
        d.poly([-4, -r, 4, -r, 2, 0, -2, 0], d.grad(-4, 0, 8, 0, bronze), ink, 1.6);
        d.path(`M-4 ${-r + 1}v-6l4 -2l4 2v6Z`, d.metal(-r - 7, 9, steel), ink, 1.6);
      });
    d.oval(0, 0, r, r, null, ink, 8);
    d.oval(0, 0, r, r, null, d.metal(-r, r * 2, rim), 5);
    d.oval(0, 0, r - 2, r - 2, null, rim[1], 1);
    d.oval(0, 0, 8, 8, d.metal(-9, 17, gold));
    d.jewel(0, 0, 5, valve ? '#67f5ff' : '#ff8751');
  } else if (type === 'blood_altar') {
    d.glow(0, 0, 30, '#ff0c4f', 0.6);
    d.path('M0 -24L13 -4L8 11L0 21L-9 9L-14 -5Z', d.metal(-22, 44, ruby), '#420620');
    d.path('M0 -24L5 -5L0 21L-7 -4Z', '#ff476a', null);
    d.path('M0 -24L-6 -4L-13 -5Z', '#ffe4c9', null);
    d.path('M5 -5L13 -4L0 21Z', '#910d33', null);
    d.stroke('M-13 -5L-6 -4L5 -5L12 -4M-6 -4L-1 6', '#ffbfa2', 1.25);
    d.glow(-4, -5, 10, '#ff8362', 0.75);
  } else if (type === 'soul_brazier') {
    d.glow(0, -13, 39, '#2fdaff');
    d.flame(-9, 0, 0.63, 0.6, '#2efbff');
    d.flame(9, 0, 0.82, 0.4, '#48aeff');
    d.flame(0, 2, 1.26, 0, '#47ffec');
  } else {
    d.glow(0, 0, 27, '#38abff');
    d.oval(0, 0, 10, 10, d.metal(-10, 19, aqua), '#d7f8ff', 1.4);
    d.jewel(0, 0, 7, '#6ffaff');
    d.oval(-4, -5, 2, 2, '#fffef0', null);
  }
}

const pivot: Record<StageGimmickType, number> = {
  cathedral_bell: 80,
  soul_brazier: 47,
  steam_valve: 55,
  chandelier_drop: 48,
  lightning_rod: 87,
  blood_altar: 69,
};

export function fixtureParts(scene: Phaser.Scene, type: StageGimmickType, x: number, y: number) {
  return paintedFixture(scene, type, x, y) ?? {
    base: relief(scene, type, x, y, y - 1, 108, 132, 116, (d) => frame(d, type)),
    part: relief(scene, type + '-part', x, y - pivot[type], y + 2, 112, 128, 64, (d) => mechanism(d, type)),
  };
}

function chandelier(d: Ink): void {
  d.oval(0, -34, 4, 6, null, '#eeb66b', 2.4);
  d.pair(() => {
    d.stroke('M0 -34Q9 -8 30 -5', ink, 4.5);
    d.stroke('M0 -34Q9 -8 30 -5', '#d48d40', 2);
    for (let j = 0; j < 3; j++) {
      const x = 7 + j * 12,
        y = -7 - j * 2;
      d.at(x, y, 0, () => {
        d.path('M-2 4V-8H2V4Z', '#fff0bf', ink, 1);
        d.flame(0, -7, 0.32, j * 0.4, '#ff5527');
        band(d, 6, 5, 4);
        d.jewel(0, 15, 3, '#ff2a65');
      });
    }
  });
  d.path('M0 -35L8 -17L4 8L0 15L-5 8L-9 -17Z', d.metal(-36, 51, gold));
  d.oval(0, -1, 37, 6, d.metal(-7, 12, gold));
  d.stroke('M-33 0Q0 8 33 0', '#ffe198', 1.7);
  d.jewel(0, 6, 7, '#f42339');
}

function crucible(d: Ink): void {
  d.path('M-22 -12L-13 11L0 18L13 11L22 -12Z', d.grad(-20, 0, 40, 0, iron));
  d.pair(() => {
    d.stroke('M0 -36L17 -10', ink, 6);
    d.stroke('M0 -36L17 -10', '#a07558', 2);
    d.path('M6 -8H14L9 11H4Z', d.metal(-8, 20, gold));
    stud(d, 10, -4);
  });
  d.oval(0, -11, 23, 6, d.metal(-18, 15, ruby), '#de9b53', 2.5);
  d.oval(0, -12, 18, 3, '#ffeb7d', null);
  d.path('M-15 -10Q0 -3 13 -8L-2 -4L-3 13L-6 -5Z', '#ff8724', null);
  d.oval(0, 18, 4, 6, '#ffaa1f', '#ff5412');
  d.glow(0, -11, 31, '#ff6209');
  d.glow(0, 15, 22, '#ff4e06');
}

export function hangingFixture(scene: Phaser.Scene, lava: boolean, x: number, y: number, depth: number) {
  const sprite = lava ? fixtureSprite(scene, 'crucible', x, y, 93, 76)
    : fixtureSprite(scene, 'chandelier', x, y, 96, 91);
  if (sprite) return sprite.setDepth(depth);
  return relief(scene, lava ? 'crucible' : 'chandelier', x, y, depth, 120, 96, 54, lava ? crucible : chandelier);
}

export function drawChain(g: Phaser.GameObjects.Graphics, x: number, y: number, tx: number, ty: number): void {
  const links = Math.ceil(Math.hypot(tx - x, ty - y) / 8);
  g.lineStyle(3, 0x140d19, 0.9).lineBetween(x, y, tx, ty);
  for (let j = 0; j < links; j++) {
    const k = (j + 0.5) / links,
      lx = x + (tx - x) * k,
      ly = y + (ty - y) * k;
    g.lineStyle(2.5, 0x211321, 0.95).strokeEllipse(lx, ly, 4.5, 9, 8);
    g.lineStyle(1.3, 0xb28955, 0.95).strokeEllipse(lx, ly, 4.5, 9, 8);
    g.lineStyle(1.1, 0xffda8e, 0.92).lineBetween(lx - 2, ly - 2, lx - 2, ly);
  }
}

function spikePlate(d: Ink): void {
  const plate = 'M-45 -14L-38 -22H38L45 -14L47 14L39 22H-39L-47 14Z';
  d.path(plate, d.grad(-42, -19, 64, 48, iron), '#0f0b18', 2);
  d.stroke('M-45 -13L-38 -21H38L45 -13M-45 14L-39 21H38', '#a39278');
  d.path('M-40 -14H40L42 15H-42Z', d.metal(-16, 35, ['#222032', '#656379', '#423448', '#1d1326']));
  d.stroke('M-40 0H40M0 -15V16', '#160e1b', 1.5);
  for (const i of [-3, -1, 1, 3])
    for (const j of [-1, 1])
      d.at(i * 10, j * 9, 0, () => {
        d.oval(0, 0, 7, 4.5, d.metal(-5, 8, steel), ink, 1.2);
        d.oval(0, -0.5, 5, 3, '#0c0913', '#705848', 1);
        d.path('M-3 1L0 -2L3 1Z', '#988f9a', null);
      });
  d.pair(() => {
    for (const y of [-16, 16]) stud(d, 38, y, 2);
    d.poly([6, -20, 14, -20, 17, -17, 9, -17], '#cf9547', null);
    d.poly([9, 17, 17, 17, 14, 20, 6, 20], '#d2a354', null);
    d.poly([17, 17, 25, 17, 22, 20, 14, 20], '#9b6237', null);
  });
}

function vent(d: Ink, lava: boolean): void {
  d.oval(0, 2, 50, 22, d.metal(-19, 46, iron), ink, 2.4);
  d.oval(0, 0, 50, 21, d.metal(-23, 48, ['#f0bc7c', '#845244', '#4c3646', '#926744']), '#281725', 2);
  d.oval(0, 0, 43, 17, '#170e18', '#382639', 2);
  d.oval(0, 2, 39, 14, d.grad(-9, -12, 4, 26, ['#220d10', '#a82b11', '#ed6017', '#6e1710']), null);
  if (lava) {
    d.path(
      'M-37 3L-21 1L-12 -6L-4 -2L8 -9L18 -5L28 -6L39 2L27 0L21 6L4 4L-3 12L-12 8L-27 8Z',
      d.metal(-9, 22, ['#ff6320', '#ffbc40', '#ffc543', '#f4450c']),
      '#fb4216',
      1.8
    );
    d.stroke('M-23 5L-17 2L-4 0L4 -5L16 -1L27 -3M-3 0L-6 9', '#fff2a2', 1.6);
    d.path('M-36 -4L-21 -11L-9 -10L-17 -6L-24 -7Z M12 7L19 3L33 1L25 10Z', '#3a1518', '#89180b', 1);
    d.glow(0, 1, 30, '#fe520f', 0.46);
  }
  const slats = lava ? [-31, 31] : [-31, -21, -10, 0, 10, 21, 31];
  for (const x of slats) {
    const h = 17 * Math.sqrt(1 - (x / 43) ** 2);
    d.poly([x - 3, -h, x + 2, -h, x + 4, h, x - 2, h], d.grad(x - 3, 0, 7, 0, iron), ink, 1);
    d.stroke(`M${x - 3} ${-h + 1}l1 ${2 * h - 1}`, '#ff8a40', 1);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    d.at(46 * Math.cos(a), 19 * Math.sin(a), 0, () => {
      d.oval(0, 0, 3.5, 2.5, '#402433', ink, 1);
      stud(d, 0, -0.5, 1.8);
    });
  }
}

function sigil(d: Ink, type: HazardType): void {
  const dark = type === 'abyss_rift',
    bolt = type === 'lightning_strike',
    curse = type === 'curse_circle';
  const color = dark ? '#ff2863' : bolt ? '#74d9ff' : curse ? '#65e4d5' : '#d5905b';
  d.at(
    0,
    0,
    0,
    () => {
      d.oval(0, 0, 47, 47, '#0e0d215c', '#181326', 3);
      d.oval(0, 0, 46, 46, null, color + '91', 1.9);
      d.oval(0, 0, 35, 35, null, color + '72', 1.8);
      for (let i = 0; i < 12; i++)
        d.at(0, 0, (i * Math.PI) / 6, () => {
          d.path('M-3 -38L0 -44L3 -38L0 -40Z', color + 'ac', null);
          if (i % 3 === 0) d.path('M-4 -46L0 -54L4 -46L0 -38Z', d.metal(-54, 14, steel), ink, 1.3);
          if (curse && i % 2 === 0) d.stroke('M0 -33L28 16L-28 16Z', color + '54', 1.4);
        });
      if (bolt) d.path('M8 -29L-16 3H-3L-12 29L17 -4H4Z', color + 'aa', ink);
    },
    1,
    0.44
  );
  if (dark) {
    d.path(
      'M-47 4L-28 -4L-17 -2L-24 -10L-3 0L6 -9L10 -6L23 -10L18 -1L43 -3L23 3L24 10L13 5L-2 12L-5 6L-21 9L-14 3Z',
      '#230739',
      '#7919bd',
      2
    );
    d.stroke('M-38 4L-18 -1L-16 3L-3 0L1 4L21 -4L13 3L33 0', color, 2);
    d.glow(0, 0, 23, '#a61bea');
  }
}

export function floorTrap(scene: Phaser.Scene, type: HazardType, x: number, y: number, rx: number, ry: number) {
  const name = plates[type];
  const art = name && fixtureSprite(scene, name, x, y, rx * 2.04, ry * 2.04);
  if (art) return art.setDepth(305);
  const plate = relief(scene, 'floor-' + type, x, y, 305, 116, 62, 31, (d) => {
    if (type === 'spike_trap') spikePlate(d);
    else if (type === 'lava_geyser' || type === 'flame_vent') vent(d, type === 'lava_geyser');
    else sigil(d, type);
  });
  return plate.setScale((0.5 * rx) / (type === 'spike_trap' ? 46 : 50), (0.5 * ry) / 22);
}

export function eruption(scene: Phaser.Scene, type: HazardType, x: number, y: number) {
  return relief(scene, 'eruption-' + type, x, y, y + 18, 128, 164, 150, (d) => {
    const colors =
      type === 'abyss_rift'
        ? ['#6911bf', '#f02264', '#ffccdf']
        : type === 'curse_circle'
          ? ['#5735bb', '#29d6be', '#b6fff6']
          : ['#d2280c', '#ff8314', '#fff39d'];
    d.glow(0, -58, 63, colors[1], 0.62);
    d.path(
      'M-36 1Q-29 -36 -47 -85L-26 -61Q-13 -77 -21 -124L-8 -98L6 -143L14 -95L25 -114Q20 -73 19 -63L44 -89Q28 -45 38 2Q0 17 -36 1Z',
      d.grad(0, -138, 0, 142, [colors[0] + '4a', colors[0], colors[1], colors[2]]),
      colors[1] + '88',
      1.6
    );
    d.path(
      'M-27 3Q-12 -31 -29 -67L-14 -53L-12 -92L0 -64L7 -106L14 -46L29 -71Q15 -37 27 4Z',
      d.grad(0, -95, 0, 102, [colors[1], colors[2], colors[2]]),
      null
    );
    d.path('M-9 4L-13 -35L-4 -20L3 -65L11 4Z', '#ffffffd6', null);
    d.pair(() => {
      d.stroke('M40 -4L34 -31L45 -58M18 -91L30 -132', colors[2], 1.5);
      d.glow(12, -40, 40, colors[2], 0.36);
    });
  });
}
