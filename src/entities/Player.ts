import { AWAKENING_CHANCE, awakenings, type LastStand } from '../systems/Awakening';
import { levelBonuses } from '../systems/HeroProgression';
import { SUN_BELL_ECLIPSE_BUFF_ATK_MULT } from '../systems/SunBellRitual';
import { charmBonuses, type CharmId } from '../data/charms';
import { MAGE_SPELLS, spellCooldown, type MageSpell } from '../data/mageSpells';
import { IGNIS_FORGE } from '../data/ignisGear';
import { FinishWindow } from '../systems/ArcadeCombat';
import { CARMILLA_SNARE } from '../systems/BossTactics';
import Phaser from 'phaser';
import { ClassDefinition, type IgnisGear, SkillId, WeaponId } from '../types/game';
import { getWeapon, WEAPON_MAP, type WeaponDefinition } from '../data/weapons';
import { getClassSkill } from '../data/skills';
import { EclipseGauge, EclipseAction, EclipseBlock } from '../systems/EclipseGauge';
import { InputSnapshot } from '../systems/InputManager';
import { drawKnockdownStars, Fighter } from './Fighter';
import { soundEngine } from '../audio/SoundEngine';
import { drawRestraint, type CaptureKind } from '../graphics/Restraint';
import { drawWardDome } from '../graphics/WardAura';

type StatusDamage = 'burn' | 'poison' | 'petrify' | CaptureKind | 'shared';

export interface PlayerHitboxEvent {
  x: number;
  groundY: number;
  rangeX: number;
  rangeY: number;
  damage: number;
  knockbackX: number;
  launchZ: number;
  heavy: boolean;
  undeadBonus: number;
  facing: 1 | -1;
  hitSet?: Set<object>;
  isComboFinisher?: boolean;
  isEclipseStep?: boolean;
  timedFinish?: boolean;
  opensFinish?: boolean;
  opensBranch?: boolean;
  isLowSweep?: boolean;
  isOtg?: boolean;
  isStunStrike?: boolean;
  isRisingLauncher?: boolean;
  isAirAttack?: boolean;
  stunMs?: number;
  bossStunMs?: number;
  applyBleed?: boolean;
  weaponId?: WeaponId;
}

export interface PlayerCallbacks {
  onFate?: (player: Player, awakened: boolean) => void;
  onMeleeHitbox: (evt: PlayerHitboxEvent) => void;
  onFireSilverBolt: (
    x: number,
    groundY: number,
    z: number,
    facing: 1 | -1,
    damage: number,
    vy?: number,
    vz?: number
  ) => void;
  onFireHolyOrb?: (x: number, groundY: number, z: number, facing: 1 | -1, damage: number) => void;
  onEclipse: (player: Player, action: EclipseAction, fromX: number, blocked?: EclipseBlock) => void;
  onClassSpecial: (player: Player) => void;
  onMegaCrash: (player: Player, hpCost: number) => void;
  onMegaCrashLowHp: (player: Player) => void;
  onParryCounter: (player: Player, isJustGuard: boolean) => void;
  onPaladinDiveLand?: (player: Player) => void;
  onMercenaryWhirlwindTick?: (player: Player) => void;
  onWitchHunterAirStep?: (player: Player) => void;
  onClericJumpLand?: (player: Player) => void;
  onUkemi?: (player: Player) => void;
  onStatusDamage?: (player: Player, damage: number, status: StatusDamage) => void;
  onStatusChanged?: (player: Player, status: 'sleep' | 'wake_timeout' | 'wake_hit' | 'wake_ally' | 'poison' | 'carmilla_venom') => void;
  onSlideDust: (x: number, groundY: number, dir: 1 | -1) => void;
  onBackhopBurst: (x: number, groundY: number, z: number, facing: 1 | -1) => void;
  onBackhopAfterimage: (x: number, y: number, flipX: boolean, textureKey: string, frameIndex: number, tint: number) => void;
  onStunStrikeStart?: (player: Player) => void;
  onRisingLauncherStart?: (player: Player) => void;
  onWeaponSlashVfx?: (
    x: number,
    groundY: number,
    z: number,
    facing: 1 | -1,
    weaponId: WeaponId,
    style: 'combo' | 'combo1' | 'combo2' | 'heavy' | 'thrust' | 'stun' | 'launcher'
  ) => void;
  onKnockdownBounce?: (player: Player, isFirstBounce: boolean) => void;
}

export class Player extends Fighter {
  private static readonly SLIDE_DURATION_MS = 320;
  private static readonly SLIDE_COOLDOWN_MS = 340;
  private static readonly SLIDE_EVADE_IFRAME_MS = 165;
  private static readonly BACKHOP_DOUBLE_TAP_MS = 225;
  private static readonly BACKHOP_DURATION_MS = 290;
  private static readonly BACKHOP_IFRAME_MS = 220;
  private static readonly MEGA_CRASH_DURATION_MS = 340;
  private static readonly MEGA_CRASH_IFRAME_MS = 460;
  private static readonly MEGA_CRASH_COOLDOWN_MS = 550;
  private static readonly MEGA_CRASH_HP_RATIO = 0.09;
  private static readonly PALADIN_EMPOWER_MS = 3500;
  private static readonly MERCENARY_WHIRLWIND_MS = 950;
  private static readonly KNOCKDOWN_DOWN_MS = 560;
  private static readonly KNOCKDOWN_GETUP_MS = 300;
  private static readonly KNOCKDOWN_WAKEUP_IFRAME_MS = 1200;
  private static readonly RECENT_HIT_WINDOW_MS = 2200;

  public readonly classDef: ClassDefinition;
  public readonly eclipse = new EclipseGauge();
  public readonly finishWindow = new FinishWindow();
  public attackItemCooldownMs = 0;
  public heroLevel = 1;
  public heroXp = 0;
  public cursedSwings = 0;
  public sunBuffTimerMs = 0;
  public wardTimerMs = 0;
  public dragonSlain = false;
  public readonly spellCooldownsMs: number[];
  public charms: CharmId[] = [];
  public ignisGear?: IgnisGear;
  public bonuses = charmBonuses([]);

  public equipCharms(ids: readonly CharmId[] = []): void {
    this.charms = [...new Set(ids)];
    this.bonuses = charmBonuses(this.charms);
  }

  public get specialCooldownMs(): number {
    return this.classDef.specialCooldownMs * this.bonuses.specialCooldown * levelBonuses(this.heroLevel).cooldownMult;
  }

  public grantSunBuff(durationMs: number): void {
    this.sunBuffTimerMs = Math.max(this.sunBuffTimerMs, durationMs);
  }

  public setHeroProgress(level = 1, xp = 0, cursedSwings = 0): void {
    this.heroLevel = Math.max(1, Math.floor(level));
    this.heroXp = Math.max(0, Math.floor(xp));
    this.cursedSwings = Math.max(0, Math.floor(cursedSwings));
  }

  public guarding = false;
  public guardStartTime = 0;

  public comboStep = 0; // 0 = not attacking, 1..maxCombo
  public attackTimer = 0;
  public attackTotalMs = 0;
  public attackHitFired = false;
  public secondAttackHitFired = false;
  public comboQueued = false;
  public comboResetTimer = 0;

  private dashDir: -1 | 0 | 1 = 0;
  public isDashAttack = false;
  public isJumpAttack = false;
  public isStunStrike = false;
  public isRisingLauncher = false;
  public isCrouchAttack = false;
  private pendingOtgAttack = false;
  public magicCastTimer = 0;

  // Class-specific unique combat states
  public holyEmpowerTimer = 0; // Paladin: +25% ATK & golden aura for 3.5s after guard/parry
  public paladinDiveArmed = false; // Paladin: diagonal dive slam -> landing shockwave
  public clericJumpSlamArmed = false; // Cleric: jump slam -> 360° landing holy ring
  public whirlwindTimer = 0; // Mercenary: 0.95s moveable 360° Flame Whirlwind
  private whirlwindTickTimer = 0;
  private whirlwindSpinTimer = 0;
  public airStepUsedThisAir = false; // Witch Hunter: Air Step (2nd mid-air jump)
  public lastTakenDamage = 0;

  // Passive / Buff visual aura under player & Knockdown dizzy-star overlay
  private passiveAuraGfx: Phaser.GameObjects.Graphics;
  private passiveAuraTime = 0;
  private knockdownFxGfx: Phaser.GameObjects.Graphics;
  private statusFxGfx: Phaser.GameObjects.Graphics;
  private sleepZzzTexts: Phaser.GameObjects.Text[] = [];

  // Sleep and poison only affect heroes. Burn is shared by all fighters.
  public sleepTimerMs = 0;
  public poisonTimerMs = 0;
  public webTimerMs = 0;
  // Ordinary webs also slow attacks. Carmilla's venom only impairs movement.
  public webAttackTimerMs = 0;
  private biteVenomPending = false;
  private capture?: {
    source: Fighter;
    kind: CaptureKind;
    remainingMs: number;
    untilBiteMs: number;
  };
  private poisonTickTimerMs = 0;
  private knockdownLaunchElapsed = 0;
  private knockdownDownTimer = 0;
  private knockdownGetupTimer = 0;
  private recentHitAccumDamage = 0;
  private recentHitCount = 0;
  private recentHitWindowTimer = 0;

  // Unlocked Command Skills & Equipped Primary Weapon
  public unlockedSkills = new Set<SkillId>();
  public equippedWeaponId: WeaponId = 'iron_default';
  public stunStrikeCooldownTimer = 0;
  public risingLauncherCooldownTimer = 0;

  // Mega Crash (Attack + Jump desperation attack) state
  public megaCrashTimer = 0;
  public megaCrashCooldownTimer = 0;

  // Command Sliding state
  public slideTimer = 0;
  public slideDir: 1 | -1 = 1;
  public slideCooldownTimer = 0;
  private slideHitSet = new Set<object>();
  private slideDustTimer = 0;
  private slidePastX?: number;

  // Backhop (Double-tap Jump) state
  public isBackhopping = false;
  public backhopTimer = 0;
  public backhopDir: 1 | -1 = -1;
  private backhopUsedThisAir = false;
  private backhopAfterimageTimer = 0;
  private lastJumpPressTime = -9999;

  // Evasion i-frames (separate from hurt invuln blinking)
  public evadeInvulnTimer = 0;

  // Store a fraction so levelling up, changing charms and moving between
  // scenes never reduce charge that the player has already earned.
  private specialCharge = 0;
  private static readonly SPECIAL_HIT_MS = 600;
  private static readonly SPECIAL_CHARGE_RATE = 2 / 3;
  private callbacks: PlayerCallbacks;

  constructor(
    scene: Phaser.Scene,
    classDef: ClassDefinition,
    x: number,
    groundY: number,
    callbacks: PlayerCallbacks
  ) {
    super(scene, `hero_${classDef.id}`, x, groundY, classDef.stats.hp, 1.05);
    this.classDef = classDef;
    this.spellCooldownsMs = classDef.id === 'mage' ? MAGE_SPELLS.map(() => 0) : [];
    this.gravity = classDef.stats.gravity;
    this.motionTrailTint = classDef.accentColor;
    this.useCustomKnockdownPhysics = true;
    this.callbacks = callbacks;
    this.passiveAuraGfx = scene.add.graphics().setDepth(groundY + 1);
    this.knockdownFxGfx = scene.add.graphics().setDepth(groundY + 24);
    this.statusFxGfx = scene.add.graphics().setDepth(groundY + 26);
    this.sleepZzzTexts = ['Z', 'z', 'z'].map((ch, idx) =>
      scene.add
        .text(x, groundY - 80, ch, {
          fontSize: idx === 0 ? '16px' : idx === 1 ? '13px' : '11px',
          fontStyle: 'bold',
          color: '#a8d4ff',
          stroke: '#10142e',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(3400)
        .setVisible(false)
    );
    this.playAnim('idle');
  }

  public arriveAtPassage(x: number, y: number, facing: 1 | -1): void {
    this.releaseCapture();
    this.x = x;
    this.groundY = y;
    this.facing = facing;
    this.vx = this.vy = this.dashDir = this.slideTimer = this.backhopTimer = 0;
    this.isBackhopping = false;
    if (this.alive) this.invulnTimer = Math.max(this.invulnTimer, 900);
    this.syncVisuals();
  }

  public revive(restoredHp: number): number {
    if (this.alive) return 0;
    this.releaseCapture();
    this.cleanseStatus();
    this.interruptActions();
    this.alive = true;
    const targetHp = Phaser.Math.Clamp(Math.round(restoredHp), 1, this.maxHp);
    this.hp = targetHp;
    this.trailHp = targetHp;
    this.z = 0;
    this.vx = this.vy = this.vz = 0;
    this.hurtTimer = 0;
    this.stunTimer = 0;
    this.knockdownTimer = 0;
    this.knockdownPhase = 'none';
    this.knockdownBounced = false;
    this.knockdownPhaseProgress = 0;
    this.invulnTimer = 2000;
    this.sprite.setAlpha(1).clearTint().setAngle(0);
    this.playAnim('idle', false);
    this.syncVisuals();
    return targetHp;
  }

  public isSliding(): boolean {
    return this.slideTimer > 0;
  }

  public isSleeping(): boolean {
    return this.sleepTimerMs > 0;
  }

  public isPoisoned(): boolean {
    return this.poisonTimerMs > 0;
  }

  private interruptActions(): void {
    this.attackTimer = this.whirlwindTimer = this.magicCastTimer = this.megaCrashTimer = 0;
    this.dashDir = this.comboStep = this.slideTimer = this.backhopTimer = 0;
    this.isBackhopping = this.paladinDiveArmed = this.clericJumpSlamArmed = false;
    this.isJumpAttack = this.isDashAttack = this.isStunStrike = this.isRisingLauncher = this.isCrouchAttack = false;
    this.crouching = this.pendingOtgAttack = this.guarding = this.comboQueued = false;
    this.finishWindow.reset();
    this.vx = this.vy = 0;
  }

  public petrify(damage: number): void {
    if (!this.alive || this.captureKind) return;
    this.takeStatusDamage(damage, 'petrify');
    if (!this.alive || this.awakened) return;
    this.biteVenomPending = false;
    this.stunTimer = 1800;
    this.interruptActions();
    this.vz = 0;
    this.playAnim('hurt', false);
  }

  public applySleep(durationMs = 10000): boolean {
    if (!this.alive || this.sleepTimerMs > 0 || this.capture) return false;
    this.sleepTimerMs = durationMs;
    this.dashDir = 0;
    this.guarding = false;
    this.slideTimer = 0;
    this.attackTimer = 0;
    this.whirlwindTimer = 0;
    this.vx = 0;
    this.vy = 0;
    this.callbacks.onStatusChanged?.(this, 'sleep');
    return true;
  }

  public wakeFromSleep(reason: 'timeout' | 'hit' | 'ally' | 'cleanse'): void {
    if (this.sleepTimerMs <= 0) return;
    this.sleepTimerMs = 0;
    this.sleepZzzTexts.forEach((t) => t.setVisible(false));
    if (this.poisonTimerMs <= 0 && this.hitFlashTimer <= 0) {
      this.sprite.clearTint();
    }
    if (this.alive && this.knockdownPhase === 'none') {
      this.playAnim('idle', false);
    }
    if (reason === 'cleanse') return;
    const key = reason === 'hit' ? 'wake_hit' : reason === 'ally' ? 'wake_ally' : 'wake_timeout';
    this.callbacks.onStatusChanged?.(this, key);
  }

  public applyPoison(durationMs = 5000, status: 'poison' | 'carmilla_venom' = 'poison'): void {
    if (!this.alive) return;
    const wasPoisoned = this.poisonTimerMs > 0;
    this.poisonTimerMs = Math.max(this.poisonTimerMs, durationMs);
    if (!wasPoisoned) this.poisonTickTimerMs = 800;
    if (!wasPoisoned || status === 'carmilla_venom') this.callbacks.onStatusChanged?.(this, status);
  }

  public applyCarmillaVenom(durationMs: number): void {
    if (!this.alive || durationMs <= 0) return;
    this.webTimerMs = Math.max(this.webTimerMs, durationMs);
    this.applyPoison(durationMs, 'carmilla_venom');
  }

  public get carmillaStunned(): boolean {
    return this.biteVenomPending && this.stunTimer > 0;
  }

  private advanceWebAndPoison(dtMs: number): void {
    if (dtMs <= 1e-6) return;
    this.webTimerMs = this.webTimerMs > dtMs + 1e-6 ? this.webTimerMs - dtMs : 0;
    if (!this.alive || !this.isPoisoned()) return;
    // A long frame can span several ticks, but never deal damage past expiry.
    this.poisonTickTimerMs -= Math.min(this.poisonTimerMs, dtMs);
    while (this.poisonTickTimerMs <= 1e-6 && this.isPoisoned()) {
      this.poisonTickTimerMs += 800;
      this.takeStatusDamage(6, 'poison');
    }
    this.poisonTimerMs = this.poisonTimerMs > dtMs + 1e-6 ? this.poisonTimerMs - dtMs : 0;
    if (!this.isPoisoned() && !this.isSleeping() && this.hitFlashTimer <= 0) this.sprite.clearTint();
  }

  public isLowProfile(): boolean {
    return this.slideTimer > 0 || this.crouching;
  }

  public get captureKind(): CaptureKind | undefined {
    return this.capture?.kind;
  }

  public get captureMs(): number {
    return this.capture?.remainingMs ?? 0;
  }

  public get ghoulBiting(): boolean {
    return this.capture?.kind === 'ghoul' && this.capture.untilBiteMs <= 100;
  }

  // The hurt pose leans back from the hero's foot anchor.
  public get biteShoulderX(): number {
    return this.x - this.facing * (this.isExternalSprite ? 17 : 0);
  }

  public get biteShoulderHeight(): number {
    return this.getDisplayHeight() * 0.76;
  }

  public isCapturedBy(source: Fighter): boolean {
    return this.capture?.source === source;
  }

  public tryCapture(source: Fighter, kind: CaptureKind): boolean {
    if (!source.alive || !this.alive || this.capture || this.isKnockedDown() || this.knockdownTimer > 0 ||
        this.invulnTimer > 0 || this.isEvadeInvuln() || this.z > 40) return false;
    this.capture = {
      source, kind,
      remainingMs: kind === 'carmilla' ? CARMILLA_SNARE.pullMs + CARMILLA_SNARE.biteMs : kind === 'mimic' ? 3000 : 1000,
      untilBiteMs: kind === 'mimic' ? 500 : 250,
    };
    this.wakeFromSleep('hit');
    this.interruptActions();
    this.vz = this.z = 0;
    if (kind === 'mimic') {
      this.x = source.x;
      this.groundY = source.groundY;
      this.sprite.setVisible(false);
      this.shadow.setVisible(false);
    }
    this.playAnim('hurt', false);
    return true;
  }

  public releaseCapture(source?: Fighter): void {
    if (!this.capture || (source && !this.isCapturedBy(source))) return;
    if (this.capture.kind === 'mimic') {
      this.sprite.setVisible(true);
      this.shadow.setVisible(true);
    }
    this.capture = undefined;
    this.statusFxGfx.clear();
    if (this.alive) {
      this.invulnTimer = Math.max(this.invulnTimer, 360);
      this.playAnim('idle', false);
    }
  }

  public takeSharedDamage(source: Fighter, amount: number): void {
    if (this.alive && this.captureKind === 'mimic' && this.isCapturedBy(source) && amount > 0) {
      this.takeStatusDamage(amount, 'shared');
    }
  }

  public takeCarmillaBite(source: Fighter, amount: number): number {
    if (!this.alive || !source.alive || this.captureKind !== 'carmilla' || !this.isCapturedBy(source) || amount <= 0) return 0;
    // A lethal tick can awaken the hero at one HP. Count only HP drained before that revival.
    const drained = Math.min(this.hp, amount);
    this.triggerHitFlash(90);
    this.takeStatusDamage(amount, 'carmilla');
    return drained;
  }

  public finishCarmillaBite(source: Fighter): void {
    if (this.captureKind !== 'carmilla' || !this.isCapturedBy(source)) return;
    this.releaseCapture(source);
    if (!this.alive || !source.alive) return;
    this.interruptActions();
    this.stunTimer = CARMILLA_SNARE.stunMs;
    this.biteVenomPending = true;
    this.playAnim('hurt', false);
  }

  private updateCapture(dtMs: number): void {
    const capture = this.capture;
    if (!capture) return;
    if (!this.alive || !capture.source.alive) {
      this.releaseCapture();
      return;
    }
    this.vx = this.vy = this.vz = 0;
    const elapsed = Math.min(dtMs, capture.remainingMs);
    capture.remainingMs -= elapsed;
    // Carmilla owns the pull, bite ticks and release. Here the clock only draws the meter.
    if (capture.kind === 'carmilla') return;
    capture.untilBiteMs -= elapsed;
    // A lethal tick may release the victim via awakening or defeat.
    while (this.capture === capture && capture.untilBiteMs <= 1e-6) {
      capture.untilBiteMs += capture.kind === 'mimic' ? 500 : 250;
      this.triggerHitFlash(90);
      this.takeStatusDamage(capture.kind === 'mimic' ? 4 : 3, capture.kind);
    }
    if (capture.remainingMs <= 1e-6) this.releaseCapture(capture.source);
  }

  public applyWeb(): void {
    if (!this.alive) return;
    this.webAttackTimerMs = 3000;
    this.webTimerMs = Math.max(this.webTimerMs, this.webAttackTimerMs);
  }

  public cleanseStatus(): boolean {
    if (this.captureKind === 'carmilla') this.releaseCapture();
    else if (!this.isBurning() && !this.isPoisoned() && !this.isSleeping() && this.stunTimer <= 0 && this.webTimerMs <= 0) return false;
    this.clearBurn();
    this.webTimerMs = this.webAttackTimerMs = 0;
    this.biteVenomPending = false;
    this.poisonTimerMs = 0;
    this.poisonTickTimerMs = 0;
    this.stunTimer = 0;
    this.wakeFromSleep('cleanse');
    this.statusFxGfx.clear();
    if (this.hitFlashTimer <= 0) this.sprite.clearTint();
    return true;
  }

  private takeStatusDamage(amount: number, status: StatusDamage): void {
    const prev = this.hp;
    this.hp = Math.max(0, prev - amount);
    this.recordDamageTrailHit(prev);
    if (this.hp <= 0) this.releaseCapture();
    if (this.hp <= 0 && !this.tryAwakening()) {
      this.alive = false;
      this.playAnim('down', false);
    }
    this.callbacks.onStatusDamage?.(this, Math.min(amount, prev), status);
  }

  public isEvadeInvuln(): boolean {
    return this.evadeInvulnTimer > 0;
  }

  public isWhirlwinding(): boolean {
    return this.whirlwindTimer > 0;
  }

  public isKnockedDown(): boolean {
    return this.knockdownPhase !== 'none';
  }

  public clearKnockdownState(): void {
    this.knockdownPhase = 'none';
    this.knockdownBounced = false;
    this.knockdownPhaseProgress = 0;
    this.knockdownLaunchElapsed = 0;
    this.knockdownDownTimer = 0;
    this.knockdownGetupTimer = 0;
    this.knockdownTimer = 0;
    this.hurtTimer = 0;
    this.recentHitAccumDamage = 0;
    this.recentHitCount = 0;
    this.recentHitWindowTimer = 0;
    this.knockdownFxGfx.clear();
  }

  public startKnockdown(dir: 1 | -1, knockbackX = 220, launchZ = 240): void {
    this.attackTimer = 0;
    this.whirlwindTimer = 0;
    this.comboStep = 0;
    this.finishWindow.reset();
    this.comboQueued = false;
    this.dashDir = 0;
    this.slideTimer = 0;
    this.isBackhopping = false;
    this.backhopTimer = 0;
    this.paladinDiveArmed = false;
    this.clericJumpSlamArmed = false;
    this.guarding = false;
    this.magicCastTimer = 0;

    this.knockdownPhase = 'launch';
    this.knockdownDir = dir;
    this.knockdownBounced = false;
    this.knockdownLaunchElapsed = 0;
    this.knockdownDownTimer = 0;
    this.knockdownGetupTimer = 0;
    this.knockdownPhaseProgress = 0;
    this.knockdownTimer = 1400;
    this.hurtTimer = 260;
    this.invulnTimer = 0;
    this.sprite.setAlpha(1);

    const kdForceX = Math.max(250, Math.min(400, knockbackX * 1.28));
    const kdLaunchZ = Math.max(275, Math.min(410, launchZ > 0 ? launchZ * 1.22 : 295));
    this.vx = dir * kdForceX;
    this.vy = 0;
    this.vz = kdLaunchZ;
    this.z = Math.max(this.z, 4);
    this.playAnim('hurt', false);
    this.setMotionAction('hurt', 320);
  }

  protected override onKnockdownTouchdown(): void {
    if (this.knockdownPhase !== 'launch') {
      this.vz = 0;
      return;
    }
    if (!this.knockdownBounced) {
      this.knockdownBounced = true;
      this.z = 1;
      this.vz = 170;
      this.vx *= 0.44;
      this.knockdownPhaseProgress = 1;
      this.spawnKnockdownDustRing(true);
      this.callbacks.onKnockdownBounce?.(this, true);
    } else {
      this.z = 0;
      this.vz = 0;
      this.vx *= 0.22;
      this.knockdownPhase = 'down';
      this.knockdownDownTimer = Player.KNOCKDOWN_DOWN_MS;
      this.knockdownPhaseProgress = 0;
      this.playAnim('down', false);
      this.spawnKnockdownDustRing(false);
      this.callbacks.onKnockdownBounce?.(this, false);
    }
  }

  /**
   * Mercenary Blood Rage: lost HP ratio (0..1) -> up to +30% ATK bonus.
   */
  public getBloodRageBonusRatio(): number {
    if (this.classDef.id !== 'mercenary') return 0;
    const lost = Phaser.Math.Clamp(1 - this.hp / Math.max(1, this.maxHp), 0, 1);
    return lost * 0.3;
  }

  /**
   * Mercenary Super Armor during 3rd-hit Earth Shatter finisher and Flame Whirlwind.
   */
  public hasSuperArmor(): boolean {
    if (this.classDef.id !== 'mercenary') return false;
    return this.whirlwindTimer > 0 || (this.attackTimer > 0 && this.comboStep >= this.classDef.maxCombo);
  }

  public isHolyEmpowered(): boolean {
    return this.classDef.id === 'paladin' && this.holyEmpowerTimer > 0;
  }

  public hasSkill(id: SkillId): boolean {
    return this.unlockedSkills.has(id);
  }

  public unlockSkill(id: SkillId): void {
    this.unlockedSkills.add(id);
  }

  public getUnlockedSkills(): SkillId[] {
    return Array.from(this.unlockedSkills);
  }

  public equipWeapon(id: WeaponId): void {
    this.equippedWeaponId = WEAPON_MAP[id] ? id : 'iron_default';
  }

  public getEquippedWeapon(): WeaponDefinition {
    return getWeapon(this.equippedWeaponId, this.classDef.id);
  }

  public lastStand: LastStand = 'ready';

  public get awakened(): boolean {
    return this.lastStand === 'active';
  }

  public get berserk(): boolean {
    return this.awakened && this.classDef.id === 'mercenary';
  }

  private get webMoveRate(): number {
    return this.webTimerMs > 0 ? 0.6 : 1;
  }

  private get moveSpeed(): number {
    const speed = this.classDef.stats.spd * this.webMoveRate;
    return this.awakened ? speed * awakenings[this.classDef.id].speed : speed;
  }

  private get parryWindowMs(): number {
    if (this.classDef.id !== 'paladin') return 175;
    return this.awakened ? 520 : 260;
  }

  private tryAwakening(): boolean {
    // No delayed venom or other ailments survive a lethal hit, with or without awakening.
    this.cleanseStatus();
    if (this.lastStand !== 'ready') {
      this.lastStand = 'spent';
      return false;
    }
    if (Math.random() >= AWAKENING_CHANCE) {
      this.lastStand = 'spent';
      this.callbacks.onFate?.(this, false);
      return false;
    }

    this.lastStand = 'active';
    this.hp = 1;
    this.clearKnockdownState();
    this.interruptActions();
    this.specialCharge = 1;
    this.spellCooldownsMs.fill(0);
    // Allow a reaction after the portrait, even inside a multi-hit attack.
    this.invulnTimer = 900;
    this.playAnim('idle', false);
    this.callbacks.onFate?.(this, true);
    return true;
  }

  public getEffectiveAtk(): number {
    const lvAtk = levelBonuses(this.heroLevel).atkBonus;
    const sunMult = this.sunBuffTimerMs > 0 ? SUN_BELL_ECLIPSE_BUFF_ATK_MULT : 1;
    const dragonMult = this.dragonSlain ? 1.15 : 1;
    const raw =
      (this.classDef.stats.atk + lvAtk + this.getEquippedWeapon().atkBonus) *
      this.eclipse.attackMultiplier *
      sunMult *
      dragonMult;
    const passive = this.isHolyEmpowered() ? 1.25 : 1 + this.getBloodRageBonusRatio();
    const attack = this.scaleAwakenedAttack(Math.round(raw * passive));
    return Math.round(attack * this.bonuses.attackMultiplier);
  }

  public scaleAwakenedAttack(baseDamage: number): number {
    return this.awakened ? Math.round(baseDamage * awakenings[this.classDef.id].attack) : baseDamage;
  }

  public getSpecialReadyRatio(): number {
    return this.specialCharge;
  }

  public restoreSpecialCharge(ratio = 0): void {
    this.specialCharge = Phaser.Math.Clamp(ratio, 0, 1);
  }

  public chargeSpecialOnHit(): void {
    this.chargeSpecial(Player.SPECIAL_HIT_MS);
  }

  private chargeSpecial(ms: number): void {
    if (!this.alive || this.specialCharge >= 1 || ms <= 0) return;
    const boost = this.awakened ? awakenings[this.classDef.id].specialRate : 1;
    const next = this.specialCharge + ms * Player.SPECIAL_CHARGE_RATE * boost / this.specialCooldownMs;
    this.specialCharge = next >= 1 - 1e-9 ? 1 : next;
  }

  public getMegaCrashHpCost(): number {
    return Math.max(1, Math.round(this.maxHp * Player.MEGA_CRASH_HP_RATIO));
  }

  public getMegaCrashDamage(undead: boolean): number {
    const fullHit = Math.round(this.getEffectiveAtk() * 2.4);
    return Math.round(Math.round(fullHit * (undead ? this.classDef.undeadBonus : 1)) / 4);
  }

  public heal(amount: number): number {
    if (!this.alive || this.awakened) return 0;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + Math.round(amount));
    return this.hp - before;
  }

  private tryEclipse(action: EclipseAction, moveX: number, minX: number, maxX: number): boolean {
    const fromX = this.x;
    const dir = moveX === 0 ? this.facing : moveX < 0 ? -1 : 1;
    const endX = Phaser.Math.Clamp(fromX + 184 * dir, minX, maxX);
    const distance = Math.abs(endX - fromX);
    const blocked = this.eclipse.spend(action, distance);
    if (blocked) {
      this.callbacks.onEclipse(this, action, fromX, blocked);
      return false;
    }

    this.comboStep = 0;
    this.finishWindow.reset();
    this.comboQueued = false;
    this.isDashAttack = this.isJumpAttack = false;
    this.attackTimer = this.dashDir = 0;
    this.vx = this.vy = 0;
    this.guarding = false;
    if (action === 'release') {
      this.startMagicPose(180);
    } else {
      this.facing = dir;
      this.x = endX;
      this.evadeInvulnTimer = 240;
      this.magicCastTimer = 110;
      this.playAnim('attack2', false);
      this.setMotionAction('attack_thrust', 160);
      // One swept hitbox for the entire path, independent of frame rate.
      this.callbacks.onMeleeHitbox({
        x: (fromX + endX) * 0.5, groundY: this.groundY, rangeX: distance * 0.5 + 16, rangeY: 33,
        damage: Math.round(this.getEffectiveAtk() * 1.35), knockbackX: 145, launchZ: 105,
        heavy: true, undeadBonus: this.classDef.undeadBonus + this.getEquippedWeapon().undeadBonusAdd,
        facing: dir, weaponId: this.equippedWeaponId, isEclipseStep: true,
      });
    }
    this.callbacks.onEclipse(this, action, fromX);
    return true;
  }

  public restoreSpellCooldowns(saved?: readonly number[]): void {
    for (let i = 0; i < this.spellCooldownsMs.length; i++) {
      const remaining = saved?.[i] ?? 0;
      this.spellCooldownsMs[i] = Number.isFinite(remaining)
        ? Phaser.Math.Clamp(remaining, 0, MAGE_SPELLS[i].cooldownMs)
        : 0;
    }
  }

  public get spellTimersForHud(): readonly number[] {
    return this.awakened ? this.spellCooldownsMs.map(ms => ms / 2) : this.spellCooldownsMs;
  }

  public rechargeSpells(ms: number): void {
    const advance = this.awakened ? ms * 2 : ms;
    for (let i = 0; i < this.spellCooldownsMs.length; i++) {
      this.spellCooldownsMs[i] = Math.max(0, this.spellCooldownsMs[i] - advance);
    }
  }

  public beginSpell(spell: MageSpell): boolean {
    if (this.classDef.id !== 'mage' || !this.alive || this.capture || this.stunTimer > 0 || this.isSleeping() || this.isKnockedDown() ||
      this.z > 2 || this.knockdownTimer > 0 || this.hurtTimer > 0 || this.magicCastTimer > 0 ||
      this.megaCrashTimer > 0 || this.spellCooldownsMs[spell.slot - 1] > 0) return false;
    // The selected slot is ready. Advance only timers that were running before this cast.
    if (this.ignisGear === 'dawn_orb') this.rechargeSpells(IGNIS_FORGE.mage.stats.rechargeMs);
    this.spellCooldownsMs[spell.slot - 1] = Math.round(
      spellCooldown(spell, this.getEquippedWeapon()) * levelBonuses(this.heroLevel).cooldownMult
    );
    // Ordinary spell casts leave the caster vulnerable. Only the ward grants protection.
    this.startMagicPose(spell.id === 'meteor' ? 470 : 270, 0);
    return true;
  }

  public startMagicPose(durationMs = 620, protectionMs = durationMs + 250): void {
    this.magicCastTimer = durationMs;
    this.invulnTimer = Math.max(this.invulnTimer, protectionMs);
    this.attackTimer = 0;
    this.whirlwindTimer = 0;
    this.dashDir = 0;
    this.slideTimer = 0;
    this.isBackhopping = false;
    this.backhopTimer = 0;
    this.guarding = false;
    this.vx = 0;
    this.vy = 0;
    this.playAnim('magic', false);
  }

  public startMercenaryWhirlwind(): void {
    this.whirlwindTimer = Player.MERCENARY_WHIRLWIND_MS;
    this.whirlwindTickTimer = 0; // immediate first spin hit!
    this.whirlwindSpinTimer = 0;
    this.attackTimer = 0;
    this.comboStep = 0;
    this.finishWindow.reset();
    this.comboQueued = false;
    this.dashDir = 0;
    this.guarding = false;
    this.playAnim('attack3', false);
    this.setMotionAction('attack_whirlwind', Player.MERCENARY_WHIRLWIND_MS);
  }

  public grantPaladinEmpower(): void {
    if (this.classDef.id === 'paladin') {
      this.holyEmpowerTimer = Player.PALADIN_EMPOWER_MS;
    }
  }

  public canGuard(sourceX: number, magic = false): boolean {
    return this.guarding && (!magic || this.classDef.id === 'mage') && (sourceX - this.x) * this.facing >= 0;
  }

  public takeDamage(
    rawDamage: number,
    sourceX: number,
    knockbackX = 140,
    launchZ = 0,
    magic = false,
    unblockable = false
  ): 'hit' | 'guarded' | 'parried' | 'evaded' | 'armor' | 'ignored' {
    if (!this.alive || this.capture || this.invulnTimer > 0 || this.knockdownPhase !== 'none') return 'ignored';
    if (this.evadeInvulnTimer > 0) return 'evaded';

    const now = this.scene.time.now;
    const dir: 1 | -1 = sourceX > this.x ? -1 : 1;

    if (!unblockable && this.canGuard(sourceX, magic)) {
      const guardElapsed = now - this.guardStartTime;
      // Just Guard / Parry window (260ms for Paladin, 175ms for others)
      const parryWindow = this.parryWindowMs;
      if (guardElapsed <= parryWindow) {
        soundEngine.playGuard(true);
        this.invulnTimer = 380;
        this.triggerHitFlash(100);
        if (this.classDef.id === 'paladin') {
          this.grantPaladinEmpower();
        }
        this.callbacks.onParryCounter(this, true);
        return 'parried';
      }

      // Normal Guard (prevents knockdown unless fatal chip)
      const reduced = Math.max(1, Math.round(rawDamage * (1 - this.classDef.stats.def)));
      this.lastTakenDamage = reduced;
      this.hp = Math.max(0, this.hp - reduced);
      soundEngine.playGuard(false);
      this.vx = dir * (this.classDef.id === 'paladin' ? 55 : 90);
      this.invulnTimer = 280;
      if (this.hp <= 0) {
        if (this.tryAwakening()) return 'guarded';
        this.alive = false;
        this.startKnockdown(dir, Math.max(180, knockbackX), Math.max(230, launchZ));
      } else if (this.classDef.id === 'paladin') {
        // Paladin Aegis Counter also triggers on normal guard!
        this.grantPaladinEmpower();
        this.callbacks.onParryCounter(this, false);
      }
      return 'guarded';
    }

    // Mercenary Super Armor: ignores hitstun/knockback/knockdown & reduces damage by 40% (unless fatal)
    if (this.hasSuperArmor()) {
      const armorDmg = Math.max(1, Math.round(rawDamage * 0.6));
      this.lastTakenDamage = armorDmg;
      this.hp = Math.max(0, this.hp - armorDmg);
      this.invulnTimer = 260;
      this.triggerHitFlash(90);
      soundEngine.playGuard(false);
      if (this.hp <= 0) {
        if (this.tryAwakening()) return 'armor';
        this.alive = false;
        this.startKnockdown(dir, Math.max(190, knockbackX), Math.max(240, launchZ));
      }
      return 'armor';
    }

    // Unblocked hit
    const finalDmg = Math.round(rawDamage);
    this.lastTakenDamage = finalDmg;
    this.hp = Math.max(0, this.hp - finalDmg);
    if (this.sleepTimerMs > 0) {
      this.wakeFromSleep('hit');
    }
    this.attackTimer = 0;
    this.whirlwindTimer = 0;
    this.comboStep = 0;
    this.finishWindow.reset();
    this.comboQueued = false;
    this.dashDir = 0;
    this.slideTimer = 0;
    this.isBackhopping = false;
    this.backhopTimer = 0;
    this.paladinDiveArmed = false;
    this.clericJumpSlamArmed = false;
    this.guarding = false;
    this.triggerHitFlash(110);

    // Track rapid consecutive hits for arcade knockdown accumulation
    if (this.recentHitWindowTimer <= 0) {
      this.recentHitAccumDamage = 0;
      this.recentHitCount = 0;
    }
    this.recentHitAccumDamage += finalDmg;
    this.recentHitCount += 1;
    this.recentHitWindowTimer = Player.RECENT_HIT_WINDOW_MS;

    const fatal = this.hp <= 0;
    if (fatal && this.tryAwakening()) return 'hit';
    const heavyDamage = finalDmg >= 18 || finalDmg >= Math.ceil(this.maxHp * 0.15);
    const heavyImpact = launchZ >= 120 || knockbackX >= 220;
    const rapidComboAccum =
      this.recentHitCount >= 3 || this.recentHitAccumDamage >= Math.ceil(this.maxHp * 0.24);
    const shouldKnockdown = fatal || heavyDamage || heavyImpact || rapidComboAccum;

    if (fatal) {
      this.alive = false;
    }

    if (shouldKnockdown) {
      this.recentHitAccumDamage = 0;
      this.recentHitCount = 0;
      this.recentHitWindowTimer = 0;
      this.startKnockdown(dir, knockbackX, launchZ);
      soundEngine.playHit(true);
    } else {
      this.invulnTimer = 580;
      this.applyKnockback(dir, knockbackX, 0, 240);
      soundEngine.playHit(false);
    }
    return 'hit';
  }

  public updatePlayer(
    dtSec: number,
    input: InputSnapshot,
    minX: number,
    maxX: number,
    controlsLocked: boolean
  ): void {
    const dtMs = dtSec * 1000;
    const wasAirborne = this.z > 0;
    const webbedMs = Math.min(dtMs, this.webAttackTimerMs);
    this.webAttackTimerMs -= webbedMs;
    const attackDeltaMs = dtMs - webbedMs * 0.3;
    this.passiveAuraTime += dtSec;
    // Only the portion of this frame inside Eclipse Release charges by time.
    if (this.eclipse.activeMs > 0) this.chargeSpecial(Math.min(dtMs, this.eclipse.activeMs));
    this.eclipse.tick(dtMs);
    this.attackItemCooldownMs = Math.max(0, this.attackItemCooldownMs - dtMs);
    if (this.sunBuffTimerMs > 0) this.sunBuffTimerMs = Math.max(0, this.sunBuffTimerMs - dtMs);
    if (this.wardTimerMs > 0) this.wardTimerMs = Math.max(0, this.wardTimerMs - dtMs);
    this.rechargeSpells(dtMs);
    this.finishWindow.tick(dtMs);

    if (this.holyEmpowerTimer > 0) {
      this.holyEmpowerTimer = Math.max(0, this.holyEmpowerTimer - dtMs);
    }
    if (this.stunStrikeCooldownTimer > 0) {
      this.stunStrikeCooldownTimer = Math.max(0, this.stunStrikeCooldownTimer - dtMs);
    }
    if (this.risingLauncherCooldownTimer > 0) {
      this.risingLauncherCooldownTimer = Math.max(0, this.risingLauncherCooldownTimer - dtMs);
    }
    if (this.megaCrashCooldownTimer > 0) {
      this.megaCrashCooldownTimer = Math.max(0, this.megaCrashCooldownTimer - dtMs);
    }
    if (this.slideCooldownTimer > 0) {
      this.slideCooldownTimer = Math.max(0, this.slideCooldownTimer - dtMs);
    }
    if (this.evadeInvulnTimer > 0) {
      this.evadeInvulnTimer = Math.max(0, this.evadeInvulnTimer - dtMs);
    }
    if (this.recentHitWindowTimer > 0) {
      this.recentHitWindowTimer = Math.max(0, this.recentHitWindowTimer - dtMs);
      if (this.recentHitWindowTimer <= 0) {
        this.recentHitAccumDamage = 0;
        this.recentHitCount = 0;
      }
    }
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dtMs;
      if (this.comboResetTimer <= 0 && this.attackTimer <= 0) {
        this.comboStep = 0;
        this.finishWindow.reset();
      }
    }

    // Reset air flags once safely landed on ground
    if (this.z === 0 && this.vz === 0 && !this.isBackhopping) {
      this.backhopUsedThisAir = false;
      this.airStepUsedThisAir = false;
    }

    const finalizePhysics = () => {
      const attacking = this.attackTimer > 0 || this.whirlwindTimer > 0 || this.magicCastTimer > 0;
      if (this.sprite.anims) this.sprite.anims.timeScale = attacking && this.webAttackTimerMs > 0 ? 0.7 : 1;
      if (attacking && this.motionActionTimer > 0) this.motionActionTimer += dtMs - attackDeltaMs;
      this.updateBasePhysics(dtSec, minX, maxX);
      // Keep the caster readable against the luminous invocation.
      if (this.magicCastTimer > 0 || this.megaCrashTimer > 0 || this.eclipse.activeMs > 0) {
        this.sprite.setAlpha(Math.max(0.84, this.sprite.alpha));
      }
      // Detect landing events for Paladin dive slam & Cleric 360° holy ring!
      if (wasAirborne && this.z === 0) {
        this.airStepUsedThisAir = false;
        this.backhopUsedThisAir = false;
        if (this.paladinDiveArmed) {
          this.paladinDiveArmed = false;
          this.vx = 0;
          this.callbacks.onPaladinDiveLand?.(this);
        }
        if (this.clericJumpSlamArmed) {
          this.clericJumpSlamArmed = false;
          this.callbacks.onClericJumpLand?.(this);
        }
      }
      this.renderPassiveAura();
      this.renderKnockdownFx();
      this.renderStatusEffects();
    };

    const fireDamage = this.advanceBurn(dtMs);
    if (fireDamage > 0) this.takeStatusDamage(fireDamage, 'burn');

    // Only the part of the frame after the bite stun expires counts toward its venom.
    const stunEnds = this.carmillaStunned && this.stunTimer <= dtMs + 1e-6;
    if (stunEnds) {
      const before = Math.min(this.stunTimer, dtMs);
      this.advanceWebAndPoison(before);
      if (this.carmillaStunned) {
        this.biteVenomPending = false;
        this.stunTimer = 0;
        this.applyCarmillaVenom(CARMILLA_SNARE.venomMs);
      }
      this.advanceWebAndPoison(dtMs - before);
    } else this.advanceWebAndPoison(dtMs);

    if (this.capture) {
      this.updateCapture(dtMs);
      finalizePhysics();
      return;
    }

    if ((this.stunTimer > 0 || stunEnds) && this.alive) {
      this.vx = this.vy = 0;
      finalizePhysics();
      if (this.stunTimer > 0) this.sprite.setTint(this.carmillaStunned ? 0xff95a3 : 0x998eae);
      else if (!this.isPoisoned()) this.sprite.clearTint();
      return;
    }

    // Active Sleep Lock (Beholder Eye-Beam: lasts 10s, wakes only on timeout, taking damage, or ally touch!)
    if (this.sleepTimerMs > 0 && this.alive) {
      this.sleepTimerMs = Math.max(0, this.sleepTimerMs - dtMs);
      this.guarding = false;
      this.slideTimer = 0;
      this.vx = 0;
      this.vy = 0;
      this.playAnim('down', true);
      if (this.sleepTimerMs <= 0) {
        this.wakeFromSleep('timeout');
      }
      finalizePhysics();
      return;
    }

    // Priority 0 (Highest): Mega Crash (Attack + Jump simultaneous desperation burst)
    if (
      input.megaCrashPressed &&
      !controlsLocked &&
      this.alive &&
      this.knockdownPhase === 'none' &&
      this.magicCastTimer <= 0 &&
      this.megaCrashTimer <= 0 &&
      this.megaCrashCooldownTimer <= 0
    ) {
      if (this.hp <= 1) {
        this.callbacks.onMegaCrashLowHp(this);
      } else {
        this.startMegaCrash(input.nowMs);
        finalizePhysics();
        return;
      }
    }

    // Magic casting lock
    if (this.magicCastTimer > 0) {
      this.magicCastTimer -= attackDeltaMs;
      this.vx = 0;
      this.vy = 0;
      finalizePhysics();
      return;
    }

    // Active Mega Crash burst pose lock
    if (this.megaCrashTimer > 0) {
      this.megaCrashTimer = Math.max(0, this.megaCrashTimer - dtMs);
      this.vx = 0;
      this.vy = 0;
      finalizePhysics();
      return;
    }

    // Active Knockdown State Machine (Launch -> Ground Bounce -> Prone Down -> Get-up + 1.2s Wakeup i-frames)
    if (this.knockdownPhase !== 'none') {
      this.guarding = false;
      this.crouching = false;
      this.slideTimer = 0;
      this.whirlwindTimer = 0;
      this.isBackhopping = false;
      this.backhopTimer = 0;
      this.paladinDiveArmed = false;
      this.clericJumpSlamArmed = false;

      // Arcade Ukemi (낙법): press Jump during launch or early touchdown to flip safely upright with brief i-frames!
      const ukemiWindow =
        !controlsLocked &&
        this.alive &&
        input.jumpPressed &&
        (this.knockdownPhase === 'launch' ||
          (this.knockdownPhase === 'down' && this.knockdownDownTimer >= Player.KNOCKDOWN_DOWN_MS - 180));
      if (ukemiWindow) {
        const rollDir: 1 | -1 = input.moveX !== 0 ? (input.moveX > 0 ? 1 : -1) : (-this.knockdownDir as 1 | -1);
        this.clearKnockdownState();
        this.facing = rollDir;
        this.invulnTimer = 650;
        this.evadeInvulnTimer = 650;
        this.z = Math.max(this.z, 8);
        this.vz = 175;
        this.vx = rollDir * Math.max(260, this.moveSpeed * 1.55);
        this.vy = 0;
        this.playAnim('backhop', false);
        this.setMotionAction('backhop', 260);
        soundEngine.playBackhop();
        this.callbacks.onUkemi?.(this);
        finalizePhysics();
        return;
      }

      if (this.knockdownPhase === 'launch') {
        this.knockdownLaunchElapsed += dtSec;
        this.knockdownPhaseProgress = this.knockdownBounced
          ? 1
          : Phaser.Math.Clamp(this.knockdownLaunchElapsed / 0.26, 0, 1);
        this.knockdownTimer = Math.max(this.knockdownTimer, 300);
      } else if (this.knockdownPhase === 'down') {
        this.knockdownTimer = Math.max(this.knockdownTimer, 220);
        this.playAnim('down', true);
        if (this.alive) {
          this.knockdownDownTimer = Math.max(0, this.knockdownDownTimer - dtMs);
          this.knockdownPhaseProgress = Phaser.Math.Clamp(
            1 - this.knockdownDownTimer / Player.KNOCKDOWN_DOWN_MS,
            0,
            1
          );
          if (this.knockdownDownTimer <= 0) {
            this.knockdownPhase = 'getup';
            this.knockdownGetupTimer = Player.KNOCKDOWN_GETUP_MS;
            this.knockdownPhaseProgress = 0;
            this.playAnim('hurt', true);
          }
        } else {
          // Dead / Down state: remain visibly knocked flat on the ground
          this.knockdownPhaseProgress = 1;
        }
      } else if (this.knockdownPhase === 'getup') {
        this.knockdownGetupTimer = Math.max(0, this.knockdownGetupTimer - dtMs);
        this.knockdownPhaseProgress = Phaser.Math.Clamp(
          1 - this.knockdownGetupTimer / Player.KNOCKDOWN_GETUP_MS,
          0,
          1
        );
        this.knockdownTimer = Math.max(this.knockdownGetupTimer, 10);
        if (this.knockdownGetupTimer <= 0) {
          this.knockdownPhase = 'none';
          this.knockdownBounced = false;
          this.knockdownPhaseProgress = 0;
          this.knockdownTimer = 0;
          this.hurtTimer = 0;
          this.invulnTimer = Player.KNOCKDOWN_WAKEUP_IFRAME_MS;
          this.landingSquashTimer = 115;
          this.spawnFootDustPuff(false);
          this.playAnim('idle', false);
        }
      }

      finalizePhysics();
      return;
    }

    // Hurt / Knockdown lock
    if (this.hurtTimer > 0 || this.knockdownTimer > 0) {
      this.dashDir = 0;
      this.guarding = false;
      this.crouching = false;
      this.slideTimer = 0;
      this.whirlwindTimer = 0;
      this.isBackhopping = false;
      this.backhopTimer = 0;
      this.paladinDiveArmed = false;
      this.clericJumpSlamArmed = false;
      finalizePhysics();
      return;
    }

    if (controlsLocked || !this.alive) {
      this.dashDir = 0;
      this.vx = 0;
      this.vy = 0;
      this.guarding = false;
      this.crouching = false;
      this.slideTimer = 0;
      this.whirlwindTimer = 0;
      this.isBackhopping = false;
      this.backhopTimer = 0;
      if (!this.alive) {
        // Ensure downed/dead player always stays collapsed flat on the ground
        this.knockdownPhase = 'down';
        this.knockdownPhaseProgress = 1;
        this.playAnim('down', true);
      } else {
        this.playAnim('idle');
      }
      finalizePhysics();
      return;
    }

    // Active Mercenary Flame Whirlwind (0.95s moveable 360° spinning multi-hit with Super Armor!)
    if (this.whirlwindTimer > 0) {
      this.whirlwindTimer = Math.max(0, this.whirlwindTimer - dtMs);
      const spinSpd = this.classDef.stats.spd * 1.08 * this.webMoveRate;
      this.vx = input.moveX * spinSpd;
      this.vy = input.moveY * spinSpd * 0.72;

      // Rapid visual spin flipping facing every 85ms
      this.whirlwindSpinTimer -= attackDeltaMs;
      if (this.whirlwindSpinTimer <= 0) {
        this.whirlwindSpinTimer = 85;
        this.facing = this.facing === 1 ? -1 : 1;
        this.playAnim(this.facing > 0 ? 'attack3' : 'attack1', false);
        this.setMotionAction('attack_whirlwind', Math.max(120, this.whirlwindTimer));
        soundEngine.playSwing(0.75);
      }

      // Multi-hit whirlwind damage ticks every 155ms (~6 hits over 950ms)
      this.whirlwindTickTimer -= attackDeltaMs;
      if (this.whirlwindTickTimer <= 0) {
        this.whirlwindTickTimer = 155;
        this.callbacks.onMercenaryWhirlwindTick?.(this);
      }

      finalizePhysics();
      return;
    }

    // Active Command Slide state
    if (this.slideTimer > 0) {
      this.slideTimer -= dtMs;
      const progress = Phaser.Math.Clamp(1 - Math.max(0, this.slideTimer) / Player.SLIDE_DURATION_MS, 0, 1);
      const initialSpeed = this.classDef.stats.spd * 2.75 * this.webMoveRate;
      const decay = Math.pow(1 - progress, 1.35);
      this.vx = this.slideDir * initialSpeed * (0.1 + 0.9 * decay);
      if (this.slidePastX !== undefined && dtSec > 0) {
        // Reach the far side at any frame rate, respecting the arena walls.
        const end = Phaser.Math.Clamp(this.slidePastX + this.slideDir * 52, minX, maxX);
        const fraction = Math.max(0, this.slideTimer) / (Math.max(0, this.slideTimer) + dtMs);
        this.vx = (end - this.x) * (1 - fraction ** 2) / dtSec;
      }
      this.vy = 0;
      this.facing = this.slideDir;
      this.playAnim('slide');

      this.slideDustTimer -= dtMs;
      if (this.slideDustTimer <= 0 && progress < 0.85) {
        this.slideDustTimer = 46;
        this.callbacks.onSlideDust(this.x - this.slideDir * 14, this.groundY, this.slideDir);
      }

      // Slide is a pure evasive low-profile dash (no attack damage!)

      if (this.slideTimer <= 0) {
        this.slideTimer = 0;
        this.slideCooldownTimer = Player.SLIDE_COOLDOWN_MS;
        if (this.slidePastX !== undefined && (this.x - this.slidePastX) * this.slideDir > 0) {
          this.facing = this.slideDir === 1 ? -1 : 1;
        }
        this.slidePastX = undefined;
        this.vx = 0;
      }

      finalizePhysics();
      return;
    }

    // Active Backhop state
    if (this.isBackhopping) {
      this.backhopTimer -= dtMs;
      const progress = Phaser.Math.Clamp(1 - Math.max(0, this.backhopTimer) / Player.BACKHOP_DURATION_MS, 0, 1);
      const backSpeed = Math.max(295, this.classDef.stats.spd * 1.68) * this.webMoveRate;
      this.vx = this.backhopDir * backSpeed * (1 - 0.35 * progress);
      this.vy = input.moveY * this.classDef.stats.spd * 0.22 * this.webMoveRate;
      this.playAnim('backhop');

      this.backhopAfterimageTimer -= dtMs;
      if (this.backhopAfterimageTimer <= 0) {
        this.backhopAfterimageTimer = 52;
        this.callbacks.onBackhopAfterimage(
          this.x,
          this.groundY - this.z,
          this.getFlipX(),
          this.textureKey,
          this.getCurrentFrameIndex(),
          this.classDef.accentColor
        );
      }

      finalizePhysics();

      if ((this.z === 0 && this.vz === 0) || this.backhopTimer <= 0) {
        this.isBackhopping = false;
        this.backhopTimer = 0;
        if (this.z === 0) {
          this.vx = 0;
          this.backhopUsedThisAir = false;
        }
      }
      return;
    }

    // A rejected step leaves normal input intact.
    if ((input.eclipseAction === 'step' || input.eclipseAction === 'release') &&
        this.z === 0 && this.vz === 0 && !(this.attackTimer > 0 && (this.isStunStrike || this.isRisingLauncher)) &&
        this.tryEclipse(input.eclipseAction, input.moveX, minX, maxX)) {
      finalizePhysics();
      return;
    }

    // Priority 1A: Rising Launcher (↓ → ↑ + Attack) when unlocked!
    if (
      input.risingLauncherPressed &&
      this.hasSkill('rising_launcher') &&
      this.risingLauncherCooldownTimer <= 0 &&
      this.z <= 12
    ) {
      this.startRisingLauncher();
      finalizePhysics();
      return;
    }

    // Priority 1B: Stun Heavy Strike (Forward + Attack Hold >= 0.16s OR →→/←← + Attack) when unlocked!
    if (
      input.stunStrikeDir !== 0 &&
      this.hasSkill('stun_strike') &&
      this.stunStrikeCooldownTimer <= 0 &&
      this.z === 0 &&
      !this.isStunStrike &&
      !this.isRisingLauncher
    ) {
      this.startStunStrike(input.stunStrikeDir);
      finalizePhysics();
      return;
    }

    // Priority 1C: Class Special Skill Trigger (Command ↓↘→ / ↓→ + Attack OR U shortcut)
    const specialTriggered = input.specialPressed || input.specialCommandDir !== 0;
    if (specialTriggered && this.specialCharge >= 1 && this.z <= 12) {
      if (input.specialCommandDir !== 0) {
        this.facing = input.specialCommandDir;
      }
      this.specialCharge = 0;
      this.attackTimer = 0;
      this.comboStep = 0;
      this.finishWindow.reset();
      this.comboQueued = false;
      this.isStunStrike = false;
      this.isRisingLauncher = false;
      this.dashDir = 0;
      this.guarding = false;
      if (this.classDef.id === 'mercenary') {
        // Mercenary Flame Whirlwind is moveable — do NOT lock in magicCastTimer!
        this.startMercenaryWhirlwind();
        this.callbacks.onClassSpecial(this);
      } else {
        this.startMagicPose(360);
        if (this.classDef.id === 'paladin') {
          this.setMotionAction('special_paladin', 360);
        } else if (this.classDef.id === 'cleric') {
          this.setMotionAction('special_cleric', 360);
        } else {
          this.setMotionAction('special_hunter', 360);
        }
        this.callbacks.onClassSpecial(this);
      }
      finalizePhysics();
      return;
    }

    // A confirmed second hit can cancel recovery. Preserve the ordinary
    // queue, slide and double-tap jump rules on a miss or block.
    const targetX = this.finishWindow.branchTargetX;
    if (targetX !== undefined && this.comboStep === 2 && this.z === 0 && !this.comboQueued) {
      const slide = input.slideShortcutPressed || input.slideTriggerDir !== 0;
      const retreat = input.jumpPressed && !slide && !(this.awakened && this.classDef.id === 'mage');
      if ((slide && this.slideCooldownTimer <= 0) || retreat) {
        this.attackTimer = this.comboResetTimer = this.comboStep = 0;
        this.pendingOtgAttack = false;
        this.finishWindow.reset();
        if (slide) this.startSlide(this.facing, targetX);
        else this.startBackhop();
        finalizePhysics();
        return;
      }
    }

    // Active Attack state
    if (this.attackTimer > 0) {
      this.attackTimer -= attackDeltaMs;
      if (
        input.attackPressed &&
        !this.isJumpAttack &&
        !this.isDashAttack &&
        !this.isStunStrike &&
        !this.isRisingLauncher &&
        !this.isCrouchAttack &&
        this.comboStep < this.classDef.maxCombo
      ) {
        if (!this.comboQueued && this.comboStep === this.classDef.maxCombo - 1) this.finishWindow.press();
        else if (this.comboStep === 2 && !this.comboQueued) this.finishWindow.reset();
        this.comboQueued = true;
      }

      // Fire primary hitbox roughly 38% through swing
      if (!this.attackHitFired && this.attackTimer <= this.attackTotalMs * 0.62) {
        this.attackHitFired = true;
        this.emitCurrentAttackHitbox();
      }

      // Mercenary Dash Attack: piercing 2-hit Bleed Cleave!
      if (
        this.isDashAttack &&
        this.classDef.id === 'mercenary' &&
        !this.secondAttackHitFired &&
        this.attackTimer <= this.attackTotalMs * 0.28
      ) {
        this.secondAttackHitFired = true;
        this.emitMercenaryDashSecondHit();
      }

      // Witch Hunter Air Jump Attack: 2nd angled downward Silver Bolt while hovering!
      if (
        this.isJumpAttack &&
        this.classDef.id === 'witchhunter' &&
        !this.secondAttackHitFired &&
        this.attackTimer <= this.attackTotalMs * 0.34
      ) {
        this.secondAttackHitFired = true;
        const baseAtk = this.getEffectiveAtk();
        this.callbacks.onFireSilverBolt(
          this.x + this.facing * 24,
          this.groundY + 6,
          Math.max(18, this.z + 20),
          this.facing,
          Math.round(baseAtk * 0.88),
          28,
          -275
        );
        soundEngine.playSwing(1.65);
      }

      // Movement physics during active attack
      if (this.paladinDiveArmed && this.z > 0) {
        // Paladin plunges diagonally downward fast
        this.vx = this.facing * this.classDef.stats.spd * 1.45 * this.webMoveRate;
      } else if (this.isDashAttack || this.isStunStrike) {
        this.vx *= Math.pow(this.classDef.id === 'mercenary' && this.isDashAttack ? 0.32 : 0.14, dtSec);
      } else if (this.isRisingLauncher) {
        this.vx *= Math.pow(0.18, dtSec);
      } else if (this.z === 0) {
        this.vx = 0;
        this.vy = 0;
      }

      if (this.attackTimer <= 0) {
        this.isDashAttack = false;
        this.isJumpAttack = false;
        this.isStunStrike = false;
        this.isRisingLauncher = false;
        this.isCrouchAttack = false;
        this.crouching = false;
        this.pendingOtgAttack = false;
        if (this.comboQueued && this.z === 0) {
          this.comboQueued = false;
          this.startComboAttack(this.comboStep + 1);
        } else {
          this.comboResetTimer = 360;
        }
      }

      finalizePhysics();
      return;
    }

    // Priority 2: Sliding (Command ↓↘→ / ↓→ + Jump OR Dedicated Shortcut I / F / LT / RT on ground)
    const requestedSlideDir: -1 | 0 | 1 =
      input.slideTriggerDir !== 0
        ? input.slideTriggerDir
        : input.slideShortcutPressed
          ? input.moveX !== 0
            ? input.moveX > 0
              ? 1
              : -1
            : this.facing
          : 0;
    if (requestedSlideDir !== 0 && this.z === 0 && this.slideCooldownTimer <= 0) {
      this.startSlide(requestedSlideDir);
      finalizePhysics();
      return;
    }

    const noJump = this.awakened && this.classDef.id === 'mage';
    // Priority 3A: Double-tap Jump -> Backhop (within 225ms of initial jump, once per jump)
    if (
      !noJump && input.jumpPressed &&
      !this.backhopUsedThisAir &&
      input.nowMs - this.lastJumpPressTime <= Player.BACKHOP_DOUBLE_TAP_MS &&
      (this.z > 0 || this.vz > 0)
    ) {
      this.startBackhop();
      finalizePhysics();
      return;
    }

    // Priority 3B: Witch Hunter unique Air Step (Mid-air 2nd Jump when outside backhop window!)
    if (
      this.classDef.id === 'witchhunter' &&
      input.jumpPressed &&
      this.z > 4 &&
      !this.airStepUsedThisAir &&
      input.nowMs - this.lastJumpPressTime > Player.BACKHOP_DOUBLE_TAP_MS
    ) {
      this.startWitchHunterAirStep(input);
      finalizePhysics();
      return;
    }

    // Guarding & Crouching (Guard + Down on ground enters Crouch low-profile + enables Crouch Sweep/OTG!)
    const noGuard = this.awakened && this.classDef.id === 'witchhunter';
    if (!noGuard && (input.guardHeld || input.guardPressed) && this.z === 0) {
      this.dashDir = 0;
      if (!this.guarding) {
        this.guarding = true;
        this.guardStartTime = this.scene.time.now;
      }
      this.crouching = input.moveY > 0;
      this.vx = 0;
      this.vy = 0;
      if (input.moveX !== 0) this.facing = input.moveX > 0 ? 1 : -1;
      if (this.crouching && input.attackPressed) {
        this.startCrouchAttack();
        finalizePhysics();
        return;
      }
      this.playAnim('guard');
      finalizePhysics();
      return;
    } else {
      this.guarding = false;
      this.crouching = false;
    }

    // Only the starting press is buffered. The latest horizontal input keeps
    // the run alive, even between guest packets, and wins over a stale press.
    if (this.dashDir !== input.moveX || this.z > 0) this.dashDir = 0;
    const noDash = this.awakened && this.classDef.id === 'cleric';
    if (!noDash && this.dashDir === 0 && input.dashTriggerDir !== 0 && input.dashTriggerDir === input.moveX && this.z === 0) {
      this.dashDir = input.dashTriggerDir;
      this.facing = input.dashTriggerDir;
      this.playAnim('run', false);
      this.spawnFootDustPuff(true);
      this.spawnMotionAfterimage(this.classDef.accentColor, 0.52, 200);
      soundEngine.playDash();
    }

    // Normal Jump trigger (uses per-class jumpVelocity & gravity)
    if (!noJump && input.jumpPressed && this.z === 0) {
      this.vz = this.classDef.stats.jumpVelocity;
      this.dashDir = 0;
      this.lastJumpPressTime = input.nowMs;
      this.backhopUsedThisAir = false;
      this.airStepUsedThisAir = false;
      soundEngine.playJump();
      this.playAnim('jump');
    }

    // Attack trigger
    if (input.attackPressed) {
      this.pendingOtgAttack = input.moveY > 0 || this.z > 8;
      if (this.z > 8) {
        this.startJumpAttack();
      } else if (this.dashDir !== 0) {
        this.startDashAttack();
      } else {
        const nextStep = this.comboResetTimer > 0 && this.comboStep < this.classDef.maxCombo ? this.comboStep + 1 : 1;
        if (nextStep === this.classDef.maxCombo) this.finishWindow.press();
        this.startComboAttack(nextStep);
      }
      finalizePhysics();
      return;
    }

    // Movement (Dash or Walk)
    if (this.dashDir !== 0) {
      const dashSpd = this.moveSpeed * 2.15;
      this.vx = this.dashDir * dashSpd;
      this.vy = input.moveY * this.moveSpeed * 0.45;
      this.playAnim('run');
      this.motionAction = 'dash';
    } else {
      const spd = this.moveSpeed;
      this.vx = input.moveX * spd;
      this.vy = input.moveY * spd * 0.68;
      if (input.moveX !== 0) {
        this.facing = input.moveX > 0 ? 1 : -1;
      }
      if (this.z > 0) {
        this.playAnim('jump');
        this.motionAction = 'jump';
      } else if (Math.abs(this.vx) > 2 || Math.abs(this.vy) > 2) {
        this.playAnim('walk');
        this.motionAction = 'walk';
      } else {
        this.playAnim('idle');
        this.motionAction = 'idle';
      }
    }

    finalizePhysics();
  }

  private renderPassiveAura(): void {
    if (!this.passiveAuraGfx.active) return;
    this.passiveAuraGfx.clear();
    if (!this.alive || this.capture) return;

    this.passiveAuraGfx.setDepth(this.groundY + 1);
    const pulse = 0.65 + 0.35 * Math.sin(this.passiveAuraTime * 10);

    // Defensive Shield / Holy Guard Barrier Aura right in front of the player when guarding
    if (this.guarding) {
      const guardElapsed = this.scene.time.now - this.guardStartTime;
      const parryWindow = this.parryWindowMs;
      const isParryHot = guardElapsed <= parryWindow;
      const shieldColor = isParryHot
        ? 0xfff08a
        : this.classDef.id === 'paladin'
          ? 0xf4c85d
          : this.classDef.id === 'cleric'
            ? 0xd6a6ff
            : this.classDef.id === 'witchhunter'
              ? 0x6ce8ff
              : 0xff8a65;
      const cx = this.x + this.facing * 24;
      const cy = this.groundY - this.z - 40;
      this.passiveAuraGfx.setDepth(this.groundY + 16);

      // Soft translucent energy barrier disc + faceted shield ripples
      this.passiveAuraGfx.fillStyle(shieldColor, isParryHot ? 0.32 : 0.18 * pulse);
      this.passiveAuraGfx.fillEllipse(cx, cy, 26, 64);

      // Curved front shield arc (outer glow + crisp white core + guard crest)
      const startA = this.facing > 0 ? -Math.PI * 0.44 : Math.PI * 0.56;
      const endA = this.facing > 0 ? Math.PI * 0.44 : Math.PI * 1.44;
      this.passiveAuraGfx.lineStyle(isParryHot ? 9 : 6, shieldColor, isParryHot ? 0.4 : 0.28);
      this.passiveAuraGfx.beginPath();
      this.passiveAuraGfx.arc(this.x + this.facing * 4, cy, 36, startA, endA, false);
      this.passiveAuraGfx.strokePath();

      this.passiveAuraGfx.lineStyle(isParryHot ? 5.5 : 3.8, shieldColor, isParryHot ? 0.96 : 0.82);
      this.passiveAuraGfx.beginPath();
      this.passiveAuraGfx.arc(this.x + this.facing * 4, cy, 34, startA, endA, false);
      this.passiveAuraGfx.strokePath();

      this.passiveAuraGfx.lineStyle(2, 0xffffff, isParryHot ? 0.98 : 0.78);
      this.passiveAuraGfx.beginPath();
      this.passiveAuraGfx.arc(this.x + this.facing * 5, cy, 31, startA + 0.08, endA - 0.08, false);
      this.passiveAuraGfx.strokePath();

      // Guard crest diamond gleam on front center
      const crestX = this.x + this.facing * 35;
      const crestS = isParryHot ? 8 : 5.5;
      this.passiveAuraGfx.fillStyle(0xffffff, isParryHot ? 0.96 : 0.72 * pulse);
      this.passiveAuraGfx.fillTriangle(crestX, cy - crestS, crestX + crestS * 0.55, cy, crestX, cy + crestS);
      this.passiveAuraGfx.fillTriangle(crestX, cy - crestS, crestX - crestS * 0.55, cy, crestX, cy + crestS);

      // Ground brace ring
      this.passiveAuraGfx.lineStyle(1.8, shieldColor, 0.55);
      this.passiveAuraGfx.strokeEllipse(this.x, this.groundY, 56, 18);
    }

    // Paladin Holy Empower Aura (+25% ATK golden aura for 3.5s)
    if (this.classDef.id === 'paladin' && this.holyEmpowerTimer > 0) {
      const fade = Math.min(1, this.holyEmpowerTimer / 450);
      this.passiveAuraGfx.fillStyle(0xffd952, 0.24 * pulse * fade);
      this.passiveAuraGfx.fillEllipse(this.x, this.groundY, 82, 30);
      this.passiveAuraGfx.lineStyle(2.5, 0xfff2a6, 0.9 * fade);
      this.passiveAuraGfx.strokeEllipse(this.x, this.groundY, 76 + pulse * 8, 28);
      // Rising golden holy cross-sparkles
      for (let i = 0; i < 5; i++) {
        const a = this.passiveAuraTime * 4.5 + (i * Math.PI * 2) / 5;
        const sx = this.x + Math.cos(a) * 30;
        const sy = this.groundY - this.z - 10 - ((this.passiveAuraTime * 58 + i * 14) % 48);
        this.passiveAuraGfx.lineStyle(1.6, 0xfff4b0, 0.88 * fade);
        this.passiveAuraGfx.lineBetween(sx - 3.5, sy, sx + 3.5, sy);
        this.passiveAuraGfx.lineBetween(sx, sy - 4.5, sx, sy + 4.5);
      }
    }

    // Mercenary Blood Rage Aura + Super Armor Crimson Flame Ring
    if (this.classDef.id === 'mercenary') {
      const rage = this.getBloodRageBonusRatio() / 0.3; // 0..1
      const superArmor = this.hasSuperArmor();
      if (superArmor || rage > 0.08) {
        const alpha = superArmor ? 0.45 : Math.min(0.35, 0.1 + rage * 0.28);
        this.passiveAuraGfx.fillStyle(0xe62929, alpha * pulse);
        this.passiveAuraGfx.fillEllipse(this.x, this.groundY, superArmor ? 96 : 74 + rage * 18, superArmor ? 36 : 26);
        this.passiveAuraGfx.lineStyle(superArmor ? 3 : 2, superArmor ? 0xffae42 : 0xff3b30, (superArmor ? 0.95 : 0.65) * pulse);
        this.passiveAuraGfx.strokeEllipse(this.x, this.groundY, superArmor ? 94 : 72 + rage * 18, superArmor ? 34 : 24);
        // Rising blood-flame wisps
        const wisps = superArmor ? 6 : 4;
        for (let i = 0; i < wisps; i++) {
          const u = ((this.passiveAuraTime * 1.8 + i * 0.27) % 1);
          const a = this.passiveAuraTime * 3.4 + (i * Math.PI * 2) / wisps;
          const fx = this.x + Math.cos(a) * (24 + rage * 10);
          const fy = this.groundY - this.z - 8 - u * 46;
          const wf = (1 - u) * (superArmor ? 0.95 : 0.45 + rage * 0.45);
          this.passiveAuraGfx.fillStyle(superArmor ? 0xffa838 : 0xff2e3b, wf);
          this.passiveAuraGfx.fillTriangle(fx - 3.5 * (1 - u), fy + 6, fx + 3.5 * (1 - u), fy + 6, fx, fy - 7);
        }
      }
    }

    // Mage Arcane Ward Barrier Dome (persists cleanly for full 1.5s duration!)
    if (this.wardTimerMs > 0) {
      this.passiveAuraGfx.setDepth(this.groundY + 17);
      drawWardDome(
        this.passiveAuraGfx,
        this.x,
        this.groundY,
        this.z,
        this.passiveAuraTime,
        Math.min(1, this.wardTimerMs / 320)
      );
    }
  }

  private startWitchHunterAirStep(input: InputSnapshot): void {
    this.airStepUsedThisAir = true;
    this.vz = Math.round(this.classDef.stats.jumpVelocity * 0.88);
    if (input.moveX !== 0) {
      this.facing = input.moveX > 0 ? 1 : -1;
      this.vx = this.facing * this.classDef.stats.spd * 1.2 * this.webMoveRate;
    }
    this.evadeInvulnTimer = Math.max(this.evadeInvulnTimer, 130);
    this.playAnim('jump', false);
    soundEngine.playBackhop();
    this.callbacks.onBackhopAfterimage(
      this.x,
      this.groundY - this.z,
      this.getFlipX(),
      this.textureKey,
      this.getCurrentFrameIndex(),
      0x8ce8ff
    );
    this.callbacks.onWitchHunterAirStep?.(this);
  }

  private startMegaCrash(nowMs: number): void {
    const rawCost = this.getMegaCrashHpCost();
    const actualCost = Math.min(rawCost, Math.max(0, this.hp - 1));
    this.hp = Math.max(1, this.hp - actualCost);

    if (this.z <= 28 && nowMs - this.lastJumpPressTime <= 90) {
      this.z = 0;
      this.vz = 0;
    } else if (this.z > 0) {
      this.vz = Math.max(this.vz * 0.2, 45);
    }

    this.hurtTimer = 0;
    this.knockdownTimer = 0;
    this.attackTimer = 0;
    this.whirlwindTimer = 0;
    this.attackHitFired = true;
    this.comboStep = 0;
    this.finishWindow.reset();
    this.comboQueued = false;
    this.isDashAttack = false;
    this.isJumpAttack = false;
    this.paladinDiveArmed = false;
    this.clericJumpSlamArmed = false;
    this.dashDir = 0;
    this.slideTimer = 0;
    this.isBackhopping = false;
    this.backhopTimer = 0;
    this.guarding = false;
    this.lastJumpPressTime = -9999;
    this.vx = 0;
    this.vy = 0;

    this.megaCrashTimer = Player.MEGA_CRASH_DURATION_MS;
    this.megaCrashCooldownTimer = Player.MEGA_CRASH_COOLDOWN_MS;
    this.invulnTimer = Math.max(this.invulnTimer, Player.MEGA_CRASH_IFRAME_MS);
    this.evadeInvulnTimer = Math.max(this.evadeInvulnTimer, Player.MEGA_CRASH_IFRAME_MS);
    this.triggerHitFlash(110);
    this.playAnim('magic', false);

    this.callbacks.onMegaCrash(this, actualCost);
  }

  private startSlide(dir: 1 | -1, pastX?: number): void {
    this.slidePastX = pastX;
    this.slideTimer = Player.SLIDE_DURATION_MS;
    this.slideDir = dir;
    this.facing = dir;
    this.dashDir = 0;
    this.guarding = false;
    this.comboStep = 0;
    this.finishWindow.reset();
    this.comboQueued = false;
    this.lastJumpPressTime = -9999;
    this.slideHitSet.clear();
    this.slideDustTimer = 0;
    this.evadeInvulnTimer = Math.max(this.evadeInvulnTimer, Player.SLIDE_EVADE_IFRAME_MS);
    this.vx = dir * this.classDef.stats.spd * 2.75 * this.webMoveRate;
    this.vy = 0;
    this.playAnim('slide', false);
    soundEngine.playSlide();
    this.callbacks.onSlideDust(this.x - dir * 10, this.groundY, dir);
  }

  private startBackhop(): void {
    this.isBackhopping = true;
    this.backhopUsedThisAir = true;
    this.backhopTimer = Player.BACKHOP_DURATION_MS;
    this.backhopDir = (this.facing * -1) as 1 | -1;
    this.dashDir = 0;
    this.guarding = false;
    this.evadeInvulnTimer = Math.max(this.evadeInvulnTimer, Player.BACKHOP_IFRAME_MS);

    if (this.z < 50) {
      this.vz = Math.max(150, 265 - this.z * 2.1);
    } else {
      this.vz = Math.min(this.vz, 130);
    }
    this.vx = this.backhopDir * Math.max(295, this.classDef.stats.spd * 1.68) * this.webMoveRate;
    this.backhopAfterimageTimer = 0;

    this.playAnim('backhop', false);
    soundEngine.playBackhop();
    this.callbacks.onBackhopBurst(this.x, this.groundY, this.z, this.facing);
  }

  private startStunStrike(dir: 1 | -1): void {
    const sk = getClassSkill(this.classDef.id, 'stun_strike');
    const w = this.getEquippedWeapon();
    this.facing = dir;
    this.dashDir = 0;
    this.guarding = false;
    this.comboStep = 0;
    this.finishWindow.reset();
    this.comboQueued = false;
    this.isDashAttack = false;
    this.isJumpAttack = false;
    this.isRisingLauncher = false;
    this.isCrouchAttack = false;
    this.crouching = false;
    this.isStunStrike = true;
    const lvSpd = levelBonuses(this.heroLevel).attackSpeedMult;
    this.attackTotalMs = Math.round(sk.durationMs * w.speedMult * lvSpd);
    this.attackTimer = this.attackTotalMs;
    this.attackHitFired = false;
    this.secondAttackHitFired = false;
    this.stunStrikeCooldownTimer = sk.cooldownMs;
    if (sk.guardBonusMs > 0) {
      this.evadeInvulnTimer = Math.max(this.evadeInvulnTimer, sk.guardBonusMs);
    }
    this.vx = dir * Math.max(330, this.classDef.stats.spd * sk.lungeSpeedMult) * this.webMoveRate;
    this.vy = 0;
    this.playAnim(this.classDef.id === 'witchhunter' ? 'attack2' : 'attack3', false);
    this.setMotionAction('attack_stun', this.attackTotalMs);
    soundEngine.playStunStrike();
    this.callbacks.onStunStrikeStart?.(this);
  }

  private startRisingLauncher(): void {
    const sk = getClassSkill(this.classDef.id, 'rising_launcher');
    const w = this.getEquippedWeapon();
    this.dashDir = 0;
    this.guarding = false;
    this.comboStep = 0;
    this.finishWindow.reset();
    this.comboQueued = false;
    this.isDashAttack = false;
    this.isJumpAttack = false;
    this.isStunStrike = false;
    this.isCrouchAttack = false;
    this.crouching = false;
    this.isRisingLauncher = true;
    const lvSpd = levelBonuses(this.heroLevel).attackSpeedMult;
    this.attackTotalMs = Math.round(sk.durationMs * w.speedMult * lvSpd);
    this.attackTimer = this.attackTotalMs;
    this.attackHitFired = false;
    this.secondAttackHitFired = false;
    this.risingLauncherCooldownTimer = sk.cooldownMs;
    this.vx = this.facing * Math.round(this.classDef.stats.spd * sk.lungeSpeedMult) * this.webMoveRate;
    this.vy = 0;
    if (sk.selfLaunchVz > 0) {
      this.vz = sk.selfLaunchVz;
      this.backhopUsedThisAir = false;
      this.airStepUsedThisAir = false;
    }
    this.playAnim('attack2', false);
    this.setMotionAction('attack_launcher', this.attackTotalMs);
    soundEngine.playRisingLauncher();
    this.callbacks.onRisingLauncherStart?.(this);
  }

  private startComboAttack(step: number): void {
    this.comboStep = step;
    if (step < this.classDef.maxCombo) this.finishWindow.reset();
    const isFinisher = step >= this.classDef.maxCombo;
    const w = this.getEquippedWeapon();
    const lvSpd = levelBonuses(this.heroLevel).attackSpeedMult;
    const speedFactor =
      (this.classDef.id === 'witchhunter' ? 0.76 : this.classDef.id === 'mercenary' ? 1.12 : 0.96) * w.speedMult * lvSpd;
    this.attackTotalMs = Math.round((isFinisher ? 315 : 210) * speedFactor);
    this.attackTimer = this.attackTotalMs;
    this.attackHitFired = false;
    this.secondAttackHitFired = false;
    this.comboQueued = false;
    this.isDashAttack = false;
    this.isJumpAttack = false;
    this.isStunStrike = false;
    this.isRisingLauncher = false;
    this.isCrouchAttack = false;
    this.crouching = false;
    this.vx = this.facing * (isFinisher ? 52 : 28);
    this.vy = 0;

    const animName = isFinisher ? 'attack3' : step % 2 === 1 ? 'attack1' : 'attack2';
    this.playAnim(animName, false);
    if (isFinisher) {
      this.setMotionAction(this.classDef.id === 'witchhunter' ? 'attack_thrust' : 'attack_heavy', this.attackTotalMs);
    } else if (step === 1) {
      this.setMotionAction('attack_h1', this.attackTotalMs);
    } else if (step === 2) {
      this.setMotionAction('attack_h2', this.attackTotalMs);
    } else {
      // 3rd hit of 4-hit combo (Paladin shield bash / Witch Hunter triple bolt thrust)
      this.setMotionAction('attack_thrust', this.attackTotalMs);
    }
    soundEngine.playSwing(isFinisher ? 0.8 : 1.0 + step * 0.12);
  }

  private startDashAttack(): void {
    this.dashDir = 0;
    this.isDashAttack = true;
    this.isJumpAttack = false;
    this.isStunStrike = false;
    this.isRisingLauncher = false;
    this.isCrouchAttack = false;
    this.crouching = false;
    this.comboStep = 0;
    this.finishWindow.reset();
    const w = this.getEquippedWeapon();
    const lvSpd = levelBonuses(this.heroLevel).attackSpeedMult;
    // Mercenary gets longer piercing 2-hit dash cleave
    this.attackTotalMs = Math.round((this.classDef.id === 'mercenary' ? 370 : 310) * w.speedMult * lvSpd);
    this.attackTimer = this.attackTotalMs;
    this.attackHitFired = false;
    this.secondAttackHitFired = false;
    this.vx = this.facing * this.classDef.stats.spd * (this.classDef.id === 'mercenary' ? 2.6 : 2.25) * this.webMoveRate;
    this.vy = 0;
    this.playAnim('attack3', false);
    this.setMotionAction(
      this.classDef.id === 'witchhunter' || this.classDef.id === 'paladin' ? 'attack_thrust' : 'attack_heavy',
      this.attackTotalMs
    );
    soundEngine.playSwing(0.75);
  }

  private startJumpAttack(): void {
    this.isJumpAttack = true;
    this.isDashAttack = false;
    this.isStunStrike = false;
    this.isRisingLauncher = false;
    this.isCrouchAttack = false;
    this.crouching = false;
    this.comboStep = 0;
    this.finishWindow.reset();
    const w = this.getEquippedWeapon();
    const lvSpd = levelBonuses(this.heroLevel).attackSpeedMult;
    this.attackTotalMs = Math.round((this.classDef.id === 'witchhunter' ? 270 : 230) * w.speedMult * lvSpd);
    this.attackTimer = this.attackTotalMs;
    this.attackHitFired = false;
    this.secondAttackHitFired = false;

    if (this.classDef.id === 'paladin') {
      // Paladin: fast diagonal dive-slam plunge!
      this.paladinDiveArmed = true;
      this.vx = this.facing * this.classDef.stats.spd * 1.45 * this.webMoveRate;
      this.vz = Math.min(this.vz, -460);
      this.playAnim('attack3', false);
      this.setMotionAction('attack_dive', 420);
      soundEngine.playSwing(0.82);
    } else if (this.classDef.id === 'witchhunter') {
      // Witch Hunter: brief mid-air hover stall while firing 2 downward silver bolts!
      this.vz = Math.max(this.vz, 135);
      this.playAnim('attack2', false);
      this.setMotionAction('special_hunter', this.attackTotalMs);
      soundEngine.playSwing(1.5);
    } else if (this.classDef.id === 'cleric') {
      // Cleric: aerial slam armed for 360° holy ring wave on landing!
      this.clericJumpSlamArmed = true;
      this.playAnim('attack3', false);
      this.setMotionAction('attack_heavy', this.attackTotalMs);
      soundEngine.playSwing(1.1);
    } else {
      this.playAnim('attack2', false);
      this.setMotionAction('attack_h2', this.attackTotalMs);
      soundEngine.playSwing(1.28);
    }
  }

  private emitMercenaryDashSecondHit(): void {
    const w = this.getEquippedWeapon();
    const baseAtk = this.getEffectiveAtk();
    const undeadBonus = this.classDef.undeadBonus + w.undeadBonusAdd;
    soundEngine.playSwing(0.95);
    this.callbacks.onWeaponSlashVfx?.(this.x, this.groundY, this.z, this.facing, this.equippedWeaponId, 'heavy');
    this.callbacks.onMeleeHitbox({
      x: this.x + this.facing * 44,
      groundY: this.groundY,
      rangeX: this.classDef.attackRangeX + 26 + w.rangeBonus,
      rangeY: this.classDef.attackRangeY + 12,
      damage: Math.round(baseAtk * 1.15),
      knockbackX: 300,
      launchZ: 215,
      heavy: true,
      undeadBonus,
      facing: this.facing,
      applyBleed: true,
      weaponId: this.equippedWeaponId,
    });
  }

  private startCrouchAttack(): void {
    const w = this.getEquippedWeapon();
    const lvSpd = levelBonuses(this.heroLevel).attackSpeedMult;
    this.dashDir = 0;
    this.guarding = false;
    this.crouching = true;
    this.comboStep = 0;
    this.finishWindow.reset();
    this.comboQueued = false;
    this.isDashAttack = false;
    this.isJumpAttack = false;
    this.isStunStrike = false;
    this.isRisingLauncher = false;
    this.isCrouchAttack = true;
    this.pendingOtgAttack = true;
    this.attackTotalMs = Math.round(230 * w.speedMult * lvSpd);
    this.attackTimer = this.attackTotalMs;
    this.attackHitFired = false;
    this.secondAttackHitFired = false;
    this.vx = this.facing * 95;
    this.vy = 0;
    this.playAnim('attack1', false);
    this.setMotionAction('attack_h1', this.attackTotalMs);
    soundEngine.playSwing(1.22);
  }

  private emitCurrentAttackHitbox(): void {
    const w = this.getEquippedWeapon();
    const baseAtk = this.getEffectiveAtk();
    const undeadBonus = this.classDef.undeadBonus + w.undeadBonusAdd;

    if (this.isCrouchAttack) {
      this.callbacks.onWeaponSlashVfx?.(this.x, this.groundY, this.z, this.facing, this.equippedWeaponId, 'combo1');
      this.callbacks.onMeleeHitbox({
        x: this.x + this.facing * 36,
        groundY: this.groundY,
        rangeX: this.classDef.attackRangeX + 14 + w.rangeBonus,
        rangeY: this.classDef.attackRangeY + 10,
        damage: Math.round(baseAtk * 1.18),
        knockbackX: 115,
        launchZ: 170,
        heavy: true,
        isLowSweep: true,
        isOtg: true,
        undeadBonus,
        facing: this.facing,
        weaponId: this.equippedWeaponId,
      });
      return;
    }

    if (this.isStunStrike) {
      const sk = getClassSkill(this.classDef.id, 'stun_strike');
      this.callbacks.onWeaponSlashVfx?.(this.x, this.groundY, this.z, this.facing, this.equippedWeaponId, 'stun');
      this.callbacks.onMeleeHitbox({
        x: this.x + this.facing * (this.classDef.id === 'witchhunter' ? 62 : 44),
        groundY: this.groundY,
        rangeX: this.classDef.attackRangeX + sk.rangeXBonus + w.rangeBonus,
        rangeY: this.classDef.attackRangeY + sk.rangeYBonus,
        damage: Math.round(baseAtk * sk.damageMult),
        knockbackX: sk.knockbackX,
        launchZ: sk.launchZ,
        heavy: true,
        undeadBonus: undeadBonus + sk.undeadBonusAdd,
        facing: this.facing,
        isStunStrike: true,
        stunMs: sk.stunMs,
        bossStunMs: sk.bossStunMs,
        weaponId: this.equippedWeaponId,
      });
      return;
    }

    if (this.isRisingLauncher) {
      const sk = getClassSkill(this.classDef.id, 'rising_launcher');
      this.callbacks.onWeaponSlashVfx?.(this.x, this.groundY, this.z, this.facing, this.equippedWeaponId, 'launcher');
      this.callbacks.onMeleeHitbox({
        x: this.x + this.facing * (this.classDef.id === 'mercenary' ? 44 : 38),
        groundY: this.groundY,
        rangeX: this.classDef.attackRangeX + sk.rangeXBonus + w.rangeBonus,
        rangeY: this.classDef.attackRangeY + sk.rangeYBonus,
        damage: Math.round(baseAtk * sk.damageMult),
        knockbackX: sk.knockbackX,
        launchZ: sk.launchZ,
        heavy: true,
        undeadBonus: undeadBonus + sk.undeadBonusAdd,
        facing: this.facing,
        isRisingLauncher: true,
        weaponId: this.equippedWeaponId,
      });
      return;
    }

    if (this.isDashAttack) {
      const isMerc = this.classDef.id === 'mercenary';
      this.callbacks.onWeaponSlashVfx?.(
        this.x,
        this.groundY,
        this.z,
        this.facing,
        this.equippedWeaponId,
        isMerc ? 'heavy' : 'thrust'
      );
      this.callbacks.onMeleeHitbox({
        x: this.x + this.facing * 42,
        groundY: this.groundY,
        rangeX: this.classDef.attackRangeX + (isMerc ? 26 : 20) + w.rangeBonus,
        rangeY: this.classDef.attackRangeY + (isMerc ? 12 : 8),
        damage: Math.round(baseAtk * (isMerc ? 1.1 : 1.55)),
        knockbackX: isMerc ? 95 : 290,
        launchZ: isMerc ? 0 : 210,
        heavy: !isMerc,
        undeadBonus,
        facing: this.facing,
        applyBleed: isMerc,
        weaponId: this.equippedWeaponId,
      });
      return;
    }

    if (this.isJumpAttack) {
      this.callbacks.onWeaponSlashVfx?.(this.x, this.groundY, this.z, this.facing, this.equippedWeaponId, 'combo');
      this.callbacks.onMeleeHitbox({
        x: this.x + this.facing * 32,
        groundY: this.groundY,
        rangeX: this.classDef.attackRangeX + 10 + w.rangeBonus,
        rangeY: this.classDef.attackRangeY + 14,
        damage: Math.round(baseAtk * (this.classDef.id === 'paladin' ? 1.42 : 1.28)),
        knockbackX: 135,
        launchZ: 175,
        heavy: this.classDef.id === 'paladin',
        undeadBonus,
        facing: this.facing,
        isAirAttack: true,
        isOtg: true,
        weaponId: this.equippedWeaponId,
      });
      // Witch Hunter fires 1st downward angled silver bolt immediately (2nd fires shortly after!)
      if (this.classDef.id === 'witchhunter') {
        this.callbacks.onFireSilverBolt(
          this.x + this.facing * 24,
          this.groundY - 4,
          Math.max(20, this.z + 24),
          this.facing,
          Math.round(baseAtk * 0.88),
          -24,
          -260
        );
      }
      return;
    }

    const idx = Math.min(this.comboStep - 1, this.classDef.comboMultipliers.length - 1);
    const mult = this.classDef.comboMultipliers[Math.max(0, idx)] ?? 1;
    const isFinisher = this.comboStep >= this.classDef.maxCombo;

    const timedFinish = isFinisher && this.finishWindow.armed;
    const opensFinish = this.comboStep === this.classDef.maxCombo - 1 && !this.comboQueued;
    const comboSlashStyle = isFinisher
      ? this.classDef.id === 'witchhunter'
        ? 'thrust'
        : 'heavy'
      : this.comboStep === 1
        ? 'combo1'
        : this.comboStep === 2
          ? 'combo2'
          : 'thrust';

    this.callbacks.onWeaponSlashVfx?.(
      this.x,
      this.groundY,
      this.z,
      this.facing,
      this.equippedWeaponId,
      comboSlashStyle
    );

    // ==================== CLASS-SPECIFIC COMBO DIFFERENTIATION ====================
    // 1. Paladin: 3rd hit = heavy stagger shield bash, 4th hit = golden Holy Fire Pillar eruption!
    if (this.classDef.id === 'paladin' && this.comboStep === 3) {
      this.callbacks.onMeleeHitbox({
        x: this.x + this.facing * 38,
        groundY: this.groundY,
        rangeX: this.classDef.attackRangeX + 8 + w.rangeBonus,
        rangeY: this.classDef.attackRangeY + 6,
        damage: Math.round(baseAtk * mult),
        opensFinish,
        knockbackX: 170,
        launchZ: 0,
        heavy: false,
        undeadBonus,
        facing: this.facing,
        stunMs: 650,
        bossStunMs: 320,
        weaponId: this.equippedWeaponId,
      });
      return;
    }
    // 2. Witch Hunter: 3rd hit = Wrist Crossbow 3-bolt fan volley!
    if (this.classDef.id === 'witchhunter' && this.comboStep === 3) {
      const boltDmg = Math.round(baseAtk * 0.92);
      [-76, 0, 76].forEach((vy) => {
        this.callbacks.onFireSilverBolt(
          this.x + this.facing * 26,
          this.groundY,
          34,
          this.facing,
          boltDmg,
          vy,
          0
        );
      });
    }

    // 3. Cleric: 3rd hit = Piercing Holy Energy Orb launched from Reliquary Censer!
    if (this.classDef.id === 'cleric' && this.comboStep === 3) {
      this.callbacks.onFireHolyOrb?.(
        this.x + this.facing * 32,
        this.groundY,
        36,
        this.facing,
        Math.round(baseAtk * 1.45)
      );
    }

    this.callbacks.onMeleeHitbox({
      x: this.x + this.facing * 36,
      groundY: this.groundY,
      rangeX: this.classDef.attackRangeX + (isFinisher ? 18 : 0) + w.rangeBonus,
      rangeY: this.classDef.attackRangeY + (isFinisher ? 10 : 0),
      opensFinish, timedFinish,
      opensBranch: this.comboStep === 2 && !this.comboQueued,
      damage: Math.round(
        baseAtk * mult * (timedFinish ? 1.45 * levelBonuses(this.heroLevel).finishBonusMult : 1)
      ),
      knockbackX: isFinisher ? (this.classDef.id === 'witchhunter' ? 230 : 310) : 72,
      launchZ: isFinisher ? (this.classDef.id === 'witchhunter' ? 285 : 235) : 0,
      heavy: isFinisher,
      isComboFinisher: isFinisher,
      isOtg: this.pendingOtgAttack || isFinisher,
      undeadBonus,
      facing: this.facing,
      weaponId: this.equippedWeaponId,
    });
  }

  private renderKnockdownFx(): void {
    if (!this.knockdownFxGfx.active) return;
    if (!this.sprite.visible || this.knockdownPhase !== 'down') {
      this.knockdownFxGfx.clear();
      return;
    }
    drawKnockdownStars(
      this.knockdownFxGfx,
      this.x,
      this.groundY,
      this.z,
      this.knockdownDir,
      this.passiveAuraTime,
      this.alive
    );
  }

  private renderStatusEffects(): void {
    if (!this.statusFxGfx.active) return;
    this.statusFxGfx.clear();

    if (this.alive && (this.capture || this.webTimerMs > 0 || this.carmillaStunned)) {
      this.statusFxGfx.setDepth(this.groundY + 26);
      drawRestraint(this.statusFxGfx, this.x, this.groundY, this.captureKind, this.captureMs,
        this.webTimerMs, this.carmillaStunned, this.webAttackTimerMs > 0);
    }
    if (!this.alive || !this.sprite.visible) {
      this.sleepZzzTexts.forEach((t) => t.setVisible(false));
      return;
    }

    // Toxic Green Poison visual + rising venom bubbles
    if (this.poisonTimerMs > 0) {
      if (this.hitFlashTimer <= 0) {
        this.sprite.setTint(0x5cff68);
      }
      this.statusFxGfx.setDepth(this.groundY + 26);
      for (let i = 0; i < 4; i++) {
        const phase = (this.passiveAuraTime * 1.9 + i * 0.25) % 1;
        const bx = this.x + Math.sin(this.passiveAuraTime * 4 + i * 1.7) * 20;
        const by = this.groundY - this.z - 12 - phase * 68;
        this.statusFxGfx.fillStyle(0x4dff6a, 0.85 * (1 - phase));
        this.statusFxGfx.fillCircle(bx, by, 4.5 - phase * 2);
        this.statusFxGfx.lineStyle(1, 0xd8ffdc, 0.7 * (1 - phase));
        this.statusFxGfx.strokeCircle(bx, by, 4.5 - phase * 2);
      }
    } else if (this.sleepTimerMs > 0 && this.hitFlashTimer <= 0) {
      this.sprite.setTint(0x9eb8ff);
    }

    // Floating animated "Z z z" bubbles while Sleeping!
    if (this.sleepTimerMs > 0) {
      this.statusFxGfx.setDepth(this.groundY + 26);
      this.statusFxGfx.lineStyle(2, 0x9ec8ff, 0.55);
      this.statusFxGfx.strokeEllipse(this.x, this.groundY, 64, 22);
      this.sleepZzzTexts.forEach((t, idx) => {
        const phase = (this.passiveAuraTime * 0.85 + idx * 0.33) % 1;
        const zx = this.x + 12 + phase * 24 + Math.sin(this.passiveAuraTime * 3 + idx) * 4;
        const zy = this.groundY - this.z - 52 - phase * 48;
        t.setPosition(Math.round(zx), Math.round(zy))
          .setAlpha(Math.sin(phase * Math.PI))
          .setVisible(true);
      });
    } else {
      this.sleepZzzTexts.forEach((t) => t.setVisible(false));
    }
  }

  public override destroy(): void {
    this.releaseCapture();
    this.passiveAuraGfx.destroy();
    this.knockdownFxGfx.destroy();
    this.statusFxGfx.destroy();
    this.sleepZzzTexts.forEach((t) => t.destroy());
    super.destroy();
  }
}
