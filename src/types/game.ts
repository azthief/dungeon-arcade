export type ClassId = 'paladin' | 'mercenary' | 'witchhunter' | 'cleric' | 'mage';

export type StageId = 'stage1' | 'stage2a' | 'stage2b' | 'stage3' | 'stage4' | 'stage4b' | 'stage5';

export type StageDestination = 'stage2_branch' | 'stage3' | 'stage4_branch' | 'stage5';

export type RegularEnemyType =
  | 'skeleton'
  | 'giant_skeleton'
  | 'cultist'
  | 'wraith'
  | 'ghoul'
  | 'crimson_knight'
  | 'mirror_knight'
  | 'shadow_thief'
  | 'hellhound'
  | 'fire_serpent'
  | 'flaming_sword'
  | 'blood_bat'
  | 'weeping_statue'
  | 'spore_mite'
  | 'intellect_devourer'
  | 'magma_spider';

export type BossType = 'malakor' | 'lich' | 'ossian' | 'carmilla' | 'ignis' | 'vesper' | 'ashvael' | 'crimson_dragon';

export type EnemyType = RegularEnemyType | BossType;

export type RingItemId = 'dagger' | 'holy_water' | 'burning_oil' | 'potion' | 'magic_scroll';

export type WeaponId =
  | 'iron_default'
  | 'crimson_flame'
  | 'silver_storm'
  | 'eclipse_relic'
  | 'cursed_blade'
  | 'dawn_legend';

export type SkillId = 'stun_strike' | 'rising_launcher';

export type RingSlotId = RingItemId | WeaponId | import('../data/mageSpells').MageSpell['id'];

export type PickupType =
  | 'gold'
  | 'meat'
  | 'scroll'
  | 'dagger_pack'
  | 'holy_water_pack'
  | 'oil_pack'
  | 'potion_pack'
  | 'weapon';

export type ChestTrapType = 'poison_gas' | 'arrow_volley' | 'fire_blast';

export type PropType = 'chest' | 'urn';

export type HazardType =
  | 'spike_trap'
  | 'curse_circle'
  | 'falling_chandelier'
  | 'flame_vent'
  | 'lava_geyser'
  | 'molten_slag'
  | 'abyss_rift'
  | 'lightning_strike';

export type StageGimmickType =
  | 'cathedral_bell'
  | 'soul_brazier'
  | 'blood_altar'
  | 'chandelier_drop'
  | 'steam_valve'
  | 'lightning_rod';

export type StageMechanicType =
  | 'none'
  | 'catacombs_darkness'
  | 'tempest_wind'
  | 'blood_eclipse_pulse';

export type WaveGimmickEvent =
  | 'rolling_bones'
  | 'destroy_altars'
  | 'foundry_conveyor'
  | 'storm_gauntlet';

export interface GimmickPlacement {
  id: string;
  type: StageGimmickType;
  x: number;
  groundY: number;
  maxHp?: number;
  labelKo?: string;
}

export interface ClassStats {
  hp: number;
  atk: number;
  spd: number;
  def: number; // 0..1 damage reduction while guarding
  jumpVelocity: number; // initial Z-axis jump velocity (px/s)
  gravity: number;      // Z-axis gravity acceleration (px/s^2)
  hpRating: number;  // 1..10 for UI
  atkRating: number; // 1..10 for UI
  spdRating: number; // 1..10 for UI
  jmpRating: number; // 1..10 for UI
  defRating: number; // 1..10 for UI
}

export interface ClassDefinition {
  id: ClassId;
  nameKo: string;
  nameEn: string;
  heroNameKo: string;
  heroNameEn: string;
  weaponKo: string;
  roleKo: string;
  jumpTraitKo: string;
  passiveNameKo: string;
  passiveSummaryKo: string;
  combatTraitKo: string;
  specialNameKo: string;
  specialNameEn: string;
  megaCrashNameKo: string;
  megaCrashNameEn: string;
  magicNameKo: string;
  magicNameEn: string;
  accentColor: number;
  accentHex: string;
  maxCombo: number;
  undeadBonus: number; // e.g., 1.35 for cleric
  stats: ClassStats;
  attackRangeX: number;
  attackRangeY: number;
  comboMultipliers: number[];
  specialCooldownMs: number;
  descriptionKo: string;
}

export interface RingSlotState {
  id: RingSlotId;
  kind?: 'item' | 'weapon' | 'spell';
  spellSlot?: import('../data/mageSpells').SpellSlot;
  weaponId?: WeaponId;
  equipped?: boolean;
  rarityHex?: string;
  nameKo: string;
  nameEn: string;
  shortDescKo: string;
  count: number;
  maxCount: number;
  iconKey: string;
  tint: number;
}

export type IgnisGear = 'core_shard' | 'spent_shield'
  | 'sun_shield' | 'ember_axe' | 'flame_crossbow' | 'phoenix_reliquary' | 'dawn_orb';

export interface CarryoverState {
  ignisGear?: IgnisGear;
  lastStand?: import('../systems/Awakening').LastStand;
  spellCooldownsMs?: number[];
  charms?: import('../data/charms').CharmId[];
  eclipsePoints?: number;
  specialRatio?: number;
  classId: ClassId;
  hp: number;
  maxHp: number;
  score: number;
  gold: number;
  kills: number;
  maxCombo: number;
  elapsedSeconds: number;
  ringSlots: Array<{ id: RingItemId; count: number }>;
  hpUpgradesPurchased?: number;
  unlockedSkills?: SkillId[];
  ownedWeapons?: WeaponId[];
  equippedWeaponId?: WeaponId;
  heroLevel?: number;
  heroXp?: number;
  midBossClears?: StageId[];
  cursedSwings?: number;
  difficulty?: import('../systems/ArcadeRun').RunDifficulty;
  continuesUsed?: number;
  dragonSlain?: boolean;
}

export interface SecretDoorPlacement {
  id: string;
  hiddenCache?: boolean;
  x: number;
  labelKo: string;
  roomTitleKo: string;
  roomTitleEn: string;
  enemies: Array<{ type: RegularEnemyType; x: number; groundY: number }>;
  rewardGold: number;
  rewardWeaponId: WeaponId;
  rewardExtraDrop?: Exclude<PickupType, 'weapon'>;
}

export interface StageSceneInitData {
  stageId?: StageId;
  classId?: ClassId;
  carryover?: CarryoverState;
  difficulty?: import('../systems/ArcadeRun').RunDifficulty;
}

export interface WaveSpawn {
  type: RegularEnemyType;
  offsetX: number; // Negative = left. Authored formations use triggerX + offsetX.
  groundY: number;
  delayMs?: number;
}

export interface WaveDefinition {
  id: number;
  triggerX: number;
  lockMinX: number;
  lockMaxX: number;
  isBoss?: boolean;
  bannerText?: string;
  gimmickEvent?: WaveGimmickEvent;
  authoredFormation?: boolean; // Preserve the two groups' positions and delays, with optional lane mirroring.
  spawns: WaveSpawn[];
}

export interface PropPlacement {
  type: PropType;
  x: number;
  groundY: number;
  guaranteedDrop?: PickupType;
  trap?: ChestTrapType;
}

export interface HazardPlacement {
  type: HazardType;
  x: number;
  groundY: number;
  intervalMs: number;
  initialDelayMs: number;
  damage: number;
  radiusX?: number;
  radiusY?: number;
}

export interface StageResultData {
  stageId?: StageId;
  stageTitleKo?: string;
  bossNameKo?: string;
  victory: boolean;
  classId: ClassId;
  score: number;
  baseScore?: number;
  clearBonus?: number;
  hpBonus?: number;
  bossGoldBonus?: number;
  gold: number;
  kills: number;
  maxCombo: number;
  elapsedSeconds: number;
  remainingHpRatio?: number;
  heroLevel?: number;
  sunBellAwakened?: boolean;
  difficulty?: import('../systems/ArcadeRun').RunDifficulty;
  continuesUsed?: number;
  dragonSlain?: boolean;
  dragonLairVictory?: boolean;
  carryover?: CarryoverState;
}
