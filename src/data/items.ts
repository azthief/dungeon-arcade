import { ClassDefinition, RingSlotState } from '../types/game';

export const DAGGER_COOLDOWN_MS = 1200;
export const HAMMER_COOLDOWN_MS = 900;

export function createInitialRingSlots(classDef: ClassDefinition, potionRatio = 0.45): RingSlotState[] {
  // Spells live in the spellbook and never enter the consumable inventory.
  if (classDef.id === 'mage') return [];
  return [
    {
      id: 'dagger',
      nameKo: '투척 단검',
      nameEn: 'Throwing Dagger',
      shortDescKo: `고속 투척 · 재사용 ${DAGGER_COOLDOWN_MS / 1000}초`,
      count: 7,
      maxCount: 12,
      iconKey: 'icon_dagger',
      tint: 0xd9e6f2,
    },
    {
      id: 'holy_water',
      nameKo: '성수병',
      nameEn: 'Holy Water Flask',
      shortDescKo: '성수 위의 아군 정화 · 언데드 특효',
      count: 3,
      maxCount: 6,
      iconKey: 'icon_holy_water',
      tint: 0x5cc8ff,
    },
    {
      id: 'burning_oil',
      nameKo: '기름병',
      nameEn: 'Burning Oil Flask',
      shortDescKo: '넓은 화염 장판 · 대형 적·보스 다단 화상',
      count: 2,
      maxCount: 5,
      iconKey: 'icon_burning_oil',
      tint: 0xff8b2e,
    },
    {
      id: 'war_hammer',
      nameKo: '전투 해머',
      nameEn: 'Throwing War Hammer',
      shortDescKo: '가드 파괴 · 보스 영창 강제 기절',
      count: 2,
      maxCount: 5,
      iconKey: 'icon_war_hammer',
      tint: 0xf6c65b,
    },
    {
      id: 'potion',
      nameKo: '치유 물약',
      nameEn: 'Healing Potion',
      shortDescKo: `즉시 HP ${Math.round(potionRatio * 100)}% 회복`,
      count: 2,
      maxCount: 5,
      iconKey: 'icon_potion',
      tint: 0xff5a6e,
    },
    {
      id: 'magic_scroll',
      nameKo: classDef.magicNameKo,
      nameEn: classDef.magicNameEn,
      shortDescKo: `직업 대마법 (${classDef.magicNameEn})`,
      count: 2,
      maxCount: 5,
      iconKey: 'icon_scroll',
      tint: classDef.accentColor,
    },
  ];
}
