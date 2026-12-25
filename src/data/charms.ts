import type { ClassId, StageId } from '../types/game';

export const DAWN_SHARD = 'dawn_shard' as const;
export type CharmId = Exclude<StageId, 'stage4b' | 'stage5'> | typeof DAWN_SHARD;
export interface Charm {
  nameKo: string;
  descKo: string;
  price: number;
  iconKey: string;
  gem: string;
  symbol: string;
}

// Shops stock the charm keyed by their stage. The Dawn Shard is a secret reward.
export const CHARMS: Record<CharmId, Charm> = {
  stage1: {
    nameKo: '여우꼬리 매듭',
    descKo: '절명타 입력 시간이 0.1초 늘어납니다.',
    price: 170,
    iconKey: 'charm_stage1',
    gem: '#ff9042',
    symbol: 'M10 3L6 0L2 3Q1 -4 7 -9Q0 -10 -5 -5Q-12 2 -5 7Q5 13 10 3Z',
  },
  stage2a: {
    nameKo: '까마귀 심장',
    descKo: '물약 한 병으로 최대 HP의 65%를 회복합니다.',
    price: 225,
    iconKey: 'charm_stage2a',
    gem: '#32efcf',
    symbol: 'M0 10L-9 0C-13 -8 -5 -12 0 -6C5 -12 13 -8 9 0Z',
  },
  stage2b: {
    nameKo: '달빛 책갈피',
    descKo: '직업 특수기의 충전에 필요한 게이지가 20% 줄어듭니다.',
    price: 260,
    iconKey: 'charm_stage2b',
    gem: '#df90ff',
    symbol: 'M5 -10A10 10 0 1 0 10 5Q-5 5 5 -10Z',
  },
  stage3: {
    nameKo: '화로의 장갑',
    descKo: '강공격과 마무리 타격 피해가 25% 증가합니다.',
    price: 280,
    iconKey: 'charm_stage3',
    gem: '#ff5245',
    symbol: 'M-5 9Q-11 4 -7 -5L-4 0L1 -12L5 -2L8 -5Q12 5 5 9L1 3L0 -1Z',
  },
  stage4: {
    nameKo: '새벽별 목걸이',
    descKo: '약한 근접 공격으로 일식을 반 칸씩 충전합니다.',
    price: 420,
    iconKey: 'charm_stage4',
    gem: '#64bdff',
    symbol: 'M0 -12L3 -3L11 0L3 3L0 12L-3 3L-11 0L-3 -3Z',
  },
  dawn_shard: {
    nameKo: '여명의 별조각',
    descKo: '공격력이 10% 증가합니다.',
    price: 0,
    iconKey: 'charm_dawn_shard',
    gem: '#ffda63',
    symbol: 'M0 -13L3 -5L8 -8L5 -3L13 -1L4 2L7 7L2.7 5L0 14L-2.7 5L-7 7L-4 2L-13 -1L-5 -3L-8 -8L-3 -5Z M0 -6L-2.5 -1L0 6L2.5 -1Z',
  },
};

export function charmDescription(id: CharmId, hero: ClassId): string {
  if (hero === 'mage' && id === 'stage2a') return '물약 회복량 65% · 보급품 획득 시 주문 대기 시간 2초 추가 단축';
  return CHARMS[id].descKo;
}

export function charmBonuses(ids: readonly CharmId[]) {
  return {
    attackMultiplier: ids.includes(DAWN_SHARD) ? 1.1 : 1,
    finishBonusMs: ids.includes('stage1') ? 100 : 0,
    potionRatio: ids.includes('stage2a') ? 0.65 : 0.45,
    spellSupplySeconds: ids.includes('stage2a') ? 2 : 0,
    specialCooldown: ids.includes('stage2b') ? 0.8 : 1,
    heavyDamageMult: ids.includes('stage3') ? 1.25 : 1,
    lightCharge: ids.includes('stage4') ? ('heavy' as const) : ('light' as const),
  };
}
