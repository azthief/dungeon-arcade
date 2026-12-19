import type { StageId } from '../types/game';

type Brush = CanvasRenderingContext2D;
type Tint = string | CanvasGradient;
type FloorArt = {
  // Bounds of unobstructed paving in the original 1280 × 720 painting.
  crop: [left: number, top: number, right: number, bottom: number];
  shade: string;
  metal: string;
  stone: string;
};

const floors: Record<StageId, FloorArt> = {
  stage1: { crop: [196, 548, 1084, 716], shade: '#141327', metal: '#e7ba69', stone: '#493735' },
  stage2a: { crop: [232, 565, 1048, 718], shade: '#081529', metal: '#7dcbc8', stone: '#2e4554' },
  stage2b: { crop: [148, 550, 1132, 705], shade: '#241020', metal: '#ee9378', stone: '#563435' },
  stage3: { crop: [0, 532, 1280, 662], shade: '#1a0f1e', metal: '#ffa250', stone: '#50332a' },
  stage4: { crop: [0, 532, 1280, 662], shade: '#111b38', metal: '#abdbff', stone: '#323a54' },
  stage4b: { crop: [0, 532, 1280, 662], shade: '#29143d', metal: '#b9a7ed', stone: '#48355c' },
  stage5: { crop: [190, 581, 1090, 715], shade: '#1a0c22', metal: '#da8366', stone: '#422135' },
};

// Two mirrored courses make a seamless power-of-two tile. Matching endpoints
// are important because Phaser repeats this at the camera's full scroll speed.
export const FLOOR_WIDTH = 2048;
export const FLOOR_HEIGHT = 256;
const ledge = 178;
const ink = '#100b18';

function gradient(c: Brush, y: number, h: number, ...colors: string[]): CanvasGradient {
  const paint = c.createLinearGradient(0, y, 0, y + h);
  colors.forEach((color, i) => paint.addColorStop(i / (colors.length - 1), color));
  return paint;
}

function strip(c: Brush, y: number, h: number, paint: Tint) {
  c.fillStyle = paint;
  c.fillRect(0, y, FLOOR_WIDTH, h);
}

function draw(c: Brush, d: string, fill?: Tint, line?: Tint, width = 1) {
  const shape = new Path2D(d);
  if (fill) {
    c.fillStyle = fill;
    c.fill(shape);
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = width;
    c.stroke(shape);
  }
}

function ring(c: Brush, r: number, line: string, width = 1) {
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.strokeStyle = line;
  c.lineWidth = width;
  c.stroke();
}

function spokes(c: Brush, count: number, paint: (i: number) => void) {
  c.save();
  for (let i = 0; i < count; i++) {
    paint(i);
    c.rotate((2 * Math.PI) / count);
  }
  c.restore();
}

function rosette(c: Brush, metal: string) {
  ring(c, 74, metal, 2);
  ring(c, 70, metal, 1.5);
  ring(c, 55, metal, 1.6);
  spokes(c, 12, (i) => {
    draw(c, 'M0 -13 Q-21 -35 0 -53 Q21 -35 0 -13Z', i % 2 ? '#541635' : '#2e1429', metal, 1.5);
    draw(c, 'M0 -46 L4 -31 L0 -23 L-4 -31Z M0 -68 L4 -62 L0 -57 L-4 -62Z', metal);
  });
  spokes(c, 4, () => {
    draw(c, 'M-5 -4 L-12 -32 L0 -25 L12 -32 L5 -4Z', metal, ink, 1.6);
  });
  ring(c, 9, ink, 3);
  draw(c, 'M0 -8 L8 0 L0 8 L-8 0Z', '#ca3045', metal, 2);
}

function eclipse(c: Brush, metal: string) {
  // Long and short rays echo the corona above the throne.
  spokes(c, 24, (i) => {
    draw(c, i % 3 === 0 ? 'M-6 -41 L0 -94 L6 -41 L0 -46Z' : 'M-3 -41 L0 -68 L3 -41Z', metal);
  });
  c.beginPath();
  c.arc(0, 0, 36, 0, Math.PI * 2);
  c.fillStyle = ink;
  c.fill();
  ring(c, 38, '#ff7360', 4);
  ring(c, 33, '#ffbc80', 2);
  ring(c, 75, metal, 1.5);
  draw(c, 'M-15 17 Q-38 -9 -6 -27 Q-24 -4 -15 17Z M-16 -1 L0 -10 L16 -1 L0 8Z', metal);
}

function lily(c: Brush, metal: string) {
  // A quiet interval between the larger rose windows, clear at the spawn point.
  draw(c, 'M0 -54 L41 0 L0 54 L-41 0Z M0 -46 L34 0 L0 46 L-34 0Z', undefined, metal, 1.6);
  draw(c, 'M0 -32 Q16 -14 3 5 L3 17 L0 31 L-3 17 L-3 5 Q-16 -14 0 -32Z', metal);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    draw(c, 'M4 8 Q10 -19 21 -8 Q26 0 17 8 Q15 -7 6 12Z M0 8 L11 10 L8 14 L0 14Z', metal);
    draw(c, 'M41 0 H77 M44 0 Q57 -2 68 -16 Q63 -3 52 0 Q64 3 68 16 Q57 2 44 0Z', undefined, metal, 1.6);
    c.restore();
  }
}

function wingedCrown(c: Brush, metal: string) {
  draw(c, 'M-20 -22 L-9 -7 L0 -30 L9 -7 L20 -22 L14 12 L0 25 L-14 12Z', metal, ink, 2);
  draw(c, 'M0 -12 L7 2 L0 15 L-7 2Z', ink);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    draw(c, 'M17 10 L26 -20 L59 -43 L77 -3 L57 -12 L53 15 L37 4 L32 24Z', undefined, metal, 2.5);
    draw(c, 'M16 13 L59 -41 L37 5 L33 19 L34 2 L43 -19Z M41 -4 L59 -41 L52 9 L49 -13Z', metal);
    c.restore();
  }
}

function runner(c: Brush, royal: boolean) {
  const metal = royal ? '#cf9470' : '#d8a859';
  const y = royal ? 44 : 56;
  const h = royal ? 102 : 78;
  strip(c, y - 2, h + 6, '#05030e83');
  strip(
    c,
    y,
    h,
    royal
      ? gradient(c, y, h, '#220f2dea', '#4a1737cf', '#220e29de')
      : gradient(c, y, h, '#40122fe5', '#731832d4', '#410f27e3')
  );
  c.save();
  c.globalAlpha = 0.49;
  for (const edge of [y + 1, y + h - 10]) {
    strip(c, edge, 1.5, metal);
    strip(c, edge + 8, 1, metal);
    for (let x = 0; x < FLOOR_WIDTH; x += 32) {
      c.save();
      c.translate(x, edge);
      draw(c, 'M0 3 L8 8 L16 3 L24 8 L32 3', undefined, metal);
      draw(c, 'M13 6 L16 4 L19 6 L16 8Z', metal);
      c.restore();
    }
  }
  c.globalAlpha = royal ? 0.42 : 0.37;
  const alternating = royal ? [wingedCrown, eclipse] : [lily, rosette];
  for (let i = 0; i < FLOOR_WIDTH / 256; i++) {
    c.save();
    c.translate(i * 256 + 128, y + h / 2);
    c.scale(1, royal ? 0.42 : 0.36);
    alternating[i % 2](c, metal);
    for (const scale of [-1, 1]) {
      c.save();
      c.scale(scale, 1);
      draw(
        c,
        'M77 0 Q91 -3 99 -23 Q115 -52 124 -24 Q121 -10 113 -17 Q114 -24 117 -22 M77 0 Q95 7 104 33 Q109 44 116 35',
        undefined,
        metal,
        1.6
      );
      draw(c, 'M79 0 L121 -5 L128 0 L121 5Z M89 -17 Q75 -32 87 -45 Q94 -36 89 -17Z', metal);
      c.restore();
    }
    c.restore();
  }
  c.restore();
  // Worn nap and frayed binding are seeded so scrolling back never changes them.
  strip(c, y, h, gradient(c, y, h, '#10041c30', '#10041c00', '#10041c55'));
  for (let dy = 1; dy < h; dy += 3) strip(c, y + dy, 1, '#250b201f');
  for (let i = 0; i < 2400; i++) {
    const x = (i * 523) % FLOOR_WIDTH;
    const v = (i * 43 + Math.floor(i / 17) * 5) % h;
    c.fillStyle = i % 4 === 0 ? '#ffcc8d1c' : '#11041c50';
    c.fillRect(x, y + v, 1 + (i % 8), 0.8);
    if (i % 11 === 0) {
      c.fillStyle = i % 3 === 0 ? '#d8844447' : '#170e20a2';
      c.fillRect(x, y + (i % 2 ? h - 2 : -1), 0.8 + (i % 4), 2 + (i % 5));
    }
  }
}

function tombs(c: Brush, metal: string) {
  for (let x = 180; x < FLOOR_WIDTH; x += 512) {
    c.save();
    c.translate(x, 91);
    c.scale(1, 0.41);
    c.globalAlpha = 0.48;
    const slab = 'M-80 -92 H80 L110 -56 L79 103 H-79 L-110 -56Z';
    draw(c, slab, '#11222ebf', ink, 10);
    draw(c, slab, undefined, '#53797d', 3);
    draw(c, 'M-73 -82 H73 L99 -51 L72 91 H-72 L-99 -51Z', undefined, '#718585', 2);
    ring(c, 66, '#59727a', 3);
    spokes(c, 16, () => draw(c, 'M-4 -57 L0 -64 L4 -57 L0 -46Z', '#598583'));
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      draw(c, 'M25 -15 Q36 -54 84 -46 L67 -36 L80 -33 L50 -9 L61 -6 L40 9 L23 10Z', '#31444b', metal, 1.7);
      draw(c, 'M31 -1 L67 -32 M28 -11 L48 -31', undefined, '#6c8f90', 2);
      c.restore();
    }
    draw(c, 'M-19 15 L-33 8 Q-43 -37 0 -38 Q43 -37 33 8 L19 15 L16 34 L-16 34Z', '#667d7d', ink, 3);
    draw(c, 'M-25 -12 Q-7 -14 -7 5 Q-25 10 -25 -12Z M25 -12 Q7 -14 7 5 Q25 10 25 -12Z M0 3 L-6 16 L6 16Z', ink);
    draw(c, 'M-8 24 V32 M0 23 V35 M8 24 V32 M-18 21 H18', undefined, ink, 2);
    c.restore();
  }
}

function briars(c: Brush, metal: string) {
  for (const y of [28, 158]) {
    c.save();
    c.translate(0, y);
    c.scale(1, 0.45);
    c.globalAlpha = 0.43;
    strip(c, -15, 30, '#360e21b5');
    strip(c, -15, 1.8, metal);
    strip(c, 14, 2, metal);
    for (let x = 0; x < FLOOR_WIDTH; x += 128) {
      draw(c, 'M0 0 Q32 -24 64 0 Q96 24 128 0 M0 0 Q32 24 64 0 Q96 -24 128 0', undefined, metal, 1.7);
      draw(c, 'M16 -8 L22 0 L26 -12 M52 8 L56 0 L61 5 M76 -8 L81 0 L86 -11 M104 11 L110 1 L114 8', metal);
      c.translate(64, 0);
      spokes(c, 6, () => draw(c, 'M0 0 Q-12 -16 0 -19 Q12 -16 0 0Z', '#a0263e', '#f0916d', 1.4));
      ring(c, 6, '#ed8965', 2);
      c.translate(64, 0);
    }
    c.restore();
  }
  for (let i = 0; i < 104; i++) {
    c.save();
    c.translate(9 + ((i * 391) % (FLOOR_WIDTH - 18)), 10 + Math.cos(i * 12.7) ** 2 * 157);
    c.rotate(Math.sin(i) * 0.35);
    draw(c, 'M-4 1 Q-4 -3 4 -1 Q1 3 -4 1', i % 3 === 0 ? '#ed5d6899' : '#bd203d9b');
    c.restore();
  }
}

function compass(c: Brush, metal: string) {
  for (let x = 256; x < FLOOR_WIDTH; x += 512) {
    c.save();
    c.translate(x, 88);
    c.scale(1, 0.4);
    c.globalAlpha = 0.29;
    ring(c, 93, ink, 9);
    ring(c, 91, metal, 2);
    ring(c, 97, metal, 1.4);
    ring(c, 59, metal, 1.5);
    spokes(c, 32, (i) => {
      draw(c, 'M0 -87 V-77', undefined, metal, i % 4 === 0 ? 3 : 1);
      if (i % 4 === 0) {
        const tip = i % 8 === 0 ? -123 : -74;
        draw(c, `M-15 -15 L0 ${tip} L15 -15 L0 -33Z`, '#293855', metal, 1.5);
        draw(c, `M-14 -15 L0 ${tip} L0 -33Z`, metal);
      }
    });
    ring(c, 16, metal, 3);
    draw(c, 'M3 -15 L-10 3 H-1 L-5 15 L11 -4 H2Z', metal);
    c.restore();
  }
}

function foundry(c: Brush) {
  // Riveted brass tie plates span the naturally symmetric ends of the grating.
  for (let x = 0; x <= FLOOR_WIDTH; x += 512) {
    c.save();
    c.translate(x, 0);
    c.globalAlpha = 0.61;
    draw(c, 'M-10 0 H10 L19 180 H-19Z', gradient(c, 0, 178, '#301c20', '#614035', '#301f24'), ink, 2);
    draw(c, 'M-7 0 L-15 178 M7 0 L15 178', undefined, '#e09b6059', 2);
    for (let y = 16; y < 178; y += 24) {
      draw(c, `M-5 ${y - 3} l5 -1 5 1 v6 l-5 1 -5 -1Z`, '#724532', ink, 1.4);
      draw(c, `M-4 ${y} l3 -2 4 0`, undefined, '#f7b171a1');
    }
    c.translate(0, 91);
    c.scale(1, 0.58);
    spokes(c, 12, () => draw(c, 'M-4 -28 H4 L7 -17 H-7Z', '#754c36', ink, 1.2));
    ring(c, 18, '#996940', 5);
    ring(c, 23, ink, 2);
    draw(c, 'M0 -13 Q-1 -6 9 1 Q14 13 0 13 Q-12 13 -10 1 L-6 4Z', '#c25e32', ink, 2);
    c.restore();
  }
}

// The lower lip sits below the last traversable lane and stays dark under the HUD.
function coping(c: Brush, art: FloorArt) {
  const { metal, stone } = art;
  strip(c, ledge - 18, 18, gradient(c, ledge - 18, 18, '#10081a00', '#0c0818b5'));
  strip(c, ledge, 78, gradient(c, ledge, 39, stone, '#0b0711', '#080611'));
  strip(c, ledge, 7, gradient(c, ledge, 7, ink, stone, ink));
  strip(c, ledge + 2, 1, metal + '70');
  for (let x = 0; x <= FLOOR_WIDTH; x += 64) {
    c.save();
    c.translate(x, ledge + 8);
    draw(c, 'M-15 -1 L0 11 L15 -1 V3 L0 18 L-15 3Z', stone, ink, 1.4);
    draw(c, 'M-9 -2 L0 4 L9 -2 L0 10Z', metal + '88');
    draw(c, 'M-2 3 H2 L5 27 H-5Z', gradient(c, 3, 23, stone, ink), ink);
    draw(c, 'M5 11 Q31 -4 59 11', undefined, stone, 2);
    c.restore();
  }
}

export function paintStageFloor(c: Brush, id: StageId, source: HTMLImageElement | HTMLCanvasElement) {
  const art = floors[id];
  const [left, top, right, bottom] = art.crop;
  c.save();
  c.lineJoin = 'round';
  c.imageSmoothingQuality = 'high';
  for (let i = 0; i < 2; i++) {
    c.save();
    if (i) {
      c.translate(FLOOR_WIDTH, 0);
      c.scale(-1, 1);
    }
    c.drawImage(source, left, top, right - left, bottom - top, 0, 0, FLOOR_WIDTH / 2, ledge);
    c.restore();
  }
  strip(c, 0, ledge, art.shade + '6b');
  switch (id) {
    case 'stage1':
      runner(c, false);
      break;
    case 'stage2a':
      tombs(c, art.metal);
      break;
    case 'stage2b':
      briars(c, art.metal);
      break;
    case 'stage3':
      foundry(c);
      break;
    case 'stage4':
      compass(c, art.metal);
      break;
    case 'stage4b':
      for (let x = 128; x < FLOOR_WIDTH; x += 512) {
        c.save();
        c.translate(x, 86);
        c.scale(1, 0.55);
        c.globalAlpha = 0.34;
        ring(c, 97, art.metal, 2);
        ring(c, 85, art.metal);
        spokes(c, 20, () => draw(c, 'M-3 -89 L0 -97 L3 -89 Z', art.metal));
        draw(c, 'M-69 0 Q0 -82 69 0 Q0 82 -69 0Z', ink, art.metal, 3);
        ring(c, 37, '#85f0da', 3);
        draw(c, 'M0 -32 L12 0 L0 32 L-12 0Z', '#85f0da');
        c.restore();
      }
      break;
    case 'stage5':
      runner(c, true);
      break;
  }
  strip(c, 0, 27, gradient(c, 0, 27, ink + 'b2', ink + '00'));
  coping(c, art);
  c.restore();
}
