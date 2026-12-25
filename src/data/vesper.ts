// Shared by the dragon's artwork, attack timing and hit detection.
export const VESPER_SCALE = 1.25;
export const VESPER_EYE = {
  rx: 112, ry: 54, y: 392,
  warningMs: 1650,
  travel: 240,
  1: { durationMs: 1250, damage: 18 },
  2: { durationMs: 2200, damage: 23 },
} as const;

export const VESPER_GALE = {
  windupMs: 480,
  edgeInset: 90,
  chargeMs: 600,
  beatMs: 500,
  lightningDelayMs: 640,
};

export const VESPER_BREATH = {
  // Centre cel's neck joint, in unscaled coordinates relative to the feet.
  pivotX: 0,
  pivotY: -76,
  mouthX: 72 * VESPER_SCALE,
  mouthY: 64 * VESPER_SCALE,
  reach: 540,
  halfWidth: 40,
  targetHeight: 52,
  near: -18,
  clearHeight: 58,
  windupMs: 760,
  durationMs: 5000,
  maxAngle: 0.21,
  sweep: 68,
};

// World-pixel offsets from the flying body, before horizontal mirroring.
export function vesperJaw(angle: number) {
  const { pivotX, pivotY, mouthX, mouthY } = VESPER_BREATH;
  const px = pivotX * VESPER_SCALE, py = pivotY * VESPER_SCALE;
  const dx = mouthX - px, dy = -mouthY - py;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return { x: px + dx * cos - dy * sin, y: py + dx * sin + dy * cos };
}
