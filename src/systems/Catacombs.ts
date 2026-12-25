import { STAGE1_CONFIG } from '../data/stage1';
import { WEAPON_MAP } from '../data/weapons';
import type { StageDefinition } from '../data/stages';
import type { GimmickPlacement, WeaponId } from '../types/game';

// Roll once when entering the stage. Keep the flames near the far wall and
// clear of treasure and trap plates, even with a deterministic random source.
export function placeCryptBrazier(stage: StageDefinition, anchor: GimmickPlacement, random = Math.random): GimmickPlacement {
  const obstacles = [...stage.props, ...stage.hazards];
  const spots = [];
  for (let x = anchor.x - 60; x <= anchor.x + 60; x += 12) {
    for (let groundY = 344; groundY <= 464; groundY += 12) {
      if (obstacles.some(o => Math.abs(o.x - x) < 90 && Math.abs(o.groundY - groundY) < 65)) continue;
      spots.push({ x, groundY });
    }
  }
  return { ...anchor, ...spots[Math.floor(random() * spots.length)] };
}

export interface BonePath {
  y: number;
  dir: 1 | -1;
}

export const BONE_ROCK = {
  diameter: 132,
  rollRadius: 60,
  halfLane: 48,
  speed: 390,
  entryOffset: 52,
} as const;

// Depth is foreshortened. The curved edge lets the shortest normal jump
// clear the wider stone without having to stay above its peak for 132 px.
export function boneHits(
  rock: { x: number; y: number },
  target: { x: number; groundY: number; z: number },
  enemy = false
): boolean {
  const dx = (target.x - rock.x) / (BONE_ROCK.diameter / 2 + (enemy ? 4 : 0));
  const dy = (target.groundY - rock.y) / (BONE_ROCK.halfLane + (enemy ? 2 : 0));
  const dz = Math.max(0, target.z) / (enemy ? 52 : 46);
  return dx * dx + dy * dy + dz * dz < 1;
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
