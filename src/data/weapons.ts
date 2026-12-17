import { ClassId, WeaponId } from '../types/game';

export interface WeaponDefinition {
  id: WeaponId;
  nameKo: string;
  nameEn: string;
  classNamesKo: Record<ClassId, string>;
  shortDescKo: string;
  shopDescKo: string;
  atkBonus: number;
  speedMult: number; // < 1.0 means faster swings
  rangeBonus: number;
  undeadBonusAdd: number;
  burnDamage: number;
  lightningEffect: boolean;
  critChance: number;
  critMult: number;
  slashColor: number;
  slashGlow: number;
  rarityHex: string;
  rarityColor: number;
  rarityLabel: string;
  iconKey: string;
  price: number;
}

export const WEAPON_LIST: WeaponDefinition[] = [
  {
    id: 'iron_default',
    nameKo: '강철 기본 무장',
    nameEn: 'Tempered Steel',
    classNamesKo: {
      paladin: '강철 성흔 대검',
      mercenary: '강철 처형인 도끼',
      witchhunter: '강철 은세검',
      cleric: '강철 성철퇴',
      mage: '천구의 지팡이',
    },
    shortDescKo: 'ATK +0 · 균형 잡힌 기본 무장',
    shopDescKo: '기본 지급되는 강철 무장',
    atkBonus: 0,
    speedMult: 1.0,
    rangeBonus: 0,
    undeadBonusAdd: 0,
    burnDamage: 0,
    lightningEffect: false,
    critChance: 0,
    critMult: 1.0,
    slashColor: 0xfff0b3,
    slashGlow: 0xdce6f2,
    rarityHex: '#d8e4f0',
    rarityColor: 0xaab8c8,
    rarityLabel: 'COMMON',
    iconKey: 'icon_weapon_iron',
    price: 0,
  },
  {
    id: 'crimson_flame',
    nameKo: '성화의 불꽃 무기',
    nameEn: 'Sacred Flame Armament',
    classNamesKo: {
      paladin: '성화의 불꽃 대검',
      mercenary: '성화의 화염 도끼',
      witchhunter: '성화의 화염 세검',
      cleric: '성화의 불꽃 철퇴',
      mage: '성화의 불꽃 지팡이',
    },
    shortDescKo: 'ATK +6 · 화염 검기 & 화상 추가 피해',
    shopDescKo: '공격 +6 · 불꽃이 튀며 적에게 화상 피해',
    atkBonus: 6,
    speedMult: 0.98,
    rangeBonus: 4,
    undeadBonusAdd: 0.05,
    burnDamage: 5,
    lightningEffect: false,
    critChance: 0,
    critMult: 1.0,
    slashColor: 0xff7b2e,
    slashGlow: 0xffd266,
    rarityHex: '#ff9b54',
    rarityColor: 0xff7b2e,
    rarityLabel: 'RARE',
    iconKey: 'icon_weapon_flame',
    price: 220,
  },
  {
    id: 'silver_storm',
    nameKo: '은빛 뇌전 룬 무기',
    nameEn: 'Silver Storm Rune',
    classNamesKo: {
      paladin: '은빛 뇌전 룬 대검',
      mercenary: '은빛 뇌전 룬 도끼',
      witchhunter: '은빛 뇌전 룬 세검',
      cleric: '은빛 뇌전 룬 철퇴',
      mage: '은빛 뇌전 룬 지팡이',
    },
    shortDescKo: 'ATK +9 · 공속/리치↑ · 뇌전 · 언데드 +25%',
    shopDescKo: '공격 +9 · 공격 속도와 사거리 증가 · 언데드 +25%',
    atkBonus: 9,
    speedMult: 0.9,
    rangeBonus: 12,
    undeadBonusAdd: 0.25,
    burnDamage: 0,
    lightningEffect: true,
    critChance: 0,
    critMult: 1.0,
    slashColor: 0x7ef2ff,
    slashGlow: 0xe6fbff,
    rarityHex: '#7ef2ff',
    rarityColor: 0x4de6ff,
    rarityLabel: 'EPIC',
    iconKey: 'icon_weapon_storm',
    price: 320,
  },
  {
    id: 'eclipse_relic',
    nameKo: '붉은 일식의 성유물',
    nameEn: 'Blood Eclipse Relic',
    classNamesKo: {
      paladin: '붉은 일식의 성유물 대검',
      mercenary: '붉은 일식의 성유물 도끼',
      witchhunter: '붉은 일식의 성유물 세검',
      cleric: '붉은 일식의 성유물 철퇴',
      mage: '붉은 일식의 성유물 지팡이',
    },
    shortDescKo: 'ATK +13 · 진홍/보라 검기 · 치명타 25%',
    shopDescKo: '공격 +13 · 진홍빛 검기 · 치명타 확률 25%',
    atkBonus: 13,
    speedMult: 0.94,
    rangeBonus: 10,
    undeadBonusAdd: 0.1,
    burnDamage: 0,
    lightningEffect: false,
    critChance: 0.25,
    critMult: 1.55,
    slashColor: 0xff2e68,
    slashGlow: 0xb85cff,
    rarityHex: '#ff70aa',
    rarityColor: 0xe83878,
    rarityLabel: 'RELIC',
    iconKey: 'icon_weapon_eclipse',
    price: 460,
  },
];

export const WEAPON_MAP: Record<WeaponId, WeaponDefinition> = {
  iron_default: WEAPON_LIST[0],
  crimson_flame: WEAPON_LIST[1],
  silver_storm: WEAPON_LIST[2],
  eclipse_relic: WEAPON_LIST[3],
};

export function getWeaponDisplayName(weaponId: WeaponId, classId: ClassId): string {
  const def = WEAPON_MAP[weaponId] ?? WEAPON_MAP.iron_default;
  return def.classNamesKo[classId] ?? def.nameKo;
}
