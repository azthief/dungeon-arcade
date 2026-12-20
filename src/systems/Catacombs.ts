import { STAGE1_CONFIG } from '../data/stage1';
import { WEAPON_MAP } from '../data/weapons';
import type { WeaponId } from '../types/game';

export interface BonePath {
  y: number;
  dir: 1 | -1;
}

// The host samples once, before the warning. The cue, simulation and guest
// rendering all follow this exact path.
export function bonePath(random = Math.random): BonePath {
  const { walkMinY, walkMaxY } = STAGE1_CONFIG;
  return {
    dir: random() < 0.5 ? -1 : 1,
    y: Math.round(walkMinY + 16 + random() * (walkMaxY - walkMinY - 32)),
  };
}

// Both the interpolated local player and the host's snapshots have these fields.
export interface CryptHero {
  alive: boolean;
  x: number;
  groundY: number;
  z: number;
  equippedWeaponId: WeaponId;
}

export function cryptView(
  braziers: readonly { x: number; activated: boolean }[],
  hero: CryptHero, arenaMinX: number, arenaMaxX: number
) {
  // Both players use the same flame in a locked room. In a corridor the
  // nearest one takes over as each player moves toward the next encounter.
  const width = STAGE1_CONFIG.screenWidth;
  const anchor = arenaMaxX - arenaMinX <= width ? (arenaMinX + arenaMaxX) / 2 : hero.x;
  let nearest;
  for (const b of braziers) {
    if (!nearest || Math.abs(b.x - anchor) < Math.abs(nearest.x - anchor)) nearest = b;
  }
  if (!nearest || nearest.activated) return;
  const fire = WEAPON_MAP[hero.equippedWeaponId].burnDamage > 0;
  return {
    x: hero.x,
    y: hero.groundY - hero.z - 54,
    radius: (width / 4) * (fire ? 1.5 : 1),
    brazierX: nearest.x,
  };
}
