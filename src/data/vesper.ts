// Shared by the dragon's artwork, attack timing and hit detection.
export const VESPER_SCALE = 1.25;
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
