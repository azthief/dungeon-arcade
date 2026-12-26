import type { ClassId, RegularEnemyType, WeaponId } from '../types/game';
import type { ProjectileKind } from '../entities/Projectile';

export type AttackElement = 'physical' | 'fire' | 'lightning' | 'ice' | 'holy' | 'dark';

export const ELEMENTAL_RESIST_MULT = 1 / 3;

export const ELEMENT_RESIST_META: Record<
  Exclude<AttackElement, 'physical'>,
  { labelKo: string; colorHex: string; sparkColor: number }
> = {
  fire: { labelKo: '화염 내성!', colorHex: '#ffb085', sparkColor: 0xffa67a },
  lightning: { labelKo: '번개 내성!', colorHex: '#9cecff', sparkColor: 0x9cecff },
  ice: { labelKo: '냉기 내성!', colorHex: '#c6f4ff', sparkColor: 0xc6f4ff },
  holy: { labelKo: '성광 내성!', colorHex: '#f5e2a8', sparkColor: 0xf5e2a8 },
  dark: { labelKo: '암흑 내성!', colorHex: '#caa8f5', sparkColor: 0xcaa8f5 },
};

// Elemental resistances for regular enemies (taking 1/3 damage from matching elements).
export const ENEMY_ELEMENTAL_RESISTANCES: Partial<Record<RegularEnemyType, readonly AttackElement[]>> = {
  // Fire-aligned monsters
  hellhound: ['fire'],
  fire_serpent: ['fire'],
  flaming_sword: ['fire'],
  magma_spider: ['fire'],
  // Stone construct resisting heat & current
  weeping_statue: ['fire', 'lightning'],
  // Radiant mirror armor resisting holy light
  mirror_knight: ['holy'],
  // Shadow / Eclipse / Undead-abyssal creatures resisting dark
  cultist: ['dark'],
  wraith: ['dark'],
  shadow_thief: ['dark'],
  intellect_devourer: ['dark'],
};

export interface ResistanceOutcome {
  damage: number;
  resisted: boolean;
  element: AttackElement;
  labelKo?: string;
  colorHex?: string;
  sparkColor?: number;
}

export function getEnemyResistances(type: RegularEnemyType): readonly AttackElement[] {
  return ENEMY_ELEMENTAL_RESISTANCES[type] ?? [];
}

export function hasElementalResistance(
  resistances: readonly AttackElement[] | undefined,
  element: AttackElement
): boolean {
  return Boolean(element !== 'physical' && resistances && resistances.includes(element));
}

export function applyElementalResistance(
  rawDamage: number,
  element: AttackElement,
  resistances: readonly AttackElement[] | undefined
): ResistanceOutcome {
  if (rawDamage <= 0 || element === 'physical' || !hasElementalResistance(resistances, element)) {
    return { damage: rawDamage, resisted: false, element };
  }
  const meta = ELEMENT_RESIST_META[element];
  return {
    damage: Math.max(1, Math.round(rawDamage * ELEMENTAL_RESIST_MULT)),
    resisted: true,
    element,
    labelKo: meta.labelKo,
    colorHex: meta.colorHex,
    sparkColor: meta.sparkColor,
  };
}

export function weaponAttackElement(weaponId?: WeaponId): AttackElement {
  switch (weaponId) {
    case 'crimson_flame':
      return 'fire';
    case 'silver_storm':
      return 'lightning';
    case 'eclipse_relic':
    case 'cursed_blade':
      return 'dark';
    case 'dawn_legend':
      return 'holy';
    default:
      return 'physical';
  }
}

export function megaCrashElement(classId: ClassId): AttackElement {
  switch (classId) {
    case 'mercenary':
      return 'fire';
    case 'witchhunter':
      return 'lightning';
    case 'paladin':
    case 'cleric':
      return 'holy';
    default:
      return 'physical';
  }
}

export function playerProjectileElement(kind: ProjectileKind, weaponId?: WeaponId): AttackElement {
  switch (kind) {
    // A shot returned by the sun shield retains its original element.
    case 'storm_bolt':
      return 'lightning';
    case 'cultist_orb':
    case 'cultist_soul':
    case 'soul_orb':
    case 'blood_wave':
    case 'eclipse_slash':
      return 'dark';
    case 'magma_orb':
    case 'oil_flask':
      return 'fire';
    case 'holy_flask':
    case 'holy_orb':
      return 'holy';
    case 'silver_bolt':
      return weaponAttackElement(weaponId);
    default:
      return 'physical';
  }
}
