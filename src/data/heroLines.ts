import type { ClassId } from '../types/game';

export type VoiceCue = 'special' | 'specialAlt' | 'mega' | 'magic' | 'stun' | 'launch';

export const heroLines: Record<ClassId, Record<VoiceCue, string>> = {
  paladin: {
    special: '불꽃이여, 타올라라!',
    specialAlt: '빛으로 심판하겠다!',
    mega: '모두 물러서라!',
    magic: '심판을 받아라!',
    stun: '무릎 꿇어라!',
    launch: '하늘로!',
  },
  mercenary: {
    special: '전부 쓸어버린다!',
    specialAlt: '다 덤벼!',
    mega: '한 놈도 남김없이!',
    magic: '땅이여, 갈라져라!',
    stun: '이거나 받아!',
    launch: '날려 주마!',
  },
  witchhunter: {
    special: '번개여, 꿰뚫어라!',
    specialAlt: '도망쳐 봐!',
    mega: '이걸로 끝이야!',
    magic: '천둥의 심판!',
    stun: '거기 멈춰!',
    launch: '떠올라!',
  },
  cleric: {
    special: '빛이여, 저희를 지켜주소서!',
    specialAlt: '이 땅을 정화하소서!',
    mega: '어둠이여, 물러가라!',
    magic: '그대에게 축복을!',
    stun: '잠드소서!',
    launch: '빛의 품으로!',
  },
  mage: {
    special: '별들이여, 심판하라!',
    specialAlt: '하늘의 뜻을 받들라!',
    mega: '봉인을 풀겠다!',
    magic: '별이여, 떨어져라!',
    stun: '멈추어라!',
    launch: '솟아라!',
  },
};
