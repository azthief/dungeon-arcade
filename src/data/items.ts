import { ClassDefinition, RingSlotState } from '../types/game';

export const ATTACK_ITEM_COOLDOWN_MS = 1200;

export function isAttackItem(id: string): boolean {
  return id === 'dagger' || id === 'holy_water' || id === 'burning_oil' || id === 'magic_scroll';
}

export function createInitialRingSlots(classDef: ClassDefinition, potionRatio = 0.45): RingSlotState[] {
  const potion: RingSlotState = {
    id: 'potion',
    nameKo: '치유 물약',
    nameEn: 'Healing Potion',
    shortDescKo: `즉시 HP ${Math.round(potionRatio * 100)}% 회복`,
    count: 2,
    maxCount: 5,
    iconKey: 'icon_potion',
    tint: 0xff5a6e,
  };
  if (classDef.id === 'mage') return [potion];
  return [
    {
      id: 'dagger',
      nameKo: '투척 단검',
      nameEn: 'Throwing Dagger',
      shortDescKo: `고속 투척 · 재사용 ${ATTACK_ITEM_COOLDOWN_MS / 1000}초`,
      count: 7,
      maxCount: 12,
      iconKey: 'icon_dagger',
      tint: 0xd9e6f2,
    },
    {
      id: 'holy_water',
      nameKo: '성수병',
      nameEn: 'Holy Water Flask',
      shortDescKo: '아군 정화 · 카밀라 포획 해제 · 언데드 특효',
      count: 3,
      maxCount: 6,
      iconKey: 'icon_holy_water',
      tint: 0x5cc8ff,
    },
    {
      id: 'burning_oil',
      nameKo: '기름병',
      nameEn: 'Burning Oil Flask',
      shortDescKo: '화염 장판 · 용암 거미 그물 소각 · 대형 적 특효',
      count: 2,
      maxCount: 5,
      iconKey: 'icon_burning_oil',
      tint: 0xff8b2e,
    },
    potion,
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
