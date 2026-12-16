// Transparent insets keep the adjacent illustrations out of LINEAR texture samples.
// Page, left, top, width, height in source pixels.
export const frames = {
  seal: ['sigils', 1, 1, 622, 616],
  inferno: ['sigils', 630, 2, 619, 604],
  storm: ['sigils', 1, 626, 622, 608],
  lily: ['sigils', 630, 622, 618, 598],
  paladin: ['crests', 9, 1, 752, 512],
  mercenary: ['crests', 771, 1, 761, 511],
  witchhunter: ['crests', 2, 517, 760, 505],
  cleric: ['crests', 770, 517, 764, 503],
  judgement: ['pillars', 4, 2, 298, 1018],
  magma: ['pillars', 308, 2, 296, 1018],
  thunder: ['pillars', 611, 2, 303, 1018],
  blood: ['pillars', 921, 2, 298, 1018],
  meteor: ['pillars', 1228, 2, 303, 1018],
  flames: ['sweeps', 1, 78, 502, 339],
  whirlwind: ['sweeps', 507, 105, 516, 318],
  slash: ['sweeps', 1, 521, 502, 399],
  rend: ['sweeps', 506, 521, 517, 399],
  bolt: ['sweeps', 2, 979, 500, 488],
  eclipse: ['sweeps', 505, 975, 517, 510],
} as const;
export type SpellFrame = keyof typeof frames;
