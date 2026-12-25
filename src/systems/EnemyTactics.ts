import type { RegularEnemyType } from '../types/game';
import { STAGE1_CONFIG } from '../data/stage1';

interface Position {
  x: number;
  groundY: number;
}

export type AttackVariant = 'melee' | 'ranged' | 'heavy_slam' | 'curse' | 'sonic' | 'combo2' | 'bite' | 'spores' | 'jump_slam';
export const GIANT_SLAM = { windupMs: 400, airMs: 820, peak: 148, rx: 92, ry: 46 } as const;
export const SWORD_DASH = { speed: 780, reach: 56 } as const;
export const CULTIST_ORB = { forward: 29, height: 51, speed: 420 } as const;
export const HOUND_ORB = {
  forward: 26, height: 38, speed: 280, rampSec: 0.8, maxSpeedMult: 3, maxDamageMult: 2,
} as const;
export const SERPENT_BREATH = {
  forward: 26, height: 65, length: 200, throat: 8, tip: 62,
  durationMs: 1000, frames: 60, damage: 12,
} as const;
export const SERPENT_LEAP = {
  range: 460, standOff: 140, peak: 84,
  coilMs: 220, airMs: 540, chargeMs: 300, cooldownMs: 5000, frames: 32,
} as const;

export function serpentLeapHeight(t: number): number {
  return 4 * SERPENT_LEAP.peak * t * (1 - t);
}

// The hit front and the visible jet open and die back on the same clock.
export function serpentBreathReach(frame: number): number {
  const { frames, length } = SERPENT_BREATH;
  return length * Math.min(1, (frame + 1) / 7, (frames - frame) / 5);
}

export function inSerpentBreath(
  caster: Position & { facing: number }, hero: Position & { z: number }, frame: number
): boolean {
  const { forward, height, throat, tip, length } = SERPENT_BREATH;
  const dx = (hero.x - caster.x) * caster.facing - forward;
  if (dx < 0 || dx > serpentBreathReach(frame) || hero.z > height + 14) return false;
  return Math.abs(hero.groundY - caster.groundY) <= throat + (tip - throat) * dx / length;
}

// Scale both velocity components together to preserve the landing lanes.
const webSpeedScale = 1.2;
export const MAGMA_WEB = {
  forward: 24, height: 28, speed: 265 * webSpeedScale, spreadScale: webSpeedScale, diameter: 100,
} as const;

// A cast net starts bunched up, opens before the apex and settles flat.
// Collision and both renderers use the same projected dimensions.
export function webSize(progress: number) {
  const open = Math.min(1, progress / 0.42);
  const settle = Math.max(0, (progress - 0.65) / 0.35);
  const width = MAGMA_WEB.diameter * (0.36 + 0.64 * open * (2 - open));
  return { width, height: width * (0.94 - 0.56 * settle * settle) };
}
export type Pressure = 'melee' | 'ranged';

export interface SquadMember extends Position {
  type: RegularEnemyType;
  target?: Position;
  // A commitment covers the entire move including its tell and all follow-ups.
  pressure?: Pressure;
  elapsedMs: number;
  waitingMs: number;
  cooldown: number;
  order: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const isFrontLine = (type: RegularEnemyType) =>
  type === 'skeleton' || type === 'giant_skeleton' || type === 'crimson_knight' || type === 'mirror_knight' || type === 'ghoul' || type === 'wraith';

// An enemy already attacking holds the lane. Give the next place to a ready
// fighter before a closer ally who has just spent its attack.
function priority(e: SquadMember, hero: Position): number {
  if (e.pressure) return -1;
  const distance = Math.abs(e.x - hero.x) + Math.abs(e.groundY - hero.groundY) * 0.6;
  const waited = clamp(e.waitingMs - 2200, 0, 5200);
  return distance + clamp(e.cooldown, 0, 700) * 0.22 - waited * 0.045;
}

/**
 * Resolve the next approach against a snapshot of the living squad. No global
 * reservations survive a stun, death, stage change or split in the party.
 */
export function planApproach(
  me: SquadMember, peers: SquadMember[], hero: Position, minX: number, maxX: number, range: number
) {
  const side = me.x < hero.x ? -1 : 1;
  const myRank = priority(me, hero);
  let ahead = 0;
  let otherSide = false;
  let melee = true;
  let ranged = true;
  let pushX = 0, pushY = 0;
  for (const other of peers) {
    const dx = me.x - other.x;
    const dy = me.groundY - other.groundY;
    // Use an ellipse on the foreshortened walk plane. If two spawns have
    // identical coordinates, resolve the tie in opposite directions.
    const d = Math.hypot(dx, 1.65 * dy);
    if (d < 54 && me.type !== 'blood_bat' && other.type !== 'blood_bat') {
      const push = (1 - d / 54) * 82;
      if (d < 4) {
        const sign = me.order < other.order ? -1 : 1;
        pushX += sign * push * 0.8;
        pushY += sign * push * 0.6;
      } else {
        pushX += (dx / d) * push;
        pushY += ((1.65 * dy) / d) * push;
      }
    }

    // Nearby co-op partners share pressure until they split into distinct lanes.
    if (other.target && other.target !== hero &&
        (Math.abs(other.target.x - hero.x) > 72 || Math.abs(other.target.groundY - hero.groundY) > 32)) continue;
    if (other.pressure) {
      if (other.pressure === 'melee' || other.elapsedMs < 350) melee = false;
      if (other.pressure === 'ranged' || other.elapsedMs < 350) ranged = false;
    }
    if (!isFrontLine(other.type)) continue;
    if ((other.x < hero.x ? -1 : 1) !== side) {
      otherSide = true;
    } else {
      const rank = priority(other, hero);
      if (rank < myRank || (rank === myRank && other.order < me.order)) ahead++;
    }
  }

  const { walkMinY, walkMaxY } = STAGE1_CONFIG;
  const lane = hero.groundY < (walkMinY + walkMaxY) / 2 ? 1 : -1;
  const roomBehind = side > 0 ? hero.x - minX : maxX - hero.x;
  const flank = ahead === 1 && !otherSide && roomBehind >= range + 12;
  const queued = ahead > 0 || !melee;
  const row = Math.max(0, ahead - 1);
  const laneSide = row % 2 && Math.min(hero.groundY - walkMinY, walkMaxY - hero.groundY) > 38 ? -lane : lane;
  const depth = queued ? laneSide * (42 + row * 9) : 0;
  let offset = side * (range - 8 + (queued ? 48 + row * 30 : 0));
  // Enter the outer lane before crossing the hero. This keeps a clear path
  // through the pack, and prevents a second soldier walking through the first.
  if (flank) {
    offset = (me.groundY - hero.groundY) * lane < 32 ? side * (range + 32) : -side * range;
  }
  return {
    melee, ranged, flank,
    x: clamp(hero.x + offset, minX, maxX),
    groundY: clamp(hero.groundY + depth, walkMinY, walkMaxY),
    pushX: clamp(pushX, -76, 76), pushY: clamp(pushY, -67, 67),
  };
}

// Resolve co-op splash against the exact lane, height and direction of each
// swing. Lunges can pass a target, but cannot hit a hero behind the take-off.
export function inStrikeRange(
  type: RegularEnemyType, variant: AttackVariant, followUp: boolean, range: number,
  attacker: Position & { facing: number }, startX: number, hero: Position & { z: number }
): boolean {
  if (type === 'cultist' || variant === 'ranged' || variant === 'curse') return false;
  const dx = Math.abs(hero.x - attacker.x);
  const dy = Math.abs(hero.groundY - attacker.groundY);
  if (variant === 'jump_slam') return Math.hypot(dx / GIANT_SLAM.rx, dy / GIANT_SLAM.ry) <= 1 && hero.z < 48;
  if (variant === 'spores') return Math.hypot(dx, dy * 2) <= 96 && hero.z < 60;
  if (variant === 'sonic') return dx <= 84 && dy <= 40;
  if ((hero.x - startX) * attacker.facing < -8) return false;
  if (type === 'giant_skeleton') {
    return variant === 'heavy_slam'
      ? dx <= 128 && dy <= 31 && hero.z < 54
      : dx <= 110 && dy <= 44 && hero.z < 42;
  }
  if (variant === 'bite') return dx <= 55 && dy <= 26 && hero.z < 40;
  if (type === 'weeping_statue') return dx <= 52 && dy <= 31 && hero.z < 54;
  if (type === 'blood_bat') return dx <= 68 && dy <= 34 && hero.z < 58;
  if (type === 'hellhound') return dx <= 74 && dy <= 34 && hero.z < 50;
  if (type === 'fire_serpent') return dx <= 83 && dy <= 32 && hero.z < 46;
  if (type === 'flaming_sword') return dx <= SWORD_DASH.reach && dy <= 26 && hero.z < 57;
  if (type === 'magma_spider') return dx <= (followUp ? 82 : 78) && dy <= 32 && hero.z < 44;
  if (hero.z >= 48) return false;
  if (variant === 'combo2') return dx <= range + (followUp ? 30 : 24) && dy <= (followUp ? 34 : 32);
  if (variant === 'heavy_slam') return dx <= range + 38 && dy <= 36;
  const extension = type === 'crimson_knight' ? 26 : type === 'ghoul' ? 22 : 18;
  return dx <= range + extension && dy <= 32;
}
