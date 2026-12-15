import type { SecretMidBossArchetype } from '../../entities/SecretMidBoss';

export interface FistPose {
  x: number;
  y: number;
  height: number;
  hp: number;
  state: string;
  flash: boolean;
  targetX: number;
  targetY: number;
  windup: number;
}

// The host sends these inputs alongside the actor's position. All angles,
// anatomy and lighting are computed locally from the same animation clock.
export type BossPose = {
  t: number;
  state: string;
  phase: number;
  flash: boolean;
} & (
  | { kind: SecretMidBossArchetype; tongue: number; moving: boolean }
  | { kind: 'ossian'; lookX: number; lookY: number; barrier: number }
  | { kind: 'arachne'; moving: boolean }
  | { kind: 'vesper' | 'archdemon' | 'corona' | 'malakor' }
  | { kind: 'ignis'; open: boolean; hands: FistPose[]; leftEdge: number }
);

export type MidBossPose = Extract<BossPose, { kind: SecretMidBossArchetype }>;

// These two forms retain the original animated human rig in front of the effects.
export function usesBossSprite(p?: BossPose): boolean {
  return !p || p.kind === 'corona' || p.kind === 'malakor';
}
