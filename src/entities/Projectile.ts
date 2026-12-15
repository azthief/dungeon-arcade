import Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';

export type ProjectileKind =
  | 'dagger'
  | 'silver_bolt'
  | 'holy_orb'
  | 'holy_flask'
  | 'cultist_orb'
  | 'boss_shockwave'
  | 'soul_orb'
  | 'blood_wave'
  | 'magma_web'
  | 'lava_wave'
  | 'magma_orb'
  | 'storm_bolt'
  | 'eclipse_slash';

export class Projectile {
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
  public reflected = false;
  public ownerPlayer?: import('./Player').Player;
  public hitSet = new Set<object>();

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

    const texMap: Record<ProjectileKind, string> = {
      dagger: 'proj_dagger',
      silver_bolt: 'proj_silver_bolt',
      holy_orb: 'proj_holy_orb',
      holy_flask: 'proj_holy_flask',
      cultist_orb: 'proj_cultist_orb',
      boss_shockwave: 'proj_shockwave',
      soul_orb: 'proj_soul_orb',
      blood_wave: 'proj_blood_wave',
      magma_web: 'proj_magma_web',
      lava_wave: 'proj_lava_wave',
      magma_orb: 'proj_magma_orb',
      storm_bolt: 'proj_storm_bolt',
      eclipse_slash: 'proj_eclipse_slash',
    };

    this.shadow = scene.add.image(x, groundY, 'fx_shadow').setScale(0.45).setAlpha(0.5);
    this.sprite = scene.add.sprite(x, groundY - z, texMap[kind]);
    this.sprite.setFlipX(vx < 0);
    if (kind === 'boss_shockwave' || kind === 'lava_wave') {
      this.sprite.setScale(1.48);
    } else if (kind === 'eclipse_slash') {
      this.sprite.setScale(1.52);
    } else if (kind === 'blood_wave') {
      this.sprite.setScale(1.35);
    } else if (kind === 'soul_orb' || kind === 'magma_orb' || kind === 'holy_orb' || kind === 'storm_bolt') {
      this.sprite.setScale(1.24);
    } else if (kind === 'magma_web') {
      this.sprite.setScale(1.05);
    } else if (kind === 'silver_bolt' && vz < -20) {
      // Tilt angled downward air crossbow bolt
      this.sprite.setAngle(vx >= 0 ? 28 : -28);
    }
    this.sync();
  }

  public update(dtSec: number, onHolyFlaskLand?: (x: number, groundY: number) => void): void {
    if (!this.active) return;
    this.lifeMs -= dtSec * 1000;
    if (this.lifeMs <= 0) {
      this.destroy();
      return;
    }

    this.x += this.vx * dtSec;
    this.groundY += this.vy * dtSec;
    if (this.kind === 'holy_flask') {
      this.z += this.vz * dtSec;
      this.vz -= 980 * dtSec;
      this.sprite.angle += 460 * dtSec;
      if (this.z <= 0) {
        this.z = 0;
        soundEngine.playHolyWater();
        onHolyFlaskLand?.(this.x, this.groundY);
        this.destroy();
        return;
      }
    } else if (this.kind === 'silver_bolt' && this.vz !== 0) {
      this.z += this.vz * dtSec;
      if (this.z <= 2) {
        this.destroy();
        return;
      }
    } else if (
      this.kind === 'cultist_orb' ||
      this.kind === 'soul_orb' ||
      this.kind === 'magma_orb' ||
      this.kind === 'magma_web' ||
      this.kind === 'holy_orb'
    ) {
      this.sprite.angle += (this.kind === 'holy_orb' ? 320 : 240) * dtSec;
    }

    this.sync();
  }

  private sync(): void {
    this.sprite.setPosition(Math.round(this.x), Math.round(this.groundY - this.z));
    this.sprite.setDepth(this.groundY + 12);
    this.shadow.setPosition(Math.round(this.x), Math.round(this.groundY + 2)).setDepth(this.groundY - 1);
  }

  public destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.sprite.destroy();
    this.shadow.destroy();
  }
}

/**
 * Burning Holy Water ground fire pool (3.5s AoE DoT, bonus vs undead).
 */
export class HolyFirePool {
  public x: number;
  public groundY: number;
  public radiusX = 68;
  public radiusY = 30;
  public lifeMs = 3500;
  public tickTimer = 0;
  public active = true;
  private gfx: Phaser.GameObjects.Graphics;
  private time = 0;

  constructor(scene: Phaser.Scene, x: number, groundY: number) {
    this.x = x;
    this.groundY = groundY;
    this.gfx = scene.add.graphics().setDepth(groundY - 2);
  }

  public update(dtSec: number, onTick: (x: number, groundY: number, rx: number, ry: number) => void): void {
    if (!this.active) return;
    this.time += dtSec;
    this.lifeMs -= dtSec * 1000;
    this.tickTimer -= dtSec * 1000;
    if (this.lifeMs <= 0) {
      this.destroy();
      return;
    }
    if (this.tickTimer <= 0) {
      this.tickTimer = 280;
      onTick(this.x, this.groundY, this.radiusX, this.radiusY);
    }

    const alpha = Math.min(1, this.lifeMs / 700);
    this.gfx.clear();
    // Outer blue holy flame ellipse
    this.gfx.fillStyle(0x1f7ae0, 0.35 * alpha);
    this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 2);
    // Flickering inner holy flames
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + this.time * 2.4;
      const fx = this.x + Math.cos(a) * (this.radiusX * 0.62);
      const fy = this.groundY + Math.sin(a) * (this.radiusY * 0.6);
      const fh = 12 + Math.sin(this.time * 16 + i * 1.7) * 6;
      this.gfx.fillStyle(i % 2 === 0 ? 0x62d9ff : 0xd9fbff, 0.8 * alpha);
      this.gfx.fillTriangle(fx - 7, fy, fx + 7, fy, fx, fy - fh);
    }
  }

  public destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.gfx.destroy();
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
  public radiusX = 126;
  public radiusY = 58;
  public lifeMs = 3500;
  public damageTickTimer = 0;
  public healTickTimer = 250;
  public active = true;
  private gfx: Phaser.GameObjects.Graphics;
  private time = 0;
  public readonly baseDamage: number;

  constructor(scene: Phaser.Scene, x: number, groundY: number, baseDamage: number) {
    this.x = x;
    this.groundY = groundY;
    this.baseDamage = baseDamage;
    this.gfx = scene.add.graphics().setDepth(groundY - 3);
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
    this.time += dtSec;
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

    const alpha = Math.min(1, this.lifeMs / 600);
    const pulse = 0.72 + 0.28 * Math.sin(this.time * 8);
    this.gfx.clear();

    // Soft violet-gold holy floor glow
    this.gfx.fillStyle(0x9b52ff, 0.2 * alpha * pulse);
    this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 2);
    this.gfx.fillStyle(0xffe066, 0.14 * alpha * pulse);
    this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 1.4, this.radiusY * 1.4);

    // Outer & inner arcane rings
    this.gfx.lineStyle(2.5, 0xffe066, 0.88 * alpha);
    this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 2);
    this.gfx.lineStyle(2, 0xc982ff, 0.85 * alpha);
    this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.55, this.radiusY * 1.55);

    // Rotating sacred hexagram / rune nodes
    for (let i = 0; i < 6; i++) {
      const a = this.time * 1.4 + (i * Math.PI) / 3;
      const aNext = this.time * 1.4 + ((i + 2) * Math.PI) / 3;
      const x1 = this.x + Math.cos(a) * (this.radiusX * 0.86);
      const y1 = this.groundY + Math.sin(a) * (this.radiusY * 0.86);
      const x2 = this.x + Math.cos(aNext) * (this.radiusX * 0.86);
      const y2 = this.groundY + Math.sin(aNext) * (this.radiusY * 0.86);
      this.gfx.lineStyle(1.5, i % 2 === 0 ? 0xffe485 : 0xd69eff, 0.7 * alpha);
      this.gfx.lineBetween(x1, y1, x2, y2);
      // Rising light mote at vertex
      const moteY = y1 - 8 - ((this.time * 26 + i * 7) % 22);
      this.gfx.fillStyle(i % 2 === 0 ? 0xfff3b0 : 0xe3b8ff, 0.85 * alpha);
      this.gfx.fillCircle(x1, moteY, 3);
    }
  }

  public destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.gfx.destroy();
  }
}
