import Phaser from 'phaser';
import { STAGE1_CONFIG } from '../data/stage1';
import { resolveFighterSprite } from '../assets/AssetManifest';

export type FighterMotionAction =
  | 'idle'
  | 'walk'
  | 'dash'
  | 'slide'
  | 'jump'
  | 'backhop'
  | 'guard'
  | 'hurt'
  | 'windup'
  | 'attack_h1'
  | 'attack_h2'
  | 'attack_heavy'
  | 'attack_thrust'
  | 'attack_launcher'
  | 'attack_stun'
  | 'attack_whirlwind'
  | 'attack_dive'
  | 'special_paladin'
  | 'special_cleric'
  | 'special_hunter'
  | 'magic'
  | 'enemy_lunge';

export interface SingleFrameMotionInput {
  action: FighterMotionAction;
  progress: number;
  motionTime: number;
  facing: 1 | -1;
  baseScale: number;
  z: number;
  vz: number;
  isFloating: boolean;
  isQuadruped: boolean;
  knockdown: boolean;
  landingSquashRatio: number;
}

export interface SingleFrameMotionOutput {
  offsetX: number;
  offsetY: number;
  scaleX: number;
  scaleY: number;
  angle: number;
}

/**
 * Computes expressive 3-stage procedural arcade motion (windup -> lunge/tilt/squash -> recovery)
 * for single-frame PNG sprites. Shared between Fighter (Solo/Host) and GuestWorldRenderer (Co-op Guest).
 * Multi-frame spritesheets bypass this transform so frame-by-frame sheet animation always takes priority.
 */
export function computeSingleFrameMotion(input: SingleFrameMotionInput): SingleFrameMotionOutput {
  const {
    action,
    motionTime: t,
    facing,
    baseScale,
    z,
    vz,
    isFloating,
    isQuadruped,
    knockdown,
    landingSquashRatio,
  } = input;
  const p = Phaser.Math.Clamp(input.progress, 0, 1);

  let offsetX = 0;
  let offsetY = 0;
  let sxMult = 1;
  let syMult = 1;
  let angle = 0;

  // Helper for 3-stage physical strike curve:
  // Stage 1 [0..0.22]: windup pull-back
  // Stage 2 [0.22..0.58]: explosive lunge / swing peak
  // Stage 3 [0.58..1.0]: smooth follow-through recovery
  const evalThreeStage = (
    windAngle: number,
    windOffX: number,
    windOffY: number,
    windSx: number,
    windSy: number,
    strikeAngle: number,
    strikeOffX: number,
    strikeOffY: number,
    strikeSx: number,
    strikeSy: number,
    windEnd = 0.22,
    strikeEnd = 0.58
  ) => {
    if (p < windEnd) {
      const k = Math.sin((p / Math.max(0.01, windEnd)) * (Math.PI / 2));
      offsetX = facing * windOffX * k;
      offsetY = windOffY * k;
      sxMult = 1 + (windSx - 1) * k;
      syMult = 1 + (windSy - 1) * k;
      angle = facing * windAngle * k;
    } else if (p < strikeEnd) {
      const local = (p - windEnd) / Math.max(0.01, strikeEnd - windEnd);
      const snap = 1 - Math.pow(1 - local, 3);
      offsetX = facing * Phaser.Math.Linear(windOffX, strikeOffX, snap);
      offsetY = Phaser.Math.Linear(windOffY, strikeOffY, snap);
      sxMult = Phaser.Math.Linear(windSx, strikeSx, snap);
      syMult = Phaser.Math.Linear(windSy, strikeSy, snap);
      angle = facing * Phaser.Math.Linear(windAngle, strikeAngle, snap);
    } else {
      const local = (p - strikeEnd) / Math.max(0.01, 1 - strikeEnd);
      const ease = 1 - Math.pow(local, 1.6);
      offsetX = facing * strikeOffX * ease;
      offsetY = strikeOffY * ease;
      sxMult = 1 + (strikeSx - 1) * ease;
      syMult = 1 + (strikeSy - 1) * ease;
      angle = facing * strikeAngle * ease;
    }
  };

  if (knockdown && z <= 2) {
    angle = facing > 0 ? -72 : 72;
  } else if (action === 'hurt') {
    const recoil = Math.max(Math.sin(p * Math.PI), 0.45 * (1 - p));
    offsetX = -facing * 10 * recoil;
    offsetY = -3 * recoil;
    sxMult = 1 - 0.12 * recoil;
    syMult = 1 + 0.11 * recoil;
    angle = -facing * 19 * recoil;
  } else if (action === 'attack_whirlwind') {
    // Rapid continuous 360-degree spin illusion with alternating horizontal compression & fiery tilt
    const spin = t * 28;
    const spinCos = Math.cos(spin);
    sxMult = 0.28 + 0.92 * Math.abs(spinCos);
    syMult = 0.94 + 0.08 * Math.abs(Math.sin(spin));
    angle = Math.sin(spin) * 20;
    offsetY = -6 - Math.abs(Math.sin(spin)) * 4;
    offsetX = Math.sin(spin * 0.5) * 4;
  } else if (action === 'attack_dive') {
    // Paladin diagonal plunge dive slam
    offsetX = facing * 9;
    offsetY = 2;
    sxMult = 1.12;
    syMult = 1.14;
    angle = facing * 34;
  } else if (action === 'attack_launcher') {
    // Rising Launcher: crouch coil -> explosive skyward stretch + upward arc
    evalThreeStage(-11, -4, 5, 1.15, 0.82, -20, 12, -14, 0.84, 1.26, 0.2, 0.62);
  } else if (action === 'attack_stun') {
    // Stun Heavy Strike: deep rear windup -> violent forward crash slam
    evalThreeStage(-20, -9, -5, 0.91, 1.12, 32, 18, 3, 1.26, 0.79, 0.26, 0.6);
  } else if (action === 'attack_heavy') {
    // 3rd/4th Combo Finisher / Heavy Overhead Cleave / Dash Cleave
    evalThreeStage(-16, -7, -6, 0.93, 1.1, 30, 18, 2, 1.24, 0.83, 0.23, 0.58);
  } else if (action === 'attack_thrust') {
    // Piercing Forward Thrust (Witch Hunter lunge / Knight shield thrust)
    evalThreeStage(-12, -7, 1, 0.92, 1.07, 25, 20, -2, 1.28, 0.83, 0.2, 0.56);
  } else if (action === 'attack_h2') {
    // 2nd Combo Hit: Reverse diagonal upward back-slash
    evalThreeStage(8, -3, 3, 1.06, 0.94, -17, 14, -6, 1.17, 1.09, 0.18, 0.56);
  } else if (action === 'attack_h1') {
    // 1st Combo Hit: Crisp horizontal slash
    evalThreeStage(-12, -5, -1, 0.94, 1.06, 24, 13, -3, 1.18, 0.89, 0.2, 0.56);
  } else if (action === 'enemy_lunge') {
    // Enemy / Beast aggressive pounce / claw lunge
    evalThreeStage(-14, -6, 2, 0.93, 1.08, 27, 16, -4, 1.24, 0.85, 0.2, 0.58);
  } else if (action === 'special_paladin') {
    // Paladin Judgment: heroic golden raise -> forward smite
    evalThreeStage(-10, -4, -10, 0.92, 1.18, 25, 14, -2, 1.2, 0.88, 0.35, 0.68);
  } else if (action === 'special_cleric') {
    // Cleric Sanctuary / Purification: radiant hover cast
    const pulse = Math.sin(t * 14);
    offsetY = -11 - pulse * 3;
    sxMult = 0.92 - pulse * 0.03;
    syMult = 1.15 + pulse * 0.04;
    angle = pulse * 6;
  } else if (action === 'special_hunter') {
    // Witch Hunter Silver Volley: rhythmic crossbow recoil bursts
    const kick = Math.abs(Math.sin(t * 28));
    offsetX = -facing * 8 * kick;
    offsetY = -3 * kick;
    sxMult = 1 - 0.1 * kick;
    syMult = 1 + 0.1 * kick;
    angle = -facing * (6 + 12 * kick);
  } else if (action === 'windup') {
    // Enemy / Boss visible attack telegraph: deep rear pull-back + tension tremor
    const coil = Math.sin(p * (Math.PI / 2));
    const tremor = Math.sin(t * 52) * 1.6 * coil;
    offsetX = -facing * 8.5 * coil + tremor;
    offsetY = 2.5 * coil;
    sxMult = 1 + 0.08 * coil;
    syMult = 1 - 0.09 * coil;
    angle = -facing * (17 * coil);
  } else if (action === 'magic') {
    const cast = 0.72 + Math.sin(t * 15) * 0.18;
    offsetY = -7 * cast;
    sxMult = 1 - 0.07 * cast;
    syMult = 1 + 0.13 * cast;
    angle = -facing * 6 * cast;
  } else if (action === 'slide') {
    offsetX = facing * 8;
    offsetY = 3;
    sxMult = 1.24;
    syMult = 0.72;
    angle = -facing * 22;
  } else if (action === 'dash') {
    // High-speed sprint / dash: strong forward lean (+18..23 deg), horizontal stretch + vertical compression
    const sprint = t * 19;
    const hop = Math.abs(Math.sin(sprint));
    offsetX = facing * 6;
    offsetY = -hop * 6.5;
    sxMult = 1.18 + (1 - hop) * 0.04;
    syMult = 0.84 - (1 - hop) * 0.03;
    angle = facing * (20 + Math.sin(sprint) * 2.8);
  } else if (z > 4) {
    // Airborne jump / backhop stretch
    if (action === 'backhop') {
      sxMult = 0.92;
      syMult = 1.09;
      angle = -facing * 18;
    } else {
      const rise = Phaser.Math.Clamp(vz / 480, -1, 1);
      if (rise > 0.15) {
        sxMult = 1 - rise * 0.12;
        syMult = 1 + rise * 0.16;
        angle = -facing * rise * 8;
      } else if (rise < -0.15) {
        const fall = Math.abs(rise);
        sxMult = 1 - fall * 0.06;
        syMult = 1 + fall * 0.1;
        angle = facing * fall * 9;
      } else {
        sxMult = 1.04;
        syMult = 0.96;
        angle = facing * 2;
      }
    }
  } else if (action === 'guard') {
    // Braced defensive stance: leaned slightly back into shield/weapon
    offsetX = -facing * 4;
    sxMult = 1.09;
    syMult = 0.89;
    angle = -facing * 9;
  } else if (action === 'walk') {
    if (isFloating) {
      offsetY = Math.sin(t * 6.2) * 6 - 5;
      angle = facing * (6 + Math.sin(t * 6.2) * 4);
      sxMult = 1 + Math.sin(t * 6.2) * 0.03;
      syMult = 1 - Math.sin(t * 6.2) * 0.03;
    } else if (isQuadruped) {
      // Lively bounding quadruped beast stride (hellhound / magma spider)
      const stride = t * 16.0;
      const hop = Math.abs(Math.sin(stride));
      offsetY = -hop * 7.5;
      angle = facing * (4 + Math.sin(stride) * 7.0);
      sxMult = 1 + (hop - 0.45) * 0.12;
      syMult = 1 - (hop - 0.45) * 0.1;
    } else {
      // Crisp arcade walk: 5~8px stride bounce + ±5~7 deg rhythmic tilt + footfall squash/stretch
      const stride = t * 12.6;
      const hop = Math.abs(Math.sin(stride));
      offsetY = -hop * 7.0;
      angle = facing * (2.2 + Math.sin(stride) * 6.2);
      sxMult = 1 + (0.5 - hop) * 0.08;
      syMult = 1 - (0.5 - hop) * 0.09;
    }
  } else {
    // Alive idle breathing / hover
    const breath = Math.sin(t * 3.6);
    if (isFloating) {
      offsetY = Math.sin(t * 4.4) * 5 - 5;
      sxMult = 1 - breath * 0.02;
      syMult = 1 + breath * 0.03;
      angle = Math.sin(t * 2.2) * 2.5;
    } else {
      sxMult = 1 - breath * 0.02;
      syMult = 1 + breath * 0.03;
    }
  }

  // Landing horizontal squash overlay (smoothly decays after touchdown)
  if (landingSquashRatio > 0 && z <= 2 && !knockdown) {
    const sq = Math.sin(Phaser.Math.Clamp(landingSquashRatio, 0, 1) * (Math.PI / 2));
    sxMult *= 1 + 0.22 * sq;
    syMult *= 1 - 0.22 * sq;
    offsetY += 3 * sq;
  }

  return {
    offsetX,
    offsetY,
    scaleX: baseScale * sxMult,
    scaleY: baseScale * syMult,
    angle,
  };
}

export type KnockdownPhase = 'none' | 'launch' | 'down' | 'getup';

export interface KnockdownPoseInput {
  phase: KnockdownPhase;
  dir: 1 | -1;
  baseScale: number;
  progress: number;
  bounced: boolean;
  z: number;
}

/**
 * Shared arcade knockdown pose calculation (flyback tilt -> flat prone -> springy getup).
 * Used identically by Fighter (Solo/Host) and GuestWorldRenderer (Co-op Guest).
 */
export function computeKnockdownPose(input: KnockdownPoseInput): SingleFrameMotionOutput {
  const { phase, dir, baseScale, bounced } = input;
  const p = Phaser.Math.Clamp(input.progress, 0, 1);
  const targetAngle = dir * 86;

  if (phase === 'launch') {
    const rotP = bounced ? 1 : 1 - Math.pow(1 - p, 2);
    const angle = dir * Phaser.Math.Linear(26, 86, rotP);
    const stretch = bounced ? 0 : Math.sin(p * Math.PI) * 0.08;
    return {
      offsetX: -dir * 10 * rotP,
      offsetY: 3 * rotP,
      scaleX: baseScale * (1 + stretch),
      scaleY: baseScale * (1 - stretch * 0.6),
      angle,
    };
  }

  if (phase === 'down') {
    return {
      offsetX: -dir * 12,
      offsetY: 6,
      scaleX: baseScale * 1.04,
      scaleY: baseScale * 0.89,
      angle: targetAngle,
    };
  }

  if (phase === 'getup') {
    const ease = 1 - Math.pow(1 - p, 2.2);
    const squashWave = Math.sin(p * Math.PI);
    return {
      offsetX: -dir * 12 * (1 - ease),
      offsetY: 6 * (1 - ease) + 3 * squashWave,
      scaleX: baseScale * (1 + 0.22 * squashWave),
      scaleY: baseScale * (1 - 0.17 * squashWave),
      angle: targetAngle * (1 - ease),
    };
  }

  return {
    offsetX: 0,
    offsetY: 0,
    scaleX: baseScale,
    scaleY: baseScale,
    angle: 0,
  };
}

/**
 * Draws classic arcade dizzy stars / impact lines above a knocked-down fighter's head.
 */
export function drawKnockdownStars(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  groundY: number,
  z: number,
  dir: 1 | -1,
  timeSec: number,
  alive: boolean
): void {
  gfx.clear();
  // Head lies in the knockback direction while prone on the floor
  const headX = Math.round(x + dir * 38);
  const headY = Math.round(groundY - z - 24);
  gfx.setDepth(groundY + 24);

  const ringColor = alive ? 0xffe46b : 0xb88ea8;
  const ringAlpha = alive ? 0.55 : 0.35;
  gfx.lineStyle(1.4, ringColor, ringAlpha);
  gfx.strokeEllipse(headX, headY, 32, 10);

  const speed = alive ? 7.2 : 2.6;
  for (let i = 0; i < 3; i++) {
    const a = timeSec * speed + (i * Math.PI * 2) / 3;
    const sx = headX + Math.cos(a) * 16;
    const sy = headY + Math.sin(a) * 5;
    const r = alive ? 4.2 : 3.0;
    const col = alive ? (i % 2 === 0 ? 0xffe866 : 0xffffff) : 0xc49ab4;

    // 4-point arcade sparkle star
    gfx.fillStyle(col, alive ? 0.96 : 0.65);
    gfx.fillTriangle(sx, sy - r, sx - r * 0.35, sy, sx + r * 0.35, sy);
    gfx.fillTriangle(sx, sy + r, sx - r * 0.35, sy, sx + r * 0.35, sy);
    gfx.fillTriangle(sx - r, sy, sx, sy - r * 0.35, sx, sy + r * 0.35);
    gfx.fillTriangle(sx + r, sy, sx, sy - r * 0.35, sx, sy + r * 0.35);
    gfx.fillStyle(0xffffff, alive ? 0.95 : 0.5);
    gfx.fillCircle(sx, sy, 1.3);
  }
}

export class Fighter {
  public scene: Phaser.Scene;
  public sprite: Phaser.GameObjects.Sprite;
  public shadow: Phaser.GameObjects.Image;
  public textureKey: string;

  public x: number;
  public groundY: number;
  public z = 0;
  public vx = 0;
  public vy = 0;
  public vz = 0;
  public facing: 1 | -1 = 1;

  public maxHp: number;
  public hp: number;
  public trailHp: number;
  public trailDelayTimer = 0;
  public alive = true;
  public isUndead = false;
  private burnRemainingMs = 0;
  private burnElapsedMs = 0;
  private burnDamage = 0;

  public hitFlashTimer = 0;
  protected hitFlashTotalMs = 95;
  public invulnTimer = 0;
  public hurtTimer = 0;
  public knockdownTimer = 0;
  public stunTimer = 0;
  public knockdownPhase: KnockdownPhase = 'none';
  public knockdownDir: 1 | -1 = -1;
  public knockdownBounced = false;
  public crouching = false;
  protected knockdownPhaseProgress = 0;
  protected useCustomKnockdownPhysics = false;

  protected gravity = 1280;
  protected shadowBaseScale = 1.0;
  protected trailDelayMs = 340;
  protected deathTrailDelayMs = 180;
  protected trailDecayPerSec = 0.65;
  protected trailEaseFactor = 1.6;

  // External / single-frame sprite dynamic motion metadata
  protected baseScale = 1.0;
  protected baseOriginX = 0.46;
  protected baseOriginY = 0.92;
  protected defaultFacing: 1 | -1 = 1;
  protected isExternalSprite = false;
  protected isSingleFrameSprite = false;
  protected displayHeightPx = 78;
  protected currentAnimSuffix = 'idle';
  protected motionAction: FighterMotionAction = 'idle';
  protected motionActionTimer = 0;
  protected motionActionDuration = 220;
  protected animStateTime = 0;
  protected motionTime = Math.random() * Math.PI * 2;
  protected isFloatingSprite = false;
  protected isQuadrupedSprite = false;
  protected landingSquashTimer = 0;
  protected walkDustTimer = 0;
  protected motionTrailTimer = 0;
  protected motionTrailTint = 0x9ec5ff;
  protected wasAirborneLastTick = false;

  constructor(
    scene: Phaser.Scene,
    textureKey: string,
    x: number,
    groundY: number,
    maxHp: number,
    shadowScale = 1.0
  ) {
    const resolved = resolveFighterSprite(scene, textureKey);
    this.scene = scene;
    this.textureKey = resolved.textureKey;
    this.baseScale = resolved.scale;
    this.baseOriginX = resolved.originX;
    this.baseOriginY = resolved.originY;
    this.defaultFacing = resolved.defaultFacing;
    this.isExternalSprite = resolved.isExternal;
    this.isSingleFrameSprite = resolved.isSingleFrame;
    this.displayHeightPx = resolved.displayHeight;
    this.isFloatingSprite = textureKey === 'enemy_wraith' || textureKey === 'enemy_blood_bat' || textureKey === 'enemy_flaming_sword';
    this.isQuadrupedSprite = textureKey === 'enemy_hellhound' || textureKey === 'enemy_magma_spider';
    this.x = x;
    this.groundY = groundY;
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.trailHp = maxHp;
    this.shadowBaseScale = shadowScale;

    this.shadow = scene.add.image(x, groundY, 'fx_shadow').setScale(shadowScale).setAlpha(0.78);
    this.sprite = scene.add
      .sprite(x, groundY, resolved.textureKey, 0)
      .setOrigin(resolved.originX, resolved.originY)
      .setScale(resolved.scale);
    this.syncVisuals();
  }

  public getFlipX(): boolean {
    return this.facing !== this.defaultFacing;
  }

  public isBurning(): boolean {
    return this.alive && this.burnRemainingMs > 0;
  }

  public applyBurn(damagePerTick = 3, ticks = 4): void {
    if (!this.alive || damagePerTick <= 0) return;
    // Repeated flame contact refreshes duration without postponing the next tick.
    this.burnRemainingMs = Math.max(this.burnRemainingMs, ticks * 750);
    this.burnDamage = Math.max(this.burnDamage, damagePerTick);
  }

  public clearBurn(): void {
    this.burnRemainingMs = 0;
    this.burnElapsedMs = 0;
    this.burnDamage = 0;
  }

  public advanceBurn(dtMs: number): number {
    if (!this.isBurning()) return 0;
    const elapsed = Math.min(dtMs, this.burnRemainingMs);
    this.burnRemainingMs -= elapsed;
    this.burnElapsedMs += elapsed;
    const ticks = Math.floor((this.burnElapsedMs + 1e-6) / 750);
    const damage = ticks * this.burnDamage;
    this.burnElapsedMs -= ticks * 750;
    if (this.burnRemainingMs <= 1e-6) this.clearBurn();
    return damage;
  }

  public getBaseScale(): number {
    return this.baseScale;
  }

  public getDisplayHeight(): number {
    return this.displayHeightPx;
  }

  public getAnimKey(): string {
    return this.sprite.anims.currentAnim?.key ?? `${this.textureKey}_${this.currentAnimSuffix}`;
  }

  public getAnimState(): string {
    return this.currentAnimSuffix;
  }

  public getCurrentFrameIndex(): number {
    if (this.isSingleFrameSprite) return 0;
    const raw = Number(this.sprite.frame?.name ?? 0);
    return Number.isFinite(raw) ? raw : 0;
  }

  public hasAnim(suffix: string): boolean {
    if (this.isSingleFrameSprite) return false;
    return this.scene.anims.exists(`${this.textureKey}_${suffix}`);
  }

  public getMotionAction(): FighterMotionAction {
    return this.motionAction;
  }

  public getMotionProgress(): number {
    if (this.motionActionDuration <= 0 || this.motionActionTimer <= 0) return 1;
    return Phaser.Math.Clamp(1 - this.motionActionTimer / this.motionActionDuration, 0, 1);
  }

  public setMotionAction(action: FighterMotionAction, durationMs = 240): void {
    this.motionAction = action;
    this.motionActionDuration = Math.max(1, durationMs);
    this.motionActionTimer = durationMs;
  }

  public applyScaleMultiplier(mult: number): void {
    this.baseScale *= mult;
    this.displayHeightPx = Math.round(this.displayHeightPx * mult);
    this.sprite.setScale(this.baseScale);
  }

  public playAnim(suffix: string, ignoreIfPlaying = true): void {
    const changed = this.currentAnimSuffix !== suffix;
    if (changed || !ignoreIfPlaying) {
      this.currentAnimSuffix = suffix;
      this.animStateTime = 0;

      // Default motion action mapping when caller uses standard playAnim(suffix)
      if (suffix === 'attack1') {
        this.setMotionAction('attack_h1', 230);
      } else if (suffix === 'attack2') {
        this.setMotionAction('attack_h2', 240);
      } else if (suffix === 'attack3') {
        this.setMotionAction('attack_heavy', 310);
      } else if (suffix === 'magic') {
        this.setMotionAction('magic', 340);
      } else if (suffix === 'hurt') {
        this.setMotionAction('hurt', 240);
      } else if (suffix === 'slide') {
        this.motionAction = 'slide';
        this.motionActionTimer = 0;
      } else if (suffix === 'backhop') {
        this.motionAction = 'backhop';
        this.motionActionTimer = 0;
      } else if (suffix === 'guard') {
        this.motionAction = 'guard';
        this.motionActionTimer = 0;
      } else if (suffix === 'jump') {
        this.motionAction = 'jump';
        this.motionActionTimer = 0;
      } else if (suffix === 'run') {
        this.motionAction = 'dash';
        this.motionActionTimer = 0;
      } else if (suffix === 'down') {
        this.motionAction = 'hurt';
        this.motionActionTimer = 0;
      } else if (suffix === 'walk') {
        if (this.motionAction !== 'dash') {
          this.motionAction = 'walk';
          this.motionActionTimer = 0;
        }
      } else if (suffix === 'idle') {
        if (this.motionAction !== 'windup') {
          this.motionAction = 'idle';
          this.motionActionTimer = 0;
        }
      }
    }

    // Multi-frame spritesheets ALWAYS play their own animations with priority!
    if (this.isSingleFrameSprite) return;

    const tryKeys =
      suffix === 'run'
        ? [`${this.textureKey}_run`, `${this.textureKey}_walk`]
        : suffix === 'down'
          ? [`${this.textureKey}_down`, `${this.textureKey}_hurt`]
          : suffix === 'attack'
            ? [`${this.textureKey}_attack`, `${this.textureKey}_attack1`]
            : [`${this.textureKey}_${suffix}`];

    for (const key of tryKeys) {
      if (this.scene.anims.exists(key)) {
        this.sprite.play(key, ignoreIfPlaying);
        return;
      }
    }
  }

  public triggerHitFlash(durationMs = 115): void {
    this.hitFlashTotalMs = Math.max(50, durationMs);
    this.hitFlashTimer = this.hitFlashTotalMs;
    this.sprite.setTintFill(0xffffff);
  }

  protected recordDamageTrailHit(prevHp: number): void {
    if (this.hp < prevHp) {
      this.trailHp = Math.max(this.trailHp, prevHp);
      this.trailDelayTimer = this.hp <= 0 ? this.deathTrailDelayMs : this.trailDelayMs;
    } else if (this.hp > this.trailHp) {
      this.trailHp = this.hp;
      this.trailDelayTimer = 0;
    }
  }

  public updateDamageTrail(dtSec: number): void {
    if (this.hp >= this.trailHp) {
      this.trailHp = this.hp;
      this.trailDelayTimer = 0;
      return;
    }

    if (this.trailDelayTimer > 0) {
      this.trailDelayTimer = Math.max(0, this.trailDelayTimer - dtSec * 1000);
      return;
    }

    const gap = this.trailHp - this.hp;
    const decay = (this.maxHp * this.trailDecayPerSec + gap * this.trailEaseFactor) * dtSec;
    this.trailHp = Math.max(this.hp, this.trailHp - decay);
    if (this.trailHp - this.hp < 0.05) {
      this.trailHp = this.hp;
    }
  }

  public getDamageTrailRatio(): number {
    return Phaser.Math.Clamp(Math.max(this.trailHp, this.hp) / Math.max(1, this.maxHp), 0, 1);
  }

  public hasActiveDamageTrail(): boolean {
    return this.trailHp > this.hp + 0.05;
  }

  public applyKnockback(dirX: number, forceX: number, launchZ = 0, stunMs = 260): void {
    this.vx = dirX * forceX;
    if (launchZ > 0) {
      this.vz = launchZ;
      this.knockdownTimer = Math.max(this.knockdownTimer, stunMs + 280);
    }
    this.hurtTimer = Math.max(this.hurtTimer, stunMs);
    this.playAnim('hurt', false);
    this.setMotionAction('hurt', Math.max(220, stunMs));
  }

  protected spawnFootDustPuff(isDash = false): void {
    if (!this.scene?.sys?.isActive() || !this.sprite.visible) return;
    const gy = Math.round(this.groundY);
    const fx = Math.round(this.x - this.facing * (isDash ? 14 : 9));

    const puffCount = isDash ? 2 : 1;
    for (let i = 0; i < puffCount; i++) {
      const r = isDash ? 4.5 + Math.random() * 3.5 : 3 + Math.random() * 2.5;
      const color = isDash ? 0xe8d9c8 : 0xc8b9aa;
      const puff = this.scene.add
        .circle(fx + (Math.random() - 0.5) * 8, gy - 2 - Math.random() * 4, r, color, isDash ? 0.62 : 0.44)
        .setDepth(gy + 4);
      this.scene.tweens.add({
        targets: puff,
        x: puff.x - this.facing * (isDash ? 24 + Math.random() * 18 : 10 + Math.random() * 10),
        y: puff.y - (isDash ? 8 + Math.random() * 10 : 5 + Math.random() * 6),
        scale: isDash ? 1.85 : 1.5,
        alpha: 0,
        duration: isDash ? 220 : 190,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy(),
      });
    }

    if (isDash) {
      // Crisp wind streak + ground spark behind dashing boots
      const wind = this.scene.add.graphics().setDepth(gy + 12);
      const wy = gy - 8 - Math.random() * 24;
      const len = 18 + Math.random() * 18;
      wind.lineStyle(2, 0xf2f6ff, 0.72);
      wind.lineBetween(fx, wy, fx - this.facing * len, wy);
      wind.lineStyle(1.5, this.motionTrailTint, 0.85);
      wind.lineBetween(fx + this.facing * 4, gy - 4, fx - this.facing * (len * 0.85), gy - 6);
      this.scene.tweens.add({
        targets: wind,
        x: -this.facing * 16,
        alpha: 0,
        duration: 160,
        ease: 'Quad.easeOut',
        onComplete: () => wind.destroy(),
      });

      if (this.scene.textures.exists('fx_spark')) {
        const sp = this.scene.add
          .image(fx + this.facing * 4, gy - 4, 'fx_spark')
          .setTint(0xffe08a)
          .setScale(0.75)
          .setDepth(gy + 13);
        this.scene.tweens.add({
          targets: sp,
          x: sp.x - this.facing * (22 + Math.random() * 16),
          y: sp.y - (8 + Math.random() * 10),
          scale: 0.15,
          alpha: 0,
          duration: 185,
          onComplete: () => sp.destroy(),
        });
      }
    }
  }

  protected spawnLandingDustRing(): void {
    if (!this.scene?.sys?.isActive() || !this.sprite.visible) return;
    const cx = Math.round(this.x);
    const cy = Math.round(this.groundY);

    const ring = this.scene.add.graphics().setDepth(cy + 3);
    ring.lineStyle(2.5, 0xdfd0be, 0.72);
    ring.strokeEllipse(0, 0, 26, 9);
    ring.setPosition(cx, cy);
    this.scene.tweens.add({
      targets: ring,
      scaleX: 2.35,
      scaleY: 2.0,
      alpha: 0,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });

    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1;
      const puff = this.scene.add
        .circle(cx + side * (6 + Math.random() * 8), cy - 2, 3.5 + Math.random() * 2.5, 0xd8c8b8, 0.56)
        .setDepth(cy + 4);
      this.scene.tweens.add({
        targets: puff,
        x: puff.x + side * (16 + Math.random() * 14),
        y: puff.y - (6 + Math.random() * 8),
        scale: 1.65,
        alpha: 0,
        duration: 220,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
  }

  protected spawnKnockdownDustRing(heavy = true): void {
    if (!this.scene?.sys?.isActive() || !this.sprite.visible) return;
    const cx = Math.round(this.x);
    const cy = Math.round(this.groundY);

    const ring = this.scene.add.graphics().setDepth(cy + 3);
    ring.lineStyle(heavy ? 3.2 : 2.0, heavy ? 0xead8c2 : 0xd8c8b6, heavy ? 0.85 : 0.6);
    ring.strokeEllipse(0, 0, heavy ? 36 : 22, heavy ? 13 : 8);
    ring.setPosition(cx, cy);
    this.scene.tweens.add({
      targets: ring,
      scaleX: heavy ? 2.8 : 2.0,
      scaleY: heavy ? 2.3 : 1.75,
      alpha: 0,
      duration: heavy ? 290 : 210,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });

    const puffCount = heavy ? 7 : 4;
    for (let i = 0; i < puffCount; i++) {
      const angle = (i / puffCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const dist = (heavy ? 18 : 10) + Math.random() * (heavy ? 18 : 10);
      const puff = this.scene.add
        .circle(
          cx + Math.cos(angle) * 8,
          cy - 2 + Math.sin(angle) * 3,
          (heavy ? 4.5 : 3.0) + Math.random() * 2.5,
          0xdfd0be,
          heavy ? 0.68 : 0.48
        )
        .setDepth(cy + 4);
      this.scene.tweens.add({
        targets: puff,
        x: puff.x + Math.cos(angle) * dist,
        y: puff.y + Math.sin(angle) * (dist * 0.35) - (6 + Math.random() * 10),
        scale: heavy ? 1.85 : 1.45,
        alpha: 0,
        duration: heavy ? 270 : 200,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
  }

  protected spawnMotionAfterimage(tint = this.motionTrailTint, alpha = 0.44, durationMs = 190): void {
    if (!this.scene?.sys?.isActive() || !this.sprite.visible) return;
    const frameName = this.isSingleFrameSprite ? 0 : (this.sprite.frame?.name ?? 0);
    const ghost = this.scene.add
      .sprite(this.sprite.x, this.sprite.y, this.sprite.texture.key, frameName)
      .setOrigin(this.sprite.originX, this.sprite.originY)
      .setScale(this.sprite.scaleX, this.sprite.scaleY)
      .setFlipX(this.sprite.flipX)
      .setAngle(this.sprite.angle)
      .setTint(tint)
      .setAlpha(alpha)
      .setDepth(Math.max(1, this.sprite.depth - 1));
    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: durationMs,
      ease: 'Quad.easeOut',
      onComplete: () => ghost.destroy(),
    });
  }

  public updateBasePhysics(dtSec: number, minX: number, maxX: number): void {
    const dtMs = dtSec * 1000;
    this.motionTime += dtSec;
    this.animStateTime += dtSec;

    if (this.motionActionTimer > 0) {
      this.motionActionTimer = Math.max(0, this.motionActionTimer - dtMs);
    }
    if (this.landingSquashTimer > 0) {
      this.landingSquashTimer = Math.max(0, this.landingSquashTimer - dtMs);
    }

    // Two-stage impact flash: crisp white first, brief red hurt flash after
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dtMs;
      if (this.hitFlashTimer <= 0) {
        this.sprite.clearTint();
      } else if (this.hitFlashTimer < this.hitFlashTotalMs * 0.42 && this.hurtTimer > 0) {
        this.sprite.setTint(0xff4c5e);
      }
    }

    if (this.invulnTimer > 0) {
      this.invulnTimer -= dtMs;
      this.sprite.setAlpha(Math.floor(this.invulnTimer / 55) % 2 === 0 ? 0.45 : 1);
      if (this.invulnTimer <= 0) {
        this.sprite.setAlpha(1);
      }
    }

    if (this.hurtTimer > 0) {
      this.hurtTimer = Math.max(0, this.hurtTimer - dtMs);
    }
    if (this.knockdownTimer > 0) {
      this.knockdownTimer = Math.max(0, this.knockdownTimer - dtMs);
    }
    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dtMs);
    }

    const wasAirborne = this.z > 6 || this.wasAirborneLastTick;

    // Apply velocity
    this.x += this.vx * dtSec;
    this.groundY += this.vy * dtSec;

    // Friction on X when hurt/knocked back/stunned
    if (this.knockdownPhase === 'launch' && this.z > 0) {
      // Preserve crisp horizontal flyback arc while airborne during knockdown launch
      this.vx *= Math.pow(0.45, dtSec);
      this.vy *= Math.pow(0.2, dtSec);
    } else if (this.knockdownPhase === 'down' || this.knockdownPhase === 'getup') {
      this.vx *= Math.pow(0.03, dtSec);
      this.vy *= Math.pow(0.03, dtSec);
    } else if (this.hurtTimer > 0 || this.knockdownTimer > 0 || this.stunTimer > 0) {
      this.vx *= Math.pow(0.06, dtSec);
      this.vy *= Math.pow(0.06, dtSec);
    }

    // Z-axis jump/launch gravity
    if (this.z > 0 || this.vz !== 0) {
      this.z += this.vz * dtSec;
      this.vz -= this.gravity * dtSec;
      if (this.z <= 0) {
        this.z = 0;
        if (this.useCustomKnockdownPhysics && this.knockdownPhase === 'launch') {
          // Player knockdown bounce & ground impact is orchestrated by onKnockdownTouchdown()
          this.onKnockdownTouchdown();
        } else if (this.knockdownTimer > 0 && Math.abs(this.vz) > 180) {
          this.vz = Math.abs(this.vz) * 0.28;
        } else {
          this.vz = 0;
        }
      }
    }

    // Detect ground touchdown -> trigger landing horizontal squash + landing dust ring!
    if (
      wasAirborne &&
      this.z === 0 &&
      !this.isFloatingSprite &&
      this.knockdownTimer <= 0 &&
      this.knockdownPhase === 'none'
    ) {
      this.landingSquashTimer = 155;
      this.spawnLandingDustRing();
    }
    this.wasAirborneLastTick = this.z > 6;

    // Detect wall impact before clamping so flying foes can trigger arcade wall bounces
    if (maxX > minX) {
      if (this.x <= minX && this.vx < 0) {
        this.onArenaWallHit(-1, this.vx);
      } else if (this.x >= maxX && this.vx > 0) {
        this.onArenaWallHit(1, this.vx);
      }
    }

    // Clamp to walkable belt-scroll arena
    this.x = Phaser.Math.Clamp(this.x, minX, maxX);
    this.groundY = Phaser.Math.Clamp(this.groundY, STAGE1_CONFIG.walkMinY, STAGE1_CONFIG.walkMaxY);

    this.syncVisuals();

    // Emit procedural movement dust puffs & afterimage trails when active
    if (this.alive && this.sprite.visible) {
      const movingSpeed = Math.hypot(this.vx, this.vy);
      const isDashing = this.motionAction === 'dash';
      const isSliding = this.motionAction === 'slide';
      const isWhirl = this.motionAction === 'attack_whirlwind';
      const isDive = this.motionAction === 'attack_dive';
      const isLungeAtk =
        (this.motionAction === 'attack_heavy' ||
          this.motionAction === 'attack_thrust' ||
          this.motionAction === 'attack_stun' ||
          this.motionAction === 'enemy_lunge') &&
        Math.abs(this.vx) > 210;

      if (this.z === 0 && !this.isFloatingSprite && this.hurtTimer <= 0 && this.knockdownTimer <= 0) {
        if (isDashing) {
          this.walkDustTimer -= dtMs;
          if (this.walkDustTimer <= 0) {
            this.walkDustTimer = 44;
            this.spawnFootDustPuff(true);
          }
        } else if (movingSpeed > 42 && this.motionAction === 'walk') {
          this.walkDustTimer -= dtMs;
          if (this.walkDustTimer <= 0) {
            this.walkDustTimer = this.isQuadrupedSprite ? 140 : 185;
            this.spawnFootDustPuff(false);
          }
        } else {
          this.walkDustTimer = Math.min(this.walkDustTimer, 45);
        }
      }

      if (isDashing || isSliding || isWhirl || isDive || isLungeAtk) {
        this.motionTrailTimer -= dtMs;
        if (this.motionTrailTimer <= 0) {
          this.motionTrailTimer = isDashing ? 42 : isSliding ? 44 : isWhirl ? 48 : 52;
          const trailTint = isWhirl ? 0xff6229 : isDive ? 0xffe066 : this.motionTrailTint;
          this.spawnMotionAfterimage(trailTint, isDashing ? 0.5 : 0.42, isDashing ? 195 : 170);
        }
      } else {
        this.motionTrailTimer = 0;
      }
    }
  }

  protected onKnockdownTouchdown(): void {
    this.vz = 0;
  }

  protected onArenaWallHit(_wallDir: 1 | -1, _impactSpeedX: number): void {}

  public getKnockdownProgress(): number {
    return Phaser.Math.Clamp(this.knockdownPhaseProgress, 0, 1);
  }

  public syncVisuals(): void {
    const flipX = this.getFlipX();
    let offsetX = 0;
    let offsetY = 0;
    let scaleX = this.baseScale;
    let scaleY = this.baseScale;
    let angle = 0;

    const hasDedicatedDownFrame = !this.isSingleFrameSprite && this.hasAnim('down');

    if (this.knockdownPhase !== 'none') {
      if (hasDedicatedDownFrame) {
        // Multi-frame spritesheet has a true flat-drawn 'down' pose: avoid artificial 86-deg rotation!
        if (this.knockdownPhase === 'launch') {
          const rotP = this.knockdownBounced ? 1 : 1 - Math.pow(1 - this.knockdownPhaseProgress, 2);
          angle = this.knockdownBounced ? 0 : this.knockdownDir * Phaser.Math.Linear(14, 28, rotP);
          if (this.knockdownBounced && this.currentAnimSuffix !== 'down') {
            this.playAnim('down', true);
          }
        } else if (this.knockdownPhase === 'down') {
          if (this.currentAnimSuffix !== 'down') {
            this.playAnim('down', true);
          }
          angle = 0;
        } else if (this.knockdownPhase === 'getup') {
          const sq = Math.sin(this.knockdownPhaseProgress * Math.PI);
          scaleX = this.baseScale * (1 + 0.1 * sq);
          scaleY = this.baseScale * (1 - 0.08 * sq);
          angle = 0;
        }
      } else {
        const kdOut = computeKnockdownPose({
          phase: this.knockdownPhase,
          dir: this.knockdownDir,
          baseScale: this.baseScale,
          progress: this.knockdownPhaseProgress,
          bounced: this.knockdownBounced,
          z: this.z,
        });
        offsetX = kdOut.offsetX;
        offsetY = kdOut.offsetY;
        scaleX = kdOut.scaleX;
        scaleY = kdOut.scaleY;
        angle = kdOut.angle;
      }
    } else if (this.knockdownTimer > 120 && this.z <= 2) {
      if (hasDedicatedDownFrame) {
        if (this.currentAnimSuffix !== 'down') {
          this.playAnim('down', true);
        }
        angle = 0;
      } else {
        angle = this.facing > 0 ? -72 : 72;
      }
    } else if (this.isSingleFrameSprite) {
      // Determine effective procedural action
      let effectiveAction: FighterMotionAction = this.motionAction;
      if (this.hurtTimer > 0) {
        effectiveAction = 'hurt';
      } else if (
        effectiveAction === 'idle' &&
        (Math.abs(this.vx) > 6 || Math.abs(this.vy) > 6) &&
        this.z <= 2
      ) {
        effectiveAction = 'walk';
      }

      const out = computeSingleFrameMotion({
        action: effectiveAction,
        progress: this.getMotionProgress(),
        motionTime: this.motionTime,
        facing: this.facing,
        baseScale: this.baseScale,
        z: this.z,
        vz: this.vz,
        isFloating: this.isFloatingSprite,
        isQuadruped: this.isQuadrupedSprite,
        knockdown: this.knockdownTimer > 120,
        landingSquashRatio: this.landingSquashTimer / 155,
      });
      offsetX = out.offsetX;
      offsetY = out.offsetY;
      scaleX = out.scaleX;
      scaleY = out.scaleY;
      angle = out.angle;
    }

    // Lean away from contact during the first few hurt frames. Keep the feet anchored.
    if (!this.isSingleFrameSprite && this.knockdownPhase === 'none' && this.hitFlashTimer > 0 && this.hurtTimer > 0) {
      const impulse = Phaser.Math.Clamp(this.vx / 145, -1, 1) * this.hitFlashTimer / this.hitFlashTotalMs;
      angle += impulse * 16;
      scaleY *= 1 - Math.abs(impulse) * 0.08;
      scaleX *= 1 + Math.abs(impulse) * 0.06;
    }

    if (this.crouching && this.knockdownPhase === 'none' && this.z <= 2) {
      scaleY *= 0.74;
      scaleX *= 1.07;
      offsetY += 4;
    }

    this.sprite.setPosition(Math.round(this.x + offsetX), Math.round(this.groundY - this.z + offsetY));
    this.sprite.setFlipX(flipX);
    this.sprite.setScale(scaleX, scaleY);
    this.sprite.setAngle(angle);
    this.sprite.setDepth(this.groundY + 10);

    const zRatio = Phaser.Math.Clamp(1 - this.z / 280, 0.35, 1);
    const shadowY = this.isExternalSprite ? Math.round(this.groundY) : Math.round(this.groundY + 1);
    const shadowScaleX =
      this.knockdownPhase === 'down'
        ? this.shadowBaseScale * 1.38
        : this.knockdownPhase === 'launch' && this.knockdownBounced
          ? this.shadowBaseScale * 1.25 * zRatio
          : this.shadowBaseScale * zRatio;
    const shadowScaleY =
      this.knockdownPhase === 'down' ? this.shadowBaseScale * 0.86 : this.shadowBaseScale * zRatio;
    this.shadow
      .setPosition(Math.round(this.x + (this.knockdownPhase === 'down' ? this.knockdownDir * 8 : 0)), shadowY)
      .setScale(shadowScaleX, shadowScaleY)
      .setDepth(this.groundY - 1);
  }

  public destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
