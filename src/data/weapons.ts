import type { ClassId, WeaponId } from '../types/game';

// Loot, saves and party messages carry the tier. Its wielder determines the
// actual equipment, so everyone can use the same chest or merchant stock.
interface WeaponTier {
  id: WeaponId;
  row: number;
  burnDamage: number;
  lightningEffect: boolean;
  critChance: number;
  critMult: number;
  cursed?: boolean;
  lifestealHp?: number;
  slashColor: number;
  slashGlow: number;
  rarityHex: string;
  rarityColor: number;
  rarityLabel: string;
  iconKey: string;
  price: number;
}

export const WEAPON_MAP: Record<WeaponId, WeaponTier> = {
  iron_default: {
    id: 'iron_default', row: 0, price: 0,
    burnDamage: 0, lightningEffect: false, critChance: 0, critMult: 1,
    slashColor: 0xfff0b3, slashGlow: 0xdce6f2,
    rarityHex: '#d8e4f0', rarityColor: 0xaab8c8, rarityLabel: 'COMMON',
    iconKey: 'icon_weapon_iron',
  },
  crimson_flame: {
    id: 'crimson_flame', row: 1, price: 220,
    burnDamage: 5, lightningEffect: false, critChance: 0, critMult: 1,
    slashColor: 0xff7b2e, slashGlow: 0xffd266,
    rarityHex: '#ff9b54', rarityColor: 0xff7b2e, rarityLabel: 'RARE',
    iconKey: 'icon_weapon_flame',
  },
  silver_storm: {
    id: 'silver_storm', row: 2, price: 320,
    burnDamage: 0, lightningEffect: true, critChance: 0, critMult: 1,
    slashColor: 0x7ef2ff, slashGlow: 0xe6fbff,
    rarityHex: '#7ef2ff', rarityColor: 0x4de6ff, rarityLabel: 'EPIC',
    iconKey: 'icon_weapon_storm',
  },
  eclipse_relic: {
    id: 'eclipse_relic', row: 3, price: 460,
    burnDamage: 0, lightningEffect: false, critChance: 0.25, critMult: 1.55,
    slashColor: 0xff2e68, slashGlow: 0xb85cff,
    rarityHex: '#ff70aa', rarityColor: 0xe83878, rarityLabel: 'RELIC',
    iconKey: 'icon_weapon_eclipse',
  },
  cursed_blade: {
    id: 'cursed_blade', row: 4, price: 0,
    burnDamage: 0, lightningEffect: false, critChance: 0.15, critMult: 1.4,
    cursed: true,
    slashColor: 0xa246ff, slashGlow: 0x451268,
    rarityHex: '#cf8aff', rarityColor: 0x9b44f0, rarityLabel: 'CURSED',
    iconKey: 'icon_weapon_cursed',
  },
  dawn_legend: {
    id: 'dawn_legend', row: 5, price: 0,
    burnDamage: 6, lightningEffect: true, critChance: 0.3, critMult: 1.65,
    lifestealHp: 2,
    slashColor: 0xffe875, slashGlow: 0xffffff,
    rarityHex: '#ffe878', rarityColor: 0xffcf48, rarityLabel: 'LEGEND',
    iconKey: 'icon_weapon_legend',
  },
};

export const ARMORY_URL = 'assets/icons/armory.webp';
const column: Record<ClassId, number> = { paladin: 0, mercenary: 1, witchhunter: 2, cleric: 3, mage: 4 };
export const ARMORY_COLUMNS = Object.keys(column).length;

export function weaponFrame(id: WeaponId, hero: ClassId): number {
  return WEAPON_MAP[id].row * ARMORY_COLUMNS + column[hero];
}

interface WeaponStats {
  atkBonus: number;
  speedMult: number; // Attack duration multiplier, smaller is faster.
  rangeBonus: number;
  undeadBonusAdd: number;
  spellCooldownMult: number;
}

export interface WeaponDefinition extends WeaponTier, WeaponStats {
  nameKo: string;
  nameEn: string;
  shortDescKo: string;
}

function weapon(
  id: WeaponId, nameKo: string, nameEn: string, atkBonus = 0,
  { speedMult = 1, rangeBonus = 0, undeadBonusAdd = 0, spellCooldownMult = 1 }: Partial<Omit<WeaponStats, 'atkBonus'>> = {}
): WeaponDefinition {
  const tier = WEAPON_MAP[id];
  const effects = [`공격 +${atkBonus}`];
  if (rangeBonus) effects.push(`사거리 +${rangeBonus}`);
  if (speedMult < 1) effects.push(`공격 간격 −${Math.round(100 * (1 - speedMult))}%`);
  if (undeadBonusAdd) effects.push(`언데드 +${Math.round(100 * undeadBonusAdd)}%`);
  if (spellCooldownMult < 1) effects.push(`주문 대기 −${Math.round(100 * (1 - spellCooldownMult))}%`);
  if (tier.burnDamage) effects.push(`화상 ${tier.burnDamage}×4`);
  if (tier.lightningEffect) effects.push('뇌전');
  if (tier.critChance) effects.push(`치명타 ${Math.round(tier.critChance * 100)}%`);
  if (tier.cursed) effects.push('저주 (30회 공격 시 전설 해방)');
  if (tier.lifestealHp) effects.push(`적중 시 HP +${tier.lifestealHp}`);
  if (!atkBonus) effects.push('기본 무장');
  return {
    ...tier, nameKo, nameEn, atkBonus, speedMult, rangeBonus, undeadBonusAdd, spellCooldownMult,
    shortDescKo: effects.join(' · '),
  };
}

const armory: Record<ClassId, Record<WeaponId, WeaponDefinition>> = {
  paladin: {
    iron_default: weapon('iron_default', '성흔 대검', 'Branded Greatsword'),
    crimson_flame: weapon('crimson_flame', '성화의 맹세 대검', 'Oathfire Greatsword', 6, { rangeBonus: 12 }),
    silver_storm: weapon('silver_storm', '뇌전의 심판 대검', 'Judgment Greatsword', 9, { rangeBonus: 22, speedMult: 0.92 }),
    eclipse_relic: weapon('eclipse_relic', '일식의 수호 대검', 'Eclipse Greatsword', 13, { rangeBonus: 18 }),
    cursed_blade: weapon('cursed_blade', '저주받은 검은 대검', 'Cursed Greatsword', 5, { rangeBonus: 10 }),
    dawn_legend: weapon('dawn_legend', '여명의 성검 솔라리스', 'Solaris, Blade of Dawn', 18, { rangeBonus: 26, speedMult: 0.9 }),
  },
  mercenary: {
    iron_default: weapon('iron_default', '처형인의 양손 도끼', 'Executioner’s Greataxe'),
    crimson_flame: weapon('crimson_flame', '성화의 분노 도끼', 'Emberfury Axe', 9),
    silver_storm: weapon('silver_storm', '뇌전의 파쇄 도끼', 'Thunderbreaker Axe', 13, { speedMult: 0.92 }),
    eclipse_relic: weapon('eclipse_relic', '일식의 참수 도끼', 'Eclipse Headsman', 18),
    cursed_blade: weapon('cursed_blade', '저주받은 피의 도끼', 'Cursed Bloodaxe', 7),
    dawn_legend: weapon('dawn_legend', '여명의 파괴 도끼 헬리오스', 'Helios Greataxe', 24, { rangeBonus: 16, speedMult: 0.9 }),
  },
  witchhunter: {
    iron_default: weapon('iron_default', '은세검', 'Silver Rapier'),
    crimson_flame: weapon('crimson_flame', '성화의 가시 세검', 'Flamethorn Rapier', 5, { speedMult: 0.90 }),
    silver_storm: weapon('silver_storm', '뇌전의 섬광 세검', 'Flashbolt Rapier', 8, { speedMult: 0.80 }),
    eclipse_relic: weapon('eclipse_relic', '일식의 그림자 세검', 'Umbral Rapier', 11, { speedMult: 0.85 }),
    cursed_blade: weapon('cursed_blade', '저주받은 가시 세검', 'Cursed Rapier', 4, { speedMult: 0.92 }),
    dawn_legend: weapon('dawn_legend', '여명의 섬광 세검 오로라', 'Aurora Rapier', 16, { speedMult: 0.76, rangeBonus: 12 }),
  },
  cleric: {
    iron_default: weapon('iron_default', '성철퇴', 'Consecrated Mace'),
    crimson_flame: weapon('crimson_flame', '성화의 정화 철퇴', 'Purifying Mace', 6, { undeadBonusAdd: 0.20 }),
    silver_storm: weapon('silver_storm', '뇌전의 퇴마 철퇴', 'Exorcist’s Mace', 9, { undeadBonusAdd: 0.45, speedMult: 0.92 }),
    eclipse_relic: weapon('eclipse_relic', '일식의 진혼 철퇴', 'Requiem Mace', 13, { undeadBonusAdd: 0.35 }),
    cursed_blade: weapon('cursed_blade', '저주받은 망령 철퇴', 'Cursed Mace', 5, { undeadBonusAdd: 0.15 }),
    dawn_legend: weapon('dawn_legend', '여명의 심판 철퇴 세라핌', 'Seraphim Mace', 18, { undeadBonusAdd: 0.6, speedMult: 0.9 }),
  },
  mage: {
    iron_default: weapon('iron_default', '천구의 지팡이', 'Celestial Staff'),
    crimson_flame: weapon('crimson_flame', '성화의 유성 지팡이', 'Meteor Staff', 5, { spellCooldownMult: 0.92 }),
    silver_storm: weapon('silver_storm', '뇌전의 성운 지팡이', 'Tempest Staff', 8, { spellCooldownMult: 0.80 }),
    eclipse_relic: weapon('eclipse_relic', '일식의 천공 지팡이', 'Eclipse Staff', 12, { spellCooldownMult: 0.85 }),
    cursed_blade: weapon('cursed_blade', '저주받은 심연 지팡이', 'Cursed Staff', 4, { spellCooldownMult: 0.95 }),
    dawn_legend: weapon('dawn_legend', '여명의 천체 지팡이 아스트라', 'Astra, Dawn Staff', 17, { spellCooldownMult: 0.72 }),
  },
};

export function getWeapon(id: WeaponId, hero: ClassId): WeaponDefinition {
  return armory[hero][id] ?? armory[hero].iron_default;
}

export function getWeaponDisplayName(id: WeaponId, hero: ClassId): string {
  return getWeapon(id, hero).nameKo;
}
