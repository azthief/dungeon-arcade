import type { SecretMidBossArchetype } from '../../entities/SecretMidBoss';

export interface FistPose {
  x: number;
  y: number;
  height: number;
  hp: number;
  state: string;
  flash: boolean;
  windup: number;
}

export interface BossRay {
  x: number;
  y: number;
  tx: number;
  ty: number;
  charge?: number;
  fade?: number;
}

export type BossMark = {
  x: number;
  y: number;
  progress: number;
} & ({ shape: 'warp' | 'gaze' | 'nova' } | { shape: 'lane' | 'scorch'; width: number });

// The host sends these inputs alongside the actor's position. All angles,
// anatomy and lighting are computed locally from the same animation clock.
export type BossPose = {
  t: number;
  state: string;
  phase: number;
  flash: boolean;
  ray?: BossRay;
  mark?: BossMark;
  windup?: number;
} & (
  | { kind: SecretMidBossArchetype; tongue: number; moving: boolean; azure?: boolean; enthralled?: boolean }
  | { kind: 'lich'; drift?: 'advance' | 'retreat' }
  | { kind: 'ossian'; lookX: number; lookY: number; barrier: number }
  | { kind: 'arachne'; moving: boolean }
  | { kind: 'vesper'; neckAngle?: number; gale?: { elapsedMs: number; durationMs: number; centerX: number } }
  | { kind: 'crimson_dragon' | 'archdemon' | 'corona' | 'malakor' }
  | { kind: 'ignis'; open: boolean; hands: FistPose[] }
);

export type MidBossPose = Extract<BossPose, { kind: SecretMidBossArchetype }>;

// Human forms use the human animation sheet in front of the effects.
export function usesBossSprite(p?: BossPose): boolean {
  return !p || p.kind === 'corona' || p.kind === 'malakor' || (p.kind === 'arachne' && p.phase < 2);
}
