import type { ChestTrapType, ClassId, PickupType, RegularEnemyType } from '../types/game';

export const WAR_HAMMER_ENEMY_STUN_MS = 1400;
export const WAR_HAMMER_BOSS_STUN_MS = 950;
export const WAR_HAMMER_BOSS_DIMINISHED_STUN_MS = 320;
export const WAR_HAMMER_BOSS_COOLDOWN_MS = 2500;
export const OIL_POOL_BASE_DAMAGE = 12;
export const OIL_POOL_LARGE_MULT = 1.35;
export const TRAP_ARROW = { offset: 18, height: 28, speed: 690 } as const;

const LARGE_OIL_FOES = new Set<RegularEnemyType>([
  'giant_skeleton',
  'crimson_knight',
  'mirror_knight',
  'magma_spider',
  'weeping_statue',
  'fire_serpent',
]);

export function oilFireDamage(target: RegularEnemyType | 'boss', baseDamage = OIL_POOL_BASE_DAMAGE): number {
  const large = target === 'boss' || LARGE_OIL_FOES.has(target);
  return Math.round(baseDamage * (large ? OIL_POOL_LARGE_MULT : 1));
}

export class HammerStunTracker {
  private lastHammerMs = new WeakMap<object, number>();

  /** Full interrupt stun on fresh hit; brief micro-stun if spammed within 2.5s. */
  public resolveBossStunMs(boss: object, nowMs: number): { stunMs: number; fullInterrupt: boolean } {
    const prev = this.lastHammerMs.get(boss) ?? -Infinity;
    this.lastHammerMs.set(boss, nowMs);
    if (nowMs - prev >= WAR_HAMMER_BOSS_COOLDOWN_MS) {
      return { stunMs: WAR_HAMMER_BOSS_STUN_MS, fullInterrupt: true };
    }
    return { stunMs: WAR_HAMMER_BOSS_DIMINISHED_STUN_MS, fullInterrupt: false };
  }
}

export const CHEST_TRAPS: Record<
  ChestTrapType,
  { nameKo: string; damage: number; radiusX: number; radiusY: number; poisonMs?: number; fuseMs?: number; arrowSpeedX?: number }
> = {
  poison_gas: {
    nameKo: '독가스 함정',
    damage: 12,
    radiusX: 115,
    radiusY: 54,
    poisonMs: 5000,
  },
  arrow_volley: {
    nameKo: '화살 함정',
    damage: 16,
    radiusX: 34,
    radiusY: 26,
    arrowSpeedX: TRAP_ARROW.speed,
  },
  fire_blast: {
    nameKo: '폭발 함정',
    damage: 18,
    radiusX: 112,
    radiusY: 52,
    fuseMs: 420,
  },
};

export const TRAP_DETECT_RX = 118;
export const TRAP_DETECT_RY = 58;
export const TRAP_DISARM_RX = 78;
export const TRAP_DISARM_RY = 44;

export function canDetectChestTrap(classId: ClassId, alive: boolean, dx: number, dy: number): boolean {
  return alive && classId === 'witchhunter' && Math.abs(dx) <= TRAP_DETECT_RX && Math.abs(dy) <= TRAP_DETECT_RY;
}

export function canDisarmChestTrap(classId: ClassId, alive: boolean, dx: number, dy: number): boolean {
  return alive && classId === 'witchhunter' && Math.abs(dx) <= TRAP_DISARM_RX && Math.abs(dy) <= TRAP_DISARM_RY;
}

export function disarmChestReward(trap: ChestTrapType): {
  gold: number;
  score: number;
  bonusDrop: Exclude<PickupType, 'weapon'>;
} {
  const bonusDrop: Exclude<PickupType, 'weapon'> =
    trap === 'poison_gas' ? 'holy_water_pack' : trap === 'arrow_volley' ? 'hammer_pack' : 'oil_pack';
  return { gold: 80, score: 250, bonusDrop };
}

export const SLIDE_PICKPOCKET_ENEMY_RX = 48;
export const SLIDE_PICKPOCKET_ENEMY_RY = 32;
export const SLIDE_PICKPOCKET_BOSS_RX = 76;
export const SLIDE_PICKPOCKET_BOSS_RY = 46;
export const BOSS_PICKPOCKET_LIMIT = 2;
export const BOSS_PICKPOCKET_COOLDOWN_MS = 6000;

export interface PickpocketOutcome {
  stolen: boolean;
  gold: number;
  drop?: Exclude<PickupType, 'weapon'>;
  stunsTarget?: boolean;
  label?: string;
}

const SUPPLY_POOL: ReadonlyArray<Exclude<PickupType, 'weapon'>> = [
  'oil_pack',
  'hammer_pack',
  'dagger_pack',
  'holy_water_pack',
];

export class PickpocketTracker {
  private steals = new WeakMap<object, { count: number; lastMs: number }>();

  public attempt(
    target: object,
    nowMs: number,
    kind: 'regular' | 'shadow_thief' | 'boss',
    lowHp: boolean,
    roll = Math.random()
  ): PickpocketOutcome {
    const rec = this.steals.get(target) ?? { count: 0, lastMs: -Infinity };
    const limit = kind === 'boss' ? BOSS_PICKPOCKET_LIMIT : 1;
    if (rec.count >= limit) return { stolen: false, gold: 0 };
    if (kind === 'boss' && nowMs - rec.lastMs < BOSS_PICKPOCKET_COOLDOWN_MS) {
      return { stolen: false, gold: 0 };
    }

    const nextCount = rec.count + 1;
    this.steals.set(target, { count: nextCount, lastMs: nowMs });

    const supplyIdx = Math.min(SUPPLY_POOL.length - 1, Math.floor(Math.max(0, Math.min(0.999, roll)) * SUPPLY_POOL.length));
    if (kind === 'shadow_thief') {
      return {
        stolen: true,
        gold: 120,
        drop: lowHp ? 'meat' : SUPPLY_POOL[supplyIdx],
        stunsTarget: true,
        label: '도적 역털기!',
      };
    }
    if (kind === 'boss') {
      const bossDrop: Exclude<PickupType, 'weapon'> = lowHp
        ? 'meat'
        : nextCount === 1
          ? roll < 0.5
            ? 'oil_pack'
            : 'hammer_pack'
          : 'scroll';
      return {
        stolen: true,
        gold: 95,
        drop: bossDrop,
        label: '보스 소매치기!',
      };
    }
    const bonusDrop = roll < 0.34 ? (lowHp ? 'meat' : SUPPLY_POOL[supplyIdx]) : undefined;
    return {
      stolen: true,
      gold: 45,
      drop: bonusDrop,
      label: '소매치기!',
    };
  }
}
