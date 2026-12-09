import { ClassDefinition, RingSlotState } from '../types/game';

export function createInitialRingSlots(classDef: ClassDefinition): RingSlotState[] {
  return [
    {
      id: 'dagger',
      nameKo: '투척 단검',
      nameEn: 'Throwing Dagger',
      shortDescKo: '직선 고속 투척 (원거리 견제)',
      count: 7,
      maxCount: 12,
      iconKey: 'icon_dagger',
      tint: 0xd9e6f2,
    },
    {
      id: 'holy_water',
      nameKo: '성수병',
      nameEn: 'Holy Water Flask',
      shortDescKo: '착탄 지점에 푸른 화염 장판 생성',
      count: 3,
      maxCount: 6,
      iconKey: 'icon_holy_water',
      tint: 0x5cc8ff,
    },
    {
      id: 'potion',
      nameKo: '치유 물약',
      nameEn: 'Healing Potion',
      shortDescKo: '즉시 HP 45% 회복',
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
