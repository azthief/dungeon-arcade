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

  // External / single-frame sprite dynamic motion metadata
  protected baseScale = 1.0;
  protected baseOriginX = 0.46;
  protected baseOriginY = 0.92;
  protected defaultFacing: 1 | -1 = 1;
  protected isSingleFrameSprite = false;
  protected displayHeightPx = 78;
  protected currentAnimSuffix = 'idle';
  protected animStateTime = 0;
  protected animPulseTimer = 0;
  protected animPulseDuration = 220;
  protected motionTime = Math.random() * Math.PI * 2;
  protected isFloatingSprite = false;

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
    this.isSingleFrameSprite = resolved.isSingleFrame;
    this.displayHeightPx = resolved.displayHeight;
    this.isFloatingSprite = textureKey === 'enemy_wraith' || textureKey === 'enemy_blood_bat';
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

  public getBaseScale(): number {
    return this.baseScale;
  }

  public getDisplayHeight(): number {
    return this.displayHeightPx;
  }

  public getAnimKey(): string {
    return this.sprite.anims.currentAnim?.key ?? `${this.textureKey}_${this.currentAnimSuffix}`;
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
      if (changed || !ignoreIfPlaying) {
        this.animStateTime = 0;
      }
      if (suffix === 'attack1' || suffix === 'attack2' || suffix === 'attack3') {
        this.animPulseDuration = suffix === 'attack3' ? 280 : 210;
        this.animPulseTimer = this.animPulseDuration;
      } else if (suffix === 'magic') {
        this.animPulseDuration = 320;
        this.animPulseTimer = this.animPulseDuration;
      } else if (suffix === 'hurt') {
        this.animPulseDuration = 220;
        this.animPulseTimer = this.animPulseDuration;
      } else if (suffix === 'jump') {
        this.animPulseDuration = 180;
        this.animPulseTimer = this.animPulseDuration;
      }
    }

    if (this.isSingleFrameSprite) return;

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
    this.motionTime += dtSec;
    this.animStateTime += dtSec;
    if (this.animPulseTimer > 0) {
      this.animPulseTimer = Math.max(0, this.animPulseTimer - dtMs);
    }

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
    const flipX = this.getFlipX();
    let offsetX = 0;
    let offsetY = 0;
    let scaleX = this.baseScale;
    let scaleY = this.baseScale;
    let angle = 0;

    if (this.knockdownTimer > 120 && this.z <= 2) {
      angle = this.facing > 0 ? -70 : 70;
    } else if (this.isSingleFrameSprite) {
      const t = this.motionTime;
      const pulse =
        this.animPulseTimer > 0 && this.animPulseDuration > 0
          ? Math.sin((1 - this.animPulseTimer / this.animPulseDuration) * Math.PI)
          : 0;
      const anim = this.currentAnimSuffix;

      if (this.z > 4) {
        // Dynamic airborne stretch & arc lean
        const riseFactor = Phaser.Math.Clamp(this.vz / 480, -1, 1);
        scaleX = this.baseScale * (1 - riseFactor * 0.06);
        scaleY = this.baseScale * (1 + riseFactor * 0.08);
        angle = this.facing * Phaser.Math.Clamp(-riseFactor * 10, -10, 10);
        if (anim === 'backhop') {
          angle = -this.facing * 15;
        }
      } else if (anim === 'hurt' || this.hurtTimer > 0) {
        const recoil = Math.max(pulse, 0.55);
        offsetX = -this.facing * 5 * recoil;
        scaleX = this.baseScale * (1 - 0.09 * recoil);
        scaleY = this.baseScale * (1 + 0.07 * recoil);
        angle = -this.facing * 13 * recoil;
      } else if (anim === 'attack1' || anim === 'attack2' || anim === 'attack3') {
        const isHeavy = anim === 'attack3';
        const swing = Math.max(pulse, 0.25);
        offsetX = this.facing * (isHeavy ? 13 : 8.5) * swing;
        offsetY = -(isHeavy ? 3.5 : 2) * swing;
        scaleX = this.baseScale * (1 + (isHeavy ? 0.14 : 0.1) * swing);
        scaleY = this.baseScale * (1 - (isHeavy ? 0.07 : 0.05) * swing);
        angle = this.facing * (isHeavy ? 14 : anim === 'attack2' ? 10 : 8) * swing;
      } else if (anim === 'magic') {
        const cast = Math.max(pulse, 0.45 + Math.sin(t * 14) * 0.12);
        offsetY = -4 * cast;
        scaleX = this.baseScale * (1 - 0.05 * cast);
        scaleY = this.baseScale * (1 + 0.09 * cast);
        angle = -this.facing * 4 * cast;
      } else if (anim === 'slide') {
        offsetX = this.facing * 6;
        scaleX = this.baseScale * 1.22;
        scaleY = this.baseScale * 0.72;
        angle = -this.facing * 20;
      } else if (anim === 'guard') {
        scaleX = this.baseScale * 1.07;
        scaleY = this.baseScale * 0.91;
        angle = -this.facing * 5;
      } else if (anim === 'walk' || Math.abs(this.vx) > 6 || Math.abs(this.vy) > 6) {
        if (this.isFloatingSprite) {
          offsetY = Math.sin(t * 5.6) * 4.5 - 3;
          angle = this.facing * (4 + Math.sin(t * 5.6) * 3);
        } else {
          // Snappy arcade stride bounce + lean + subtle footfall squash
          const stride = t * 11.5;
          const hop = Math.abs(Math.sin(stride));
          offsetY = -hop * 5.5;
          angle = this.facing * (3.2 + Math.sin(stride) * 3.4);
          scaleX = this.baseScale * (1 + (1 - hop) * 0.032);
          scaleY = this.baseScale * (1 - (1 - hop) * 0.038);
        }
      } else {
        // Alive idle breathing / hover
        const breath = Math.sin(t * 3.4);
        if (this.isFloatingSprite) {
          offsetY = Math.sin(t * 4.2) * 4 - 4;
          scaleX = this.baseScale * (1 - breath * 0.015);
          scaleY = this.baseScale * (1 + breath * 0.024);
        } else {
          scaleX = this.baseScale * (1 - breath * 0.016);
          scaleY = this.baseScale * (1 + breath * 0.024);
        }
      }
    }

    this.sprite.setPosition(Math.round(this.x + offsetX), Math.round(this.groundY - this.z + offsetY));
    this.sprite.setFlipX(flipX);
    this.sprite.setScale(scaleX, scaleY);
    this.sprite.setAngle(angle);
    this.sprite.setDepth(this.groundY + 10);

    const zRatio = Phaser.Math.Clamp(1 - this.z / 280, 0.35, 1);
    // Keep ground shadow planted right underneath entity feet at groundY!
    const shadowY = this.isSingleFrameSprite ? Math.round(this.groundY) : Math.round(this.groundY + 1);
    this.shadow
      .setPosition(Math.round(this.x), shadowY)
      .setScale(this.shadowBaseScale * zRatio)
      .setDepth(this.groundY - 1);
  }

  public destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
