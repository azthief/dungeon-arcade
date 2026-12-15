import { Ink, bone, gold, ink, steel } from './boss/Ink';
import type { MerchantStage } from '../data/merchant';

// Waist-up portraits painted in counter coordinates. The two hands sit on
// the near edge of the stall, with a separate layer of merchandise in front.
const mulberry = ['#ff836f', '#cd324a', '#751f40', '#31192e'];
const water = ['#9afcfa', '#2493a9', '#224065', '#171834'];
const violet = ['#dab5ff', '#8250bc', '#422669', '#1c142f'];
const ember = ['#ffc07d', '#d75521', '#953823', '#46192c'];
const oak = ['#e9ac58', '#925032', '#582934', '#241524'];
const cloth: Record<MerchantStage, string[]> = {
  stage1: mulberry,
  stage2a: water,
  stage2b: violet,
  stage3: ember,
  stage4: ['#90c7ff', '#5055ce', '#2c2666', '#171c43'],
};
const light: Record<MerchantStage, string> = {
  stage1: '#ffb44d',
  stage2a: '#50fada',
  stage2b: '#f87adb',
  stage3: '#ff742a',
  stage4: '#70caff',
};

function coat(d: Ink, fabric: string[], rim: string[]) {
  d.pair(() => {
    d.path('M0 33Q48 24 84 53L109 98Q112 114 95 116H0Z', d.metal(20, 110, fabric), ink, 3);
    d.path('M0 33L48 25L72 48L53 57L64 62L9 116H0Z', d.metal(22, 95, rim), ink, 2.8);
    d.stroke('M48 31L65 47L45 57L55 62L12 107', gold[1], 2);
    d.path('M38 28L24 34L0 89V115L13 104Z', d.metal(30, 70, gold), ink, 1.7);
    d.stroke('M60 54L61 96M102 88L67 75L86 91L72 101', fabric[3], 4);
    d.stroke('M77 51Q88 63 93 77', fabric[0], 2);
    d.oval(62, 60, 9, 9, d.metal(51, 18, gold));
    d.jewel(62, 60, 6, rim[1]);
  });
  d.path('M-27 29L0 87L28 31Z', d.metal(32, 62, rim));
  d.jewel(0, 79, 13, fabric[1]);
}

function fox(d: Ink) {
  coat(d, water, mulberry);
  const fur = d.metal(-60, 94, ['#ffce74', '#fd8537', '#da4019', '#7c2126']);
  d.pair(() => {
    d.path('M19 -50Q40 -86 77 -87Q79 -46 58 -14L30 0Z', d.metal(-86, 75, ember), ink, 3);
    d.path('M40 -66L60 -61L56 -73L74 -85L67 -52L51 -31L31 -42Z', '#4b1c28');
    d.path('M39 -52L67 -74L59 -43L49 -30L37 -33Z', '#f89c70');
    d.stroke('M48 -61Q56 -69 69 -75L66 -60', '#ffce8e', 2);
  });
  d.path('M-55 -7Q-60 -55 0 -62Q56 -57 56 -7L72 16L52 19L62 25L0 55L-62 25L-52 19L-72 16Z', fur, ink, 3);
  d.pair((side) => {
    d.path('M0 21Q15 1 45 2L63 0L56 12L68 15L43 20L57 25L35 34L11 43L0 52Z', d.metal(-2, 65, bone), null);
    d.path('M8 7Q19 -14 50 -14Q27 -10 12 12Z', '#562032', null);
    d.path('M13 2Q24 -11 46 -9L40 -5Q30 14 13 2Z', '#ffd27c', ink, 2);
    d.oval(27, 0, 6, 6, '#2a1631', null);
    d.oval(29, -3, 2.3, 2.3, '#fff8c1', null);
    d.path('M11 -9Q19 -25 32 -22L40 -18Q27 -19 11 -9Z', '#fff4c1', null);
    d.stroke('M28 15L57 11M30 19L60 21', '#9a5748', 1.3);
    if (side > 0) d.oval(55, 25, 9, 13, null, '#ffcf54', 3.5);
  });
  d.path('M-21 21Q-8 12 0 6Q12 18 21 21L11 35L0 44L-11 35Z', '#fff0b7', null);
  d.path('M-16 30Q1 35 20 24Q-3 51 -16 30Z', '#502034', ink, 1.6);
  d.path('M-10 18Q0 14 11 18Q10 24 0 28Q-11 24 -10 18Z', '#2f1834');
  d.stroke('M-6 19L-1 18', '#fff7e0', 2);
  d.path('M-53 -39Q-42 -72 1 -73L54 -64L40 -55L55 -33Z', d.metal(-76, 53, mulberry), ink, 2.8);
  d.path('M-57 -37Q-32 -60 17 -49L52 -39L56 -22Q-2 -43 -54 -17Z', d.metal(-53, 36, mulberry), ink, 2.8);
  d.stroke('M-51 -24Q-8 -45 51 -27M-40 -57L-29 -62L-3 -65', gold[0], 2);
  d.jewel(1, -39, 12, '#1dd8df');
  d.stroke('M-28 48Q-9 74 33 47M-22 56Q-8 77 32 59', gold[1], 2);
}

function raven(d: Ink) {
  coat(d, water, ['#919bbc', '#46365e', '#24203e', '#120e1c']);
  d.path('M-80 44L-66 3Q-61 -72 2 -83L45 -61L64 -26L73 35L40 57L-18 63Z', d.metal(-81, 171, water), ink, 3.4);
  d.path('M-61 30Q-41 -44 1 -65Q48 -51 56 1L49 35L-17 57Z', '#191529', gold[1], 3);
  d.path('M-44 -3L-33 -39L1 -61L36 -45L51 -8L34 33L-16 41Z', d.metal(-60, 100, bone), ink, 2.6);
  d.stroke('M-75 34L-54 3L-49 -23M-52 -39L-44 -50L-21 -63', water[0], 2);
  d.path('M-59 25L-37 18L-17 5L7 -39L-2 15L-47 40Z', '#4b4257');
  for (const x of [-15, 36]) {
    d.oval(x, -7, 21, 22, d.metal(-30, 44, gold), ink, 2.6);
    d.oval(x, -7, 16, 17, d.metal(-20, 20, water), '#30203a', 2.4);
    d.oval(x + 3, -7, 5, 11, '#54ffe9', '#336088', 1);
    d.stroke('M' + (x - 11) + ' -9l4 -7l5 -2', '#e6fffa', 2.6);
    d.glow(x, -7, 23, '#24e3d6', 0.3);
  }
  d.path('M5 -14Q24 -8 53 24Q71 47 64 62Q47 43 12 33L-11 21Z', d.metal(-3, 68, bone), ink, 2.8);
  d.path('M-8 20L5 9L49 38L63 59Q39 38 10 33Z', '#795756', null);
  d.stroke('M9 -7L51 26M-1 14L15 25', '#fff6ce', 2.5);
  for (let i = 0; i < 4; i++) d.oval(8 + i * 8, 14 + i * 4, 2.6, 2.8, ink, null);
  d.jewel(5, -46, 11, '#28ffcd');
  d.stroke('M-74 36Q-51 63 -7 60L20 76L43 63', gold[1], 2.5);
}

function smith(d: Ink) {
  coat(d, oak, steel);
  const skin = ['#ffd191', '#d07543', '#a44239', '#4d1c31'];
  d.path('M-57 -2Q-61 -71 -1 -72Q52 -71 56 -6L63 30L2 58L-62 24Z', d.metal(-70, 120, skin), ink, 3.1);
  d.pair(() => {
    d.path('M42 3Q65 -29 65 3L57 27L76 45L58 43L54 71L32 60L23 101L0 110V38Z', d.metal(-13, 138, ember), ink, 3);
    d.stroke('M5 68L17 85L19 59M31 49L44 58L44 36M41 32L63 44', ember[0], 2.5);
    d.path('M5 -5L45 -12L33 5L14 6Z', '#fff5cb', ink, 2.5);
    d.oval(23, -2, 5, 7, ink, null);
    d.path('M3 -3L12 -21L37 -31L53 -24L47 -21L56 -16L32 -16L8 -6Z', d.grad(28, -32, 7, 28, bone));
    d.path('M10 19Q24 10 38 25L64 18L58 31Q45 47 18 30L5 26L0 31V21Z', d.grad(14, 15, 17, 30, bone), ink, 2.4);
    d.stroke('M10 21L42 31L52 28', bone[0], 2);
    d.oval(44, -42, 10, 9, d.metal(-52, 17, steel));
    d.oval(24, -43, 19, 18, d.grad(26, -61, 5, 34, gold), ink, 2.5);
    d.oval(24, -43, 14, 12, d.grad(16, -57, 9, 24, steel));
    d.stroke('M17 -46L22 -51L28 -52', '#efffff', 2.5);
  });
  d.path('M-12 -9Q0 -18 12 -9L20 7Q24 21 3 24Q-24 24 -19 7Z', d.metal(-11, 41, skin));
  d.stroke('M-11 5L-8 0L-1 -3', '#ffd284', 3);
  d.path('M-21 39Q0 30 26 35Q7 62 -21 39Z', ink);
  d.path('M-14 39L6 36L8 40L12 36L19 36L12 43L-6 43Z', '#fff1d5', null);
  d.path('M-17 74L16 73L13 93L-11 92Z', d.metal(72, 23, gold));
  d.jewel(0, 83, 7, '#cb2647');
}

function muse(d: Ink, stars: boolean) {
  const hair = stars ? ['#b7ebff', '#5c87df', '#47409f', '#251842'] : ['#fffced', '#f5d6fa', '#b888cb', '#653b7d'];
  const skin = stars ? ['#ffc297', '#b9654a', '#77334a', '#3c1d32'] : ['#ffe8c6', '#f6ac91', '#b54b5c', '#692748'];
  const gem = stars ? '#62ecff' : '#ec2b71';
  d.path('M-69 65Q-90 48 -57 -18Q-55 -79 7 -75Q59 -76 63 -15L87 53Q67 84 0 54Z', d.metal(-71, 134, hair), ink, 3);
  coat(d, stars ? violet : mulberry, stars ? water : violet);
  d.path('M-19 27L-21 50L-35 57L1 84L35 57L19 47L18 27Z', d.metal(23, 50, skin));
  d.pair((side) => {
    d.path('M37 -7L75 -15Q67 18 41 20Z', d.metal(-13, 42, skin), ink, 2.6);
    d.stroke('M46 7L63 -6L55 7', skin[2], 2.5);
    d.jewel(55, 16, 6, gem);
    d.path('M47 -22Q45 18 59 36Q78 60 53 81Q64 56 46 49L51 68Q29 53 37 24Z', d.metal(-17, 103, hair));
    d.stroke('M41 29Q42 41 55 48Q66 55 59 70', hair[0], 2);
    if (!stars && side < 0)
      d.path('M49 -51Q62 -76 68 -71L59 -54L80 -62L71 -42L79 -34L56 -25Z', d.grad(58, -68, 12, 48, mulberry));
  });
  d.path('M-42 -7Q-44 -50 0 -55Q46 -48 43 -6L35 28L7 50H-4Q-44 31 -42 -7Z', d.metal(-20, 113, skin), ink, 2.6);
  d.pair(() => {
    d.path('M9 4Q19 -7 33 -3L40 -8L35 1Q21 15 9 4Z', '#ffeed9', ink, 1.5);
    d.path('M9 4Q18 -7 34 -6L41 -10L36 -2Q17 -3 9 4Z', ink, ink, 1.3);
    d.oval(21, 2, 5.5, 6.5, stars ? '#1884a8' : '#70357f', ink, 1.2);
    d.oval(22, 1, 2.7, 5, ink, null);
    d.oval(18, 0, 2.4, 2.1, '#fffce6', null);
    d.stroke('M8 -8Q20 -19 32 -14', hair[3], 2.7);
    d.stroke('M22 14L30 11', skin[1], 2.4);
  });
  d.stroke('M1 5L-3 18L2 20', skin[2], 1.6);
  d.path('M-12 27Q-2 30 13 25Q2 40 -12 27Z', '#a12745', '#55172c', 1.5);
  d.stroke('M-6 28L8 27', '#ffdec1', 2);
  d.path(
    'M-40 18Q-69 -16 -43 -45Q-23 -76 8 -66Q48 -66 57 -25L46 12Q43 -22 15 -30L30 -18Q0 -15 -11 -38Q-26 -22 -41 -11Z',
    d.metal(-64, 94, hair),
    ink,
    2.6
  );
  d.stroke('M-48 -16Q-46 -40 -22 -48M-32 -25Q-23 -29 -16 -39M8 -57Q38 -54 47 -32', hair[0], 2.8);
  if (stars) {
    d.path(
      'M-51 -22L-65 -64L-36 -42L-30 -70L0 -45L31 -72L34 -43L65 -68L49 -23L0 -1Z',
      d.metal(-72, 82, gold),
      ink,
      2.7
    );
    d.path('M-52 -47L0 -25L52 -48L40 -26L0 -6L-41 -25Z', d.metal(-50, 62, violet));
  } else d.path('M-55 -35L-20 -28L0 -41L19 -28L51 -35L0 -12Z', d.metal(-46, 42, gold));
  d.jewel(0, -24, 13, gem);
  d.stroke('M-23 48Q0 70 25 48M-25 52Q0 79 26 53', gold[0], 2);
  d.jewel(0, 68, 9, gem);
}

function bottle(d: Ink, color: string) {
  d.path(
    'M-8 -51H8V-34Q29 -23 14 -5Q0 3 -14 -5Q-28 -23 -8 -34Z',
    d.grad(-18, -14, 37, 0, ['#566d85', '#bfeaff', '#4e5074', '#23223d', '#91c4d5']),
    ink,
    2.5
  );
  d.path(
    'M-16 -24Q-10 -19 15 -24Q22 -4 1 -4Q-19 -4 -16 -24Z',
    d.metal(-25, 26, [color, color, '#351b4b']),
    '#362344',
    1
  );
  d.path('M-7 -47L-9 -58H8L6 -47Z', d.metal(-54, 10, oak));
  d.path('M-11 -47H11V-40H-11Z', d.metal(-47, 8, gold));
  d.stroke('M-12 -10Q-19 -26 -7 -31M-3 -46H4', '#fcffed', 2.5);
  d.glow(3, -15, 21, color, 0.4);
}

function book(d: Ink, color: string[]) {
  d.path('M-36 -17H32Q25 -8 34 0H-36Q-43 -7 -36 -17Z', d.metal(-17, 20, color));
  d.path('M-21 -14H29V-4H-21Z', d.metal(-14, 10, bone), ink, 1);
  d.stroke('M-26 -16V-1M-31 -16V-1', gold[1], 2);
  d.stroke('M-19 -7L7 -8', bone[2], 1.2);
}

function lantern(d: Ink, glow: string) {
  d.stroke('M0 -70V-12', ink, 4);
  d.stroke('M0 -70V-12', gold[1], 1.2);
  d.path('M-15 -13L0 -27L15 -13L11 7L0 22L-11 7Z', d.metal(-20, 50, gold), ink, 2.5);
  d.path('M-10 -11H10L8 5L0 15L-8 5Z', d.metal(-11, 25, [glow, '#fffdd9', glow]));
  d.stroke('M-9 -10L0 3L9 -10M0 2V14', gold[3], 1.5);
  d.glow(0, 0, 48, glow, 0.65);
}

function wares(d: Ink, stage: MerchantStage) {
  const color = light[stage];
  d.at(-137, 303, -0.12, () => bottle(d, color), 1.15);
  d.at(-158, 308, 0.14, () => bottle(d, '#d85241'), 0.66);
  d.at(-103, 315, 0, () => bottle(d, stage === 'stage2a' ? '#3ad5b8' : '#4585ec'), 0.85);
  if (stage === 'stage3') {
    d.path('M77 263H172L161 280L144 284L149 301H96L103 284Z', d.grad(96, 263, 23, 39, steel), ink, 3);
    d.stroke('M83 267H166', steel[0], 3);
    d.at(114, 250, 0.39, () => {
      d.limb(-5, 0, -28, 66, 5, 4, oak);
      d.path('M-21 -10L-12 -14L18 -9L14 14L-11 10L-26 5Z', d.metal(-12, 27, steel));
      d.jewel(-3, 0, 7, '#ff6124');
    });
  } else if (stage === 'stage4') {
    d.oval(127, 297, 33, 9, d.grad(114, 288, 18, 17, gold));
    d.oval(127, 263, 32, 32, d.grad(105, 232, 38, 53, ['#e2fcff', color, '#7253e6', '#29174f']), gold[1], 2.4);
    d.stroke('M103 257Q109 240 125 239', '#f9e5ff', 3.5);
    d.at(127, 263, -0.33, () => d.oval(0, 0, 49, 11, null, gold[1], 2));
    d.glow(127, 264, 53, color);
  } else {
    d.at(132, 304, 0.05, () => book(d, mulberry));
    d.at(126, 288, -0.08, () => book(d, water));
    if (stage === 'stage2a') d.at(127, 271, 0.07, () => bottle(d, '#6dffaf'), 1.2);
    else if (stage === 'stage2b') {
      d.oval(121, 259, 14, 13, d.grad(115, 247, 11, 23, violet));
      d.path('M123 258Q120 210 176 187L166 215L156 217L159 222Z', d.grad(150, 203, 12, 39, bone));
      d.stroke('M133 229L133 239L145 234M146 215L148 222L155 220M162 201L161 208L166 206', bone[2], 1.4);
      d.stroke('M122 260L165 199', '#873b3a', 2);
    } else {
      d.path('M87 269Q75 217 119 220L148 239L141 267Z', d.grad(99, 211, 15, 59, oak), ink, 2.4);
      d.path('M98 264L93 224L102 220L108 268ZM132 268L128 226L136 230L141 265Z', d.grad(112, 219, 4, 47, gold));
      d.jewel(115, 250, 11, '#e53244');
    }
  }
  for (const [x, y, n] of [
    [-49, 318, 4],
    [-14, 322, 2],
    [47, 312, 7],
    [71, 322, 3],
    [88, 315, 1],
    [-75, 326, 1],
    [22, 327, 1],
  ]) {
    for (let i = 0; i < n; i++) d.oval(x, y - i * 4, 11, 3.8, d.grad(x, y - i * 4 - 3, 0, 8, gold), '#622c1c', 1.2);
  }
}

function stall(d: Ink, stage: MerchantStage) {
  const fabric = cloth[stage],
    color = light[stage];
  d.path('M-196 3H196V424H-196Z', d.metal(0, 280, ['#1a1428', fabric[2], '#191124']), '#c68a4f', 2);
  d.path(
    'M-125 270V150Q-123 66 0 23Q120 68 125 150V270',
    d.metal(41, 223, [fabric[2], fabric[3], '#100d1d']),
    '#774433',
    6
  );
  d.stroke('M-113 229V149Q-110 68 0 34Q110 70 113 149V231', '#c4904c', 1.5);
  d.glow(0, 148, 145, color, 0.48);
  d.pair(() => {
    for (const y of [184, 237]) {
      d.at(129, y, -0.16, () => bottle(d, color), 0.63);
      d.at(154, y, 0.08, () => bottle(d, '#723fac'), 0.76);
      d.poly([99, y, 184, y, 184, y + 13, 99, y + 11], d.metal(y, 15, oak));
    }
    d.path('M173 32H190V282H173Z', d.grad(171, 230, 21, 0, oak), ink, 2.8);
    for (const y of [73, 125, 248]) d.poly([169, y, 193, y, 193, y + 9, 169, y + 8], d.metal(y, 11, gold));
    d.path('M84 21L194 11Q184 93 112 138L149 145Q103 198 104 239L76 218L92 123L48 90Z', d.metal(39, 157, fabric));
    d.stroke('M99 128Q167 63 167 25M103 127Q162 92 179 52M98 151L90 200', fabric[0], 2);
    d.path('M89 120L128 132L123 147L85 134Z', d.grad(104, 118, 4, 27, gold));
    d.at(148, 94, 0, () => lantern(d, color));
  });
  for (let i = -4; i < 4; i++)
    d.at(i * 48, 8, 0, () => {
      const tone = i % 2 === 0 ? fabric : oak;
      d.path('M0 0H48V45Q24 68 0 45Z', d.metal(0, 66, tone), ink, 2);
      d.stroke('M2 40Q24 61 46 40', gold[1], 2);
      d.jewel(24, 48, 5, color);
    });
  d.path('M-158 5H158L138 39H-138Z', d.metal(6, 34, ['#623628', '#311828', '#1b1122']), gold[1], 2);
  d.at(0, 164, 0, () => {
    if (stage === 'stage1') fox(d);
    else if (stage === 'stage2a') raven(d);
    else if (stage === 'stage3') smith(d);
    else muse(d, stage === 'stage4');
  });
  d.path('M-192 266H192V358H-192Z', d.grad(0, 266, 0, 76, ['#a75836', '#56252a', '#7f392d', '#401929']), ink, 3);
  for (const y of [284, 306, 327]) {
    d.poly([-190, y, 190, y, 190, y + 2, -190, y + 2], '#341627', null);
    d.stroke('M-189 ' + (y + 3) + 'h378', '#a76542', 1);
    d.pair(() =>
      d.at(95, y - 15, 0, () => {
        d.stroke('M2 4L48 5L61 3L72 4M36 9L40 8L61 10L89 9M11 11L29 10', '#d18854', 0.8);
        d.stroke('M12 13L53 11L69 14L91 13M66 6L88 5', '#411a23', 1);
      })
    );
  }
  d.stroke('M-188 269H189M-180 329L-80 328M43 286H181', '#e59e51', 1.6);
  d.path('M-82 269H82L107 336H-107Z', d.metal(268, 72, fabric), gold[1], 2);
  d.pair(() => {
    d.stroke('M76 273L96 331H4', gold[2], 2);
    d.stroke('M77 281L88 317L84 313L87 324L76 320L79 324L61 326', gold[0], 1.4);
    d.oval(64, 279, 36, 7, '#10081999', null);
    d.oval(140, 303, 44, 7, '#10081988', null);
    const hand = stage === 'stage1' ? oak : stage === 'stage3' ? steel : fabric;
    d.path('M43 250L75 241L85 258L44 270Z', d.grad(60, 244, 6, 26, gold));
    d.path('M34 277Q30 256 50 251Q84 242 82 274L72 280Z', d.grad(59, 244, 13, 38, hand), ink, 2.6);
    for (let i = 0; i < 3; i++) d.oval(45 + i * 12, 271 + (i % 2) * 2, 7, 10, d.grad(65, 254, 2, 29, hand));
    d.jewel(58, 260, 5, color);
  });
  wares(d, stage);
  d.path('M-195 339H195V422H-195Z', d.metal(338, 77, ['#703835', '#2c1725', '#1e1122']), gold[2], 3);
  d.path('M-185 361L-172 348H172L185 361V401L172 414H-172L-185 401Z', '#1a1021', '#b07b46', 1.6);
  d.pair(() => {
    d.jewel(178, 346, 8, color);
    d.stroke('M177 391L165 405H148L158 400L166 401L170 395L168 387L175 380', gold[2], 1.1);
    d.stroke('M144 355L156 357L166 354L174 359L169 363', gold[2], 1.2);
    d.stroke('M82 25L99 22L123 24L135 21M120 24L127 27L120 29', gold[1], 1.2);
  });
}

// One cached texture per visited shop, no path or gradient work in update().
export function merchantArt(stage: MerchantStage): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 864;
  const c = canvas.getContext('2d')!;
  c.scale(2, 2);
  c.translate(200, 0);
  c.lineJoin = c.lineCap = 'round';
  stall(new Ink(c), stage);
  return canvas;
}
