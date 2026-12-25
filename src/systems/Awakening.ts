import type { SecretMidBossArchetype } from '../entities/SecretMidBoss';
import type { BossType, ClassId } from '../types/game';

export const AWAKENING_CHANCE = 0.30;

// One roll per hero per stage. The secret room is part of the same stage.
export type LastStand = 'ready' | 'active' | 'spent';
export type FateEvent = { kind: 'fate'; slot: number; classId: ClassId; awakened: boolean };

export type BossPhaseEvent = {
  kind: 'boss_phase';
  id: number;
  boss: BossType | SecretMidBossArchetype;
  name: string;
  azure?: boolean;
  enthralled?: boolean;
};

interface Awakening {
  name: string;
  boon: string;
  burden: string;
  attack: number;
  speed: number;
  specialRate: number;
}
export const awakenings: Record<ClassId, Awakening> = {
  mercenary: {
    name: '광전사', boon: '공격력 +200%', burden: '아군도 공격에 휘말린다',
    attack: 3, speed: 1, specialRate: 1,
  },
  paladin: {
    name: '황금의 성벽', boon: '공격력 +80%  ·  저스트 가드 시간 2배', burden: '이동 속도 30% 감소',
    attack: 1.8, speed: 0.7, specialRate: 1,
  },
  witchhunter: {
    name: '밤의 추격자', boon: '공격력 +50%  ·  이동 속도 +50%', burden: '가드 봉인',
    attack: 1.5, speed: 1.5, specialRate: 1,
  },
  cleric: {
    name: '순교자의 기도', boon: '공격력 +70%  ·  특수기 충전 3배', burden: '대시 봉인',
    attack: 1.7, speed: 1, specialRate: 3,
  },
  mage: {
    name: '금단의 서고', boon: '공격력 +50%  ·  다섯 주문 충전 2배', burden: '점프 봉인',
    attack: 1.5, speed: 1, specialRate: 1,
  },
};
