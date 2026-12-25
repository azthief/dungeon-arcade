import type { SecretMidBossArchetype } from '../../entities/SecretMidBoss';
import type { CarmillaWebTarget } from '../../systems/BossTactics';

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

export interface GalePose {
  elapsedMs: number;
  durationMs: number;
  centerX: number;
  fire?: boolean;
}

export interface StormEyePose {
  centerX: number;
  x: number;
  y: number;
  fromX: number;
  toX: number;
  elapsedMs: number;
  warningMs: number;
  durationMs: number;
}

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
  | {
      kind: 'arachne';
      moving: boolean;
      // Both points are world-space ground positions, independent of the boss's jump.
      webTarget?: CarmillaWebTarget;
      prey?: { x: number; y: number };
    }
  | { kind: 'vesper'; neckAngle?: number; breathMs?: number; eye?: StormEyePose; gale?: GalePose }
  | { kind: 'crimson_dragon'; breathMs?: number; gale?: GalePose }
  | { kind: 'archdemon' | 'corona'; slash?: 'wave' | 'heavy' | 'nova' }
  | { kind: 'malakor' }
  | { kind: 'ignis'; open: boolean; hands: FistPose[]; waveLanes?: readonly number[]; orbFan?: 3 | 5 }
);

export type MidBossPose = Extract<BossPose, { kind: SecretMidBossArchetype }>;

// Human forms use the human animation sheet in front of the effects.
export function usesBossSprite(p?: BossPose): boolean {
  return !p || p.kind === 'corona' || p.kind === 'malakor' || (p.kind === 'arachne' && p.phase < 2);
}
