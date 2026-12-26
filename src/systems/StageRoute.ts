import type { StageDefinition } from '../data/stages';
import type { RegularEnemyType, StageId, WaveDefinition } from '../types/game';
import type { Formation } from './WaveDirector';

export type Vista = 'belfry' | 'ossuary' | 'court' | 'forge' | 'summit' | 'ritual';
export type RouteKind =
  | 'bells' | 'bones' | 'captain' | 'braziers' | 'storm'
  | 'shelter' | 'gaze' | 'spores' | 'altars' | 'sanctuary';

type RouteRoom = {
  formation: Formation;
  enemies: RegularEnemyType[];
  banner: string;
};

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
  kind?: RouteKind;
  rooms?: RouteRoom[];
  gimmickEvent?: WaveDefinition['gimmickEvent'];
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
        hint: '종 울리기 · 체력 +15%',
        vista: 'belfry',
        reverse: true,
        boon: 'heal',
        kind: 'bells',
        rooms: [
          {
            formation: 'advance',
            enemies: ['skeleton', 'skeleton', 'wraith', 'skeleton', 'skeleton'],
            banner: '종을 울리면 아군 전원의 일식 게이지 +1!',
          },
          {
            formation: 'authored',
            enemies: ['skeleton', 'skeleton', 'wraith', 'wraith', 'skeleton'],
            banner: '장송 행렬 · 두 번째 종을 울려라!',
          },
        ],
      },
      {
        direction: 'down',
        offset: 435,
        name: '지하 납골당',
        hint: '구르는 뼈 · +35G',
        vista: 'ossuary',
        challenge: { gold: 35, enemies: ['ghoul', 'blood_bat'] },
        kind: 'bones',
        gimmickEvent: 'rolling_bones',
        rooms: [
          {
            formation: 'ambush',
            enemies: ['ghoul', 'blood_bat', 'ghoul', 'ghoul', 'blood_bat'],
            banner: '납골당의 매복 · 굴러오는 뼈를 피해라!',
          },
          {
            formation: 'pincer',
            enemies: ['giant_skeleton', 'ghoul', 'blood_bat', 'ghoul', 'blood_bat'],
            banner: '거대 해골의 협공 · 뼈 무더기를 조심하라!',
          },
        ],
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
        hint: '호위대장 처치 · +45G',
        vista: 'court',
        challenge: { gold: 45, enemies: ['crimson_knight', 'blood_bat'] },
        kind: 'captain',
        rooms: [
          {
            formation: 'advance',
            enemies: ['mirror_knight', 'crimson_knight', 'wraith', 'blood_bat', 'crimson_knight'],
            banner: '거울 방패 대장을 쓰러뜨리면 호위대가 3초간 기절한다!',
          },
        ],
      },
      {
        direction: 'down',
        offset: 665,
        name: '핏빛 지하예배당',
        hint: '화로 점화 · 체력 +15%',
        reverse: true,
        vista: 'ossuary',
        boon: 'heal',
        kind: 'braziers',
        rooms: [
          {
            formation: 'crossfire',
            enemies: ['cultist', 'cultist', 'wraith', 'blood_bat', 'cultist'],
            banner: '화로 두 개를 모두 타격해 함정을 멈춰라!',
          },
        ],
      },
    ],
  },
  stage3: {
    3: [
      {
        direction: 'up',
        offset: 505,
        name: '용광로 승강기',
        hint: '승강기 스위치 방어',
        vista: 'forge',
        arrival: 'lift',
        banner: '승강기 방어전 · 사냥개로부터 스위치를 지켜라!',
      },
    ],
  },
  stage4: {
    2: [
      {
        direction: 'up',
        offset: 466,
        name: '폭풍의 지붕',
        hint: '돌풍과 낙뢰 · +50G',
        vista: 'summit',
        reverse: true,
        challenge: { gold: 50, enemies: ['blood_bat', 'blood_bat'] },
        kind: 'storm',
        gimmickEvent: 'storm_gauntlet',
        rooms: [
          {
            formation: 'pack',
            enemies: ['blood_bat', 'blood_bat', 'blood_bat', 'wraith'],
            banner: '흡혈박쥐의 공습 · 돌풍 속에서 낙뢰를 피해라!',
          },
          {
            formation: 'pincer',
            enemies: ['blood_bat', 'wraith', 'blood_bat', 'wraith', 'blood_bat', 'blood_bat'],
            banner: '폭풍의 지붕 · 낙뢰를 적에게 유도하라!',
          },
        ],
      },
      {
        direction: 'down',
        offset: 750,
        name: '구름 아래 회랑',
        hint: '폭풍 회피 · 체력 +15%',
        boon: 'heal',
        kind: 'shelter',
        rooms: [
          {
            formation: 'pincer',
            enemies: ['mirror_knight', 'hellhound', 'hellhound', 'crimson_knight'],
            banner: '바람이 멎은 회랑 · 양쪽에서 사냥개가 덮친다!',
          },
          {
            formation: 'pack',
            enemies: ['hellhound', 'hellhound', 'hellhound', 'mirror_knight', 'crimson_knight', 'mirror_knight'],
            banner: '사냥개를 앞세운 거울 방패 기사단!',
          },
        ],
      },
    ],
  },
  stage4b: {
    2: [
      {
        direction: 'up',
        offset: 454,
        name: '눈먼 자의 제단',
        hint: '시선 회피 · 일식 충전',
        boon: 'eclipse',
        reverse: true,
        vista: 'ritual',
        kind: 'gaze',
        rooms: [
          {
            formation: 'pincer',
            enemies: ['weeping_statue', 'weeping_statue', 'intellect_devourer', 'mirror_knight', 'intellect_devourer'],
            banner: '마안이 열리면 중앙의 눈에 등을 돌려라!',
          },
          {
            formation: 'authored',
            enemies: [
              'weeping_statue', 'mirror_knight', 'intellect_devourer',
              'weeping_statue', 'weeping_statue', 'intellect_devourer',
            ],
            banner: '석상을 주시하고 마안의 시선을 피해라!',
          },
        ],
      },
      {
        direction: 'down',
        offset: 718,
        name: '포자 정원',
        hint: '넓은 독안개 · +50G',
        challenge: { gold: 50, enemies: ['spore_mite', 'spore_mite'] },
        kind: 'spores',
        rooms: [
          {
            formation: 'ambush',
            enemies: ['spore_mite', 'spore_mite', 'intellect_devourer', 'spore_mite', 'intellect_devourer'],
            banner: '포자 정원 · 마이트의 독안개가 더 넓게 퍼진다!',
          },
          {
            formation: 'crossfire',
            enemies: ['intellect_devourer', 'intellect_devourer', 'spore_mite', 'spore_mite', 'spore_mite', 'spore_mite'],
            banner: '양쪽의 사격과 맹독 지대를 피해라!',
          },
        ],
      },
    ],
  },
  stage5: {
    2: [
      {
        direction: 'up',
        offset: 546,
        name: '일식의 제단',
        hint: '제단 파괴 · 일식 충전',
        vista: 'ritual',
        reverse: true,
        boon: 'eclipse',
        kind: 'altars',
        gimmickEvent: 'destroy_altars',
        rooms: [
          {
            formation: 'authored',
            enemies: ['cultist', 'cultist', 'wraith', 'cultist', 'wraith', 'wraith'],
            banner: '소환을 막아라 · 양쪽의 제단을 파괴하라!',
          },
        ],
      },
      {
        direction: 'down',
        offset: 778,
        name: '속죄의 경당',
        hint: '성역 3초 · 체력 +15%',
        vista: 'court',
        boon: 'heal',
        kind: 'sanctuary',
        rooms: [
          {
            formation: 'pincer',
            enemies: ['crimson_knight', 'hellhound', 'hellhound', 'mirror_knight', 'hellhound', 'crimson_knight'],
            banner: '성역을 3초간 지키면 이 방의 일식이 멎는다!',
          },
        ],
      },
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

export function routeFormation(stage: StageDefinition, index: number, state?: RouteState): Formation | undefined {
  if (!state || stage.waves[index].isBoss) return undefined;
  return junctions[stage.id][state.next][state.choice].rooms?.[index - state.next]?.formation;
}

// Preserve story order and the stage's spawn slots. A switchback visits
// the corresponding physical rooms from the far end. The director flips
// the completed deployment, including reserves, before choosing safe lanes.
export function routeWave(stage: StageDefinition, index: number, state?: RouteState): WaveDefinition {
  const wave = stage.waves[index];
  if (!state || index < state.next || wave.isBoss) return wave;
  const path = junctions[stage.id][state.next][state.choice];
  const room = path.reverse ? stage.waves[stage.waves.length - 2 - (index - state.next)] : wave;
  const first = index === state.next;
  const extras = first ? path.challenge?.enemies : undefined;
  const encounter = path.rooms?.[index - state.next];
  const banner = encounter?.banner ?? (first ? path.banner : undefined);
  const spawns = encounter
    ? wave.spawns.map((spawn, i) => ({ ...spawn, type: encounter.enemies[i] ?? spawn.type }))
    : wave.spawns;
  return {
    ...wave,
    lockMinX: room.lockMinX,
    lockMaxX: room.lockMaxX,
    triggerX: room.lockMinX + (wave.triggerX - wave.lockMinX),
    gimmickEvent: wave.gimmickEvent ?? path.gimmickEvent,
    bannerText: banner ? 'WAVE ' + wave.id + ' — ' + banner : wave.bannerText,
    spawns: extras
      ? [
          ...spawns,
          ...extras.map((type, i) => ({
            type,
            offsetX: i === 0 ? -285 : 485,
            groundY: i === 0 ? 355 : 452,
            delayMs: 1300 + i * 530,
          })),
        ]
      : spawns,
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
