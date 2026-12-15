import { ClassDefinition, RingSlotState } from '../types/game';

export const DAGGER_COOLDOWN_MS = 1200;

export function createInitialRingSlots(classDef: ClassDefinition, potionRatio = 0.45): RingSlotState[] {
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
