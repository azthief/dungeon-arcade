import { BeamHits, type Beam } from '../systems/BeamHits';
import { BossArtwork } from '../graphics/boss/BossArtwork';
import type { BossPose } from '../graphics/boss/Pose';
import Phaser from 'phaser';
import { RegularEnemyType } from '../types/game';
import { Fighter } from './Fighter';
import { Player } from './Player';
import type { Projectile, ProjectileKind, ProjectileSkin } from './Projectile';
import type { CarmillaWebTarget } from '../systems/BossTactics';
import type { AttackElement } from '../systems/ElementalResistance';

export type TelegraphStrikeStyle =
  | 'crimson_lightning'
  | 'gale_lightning'
  | 'cursed_bolt'
  | 'blood_drain'
  | 'molten_drop'
  | 'fire_blast'
  | 'falling_rock'
  | 'eclipse_meteor';

export interface BossCallbacks {
  getAliveHeroes?: () => Player[];
  onPetrify?: (hero: Player, damage: number) => void;
  onAwakenStatues?: () => void;
  onCoreShard?: (x: number, groundY: number) => void;
  clipEyeBeam?: (beam: Extract<Beam, { kind: 'eye' }>) => Extract<Beam, { kind: 'eye' }>;
  beforePhase2?: (boss: BossBase, enter: () => void) => void;
  onPhase2Awaken: (boss: BossBase) => void;
  onPhase3Awaken?: (boss: BossBase) => void;
  onBossMeleeHit: (damage: number, knockbackX: number, launchZ: number, magic?: boolean) => void;
  onBossTargetHit?: (hero: Player, damage: number, knockbackX: number, launchZ: number, sourceX: number, magic?: boolean) => void;
  onSpawnProjectile: (
    kind: ProjectileKind,
    x: number,
    groundY: number,
    z: number,
    vx: number,
    vy: number,
    damage: number,
    lifeMs?: number,
    skin?: ProjectileSkin
  ) => void;
  onSpawnTelegraphStrike: (
    x: number,
    groundY: number,
    damage: number,
    style: TelegraphStrikeStyle,
    delayMs?: number,
    radiusX?: number,
    radiusY?: number,
    onHitPlayer?: () => void
  ) => void;
  onSummonMinion: (type: RegularEnemyType, x: number, groundY: number) => void;
  onSpawnAfterimage?: (
    x: number,
    y: number,
    flipX: boolean,
    textureKey: string,
    frameIndex: number,
    tint: number
  ) => void;
  onCameraShake: (durationMs: number, intensity: number) => void;
  onFloatingText?: (x: number, y: number, text: string, color: string) => void;
  onBossAttackSlash?: (boss: BossBase, style: 'blade' | 'heavy', color: number) => void;
  onBossImpactVfx?: (event: import('../graphics/fx/BossImpacts').BossBurstEffect) => void;
  onBossBeam?: (beam: Beam, hits: BeamHits, nowMs: number, damage: number, knockX: number, launchZ: number) => void;
  onInflictPlayerPoison?: (target: Player, durationMs?: number) => void;
  onCarmillaWeb?: (source: BossBase, target: CarmillaWebTarget, damage: number) => Projectile;
  onSpawnPoisonProjectile?: (
    kind: ProjectileKind,
    x: number,
    groundY: number,
    z: number,
    vx: number,
    vy: number,
    damage: number,
    lifeMs?: number
  ) => void;
  onRequestTrueFinalTransform?: (boss: BossBase) => void;
}

const markerHeight: Partial<Record<BossPose['kind'], number>> = {
  archdemon: 245, ignis: 285, mimic: 126, vesper: 253, crimson_dragon: 268, arachne: 145, lich: 198,
  minotaur: 181, gargoyle: 173, griffin: 181, chimera: 177, corona: 186, malakor: 180,
};

export abstract class BossBase extends Fighter {
  protected readonly beamHits = new BeamHits();
  public abstract readonly displayNameKo: string;
  public abstract readonly displayNameEn: string;
  public abstract readonly phase2BannerKo: string;
  public abstract readonly phase2LabelKo: string;
  public readonly phase3BannerKo?: string;
  public readonly phase3LabelKo?: string;
  public abstract readonly hudBarColorPhase1: number;
  public abstract readonly hudBarColorPhase2: number;
  public readonly hudBarColorPhase3?: number;
  public abstract readonly hudBorderColor: number;

  public phase: 1 | 2 | 3 = 1;
  public phase2Pending = false;

  // The triggering hit still counts, but the new form, attacks and sounds
  // only start when the cut-in ends. Ignore reentrant hits from this frame.
  protected beginPhase2(callbacks: BossCallbacks, enter: () => void): void {
    if (this.phase !== 1 || this.phase2Pending) return;
    if (!callbacks.beforePhase2) return enter();
    this.phase2Pending = true;
    callbacks.beforePhase2(this, () => {
      if (!this.phase2Pending) return;
      this.phase2Pending = false;
      if (this.alive && this.phase === 1) enter();
    });
  }

  public scoreValue = 3000;
  public magicImmune = false;
  public elementalResistances: readonly AttackElement[] = [];
  protected stunGfx: Phaser.GameObjects.Graphics;
  protected stunOrbitTime = 0;
  protected static readonly GUARD_DURATION_MS = 440;
  protected guardMs = 0;
  protected guardCooldownMs = 0;

  constructor(
    scene: Phaser.Scene,
    textureKey: string,
    x: number,
    groundY: number,
    maxHp: number,
    shadowScale = 1.55
  ) {
    super(scene, textureKey, x, groundY, maxHp, shadowScale);
    this.trailDelayMs = 360;
    this.deathTrailDelayMs = 260;
    this.trailDecayPerSec = 0.58;
    this.trailEaseFactor = 1.5;
    this.motionTrailTint = 0xff2e5c;
    this.stunGfx = scene.add.graphics().setDepth(3200);
  }

  public override playAnim(suffix: string, ignoreIfPlaying = true): void {
    super.playAnim(suffix, ignoreIfPlaying);
    // Give bosses heavier, grander 3-stage strike timings when falling back to single-frame PNG sprites
    if (this.isSingleFrameSprite) {
      if (suffix === 'attack3') {
        this.setMotionAction('attack_heavy', 380);
      } else if (suffix === 'attack2') {
        this.setMotionAction('attack_thrust', 310);
      } else if (suffix === 'attack1') {
        this.setMotionAction('attack_h1', 300);
      } else if (suffix === 'guard') {
        this.setMotionAction('windup', 380);
      }
    }
  }

  public applyStun(durationMs: number): boolean {
    if (this.isInvulnerable()) return false;
    this.guardMs = 0;
    this.stunTimer = Math.max(this.stunTimer, durationMs);
    this.playAnim('hurt', false);
    return true;
  }

  // Decide before contact, once per reaction window. Turning or striking the
  // exposed back is possible because facing stays locked for the whole guard.
  protected updateGuard(dtMs: number, player: Player, canBrace: boolean): boolean {
    this.guardCooldownMs = Math.max(0, this.guardCooldownMs - dtMs);
    this.guardMs = Math.max(0, this.guardMs - dtMs);
    if (!canBrace || this.stunTimer > 0 || this.hurtTimer > 0) {
      this.guardMs = 0;
      return false;
    }
    if (this.guardMs > 0) return true;
    const dx = player.x - this.x;
    if (this.guardCooldownMs || Math.abs(dx) > 285 || Math.abs(player.groundY - this.groundY) > 52) return false;
    const attacking = player.attackTimer > 0 && !player.attackHitFired && dx * player.facing < 0;
    this.guardCooldownMs = 850;
    if (Math.random() >= (attacking ? 0.42 : 0.16)) return false;
    this.guardCooldownMs = 3200;
    this.guardMs = BossBase.GUARD_DURATION_MS;
    this.vx = this.vy = 0;
    this.facing = dx >= 0 ? 1 : -1;
    this.playAnim('guard', false);
    return true;
  }

  public get guarding(): boolean {
    return this.guardMs > 0;
  }

  public get countering(): boolean {
    return false;
  }

  public tryGuard(hitDirX: number, _melee: boolean): 'guard' | 'perfect' | undefined {
    if (!this.guardMs || this.stunTimer > 0 || this.hurtTimer > 0 || this.isInvulnerable()) return;
    if (hitDirX * this.facing < 0) return 'guard';
  }

  // Track the visible head rather than the transparent margins for weapons and wings.
  public getLabelY(): number {
    const kind = this.getArtPose()?.kind;
    const height = kind ? markerHeight[kind] ?? 165 : this.getDisplayHeight() + 18;
    // Keep the number below the HUD for airborne and oversized forms.
    return Math.max(160, this.groundY - this.z - height);
  }

  protected renderBossStunVisuals(dtSec: number): void {
    if (!this.stunGfx.active) return;
    this.stunGfx.clear();
    if (!this.alive || this.stunTimer <= 0) return;
    this.stunOrbitTime += dtSec;
    const cx = Math.round(this.x);
    const cy = Math.round(this.getLabelY());
    this.stunGfx.lineStyle(2, 0xffe46b, 0.65);
    this.stunGfx.strokeEllipse(cx, cy, 48, 14);
    for (let i = 0; i < 4; i++) {
      const a = this.stunOrbitTime * 7.2 + (i * Math.PI * 2) / 4;
      const sx = cx + Math.cos(a) * 24;
      const sy = cy + Math.sin(a) * 7;
      this.stunGfx.fillStyle(i % 2 === 0 ? 0xffe866 : 0x7ef2ff, 0.98);
      this.stunGfx.fillCircle(sx, sy, 3.8);
      this.stunGfx.fillStyle(0xffffff, 0.95);
      this.stunGfx.fillCircle(sx, sy, 1.6);
    }
  }

  private artwork?: BossArtwork;

  public getArtPose(): BossPose | undefined {
    return undefined;
  }

  public syncArtwork(): void {
    const pose = this.getArtPose();
    if (pose) this.artwork ??= new BossArtwork(this.scene);
    this.artwork?.sync(this, pose, this.sprite.alpha);
  }

  public override destroy(): void {
    this.artwork?.destroy();
    this.stunGfx.destroy();
    super.destroy();
  }

  /**
   * Returns active hittable targets for melee & projectile collision.
   * Multi-part or giant non-humanoid bosses override this to expose fists, core, or wide bodies.
   */
  public getHitTargets(): Array<{
    x: number;
    groundY: number;
    rx: number;
    ry: number;
    partId?: string;
    damageMult?: number;
  }> {
    return [{ x: this.x, groundY: this.groundY, rx: 46, ry: 34 }];
  }

  /**
   * Optional part-aware damage handler (defaults to standard takeDamage).
   */
  public takePartDamage(
    _partId: string | undefined,
    amount: number,
    dirX: number,
    knockbackX: number,
    launchZ: number
  ): boolean {
    return this.takeDamage(amount, dirX, knockbackX, launchZ);
  }

  public onMagicBlocked(): void {
    // Subclasses like Beholder Ossian can flash an anti-magic barrier
  }

  public isStoneGuarding(): boolean {
    return false;
  }

  public abstract isInvulnerable(): boolean;
  public abstract takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number): boolean;
  public abstract updateBoss(
    dtSec: number,
    player: Player,
    minX: number,
    maxX: number,
    activeMinionCount?: number
  ): void;
}
