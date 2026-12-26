import Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';
import { ProjectileArt, projectileTint } from '../graphics/fx/ProjectileArt';
import { CARMILLA_WEB, isCarmillaWeb, type CarmillaWebSkin } from '../graphics/fx/CarmillaWeb';
import { ProjectileZone, holyFire, oilFire, sanctuary } from '../graphics/fx/ProjectileZone';
import { HOUND_ORB, webSize } from '../systems/EnemyTactics';

export type ProjectileKind =
  | 'dagger'
  | 'silver_bolt'
  | 'holy_orb'
  | 'holy_flask'
  | 'oil_flask'
  | 'trap_arrow'
  | 'cultist_orb'
  | 'cultist_soul'
  | 'boss_shockwave'
  | 'soul_orb'
  | 'cursed_coin'
  | 'blood_wave'
  | 'magma_web'
  | 'lava_wave'
  | 'magma_orb'
  | 'storm_bolt'
  | 'eclipse_slash';

// Caster-specific variants keep the base projectile's collision and status rules.
export type ProjectileSkin = 'hound_orb' | 'lich_skull' | 'ossian_skull' | 'carmilla_wave' | 'ignis_wave' | 'ignis_orb'
  | 'ashvael_slash' | CarmillaWebSkin;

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
  private forgeTriggered = false;
  private webArc?: {
    time: number; duration: number; rise: number; startZ: number;
    target?: { x: number; groundY: number };
  };
  private houndFlight?: { time: number; startX: number; startVx: number; baseDamage: number };

  // hitSet also includes guards and immune targets. Only a damaging hit can spend this effect.
  public claimForgeEffect(): 'flame_crossbow' | 'phoenix_reliquary' | undefined {
    if (this.forgeTriggered || !this.fromPlayer || this.reflected || !this.active) return;
    const gear = this.ownerPlayer?.ignisGear;
    if ((gear === 'flame_crossbow' && this.kind === 'silver_bolt') ||
        (gear === 'phoenix_reliquary' && this.kind === 'holy_orb')) {
      this.forgeTriggered = true;
      return gear;
    }
  }

  // The lava spider's two nets spread at a constant speed.
  public lobWeb(range: number): void {
    this.webArc = { time: 0, duration: range / Math.abs(this.vx), rise: 52 + 0.28 * range, startZ: this.z };
    this.sync(0);
  }

  // Carmilla's cast always lasts one beat, even straight up or across lanes.
  public lobCarmillaWeb(targetX: number, targetY: number): void {
    const { duration, rise } = CARMILLA_WEB;
    this.vx = (targetX - this.x) / duration;
    this.vy = (targetY - this.groundY) / duration;
    this.lifeMs = Math.max(this.lifeMs, duration * 1000 + 1);
    this.webArc = { time: 0, duration, rise, startZ: this.z, target: { x: targetX, groundY: targetY } };
    this.sync(0);
  }

  public get webProgress(): number | undefined {
    return this.webArc && this.webArc.time / this.webArc.duration;
  }

  public get webLanded(): boolean {
    const arc = this.webArc;
    return !!arc?.target && arc.time >= arc.duration;
  }

  // Check the cast net's final footprint, not its shadow high above the belt.
  // Heroes under it must not get snagged a frame before it burns on landing.
  public landsInOil(pools: readonly HolyFirePool[]): boolean {
    const arc = this.webArc;
    if (!arc || arc.target || this.inflictsPoison || arc.time < arc.duration * 0.5) return false;
    const remaining = arc.duration - arc.time;
    const x = this.x + this.vx * remaining, gy = this.groundY + this.vy * remaining;
    const { width, height } = webSize(1);
    return pools.some(pool => pool.active && pool.variant === 'oil' && pool.lifeMs > remaining * 1000 &&
      Math.hypot((x - pool.x) / (pool.radiusX + width / 2), (gy - pool.groundY) / (pool.radiusY + height / 2)) <= 1);
  }

  public overlapsCarmillaWeb(x: number, groundY: number, feetZ: number, height: number): boolean {
    const arc = this.webArc;
    // Only the low falling silk can bind the player. A jump clears even the
    // thickest knots, and the final frame remains hittable at ground level.
    if (!this.active || !arc?.target || arc.time < arc.duration * 0.5 ||
      this.z > 42 || feetZ > this.z + 7 || feetZ + height < this.z - 7) return false;
    // Test the marked landing area. Using the moving centre while descending
    // would clip a hero who already escaped through the near edge.
    const dx = (x - arc.target.x) / CARMILLA_WEB.radiusX;
    const dy = (groundY - arc.target.groundY) / CARMILLA_WEB.radiusY;
    return dx * dx + dy * dy <= 1;
  }

  public get isMagic(): boolean {
    return (
      this.kind !== 'dagger' &&
      this.kind !== 'silver_bolt' &&
      this.kind !== 'oil_flask' &&
      this.kind !== 'trap_arrow'
    );
  }

  public get inflictsBurn(): boolean {
    // Venom uses the same projectile shape as a magma web.
    return !this.inflictsPoison && !isCarmillaWeb(this.skin) && (this.weaponBurnDamage > 0 || this.kind === 'magma_web' || this.kind === 'magma_orb' ||
      this.kind === 'lava_wave' || this.kind === 'boss_shockwave');
  }

  public get inflictsSlow(): boolean {
    return this.kind === 'magma_web' && !this.inflictsPoison && !isCarmillaWeb(this.skin);
  }

  public get impactTint(): number | undefined {
    return projectileTint(this.skin ?? (this.kind === 'magma_web' && this.inflictsPoison ? 'venom_web' : this.kind));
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

  public parryWithSunShield(hero: import('./Player').Player): boolean {
    if (!this.active || this.fromPlayer || hero.ignisGear !== 'sun_shield' ||
        !hero.guarding || this.vx * hero.facing >= 0 || this.kind === 'magma_web' ||
        this.kind === 'boss_shockwave' || this.kind === 'lava_wave') return false;
    hero.ignisGear = 'spent_shield';
    this.fromPlayer = true;
    this.ownerPlayer = hero;
    this.reflected = false;
    this.houndFlight = undefined; // Don't snap back to the hound's acceleration curve.
    this.vx *= -1;
    this.vy *= -1;
    this.vz = 0;
    this.piercing = false;
    this.hitSet.clear();
    this.lifeMs = Math.max(this.lifeMs, 2000);
    this.sprite.setTint(0xffe47e);
    this.sync(0);
    return true;
  }

  public overlapsHeroHeight(feetZ: number, height: number): boolean {
    if (this.webProgress !== undefined) {
      const radius = webSize(this.webProgress).height / 2;
      return this.z + radius >= feetZ && this.z - radius <= feetZ + height;
    }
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
    undeadBonus = 1.0,
    public readonly skin?: ProjectileSkin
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
    if (skin === 'hound_orb') {
      this.houndFlight = { time: 0, startX: x, startVx: vx, baseDamage: damage };
    }

    this.art = new ProjectileArt(scene, skin ?? kind, x, groundY, z);
    this.sprite = this.art.sprite;
    this.shadow = this.art.shadow;
    if (skin === 'ashvael_slash') this.sprite.setRotation(Math.atan2(vy, Math.abs(vx)) * Math.sign(vx));
    if (kind === 'silver_bolt' && vz < -20) {
      // Tilt angled downward air crossbow bolt
      this.sprite.setAngle(vx >= 0 ? 28 : -28);
    }
    this.sync(0);
  }

  public update(
    dtSec: number,
    onHolyFlaskLand?: (x: number, groundY: number) => void,
    onOilFlaskLand?: (x: number, groundY: number) => void,
    onWebLand?: (x: number, groundY: number) => void
  ): void {
    if (!this.active) return;
    const arc = this.webArc;
    if (arc) dtSec = Math.min(dtSec, arc.duration - arc.time);
    this.lifeMs -= dtSec * 1000;
    if (this.lifeMs <= 0) {
      this.destroy();
      return;
    }

    const flight = this.houndFlight;
    if (flight) {
      flight.time += dtSec;
      const { rampSec, maxSpeedMult, maxDamageMult } = HOUND_ORB;
      const accelerating = Math.min(flight.time, rampSec);
      const progress = accelerating / rampSec;
      this.vx = flight.startVx * (1 + (maxSpeedMult - 1) * progress);
      // Summed frame deltas can put a half point just below the rounding boundary.
      const damage = flight.baseDamage * (1 + (maxDamageMult - 1) * progress);
      this.damage = Math.round(damage + 1e-9);
      // Integrate the ramp at its mean velocity, then coast at the cap.
      // This also handles a frame that straddles the end of the ramp.
      this.x = flight.startX + (flight.startVx + this.vx) * 0.5 * accelerating
        + this.vx * (flight.time - accelerating);
    } else {
      this.x += this.vx * dtSec;
    }
    this.groundY += this.vy * dtSec;
    if (arc) {
      // Exact parabola over a fixed flight time, independent of frame rate.
      arc.time += dtSec;
      const t = arc.time / arc.duration;
      this.z = (1 - t) * (arc.startZ + 4 * arc.rise * t);
      if (arc.target && arc.duration - arc.time < 1e-9) {
        // The scene must resolve every hero at the exact landing point before
        // retiring the net. Never trigger the lava spider's fire burst here.
        arc.time = arc.duration;
        this.x = arc.target.x;
        this.groundY = arc.target.groundY;
        this.z = 0;
      } else if (arc.time >= arc.duration) {
        onWebLand?.(this.x, this.groundY);
        this.destroy();
        return;
      }
    } else if (this.kind === 'holy_flask' || this.kind === 'oil_flask') {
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
    } else if (this.kind === 'silver_bolt' && this.vz !== 0) {
      this.z += this.vz * dtSec;
      if (this.z <= 2) {
        this.destroy();
        return;
      }
    } else if ((this.kind === 'magma_orb' && !this.skin) ||
      this.kind === 'magma_web' || this.kind === 'holy_orb' || this.kind === 'cursed_coin') {
      this.sprite.angle += (this.kind === 'cursed_coin' ? 440 : this.kind === 'holy_orb' ? 320 : 240) * dtSec;
    }

    this.sync(dtSec);
  }

  private sync(dtSec: number): void {
    this.art.sync(dtSec, this.x, this.groundY, this.z, this.vx, this.fromPlayer, this.inflictsPoison, this.webProgress);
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
    variant: 'holy' | 'oil' = 'holy',
    public readonly fromAxe = false
  ) {
    this.x = x;
    this.groundY = groundY;
    this.variant = variant;
    const spec = variant === 'oil' ? oilFire : holyFire;
    this.radiusX = spec.radiusX;
    this.radiusY = spec.radiusY;
    this.lifeMs = fromAxe ? 1200 : spec.duration;
    this.tickIntervalMs = fromAxe ? 400 : variant === 'oil' ? 240 : 280;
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
