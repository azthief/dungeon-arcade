import type { StageDefinition } from '../data/stages';
import type { RegularEnemyType, StageId, WaveDefinition } from '../types/game';
import type { Formation } from './WaveDirector';

export type Vista = 'belfry' | 'ossuary' | 'court' | 'forge' | 'summit' | 'ritual';
export type Passage = {
  direction: 'up' | 'down';
  name: string;
  hint: string;
  offset: number;
  vista?: Vista;
  reverse?: boolean;
  arrival?: 'lift';
  boon?: 'heal' | 'eclipse';
  challenge?: { gold: number; enemies: RegularEnemyType[] };
  formation?: Formation;
  banner?: string;
};

// Keys are the number of *cleared* encounters. Keep the stretch with a
// secret door walkable in both directions of the campaign branch.
export const junctions: Record<StageId, Record<number, Passage[]>> = {
  stage1: {
    2: [
      {
        direction: 'up',
        offset: 627,
        name: '황혼의 종탑',
        hint: '체력 15% 회복',
        vista: 'belfry',
        reverse: true,
        boon: 'heal',
        formation: 'advance',
      },
      {
        direction: 'down',
        offset: 435,
        name: '지하 납골당',
        hint: '매복 돌파 +35G',
        vista: 'ossuary',
        challenge: { gold: 35, enemies: ['ghoul', 'blood_bat'] },
        formation: 'ambush',
        banner: '납골당의 매복 · 구울과 박쥐를 돌파하라!',
      },
    ],
  },
  stage2a: {
    1: [{ direction: 'down', offset: 660, name: '나선 묘도', hint: '뼈 무더기 통로로 하강', vista: 'ossuary' }],
    3: [{ direction: 'up', offset: 602, name: '망자의 샛길', hint: '묘실로 우회', reverse: true }],
  },
  stage2b: {
    3: [
      {
        direction: 'up',
        offset: 370,
        name: '여왕의 발코니',
        hint: '호위대 격파 +45G',
        vista: 'court',
        challenge: { gold: 45, enemies: ['crimson_knight', 'blood_bat'] },
      },
      {
        direction: 'down',
        offset: 665,
        name: '핏빛 지하예배당',
        hint: '체력 15% 회복',
        reverse: true,
        vista: 'ossuary',
        boon: 'heal',
      },
    ],
  },
  stage3: {
    3: [
      {
        direction: 'up',
        offset: 505,
        name: '용광로 승강기',
        hint: '승강기 방어전',
        vista: 'forge',
        arrival: 'lift',
        banner: '승강기 방어전 · 양쪽에서 사냥개가 몰려온다!',
      },
    ],
  },
  stage4: {
    2: [
      {
        direction: 'up',
        offset: 466,
        name: '폭풍의 지붕',
        hint: '공습 돌파 +50G',
        vista: 'summit',
        reverse: true,
        formation: 'pack',
        challenge: { gold: 50, enemies: ['blood_bat', 'blood_bat'] },
        banner: '폭풍의 지붕 · 흡혈박쥐의 기습!',
      },
      {
        direction: 'down',
        offset: 750,
        name: '구름 아래 회랑',
        hint: '체력 15% 회복',
        boon: 'heal',
        formation: 'pincer',
      },
    ],
  },
  stage4b: {
    2: [
      {
        direction: 'up',
        offset: 454,
        name: '눈먼 자의 제단',
        hint: '일식 게이지 충전',
        boon: 'eclipse',
        reverse: true,
        formation: 'pincer',
      },
      {
        direction: 'down',
        offset: 718,
        name: '포자 정원',
        hint: '포자 떼 격파 +50G',
        formation: 'ambush',
        challenge: { gold: 50, enemies: ['spore_mite', 'spore_mite'] },
        banner: '포자 정원 · 안개 속 매복!',
      },
    ],
  },
  stage5: {
    2: [
      {
        direction: 'up',
        offset: 546,
        name: '일식의 제단',
        hint: '일식 게이지 충전',
        vista: 'ritual',
        reverse: true,
        boon: 'eclipse',
      },
      { direction: 'down', offset: 778, name: '속죄의 경당', hint: '체력 15% 회복', vista: 'court', boon: 'heal' },
    ],
  },
};

const lastDoor: Passage = { direction: 'up', offset: 160, name: '봉인의 문', hint: '보스 구역 진입' };
export type Exit = Passage & { x: number; y: number };
export type RouteState = { next: number; choice: number };
export type PassageProgress = { index: number; progress: number };

export function routeOptions(stage: StageDefinition, cleared: number, active?: Passage): Passage[] {
  if (active?.reverse && stage.waves[cleared]?.isBoss) return [lastDoor];
  return junctions[stage.id][cleared] ?? [];
}

export function placeExits(options: Passage[], minX: number): Exit[] {
  return options.map((p) => ({ ...p, x: minX + p.offset, y: p.direction === 'up' ? 332 : 471 }));
}

// Preserve story order, authored timings and objectives. A switchback visits
// the corresponding physical rooms from the far end. The director flips
// the completed deployment, including reserves, before choosing safe lanes.
export function routeWave(stage: StageDefinition, index: number, state?: RouteState): WaveDefinition {
  const wave = stage.waves[index];
  if (!state || wave.isBoss) return wave;
  const path = junctions[stage.id][state.next][state.choice];
  const room = path.reverse ? stage.waves[stage.waves.length - 2 - (index - state.next)] : wave;
  const first = index === state.next;
  const extras = first ? path.challenge?.enemies : undefined;
  return {
    ...wave,
    lockMinX: room.lockMinX,
    lockMaxX: room.lockMaxX,
    triggerX: room.lockMinX + (wave.triggerX - wave.lockMinX),
    bannerText: first && path.banner ? 'WAVE ' + wave.id + ' — ' + path.banner : wave.bannerText,
    spawns: extras
      ? [
          ...wave.spawns,
          ...extras.map((type, i) => ({
            type,
            offsetX: i === 0 ? -285 : 485,
            groundY: i === 0 ? 355 : 452,
            delayMs: 1300 + i * 530,
          })),
        ]
      : wave.spawns,
  };
}

export function crossesWave(wave: WaveDefinition, reverse: boolean, x: number): boolean {
  return reverse ? x <= wave.lockMaxX - (wave.triggerX - wave.lockMinX) : x >= wave.triggerX;
}

export type Traveller = { slot: number; x: number; y: number; moveY: number };
export class GateHold {
  private slot = -1;
  private elapsed = 0;
  private opened = 0;
  index = -1;
  get progress() {
    return Math.min(1, this.elapsed / 320);
  }
  tick(ms: number, exits: Exit[], travellers: Traveller[]): boolean {
    this.opened += ms;
    if (this.opened < 450) return false;
    // A teammate joining the arch cannot steal another player's hold.
    const eligible = (hero: Traveller) =>
      exits.findIndex(
        (gate) =>
          Math.abs(hero.x - gate.x) <= 78 &&
          Math.abs(hero.y - gate.y) <= 33 &&
          (gate.direction === 'up' ? hero.moveY < 0 : hero.moveY > 0)
      );
    const lead =
      travellers.find((p) => p.slot === this.slot && eligible(p) === this.index) ??
      travellers.find((p) => eligible(p) >= 0);
    const index = lead ? eligible(lead) : -1;
    if (index !== this.index || !lead || lead.slot !== this.slot) this.elapsed = 0;
    this.slot = lead?.slot ?? -1;
    this.index = index;
    if (lead) this.elapsed += ms;
    return this.progress >= 1;
  }
}
