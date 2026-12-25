import { Ink, bone, gold, ink, steel } from './boss/Ink';

// Bake once at boot. Chest frames share a floor pivot across all three states.
function bake(width: number, height: number, draw: (d: Ink) => void): HTMLCanvasElement {
  const hi = document.createElement('canvas');
  hi.width = width * 2;
  hi.height = height * 2;
  const ctx = hi.getContext('2d')!;
  ctx.scale(2, 2);
  ctx.lineJoin = ctx.lineCap = 'round';
  draw(new Ink(ctx));
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  out.getContext('2d')!.drawImage(hi, 0, 0, width, height);
  return out;
}

const bronze = ['#ffedaf', '#d5a359', '#85522c', '#361e24'];
const glaze = ['#dafbff', '#73b1c0', '#2f536d', '#1c2542'];
const wood = ['#ebaa60', '#a35d34', '#6b341e', '#2c1420'];

function brass(d: Ink, x: number, y: number, w: number, h: number) {
  d.at(x, y, 0, () => {
    d.poly(
      [-w / 2, -h / 2, w / 2, -h / 2, w / 2, h / 2, -w / 2, h / 2],
      d.grad(-w / 2, 0, w, 0, [bronze[2], bronze[0], bronze[1], bronze[2], bronze[3], bronze[1]]),
      ink,
      1.2
    );
  });
}

function amphora(d: Ink) {
  d.pair(() => {
    d.path(
      'M8 -35C20 -50 28 -40 22 -28Q21 -23 15 -21L15 -26Q25 -35 19 -38Q17 -39 10 -31Z',
      d.metal(-43, 18, bronze),
      ink,
      1.5
    );
    d.stroke('M13 -38Q25 -47 22 -34', '#ffe4ae', 1.2);
  });
  const belly = 'M-10 -44H10L8 -35C25 -29 15 -11 8 -6H-8C-15 -11 -25 -29 -8 -35Z';
  d.path(
    belly,
    d.grad(-17, -28, 33, 4, ['#151632', '#416582', '#9acfce', '#577d96', '#213450', '#121531', '#487185']),
    ink,
    2.2
  );
  d.stroke('M-11 -4Q-16 -1 -11 0H11Q16 -1 11 -4Z', ink, 1.3);
  brass(d, 0, -4, 21, 4);
  brass(d, 0, -1, 25, 3);
  brass(d, 0, -45, 24, 4);
  d.oval(0, -47, 12, 3.3, d.metal(-50, 7, bronze), ink, 1.4);
  d.oval(0, -47, 9, 1.8, ink, null);
  brass(d, 0, -36, 19, 3);
  d.pair(() => {
    d.path('M1 -31L8 -28L11 -31L16 -27L13 -24L9 -26L4 -21Z', d.metal(-32, 11, bronze), ink, 1);
    d.stroke('M3 -14Q6 -7 9 -14Q10 -18 6 -18Q3 -18 6 -15M13 -24Q15 -20 11 -15', bronze[1], 1.1);
    d.path('M0 -10Q5 -6 11 -12L9 -7H0Z', bronze[1], ink, 0.8);
  });
  d.stroke('M-11 -24Q-13 -20 -11 -17M-7 -40V-38', '#deffff', 1.6);
  d.jewel(0, -23, 7, '#eb1f3b');
  d.oval(-1.2, -25, 1.3, 1.5, '#fffbed', null);
}

function shard(d: Ink) {
  d.path('M-5 -3L1 -5L5 1L-2 5L-4 1Z', d.metal(-5, 10, glaze), ink, 1.4);
  d.stroke('M-4 -2L1 -4L4 0', bronze[0], 1.4);
}

function debris(d: Ink) {
  d.path('M-12 -12L-5 -7L1 -15L5 -9L13 -13L9 -3L-7 -2Z', d.metal(-12, 11, glaze));
  d.stroke('M-12 -11L-5 -6L0 -13L5 -8L11 -11', '#9dd7da', 1.2);
  brass(d, 0, -2, 22, 3);
  for (const [x, y, angle] of [
    [-21, -4, -0.36],
    [-11, -3, 0.8],
    [-6, -7, -1.4],
    [17, -6, 0.34],
    [22, -2, -1.5],
  ]) {
    d.at(x, y, angle, () => shard(d), 0.8);
  }
  d.jewel(6, -3, 3.5, '#d82648');
}

function coffer(d: Ink, frame: number, grand: boolean) {
  const bands = grand ? gold : steel;
  const trim = d.metal(-40, 39, bands);
  if (frame !== 0) {
    d.path('M-22 -21L-25 -47Q0 -53 25 -47L22 -21Z', d.metal(-50, 27, wood));
    d.path('M-19 -23L-21 -43Q0 -47 21 -43L19 -23Z', '#25111b', bronze[1], 2);
    if (frame === 1) {
      d.oval(0, -25, 23, 6, '#ffb138', ink);
      for (const [x, y] of [
        [-18, -29],
        [17, -28],
        [7, -31],
        [-6, -33],
        [-12, -29],
        [0, -28],
        [12, -27],
      ]) {
        d.oval(x, y, 5, 2.7, d.grad(x, y - 2, 0, 4, gold), '#793c18', 0.9);
      }
      d.glow(0, -31, 25, '#ffb82c');
    } else {
      d.path('M-25 -25L-20 -32H20L25 -25Z', d.metal(-32, 7, wood));
      d.path('M-21 -25L-18 -30H18L21 -25Z', '#100a10', null);
    }
  } else {
    d.path('M-25 -22V-31Q-24 -44 -14 -44H14Q24 -44 25 -31V-22Z', d.metal(-44, 22, wood));
    d.stroke('M-22 -38H22M-24 -32H24M-24 -26H24', '#4a2020', 1.5);
    d.stroke('M-18 -41H18M-20 -37H16', '#ffd393', 1.1);
    d.pair(() => d.path('M12 -23L11 -44H16L18 -23Z', trim, ink, 1.4));
  }
  d.path('M-25 -23H25L23 -2H-23Z', d.metal(-24, 24, wood));
  d.stroke('M-23 -14H23M-23 -8H23', ink, 1.2);
  d.path('M-25 -25H25V-20H-25ZM-23 -5H23V-1H-23Z', d.metal(-28, 27, bronze), ink, 1.5);
  d.pair(() => {
    d.path('M13 -25H19L18 -1H12Z', d.metal(-26, 26, bands), ink, 1.4);
    for (const y of [-21, -13, -5]) d.oval(15, y, 1.4, 1.4, bronze[0], ink, 0.9);
  });
  d.path('M-7 -21L0 -27L7 -21V-12L0 -9L-7 -12Z', d.metal(-27, 17, gold));
  if (grand) d.jewel(0, -18, 5, '#f12757');
  else d.path('M-2 -13L-1 -17Q-5 -22 0 -22Q5 -22 1 -17L2 -13Z', ink, null);
}

export function treasureSheet(kind: 'chest' | 'urn' | 'grand'): HTMLCanvasElement {
  const width = kind === 'urn' ? 56 : kind === 'grand' ? 76 : 64;
  const frames = kind === 'urn' ? 2 : 3;
  return bake(width * frames, 64, (d) => {
    for (let frame = 0; frame < frames; frame++)
      d.at(
        (frame + 0.5) * width,
        57,
        0,
        () => {
          if (kind === 'urn') frame ? debris(d) : amphora(d);
          else coffer(d, frame, kind === 'grand');
        },
        kind === 'grand' ? 1.18 : 1,
        1
      );
  });
}

function coins(d: Ink) {
  for (const [x, y, n] of [
    [4, -2, 4],
    [-6, 6, 3],
    [8, 10, 2],
  ]) {
    for (let i = 0; i < n; i++) {
      d.at(x, y - i * 3, 0, () => {
        d.oval(0, 2, 8, 4, d.metal(-2, 7, gold), ink, 1.4);
        d.oval(0, 0, 8, 3.5, d.metal(-4, 7, gold), '#8f4717', 1);
        d.oval(0, 0, 4, 1.5, '#ffe277', null);
      });
    }
  }
  d.jewel(-9, 8, 4, '#ee214f');
}

function roast(d: Ink) {
  d.path('M-10 5L-14 7Q-20 6 -18 11L-14 12Q-14 18 -9 15L-9 12L-5 9Z', d.metal(6, 11, bone));
  d.path(
    'M-12 6Q-9 -9 3 -14C18 -20 23 1 11 6Q2 10 -8 11Z',
    d.metal(-16, 28, ['#ffcf88', '#d97126', '#8f291f', '#391124'])
  );
  d.stroke('M-7 1Q-3 -10 5 -11M8 -9Q12 -8 12 -3', '#ffe7af', 2);
  d.stroke('M-3 0L3 5M3 -4L9 1', '#732528', 1.6);
}

function parchment(d: Ink) {
  d.at(0, 0, 0.69, () => {
    d.path('M-6 -14H7L5 -1L7 14H-7L-5 1Z', d.grad(-6, 0, 12, 0, bone));
    for (const y of [-14, 14]) d.oval(0, y, 7, 3, d.grad(-6, 0, 12, 0, bone), ink, 1.3);
    d.oval(0, 14, 4, 1.6, '#76462a', null);
    d.stroke('M-5 -1H5M1 0L10 8L8 11M2 0L13 2', '#c42c44', 2.7);
    d.jewel(1, -1, 4, '#cc3cff');
  });
}

function flask(d: Ink, red: boolean) {
  const glass = red ? ['#fff0c3', '#d84b5f', '#77213a', '#2c1632'] : glaze;
  const hue = red ? '#ff1645' : '#21dfff';
  d.path('M-5 -14H5L4 -7Q17 -3 11 7L7 13H-7L-11 7Q-17 -3 -4 -7Z', d.metal(-13, 27, glass));
  d.path(
    'M-10 0Q-4 -4 0 -1T10 -1L6 10H-6Z',
    d.metal(-2, 12, red ? ['#ff8a93', '#e20d39', '#660d55'] : ['#c9fafd', '#1cacf4', '#1d369b']),
    null
  );
  brass(d, 0, -12, 13, 4);
  brass(d, 0, 12, 15, 3);
  d.stroke('M-8 -2Q-11 1 -8 5M-3 -4L-1 -5', '#fff4ee', 1.9);
  d.glow(2, 4, 9, hue);
  d.stroke('M2 0V8M-1 3H5', '#fffceb', 1.8);
}

function blade(d: Ink, color: string, short = false) {
  d.at(0, 0, Math.PI / 4, () => {
    d.path(
      short ? 'M0 -17L4 2L1 6H-1L-4 2Z' : 'M0 -23L4 -15L3 6H-3L-4 -15Z',
      d.grad(-4, 0, 8, 0, ['#fffef6', color, '#2c2747'])
    );
    d.path('M0 -16L2 4L0 2Z', '#fffadd', null);
    d.path('M-2 6H2V16H-2Z', d.metal(6, 10, wood));
    d.path('M-10 1L-6 4L0 3L6 4L10 1L9 8L0 6L-9 8Z', d.metal(0, 8, gold), ink, 1.6);
    d.jewel(0, 6, 3, color);
    d.oval(0, 16, 3, 3, d.metal(13, 6, gold), ink, 1.4);
    if (!short) d.glow(0, -8, 7, color, 0.48);
  });
}

function tome(d: Ink, launcher: boolean) {
  d.path('M-13 -13L-9 -16H12V12L8 15H-13Z', d.metal(-14, 30, bone));
  d.path('M-9 -16H12V12H-9Z', d.metal(-14, 27, launcher ? glaze : wood), ink, 1.5);
  d.path('M-7 -14H10V10H-7Z', null, bronze[0], 1.2);
  d.stroke(launcher ? 'M1 6V-9L-4 -4M1 -9L7 -4' : 'M1 6V-9M-5 -2H7', launcher ? '#aeffff' : '#ffdf71', 2.6);
}

function oilFlask(d: Ink) {
  d.glow(0, -14, 10, '#ff8e24', 0.85);
  d.path('M-4 -10H4L3 -5Q15 -2 11 8L7 14H-7L-11 8Q-15 -2 -3 -5Z', d.metal(-10, 24, ['#ffd892', '#c85b22', '#5b2214', '#261016']));
  d.path('M-9 2Q-3 -1 0 1T9 0L6 11H-6Z', d.metal(0, 11, ['#ffe382', '#ff7b1c', '#9c230d']), null);
  brass(d, 0, -9, 12, 3.5);
  d.stroke('M-7 1Q-10 4 -7 8', '#fff0c8', 1.7);
  d.path('M-2 -10L0 -18L4 -12L1 -9Z', '#ffdf78', '#c63b0b', 1);
  d.path('M0 -11Q-4 -15 0 -19Q5 -15 2 -10Z', '#fff7ba', null);
}

function warHammer(d: Ink) {
  d.at(0, 1, Math.PI / 4, () => {
    d.path('M-2.2 -12H2.2V16H-2.2Z', d.metal(-12, 28, wood), ink, 1.3);
    d.path('M-13 -14H13L11 -4H-11Z', d.grad(-13, 0, 26, 0, ['#333b56', '#c5d7ec', '#ffffff', '#687b9e', '#262b42']), ink, 1.6);
    d.path('M-13 -14L-16 -10L-13 -4H-9V-14ZM13 -14L16 -10L13 -4H9V-14Z', d.metal(-14, 10, gold), ink, 1.3);
    d.path('M-4 -15H4V-3H-4Z', d.metal(-15, 12, gold), ink, 1.2);
    d.jewel(0, -9, 2.8, '#ff7d2c');
    d.oval(0, 16, 3.2, 3.2, d.metal(13, 6, gold), ink, 1.3);
  });
}

function cursedBladeIcon(d: Ink) {
  d.glow(0, -4, 15, '#9d38ff', 0.68);
  d.at(0, 0, Math.PI / 4, () => {
    d.path('M0 -23L5 -13L2 -5L5 2L3 6H-3L-5 0L-2 -7L-5 -15Z', d.grad(-5, 0, 10, 0, ['#e8c4ff', '#6a1db8', '#1b072e']), ink, 1.5);
    d.stroke('M0 -18L-1 -8L1 1', '#ff54b8', 1.3);
    d.path('M-2 6H2V16H-2Z', d.metal(6, 10, ['#5e3c6b', '#2c1538', '#14081c']), ink, 1.2);
    d.path('M-11 0L-6 5L0 3L6 5L11 0L8 9L0 6L-8 9Z', d.metal(0, 9, ['#9678b5', '#3d2459', '#170a24']), ink, 1.5);
    d.jewel(0, 5, 3.6, '#ff2668');
    d.oval(0, 16, 3, 3, '#6e349e', ink, 1.3);
  });
}

function legendBladeIcon(d: Ink) {
  d.glow(0, -4, 17, '#ffe066', 0.85);
  d.at(0, 0, Math.PI / 4, () => {
    d.path('M0 -24L5 -14L4 6H-4L-5 -14Z', d.grad(-5, 0, 10, 0, ['#ffffff', '#fff09e', '#f5ae34', '#fff9d6']), ink, 1.5);
    d.path('M0 -22L2 5L0 3Z', '#ffffff', null);
    d.path('M-2 6H2V16H-2Z', d.metal(6, 10, ['#fff0c2', '#d48d2c', '#6e3b14']), ink, 1.2);
    d.path('M-12 -1L-6 3L0 1L6 3L12 -1L9 8L0 5L-9 8Z', d.metal(-1, 9, gold), ink, 1.6);
    d.jewel(0, 4.5, 3.6, '#48e6ff');
    d.oval(0, 16, 3.4, 3.4, d.metal(13, 6, gold), ink, 1.4);
  });
  d.path('M-12 -12L-10 -8L-6 -10L-10 -6L-12 -2L-14 -6L-18 -10L-14 -8Z', '#fffce0', null);
}

export function lootTextures(): Array<[string, HTMLCanvasElement]> {
  const icons: Record<string, (d: Ink) => void> = {
    pickup_gold: coins,
    pickup_meat: roast,
    pickup_scroll: parchment,
    pickup_dagger_pack: (d) => blade(d, '#c2def2', true),
    pickup_holy_water_pack: (d) => flask(d, false),
    pickup_oil_pack: oilFlask,
    pickup_hammer_pack: warHammer,
    icon_potion: (d) => flask(d, true),
    icon_weapon_iron: (d) => blade(d, '#b5e3f4'),
    icon_weapon_flame: (d) => blade(d, '#ff732a'),
    icon_weapon_storm: (d) => blade(d, '#39ddff'),
    icon_weapon_eclipse: (d) => blade(d, '#ff245d'),
    icon_weapon_cursed: cursedBladeIcon,
    icon_weapon_legend: legendBladeIcon,
    icon_skill_launcher: (d) => tome(d, true),
    icon_skill_stun: (d) => tome(d, false),
  };
  const result: Array<[string, HTMLCanvasElement]> = [];
  const aliases: Record<string, string> = {
    pickup_scroll: 'icon_scroll',
    pickup_dagger_pack: 'icon_dagger',
    pickup_holy_water_pack: 'icon_holy_water',
    pickup_oil_pack: 'icon_burning_oil',
    pickup_hammer_pack: 'icon_war_hammer',
  };
  for (const [key, paint] of Object.entries(icons)) {
    const width = key === 'pickup_meat' ? 44 : 40;
    const canvas = bake(width, 40, (d) => d.at(width / 2, 20, 0, () => paint(d)));
    result.push([key, canvas]);
    if (aliases[key]) result.push([aliases[key], canvas]);
  }
  result.push(['fx_urn_chip', bake(14, 14, (d) => d.at(7, 7, 0, () => shard(d)))]);
  result.push([
    'fx_loot_glint',
    bake(20, 20, (d) => {
      d.glow(10, 10, 10, '#fffcca', 0.55);
      d.path('M10 0L12 8L19 10L12 12L10 20L8 12L1 10L8 8Z', '#fffde8', null);
      d.oval(10, 10, 2.2, 2.2, '#fff', null);
    }),
  ]);
  return result;
}
