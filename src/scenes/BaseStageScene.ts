import Phaser from 'phaser';
import { CLASS_MAP } from '../data/classes';
import { createInitialRingSlots } from '../data/items';
import { STAGE_DEFS, StageDefinition } from '../data/stages';
import { getWeaponDisplayName, WEAPON_MAP } from '../data/weapons';
import { getClassSkill } from '../data/skills';
import {
  CarryoverState,
  ClassId,
  PickupType,
  RegularEnemyType,
  SecretDoorPlacement,
  StageId,
  StageResultData,
  StageSceneInitData,
  WaveDefinition,
  WeaponId,
} from '../types/game';
import { ARCADE_PIPELINE_KEY, getArcadePostFX } from '../graphics/Pipelines';
import { createGothicPortraitFrame } from '../graphics/PortraitUI';
import { InputManager, InputSnapshot } from '../systems/InputManager';
import { RingMenuUI } from '../systems/RingMenuUI';
import { Player, PlayerHitboxEvent } from '../entities/Player';
import { Enemy } from '../entities/Enemy';
import { BossBase, BossCallbacks, TelegraphStrikeStyle } from '../entities/BossBase';
import { BossMalakor } from '../entities/BossMalakor';
import { BossOssian } from '../entities/BossOssian';
import { BossCarmilla } from '../entities/BossCarmilla';
import { BossIgnis } from '../entities/BossIgnis';
import { BossAshvael } from '../entities/BossAshvael';
import { HolyFirePool, Projectile, ProjectileKind, SanctuaryZone } from '../entities/Projectile';
import { DestructibleProp, FieldPickup } from '../entities/PropAndPickup';
import { StageHazard } from '../entities/StageHazard';
import { soundEngine } from '../audio/SoundEngine';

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
  sprite: Phaser.GameObjects.Sprite;
  glow: Phaser.GameObjects.Ellipse;
  promptContainer: Phaser.GameObjects.Container;
  clearedBadge: Phaser.GameObjects.Text;
  cleared: boolean;
}

export abstract class BaseStageScene extends Phaser.Scene {
  protected stageDef!: StageDefinition;
  protected classId: ClassId = 'paladin';
  protected incomingCarryover?: CarryoverState;

  protected inputMgr!: InputManager;
  protected player!: Player;
  protected ringMenu!: RingMenuUI;

  protected enemies: Enemy[] = [];
  protected dyingEnemies: Enemy[] = [];
  protected boss: BossBase | null = null;
  protected projectiles: Projectile[] = [];
  protected firePools: HolyFirePool[] = [];
  protected sanctuaryZones: SanctuaryZone[] = [];
  protected props: DestructibleProp[] = [];
  protected pickups: FieldPickup[] = [];
  protected hazards: StageHazard[] = [];
  protected strikeTasks: TelegraphStrikeTask[] = [];

  // Parallax layers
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
  protected weaponHudText!: Phaser.GameObjects.Text;
  protected stageHudLabel!: Phaser.GameObjects.Text;

  // Wave & Camera progression
  protected currentWaveIdx = 0;
  protected waveActive = false;
  protected pendingSpawns = 0;
  protected arenaMinX = 0;
  protected arenaMaxX = 3200;

  // Game feel & stats
  protected hitstopMs = 0;
  protected bossDefeatSlowmoMs = 0;
  protected score = 0;
  protected gold = 0;
  protected kills = 0;
  protected comboCount = 0;
  protected maxCombo = 0;
  protected comboDecayMs = 0;
  protected stageStartTime = 0;
  protected carriedElapsedSeconds = 0;
  protected hpUpgradesPurchased = 0;
  protected stageEnded = false;
  protected bossDefeated = false;
  protected resultTransitionStarted = false;
  protected pendingResultVictory: boolean | null = null;
  protected resultTransitionTimerMs = 0;
  protected stageClearBaseScore = 0;
  protected stageClearBonus = 0;
  protected stageHpBonus = 0;
  protected stageBossGoldBonus = 0;
  protected ringNavCooldown = 0;
  protected crimsonTarget = 0.1;

  // HUD elements
  protected readonly hudHpBarWidth = 180;
  protected readonly hudSpBarWidth = 242;
  protected hpBarFill!: Phaser.GameObjects.Rectangle;
  protected hpTrailFill!: Phaser.GameObjects.Rectangle;
  protected hpText!: Phaser.GameObjects.Text;
  protected spBarFill!: Phaser.GameObjects.Rectangle;
  protected scoreText!: Phaser.GameObjects.Text;
  protected goldText!: Phaser.GameObjects.Text;
  protected comboText!: Phaser.GameObjects.Text;
  protected armedItemText!: Phaser.GameObjects.Text;
  protected goBanner!: Phaser.GameObjects.Container;
  protected waveBannerText!: Phaser.GameObjects.Text;
  protected bossHudContainer!: Phaser.GameObjects.Container;
  protected bossHpTrail!: Phaser.GameObjects.Rectangle;
  protected bossHpFill!: Phaser.GameObjects.Rectangle;
  protected bossPhaseText!: Phaser.GameObjects.Text;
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
    this.incomingCarryover = data?.carryover;
    this.classId = data?.carryover?.classId ?? data?.classId ?? 'paladin';
  }

  public create(): void {
    const def = this.stageDef;

    // Reset state
    this.enemies = [];
    this.dyingEnemies = [];
    this.boss = null;
    this.bossHudShown = false;
    this.bossHudFadeOut = false;
    this.projectiles = [];
    this.firePools = [];
    this.sanctuaryZones = [];
    this.props = [];
    this.pickups = [];
    this.hazards = [];
    this.strikeTasks = [];
    this.torchSprites = [];
    this.secretDoors = [];
    this.secretDoorCooldownMs = 0;
    this.secretRoomEntering = false;
    this.currentWaveIdx = 0;
    this.waveActive = false;
    this.pendingSpawns = 0;
    this.arenaMinX = 0;
    this.arenaMaxX = this.isSecretRoomScene ? this.scale.width : def.worldWidth;
    this.hitstopMs = 0;
    this.bossDefeatSlowmoMs = 0;

    // Apply carryover state when continuing from Stage 1 -> Shop -> Stage 2 or Secret Room
    const carry = this.incomingCarryover;
    this.score = carry ? carry.score : 0;
    this.gold = carry ? carry.gold : 0;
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
    this.stageEnded = false;
    this.bossDefeated = false;
    this.resultTransitionStarted = false;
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

    this.inputMgr = new InputManager(this);

    // ==================== ENVIRONMENT & ENTITIES ====================
    this.buildEnvironment();
    this.buildStageEntities();

    this.player = new Player(this, classDef, this.isSecretRoomScene ? 175 : 140, 410, {
      onMeleeHitbox: (evt) => this.handlePlayerMeleeHitbox(evt),
      onFireSilverBolt: (x, gy, z, facing, dmg, vy = 0, vz = 0) =>
        this.spawnPlayerProjectile('silver_bolt', x, gy, z, facing * 540, vz, dmg, true, vy, this.player.classDef.undeadBonus),
      onFireHolyOrb: (x, gy, z, facing, dmg) => {
        soundEngine.playMagic();
        this.spawnPlayerProjectile('holy_orb', x, gy, z, facing * 410, 0, dmg, true, 0, this.player.classDef.undeadBonus);
      },
      onClassSpecial: (p) => this.executeClassSpecial(p),
      onMegaCrash: (p, hpCost) => this.executeMegaCrash(p, hpCost),
      onMegaCrashLowHp: (p) => this.handleMegaCrashLowHp(p),
      onParryCounter: (p, isJustGuard) => this.handleParryCounter(p, isJustGuard),
      onPaladinFinisherPillar: (p) => this.handlePaladinFinisherPillar(p),
      onPaladinDiveLand: (p) => this.handlePaladinDiveLand(p),
      onMercenaryEarthShatter: (p) => this.handleMercenaryEarthShatter(p),
      onMercenaryWhirlwindTick: (p) => this.handleMercenaryWhirlwindTick(p),
      onWitchHunterAirStep: (p) => this.handleWitchHunterAirStep(p),
      onClericJumpLand: (p) => this.handleClericJumpLand(p),
      onSlideDust: (x, gy, dir) => this.spawnSlideDust(x, gy, dir),
      onBackhopBurst: (x, gy, z, facing) => this.spawnBackhopBurst(x, gy, z, facing),
      onBackhopAfterimage: (x, y, flipX, tex, frame, tint) => this.spawnAfterimage(x, y, flipX, tex, frame, tint),
      onStunStrikeStart: (p) => this.handleStunStrikeStart(p),
      onRisingLauncherStart: (p) => this.handleRisingLauncherStart(p),
      onWeaponSlashVfx: (x, gy, z, facing, weaponId, style) =>
        this.spawnWeaponSlashVfx(x, gy, z, facing, weaponId, style),
    });

    this.player.equipWeapon(this.equippedWeaponId);
    carry?.unlockedSkills?.forEach((sk) => this.player.unlockSkill(sk));

    // Restore carried maxHp & current Hp
    if (carry) {
      this.player.maxHp = Math.max(classDef.stats.hp, carry.maxHp);
      this.player.hp = Phaser.Math.Clamp(carry.hp, 1, this.player.maxHp);
      this.player.trailHp = this.player.hp;
    }

    const slots = createInitialRingSlots(classDef);
    if (carry) {
      for (const saved of carry.ringSlots) {
        const slot = slots.find((s) => s.id === saved.id);
        if (slot) {
          slot.count = Phaser.Math.Clamp(saved.count, 0, slot.maxCount);
        }
      }
    }
    this.ringMenu = new RingMenuUI(this, slots, this.ownedWeapons, this.equippedWeaponId, this.classId);

    // ==================== ARCADE HUD ====================
    this.buildHud();
    this.onStageIntro();
  }

  protected buildEnvironment(): void {
    const def = this.stageDef;
    const { width, height } = this.scale;
    soundEngine.playBgm(def.stageBgm);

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
      .tileSprite(width / 2, 420, width, 240, def.floorKey)
      .setScrollFactor(0)
      .setDepth(-20);

    def.torches.forEach((t) => {
      const sp = this.add.sprite(t.x, t.y, def.torchTextureKey).play(def.torchAnimKey).setDepth(5);
      this.torchSprites.push(sp);
    });

    this.buildAtmosphereParticles(width, height, def.atmosphere);
  }

  protected buildStageEntities(): void {
    const def = this.stageDef;
    def.props.forEach((p) => {
      this.props.push(new DestructibleProp(this, p.type, p.x, p.groundY, p.guaranteedDrop));
    });

    def.hazards.forEach((h) => {
      this.hazards.push(new StageHazard(this, h));
    });

    def.secretDoors.forEach((doorDef) => {
      this.spawnSecretDoor(doorDef);
    });
  }

  protected onStageIntro(): void {
    const def = this.stageDef;
    this.showBanner(`${def.stageCode} — ${def.titleKo} (${def.titleEn})`, def.bannerColor, 2600);
    this.showGoBanner(true);
  }

  protected spawnSecretDoor(doorDef: SecretDoorPlacement): void {
    const doorY = 324;
    const glow = this.add
      .ellipse(doorDef.x, doorY - 46, 86, 110, 0x9b5cff, 0.22)
      .setDepth(12);
    const sprite = this.add
      .sprite(doorDef.x, doorY, 'prop_secret_door', 0)
      .setOrigin(0.5, 1)
      .setDepth(14);

    // Subtle pulsing arcane rune aura so the player spots the hidden door naturally
    this.tweens.add({
      targets: glow,
      alpha: 0.42,
      scaleX: 1.08,
      scaleY: 1.05,
      duration: 950,
      yoyo: true,
      repeat: -1,
    });

    // Flanking mini torch on the secret archway
    const doorTorch = this.add
      .sprite(doorDef.x - 54, doorY - 84, this.stageDef.torchTextureKey)
      .play(this.stageDef.torchAnimKey)
      .setScale(0.75)
      .setDepth(15);
    this.torchSprites.push(doorTorch);

    const promptBg = this.add
      .rectangle(0, 0, 214, 28, 0x14081d, 0.92)
      .setStrokeStyle(1.5, 0xffe066);
    const promptTxt = this.add
      .text(0, 0, `[↑ / E] ${doorDef.labelKo} 입장`, {
        fontSize: '11.5px',
        fontStyle: 'bold',
        color: '#ffe896',
      })
      .setOrigin(0.5);
    const promptContainer = this.add
      .container(doorDef.x, doorY - 134, [promptBg, promptTxt])
      .setDepth(4500)
      .setVisible(false);

    const clearedBadge = this.add
      .text(doorDef.x, doorY - 122, 'CLEARED', {
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#88e0a8',
        backgroundColor: 'rgba(14, 10, 20, 0.85)',
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(4400)
      .setVisible(false);

    this.secretDoors.push({
      def: doorDef,
      sprite,
      glow,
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

    // Top-left hero panel with JRPG portrait frame + equipped weapon readout
    this.add
      .rectangle(12, 10, 344, 98, 0x110714, 0.88)
      .setOrigin(0, 0)
      .setStrokeStyle(1.5, 0x8c4456)
      .setScrollFactor(0)
      .setDepth(6000);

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
      .text(94, 15, `${cls.nameKo} · ${cls.heroNameKo}`, {
        fontSize: '13px',
        fontStyle: 'bold',
        color: cls.accentHex,
      })
      .setScrollFactor(0)
      .setDepth(6001);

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
      .rectangle(95, 36, this.hudHpBarWidth, 12, 0xe03448)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(6003);
    this.hpText = this.add
      .text(281, 34, `${this.player.hp}/${this.player.maxHp}`, {
        fontSize: '11.5px',
        fontStyle: 'bold',
        color: '#ffe8d6',
      })
      .setScrollFactor(0)
      .setDepth(6003);

    // Special Gauge
    this.add
      .text(94, 53, `특수기 [↓→+공격/U] ${cls.specialNameKo}`, { fontSize: '9.5px', color: '#cab7c2' })
      .setScrollFactor(0)
      .setDepth(6001);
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

    // Equipped Weapon & Unlocked Skills line
    this.weaponHudText = this.add
      .text(94, 84, '', {
        fontSize: '10.5px',
        fontStyle: 'bold',
        color: '#d8e4f0',
      })
      .setScrollFactor(0)
      .setDepth(6002);

    // Top-center Score & Gold + Stage Label & Armed Ring Slot
    const centerHudX = width / 2 + 24;
    this.add
      .rectangle(centerHudX, 10, 292, 56, 0x110714, 0.8)
      .setOrigin(0.5, 0)
      .setStrokeStyle(1.5, 0x5c3648)
      .setScrollFactor(0)
      .setDepth(6000);

    this.scoreText = this.add
      .text(centerHudX - 134, 15, `SCORE ${this.score.toLocaleString()}`, {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffe399',
      })
      .setScrollFactor(0)
      .setDepth(6001);
    this.goldText = this.add
      .text(centerHudX + 134, 15, `GOLD ${this.gold}`, {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#f4c85d',
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(6001);
    this.armedItemText = this.add
      .text(centerHudX, 35, '', { fontSize: '11px', color: '#bfe6ff' })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(6001);
    this.stageHudLabel = this.add
      .text(centerHudX, 50, `${def.stageCode} · ${def.titleKo}`, {
        fontSize: '9.5px',
        fontStyle: 'bold',
        color: def.bannerColor,
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(6001);

    // Top-right Badges
    this.crtBadge = this.add
      .text(width - 14, 12, '', {
        fontSize: '11px',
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
        fontSize: '11px',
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
        fontSize: '11px',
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

    const hintStun = getClassSkill(cls.id, 'stun_strike');
    const hintLaunch = getClassSkill(cls.id, 'rising_launcher');
    // Compact in-game action hint bar at very bottom
    this.add
      .text(
        width / 2,
        height - 12,
        `숨겨진 문: [↑/E]  |  ${hintStun.shortTagKo}: 앞+공격홀드/→→+공격  |  ${hintLaunch.shortTagKo}: ↓→↑+공격  |  링 메뉴(무기교체): [Tab/Q/E]  |  도움말 [H]`,
        {
          fontSize: '9.6px',
          color: '#e5cdb8',
          backgroundColor: 'rgba(14, 7, 16, 0.78)',
          padding: { x: 10, y: 2 },
        }
      )
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(6004);

    // Pause / Controls Help Overlay (toggled by H)
    const peakHeightPx = Math.round((cls.stats.jumpVelocity * cls.stats.jumpVelocity) / (2 * cls.stats.gravity));
    const airtimeSec = ((2 * cls.stats.jumpVelocity) / cls.stats.gravity).toFixed(2);
    const megaCost = this.player.getMegaCrashHpCost();
    const stunSkill = getClassSkill(cls.id, 'stun_strike');
    const launchSkill = getClassSkill(cls.id, 'rising_launcher');
    const helpDim = this.add.rectangle(width / 2, height / 2, width, height, 0x08030c, 0.76);
    const helpBox = this.add.rectangle(width / 2, height / 2, 756, 474, 0x150a18, 0.96).setStrokeStyle(2, 0xc47c48);
    const helpTitle = this.add
      .text(width / 2, height / 2 - 212, '조작 가이드 & 직업 특화 전투 메커닉  (일시정지)', {
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffe49e',
      })
      .setOrigin(0.5);
    const helpBody = this.add
      .text(
        width / 2 - 354,
        height / 2 - 184,
        [
          '• 이동 / 대시 : WASD 또는 방향키 (좌/우 더블탭 또는 Shift + 방향)',
          '• 기본 공격 / 콤보 : J / Z  (점프 공격 · 대시 공격 · 공중 콤보 연계 지원)',
          '• 점프 : K / X / Space   |   백점프 : 점프 ×2 (220ms 회피 무적)',
          '• 슬라이딩 : [I] / [F] (패드 LT/RT) 또는 ↓↘→ / ↓→ + 점프 (상단 투사체·함정 회피)',
          `• 직업 특수공격 (${cls.specialNameKo}) : ↓↘→ / ↓→ + 공격  (좌측 ↓↙← / ↓← + 공격) 또는 [U] / [V]`,
          `• 메가 크래시 (${cls.megaCrashNameKo}) : 공격 + 점프 동시 입력 (HP ${megaCost} 소모, 피격 중 탈출 가능)`,
          `• [상점 비급] ${stunSkill.nameKo} : ${stunSkill.commandKo}  —  ${stunSkill.helpDescKo}`,
          `• [상점 비급] ${launchSkill.nameKo} : ${launchSkill.commandKo}  —  ${launchSkill.helpDescKo}`,
          '• 링 메뉴 & 주무기 교체 : [Tab/Q/E] → [←/→] 회전 → [J/Z/Enter] 사용·장착 / [Esc] 닫기',
          '• 숨겨진 방 입장 : 벽면의 빛나는 고딕 비밀 문 앞에서 [↑] 또는 [E] (비전투 시)',
          '• 가드 / 저스트 반격 : L / C   |   CRT : F2   |   음소거 : M',
        ].join('\n'),
        {
          fontSize: '10.6px',
          color: '#f0dfd4',
          lineSpacing: 4,
        }
      )
      .setOrigin(0, 0);
    const heroJumpInfo = this.add
      .text(
        width / 2,
        height / 2 + 150,
        [
          `★ [${cls.nameKo}] 고유 패시브 — ${cls.passiveNameKo}: ${cls.passiveSummaryKo}`,
          `⚔ 특화 전투: ${cls.combatTraitKo}  (점프 ${peakHeightPx}px / ${airtimeSec}초)`,
        ].join('\n'),
        {
          fontSize: '10.6px',
          fontStyle: 'bold',
          color: cls.accentHex,
          align: 'center',
          lineSpacing: 4,
        }
      )
      .setOrigin(0.5);
    const helpClose = this.add
      .text(width / 2, height / 2 + 206, '▶ [H] 또는 [Esc] 키로 전투 재개 ◀', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffe082',
      })
      .setOrigin(0.5);

    this.helpOverlay = this.add
      .container(0, 0, [helpDim, helpBox, helpTitle, helpBody, heroJumpInfo, helpClose])
      .setScrollFactor(0)
      .setDepth(6500)
      .setVisible(false);

    // Combo Counter (right side)
    this.comboText = this.add
      .text(width - 26, 108, '', {
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#ffdf6b',
        stroke: '#360a14',
        strokeThickness: 5,
      })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(6004)
      .setVisible(false);

    // Arcade GO -> Banner
    const goBg = this.add.rectangle(0, 0, 118, 42, 0x3b0b18, 0.9).setStrokeStyle(2.5, 0xffd559);
    const goTxt = this.add
      .text(0, 0, 'GO  ➔', {
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#ffe47a',
        stroke: '#1c050a',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.goBanner = this.add.container(width - 84, 152, [goBg, goTxt]).setScrollFactor(0).setDepth(6010).setVisible(false);
    this.tweens.add({
      targets: this.goBanner,
      x: width - 72,
      alpha: 0.45,
      duration: 420,
      yoyo: true,
      repeat: -1,
    });

    // Center Wave / Stage announcement banner
    this.waveBannerText = this.add
      .text(width / 2, 134, '', {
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

    // Boss HP Bar (bottom-center above footer) — 2-tier with white damage trail
    const bossBorderColor =
      def.id === 'stage2a'
        ? 0x3ec6e8
        : def.id === 'stage2b'
          ? 0xe8b04b
          : def.id === 'stage3'
            ? 0xff8c2e
            : def.id === 'stage4'
              ? 0xff4275
              : 0xc92642;
    const bBg = this.add.rectangle(0, 0, 560, 38, 0x14060d, 0.92).setStrokeStyle(2, bossBorderColor);
    const bName = this.add
      .text(-268, -14, `${def.bossNameKo}  |  ${def.bossNameEn}`, {
        fontSize: '11px',
        fontStyle: 'bold',
        color:
          def.id === 'stage2a'
            ? '#ccf8ff'
            : def.id === 'stage3'
              ? '#ffe0a8'
              : def.id === 'stage4'
                ? '#ffd4e6'
                : '#ffccd4',
      })
      .setOrigin(0, 0.5);
    this.bossPhaseText = this.add
      .text(268, -14, 'PHASE 1', {
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffb057',
      })
      .setOrigin(1, 0.5);
    const bTrack = this.add.rectangle(0, 6, 536, 12, 0x2b0b15).setStrokeStyle(1, bossBorderColor);
    this.bossHpTrail = this.add.rectangle(-267, 6, 534, 10, 0xf8fafc).setOrigin(0, 0.5);
    this.bossHpFill = this.add.rectangle(-267, 6, 534, 10, 0xd91c3c).setOrigin(0, 0.5);

    this.bossHudContainer = this.add
      .container(width / 2, height - 52, [bBg, bName, this.bossPhaseText, bTrack, this.bossHpTrail, this.bossHpFill])
      .setScrollFactor(0)
      .setDepth(6015)
      .setVisible(false);

    this.refreshHud();
  }

  protected showBanner(text: string, color = '#ffe29c', durationMs = 2000): void {
    this.waveBannerText.setText(text).setColor(color).setVisible(true).setAlpha(1);
    this.tweens.killTweensOf(this.waveBannerText);
    this.time.delayedCall(durationMs, () => {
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

  protected toggleHelp(): void {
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
    const hpRatio = Phaser.Math.Clamp(this.player.hp / this.player.maxHp, 0, 1);
    this.hpBarFill.setDisplaySize(Math.round(this.hudHpBarWidth * hpRatio), 12);
    this.hpText.setText(`${this.player.hp}/${this.player.maxHp}`);

    const spRatio = this.player.getSpecialReadyRatio();
    this.spBarFill.setDisplaySize(Math.round(this.hudSpBarWidth * spRatio), 7);
    this.spBarFill.setFillStyle(spRatio >= 1 ? 0xffe066 : this.player.classDef.accentColor);

    const wDef = this.player.getEquippedWeapon();
    const wName = getWeaponDisplayName(this.equippedWeaponId, this.classId);
    const stunSk = getClassSkill(this.classId, 'stun_strike');
    const launchSk = getClassSkill(this.classId, 'rising_launcher');
    const skillBadges = [
      this.player.hasSkill('stun_strike') ? stunSk.shortTagKo : null,
      this.player.hasSkill('rising_launcher') ? launchSk.shortTagKo : null,
    ].filter(Boolean);
    const bonusStr = wDef.atkBonus > 0 ? ` (+${wDef.atkBonus})` : '';
    const passiveTag =
      this.player.isHolyEmpowered()
        ? ' ★성화+25%'
        : this.classId === 'mercenary' && this.player.getBloodRageBonusRatio() >= 0.03
          ? ` ★광전+${Math.round(this.player.getBloodRageBonusRatio() * 100)}%`
          : '';
    const skillStr = skillBadges.length > 0 ? ` [${skillBadges.join('·')}]` : '';
    this.weaponHudText.setText(`무기: ${wName}${bonusStr}${passiveTag}${skillStr}`).setColor(
      this.player.isHolyEmpowered() ? '#ffe875' : wDef.rarityHex
    );

    this.scoreText.setText(`SCORE ${this.score.toLocaleString()}`);
    this.goldText.setText(`GOLD ${this.gold}`);

    const sel = this.ringMenu.getSelectedSlot();
    if (sel.kind === 'weapon') {
      this.armedItemText.setText(`링 메뉴 [Tab/Q/E]: [무기] ${sel.nameKo}`);
    } else {
      this.armedItemText.setText(`링 메뉴 [Tab/Q/E]: ${sel.nameKo} ×${sel.count}`);
    }

    if (this.boss && (this.boss.alive || this.boss.hasActiveDamageTrail() || this.bossHudFadeOut || this.bossHudShown)) {
      this.bossHudContainer.setVisible(true);
      const bRatio = Phaser.Math.Clamp(this.boss.hp / Math.max(1, this.boss.maxHp), 0, 1);
      const bTrailRatio = this.boss.getDamageTrailRatio();
      this.bossHpTrail.setScale(bTrailRatio, 1).setVisible(bTrailRatio > 0.001);
      const barColor =
        this.boss.phase === 3
          ? this.boss.hudBarColorPhase3 ?? this.boss.hudBarColorPhase2
          : this.boss.phase === 2
            ? this.boss.hudBarColorPhase2
            : this.boss.hudBarColorPhase1;
      const phaseLabel =
        this.boss.phase === 3
          ? this.boss.phase3LabelKo ?? 'PHASE 3'
          : this.boss.phase === 2
            ? this.boss.phase2LabelKo
            : 'PHASE 1';
      this.bossHpFill.setScale(bRatio, 1).setVisible(bRatio > 0.001).setFillStyle(barColor);
      this.bossPhaseText
        .setText(phaseLabel)
        .setColor(this.boss.phase === 3 ? '#ff5470' : this.boss.phase === 2 ? '#ffd066' : '#ffb057');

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

  protected spawnFloatingText(x: number, y: number, text: string, color = '#ffffff', size = '16px'): void {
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

    this.tweens.add({
      targets: t,
      y: y - 38,
      alpha: 0,
      duration: 680,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  protected spawnHitSparks(x: number, y: number, color = 0xffe08a, count = 8): void {
    for (let i = 0; i < count; i++) {
      const sp = this.add.image(x, y, 'fx_spark').setTint(color).setDepth(5100);
      const angle = Math.random() * Math.PI * 2;
      const dist = 22 + Math.random() * 44;
      this.tweens.add({
        targets: sp,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        scale: 0.1,
        alpha: 0,
        duration: 240 + Math.random() * 140,
        onComplete: () => sp.destroy(),
      });
    }
  }

  protected registerComboHit(): void {
    this.comboCount++;
    this.comboDecayMs = 2600;
    if (this.comboCount > this.maxCombo) this.maxCombo = this.comboCount;
    if (this.comboCount >= 2) {
      this.comboText.setText(`${this.comboCount} HIT COMBO!`).setVisible(true).setScale(1.25);
      this.tweens.add({
        targets: this.comboText,
        scale: 1.0,
        duration: 140,
      });
    }
  }

  protected spawnSlideDust(x: number, groundY: number, dir: 1 | -1): void {
    for (let i = 0; i < 3; i++) {
      const puff = this.add
        .circle(x + (Math.random() - 0.5) * 10, groundY - 2 - Math.random() * 5, 4 + Math.random() * 4, 0xd4c2b2, 0.58)
        .setDepth(groundY + 6);
      this.tweens.add({
        targets: puff,
        x: puff.x - dir * (20 + Math.random() * 24),
        y: puff.y - (8 + Math.random() * 14),
        scale: 1.7,
        alpha: 0,
        duration: 240 + Math.random() * 110,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
    const sp = this.add.image(x + dir * 10, groundY - 3, 'fx_spark').setTint(0xffd47a).setScale(0.85).setDepth(groundY + 14);
    this.tweens.add({
      targets: sp,
      x: sp.x - dir * (26 + Math.random() * 18),
      y: sp.y - (10 + Math.random() * 12),
      scale: 0.15,
      alpha: 0,
      duration: 210,
      onComplete: () => sp.destroy(),
    });
  }

  protected spawnBackhopBurst(x: number, groundY: number, z: number, facing: 1 | -1): void {
    for (let i = 0; i < 5; i++) {
      const puff = this.add
        .circle(x + facing * (4 + Math.random() * 8), groundY - Math.min(z, 12) - Math.random() * 6, 4 + Math.random() * 3, 0xe2d5cc, 0.55)
        .setDepth(groundY + 5);
      this.tweens.add({
        targets: puff,
        x: puff.x + facing * (18 + Math.random() * 20),
        y: puff.y - (6 + Math.random() * 12),
        scale: 1.6,
        alpha: 0,
        duration: 220 + Math.random() * 90,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
  }

  protected spawnAfterimage(
    x: number,
    y: number,
    flipX: boolean,
    textureKey: string,
    frameIndex: number,
    tint: number
  ): void {
    const ghost = this.add
      .sprite(Math.round(x), Math.round(y), textureKey, frameIndex)
      .setOrigin(0.46, 0.92)
      .setFlipX(flipX)
      .setTint(tint)
      .setAlpha(0.46)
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
    this.spawnFloatingText(player.x, player.groundY - player.z - 94, `${sk.nameKo}!`, sk.primaryHex, '17px');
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
      this.spawnAfterimage(player.x, player.groundY - player.z, player.facing < 0, player.textureKey, 8, sk.primaryColor);
      const bolt = this.add.graphics().setDepth(player.groundY + 24);
      bolt.lineStyle(4, sk.primaryColor, 0.92);
      bolt.lineBetween(player.x, player.groundY - 38, player.x + player.facing * 128, player.groundY - 38);
      bolt.lineStyle(2, sk.secondaryColor, 0.98);
      bolt.lineBetween(player.x, player.groundY - 38, player.x + player.facing * 128, player.groundY - 34);
      this.tweens.add({ targets: bolt, alpha: 0, duration: 220, onComplete: () => bolt.destroy() });
    } else {
      // Exorcism Smash holy purification pulse
      this.drawRingBurstVfx(player.x + player.facing * 32, player.groundY - 32, 92, sk.primaryColor, 340);
      this.drawGroundShockwaveEllipseVfx(player.x + player.facing * 32, player.groundY, 96, 36, sk.secondaryColor, 320);
    }
  }

  protected handleRisingLauncherStart(player: Player): void {
    const sk = getClassSkill(player.classDef.id, 'rising_launcher');
    this.spawnFloatingText(player.x, player.groundY - player.z - 94, `${sk.nameKo}!`, sk.primaryHex, '17px');
    this.spawnHitSparks(player.x + player.facing * 26, player.groundY - 26, sk.primaryColor, 12);

    if (player.classDef.id === 'paladin') {
      // Ascension Slash golden holy flames
      this.drawPillarVfx(player.x + player.facing * 44, player.groundY, 44, sk.primaryColor, sk.secondaryColor, 320);
    } else if (player.classDef.id === 'mercenary') {
      // Bloodwind Upper wide crimson vortex
      this.drawRingBurstVfx(player.x + player.facing * 34, player.groundY - 40, 118, sk.primaryColor, 320);
    } else if (player.classDef.id === 'witchhunter') {
      // Silver Spiral Rise upward spiral burst & afterimage
      this.spawnAfterimage(player.x, player.groundY - player.z, player.facing < 0, player.textureKey, 12, sk.primaryColor);
      this.drawRingBurstVfx(player.x + player.facing * 24, player.groundY - 42, 84, sk.primaryColor, 280);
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

  protected spawnWeaponSlashVfx(
    x: number,
    groundY: number,
    z: number,
    facing: 1 | -1,
    weaponId: WeaponId,
    style: 'combo' | 'heavy' | 'stun' | 'launcher'
  ): void {
    const w = WEAPON_MAP[weaponId] ?? WEAPON_MAP.iron_default;
    const cx = x + facing * (style === 'stun' ? 42 : 34);
    const cy = groundY - z - 36;
    const gfx = this.add.graphics().setDepth(groundY + 26);

    const stunSk = style === 'stun' ? getClassSkill(this.classId, 'stun_strike') : null;
    const launchSk = style === 'launcher' ? getClassSkill(this.classId, 'rising_launcher') : null;
    const outerColor = stunSk ? stunSk.primaryColor : launchSk ? launchSk.primaryColor : w.slashColor;
    const innerColor = stunSk ? stunSk.secondaryColor : launchSk ? launchSk.secondaryColor : w.slashGlow;

    if (style === 'launcher') {
      const arcR = this.classId === 'mercenary' ? 68 : 54;
      gfx.lineStyle(this.classId === 'mercenary' ? 9 : 7, outerColor, 0.92);
      gfx.beginPath();
      if (facing > 0) {
        gfx.arc(x + 12, cy + 10, arcR, Math.PI * 0.35, -Math.PI * 0.55, true);
      } else {
        gfx.arc(x - 12, cy + 10, arcR, Math.PI * 0.65, Math.PI * 1.55, false);
      }
      gfx.strokePath();
      gfx.lineStyle(3.5, innerColor, 0.95);
      gfx.beginPath();
      if (facing > 0) {
        gfx.arc(x + 14, cy + 10, arcR - 9, Math.PI * 0.3, -Math.PI * 0.5, true);
      } else {
        gfx.arc(x - 14, cy + 10, arcR - 9, Math.PI * 0.7, Math.PI * 1.5, false);
      }
      gfx.strokePath();
    } else {
      const r = style === 'stun' ? (this.classId === 'witchhunter' ? 74 : 60) : style === 'heavy' ? 50 : 40;
      gfx.lineStyle(style === 'stun' ? 8 : style === 'heavy' ? 6 : 4, outerColor, 0.9);
      gfx.beginPath();
      if (facing > 0) {
        gfx.arc(x + 6, cy, r, -Math.PI * 0.42, Math.PI * 0.38, false);
      } else {
        gfx.arc(x - 6, cy, r, Math.PI * 1.42, Math.PI * 0.62, true);
      }
      gfx.strokePath();
      gfx.lineStyle(style === 'stun' ? 3.5 : 2.5, innerColor, 0.95);
      gfx.beginPath();
      if (facing > 0) {
        gfx.arc(x + 8, cy, r - 7, -Math.PI * 0.36, Math.PI * 0.32, false);
      } else {
        gfx.arc(x - 8, cy, r - 7, Math.PI * 1.36, Math.PI * 0.68, true);
      }
      gfx.strokePath();
    }

    this.tweens.add({
      targets: gfx,
      alpha: 0,
      scaleX: 1.12,
      scaleY: 1.08,
      duration: style === 'stun' || style === 'launcher' ? 210 : 155,
      ease: 'Quad.easeOut',
      onComplete: () => gfx.destroy(),
    });

    if (w.burnDamage > 0) {
      this.spawnHitSparks(cx, cy, 0xff7b2e, 4);
    } else if (w.lightningEffect) {
      this.spawnHitSparks(cx, cy, 0x7ef2ff, 4);
    } else if (w.critChance > 0) {
      this.spawnHitSparks(cx, cy, 0xd84dff, 5);
    }
  }

  protected applyBurnTick(target: Enemy | BossBase, isBoss: boolean, tickDmg: number): void {
    [360, 740].forEach((delay) => {
      this.time.delayedCall(delay, () => {
        if (!this.scene.isActive() || !target.alive || this.stageEnded) return;
        if (isBoss && (target as BossBase).isInvulnerable()) return;
        const died = isBoss
          ? (target as BossBase).takeDamage(tickDmg, this.player.facing, 10, 0)
          : (target as Enemy).takeDamage(tickDmg, this.player.facing, 15, 0);
        this.spawnHitSparks(target.x, target.groundY - 40, 0xff6e26, 4);
        this.spawnFloatingText(target.x + (Math.random() - 0.5) * 16, target.groundY - 68, `BURN ${tickDmg}`, '#ff9447', '12px');
        if (died) {
          if (isBoss) this.onBossDefeated();
          else this.onEnemyKilled(target as Enemy);
        }
      });
    });
  }

  protected applyBleedTick(target: Enemy | BossBase, isBoss: boolean, tickDmg: number): void {
    [340, 680, 1020].forEach((delay) => {
      this.time.delayedCall(delay, () => {
        if (!this.scene.isActive() || !target.alive || this.stageEnded) return;
        if (isBoss && (target as BossBase).isInvulnerable()) return;
        const died = isBoss
          ? (target as BossBase).takeDamage(tickDmg, this.player.facing, 8, 0)
          : (target as Enemy).takeDamage(tickDmg, this.player.facing, 10, 0);
        this.spawnHitSparks(target.x, target.groundY - 38, 0xe6243a, 5);
        this.spawnFloatingText(target.x + (Math.random() - 0.5) * 18, target.groundY - 70, `BLEED ${tickDmg}`, '#ff4d66', '12px');
        if (died) {
          if (isBoss) this.onBossDefeated();
          else this.onEnemyKilled(target as Enemy);
        }
      });
    });
  }

  protected spawnMiniLightningSpark(x: number, y: number): void {
    const gfx = this.add.graphics().setDepth(5160);
    gfx.lineStyle(2.5, 0x7ef2ff, 0.96);
    gfx.beginPath();
    gfx.moveTo(x - 10, y - 34);
    gfx.lineTo(x + 8, y - 16);
    gfx.lineTo(x - 6, y - 2);
    gfx.lineTo(x + 10, y + 16);
    gfx.strokePath();
    this.tweens.add({
      targets: gfx,
      alpha: 0,
      duration: 180,
      onComplete: () => gfx.destroy(),
    });
  }

  protected equipWeapon(weaponId: WeaponId, announce = true): void {
    if (!WEAPON_MAP[weaponId]) return;
    if (!this.ownedWeapons.includes(weaponId)) {
      this.ownedWeapons.push(weaponId);
    }
    this.equippedWeaponId = weaponId;
    this.player.equipWeapon(weaponId);
    this.ringMenu.syncWeapons(this.ownedWeapons, this.equippedWeaponId, this.classId);

    const wDef = WEAPON_MAP[weaponId];
    const displayName = getWeaponDisplayName(weaponId, this.classId);
    if (announce) {
      soundEngine.playWeaponEquip();
      this.spawnFloatingText(
        this.player.x,
        this.player.groundY - this.player.z - 90,
        `EQUIP: ${displayName}`,
        wDef.rarityHex,
        '15px'
      );
      this.drawRingBurstVfx(this.player.x, this.player.groundY - 34, 72, wDef.rarityColor, 340);
    }
    this.refreshHud();
  }

  protected acquireWeapon(weaponId: WeaponId, autoEquip = true): void {
    const wDef = WEAPON_MAP[weaponId];
    if (!wDef) return;
    const displayName = getWeaponDisplayName(weaponId, this.classId);
    if (this.ownedWeapons.includes(weaponId)) {
      this.gold += 250;
      this.score += 500;
      this.spawnFloatingText(this.player.x, this.player.groundY - 78, `보유 무기 보너스 +250 G`, '#ffe066', '15px');
      return;
    }
    this.ownedWeapons.push(weaponId);
    if (autoEquip) {
      this.equipWeapon(weaponId, false);
    } else {
      this.ringMenu.syncWeapons(this.ownedWeapons, this.equippedWeaponId, this.classId);
    }
    soundEngine.playWeaponEquip();
    this.drawRingBurstVfx(this.player.x, this.player.groundY - 36, 94, wDef.rarityColor, 460);
    this.spawnFloatingText(this.player.x, this.player.groundY - 94, `NEW WEAPON: ${displayName}!`, wDef.rarityHex, '16px');
    this.showBanner(`★ 주무기 획득: ${displayName} (링 메뉴 [Tab/Q/E] 교체) ★`, wDef.rarityHex, 2400);
    this.refreshHud();
  }

  protected handlePlayerMeleeHitbox(evt: PlayerHitboxEvent): void {
    let landedAny = false;
    const hitSet = evt.hitSet;
    const wDef = WEAPON_MAP[evt.weaponId ?? this.equippedWeaponId] ?? WEAPON_MAP.iron_default;
    const stunSk = evt.isStunStrike ? getClassSkill(this.classId, 'stun_strike') : null;
    const launchSk = evt.isRisingLauncher ? getClassSkill(this.classId, 'rising_launcher') : null;
    const sparkYOffset = evt.isLowSweep ? 14 : 40;
    const baseSparkColor = stunSk
      ? stunSk.primaryColor
      : launchSk
        ? launchSk.primaryColor
        : evt.isLowSweep
          ? 0xffd27a
          : wDef.slashColor;

    // 1. Check Enemies
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      if (hitSet && hitSet.has(enemy)) continue;
      // Airborne Giant Blood Bat must be struck with Jump Attack, Rising Launcher (↓↑+Attack), or while diving low
      if (enemy.isFlyingHigh() && !evt.isAirAttack && !evt.isRisingLauncher && this.player.z < 12) {
        continue;
      }
      if (Math.abs(enemy.x - evt.x) <= evt.rangeX && Math.abs(enemy.groundY - evt.groundY) <= evt.rangeY) {
        hitSet?.add(enemy);
        const wasAirborneBat = enemy.enemyType === 'blood_bat' && enemy.z > 18;
        const guarded = enemy.isFrontalGuarding(evt.facing) && evt.launchZ <= 120 && !(evt.stunMs && evt.stunMs > 0);
        const bonus = enemy.isUndead ? evt.undeadBonus : 1.0;
        const isCrit = wDef.critChance > 0 && Math.random() < wDef.critChance;
        const critMult = isCrit ? wDef.critMult : 1.0;
        const dmg = Math.round(evt.damage * bonus * critMult);
        const shownDmg = guarded ? Math.max(2, Math.round(dmg * 0.45)) : dmg;
        // Boost air-juggle lift when hitting an already launched enemy in mid-air
        const effectiveLaunchZ = evt.isAirAttack && enemy.z > 12 ? Math.max(evt.launchZ, 235) : evt.launchZ;
        const died = enemy.takeDamage(dmg, evt.facing, evt.knockbackX, effectiveLaunchZ, evt.stunMs ?? 0);
        landedAny = true;
        this.registerComboHit();
        this.spawnHitSparks(
          enemy.x,
          enemy.groundY - enemy.z - sparkYOffset,
          guarded ? 0x9ce6ff : isCrit ? 0xff4da6 : baseSparkColor,
          evt.heavy || isCrit ? 13 : 8
        );
        const dmgText = guarded
          ? `GUARD ${shownDmg}`
          : isCrit
            ? `CRIT ${shownDmg}!`
            : bonus > 1.2
              ? `${shownDmg}!`
              : `${shownDmg}`;
        const dmgColor = guarded
          ? '#9ce6ff'
          : isCrit
            ? '#ff7ae0'
            : bonus > 1.2
              ? '#e3a6ff'
              : evt.heavy
                ? '#ffd059'
                : '#ffffff';
        this.spawnFloatingText(enemy.x, enemy.groundY - enemy.z - 76, dmgText, dmgColor, evt.heavy || isCrit ? '20px' : '16px');

        if (!died) {
          if (wasAirborneBat) {
            this.spawnFloatingText(enemy.x, enemy.groundY - enemy.z - 102, '격추! DOWN!', '#7ef2ff', '16px');
          } else if (evt.stunMs && evt.stunMs > 0) {
            this.spawnFloatingText(enemy.x, enemy.groundY - enemy.z - 102, 'STUN!', stunSk?.primaryHex ?? '#ffe866', '17px');
            if (this.classId === 'witchhunter') {
              this.spawnMiniLightningSpark(enemy.x, enemy.groundY - enemy.z - 40);
            }
          } else if (evt.isRisingLauncher) {
            this.spawnFloatingText(enemy.x, enemy.groundY - enemy.z - 102, 'LAUNCH!', launchSk?.primaryHex ?? '#7ef2ff', '17px');
            if (this.classId === 'paladin') {
              this.spawnHitSparks(enemy.x, enemy.groundY - enemy.z - 36, 0xff9a36, 8);
            }
          }
          if (wDef.burnDamage > 0 && !guarded) {
            this.applyBurnTick(enemy, false, Math.max(2, Math.round(wDef.burnDamage * 0.6)));
          }
          if (evt.applyBleed && !guarded) {
            this.applyBleedTick(enemy, false, Math.max(3, Math.round(this.player.getEffectiveAtk() * 0.25)));
          }
        }
        if (wDef.lightningEffect && !guarded) {
          this.spawnMiniLightningSpark(enemy.x, enemy.groundY - enemy.z - 42);
        }
        if (died) {
          this.onEnemyKilled(enemy);
        }
      }
    }

    // 2. Check Boss
    if (this.boss && this.boss.alive && !this.boss.isInvulnerable() && !(hitSet && hitSet.has(this.boss))) {
      if (Math.abs(this.boss.x - evt.x) <= evt.rangeX + 26 && Math.abs(this.boss.groundY - evt.groundY) <= evt.rangeY + 14) {
        hitSet?.add(this.boss);
        const isCrit = wDef.critChance > 0 && Math.random() < wDef.critChance;
        const critMult = isCrit ? wDef.critMult : 1.0;
        const undeadMult = this.boss.isUndead ? this.player.classDef.undeadBonus + wDef.undeadBonusAdd : 1.0;
        const dmg = Math.round(evt.damage * undeadMult * critMult);
        const died = this.boss.takeDamage(dmg, evt.facing, evt.knockbackX, evt.launchZ);
        landedAny = true;
        this.registerComboHit();
        this.spawnHitSparks(
          this.boss.x,
          this.boss.groundY - (evt.isLowSweep ? 20 : 58),
          isCrit ? 0xff4da6 : baseSparkColor,
          evt.heavy || isCrit ? 14 : 8
        );
        this.spawnFloatingText(
          this.boss.x,
          this.boss.groundY - 115,
          isCrit ? `CRIT ${dmg}!` : `${dmg}`,
          isCrit ? '#ff7ae0' : evt.heavy ? '#ffd059' : '#ffffff',
          evt.heavy || isCrit ? '21px' : '17px'
        );
        if (!died && evt.stunMs && evt.stunMs > 0) {
          if (this.boss.applyStun(evt.bossStunMs ?? 800)) {
            this.spawnFloatingText(this.boss.x, this.boss.groundY - 140, 'STUN!', stunSk?.primaryHex ?? '#ffe866', '18px');
          }
        }
        if (!died && wDef.burnDamage > 0) {
          this.applyBurnTick(this.boss, true, Math.max(2, Math.round(wDef.burnDamage * 0.6)));
        }
        if (!died && evt.applyBleed) {
          this.applyBleedTick(this.boss, true, Math.max(3, Math.round(this.player.getEffectiveAtk() * 0.25)));
        }
        if (wDef.lightningEffect) {
          this.spawnMiniLightningSpark(this.boss.x, this.boss.groundY - 62);
        }
        if (died) {
          this.onBossDefeated();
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
        landedAny = true;
        this.spawnHitSparks(prop.x, prop.groundY - 24, 0xe8c487, 8);
        if (smashed) {
          this.score += 100;
          const drop: PickupType = prop.guaranteedDrop ?? (Math.random() < 0.4 ? 'meat' : 'gold');
          this.pickups.push(new FieldPickup(this, drop, prop.x, prop.groundY));
        }
      }
    }

    if (landedAny) {
      soundEngine.playHit(evt.heavy);
      this.hitstopMs = Math.max(this.hitstopMs, evt.isStunStrike ? 85 : evt.heavy ? 68 : evt.isLowSweep ? 30 : 36);
      this.cameras.main.shake(evt.heavy ? 145 : evt.isLowSweep ? 55 : 70, evt.heavy ? 0.008 : evt.isLowSweep ? 0.0028 : 0.0035);
    }
  }

  protected handleParryCounter(player: Player, isJustGuard = true): void {
    const isPaladin = player.classDef.id === 'paladin';
    const label = isPaladin
      ? isJustGuard
        ? 'JUST AEGIS COUNTER! (+25% ATK)'
        : 'AEGIS COUNTER! (+25% ATK)'
      : 'JUST COUNTER!';
    this.spawnFloatingText(player.x, player.groundY - 92, label, '#ffe875', isPaladin ? '16px' : '17px');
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
      this.damageEnemiesInRadius(cx, player.groundY, rx, ry, dmg, 240, isJustGuard ? 185 : 0, 0xffe875, 1.25, stunMs, bossStunMs);
    }
  }

  protected handlePaladinFinisherPillar(player: Player): void {
    const px = player.x + player.facing * 82;
    const py = player.groundY;
    soundEngine.playMagic();
    this.drawPillarVfx(px, py, 56, 0xfff2a8, 0xffa62b, 380);
    this.spawnHitSparks(px, py - 38, 0xffe066, 12);
    this.damageEnemiesInRadius(px, py, 78, 44, Math.round(player.getEffectiveAtk() * 0.9), 180, 225, 0xffe066, 1.25);
  }

  protected handlePaladinDiveLand(player: Player): void {
    const cx = player.x + player.facing * 18;
    const cy = player.groundY;
    soundEngine.playBossSlam();
    this.cameras.main.shake(140, 0.0075);
    this.drawRingBurstVfx(cx, cy - 16, 110, 0xffe066, 320);
    this.drawGroundShockwaveEllipseVfx(cx, cy, 118, 48, 0xffa62b, 340);
    this.spawnHitSparks(cx, cy - 12, 0xffe066, 12);
    this.damageEnemiesInRadius(cx, cy, 116, 52, Math.round(player.getEffectiveAtk() * 1.25), 210, 195, 0xffe066, 1.2);
  }

  protected handleMercenaryEarthShatter(player: Player): void {
    const cx = player.x + player.facing * 24;
    const cy = player.groundY;
    soundEngine.playBossSlam();
    this.cameras.main.shake(180, 0.01);
    this.drawRingBurstVfx(cx, cy - 16, 148, 0xff4526, 360);
    this.drawGroundShockwaveEllipseVfx(cx, cy, 156, 66, 0xff7836, 380);
    this.spawnFloatingText(player.x, player.groundY - 88, '대지 분쇄!', '#ff8c42', '16px');
    this.damageEnemiesInRadius(cx, cy, 152, 74, Math.round(player.getEffectiveAtk() * 1.05), 270, 265, 0xff5a36, 1.0);
  }

  protected handleMercenaryWhirlwindTick(player: Player): void {
    const atk = player.getEffectiveAtk();
    this.spawnHitSparks(player.x + (Math.random() - 0.5) * 90, player.groundY - 34 + (Math.random() - 0.5) * 24, 0xff6e26, 5);
    this.damageEnemiesInRadius(player.x, player.groundY, 122, 60, Math.round(atk * 0.72), 115, 0, 0xff6e26, 1.0);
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
    this.damageEnemiesInRadius(cx, cy, 134, 62, Math.round(player.getEffectiveAtk() * 1.15), 230, 185, 0xd89eff, 1.35);
  }

  protected executeClassSpecial(player: Player): void {
    const id = player.classDef.id;
    const atk = player.getEffectiveAtk();
    soundEngine.playMagic();
    this.spawnFloatingText(player.x, player.groundY - 94, player.classDef.specialNameKo, player.classDef.accentHex, '16px');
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
          this.damageEnemiesInRadius(px, py, 82, 52, Math.round(atk * 1.45), 210, 275, 0xffe066, 1.25);
        });
      });
    } else if (id === 'mercenary') {
      // 화염 대선풍: moveable 0.95s 360° Flame Whirlwind with Super Armor (driven by Player.whirlwindTimer!)
      this.spawnFloatingText(player.x, player.groundY - 114, 'SUPER ARMOR · 휠윈드!', '#ffaa44', '14px');
      this.drawRingBurstVfx(player.x, player.groundY - 30, 138, 0xff4d2e, 380);
    } else if (id === 'witchhunter') {
      // 연쇄 뇌전 사슬: chains violet lightning from initial frontal target to up to 4 additional enemies + shock stun!
      soundEngine.playLightning();
      this.castLightningChain(player.x, player.groundY - 36, 5, Math.round(atk * 2.05), 0xc77dff, true, player.facing);
    } else {
      // 퇴마 성역: spawns a 3.5s golden-violet Sanctuary Magic Circle (DoT + undead knockback + +6 HP/s player heal!)
      const zone = new SanctuaryZone(this, player.x, player.groundY, Math.round(atk * 0.68));
      this.sanctuaryZones.push(zone);
      this.drawRingBurstVfx(player.x, player.groundY - 20, 146, 0xffe066, 460);
      this.spawnFloatingText(player.x, player.groundY - 114, '치유·퇴마 성역 전개!', '#ffe485', '14px');
      // Immediate initial Turn Undead pulse
      this.damageEnemiesInRadius(player.x, player.groundY, 136, 64, Math.round(atk * 1.15), 270, 190, 0xd89eff, 1.65);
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

    const rgb = Phaser.Display.Color.IntegerToRGB(cls.accentColor);
    const flashR = Math.round((rgb.r + 255) * 0.5);
    const flashG = Math.round((rgb.g + 255) * 0.5);
    const flashB = Math.round((rgb.b + 255) * 0.5);
    this.cameras.main.flash(190, flashR, flashG, flashB, false);
    this.cameras.main.shake(270, 0.0135);
    this.hitstopMs = Math.max(this.hitstopMs, 85);

    this.spawnFloatingText(cx, visualY - 64, `MEGA CRASH! · ${cls.megaCrashNameKo}`, cls.accentHex, '19px');
    if (hpCost > 0) {
      this.spawnFloatingText(cx, visualY - 40, `-${hpCost} HP`, '#ff6478', '13px');
    }

    this.drawRingBurstVfx(cx, visualY, radiusX, cls.accentColor, 420);
    this.drawRingBurstVfx(cx, visualY, Math.round(radiusX * 0.72), 0xffffff, 280);
    this.drawGroundShockwaveEllipseVfx(cx, cy, radiusX, Math.round(radiusY * 0.78), cls.accentColor, 440);
    this.spawnRadialBurstParticles(cx, visualY, cls.accentColor, 22, radiusX * 0.92);

    const baseDmg = Math.round(player.getEffectiveAtk() * 2.4);
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const dx = enemy.x - cx;
      const dy = enemy.groundY - cy;
      const normDistSq = (dx / radiusX) * (dx / radiusX) + (dy / radiusY) * (dy / radiusY);
      if (normDistSq <= 1.0) {
        const dir: 1 | -1 = dx >= 0 ? 1 : -1;
        const bonus = enemy.isUndead ? cls.undeadBonus : 1.0;
        const dmg = Math.round(baseDmg * bonus);
        const died = enemy.takeDamage(dmg, dir, 360, 275);
        if (Math.abs(dy) > 8) {
          enemy.vy = Math.sign(dy) * 95;
        }
        this.registerComboHit();
        this.spawnHitSparks(enemy.x, enemy.groundY - 40, cls.accentColor, 12);
        this.spawnFloatingText(enemy.x, enemy.groundY - 82, `${dmg}!`, '#ffe885', '21px');
        if (died) this.onEnemyKilled(enemy);
      }
    }

    if (this.boss && this.boss.alive && !this.boss.isInvulnerable()) {
      const dx = this.boss.x - cx;
      const dy = this.boss.groundY - cy;
      const bRx = radiusX + 32;
      const bRy = radiusY + 18;
      if ((dx / bRx) * (dx / bRx) + (dy / bRy) * (dy / bRy) <= 1.0) {
        const dir: 1 | -1 = dx >= 0 ? 1 : -1;
        const dmg = Math.round(baseDmg * (this.boss.isUndead ? cls.undeadBonus : 1.0));
        const died = this.boss.takeDamage(dmg, dir, 320, 250);
        this.registerComboHit();
        this.spawnHitSparks(this.boss.x, this.boss.groundY - 58, cls.accentColor, 14);
        this.spawnFloatingText(this.boss.x, this.boss.groundY - 118, `${dmg}!`, '#ffe885', '22px');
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
          this.pickups.push(new FieldPickup(this, drop, prop.x, prop.groundY));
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

  protected drawGroundShockwaveEllipseVfx(
    x: number,
    groundY: number,
    rx: number,
    ry: number,
    color: number,
    durationMs: number
  ): void {
    const ellipse = this.add.ellipse(x, groundY, 36, 16, color, 0.22).setStrokeStyle(3.5, color, 0.95).setDepth(groundY + 4);
    this.tweens.add({
      targets: ellipse,
      scaleX: (rx * 2) / 36,
      scaleY: (ry * 2) / 16,
      alpha: 0,
      duration: durationMs,
      ease: 'Cubic.easeOut',
      onComplete: () => ellipse.destroy(),
    });
  }

  protected spawnRadialBurstParticles(x: number, y: number, color: number, count: number, maxDist: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.18;
      const dist = maxDist * (0.65 + Math.random() * 0.4);
      const sp = this.add
        .image(x, y, 'fx_spark')
        .setTint(i % 3 === 0 ? 0xffffff : color)
        .setScale(i % 2 === 0 ? 1.55 : 1.15)
        .setDepth(5140);
      this.tweens.add({
        targets: sp,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist * 0.62,
        scale: 0.12,
        alpha: 0,
        duration: 280 + Math.random() * 140,
        ease: 'Cubic.easeOut',
        onComplete: () => sp.destroy(),
      });
    }
  }

  protected executeRingItem(itemId: string): void {
    const p = this.player;
    if (itemId === 'dagger') {
      soundEngine.playSwing(1.55);
      this.spawnPlayerProjectile('dagger', p.x + p.facing * 26, p.groundY, p.z + 36, p.facing * 600, 0, 24, false);
    } else if (itemId === 'holy_water') {
      soundEngine.playSwing(1.1);
      this.spawnPlayerProjectile('holy_flask', p.x + p.facing * 18, p.groundY, p.z + 42, p.facing * 255, 290, 0, false);
    } else if (itemId === 'potion') {
      soundEngine.playHeal();
      const healed = p.heal(Math.round(p.maxHp * 0.45));
      p.invulnTimer = Math.max(p.invulnTimer, 650);
      this.spawnFloatingText(p.x, p.groundY - 82, `+${healed} HP`, '#6eff9e', '19px');
      this.drawRingBurstVfx(p.x, p.groundY - 30, 74, 0x6eff9e, 380);
    } else if (itemId === 'magic_scroll') {
      this.executeUltimateMagicScroll();
    }
  }

  protected executeUltimateMagicScroll(): void {
    const p = this.player;
    const cls = p.classDef;
    p.startMagicPose(680);
    soundEngine.playMagic();
    this.cameras.main.flash(320, 255, 235, 210, false);
    this.cameras.main.shake(380, 0.014);
    this.showBanner(`★ ${cls.magicNameKo} (${cls.magicNameEn}) ★`, cls.accentHex, 1400);

    const targets: Array<{ x: number; groundY: number }> = [];
    this.enemies.forEach((e) => {
      if (e.alive) targets.push({ x: e.x, groundY: e.groundY });
    });
    if (this.boss && this.boss.alive) {
      targets.push({ x: this.boss.x, groundY: this.boss.groundY });
    }

    if (cls.id === 'paladin') {
      targets.forEach((t) => this.drawPillarVfx(t.x, t.groundY, 64, 0xfff2a8, 0xf4b942, 620));
      if (targets.length === 0) this.drawPillarVfx(p.x + p.facing * 120, p.groundY, 64, 0xfff2a8, 0xf4b942, 620);
      this.damageAllVisibleEnemies(Math.round(cls.stats.atk * 3.8), 260, 0xffe478, 1.35);
    } else if (cls.id === 'mercenary') {
      for (let i = -2; i <= 2; i++) {
        this.drawPillarVfx(p.x + i * 110, p.groundY, 68, 0xffb347, 0xe63529, 620);
      }
      this.damageAllVisibleEnemies(Math.round(cls.stats.atk * 3.6), 310, 0xff5a36, 1.15);
    } else if (cls.id === 'witchhunter') {
      soundEngine.playLightning();
      this.castLightningChain(p.x, p.groundY - 40, 12, Math.round(cls.stats.atk * 4.1), 0x80e5ff);
    } else {
      const healed = p.heal(Math.round(p.maxHp * 0.4));
      this.spawnFloatingText(p.x, p.groundY - 82, `+${healed} HP`, '#78ffaa', '19px');
      this.drawRingBurstVfx(p.x, p.groundY - 26, 360, 0xd89eff, 680);
      this.damageAllVisibleEnemies(Math.round(cls.stats.atk * 3.4), 260, 0xd89eff, 1.75);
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
    bossStunMs = 0
  ): void {
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      if (Math.abs(enemy.x - cx) <= rx && Math.abs(enemy.groundY - cy) <= ry) {
        const dir = enemy.x >= cx ? 1 : -1;
        const dmg = Math.round(baseDmg * (enemy.isUndead ? undeadMult : 1));
        const died = enemy.takeDamage(dmg, dir, knockX, launchZ, stunMs);
        this.registerComboHit();
        this.spawnHitSparks(enemy.x, enemy.groundY - 40, sparkColor, 10);
        this.spawnFloatingText(enemy.x, enemy.groundY - 76, `${dmg}`, '#ffe285', '19px');
        if (!died && stunMs > 0) {
          this.spawnFloatingText(enemy.x, enemy.groundY - 100, 'STUN!', '#ffe866', '15px');
        }
        if (died) this.onEnemyKilled(enemy);
      }
    }
    if (this.boss && this.boss.alive && !this.boss.isInvulnerable()) {
      if (Math.abs(this.boss.x - cx) <= rx + 30 && Math.abs(this.boss.groundY - cy) <= ry + 16) {
        const dir = this.boss.x >= cx ? 1 : -1;
        const dmg = Math.round(baseDmg * (this.boss.isUndead ? undeadMult : 1));
        const died = this.boss.takeDamage(dmg, dir, knockX, launchZ);
        this.registerComboHit();
        this.spawnHitSparks(this.boss.x, this.boss.groundY - 58, sparkColor, 12);
        this.spawnFloatingText(this.boss.x, this.boss.groundY - 116, `${dmg}`, '#ffe285', '21px');
        if (!died && bossStunMs > 0 && this.boss.applyStun(bossStunMs)) {
          this.spawnFloatingText(this.boss.x, this.boss.groundY - 140, 'STUN!', '#ffe866', '16px');
        }
        if (died) this.onBossDefeated();
      }
    }
  }

  protected damageAllVisibleEnemies(baseDmg: number, launchZ: number, sparkColor: number, undeadMult = 1.2): void {
    const cam = this.cameras.main;
    const minX = cam.scrollX - 60;
    const maxX = cam.scrollX + cam.width + 60;
    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy.x < minX || enemy.x > maxX) continue;
      const dmg = Math.round(baseDmg * (enemy.isUndead ? undeadMult : 1));
      const dir = enemy.x >= this.player.x ? 1 : -1;
      const died = enemy.takeDamage(dmg, dir, 220, launchZ);
      this.registerComboHit();
      this.spawnHitSparks(enemy.x, enemy.groundY - 40, sparkColor, 10);
      this.spawnFloatingText(enemy.x, enemy.groundY - 78, `${dmg}!`, '#ffe88a', '20px');
      if (died) this.onEnemyKilled(enemy);
    }
    if (this.boss && this.boss.alive && !this.boss.isInvulnerable()) {
      const dmg = Math.round(baseDmg * (this.boss.isUndead ? undeadMult : 1));
      const dir = this.boss.x >= this.player.x ? 1 : -1;
      const died = this.boss.takeDamage(dmg, dir, 180, launchZ);
      this.registerComboHit();
      this.spawnHitSparks(this.boss.x, this.boss.groundY - 60, sparkColor, 14);
      this.spawnFloatingText(this.boss.x, this.boss.groundY - 118, `${dmg}!`, '#ffe88a', '22px');
      if (died) this.onBossDefeated();
    }
  }

  protected castLightningChain(
    startX: number,
    startY: number,
    maxTargets: number,
    dmg: number,
    color: number,
    applyShockStun = false,
    preferFacing?: 1 | -1
  ): void {
    const gfx = this.add.graphics().setDepth(5150);
    const pool: Array<{ target: Enemy | BossBase; isBoss: boolean }> = [];
    this.enemies.forEach((e) => {
      if (e.alive) pool.push({ target: e, isBoss: false });
    });
    if (this.boss && this.boss.alive && !this.boss.isInvulnerable()) {
      pool.push({ target: this.boss, isBoss: true });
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

    let prevX = startX;
    let prevY = startY;

    if (chosen.length === 0 && preferFacing) {
      // Visual forward lightning lash even if no target is present
      gfx.lineStyle(5, color, 0.95);
      gfx.beginPath();
      gfx.moveTo(startX, startY);
      gfx.lineTo(startX + preferFacing * 95, startY - 12);
      gfx.lineTo(startX + preferFacing * 195, startY + 6);
      gfx.strokePath();
    }

    chosen.forEach((entry, idx) => {
      const tx = entry.target.x;
      const ty = entry.target.groundY - 42;
      const mid1X = prevX + (tx - prevX) * 0.35 + (Math.random() - 0.5) * 28;
      const mid1Y = prevY + (ty - prevY) * 0.35 + (Math.random() - 0.5) * 24;
      const mid2X = prevX + (tx - prevX) * 0.7 + (Math.random() - 0.5) * 28;
      const mid2Y = prevY + (ty - prevY) * 0.7 + (Math.random() - 0.5) * 24;
      // Outer violet lightning chain + bright electric white core
      gfx.lineStyle(6, color, 0.92);
      gfx.beginPath();
      gfx.moveTo(prevX, prevY);
      gfx.lineTo(mid1X, mid1Y);
      gfx.lineTo(mid2X, mid2Y);
      gfx.lineTo(tx, ty);
      gfx.strokePath();
      gfx.lineStyle(2, 0xe8fbff, 0.98);
      gfx.beginPath();
      gfx.moveTo(prevX, prevY);
      gfx.lineTo(mid1X, mid1Y);
      gfx.lineTo(mid2X, mid2Y);
      gfx.lineTo(tx, ty);
      gfx.strokePath();
      prevX = tx;
      prevY = ty;

      const dir = tx >= startX ? 1 : -1;
      const chainDmg = Math.max(8, Math.round(dmg * (1 - idx * 0.06)));
      const died = entry.isBoss
        ? (entry.target as BossBase).takeDamage(chainDmg, dir, 140, 120)
        : (entry.target as Enemy).takeDamage(chainDmg, dir, 170, 140, applyShockStun ? 1100 : 0);
      if (!died && applyShockStun && entry.isBoss) {
        (entry.target as BossBase).applyStun(520);
      }
      this.registerComboHit();
      this.spawnHitSparks(tx, ty, color, 10);
      this.spawnFloatingText(tx, ty - 42, `${chainDmg}⚡`, '#d8a6ff', '19px');
      if (!died && applyShockStun) {
        this.spawnFloatingText(tx, ty - 64, 'SHOCK!', '#8ceeff', '13px');
      }
      if (died) {
        if (entry.isBoss) this.onBossDefeated();
        else this.onEnemyKilled(entry.target as Enemy);
      }
    });

    this.tweens.add({
      targets: gfx,
      alpha: 0,
      duration: 420,
      onComplete: () => gfx.destroy(),
    });
  }

  protected drawPillarVfx(x: number, groundY: number, width: number, innerColor: number, outerColor: number, durationMs: number): void {
    const gfx = this.add.graphics().setDepth(groundY + 25);
    gfx.fillStyle(outerColor, 0.6);
    gfx.fillRect(x - width / 2, 0, width, groundY + 8);
    gfx.fillStyle(innerColor, 0.85);
    gfx.fillRect(x - width * 0.24, 0, width * 0.48, groundY + 8);
    gfx.fillStyle(outerColor, 0.5);
    gfx.fillEllipse(x, groundY, width * 1.4, 34);
    this.tweens.add({
      targets: gfx,
      alpha: 0,
      duration: durationMs,
      onComplete: () => gfx.destroy(),
    });
  }

  protected drawRingBurstVfx(x: number, y: number, radius: number, color: number, durationMs: number): void {
    const ring = this.add.circle(x, y, 20, color, 0.24).setStrokeStyle(4, color, 0.95).setDepth(5120);
    this.tweens.add({
      targets: ring,
      scale: radius / 20,
      alpha: 0,
      duration: durationMs,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  protected spawnPlayerProjectile(
    kind: 'dagger' | 'silver_bolt' | 'holy_orb' | 'holy_flask',
    x: number,
    groundY: number,
    z: number,
    vx: number,
    vz: number,
    damage: number,
    piercing: boolean,
    vy = 0,
    undeadBonus = 1.0
  ): void {
    this.projectiles.push(
      new Projectile(this, kind, true, x, groundY, z, vx, vz, damage, 1600, piercing, vy, undeadBonus)
    );
  }

  protected applyDamageToPlayer(damage: number, sourceX: number, knockX: number, launchZ: number): boolean {
    if (this.stageEnded || this.bossDefeated) return false;
    const outcome = this.player.takeDamage(damage, sourceX, knockX, launchZ);
    if (outcome === 'evaded') {
      if (this.evadeTextCooldownMs <= 0) {
        this.evadeTextCooldownMs = 300;
        this.spawnFloatingText(this.player.x, this.player.groundY - this.player.z - 80, 'EVADE!', '#96f0ff', '14px');
      }
      return false;
    } else if (outcome === 'armor') {
      this.spawnFloatingText(
        this.player.x,
        this.player.groundY - 86,
        `SUPER ARMOR -${this.player.lastTakenDamage}`,
        '#ffaa44',
        '15px'
      );
      this.spawnHitSparks(this.player.x, this.player.groundY - 40, 0xff5a26, 8);
      this.cameras.main.shake(90, 0.0045);
      if (!this.player.alive && !this.stageEnded) {
        this.finishStage(false);
      }
      return true;
    } else if (outcome === 'guarded') {
      this.spawnFloatingText(this.player.x, this.player.groundY - 82, 'GUARD', '#8cd4ff', '14px');
      this.spawnHitSparks(this.player.x + this.player.facing * 20, this.player.groundY - 40, 0x8cd4ff, 6);
      if (!this.player.alive && !this.stageEnded) {
        this.finishStage(false);
      }
      return false;
    } else if (outcome === 'hit') {
      this.comboCount = 0;
      this.comboText.setVisible(false);
      this.spawnFloatingText(this.player.x, this.player.groundY - 82, `-${damage}`, '#ff5c72', '18px');
      this.cameras.main.shake(150, 0.008);
      if (!this.player.alive && !this.stageEnded) {
        this.finishStage(false);
      }
      return true;
    }
    return false;
  }

  protected onEnemyKilled(enemy: Enemy): void {
    this.kills++;
    this.score += enemy.scoreValue;
    this.spawnHitSparks(enemy.x, enemy.groundY - 36, 0xff5268, 12);

    // Cleric Passive (영혼 정화 / Soul Reap): auto-heal +4 HP on kill (+6 HP on undead kill)!
    if (this.classId === 'cleric' && this.player.alive) {
      const reapAmt = enemy.isUndead ? 6 : 4;
      const healed = this.player.heal(reapAmt);
      if (healed > 0) {
        soundEngine.playHeal();
        this.spawnHitSparks(this.player.x, this.player.groundY - 44, 0xd89eff, 6);
        this.spawnFloatingText(
          this.player.x,
          this.player.groundY - 86,
          `+${healed} HP (${enemy.isUndead ? '영혼 정화' : '정화'})`,
          '#8effb8',
          '13px'
        );
      }
    }

    const roll = Math.random();
    if (roll < 0.26) {
      this.pickups.push(new FieldPickup(this, 'gold', enemy.x, enemy.groundY));
    } else if (roll < 0.37) {
      this.pickups.push(new FieldPickup(this, 'meat', enemy.x, enemy.groundY));
    } else if (roll < 0.44) {
      this.pickups.push(new FieldPickup(this, 'scroll', enemy.x, enemy.groundY));
    }

    if (!this.dyingEnemies.includes(enemy)) {
      this.dyingEnemies.push(enemy);
    }

    this.tweens.add({
      targets: [enemy.sprite, enemy.shadow],
      alpha: 0,
      duration: 460,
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

    // 4. Disarm & destroy all stage floor hazards / traps
    for (const hazard of this.hazards) {
      hazard.destroy();
    }
    this.hazards = [];
  }

  protected onBossDefeated(): void {
    if (this.bossDefeated || this.resultTransitionStarted) return;
    if (this.stageEnded && !this.player.alive) return;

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

    this.player.invulnTimer = Math.max(this.player.invulnTimer, 5000);
    this.clearRemainingHostilesOnBossDefeat();

    const bossScore = dyingBoss ? dyingBoss.scoreValue : 3000;
    this.kills++;
    this.score += bossScore;
    this.stageClearBaseScore = this.score;
    this.stageClearBonus = def.clearBonusScore;
    const hpRatio = Phaser.Math.Clamp(this.player.hp / Math.max(1, this.player.maxHp), 0, 1);
    this.stageHpBonus = Math.round(hpRatio * 1500);
    this.stageBossGoldBonus = def.bossGoldBonus;
    this.score += this.stageClearBonus + this.stageHpBonus;
    this.gold += this.stageBossGoldBonus;

    const isFinalStage = def.id === 'stage4';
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

  protected buildCarryoverState(elapsedSeconds: number, recoverHpBonus = true): CarryoverState {
    // Stage clear bonus: restore 25% of maxHp upon clearing a stage (capped at maxHp)
    const recoveredHp = recoverHpBonus
      ? Math.min(this.player.maxHp, this.player.hp + Math.round(this.player.maxHp * 0.25))
      : this.player.hp;
    return {
      classId: this.classId,
      hp: Math.max(1, recoveredHp),
      maxHp: this.player.maxHp,
      score: this.score,
      gold: this.gold,
      kills: this.kills,
      maxCombo: this.maxCombo,
      elapsedSeconds,
      ringSlots: this.ringMenu.getItemSlots(),
      hpUpgradesPurchased: this.hpUpgradesPurchased,
      unlockedSkills: this.player.getUnlockedSkills(),
      ownedWeapons: [...this.ownedWeapons],
      equippedWeaponId: this.equippedWeaponId,
    };
  }

  protected enterSecretRoom(door: SecretDoorNode): void {
    if (this.secretRoomEntering || door.cleared || this.waveActive || this.stageEnded) return;
    this.secretRoomEntering = true;
    door.promptContainer.setVisible(false);
    if (this.ringMenu.isOpen()) {
      this.ringMenu.closeMenu();
    }
    this.player.vx = 0;
    this.player.vy = 0;
    soundEngine.playDoorEnter();

    const elapsedSoFar = this.carriedElapsedSeconds + Math.max(0, (this.game.loop.time - this.stageStartTime) / 1000);
    const snapshot = this.buildCarryoverState(elapsedSoFar, false);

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
    this.player.maxHp = Math.max(this.player.maxHp, updated.maxHp);
    this.player.hp = Phaser.Math.Clamp(updated.hp, 1, this.player.maxHp);
    this.player.trailHp = this.player.hp;
    this.score = updated.score;
    this.gold = updated.gold;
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

    // Mark the door as CLEARED and position player cleanly in front of it
    const door = this.secretDoors.find((d) => d.def.id === clearedDoorId);
    if (door) {
      door.cleared = true;
      door.sprite.setFrame(1);
      door.glow.setVisible(false);
      door.promptContainer.setVisible(false);
      door.clearedBadge.setVisible(true);
      this.player.x = door.def.x;
      this.player.groundY = 348;
      this.player.z = 0;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.vz = 0;
      this.player.syncVisuals();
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

  protected updateSecretDoors(input: InputSnapshot, realDtMs: number): boolean {
    if (this.secretDoorCooldownMs > 0) {
      this.secretDoorCooldownMs = Math.max(0, this.secretDoorCooldownMs - realDtMs);
    }
    if (this.secretRoomEntering || this.stageEnded || !this.player.alive) return false;

    for (const door of this.secretDoors) {
      if (door.cleared) {
        door.promptContainer.setVisible(false);
        continue;
      }
      const near =
        !this.waveActive &&
        Math.abs(this.player.x - door.def.x) <= 58 &&
        this.player.groundY <= 368 &&
        this.player.z <= 8;
      door.promptContainer.setVisible(near && !this.ringMenu.isOpen());

      if (near && !this.ringMenu.isOpen() && this.secretDoorCooldownMs <= 0) {
        if (input.upJustPressed || input.ringNextPressed) {
          this.enterSecretRoom(door);
          return true;
        }
      }
    }
    return false;
  }

  protected transitionToResult(victory: boolean): void {
    if (this.resultTransitionStarted) return;
    this.resultTransitionStarted = true;
    this.pendingResultVictory = null;
    const def = this.stageDef;
    const stageSeconds = Math.max(0, (this.game.loop.time - this.stageStartTime) / 1000);
    const totalElapsedSeconds = this.carriedElapsedSeconds + stageSeconds;
    const remainingHpRatio = Phaser.Math.Clamp(this.player.hp / Math.max(1, this.player.maxHp), 0, 1);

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
      carryover: victory ? this.buildCarryoverState(totalElapsedSeconds) : undefined,
    };

    if (victory && def.id === 'stage4') {
      this.scene.start('EndingScene', payload);
    } else {
      this.scene.start('ResultScene', payload);
    }
  }

  // ==================== WAVES & BOSS ====================

  protected createStageBoss(x: number, groundY: number, callbacks: BossCallbacks): BossBase {
    const type = this.stageDef.bossType;
    if (type === 'ossian') {
      return new BossOssian(this, x, groundY, callbacks);
    }
    if (type === 'carmilla') {
      return new BossCarmilla(this, x, groundY, callbacks);
    }
    if (type === 'ignis') {
      return new BossIgnis(this, x, groundY, callbacks);
    }
    if (type === 'ashvael') {
      return new BossAshvael(this, x, groundY, callbacks);
    }
    return new BossMalakor(this, x, groundY, callbacks);
  }

  protected spawnRegularEnemy(type: RegularEnemyType, x: number, groundY: number): Enemy {
    const enemy = new Enemy(this, type, x, groundY, {
      onEnemyMeleeHit: (e, dmg, knockX, launchZ) => {
        this.applyDamageToPlayer(dmg, e.x, knockX, launchZ);
      },
      onEnemyFireOrb: (ox, ogy, facing, dmg) => {
        this.projectiles.push(new Projectile(this, 'cultist_orb', false, ox, ogy, 38, facing * 280, 0, dmg, 2100, false));
      },
      onEnemyFireMagmaWeb: (ox, ogy, facing, dmg) => {
        this.projectiles.push(new Projectile(this, 'magma_web', false, ox, ogy, 28, facing * 265, 0, dmg, 2100, false));
      },
    });
    this.enemies.push(enemy);
    return enemy;
  }

  protected startWave(wave: WaveDefinition): void {
    const def = this.stageDef;
    this.waveActive = true;
    this.arenaMinX = wave.lockMinX;
    this.arenaMaxX = wave.lockMaxX;
    this.showGoBanner(false);

    if (wave.bannerText) {
      this.showBanner(wave.bannerText, wave.isBoss ? '#ff6978' : def.bannerColor, 2200);
    }

    if (wave.isBoss) {
      soundEngine.playBgm(def.bossBgm);
      this.crimsonTarget = def.bossEdgeIntensity;
      this.bossHudShown = true;
      this.bossHudFadeOut = false;
      this.tweens.killTweensOf(this.bossHudContainer);
      this.bossHudContainer.setAlpha(1);
      this.boss = this.createStageBoss(def.bossArenaMaxX - 180, 410, {
        onPhase2Awaken: (b) => {
          this.crimsonTarget = def.phase2EdgeIntensity;
          if (def.id === 'stage2a') {
            this.cameras.main.flash(360, 65, 225, 255);
          } else if (def.id === 'stage3') {
            this.cameras.main.flash(360, 255, 130, 36);
          } else {
            this.cameras.main.flash(360, 220, 20, 45);
          }
          this.cameras.main.shake(420, 0.015);
          this.showBanner(
            b.phase2BannerKo,
            def.id === 'stage2a' ? '#6ef2ff' : def.id === 'stage3' ? '#ffae42' : def.id === 'stage4' ? '#d89eff' : '#ff425b',
            2200
          );
        },
        onPhase3Awaken: (b) => {
          this.crimsonTarget = 0.88;
          this.cameras.main.flash(440, 255, 28, 68);
          this.cameras.main.shake(520, 0.018);
          this.showBanner(b.phase3BannerKo ?? 'PHASE 3 — 붉은 일식 개방!', '#ff4d72', 2400);
        },
        onBossMeleeHit: (dmg, knockX, launchZ) => {
          if (this.boss) this.applyDamageToPlayer(dmg, this.boss.x, knockX, launchZ);
        },
        onSpawnProjectile: (kind: ProjectileKind, x, gy, z, vx, vy, dmg, lifeMs = 1900) => {
          this.projectiles.push(new Projectile(this, kind, false, x, gy, z, vx, 0, dmg, lifeMs, false, vy));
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
        onSummonMinion: (type, sx, sy) => {
          if (this.stageEnded || this.bossDefeated) return;
          this.drawRingBurstVfx(sx, sy - 10, 56, 0x4cf0ff, 340);
          this.spawnRegularEnemy(type, sx, sy);
        },
        onSpawnAfterimage: (x, y, flipX, tex, frame, tint) => this.spawnAfterimage(x, y, flipX, tex, frame, tint),
        onCameraShake: (dur, inten) => this.cameras.main.shake(dur, inten),
        onFloatingText: (x, y, text, color) => this.spawnFloatingText(x, y, text, color, '17px'),
      });
      return;
    }

    this.pendingSpawns = wave.spawns.length;
    wave.spawns.forEach((sp) => {
      const spawnFn = () => {
        if (!this.scene.isActive() || this.stageEnded || this.bossDefeated) {
          this.pendingSpawns = Math.max(0, this.pendingSpawns - 1);
          return;
        }
        const sx = Phaser.Math.Clamp(wave.triggerX + sp.offsetX, wave.lockMinX + 24, wave.lockMaxX - 24);
        this.spawnRegularEnemy(sp.type, sx, sp.groundY);
        this.pendingSpawns = Math.max(0, this.pendingSpawns - 1);
      };
      if (sp.delayMs && sp.delayMs > 0) {
        this.time.delayedCall(sp.delayMs, spawnFn);
      } else {
        spawnFn();
      }
    });
  }

  protected updateWaves(): void {
    if (this.stageEnded) return;
    const waves = this.stageDef.waves;
    if (!this.waveActive && this.currentWaveIdx < waves.length) {
      const nextWave = waves[this.currentWaveIdx];
      if (this.player.x >= nextWave.triggerX) {
        this.startWave(nextWave);
      }
    } else if (this.waveActive) {
      const wave = waves[this.currentWaveIdx];
      if (wave.isBoss) {
        if (this.boss && (!this.boss.alive || this.boss.hp <= 0)) {
          this.onBossDefeated();
        }
      } else {
        const anyAlive = this.enemies.some((e) => e.alive);
        if (!anyAlive && this.pendingSpawns <= 0) {
          this.waveActive = false;
          this.currentWaveIdx++;
          this.arenaMinX = Math.max(0, this.cameras.main.scrollX);
          this.arenaMaxX = this.stageDef.worldWidth;
          this.showGoBanner(true);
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
    if (!this.stageEnded && (input.helpTogglePressed || (this.helpOpen && input.cancelPressed))) {
      this.toggleHelp();
    }
    if (this.helpOpen && !this.stageEnded) {
      return;
    }

    if (this.boss && (!this.boss.alive || this.boss.hp <= 0) && !this.bossDefeated) {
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

    // Ring Menu toggle & navigation (supports closing without using any item via Tab / Q / E / Esc / Backspace / Gamepad B)
    const ringWasOpen = this.ringMenu.isOpen();
    if (!this.stageEnded && !this.secretRoomEntering && this.player.alive) {
      if (this.ringNavCooldown > 0) this.ringNavCooldown -= realDtMs;

      if (!ringWasOpen) {
        if (input.ringTogglePressed) {
          this.ringMenu.openMenu(0, 'tab');
        } else if (input.ringPrevPressed) {
          this.ringMenu.openMenu(0, 'q');
        } else if (input.ringNextPressed) {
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
          const act = this.ringMenu.activateSelected();
          if (act) {
            this.ringMenu.closeMenu(false);
            if (act.kind === 'weapon') {
              this.equipWeapon(act.weaponId, true);
            } else {
              this.executeRingItem(act.itemId);
            }
          }
        }
      }
    }

    this.ringMenu.update(this.player.x, this.player.groundY - this.player.z, realDtSec);

    if (this.hitstopMs > 0) {
      this.hitstopMs = Math.max(0, this.hitstopMs - realDtMs);
      this.updateCameraAndVisuals(realDtSec);
      return;
    }

    const timeScale = this.bossDefeatSlowmoMs > 0 ? 0.25 : this.ringMenu.isOpen() ? 0.2 : 1.0;
    const dtSec = realDtSec * timeScale;
    const dtMs = dtSec * 1000;

    if (this.comboDecayMs > 0) {
      this.comboDecayMs -= dtMs;
      if (this.comboDecayMs <= 0) {
        this.comboCount = 0;
        this.comboText.setVisible(false);
      }
    }

    // Update Player (keep controls locked on the exact frame ring menu opens/closes so keys don't bleed into combat)
    const padX = 28;
    const moveMinX = this.waveActive ? this.arenaMinX + padX : Math.max(padX, this.cameras.main.scrollX + padX);
    const moveMaxX = this.arenaMaxX - padX;
    this.player.updatePlayer(
      dtSec,
      input,
      moveMinX,
      moveMaxX,
      ringWasOpen || this.ringMenu.isOpen() || this.stageEnded || this.secretRoomEntering
    );

    // Update Enemies
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        this.enemies.splice(i, 1);
        continue;
      }
      e.updateEnemy(dtSec, this.player, this.arenaMinX + 20, this.arenaMaxX - 20);
    }

    // Update Boss
    if (this.boss && this.boss.alive) {
      const aliveMinions = this.enemies.filter((e) => e.alive).length;
      this.boss.updateBoss(dtSec, this.player, this.arenaMinX + 34, this.arenaMaxX - 34, aliveMinions);
    }

    // Update Stage Floor Hazards / Gimmicks
    if (!this.stageEnded && !this.bossDefeated) {
      for (const hazard of this.hazards) {
        hazard.update(dtSec, this.player, (dmg, sx, kx, lz) => {
          this.applyDamageToPlayer(dmg, sx, kx, lz);
        });
      }
    }

    // Update Projectiles
    this.updateProjectiles(dtSec);

    // Update Holy Fire Pools
    for (let i = this.firePools.length - 1; i >= 0; i--) {
      const pool = this.firePools[i];
      if (!pool.active) {
        this.firePools.splice(i, 1);
        continue;
      }
      pool.update(dtSec, (px, py, rx, ry) => {
        this.damageEnemiesInRadius(px, py, rx, ry, 10, 24, 0, 0x62d9ff, 1.5);
      });
    }

    // Update Cleric Turn Undead Sanctuary Zones (3.5s DoT + Undead Knockback + Player +6 HP/s Heal!)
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
            const dmg = Math.round(z.baseDamage * (enemy.isUndead ? 1.55 : 1.0));
            const died = enemy.takeDamage(dmg, dir, enemy.isUndead ? 195 : 42, enemy.isUndead ? 120 : 0);
            this.registerComboHit();
            this.spawnHitSparks(enemy.x, enemy.groundY - 36, enemy.isUndead ? 0xffe066 : 0xc982ff, 6);
            this.spawnFloatingText(enemy.x, enemy.groundY - 72, `${dmg}`, enemy.isUndead ? '#ffe485' : '#e0b3ff', '15px');
            if (died) this.onEnemyKilled(enemy);
          }
          if (this.boss && this.boss.alive && !this.boss.isInvulnerable() && z.containsPoint(this.boss.x, this.boss.groundY)) {
            const dir: 1 | -1 = this.boss.x >= z.x ? 1 : -1;
            const dmg = Math.round(z.baseDamage * (this.boss.isUndead ? 1.55 : 1.0));
            const died = this.boss.takeDamage(dmg, dir, 60, 0);
            this.registerComboHit();
            this.spawnHitSparks(this.boss.x, this.boss.groundY - 56, 0xffe066, 8);
            this.spawnFloatingText(this.boss.x, this.boss.groundY - 114, `${dmg}`, '#ffe485', '17px');
            if (died) this.onBossDefeated();
          }
        },
        (z) => {
          if (this.player.alive && z.containsPoint(this.player.x, this.player.groundY)) {
            const healed = this.player.heal(3); // +3 HP every 500ms = +6 HP/sec
            if (healed > 0) {
              this.spawnFloatingText(this.player.x, this.player.groundY - 74, `+${healed} HP`, '#7effb0', '13px');
              this.spawnHitSparks(this.player.x, this.player.groundY - 28, 0x7effb0, 4);
            }
          }
        }
      );
    }

    // Update Boss Telegraph Strikes
    this.updateStrikeTasks(dtMs);

    // Update Pickups
    this.updatePickups(dtSec);

    // Check Wave Triggers / Clears
    this.updateWaves();

    // Update Camera, Parallax, Torch Uniforms & HUD
    this.updateCameraAndVisuals(realDtSec);
  }

  protected updateProjectiles(dtSec: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      if (!proj.active) {
        this.projectiles.splice(i, 1);
        continue;
      }

      proj.update(dtSec, (lx, lgy) => {
        this.firePools.push(new HolyFirePool(this, lx, lgy));
        this.spawnHitSparks(lx, lgy - 10, 0x62d9ff, 12);
      });
      if (!proj.active) continue;

      if (proj.fromPlayer) {
        if (proj.kind === 'holy_flask') continue;
        for (const e of this.enemies) {
          if (!e.alive || proj.hitSet.has(e)) continue;
          if (Math.abs(e.x - proj.x) <= 34 && Math.abs(e.groundY - proj.groundY) <= 28) {
            proj.hitSet.add(e);
            const dir = proj.vx >= 0 ? 1 : -1;
            const dmg = Math.round(proj.damage * (e.isUndead ? proj.undeadBonus : 1.0));
            const died = e.takeDamage(dmg, dir, proj.kind === 'holy_orb' ? 185 : 120, 0);
            soundEngine.playHit(proj.kind === 'holy_orb');
            this.registerComboHit();
            this.spawnHitSparks(e.x, e.groundY - 40, proj.kind === 'holy_orb' ? 0xe0b3ff : 0xa8ecff, 7);
            this.spawnFloatingText(
              e.x,
              e.groundY - 76,
              `${dmg}${e.isUndead && proj.undeadBonus > 1.2 ? '!' : ''}`,
              proj.kind === 'holy_orb' ? '#e6c2ff' : '#a8ecff',
              '16px'
            );
            if (died) this.onEnemyKilled(e);
            if (!proj.piercing) {
              proj.destroy();
              break;
            }
          }
        }
        if (proj.active && this.boss && this.boss.alive && !this.boss.isInvulnerable() && !proj.hitSet.has(this.boss)) {
          if (Math.abs(this.boss.x - proj.x) <= 46 && Math.abs(this.boss.groundY - proj.groundY) <= 36) {
            proj.hitSet.add(this.boss);
            const dir = proj.vx >= 0 ? 1 : -1;
            const dmg = Math.round(proj.damage * (this.boss.isUndead ? proj.undeadBonus : 1.0));
            const died = this.boss.takeDamage(dmg, dir, 90, 0);
            soundEngine.playHit(proj.kind === 'holy_orb');
            this.registerComboHit();
            this.spawnHitSparks(this.boss.x, this.boss.groundY - 56, proj.kind === 'holy_orb' ? 0xe0b3ff : 0xa8ecff, 8);
            this.spawnFloatingText(
              this.boss.x,
              this.boss.groundY - 115,
              `${dmg}`,
              proj.kind === 'holy_orb' ? '#e6c2ff' : '#a8ecff',
              '17px'
            );
            if (died) this.onBossDefeated();
            if (!proj.piercing) proj.destroy();
          }
        }
      } else {
        const isGroundWave = proj.kind === 'boss_shockwave' || proj.kind === 'lava_wave';
        const isSlashWave = proj.kind === 'blood_wave' || proj.kind === 'eclipse_slash';
        const isHighOrb =
          proj.kind === 'cultist_orb' ||
          proj.kind === 'soul_orb' ||
          proj.kind === 'magma_orb' ||
          proj.kind === 'magma_web';
        const hitDistX = isGroundWave || isSlashWave ? 42 : 28;
        const hitZ = isGroundWave ? 32 : 58;
        if (
          Math.abs(this.player.x - proj.x) <= hitDistX &&
          Math.abs(this.player.groundY - proj.groundY) <= 26 &&
          this.player.z < hitZ
        ) {
          // Sliding ducks cleanly under mid/high projectiles (cultist orbs & soul orbs!)
          if (isHighOrb && this.player.isLowProfile()) {
            if (!proj.hitSet.has(this.player)) {
              proj.hitSet.add(this.player);
              if (this.evadeTextCooldownMs <= 0) {
                this.evadeTextCooldownMs = 300;
                this.spawnFloatingText(this.player.x, this.player.groundY - 56, 'LOW EVADE!', '#ffe285', '13px');
              }
            }
            continue;
          }
          if (this.player.isEvadeInvuln()) {
            if (!proj.hitSet.has(this.player)) {
              proj.hitSet.add(this.player);
              if (this.evadeTextCooldownMs <= 0) {
                this.evadeTextCooldownMs = 300;
                this.spawnFloatingText(this.player.x, this.player.groundY - this.player.z - 80, 'EVADE!', '#96f0ff', '14px');
              }
            }
            continue;
          }
          this.applyDamageToPlayer(proj.damage, proj.x, 180, isGroundWave || isSlashWave ? 160 : 0);
          proj.destroy();
        }
      }
    }
  }

  protected updateStrikeTasks(dtMs: number): void {
    for (let i = this.strikeTasks.length - 1; i >= 0; i--) {
      const task = this.strikeTasks[i];
      task.timerMs -= dtMs;
      const progress = Phaser.Math.Clamp(1 - task.timerMs / Math.max(1, task.totalMs), 0, 1);

      const palette =
        task.style === 'cursed_bolt'
          ? { fill: 0x26e0ff, line: 0x9b6bff, inner: 0xd8fcff, outer: 0x2ec4ff }
          : task.style === 'blood_drain'
            ? { fill: 0xc90e3a, line: 0xffd066, inner: 0xffb3c6, outer: 0xb80d38 }
            : task.style === 'molten_drop'
              ? { fill: 0xff4a14, line: 0xffd052, inner: 0xfff2a8, outer: 0xff5a18 }
              : task.style === 'eclipse_meteor'
                ? { fill: 0x8c14c8, line: 0xffd466, inner: 0xffe6f0, outer: 0xff1e56 }
                : { fill: 0xff1e42, line: 0xff5e78, inner: 0xffd1d9, outer: 0xff1c42 };

      task.gfx.clear();
      task.gfx.fillStyle(palette.fill, 0.18 + 0.28 * progress);
      task.gfx.fillEllipse(task.x, task.groundY, task.radiusX * 2, task.radiusY * 1.35);
      task.gfx.lineStyle(2.5, palette.line, 0.92);
      task.gfx.strokeEllipse(
        task.x,
        task.groundY,
        task.radiusX * 2 * (1.15 - progress * 0.2),
        task.radiusY * 1.35 * (1.15 - progress * 0.2)
      );

      if (task.timerMs <= 0) {
        task.gfx.destroy();
        this.strikeTasks.splice(i, 1);

        if (task.style === 'molten_drop') {
          soundEngine.playBossSlam();
        } else {
          soundEngine.playLightning();
        }
        this.drawPillarVfx(task.x, task.groundY, 56, palette.inner, palette.outer, 350);
        this.cameras.main.shake(120, 0.007);
        if (
          !this.stageEnded &&
          Math.abs(this.player.x - task.x) <= task.radiusX &&
          Math.abs(this.player.groundY - task.groundY) <= task.radiusY
        ) {
          const hit = this.applyDamageToPlayer(task.damage, task.x, 180, 190);
          if (hit) {
            task.onHitPlayer?.();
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
      if (Math.abs(pk.x - this.player.x) <= 38 && Math.abs(pk.groundY - this.player.groundY) <= 30) {
        soundEngine.playPickup();
        if (pk.type === 'gold') {
          const gVal = pk.goldValue;
          this.gold += gVal;
          this.score += gVal * 2;
          this.spawnFloatingText(pk.x, pk.groundY - 40, `+${gVal} G`, '#ffe066', '15px');
        } else if (pk.type === 'weapon' && pk.weaponId) {
          this.acquireWeapon(pk.weaponId, true);
        } else if (pk.type === 'meat') {
          const healed = this.player.heal(42);
          soundEngine.playHeal();
          this.spawnFloatingText(pk.x, pk.groundY - 40, `+${healed} HP (고기)`, '#6eff9e', '15px');
        } else if (pk.type === 'scroll') {
          this.ringMenu.addItem('magic_scroll', 1);
          this.spawnFloatingText(pk.x, pk.groundY - 40, '마법 스크롤 +1', '#d9a3ff', '15px');
        } else if (pk.type === 'dagger_pack') {
          this.ringMenu.addItem('dagger', 4);
          this.spawnFloatingText(pk.x, pk.groundY - 40, '투척 단검 +4', '#dce6f2', '15px');
        } else if (pk.type === 'holy_water_pack') {
          this.ringMenu.addItem('holy_water', 2);
          this.spawnFloatingText(pk.x, pk.groundY - 40, '성수병 +2', '#7ae7ff', '15px');
        }
        pk.destroy();
        this.pickups.splice(i, 1);
      }
    }
  }

  protected updateCameraAndVisuals(realDtSec: number): void {
    const cam = this.cameras.main;
    const targetScrollX = Phaser.Math.Clamp(
      this.player.x - cam.width * 0.42,
      this.waveActive ? this.arenaMinX : cam.scrollX,
      Math.max(this.arenaMinX, this.arenaMaxX - cam.width)
    );
    cam.scrollX += (targetScrollX - cam.scrollX) * Math.min(1, realDtSec * 6.5);

    if (this.farArches) this.farArches.tilePositionX = cam.scrollX * 0.22;
    if (this.midCathedral) this.midCathedral.tilePositionX = cam.scrollX * 0.55;
    if (this.floorTile) this.floorTile.tilePositionX = cam.scrollX;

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
      fx.setTorches(visibleLights);
    }

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      enemy.updateDamageTrail(realDtSec);
      enemy.syncHpBar();
    }
    for (const enemy of this.dyingEnemies) {
      if (!enemy.sprite.active) continue;
      enemy.updateDamageTrail(realDtSec);
      enemy.syncHpBar();
    }
    if (this.boss) {
      this.boss.updateDamageTrail(realDtSec);
    }

    const targetHpW = Math.round(this.hudHpBarWidth * Phaser.Math.Clamp(this.player.hp / this.player.maxHp, 0, 1));
    const curTrailW = this.hpTrailFill.displayWidth;
    if (curTrailW > targetHpW) {
      this.hpTrailFill.setDisplaySize(Math.max(targetHpW, curTrailW - 110 * realDtSec), 12);
    } else {
      this.hpTrailFill.setDisplaySize(targetHpW, 12);
    }

    this.refreshHud();
  }
}
