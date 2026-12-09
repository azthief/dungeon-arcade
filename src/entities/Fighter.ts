import Phaser from 'phaser';
import { STAGE1_CONFIG } from '../data/stage1';
import { resolveFighterSprite } from '../assets/AssetManifest';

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

  public hitFlashTimer = 0;
  public invulnTimer = 0;
  public hurtTimer = 0;
  public knockdownTimer = 0;
  public stunTimer = 0;

  protected gravity = 1280;
  protected shadowBaseScale = 1.0;
  protected trailDelayMs = 340;
  protected deathTrailDelayMs = 180;
  protected trailDecayPerSec = 0.65;
  protected trailEaseFactor = 1.6;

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
    this.x = x;
    this.groundY = groundY;
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.trailHp = maxHp;
    this.shadowBaseScale = shadowScale;

    this.shadow = scene.add.image(x, groundY, 'fx_shadow').setScale(shadowScale).setAlpha(0.75);
    this.sprite = scene.add
      .sprite(x, groundY, resolved.textureKey, 0)
      .setOrigin(resolved.originX, resolved.originY)
      .setScale(resolved.scale);
    this.syncVisuals();
  }

  public playAnim(suffix: string, ignoreIfPlaying = true): void {
    const key = `${this.textureKey}_${suffix}`;
    if (this.scene.anims.exists(key)) {
      this.sprite.play(key, ignoreIfPlaying);
    }
  }

  public triggerHitFlash(durationMs = 95): void {
    this.hitFlashTimer = durationMs;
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
    // Sync upward immediately if HP was healed/restored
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
  }

  public updateBasePhysics(dtSec: number, minX: number, maxX: number): void {
    const dtMs = dtSec * 1000;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dtMs;
      if (this.hitFlashTimer <= 0) {
        this.sprite.clearTint();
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

    // Apply velocity
    this.x += this.vx * dtSec;
    this.groundY += this.vy * dtSec;

    // Friction on X when hurt/knocked back/stunned
    if (this.hurtTimer > 0 || this.knockdownTimer > 0 || this.stunTimer > 0) {
      this.vx *= Math.pow(0.06, dtSec);
      this.vy *= Math.pow(0.06, dtSec);
    }

    // Z-axis jump/launch gravity
    if (this.z > 0 || this.vz !== 0) {
      this.z += this.vz * dtSec;
      this.vz -= this.gravity * dtSec;
      if (this.z <= 0) {
        this.z = 0;
        if (this.knockdownTimer > 0 && Math.abs(this.vz) > 180) {
          // Small arcade ground bounce on knockdown
          this.vz = Math.abs(this.vz) * 0.28;
        } else {
          this.vz = 0;
        }
      }
    }

    // Clamp to walkable belt-scroll arena
    this.x = Phaser.Math.Clamp(this.x, minX, maxX);
    this.groundY = Phaser.Math.Clamp(this.groundY, STAGE1_CONFIG.walkMinY, STAGE1_CONFIG.walkMaxY);

    this.syncVisuals();
  }

  public syncVisuals(): void {
    this.sprite.setPosition(Math.round(this.x), Math.round(this.groundY - this.z));
    this.sprite.setFlipX(this.facing < 0);
    // Slight tilt when knocked down
    if (this.knockdownTimer > 120 && this.z <= 2) {
      this.sprite.setAngle(this.facing > 0 ? -70 : 70);
    } else {
      this.sprite.setAngle(0);
    }
    this.sprite.setDepth(this.groundY + 10);

    const zRatio = Phaser.Math.Clamp(1 - this.z / 280, 0.35, 1);
    this.shadow
      .setPosition(Math.round(this.x), Math.round(this.groundY + 2))
      .setScale(this.shadowBaseScale * zRatio)
      .setDepth(this.groundY);
  }

  public destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
