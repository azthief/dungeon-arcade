import {
  BossType,
  CarryoverState,
  ClassId,
  PickupType,
  RegularEnemyType,
  RingItemId,
  SecretDoorPlacement,
  SkillId,
  StageDestination,
  StageId,
  StageResultData,
  WeaponId,
} from '../types/game';
import type { ProjectileKind, ProjectileSkin } from '../entities/Projectile';
import type { CaptureKind } from '../graphics/Restraint';
import { TelegraphStrikeStyle } from '../entities/BossBase';
import { KnockdownPhase } from '../entities/Fighter';

export type CoopMode = 'solo' | 'host' | 'guest';

const branches = {
  stage2_branch: ['stage2a', 'stage2b'],
  stage4_branch: ['stage4', 'stage4b'],
} as const;

export type StageBranchId = (typeof branches)[keyof typeof branches][number];

export function journeyRoutes(destination: StageDestination) {
  if (destination === 'stage3' || destination === 'stage5') return [destination] as const;
  return branches[destination];
}

export interface LobbyMember {
  slot: number;
  clientId: string;
  name: string;
  classId: ClassId;
  ready: boolean;
  isHost: boolean;
}

export interface RoomState {
  code: string;
  hostSlot: number;
  inGame: boolean;
  startStageId: StageId;
  maxPlayers: number;
  members: LobbyMember[];
}

export interface GuestInputPacket {
  kind: 'input';
  seq: number;
  moveX: -1 | 0 | 1;
  moveY: -1 | 0 | 1;
  attackHeld: boolean;
  guardHeld: boolean;
  ringOpen: boolean;
  // Edge-triggered actions accumulated since last packet
  upJustPressed: boolean;
  attackPressed: boolean;
  jumpPressed: boolean;
  guardPressed: boolean;
  specialPressed: boolean;
  eclipseAction: import('../systems/EclipseGauge').EclipseAction | null;
  specialCommandDir: -1 | 0 | 1;
  stunStrikeDir: -1 | 0 | 1;
  risingLauncherPressed: boolean;
  megaCrashPressed: boolean;
  dashTriggerDir: -1 | 0 | 1;
  slideTriggerDir: -1 | 0 | 1;
  slideShortcutPressed: boolean;
  ringNextPressed: boolean;
}

export interface GuestActionPacket {
  kind: 'action';
  action: 'use_item' | 'equip_weapon' | 'cycle_weapon' | 'cast_spell';
  spellSlot?: import('../data/mageSpells').SpellSlot;
  itemId?: RingItemId;
  weaponId?: WeaponId;
}

export interface GuestTransitionStatePacket {
  kind: 'transition_state';
  ready: boolean;
  vote?: StageBranchId;
  carryover: CarryoverState;
}

export type GuestToHostPayload = GuestInputPacket | GuestActionPacket | GuestTransitionStatePacket;

export interface NetPlayerState {
  captureKind?: CaptureKind;
  captureMs?: number;
  webTimerMs?: number;
  webAttackSlowed?: boolean;
  carmillaStunned?: boolean;
  petrified?: boolean;
  burning?: boolean;
  awakened?: boolean;
  slot: number;
  name: string;
  classId: ClassId;
  x: number;
  groundY: number;
  z: number;
  facing: 1 | -1;
  animKey: string;
  animState?: string;
  motion?: string;
  motionProg?: number;
  hp: number;
  maxHp: number;
  trailHp: number;
  alive: boolean;
  guarding: boolean;
  crouching?: boolean;
  invuln: boolean;
  hitFlash: boolean;
  knockdown: boolean;
  kdPhase?: KnockdownPhase;
  kdDir?: 1 | -1;
  kdProg?: number;
  kdBounced?: boolean;
  specialRatio: number;
  eclipsePoints: number;
  eclipseMs: number;
  canFinish: boolean;
  canBranch?: boolean;
  attackItemCooldownMs: number;
  reviveProgress?: number;
  spellCooldownsMs?: number[];
  holyEmpowered: boolean;
  bloodRageRatio: number;
  whirlwinding: boolean;
  score: number;
  gold: number;
  kills: number;
  comboCount: number;
  maxCombo: number;
  equippedWeaponId: WeaponId;
  ignisGear?: CarryoverState['ignisGear'];
  ownedWeapons: WeaponId[];
  unlockedSkills: SkillId[];
  heroLevel?: number;
  heroXp?: number;
  cursedSwings?: number;
  sunBuffMs?: number;
  wardMs?: number;
  ringSlots: Array<{ id: RingItemId; count: number }>;
  ringOpen: boolean;
}

export interface NetEnemyState {
  concealed?: boolean;
  burning?: boolean;
  spell?: import('../graphics/fx/EnemyMagic').EnemySpellPose;
  strikeMs?: number;
  id: number;
  type: RegularEnemyType;
  x: number;
  groundY: number;
  z: number;
  facing: 1 | -1;
  animKey: string;
  animState?: string;
  motion?: string;
  motionProg?: number;
  hp: number;
  maxHp: number;
  trailHp: number;
  alive: boolean;
  stun: boolean;
  knockdown: boolean;
  hitFlash: boolean;
}

export interface NetBossState {
  burning?: boolean;
  caption?: import('../graphics/BossMeter').BossCaption;
  art?: import('../graphics/boss/Pose').BossPose;
  type: BossType;
  x: number;
  groundY: number;
  z: number;
  facing: 1 | -1;
  animKey: string;
  animState?: string;
  animRate?: number;
  motion?: string;
  motionProg?: number;
  hp: number;
  maxHp: number;
  trailHp: number;
  phase: 1 | 2 | 3;
  alive: boolean;
  invuln: boolean;
  stun: boolean;
  hitFlash: boolean;
}

export interface NetProjectileState {
  id: number;
  kind: ProjectileKind;
  skin?: ProjectileSkin;
  fromPlayer: boolean;
  inflictsPoison?: boolean;
  webProgress?: number;
  x: number;
  groundY: number;
  z: number;
  vx: number;
  angle: number;
}

export interface NetZoneState {
  id: number;
  x: number;
  groundY: number;
  lifeMs: number;
  variant?: 'holy' | 'oil';
}

export interface NetPickupState {
  id: number;
  type: PickupType;
  weaponId?: WeaponId;
  goldValue: number;
  x: number;
  groundY: number;
  z: number;
}

export interface NetPropState {
  idx: number;
  broken: boolean;
  chestEmpty?: boolean;
  hp: number;
  trapDetected?: boolean;
  trapDisarmed?: boolean;
}

export interface NetHazardState {
  idx: number;
  state: 'idle' | 'telegraph' | 'active';
  progress: number;
  suppressed?: boolean;
}

export interface NetRockfall {
  warning?: { y: number; dir: 1 | -1; progress: number };
  stones: Array<{ x: number; y: number; dir: 1 | -1 }>;
}

export interface NetGimmickState {
  idx: number;
  brazier?: [number, number];
  hp: number;
  active: boolean;
  activated: boolean;
  cooldownMs: number;
  hitFlashMs: number;
}

export interface NetStrikeState {
  id: number;
  x: number;
  groundY: number;
  radiusX: number;
  radiusY: number;
  style: TelegraphStrikeStyle;
  progress: number;
}

export type NetVfxEvent =
  | import('../graphics/fx/SpellEffects').Cast
  | import('../graphics/fx/Lightning').Lightning
  | import('../graphics/fx/BossImpacts').BossBurstEffect
  | import('../graphics/fx/CombatFx').EyeLaunch
  | import('../graphics/fx/CombatFx').HoundLaunch
  | import('../graphics/fx/CombatFx').TrapVolley
  | import('../graphics/fx/CombatFx').WebLaunch
  | { t: 'web_land'; x: number; gy: number; burning?: boolean }
  | { t: 'proj_hit'; kind: ProjectileKind; x: number; y: number; poison?: boolean }
  | { t: 'frost'; x: number; gy: number; rx: number; ry: number }
  | { t: 'drain'; x: number; y: number; tx: number; ty: number }
  | { t: 'award'; result: import('../systems/ArcadeCombat').Award }
  | { t: 'voice'; slot: number; classId: ClassId; cue: import('../audio/HeroVoices').VoiceCue }
  | import('../graphics/EclipseFx').EclipseEffect
  | { t: 'impact'; hit: import('../graphics/Impact').Impact }
  | { t: 'float'; x: number; y: number; text: string; color: string; size?: string }
  | { t: 'sparks'; x: number; y: number; color: number; count: number }
  | { t: 'ring'; x: number; y: number; radius: number; color: number; dur: number }
  | { t: 'pillar'; x: number; gy: number; w: number; inner: number; outer: number; dur: number; style?: TelegraphStrikeStyle }
  | { t: 'shock'; x: number; gy: number; rx: number; ry: number; color: number; dur: number }
  | {
      t: 'slash';
      x: number;
      gy: number;
      z: number;
      facing: 1 | -1;
      weaponId: WeaponId;
      style: 'combo' | 'combo1' | 'combo2' | 'heavy' | 'thrust' | 'stun' | 'launcher';
      classId: ClassId;
    }
  | {
      t: 'enemy_slash';
      x: number;
      gy: number;
      z: number;
      facing: 1 | -1;
      style: 'blade' | 'claw' | 'heavy' | 'bite';
      color: number;
      scale?: number;
    }
  | { t: 'banner'; text: string; color: string; dur: number }
  | { t: 'shake'; dur: number; inten: number }
  | { t: 'flash'; dur: number; r: number; g: number; b: number }
  | { t: 'sfx'; name: string; arg?: number }
  | { t: 'bgm'; track: string }
  | { t: 'gold_fly'; x: number; y: number; amount: number; slot: number };

export interface NetStageOverlay {
  belt?: { x: number; distance: number };
  text: string;
  color: string;
  gust?: boolean;
  eclipse?: { x: number; y: number; rx: number; ry: number; blessed: boolean; blastFade?: number };
}

export interface WorldSnapshot {
  kind: 'snapshot';
  tick: number;
  stageId: StageId;
  isSecretRoom: boolean;
  elapsedSeconds: number;
  waveActive: boolean;
  currentWaveIdx: number;
  route?: import('../systems/StageRoute').RouteState;
  lift?: import('../systems/FoundryLift').LiftCue;
  gate?: import('../systems/StageRoute').PassageProgress;
  merit?: import('../systems/ArcadeCombat').Merit;
  comboMs: number;
  arenaMinX: number;
  arenaMaxX: number;
  cameraScrollX: number;
  crimsonTarget: number;
  goBannerVisible: boolean;
  bossHudVisible: boolean;
  players: NetPlayerState[];
  enemies: NetEnemyState[];
  spawnWarnings?: import('../systems/WaveDirector').SpawnWarning[];
  boss: NetBossState | null;
  secondBoss?: NetBossState;
  gargoyleEntry?: import('../systems/GargoyleAmbush').GargoyleCue;
  projectiles: NetProjectileState[];
  firePools: NetZoneState[];
  sanctuaryZones: NetZoneState[];
  pickups: NetPickupState[];
  props: NetPropState[];
  hazards: NetHazardState[];
  gimmicks?: NetGimmickState[];
  rockfall?: NetRockfall;
  stageOverlay?: NetStageOverlay;
  routeCues?: import('../systems/RouteEncounter').RouteCue[];
  strikes: NetStrikeState[];
  secretDoors: Array<{ id: string; cleared: boolean; open?: boolean }>;
  secrets?: import('../systems/CathedralSecrets').SecretState;
  sunBellRings?: number;
  sunBellAwakened?: boolean;
  difficulty?: import('../systems/ArcadeRun').RunDifficulty;
  continuesUsed?: number;
  dragonSlain?: boolean;
  continuePrompt?: {
    secondsLeft: number;
    continuesUsed: number;
    remainingCredits: number;
  } | null;
  secretRoom?: {
    exitPrompt?: boolean;
    cleared: boolean;
    chestSpawned: boolean;
    chestOpened: boolean;
    chestEmpty?: boolean;
  };
  events: NetVfxEvent[];
}

export interface TransitionMemberStatus {
  slot: number;
  name: string;
  classId: ClassId;
  ready: boolean;
  vote?: StageBranchId;
  gold: number;
  hp: number;
  maxHp: number;
}

export interface TransitionSyncPayload {
  kind: 'transition_sync';
  nextDestination: StageDestination;
  fromStageId: StageId;
  members: TransitionMemberStatus[];
  decision?: BranchVoteResult;
}

export interface TransitionLaunchPayload {
  kind: 'transition_launch';
  stageId: StageId;
  partyCarryovers: Record<number, CarryoverState>;
}

export interface EnterSecretRoomPayload {
  kind: 'enter_secret_room';
  parentSceneKey: string;
  stageId: StageId;
  doorDef: SecretDoorPlacement;
  partyCarryovers: Record<number, CarryoverState>;
}

export interface ReturnSecretRoomPayload {
  kind: 'return_secret_room';
  clearedDoorId: string;
  partyCarryovers: Record<number, CarryoverState>;
}

export interface StageResultSyncPayload {
  kind: 'stage_result';
  result: StageResultData;
  growth?: import('../systems/HeroProgression').HeroGrowth[];
  isEnding: boolean;
  partyCarryovers: Record<number, CarryoverState>;
}

export interface OpenShopSyncPayload {
  kind: 'open_shop';
  nextDestination: StageDestination;
  fromStageId: StageId;
  partyCarryovers: Record<number, CarryoverState>;
}

export interface LaunchStageSyncPayload {
  kind: 'launch_stage';
  stageId: StageId;
  partyCarryovers: Record<number, CarryoverState>;
}

export interface LaunchDragonLairSyncPayload {
  kind: 'launch_dragon_lair';
  partyCarryovers: Record<number, CarryoverState>;
}

export interface ReturnTitleSyncPayload {
  kind: 'return_title';
  reason?: string;
}

export type HostToGuestPayload =
  | import('../systems/Awakening').FateEvent
  | import('../systems/Awakening').BossPhaseEvent
  | WorldSnapshot
  | TransitionSyncPayload
  | TransitionLaunchPayload
  | EnterSecretRoomPayload
  | ReturnSecretRoomPayload
  | { kind: 'growth_confirm' }
  | StageResultSyncPayload
  | OpenShopSyncPayload
  | LaunchStageSyncPayload
  | LaunchDragonLairSyncPayload
  | ReturnTitleSyncPayload;

export interface BranchVoteResult {
  winner: StageBranchId;
  votesA: number;
  votesB: number;
  isTie: boolean;
  decidedByHost: boolean;
}

// A tie follows the host's vote. Only votes for the current fork count.
export function decideBranch(
  votes: Record<number, StageBranchId | undefined>,
  activeSlots: number[],
  hostSlot: number,
  [a, b]: readonly [StageBranchId, StageBranchId] = branches.stage2_branch
): BranchVoteResult {
  let votesA = 0;
  let votesB = 0;
  for (const slot of activeSlots) {
    const v = votes[slot];
    if (v === a) votesA++;
    else if (v === b) votesB++;
  }
  if (votesA > votesB) {
    return { winner: a, votesA, votesB, isTie: false, decidedByHost: false };
  }
  if (votesB > votesA) {
    return { winner: b, votesA, votesB, isTie: false, decidedByHost: false };
  }
  const hostChoice = votes[hostSlot] === b ? b : a;
  return {
    winner: hostChoice,
    votesA,
    votesB,
    isTie: true,
    decidedByHost: true,
  };
}

// Preserve the stage 2 development console entry point.
export { decideBranch as decideStage2Branch };

export function resolveDefaultRelayUrl(): string {
  const env = (import.meta as { env?: { VITE_RELAY_URL?: string; PROD?: boolean } }).env;
  const envUrl = env?.VITE_RELAY_URL;
  if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search);
      const qRelay = params.get('relay');
      if (qRelay && (qRelay.startsWith('ws://') || qRelay.startsWith('wss://'))) {
        return qRelay;
      }
    } catch {
      // ignore invalid URL
    }
  }
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim();
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname || 'localhost';
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    if (!env?.PROD && (host === 'localhost' || host === '127.0.0.1')) {
      return `ws://${host}:8787`;
    }
    return `${proto}//${window.location.host}/relay`;
  }
  return 'ws://localhost:8787';
}
