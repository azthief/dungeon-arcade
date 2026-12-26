import { loadStageAssets, registerStageAssets, stageLoadingScreen, streamLaterEncounters } from '../assets/StageAssets';
import { FateCutIn } from '../graphics/FateCutIn';
import { preloadLevelArt, showLevelUp } from '../graphics/LevelUp';
import { awakenings, type BossPhaseEvent, type FateEvent } from '../systems/Awakening';
import { PassageArt } from '../graphics/PassageArt';
import { RouteScenery } from '../graphics/RouteScenery';
import { FoundryLift, LIFT } from '../systems/FoundryLift';
import { crossesWave, GateHold, junctions, placeExits, routeOptions, routeFormation, routeWave, type Exit, type Passage, type RouteState } from '../systems/StageRoute';
import { MAX_ECLIPSE, SEGMENT } from '../systems/EclipseGauge';
import {
  applyContinueScorePenalty,
  canArcadeContinue,
  CONTINUE_COUNTDOWN_SEC,
  difficultyConfig,
  MAX_ARCADE_CONTINUES,
  type RunDifficulty,
  scaleStat,
} from '../systems/ArcadeRun';
import { type Cast, electricBurst, pillar, shockwave, showCast, spinFire } from '../graphics/fx/SpellEffects';
import { type Lightning, showLightning } from '../graphics/fx/Lightning';
import { type BossBurstEffect, showBossImpact } from '../graphics/fx/BossImpacts';
import {
  showBloodDrainStream,
  showDustWisps,
  showEnemySlash,
  showEyeLaunch,
  showHoundLaunch,
  showFrostNova,
  showHitSparks,
  showProjectileImpact,
  showTrapVolley,
  showWebLanding,
  showWebLaunch,
  showWeaponSlash,
} from '../graphics/fx/CombatFx';
import { drawStrikeWarning, strikes } from '../graphics/fx/Strike';
import { syncBurnArt } from '../graphics/fx/ProjectileZone';
import { BossMeter, bossCaption } from '../graphics/BossMeter';
import { battleGuide } from '../graphics/BattleGuide';
import { ArcadeHud, showAward } from '../graphics/ArcadeHud';
import { mountStageScenery } from '../graphics/StageScenery';
import { type Award, WaveMerit } from '../systems/ArcadeCombat';
import Phaser from 'phaser';
import { chooseFormation, WaveDirector } from '../systems/WaveDirector';
import { CULTIST_ORB, HOUND_ORB, MAGMA_WEB, webSize } from '../systems/EnemyTactics';
import { CARMILLA_SNARE } from '../systems/BossTactics';
import { isCarmillaWeb } from '../graphics/fx/CarmillaWeb';
import { drawSpawnWarnings, entranceColor } from '../graphics/SpawnWarnings';
import { Impact, ImpactKind, impactProfiles, showImpact } from '../graphics/Impact';
import { CLASS_MAP } from '../data/classes';
import { IGNIS_FORGE } from '../data/ignisGear';
import { DAWN_SHARD } from '../data/charms';
import { ATTACK_ITEM_COOLDOWN_MS, createInitialRingSlots, isAttackItem } from '../data/items';
import {
  advanceCursedWeapon,
  applyCurseRecoilDamage,
  campaignFieldXp,
  countMidBosses,
  CURSE_BREAK_SWINGS,
  grantHeroXp,
  LEGEND_LIFESTEAL_HP,
  XP_REWARDS,
  type HeroGrowth,
  settleStageXp,
  stageXpProgress,
} from '../systems/HeroProgression';
import {
  SUN_BELL_BOSS_DAMAGE_MULT,
  SUN_BELL_ECLIPSE_BUFF_MS,
  SUN_BELL_HEAL_HP,
  SUN_BELL_RINGS_REQUIRED,
  SUN_BELL_SCORE_BONUS,
  SunBellTracker,
} from '../systems/SunBellRitual';
import {
  applyElementalResistance,
  megaCrashElement,
  playerProjectileElement,
  weaponAttackElement,
  type AttackElement,
} from '../systems/ElementalResistance';
import {
  canDetectChestTrap,
  canDisarmChestTrap,
  CHEST_TRAPS,
  disarmChestReward,
  oilFireDamage,
  PickpocketTracker,
  SLIDE_PICKPOCKET_BOSS_RX,
  SLIDE_PICKPOCKET_BOSS_RY,
  SLIDE_PICKPOCKET_ENEMY_RX,
  SLIDE_PICKPOCKET_ENEMY_RY,
  TRAP_ARROW,
} from '../systems/TrapAndThief';
import { CoopReviveTracker, REVIVE_RADIUS_X, REVIVE_RADIUS_Y } from '../systems/CoopRevive';
import { MAGE_SPELLS, type SpellSlot } from '../data/mageSpells';
import { STAGE_DEFS, StageDefinition } from '../data/stages';
import { STAGE1_CONFIG } from '../data/stage1';
import { getWeapon, getWeaponDisplayName, WEAPON_MAP } from '../data/weapons';
import { getClassSkill } from '../data/skills';
import {
  CarryoverState,
  ClassId,
  PickupType,
  RegularEnemyType,
  RingItemId,
  SecretDoorPlacement,
  StageId,
  StageResultData,
  StageSceneInitData,
  WaveDefinition,
  WeaponId,
} from '../types/game';
import { drawHudPlate, EclipseHud, UI_FONT } from '../systems/BattleHud';
import { HeroAuras, EclipseEffect, showEclipse } from '../graphics/EclipseFx';
import { ARCADE_PIPELINE_KEY, getArcadePostFX } from '../graphics/Pipelines';
import { createGothicPortraitFrame } from '../graphics/PortraitUI';
import { createEmptyInputSnapshot, InputManager, InputSnapshot, mergeCombatPresses } from '../systems/InputManager';
import { RingMenuUI } from '../systems/RingMenuUI';
import { quickItems, QuickSlotKey, QuickslotBarUI } from '../systems/QuickslotBarUI';
import { Player, PlayerCallbacks, PlayerHitboxEvent } from '../entities/Player';
import { Enemy, EnemySlashStyle } from '../entities/Enemy';
import { preloadBossArt } from '../graphics/boss/BossArtwork';
import { MID_BOSS_BY_STAGE, midBossEntrance, SecretMidBoss } from '../entities/SecretMidBoss';
import { GARGOYLE, GargoyleAmbush } from '../systems/GargoyleAmbush';
import { GargoyleEntrance } from '../graphics/boss/GargoyleEntrance';
import { BossBase, BossCallbacks, TelegraphStrikeStyle } from '../entities/BossBase';
import { BossMalakor } from '../entities/BossMalakor';
import { BossOssian } from '../entities/BossOssian';
import { BossLich } from '../entities/BossLich';
import { clipEyeBeam } from '../systems/BeamHits';
import { BossCarmilla } from '../entities/BossCarmilla';
import { BossIgnis } from '../entities/BossIgnis';
import { BossVesper } from '../entities/BossVesper';
import { BossAshvael } from '../entities/BossAshvael';
import { HolyFirePool, Projectile, ProjectileKind, SanctuaryZone } from '../entities/Projectile';
import { DestructibleProp, FieldPickup } from '../entities/PropAndPickup';
import { StageHazard } from '../entities/StageHazard';
import { RouteEncounter, routeFixtures, type RouteCue } from '../systems/RouteEncounter';
import { placeCryptBrazier } from '../systems/Catacombs';
import { SporeClouds } from '../systems/SporeClouds';
import { RouteEffects } from '../graphics/RouteEffects';
import { StageDynamicEventController, StageGimmickCallbacks, StageGimmickObject } from '../entities/StageGimmick';
import { heroLines, VoiceCue } from '../audio/HeroVoices';
import { soundEngine } from '../audio/SoundEngine';
import {
  applyIconToImage,
  getBackgroundConfig,
  getExternalBackgroundKey,
  getIconRenderScale,
  hasExternalBackground,
  resolveFighterSprite,
  resolvePickupVisual,
} from '../assets/AssetManifest';
import { doorPrompt, mountSecretDoor } from '../graphics/SecretDoor';
import { SecretLandmarks, mountHatch } from '../graphics/SecretLandmarks';
import { CathedralSecrets, cacheDoor, hatchY, type SecretState } from '../systems/CathedralSecrets';
import { coopManager } from '../net/CoopManager';
import {
  GuestActionPacket,
  GuestInputPacket,
  HostToGuestPayload,
  NetBossState,
  NetPlayerState,
  NetVfxEvent,
  WorldSnapshot,
} from '../net/CoopProtocol';
import { GuestWorldRenderer } from '../net/GuestWorldRenderer';

const statusEffects = {
  burn: ['화상', '#ffab57', 0xff6e26],
  poison: ['중독', '#6eff78', 0x4dff6a],
  petrify: ['석화', '#caafff', 0xbd97ff],
  ghoul: ['물어뜯기', '#ff8e82', 0xf64240],
  carmilla: ['흡혈', '#ff8ca0', 0xeb1749],
  mimic: ['삼키기', '#ffad73', 0xfb6d27],
  shared: ['피해 공유', '#ff7e99', 0xff326d],
} as const;

interface TelegraphStrikeTask {
  x: number;
  groundY: number;
  damage: number;
  timerMs: number;
  totalMs: number;
  style: TelegraphStrikeStyle;
  radiusX: number;
  radiusY: number;
  onHitPlayer?: () => void;
  gfx: Phaser.GameObjects.Graphics;
}

interface SecretDoorNode {
  def: SecretDoorPlacement;
  art: ReturnType<typeof mountSecretDoor>;
  promptContainer: Phaser.GameObjects.Container;
  clearedBadge: Phaser.GameObjects.Container;
  cleared: boolean;
}

export interface PartyMemberState {
  slot: number;
  name: string;
  classId: ClassId;
  player: Player;
  startXp: number;
  tagText?: Phaser.GameObjects.Text;
  score: number;
  gold: number;
  kills: number;
  comboCount: number;
  maxCombo: number;
  comboDecayMs: number;
  hpUpgradesPurchased: number;
  ownedWeapons: WeaponId[];
  equippedWeaponId: WeaponId;
  ringItems: Array<{ id: RingItemId; count: number; maxCount: number }>;
  ringOpen: boolean;
  remoteInput: InputSnapshot;
}

interface PartyHudCardNode {
  container: Phaser.GameObjects.Container;
  nameTxt: Phaser.GameObjects.Text;
  hpFill: Phaser.GameObjects.Rectangle;
  hpTxt: Phaser.GameObjects.Text;
  statusTxt: Phaser.GameObjects.Text;
}

export abstract class BaseStageScene extends Phaser.Scene {
  protected stageDef!: StageDefinition;
  protected classId: ClassId = 'paladin';
  protected incomingCarryover?: CarryoverState;

  private arcadeHud!: ArcadeHud;
  private merit = new WaveMerit();
  protected inputMgr!: InputManager;
  protected player!: Player;
  protected ringMenu!: RingMenuUI;
  protected quickslotBar!: QuickslotBarUI;

  // Online Co-op state (Solo mode uses only slot 0 in partyMembers; Host simulates all; Guest renders snapshots)
  protected partyMembers: PartyMemberState[] = [];
  protected guestRenderer: GuestWorldRenderer | null = null;
  protected coopUnsubs: Array<() => void> = [];
  protected pendingNetEvents: NetVfxEvent[] = [];
  protected netIdMap = new WeakMap<object, number>();
  protected nextNetId = 1;
  protected snapshotSendAccumMs = 0;
  protected snapshotTick = 0;
  protected guestInputSendAccumMs = 0;
  protected guestInputSeq = 0;
  protected pendingGuestInput: GuestInputPacket | null = null;
  protected latestGuestSnapshot: WorldSnapshot | null = null;
  protected partyHudCards: PartyHudCardNode[] = [];
  protected coopRoomBadge?: Phaser.GameObjects.Text;
  protected stageElapsedSec = 0;

  protected enemies: Enemy[] = [];
  protected dyingEnemies: Enemy[] = [];
  protected boss: BossBase | null = null;
  protected secondBoss: SecretMidBoss | null = null;
  protected gargoyleAmbush?: { clock: GargoyleAmbush; join: (x: number, y: number) => SecretMidBoss };
  private gargoyleEntrance?: GargoyleEntrance;
  private twinMeters?: [BossMeter, BossMeter];

  // A hit may remove the first body while an area or piercing attack is still resolving.
  protected get encounterBosses(): readonly BossBase[] {
    return this.boss ? (this.secondBoss ? [this.boss, this.secondBoss] : [this.boss]) : [];
  }
  protected projectiles: Projectile[] = [];
  protected firePools: HolyFirePool[] = [];
  private readonly burnOwners = new WeakMap<Enemy, PartyMemberState>();
  private pickpocketTracker = new PickpocketTracker();
  private reviveTracker = new CoopReviveTracker();
  private sunBell = new SunBellTracker();
  private reviveGfx?: Phaser.GameObjects.Graphics;
  protected sanctuaryZones: SanctuaryZone[] = [];
  protected props: DestructibleProp[] = [];
  protected pickups: FieldPickup[] = [];
  protected hazards: StageHazard[] = [];
  protected gimmicks: StageGimmickObject[] = [];
  protected dynamicEvents: StageDynamicEventController | null = null;
  protected stillCutActive = false;
  protected shadowThiefSpawnedThisStage = false;
  protected strikeTasks: TelegraphStrikeTask[] = [];

  // Parallax layers
  protected externalBgImage?: Phaser.GameObjects.Image;
  protected externalBgPanRange = 0;
  protected farArches?: Phaser.GameObjects.TileSprite;
  protected midCathedral?: Phaser.GameObjects.TileSprite;
  protected floorTile?: Phaser.GameObjects.TileSprite;
  protected torchSprites: Phaser.GameObjects.Sprite[] = [];

  // Secret doors & Weapon inventory
  protected secretDoors: SecretDoorNode[] = [];
  protected secretDoorCooldownMs = 0;
  protected secretRoomEntering = false;
  protected isSecretRoomScene = false;
  protected ownedWeapons: WeaponId[] = ['iron_default'];
  protected equippedWeaponId: WeaponId = 'iron_default';
  protected weaponHudIcon?: Phaser.GameObjects.Image;
  protected weaponHudText!: Phaser.GameObjects.Text;
  protected levelBadgeText?: Phaser.GameObjects.Text;
  protected xpBarFill?: Phaser.GameObjects.Rectangle;
  protected readonly hudXpBarWidth = 246;
  protected stageHudLabel!: Phaser.GameObjects.Text;

  // Wave & Camera progression
  private route?: RouteState;
  private routeDevices: StageGimmickObject[] = [];
  private secrets?: CathedralSecrets;
  private landmarks?: SecretLandmarks;
  private encounter?: RouteEncounter;
  private routeFx?: RouteEffects;
  private readonly sporeClouds = new SporeClouds();
  private gateHold?: GateHold;
  private exits: Exit[] = [];
  private passageArt?: PassageArt;
  private scenery?: RouteScenery;
  private lift?: FoundryLift;
  private goLabel!: Phaser.GameObjects.Text;
  private waveDirector?: WaveDirector;
  private spawnWarnings!: Phaser.GameObjects.Graphics;
  protected currentWaveIdx = 0;
  protected waveActive = false;
  protected pendingSpawns = 0;
  protected arenaMinX = 0;
  protected arenaMaxX = 3200;

  // Game feel & stats
  protected hitstopMs = 0;
  private specialAlternates = new Set<number>();
  private voiceBubbles = new Map<number, Phaser.GameObjects.Text>();
  private bufferedPresses: InputSnapshot | null = null;
  protected bossDefeatSlowmoMs = 0;
  protected score = 0;
  protected gold = 0;
  protected displayedGold = 0;
  protected inFlightGoldTotal = 0;
  protected activeFlyingGoldCount = 0;
  protected goldPunchTween: Phaser.Tweens.Tween | null = null;
  protected goldFlashTimerMs = 0;
  protected kills = 0;
  protected comboCount = 0;
  protected maxCombo = 0;
  protected comboDecayMs = 0;
  protected stageStartTime = 0;
  protected carriedElapsedSeconds = 0;
  protected hpUpgradesPurchased = 0;
  protected runDifficulty: RunDifficulty = 'normal';
  protected continuesUsed = 0;
  protected dragonSlain = false;
  protected midBossClears = new Set<StageId>();
  protected continueActive = false;
  private continueCountdownMs = 0;
  private continueLastSec = -1;
  private continueSelected = 0;
  private continueOverlay?: Phaser.GameObjects.Container;
  private continueNumText?: Phaser.GameObjects.Text;
  private continueMetaText?: Phaser.GameObjects.Text;
  private continueBtnTexts: Phaser.GameObjects.Text[] = [];
  private continueBtnRects: Phaser.GameObjects.Rectangle[] = [];
  protected stageEnded = false;
  protected bossDefeated = false;
  protected resultTransitionStarted = false;
  private confirmGrowth?: () => void;
  protected pendingResultVictory: boolean | null = null;
  protected resultTransitionTimerMs = 0;
  protected stageClearBaseScore = 0;
  protected stageClearBonus = 0;
  protected stageHpBonus = 0;
  protected stageBossGoldBonus = 0;
  protected ringNavCooldown = 0;
  protected crimsonTarget = 0.1;

  // HUD elements
  private eclipseHud!: EclipseHud;
  private heroAuras!: HeroAuras;
  private fate!: FateCutIn;
  protected readonly hudHpBarWidth = 180;
  protected readonly hudSpBarWidth = 242;
  protected hpBarFill!: Phaser.GameObjects.Rectangle;
  protected hpTrailFill!: Phaser.GameObjects.Rectangle;
  protected hpText!: Phaser.GameObjects.Text;
  protected spBarFill!: Phaser.GameObjects.Rectangle;
  private spStatus!: Phaser.GameObjects.Text;
  protected scoreText!: Phaser.GameObjects.Text;
  protected goldText!: Phaser.GameObjects.Text;
  protected comboText!: Phaser.GameObjects.Text;
  protected armedItemText!: Phaser.GameObjects.Text;
  protected goBanner!: Phaser.GameObjects.Container;
  private bannerFade?: Phaser.Time.TimerEvent;
  private waveMedal?: Phaser.GameObjects.Container;
  protected waveBannerText!: Phaser.GameObjects.Text;
  protected bossHudContainer!: Phaser.GameObjects.Container;
  protected bossMeter!: BossMeter;
  protected bossHudShown = false;
  protected bossHudFadeOut = false;
  protected crtBadge!: Phaser.GameObjects.Text;
  protected muteBadge!: Phaser.GameObjects.Text;
  protected helpBadge!: Phaser.GameObjects.Text;
  protected helpOverlay!: Phaser.GameObjects.Container;
  protected helpOpen = false;
  protected evadeTextCooldownMs = 0;
  protected lowHpTextCooldownMs = 0;

  constructor(sceneKey: string, defaultStageId: StageId) {
    super(sceneKey);
    this.stageDef = STAGE_DEFS[defaultStageId];
  }

  public init(data?: StageSceneInitData): void {
    if (data?.stageId && STAGE_DEFS[data.stageId]) {
      this.stageDef = STAGE_DEFS[data.stageId];
    }
    if (coopManager.isCoop()) {
      const myCarry = coopManager.partyCarryovers[coopManager.mySlot] ?? data?.carryover;
      this.incomingCarryover = myCarry;
      this.classId = coopManager.getMyMember()?.classId ?? myCarry?.classId ?? data?.classId ?? 'paladin';
    } else {
      this.incomingCarryover = data?.carryover;
      this.classId = data?.carryover?.classId ?? data?.classId ?? 'paladin';
    }
    this.runDifficulty = this.incomingCarryover?.difficulty ?? data?.difficulty ?? 'normal';
    this.continuesUsed = this.incomingCarryover?.continuesUsed ?? 0;
    this.dragonSlain = Boolean(this.incomingCarryover?.dragonSlain);
    this.midBossClears = new Set(this.incomingCarryover?.midBossClears);
  }

  private joinedAsGuest = false;
  private partyWaitUntil = 0;
  private partyWaitLabel?: Phaser.GameObjects.Text;

  protected get guardianStageId(): StageId {
    return this.stageDef.id;
  }

  public preload(): void {
    this.joinedAsGuest = coopManager.isGuest();
    const heroes = new Set([this.classId]);
    for (const member of coopManager.getMembers()) heroes.add(member.classId);
    const guardiansOnly = this.isSecretRoomScene || this.scene.key === 'ArenaScene';
    if (!guardiansOnly) soundEngine.preloadBossEntrance(this.stageDef.bossType);
    if (guardiansOnly || this.stageDef.secretDoors.length) {
      soundEngine.preloadBossEntrance(midBossEntrance(this.guardianStageId));
    }
    loadStageAssets(this, this.stageDef, heroes);
    if (guardiansOnly || this.registry.get('bossPreview')) {
      preloadBossArt(this, MID_BOSS_BY_STAGE[this.guardianStageId].archetype);
    }
    stageLoadingScreen(this, this.stageDef);
  }

  public create(): void {
    // A host can leave while the loader is active, before the gameplay
    // listeners are registered. Do not turn that session into a solo run.
    if (this.joinedAsGuest && !coopManager.isGuest()) {
      this.handleHostDisconnected(coopManager.disconnectNotice ?? '호스트와의 연결이 끊어졌습니다.');
      return;
    }
    registerStageAssets(this, this.classId);
    const def = this.stageDef;
    this.partyWaitUntil = coopManager.isHost() ? performance.now() + 30000 : 0;
    this.partyWaitLabel = undefined;

    // Reset state
    this.enemies = [];
    this.dyingEnemies = [];
    this.boss = null;
    this.secondBoss = null;
    this.gargoyleAmbush = undefined;
    this.gargoyleEntrance = undefined;
    this.twinMeters = undefined;
    this.bossHudShown = false;
    this.bossHudFadeOut = false;
    this.projectiles = [];
    this.firePools = [];
    this.pickpocketTracker = new PickpocketTracker();
    this.reviveTracker.reset();
    this.sunBell.reset();
    this.reviveGfx?.destroy();
    this.reviveGfx = this.add.graphics().setDepth(320);
    this.sanctuaryZones = [];
    this.props = [];
    this.pickups = [];
    this.hazards = [];
    this.gimmicks = [];
    this.dynamicEvents?.destroy();
    this.dynamicEvents = null;
    this.stillCutActive = false;
    this.shadowThiefSpawnedThisStage = false;
    this.strikeTasks = [];
    this.torchSprites = [];
    this.secretDoors = [];
    this.partyMembers = [];
    this.partyHudCards = [];
    this.pendingNetEvents = [];
    this.netIdMap = new WeakMap<object, number>();
    this.nextNetId = 1;
    this.snapshotSendAccumMs = 0;
    this.snapshotTick = 0;
    this.guestInputSendAccumMs = 0;
    this.guestInputSeq = 0;
    this.pendingGuestInput = null;
    this.latestGuestSnapshot = null;
    this.stageElapsedSec = 0;
    this.secretDoorCooldownMs = 0;
    this.secretRoomEntering = false;
    this.waveDirector = undefined;
    this.spawnWarnings = this.add.graphics().setDepth(307);
    this.route = undefined;
    this.secrets = undefined;
    this.landmarks = undefined;
    this.sporeClouds.clear();
    this.encounter = undefined;
    this.routeDevices = [];
    this.routeFx = undefined;
    this.exits = [];
    this.passageArt = undefined;
    this.scenery = undefined;
    this.lift = undefined;
    this.gateHold = undefined;
    this.currentWaveIdx = 0;
    this.waveActive = false;
    this.pendingSpawns = 0;
    this.arenaMinX = 0;
    this.arenaMaxX = this.isSecretRoomScene ? this.scale.width : def.worldWidth;
    this.hitstopMs = 0;
    this.merit = new WaveMerit();
    this.bufferedPresses = null;
    this.bossDefeatSlowmoMs = 0;

    // Apply carryover state when continuing from Stage 1 -> Shop -> Stage 2 or Secret Room
    const carry = this.incomingCarryover;
    this.score = carry ? carry.score : 0;
    this.gold = carry ? carry.gold : 0;
    this.displayedGold = this.gold;
    this.inFlightGoldTotal = 0;
    this.activeFlyingGoldCount = 0;
    this.goldPunchTween = null;
    this.goldFlashTimerMs = 0;
    this.kills = carry ? carry.kills : 0;
    this.comboCount = 0;
    this.maxCombo = carry ? carry.maxCombo : 0;
    this.comboDecayMs = 0;
    this.carriedElapsedSeconds = carry ? carry.elapsedSeconds : 0;
    this.hpUpgradesPurchased = carry?.hpUpgradesPurchased ?? 0;
    this.ownedWeapons = carry?.ownedWeapons?.length
      ? Array.from(new Set<WeaponId>(['iron_default', ...carry.ownedWeapons]))
      : ['iron_default'];
    this.equippedWeaponId =
      carry?.equippedWeaponId && this.ownedWeapons.includes(carry.equippedWeaponId)
        ? carry.equippedWeaponId
        : 'iron_default';
    this.stageStartTime = this.game.loop.time;
    this.continueActive = false;
    this.continueCountdownMs = 0;
    this.continueLastSec = -1;
    this.continueSelected = 0;
    this.continueOverlay?.destroy();
    this.continueOverlay = undefined;
    this.continueBtnTexts = [];
    this.continueBtnRects = [];
    this.stageEnded = false;
    this.bossDefeated = false;
    this.resultTransitionStarted = false;
    this.confirmGrowth = undefined;
    this.pendingResultVictory = null;
    this.resultTransitionTimerMs = 0;
    this.stageClearBaseScore = 0;
    this.stageClearBonus = 0;
    this.stageHpBonus = 0;
    this.stageBossGoldBonus = 0;
    this.helpOpen = false;
    this.evadeTextCooldownMs = 0;
    this.lowHpTextCooldownMs = 0;
    this.crimsonTarget = def.baseEdgeIntensity;

    const { width, height } = this.scale;
    const classDef = CLASS_MAP[this.classId];

    // Camera & WebGL2 PostFX setup with stage-specific lighting colors
    this.cameras.main.setBounds(0, 0, this.isSecretRoomScene ? width : def.worldWidth, height);
    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      this.cameras.main.setPostPipeline(ARCADE_PIPELINE_KEY);
      const fx = getArcadePostFX(this.cameras.main);
      if (fx) {
        fx.crtEnabled = Boolean(this.registry.get('crtEnabled'));
        fx.crimsonIntensity = this.crimsonTarget;
        fx.setThemeColors(def.lightColorRgb, def.vignetteColorRgb);
      }
    }

    this.fate = new FateCutIn(this);
    this.inputMgr = new InputManager(this);

    // ==================== ENVIRONMENT & ENTITIES ====================
    this.buildEnvironment();
    this.buildStageEntities();

    const startX = this.isSecretRoomScene || coopManager.isCoop() ? 175 : 140;
    let localMemberRef: PartyMemberState | undefined;
    this.player = new Player(
      this,
      classDef,
      startX,
      410,
      this.createPlayerCallbacks(() => localMemberRef)
    );

    this.player.equipCharms(carry?.charms);
    this.player.setHeroProgress(carry?.heroLevel, carry?.heroXp, carry?.cursedSwings);
    this.player.dragonSlain = Boolean(carry?.dragonSlain);
    this.player.eclipse.restore(carry?.eclipsePoints);
    this.player.restoreSpecialCharge(carry?.specialRatio);
    this.player.restoreSpellCooldowns(carry?.spellCooldownsMs);
    this.player.equipWeapon(this.equippedWeaponId);
    carry?.unlockedSkills?.forEach((sk) => this.player.unlockSkill(sk));

    // Restore carried maxHp & current Hp
    if (carry) this.restoreVitals(this.player, carry);

    const slots = createInitialRingSlots(classDef, this.player.bonuses.potionRatio);
    if (carry) {
      for (const saved of carry.ringSlots) {
        const slot = slots.find((s) => s.id === saved.id);
        if (slot) {
          slot.count = Phaser.Math.Clamp(saved.count, 0, slot.maxCount);
        }
      }
    }
    this.ringMenu = new RingMenuUI(this, slots, this.ownedWeapons, this.equippedWeaponId, this.classId);

    const localSlot = coopManager.isCoop() ? coopManager.mySlot : 0;
    const localName = coopManager.isCoop() ? coopManager.getMyMember()?.name ?? `P${localSlot + 1}` : 'P1';
    localMemberRef = {
      slot: localSlot,
      name: localName,
      classId: this.classId,
      player: this.player,
      startXp: this.player.heroXp,
      score: this.score,
      gold: this.gold,
      kills: this.kills,
      comboCount: 0,
      maxCombo: this.maxCombo,
      comboDecayMs: 0,
      hpUpgradesPurchased: this.hpUpgradesPurchased,
      ownedWeapons: [...this.ownedWeapons],
      equippedWeaponId: this.equippedWeaponId,
      ringItems: slots.map((s) => ({ id: s.id as RingItemId, count: s.count, maxCount: s.maxCount })),
      ringOpen: false,
      remoteInput: createEmptyInputSnapshot(0),
    };

    if (coopManager.isHost()) {
      localMemberRef.tagText = this.createPlayerOverheadTag(0, true, classDef.accentHex);
      this.partyMembers.push(localMemberRef);

      const members = coopManager.getMembers().filter((m) => m.slot !== coopManager.mySlot);
      members.forEach((m, idx) => {
        const mCarry = coopManager.partyCarryovers[m.slot];
        const mCls = CLASS_MAP[m.classId] ?? CLASS_MAP.mercenary;
        // Leave a separate lane for each silhouette and the nameplate above it.
        const spawnX = startX + (idx === 0 ? -76 : 76 * idx);
        const spawnY = [375, 365, 425][idx];
        const mOwned: WeaponId[] = mCarry?.ownedWeapons?.length
          ? Array.from(new Set<WeaponId>(['iron_default', ...mCarry.ownedWeapons]))
          : ['iron_default'];
        const mEquipped: WeaponId =
          mCarry?.equippedWeaponId && mOwned.includes(mCarry.equippedWeaponId)
            ? mCarry.equippedWeaponId
            : 'iron_default';
        const mSlots = createInitialRingSlots(mCls);
        if (mCarry) {
          for (const sv of mCarry.ringSlots) {
            const sl = mSlots.find((it) => it.id === sv.id);
            if (sl) sl.count = Phaser.Math.Clamp(sv.count, 0, sl.maxCount);
          }
        }
        let remoteRef: PartyMemberState | undefined;
        const p = new Player(this, mCls, spawnX, spawnY, this.createPlayerCallbacks(() => remoteRef));
        p.equipCharms(mCarry?.charms);
        p.setHeroProgress(mCarry?.heroLevel, mCarry?.heroXp, mCarry?.cursedSwings);
        p.dragonSlain = Boolean(mCarry?.dragonSlain || this.dragonSlain);
        p.eclipse.restore(mCarry?.eclipsePoints);
        p.restoreSpecialCharge(mCarry?.specialRatio);
        p.restoreSpellCooldowns(mCarry?.spellCooldownsMs);
        p.equipWeapon(mEquipped);
        mCarry?.unlockedSkills?.forEach((sk) => p.unlockSkill(sk));
        if (mCarry) this.restoreVitals(p, mCarry);
        remoteRef = {
          slot: m.slot,
          name: m.name,
          classId: m.classId,
          player: p,
          startXp: p.heroXp,
          tagText: this.createPlayerOverheadTag(m.slot, false, mCls.accentHex),
          score: mCarry?.score ?? 0,
          gold: mCarry?.gold ?? 0,
          kills: mCarry?.kills ?? 0,
          comboCount: 0,
          maxCombo: mCarry?.maxCombo ?? 0,
          comboDecayMs: 0,
          hpUpgradesPurchased: mCarry?.hpUpgradesPurchased ?? 0,
          ownedWeapons: mOwned,
          equippedWeaponId: mEquipped,
          ringItems: mSlots.map((s) => ({ id: s.id as RingItemId, count: s.count, maxCount: s.maxCount })),
          ringOpen: false,
          remoteInput: createEmptyInputSnapshot(0),
        };
        this.partyMembers.push(remoteRef);
      });
    } else {
      this.partyMembers.push(localMemberRef);
    }

    if (coopManager.isGuest()) {
      // Guest renders all heroes from authoritative Host snapshots via GuestWorldRenderer
      this.player.sprite.setVisible(false);
      this.player.shadow.setVisible(false);
      this.guestRenderer = new GuestWorldRenderer(this, {
        onEclipse: event => this.showEclipseMove(event),
        onVoice: event => this.playHeroLine(event.slot, event.classId, event.cue),
        onFloatingText: (x, y, txt, col, sz) => this.spawnFloatingTextLocal(x, y, txt, col, sz),
        onHitSparks: (x, y, col, cnt) => this.spawnHitSparksLocal(x, y, col, cnt),
        onRingBurst: (x, y, r, col, dur) => this.drawRingBurstVfxLocal(x, y, r, col, dur),
        onPillar: (x, gy, w, inner, outer, dur, style) => pillar(this, x, gy, w, inner, outer, dur, style),
        onShockwave: (x, gy, rx, ry, col, dur) => this.drawGroundShockwaveEllipseVfxLocal(x, gy, rx, ry, col, dur),
        onSlashVfx: (x, gy, z, facing, wid, style, cid) =>
          this.spawnWeaponSlashVfxLocal(x, gy, z, facing, wid, style, cid),
        onEnemySlashVfx: (x, gy, z, facing, style, color, scale) =>
          this.spawnEnemySlashVfxLocal(x, gy, z, facing, style, color, scale),
        onAward: result => this.showWaveMedal(result),
        onBanner: (txt, col, dur) => this.showBannerLocal(txt, col, dur),
        onGoldFly: (x, y, amount, slot) =>
          this.spawnFlyingGoldToHud(x, y, amount, slot === -1 || slot === coopManager.mySlot),
      });
    }

    this.specialAlternates.clear();
    this.voiceBubbles.clear();
    const heroes = coopManager.isCoop() ? coopManager.getMembers() : this.partyMembers;
    if (!this.isSecretRoomScene && this.scene.key !== 'ArenaScene' && (def.id === 'stage1' || def.id === 'stage2a')) {
      this.secrets = new CathedralSecrets(def.id, heroes.map(hero => hero.classId));
      this.landmarks = new SecretLandmarks(this, this.secrets);
    }
    for (const hero of heroes) soundEngine.preloadVoices(hero.classId);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => soundEngine.stopVoice());

    this.setupCoopNetworking();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanupCoopNetworking());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanupCoopNetworking());

    // ==================== ARCADE HUD ====================
    this.heroAuras = new HeroAuras(this);
    this.buildHud();
    this.onStageIntro();
    if (!this.isSecretRoomScene && this.scene.key !== 'ArenaScene') {
      streamLaterEncounters(this, def);
      preloadLevelArt(heroes);
    }
  }

  protected createPlayerOverheadTag(slot: number, isMe: boolean, accentHex: string): Phaser.GameObjects.Text {
    const base = slot === 0 ? 'P1 ★' : `P${slot + 1}`;
    return this.add
      .text(0, 0, isMe ? `${base} (나)` : base, {
        fontSize: '10.5px',
        fontStyle: 'bold',
        color: isMe ? '#ffe66d' : accentHex,
        stroke: '#12060e',
        strokeThickness: 3,
        backgroundColor: 'rgba(14, 7, 18, 0.65)',
        padding: { x: 4, y: 1 },
      })
      .setOrigin(0.5)
      .setDepth(3500);
  }

  protected createPlayerCallbacks(getMember: () => PartyMemberState | undefined): PlayerCallbacks {
    return {
      onFate: (player, awakened) => {
        const event: FateEvent = {
          kind: 'fate', classId: player.classDef.id, awakened,
          slot: coopManager.isSolo() ? -1 : getMember()?.slot ?? 0,
        };
        if (coopManager.isHost()) coopManager.broadcastFromHost(event);
        this.fate.show(event);
      },
      onMeleeHitbox: (evt) => this.handlePlayerMeleeHitbox(evt, getMember()),
      onFireSilverBolt: (x, gy, z, facing, dmg, vy = 0, vz = 0) => {
        const m = getMember();
        const actorP = m?.player ?? this.player;
        const bonus = actorP.classDef.undeadBonus + actorP.getEquippedWeapon().undeadBonusAdd;
        this.spawnPlayerProjectile('silver_bolt', x, gy, z, facing * 540, vz, dmg, true, vy, bonus, actorP);
      },
      onFireHolyOrb: (x, gy, z, facing, dmg) => {
        const m = getMember();
        const actorP = m?.player ?? this.player;
        const bonus = actorP.classDef.undeadBonus + actorP.getEquippedWeapon().undeadBonusAdd;
        soundEngine.playMagic();
        this.queueNetEvent({ t: 'sfx', name: 'magic' });
        this.spawnPlayerProjectile('holy_orb', x, gy, z, facing * 410, 0, dmg, true, 0, bonus, actorP);
      },
      onEclipse: (p, action, fromX, blocked) => {
        if (blocked) {
          if (blocked === 'cooldown') return;
          const hint = blocked === 'wall' ? '반대 방향으로 돌파' : blocked === 'active' ? '이미 해방 중'
            : action === 'release' ? '일식 3칸 필요' : '일식 1칸 필요';
          this.spawnFloatingText(p.x, p.groundY - 106, hint, '#e2deff', '14px');
          return;
        }
        const event: EclipseEffect = {
          t: 'eclipse', action, classId: p.classDef.id, flipX: p.getFlipX(), fromX, x: p.x, y: p.groundY,
        };
        this.showEclipseMove(event);
        this.queueNetEvent(event);
        if (action === 'release') {
          this.spawnFloatingText(p.x, p.groundY - 112, '일식 해방  +30%', '#ffe082', '18px');
          this.drawGroundShockwaveEllipseVfx(p.x, p.groundY, 145, 52, 0xff693f, 440);
        }
      },
      onClassSpecial: (p) => this.executeClassSpecial(p),
      onMegaCrash: (p, hpCost) => this.executeMegaCrash(p, hpCost),
      onMegaCrashLowHp: (p) => this.handleMegaCrashLowHp(p),
      onParryCounter: (p, isJustGuard) => this.handleParryCounter(p, isJustGuard),
      onPaladinDiveLand: (p) => this.handlePaladinDiveLand(p),
      onMercenaryWhirlwindTick: (p) => this.handleMercenaryWhirlwindTick(p),
      onWitchHunterAirStep: (p) => this.handleWitchHunterAirStep(p),
      onClericJumpLand: (p) => this.handleClericJumpLand(p),
      onStatusDamage: (p, dmg, status) => {
        this.breakPartyCombo();
        const [label, color, spark] = statusEffects[status];
        const bite = status === 'ghoul' || status === 'carmilla';
        if (bite) soundEngine.playHit();
        this.spawnHitSparks(bite ? p.biteShoulderX : p.x, p.groundY - p.z - (bite ? p.biteShoulderHeight : 40), spark, 5);
        this.spawnFloatingText(p.x, p.groundY - p.z - (bite ? p.getDisplayHeight() + 36 : 82), `-${dmg} ${label}`, color, '15px');
        if (this.checkPartyWipe(p)) this.showBanner(`${label} 피해로 쓰러졌습니다...`, color, 1500);
      },
      onStatusChanged: (p, status) => {
        if (status === 'sleep') {
          this.spawnFloatingText(p.x, p.groundY - 102, '💤 수면! (10초 / 피격·아군 접근 해제)', '#9ec8ff', '15px');
        } else if (status === 'wake_ally') {
          soundEngine.playGoChime();
          this.spawnFloatingText(p.x, p.groundY - 96, '아군이 깨워줌! 기상!', '#8effc4', '16px');
        } else if (status === 'wake_hit' || status === 'wake_timeout') {
          this.spawnFloatingText(p.x, p.groundY - 96, '수면 해제!', '#cce6ff', '15px');
        } else if (status === 'carmilla_venom') {
          soundEngine.playTrapTrigger();
          this.spawnFloatingText(p.x, p.groundY - 110, `맹독 · 이동 둔화! (${Math.ceil(p.webTimerMs / 1000)}초)`, '#aaff70', '16px');
        } else if (status === 'poison') {
          soundEngine.playTrapTrigger();
          this.spawnFloatingText(p.x, p.groundY - 102, `☠ 중독! (${p.poisonTimerMs / 1000}초)`, '#aaff70', '16px');
        }
      },
      onSlideDust: (x, gy, dir) => this.spawnSlideDust(x, gy, dir),
      onBackhopBurst: (x, gy, z, facing) => this.spawnBackhopBurst(x, gy, z, facing),
      onBackhopAfterimage: (x, y, flipX, tex, frame, tint) => this.spawnAfterimage(x, y, flipX, tex, frame, tint),
      onStunStrikeStart: (p) => this.handleStunStrikeStart(p),
      onRisingLauncherStart: (p) => this.handleRisingLauncherStart(p),
      onWeaponSlashVfx: (x, gy, z, facing, weaponId, style) =>
        this.spawnWeaponSlashVfx(x, gy, z, facing, weaponId, style, getMember()?.classId ?? this.classId),
      onKnockdownBounce: (p, isFirstBounce) => this.handlePlayerKnockdownBounce(p, isFirstBounce),
      onUkemi: (p) => {
        this.merit.technique();
        this.drawRingBurstVfx(p.x, p.groundY - 24, 62, 0x7ef2ff, 260);
        this.drawGroundShockwaveEllipseVfx(p.x, p.groundY, 56, 20, 0x7ef2ff, 240);
        this.spawnFloatingText(p.x, p.groundY - 96, '낙법! UKEMI', '#8cf4ff', '16px');
      },
    };
  }

  protected showBossPhase(boss: BossBase, enter: () => void): void {
    const pose = boss.getArtPose();
    const event: BossPhaseEvent = {
      kind: 'boss_phase',
      id: this.getNetId(boss),
      boss: boss instanceof SecretMidBoss ? boss.archetype : this.stageDef.bossType,
      name: boss.displayNameKo,
      azure: pose && 'azure' in pose ? pose.azure : undefined,
      enthralled: pose && 'enthralled' in pose ? pose.enthralled : undefined,
    };
    if (coopManager.isHost()) coopManager.broadcastFromHost(event);
    this.fate.show(event, enter);
  }

  protected getNetId(obj: object): number {
    let id = this.netIdMap.get(obj);
    if (id === undefined) {
      id = this.nextNetId++;
      this.netIdMap.set(obj, id);
    }
    return id;
  }

  protected queueNetEvent(ev: NetVfxEvent): void {
    if (!coopManager.isHost()) return;
    // One sound per volley, even when the fan has no central projectile.
    if (ev.t === 'sfx' && (ev.name === 'magic' || ev.name === 'lightning') &&
      this.pendingNetEvents.some(other => other.t === 'sfx' && other.name === ev.name)) return;
    if (this.pendingNetEvents.length < 48) {
      this.pendingNetEvents.push(ev);
    }
  }

  protected getLocalPartyMember(): PartyMemberState {
    return this.partyMembers.find((m) => m.slot === (coopManager.isCoop() ? coopManager.mySlot : 0)) ?? this.partyMembers[0];
  }

  protected getAlivePartyMembers(): PartyMemberState[] {
    return this.partyMembers.filter((m) => m.player.alive);
  }

  protected getNearestAlivePlayer(x: number, groundY: number): Player {
    let best = this.player;
    let bestD = Infinity;
    for (const { player: p } of this.partyMembers) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - x, p.groundY - groundY);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  protected getPartyMemberByPlayer(p: Player): PartyMemberState | undefined {
    return this.partyMembers.find((m) => m.player === p);
  }

  protected setupCoopNetworking(): void {
    for (const u of this.coopUnsubs) u();
    this.coopUnsubs = [];
    if (!coopManager.isCoop()) return;

    if (coopManager.isHost()) {
      this.coopUnsubs.push(
        coopManager.on('from_guest', ({ fromSlot, payload }) => {
          if (!this.scene.isActive()) return;
          const member = this.partyMembers.find((m) => m.slot === fromSlot);
          if (!member) return;
          if (payload.kind === 'input') {
            this.applyRemoteInputPacket(member, payload);
          } else if (payload.kind === 'action') {
            this.applyRemoteActionPacket(member, payload);
          }
        }),
        coopManager.on('member_left', ({ slot }) => {
          if (!this.scene.isActive() && !this.fate.playing) return;
          this.handleGuestDisconnected(slot);
        })
      );
    } else if (coopManager.isGuest()) {
      this.coopUnsubs.push(
        coopManager.on('from_host', ({ payload }) => {
          if (!this.scene.isActive() && !this.fate.playing) return;
          this.handleHostPayload(payload);
        }),
        coopManager.on('host_left', ({ reason }) => {
          if (!this.scene.isActive() && !this.fate.playing) return;
          this.handleHostDisconnected(reason);
        })
      );
    }
  }

  protected cleanupCoopNetworking(): void {
    for (const u of this.coopUnsubs) u();
    this.coopUnsubs = [];
    if (this.guestRenderer) {
      this.guestRenderer.destroy();
      this.guestRenderer = null;
    }
    for (const m of this.partyMembers) {
      m.tagText?.destroy();
      m.tagText = undefined;
    }
  }

  protected applyRemoteInputPacket(member: PartyMemberState, pkt: GuestInputPacket): void {
    const inp = member.remoteInput;
    inp.nowMs = this.game.loop.time;
    inp.moveX = pkt.moveX;
    inp.moveY = pkt.moveY;
    inp.attackHeld = pkt.attackHeld;
    inp.guardHeld = pkt.guardHeld;
    member.ringOpen = pkt.ringOpen;
    // OR edge-triggered presses so no input is lost between network ticks
    inp.upJustPressed = inp.upJustPressed || pkt.upJustPressed;
    mergeCombatPresses(inp, pkt);
    inp.ringNextPressed = inp.ringNextPressed || pkt.ringNextPressed;
  }

  protected clearRemoteInputEdges(member: PartyMemberState): void {
    const inp = member.remoteInput;
    inp.upJustPressed = false;
    inp.attackPressed = false;
    inp.jumpPressed = false;
    inp.guardPressed = false;
    inp.specialPressed = false;
    inp.eclipseAction = null;
    inp.specialCommandDir = 0;
    inp.stunStrikeDir = 0;
    inp.risingLauncherPressed = false;
    inp.megaCrashPressed = false;
    inp.dashTriggerDir = 0;
    inp.slideTriggerDir = 0;
    inp.slideShortcutPressed = false;
    inp.ringNextPressed = false;
  }

  protected applyRemoteActionPacket(member: PartyMemberState, pkt: GuestActionPacket): void {
    if (this.stageEnded || !member.player.alive) return;
    if (pkt.action === 'cast_spell' && pkt.spellSlot) {
      this.castSpell(member, pkt.spellSlot);
    } else if (pkt.action === 'use_item' && pkt.itemId) {
      if (!this.canUseConsumableItem(member.player, pkt.itemId)) return;
      const slot = member.ringItems.find((s) => s.id === pkt.itemId);
      if (slot && slot.count > 0) {
        slot.count--;
        this.executeRingItem(pkt.itemId, member);
      }
    } else if (pkt.action === 'equip_weapon' && pkt.weaponId) {
      if (member.ownedWeapons.includes(pkt.weaponId)) {
        this.equipWeapon(pkt.weaponId, true, member);
      }
    } else if (pkt.action === 'cycle_weapon') {
      if (member.ownedWeapons.length > 1) {
        const curIdx = member.ownedWeapons.indexOf(member.equippedWeaponId);
        const nextW = member.ownedWeapons[(curIdx + 1) % member.ownedWeapons.length];
        this.equipWeapon(nextW, true, member);
      }
    }
  }

  protected handleGuestDisconnected(slot: number): void {
    const idx = this.partyMembers.findIndex((m) => m.slot === slot);
    if (idx < 0) return;
    const [removed] = this.partyMembers.splice(idx, 1);
    removed.tagText?.destroy();
    removed.player.destroy();
    this.showBanner(`P${slot + 1} (${removed.name}) 님이 퇴장했습니다. 남은 인원으로 계속 진행합니다.`, '#ffb870', 2400);
    if (this.getAlivePartyMembers().length === 0 && !this.stageEnded) {
      this.finishStage(false);
    }
  }

  protected handleHostDisconnected(reason: string): void {
    coopManager.disconnectNotice = reason;
    // If we are inside SecretRoomScene, stop paused parent scene cleanly too
    for (const s of this.scene.manager.getScenes(false)) {
      if (s !== this && this.scene.isPaused(s.scene.key)) {
        this.scene.stop(s.scene.key);
      }
    }
    this.scene.start('TitleScene');
  }

  protected handleHostPayload(payload: HostToGuestPayload): void {
    if (payload.kind === 'fate' || payload.kind === 'boss_phase') {
      this.fate.show(payload);
    } else if (payload.kind === 'snapshot') {
      if (payload.isSecretRoom !== this.isSecretRoomScene) return;
      this.latestGuestSnapshot = payload;
      this.applyGuestSnapshot(payload);
    } else if (payload.kind === 'enter_secret_room') {
      if (this.isSecretRoomScene || this.secretRoomEntering) return;
      this.secretRoomEntering = true;
      coopManager.partyCarryovers = payload.partyCarryovers;
      if (this.ringMenu.isOpen()) this.ringMenu.closeMenu();
      this.scene.setVisible(false);
      this.scene.pause(this.scene.key);
      this.scene.launch('SecretRoomScene', {
        parentSceneKey: this.scene.key,
        stageId: payload.stageId,
        doorDef: payload.doorDef,
        carryover: payload.partyCarryovers[coopManager.mySlot] ?? this.incomingCarryover,
      });
    } else if (payload.kind === 'return_secret_room') {
      if (!this.isSecretRoomScene) return;
      coopManager.partyCarryovers = payload.partyCarryovers;
      const myCarry = payload.partyCarryovers[coopManager.mySlot];
      const parentKey = (this as unknown as { parentSceneKey?: string }).parentSceneKey ?? 'Stage1Scene';
      const parent = this.scene.get(parentKey) as BaseStageScene | null;
      this.scene.stop('SecretRoomScene');
      if (parent && myCarry) {
        parent.returnFromSecretRoom(myCarry, payload.clearedDoorId);
      }
    } else if (payload.kind === 'growth_confirm') {
      this.confirmGrowth?.();
    } else if (payload.kind === 'stage_result') {
      if (this.resultTransitionStarted) return;
      this.resultTransitionStarted = true;
      coopManager.partyCarryovers = payload.partyCarryovers;
      const myCarry = payload.partyCarryovers[coopManager.mySlot];
      const mergedResult: StageResultData = {
        ...payload.result,
        classId: this.classId,
        heroLevel: myCarry?.heroLevel ?? this.player.heroLevel,
        gold: myCarry?.gold ?? this.gold,
        carryover: myCarry ?? payload.result.carryover,
      };
      if (this.isSecretRoomScene) {
        const parentKey = (this as unknown as { parentSceneKey?: string }).parentSceneKey;
        if (parentKey && this.scene.isPaused(parentKey)) {
          this.scene.stop(parentKey);
        }
      }
      this.showStageResult(mergedResult, payload.isEnding, payload.growth);
    } else if (payload.kind === 'open_shop') {
      coopManager.partyCarryovers = payload.partyCarryovers;
      this.scene.start('StageTransitionScene', {
        carryover: payload.partyCarryovers[coopManager.mySlot],
        nextDestination: payload.nextDestination,
        fromStageId: payload.fromStageId,
      });
    } else if (payload.kind === 'launch_stage') {
      coopManager.partyCarryovers = payload.partyCarryovers;
      const def = STAGE_DEFS[payload.stageId] ?? STAGE_DEFS.stage1;
      this.scene.start(def.sceneKey, {
        stageId: def.id,
        classId: this.classId,
        carryover: payload.partyCarryovers[coopManager.mySlot],
      });
    } else if (payload.kind === 'launch_dragon_lair') {
      coopManager.partyCarryovers = payload.partyCarryovers;
      this.scene.start('DragonLairScene', {
        stageId: 'stage3',
        classId: this.classId,
        carryover: payload.partyCarryovers[coopManager.mySlot],
      });
    } else if (payload.kind === 'return_title') {
      coopManager.disconnectToSolo(payload.reason);
      this.scene.start('TitleScene');
    }
  }

  protected buildEnvironment(): void {
    const def = this.stageDef;
    const { width, height } = this.scale;
    const horizonY = STAGE1_CONFIG.walkMinY;
    soundEngine.playBgm(def.stageBgm);

    this.externalBgImage = undefined;
    this.externalBgPanRange = 0;
    this.farArches = undefined;
    this.midCathedral = undefined;
    this.floorTile = undefined;

    if (hasExternalBackground(this, def.id)) {
      const extKey = getExternalBackgroundKey(def.id);
      const bgCfg = getBackgroundConfig(def.id);
      const parallaxMargin = Phaser.Math.Clamp(bgCfg?.parallaxFactor ?? 0.08, 0, 0.25);
      const bgHorizonY = bgCfg?.horizonY ?? horizonY;
      const cropTopRatio = Phaser.Math.Clamp(bgCfg?.cropTopRatio ?? 0.03, 0, 0.35);
      const cropBottomRatio = Phaser.Math.Clamp(bgCfg?.cropBottomRatio ?? 0.265, 0, 0.45);
      const texSrc = this.textures.get(extKey).source?.[0];
      const srcW = Math.max(1, texSrc?.width ?? width);
      const srcH = Math.max(1, texSrc?.height ?? height);
      const srcY0 = Math.round(srcH * cropTopRatio);
      const srcCropH = Math.max(1, Math.round(srcH * (1 - cropTopRatio - cropBottomRatio)));
      // Extend wall crop 4px under the floor baseboard so no 1px seam gap ever appears
      const wallTargetH = bgHorizonY + 4;
      const scaleY = wallTargetH / srcCropH;
      const scaleX = Math.max(scaleY, (width * (1 + parallaxMargin)) / srcW);
      const dispW = Math.ceil(srcW * scaleX);

      this.externalBgPanRange = Math.max(0, Math.floor((dispW - width) / 2));
      this.externalBgImage = this.add
        .image(width / 2 + this.externalBgPanRange, -Math.round(srcY0 * scaleY), extKey)
        .setOrigin(0.5, 0)
        .setScale(scaleX, scaleY)
        .setCrop(0, srcY0, srcW, srcCropH)
        .setScrollFactor(0)
        .setDepth(-50);

      // Subtle atmospheric dark veil over the upper wall only so sprites & combat VFX pop clearly
      const overlayAlpha = Phaser.Math.Clamp(bgCfg?.overlayAlpha ?? 0.14, 0, 0.75);
      if (overlayAlpha > 0) {
        this.add
          .rectangle(width / 2, bgHorizonY / 2, width, bgHorizonY, 0x09040e, overlayAlpha)
          .setScrollFactor(0)
          .setDepth(-28);
      }

      // Dedicated opaque perspective walkable floor covering walkMinY..height (eliminates double-floor floating!)
      const floorAlpha = bgCfg?.floorOverlayAlpha !== undefined ? Phaser.Math.Clamp(bgCfg.floorOverlayAlpha, 0.85, 1) : 1;
      this.floorTile = this.add
        .tileSprite(width / 2, bgHorizonY, width, height - bgHorizonY, def.floorKey)
        .setOrigin(0.5, 0)
        .setScrollFactor(0)
        .setDepth(-20)
        .setAlpha(floorAlpha);

      // Wall-to-floor architectural baseboard trim & ambient occlusion shadow gradient along walkMinY
      const seamGfx = this.add.graphics().setScrollFactor(0).setDepth(-18);
      // Soft upward shadow blending the painted background wall base into the baseboard
      for (let i = 0; i < 6; i++) {
        const t = i / 6;
        seamGfx.fillStyle(0x07040a, 0.44 * (1 - t));
        seamGfx.fillRect(0, bgHorizonY - 2 - i * 3, width, 3);
      }
      // Subtle top bevel highlight along baseboard lip
      const trimAccent =
        def.atmosphere === 'catacombs'
          ? 0x5c8296
          : def.atmosphere === 'spire'
            ? 0x62a8d4
            : def.atmosphere === 'foundry'
              ? 0x996548
              : def.atmosphere === 'eclipse'
                ? 0x7c4868
                : 0x7a685c;
      seamGfx.fillStyle(trimAccent, 0.45);
      seamGfx.fillRect(0, bgHorizonY, width, 2);
      // Soft cast wall shadow falling onto the top strip of the walkable stone floor
      for (let i = 0; i < 7; i++) {
        const t = i / 7;
        seamGfx.fillStyle(0x06030a, 0.36 * (1 - t));
        seamGfx.fillRect(0, bgHorizonY + 4 + i * 3, width, 3);
      }
    } else {
      this.add.image(width / 2, 165, def.skyKey).setScrollFactor(0).setDepth(-50);

      this.farArches = this.add
        .tileSprite(width / 2, 165, width, 340, def.farKey)
        .setScrollFactor(0)
        .setDepth(-40)
        .setAlpha(0.85);

      this.midCathedral = this.add
        .tileSprite(width / 2, 175, width, 340, def.midKey)
        .setScrollFactor(0)
        .setDepth(-30);

      this.floorTile = this.add
        .tileSprite(width / 2, horizonY, width, height - horizonY, def.floorKey)
        .setOrigin(0.5, 0)
        .setScrollFactor(0)
        .setDepth(-20);
    }

    const usingExternalBg = hasExternalBackground(this, def.id);
    def.torches.forEach((t) => {
      const sp = this.add.sprite(t.x, t.y, def.torchTextureKey).play(def.torchAnimKey).setDepth(5);
      // External high-res stage paintings already include lit torches/braziers; keep sprites invisible as WebGL light anchors
      if (usingExternalBg) {
        sp.setVisible(false);
      }
      this.torchSprites.push(sp);
    });

    mountStageScenery(this, def, this.floorTile, this.externalBgImage);
    this.buildAtmosphereParticles(width, height, def.atmosphere);
  }

  protected updateParallaxBackgrounds(scrollX: number): void {
    if (this.externalBgImage) {
      const maxScrollX = Math.max(1, this.stageDef.worldWidth - this.scale.width);
      const progress = Phaser.Math.Clamp(scrollX / maxScrollX, 0, 1);
      this.externalBgImage.setX(this.scale.width / 2 + this.externalBgPanRange - progress * this.externalBgPanRange * 2);
    }
    if (this.farArches) this.farArches.tilePositionX = scrollX * 0.22;
    if (this.midCathedral) this.midCathedral.tilePositionX = scrollX * 0.55;
    if (this.floorTile) this.floorTile.tilePositionX = scrollX;
    this.scenery?.update(scrollX, this.stageDef.worldWidth, this.lift?.cue ?? this.latestGuestSnapshot?.lift);
  }

  protected buildStageEntities(): void {
    const def = this.stageDef;
    def.props.forEach((p) => {
      this.props.push(new DestructibleProp(this, p.type, p.x, p.groundY, p.guaranteedDrop, p.trap));
    });

    def.hazards.forEach((h) => {
      this.hazards.push(new StageHazard(this, h));
    });

    (def.gimmicks ?? []).forEach((g, idx) => {
      const randomBrazier = def.stageMechanic === 'catacombs_darkness' && g.type === 'soul_brazier';
      if (randomBrazier && coopManager.isGuest()) return; // Wait for the host's first snapshot.
      this.gimmicks[idx] = new StageGimmickObject(this, randomBrazier ? placeCryptBrazier(def, g) : g);
    });

    this.dynamicEvents = new StageDynamicEventController(this, def.stageMechanic ?? 'none');

    def.secretDoors.forEach((doorDef) => {
      this.spawnSecretDoor(doorDef);
    });
  }

  protected onStageIntro(): void {
    const def = this.stageDef;
    this.showBanner(`${def.stageCode} — ${def.titleKo} (${def.titleEn})`, def.bannerColor, 2600);
    this.showGoBanner(true);
  }

  private strikeLandmark(hero: Player, hit: Pick<PlayerHitboxEvent, 'x' | 'groundY' | 'rangeX' | 'rangeY'>): boolean {
    const site = this.secrets?.hit(hero.classDef.id, hero.eclipse.activeMs > 0, hit, this.arenaMinX, this.arenaMaxX);
    if (!site) return false;
    this.landmarks?.refresh();
    if (site.kind === 'keeper') {
      this.drawRingBurstVfx(site.x, site.y - 42, 98, 0xffd06a, 480);
      this.showBanner('종지기 구출  ◆  “일식을 해방하면 빈 종도 그림자는 울린다.”', '#ffe69a', 4300);
      soundEngine.playGoChime();
      this.queueNetEvent({ t: 'sfx', name: 'go_chime' });
    } else {
      if (site.kind === 'wall') this.emitBossImpactVfx({ t: 'boss_fx', kind: 'stone_shatter', x: site.x, y: site.y });
      if (site.kind === 'spirit') this.drawPillarVfx(site.x, site.y, 72, 0xffffff, 0x9efff8, 650);
      this.revealCache();
    }
    return true;
  }

  private revealCache(): void {
    const cache = this.secrets?.state.caches.at(-1);
    if (!cache) return;
    const door = cacheDoor(cache);
    this.spawnSecretDoor(door);
    this.drawRingBurstVfx(cache.x, cache.kind === 'floor' ? hatchY : 293, 92, 0xffdf7c, 510);
    soundEngine.playGoChime();
    this.queueNetEvent({ t: 'sfx', name: 'go_chime' });
    const prompt = this.waveActive ? '전투 후 ↑ / E로 입장' : '↑ / E로 입장';
    this.showBanner(`숨은 통로 발견  ◆  ${door.labelKo}  ·  ${prompt}`, '#ffe8a7', 2850);
  }

  private syncSecrets(next: SecretState): void {
    const state = this.secrets?.state;
    if (!state || (state.rescued === next.rescued && state.sealBroken === next.sealBroken &&
        state.caches.length === next.caches.length)) return;
    // New rooms are append-only and host-authoritative. Create them before
    // applying this tick's door prompts and seals, including after a missed snapshot.
    for (const cache of next.caches.slice(state.caches.length)) this.spawnSecretDoor(cacheDoor(cache));
    Object.assign(state, next);
    this.landmarks?.refresh();
  }

  protected spawnSecretDoor(doorDef: SecretDoorPlacement): void {
    const bgCfg = getBackgroundConfig(this.stageDef.id);
    // Align bottom stone plinth flush onto the walkMinY (318) baseboard molding lip
    const doorY = (bgCfg?.horizonY ?? STAGE1_CONFIG.walkMinY) + 2;
    const art = doorDef.id === 'cache_floor' ? mountHatch(this, doorDef.x) : mountSecretDoor(this, doorDef.x, doorY);
    this.torchSprites.push(this.add.sprite(doorDef.x, doorY - 78, this.stageDef.torchTextureKey).setVisible(false));

    const promptContainer = doorPrompt(this, doorDef.x, art.top - 16, `↑ / E   ${doorDef.labelKo} 입장`, '#ffe4a0');
    const clearedBadge = doorPrompt(this, doorDef.x, art.top - 16, doorDef.hiddenCache ? '탐색 완료' : '격파 완료', '#a0f3bd');

    this.secretDoors.push({
      def: doorDef,
      art,
      promptContainer,
      clearedBadge,
      cleared: false,
    });
  }

  private buildAtmosphereParticles(
    width: number,
    height: number,
    mode: StageDefinition['atmosphere']
  ): void {
    if (mode === 'cathedral') {
      this.add
        .particles(0, 0, 'fx_rain', {
          x: { min: 0, max: width + 120 },
          y: -20,
          speedX: -120,
          speedY: { min: 440, max: 580 },
          alpha: { start: 0.32, end: 0.05 },
          lifespan: 1050,
          frequency: 28,
        })
        .setScrollFactor(0)
        .setDepth(4200);

      this.add
        .particles(0, 0, 'fx_ash', {
          x: { min: 0, max: width },
          y: { min: 40, max: height },
          speedX: { min: -35, max: -12 },
          speedY: { min: -10, max: 18 },
          alpha: { start: 0.55, end: 0 },
          scale: { start: 1.0, end: 0.3 },
          lifespan: 3800,
          frequency: 120,
          tint: [0xff6a5c, 0xf2c59f, 0xd4354e],
        })
        .setScrollFactor(0)
        .setDepth(4201);
    } else if (mode === 'spire') {
      // Driving diagonal storm rain + electric violet-cyan sparks across Tempest Spire Bridge!
      this.add
        .particles(0, 0, 'fx_rain', {
          x: { min: 0, max: width + 220 },
          y: -20,
          speedX: -260,
          speedY: { min: 520, max: 680 },
          alpha: { start: 0.45, end: 0.08 },
          lifespan: 900,
          frequency: 18,
          tint: [0x9cf4ff, 0xd8f8ff, 0xa89eff],
        })
        .setScrollFactor(0)
        .setDepth(4200);

      this.add
        .particles(0, 0, 'fx_soul_mote', {
          x: { min: 0, max: width },
          y: { min: 40, max: height },
          speedX: { min: -95, max: -35 },
          speedY: { min: -24, max: 24 },
          alpha: { start: 0.72, end: 0 },
          scale: { start: 1.0, end: 0.2 },
          lifespan: 1900,
          frequency: 95,
          tint: [0x7ef4ff, 0xb88cff, 0xffffff],
        })
        .setScrollFactor(0)
        .setDepth(4201);
    } else if (mode === 'catacombs') {
      // Drifting cyan soul motes rising gently from the ossuary floor
      this.add
        .particles(0, 0, 'fx_soul_mote', {
          x: { min: 0, max: width },
          y: { min: 140, max: height },
          speedX: { min: -14, max: 14 },
          speedY: { min: -36, max: -14 },
          alpha: { start: 0.65, end: 0 },
          scale: { start: 1.15, end: 0.25 },
          lifespan: 3600,
          frequency: 110,
          tint: [0x5ef2ff, 0x8a7dff, 0xc8ffff],
        })
        .setScrollFactor(0)
        .setDepth(4200);

      this.add
        .particles(0, 0, 'fx_ash', {
          x: { min: 0, max: width },
          y: { min: 20, max: height },
          speedX: { min: -16, max: 8 },
          speedY: { min: 6, max: 22 },
          alpha: { start: 0.32, end: 0 },
          scale: { start: 0.9, end: 0.3 },
          lifespan: 4200,
          frequency: 150,
          tint: [0x7eb8cc, 0x5c6ea6],
        })
        .setScrollFactor(0)
        .setDepth(4201);
    } else if (mode === 'foundry') {
      // Blood Foundry: rising furnace sparks/embers & drifting volcanic soot
      this.add
        .particles(0, 0, 'fx_ember', {
          x: { min: 0, max: width },
          y: { min: 200, max: height + 20 },
          speedX: { min: -28, max: 28 },
          speedY: { min: -135, max: -55 },
          alpha: { start: 0.9, end: 0 },
          scale: { start: 1.35, end: 0.25 },
          lifespan: 2800,
          frequency: 65,
          tint: [0xff6a1a, 0xffc842, 0xff3b18, 0xfff0a0],
        })
        .setScrollFactor(0)
        .setDepth(4200);

      this.add
        .particles(0, 0, 'fx_ash', {
          x: { min: 0, max: width },
          y: { min: 40, max: height },
          speedX: { min: -26, max: 14 },
          speedY: { min: -35, max: -10 },
          alpha: { start: 0.45, end: 0 },
          scale: { start: 1.0, end: 0.3 },
          lifespan: 3600,
          frequency: 115,
          tint: [0x6e4742, 0xff9248, 0x452b29],
        })
        .setScrollFactor(0)
        .setDepth(4201);
    } else if (mode === 'eclipse') {
      // Stage 4 Throne of the Eclipse: upward-rising crimson eclipse embers & abyssal violet motes
      this.add
        .particles(0, 0, 'fx_ember', {
          x: { min: 0, max: width },
          y: { min: 180, max: height + 20 },
          speedX: { min: -22, max: 22 },
          speedY: { min: -125, max: -48 },
          alpha: { start: 0.92, end: 0 },
          scale: { start: 1.4, end: 0.25 },
          lifespan: 3000,
          frequency: 58,
          tint: [0xff2454, 0xff5e8a, 0xffd466, 0xc77dff],
        })
        .setScrollFactor(0)
        .setDepth(4200);

      this.add
        .particles(0, 0, 'fx_soul_mote', {
          x: { min: 0, max: width },
          y: { min: 80, max: height },
          speedX: { min: -16, max: 16 },
          speedY: { min: -44, max: -14 },
          alpha: { start: 0.6, end: 0 },
          scale: { start: 1.15, end: 0.25 },
          lifespan: 3600,
          frequency: 115,
          tint: [0xb84dff, 0xff3662, 0xffa6c9],
        })
        .setScrollFactor(0)
        .setDepth(4201);
    } else {
      // Crimson Cloister: drifting crimson petals & golden candle embers
      this.add
        .particles(0, 0, 'fx_petal', {
          x: { min: 0, max: width + 80 },
          y: { min: -10, max: height * 0.45 },
          speedX: { min: -48, max: -16 },
          speedY: { min: 24, max: 54 },
          rotate: { min: 0, max: 360 },
          alpha: { start: 0.78, end: 0 },
          scale: { start: 1.25, end: 0.5 },
          lifespan: 4200,
          frequency: 95,
          tint: [0xff3662, 0xd41a46, 0xff94aa],
        })
        .setScrollFactor(0)
        .setDepth(4200);

      this.add
        .particles(0, 0, 'fx_ash', {
          x: { min: 0, max: width },
          y: { min: 100, max: height },
          speedX: { min: -18, max: 12 },
          speedY: { min: -28, max: -10 },
          alpha: { start: 0.6, end: 0 },
          scale: { start: 1.1, end: 0.25 },
          lifespan: 3400,
          frequency: 125,
          tint: [0xffd066, 0xff7052],
        })
        .setScrollFactor(0)
        .setDepth(4201);
    }
  }

  private buildHud(): void {
    const { width, height } = this.scale;
    const cls = this.player.classDef;
    const def = this.stageDef;

    const frame = this.add.graphics().setScrollFactor(0).setDepth(6000);
    drawHudPlate(frame, 12, 10, 340, 96);
    const centerHudX = width / 2 + 26;
    drawHudPlate(frame, centerHudX - 146, 10, 292, 55);
    this.eclipseHud = new EclipseHud(this, frame, centerHudX + 154, action => this.inputMgr.queueEclipse(action));

    const trim = this.add.graphics().setScrollFactor(0).setDepth(6004);
    trim.fillStyle(0xffffff, 0.25).fillRect(95, 36, this.hudHpBarWidth, 3);
    trim.fillStyle(0x16081a, 0.32).fillRect(95, 45, this.hudHpBarWidth, 3);
    for (let i=1; i<10; i++) trim.fillRect(95+i*18, 36, 1, 12);
    trim.fillStyle(0xffffff, 0.35).fillRect(95, 69, this.hudSpBarWidth, 2);
    trim.fillStyle(0x140a22, 0.24).fillRect(95, 74, this.hudSpBarWidth, 2);

    const hudPortrait = createGothicPortraitFrame(this, {
      x: 51,
      y: 59,
      size: 62,
      classId: cls.id,
      accentColor: cls.accentColor,
      outerColor: 0xdcb358,
      innerColor: cls.accentColor,
      glowAlpha: 0.22,
      cornerSize: 5,
    });
    hudPortrait.container.setScrollFactor(0).setDepth(6002);

    this.add
      .text(95, 15, `${cls.nameKo} · ${cls.heroNameKo}`, {
        fontFamily: UI_FONT, resolution: 2, fontSize: '13px',
        fontStyle: 'bold',
        color: cls.accentHex,
      })
      .setScrollFactor(0)
      .setDepth(6001);

    this.levelBadgeText = this.add
      .text(342, 15, `LV.${this.player.heroLevel}`, {
        fontFamily: UI_FONT, resolution: 2, fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffe27a',
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(6002);

    // Thin Gold EXP Progress Strip along bottom of Hero Plate
    this.add
      .rectangle(94, 99, this.hudXpBarWidth + 2, 5, 0x160f20)
      .setOrigin(0, 0)
      .setStrokeStyle(1, 0x5c4738)
      .setScrollFactor(0)
      .setDepth(6001);
    this.xpBarFill = this.add
      .rectangle(95, 100, 0, 3, 0xf2c15a)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(6002);

    // HP Bar
    this.add
      .rectangle(94, 35, this.hudHpBarWidth + 2, 14, 0x2a1019)
      .setOrigin(0, 0)
      .setStrokeStyle(1, 0x6b2e3d)
      .setScrollFactor(0)
      .setDepth(6001);
    this.hpTrailFill = this.add
      .rectangle(95, 36, this.hudHpBarWidth, 12, 0xf2b949)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(6002);
    this.hpBarFill = this.add
      .rectangle(95, 36, this.hudHpBarWidth, 12, 0xe5364d)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(6003);
    this.hpText = this.add
      .text(281, 34, `${this.player.hp}/${this.player.maxHp}`, {
        fontFamily: UI_FONT, resolution: 2, fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffe8d6',
      })
      .setScrollFactor(0)
      .setDepth(6003);

    // Special Gauge
    this.add
      .text(95, 51, `[U]  ${cls.specialNameKo}`, { fontFamily: UI_FONT, resolution: 2, fontSize: '11px', color: '#cab7c2' })
      .setScrollFactor(0)
      .setDepth(6001);
    this.spStatus = this.add
      .text(337, 51, '', { fontFamily: UI_FONT, resolution: 2, fontSize: '11px', fontStyle: 'bold' })
      .setOrigin(1, 0).setScrollFactor(0).setDepth(6001);
    this.add
      .rectangle(94, 68, this.hudSpBarWidth + 2, 9, 0x1e1326)
      .setOrigin(0, 0)
      .setStrokeStyle(1, 0x56396b)
      .setScrollFactor(0)
      .setDepth(6001);
    this.spBarFill = this.add
      .rectangle(95, 69, this.hudSpBarWidth, 7, cls.accentColor)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(6002);

    // Equipped Weapon icon + Unlocked Skills line
    const initWeaponIcon = getIconRenderScale(this, WEAPON_MAP.iron_default.iconKey, 16, 0.52);
    this.weaponHudIcon = this.add
      .image(102, 90, initWeaponIcon.key, initWeaponIcon.frame)
      .setScale(initWeaponIcon.scale)
      .setScrollFactor(0)
      .setDepth(6002);

    this.weaponHudText = this.add
      .text(114, 83, '', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
        fontStyle: 'bold',
        color: '#d8e4f0',
      })
      .setScrollFactor(0)
      .setDepth(6002);

    // Top-center Score & Gold + Stage Label & Armed Ring Slot
    this.scoreText = this.add
      .text(centerHudX - 134, 15, `SCORE ${this.score.toLocaleString()}`, {
        fontFamily: UI_FONT, resolution: 2, fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffe399',
      })
      .setScrollFactor(0)
      .setDepth(6001);
    this.goldText = this.add
      .text(centerHudX + 134, 22, `GOLD ${Math.round(this.displayedGold)}`, {
        fontFamily: UI_FONT, resolution: 2, fontSize: '13px',
        fontStyle: 'bold',
        color: '#f4c85d',
      })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(6001);
    this.armedItemText = this.add
      .text(centerHudX, 33, '', { fontFamily: UI_FONT, resolution: 2, fontSize: '11px', color: '#bfe6ff' })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(6001);
    this.stageHudLabel = this.add
      .text(centerHudX, 48, `${def.stageCode} · ${def.titleKo}`, {
        fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
        fontStyle: 'bold',
        color: def.bannerColor,
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(6001);
    if (this.runDifficulty !== 'normal') {
      const cfg = difficultyConfig(this.runDifficulty);
      this.stageHudLabel.setText(`${def.stageCode} · ${def.titleKo} [${cfg.labelKo}]`);
    }

    this.quickslotBar = new QuickslotBarUI(this, centerHudX, 70, {
      onQuickItem: (itemId) => this.triggerQuickItem(itemId),
      onCycleWeapon: () => this.triggerCycleWeapon(),
      onCastSpell: this.classId === 'mage' ? slot => this.triggerSpell(slot) : undefined,
    });

    // Co-op Room Code Badge & Teammate Party HUD Strip (P1~P4)
    if (coopManager.isCoop()) {
      const roleTag = coopManager.isHost() ? 'HOST' : 'GUEST';
      this.coopRoomBadge = this.add
        .text(width - 14, 78, `${coopManager.getRoomCode()} · P${coopManager.mySlot + 1} ${roleTag}`, {
          fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
          fontStyle: 'bold',
          color: '#8cf2ff',
          backgroundColor: '#102030',
          padding: { x: 6, y: 3 },
        })
        .setOrigin(1, 0)
        .setScrollFactor(0)
        .setDepth(6005);

      this.coopRoomBadge.setScale(Math.min(1, 110 / this.coopRoomBadge.width));

      // Up to 3 teammate compact cards below top-left Hero Panel (y = 114..150, well clear of arena & footer)
      const cardW = 112;
      const cardH = 36;
      const gap = 4;
      for (let i = 0; i < 3; i++) {
        const cx = 12 + i * (cardW + gap);
        const cy = 114;
        const bg = this.add.rectangle(0, 0, cardW, cardH, 0x120818, 0.88).setOrigin(0, 0).setStrokeStyle(1, 0x6b3d54);
        const nameTxt = this.add.text(5, 3, '', { fontFamily: UI_FONT, resolution: 2, fontSize: '11px', fontStyle: 'bold', color: '#ffe8b8' });
        const statusTxt = this.add.text(cardW - 5, 3, '', { fontFamily: UI_FONT, resolution: 2, fontSize: '8.5px', fontStyle: 'bold', color: '#7effa8' }).setOrigin(1, 0);
        const hpBg = this.add.rectangle(5, 19, cardW - 10, 7, 0x2a1019).setOrigin(0, 0);
        const hpFill = this.add.rectangle(5, 19, cardW - 10, 7, 0xe5364d).setOrigin(0, 0);
        const hpTxt = this.add.text(cardW - 5, 27, '', { fontFamily: UI_FONT, resolution: 2, fontSize: '8px', color: '#e6d4de' }).setOrigin(1, 0);
        const container = this.add
          .container(cx, cy, [bg, nameTxt, statusTxt, hpBg, hpFill, hpTxt])
          .setScrollFactor(0)
          .setDepth(6002)
          .setVisible(false);
        this.partyHudCards.push({ container, nameTxt, hpFill, hpTxt, statusTxt });
      }
    }

    // Top-right Badges
    this.crtBadge = this.add
      .text(width - 14, 12, '', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
        color: '#f2c879',
        backgroundColor: '#160a14',
        padding: { x: 6, y: 3 },
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(6005)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.toggleCrt());

    this.muteBadge = this.add
      .text(width - 14, 34, '', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
        color: '#d4b8c8',
        backgroundColor: '#160a14',
        padding: { x: 6, y: 3 },
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(6005)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.toggleMute());

    this.helpBadge = this.add
      .text(width - 14, 56, 'HELP [H]', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
        color: '#9ce6ff',
        backgroundColor: '#160a14',
        padding: { x: 6, y: 3 },
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(6005)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.toggleHelp());

    this.refreshBadges();

    this.add.rectangle(width/2, height-16, width, 32, 0x090913, 0.88).setScrollFactor(0).setDepth(6003);
    this.add.text(width/2, height-16,
      this.classId === 'mage'
        ? 'WASD 이동    Shift 대시    J 공격    K 점프    L 가드    U 특수기    R 돌파    1~5 주문    6 물약    Tab 링    H 도움말'
        : 'WASD 이동    Shift 대시    J 공격    K 점프    L 가드    U 특수기    R 돌파    1~3 / 5~7 퀵슬롯    Tab 링    H 도움말',
      { fontFamily: UI_FONT, fontSize: '13px', fontStyle: 'bold', resolution: 2, color: '#ead9bb' }
    ).setOrigin(0.5).setScrollFactor(0).setDepth(6004);

    // Pause / Controls Help Overlay (toggled by H)
    this.helpOverlay = battleGuide(this, this.player, coopManager.isSolo(), this.scene.key === 'ArenaScene',
      () => this.toggleHelp(), () => this.exitSoloStage());

    // Combo Counter (right side)
    this.comboText = this.add
      .text(width - 26, 108, '', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '17px',
        fontStyle: 'bold',
        color: '#ffdf6b',
        stroke: '#360a14',
        strokeThickness: 5,
      })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(6004)
      .setVisible(false);

    this.arcadeHud = new ArcadeHud(this, centerHudX, this.comboText);

    // Arcade GO -> Banner
    const goBg = this.add.graphics();
    drawHudPlate(goBg, -48, -16, 96, 32);
    this.goLabel = this.add
      .text(0, 0, '전진   ➜', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '17px',
        fontStyle: 'bold',
        color: '#ffe47a',
        stroke: '#1c050a',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.goBanner = this.add.container(width - 84, 168, [goBg, this.goLabel]).setScrollFactor(0).setDepth(6010).setVisible(false);
    this.tweens.add({
      targets: this.goBanner,
      alpha: 0.72,
      duration: 620,
      yoyo: true,
      repeat: -1,
    });

    // Center Wave / Stage announcement banner
    this.waveBannerText = this.add
      .text(width / 2, 134, '', {
        fontFamily: UI_FONT, resolution: 2,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffe29c',
        stroke: '#1b060d',
        strokeThickness: 5,
        backgroundColor: 'rgba(18, 7, 16, 0.72)',
        padding: { x: 16, y: 6 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(6020)
      .setVisible(false);

    this.bossMeter = new BossMeter(this, `${def.bossNameKo}   |   ${def.bossNameEn}`);
    this.bossHudContainer = this.bossMeter.root;

    this.refreshHud();
  }

  protected showBannerLocal(text: string, color = '#ffe29c', durationMs = 2000): void {
    if (this.waveMedal?.active) this.waveMedal.setVisible(false);
    this.waveBannerText.setText(text).setColor(color).setVisible(true).setAlpha(1);
    this.waveBannerText.setScale(Math.min(1, (this.scale.width - 48) / this.waveBannerText.width));
    this.tweens.killTweensOf(this.waveBannerText);
    this.bannerFade?.remove(false);
    this.bannerFade = this.time.delayedCall(durationMs, () => {
      if (this.waveBannerText.active) {
        this.tweens.add({
          targets: this.waveBannerText,
          alpha: 0,
          duration: 350,
          onComplete: () => this.waveBannerText.setVisible(false),
        });
      }
    });
  }

  protected showBanner(text: string, color = '#ffe29c', durationMs = 2000): void {
    this.showBannerLocal(text, color, durationMs);
    this.queueNetEvent({ t: 'banner', text, color, dur: durationMs });
  }

  protected showGoBanner(show: boolean): void {
    this.goBanner.setVisible(show);
    if (show) {
      soundEngine.playGoChime();
    }
  }

  protected toggleCrt(): void {
    const next = !Boolean(this.registry.get('crtEnabled'));
    this.registry.set('crtEnabled', next);
    const fx = getArcadePostFX(this.cameras.main);
    if (fx) fx.crtEnabled = next;
    soundEngine.playMenuTick();
    this.refreshBadges();
  }

  protected toggleMute(): void {
    soundEngine.toggleMute();
    this.refreshBadges();
  }

  protected exitSoloStage(): void {
    this.scene.start('TitleScene');
  }

  protected toggleHelp(): void {
    if (this.stageEnded) return;
    this.helpOpen = !this.helpOpen;
    this.helpOverlay.setVisible(this.helpOpen);
    soundEngine.playMenuTick();
    this.refreshBadges();
  }

  protected refreshBadges(): void {
    const crt = Boolean(this.registry.get('crtEnabled'));
    this.crtBadge.setText(`CRT [F2]: ${crt ? 'ON' : 'OFF'}`);
    this.muteBadge.setText(`AUDIO [M]: ${soundEngine.isMuted() ? 'MUTE' : 'ON'}`);
    this.helpBadge.setText(`HELP [H]: ${this.helpOpen ? 'ON' : 'OFF'}`);
  }

  protected refreshHud(): void {
    this.landmarks?.update(this.player.x, this.player.groundY, this.player.eclipse.activeMs > 0);
    // Door signs share the strip below the HUD with wave announcements.
    for (const door of this.secretDoors) {
      const underCards = coopManager.isCoop() && door.def.x - this.cameras.main.scrollX < 440;
      const y = this.waveBannerText.visible || underCards ? 168 : door.art.top - 16;
      door.promptContainer.setY(y);
      door.clearedBadge.setY(y).setVisible(door.cleared && !this.waveBannerText.visible);
    }
    this.eclipseHud.sync(this.player.eclipse);
    this.heroAuras.begin();
    if (this.guestRenderer && this.latestGuestSnapshot) {
      for (const ps of this.latestGuestSnapshot.players) {
        if (!ps.alive || (!ps.eclipseMs && !ps.whirlwinding && !ps.awakened)) continue;
        const pos = this.guestRenderer.getPlayerVisualPos(ps.slot) ?? ps;
        this.heroAuras.draw(ps.slot, pos, ps.eclipseMs ?? 0, ps.whirlwinding, ps.awakened ? ps.classId : undefined);
      }
    } else {
      for (const { slot, player } of this.partyMembers) {
        if (player.alive) this.heroAuras.draw(slot, player, player.eclipse.activeMs, player.isWhirlwinding(), player.awakened ? player.classDef.id : undefined);
      }
    }
    const hpRatio = Phaser.Math.Clamp(this.player.hp / this.player.maxHp, 0, 1);
    this.hpBarFill.setDisplaySize(Math.round(this.hudHpBarWidth * hpRatio), 12);
    this.hpText.setText(`${this.player.hp}/${this.player.maxHp}`);

    const spRatio = this.player.getSpecialReadyRatio();
    this.spBarFill.setDisplaySize(Math.round(this.hudSpBarWidth * spRatio), 7);
    const auto = this.player.eclipse.activeMs > 0;
    this.spBarFill.setFillStyle(spRatio >= 1 ? 0xffe066 : auto ? 0xff9950 : this.player.classDef.accentColor);
    const status = spRatio >= 1 ? '발동 가능' : (auto ? '자동 충전  ' : '적중 충전  ') + Math.floor(spRatio * 100) + '%';
    if (this.spStatus.text !== status) {
      this.spStatus.setText(status).setColor(spRatio >= 1 ? '#ffe066' : auto ? '#ffb36e' : '#cfdaee');
    }

    const wDef = this.player.getEquippedWeapon();
    const wName = wDef.nameKo;
    const stunSk = getClassSkill(this.classId, 'stun_strike');
    const launchSk = getClassSkill(this.classId, 'rising_launcher');
    const skillBadges = [
      this.player.hasSkill('stun_strike') ? stunSk.shortTagKo : null,
      this.player.hasSkill('rising_launcher') ? launchSk.shortTagKo : null,
    ].filter(Boolean);
    const bonusStr = wDef.cursed
      ? ` (해방 ${this.player.cursedSwings}/${CURSE_BREAK_SWINGS})`
      : wDef.atkBonus > 0
        ? ` (+${wDef.atkBonus})`
        : '';
    const sunTag = this.player.sunBuffTimerMs > 0 ? ' ☀+20%' : '';
    const dragonTag = this.player.dragonSlain ? ' 🐉+15%' : '';
    const passiveTag =
      this.player.isHolyEmpowered()
        ? ' ★성화+25%'
        : this.classId === 'mercenary' && this.player.getBloodRageBonusRatio() >= 0.03
          ? ` ★광전+${Math.round(this.player.getBloodRageBonusRatio() * 100)}%`
          : '';
    const skillStr = skillBadges.length > 0 ? ` [${skillBadges.join('·')}]` : '';
    const forge = this.player.ignisGear;
    const forgeTag = forge === 'sun_shield' ? ' · 반사 1회' : forge === 'spent_shield' ? ' · 반사 소진'
      : forge === 'core_shard' ? ' · 노심 파편' : forge ? ' · ' + IGNIS_FORGE[this.player.classDef.id].name : '';
    if (this.weaponHudIcon) {
      applyIconToImage(this, this.weaponHudIcon, wDef.iconKey, 16, 0.52);
    }
    this.weaponHudText.setText(`${wName}${bonusStr}${forgeTag}${sunTag}${dragonTag}${passiveTag}${skillStr}`).setColor(
      this.player.isHolyEmpowered() || this.player.sunBuffTimerMs > 0 || this.player.dragonSlain ? '#ffe875' : wDef.rarityHex
    );
    const prog = stageXpProgress(this.player.heroLevel, this.player.heroXp);
    const pending = prog.maxLevel ? ' MAX' : prog.pending ? ' ↑' + prog.pending : '';
    this.levelBadgeText?.setText(`LV.${this.player.heroLevel}${pending}`);
    this.xpBarFill?.setDisplaySize(Math.round(this.hudXpBarWidth * prog.ratio), 3);

    if (this.player.awakened) {
      const form = awakenings[this.classId];
      this.weaponHudText.setText(form.name + '  ◆  ' + form.burden).setColor('#ff977b');
    }
    this.weaponHudText.setScale(Math.min(1, 225 / Math.max(1, this.weaponHudText.width)));
    this.scoreText.setText(`SCORE ${this.score.toLocaleString()}`);
    const shownGold = Math.round(this.displayedGold);
    this.goldText.setText(`GOLD ${shownGold}`);
    if (this.goldFlashTimerMs <= 0) {
      const rollingNow = shownGold < Math.max(0, this.gold - this.inFlightGoldTotal);
      this.goldText.setColor(rollingNow ? '#ffe985' : '#f4c85d');
    }

    const remote = this.latestGuestSnapshot?.players.find(ps => ps.slot === coopManager.mySlot);
    const hero = this.guestRenderer?.getPlayerVisualPos(coopManager.mySlot) ?? this.player;
    const merit = this.guestRenderer ? this.latestGuestSnapshot?.merit : this.merit.current;
    const live = this.player.alive && !this.stageEnded && !this.ringMenu.isOpen();
    const branch = remote?.canBranch ?? this.player.finishWindow.branchTargetX !== undefined;
    this.arcadeHud.sync(merit, this.comboCount, this.comboDecayMs,
      live && (remote?.canFinish ?? this.player.finishWindow.remaining > 0), hero,
      branch ? (this.player.classDef.maxCombo === 3 ? 'finish' : 'chain') : undefined);
    this.armedItemText.setVisible(!merit);
    const sel = this.ringMenu.getSelectedSlot();
    if (sel.kind === 'spell') {
      this.armedItemText.setText(`주문서 [Tab/Q/E]  ·  [${sel.spellSlot}] ${sel.nameKo}`);
    } else if (sel.kind === 'weapon') {
      this.armedItemText.setText(`링 메뉴 [Tab/Q/E]: [무기] ${sel.nameKo}`);
    } else {
      this.armedItemText.setText(`링 메뉴 [Tab/Q/E]: ${sel.nameKo} ×${sel.count}`);
    }

    if (this.classId === 'mage') {
      this.quickslotBar?.syncSpells(this.player.spellTimersForHud);
    }
    if (this.quickslotBar) {
      this.quickslotBar.sync(
        this.ringMenu.getItemSlots(),
        this.equippedWeaponId,
        this.ownedWeapons.length,
        this.player.attackItemCooldownMs
      );
    }

    // Refresh Co-op Teammate Party HUD cards
    if (coopManager.isCoop() && this.partyHudCards.length > 0) {
      const teammates: Array<{
        slot: number;
        name: string;
        classId: ClassId;
        hp: number;
        maxHp: number;
        alive: boolean;
        awakened?: boolean;
        reviveProgress?: number;
        ringOpen: boolean;
      }> = [];

      if (coopManager.isHost()) {
        for (const m of this.partyMembers) {
          if (m.slot === coopManager.mySlot) continue;
          teammates.push({
            slot: m.slot,
            name: m.name,
            classId: m.classId,
            hp: m.player.hp,
            maxHp: m.player.maxHp,
            alive: m.player.alive,
            awakened: m.player.awakened,
            reviveProgress: m.player.alive ? 0 : this.reviveTracker.getProgress(m.slot),
            ringOpen: m.ringOpen,
          });
        }
      } else if (this.latestGuestSnapshot) {
        for (const ps of this.latestGuestSnapshot.players) {
          if (ps.slot === coopManager.mySlot) continue;
          teammates.push({
            slot: ps.slot,
            name: ps.name,
            classId: ps.classId,
            hp: ps.hp,
            maxHp: ps.maxHp,
            alive: ps.alive,
            awakened: ps.awakened,
            reviveProgress: ps.reviveProgress,
            ringOpen: ps.ringOpen,
          });
        }
      }

      this.partyHudCards.forEach((card, i) => {
        const tm = teammates[i];
        if (!tm) {
          card.container.setVisible(false);
          return;
        }
        card.container.setVisible(true);
        const cls = CLASS_MAP[tm.classId] ?? CLASS_MAP.paladin;
        const pTag = tm.slot === 0 ? 'P1★' : `P${tm.slot + 1}`;
        card.nameTxt.setText(`${pTag} ${cls.nameKo}`).setColor(cls.accentHex);
        const ratio = Phaser.Math.Clamp(tm.hp / Math.max(1, tm.maxHp), 0, 1);
        card.hpFill.setDisplaySize(Math.round(102 * ratio), 7).setFillStyle(tm.alive ? 0x4de088 : 0x6b3a4a);
        card.hpTxt.setText(`${tm.hp}/${tm.maxHp}`);
        const revPct = !tm.alive && (tm.reviveProgress ?? 0) > 0 ? Math.round((tm.reviveProgress ?? 0) * 100) : 0;
        card.statusTxt
          .setText(!tm.alive ? (revPct > 0 ? `소생 ${revPct}%` : 'DOWN') : tm.awakened ? '각성' : tm.ringOpen ? 'RING' : 'OK')
          .setColor(revPct > 0 ? '#ffe878' : !tm.alive || tm.awakened ? '#ff5c72' : tm.ringOpen ? '#ffe066' : '#8cffb8');
      });
    }

    const guest = coopManager.isGuest();
    const primary = guest ? this.latestGuestSnapshot?.boss : this.boss;
    const twin = guest ? this.latestGuestSnapshot?.secondBoss : this.secondBoss;
    if (primary?.alive && twin?.alive) {
      this.bossHudContainer.setVisible(false);
      this.twinMeters ??= [new BossMeter(this, '', -1), new BossMeter(this, '', 1)];
      [primary, twin].forEach((body, index) => {
        const meter = this.twinMeters![index];
        const caption = body instanceof BossBase ? bossCaption(body, body.displayNameKo) : body.caption;
        meter.root.setVisible(true);
        meter.sync(body.hp / body.maxHp, body.trailHp / body.maxHp, body.phase, caption);
      });
      return;
    }
    this.twinMeters?.forEach(meter => meter.root.setVisible(false));
    if (coopManager.isGuest()) {
      const gBoss = this.latestGuestSnapshot?.boss ?? null;
      if (gBoss && gBoss.alive) {
        this.bossHudContainer.setVisible(true).setAlpha(1);
        const bRatio = Phaser.Math.Clamp(gBoss.hp / Math.max(1, gBoss.maxHp), 0, 1);
        const bTrailRatio = Phaser.Math.Clamp(Math.max(gBoss.trailHp, gBoss.hp) / Math.max(1, gBoss.maxHp), 0, 1);
        this.bossMeter.sync(bRatio, bTrailRatio, gBoss.phase, gBoss.caption);
      } else {
        this.bossHudContainer.setVisible(false);
      }
      return;
    }

    if (this.boss && (this.boss.alive || this.boss.hasActiveDamageTrail() || this.bossHudFadeOut || this.bossHudShown)) {
      this.bossHudContainer.setVisible(true);
      const bRatio = Phaser.Math.Clamp(this.boss.hp / Math.max(1, this.boss.maxHp), 0, 1);
      const bTrailRatio = this.boss.getDamageTrailRatio();
      this.bossMeter.sync(bRatio, bTrailRatio, this.boss.phase, bossCaption(this.boss, this.bossMeter.name.text));

      if (!this.boss.alive && !this.boss.hasActiveDamageTrail() && !this.bossHudFadeOut) {
        this.bossHudFadeOut = true;
        this.tweens.add({
          targets: this.bossHudContainer,
          alpha: 0,
          duration: 300,
          onComplete: () => {
            this.bossHudShown = false;
            this.bossHudFadeOut = false;
            this.bossHudContainer.setVisible(false).setAlpha(1);
          },
        });
      }
    } else if (!this.bossHudFadeOut) {
      this.bossHudShown = false;
      this.bossHudContainer.setVisible(false).setAlpha(1);
    }
  }

  // ==================== COMBAT & VFX ====================

  protected canUseConsumableItem(p: Player, itemId: string): boolean {
    if (p.awakened && itemId === 'potion') return false;
    if (isAttackItem(itemId) && p.attackItemCooldownMs > 0) return false;
    return p.alive && p.z <= 2 && !p.isKnockedDown() && p.knockdownTimer <= 0 &&
      !p.isSleeping() && !p.captureKind && p.stunTimer <= 0;
  }

  protected notifyItemBlocked(p: Player): void {
    soundEngine.playGuard(false);
    let reason = '쓰러진 상태에서 사용 불가!';
    if (p.captureKind) reason = '붙잡힌 동안 사용 불가!';
    else if (p.stunTimer > 0) reason = '기절 중 사용 불가!';
    else if (p.isSleeping()) reason = '수면 중 사용 불가!';
    else if (p.z > 2) reason = '공중에서 아이템 사용 불가!';
    else if (p.awakened && !p.isKnockedDown()) reason = '각성 중 생명력 1 고정';
    this.spawnFloatingTextLocal(p.x, p.groundY - p.z - 84, reason, '#ff9aa8', '13px');
  }

  protected triggerHeroVoiceShout(player: Player, cue: VoiceCue): void {
    const slot = this.partyMembers.find(member => member.player === player)?.slot ?? 0;
    const classId = player.classDef.id;
    if (cue === 'special') {
      if (this.specialAlternates.delete(slot)) cue = 'specialAlt';
      else this.specialAlternates.add(slot);
    }
    this.playHeroLine(slot, classId, cue);
    this.queueNetEvent({ t: 'voice', slot, classId, cue });
  }

  private playHeroLine(slot: number, classId: ClassId, cue: VoiceCue): void {
    const local = coopManager.isSolo() || slot === coopManager.mySlot;
    const voiceMs = soundEngine.playHeroVoiceShout(classId, cue, local);
    const player = this.partyMembers.find(member => member.slot === slot)?.player;
    const position = () => this.guestRenderer ? this.guestRenderer.getPlayerVisualPos(slot) : player;
    // A large crest rises behind the hero on these moves. Keep the spoken
    // line and move name together beside it, even at the camera edges.
    const besideCrest = cue === 'mega' || cue === 'magic';
    const dx = besideCrest ? this.crestTextOffset(position()?.x ?? this.player.x) : 0;
    const previous = this.voiceBubbles.get(slot);
    if (previous) {
      this.tweens.killTweensOf(previous);
      previous.destroy();
    }
    const line = heroLines[classId][cue];
    const bubble = this.add.text(0, 0, line, {
      fontSize: '14px', fontStyle: 'bold', color: '#fff6d6',
      backgroundColor: 'rgba(22, 8, 28, 0.88)', padding: { x: 8, y: 3 },
      stroke: '#2a0918', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(5200);
    this.voiceBubbles.set(slot, bubble);
    const follow = () => {
      const pos = position();
      if (!pos) return bubble.setVisible(false);
      const edge = bubble.width / 2 + 6;
      const left = this.cameras.main.scrollX;
      const x = Phaser.Math.Clamp(pos.x + dx, left + edge, left + this.scale.width - edge);
      bubble.setVisible(true).setPosition(x, Math.max(102, pos.groundY - pos.z - (coopManager.isSolo() ? 184 : 204)));
    };
    follow();
    this.tweens.add({
      targets: bubble, alpha: 0,
      duration: Math.max(voiceMs + 180, Phaser.Math.Clamp(line.length * 145, 1000, 1650)),
      ease: 'Quint.easeIn', onUpdate: follow,
      onComplete: () => {
        this.voiceBubbles.delete(slot);
        bubble.destroy();
      },
    });
  }

  private useQuickSlot(slot: QuickSlotKey): void {
    const mage = this.classId === 'mage';
    if (mage && slot <= 5) {
      this.triggerSpell(slot as SpellSlot);
    } else if (!mage && slot === 7) {
      this.triggerCycleWeapon();
    } else {
      const entry = quickItems(mage).find(item => item.keyNum === slot);
      if (entry) this.triggerQuickItem(entry.itemId);
    }
  }

  protected triggerSpell(slot: SpellSlot): void {
    const p = this.player;
    if (this.classId !== 'mage' || this.stageEnded || this.secretRoomEntering || this.helpOpen || !p.alive) return;
    if (p.spellCooldownsMs[slot - 1] > 0) return;
    if (!this.canUseConsumableItem(p, 'spell')) {
      this.notifyItemBlocked(p);
      return;
    }
    if (coopManager.isGuest()) {
      coopManager.sendToHost({ kind: 'action', action: 'cast_spell', spellSlot: slot });
    } else {
      this.castSpell(this.getLocalPartyMember(), slot);
    }
  }

  private castSpell(actor: PartyMemberState, slot: SpellSlot): void {
    const spell = MAGE_SPELLS.find(s => s.slot === slot);
    const p = actor.player;
    const dawnActive = p.ignisGear === 'dawn_orb' && p.spellCooldownsMs.some(ms => ms > 0);
    if (!spell || this.secretRoomEntering || !p.beginSpell(spell)) return;
    if (p === this.player) this.quickslotBar.flashSlot(slot);
    if (p.equippedWeaponId === 'cursed_blade') {
      this.processCursedWeaponAttack(actor, 2);
    }
    const atk = p.getEffectiveAtk();
    const { x, groundY: y } = p;
    const { tint } = spell;
    const front = Phaser.Math.Clamp(x + p.facing * 112, this.arenaMinX + 22, this.arenaMaxX - 22);
    if (spell.id === 'chain') soundEngine.playLightning();
    else soundEngine.playMagic();
    this.queueNetEvent({ t: 'sfx', name: spell.id === 'chain' ? 'lightning' : 'magic' });
    this.spawnFloatingText(x, y - 132, spell.nameKo, '#d0fff4', '15px');
    if (dawnActive) {
      const { name, color, stats } = IGNIS_FORGE.mage;
      this.castEffect(p, 'forge');
      this.drawRingBurstVfx(x, y - 50, 48, 0x70f2e7, 340);
      this.spawnFloatingText(x, y - 106, `${name} −${stats.rechargeMs / 1000}초`, color, '14px');
    }

    switch (spell.id) {
      case 'flame':
        this.drawPillarVfx(front, y, 76, 0xffed90, tint, 435, 'molten_drop');
        this.drawGroundShockwaveEllipseVfx(front, y, 94, 48, tint, 300);
        this.damageEnemiesInRadius(front, y, 94, 48, Math.round(atk * 1.55), 90, 130, tint, 1, 0, 0, 'magic', true, actor, 'fire');
        break;
      case 'frost':
        showFrostNova(this, x, y, 172, 88);
        this.queueNetEvent({ t: 'frost', x: Math.round(x), gy: Math.round(y), rx: 172, ry: 88 });
        this.damageEnemiesInRadius(x, y, 172, 88, atk, 220, 0, tint, 1, 1400, 500, 'magic', false, actor, 'ice');
        break;
      case 'ward':
        this.drawGroundShockwaveEllipseVfx(x, y, 196, 96, tint, 460);
        for (const { player } of this.partyMembers) {
          if (!player.alive || Math.abs(player.x - x) > 196 || Math.abs(player.groundY - y) > 96) continue;
          player.invulnTimer = Math.max(player.invulnTimer, 1500);
          player.wardTimerMs = Math.max(player.wardTimerMs, 1500);
          this.drawRingBurstVfx(player.x, player.groundY - player.z - 52, 74, tint, 640);
          this.spawnHitSparks(player.x, player.groundY - player.z - 52, tint, 12);
        }
        break;
      case 'chain':
        this.castLightningChain(x, y - 42, 4, Math.round(atk * 1.8), tint, true, p.facing, actor);
        break;
      case 'meteor': {
        const view = this.cameras.main.worldView;
        const targets = [...this.enemies, ...this.encounterBosses].filter(e =>
          e.alive && view.contains(e.x, e.groundY)
        );
        const distance = (e: Enemy | BossBase) => Math.hypot(e.x - x, e.groundY - y);
        const target = targets.sort((a, b) => distance(a) - distance(b))[0];
        const tx = target?.x ?? front;
        const ty = target?.groundY ?? y;
        this.castEffect(p, 'scroll');
        this.triggerHeroVoiceShout(p, 'magic');
        this.drawPillarVfx(tx, ty, 135, 0xffefaf, tint, 660, 'eclipse_meteor');
        this.drawGroundShockwaveEllipseVfx(tx, ty, 184, 91, tint, 540);
        this.cameras.main.shake(210, 0.009);
        this.queueNetEvent({ t: 'shake', dur: 210, inten: 0.009 });
        this.damageEnemiesInRadius(tx, ty, 184, 91, Math.round(atk * 3.6), 250, 280, tint, 1, 0, 0, 'magic', true, actor, 'fire');
        break;
      }
    }
  }

  protected triggerQuickItem(itemId: RingItemId): void {
    if (this.stageEnded || this.secretRoomEntering || !this.player.alive) return;
    const keyNum = quickItems(this.classId === 'mage').find(entry => entry.itemId === itemId)?.keyNum;
    if (!keyNum) return;
    if (!this.canUseConsumableItem(this.player, itemId)) {
      // The quick slot shows recovery continuously. Don't spam popups on repeated taps.
      if (!isAttackItem(itemId) || !this.player.attackItemCooldownMs) this.notifyItemBlocked(this.player);
      return;
    }

    if (coopManager.isGuest()) {
      if (this.ringMenu.getItemCount(itemId) <= 0) {
        soundEngine.playGuard(false);
        this.spawnFloatingTextLocal(this.player.x, this.player.groundY - 72, '잔여 수량 없음', '#ff8c9e', '13px');
        return;
      }
      this.quickslotBar?.flashSlot(keyNum);
      coopManager.sendToHost({ kind: 'action', action: 'use_item', itemId });
      return;
    }

    if (!this.ringMenu.consumeItem(itemId)) {
      this.spawnFloatingTextLocal(this.player.x, this.player.groundY - 72, '잔여 수량 없음', '#ff8c9e', '13px');
      return;
    }
    this.quickslotBar?.flashSlot(keyNum);
    this.executeRingItem(itemId, this.getLocalPartyMember());
    this.refreshHud();
  }

  protected triggerCycleWeapon(): void {
    if (this.stageEnded || this.secretRoomEntering || !this.player.alive) return;
    if (this.ownedWeapons.length <= 1) {
      soundEngine.playGuard(false);
      this.spawnFloatingTextLocal(this.player.x, this.player.groundY - 72, '교체할 추가 무기 없음', '#cbb8d4', '12px');
      return;
    }
    this.quickslotBar?.flashSlot(7);
    if (coopManager.isGuest()) {
      coopManager.sendToHost({ kind: 'action', action: 'cycle_weapon' });
      return;
    }
    const idx = this.ownedWeapons.indexOf(this.equippedWeaponId);
    const nextW = this.ownedWeapons[(idx + 1) % this.ownedWeapons.length];
    this.equipWeapon(nextW, true, this.getLocalPartyMember());
  }

  protected spawnFloatingTextLocal(x: number, y: number, text: string, color = '#ffffff', size = '16px'): void {
    const t = this.add
      .text(Math.round(x), Math.round(y), text, {
        fontSize: size,
        fontStyle: 'bold',
        color,
        stroke: '#12060c',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(5200);

    // Clamp on each client so labels near the screen edge remain readable.
    const left = this.cameras.main.scrollX;
    const right = left + this.scale.width;
    const inset = t.width / 2 + 6;
    if (x >= left && x <= right && inset * 2 < this.scale.width) {
      t.x = Phaser.Math.Clamp(t.x, left + inset, right - inset);
    }
    this.tweens.add({
      targets: t,
      y: y - 38,
      alpha: 0,
      duration: 680,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  protected spawnFloatingText(x: number, y: number, text: string, color = '#ffffff', size = '16px'): void {
    this.spawnFloatingTextLocal(x, y, text, color, size);
    this.queueNetEvent({ t: 'float', x: Math.round(x), y: Math.round(y), text, color, size });
  }

  protected spawnHitSparksLocal(x: number, y: number, color = 0xffe08a, count = 8): void {
    showHitSparks(this, x, y, color, count);
  }

  protected spawnHitSparks(x: number, y: number, color = 0xffe08a, count = 8): void {
    this.spawnHitSparksLocal(x, y, color, count);
    this.queueNetEvent({ t: 'sparks', x: Math.round(x), y: Math.round(y), color, count });
  }

  protected emitProjectileImpact(kind: ProjectileKind, x: number, y: number, poison = false): void {
    showProjectileImpact(this, kind, x, y, poison);
    this.queueNetEvent({ t: 'proj_hit', kind, x: Math.round(x), y: Math.round(y), poison: poison || undefined });
  }

  // Only direct, damaging contacts credit the attacking hero. A class
  // special, a lingering damage tick or a trap can still extend the combo.
  protected registerComboHit(chargingHero?: Player): void {
    chargingHero?.chargeSpecialOnHit();
    this.merit.hit();
    this.comboCount++;
    this.comboDecayMs = 2600;
    if (this.comboCount > this.maxCombo) this.maxCombo = this.comboCount;
  }

  protected spawnSlideDust(x: number, groundY: number, dir: 1 | -1): void {
    showDustWisps(this, x, groundY, dir, 4, true);
  }

  protected spawnBackhopBurst(x: number, groundY: number, z: number, facing: 1 | -1): void {
    showDustWisps(this, x + facing * 6, groundY - Math.min(z, 12), (-facing) as 1 | -1, 5, false);
  }

  private showEclipseMove(event: EclipseEffect): void {
    showEclipse(this, event);
    if (event.action !== 'step') return;
    for (const t of [0, 0.33, 0.66]) {
      this.spawnAfterimage(Phaser.Math.Linear(event.fromX, event.x, t), event.y, event.flipX,
        'hero_' + event.classId, 18, 0x65ddff);
    }
  }

  protected spawnAfterimage(
    x: number,
    y: number,
    flipX: boolean,
    textureKey: string,
    frameIndex: number,
    tint: number,
    angle = 0
  ): void {
    const baseEntityKey = textureKey.startsWith('ext_sprite_') ? textureKey.slice('ext_sprite_'.length) : textureKey;
    const resolved = resolveFighterSprite(this, baseEntityKey);
    const tex = this.textures.get(resolved.textureKey);
    const maxFrame = Math.max(0, (tex?.frameTotal ?? 1) - 2);
    const useFrame = resolved.isSingleFrame ? 0 : Phaser.Math.Clamp(Math.floor(frameIndex), 0, maxFrame);
    const ghost = this.add
      .sprite(Math.round(x), Math.round(y), resolved.textureKey, useFrame)
      .setOrigin(resolved.originX, resolved.originY)
      .setScale(resolved.scale)
      .setFlipX(flipX)
      .setAngle(angle)
      .setTint(tint)
      .setAlpha(0.48)
      .setDepth(Math.round(y) + 8);
    this.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: 210,
      ease: 'Quad.easeOut',
      onComplete: () => ghost.destroy(),
    });
  }

  protected handleStunStrikeStart(player: Player): void {
    const sk = getClassSkill(player.classDef.id, 'stun_strike');
    this.triggerHeroVoiceShout(player, 'stun');
    this.showSkillName(player, `${sk.nameKo}!`, sk.primaryHex, '17px');
    this.spawnSlideDust(player.x - player.facing * 12, player.groundY, player.facing);

    if (player.classDef.id === 'paladin') {
      // Golden Shield Bash aura & defensive barrier ring
      this.drawRingBurstVfx(player.x + player.facing * 22, player.groundY - 38, 68, sk.primaryColor, 300);
      this.drawGroundShockwaveEllipseVfx(player.x + player.facing * 26, player.groundY, 86, 32, sk.secondaryColor, 300);
    } else if (player.classDef.id === 'mercenary') {
      // Skull Crusher heavy crimson ground quake
      this.drawGroundShockwaveEllipseVfx(player.x + player.facing * 38, player.groundY, 108, 42, sk.primaryColor, 340);
      this.cameras.main.shake(120, 0.006);
    } else if (player.classDef.id === 'witchhunter') {
      // Shock Thrust high-speed violet-cyan lightning lance & afterimage
      soundEngine.playLightning();
      this.spawnAfterimage(player.x, player.groundY - player.z, player.getFlipX(), player.textureKey, 8, sk.primaryColor, player.sprite.angle);
      const y = player.groundY - 52;
      this.emitLightning({ t: 'lightning', path: [[player.x, y], [player.x + player.facing * 128, y]], color: sk.primaryColor, thrust: true });
    } else {
      // Exorcism Smash holy purification pulse
      this.drawRingBurstVfx(player.x + player.facing * 32, player.groundY - 32, 92, sk.primaryColor, 340);
      this.drawGroundShockwaveEllipseVfx(player.x + player.facing * 32, player.groundY, 96, 36, sk.secondaryColor, 320);
    }
  }

  protected handleRisingLauncherStart(player: Player): void {
    const sk = getClassSkill(player.classDef.id, 'rising_launcher');
    this.triggerHeroVoiceShout(player, 'launch');
    this.showSkillName(player, `${sk.nameKo}!`, sk.primaryHex, '17px');
    this.spawnHitSparks(player.x + player.facing * 26, player.groundY - 26, sk.primaryColor, 12);

    if (player.classDef.id === 'paladin') {
      // Ascension Slash golden holy flames
      this.drawPillarVfx(player.x + player.facing * 44, player.groundY, 44, sk.primaryColor, sk.secondaryColor, 320);
    } else if (player.classDef.id === 'mercenary') {
      // Bloodwind Upper wide crimson vortex
      this.drawRingBurstVfx(player.x + player.facing * 34, player.groundY - 40, 118, sk.primaryColor, 320);
    } else if (player.classDef.id === 'witchhunter') {
      // Silver Spiral Rise upward spiral burst & afterimage
      this.spawnAfterimage(player.x, player.groundY - player.z, player.getFlipX(), player.textureKey, 12, sk.primaryColor, player.sprite.angle);
      this.drawRingBurstVfx(player.x + player.facing * 24, player.groundY - 42, 84, sk.primaryColor, 280);
    } else if (player.classDef.id === 'mage') {
      this.drawPillarVfx(player.x + player.facing * 38, player.groundY, 58, 0xffe48e, 0x47cafa, 350);
    } else if (player.classDef.id === 'cleric') {
      // Sanctuary Lift radiant pillar + minor self-heal (+6 HP)
      this.drawPillarVfx(player.x + player.facing * 42, player.groundY, 58, sk.secondaryColor, sk.primaryColor, 380);
      if (sk.selfHealHp > 0) {
        const healed = player.heal(sk.selfHealHp);
        if (healed > 0) {
          soundEngine.playHeal();
          this.spawnFloatingText(player.x, player.groundY - 68, `+${healed} HP`, '#7effa8', '14px');
        }
      }
    }
  }

  protected spawnWeaponSlashVfxLocal(
    x: number,
    groundY: number,
    z: number,
    facing: 1 | -1,
    weaponId: WeaponId,
    style: 'combo' | 'combo1' | 'combo2' | 'heavy' | 'thrust' | 'stun' | 'launcher',
    classId: ClassId = this.classId
  ): void {
    showWeaponSlash(this, x, groundY, z, facing, weaponId, style, classId);
  }

  protected spawnWeaponSlashVfx(
    x: number,
    groundY: number,
    z: number,
    facing: 1 | -1,
    weaponId: WeaponId,
    style: 'combo' | 'combo1' | 'combo2' | 'heavy' | 'thrust' | 'stun' | 'launcher',
    classId: ClassId = this.classId
  ): void {
    this.spawnWeaponSlashVfxLocal(x, groundY, z, facing, weaponId, style, classId);
    this.queueNetEvent({
      t: 'slash',
      x: Math.round(x),
      gy: Math.round(groundY),
      z: Math.round(z),
      facing,
      weaponId,
      style,
      classId,
    });
  }

  protected spawnEnemySlashVfxLocal(
    x: number,
    groundY: number,
    z: number,
    facing: 1 | -1,
    style: EnemySlashStyle,
    color = 0xff3b52,
    scale = 1.0
  ): void {
    showEnemySlash(this, x, groundY, z, facing, style, color, scale);
  }

  protected spawnEnemySlashVfx(
    x: number,
    groundY: number,
    z: number,
    facing: 1 | -1,
    style: EnemySlashStyle,
    color = 0xff3b52,
    scale = 1.0
  ): void {
    this.spawnEnemySlashVfxLocal(x, groundY, z, facing, style, color, scale);
    this.queueNetEvent({
      t: 'enemy_slash',
      x: Math.round(x),
      gy: Math.round(groundY),
      z: Math.round(z),
      facing,
      style,
      color,
      scale,
    });
  }

  private igniteEnemy(enemy: Enemy, source?: PartyMemberState, damage?: number, ticks?: number): void {
    enemy.applyBurn(damage, ticks);
    if (source) this.burnOwners.set(enemy, source);
    else this.burnOwners.delete(enemy);
  }

  private readonly resistToastAt = new WeakMap<object, number>();
  protected notifyElementalResist(target: Enemy | BossBase, labelKo: string, colorHex: string): void {
    const now = this.time.now;
    if (now - (this.resistToastAt.get(target) ?? -9999) < 420) return;
    this.resistToastAt.set(target, now);
    this.spawnFloatingText(target.x, target.getLabelY() - 22, `${labelKo} (1/3)`, colorHex, '13px');
  }

  private updateBurn(target: Enemy | BossBase, dtMs: number): void {
    if (this.stageEnded || this.bossDefeated) return;
    const rawDamage = target.advanceBurn(dtMs);
    if (!rawDamage) return;
    const res = applyElementalResistance(rawDamage, 'fire', target.elementalResistances);
    const damage = res.damage;
    const before = target.hp;
    if (target instanceof Enemy) target.takeBurnDamage(damage);
    else target.takeDamage(damage, 0, 0, 0); // Keep boss immunity and phase transitions.
    if (target.hp >= before) return;
    this.spawnHitSparks(target.x, target.groundY - target.z - 30, res.resisted ? 0x9eb4cc : 0xff6e26, res.resisted ? 3 : 4);
    this.spawnFloatingText(target.x, target.getLabelY(), `화상 -${before - target.hp}`, res.resisted ? '#9eb4cc' : '#ffab57', res.resisted ? '12px' : '14px');
    if (res.resisted && res.labelKo && res.colorHex) {
      this.notifyElementalResist(target, res.labelKo, res.colorHex);
    }
    if (!target.alive) {
      if (target instanceof Enemy) this.onEnemyKilled(target, this.burnOwners.get(target));
      else this.onBossDefeated();
    }
  }

  protected applyBleedTick(target: Enemy | BossBase, isBoss: boolean, tickDmg: number): void {
    [340, 680, 1020].forEach((delay) => {
      this.time.delayedCall(delay, () => {
        if (!this.scene.isActive() || !target.alive || this.stageEnded) return;
        if (target instanceof BossBase && (target.isInvulnerable() || target.isStoneGuarding())) return;
        const before = target.hp;
        const died = isBoss
          ? (target as BossBase).takeDamage(tickDmg, this.player.facing, 8, 0)
          : (target as Enemy).takeDamage(tickDmg, this.player.facing, 10, 0);
        this.spawnHitSparks(target.x, target.groundY - 38, 0xe6243a, 5);
        this.spawnFloatingText(target.x + (Math.random() - 0.5) * 18, target.groundY - 70, `BLEED ${before - target.hp}`, '#ff4d66', '12px');
        if (died) {
          if (isBoss) this.onBossDefeated();
          else this.onEnemyKilled(target as Enemy);
        }
      });
    });
  }

  protected spawnMiniLightningSpark(x: number, y: number): void {
    electricBurst(this, x, y, 66);
  }

  protected equipWeapon(weaponId: WeaponId, announce = true, actor?: PartyMemberState): void {
    if (!WEAPON_MAP[weaponId]) return;
    const member = actor ?? this.getLocalPartyMember();
    const isLocal = !member || member.player === this.player;
    const targetPlayer = member?.player ?? this.player;
    const targetClassId = member?.classId ?? this.classId;

    if (isLocal) {
      if (!this.ownedWeapons.includes(weaponId)) {
        this.ownedWeapons.push(weaponId);
      }
      this.equippedWeaponId = weaponId;
      this.player.equipWeapon(weaponId);
      this.ringMenu.syncWeapons(this.ownedWeapons, this.equippedWeaponId, this.classId);
      if (member) {
        member.ownedWeapons = [...this.ownedWeapons];
        member.equippedWeaponId = weaponId;
      }
    } else if (member) {
      if (!member.ownedWeapons.includes(weaponId)) {
        member.ownedWeapons.push(weaponId);
      }
      member.equippedWeaponId = weaponId;
      member.player.equipWeapon(weaponId);
    }

    const wDef = WEAPON_MAP[weaponId];
    const displayName = getWeaponDisplayName(weaponId, targetClassId);
    if (announce) {
      soundEngine.playWeaponEquip();
      this.queueNetEvent({ t: 'sfx', name: 'equip' });
      this.spawnFloatingText(
        targetPlayer.x,
        targetPlayer.groundY - targetPlayer.z - 90,
        `EQUIP: ${displayName}`,
        wDef.rarityHex,
        '15px'
      );
      this.drawRingBurstVfx(targetPlayer.x, targetPlayer.groundY - 34, 72, wDef.rarityColor, 340);
    }
    this.refreshHud();
  }

  protected acquireWeapon(weaponId: WeaponId, autoEquip = true, actor?: PartyMemberState): void {
    const wDef = WEAPON_MAP[weaponId];
    if (!wDef) return;
    const member = actor ?? this.getLocalPartyMember();
    const isLocal = !member || member.player === this.player;
    const targetPlayer = member?.player ?? this.player;
    const targetClassId = member?.classId ?? this.classId;
    const owned = isLocal ? this.ownedWeapons : member.ownedWeapons;
    const displayName = getWeaponDisplayName(weaponId, targetClassId);

    if (owned.includes(weaponId) || (weaponId === 'cursed_blade' && owned.includes('dawn_legend'))) {
      if (isLocal) {
        this.gold += 250;
        this.score += 500;
      }
      if (member) {
        member.gold += 250;
        member.score += 500;
      }
      this.awardHeroXp(member, 250);
      const flyY = targetPlayer.groundY - 46;
      this.spawnFlyingGoldToHud(targetPlayer.x, flyY, 250, isLocal);
      this.queueNetEvent({
        t: 'gold_fly',
        x: Math.round(targetPlayer.x),
        y: Math.round(flyY),
        amount: 250,
        slot: member?.slot ?? 0,
      });
      this.spawnFloatingText(targetPlayer.x, targetPlayer.groundY - 78, `보유 무기 보너스 +250 G`, '#ffe066', '15px');
      return;
    }
    owned.push(weaponId);
    if (isLocal && member) {
      member.ownedWeapons = [...this.ownedWeapons];
    }
    if (autoEquip) {
      this.equipWeapon(weaponId, false, member);
    } else if (isLocal) {
      this.ringMenu.syncWeapons(this.ownedWeapons, this.equippedWeaponId, this.classId);
    }
    soundEngine.playWeaponEquip();
    this.queueNetEvent({ t: 'sfx', name: 'equip' });
    this.drawRingBurstVfx(targetPlayer.x, targetPlayer.groundY - 36, 94, wDef.rarityColor, 460);
    this.spawnFloatingText(targetPlayer.x, targetPlayer.groundY - 94, `NEW WEAPON: ${displayName}!`, wDef.rarityHex, '16px');
    const swap = targetClassId === 'mage' ? '링 메뉴 교체' : '[7] / 링 메뉴 교체';
    const banner = wDef.cursed
      ? `⚠ 저주받은 무기 [${displayName}] 획득! 30회 공격으로 저주를 해방하라!`
      : `★ 주무기 획득: ${displayName} (${swap}) ★`;
    this.showBanner(banner, wDef.rarityHex, 2600);
    this.refreshHud();
  }

  private bossBlocks(boss: BossBase, incomingDir: number, melee: boolean): boolean {
    const result = boss.tryGuard(incomingDir, melee);
    if (!result) return false;
    const perfect = result === 'perfect';
    const color = perfect ? 0xffdf6a : 0x9ce6ff;
    const x = boss.x + boss.facing * 36;
    const y = boss.groundY - boss.z - 62;
    this.spawnFloatingText(boss.x, boss.getLabelY(), perfect ? '저스트 가드! 반격!' : 'GUARD',
      perfect ? '#ffe476' : '#9ce6ff', perfect ? '19px' : '15px');
    this.spawnHitSparks(x, y, color, perfect ? 15 : 7);
    this.playMeleeImpact({ x, y, dir: boss.facing, kind: 'block', color, angle: 0 });
    if (perfect) soundEngine.playGuard(true);
    return true;
  }

  protected handlePlayerMeleeHitbox(evt: PlayerHitboxEvent, actor?: PartyMemberState): void {
    let impact: Impact | undefined;
    let cleanHit = false;
    let branchTargetX: number | undefined;
    const actorMember = actor ?? this.getLocalPartyMember();
    const actorPlayer = actorMember?.player ?? this.player;
    const actorClassId = actorMember?.classId ?? this.classId;
    const actorWeaponId = actorMember?.equippedWeaponId ?? this.equippedWeaponId;
    const hitSet = evt.hitSet;
    if (evt.heavy && actorPlayer.ignisGear === 'ember_axe') {
      // Limit each axe to one patch, leaving flasks and allied fires untouched.
      for (const pool of this.firePools) {
        if (pool.fromAxe && pool.owner === actorPlayer) pool.destroy();
      }
      const fire = new HolyFirePool(this, evt.x, evt.groundY, actorPlayer, 'oil', true);
      this.firePools.push(fire);
      this.drawGroundShockwaveEllipseVfx(evt.x, evt.groundY, fire.radiusX, fire.radiusY, 0xff962c, 240);
    }
    if (actorPlayer.berserk) {
      this.hitAllies(actorPlayer, evt.x, evt.groundY, evt.rangeX, evt.rangeY, evt.damage,
        evt.knockbackX, evt.launchZ, actorWeaponId === 'crimson_flame', hitSet);
    }
    const wDef = getWeapon(evt.weaponId ?? actorWeaponId, actorClassId);
    const meleeElement: AttackElement =
      evt.isStunStrike && actorClassId === 'witchhunter'
        ? 'lightning'
        : weaponAttackElement(evt.weaponId ?? actorWeaponId);
    const fiery = wDef.burnDamage > 0 || (actorClassId === 'paladin' && (actorPlayer.isHolyEmpowered() || evt.isRisingLauncher));
    const stunSk = evt.isStunStrike ? getClassSkill(actorClassId, 'stun_strike') : null;
    const launchSk = evt.isRisingLauncher ? getClassSkill(actorClassId, 'rising_launcher') : null;
    const sparkYOffset = evt.isLowSweep ? 14 : 40;
    const baseSparkColor = stunSk
      ? stunSk.primaryColor
      : launchSk
        ? launchSk.primaryColor
        : evt.isLowSweep
          ? 0xffd27a
          : wDef.slashColor;

    // Use the strongest contact once, so a wide swing does not stack pauses and sounds.
    const kind: ImpactKind = evt.heavy || evt.isStunStrike || evt.isRisingLauncher ? 'heavy'
      : actorPlayer.comboStep >= 2 ? 'combo' : 'light';
    const angle = evt.isRisingLauncher ? -68 : evt.isLowSweep ? -7 : evt.heavy ? 32
      : actorPlayer.comboStep === 2 ? -31 : 16;
    const contact = (x: number, y: number, color: number, strength: ImpactKind) => {
      if (!impact || impactProfiles[strength].stop > impactProfiles[impact.kind].stop) {
        impact = { x: Math.round(x), y: Math.round(y), dir: evt.facing, kind: strength, color, angle };
      }
    };

    // The area part of a finisher can defeat its target before the blade lands.
    // Resolve both together and keep a single impact for the whole swing.
    if (evt.isComboFinisher) {
      const target = actorClassId === 'paladin' ? this.handlePaladinFinisherPillar(actorPlayer)
        : actorClassId === 'mercenary' ? this.handleMercenaryEarthShatter(actorPlayer)
        : actorClassId === 'mage' ? this.arcaneBurst(actorPlayer, actorMember) : undefined;
      if (target) {
        cleanHit = true;
        contact(target.x, target.groundY - target.z - 40, actorPlayer.classDef.accentColor, target.alive ? 'heavy' : 'finish');
      }
    }

    // 1. Check Enemies
    const heavyBonus = evt.heavy ? actorPlayer.bonuses.heavyDamageMult : 1;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      if (hitSet && hitSet.has(enemy)) continue;
      if (this.lift && enemy.z > actorPlayer.z + 86) continue;
      // Ground strikes pass below a high dive or leap.
      if (enemy.isFlyingHigh() && !evt.isAirAttack && !evt.isRisingLauncher && actorPlayer.z < 12) {
        continue;
      }
      if (Math.abs(enemy.x - evt.x) <= evt.rangeX && Math.abs(enemy.groundY - evt.groundY) <= evt.rangeY) {
        hitSet?.add(enemy);
        if (enemy.tryCaptainGuard(evt.facing, evt.launchZ, evt.stunMs)) {
          const x = enemy.x + enemy.facing * 28, y = enemy.groundY - enemy.z - 48;
          contact(x, y, 0xffdf77, 'block');
          this.spawnHitSparks(x, y, 0xffdf77, 12);
          continue;
        }
        const wasAirborneBat = enemy.enemyType === 'blood_bat' && enemy.z > 18;
        const wasDowned = enemy.knockdownTimer > 0 && enemy.z <= 12;
        const guarded = enemy.isFrontalGuarding(evt.facing) && evt.launchZ <= 120 && !(evt.stunMs && evt.stunMs > 0);
        const otgProc = wasDowned && Boolean(evt.isOtg) && !guarded && enemy.otgHitsTaken < 2;
        if (otgProc) enemy.otgHitsTaken++;
        const bonus = enemy.isUndead ? evt.undeadBonus : 1.0;
        const isCrit = wDef.critChance > 0 && Math.random() < wDef.critChance;
        const critMult = isCrit ? wDef.critMult : 1.0;
        const otgMult = otgProc ? 1.35 : 1.0;
        const rawDmg = Math.round(evt.damage * heavyBonus * bonus * critMult * otgMult);
        const res = applyElementalResistance(rawDmg, meleeElement, enemy.elementalResistances);
        const dmg = res.damage;
        const hpBefore = enemy.hp;
        // Boost air-juggle lift when hitting an already launched enemy or executing an OTG pursuit!
        const effectiveLaunchZ = otgProc
          ? Math.max(evt.launchZ, 200)
          : evt.isAirAttack && enemy.z > 12
            ? Math.max(evt.launchZ, 235)
            : evt.launchZ;
        const died = enemy.takeDamage(dmg, evt.facing, evt.knockbackX, effectiveLaunchZ, evt.stunMs ?? 0);
        if (enemy.hp === hpBefore) continue; // phased wraith
        if (!guarded) {
          cleanHit = true;
          if (evt.opensBranch) branchTargetX ??= enemy.x;
        }
        if (otgProc) {
          this.merit.technique();
          actorPlayer.eclipse.earn('heavy');
        }
        const shownDmg = hpBefore - enemy.hp;
        contact(enemy.x - 12 * evt.facing, enemy.groundY - enemy.z - sparkYOffset, guarded ? 0x9ce6ff : res.resisted ? 0x9eb4cc : otgProc ? 0xffe478 : isCrit ? 0xff4da6 : baseSparkColor,
          guarded || res.resisted ? 'block' : died || isCrit || otgProc ? 'finish' : kind);
        this.registerComboHit(guarded ? undefined : actorPlayer);
        this.spawnHitSparks(
          enemy.x,
          enemy.groundY - enemy.z - sparkYOffset,
          guarded ? 0x9ce6ff : res.resisted ? 0x9eb4cc : otgProc ? 0xffe478 : isCrit ? 0xff4da6 : baseSparkColor,
          res.resisted ? 4 : evt.heavy || isCrit || otgProc ? 8 : 4
        );
        const dmgText = guarded
          ? `GUARD ${shownDmg}`
          : otgProc
            ? `OTG ${shownDmg}!`
            : isCrit
              ? `CRIT ${shownDmg}!`
              : bonus > 1.2
                ? `${shownDmg}!`
                : `${shownDmg}`;
        const dmgColor = guarded
          ? '#9ce6ff'
          : res.resisted
            ? '#9db8d2'
            : otgProc
              ? '#ffe675'
              : isCrit
                ? '#ff7ae0'
                : bonus > 1.2
                  ? '#e3a6ff'
                  : evt.heavy
                    ? '#ffd059'
                    : '#ffffff';
        const textY = enemy.getLabelY();
        this.spawnFloatingText(enemy.x, textY, dmgText, dmgColor, res.resisted ? '14px' : evt.heavy || isCrit || otgProc ? '20px' : '16px');
        if (res.resisted && res.labelKo && res.colorHex) {
          this.notifyElementalResist(enemy, res.labelKo, res.colorHex);
        }

        if (!died) {
          if (wasAirborneBat) {
            this.spawnFloatingText(enemy.x, textY - 24, '격추! DOWN!', '#7ef2ff', '16px');
          } else if (evt.stunMs && evt.stunMs > 0) {
            this.spawnFloatingText(enemy.x, textY - 24, 'STUN!', stunSk?.primaryHex ?? '#ffe866', '17px');
            if (this.classId === 'witchhunter') {
              this.spawnMiniLightningSpark(enemy.x, enemy.groundY - enemy.z - 40);
            }
          } else if (evt.isRisingLauncher) {
            this.spawnFloatingText(enemy.x, textY - 24, 'LAUNCH!', launchSk?.primaryHex ?? '#7ef2ff', '17px');
            if (this.classId === 'paladin') {
              this.spawnHitSparks(enemy.x, enemy.groundY - enemy.z - 36, 0xff9a36, 8);
            }
          }
          if (fiery && !guarded) this.igniteEnemy(enemy, actorMember, wDef.burnDamage || undefined);
          if (evt.applyBleed && !guarded) {
            this.applyBleedTick(enemy, false, Math.max(3, Math.round(actorPlayer.getEffectiveAtk() * 0.25)));
          }
        }
        if (wDef.lightningEffect && !guarded) {
          this.spawnMiniLightningSpark(enemy.x, enemy.groundY - enemy.z - 42);
        }
        if (died) {
          this.onEnemyKilled(enemy, actorMember);
        }
      }
    }

    // 2. Check Boss (supports multi-part / giant non-humanoid hit targets!)
    for (const boss of this.encounterBosses) {
      if (!boss.alive || boss.isInvulnerable() || hitSet?.has(boss)) continue;
      const targets = boss.getHitTargets();
      const matchedTarget = targets.find(
        (t) => Math.abs(t.x - evt.x) <= evt.rangeX + t.rx - 18 && Math.abs(t.groundY - evt.groundY) <= evt.rangeY + t.ry - 16
      );
      if (matchedTarget) {
        hitSet?.add(boss);
        const incomingDir = Math.sign(boss.x - actorPlayer.x) || evt.facing;
        if (this.bossBlocks(boss, incomingDir, true)) continue;
        const partMult = matchedTarget.damageMult ?? 1.0;
        if (partMult <= 0) {
          // Armored / covered hitbox blocks all damage!
          boss.takePartDamage(matchedTarget.partId, 0, evt.facing, 0, 0);
          contact(matchedTarget.x, matchedTarget.groundY - 54, 0xb8cce0, 'block');
          this.spawnHitSparks(matchedTarget.x, matchedTarget.groundY - 54, 0xb8cce0, 8);
        } else {
          const isCrit = wDef.critChance > 0 && Math.random() < wDef.critChance;
          const critMult = isCrit ? wDef.critMult : 1.0;
          const undeadMult = boss.isUndead ? actorPlayer.classDef.undeadBonus + wDef.undeadBonusAdd : 1.0;
          const sunMult = this.sunBell.awakened && boss instanceof BossAshvael ? SUN_BELL_BOSS_DAMAGE_MULT : 1.0;
          const rawDmg = Math.max(1, Math.round(evt.damage * heavyBonus * undeadMult * critMult * partMult * sunMult));
          const res = applyElementalResistance(rawDmg, meleeElement, boss.elementalResistances);
          const dmg = res.damage;
          const isFistPart = matchedTarget.partId === 'left_hand' || matchedTarget.partId === 'right_hand';
          const before = boss.hp;
          const died = boss.takePartDamage(matchedTarget.partId, dmg, evt.facing, evt.knockbackX, evt.launchZ);
          const shown = isFistPart ? dmg : before - boss.hp;
          // Exposed Ignis fists have separate HP and leave the core's HP untouched.
          if (isFistPart || boss.hp < before) {
            cleanHit = true;
            if (evt.opensBranch) branchTargetX ??= matchedTarget.x;
          }
          contact(matchedTarget.x, matchedTarget.groundY - (evt.isLowSweep ? 20 : 58),
            res.resisted ? 0x9eb4cc : isCrit || partMult > 1.2 ? 0xff4da6 : isFistPart ? 0xffbe55 : baseSparkColor,
            res.resisted ? 'block' : died || isCrit || partMult > 1.2 ? 'finish' : kind);
          this.registerComboHit(shown > 0 ? actorPlayer : undefined);
          this.spawnHitSparks(
            matchedTarget.x,
            matchedTarget.groundY - (evt.isLowSweep ? 20 : 58),
            res.resisted ? 0x9eb4cc : isCrit || partMult > 1.2 ? 0xff4da6 : isFistPart ? 0xffbe55 : baseSparkColor,
            res.resisted ? 6 : evt.heavy || isCrit || partMult > 1.2 ? 14 : 8
          );
          this.spawnFloatingText(
            matchedTarget.x,
            isFistPart ? matchedTarget.groundY - 74 : boss.getLabelY(),
            isFistPart ? `주먹 ${shown}` : isCrit ? `CRIT ${shown}!` : partMult > 1.2 ? `WEAK ${shown}!` : `${shown}`,
            res.resisted ? '#9db8d2' : isFistPart ? '#ffbe55' : isCrit ? '#ff7ae0' : partMult > 1.2 ? '#ffe866' : evt.heavy ? '#ffd059' : '#ffffff',
            res.resisted ? '15px' : evt.heavy || isCrit || partMult > 1.2 ? '21px' : '17px'
          );
          if (res.resisted && res.labelKo && res.colorHex) {
            this.notifyElementalResist(boss, res.labelKo, res.colorHex);
          }
          if (!died && !isFistPart && evt.stunMs && evt.stunMs > 0) {
            if (boss.applyStun(evt.bossStunMs ?? 800)) {
              this.spawnFloatingText(matchedTarget.x, boss.getLabelY() - 24, 'STUN!', stunSk?.primaryHex ?? '#ffe866', '18px');
            }
          }
          if (!died && !isFistPart && fiery && boss.hp < before) {
            boss.applyBurn(wDef.burnDamage || undefined);
          }
          if (!died && !isFistPart && !boss.isStoneGuarding() && evt.applyBleed) {
            this.applyBleedTick(boss, true, Math.max(3, Math.round(actorPlayer.getEffectiveAtk() * 0.25)));
          }
          if (wDef.lightningEffect) {
            this.spawnMiniLightningSpark(matchedTarget.x, matchedTarget.groundY - 62);
          }
          if (died) {
            this.onBossDefeated();
          }
        }
      }
    }

    // 2.5 Check Interactive Stage Gimmicks (Bells, Braziers, Blood Altars, Chandelier Chains, Valves, Lightning Rods)
    this.strikeLandmark(actorPlayer, evt);
    if (this.lift?.hitSwitch(evt.x, evt.groundY, evt.rangeX, evt.rangeY)) {
      this.switchLift(true);
      contact(this.lift.x, LIFT.switchY - 40, 0x79ffe9, 'light');
    }
    const gimmickCb = this.createGimmickCallbacks();
    for (const gimmick of this.gimmicks) {
      if (!gimmick.isAttackable(this.arenaMinX, this.arenaMaxX)) continue;
      if (hitSet && hitSet.has(gimmick)) continue;
      const hr = gimmick.getHitRadius();
      if (Math.abs(gimmick.x - evt.x) <= evt.rangeX + hr.rx - 14 && Math.abs(gimmick.groundY - evt.groundY) <= evt.rangeY + hr.ry - 8) {
        hitSet?.add(gimmick);
        if (gimmick.onHitByPlayer(evt.damage, gimmickCb)) {
          contact(gimmick.x, gimmick.groundY - 40, 0xffe47a, 'light');
          this.spawnHitSparks(gimmick.x, gimmick.groundY - 40, 0xffe47a, 10);
        }
      }
    }

    // 3. Check Destructible Props
    for (const prop of this.props) {
      if (prop.broken) continue;
      if (hitSet && hitSet.has(prop)) continue;
      if (Math.abs(prop.x - evt.x) <= evt.rangeX && Math.abs(prop.groundY - evt.groundY) <= evt.rangeY + 10) {
        hitSet?.add(prop);
        const smashed = prop.takeHit();
        contact(prop.x, prop.groundY - 24, 0xe8c487, 'light');
        this.spawnHitSparks(prop.x, prop.groundY - 24, 0xe8c487, 8);
        if (smashed) {
          this.score += 100;
          const drop: PickupType = prop.guaranteedDrop ?? (Math.random() < 0.4 ? 'meat' : 'gold');
          this.pickups.push(new FieldPickup(this, drop, prop.x, prop.groundY, { chest: prop.openChest }));
          if (prop.trap && !prop.trapDisarmed) {
            this.triggerChestTrap(prop);
          }
        }
      }
    }

    // A swing earns charge once, even when a finisher hits a whole group.
    if (cleanHit && evt.timedFinish) this.merit.technique();
    if (cleanHit && (evt.opensFinish || evt.opensBranch)) {
      actorPlayer.finishWindow.open(actorPlayer.bonuses.finishBonusMs, branchTargetX);
    }
    if (cleanHit && !evt.isEclipseStep) {
      actorPlayer.eclipse.earn(evt.timedFinish ? 'parry' : kind === 'heavy' ? 'heavy' : actorPlayer.bonuses.lightCharge);
    }
    if (cleanHit && evt.timedFinish) {
      if (impact) impact.kind = 'finish';
      this.spawnFloatingText(actorPlayer.x, actorPlayer.groundY - 115, '절명타!', '#ffdf74', '20px');
      this.drawRingBurstVfx(actorPlayer.x + evt.facing * 42, actorPlayer.groundY - 52, 85, 0xffdd77, 235);
    }
    if (cleanHit && actorMember) {
      if (wDef.cursed) {
        this.processCursedWeaponAttack(actorMember, evt.timedFinish ? 2 : 1);
      } else if (wDef.lifestealHp && actorPlayer.alive && !actorPlayer.awakened) {
        const healed = actorPlayer.heal(LEGEND_LIFESTEAL_HP);
        if (healed > 0) {
          this.spawnHitSparks(actorPlayer.x, actorPlayer.groundY - 46, 0xffe878, 4);
        }
      }
    }
    if (impact) this.playMeleeImpact(impact);
  }

  protected awardHeroXp(member: PartyMemberState | undefined, gainXp: number): void {
    if (!member || gainXp <= 0 || this.resultTransitionStarted || (this.stageEnded && !this.bossDefeated)) return;
    const p = member.player;
    // A secret room shares the parent stage's XP pool. The timed arena has
    // its own score screen, so it still grants its upgrades during combat.
    if (this.scene.key !== 'ArenaScene') {
      p.heroXp = campaignFieldXp(this.campaignStage, p.heroXp, gainXp);
      return;
    }
    const res = grantHeroXp({ level: p.heroLevel, xp: p.heroXp }, gainXp);
    this.applyLevelGain(p, res);
    if (res.gainedLevels <= 0) return;
    soundEngine.playTreasureFanfare();
    this.queueNetEvent({ t: 'sfx', name: 'treasure_fanfare' });
    this.drawPillarVfx(p.x, p.groundY, 60, 0xfff4b2, 0xf2b949, 520);
    this.drawRingBurstVfx(p.x, p.groundY - 34, 92, 0xffe066, 420);
    this.spawnFloatingText(p.x, p.groundY - 118, `★ LEVEL UP! LV.${res.newLevel} ★`, '#ffe875', '19px');
    const detail = res.milestone
      ? `LV.${res.newLevel} 달성! 최대 HP +${res.maxHpDelta} · 공격력 +${res.gainedLevels * 2} · ${res.milestone}`
      : `LV.${res.newLevel} 달성! 최대 HP +${res.maxHpDelta} · 공격력 +${res.gainedLevels * 2}`;
    if (p === this.player) {
      this.showBanner(detail, '#ffe875', 2200);
      this.refreshHud();
    }
  }

  private applyLevelGain(p: Player, res: ReturnType<typeof grantHeroXp>): void {
    p.setHeroProgress(res.state.level, res.state.xp, p.cursedSwings);
    if (!res.maxHpDelta) return;
    p.maxHp += res.maxHpDelta;
    if (p.alive && !p.awakened) {
      p.hp = Math.min(p.maxHp, p.hp + res.maxHpDelta + Math.round(p.maxHp * 0.3));
      p.trailHp = Math.max(p.trailHp, p.hp);
    }
  }

  protected processCursedWeaponAttack(member: PartyMemberState, increment = 1): void {
    const p = member.player;
    if (p.equippedWeaponId !== 'cursed_blade') return;
    const step = advanceCursedWeapon(p.cursedSwings, increment);
    p.cursedSwings = step.swings;

    if (step.recoil && p.alive && !p.awakened) {
      const { nextHp, drained } = applyCurseRecoilDamage(p.hp);
      p.hp = nextHp;
      if (drained > 0) {
        this.spawnHitSparks(p.x, p.groundY - 46, 0xba5cff, 8);
        this.spawnFloatingText(
          p.x,
          p.groundY - 94,
          `저주 반동 -${drained} (${step.swings}/${CURSE_BREAK_SWINGS})`,
          '#d896ff',
          '14px'
        );
      }
    }

    if (!step.liberated) return;
    const isLocal = p === this.player;
    const replaceList = (list: WeaponId[]) =>
      Array.from(new Set<WeaponId>(list.filter((w) => w !== 'cursed_blade').concat('dawn_legend')));
    member.ownedWeapons = replaceList(member.ownedWeapons);
    member.equippedWeaponId = 'dawn_legend';
    if (isLocal) {
      this.ownedWeapons = [...member.ownedWeapons];
      this.equippedWeaponId = 'dawn_legend';
      this.ringMenu.syncWeapons(this.ownedWeapons, this.equippedWeaponId, this.classId);
    }
    p.equipWeapon('dawn_legend');
    p.heal(35);
    p.eclipse.earn('parry');

    const legendName = getWeaponDisplayName('dawn_legend', member.classId);
    soundEngine.playTreasureFanfare();
    soundEngine.playBossSlam();
    this.queueNetEvent({ t: 'sfx', name: 'treasure_fanfare' });
    this.queueNetEvent({ t: 'sfx', name: 'boss_slam' });
    this.cameras.main.flash(360, 255, 240, 170);
    this.cameras.main.shake(280, 0.011);
    this.queueNetEvent({ t: 'flash', dur: 360, r: 255, g: 240, b: 170 });
    this.drawPillarVfx(p.x, p.groundY, 82, 0xffffff, 0xffd554, 680);
    this.drawRingBurstVfx(p.x, p.groundY - 38, 148, 0xffe675, 520);
    this.spawnFloatingText(p.x, p.groundY - 122, `★ 전설 해방! ${legendName} ★`, '#ffe875', '20px');
    this.showBanner(`★ 저주 해방! [${legendName}] 각성! ★`, '#ffe875', 2800);
    if (isLocal) this.refreshHud();
  }

  protected handleSunBellRing(gimmick: StageGimmickObject): void {
    const hasDawnShard = this.partyMembers.some((m) => m.player.alive && m.player.charms.includes(DAWN_SHARD));
    const outcome = this.sunBell.ring(hasDawnShard);
    this.score += outcome.newlyAwakened ? SUN_BELL_SCORE_BONUS : 250;
    this.spawnFloatingText(gimmick.x, gimmick.groundY - 108, outcome.message, '#ffe878', outcome.newlyAwakened ? '18px' : '15px');

    if (!outcome.newlyAwakened) {
      gimmick.setBellLabel(`[타격] 태양의 종 (${outcome.rings}/${SUN_BELL_RINGS_REQUIRED})`, '#ffe89c');
      return;
    }

    gimmick.setBellLabel('☀ 태양의 종 각성 완료!', '#fff2a6');
    soundEngine.playTreasureFanfare();
    this.queueNetEvent({ t: 'sfx', name: 'treasure_fanfare' });
    this.cameras.main.flash(420, 255, 238, 165);
    this.cameras.main.shake(320, 0.012);
    this.queueNetEvent({ t: 'flash', dur: 420, r: 255, g: 238, b: 165 });
    this.drawPillarVfx(gimmick.x, gimmick.groundY, 96, 0xffffff, 0xffd54a, 780);
    this.showBanner(
      outcome.dawnResonance
        ? '☀ 여명의 별조각 공명! 태양의 종 각성 — 일식 정화 & 아슈바엘 약화! (+3,000 PTS)'
        : '☀ 천 년의 태양의 종 각성! 일식 정화 & 아슈바엘 약화! (+3,000 PTS)',
      '#ffe878',
      3200
    );

    for (const m of this.partyMembers) {
      if (!m.player.alive) continue;
      m.player.cleanseStatus();
      const healed = m.player.heal(SUN_BELL_HEAL_HP);
      m.player.eclipse.earn('parry');
      m.player.eclipse.earn('parry');
      if (healed > 0) {
        this.spawnFloatingText(m.player.x, m.player.groundY - 92, `☀ +${healed} HP · 일식 충전`, '#ffe87a', '16px');
      }
      this.awardHeroXp(m, 300);
    }
    this.refreshHud();
  }

  private playMeleeImpact(hit: Impact): void {
    showImpact(this, hit);
    soundEngine.playImpact(hit.kind, (hit.x - this.cameras.main.scrollX) / this.cameras.main.width - 0.5);
    this.hitstopMs = Math.max(this.hitstopMs, impactProfiles[hit.kind].stop);
    this.queueNetEvent({ t: 'impact', hit });
  }

  protected handleParryCounter(player: Player, isJustGuard = true): void {
    if (isJustGuard) {
      this.merit.technique();
      player.eclipse.earn('parry');
    }
    const isPaladin = player.classDef.id === 'paladin';
    const label = isPaladin
      ? isJustGuard
        ? '저스트 가드!  ·  성화 +25%'
        : '방패 반격  ·  성화 +25%'
      : '저스트 가드!';
    this.spawnFloatingText(player.x, player.groundY - 112, label, '#ffe875', isPaladin ? '16px' : '17px');
    this.spawnHitSparks(player.x + player.facing * 24, player.groundY - 42, 0xffe875, isJustGuard ? 16 : 10);
    this.hitstopMs = Math.max(this.hitstopMs, isJustGuard ? 75 : 42);
    this.cameras.main.shake(isJustGuard ? 130 : 80, isJustGuard ? 0.0065 : 0.004);
    this.score += isJustGuard ? 200 : 80;

    if (isPaladin) {
      const cx = player.x + player.facing * 42;
      const rx = isJustGuard ? 148 : 118;
      const ry = isJustGuard ? 68 : 54;
      const dmg = Math.round(player.getEffectiveAtk() * (isJustGuard ? 1.85 : 1.15));
      const stunMs = isJustGuard ? 1200 : 800;
      const bossStunMs = isJustGuard ? 550 : 320;
      this.drawRingBurstVfx(cx, player.groundY - 34, rx, 0xffe066, 360);
      this.drawGroundShockwaveEllipseVfx(cx, player.groundY, rx, ry * 0.7, 0xffb842, 340);
      this.damageEnemiesInRadius(cx, player.groundY, rx, ry, dmg, 240, isJustGuard ? 185 : 0, 0xffe875, 1.25, stunMs, bossStunMs, 'physical', false, this.getPartyMemberByPlayer(player));
    }
  }

  protected handlePaladinFinisherPillar(player: Player): Enemy | BossBase | undefined {
    const px = player.x + player.facing * 82;
    const py = player.groundY;
    soundEngine.playMagic();
    this.drawPillarVfx(px, py, 56, 0xfff2a8, 0xffa62b, 380);
    this.spawnHitSparks(px, py - 38, 0xffe066, 12);
    return this.damageEnemiesInRadius(px, py, 78, 44, Math.round(player.getEffectiveAtk() * 0.9),
      180, 225, 0xffe066, 1.25, 0, 0, 'divine', true, this.getPartyMemberByPlayer(player), 'holy');
  }

  protected handlePaladinDiveLand(player: Player): void {
    const cx = player.x + player.facing * 18;
    const cy = player.groundY;
    soundEngine.playBossSlam();
    this.cameras.main.shake(140, 0.0075);
    this.drawRingBurstVfx(cx, cy - 16, 110, 0xffe066, 320);
    this.drawGroundShockwaveEllipseVfx(cx, cy, 118, 48, 0xffa62b, 340);
    this.spawnHitSparks(cx, cy - 12, 0xffe066, 12);
    this.damageEnemiesInRadius(cx, cy, 116, 52, Math.round(player.getEffectiveAtk() * 1.25), 210, 195, 0xffe066, 1.2, 0, 0, 'divine', false, this.getPartyMemberByPlayer(player), 'holy');
  }

  private hitAllies(source: Player, x: number, y: number, rx: number, ry: number, damage: number,
    knock: number, launch: number, fire: boolean, hits?: Set<object>): void {
    for (const { player } of this.partyMembers) {
      if (player === source || !player.alive || hits?.has(player)) continue;
      if (Math.abs(player.x - x) > rx || Math.abs(player.groundY - y) > ry) continue;
      hits?.add(player);
      if (this.applyDamageToPlayer(damage, source.x, knock, launch, player, { burn: fire })) {
        this.spawnFloatingText(player.x, player.groundY - 120, '광전사 오폭', '#ff8264', '14px');
      }
    }
  }

  protected handleMercenaryEarthShatter(player: Player): Enemy | BossBase | undefined {
    const cx = player.x + player.facing * 24;
    const cy = player.groundY;
    soundEngine.playBossSlam();
    this.cameras.main.shake(180, 0.01);
    this.drawRingBurstVfx(cx, cy - 16, 148, 0xff4526, 360);
    this.drawGroundShockwaveEllipseVfx(cx, cy, 156, 66, 0xff7836, 380);
    spinFire(this, cx, cy, 268);
    this.spawnFloatingText(player.x, player.groundY - 135, '대지 분쇄!', '#ff8c42', '16px');
    const damage = Math.round(player.getEffectiveAtk() * 1.05);
    if (player.berserk) this.hitAllies(player, cx, cy, 152, 74, damage, 270, 265, true);
    return this.damageEnemiesInRadius(cx, cy, 152, 74, damage, 270, 265, 0xff5a36,
      1.0, 0, 0, 'physical', true, this.getPartyMemberByPlayer(player), 'fire');
  }

  protected handleMercenaryWhirlwindTick(player: Player): void {
    const atk = player.getEffectiveAtk();
    this.spawnHitSparks(player.x + (Math.random() - 0.5) * 90, player.groundY - 34 + (Math.random() - 0.5) * 24, 0xff6e26, 5);
    const damage = Math.round(atk * 0.72);
    if (player.berserk) this.hitAllies(player, player.x, player.groundY, 122, 60, damage, 115, 0, true);
    this.damageEnemiesInRadius(player.x, player.groundY, 122, 60, damage, 115, 0, 0xff6e26,
      1.0, 0, 0, 'physical', true, this.getPartyMemberByPlayer(player), 'fire', 'special');
  }

  protected handleWitchHunterAirStep(player: Player): void {
    this.spawnFloatingText(player.x, player.groundY - player.z - 64, 'AIR STEP!', '#8cf2ff', '14px');
    this.drawRingBurstVfx(player.x, player.groundY - player.z, 54, 0x7ef2ff, 260);
    this.spawnHitSparks(player.x, player.groundY - player.z, 0x8cf2ff, 8);
  }

  protected handleClericJumpLand(player: Player): void {
    const cx = player.x;
    const cy = player.groundY;
    soundEngine.playHolyWater();
    this.cameras.main.shake(120, 0.0065);
    this.drawRingBurstVfx(cx, cy - 14, 134, 0xd89eff, 360);
    this.drawGroundShockwaveEllipseVfx(cx, cy, 136, 56, 0xffe066, 360);
    this.damageEnemiesInRadius(cx, cy, 134, 62, Math.round(player.getEffectiveAtk() * 1.15), 230, 185, 0xd89eff, 1.35, 0, 0, 'divine', false, this.getPartyMemberByPlayer(player), 'holy');
  }

  private crestTextOffset(x: number): number {
    return x - this.cameras.main.scrollX < this.scale.width / 2 ? 180 : -180;
  }

  private showSkillName(player: Player, label: string, color: string, size: string, offsetX = 0): void {
    const clearance = coopManager.isSolo() ? 11 : 33;
    const y = player.groundY - player.z - player.getDisplayHeight() - clearance;
    this.spawnFloatingText(player.x + offsetX, y, label, color, size);
  }

  private castEffect(player: Player, action: Cast['action'], x = player.x, y = player.groundY): void {
    const event: Cast = {
      t: 'cast', action, classId: player.classDef.id, x: Math.round(x),
      y: Math.round(y), z: Math.round(player.z), facing: player.facing,
    };
    showCast(this, event);
    this.queueNetEvent(event);
  }

  private arcaneBurst(player: Player, actor: PartyMemberState) {
    const x = player.x + player.facing * 112;
    const y = player.groundY;
    this.drawRingBurstVfx(x, y - 40, 96, 0x62ffe8, 280);
    this.spawnHitSparks(x, y - 45, 0xffdc73, 12);
    return this.damageEnemiesInRadius(x, y, 86, 52, Math.round(player.getEffectiveAtk() * 0.85),
      140, 130, 0x67eadf, 1, 0, 0, 'magic', false, actor);
  }

  protected executeClassSpecial(player: Player): void {
    const id = player.classDef.id;
    const atk = player.getEffectiveAtk();
    soundEngine.playMagic();
    this.castEffect(player, 'special');
    this.triggerHeroVoiceShout(player, 'special');
    const effect = id === 'mercenary' ? ' · 슈퍼아머' : id === 'cleric' ? ' · 치유' : '';
    this.showSkillName(player, player.classDef.specialNameKo + effect, player.classDef.accentHex, '16px');
    this.cameras.main.shake(180, 0.008);

    if (id === 'paladin') {
      // 성화 연쇄 강타: 3 sequential golden holy fire pillars erupting forward!
      const startX = player.x;
      const py = player.groundY;
      const dir = player.facing;
      [0, 1, 2].forEach((idx) => {
        this.time.delayedCall(idx * 130, () => {
          if (!this.scene.isActive() || this.stageEnded) return;
          const px = Phaser.Math.Clamp(startX + dir * (78 + idx * 78), this.arenaMinX + 24, this.arenaMaxX - 24);
          if (idx > 0) soundEngine.playBossSlam();
          this.drawPillarVfx(px, py, 58, 0xfff2a8, 0xffa62b, 420);
          this.drawGroundShockwaveEllipseVfx(px, py, 76, 34, 0xffe066, 320);
          this.cameras.main.shake(100, 0.006);
          this.damageEnemiesInRadius(px, py, 82, 52, Math.round(atk * 1.45),
            210, 275, 0xffe066, 1.25, 0, 0, 'divine', true, this.getPartyMemberByPlayer(player), 'holy', 'special');
        });
      });
    } else if (id === 'mercenary') {
      // 화염 대선풍: moveable 0.95s 360° Flame Whirlwind with Super Armor (driven by Player.whirlwindTimer!)
      this.drawRingBurstVfx(player.x, player.groundY - 30, 138, 0xff4d2e, 380);
    } else if (id === 'witchhunter') {
      // 연쇄 뇌전 사슬: chains violet lightning from initial frontal target to up to 4 additional enemies + shock stun!
      soundEngine.playLightning();
      this.castLightningChain(player.x, player.groundY - 36, 5, Math.round(atk * 2.05), 0xc77dff, true, player.facing);
    } else if (id === 'mage') {
      const { x, groundY: y, facing } = player;
      const actor = this.getPartyMemberByPlayer(player);
      for (const [i, offset] of [92, 188, 284].entries()) {
        this.time.delayedCall(i * 155, () => {
          if (!player.alive || this.stageEnded) return;
          const cx = Phaser.Math.Clamp(x + facing * offset, this.arenaMinX + 24, this.arenaMaxX - 24);
          this.drawPillarVfx(cx, y, 80, 0xfff7bd, 0x38d4fa, 430);
          this.drawGroundShockwaveEllipseVfx(cx, y, 110, 54, 0x69edff, 350);
          this.damageEnemiesInRadius(cx, y, 108, 65, Math.round(atk * 1.65),
            110, 145, 0x67eadf, 1, 280, 80, 'magic', false, actor, 'physical', 'special');
        });
      }
    } else {
      // 퇴마 성역: spawns a 3.5s golden-violet Sanctuary Magic Circle (DoT + undead knockback + +6 HP/s player heal!)
      const zone = new SanctuaryZone(this, player.x, player.groundY, Math.round(atk * 0.68));
      this.sanctuaryZones.push(zone);
      this.drawRingBurstVfx(player.x, player.groundY - 20, 146, 0xffe066, 460);
      // Immediate initial Turn Undead pulse
      this.damageEnemiesInRadius(player.x, player.groundY, 136, 64, Math.round(atk * 1.15), 270, 190, 0xd89eff, 1.65, 0, 0, 'divine', false, this.getPartyMemberByPlayer(player), 'holy', 'special');
    }
  }

  protected handleMegaCrashLowHp(player: Player): void {
    if (this.lowHpTextCooldownMs > 0) return;
    this.lowHpTextCooldownMs = 380;
    soundEngine.playGuard(false);
    this.spawnFloatingText(player.x, player.groundY - player.z - 86, 'LOW HP!', '#ff6b7a', '16px');
  }

  protected executeMegaCrash(player: Player, hpCost: number): void {
    const cls = player.classDef;
    const cx = player.x;
    const cy = player.groundY;
    const visualY = cy - player.z - 34;
    const radiusX = 185;
    const radiusY = 105;

    soundEngine.playMegaCrash();
    this.triggerHeroVoiceShout(player, 'mega');

    this.castEffect(player, 'mega');
    this.cameras.main.shake(270, 0.0135);
    this.hitstopMs = Math.max(this.hitstopMs, 85);

    this.showSkillName(player, `MEGA CRASH! · ${cls.megaCrashNameKo}`, cls.accentHex, '19px', this.crestTextOffset(player.x));
    if (hpCost > 0) {
      this.spawnFloatingText(cx, visualY - 40, `-${hpCost} HP`, '#ff6478', '13px');
    }

    const caster = this.getPartyMemberByPlayer(player);
    const crashEl = megaCrashElement(cls.id);
    if (player.berserk) this.hitAllies(player, cx, cy, radiusX, radiusY, Math.round(player.getEffectiveAtk() * 2.4), 360, 275, true);
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const dx = enemy.x - cx;
      const dy = enemy.groundY - cy;
      const normDistSq = (dx / radiusX) * (dx / radiusX) + (dy / radiusY) * (dy / radiusY);
      if (normDistSq <= 1.0) {
        const dir: 1 | -1 = dx >= 0 ? 1 : -1;
        const rawDmg = player.getMegaCrashDamage(enemy.isUndead);
        const res = applyElementalResistance(rawDmg, crashEl, enemy.elementalResistances);
        const dmg = res.damage;
        const before = enemy.hp;
        const died = enemy.takeDamage(dmg, dir, 360, 275);
        // The original burn dealt 4 x 3. Keep the quarter-strength burn integral.
        if (cls.id === 'mercenary' && enemy.hp < before) this.igniteEnemy(enemy, caster, 1, 3);
        if (Math.abs(dy) > 8) {
          enemy.vy = Math.sign(dy) * 95;
        }
        this.registerComboHit(enemy.hp < before ? player : undefined);
        this.spawnHitSparks(enemy.x, enemy.groundY - 40, res.resisted ? 0x9eb4cc : cls.accentColor, res.resisted ? 6 : 12);
        this.spawnFloatingText(enemy.x, enemy.getLabelY(), `${before - enemy.hp}!`, res.resisted ? '#9db8d2' : '#ffe885', res.resisted ? '16px' : '21px');
        if (res.resisted && res.labelKo && res.colorHex) this.notifyElementalResist(enemy, res.labelKo, res.colorHex);
        if (died) this.onEnemyKilled(enemy, caster);
      }
    }

    for (const boss of this.encounterBosses) {
      if (!boss.alive || boss.isInvulnerable()) continue;
      const dx = boss.x - cx;
      const dy = boss.groundY - cy;
      const bRx = radiusX + 32;
      const bRy = radiusY + 18;
      if ((dx / bRx) * (dx / bRx) + (dy / bRy) * (dy / bRy) <= 1.0) {
        const dir: 1 | -1 = dx >= 0 ? 1 : -1;
        const rawDmg = player.getMegaCrashDamage(boss.isUndead);
        const res = applyElementalResistance(rawDmg, crashEl, boss.elementalResistances);
        const dmg = res.damage;
        const prevHp = boss.hp;
        const died = boss.takeDamage(dmg, dir, 320, 250);
        if (boss.hp < prevHp) {
          if (cls.id === 'mercenary') boss.applyBurn(1, 3);
          this.registerComboHit(player);
          this.spawnHitSparks(boss.x, boss.groundY - 58, res.resisted ? 0x9eb4cc : cls.accentColor, res.resisted ? 7 : 14);
          this.spawnFloatingText(boss.x, boss.getLabelY(), `${prevHp - boss.hp}!`, res.resisted ? '#9db8d2' : '#ffe885', res.resisted ? '16px' : '22px');
          if (res.resisted && res.labelKo && res.colorHex) this.notifyElementalResist(boss, res.labelKo, res.colorHex);
        }
        if (died) this.onBossDefeated();
      }
    }

    for (const prop of this.props) {
      if (prop.broken) continue;
      const dx = prop.x - cx;
      const dy = prop.groundY - cy;
      if ((dx / radiusX) * (dx / radiusX) + (dy / (radiusY + 12)) * (dy / (radiusY + 12)) <= 1.0) {
        const smashed = prop.takeHit();
        this.spawnHitSparks(prop.x, prop.groundY - 24, 0xe8c487, 8);
        if (smashed) {
          this.score += 100;
          const drop: PickupType = prop.guaranteedDrop ?? (Math.random() < 0.4 ? 'meat' : 'gold');
          this.pickups.push(new FieldPickup(this, drop, prop.x, prop.groundY, { chest: prop.openChest }));
        }
      }
    }

    let erasedCount = 0;
    for (const proj of this.projectiles) {
      if (!proj.active || proj.fromPlayer) continue;
      if (Math.abs(proj.x - cx) <= radiusX + 28 && Math.abs(proj.groundY - cy) <= radiusY + 22) {
        this.spawnHitSparks(proj.x, proj.groundY - proj.z, 0x9cf0ff, 8);
        proj.destroy();
        erasedCount++;
      }
    }
    if (erasedCount > 0) {
      this.score += erasedCount * 50;
    }
  }

  protected drawGroundShockwaveEllipseVfxLocal(
    x: number,
    groundY: number,
    rx: number,
    ry: number,
    color: number,
    durationMs: number
  ): void {
    shockwave(this, x, groundY, rx, ry, color, durationMs);
  }

  protected drawGroundShockwaveEllipseVfx(
    x: number,
    groundY: number,
    rx: number,
    ry: number,
    color: number,
    durationMs: number
  ): void {
    this.drawGroundShockwaveEllipseVfxLocal(x, groundY, rx, ry, color, durationMs);
    this.queueNetEvent({ t: 'shock', x: Math.round(x), gy: Math.round(groundY), rx, ry, color, dur: durationMs });
  }


  protected executeRingItem(itemId: string, actor?: PartyMemberState): void {
    const p = actor?.player ?? this.player;
    if (isAttackItem(itemId)) p.attackItemCooldownMs = ATTACK_ITEM_COOLDOWN_MS;
    if (itemId === 'dagger') {
      soundEngine.playSwing(1.55);
      this.queueNetEvent({ t: 'sfx', name: 'swing', arg: 1.55 });
      this.spawnPlayerProjectile('dagger', p.x + p.facing * 26, p.groundY, p.z + 36, p.facing * 600, 0, p.scaleAwakenedAttack(24), false, 0, 1.0, p);
    } else if (itemId === 'holy_water') {
      soundEngine.playSwing(1.1);
      this.queueNetEvent({ t: 'sfx', name: 'swing', arg: 1.1 });
      this.spawnPlayerProjectile('holy_flask', p.x + p.facing * 18, p.groundY, p.z + 42, p.facing * 255, 290, 0, false, 0, 1.0, p);
    } else if (itemId === 'burning_oil') {
      soundEngine.playSwing(1.0);
      this.queueNetEvent({ t: 'sfx', name: 'swing', arg: 1.0 });
      this.spawnPlayerProjectile('oil_flask', p.x + p.facing * 20, p.groundY, p.z + 42, p.facing * 265, 285, 0, false, 0, 1.0, p);
    } else if (itemId === 'potion') {
      soundEngine.playHeal();
      this.queueNetEvent({ t: 'sfx', name: 'heal' });
      const healed = p.heal(Math.round(p.maxHp * p.bonuses.potionRatio));
      p.invulnTimer = Math.max(p.invulnTimer, 650);
      this.spawnFloatingText(p.x, p.groundY - 82, `+${healed} HP`, '#6eff9e', '19px');
      this.drawRingBurstVfx(p.x, p.groundY - 30, 74, 0x6eff9e, 380);
    } else if (itemId === 'magic_scroll') {
      this.executeUltimateMagicScroll(actor);
    }
  }

  protected executeUltimateMagicScroll(actor?: PartyMemberState): void {
    const p = actor?.player ?? this.player;
    const cls = p.classDef;
    p.startMagicPose(680);
    soundEngine.playMagic();
    this.triggerHeroVoiceShout(p, 'magic');
    this.queueNetEvent({ t: 'sfx', name: 'magic' });
    this.castEffect(p, 'scroll');
    this.cameras.main.shake(380, 0.014);
    this.queueNetEvent({ t: 'shake', dur: 380, inten: 0.014 });
    this.showBanner(`★ ${cls.magicNameKo} (${cls.magicNameEn}) ★`, cls.accentHex, 1400);

    const targets: Array<{ x: number; groundY: number }> = [];
    this.enemies.forEach((e) => {
      if (e.alive) targets.push({ x: e.x, groundY: e.groundY });
    });
    for (const boss of this.encounterBosses) {
      if (!boss.alive) continue;
      targets.push({ x: boss.x, groundY: boss.groundY });
    }

    if (cls.id === 'paladin') {
      targets.forEach((t) => this.drawPillarVfx(t.x, t.groundY, 64, 0xfff2a8, 0xf4b942, 620));
      if (targets.length === 0) this.drawPillarVfx(p.x + p.facing * 120, p.groundY, 64, 0xfff2a8, 0xf4b942, 620);
      this.damageAllVisibleEnemies(p.scaleAwakenedAttack(Math.round(cls.stats.atk * 3.8)), 260, 0xffe478, 1.35, false, actor, 'holy');
    } else if (cls.id === 'mercenary') {
      const damage = p.scaleAwakenedAttack(Math.round(cls.stats.atk * 3.6));
      const view = this.cameras.main.worldView;
      if (p.berserk) this.hitAllies(p, view.centerX, view.centerY, view.width / 2, view.height / 2, damage, 220, 310, true);
      this.damageAllVisibleEnemies(damage, 310, 0xff5a36, 1.15, true, actor, 'fire');
    } else if (cls.id === 'witchhunter') {
      soundEngine.playLightning();
      this.castLightningChain(p.x, p.groundY - 40, 12, p.scaleAwakenedAttack(Math.round(cls.stats.atk * 4.1)), 0x80e5ff, false, undefined, actor);
    } else {
      const healed = p.heal(Math.round(p.maxHp * 0.4));
      if (healed > 0) this.spawnFloatingText(p.x, p.groundY - 82, `+${healed} HP`, '#78ffaa', '19px');
      this.drawRingBurstVfx(p.x, p.groundY - 26, 360, 0xd89eff, 680);
      this.damageAllVisibleEnemies(p.scaleAwakenedAttack(Math.round(cls.stats.atk * 3.4)), 260, 0xd89eff, 1.75, false, actor, 'holy');
    }
  }

  protected lastMagicImmuneToastMs = 0;
  protected notifyBossMagicImmune(boss: BossBase): void {
    boss.onMagicBlocked();
    const now = this.time.now;
    if (now - this.lastMagicImmuneToastMs >= 450) {
      this.lastMagicImmuneToastMs = now;
      this.drawRingBurstVfx(boss.x, boss.groundY - 58, 92, 0xc77dff, 340);
      this.spawnFloatingText(boss.x, boss.getLabelY(), boss.isStoneGuarding() ? '석상 면역!' : '반마법 결계! 마법 면역!', '#e6b8ff', '17px');
    }
  }

  protected damageEnemiesInRadius(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    baseDmg: number,
    knockX: number,
    launchZ: number,
    sparkColor: number,
    undeadMult = 1.15,
    stunMs = 0,
    bossStunMs = 0,
    damageType: 'physical' | 'magic' | 'divine' | 'holy_water' = 'physical',
    inflictsBurn = false,
    actor?: PartyMemberState,
    element: AttackElement = damageType === 'holy_water' || damageType === 'divine' ? 'holy' : inflictsBurn ? 'fire' : 'physical',
    source: 'attack' | 'special' | 'gear' = 'attack',
    centerDir = 1
  ): Enemy | BossBase | undefined {
    const attacker = source === 'attack' && damageType !== 'holy_water' ? actor?.player : undefined;
    let contact: Enemy | BossBase | undefined;
    for (const enemy of this.enemies) {
      if (!enemy.alive || (damageType === 'holy_water' && enemy.enemyType === 'flaming_sword')) continue;
      if (Math.abs(enemy.x - cx) <= rx && Math.abs(enemy.groundY - cy) <= ry) {
        const dir = Math.sign(enemy.x - cx) || centerDir;
        const rawDmg = Math.round(baseDmg * (enemy.isUndead ? undeadMult : 1));
        const res = applyElementalResistance(rawDmg, element, enemy.elementalResistances);
        const dmg = res.damage;
        const hpBefore = enemy.hp;
        const blocked = launchZ <= 120 && stunMs <= 0 && enemy.isFrontalGuarding(dir);
        const died = enemy.takeDamage(dmg, dir, knockX, launchZ, stunMs);
        if (hpBefore === enemy.hp) continue;
        if (inflictsBurn) this.igniteEnemy(enemy, actor);
        if (!contact || died) contact = enemy;
        this.registerComboHit(blocked ? undefined : attacker);
        this.spawnHitSparks(enemy.x, enemy.groundY - 40, res.resisted ? 0x9eb4cc : sparkColor, res.resisted ? 5 : 10);
        this.spawnFloatingText(enemy.x, enemy.getLabelY(), `${hpBefore - enemy.hp}`, res.resisted ? '#9db8d2' : '#ffe285', res.resisted ? '14px' : '19px');
        if (res.resisted && res.labelKo && res.colorHex) {
          this.notifyElementalResist(enemy, res.labelKo, res.colorHex);
        } else if (!died && stunMs > 0) {
          this.spawnFloatingText(enemy.x, enemy.getLabelY() - 24, 'STUN!', '#ffe866', '15px');
        }
        if (died) this.onEnemyKilled(enemy, actor);
      }
    }
    for (const boss of this.encounterBosses) {
      if (!boss.alive || boss.isInvulnerable()) continue;
      if (Math.abs(boss.x - cx) <= rx + 30 && Math.abs(boss.groundY - cy) <= ry + 16) {
        // Stone seals divine pillars and sanctuary pulses as well as ordinary spells.
        if (((damageType === 'magic' || damageType === 'holy_water') && boss.magicImmune) ||
            (damageType === 'divine' && boss.isStoneGuarding())) {
          this.notifyBossMagicImmune(boss);
        } else {
          const dir = Math.sign(boss.x - cx) || centerDir;
          const rawDmg = Math.round(baseDmg * (boss.isUndead ? undeadMult : 1));
          const res = applyElementalResistance(rawDmg, element, boss.elementalResistances);
          const dmg = res.damage;
          const prevHp = boss.hp;
          const died = boss.takeDamage(dmg, dir, knockX, launchZ);
          if (boss.hp < prevHp) {
            if (inflictsBurn) boss.applyBurn();
            if (!contact || died) contact = boss;
            this.registerComboHit(attacker);
            this.spawnHitSparks(boss.x, boss.groundY - 58, res.resisted ? 0x9eb4cc : sparkColor, res.resisted ? 6 : 12);
            this.spawnFloatingText(boss.x, boss.getLabelY(), `${prevHp - boss.hp}`, res.resisted ? '#9db8d2' : '#ffe285', res.resisted ? '15px' : '21px');
            if (res.resisted && res.labelKo && res.colorHex) {
              this.notifyElementalResist(boss, res.labelKo, res.colorHex);
            } else if (!died && bossStunMs > 0 && boss.applyStun(bossStunMs)) {
              this.spawnFloatingText(boss.x, boss.getLabelY() - 24, 'STUN!', '#ffe866', '16px');
            }
          }
          if (died) this.onBossDefeated();
        }
      }
    }
    return contact;
  }

  protected damageAllVisibleEnemies(
    baseDmg: number, launchZ: number, sparkColor: number, undeadMult = 1.2, inflictsBurn = false, actor?: PartyMemberState,
    element: AttackElement = inflictsBurn ? 'fire' : 'physical'
  ): void {
    const cam = this.cameras.main;
    const minX = cam.scrollX - 60;
    const maxX = cam.scrollX + cam.width + 60;
    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy.x < minX || enemy.x > maxX) continue;
      const rawDmg = Math.round(baseDmg * (enemy.isUndead ? undeadMult : 1));
      const res = applyElementalResistance(rawDmg, element, enemy.elementalResistances);
      const dmg = res.damage;
      const dir = enemy.x >= this.player.x ? 1 : -1;
      const before = enemy.hp;
      const died = enemy.takeDamage(dmg, dir, 220, launchZ);
      if (inflictsBurn && enemy.hp < before) this.igniteEnemy(enemy, actor);
      this.registerComboHit(enemy.hp < before ? actor?.player : undefined);
      this.spawnHitSparks(enemy.x, enemy.groundY - 40, res.resisted ? 0x9eb4cc : sparkColor, res.resisted ? 5 : 10);
      this.spawnFloatingText(enemy.x, enemy.getLabelY(), `${before - enemy.hp}!`, res.resisted ? '#9db8d2' : '#ffe88a', res.resisted ? '15px' : '20px');
      if (res.resisted && res.labelKo && res.colorHex) this.notifyElementalResist(enemy, res.labelKo, res.colorHex);
      if (died) this.onEnemyKilled(enemy, actor);
    }
    for (const boss of this.encounterBosses) {
      if (!boss.alive || boss.isInvulnerable()) continue;
      if (boss.magicImmune) {
        this.notifyBossMagicImmune(boss);
      } else {
        const rawDmg = Math.round(baseDmg * (boss.isUndead ? undeadMult : 1));
        const res = applyElementalResistance(rawDmg, element, boss.elementalResistances);
        const dmg = res.damage;
        const dir = boss.x >= this.player.x ? 1 : -1;
        const prevHp = boss.hp;
        const died = boss.takeDamage(dmg, dir, 180, launchZ);
        if (boss.hp < prevHp) {
          if (inflictsBurn) boss.applyBurn();
          this.registerComboHit(actor?.player);
          this.spawnHitSparks(boss.x, boss.groundY - 60, res.resisted ? 0x9eb4cc : sparkColor, res.resisted ? 7 : 14);
          this.spawnFloatingText(boss.x, boss.getLabelY(), `${prevHp - boss.hp}!`, res.resisted ? '#9db8d2' : '#ffe88a', res.resisted ? '16px' : '22px');
          if (res.resisted && res.labelKo && res.colorHex) this.notifyElementalResist(boss, res.labelKo, res.colorHex);
        }
        if (died) this.onBossDefeated();
      }
    }
  }

  protected castLightningChain(
    startX: number,
    startY: number,
    maxTargets: number,
    dmg: number,
    color: number,
    applyShockStun = false,
    preferFacing?: 1 | -1,
    actor?: PartyMemberState
  ): void {
    const pool: Array<{ target: Enemy | BossBase; isBoss: boolean }> = [];
    this.enemies.forEach((e) => {
      if (e.alive) pool.push({ target: e, isBoss: false });
    });
    for (const boss of this.encounterBosses) {
      if (!boss.alive || boss.isInvulnerable()) continue;
      pool.push({ target: boss, isBoss: true });
    }
    // Prefer closest target in front first, then greedily chain nearest-neighbor for true bouncing Chain Lightning!
    const chosen: Array<{ target: Enemy | BossBase; isBoss: boolean }> = [];
    const remaining = pool.slice();
    let curX = startX;
    let curY = startY;
    for (let step = 0; step < maxTargets && remaining.length > 0; step++) {
      let bestIdx = 0;
      let bestScore = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const t = remaining[i].target;
        const dist = Math.hypot(t.x - curX, (t.groundY - 40) - curY);
        const frontPenalty =
          step === 0 && preferFacing && Math.sign(t.x - startX) !== 0 && Math.sign(t.x - startX) !== preferFacing
            ? 240
            : 0;
        const s = dist + frontPenalty;
        if (s < bestScore) {
          bestScore = s;
          bestIdx = i;
        }
      }
      const next = remaining.splice(bestIdx, 1)[0];
      chosen.push(next);
      curX = next.target.x;
      curY = next.target.groundY - 40;
    }

    const path: Lightning['path'] = [[startX, startY - 18]];
    for (const { target } of chosen) {
      path.push([Math.round(target.x), Math.round(target.groundY - target.z - 52)]);
    }
    if (chosen.length === 0) path.push([startX + (preferFacing ?? 1) * 195, startY - 12]);
    this.emitLightning({ t: 'lightning', path, color });

    chosen.forEach((entry, idx) => {
      const [tx, ty] = path[idx + 1];
      const dir = entry.target.x >= startX ? 1 : -1;
      if (entry.isBoss && (entry.target as BossBase).magicImmune) {
        this.notifyBossMagicImmune(entry.target as BossBase);
        return;
      }
      const rawChainDmg = Math.max(8, Math.round(dmg * (1 - idx * 0.06)));
      const res = applyElementalResistance(rawChainDmg, 'lightning', entry.target.elementalResistances);
      const chainDmg = res.damage;
      const prevHp = entry.target.hp;
      const died = entry.isBoss
        ? (entry.target as BossBase).takeDamage(chainDmg, dir, 140, 120)
        : (entry.target as Enemy).takeDamage(chainDmg, dir, 170, 140, applyShockStun && !res.resisted ? 1100 : 0);
      if (entry.target.hp < prevHp) {
        if (!died && applyShockStun && !res.resisted && entry.isBoss) {
          (entry.target as BossBase).applyStun(520);
        }
        this.registerComboHit(actor?.player);
        this.spawnHitSparks(tx, ty, res.resisted ? 0x9eb4cc : color, res.resisted ? 5 : 10);
        this.spawnFloatingText(tx, entry.target.getLabelY(), `${prevHp - entry.target.hp}⚡`, res.resisted ? '#9db8d2' : '#d8a6ff', res.resisted ? '14px' : '19px');
        if (res.resisted && res.labelKo && res.colorHex) {
          this.notifyElementalResist(entry.target, res.labelKo, res.colorHex);
        } else if (!died && applyShockStun) {
          this.spawnFloatingText(tx, entry.target.getLabelY() - 22, 'SHOCK!', '#8ceeff', '13px');
        }
      }
      if (died) {
        if (entry.isBoss) this.onBossDefeated();
        else this.onEnemyKilled(entry.target as Enemy, actor);
      }
    });
  }

  private emitLightning(event: Lightning): void {
    showLightning(this, event);
    this.queueNetEvent(event);
  }

  protected emitBossImpactVfx(event: BossBurstEffect): void {
    showBossImpact(this, event);
    this.queueNetEvent(event);
  }

  protected drawPillarVfx(
    x: number, groundY: number, width: number, innerColor: number, outerColor: number, durationMs: number,
    style?: TelegraphStrikeStyle
  ): void {
    pillar(this, x, groundY, width, innerColor, outerColor, durationMs, style);
    this.queueNetEvent({ t: 'pillar', x: Math.round(x), gy: Math.round(groundY), w: width, inner: innerColor, outer: outerColor, dur: durationMs, style });
  }

  protected drawRingBurstVfxLocal(x: number, y: number, radius: number, color: number, durationMs: number): void {
    shockwave(this, x, y, radius, radius, color, durationMs);
  }

  protected drawRingBurstVfx(x: number, y: number, radius: number, color: number, durationMs: number): void {
    this.drawRingBurstVfxLocal(x, y, radius, color, durationMs);
    this.queueNetEvent({ t: 'ring', x: Math.round(x), y: Math.round(y), radius, color, dur: durationMs });
  }

  protected spawnPlayerProjectile(
    kind: 'dagger' | 'silver_bolt' | 'holy_orb' | 'holy_flask' | 'oil_flask',
    x: number,
    groundY: number,
    z: number,
    vx: number,
    vz: number,
    damage: number,
    piercing: boolean,
    vy = 0,
    undeadBonus = 1.0,
    ownerPlayer?: Player
  ): void {
    const proj = new Projectile(this, kind, true, x, groundY, z, vx, vz, damage, 1600, piercing, vy, undeadBonus);
    proj.ownerPlayer = ownerPlayer ?? this.player;
    if (kind === 'silver_bolt' || kind === 'holy_orb') {
      proj.weaponBurnDamage = proj.ownerPlayer.getEquippedWeapon().burnDamage;
    }
    this.projectiles.push(proj);
  }

  protected handlePlayerKnockdownBounce(p: Player, isFirstBounce: boolean): void {
    soundEngine.playBodyThud(isFirstBounce);
    this.queueNetEvent({ t: 'sfx', name: 'thud', arg: isFirstBounce ? 1 : 0 });
    this.drawGroundShockwaveEllipseVfx(
      p.x,
      p.groundY,
      isFirstBounce ? 44 : 26,
      isFirstBounce ? 16 : 10,
      0xdfd0be,
      isFirstBounce ? 260 : 180
    );
    if (isFirstBounce) {
      if (p === this.player) {
        this.cameras.main.shake(115, 0.006);
      }
      if (coopManager.isHost()) {
        this.queueNetEvent({ t: 'shake', dur: 110, inten: 0.005 });
      }
    }
  }

  protected spawnFlyingGoldToHud(worldX: number, worldY: number, amount: number, isForLocalHud = true): void {
    if (!this.scene?.isActive() || amount <= 0 || !this.goldText) return;

    if (!isForLocalHud) {
      // Teammate picked up gold: crisp world sparkle burst without rolling our own HUD counter
      this.spawnHitSparksLocal(worldX, worldY, 0xffe066, 8);
      return;
    }

    const cam = this.cameras.main;
    const startX = Phaser.Math.Clamp(worldX - cam.scrollX, 24, cam.width - 24);
    const startY = Phaser.Math.Clamp(worldY - cam.scrollY, 44, cam.height - 24);
    const targetX = this.goldText.x - Math.max(30, this.goldText.width * 0.45);
    const targetY = this.goldText.y;

    const coinCount = Phaser.Math.Clamp(Math.floor(3 + amount / 45), 3, 8);
    this.inFlightGoldTotal += amount;

    const resolved = resolvePickupVisual(this, 'gold', 'pickup_gold', 0.85);
    const tex = this.textures.get(resolved.textureKey);
    const srcH = Math.max(1, tex?.source?.[0]?.height ?? 32);
    const coinBaseScale = resolved.isExternal ? 20 / srcH : 0.78;
    const baseSlice = Math.floor(amount / coinCount);
    let remaining = amount;

    for (let i = 0; i < coinCount; i++) {
      const slice = i === coinCount - 1 ? remaining : baseSlice;
      remaining -= slice;

      const delay = i * 52;
      const duration = 460 + i * 26 + Math.round(Math.random() * 50);
      const spreadX = (i - (coinCount - 1) / 2) * 20 + (Math.random() - 0.5) * 26;
      const spreadY = -18 - Math.random() * 34;

      const c1x = Phaser.Math.Clamp(startX + spreadX * 1.55, 18, cam.width - 18);
      const c1y = Phaser.Math.Clamp(startY + spreadY - 48, 36, cam.height - 24);
      const c2x = Phaser.Math.Linear(c1x, targetX, 0.58) + spreadX * 0.42;
      const c2y = Math.max(18, Math.min(startY, targetY) + 34 - Math.random() * 38);

      const halo = this.add
        .circle(startX, startY, 10, 0xffe46b, 0.42)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScrollFactor(0)
        .setDepth(6108)
        .setVisible(false);

      const coin = this.add
        .image(startX, startY, resolved.textureKey)
        .setOrigin(0.5, 0.5)
        .setScale(coinBaseScale * 0.5)
        .setScrollFactor(0)
        .setDepth(6110)
        .setVisible(false);

      this.activeFlyingGoldCount++;
      let lastSparkT = -0.1;

      this.tweens.addCounter({
        from: 0,
        to: 1,
        delay,
        duration,
        ease: 'Sine.easeInOut',
        onStart: () => {
          if (coin.active) coin.setVisible(true);
          if (halo.active) halo.setVisible(true);
        },
        onUpdate: (tween) => {
          if (!coin.active || !halo.active) return;
          const t = tween.getValue() ?? 0;
          const u = 1 - t;
          const bx =
            u * u * u * startX +
            3 * u * u * t * c1x +
            3 * u * t * t * c2x +
            t * t * t * targetX;
          const by =
            u * u * u * startY +
            3 * u * u * t * c1y +
            3 * u * t * t * c2y +
            t * t * t * targetY;

          coin.setPosition(bx, by);
          halo.setPosition(bx, by);

          const spin = Math.cos(t * Math.PI * 5 + i * 0.9);
          const popScale =
            t < 0.18
              ? Phaser.Math.Linear(0.48, 1.22, t / 0.18)
              : Phaser.Math.Linear(1.16, 0.84, (t - 0.18) / 0.82);
          coin.setScale(coinBaseScale * popScale * (0.42 + 0.58 * Math.abs(spin)), coinBaseScale * popScale);
          halo.setScale(popScale * 1.05).setAlpha(0.32 + 0.22 * Math.abs(spin));

          // Golden sparkle trail along the flight arc
          if (t - lastSparkT >= 0.085 && t < 0.96) {
            lastSparkT = t;
            this.spawnUiGoldSparkle(bx + (Math.random() - 0.5) * 6, by + (Math.random() - 0.5) * 6);
          }
        },
        onComplete: () => {
          coin.destroy();
          halo.destroy();
          this.activeFlyingGoldCount = Math.max(0, this.activeFlyingGoldCount - 1);
          this.inFlightGoldTotal = Math.max(0, this.inFlightGoldTotal - slice);
          if (this.scene?.isActive()) {
            this.triggerGoldHudArrivalFx(targetX, targetY, i);
          }
        },
      });
    }
  }

  protected spawnUiGoldSparkle(x: number, y: number): void {
    if (!this.scene?.isActive()) return;
    const useSparkTex = this.textures.exists('fx_spark');
    const spark = useSparkTex
      ? this.add
          .image(x, y, 'fx_spark')
          .setTint(Math.random() < 0.45 ? 0xffffff : 0xffe46b)
          .setScale(0.45 + Math.random() * 0.35)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setScrollFactor(0)
          .setDepth(6106)
      : this.add
          .circle(x, y, 2.5 + Math.random() * 1.5, Math.random() < 0.45 ? 0xffffff : 0xffe46b, 0.9)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setScrollFactor(0)
          .setDepth(6106);

    this.tweens.add({
      targets: spark,
      x: x + (Math.random() - 0.5) * 14,
      y: y + (Math.random() - 0.5) * 14 - 4,
      scale: 0.08,
      alpha: 0,
      duration: 190 + Math.random() * 80,
      ease: 'Quad.easeOut',
      onComplete: () => spark.destroy(),
    });
  }

  protected triggerGoldHudArrivalFx(x: number, y: number, coinIdx: number): void {
    soundEngine.playCoinTick(coinIdx);

    // Mini golden shimmer burst at HUD GOLD text
    const ring = this.add
      .circle(x, y, 7, 0xffe875, 0.25)
      .setStrokeStyle(2, 0xfff3b0, 0.92)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScrollFactor(0)
      .setDepth(6120);
    this.tweens.add({
      targets: ring,
      scale: 2.35,
      alpha: 0,
      duration: 210,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
    for (let k = 0; k < 4; k++) {
      this.spawnUiGoldSparkle(x + (Math.random() - 0.5) * 18, y + (Math.random() - 0.5) * 10);
    }

    // Scale punch + golden flash on HUD GOLD text
    if (this.goldText?.active) {
      if (this.goldPunchTween) {
        this.goldPunchTween.stop();
        this.goldPunchTween = null;
      }
      this.goldFlashTimerMs = 190;
      this.goldText.setColor('#fff9be');
      this.goldText.setScale(1.34, 1.34);
      this.goldPunchTween = this.tweens.add({
        targets: this.goldText,
        scaleX: 1,
        scaleY: 1,
        duration: 165,
        ease: 'Back.easeOut',
        onComplete: () => {
          this.goldPunchTween = null;
        },
      });
    }
  }

  protected updateGoldRollingCounter(realDtSec: number): void {
    if (this.inFlightGoldTotal < 0) {
      this.inFlightGoldTotal = 0;
    }
    const target = Math.max(0, this.gold - this.inFlightGoldTotal);
    if (this.displayedGold < target) {
      const diff = target - this.displayedGold;
      const step = Math.max(95, diff * 7.8) * realDtSec;
      this.displayedGold = Math.min(target, this.displayedGold + step);
      if (target - this.displayedGold < 0.5) {
        this.displayedGold = target;
      }
    } else if (this.displayedGold > this.gold) {
      this.displayedGold = this.gold;
    }

    if (this.goldFlashTimerMs > 0) {
      this.goldFlashTimerMs = Math.max(0, this.goldFlashTimerMs - realDtSec * 1000);
      if (this.goldFlashTimerMs <= 0 && this.goldText?.active) {
        this.goldText.setColor('#f4c85d');
      }
    }
  }

  private breakPartyCombo(): void {
    this.merit.breakChain(true);
    this.comboCount = this.comboDecayMs = 0;
    this.comboText.setVisible(false);
  }

  private checkPartyWipe(player: Player): boolean {
    if (player.alive || this.stageEnded) return false;
    if (coopManager.isHost() && this.getAlivePartyMembers().length > 0) {
      const member = this.getPartyMemberByPlayer(player);
      const tag = member ? `P${member.slot + 1}` : '동료';
      this.spawnFloatingText(player.x, player.groundY - 96, `${tag} DOWN!`, '#ff5c72', '18px');
      this.showBanner(`${tag} 쓰러짐! 동료가 곁에 서면 현장 부활합니다!`, '#ff94a8', 2400);
      return false;
    }
    if (this.scene.key !== 'ArenaScene' && canArcadeContinue(this.continuesUsed)) {
      this.startContinueCountdown();
      return false;
    }
    this.finishStage(false);
    return true;
  }

  private ensureContinueUi(): void {
    if (this.continueOverlay) return;
    const { width, height } = this.scale;
    const backdrop = this.add.rectangle(width / 2, height / 2, width, height, 0x05020a, 0.72).setScrollFactor(0);
    const panel = this.add.rectangle(width / 2, height / 2, 480, 266, 0x150a18, 0.96).setStrokeStyle(2.5, 0xf2c14e);
    const title = this.add
      .text(width / 2, height / 2 - 96, 'CONTINUE ?', {
        fontFamily: UI_FONT, fontSize: '28px', fontStyle: 'bold', color: '#ffe57a', stroke: '#2c0814', strokeThickness: 5,
      })
      .setOrigin(0.5);
    this.continueNumText = this.add
      .text(width / 2, height / 2 - 34, '10', {
        fontFamily: UI_FONT, fontSize: '54px', fontStyle: 'bold', color: '#ffcf6b', stroke: '#2b0612', strokeThickness: 6,
      })
      .setOrigin(0.5);
    this.continueMetaText = this.add
      .text(width / 2, height / 2 + 24, '', {
        fontFamily: UI_FONT, fontSize: '12.5px', fontStyle: 'bold', color: '#e2cfd9',
      })
      .setOrigin(0.5);

    const btnContinue = this.add
      .rectangle(width / 2 - 108, height / 2 + 78, 196, 44, 0x521930, 0.96)
      .setStrokeStyle(2, 0xffd559)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.confirmArcadeContinue());
    const txtContinue = this.add
      .text(width / 2 - 108, height / 2 + 78, '▶ 이어하기 [Enter/J]', {
        fontFamily: UI_FONT, fontSize: '14px', fontStyle: 'bold', color: '#ffeb99',
      })
      .setOrigin(0.5);

    const btnGiveUp = this.add
      .rectangle(width / 2 + 108, height / 2 + 78, 196, 44, 0x1b1224, 0.96)
      .setStrokeStyle(2, 0x7a5275)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.declineArcadeContinue());
    const txtGiveUp = this.add
      .text(width / 2 + 108, height / 2 + 78, '포기 [Esc]', {
        fontFamily: UI_FONT, fontSize: '14px', fontStyle: 'bold', color: '#d8c4d8',
      })
      .setOrigin(0.5);

    this.continueBtnRects = [btnContinue, btnGiveUp];
    this.continueBtnTexts = [txtContinue, txtGiveUp];
    this.continueOverlay = this.add
      .container(0, 0, [backdrop, panel, title, this.continueNumText, this.continueMetaText, btnContinue, txtContinue, btnGiveUp, txtGiveUp])
      .setScrollFactor(0)
      .setDepth(7500)
      .setVisible(false);
  }

  private refreshContinueVisuals(secondsLeft: number, creditsLeft: number, guestMode = false): void {
    this.continueNumText?.setText(String(secondsLeft)).setColor(secondsLeft <= 3 ? '#ff596c' : '#ffcf6b');
    this.continueMetaText?.setText(
      guestMode
        ? `남은 크레딧 ${creditsLeft}/${MAX_ARCADE_CONTINUES} · 호스트의 결정을 기다리는 중...`
        : `남은 크레딧 ${creditsLeft}/${MAX_ARCADE_CONTINUES}  ·  사용 시 1CC 해제 & 점수 15% 차감`
    );
    this.continueBtnRects.forEach((r, i) => {
      r.setVisible(!guestMode);
      const focused = i === this.continueSelected;
      r.setStrokeStyle(focused ? 3 : 1.5, focused ? 0xffd559 : 0x6b5075);
      r.setFillStyle(focused ? (i === 0 ? 0x5c1a34 : 0x351e45) : 0x1b1224, 0.96);
    });
    this.continueBtnTexts.forEach((t, i) => {
      t.setVisible(!guestMode);
      const focused = i === this.continueSelected;
      t.setColor(focused ? '#ffeb99' : '#bda8c4');
    });
  }

  private startContinueCountdown(): void {
    if (this.continueActive || this.stageEnded) return;
    this.continueActive = true;
    this.continueCountdownMs = CONTINUE_COUNTDOWN_SEC * 1000;
    this.continueLastSec = CONTINUE_COUNTDOWN_SEC;
    this.continueSelected = 0;
    if (this.ringMenu.isOpen()) this.ringMenu.closeMenu();
    if (this.helpOpen) {
      this.helpOpen = false;
      this.helpOverlay.setVisible(false);
      this.refreshBadges();
    }
    this.ensureContinueUi();
    this.refreshContinueVisuals(CONTINUE_COUNTDOWN_SEC, MAX_ARCADE_CONTINUES - this.continuesUsed);
    this.continueOverlay?.setVisible(true);
    soundEngine.playMenuOpen();
  }

  private confirmArcadeContinue(): void {
    if (!this.continueActive || coopManager.isGuest()) return;
    this.continueActive = false;
    this.continueOverlay?.setVisible(false);
    this.continuesUsed++;
    this.score = applyContinueScorePenalty(this.score, this.continuesUsed);

    for (const proj of this.projectiles) {
      if (!proj.fromPlayer) proj.destroy();
    }
    this.projectiles = this.projectiles.filter((p) => p.active);

    for (const m of this.partyMembers) {
      if (!m.player.alive) m.player.revive(m.player.maxHp);
      else m.player.heal(m.player.maxHp);
      m.player.invulnTimer = Math.max(m.player.invulnTimer, 3200);
      m.player.eclipse.restore(SEGMENT * 2, m.player.eclipse.activeMs);
      if (m.player === this.player) m.score = this.score;
    }

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dir: 1 | -1 = e.x >= this.player.x ? 1 : -1;
      if (e.takeDamage(8, dir, 220, 180, 550)) this.onEnemyKilled(e);
    }

    soundEngine.playTreasureFanfare();
    this.cameras.main.flash(320, 255, 232, 160);
    this.drawGroundShockwaveEllipseVfx(this.player.x, this.player.groundY, 175, 68, 0xffe478, 420);
    this.spawnFloatingText(this.player.x, this.player.groundY - 96, 'CONTINUE DROP-IN!', '#ffe878', '20px');
    this.showBanner(`컨티뉴 사용 (${this.continuesUsed}/${MAX_ARCADE_CONTINUES}) — 부활! (1CC 해제)`, '#ffce66', 2300);
    this.refreshHud();
  }

  private declineArcadeContinue(): void {
    if (!this.continueActive || coopManager.isGuest()) return;
    this.continueActive = false;
    this.continueOverlay?.setVisible(false);
    this.finishStage(false);
  }

  protected applyDamageToPlayer(
    damage: number,
    sourceX: number,
    knockX: number,
    launchZ: number,
    targetPlayer: Player = this.player,
    effects: { burn?: boolean; magic?: boolean; unblockable?: boolean } = {}
  ): boolean {
    if (this.stageEnded || this.bossDefeated) return false;
    const dmgScale = difficultyConfig(this.runDifficulty).enemyDamageMult;
    damage = scaleStat(damage, dmgScale);
    const outcome = targetPlayer.takeDamage(damage, sourceX, knockX, launchZ, effects.magic, effects.unblockable);
    if (outcome === 'hit' || outcome === 'armor') {
      this.breakPartyCombo();
      if (effects.burn && targetPlayer.alive && !targetPlayer.awakened) {
        if (!targetPlayer.isBurning()) {
          this.spawnFloatingText(targetPlayer.x, targetPlayer.groundY - targetPlayer.z - 109, '화상!  성수로 정화', '#ffab57', '15px');
        }
        targetPlayer.applyBurn();
      }
    }
    const isLocal = targetPlayer === this.player;
    const targetMember = this.getPartyMemberByPlayer(targetPlayer);

    if (outcome === 'evaded') {
      if (this.evadeTextCooldownMs <= 0) {
        this.evadeTextCooldownMs = 300;
        this.spawnFloatingText(targetPlayer.x, targetPlayer.groundY - targetPlayer.z - 80, 'EVADE!', '#96f0ff', '14px');
      }
      return false;
    } else if (outcome === 'armor') {
      this.spawnFloatingText(
        targetPlayer.x,
        targetPlayer.groundY - 86,
        `SUPER ARMOR -${targetPlayer.lastTakenDamage}`,
        '#ffaa44',
        '15px'
      );
      this.spawnHitSparks(targetPlayer.x, targetPlayer.groundY - 40, 0xff5a26, 8);
      if (isLocal && !this.fate.playing) this.cameras.main.shake(90, 0.0045);
      this.checkPartyWipe(targetPlayer);
      return true;
    } else if (outcome === 'guarded') {
      this.spawnFloatingText(targetPlayer.x, targetPlayer.groundY - 82, 'GUARD', '#8cd4ff', '14px');
      this.spawnHitSparks(targetPlayer.x + targetPlayer.facing * 20, targetPlayer.groundY - 40, 0x8cd4ff, 6);
      this.checkPartyWipe(targetPlayer);
      return false;
    } else if (outcome === 'hit') {
      const isHeavyKd = targetPlayer.isKnockedDown();
      if (isLocal && !this.fate.playing) {
        this.cameras.main.shake(isHeavyKd ? 195 : 150, isHeavyKd ? 0.011 : 0.008);
      }
      if (targetMember) {
        targetMember.comboCount = 0;
      }
      if (isHeavyKd) {
        this.spawnHitSparks(targetPlayer.x, targetPlayer.groundY - 40, 0xff7b42, 10);
      }
      this.spawnFloatingText(
        targetPlayer.x,
        targetPlayer.groundY - 82,
        `-${damage}`,
        isHeavyKd ? '#ff4258' : '#ff5c72',
        isHeavyKd ? '20px' : '18px'
      );
      this.checkPartyWipe(targetPlayer);
      return true;
    }
    return false;
  }

  protected onEnemyKilled(enemy: Enemy, killer?: PartyMemberState): void {
    if (enemy.enemyType === 'spore_mite') {
      this.sporeClouds.emit(enemy.x, enemy.groundY, this.encounter?.kind === 'spores');
    }
    this.encounter?.kill(enemy, this.enemies, this.createGimmickCallbacks());
    this.kills++;
    this.score += enemy.scoreValue;
    if (killer && killer.player !== this.player) {
      killer.kills++;
      killer.score += enemy.scoreValue;
    } else {
      const localM = this.getLocalPartyMember();
      if (localM) {
        localM.kills = this.kills;
        localM.score = this.score;
      }
    }
    this.awardHeroXp(killer ?? this.getLocalPartyMember(), XP_REWARDS.regularKill);
    this.spawnHitSparks(enemy.x, enemy.groundY - 36, 0xff5268, 12);

    // Cleric Passive (영혼 정화 / Soul Reap): auto-heal +4 HP on kill (+6 HP on undead kill)!
    const clericMember = killer ?? this.getLocalPartyMember();
    if (clericMember && clericMember.classId === 'cleric' && clericMember.player.alive) {
      const reapAmt = enemy.isUndead ? 6 : 4;
      const healed = clericMember.player.heal(reapAmt);
      if (healed > 0) {
        soundEngine.playHeal();
        this.queueNetEvent({ t: 'sfx', name: 'heal' });
        this.spawnHitSparks(clericMember.player.x, clericMember.player.groundY - 44, 0xd89eff, 6);
        this.spawnFloatingText(
          clericMember.player.x,
          clericMember.player.groundY - 86,
          `+${healed} HP (${enemy.isUndead ? '영혼 정화' : '정화'})`,
          '#8effb8',
          '13px'
        );
      }
    }

    // Shadow Thief killed before escaping -> drops ALL stolen loot back + bonus treasure!
    if (enemy.enemyType === 'shadow_thief') {
      soundEngine.playTreasureFanfare();
      this.spawnFloatingText(enemy.x, enemy.getLabelY(), '도적 처치! 보물 회수!', '#ffe875', '18px');
      if (enemy.stolenGold > 0) {
        this.pickups.push(new FieldPickup(this, 'gold', enemy.x - 24, enemy.groundY, { goldValue: enemy.stolenGold }));
      }
      if (enemy.stolenItemId) {
        const dropMap: Record<RingItemId, PickupType> = {
          dagger: 'dagger_pack',
          holy_water: 'holy_water_pack',
          burning_oil: 'oil_pack',
          potion: 'potion_pack',
          magic_scroll: 'scroll',
        };
        this.pickups.push(new FieldPickup(this, dropMap[enemy.stolenItemId], enemy.x + 24, enemy.groundY));
      }
      this.pickups.push(new FieldPickup(this, 'gold', enemy.x, enemy.groundY + 14, { goldValue: 180 }));
      this.pickups.push(new FieldPickup(this, 'meat', enemy.x + 36, enemy.groundY - 8));
    } else {
      const roll = Math.random();
      if (roll < 0.26) {
        this.pickups.push(new FieldPickup(this, 'gold', enemy.x, enemy.groundY));
      } else if (roll < 0.37) {
        this.pickups.push(new FieldPickup(this, 'meat', enemy.x, enemy.groundY));
      } else if (roll < 0.44) {
        this.pickups.push(new FieldPickup(this, 'scroll', enemy.x, enemy.groundY));
      }
    }

    if (!this.dyingEnemies.includes(enemy)) {
      this.dyingEnemies.push(enemy);
    }

    // Dead enemies leave the simulation immediately. Carry their last impulse
    // through a short visual arc without moving their drops or hitboxes.
    const { x, groundY, z, vx, vz, sprite, shadow } = enemy;
    const endX = Phaser.Math.Clamp(x + vx * 0.32, this.arenaMinX + 18, this.arenaMaxX - 18);
    const height = Math.min(58, Math.abs(vx) * 0.14 + Math.max(0, vz) * 0.09);
    this.tweens.addCounter({
      from: 0, to: 1, duration: 440, delay: 64,
      onUpdate: tween => {
        const t = tween.getValue() ?? 0;
        const px = Phaser.Math.Linear(x, endX, 1 - (1 - t) ** 2);
        const lift = z * (1 - t) + 4 * height * t * (1 - t);
        if (t > 0.09) sprite.clearTint();
        sprite.setPosition(px, groundY - lift).setAngle(Math.sign(vx) * 26 * Math.sin(t * Math.PI));
        sprite.setAlpha(1 - t * t);
        shadow.setX(px).setAlpha(0.5 * (1 - t));
      },
    });

    this.tweens.add({
      targets: enemy.getHpBarObjects(),
      alpha: 0,
      delay: 280,
      duration: 260,
      onComplete: () => {
        const idx = this.dyingEnemies.indexOf(enemy);
        if (idx >= 0) this.dyingEnemies.splice(idx, 1);
        enemy.destroy();
      },
    });
  }

  protected clearRemainingHostilesOnBossDefeat(): void {
    this.sporeClouds.clear();
    this.drawRouteEffects([], 0);
    // 1. Arcade D&D chain-vanquish all surviving minions
    const remainingEnemies = this.enemies.slice();
    this.enemies = [];
    this.pendingSpawns = 0;
    remainingEnemies.forEach((enemy, idx) => {
      if (!enemy.alive) return;
      enemy.forceVanquish();
      if (!this.dyingEnemies.includes(enemy)) {
        this.dyingEnemies.push(enemy);
      }
      this.kills++;
      this.score += enemy.scoreValue;
      const ex = enemy.x;
      const ey = enemy.groundY - 36;
      this.time.delayedCall(idx * 90, () => {
        if (!this.scene.isActive()) return;
        this.spawnHitSparks(ex, ey, 0xffb85c, 14);
        this.spawnFloatingText(ex, ey - 28, `+${enemy.scoreValue}`, '#ffe285', '15px');
        this.tweens.add({
          targets: [enemy.sprite, enemy.shadow],
          alpha: 0,
          duration: 360,
        });
        this.tweens.add({
          targets: enemy.getHpBarObjects(),
          alpha: 0,
          delay: 180,
          duration: 220,
          onComplete: () => {
            const dIdx = this.dyingEnemies.indexOf(enemy);
            if (dIdx >= 0) this.dyingEnemies.splice(dIdx, 1);
            enemy.destroy();
          },
        });
      });
    });

    // 2. Erase all enemy/boss projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      if (!proj.fromPlayer) {
        if (proj.active) {
          this.spawnHitSparks(proj.x, proj.groundY - proj.z, 0xffd28a, 8);
          proj.destroy();
        }
        this.projectiles.splice(i, 1);
      }
    }

    // 3. Cancel all pending boss strike telegraphs
    for (const task of this.strikeTasks) {
      task.gfx.destroy();
    }
    this.strikeTasks = [];

    // 4. Disarm & destroy all stage floor hazards / traps & gimmicks
    for (const hazard of this.hazards) {
      hazard.destroy();
    }
    this.hazards = [];
    for (const gimmick of this.gimmicks) {
      gimmick.destroy();
    }
    this.gimmicks = [];
    this.dynamicEvents?.destroy();
    this.dynamicEvents = null;
  }

  protected createGuardians(x: number, groundY: number, callbacks: BossCallbacks): SecretMidBoss {
    if (this.guardianStageId !== 'stage2b') return new SecretMidBoss(this, this.guardianStageId, x, groundY, callbacks);
    const makeTwin = (azure: boolean, px: number, py: number): SecretMidBoss => {
      const statue = new SecretMidBoss(this, 'stage2b', px, py, {
        ...callbacks,
        // Test each player against the attacker, even if it isn't the primary HUD target.
        onBossMeleeHit: (damage, knock, launch) => {
          const diving = statue.getCurrentPatternName() === 'sky_dive';
          for (const { player } of this.getAlivePartyMembers()) {
            if (Math.abs(player.x - statue.x) <= (diving ? GARGOYLE.radiusX : 104) &&
                Math.abs(player.groundY - statue.groundY) <= (diving ? GARGOYLE.radiusY : 48) && player.z < 48) {
              this.applyDamageToPlayer(damage, statue.x, knock, launch, player);
            }
          }
        },
      }, azure);
      if (azure && px > GARGOYLE.perchX) statue.facing = 1;
      statue.syncArtwork();
      return statue;
    };
    this.gargoyleAmbush = { clock: new GargoyleAmbush(), join: (px, py) => makeTwin(true, px, py) };
    this.gargoyleEntrance = new GargoyleEntrance(this, this.isSecretRoomScene);
    return makeTwin(false, 485, 438);
  }

  private updateGargoyleAmbush(dtMs: number): void {
    if (!this.gargoyleAmbush) return;
    const { clock, join } = this.gargoyleAmbush;
    const target = this.getNearestAlivePlayer(GARGOYLE.perchX, GARGOYLE.perchY);
    const landed = clock.update(dtMs, this.boss ? this.boss.hp / this.boss.maxHp : 0, target, this.boss?.x);
    if (!clock.cue) return;
    this.gargoyleEntrance?.sync(landed ? undefined : clock.cue);
    if (!landed) return;
    const sentinel = join(clock.cue.x, clock.cue.y);
    this.applyDifficultyToBoss(sentinel);
    this.queueNetEvent({ t: 'sfx', name: 'slam' });
    this.gargoyleAmbush = undefined;
    if (this.boss) this.secondBoss = sentinel;
    else {
      this.boss = sentinel;
      this.bossMeter.name.setText(sentinel.displayNameKo);
      this.bossHudShown = true;
    }
    this.showBanner('창공의 가고일 감시자 난입!', '#8eeaff', 1300);
  }

  protected onBossDefeated(): void {
    if (!this.boss || this.bossDefeated) return;
    if (this.secondBoss || this.gargoyleAmbush) {
      const firstFell = !this.boss.alive || this.boss.hp <= 0;
      if (!firstFell && (!this.secondBoss || (this.secondBoss.alive && this.secondBoss.hp > 0))) return;
      const fallen = firstFell ? this.boss : this.secondBoss!;
      if (firstFell) this.boss = this.secondBoss;
      this.secondBoss = null;
      this.kills++;
      this.score += fallen.scoreValue;
      this.drawRingBurstVfx(fallen.x, fallen.groundY - 55, 100, fallen.hudBarColorPhase1, 370);
      this.spawnFloatingText(fallen.x, fallen.groundY - 94, '+' + fallen.scoreValue + ' PT', '#ffde9e', '18px');
      fallen.destroy();
      // The red guardian can be killed before the incoming dive lands.
      if (!this.boss) return;
      this.bossMeter.name.setText(this.boss.displayNameKo);
      if (this.boss.alive && this.boss.hp > 0) {
        soundEngine.playBossSlam();
        this.showBanner('남은 수문장   ◆   ' + this.boss.displayNameKo, '#ffdc96', 1450);
        return;
      }
    }
    this.finishBossEncounter();
  }

  protected finishBossEncounter(): void {
    if (this.bossDefeated || this.resultTransitionStarted) return;
    if (this.stageEnded && this.getAlivePartyMembers().length === 0) return;

    const def = this.stageDef;
    const dyingBoss = this.boss;
    this.bossDefeated = true;
    this.stageEnded = true;
    this.waveActive = false;
    this.pendingSpawns = 0;

    if (this.ringMenu.isOpen()) {
      this.ringMenu.closeMenu();
    }
    if (this.helpOpen) {
      this.helpOpen = false;
      this.helpOverlay.setVisible(false);
      this.refreshBadges();
    }

    for (const m of this.partyMembers) {
      m.player.invulnTimer = Math.max(m.player.invulnTimer, 5000);
      if (m.player.alive) m.player.cleanseStatus();
    }
    this.clearRemainingHostilesOnBossDefeat();

    const diffCfg = difficultyConfig(this.runDifficulty);
    const bossScore = dyingBoss ? dyingBoss.scoreValue : scaleStat(3000, diffCfg.scoreMult);
    this.kills++;
    this.score += bossScore;
    this.stageClearBaseScore = this.score;
    this.stageClearBonus = scaleStat(def.clearBonusScore, diffCfg.scoreMult);
    const hpRatio = Phaser.Math.Clamp(this.player.hp / Math.max(1, this.player.maxHp), 0, 1);
    this.stageHpBonus = scaleStat(Math.round(hpRatio * 1500), diffCfg.scoreMult);
    this.stageBossGoldBonus = scaleStat(def.bossGoldBonus, diffCfg.goldMult);
    this.score += this.stageClearBonus + this.stageHpBonus;
    this.gold += this.stageBossGoldBonus;
    // Grant boss gold & clear score bonus to all co-op party members so each can shop individually
    for (const m of this.partyMembers) {
      if (m.player === this.player) {
        m.gold = this.gold;
        m.score = this.score;
        m.kills = this.kills;
      } else {
        m.gold += this.stageBossGoldBonus;
        m.score += bossScore + this.stageClearBonus;
      }
    }

    const isFinalStage = def.id === 'stage5';
    this.hitstopMs = isFinalStage ? 180 : 140;
    this.bossDefeatSlowmoMs = isFinalStage ? 1650 : 1150;
    this.crimsonTarget = isFinalStage ? 0.0 : 0.05;
    soundEngine.playBossSlam();
    soundEngine.playBossRoar();
    this.cameras.main.flash(isFinalStage ? 650 : 500, 255, 228, 185);
    this.cameras.main.shake(isFinalStage ? 680 : 520, isFinalStage ? 0.021 : 0.018);
    this.showBanner(`${def.stageCode} CLEAR — ${def.bossNameKo} 격파!`, '#ffe680', isFinalStage ? 1700 : 2200);

    const bx = dyingBoss ? dyingBoss.x : this.player.x + 80;
    const by = dyingBoss ? dyingBoss.groundY - 56 : this.player.groundY - 56;
    this.spawnFloatingText(bx, by - 44, `+${bossScore} PTS`, '#ffe47a', '20px');
    this.spawnFloatingText(bx, by - 16, `+${this.stageBossGoldBonus} G`, '#ffd25a', '17px');
    this.spawnFlyingGoldToHud(bx, by, this.stageBossGoldBonus, true);
    this.queueNetEvent({
      t: 'gold_fly',
      x: Math.round(bx),
      y: Math.round(by),
      amount: this.stageBossGoldBonus,
      slot: -1,
    });

    const explosionCount = isFinalStage ? 8 : 5;
    for (let i = 0; i < explosionCount; i++) {
      this.time.delayedCall(i * 190, () => {
        if (!this.scene.isActive()) return;
        if (isFinalStage && i % 2 === 1) soundEngine.playBossSlam();
        this.spawnHitSparks(
          bx + (Math.random() - 0.5) * 110,
          by + (Math.random() - 0.5) * 86,
          i % 2 === 0 ? 0xffb347 : 0xffe88a,
          isFinalStage ? 22 : 18
        );
      });
    }

    // Final Stage 4 True Ending Transition Sequence: Blood Eclipse fades away & Golden Dawn rises!
    if (isFinalStage) {
      this.time.delayedCall(1250, () => {
        if (!this.scene.isActive()) return;
        const { width, height } = this.scale;
        const fx = getArcadePostFX(this.cameras.main);
        if (fx) {
          fx.setThemeColors([1.0, 0.85, 0.52], [0.95, 0.62, 0.28]);
          fx.crimsonIntensity = 0.08;
        }
        const dawnVeil = this.add
          .rectangle(width / 2, height / 2, width, height, 0xffe29e, 0)
          .setScrollFactor(0)
          .setDepth(6400);
        this.tweens.add({
          targets: dawnVeil,
          alpha: 0.58,
          duration: 1850,
          ease: 'Sine.easeInOut',
        });
        this.add
          .particles(0, 0, 'fx_soul_mote', {
            x: { min: 0, max: width },
            y: { min: 80, max: height },
            speedX: { min: -12, max: 12 },
            speedY: { min: -60, max: -22 },
            alpha: { start: 0.9, end: 0 },
            scale: { start: 1.4, end: 0.3 },
            lifespan: 2400,
            frequency: 45,
            tint: [0xfff4b8, 0xffd066, 0xffa85c],
          })
          .setScrollFactor(0)
          .setDepth(6410);
        soundEngine.playHeal();
        this.showBanner('붉은 일식이 걷히고 찬란한 여명이 밝아옵니다...', '#fff4c2', 1900);
      });
    }

    if (dyingBoss) {
      dyingBoss.alive = false;
      dyingBoss.hp = 0;
      this.tweens.add({
        targets: [dyingBoss.sprite, dyingBoss.shadow],
        alpha: 0,
        duration: isFinalStage ? 1500 : 1200,
        onComplete: () => {
          dyingBoss.destroy();
          if (this.boss === dyingBoss) {
            this.boss = null;
          }
        },
      });
    }

    this.pendingResultVictory = true;
    this.resultTransitionTimerMs = isFinalStage ? 3300 : 2150;
  }

  protected finishStage(victory: boolean): void {
    if (this.resultTransitionStarted) return;
    this.stageEnded = true;
    if (this.ringMenu.isOpen()) {
      this.ringMenu.closeMenu();
    }
    this.pendingResultVictory = victory;
    this.resultTransitionTimerMs = victory ? 100 : 1200;
  }

  private restoreVitals(player: Player, carry: CarryoverState): void {
    player.ignisGear = carry.ignisGear;
    player.maxHp = Math.max(player.maxHp, carry.maxHp);
    player.lastStand = carry.lastStand ?? 'ready';
    player.alive = carry.hp > 0;
    player.hp = !player.alive ? 0 : player.awakened ? 1 : Math.min(carry.hp, player.maxHp);
    player.trailHp = player.hp;
    player.clearKnockdownState();
    player.cleanseStatus();
    if (!player.alive) player.playAnim('down', false);
  }

  protected buildCarryoverState(elapsedSeconds: number, recoverHpBonus = true): CarryoverState {
    // Stage clear bonus: restore 25% of maxHp upon clearing a stage (revive at 50% if downed in co-op!)
    const baseHp = this.player.alive ? this.player.hp : 0;
    const recoveredHp = recoverHpBonus
      ? this.player.alive
        ? Math.min(this.player.maxHp, baseHp + Math.round(this.player.maxHp * 0.25))
        : Math.max(1, Math.round(this.player.maxHp * 0.5))
      : baseHp;
    return {
      classId: this.classId,
      hp: recoveredHp,
      lastStand: recoverHpBonus ? undefined : this.player.lastStand,
      eclipsePoints: this.player.eclipse.points,
      specialRatio: this.player.getSpecialReadyRatio(),
      maxHp: this.player.maxHp,
      score: this.score,
      gold: this.gold,
      kills: this.kills,
      maxCombo: this.maxCombo,
      elapsedSeconds,
      ringSlots: this.ringMenu.getItemSlots(),
      spellCooldownsMs: this.classId === 'mage' ? [...this.player.spellCooldownsMs] : undefined,
      hpUpgradesPurchased: this.hpUpgradesPurchased,
      charms: [...this.player.charms],
      ignisGear: recoverHpBonus && this.player.ignisGear === 'spent_shield' ? 'sun_shield' : this.player.ignisGear,
      unlockedSkills: this.player.getUnlockedSkills(),
      ownedWeapons: [...this.ownedWeapons],
      equippedWeaponId: this.equippedWeaponId,
      heroLevel: this.player.heroLevel,
      heroXp: this.player.heroXp,
      midBossClears: [...this.midBossClears],
      cursedSwings: this.player.cursedSwings,
      difficulty: this.runDifficulty,
      continuesUsed: this.continuesUsed,
      dragonSlain: this.dragonSlain || undefined,
    };
  }

  protected buildAllPartyCarryovers(elapsedSeconds: number, recoverHpBonus = true): Record<number, CarryoverState> {
    const map: Record<number, CarryoverState> = {};
    for (const m of this.partyMembers) {
      if (m.player === this.player) {
        map[m.slot] = this.buildCarryoverState(elapsedSeconds, recoverHpBonus);
      } else {
        const alive = m.player.alive;
        const recoveredHp = recoverHpBonus
          ? alive
            ? Math.min(m.player.maxHp, m.player.hp + Math.round(m.player.maxHp * 0.25))
            : Math.max(1, Math.round(m.player.maxHp * 0.5))
          : alive ? m.player.hp : 0;
        map[m.slot] = {
          classId: m.classId,
          hp: recoveredHp,
          lastStand: recoverHpBonus ? undefined : m.player.lastStand,
          eclipsePoints: m.player.eclipse.points,
          specialRatio: m.player.getSpecialReadyRatio(),
          maxHp: m.player.maxHp,
          score: m.score,
          gold: m.gold,
          kills: m.kills,
          maxCombo: m.maxCombo,
          elapsedSeconds,
          ringSlots: m.ringItems.map((s) => ({ id: s.id, count: s.count })),
          spellCooldownsMs: m.classId === 'mage' ? [...m.player.spellCooldownsMs] : undefined,
          hpUpgradesPurchased: m.hpUpgradesPurchased,
          charms: [...m.player.charms],
          ignisGear: recoverHpBonus && m.player.ignisGear === 'spent_shield' ? 'sun_shield' : m.player.ignisGear,
          unlockedSkills: m.player.getUnlockedSkills(),
          ownedWeapons: [...m.ownedWeapons],
          equippedWeaponId: m.equippedWeaponId,
          heroLevel: m.player.heroLevel,
          heroXp: m.player.heroXp,
          midBossClears: [...this.midBossClears],
          cursedSwings: m.player.cursedSwings,
          difficulty: this.runDifficulty,
          continuesUsed: this.continuesUsed,
          dragonSlain: this.dragonSlain || undefined,
        };
      }
    }
    return map;
  }

  protected enterSecretRoom(door: SecretDoorNode): void {
    if (this.secretRoomEntering || door.cleared || this.waveActive || this.stageEnded) return;
    if (coopManager.isGuest()) return;
    this.secretRoomEntering = true;
    door.promptContainer.setVisible(false);
    if (this.ringMenu.isOpen()) {
      this.ringMenu.closeMenu();
    }
    for (const m of this.partyMembers) {
      m.player.vx = 0;
      m.player.vy = 0;
    }
    soundEngine.playDoorEnter();

    const elapsedSoFar = this.carriedElapsedSeconds + this.stageElapsedSec;
    const snapshot = this.buildCarryoverState(elapsedSoFar, false);
    if (coopManager.isHost()) {
      const partyCarryovers = this.buildAllPartyCarryovers(elapsedSoFar, false);
      coopManager.partyCarryovers = partyCarryovers;
      coopManager.broadcastFromHost({
        kind: 'enter_secret_room',
        parentSceneKey: this.scene.key,
        stageId: this.stageDef.id,
        doorDef: door.def,
        partyCarryovers,
      });
    }

    this.cameras.main.fadeOut(240, 8, 4, 14);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (!this.scene.isActive()) return;
      this.scene.setVisible(false);
      this.scene.pause(this.scene.key);
      this.scene.launch('SecretRoomScene', {
        parentSceneKey: this.scene.key,
        stageId: this.stageDef.id,
        doorDef: door.def,
        carryover: snapshot,
      });
    });
  }

  public returnFromSecretRoom(updated: CarryoverState, clearedDoorId: string): void {
    this.midBossClears = new Set(updated.midBossClears);
    this.restoreVitals(this.player, updated);
    this.player.equipCharms(updated.charms);
    this.player.setHeroProgress(updated.heroLevel, updated.heroXp, updated.cursedSwings);
    this.player.dragonSlain = Boolean(updated.dragonSlain || this.dragonSlain);
    this.player.eclipse.restore(updated.eclipsePoints);
    this.player.restoreSpecialCharge(updated.specialRatio);
    this.player.restoreSpellCooldowns(updated.spellCooldownsMs);
    this.score = updated.score;
    this.gold = updated.gold;
    this.displayedGold = this.gold;
    this.inFlightGoldTotal = 0;
    this.activeFlyingGoldCount = 0;
    this.kills = updated.kills;
    this.maxCombo = Math.max(this.maxCombo, updated.maxCombo);
    this.hpUpgradesPurchased = updated.hpUpgradesPurchased ?? this.hpUpgradesPurchased;

    if (updated.unlockedSkills) {
      updated.unlockedSkills.forEach((sk) => this.player.unlockSkill(sk));
    }
    if (updated.ownedWeapons) {
      this.ownedWeapons = Array.from(new Set<WeaponId>(['iron_default', ...updated.ownedWeapons]));
    }
    if (updated.equippedWeaponId && this.ownedWeapons.includes(updated.equippedWeaponId)) {
      this.equippedWeaponId = updated.equippedWeaponId;
      this.player.equipWeapon(this.equippedWeaponId);
    }
    this.ringMenu.setItemCounts(updated.ringSlots);
    this.ringMenu.syncWeapons(this.ownedWeapons, this.equippedWeaponId, this.classId);

    // Sync co-op teammates returning from Secret Room together
    if (coopManager.isHost()) {
      for (const m of this.partyMembers) {
        if (m.player === this.player) continue;
        const mc = coopManager.partyCarryovers[m.slot];
        if (mc) {
          this.restoreVitals(m.player, mc);
          m.player.equipCharms(mc.charms);
          m.player.setHeroProgress(mc.heroLevel, mc.heroXp, mc.cursedSwings);
          m.player.eclipse.restore(mc.eclipsePoints);
          m.player.restoreSpecialCharge(mc.specialRatio);
          m.player.restoreSpellCooldowns(mc.spellCooldownsMs);
          m.gold = mc.gold;
          m.score = mc.score;
          m.kills = mc.kills;
          m.ownedWeapons = Array.from(new Set<WeaponId>(['iron_default', ...(mc.ownedWeapons ?? [])]));
          if (mc.equippedWeaponId && m.ownedWeapons.includes(mc.equippedWeaponId)) {
            m.equippedWeaponId = mc.equippedWeaponId;
            m.player.equipWeapon(m.equippedWeaponId);
          }
          mc.ringSlots.forEach((rs) => {
            const sl = m.ringItems.find((it) => it.id === rs.id);
            if (sl) sl.count = Phaser.Math.Clamp(rs.count, 0, sl.maxCount);
          });
        }
      }
    }

    // Mark the door as CLEARED and position party cleanly in front of it
    const door = this.secretDoors.find((d) => d.def.id === clearedDoorId);
    if (door) {
      door.cleared = true;
      door.art.setState('sealed');
      door.promptContainer.setVisible(false);
      this.partyMembers.forEach((m, i) => {
        m.player.x = door.def.x + (i === 0 ? 0 : (i % 2 === 1 ? -28 : 28) * Math.ceil(i / 2));
        m.player.groundY = (door.def.id === 'cache_floor' ? hatchY : 348) + (i % 2) * 14;
        m.player.z = 0;
        m.player.vx = 0;
        m.player.vy = 0;
        m.player.vz = 0;
        m.player.syncVisuals();
      });
    }

    this.secretRoomEntering = false;
    this.secretDoorCooldownMs = 500;
    this.input.keyboard?.resetKeys();

    // Restore main stage audio & PostFX lighting theme
    soundEngine.playBgm(this.stageDef.stageBgm);
    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      const fx = getArcadePostFX(this.cameras.main);
      if (fx) {
        fx.crtEnabled = Boolean(this.registry.get('crtEnabled'));
        fx.crimsonIntensity = this.crimsonTarget;
        fx.setThemeColors(this.stageDef.lightColorRgb, this.stageDef.vignetteColorRgb);
      }
    }

    this.scene.setVisible(true);
    this.scene.resume(this.scene.key);
    this.cameras.main.resetFX();
    this.cameras.main.fadeIn(280, 8, 4, 14);
    this.showBanner(`숨겨진 방 클리어! ${this.stageDef.titleKo} 복귀`, '#8effb2', 1800);
    this.refreshHud();
  }

  private canReachDoor(player: Player, door: SecretDoorNode): boolean {
    return !this.waveActive && !door.cleared && !player.captureKind && player.z <= 8 &&
      Math.abs(player.x - door.def.x) <= 58 &&
      (door.def.id === 'cache_floor' ? Math.abs(player.groundY - hatchY) <= 31 : player.groundY <= 368);
  }

  protected nearDoor(player: Player): boolean {
    return this.secretDoors.some(door => this.canReachDoor(player, door));
  }

  protected updateSecretDoors(input: InputSnapshot, realDtMs: number): boolean {
    if (this.secretDoorCooldownMs > 0) {
      this.secretDoorCooldownMs = Math.max(0, this.secretDoorCooldownMs - realDtMs);
    }
    if (this.secretRoomEntering || this.stageEnded) return false;
    if (coopManager.isGuest()) return false;

    for (const door of this.secretDoors) {
      if (door.cleared) {
        door.promptContainer.setVisible(false);
        continue;
      }
      let anyNear = false;
      let triggered = false;
      for (const m of this.partyMembers) {
        if (!m.player.alive) continue;
        const isLocal = m.player === this.player;
        const mInput = isLocal ? input : m.remoteInput;
        const mRingOpen = isLocal ? this.ringMenu.isOpen() : m.ringOpen;
        if (!mRingOpen && this.canReachDoor(m.player, door)) {
          anyNear = true;
          if (this.secretDoorCooldownMs <= 0 && (mInput.upJustPressed || mInput.ringNextPressed)) {
            triggered = true;
            break;
          }
        }
      }
      door.promptContainer.setVisible(anyNear);
      door.art.setState(anyNear ? 'open' : 'active');
      if (triggered) {
        this.enterSecretRoom(door);
        return true;
      }
    }
    return false;
  }

  private get campaignStage() {
    return this.scene.key === 'DragonLairScene' ? 'dragon_lair' as const : this.stageDef.id;
  }

  protected transitionToResult(victory: boolean): void {
    if (this.resultTransitionStarted) return;
    this.resultTransitionStarted = true;
    this.pendingResultVictory = null;
    const def = this.stageDef;
    const totalElapsedSeconds = this.carriedElapsedSeconds + this.stageElapsedSec;
    const remainingHpRatio = Phaser.Math.Clamp(this.player.hp / Math.max(1, this.player.maxHp), 0, 1);
    // Settle after the last loot pickup, before taking the shop/ending
    // snapshot. The clear rank still uses health at the end of combat.
    const cleared = [...this.midBossClears];
    const midBossCount = countMidBosses(cleared);
    const growth = victory ? this.partyMembers.map(({ player, slot, classId, startXp }) => {
      const gain = settleStageXp({ level: player.heroLevel, xp: player.heroXp }, this.campaignStage, cleared);
      this.applyLevelGain(player, gain);
      return { slot, classId, startXp, xp: gain.state.xp, from: gain.previousLevel, to: gain.newLevel, midBossCount };
    }) : undefined;

    const payload: StageResultData = {
      stageId: def.id,
      stageTitleKo: def.titleKo,
      bossNameKo: def.bossNameKo,
      victory,
      classId: this.classId,
      score: this.score,
      baseScore: victory ? this.stageClearBaseScore : this.score,
      clearBonus: victory ? this.stageClearBonus : 0,
      hpBonus: victory ? this.stageHpBonus : 0,
      bossGoldBonus: victory ? this.stageBossGoldBonus : 0,
      gold: this.gold,
      kills: this.kills,
      maxCombo: this.maxCombo,
      elapsedSeconds: totalElapsedSeconds,
      remainingHpRatio,
      heroLevel: this.player.heroLevel,
      sunBellAwakened: this.sunBell.awakened || undefined,
      difficulty: this.runDifficulty,
      continuesUsed: this.continuesUsed,
      dragonSlain: this.dragonSlain || undefined,
      dragonLairVictory: this.scene.key === 'DragonLairScene' && victory ? true : undefined,
      carryover: victory ? this.buildCarryoverState(totalElapsedSeconds) : undefined,
    };

    const isEnding = victory && def.id === 'stage5';
    if (coopManager.isHost()) {
      const partyCarryovers = this.buildAllPartyCarryovers(totalElapsedSeconds, victory);
      coopManager.partyCarryovers = partyCarryovers;
      coopManager.broadcastFromHost({
        kind: 'stage_result',
        result: payload,
        growth,
        isEnding,
        partyCarryovers,
      });
    }

    this.showStageResult(payload, isEnding, growth);
  }

  private showStageResult(payload: StageResultData, isEnding: boolean, growth?: HeroGrowth[]): void {
    const next = () => this.scene.start(isEnding ? 'EndingScene' : 'ResultScene', payload);
    if (!growth?.length) {
      next();
      return;
    }
    this.confirmGrowth = showLevelUp(this, growth, this.stageDef.stageCode, !coopManager.isGuest(), () => {
      if (coopManager.isHost()) coopManager.broadcastFromHost({ kind: 'growth_confirm' });
      next();
    });
  }

  // ==================== WAVES & BOSS ====================

  protected createGimmickCallbacks(): StageGimmickCallbacks {
    return {
      onHitEnemiesInRadius: (x, gy, rx, ry, dmg, kx, lz, color, undeadMult = 1.15, stunMs = 0, fiery = false) => {
        this.damageEnemiesInRadius(x, gy, rx, ry, dmg, kx, lz, color, undeadMult, stunMs, 0, 'physical', fiery);
      },
      onHitPlayer: (targetP, dmg, sx, kx, lz, magic, unblockable) => {
        this.applyDamageToPlayer(dmg, sx, kx, lz, targetP, { magic, unblockable });
      },
      onSpawnReinforcement: (type, sx, sy) => {
        if (!this.stageEnded && !this.bossDefeated) {
          this.spawnRegularEnemy(type, sx, sy);
        }
      },
      onSuppressHazardsNear: (x, radius, durationMs) => {
        for (const h of this.hazards) {
          if (Math.abs(h.x - x) <= radius) {
            h.suppress(durationMs);
          }
        }
      },
      onFloatingText: (x, y, text, color, size = '16px') => this.spawnFloatingText(x, y, text, color, size),
      onBanner: (text, color, dur = 2200) => this.showBanner(text, color, dur),
      onCameraShake: (dur, inten) => this.cameras.main.shake(dur, inten),
      onRingBurst: (x, y, radius, color, dur = 420) => this.drawRingBurstVfx(x, y, radius, color, dur),
      onAddScore: (pts) => {
        this.score += pts;
      },
      onBellRing: g => {
        const count = this.secrets?.ring(g.x);
        if (count) this.showBanner(count === 2
          ? '종탑의 가호  ◆  말라코르 2페이즈 첫 낙뢰가 절반으로 감소!'
          : '종탑의 가호  ◆  1 / 2  ·  남은 종을 울려라!', '#ffe697', 2300);
        return this.encounter?.ring(g.x, this.partyMembers.map(m => m.player)) ?? false;
      },
      onBoneCrossing: this.encounter?.kind === 'bones' && !this.secrets?.state.sealBroken ? rock => {
        const hit = this.secrets?.breakSeal(rock, this.arenaMinX, this.arenaMaxX);
        if (!hit) return false;
        this.landmarks?.refresh();
        this.emitBossImpactVfx({ t: 'boss_fx', kind: 'stone_shatter', x: hit.x, y: hit.y, color: 0x94eeff });
        this.showBanner('봉인 파괴  ◆  석벽이 말라코르의 첫 돌진을 막아 줍니다!', '#baf9ff', 2600);
        return true;
      } : undefined,
      onSunBellRing: (gimmick) => this.handleSunBellRing(gimmick),
      isSunBellAwakened: () => this.sunBell.awakened,
      onSunSafeZoneBuff: (p) => p.grantSunBuff(SUN_BELL_ECLIPSE_BUFF_MS),
      onSunEclipseDamageBoss: (dmg) => {
        for (const boss of this.encounterBosses) {
          if (!boss.alive || boss.isInvulnerable()) continue;
          const before = boss.hp;
          const died = boss.takeDamage(dmg, 1, 40, 0);
          if (boss.hp < before) {
            this.drawPillarVfx(boss.x, boss.groundY, 72, 0xffffff, 0xffd54a, 460);
            this.spawnFloatingText(boss.x, boss.getLabelY(), `☀ 태양 정화 -${before - boss.hp}`, '#ffe878', '18px');
          }
          if (died) this.onBossDefeated();
        }
      },
    };
  }

  protected applyDifficultyToBoss(boss: BossBase): void {
    const cfg = difficultyConfig(this.runDifficulty);
    if (cfg.bossHpMult !== 1) {
      boss.maxHp = scaleStat(boss.maxHp, cfg.bossHpMult);
      boss.hp = boss.maxHp;
      boss.trailHp = boss.maxHp;
    }
    if (cfg.scoreMult !== 1) {
      boss.scoreValue = scaleStat(boss.scoreValue, cfg.scoreMult);
    }
  }

  protected createStageBoss(x: number, groundY: number, callbacks: BossCallbacks): BossBase {
    const type = this.stageDef.bossType;
    if (type === 'lich') return new BossLich(this, x, groundY, callbacks);
    if (type === 'ossian') {
      return new BossOssian(this, x, groundY, callbacks);
    }
    if (type === 'carmilla') {
      return new BossCarmilla(this, x, groundY, callbacks);
    }
    if (type === 'ignis') {
      return new BossIgnis(this, x, groundY, callbacks);
    }
    if (type === 'vesper') {
      return new BossVesper(this, x, groundY, callbacks);
    }
    if (type === 'ashvael') {
      const ashvael = new BossAshvael(this, x, groundY, callbacks);
      if (this.sunBell.awakened && !this.sunBell.bossWeakenedNotified) {
        this.sunBell.bossWeakenedNotified = true;
        const dropHp = Math.round(ashvael.maxHp * 0.12);
        ashvael.hp = Math.max(1, ashvael.hp - dropHp);
        ashvael.trailHp = ashvael.hp;
        this.time.delayedCall(900, () => {
          if (!this.scene.isActive() || !ashvael.alive) return;
          soundEngine.playGoChime();
          this.drawPillarVfx(ashvael.x, ashvael.groundY, 92, 0xffffff, 0xffd54a, 620);
          this.showBanner('☀ 태양의 종 가호 — 아슈바엘의 일식 방벽이 약화된다! (+15% 피해)', '#ffe878', 2800);
        });
      }
      return ashvael;
    }
    return new BossMalakor(this, x, groundY, callbacks, this.secrets?.blessings());
  }

  protected spawnRegularEnemy(type: RegularEnemyType, x: number, groundY: number): Enemy {
    const enemy = new Enemy(this, type, x, groundY, {
      getAliveHeroes: () => this.getAlivePartyMembers().map(m => m.player),
      onStoneWard: statue => this.spawnFloatingText(statue.x, statue.getLabelY() - 42, '석상 방어  1/5', '#b9caff', '13px'),
      onEnemyMeleeHit: (e, dmg, knockX, launchZ, magic) => {
        let hit = false;
        for (const m of this.getAlivePartyMembers()) {
          if (!e.canHitHero(m.player)) continue;
          hit = true;
          const struck = this.applyDamageToPlayer(dmg, e.x, knockX, launchZ, m.player, { magic });
          if (struck && e.enemyType === 'spore_mite' && m.player.alive && !m.player.awakened) {
            m.player.applyPoison(2400);
          }
        }
        return hit;
      },
      onEnemyFireOrb: (ox, ogy, facing, dmg, vy = 0, kind = 'cultist_orb', height = 38) => {
        const skin = type === 'hellhound' && kind === 'magma_orb' ? 'hound_orb' : undefined;
        const speed = skin === 'hound_orb' ? HOUND_ORB.speed : kind === 'cultist_orb' ? CULTIST_ORB.speed : 280;
        this.projectiles.push(new Projectile(this, kind, false, ox, ogy, height, facing * speed, 0, dmg, 2100, false, vy, 1, skin));
        if (skin === 'hound_orb') {
          const event = { t: 'hound_launch' as const, x: ox, gy: ogy, facing };
          showHoundLaunch(this, event);
          this.queueNetEvent(event);
        } else if (kind === 'cultist_orb') {
          const event = { t: 'eye_launch' as const, x: ox, gy: ogy, z: height, facing };
          showEyeLaunch(this, event);
          this.queueNetEvent(event);
        }
      },
      onSerpentBreathHit: (e, hero, damage) => {
        this.applyDamageToPlayer(damage, e.x, 180, 0, hero, { magic: true, burn: true });
      },
      onEnemyFireMagmaWeb: (x, gy, facing, dmg, spread, range) => {
        const drift = spread * MAGMA_WEB.spreadScale;
        for (const vy of [-drift, drift]) {
          const web = new Projectile(this, 'magma_web', false, x, gy, MAGMA_WEB.height,
            facing * MAGMA_WEB.speed, 0, dmg, 2100, false, vy);
          web.lobWeb(range);
          this.projectiles.push(web);
        }
        const event = { t: 'web_launch' as const, x, gy, facing, spread };
        showWebLaunch(this, event);
        this.queueNetEvent(event);
      },
      onEnemyCastCurse: (cx, cgy, dmg) => {
        const gfx = this.add.graphics().setDepth(cgy - 2);
        this.strikeTasks.push({
          x: cx,
          groundY: cgy,
          damage: dmg,
          timerMs: 900,
          totalMs: 900,
          style: 'cursed_bolt',
          radiusX: 46,
          radiusY: 26,
          gfx,
        });
      },
      onEnemyShockwave: (sx, sgy, facing, dmg) => {
        this.projectiles.push(new Projectile(this, 'boss_shockwave', false, sx, sgy, 12, facing * 250, 0, dmg, 1200, false));
      },
      onEnemyAttackSlash: (e, style, color) => {
        const scale = e.enemyType === 'crimson_knight' || e.enemyType === 'mirror_knight' ? 1.15 : e.enemyType === 'hellhound' ? 0.95 : 1.0;
        this.spawnEnemySlashVfx(e.x, e.groundY, e.z, e.facing, style, color, scale);
      },
      onThiefSteal: (thief, targetP) => {
        const victim = this.getPartyMemberByPlayer(targetP);
        if (!victim) return;
        soundEngine.playMenuOpen();
        const isLocal = targetP === this.player;
        const names: Record<RingItemId, string> = {
          dagger: '투척 단검',
          holy_water: '성수병',
          burning_oil: '기름병',
          potion: '치유 물약',
          magic_scroll: '마법 스크롤',
        };
        const owned = victim.ringItems.filter(slot => slot.count > 0);
        let stolenLabel: string;
        if (owned.length && Math.random() < 0.65) {
          const slot = owned[Math.floor(Math.random() * owned.length)];
          slot.count--;
          if (isLocal) this.ringMenu.consumeItem(slot.id);
          thief.stolenItemId = slot.id;
          stolenLabel = `${names[slot.id]} 강탈!`;
        } else {
          const gold = isLocal ? this.gold : victim.gold;
          const taken = Math.min(gold, 90 + Math.floor(Math.random() * 65));
          victim.gold = gold - taken;
          if (isLocal) this.gold = victim.gold;
          thief.stolenGold = Math.max(80, taken);
          stolenLabel = taken > 0 ? `${taken}G 강탈!` : '주머니 털기!';
        }
        if (isLocal) this.refreshHud();
        this.spawnFloatingText(thief.x, thief.groundY - 88, `도둑질! ${stolenLabel}`, '#ffe066', '16px');
      },
      onThiefEscaped: (thief) => {
        this.spawnFloatingText(thief.x, thief.groundY - 78, '헤헤, 잘 쓰마! (도주 성공)', '#ffb870', '15px');
      },
      onWallBounce: (bouncedEnemy, wallDir) => {
        const nearest = this.getPartyMemberByPlayer(this.getNearestAlivePlayer(bouncedEnemy.x, bouncedEnemy.groundY));
        const mult = nearest?.player.bonuses.heavyDamageMult ?? 1;
        const wallDmg = Math.round((bouncedEnemy.maxHp * 0.1 + 10) * mult);
        const before = bouncedEnemy.hp;
        const died = bouncedEnemy.takeWallBounceDamage(wallDmg);
        this.hitstopMs = Math.max(this.hitstopMs, 42);
        this.registerComboHit();
        this.merit.technique();
        this.cameras.main.shake(110, 0.004);
        this.drawRingBurstVfx(bouncedEnemy.x + wallDir * 10, bouncedEnemy.groundY - 40, 56, 0xffbe55, 220);
        this.spawnHitSparks(bouncedEnemy.x + wallDir * 10, bouncedEnemy.groundY - 40, 0xffe478, 10);
        soundEngine.playImpact('heavy');
        this.spawnFloatingText(bouncedEnemy.x, bouncedEnemy.getLabelY() - 10, `WALL BOUNCE! ${before - bouncedEnemy.hp}`, '#ffcf6b', '17px');
        if (died) {
          this.onEnemyKilled(bouncedEnemy, nearest);
        }
      },
    });
    const cfg = difficultyConfig(this.runDifficulty);
    if (cfg.enemyHpMult !== 1) {
      enemy.maxHp = scaleStat(enemy.maxHp, cfg.enemyHpMult);
      enemy.hp = enemy.maxHp;
      enemy.trailHp = enemy.maxHp;
    }
    if (cfg.scoreMult !== 1) {
      enemy.scoreValue = scaleStat(enemy.scoreValue, cfg.scoreMult);
    }
    this.enemies.push(enemy);
    return enemy;
  }

  protected startWave(wave: WaveDefinition): void {
    const def = this.stageDef;
    this.waveActive = true;
    if (!wave.isBoss) this.merit.begin();
    this.arenaMinX = wave.lockMinX;
    this.arenaMaxX = wave.lockMaxX;
    this.showGoBanner(false);

    if (wave.bannerText) {
      this.showBanner(wave.bannerText, wave.isBoss ? '#ff6978' : def.bannerColor, 2200);
    }

    const kind = !wave.isBoss && this.passage?.kind;
    this.encounter = kind ? new RouteEncounter(kind, wave.lockMinX, wave.lockMaxX) : undefined;
    this.dynamicEvents?.setWaveEvent(wave.gimmickEvent ?? null, wave.lockMinX, wave.lockMaxX, this.createGimmickCallbacks(), !kind);

    if (wave.isBoss) {
      if (this.route) this.setRoute();
      this.waveDirector = undefined;
      this.spawnWarnings.clear();
      soundEngine.playBgm(def.bossBgm);
      this.crimsonTarget = def.bossEdgeIntensity;
      this.bossHudShown = true;
      this.bossHudFadeOut = false;
      this.tweens.killTweensOf(this.bossHudContainer);
      this.bossHudContainer.setAlpha(1);
      this.boss = this.createStageBoss(def.bossArenaMaxX - 180, 410, {
        getAliveHeroes: () => this.getAlivePartyMembers().map(m => m.player),
        onPetrify: (hero, damage) => {
          if (this.boss && hero.canGuard(this.boss.x, true)) {
            this.applyDamageToPlayer(damage, this.boss.x, 0, 0, hero, { magic: true });
          } else {
            hero.petrify(damage);
          }
        },
        onAwakenStatues: () => {
          for (const enemy of this.enemies) {
            if (enemy.isStoneCover()) enemy.awakenStatue(this.getNearestAlivePlayer(enemy.x, enemy.groundY));
          }
        },
        clipEyeBeam: beam => clipEyeBeam(beam, this.enemies.filter(enemy => enemy.isStoneCover())),
        beforePhase2: (b, enter) => this.showBossPhase(b, enter),
        onPhase2Awaken: (b) => {
          this.crimsonTarget = def.phase2EdgeIntensity;
          if (def.id === 'stage2a' || def.id === 'stage4' || def.id === 'stage4b') {
            this.cameras.main.flash(360, 65, 225, 255);
          } else if (def.id === 'stage3') {
            this.cameras.main.flash(360, 255, 130, 36);
          } else {
            this.cameras.main.flash(360, 220, 20, 45);
          }
          this.cameras.main.shake(420, 0.015);
          this.showBanner(
            b.phase2BannerKo,
            def.id === 'stage2a' || def.id === 'stage4' || def.id === 'stage4b'
              ? '#6ef2ff'
              : def.id === 'stage3'
                ? '#ffae42'
                : def.id === 'stage5'
                  ? '#d89eff'
                  : '#ff425b',
            2200
          );
        },
        onPhase3Awaken: (b) => {
          this.crimsonTarget = 0.88;
          this.cameras.main.flash(440, 255, 28, 68);
          this.cameras.main.shake(520, 0.018);
          this.showBanner(b.phase3BannerKo ?? 'PHASE 3 — 붉은 일식 개방!', '#ff4d72', 2400);
        },
        onBossTargetHit: (hero, damage, knock, launch, sourceX, magic) => {
          this.applyDamageToPlayer(damage, sourceX, knock, launch, hero, { magic });
        },
        onBossMeleeHit: (dmg, knockX, launchZ, magic) => {
          if (!this.boss) return;
          const alive = this.getAlivePartyMembers();
          let hitAny = false;
          for (const m of alive) {
            if (Math.abs(m.player.x - this.boss.x) <= 170 && Math.abs(m.player.groundY - this.boss.groundY) <= 68) {
              this.applyDamageToPlayer(dmg, this.boss.x, knockX, launchZ, m.player, { magic, burn: this.boss instanceof BossIgnis });
              hitAny = true;
            }
          }
          if (!hitAny && alive.length > 0) {
            const nearest = this.getNearestAlivePlayer(this.boss.x, this.boss.groundY);
            if (Math.abs(nearest.x - this.boss.x) <= 220) {
              this.applyDamageToPlayer(dmg, this.boss.x, knockX, launchZ, nearest, { magic, burn: this.boss instanceof BossIgnis });
            }
          }
        },
        onSpawnProjectile: (kind: ProjectileKind, x, gy, z, vx, vy, dmg, lifeMs = 1900, skin) => {
          if (kind === 'storm_bolt') this.queueNetEvent({ t: 'sfx', name: 'magic' });
          this.projectiles.push(new Projectile(this, kind, false, x, gy, z, vx, 0, dmg, lifeMs, false, vy, 1, skin));
        },
        onSpawnTelegraphStrike: (x, gy, dmg, style, delayMs = 850, radiusX = 48, radiusY = 28, onHitPlayer) => {
          const gfx = this.add.graphics().setDepth(gy - 2);
          this.strikeTasks.push({
            x,
            groundY: gy,
            damage: dmg,
            timerMs: delayMs,
            totalMs: delayMs,
            style,
            radiusX,
            radiusY,
            onHitPlayer,
            gfx,
          });
        },
        onCoreShard: (x, gy) => {
          if (this.scene.key !== 'Stage3Scene') return;
          for (const { player } of this.partyMembers) player.ignisGear = 'core_shard';
          this.drawRingBurstVfx(x, gy - 48, 110, 0xffd766, 440);
          this.spawnHitSparks(x, gy - 48, 0xffc753, 22);
          this.showBanner('노심 파편 획득! 잿불 대장간에서 도른을 만나자', '#ffce6b', 2300);
          soundEngine.playTreasureFanfare();
        },
        onSummonMinion: (type, sx, sy) => {
          if (this.stageEnded || this.bossDefeated) return;
          this.drawRingBurstVfx(sx, sy - 10, 56, type === 'flaming_sword' ? 0xff7a1a : 0x4cf0ff, 340);
          this.spawnRegularEnemy(type, sx, sy);
        },
        onSpawnAfterimage: (x, y, flipX, tex, frame, tint) => this.spawnAfterimage(x, y, flipX, tex, frame, tint),
        onCameraShake: (dur, inten) => this.cameras.main.shake(dur, inten),
        onFloatingText: (x, y, text, color) => this.spawnFloatingText(x, y, text, color, '17px'),
        onBossAttackSlash: (b, style, color) => {
          this.spawnEnemySlashVfx(b.x, b.groundY, b.z, b.facing, style, color, 1.55);
        },
        onBossImpactVfx: (ev) => this.emitBossImpactVfx(ev),
        onBossBeam: (beam, hits, nowMs, damage, knockX, launchZ) => {
          if (!this.boss) return;
          for (const { player } of this.getAlivePartyMembers()) {
            if (!hits.contact(beam, player, nowMs)) continue;
            const hellfire = beam.kind === 'eclipse' && this.boss instanceof BossAshvael && this.boss.round === 2;
            const hit = this.applyDamageToPlayer(damage, this.boss.x, knockX, launchZ, player, { magic: true, burn: hellfire });
            // Damage can wake a sleeping hero, so apply sleep after a successful hit.
            if (hit && beam.kind === 'eye' && player.alive && !player.awakened) player.applySleep(10000);
          }
        },
        onInflictPlayerPoison: (targetP, durationMs = 5000) => {
          if (!targetP.awakened) targetP.applyPoison(durationMs);
        },
        onCarmillaWeb: (source, target, damage) => {
          const { forward, height } = CARMILLA_SNARE;
          const web = new Projectile(this, 'magma_web', false, source.x + source.facing * forward, source.groundY,
            height, 0, 0, damage, 1500, false, 0, 1, target.snare ? 'carmilla_snare' : 'carmilla_web');
          web.inflictsPoison = true;
          web.lobCarmillaWeb(target.x, target.y);
          this.projectiles.push(web);
          return web;
        },
        onSpawnPoisonProjectile: (kind: ProjectileKind, x, gy, z, vx, vy, dmg, lifeMs = 1900) => {
          const p = new Projectile(this, kind, false, x, gy, z, vx, 0, dmg, lifeMs, false, vy);
          p.inflictsPoison = true;
          p.sprite.setTint(0x5cff68);
          this.projectiles.push(p);
        },
        onRequestTrueFinalTransform: (b) => {
          this.playStillCutTransformation(b);
        },
      });
      if (this.boss) this.applyDifficultyToBoss(this.boss);
      this.boss.syncArtwork();
      return;
    }

    if (this.passage?.arrival === 'lift') {
      this.lift = new FoundryLift(wave);
      this.waveDirector = undefined;
      this.spawnWarnings.clear();
      this.pendingSpawns = this.lift.pending;
      return;
    }
    this.waveDirector = this.createWaveDirector(wave, this.waveDirector?.formation);
    this.advanceSpawns(0);
  }

  protected createWaveDirector(wave: WaveDefinition, previous?: WaveDirector['formation']): WaveDirector {
    const thief = !this.isSecretRoomScene && !this.shadowThiefSpawnedThisStage && Math.random() < 0.38;
    this.shadowThiefSpawnedThisStage ||= thief;
    const planned = routeFormation(this.stageDef, this.currentWaveIdx, this.route);
    const formation = planned ?? chooseFormation(this.stageDef.id, wave, previous);
    return new WaveDirector(wave, formation, Math.random() < 0.5, thief, this.backwards);
  }

  private switchLift(running: boolean): void {
    const x = this.lift!.x, y = LIFT.switchY;
    const color = running ? 0x5affd6 : 0xff4d2c;
    this.spawnHitSparks(x, y - 40, color, 18);
    this.drawGroundShockwaveEllipseVfx(x, y, 92, 36, color, 340);
    this.cameras.main.shake(180, 0.007);
    this.queueNetEvent({ t: 'shake', dur: 180, inten: 0.007 });
    if (running) soundEngine.playWeaponEquip();
    else soundEngine.playBossSlam();
    this.queueNetEvent({ t: 'sfx', name: running ? 'equip' : 'slam' });
    this.showBanner(running ? '승강기 재가동!' : '승강기 정지!  붉은 스위치를 공격하라!', running ? '#84ffea' : '#ff9363', 1400);
  }

  private advanceSpawns(dtMs: number): void {
    if (!this.waveDirector || this.bossDefeated || this.stageEnded) return;
    const heroes = this.getAlivePartyMembers().map(m => m.player);
    const alive = this.enemies.filter(e => e.alive).length;
    const arrivals = this.waveDirector.tick(dtMs, alive, heroes);
    this.pendingSpawns = this.waveDirector.pending;
    drawSpawnWarnings(this.spawnWarnings, this.waveDirector.warnings);
    for (const { type, x, groundY } of arrivals) {
      const enemy = this.spawnRegularEnemy(type, x, groundY);
      if (this.encounter?.kind === 'captain' && type === 'mirror_knight') enemy.promoteCaptain();
      enemy.enterFormation(this.getNearestAlivePlayer(x, groundY).x,
        this.stageDef.worldWidth > this.scale.width ? this.stageDef.id : undefined);
      const hue = enemy.formationColor ?? entranceColor(type);
      this.drawGroundShockwaveEllipseVfx(x, groundY, 54, 18, hue, 260);
      this.spawnHitSparks(x, groundY - 8, hue, 5);
      if (type === 'shadow_thief') {
        this.showBanner('⚠ 그림자 도적 난입! 아이템을 지키고 도망치기 전에 처치하라!', '#ffe066', 2400);
      }
    }
  }

  protected playStillCutTransformation(boss: BossBase): void {
    if (this.stillCutActive) return;
    this.stillCutActive = true;
    const { width, height } = this.scale;

    soundEngine.playBossSlam();
    soundEngine.playLightning();
    soundEngine.playBossRoar();
    this.cameras.main.flash(360, 255, 36, 72);
    this.cameras.main.shake(520, 0.02);

    // Clear enemy projectiles/telegraphs cleanly before Round 2
    for (const proj of this.projectiles) {
      if (!proj.fromPlayer) proj.destroy();
    }
    this.projectiles = this.projectiles.filter((p) => p.active);

    const nodes: Phaser.GameObjects.GameObject[] = [];
    const backdrop = this.add.rectangle(width / 2, height / 2, width, height, 0x08020b, 0.96).setScrollFactor(0).setDepth(7600);
    nodes.push(backdrop);

    if (hasExternalBackground(this, 'stillcut_ashvael_demon')) {
      const cg = this.add
        .image(width / 2, height / 2, getExternalBackgroundKey('stillcut_ashvael_demon'))
        .setDisplaySize(width, height)
        .setScrollFactor(0)
        .setDepth(7601)
        .setAlpha(1);
      nodes.push(cg);
      this.tweens.add({
        targets: cg,
        scaleX: cg.scaleX * 1.08,
        scaleY: cg.scaleY * 1.08,
        duration: 2900,
        ease: 'Cubic.easeOut',
      });
    }

    // Dramatic cinema letterbox bars & Korean transformation dialogue
    const topBar = this.add.rectangle(width / 2, 34, width, 68, 0x050108, 0.92).setScrollFactor(0).setDepth(7602);
    const botBar = this.add.rectangle(width / 2, height - 48, width, 96, 0x050108, 0.92).setScrollFactor(0).setDepth(7602);
    const badge = this.add
      .text(width / 2, 34, 'TRUE FINAL FORM AWAKENING  ·  2회차 최종 결전', {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ff6e8c',
        letterSpacing: 4,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(7603);
    const title = this.add
      .text(width / 2, height - 66, '심연의 대악마 아슈바엘 (ABYSSAL ARCHDEMON)', {
        fontSize: '23px',
        fontStyle: 'bold',
        color: '#ffe699',
        stroke: '#360412',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(7603);
    const line = this.add
      .text(width / 2, height - 30, '「어리석은 필멸자여... 일식의 껍질이 부서졌으니, 진정한 심연의 대악마가 강림하리라!」', {
        fontSize: '12.5px',
        fontStyle: 'bold',
        color: '#ffdce6',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(7603);
    nodes.push(topBar, botBar, badge, title, line);

    this.time.delayedCall(3200, () => {
      if (!this.scene.isActive()) return;
      this.tweens.add({
        targets: nodes,
        alpha: 0,
        duration: 380,
        onComplete: () => {
          nodes.forEach((n) => n.destroy());
          this.stillCutActive = false;
          if (boss instanceof BossAshvael) {
            boss.completeTrueFinalTransform();
            this.applyDifficultyToBoss(boss);
            if (this.sunBell.awakened) {
              const dropHp = Math.round(boss.maxHp * 0.1);
              boss.hp = Math.max(1, boss.hp - dropHp);
              boss.trailHp = boss.hp;
              soundEngine.playGoChime();
              this.drawPillarVfx(boss.x, boss.groundY, 108, 0xffffff, 0xffd54a, 680);
            }
          }
          this.bossMeter.name.setText('TRUE FINAL BOSS · 심연의 대악마 아슈바엘  |  ABYSSAL ARCHDEMON');
          this.crimsonTarget = 0.85;
          this.cameras.main.flash(380, 255, 50, 70);
          this.showBanner('TRUE FINAL BOSS — 심연의 대악마 아슈바엘 강림! (2회차)', '#ff4268', 2600);
        },
      });
    });
  }

  private rewardWave(): void {
    const award = this.merit.claim();
    if (!award) return;
    const bonus = this.route?.next === this.currentWaveIdx ? this.passage?.challenge?.gold : undefined;
    const cfg = difficultyConfig(this.runDifficulty);
    const scaledScore = scaleStat(award.score, cfg.scoreMult);
    const result = bonus
      ? { ...award, score: scaledScore, gold: award.gold + bonus, routeGold: bonus }
      : { ...award, score: scaledScore };
    this.gold += result.gold;
    this.score += result.score;
    const waveXp = result.gold + (XP_REWARDS.waveRank[result.rank] ?? 15);
    for (const m of this.partyMembers) {
      if (m.player === this.player) {
        m.score = this.score;
        m.gold = this.gold;
      } else {
        m.score += result.score;
        m.gold += result.gold;
      }
      this.awardHeroXp(m, waveXp);
    }
    this.showWaveMedal(result);
    this.queueNetEvent({ t: 'award', result });
  }

  private showWaveMedal(result: Award): void {
    this.waveBannerText.setVisible(false);
    if (this.waveMedal?.active) this.waveMedal.setVisible(false);
    this.waveMedal = showAward(this, result);
  }

  private get passage(): Passage | undefined {
    return this.route && junctions[this.stageDef.id][this.route.next]?.[this.route.choice];
  }

  private get backwards(): boolean {
    return !!this.passage?.reverse;
  }

  private showExits(options: Passage[]): void {
    this.exits = placeExits(options, this.arenaMinX);
    this.passageArt = new PassageArt(this, this.exits, coopManager.isCoop());
    soundEngine.playGoChime();
  }

  private get encounterCues(): RouteCue[] | undefined {
    const route = this.encounter?.cues;
    const smoke = this.sporeClouds.cues;
    if (!smoke.length) return route?.length ? route : undefined;
    return route?.length ? route.concat(smoke) : smoke;
  }

  private drawRouteEffects(cues: readonly RouteCue[], dtSec: number): void {
    if (cues.length) this.routeFx ??= new RouteEffects(this);
    this.routeFx?.update(cues, dtSec);
    const leader = cues.find(c => c.type === 'captain');
    if (leader) for (const g of this.gimmicks) g.avoidCrest(leader.x, leader.y - 28);
  }

  private setRoute(route?: RouteState): void {
    this.sporeClouds.clear();
    if (this.routeDevices.length) {
      this.gimmicks.splice(-this.routeDevices.length);
      for (const g of this.routeDevices) g.destroy();
      this.routeDevices = [];
    }
    this.route = route;
    // Append in the same order on both clients to preserve all net indices.
    if (route) {
      const room = routeWave(this.stageDef, route.next, route);
      this.routeDevices = routeFixtures(this.passage?.kind, room.lockMinX).map(def => new StageGimmickObject(this, def));
      this.gimmicks.push(...this.routeDevices);
      this.secrets?.enterRoute(this.passage?.kind, room.lockMinX, this.routeDevices);
      this.landmarks?.refresh();
    }
    this.routeFx?.destroy();
    this.routeFx = undefined;
    this.scenery?.destroy();
    const vista = this.passage?.vista;
    this.scenery = vista ? new RouteScenery(this, vista, this.floorTile) : undefined;
    this.passageArt?.destroy();
    this.passageArt = undefined;
    this.gateHold = undefined;
    this.exits = [];
    this.goLabel.setText(this.backwards ? '⬅   전진' : '전진   ➜');
    this.goBanner.x = this.backwards ? 80 : this.scale.width - 80;
    this.cameras.main.fadeIn(380, 10, 5, 15);
  }

  private enterPassage(choice: number): void {
    const selected = this.exits[choice];
    const boss = this.stageDef.waves[this.currentWaveIdx].isBoss;
    this.setRoute(boss ? undefined : { next: this.currentWaveIdx, choice });
    const room = routeWave(this.stageDef, this.currentWaveIdx, this.route);
    const lift = selected.arrival === 'lift';
    const facing = this.backwards ? -1 : 1;
    this.arenaMinX = room.lockMinX;
    this.arenaMaxX = room.lockMaxX;
    this.cameras.main.scrollX = room.lockMinX;
    for (const { player, slot } of this.partyMembers) {
      const inset = (lift ? 390 : 100) + slot * 48;
      player.arriveAtPassage(
        this.backwards ? room.lockMaxX - inset : room.lockMinX + inset,
        [400, 448, 354, 415][slot],
        facing
      );
      if (!player.alive) continue;
      if (selected.boon === 'heal') player.heal(Math.round(player.maxHp * 0.15));
      if (selected.boon === 'eclipse') player.eclipse.restore(MAX_ECLIPSE, player.eclipse.activeMs);
    }
    // Nothing fired in the previous room should follow the party inside.
    for (const shot of this.projectiles) shot.destroy();
    this.projectiles = [];
    if (lift) {
      this.startWave(room);
    } else {
      this.showBanner(selected.name + '   ◆   ' + selected.hint, '#ffdf9c', 1450);
      this.showGoBanner(true);
    }
  }

  private updatePassage(dtMs: number, input: InputSnapshot): void {
    if (!this.gateHold || this.stageEnded || this.secretRoomEntering) return;
    const travellers = this.partyMembers.flatMap(({ player, slot, remoteInput, ringOpen }) => {
      const local = player === this.player;
      if (!player.alive || player.captureKind || ringOpen || (local && this.helpOpen) || player.z > 0 ||
          player.isKnockedDown() || player.isSleeping() || player.isSliding()) return [];
      return [{ slot, x: player.x, y: player.groundY, moveY: (local ? input : remoteInput).moveY }];
    });
    const done = this.gateHold.tick(dtMs, this.exits, travellers);
    this.passageArt?.update(this.gateHold.index, this.gateHold.progress);
    if (done) this.enterPassage(this.gateHold.index);
  }

  private leaveEncounter(): void {
    this.lift = undefined;
    if (this.encounter?.sanctified) this.dynamicEvents?.restAtJunction();
    this.encounter = undefined;
    this.drawRouteEffects(this.sporeClouds.cues, 0);
    this.waveActive = false;
    this.currentWaveIdx++;
    const options = this.scene.key === 'ArenaScene' || this.isSecretRoomScene
      ? [] : routeOptions(this.stageDef, this.currentWaveIdx, this.passage);
    if (options.length) {
      // Keep both entrances in view while players collect their loot.
      this.dynamicEvents?.restAtJunction();
      this.gateHold = new GateHold();
      this.showExits(options);
    } else {
      if (this.route && this.backwards) {
        this.arenaMinX = this.stageDef.waves[this.route.next].lockMinX;
      } else {
        this.arenaMinX = Math.max(0, this.cameras.main.scrollX);
        this.arenaMaxX = this.stageDef.worldWidth;
      }
      this.showGoBanner(true);
    }
    this.dynamicEvents?.setWaveEvent(null, this.arenaMinX, this.arenaMaxX, this.createGimmickCallbacks());
  }

  private syncPassage(snap: WorldSnapshot): void {
    if (snap.route?.next !== this.route?.next || snap.route?.choice !== this.route?.choice) {
      this.setRoute(snap.route);
      this.cameras.main.scrollX = snap.cameraScrollX;
    }
    if (snap.gate) {
      if (!this.passageArt) this.showExits(routeOptions(this.stageDef, snap.currentWaveIdx, this.passage));
      this.passageArt?.update(snap.gate.index, snap.gate.progress);
    }
  }

  protected updateWaves(dtMs: number): void {
    if (this.stageEnded) return;
    const waves = this.stageDef.waves;
    if (!this.waveActive && this.currentWaveIdx < waves.length) {
      const nextWave = routeWave(this.stageDef, this.currentWaveIdx, this.route);
      if (this.partyMembers.some(m => m.player.alive && crossesWave(nextWave, this.backwards, m.player.x))) {
        this.startWave(nextWave);
      }
    } else if (this.waveActive) {
      const wave = waves[this.currentWaveIdx];
      if (wave.isBoss) {
        if (this.boss && (!this.boss.alive || this.boss.hp <= 0)) {
          this.onBossDefeated();
        }
      } else {
        if (this.lift) {
          const drop = this.lift.advance(dtMs);
          if (drop) {
            const enemy = this.spawnRegularEnemy(drop.type, drop.x, drop.groundY);
            enemy.enterFormation(this.getNearestAlivePlayer(drop.x, drop.groundY).x, this.stageDef.id);
            this.lift.drop(enemy);
          }
          this.pendingSpawns = this.lift.pending;
          if (!this.lift.arrived) return;
        } else if (this.pendingSpawns > 0) this.advanceSpawns(dtMs);
        const anyAlive = this.enemies.some((e) => e.alive);
        const anyObjectiveAlive =
          this.routeDevices.some(g => g.type === 'soul_brazier' ? !g.activated : g.isObjectiveAlive()) ||
          wave.gimmickEvent === 'destroy_altars' &&
          this.gimmicks.some(
            (g) => g.isObjectiveAlive() && g.x >= this.arenaMinX - 40 && g.x <= this.arenaMaxX + 40
          );
        if (!anyAlive && !anyObjectiveAlive && this.pendingSpawns <= 0) {
          this.rewardWave();
          this.leaveEncounter();
        }
      }
    }
  }

  // ==================== MAIN UPDATE LOOP ====================

  public override update(time: number, rawDelta: number): void {
    const realDtMs = Math.min(rawDelta, 50);
    const realDtSec = realDtMs / 1000;
    const input = this.inputMgr.sample(time);

    if (input.crtTogglePressed) this.toggleCrt();
    if (input.muteTogglePressed) this.toggleMute();
    if (this.resultTransitionStarted) {
      if (!coopManager.isGuest() && (input.confirmPressed || input.jumpPressed || input.cancelPressed)) {
        this.confirmGrowth?.();
      }
      return;
    }
    if (!this.stageEnded && (input.helpTogglePressed || (this.helpOpen && input.cancelPressed))) {
      this.toggleHelp();
      this.bufferedPresses = null;
    }
    // Solo pauses on Help overlay; Still-Cut transformation cutscene pauses simulation cleanly!
    if ((this.helpOpen && !this.stageEnded && coopManager.isSolo()) || this.stillCutActive) {
      soundEngine.stopBreath();
      return;
    }

    if (coopManager.isHost() || coopManager.isSolo()) {
      if (this.continueActive) {
        soundEngine.stopBreath();
        this.continueCountdownMs = Math.max(0, this.continueCountdownMs - realDtMs);
        const sec = Math.max(0, Math.ceil(this.continueCountdownMs / 1000));
        if (sec !== this.continueLastSec) {
          this.continueLastSec = sec;
          soundEngine.playMenuTick();
        }
        if (input.moveX < 0 && this.continueSelected !== 0) {
          this.continueSelected = 0;
          soundEngine.playMenuTick();
        } else if (input.moveX > 0 && this.continueSelected !== 1) {
          this.continueSelected = 1;
          soundEngine.playMenuTick();
        }
        this.refreshContinueVisuals(sec, MAX_ARCADE_CONTINUES - this.continuesUsed);
        if (input.confirmPressed) {
          if (this.continueSelected === 0) this.confirmArcadeContinue();
          else this.declineArcadeContinue();
        } else if (input.cancelPressed || this.continueCountdownMs <= 0) {
          this.declineArcadeContinue();
        } else if (coopManager.isHost()) {
          this.maybeBroadcastSnapshot(realDtMs);
        }
        return;
      }
    }

    this.quickslotBar?.update(realDtMs);

    // Co-op Guest branch: send inputs to Host + smoothly interpolate authoritative snapshots (non-pausing!)
    if (coopManager.isGuest()) {
      this.updateGuestFrame(input, realDtMs, realDtSec);
      return;
    }

    // A guest sends input even when idle. Hold the first wave until each
    // connected guest has finished loading, but keep sending the initial world.
    if (this.partyWaitUntil) {
      const missing = this.partyMembers.filter(m => m.player !== this.player && !m.remoteInput.nowMs);
      if (missing.length && performance.now() < this.partyWaitUntil) {
        if (!this.partyWaitLabel) {
          this.partyWaitLabel = this.add.text(this.scale.width / 2, 210, '파티원 입장 대기 중', {
            fontSize: '17px', fontFamily: UI_FONT, color: '#ffe3a1', backgroundColor: '#140c1bea',
            padding: { x: 18, y: 8 },
          }).setOrigin(0.5).setDepth(7000).setScrollFactor(0);
        }
        this.maybeBroadcastSnapshot(realDtMs);
        return;
      }
      this.partyWaitLabel?.destroy();
      this.partyWaitLabel = undefined;
      this.partyWaitUntil = 0;
    }

    if (!this.bossDefeated && this.encounterBosses.some(boss => !boss.alive || boss.hp <= 0)) {
      this.onBossDefeated();
    }

    if (this.pendingResultVictory !== null && !this.resultTransitionStarted) {
      this.resultTransitionTimerMs -= realDtMs;
      if (this.resultTransitionTimerMs <= 0) {
        this.transitionToResult(this.pendingResultVictory);
        return;
      }
    }

    if (this.bossDefeatSlowmoMs > 0) {
      this.bossDefeatSlowmoMs = Math.max(0, this.bossDefeatSlowmoMs - realDtMs);
    }
    if (this.evadeTextCooldownMs > 0) {
      this.evadeTextCooldownMs = Math.max(0, this.evadeTextCooldownMs - realDtMs);
    }
    if (this.lowHpTextCooldownMs > 0) {
      this.lowHpTextCooldownMs = Math.max(0, this.lowHpTextCooldownMs - realDtMs);
    }

    // Secret Door / Room Interaction (takes priority over E ring-menu when standing right at an active door)
    if (this.updateSecretDoors(input, realDtMs)) {
      return;
    }

    // Trapped Chest Detection & Sylvia Safe Disarm (takes priority over E ring-menu when disarming)
    const disarmedTrap = this.updateChestTraps(input, realDtSec);

    // Ring Menu toggle & navigation (supports closing without using any item via Tab / Q / E / Esc / Backspace / Gamepad B)
    const ringWasOpen = this.ringMenu.isOpen();
    if (!this.stageEnded && !this.secretRoomEntering && this.player.alive && !this.helpOpen) {
      if (this.ringNavCooldown > 0) this.ringNavCooldown -= realDtMs;

      if (!ringWasOpen) {
        if (input.quickSlotPressed) {
          this.useQuickSlot(input.quickSlotPressed);
        } else if (input.ringTogglePressed) {
          this.ringMenu.openMenu(0, 'tab');
        } else if (input.ringPrevPressed) {
          this.ringMenu.openMenu(0, 'q');
        } else if (input.ringNextPressed && !disarmedTrap) {
          this.ringMenu.openMenu(0, 'e');
        }
      } else {
        const closePressed =
          input.ringTogglePressed || input.ringPrevPressed || input.ringNextPressed || input.cancelPressed;
        if (closePressed && this.ringMenu.canAcceptCloseInput()) {
          this.ringMenu.closeMenu(true);
        } else if (input.moveX < 0 && this.ringNavCooldown <= 0) {
          this.ringMenu.rotate(-1);
          this.ringNavCooldown = 170;
        } else if (input.moveX > 0 && this.ringNavCooldown <= 0) {
          this.ringMenu.rotate(1);
          this.ringNavCooldown = 170;
        } else if (input.confirmPressed && this.ringMenu.canAcceptCloseInput()) {
          const sel = this.ringMenu.getSelectedSlot();
          if (sel.spellSlot) {
            this.ringMenu.closeMenu(false);
            this.triggerSpell(sel.spellSlot);
          } else if (sel.kind === 'weapon' && sel.weaponId) {
            this.ringMenu.closeMenu(false);
            this.equipWeapon(sel.weaponId, true, this.getLocalPartyMember());
          } else if (sel.count > 0) {
            this.ringMenu.closeMenu(false);
            this.triggerQuickItem(sel.id as RingItemId);
          } else {
            soundEngine.playGuard(false);
          }
        }
      }
    }

    const localM = this.getLocalPartyMember();
    if (localM) {
      localM.ringOpen = this.ringMenu.isOpen();
      const curItems = this.ringMenu.getItemSlots();
      for (const s of curItems) {
        const dst = localM.ringItems.find((it) => it.id === s.id);
        if (dst) dst.count = s.count;
      }
    }

    this.ringMenu.update(
      this.player.x,
      this.player.groundY - this.player.z,
      realDtSec,
      this.player.attackItemCooldownMs,
      this.player.spellTimersForHud
    );

    // A short tap during hitstop must still queue the next combo step on resume.
    if (ringWasOpen || this.ringMenu.isOpen() || this.stageEnded || !this.player.alive) {
      this.bufferedPresses = null;
    } else if (this.hitstopMs > 0) {
      this.bufferedPresses ??= createEmptyInputSnapshot();
      mergeCombatPresses(this.bufferedPresses, input);
    }
    if (this.hitstopMs > 0) {
      this.hitstopMs = Math.max(0, this.hitstopMs - realDtMs);
      this.updateCameraAndVisuals(realDtSec);
      if (coopManager.isHost()) {
        this.maybeBroadcastSnapshot(realDtMs);
      }
      return;
    }

    if (this.bufferedPresses) {
      mergeCombatPresses(this.bufferedPresses, input);
      mergeCombatPresses(input, this.bufferedPresses);
      this.bufferedPresses = null;
    }

    // CRITICAL CO-OP RULE: Ring Menu NEVER slows/pauses the game in Co-op! Solo retains classic 0.2x slow-mo.
    const timeScale =
      this.bossDefeatSlowmoMs > 0 ? 0.25 : this.ringMenu.isOpen() && coopManager.isSolo() ? 0.2 : 1.0;
    const dtSec = realDtSec * timeScale;
    const dtMs = dtSec * 1000;
    if (!this.stageEnded) {
      this.stageElapsedSec += dtSec;
    }

    if (this.comboDecayMs > 0) {
      this.comboDecayMs -= dtMs;
      if (this.comboDecayMs <= 0) {
        this.merit.breakChain(false);
        this.comboCount = 0;
        this.comboText.setVisible(false);
      }
    }

    // Update All Players (Solo: P1; Co-op Host: P1..P4)
    const padX = 28;
    const cam = this.cameras.main;
    const fixed = this.waveActive || !!this.gateHold;
    const moveMinX = fixed || (this.backwards && !coopManager.isHost())
      ? this.arenaMinX + padX
      : Math.max(this.arenaMinX, cam.scrollX) + padX;
    const moveMaxX = !fixed && (coopManager.isHost() || this.backwards)
      ? Math.min(this.arenaMaxX, cam.scrollX + cam.width) - padX
      : this.arenaMaxX - padX;

    for (const member of this.partyMembers) {
      const isLocal = member.player === this.player;
      const mInput = isLocal ? input : member.remoteInput;
      const mLocked = isLocal
        ? ringWasOpen || this.ringMenu.isOpen() || this.helpOpen || this.stageEnded || this.secretRoomEntering
        : member.ringOpen || this.stageEnded || this.secretRoomEntering;

      // Clear ailments before a due tick if the hero already stands in holy water.
      this.cleanseInHolyWater(member.player);
      member.player.updatePlayer(dtSec, mInput, moveMinX, Math.max(moveMinX + 40, moveMaxX), mLocked);
      if (!isLocal) {
        this.clearRemoteInputEdges(member);
      }
      if (!member.player.alive) {
        member.player.sprite.setAlpha(0.55).setTint(0x6e5466);
      }
      if (member.tagText) {
        const base = member.slot === 0 ? 'P1 ★' : `P${member.slot + 1}`;
        const revPct = !member.player.alive ? Math.round(this.reviveTracker.getProgress(member.slot) * 100) : 0;
        const suffix = !member.player.alive
          ? revPct > 0
            ? ` [✚ 부활 ${revPct}%]`
            : ' [✚ 소생 대기]'
          : member.ringOpen
            ? ' [RING]'
            : isLocal
              ? ' (나)'
              : '';
        const tagYOffset = member.player.knockdownPhase === 'down'
          ? 52
          : Math.max(88, member.player.getDisplayHeight() + 12);
        member.tagText
          .setText(`${base}${suffix}`)
          .setPosition(Math.round(member.player.x), Math.round(member.player.groundY - member.player.z - tagYOffset))
          .setDepth(member.player.groundY + 22);
      }
    }

    // Co-op Ally Wake-Up: an alive non-sleeping ally approaching within 58px wakes up a sleeping ally!
    if (this.partyMembers.length > 1) {
      for (const sleeper of this.partyMembers) {
        if (!sleeper.player.alive || !sleeper.player.isSleeping()) continue;
        const helper = this.partyMembers.find(
          (other) =>
            other !== sleeper &&
            other.player.alive &&
            !other.player.isSleeping() &&
            Math.abs(other.player.x - sleeper.player.x) <= 58 &&
            Math.abs(other.player.groundY - sleeper.player.groundY) <= 40
        );
        if (helper) {
          sleeper.player.wakeFromSleep('ally');
        }
      }
      this.updateCoopRevive(dtMs);
    }

    // Sylvia Sliding Pickpocket: sliding through living enemies/bosses steals gold & supplies!
    this.updateSylviaPickpocket();

    // Update Enemies (target nearest alive party member)
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      this.updateBurn(e, dtMs);
      if (!e.alive) {
        this.enemies.splice(i, 1);
        continue;
      }
      const order = this.lift?.control(e, dtSec);
      if (order === 'land') {
        this.drawGroundShockwaveEllipseVfx(e.x, e.groundY, 62, 20, 0xffbc66, 240);
        this.spawnHitSparks(e.x, e.groundY, 0xffba62, 8);
        soundEngine.playBodyThud(false);
        this.queueNetEvent({ t: 'sfx', name: 'thud' });
      } else if (order === 'strike') {
        this.spawnEnemySlashVfx(e.x, e.groundY, 0, e.facing, 'claw', 0xff4020);
        this.switchLift(false);
      } else if (!order) {
        const target = this.getNearestAlivePlayer(e.x, e.groundY);
        e.updateEnemy(dtSec, target, this.arenaMinX + 20, this.arenaMaxX - 20, this.enemies);
      }
    }

    if (!this.stageEnded && this.gargoyleAmbush) this.updateGargoyleAmbush(dtMs);

    // Update Boss (target nearest alive party member)
    for (const boss of this.encounterBosses) {
      if (boss.phase2Pending) continue;
      this.updateBurn(boss, dtMs);
      if (!boss.alive || boss.phase2Pending) continue;
      const aliveMinions = this.enemies.filter((e) => e.alive).length;
      const bossTarget = this.getNearestAlivePlayer(boss.x, boss.groundY);
      // Leave room for the final form's wider shoulders at either camera edge.
      const margin = boss instanceof BossAshvael && boss.round === 2 ? 100 : 34;
      boss.updateBoss(dtSec, bossTarget, this.arenaMinX + margin, this.arenaMaxX - margin, aliveMinions);
    }

    // Update Stage Floor Hazards / Gimmicks (checks all alive party members + damages enemies pushed into traps!)
    if (!this.stageEnded && !this.bossDefeated) {
      const allPlayers = this.partyMembers.map((m) => m.player);
      const gimmickCb = this.createGimmickCallbacks();
      this.encounter?.update(dtMs, allPlayers, this.enemies, gimmickCb);
      const corridor = this.passage?.kind === 'shelter';
      const shelter = this.boss instanceof BossVesper && this.boss.performingEye;
      for (const hazard of this.hazards) {
        const fiery = hazard.type === 'lava_geyser' || hazard.type === 'molten_slag' ||
          hazard.type === 'flame_vent' || hazard.type === 'falling_chandelier';
        // The bridge's own lightning must never land in the promised safe area.
        const sealed = this.routeDevices.some(g => g.type === 'soul_brazier' && g.activated && Math.abs(g.x - hazard.x) <= 180);
        if (sealed || (corridor && hazard.type === 'lightning_strike') ||
            ((this.gateHold || (shelter && hazard.type === 'lightning_strike')) &&
             hazard.x >= this.arenaMinX && hazard.x <= this.arenaMaxX)) hazard.suppress(500);
        hazard.updateParty(
          dtSec,
          allPlayers,
          (targetP, dmg, sx, kx, lz) => {
            this.applyDamageToPlayer(dmg, sx, kx, lz, targetP, { burn: fiery });
          },
          this.enemies,
          (enemy, dmg, sx, kx, lz) => {
            const dir: 1 | -1 = enemy.x >= sx ? 1 : -1;
            const before = enemy.hp;
            const died = enemy.takeDamage(dmg, dir, kx, lz);
            if (fiery && enemy.hp < before) this.igniteEnemy(enemy);
            this.spawnHitSparks(enemy.x, enemy.groundY - 36, 0xffae42, 8);
            this.spawnFloatingText(enemy.x, enemy.getLabelY(), `함정 ${before - enemy.hp}!`, '#ffbe66', '15px');
            if (died) this.onEnemyKilled(enemy);
          }
        );
      }

      const aliveEnemiesCount = this.enemies.filter((e) => e.alive).length;
      for (const gimmick of this.gimmicks) {
        gimmick.update(
          dtSec,
          allPlayers,
          aliveEnemiesCount,
          this.waveActive,
          this.arenaMinX,
          this.arenaMaxX,
          gimmickCb
        );
      }

      this.sporeClouds.update(dtMs, allPlayers);
      this.drawRouteEffects(this.encounterCues ?? [], dtSec);
      this.dynamicEvents?.update(
        this.gateHold ? 0 : dtSec,
        allPlayers,
        this.enemies,
        this.gimmicks,
        this.arenaMinX,
        this.arenaMaxX,
        Boolean(this.boss && this.boss.alive),
        this.player,
        gimmickCb,
        corridor || shelter || (this.boss instanceof BossVesper && this.boss.performingGale),
        this.encounter?.sanctified
      );
    }

    // Update Projectiles
    this.updateProjectiles(dtSec);

    // Update Holy Fire & Burning Oil Pools
    for (let i = this.firePools.length - 1; i >= 0; i--) {
      const pool = this.firePools[i];
      if (!pool.active) {
        this.firePools.splice(i, 1);
        continue;
      }
      pool.update(dtSec, (px, py, rx, ry) => {
        const caster = pool.owner && this.getPartyMemberByPlayer(pool.owner);
        if (pool.variant === 'oil') {
          this.tickOilFirePool(px, py, rx, ry, caster);
        } else {
          this.damageEnemiesInRadius(px, py, rx, ry, 10, 24, 0, 0x62d9ff, 1.5, 0, 0, 'holy_water', true, caster);
        }
      });
    }

    // Update Cleric Turn Undead Sanctuary Zones (3.5s DoT + Undead Knockback + All Party +6 HP/s Heal!)
    for (let i = this.sanctuaryZones.length - 1; i >= 0; i--) {
      const zone = this.sanctuaryZones[i];
      if (!zone.active) {
        this.sanctuaryZones.splice(i, 1);
        continue;
      }
      zone.update(
        dtSec,
        (z) => {
          for (const enemy of this.enemies) {
            if (!enemy.alive || !z.containsPoint(enemy.x, enemy.groundY)) continue;
            const dir: 1 | -1 = enemy.x >= z.x ? 1 : -1;
            const rawDmg = Math.round(z.baseDamage * (enemy.isUndead ? 1.55 : 1.0));
            const res = applyElementalResistance(rawDmg, 'holy', enemy.elementalResistances);
            const dmg = res.damage;
            const before = enemy.hp;
            const died = enemy.takeDamage(dmg, dir, enemy.isUndead ? 195 : 42, enemy.isUndead ? 120 : 0);
            this.registerComboHit();
            this.spawnHitSparks(enemy.x, enemy.groundY - 36, res.resisted ? 0x9eb4cc : enemy.isUndead ? 0xffe066 : 0xc982ff, res.resisted ? 4 : 6);
            this.spawnFloatingText(enemy.x, enemy.getLabelY(), `${before - enemy.hp}`, res.resisted ? '#9db8d2' : enemy.isUndead ? '#ffe485' : '#e0b3ff', res.resisted ? '13px' : '15px');
            if (res.resisted && res.labelKo && res.colorHex) this.notifyElementalResist(enemy, res.labelKo, res.colorHex);
            if (died) this.onEnemyKilled(enemy);
          }
          for (const boss of this.encounterBosses) {
            if (!boss.alive || boss.isInvulnerable() || !z.containsPoint(boss.x, boss.groundY)) continue;
            if (boss.magicImmune) {
              this.notifyBossMagicImmune(boss);
            } else {
              const dir: 1 | -1 = boss.x >= z.x ? 1 : -1;
              const rawDmg = Math.round(z.baseDamage * (boss.isUndead ? 1.55 : 1.0));
              const res = applyElementalResistance(rawDmg, 'holy', boss.elementalResistances);
              const dmg = res.damage;
              const prevHp = boss.hp;
              const died = boss.takeDamage(dmg, dir, 60, 0);
              if (boss.hp < prevHp) {
                this.registerComboHit();
                this.spawnHitSparks(boss.x, boss.groundY - 56, res.resisted ? 0x9eb4cc : 0xffe066, res.resisted ? 5 : 8);
                this.spawnFloatingText(boss.x, boss.getLabelY(), `${prevHp - boss.hp}`, res.resisted ? '#9db8d2' : '#ffe485', res.resisted ? '14px' : '17px');
                if (res.resisted && res.labelKo && res.colorHex) this.notifyElementalResist(boss, res.labelKo, res.colorHex);
              }
              if (died) this.onBossDefeated();
            }
          }
        },
        (z) => {
          for (const m of this.partyMembers) {
            if (m.player.alive && z.containsPoint(m.player.x, m.player.groundY)) {
              const healed = m.player.heal(3); // +3 HP every 500ms = +6 HP/sec
              if (healed > 0) {
                this.spawnFloatingText(m.player.x, m.player.groundY - 74, `+${healed} HP`, '#7effb0', '13px');
                this.spawnHitSparks(m.player.x, m.player.groundY - 28, 0x7effb0, 4);
              }
            }
          }
        }
      );
    }

    // Update Boss Telegraph Strikes
    this.updateStrikeTasks(dtMs);
    // Also cover newly landed flasks and players entering the pool on this frame.
    for (const { player } of this.partyMembers) this.cleanseInHolyWater(player);

    // Update Pickups
    this.updatePickups(dtSec);

    // Check Wave Triggers / Clears
    if (this.gateHold) this.updatePassage(dtMs, input);
    else this.updateWaves(dtMs);

    // Update Camera, Parallax, Torch Uniforms & HUD
    this.updateCameraAndVisuals(realDtSec);

    // Broadcast authoritative world snapshot to Co-op Guests (~25Hz)
    if (coopManager.isHost()) {
      this.maybeBroadcastSnapshot(realDtMs);
    }
  }

  private cleanseInHolyWater(player: Player): void {
    if (!player.alive || !this.firePools.some(pool => pool.variant === 'holy' && pool.touchesGround(player))) return;
    if (!player.cleanseStatus()) return;
    this.spawnFloatingText(player.x, player.groundY - 96, '성수 정화!', '#94faff', '16px');
    this.drawRingBurstVfx(player.x, player.groundY - 30, 64, 0x7deaff, 300);
    this.spawnHitSparks(player.x, player.groundY - 36, 0xd2ffff, 8);
  }

  private tickOilFirePool(
    px: number,
    py: number,
    rx: number,
    ry: number,
    caster?: PartyMemberState
  ): void {
    for (const enemy of this.enemies) {
      if (!enemy.alive || Math.abs(enemy.x - px) > rx || Math.abs(enemy.groundY - py) > ry) continue;
      const dir: 1 | -1 = enemy.x >= px ? 1 : -1;
      const res = applyElementalResistance(oilFireDamage(enemy.enemyType), 'fire', enemy.elementalResistances);
      const dmg = res.damage;
      const before = enemy.hp;
      const died = enemy.takeDamage(dmg, dir, 18, 0);
      if (enemy.hp < before) {
        this.igniteEnemy(enemy, caster);
        this.registerComboHit();
        this.spawnHitSparks(enemy.x, enemy.groundY - 30, res.resisted ? 0x9eb4cc : 0xff8a24, res.resisted ? 3 : 5);
        this.spawnFloatingText(enemy.x, enemy.getLabelY(), `${before - enemy.hp}`, res.resisted ? '#9db8d2' : '#ffad54', res.resisted ? '12px' : '14px');
        if (res.resisted && res.labelKo && res.colorHex) this.notifyElementalResist(enemy, res.labelKo, res.colorHex);
        if (died) this.onEnemyKilled(enemy, caster);
      }
    }
    for (const boss of this.encounterBosses) {
      if (!boss.alive || boss.isInvulnerable() || boss.isStoneGuarding()) continue;
      const hitTarget = boss
        .getHitTargets()
        .find((t) => Math.abs(t.x - px) <= rx + t.rx * 0.5 && Math.abs(t.groundY - py) <= ry + t.ry * 0.5);
      if (!hitTarget) continue;
      const dir: 1 | -1 = hitTarget.x >= px ? 1 : -1;
      const partMult = hitTarget.damageMult ?? 1;
      if (partMult <= 0) continue;
      const rawDmg = Math.max(1, Math.round(oilFireDamage('boss') * partMult));
      const res = applyElementalResistance(rawDmg, 'fire', boss.elementalResistances);
      const dmg = res.damage;
      const before = boss.hp;
      const died = boss.takePartDamage(hitTarget.partId, dmg, dir, 18, 0);
      if (boss.hp < before || hitTarget.partId === 'left_hand' || hitTarget.partId === 'right_hand') {
        if (boss.hp < before) boss.applyBurn();
        this.registerComboHit();
        this.spawnHitSparks(hitTarget.x, hitTarget.groundY - 40, res.resisted ? 0x9eb4cc : 0xff8a24, res.resisted ? 4 : 7);
        this.spawnFloatingText(hitTarget.x, hitTarget.groundY - 92, `${boss.hp < before ? before - boss.hp : dmg}`, res.resisted ? '#9db8d2' : '#ffad54', res.resisted ? '13px' : '15px');
        if (res.resisted && res.labelKo && res.colorHex) this.notifyElementalResist(boss, res.labelKo, res.colorHex);
        if (died) this.onBossDefeated();
      }
    }
  }

  private triggerChestTrap(prop: DestructibleProp): void {
    const trap = prop.trap;
    if (!trap || prop.trapDisarmed) return;
    const spec = CHEST_TRAPS[trap];
    const cx = prop.x;
    const cy = prop.groundY;
    if (trap === 'poison_gas') {
      soundEngine.playTrapTrigger();
      this.queueNetEvent({ t: 'sfx', name: 'trap_trigger' });
      this.drawRingBurstVfx(cx, cy - 22, spec.radiusX, 0x52ff6e, 420);
      this.drawGroundShockwaveEllipseVfx(cx, cy, spec.radiusX, spec.radiusY, 0x3ee05a, 440);
      this.spawnHitSparks(cx, cy - 26, 0x7eff8c, 16);
      this.spawnFloatingText(cx, cy - 72, '☠ 독가스 함정!', '#7eff8c', '17px');
      for (const m of this.getAlivePartyMembers()) {
        if (Math.abs(m.player.x - cx) <= spec.radiusX && Math.abs(m.player.groundY - cy) <= spec.radiusY && m.player.z < 52) {
          const hit = this.applyDamageToPlayer(spec.damage, cx, 120, 0, m.player);
          if (hit && m.player.alive) m.player.applyPoison(spec.poisonMs ?? 5000);
        }
      }
    } else if (trap === 'arrow_volley') {
      soundEngine.playSwing(1.45);
      this.queueNetEvent({ t: 'sfx', name: 'swing', arg: 1.45 });
      const event = { t: 'trap_volley' as const, x: cx, gy: cy };
      showTrapVolley(this, event);
      this.queueNetEvent(event);
      this.spawnFloatingText(cx, cy - 72, '⚠ 화살 함정!', '#ff8596', '17px');
      const speed = spec.arrowSpeedX ?? TRAP_ARROW.speed;
      for (const dir of [-1, 1] as const) {
        this.projectiles.push(
          new Projectile(this, 'trap_arrow', false, cx + dir * TRAP_ARROW.offset, cy, TRAP_ARROW.height,
            dir * speed, 0, spec.damage, 1200, false)
        );
      }
    } else if (trap === 'fire_blast') {
      soundEngine.playTrapTelegraph();
      this.queueNetEvent({ t: 'sfx', name: 'trap_telegraph' });
      this.spawnFloatingText(cx, cy - 72, '⚠ 폭발 함정! 피하세요!', '#ffb454', '17px');
      const gfx = this.add.graphics().setDepth(cy - 2);
      this.strikeTasks.push({
        x: cx,
        groundY: cy,
        damage: spec.damage,
        timerMs: spec.fuseMs ?? 420,
        totalMs: spec.fuseMs ?? 420,
        style: 'fire_blast',
        radiusX: spec.radiusX,
        radiusY: spec.radiusY,
        gfx,
      });
    }
  }

  private isNearDetectedTrap(p: Player): boolean {
    if (!p.alive || p.classDef.id !== 'witchhunter') return false;
    return this.props.some(
      (prop) =>
        Boolean(prop.trap) &&
        !prop.broken &&
        !prop.trapDisarmed &&
        prop.trapDetected &&
        canDisarmChestTrap(p.classDef.id, p.alive, prop.x - p.x, prop.groundY - p.groundY)
    );
  }

  private updateChestTraps(input: InputSnapshot, dtSec: number): boolean {
    let localDisarmed = false;
    for (const prop of this.props) {
      prop.update(dtSec);
      if (!prop.trap || prop.broken || prop.trapDisarmed) continue;
      for (const m of this.partyMembers) {
        const p = m.player;
        const dx = prop.x - p.x;
        const dy = prop.groundY - p.groundY;
        if (!prop.trapDetected && canDetectChestTrap(m.classId, p.alive, dx, dy)) {
          if (prop.markTrapDetected()) {
            soundEngine.playGoChime();
            this.queueNetEvent({ t: 'sfx', name: 'go_chime' });
            this.spawnFloatingText(prop.x, prop.groundY - 82, `실비아 감지 · ${CHEST_TRAPS[prop.trap].nameKo}!`, '#8cf2ff', '14px');
          }
        }
        if (prop.trapDetected && canDisarmChestTrap(m.classId, p.alive, dx, dy)) {
          const isLocal = p === this.player;
          const mInput = isLocal ? input : m.remoteInput;
          const mRingOpen = isLocal ? this.ringMenu.isOpen() : m.ringOpen;
          if (!mRingOpen && (mInput.upJustPressed || mInput.ringNextPressed)) {
            const trap = prop.trap;
            if (prop.disarmAndOpen()) {
              if (this.secrets?.disarm(prop.x)) this.revealCache();
              const reward = disarmChestReward(trap);
              soundEngine.playTreasureFanfare();
              this.queueNetEvent({ t: 'sfx', name: 'treasure_fanfare' });
              this.drawRingBurstVfx(prop.x, prop.groundY - 22, 68, 0x8ef5ff, 340);
              this.spawnHitSparks(prop.x, prop.groundY - 24, 0xffe066, 14);
              this.spawnFloatingText(prop.x, prop.groundY - 76, `함정 해제! +${reward.gold}G +보너스`, '#8effc4', '16px');
              m.gold += reward.gold;
              m.score += reward.score;
              if (isLocal) {
                this.gold = m.gold;
                this.score = m.score;
                localDisarmed = true;
              }
              this.awardHeroXp(m, reward.gold);
              const baseDrop: PickupType = prop.guaranteedDrop ?? 'gold';
              const chest = prop.openChest;
              this.pickups.push(new FieldPickup(this, baseDrop, prop.x - 16, prop.groundY, { chest }));
              this.pickups.push(new FieldPickup(this, reward.bonusDrop, prop.x + 20, prop.groundY + 6, { chest }));
              break;
            }
          }
        }
      }
    }
    return localDisarmed;
  }

  private updateSylviaPickpocket(): void {
    if (this.stageEnded || this.bossDefeated) return;
    const nowMs = this.game.loop.time;
    for (const m of this.partyMembers) {
      if (m.classId !== 'witchhunter' || !m.player.alive || !m.player.isSliding()) continue;
      const p = m.player;
      const isLocal = p === this.player;
      const lowHp = p.hp / Math.max(1, p.maxHp) < 0.45;
      for (const enemy of this.enemies) {
        if (!enemy.alive || enemy.z > 42) continue;
        if (Math.abs(enemy.x - p.x) > SLIDE_PICKPOCKET_ENEMY_RX || Math.abs(enemy.groundY - p.groundY) > SLIDE_PICKPOCKET_ENEMY_RY) continue;
        const kind = enemy.enemyType === 'shadow_thief' ? 'shadow_thief' : 'regular';
        const outcome = this.pickpocketTracker.attempt(enemy, nowMs, kind, lowHp);
        if (!outcome.stolen) continue;
        soundEngine.playPickup();
        this.queueNetEvent({ t: 'sfx', name: 'pickup' });
        m.gold += outcome.gold;
        m.score += outcome.gold * 2;
        if (isLocal) {
          this.gold = m.gold;
          this.score = m.score;
        }
        this.awardHeroXp(m, outcome.gold);
        if (outcome.stunsTarget) enemy.applyStun(1500);
        this.spawnHitSparks(enemy.x, enemy.groundY - 38, 0xffe46b, 12);
        this.spawnFloatingText(enemy.x, enemy.getLabelY() - 10, `${outcome.label} +${outcome.gold}G`, '#ffe66d', '16px');
        if (outcome.drop) {
          this.pickups.push(new FieldPickup(this, outcome.drop, enemy.x + p.facing * 20, enemy.groundY + 6));
        }
      }
      for (const boss of this.encounterBosses) {
        if (!boss.alive || boss.isInvulnerable() || boss.z > 48) continue;
        if (Math.abs(boss.x - p.x) > SLIDE_PICKPOCKET_BOSS_RX || Math.abs(boss.groundY - p.groundY) > SLIDE_PICKPOCKET_BOSS_RY) continue;
        const outcome = this.pickpocketTracker.attempt(boss, nowMs, 'boss', lowHp);
        if (!outcome.stolen) continue;
        soundEngine.playTreasureFanfare();
        this.queueNetEvent({ t: 'sfx', name: 'treasure_fanfare' });
        m.gold += outcome.gold;
        m.score += outcome.gold * 2;
        if (isLocal) {
          this.gold = m.gold;
          this.score = m.score;
        }
        this.awardHeroXp(m, outcome.gold);
        this.spawnHitSparks(boss.x, boss.groundY - 56, 0xffe46b, 16);
        this.spawnFloatingText(boss.x, boss.getLabelY() - 12, `${outcome.label} +${outcome.gold}G`, '#ffe66d', '17px');
        if (outcome.drop) {
          this.pickups.push(new FieldPickup(this, outcome.drop, boss.x - p.facing * 32, boss.groundY + 12));
        }
      }
    }
  }

  private updateCoopRevive(dtMs: number): void {
    const downed = this.partyMembers
      .filter((m) => !m.player.alive)
      .map((m) => ({ slot: m.slot, x: m.player.x, groundY: m.player.groundY }));
    if (downed.length === 0) {
      this.reviveGfx?.clear();
      return;
    }
    const rescuers = this.partyMembers.map((m) => ({
      slot: m.slot,
      classId: m.classId,
      x: m.player.x,
      groundY: m.player.groundY,
      z: m.player.z,
      alive: m.player.alive,
      incapacitated: m.player.isSleeping() || Boolean(m.player.captureKind) || m.player.stunTimer > 0 || m.player.isKnockedDown(),
    }));
    const sanctuaries = this.sanctuaryZones
      .filter((sz) => sz.active)
      .map((sz) => ({ x: sz.x, groundY: sz.groundY, radiusX: sz.radiusX, radiusY: sz.radiusY }));

    const events = this.reviveTracker.tick(dtMs, downed, rescuers, sanctuaries);
    for (const ev of events) {
      const target = this.partyMembers.find((m) => m.slot === ev.slot);
      if (!target || target.player.alive) continue;
      const restored = target.player.revive(Math.round(target.player.maxHp * ev.hpRatio));
      soundEngine.playHeal();
      soundEngine.playGoChime();
      this.queueNetEvent({ t: 'sfx', name: 'heal' });
      this.queueNetEvent({ t: 'sfx', name: 'go_chime' });
      this.drawPillarVfx(target.player.x, target.player.groundY, 58, 0xfff4b2, ev.byCleric ? 0xd088ff : 0x66ffad, 520);
      this.drawRingBurstVfx(target.player.x, target.player.groundY - 26, 86, ev.byCleric ? 0xd89eff : 0x78ffb4, 400);
      this.spawnFloatingText(
        target.player.x,
        target.player.groundY - 96,
        ev.byCleric ? `성력 부활! +${restored} HP` : `동료 부활! +${restored} HP`,
        '#8cffbe',
        '18px'
      );
      this.showBanner(`P${target.slot + 1} ${target.name} 현장 부활!`, '#8cffbe', 1800);
    }

    this.drawReviveRings(
      this.partyMembers
        .filter((m) => !m.player.alive)
        .map((m) => ({ x: m.player.x, groundY: m.player.groundY, progress: this.reviveTracker.getProgress(m.slot) }))
    );
  }

  protected drawReviveRings(entries: ReadonlyArray<{ x: number; groundY: number; progress: number }>): void {
    const g = this.reviveGfx;
    if (!g) return;
    g.clear();
    if (entries.length === 0) return;
    const pulse = 0.55 + 0.35 * Math.sin(this.time.now * 0.008);
    for (const { x, groundY, progress } of entries) {
      g.lineStyle(2, progress > 0 ? 0xffe478 : 0xff748c, pulse);
      g.strokeEllipse(x, groundY, REVIVE_RADIUS_X * 1.45, REVIVE_RADIUS_Y * 1.45);
      if (progress > 0) {
        g.fillStyle(0x7effb8, 0.14 + progress * 0.22);
        g.fillEllipse(x, groundY, REVIVE_RADIUS_X * 1.45 * progress, REVIVE_RADIUS_Y * 1.45 * progress);
        // Crisp progress arc above the downed hero
        const barW = 54;
        const bx = x - barW / 2;
        const by = groundY - 56;
        g.fillStyle(0x140a18, 0.9).fillRect(bx - 1, by - 1, barW + 2, 8);
        g.fillStyle(0x7effb4, 1).fillRect(bx, by, Math.round(barW * progress), 6);
        g.lineStyle(1, 0xffe885, 0.95).strokeRect(bx - 1, by - 1, barW + 2, 8);
      }
    }
  }

  private resolveCarmillaWeb(web: Projectile): void {
    const boss = this.boss;
    if (!(boss instanceof BossCarmilla) || !boss.alive || this.stageEnded || this.bossDefeated) {
      web.destroy();
      return;
    }
    const snare = web.skin === 'carmilla_snare';
    for (const { player } of this.partyMembers) {
      if (!player.alive || player.captureKind || web.hitSet.has(player) || player.isEvadeInvuln() ||
          !web.overlapsCarmillaWeb(player.x, player.groundY, player.z, player.getDisplayHeight())) continue;
      if (snare) {
        if (!boss.catchWeb(web, player)) continue;
        this.spawnHitSparks(player.x, player.groundY - 48, 0xffbf6e, 14);
        web.destroy();
        return;
      }
      // One area hit per hero. A block cannot stop the net, but a well-timed
      // dodge or jump still avoids it during the final descent.
      if (this.applyDamageToPlayer(web.damage, boss.x, 0, 0, player, { magic: true, unblockable: true })) {
        web.hitSet.add(player);
        if (player.alive && !player.awakened) player.applyCarmillaVenom(5000);
      }
    }
    if (web.webLanded) {
      if (snare) this.spawnHitSparks(web.x, web.groundY, 0xff6771, 10);
      else this.emitProjectileImpact(web.kind, web.x, web.groundY, true);
      web.destroy();
    }
  }

  private tryHolyRescue(x: number, gy: number, owner: Player | undefined, rx: number, ry: number): void {
    if (!(this.boss instanceof BossCarmilla) || !this.boss.cutWebWithHolyWater(owner, x, gy, rx, ry)) return;
    this.drawRingBurstVfx(x, gy - 52, 76, 0x99faff, 360);
    this.spawnHitSparks(x, gy - 52, 0xc8f8ff, 16);
    soundEngine.playHolyWater();
  }

  private triggerProjectileGear(proj: Projectile, x: number, gy: number): void {
    const owner = proj.ownerPlayer;
    if (!owner) return;
    const effect = proj.claimForgeEffect();
    if (effect === 'flame_crossbow') {
      const { radiusX, radiusY, damageRatio } = IGNIS_FORGE.witchhunter.stats;
      this.castEffect(owner, 'forge', x, gy);
      this.drawGroundShockwaveEllipseVfx(x, gy, radiusX, radiusY, 0xff6735, 310);
      this.drawRingBurstVfx(x, gy - 36, 48, 0xffb35f, 230);
      // Keep the initial hit's knockback direction, including shots travelling left.
      this.damageEnemiesInRadius(x, gy, radiusX, radiusY, Math.max(1, Math.round(proj.damage * damageRatio)),
        120, 0, 0xff8635, 1, 0, 0, 'physical', false, this.getPartyMemberByPlayer(owner), 'fire', 'gear',
        proj.vx < 0 ? -1 : 1);
    } else if (effect === 'phoenix_reliquary') {
      const { stats: { radiusX, radiusY, heal }, color } = IGNIS_FORGE.cleric;
      this.castEffect(owner, 'forge');
      this.drawGroundShockwaveEllipseVfx(owner.x, owner.groundY, radiusX, radiusY, 0xedb8ff, 390);
      for (const { player } of this.partyMembers) {
        if (Math.abs(player.x - owner.x) > radiusX || Math.abs(player.groundY - owner.groundY) > radiusY) continue;
        const healed = player.heal(heal);
        if (healed <= 0) continue;
        const y = player.groundY - player.z;
        this.spawnHitSparks(player.x, y - 48, 0xffdf91, 8);
        this.spawnFloatingText(player.x, y - 100, `성물함 +${healed} HP`, color, '14px');
      }
    }
  }

  protected updateProjectiles(dtSec: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      if (!proj.active) {
        this.projectiles.splice(i, 1);
        continue;
      }

      proj.update(
        dtSec,
        (lx, lgy) => {
          this.firePools.push(new HolyFirePool(this, lx, lgy, proj.ownerPlayer, 'holy'));
          this.spawnHitSparks(lx, lgy - 10, 0x62d9ff, 12);
        },
        (lx, lgy) => {
          this.firePools.push(new HolyFirePool(this, lx, lgy, proj.ownerPlayer, 'oil'));
          this.drawRingBurstVfx(lx, lgy - 12, 76, 0xff8a24, 300);
          this.spawnHitSparks(lx, lgy - 12, 0xffaa38, 16);
        },
        (x, gy) => {
          const burning = proj.landsInOil(this.firePools);
          showWebLanding(this, x, gy, burning);
          this.queueNetEvent({ t: 'web_land', x, gy, burning });
          if (burning) this.spawnFloatingText(x, gy - 109, '그물 소각!', '#ffbd52', '16px');
        }
      );
      if (!proj.active) continue;

      if (proj.fromPlayer) {
        if (proj.kind === 'holy_flask' && Math.abs(proj.z - 52) <= 35) {
          this.tryHolyRescue(proj.x, proj.groundY, proj.ownerPlayer, 28, 20);
        }
        if (proj.kind === 'holy_flask' || proj.kind === 'oil_flask') continue;
        if (proj.ownerPlayer?.berserk && proj.kind === 'dagger') {
          const ally = this.partyMembers.find(({ player }) => player !== proj.ownerPlayer && player.alive &&
            Math.abs(player.x - proj.x) <= 34 && Math.abs(player.groundY - proj.groundY) <= 28);
          if (ally && this.applyDamageToPlayer(proj.damage, proj.ownerPlayer.x, 120, 0, ally.player)) {
            proj.destroy();
            continue;
          }
        }
        for (const e of this.enemies) {
          if (!e.alive || proj.hitSet.has(e) || (this.lift && e.z > proj.z + 50)) continue;
          if (Math.abs(e.x - proj.x) <= 34 && Math.abs(e.groundY - proj.groundY) <= 28) {
            if (proj.kind === 'dagger' && e.enemyType === 'flaming_sword') {
              proj.destroy();
              soundEngine.playGuard(false);
              this.spawnHitSparks(e.x, e.groundY - e.z - 25, 0xffc460, 6);
              this.spawnFloatingText(e.x, e.getLabelY(), '단검 면역', '#ffd896', '15px');
              break;
            }
            // Mirror Shield Sentinel (and guarding Crimson Knight) REFLECT bows & daggers directly back at the shooter!
            if ((proj.kind === 'dagger' || proj.kind === 'silver_bolt') && e.canReflectProjectiles(proj.vx)) {
              const shooter = proj.ownerPlayer && proj.ownerPlayer.alive ? proj.ownerPlayer : this.getNearestAlivePlayer(proj.x, proj.groundY);
              proj.reflect(shooter, e.enemyType === 'mirror_knight');
              soundEngine.playGuard(true);
              this.spawnHitSparks(e.x + e.facing * 20, e.groundY - 40, 0x9cf8ff, 10);
              this.spawnFloatingText(e.x, e.groundY - 82, '거울 반사!', '#9cf8ff', '16px');
              break;
            }
            proj.hitSet.add(e);
            const dir = proj.vx >= 0 ? 1 : -1;
            const projEl = playerProjectileElement(proj.kind, proj.ownerPlayer?.equippedWeaponId);
            const rawDmg = Math.round(proj.damage * (e.isUndead ? proj.undeadBonus : 1.0));
            const res = applyElementalResistance(rawDmg, projEl, e.elementalResistances);
            const dmg = res.damage;
            const hpBefore = e.hp;
            const guarded = e.isFrontalGuarding(dir);
            const died = e.takeDamage(dmg, dir, proj.kind === 'holy_orb' ? 185 : 120, 0);
            if (e.hp === hpBefore) continue;
            const caster = proj.ownerPlayer && this.getPartyMemberByPlayer(proj.ownerPlayer);
            if (proj.inflictsBurn && !guarded) this.igniteEnemy(e, caster, proj.weaponBurnDamage || undefined);
            soundEngine.playImpact(guarded || res.resisted ? 'block' : died ? 'finish' : proj.kind === 'holy_orb' ? 'heavy' : 'light');
            this.registerComboHit(guarded ? undefined : proj.ownerPlayer);
            this.emitProjectileImpact(proj.kind, e.x, e.groundY - 40);
            this.spawnFloatingText(
              e.x,
              e.groundY - 76,
              guarded
                ? `GUARD ${hpBefore - e.hp}`
                : `${hpBefore - e.hp}${!res.resisted && e.isUndead && proj.undeadBonus > 1.2 ? '!' : ''}`,
              res.resisted ? '#9db8d2' : proj.kind === 'holy_orb' ? '#e6c2ff' : '#a8ecff',
              res.resisted ? '14px' : '16px'
            );
            if (res.resisted && res.labelKo && res.colorHex) this.notifyElementalResist(e, res.labelKo, res.colorHex);
            if (died) this.onEnemyKilled(e, caster);
            if (!guarded) this.triggerProjectileGear(proj, e.x, e.groundY);
            if (!proj.piercing) {
              proj.destroy();
              break;
            }
          }
        }
        if (proj.reflected) continue;
        for (const boss of this.encounterBosses) {
          if (!proj.active || !boss.alive || boss.isInvulnerable() || proj.hitSet.has(boss)) continue;
          const matchedTarget = boss
            .getHitTargets()
            .find((t) => Math.abs(t.x - proj.x) <= t.rx + 8 && Math.abs(t.groundY - proj.groundY) <= t.ry + 8);
          if (matchedTarget) {
            proj.hitSet.add(boss);
            if (!proj.isMagic && this.bossBlocks(boss, Math.sign(proj.vx), false)) {
              proj.destroy();
              break;
            }
            if ((proj.kind === 'holy_orb' && boss.magicImmune) ||
                (boss.isStoneGuarding() && proj.kind === 'dagger')) {
              this.notifyBossMagicImmune(boss);
              if (!proj.piercing) proj.destroy();
            } else {
              const dir = proj.vx >= 0 ? 1 : -1;
              const partMult = matchedTarget.damageMult ?? 1.0;
              if (partMult <= 0) {
                boss.takePartDamage(matchedTarget.partId, 0, dir, 0, 0);
                this.spawnHitSparks(matchedTarget.x, matchedTarget.groundY - 56, 0xb8cce0, 6);
                if (!proj.piercing) proj.destroy();
              } else {
                const isFistPart = matchedTarget.partId === 'left_hand' || matchedTarget.partId === 'right_hand';
                const projEl = playerProjectileElement(proj.kind, proj.ownerPlayer?.equippedWeaponId);
                const rawDmg = Math.max(1, Math.round(proj.damage * (boss.isUndead ? proj.undeadBonus : 1.0) * partMult));
                const res = applyElementalResistance(rawDmg, projEl, boss.elementalResistances);
                const dmg = res.damage;
                const before = boss.hp;
                const died = boss.takePartDamage(matchedTarget.partId, dmg, dir, 90, 0);
                if (proj.inflictsBurn && !isFistPart && boss.hp < before) boss.applyBurn(proj.weaponBurnDamage || undefined);
                const shown = isFistPart ? dmg : before - boss.hp;
                soundEngine.playHit(!res.resisted && proj.kind === 'holy_orb');
                this.registerComboHit(shown > 0 ? proj.ownerPlayer : undefined);
                this.emitProjectileImpact(proj.kind, matchedTarget.x, matchedTarget.groundY - 56);
                this.spawnFloatingText(
                  matchedTarget.x,
                  matchedTarget.groundY - (isFistPart ? 74 : 110),
                  isFistPart
                    ? `주먹 ${shown}`
                    : partMult > 1.2 && !res.resisted
                      ? `WEAK ${shown}!`
                      : `${shown}`,
                  res.resisted ? '#9db8d2' : isFistPart ? '#ffbe55' : partMult > 1.2 ? '#ffe866' : proj.kind === 'holy_orb' ? '#e6c2ff' : '#a8ecff',
                  res.resisted ? '14px' : '17px'
                );
                if (res.resisted && res.labelKo && res.colorHex) this.notifyElementalResist(boss, res.labelKo, res.colorHex);
                if (died) this.onBossDefeated();
                if (shown > 0) this.triggerProjectileGear(proj, matchedTarget.x, matchedTarget.groundY);
                if (!proj.piercing) proj.destroy();
              }
            }
          }
        }
        // Player projectiles can also trigger interactive stage gimmicks (e.g., chandelier chains, bells, braziers, altars)!
        if (proj.active && proj.ownerPlayer && this.strikeLandmark(proj.ownerPlayer, {
          x: proj.x, groundY: proj.groundY, rangeX: 7, rangeY: 7,
        }) && !proj.piercing) proj.destroy();
        if (proj.active && this.lift?.hitSwitch(proj.x, proj.groundY)) {
          this.switchLift(true);
          if (!proj.piercing) proj.destroy();
        }
        if (proj.active) {
          const gimmickCb = this.createGimmickCallbacks();
          for (const gimmick of this.gimmicks) {
            if (!gimmick.isAttackable(this.arenaMinX, this.arenaMaxX) || proj.hitSet.has(gimmick)) continue;
            const hr = gimmick.getHitRadius();
            if (Math.abs(gimmick.x - proj.x) <= hr.rx && Math.abs(gimmick.groundY - proj.groundY) <= hr.ry) {
              proj.hitSet.add(gimmick);
              if (gimmick.onHitByPlayer(proj.damage, gimmickCb)) {
                this.spawnHitSparks(gimmick.x, gimmick.groundY - 38, 0xffe47a, 8);
                if (!proj.piercing) {
                  proj.destroy();
                  break;
                }
              }
            }
          }
        }
      } else if (isCarmillaWeb(proj.skin)) {
        this.resolveCarmillaWeb(proj);
      } else {
        if (proj.kind === 'magma_web' && proj.landsInOil(this.firePools)) continue;
        const isGroundWave = proj.kind === 'boss_shockwave' || proj.kind === 'lava_wave';
        const isSlashWave = proj.kind === 'blood_wave' || proj.kind === 'eclipse_slash';
        const isHighOrb =
          proj.kind === 'cultist_orb' ||
          proj.kind === 'cultist_soul' ||
          proj.kind === 'soul_orb' ||
          proj.kind === 'cursed_coin' ||
          proj.kind === 'magma_orb' ||
          proj.kind === 'storm_bolt' ||
          proj.kind === 'magma_web' ||
          proj.kind === 'dagger' ||
          proj.kind === 'silver_bolt' ||
          proj.kind === 'trap_arrow';
        const net = proj.webProgress !== undefined ? webSize(proj.webProgress) : undefined;
        const hitDistX = net ? net.width / 2 + 5 : proj.reflected ? 36 : isGroundWave || isSlashWave ? 42 : 28;
        const hitDistY = net ? net.width * 0.52 : proj.reflected ? 30 : 26;
        for (const m of this.partyMembers) {
          const tp = m.player;
          if (!tp.alive || tp.captureKind === 'mimic') continue;
          if (Math.abs(tp.x - proj.x) <= hitDistX && Math.abs(tp.groundY - proj.groundY) <= hitDistY &&
              proj.overlapsHeroHeight(tp.z, tp.getDisplayHeight())) {
            // Sliding ducks cleanly under mid/high projectiles (cultist orbs & soul orbs!)
            if (isHighOrb && tp.isLowProfile()) {
              if (!proj.hitSet.has(tp)) {
                proj.hitSet.add(tp);
                if (this.evadeTextCooldownMs <= 0) {
                  this.evadeTextCooldownMs = 300;
                  this.spawnFloatingText(tp.x, tp.groundY - 56, 'LOW EVADE!', '#ffe285', '13px');
                }
              }
              continue;
            }
            if (tp.isEvadeInvuln()) {
              if (!proj.hitSet.has(tp)) {
                proj.hitSet.add(tp);
                if (this.evadeTextCooldownMs <= 0) {
                  this.evadeTextCooldownMs = 300;
                  this.spawnFloatingText(tp.x, tp.groundY - tp.z - 80, 'EVADE!', '#96f0ff', '14px');
                }
              }
              continue;
            }
            if (proj.parryWithSunShield(tp)) {
              soundEngine.playGuard(true);
              this.drawRingBurstVfx(proj.x, proj.groundY - proj.z, 68, 0xffda65, 310);
              this.spawnHitSparks(proj.x, proj.groundY - proj.z, 0xffee89, 15);
              this.spawnFloatingText(tp.x, tp.groundY - 105, '태양로 방패 · 반사!', '#ffdf84', '16px');
              break;
            }
            const physicalSlam = proj.kind === 'boss_shockwave' &&
              this.boss instanceof SecretMidBoss && this.boss.archetype === 'minotaur';
            const hit = this.applyDamageToPlayer(proj.damage, proj.x, 180, isGroundWave || isSlashWave ? 160 : 0, tp, {
              magic: proj.isMagic && !physicalSlam, burn: proj.inflictsBurn && !physicalSlam,
            });
            if (hit && net) {
              this.emitProjectileImpact(proj.kind, tp.x, tp.groundY - tp.z - tp.getDisplayHeight() * 0.48);
            } else if (hit) {
              this.emitProjectileImpact(proj.kind, proj.x, proj.groundY - proj.z, proj.inflictsPoison);
            }
            if (hit && proj.reflected) {
              this.spawnFloatingText(tp.x, tp.groundY - tp.z - 96, '반사 화살 피격!', '#9cf8ff', '15px');
            }
            if (hit && proj.inflictsSlow && tp.alive && !tp.awakened) {
              tp.applyWeb();
              this.spawnFloatingText(tp.x, tp.groundY - tp.z - 130, '거미줄!  이동·공격 둔화', '#ffde89', '15px');
            }
            if (hit && proj.inflictsPoison && tp.alive && !tp.awakened) {
              tp.applyPoison(5000);
            }
            proj.destroy();
            break;
          }
        }
      }
    }
    // Resolve after every net and flask, independent of projectile insertion order.
    if (this.boss instanceof BossCarmilla) {
      for (const pool of this.firePools) {
        if (pool.active && pool.variant === 'holy') {
          this.tryHolyRescue(pool.x, pool.groundY, pool.owner, pool.radiusX, pool.radiusY);
        }
      }
    }
  }

  protected updateStrikeTasks(dtMs: number): void {
    for (let i = this.strikeTasks.length - 1; i >= 0; i--) {
      const task = this.strikeTasks[i];
      if (task.style === 'gale_lightning' && !(this.boss instanceof BossVesper && this.boss.performingGale)) {
        task.gfx.destroy();
        this.strikeTasks.splice(i, 1);
        continue;
      }
      task.timerMs -= dtMs;
      const progress = Phaser.Math.Clamp(1 - task.timerMs / Math.max(1, task.totalMs), 0, 1);

      const palette = strikes[task.style];
      drawStrikeWarning(task.gfx, task, progress);

      if (task.timerMs <= 0) {
        task.gfx.destroy();
        this.strikeTasks.splice(i, 1);

        if (palette.art === 'thunder') {
          soundEngine.playLightning();
          this.queueNetEvent({ t: 'sfx', name: 'lightning' });
        } else if (palette.art === 'blood') {
          soundEngine.playMagic();
          this.queueNetEvent({ t: 'sfx', name: 'magic' });
        } else {
          soundEngine.playBossSlam();
          this.queueNetEvent({ t: 'sfx', name: 'slam' });
        }
        this.drawPillarVfx(task.x, task.groundY, 56, palette.inner, palette.outer, 350, task.style);
        this.cameras.main.shake(120, 0.007);
        if (!this.stageEnded) {
          for (const m of this.partyMembers) {
            if (
              m.player.alive &&
              Math.abs(m.player.x - task.x) <= task.radiusX &&
              Math.abs(m.player.groundY - task.groundY) <= task.radiusY
            ) {
              // Falling ceiling masonry deals physical, non-burning damage.
              const masonry = task.style === 'falling_rock' ||
                (task.style === 'molten_drop' &&
                  this.boss instanceof SecretMidBoss && this.boss.archetype === 'minotaur');
              const fiery = task.style === 'eclipse_meteor' || task.style === 'fire_blast' || (task.style === 'molten_drop' && !masonry);
              const hit = this.applyDamageToPlayer(task.damage, task.x, 180, 190, m.player, { magic: !masonry, burn: fiery });
              if (hit) {
                task.onHitPlayer?.();
                if (task.style === 'blood_drain') {
                  const siphonHost =
                    this.encounterBosses.find((b) => b.alive && b instanceof BossCarmilla) ??
                    (this.boss?.alive ? this.boss : undefined);
                  if (siphonHost) {
                    const sx = Math.round(m.player.x);
                    const sy = Math.round(m.player.groundY - m.player.z - 42);
                    const tx = Math.round(siphonHost.x);
                    const ty = Math.round(siphonHost.groundY - siphonHost.z - 64);
                    showBloodDrainStream(this, sx, sy, tx, ty);
                    this.queueNetEvent({ t: 'drain', x: sx, y: sy, tx, ty });
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  protected updatePickups(dtSec: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      if (!pk.active) {
        this.pickups.splice(i, 1);
        continue;
      }
      pk.update(dtSec);
      const supply =
        pk.type === 'scroll' ||
        pk.type === 'dagger_pack' ||
        pk.type === 'holy_water_pack' ||
        pk.type === 'oil_pack';
      const picker = this.partyMembers.find(
        (m) => m.player.alive && Math.abs(pk.x - m.player.x) <= 38 && Math.abs(pk.groundY - m.player.groundY) <= 30 &&
          !(m.player.awakened && pk.type === 'meat') &&
          (pk.type !== 'potion_pack' || m.ringItems.some(slot => slot.id === 'potion' && slot.count < slot.maxCount)) &&
          (!supply || m.classId !== 'mage' || m.player.spellCooldownsMs.some(ms => ms > 0))
      );
      if (picker) {
        const isLocal = picker.player === this.player;
        soundEngine.playPickup();
        this.queueNetEvent({ t: 'sfx', name: 'pickup' });
        if (pk.type === 'gold') {
          const gVal = pk.goldValue;
          picker.gold += gVal;
          picker.score += gVal * 2;
          if (isLocal) {
            this.gold = picker.gold;
            this.score = picker.score;
          }
          this.awardHeroXp(picker, gVal);
          const flyY = pk.groundY - pk.z - 16;
          this.spawnFlyingGoldToHud(pk.x, flyY, gVal, isLocal);
          this.queueNetEvent({
            t: 'gold_fly',
            x: Math.round(pk.x),
            y: Math.round(flyY),
            amount: gVal,
            slot: picker.slot,
          });
          this.spawnFloatingText(pk.x, pk.groundY - 40, `+${gVal} G`, '#ffe066', '15px');
        } else if (pk.type === 'weapon' && pk.weaponId) {
          this.acquireWeapon(pk.weaponId, true, picker);
        } else if (pk.type === 'meat') {
          const healed = picker.player.heal(42);
          soundEngine.playHeal();
          this.queueNetEvent({ t: 'sfx', name: 'heal' });
          this.spawnFloatingText(pk.x, pk.groundY - 40, `+${healed} HP (고기)`, '#6eff9e', '15px');
        } else if (picker.classId === 'mage' && supply) {
          const seconds = (pk.type === 'scroll' ? 5 : 2) + picker.player.bonuses.spellSupplySeconds;
          picker.player.rechargeSpells(seconds * 1000);
          this.spawnFloatingText(pk.x, pk.groundY - 40, `주문 재충전 −${seconds}초`, '#8cf2ff', '15px');
        } else if (pk.type === 'scroll') {
          if (isLocal) this.ringMenu.addItem('magic_scroll', 1);
          else {
            const sl = picker.ringItems.find((s) => s.id === 'magic_scroll');
            if (sl) sl.count = Math.min(sl.maxCount, sl.count + 1);
          }
          this.spawnFloatingText(pk.x, pk.groundY - 40, '마법 스크롤 +1', '#d9a3ff', '15px');
        } else if (pk.type === 'dagger_pack') {
          if (isLocal) this.ringMenu.addItem('dagger', 4);
          else {
            const sl = picker.ringItems.find((s) => s.id === 'dagger');
            if (sl) sl.count = Math.min(sl.maxCount, sl.count + 4);
          }
          this.spawnFloatingText(pk.x, pk.groundY - 40, '투척 단검 +4', '#dce6f2', '15px');
        } else if (pk.type === 'holy_water_pack') {
          if (isLocal) this.ringMenu.addItem('holy_water', 2);
          else {
            const sl = picker.ringItems.find((s) => s.id === 'holy_water');
            if (sl) sl.count = Math.min(sl.maxCount, sl.count + 2);
          }
          this.spawnFloatingText(pk.x, pk.groundY - 40, '성수병 +2', '#7ae7ff', '15px');
        } else if (pk.type === 'oil_pack') {
          if (isLocal) this.ringMenu.addItem('burning_oil', 2);
          else {
            const sl = picker.ringItems.find((s) => s.id === 'burning_oil');
            if (sl) sl.count = Math.min(sl.maxCount, sl.count + 2);
          }
          this.spawnFloatingText(pk.x, pk.groundY - 40, '기름병 +2', '#ffad54', '15px');
        } else if (pk.type === 'potion_pack') {
          if (isLocal) this.ringMenu.addItem('potion', 1);
          else {
            const sl = picker.ringItems.find((s) => s.id === 'potion');
            if (sl) sl.count = Math.min(sl.maxCount, sl.count + 1);
          }
          this.spawnFloatingText(pk.x, pk.groundY - 40, '치유 물약 +1', '#ff9f9f', '15px');
        }
        pk.collect();
        this.pickups.splice(i, 1);
      }
    }
  }

  private updateBattleMusic(phase = 0): void {
    soundEngine.setBattleIntensity(phase > 1 || this.comboCount >= 10 ? 2 : phase || this.waveActive ? 1 : 0);
  }

  protected updateCameraAndVisuals(realDtSec: number): void {
    for (const boss of this.encounterBosses) boss.syncArtwork();
    this.updateBattleMusic(this.boss?.phase);
    const cam = this.cameras.main;
    const alive = this.getAlivePartyMembers();
    const focusX =
      coopManager.isHost() && alive.length > 0
        ? alive.reduce((sum, m) => sum + m.player.x, 0) / alive.length
        : this.player.x;
    const fixed = this.waveActive || !!this.gateHold;
    const reverse = this.backwards;
    let target = focusX - cam.width * (reverse ? 0.58 : 0.42);
    // A single scout at the leading edge can pull the camera along even
    // when three party members stand still on the other side of the room.
    if (!fixed && coopManager.isHost()) {
      for (const m of alive) {
        target = reverse ? Math.min(target, m.player.x - cam.width * 0.22)
          : Math.max(target, m.player.x - cam.width * 0.78);
      }
    }
    const targetScrollX = Phaser.Math.Clamp(
      target,
      fixed || reverse ? this.arenaMinX : cam.scrollX,
      !fixed && reverse ? cam.scrollX : Math.max(this.arenaMinX, this.arenaMaxX - cam.width)
    );
    cam.scrollX += (targetScrollX - cam.scrollX) * Math.min(1, realDtSec * 6.5);

    this.updateParallaxBackgrounds(cam.scrollX);

    const fx = getArcadePostFX(cam);
    if (fx) {
      const effectiveTarget =
        this.boss && this.boss.alive && this.boss.phase === 3
          ? 0.78 + 0.24 * Math.sin(this.game.loop.time * 0.008)
          : this.crimsonTarget;
      fx.crimsonIntensity += (effectiveTarget - fx.crimsonIntensity) * Math.min(1, realDtSec * 3.5);
      const visibleLights: Array<{ nx: number; ny: number; intensity: number }> = [];
      for (const t of this.torchSprites) {
        const sx = t.x - cam.scrollX;
        if (sx >= -80 && sx <= cam.width + 80) {
          visibleLights.push({
            nx: sx / cam.width,
            ny: 1.0 - t.y / cam.height,
            intensity: 1.0,
          });
          if (visibleLights.length >= 4) break;
        }
      }
      fx.stageScroll = Math.max(0, cam.scrollX) * 0.19 / cam.width;
      fx.setTorches(visibleLights);
    }

    for (const { player } of this.partyMembers) syncBurnArt(player, player.isBurning());
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      syncBurnArt(enemy, enemy.isBurning());
      enemy.updateDamageTrail(realDtSec);
      enemy.syncHpBar();
    }
    for (const enemy of this.dyingEnemies) {
      if (!enemy.sprite.active) continue;
      syncBurnArt(enemy, false);
      enemy.updateDamageTrail(realDtSec);
      enemy.syncHpBar();
    }
    for (const boss of this.encounterBosses) {
      syncBurnArt(boss, boss.isBurning(), true);
      boss.updateDamageTrail(realDtSec);
    }

    const targetHpW = Math.round(this.hudHpBarWidth * Phaser.Math.Clamp(this.player.hp / this.player.maxHp, 0, 1));
    const curTrailW = this.hpTrailFill.displayWidth;
    if (curTrailW > targetHpW) {
      this.hpTrailFill.setDisplaySize(Math.max(targetHpW, curTrailW - 110 * realDtSec), 12);
    } else {
      this.hpTrailFill.setDisplaySize(targetHpW, 12);
    }

    this.updateGoldRollingCounter(realDtSec);
    this.refreshHud();
  }

  // ==================== CO-OP SNAPSHOT BROADCAST & GUEST RENDERING ====================

  private snapshotBoss(boss: BossBase, name: string): NetBossState {
    return {
      type: this.stageDef.bossType,
      art: boss.getArtPose(),
      caption: bossCaption(boss, name),
      x: Math.round(boss.x * 10) / 10,
      groundY: Math.round(boss.groundY * 10) / 10,
      z: Math.round(boss.z * 10) / 10,
      facing: boss.facing,
      animKey: boss.getAnimKey(),
      animState: boss.getAnimState(),
      animRate: boss.sprite.anims.timeScale === 1 ? undefined : boss.sprite.anims.timeScale,
      motion: boss.getMotionAction(),
      motionProg: Math.round(boss.getMotionProgress() * 100) / 100,
      hp: boss.hp,
      maxHp: boss.maxHp,
      trailHp: Math.round(boss.trailHp),
      phase: boss.phase,
      alive: boss.alive,
      burning: boss.isBurning() || undefined,
      invuln: boss.isInvulnerable(),
      stun: boss.stunTimer > 0,
      hitFlash: boss.hitFlashTimer > 0,
    };
  }

  protected getSecretRoomNetState(): WorldSnapshot['secretRoom'] {
    return undefined;
  }

  protected applySecretRoomNetState(_state: NonNullable<WorldSnapshot['secretRoom']>): void {
    // Overridden in SecretRoomScene
  }

  protected maybeBroadcastSnapshot(realDtMs: number): void {
    this.snapshotSendAccumMs += realDtMs;
    if (this.snapshotSendAccumMs < 40) return; // ~25Hz
    this.snapshotSendAccumMs = 0;

    const players: NetPlayerState[] = this.partyMembers.map((m) => {
      const isLocal = m.player === this.player;
      return {
        slot: m.slot,
        name: m.name,
        classId: m.classId,
        x: Math.round(m.player.x * 10) / 10,
        groundY: Math.round(m.player.groundY * 10) / 10,
        z: Math.round(m.player.z * 10) / 10,
        facing: m.player.facing,
        animKey: m.player.getAnimKey(),
        animState: m.player.getAnimState(),
        motion: m.player.getMotionAction(),
        motionProg: Math.round(m.player.getMotionProgress() * 100) / 100,
        hp: m.player.hp,
        awakened: m.player.awakened,
        maxHp: m.player.maxHp,
        trailHp: Math.round(m.player.trailHp),
        alive: m.player.alive,
        burning: m.player.isBurning() || undefined,
        captureKind: m.player.captureKind,
        captureMs: Math.ceil(m.player.captureMs) || undefined,
        webTimerMs: Math.ceil(m.player.webTimerMs) || undefined,
        webAttackSlowed: m.player.webAttackTimerMs > 0 || undefined,
        carmillaStunned: m.player.carmillaStunned || undefined,
        petrified: m.player.stunTimer > 0 && !m.player.carmillaStunned || undefined,
        guarding: m.player.guarding,
        crouching: m.player.crouching || undefined,
        invuln: m.player.invulnTimer > 0,
        hitFlash: m.player.hitFlashTimer > 0,
        knockdown: m.player.knockdownPhase !== 'none' || m.player.knockdownTimer > 120,
        kdPhase: m.player.knockdownPhase,
        kdDir: m.player.knockdownDir,
        kdProg: Math.round(m.player.getKnockdownProgress() * 100) / 100,
        kdBounced: m.player.knockdownBounced,
        eclipsePoints: m.player.eclipse.points,
        eclipseMs: Math.round(m.player.eclipse.activeMs),
        specialRatio: Math.floor(m.player.getSpecialReadyRatio() * 1000) / 1000,
        holyEmpowered: m.player.isHolyEmpowered(),
        bloodRageRatio: Math.round(m.player.getBloodRageBonusRatio() * 100) / 100,
        whirlwinding: m.player.isWhirlwinding(),
        score: isLocal ? this.score : m.score,
        gold: isLocal ? this.gold : m.gold,
        kills: isLocal ? this.kills : m.kills,
        canFinish: m.player.finishWindow.remaining > 0,
        canBranch: m.player.finishWindow.branchTargetX !== undefined || undefined,
        attackItemCooldownMs: Math.ceil(m.player.attackItemCooldownMs),
        reviveProgress: !m.player.alive ? Math.round(this.reviveTracker.getProgress(m.slot) * 100) / 100 : undefined,
        spellCooldownsMs: m.classId === 'mage' ? m.player.spellCooldownsMs.map(Math.ceil) : undefined,
        comboCount: this.comboCount,
        maxCombo: Math.max(this.maxCombo, m.maxCombo),
        equippedWeaponId: isLocal ? this.equippedWeaponId : m.equippedWeaponId,
        ignisGear: m.player.ignisGear,
        ownedWeapons: isLocal ? [...this.ownedWeapons] : [...m.ownedWeapons],
        unlockedSkills: m.player.getUnlockedSkills(),
        heroLevel: m.player.heroLevel,
        heroXp: m.player.heroXp,
        cursedSwings: m.player.cursedSwings || undefined,
        sunBuffMs: Math.ceil(m.player.sunBuffTimerMs) || undefined,
        wardMs: Math.ceil(m.player.wardTimerMs) || undefined,
        ringSlots: isLocal
          ? this.ringMenu.getItemSlots()
          : m.ringItems.map((s) => ({ id: s.id, count: s.count })),
        ringOpen: isLocal ? this.ringMenu.isOpen() : m.ringOpen,
      };
    });

    const snap: WorldSnapshot = {
      kind: 'snapshot',
      tick: ++this.snapshotTick,
      stageId: this.stageDef.id,
      isSecretRoom: this.isSecretRoomScene,
      elapsedSeconds: Math.round(this.stageElapsedSec * 100) / 100,
      waveActive: this.waveActive,
      merit: this.merit.current,
      comboMs: Math.round(this.comboDecayMs),
      currentWaveIdx: this.currentWaveIdx,
      route: this.route,
      secrets: this.secrets?.state,
      lift: this.lift?.cue,
      gate: this.gateHold && { index: this.gateHold.index, progress: this.gateHold.progress },
      arenaMinX: this.arenaMinX,
      arenaMaxX: this.arenaMaxX,
      cameraScrollX: Math.round(this.cameras.main.scrollX),
      crimsonTarget: this.crimsonTarget,
      goBannerVisible: this.goBanner?.visible ?? false,
      bossHudVisible: this.bossHudContainer?.visible ?? false,
      players,
      spawnWarnings: this.waveDirector?.warnings.length ? this.waveDirector.warnings : undefined,
      enemies: this.enemies.map((e) => ({
        id: this.getNetId(e),
        type: e.enemyType,
        concealed: e.concealed || undefined,
        strikeMs: e.getStrikeCueMs(),
        spell: e.getSpellPose(),
        x: Math.round(e.x * 10) / 10,
        groundY: Math.round(e.groundY * 10) / 10,
        z: Math.round(e.z * 10) / 10,
        facing: e.facing,
        animKey: e.getAnimKey(),
        animState: e.getAnimState(),
        motion: e.getMotionAction(),
        motionProg: Math.round(e.getMotionProgress() * 100) / 100,
        hp: e.hp,
        maxHp: e.maxHp,
        trailHp: Math.round(e.trailHp),
        alive: e.alive,
        burning: e.isBurning() || undefined,
        stun: e.stunTimer > 0,
        knockdown: e.knockdownTimer > 120,
        hitFlash: e.hitFlashTimer > 0,
      })),
      boss: this.boss?.alive ? this.snapshotBoss(this.boss, this.secondBoss ? this.boss.displayNameKo : this.bossMeter.name.text) : null,
      secondBoss: this.secondBoss?.alive ? this.snapshotBoss(this.secondBoss, this.secondBoss.displayNameKo) : undefined,
      gargoyleEntry: this.gargoyleAmbush?.clock.cue,
      projectiles: this.projectiles
        .filter((pr) => pr.active)
        .map((pr) => ({
          id: this.getNetId(pr),
          kind: pr.kind,
          skin: pr.skin,
          fromPlayer: pr.fromPlayer,
          inflictsPoison: pr.inflictsPoison || undefined,
          webProgress: pr.webProgress,
          x: Math.round(pr.x),
          groundY: Math.round(pr.groundY),
          z: Math.round(pr.z),
          vx: pr.skin === 'ignis_wave' ? pr.vx : Math.round(pr.vx),
          angle: Math.round(pr.sprite.angle),
        })),
      firePools: this.firePools
        .filter((fp) => fp.active)
        .map((fp) => ({
          id: this.getNetId(fp),
          x: Math.round(fp.x),
          groundY: Math.round(fp.groundY),
          lifeMs: Math.round(fp.lifeMs),
          variant: fp.variant === 'oil' ? ('oil' as const) : undefined,
        })),
      sanctuaryZones: this.sanctuaryZones
        .filter((sz) => sz.active)
        .map((sz) => ({
          id: this.getNetId(sz),
          x: Math.round(sz.x),
          groundY: Math.round(sz.groundY),
          lifeMs: Math.round(sz.lifeMs),
        })),
      pickups: this.pickups
        .filter((pk) => pk.active)
        .map((pk) => ({
          id: this.getNetId(pk),
          type: pk.type,
          weaponId: pk.weaponId,
          goldValue: pk.goldValue,
          x: Math.round(pk.x),
          groundY: Math.round(pk.groundY),
          z: Math.round(pk.z),
        })),
      props: this.props.map((pr, idx) => ({
        idx,
        broken: pr.broken,
        chestEmpty: pr.openChest?.empty || undefined,
        hp: pr.hp,
        trapDetected: pr.trapDetected || undefined,
        trapDisarmed: pr.trapDisarmed || undefined,
      })),
      hazards: this.hazards.map((hz, idx) => ({ idx, ...hz.getNetState() })),
      rockfall: this.dynamicEvents?.getRockfall(),
      stageOverlay: this.dynamicEvents?.overlay,
      routeCues: this.encounterCues?.slice(),
      gimmicks: this.gimmicks.map((g, idx) => g.getNetState(idx)),
      strikes: this.strikeTasks.map((st) => ({
        id: this.getNetId(st),
        x: Math.round(st.x),
        groundY: Math.round(st.groundY),
        radiusX: st.radiusX,
        radiusY: st.radiusY,
        style: st.style,
        progress: Math.round(Phaser.Math.Clamp(1 - st.timerMs / Math.max(1, st.totalMs), 0, 1) * 100) / 100,
      })),
      secretDoors: this.secretDoors.map((d) => ({
        id: d.def.id, cleared: d.cleared, open: d.art.state === 'open' || undefined,
      })),
      sunBellRings: this.sunBell.rings || undefined,
      sunBellAwakened: this.sunBell.awakened || undefined,
      difficulty: this.runDifficulty !== 'normal' ? this.runDifficulty : undefined,
      continuesUsed: this.continuesUsed || undefined,
      dragonSlain: this.dragonSlain || undefined,
      continuePrompt: this.continueActive
        ? {
            secondsLeft: Math.max(0, Math.ceil(this.continueCountdownMs / 1000)),
            continuesUsed: this.continuesUsed,
            remainingCredits: MAX_ARCADE_CONTINUES - this.continuesUsed,
          }
        : null,
      secretRoom: this.getSecretRoomNetState(),
      events: this.pendingNetEvents,
    };

    this.pendingNetEvents = [];
    coopManager.broadcastFromHost(snap);
  }

  protected updateGuestFrame(input: InputSnapshot, realDtMs: number, realDtSec: number): void {
    // 1. Handle local Ring Menu & Quickslots (NEVER pauses world!)
    const ringWasOpen = this.ringMenu.isOpen();
    if (!this.stageEnded && !this.secretRoomEntering && this.player.alive && !this.helpOpen) {
      if (this.ringNavCooldown > 0) this.ringNavCooldown -= realDtMs;

      if (!ringWasOpen) {
        if (input.quickSlotPressed) {
          this.useQuickSlot(input.quickSlotPressed);
        } else if (input.ringTogglePressed) {
          this.ringMenu.openMenu(0, 'tab');
        } else if (input.ringPrevPressed) {
          this.ringMenu.openMenu(0, 'q');
        } else if (input.ringNextPressed && !this.isNearDetectedTrap(this.player) && !this.nearDoor(this.player)) {
          this.ringMenu.openMenu(0, 'e');
        }
      } else {
        const closePressed =
          input.ringTogglePressed || input.ringPrevPressed || input.ringNextPressed || input.cancelPressed;
        if (closePressed && this.ringMenu.canAcceptCloseInput()) {
          this.ringMenu.closeMenu(true);
        } else if (input.moveX < 0 && this.ringNavCooldown <= 0) {
          this.ringMenu.rotate(-1);
          this.ringNavCooldown = 170;
        } else if (input.moveX > 0 && this.ringNavCooldown <= 0) {
          this.ringMenu.rotate(1);
          this.ringNavCooldown = 170;
        } else if (input.confirmPressed && this.ringMenu.canAcceptCloseInput()) {
          const sel = this.ringMenu.getSelectedSlot();
          if (sel) {
            if (sel.spellSlot) {
              this.ringMenu.closeMenu(false);
              this.triggerSpell(sel.spellSlot);
            } else if (sel.kind === 'weapon' && sel.weaponId) {
              this.ringMenu.closeMenu(false);
              coopManager.sendToHost({ kind: 'action', action: 'equip_weapon', weaponId: sel.weaponId });
            } else if (sel.count > 0) {
              this.ringMenu.closeMenu(false);
              this.triggerQuickItem(sel.id as RingItemId);
            } else {
              soundEngine.playGuard(false);
            }
          }
        }
      }
    }

    // 2. Accumulate & send guest input packet to Host (~30Hz, immediate on edge press)
    const controlsLocked = ringWasOpen || this.ringMenu.isOpen() || this.helpOpen || this.stageEnded;
    const pkt: GuestInputPacket = this.pendingGuestInput ?? {
      kind: 'input',
      seq: ++this.guestInputSeq,
      moveX: 0,
      moveY: 0,
      attackHeld: false,
      guardHeld: false,
      ringOpen: this.ringMenu.isOpen(),
      upJustPressed: false,
      attackPressed: false,
      jumpPressed: false,
      guardPressed: false,
      specialPressed: false,
      eclipseAction: null,
      specialCommandDir: 0,
      stunStrikeDir: 0,
      risingLauncherPressed: false,
      megaCrashPressed: false,
      dashTriggerDir: 0,
      slideTriggerDir: 0,
      slideShortcutPressed: false,
      ringNextPressed: false,
    };
    pkt.ringOpen = this.ringMenu.isOpen();
    if (controlsLocked) {
      pkt.moveX = 0;
      pkt.moveY = 0;
      pkt.attackHeld = false;
      pkt.guardHeld = false;
    } else {
      pkt.moveX = (input.moveX < 0 ? -1 : input.moveX > 0 ? 1 : 0) as -1 | 0 | 1;
      pkt.moveY = (input.moveY < 0 ? -1 : input.moveY > 0 ? 1 : 0) as -1 | 0 | 1;
      pkt.attackHeld = input.attackHeld;
      pkt.guardHeld = input.guardHeld;
      pkt.upJustPressed = pkt.upJustPressed || input.upJustPressed;
      mergeCombatPresses(pkt, input);
      pkt.ringNextPressed = pkt.ringNextPressed || input.ringNextPressed;
    }
    this.pendingGuestInput = pkt;

    const hasEdge =
      pkt.upJustPressed ||
      pkt.attackPressed ||
      pkt.jumpPressed ||
      pkt.guardPressed ||
      pkt.specialPressed ||
      pkt.eclipseAction !== null ||
      pkt.specialCommandDir !== 0 ||
      pkt.stunStrikeDir !== 0 ||
      pkt.risingLauncherPressed ||
      pkt.megaCrashPressed ||
      pkt.dashTriggerDir !== 0 ||
      pkt.slideTriggerDir !== 0 ||
      pkt.slideShortcutPressed ||
      pkt.ringNextPressed;

    this.guestInputSendAccumMs += realDtMs;
    if (hasEdge || this.guestInputSendAccumMs >= 33) {
      this.guestInputSendAccumMs = 0;
      coopManager.sendToHost(pkt);
      this.pendingGuestInput = null;
    }

    // 3. Interpolate all puppets smoothly at 60fps & update camera/parallax/HUD
    this.guestRenderer?.interpolate(realDtSec);
    this.updateBattleMusic(this.latestGuestSnapshot?.boss?.phase);
    const myPos = this.guestRenderer?.getPlayerVisualPos(coopManager.mySlot);
    if (myPos) {
      this.player.x = myPos.x;
      this.player.groundY = myPos.groundY;
      this.player.z = myPos.z;
    }
    // Update trapped chest tell animations and downed revive rings on guest
    for (const prop of this.props) prop.update(realDtSec);
    if (this.latestGuestSnapshot) {
      this.drawReviveRings(
        this.latestGuestSnapshot.players
          .filter((ps) => !ps.alive)
          .map((ps) => ({ x: ps.x, groundY: ps.groundY, progress: ps.reviveProgress ?? 0 }))
      );
    }
    this.ringMenu.update(
      this.player.x,
      this.player.groundY - this.player.z,
      realDtSec,
      this.player.attackItemCooldownMs,
      this.player.spellTimersForHud
    );

    if (this.latestGuestSnapshot) {
      const cam = this.cameras.main;
      cam.scrollX += (this.latestGuestSnapshot.cameraScrollX - cam.scrollX) * Math.min(1, realDtSec * 12);
      this.updateParallaxBackgrounds(cam.scrollX);

      for (const h of this.latestGuestSnapshot.hazards) {
        const hz = this.hazards[h.idx];
        if (hz) hz.applyNetVisual(h.state, h.progress, realDtSec, h.suppressed);
      }
      for (const g of this.latestGuestSnapshot.gimmicks ?? []) {
        if (g.brazier && !this.gimmicks[g.idx]) {
          const [x, groundY] = g.brazier;
          this.gimmicks[g.idx] = new StageGimmickObject(this, { ...this.stageDef.gimmicks[g.idx], x, groundY });
        }
        this.gimmicks[g.idx]?.applyNetVisual(g, realDtSec, this.player.x);
      }
      this.drawRouteEffects(this.latestGuestSnapshot.routeCues ?? [], realDtSec);
      this.dynamicEvents?.drawNetOverlay(this.latestGuestSnapshot.stageOverlay, realDtSec);
      this.dynamicEvents?.drawCatacombs(
        this.latestGuestSnapshot.players,
        this.latestGuestSnapshot.gimmicks?.length ? this.gimmicks : [],
        this.player,
        this.latestGuestSnapshot.rockfall,
        this.arenaMinX,
        this.arenaMaxX,
        realDtSec
      );

      const fx = getArcadePostFX(cam);
      if (fx) {
        fx.crimsonIntensity += (this.latestGuestSnapshot.crimsonTarget - fx.crimsonIntensity) * Math.min(1, realDtSec * 3.5);
        const visibleLights: Array<{ nx: number; ny: number; intensity: number }> = [];
        for (const t of this.torchSprites) {
          const sx = t.x - cam.scrollX;
          if (sx >= -80 && sx <= cam.width + 80) {
            visibleLights.push({ nx: sx / cam.width, ny: 1.0 - t.y / cam.height, intensity: 1.0 });
            if (visibleLights.length >= 4) break;
          }
        }
        fx.stageScroll = Math.max(0, cam.scrollX) * 0.19 / cam.width;
        fx.setTorches(visibleLights);
      }
    }

    const targetHpW = Math.round(this.hudHpBarWidth * Phaser.Math.Clamp(this.player.hp / Math.max(1, this.player.maxHp), 0, 1));
    const curTrailW = this.hpTrailFill.displayWidth;
    if (curTrailW > targetHpW) {
      this.hpTrailFill.setDisplaySize(Math.max(targetHpW, curTrailW - 110 * realDtSec), 12);
    } else {
      this.hpTrailFill.setDisplaySize(targetHpW, 12);
    }
    this.updateGoldRollingCounter(realDtSec);
    this.refreshHud();
  }

  protected applyGuestSnapshot(snap: WorldSnapshot): void {
    this.stageElapsedSec = snap.elapsedSeconds;
    this.waveActive = snap.waveActive;
    this.currentWaveIdx = snap.currentWaveIdx;
    this.arenaMinX = snap.arenaMinX;
    this.arenaMaxX = snap.arenaMaxX;
    this.crimsonTarget = snap.crimsonTarget;
    this.syncPassage(snap);
    if (snap.secrets) this.syncSecrets(snap.secrets);
    this.goBanner?.setVisible(snap.goBannerVisible);
    drawSpawnWarnings(this.spawnWarnings, snap.spawnWarnings ?? []);

    // Sync props
    for (const ps of snap.props) {
      const prop = this.props[ps.idx];
      prop?.syncState(ps.hp, ps.broken, ps.trapDetected, ps.trapDisarmed);
      if (ps.chestEmpty) prop?.openChest?.setEmpty();
    }

    // Sync secret doors
    for (const sd of snap.secretDoors) {
      const door = this.secretDoors.find((d) => d.def.id === sd.id);
      if (!door || door.cleared) continue;
      door.cleared = sd.cleared;
      door.art.setState(sd.cleared ? 'sealed' : sd.open ? 'open' : 'active');
      door.promptContainer.setVisible(!sd.cleared && !!sd.open);
    }

    if (snap.secretRoom) {
      this.applySecretRoomNetState(snap.secretRoom);
    }

    // Sync local player HUD fields from authoritative player state
    const me = snap.players.find((p) => p.slot === coopManager.mySlot);
    if (me) {
      this.player.x = me.x;
      this.player.groundY = me.groundY;
      this.player.z = me.z;
      this.player.facing = me.facing;
      this.player.hp = me.hp;
      this.player.lastStand = me.awakened ? 'active' : 'ready';
      this.player.maxHp = me.maxHp;
      this.player.trailHp = me.trailHp;
      this.player.alive = me.alive;
      this.player.knockdownPhase = me.kdPhase ?? (!me.alive ? 'down' : me.knockdown ? 'down' : 'none');
      this.player.knockdownDir = me.kdDir ?? (me.facing > 0 ? -1 : 1);
      this.player.knockdownBounced = Boolean(me.kdBounced);
      this.player.invulnTimer = me.invuln ? Math.max(this.player.invulnTimer, 100) : 0;
      this.player.eclipse.restore(me.eclipsePoints, me.eclipseMs);
      this.player.attackItemCooldownMs = me.attackItemCooldownMs ?? 0;
      this.player.setHeroProgress(me.heroLevel ?? 1, me.heroXp ?? 0, me.cursedSwings ?? 0);
      this.player.sunBuffTimerMs = me.sunBuffMs ?? 0;
      this.player.wardTimerMs = me.wardMs ?? 0;
      this.player.dragonSlain = Boolean(snap.dragonSlain);
      if (snap.sunBellRings !== undefined) this.sunBell.rings = snap.sunBellRings;
      if (snap.sunBellAwakened) this.sunBell.awakened = true;
      if (snap.difficulty && snap.difficulty !== this.runDifficulty) {
        this.runDifficulty = snap.difficulty;
        const cfg = difficultyConfig(this.runDifficulty);
        this.stageHudLabel?.setText(`${this.stageDef.stageCode} · ${this.stageDef.titleKo} [${cfg.labelKo}]`);
      }
      if (snap.continuesUsed !== undefined) this.continuesUsed = snap.continuesUsed;
      if (snap.continuePrompt) {
        this.ensureContinueUi();
        this.refreshContinueVisuals(snap.continuePrompt.secondsLeft, snap.continuePrompt.remainingCredits, true);
        this.continueOverlay?.setVisible(true);
      } else {
        this.continueOverlay?.setVisible(false);
      }
      me.spellCooldownsMs?.forEach((ms, i) => {
        if (ms > this.player.spellCooldownsMs[i]) this.quickslotBar?.flashSlot(MAGE_SPELLS[i].slot);
      });
      this.player.restoreSpellCooldowns(me.spellCooldownsMs);
      this.player.restoreSpecialCharge(me.specialRatio);
      this.player.ignisGear = me.ignisGear;
      this.score = me.score;
      this.gold = me.gold;
      this.kills = me.kills;
      this.comboCount = me.comboCount;
      this.comboDecayMs = snap.comboMs;
      this.maxCombo = me.maxCombo;

      const weaponsChanged =
        this.equippedWeaponId !== me.equippedWeaponId ||
        this.ownedWeapons.length !== me.ownedWeapons.length;
      if (weaponsChanged) {
        this.ownedWeapons = [...me.ownedWeapons];
        this.equippedWeaponId = me.equippedWeaponId;
        this.player.equipWeapon(this.equippedWeaponId);
        this.ringMenu.syncWeapons(this.ownedWeapons, this.equippedWeaponId, this.classId);
      }
      me.unlockedSkills.forEach((sk) => this.player.unlockSkill(sk));
      this.ringMenu.setItemCounts(me.ringSlots);
    }

    if (snap.gargoyleEntry || snap.secondBoss || (snap.boss?.art?.kind === 'gargoyle' && snap.boss.art.azure)) {
      this.gargoyleEntrance ??= new GargoyleEntrance(this, true);
    }
    this.gargoyleEntrance?.sync(snap.gargoyleEntry);
    this.guestRenderer?.applySnapshot(snap, coopManager.mySlot);
  }

  public getCoopDebugState(): Record<string, unknown> {
    const isGuest = coopManager.isGuest();
    const gSnap = this.latestGuestSnapshot;
    return {
      sceneKey: this.scene.key,
      stageId: this.stageDef.id,
      mode: coopManager.mode,
      mySlot: coopManager.mySlot,
      roomCode: coopManager.getRoomCode(),
      elapsedSec: Math.round(this.stageElapsedSec * 1000) / 1000,
      ringOpen: this.ringMenu.isOpen(),
      quickslots: [
        ...(this.classId === 'mage' ? MAGE_SPELLS.map((spell, i) => ({
          id: spell.id, cooldownMs: this.player.spellTimersForHud[i],
        })) : []),
        ...this.ringMenu.getItemSlots(),
      ],
      equippedWeaponId: this.equippedWeaponId,
      ownedWeapons: this.ownedWeapons,
      waveActive: this.waveActive,
      kills: this.kills,
      score: this.score,
      gold: this.gold,
      displayedGold: Math.round(this.displayedGold),
      inFlightGoldTotal: this.inFlightGoldTotal,
      activeFlyingGoldCount: this.activeFlyingGoldCount,
      goldTextValue: this.goldText?.text ?? '',
      playerX: Math.round(this.player.x),
      playerGroundY: Math.round(this.player.groundY),
      playerZ: Math.round(this.player.z * 10) / 10,
      playerHp: this.player.hp,
      playerAlive: this.player.alive,
      playerKnockdownPhase: this.player.knockdownPhase,
      playerKnockdownBounced: this.player.knockdownBounced,
      playerSpriteAngle: Math.round(this.player.sprite.angle * 10) / 10,
      playerInvulnMs: Math.round(this.player.invulnTimer),
      partyCount: isGuest ? (gSnap?.players.length ?? 0) : this.partyMembers.length,
      partyPositions: isGuest
        ? (gSnap?.players ?? []).map((p) => ({ slot: p.slot, x: Math.round(p.x), y: Math.round(p.groundY), hp: p.hp, alive: p.alive, classId: p.classId }))
        : this.partyMembers.map((m) => ({ slot: m.slot, x: Math.round(m.player.x), y: Math.round(m.player.groundY), hp: m.player.hp, alive: m.player.alive, classId: m.classId })),
      enemyCount: isGuest ? (gSnap?.enemies.length ?? 0) : this.enemies.filter((e) => e.alive).length,
      enemyPositions: isGuest
        ? (gSnap?.enemies ?? []).map((e) => ({ id: e.id, x: Math.round(e.x), hp: e.hp }))
        : this.enemies.filter((e) => e.alive).map((e) => ({ id: this.getNetId(e), x: Math.round(e.x), hp: e.hp })),
      bossAlive: isGuest ? Boolean(gSnap?.boss?.alive) : Boolean(this.boss?.alive),
      snapshotTick: isGuest ? (gSnap?.tick ?? 0) : this.snapshotTick,
    };
  }
}
