import Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';
import { ProjectileArt } from '../graphics/fx/ProjectileArt';
import { ProjectileZone, holyFire, oilFire, sanctuary } from '../graphics/fx/ProjectileZone';

export type ProjectileKind =
  | 'dagger'
  | 'silver_bolt'
  | 'holy_orb'
  | 'holy_flask'
  | 'oil_flask'
  | 'war_hammer'
  | 'trap_arrow'
  | 'cultist_orb'
  | 'cultist_soul'
  | 'boss_shockwave'
  | 'soul_orb'
  | 'blood_wave'
  | 'magma_web'
  | 'lava_wave'
  | 'magma_orb'
  | 'storm_bolt'
  | 'eclipse_slash';

export class Projectile {
  private readonly art: ProjectileArt;
  public sprite: Phaser.GameObjects.Sprite;
  public shadow: Phaser.GameObjects.Image;
  public kind: ProjectileKind;
  public fromPlayer: boolean;
  public x: number;
  public groundY: number;
  public z: number;
  public vx: number;
  public vy: number;
  public vz: number;
  public damage: number;
  public lifeMs: number;
  public active = true;
  public piercing: boolean;
  public undeadBonus: number;
  public inflictsPoison = false;
  public weaponBurnDamage = 0;
  public reflected = false;
  public ownerPlayer?: import('./Player').Player;
  public hitSet = new Set<object>();

  public get isMagic(): boolean {
    return (
      this.kind !== 'dagger' &&
      this.kind !== 'silver_bolt' &&
      this.kind !== 'war_hammer' &&
      this.kind !== 'oil_flask' &&
      this.kind !== 'trap_arrow'
    );
  }

  public get inflictsBurn(): boolean {
    // Venom uses the same projectile shape as a magma web.
    return !this.inflictsPoison && (this.weaponBurnDamage > 0 || this.kind === 'magma_web' || this.kind === 'magma_orb' ||
      this.kind === 'lava_wave' || this.kind === 'boss_shockwave');
  }

  public get inflictsSlow(): boolean {
    return this.kind === 'magma_web' && !this.inflictsPoison;
  }

  public reflect(shooter: { x: number; groundY: number }, mirrorShield: boolean): void {
    this.fromPlayer = false;
    this.reflected = true;
    if (mirrorShield && this.kind === 'silver_bolt' && this.vz < 0) {
      // Reverse the full flight vector at contact, including lane drift. The
      // returned shot passes through the launch position, even if Sylvia moved.
      this.vx = -this.vx;
      this.vy = -this.vy;
      this.vz = -this.vz;
    } else {
      const dx = shooter.x - this.x;
      const dy = shooter.groundY - this.groundY;
      const distance = Math.max(1, Math.hypot(dx, dy));
      this.vx = dx / distance * 560;
      this.vy = dy / distance * 560;
      this.vz = 0;
      this.z = 30;
      this.sprite.setAngle(0);
    }
    this.damage = Math.max(14, Math.round(this.damage * 0.9));
    this.lifeMs = Math.max(this.lifeMs, 1800);
    this.hitSet.clear();
    this.sprite.setFlipX(this.vx < 0).setTint(0x9cf8ff);
  }

  public overlapsHeroHeight(feetZ: number, height: number): boolean {
    if (this.reflected && this.kind === 'silver_bolt' && this.vz > 0) {
      return this.z >= feetZ - 10 && this.z <= feetZ + height + 10;
    }
    return feetZ < (this.kind === 'boss_shockwave' || this.kind === 'lava_wave' ? 32 : 62);
  }

  constructor(
    scene: Phaser.Scene,
    kind: ProjectileKind,
    fromPlayer: boolean,
    x: number,
    groundY: number,
    z: number,
    vx: number,
    vz: number,
    damage: number,
    lifeMs = 1500,
    piercing = false,
    vy = 0,
    undeadBonus = 1.0
  ) {
    this.kind = kind;
    this.fromPlayer = fromPlayer;
    this.x = x;
    this.groundY = groundY;
    this.z = z;
    this.vx = vx;
    this.vy = vy;
    this.vz = vz;
    this.damage = damage;
    this.lifeMs = lifeMs;
    this.piercing = piercing;
    this.undeadBonus = undeadBonus;

    this.art = new ProjectileArt(scene, kind, x, groundY, z);
    this.sprite = this.art.sprite;
    this.shadow = this.art.shadow;
    if (kind === 'silver_bolt' && vz < -20) {
      // Tilt angled downward air crossbow bolt
      this.sprite.setAngle(vx >= 0 ? 28 : -28);
    }
    this.sync(0);
  }

  public update(
    dtSec: number,
    onHolyFlaskLand?: (x: number, groundY: number) => void,
    onOilFlaskLand?: (x: number, groundY: number) => void
  ): void {
    if (!this.active) return;
    this.lifeMs -= dtSec * 1000;
    if (this.lifeMs <= 0) {
      this.destroy();
      return;
    }

    this.x += this.vx * dtSec;
    this.groundY += this.vy * dtSec;
    if (this.kind === 'holy_flask' || this.kind === 'oil_flask') {
      this.z += this.vz * dtSec;
      this.vz -= (this.kind === 'oil_flask' ? 960 : 980) * dtSec;
      this.sprite.angle += (this.kind === 'oil_flask' ? 480 : 460) * dtSec;
      if (this.z <= 0) {
        this.z = 0;
        soundEngine.playHolyWater();
        if (this.kind === 'oil_flask') onOilFlaskLand?.(this.x, this.groundY);
        else onHolyFlaskLand?.(this.x, this.groundY);
        this.destroy();
        return;
      }
    } else if (this.kind === 'war_hammer') {
      this.sprite.angle += (this.vx >= 0 ? 780 : -780) * dtSec;
    } else if (this.kind === 'silver_bolt' && this.vz !== 0) {
      this.z += this.vz * dtSec;
      if (this.z <= 2) {
        this.destroy();
        return;
      }
    } else if (this.kind === 'magma_orb' || this.kind === 'magma_web' || this.kind === 'holy_orb') {
      this.sprite.angle += (this.kind === 'holy_orb' ? 320 : 240) * dtSec;
    }

    this.sync(dtSec);
  }

  private sync(dtSec: number): void {
    this.art.sync(dtSec, this.x, this.groundY, this.z, this.vx, this.fromPlayer, this.inflictsPoison);
  }

  public destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.art.destroy();
  }
}

/**
 * Burning ground fire pool:
 * - 'holy': Holy Water (3.5s AoE DoT, bonus vs undead, cleanses grounded allies)
 * - 'oil': Burning Oil Flask (4.2s wider rapid fire DoT, physical/fire so it melts magic-immune bosses)
 */
export class HolyFirePool {
  public x: number;
  public groundY: number;
  public radiusX: number;
  public radiusY: number;
  public lifeMs: number;
  public tickTimer = 0;
  public active = true;
  public readonly variant: 'holy' | 'oil';
  private readonly tickIntervalMs: number;
  private readonly art: ProjectileZone;

  constructor(
    scene: Phaser.Scene,
    x: number,
    groundY: number,
    public readonly owner?: import('./Player').Player,
    variant: 'holy' | 'oil' = 'holy'
  ) {
    this.x = x;
    this.groundY = groundY;
    this.variant = variant;
    const spec = variant === 'oil' ? oilFire : holyFire;
    this.radiusX = spec.radiusX;
    this.radiusY = spec.radiusY;
    this.lifeMs = spec.duration;
    this.tickIntervalMs = variant === 'oil' ? 240 : 280;
    this.art = new ProjectileZone(scene, x, groundY, variant);
  }

  public touchesGround(actor: { x: number; groundY: number; z: number }): boolean {
    if (!this.active || actor.z > 2) return false;
    const dx = (actor.x - this.x) / this.radiusX;
    const dy = (actor.groundY - this.groundY) / this.radiusY;
    return dx * dx + dy * dy <= 1;
  }

  public update(dtSec: number, onTick: (x: number, groundY: number, rx: number, ry: number) => void): void {
    if (!this.active) return;
    this.lifeMs -= dtSec * 1000;
    this.tickTimer -= dtSec * 1000;
    if (this.lifeMs <= 0) {
      this.destroy();
      return;
    }
    if (this.tickTimer <= 0) {
      this.tickTimer = this.tickIntervalMs;
      onTick(this.x, this.groundY, this.radiusX, this.radiusY);
    }

    this.art.sync(this.lifeMs);
  }

  public destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.art.destroy();
  }
}

/**
 * Cleric Turn Undead Sanctuary Magic Circle (3.5s duration):
 * - Continuously damages enemies inside & pushes back undead
 * - Continuously heals the player (+6 HP/s = +3 HP every 500ms) while standing inside
 */
export class SanctuaryZone {
  public x: number;
  public groundY: number;
  public radiusX = sanctuary.radiusX;
  public radiusY = sanctuary.radiusY;
  public lifeMs = sanctuary.duration;
  public damageTickTimer = 0;
  public healTickTimer = 250;
  public active = true;
  private readonly art: ProjectileZone;
  public readonly baseDamage: number;

  constructor(scene: Phaser.Scene, x: number, groundY: number, baseDamage: number) {
    this.x = x;
    this.groundY = groundY;
    this.baseDamage = baseDamage;
    this.art = new ProjectileZone(scene, x, groundY, true);
  }

  public containsPoint(px: number, pGroundY: number): boolean {
    const dx = (px - this.x) / this.radiusX;
    const dy = (pGroundY - this.groundY) / this.radiusY;
    return dx * dx + dy * dy <= 1.05;
  }

  public update(
    dtSec: number,
    onDamageTick: (zone: SanctuaryZone) => void,
    onHealTick: (zone: SanctuaryZone) => void
  ): void {
    if (!this.active) return;
    const dtMs = dtSec * 1000;
    this.lifeMs -= dtMs;
    this.damageTickTimer -= dtMs;
    this.healTickTimer -= dtMs;

    if (this.lifeMs <= 0) {
      this.destroy();
      return;
    }

    if (this.damageTickTimer <= 0) {
      this.damageTickTimer = 380;
      onDamageTick(this);
    }
    if (this.healTickTimer <= 0) {
      this.healTickTimer = 500; // +3 HP every 500ms = +6 HP/sec
      onHealTick(this);
    }

    this.art.sync(this.lifeMs);
  }

  public destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.art.destroy();
  }
}
