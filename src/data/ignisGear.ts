import type { ClassId, IgnisGear } from '../types/game';

interface ForgeReward {
  id: Exclude<IgnisGear, 'core_shard' | 'spent_shield'>;
  name: string;
  detail: string;
  emblem: string;
  color: string;
  stats?: Record<string, number>;
}

const crossbow = { radiusX: 88, radiusY: 44, damageRatio: 0.5 } as const;
const reliquary = { radiusX: 180, radiusY: 90, heal: 3 } as const;
const orb = { rechargeMs: 1000 } as const;

export const IGNIS_FORGE = {
  paladin: {
    id: 'sun_shield', name: '태양로 방패', color: '#ffca64',
    detail: '스테이지당 정면 가드로 투사체 1발 반사',
    emblem: 'M0 -13L11 -9L9 4L0 13L-9 4L-11 -9Z M0 -9L-3 -2L-8 0L-3 2L0 9L3 2L8 0L3 -2Z',
  },
  mercenary: {
    id: 'ember_axe', name: '잿불 도끼', color: '#ffac54',
    detail: '강공격을 휘두른 자리에 불길 생성',
    emblem: 'M-11 10L7 -11L10 -9L-8 13Z M-10 -5Q-7 -16 3 -13L4 -8L-2 -2Z M4 -1L10 -8Q16 -2 9 7Z',
  },
  witchhunter: {
    id: 'flame_crossbow', name: '홍련 석궁', color: '#ff9064',
    detail: `은화살 첫 적중 시 화살 피해의 ${crossbow.damageRatio * 100}%로 화염 폭발`,
    emblem: 'M0 -15L5 -7L2 -8L2 9L4 12L0 14L-4 12L-2 9L-2 -8L-5 -7Z M-3 -6Q-12 -5 -14 5L-10 1L-3 -2Z M3 -6Q12 -5 14 5L10 1L3 -2Z M-12 4L-3 7V5Z M12 4L3 7V5Z',
    stats: crossbow,
  },
  cleric: {
    id: 'phoenix_reliquary', name: '불사조 성물함', color: '#edb8ff',
    detail: `성력구 첫 적중 시 자신과 주변 아군 HP +${reliquary.heal}`,
    emblem: 'M0 -12L4 -5L0 3L-4 -5Z M-3 1L-7 -6L-14 -10L-11 0L-6 4L-12 2L-5 9L-2 6L-1 13L0 15L1 13L2 6L5 9L12 2L6 4L11 0L14 -10L7 -6L3 1L0 6Z',
    stats: reliquary,
  },
  mage: {
    id: 'dawn_orb', name: '여명 천구', color: '#70f2e7',
    detail: `주문 시전 시 다른 주문 대기시간 ${orb.rechargeMs / 1000}초 단축`,
    emblem: 'M0 -14A14 14 0 1 1 0 14A14 14 0 1 1 0 -14 M0 -12A12 12 0 1 0 0 12A12 12 0 1 0 0 -12 M0 -11L3 -3L10 0L3 3L0 11L-3 3L-10 0L-3 -3Z',
    stats: orb,
  },
} as const satisfies Record<ClassId, ForgeReward>;
