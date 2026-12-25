// The warning on the floor and the hit test share the same dimensions.
export const ASHVAEL_COUNTER = { reach: 132, halfWidth: 34, height: 48, windupMs: 560 } as const;
// Speed up the swing and flight together, preserving warnings and recovery windows.
export const ASHVAEL_SLASH_RATE = 2.1;
export const ASHVAEL_SLASH = {
  wave: { forward: 46, height: 30, swingMs: 120 / ASHVAEL_SLASH_RATE, recoveryMs: 260, windupMs: 560, fastWindupMs: 440 },
  heavy: { forward: 50, height: 24, swingMs: 120 / ASHVAEL_SLASH_RATE, recoveryMs: 220, speed: 390 * ASHVAEL_SLASH_RATE },
  nova: { forward: 0, height: 56, swingMs: 100 / ASHVAEL_SLASH_RATE, recoveryMs: 320, windupMs: 860 },
} as const;
export const IGNIS_SCALE = 1.2;
export const IGNIS_VENT = { x: -68, y: -54 } as const;
// The telegraph, single muzzle flash and all the pellets share this origin.
export const IGNIS_ORB = {
  forward: 82 * IGNIS_SCALE, height: 44,
  3: { speed: 260, vy: [-60, 0, 60], damage: 14 },
  5: { speed: 310, vy: [-95, -45, 0, 45, 95], damage: 17 },
} as const;
export const IGNIS_WAVE = { forward: 86 * IGNIS_SCALE, speed: 275 * 2.5, windupMs: 600 } as const;
export const IGNIS_SLAM = { rx: 78 * IGNIS_SCALE, ry: 44 * IGNIS_SCALE } as const;

// Sample from the walkable floor with room for both crests. Reserving the
// separation before drawing keeps the lanes distinct even on identical rolls.
export function ignisWaveLanes(): readonly [number, number] {
  const top = 326, bottom = 464, gap = 66;
  const sample = () => top + Math.round(Math.random() * (bottom - top - gap));
  const a = sample(), b = sample();
  return [Math.min(a, b), Math.max(a, b) + gap];
}

export const CARMILLA_WAVE = {
  forward: 40, height: 30, windupMs: 540, spiderWindupMs: 420, fireMs: 310, releaseMs: 100,
  speed: 370 * 1.5, spiderSpeed: 430 * 2,
  landing: { forward: 38, height: 16, speed: 330 * 1.5 },
} as const;

export const CARMILLA_SNARE = {
  forward: 60, height: 80, windupMs: 800, pullMs: 500, biteMs: 3000, tickMs: 500, damage: 4,
  stunMs: 2000, venomMs: 3000, cooldownMs: 10000,
} as const;

export type CarmillaWebTarget = { x: number; y: number; snare: boolean };

export const LICH_VOLLEY = {
  forward: 42, height: 44, windupMs: 680,
  normal: { spread: [-58, 0, 58], scale: 1, color: 0x39ffce },
  enraged: { spread: [-90, -45, 0, 45, 90], scale: 1.12, color: 0xbb76ff },
} as const;

// Both rifts are pinned to the outgoing skulls, independent of Ossian's hover.
export const OSSIAN_SKULLS = {
  barrage: {
    forward: 42, height: 46, windupMs: 520,
    normal: { speed: 275, spread: [-58, 0, 58], damage: 14 },
    enraged: { speed: 320, spread: [-92, -46, 0, 46, 92], damage: 18 },
  },
  warp: { forward: 24, height: 44, arriveMs: 360, windupMs: 160, speed: 240 },
} as const;

// Exclude unavailable moves and avoid repeating the last attack. With only
// two options, reduce its odds instead so the boss doesn't simply alternate.
export function chooseBossMove<T extends string>(weights: Record<T, number>, previous?: T): T {
  const possible = (Object.keys(weights) as T[]).filter(move => weights[move] > 0);
  if (!possible.length) throw new Error('A boss needs at least one available action');
  if (possible.length === 1) return possible[0];
  const repeatScale = possible.length === 2 ? 0.35 : 0;
  const weight = (move: T) => weights[move] * (move === previous ? repeatScale : 1);
  let roll = Math.random() * possible.reduce((sum, move) => sum + weight(move), 0);
  for (const move of possible) {
    roll -= weight(move);
    if (roll < 0) return move;
  }
  return possible.find(move => move !== previous)!;
}
