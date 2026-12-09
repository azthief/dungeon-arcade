import Phaser from 'phaser';
import { RegularEnemyType } from '../types/game';
import { Fighter } from './Fighter';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';

export type EnemySlashStyle = 'blade' | 'claw' | 'heavy' | 'bite';

export interface EnemyCallbacks {
  onEnemyMeleeHit: (enemy: Enemy, damage: number, knockbackX: number, launchZ: number) => void;
  onEnemyFireOrb: (x: number, groundY: number, facing: 1 | -1, damage: number) => void;
  onEnemyFireMagmaWeb?: (x: number, groundY: number, facing: 1 | -1, damage: number) => void;
  onEnemyAttackSlash?: (enemy: Enemy, style: EnemySlashStyle, color: number) => void;
}

export class Enemy extends Fighter {
  public readonly enemyType: RegularEnemyType;
  public readonly displayName: string;
  public readonly scoreValue: number;

  private speed: number;
  private attackDamage: number;
  private preferredRangeX: number;
  private attackCooldown = 0;
  private state: 'chase' | 'windup' | 'attack' | 'recover' | 'guard' = 'chase';
  private stateTimer = 0;
  private attackFired = false;
  private secondHitFired = false;
  private attackVariant: 'melee' | 'ranged' = 'melee';
  private aiTime = 0;
  private zigzagPhase: number;
  private diveTargetY = 0;
  private strafeOffsetY: number;
  private hpBarBg: Phaser.GameObjects.Rectangle;
  private hpBarTrail: Phaser.GameObjects.Rectangle;
  private hpBarFill: Phaser.GameObjects.Rectangle;
  private stunGfx: Phaser.GameObjects.Graphics;
  private stunOrbitTime = 0;
  private callbacks: EnemyCallbacks;

  constructor(
    scene: Phaser.Scene,
    enemyType: RegularEnemyType,
    x: number,
    groundY: number,
    callbacks: EnemyCallbacks
  ) {
    const cfg: Record<
      RegularEnemyType,
      { name: string; hp: number; spd: number; dmg: number; range: number; score: number; undead: boolean }
    > = {
      skeleton: { name: '해골 병사', hp: 58, spd: 102, dmg: 12, range: 64, score: 250, undead: true },
      cultist: { name: '적월 광신도', hp: 44, spd: 94, dmg: 13, range: 265, score: 320, undead: false },
      wraith: { name: '갑주 망령', hp: 82, spd: 132, dmg: 16, range: 74, score: 480, undead: true },
      ghoul: { name: '납골당 구울', hp: 52, spd: 158, dmg: 14, range: 66, score: 340, undead: true },
      crimson_knight: { name: '핏빛 기사', hp: 108, spd: 98, dmg: 18, range: 78, score: 540, undead: false },
      hellhound: { name: '지옥 사냥개', hp: 58, spd: 178, dmg: 15, range: 140, score: 380, undead: false },
      blood_bat: { name: '거대 흡혈박쥐', hp: 48, spd: 156, dmg: 14, range: 155, score: 360, undead: false },
      magma_spider: { name: '용암 거미', hp: 72, spd: 142, dmg: 14, range: 230, score: 420, undead: false },
    };
    const stats = cfg[enemyType];

    const shadowScale =
      enemyType === 'wraith'
        ? 0.95
        : enemyType === 'crimson_knight'
          ? 1.12
          : enemyType === 'hellhound'
            ? 1.15
            : enemyType === 'magma_spider'
              ? 1.18
              : enemyType === 'blood_bat'
                ? 0.85
                : 1.0;

    super(scene, `enemy_${enemyType}`, x, groundY, stats.hp, shadowScale);
    this.enemyType = enemyType;
    this.displayName = stats.name;
    this.speed = stats.spd;
    this.attackDamage = stats.dmg;
    this.preferredRangeX = stats.range;
    this.scoreValue = stats.score;
    this.isUndead = stats.undead;
    this.callbacks = callbacks;
    this.strafeOffsetY = (Math.random() - 0.5) * 28;
    this.zigzagPhase = Math.random() * Math.PI * 2;
    this.attackCooldown = 450 + Math.random() * 500;
    this.motionTrailTint =
      enemyType === 'ghoul'
        ? 0x38d9a9
        : enemyType === 'hellhound'
          ? 0xff5a26
          : enemyType === 'blood_bat'
            ? 0xe82868
            : enemyType === 'magma_spider'
              ? 0xff9426
              : enemyType === 'wraith'
                ? 0x9c66ff
                : enemyType === 'crimson_knight'
                  ? 0xff3b52
                  : 0xff6e7a;

    // Giant Blood Bat starts hovering airborne above its ground shadow
    if (enemyType === 'blood_bat') {
      this.z = 50;
      this.syncVisuals();
    }

    // Arcade white damage-trail tuning for regular enemies
    this.trailDelayMs = 320;
    this.deathTrailDelayMs = 160;
    this.trailDecayPerSec = 0.68;
    this.trailEaseFactor = 1.8;

    // Compact 2-tier floating enemy HP bar: dark bg -> white damage trail -> colored HP fill
    const barW = enemyType === 'crimson_knight' || enemyType === 'magma_spider' ? 54 : 48;
    const fillW = barW - 2;
    const fillColor =
      enemyType === 'ghoul'
        ? 0x38d9a9
        : enemyType === 'hellhound'
          ? 0xff542e
          : enemyType === 'blood_bat'
            ? 0xe02868
            : enemyType === 'magma_spider'
              ? 0xff9426
              : 0xd93448;
    this.hpBarBg = scene.add
      .rectangle(x, groundY - 84, barW, 6, 0x120810, 0.88)
      .setStrokeStyle(1, 0x3d1422, 0.85)
      .setDepth(3000);
    this.hpBarTrail = scene.add
      .rectangle(x - fillW / 2, groundY - 84, fillW, 4, 0xffffff, 0.98)
      .setOrigin(0, 0.5)
      .setDepth(3001);
    this.hpBarFill = scene.add
      .rectangle(x - fillW / 2, groundY - 84, fillW, 4, fillColor, 1)
      .setOrigin(0, 0.5)
      .setDepth(3002);
    this.stunGfx = scene.add.graphics().setDepth(3050);

    if (enemyType === 'wraith') {
      this.sprite.setAlpha(0.92);
    } else if (enemyType === 'crimson_knight' && !this.isExternalSprite) {
      this.applyScaleMultiplier(1.08);
    }
    this.playAnim('idle');
    this.syncHpBar();
  }

  public isFlyingHigh(): boolean {
    return this.enemyType === 'blood_bat' && this.z > 36;
  }

  public isFrontalGuarding(hitDirX: number): boolean {
    if (this.enemyType !== 'crimson_knight' || this.state !== 'guard') return false;
    // hitDirX is player's attack direction; guarding blocks attacks coming from the front
    return hitDirX !== this.facing;
  }

  public applyStun(durationMs: number): void {
    if (!this.alive) return;
    this.stunTimer = Math.max(this.stunTimer, durationMs);
    this.state = 'chase';
    this.stateTimer = 0;
    this.playAnim('hurt', false);
  }

  public takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number, stunMs = 0): boolean {
    if (!this.alive) return false;
    const prevHp = this.hp;

    // Crimson Knight frontal shield guard halves light non-launching hits & avoids full stun (broken by stun strikes!)
    if (this.isFrontalGuarding(dirX) && launchZ <= 120 && stunMs <= 0) {
      const reduced = Math.max(2, Math.round(amount * 0.45));
      this.hp = Math.max(0, this.hp - reduced);
      this.recordDamageTrailHit(prevHp);
      this.triggerHitFlash(70);
      this.vx = dirX * knockbackX * 0.35;
      soundEngine.playGuard(false);
      if (this.hp <= 0) {
        this.alive = false;
        this.stunGfx.clear();
        this.syncHpBar();
        return true;
      }
      this.syncHpBar();
      return false;
    }

    this.hp = Math.max(0, this.hp - amount);
    this.recordDamageTrailHit(prevHp);
    this.triggerHitFlash(95);
    this.state = 'chase';
    this.stateTimer = 0;

    const wasAirborneBat = this.enemyType === 'blood_bat' && this.z > 18;
    const stunMod = this.enemyType === 'crimson_knight' ? 0.72 : 1.0;
    this.applyKnockback(
      dirX,
      knockbackX * (this.enemyType === 'crimson_knight' ? 0.65 : 1),
      launchZ * (this.enemyType === 'crimson_knight' ? 0.7 : 1),
      Math.round((launchZ > 0 ? 340 : 220) * stunMod)
    );
    // Shooting down a hovering Giant Blood Bat crashes it to the ground for follow-up combos!
    if (wasAirborneBat && this.hp > 0) {
      this.knockdownTimer = Math.max(this.knockdownTimer, 900);
      this.vz = launchZ > 180 ? 120 : -90;
    }
    if (stunMs > 0 && this.hp > 0) {
      this.applyStun(stunMs);
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.stunTimer = 0;
      this.stunGfx.clear();
      this.playAnim('down', false);
      this.syncHpBar();
      return true;
    }
    this.syncHpBar();
    return false;
  }

  public forceVanquish(): void {
    if (!this.alive) return;
    const prevHp = this.hp;
    this.alive = false;
    this.hp = 0;
    this.vx = 0;
    this.vy = 0;
    this.recordDamageTrailHit(prevHp);
    this.syncHpBar();
  }

  public getHpBarObjects(): Phaser.GameObjects.Rectangle[] {
    return [this.hpBarBg, this.hpBarTrail, this.hpBarFill];
  }

  public updateEnemy(dtSec: number, player: Player, minX: number, maxX: number): void {
    if (!this.alive) return;
    const dtMs = dtSec * 1000;
    this.aiTime += dtSec;

    if (this.attackCooldown > 0) {
      this.attackCooldown -= dtMs;
    }

    if (this.stunTimer > 0) {
      this.stunOrbitTime += dtSec;
      this.state = 'chase';
      this.stateTimer = 0;
      this.playAnim('hurt');
      if (this.hitFlashTimer <= 0) {
        this.sprite.setTint(Math.floor(this.stunOrbitTime * 10) % 2 === 0 ? 0xfff0a0 : 0xffffff);
      }
      this.updateBasePhysics(dtSec, minX, maxX);
      if (this.stunTimer <= 0 && this.hitFlashTimer <= 0) {
        this.sprite.clearTint();
      }
      this.syncHpBar();
      this.renderStunVisuals();
      return;
    } else if (this.stunGfx.active) {
      this.stunGfx.clear();
    }

    if (this.hurtTimer > 0 || this.knockdownTimer > 0) {
      this.updateBasePhysics(dtSec, minX, maxX);
      this.syncHpBar();
      return;
    }

    const dx = player.x - this.x;
    const dy = player.groundY - this.groundY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (this.state === 'guard') {
      this.vx = 0;
      this.vy = 0;
      this.facing = dx >= 0 ? 1 : -1;
      this.stateTimer -= dtMs;
      this.playAnim('guard');
      if (this.stateTimer <= 0) {
        this.state = 'windup';
        this.stateTimer = 340;
        this.setMotionAction('windup', 340);
      }
    } else if (this.state === 'windup') {
      this.vx = 0;
      this.vy = 0;
      this.facing = dx >= 0 ? 1 : -1;
      this.stateTimer -= dtMs;
      if (this.motionAction !== 'windup') {
        this.setMotionAction('windup', Math.max(120, this.stateTimer));
      }
      if (this.enemyType === 'blood_bat') {
        // Wing-fold telegraph while rising slightly before dive swoop
        this.z += (62 - this.z) * Math.min(1, dtSec * 8);
        this.vz = 0;
        this.playAnim('guard');
        this.motionAction = 'windup';
      } else if (this.enemyType === 'hellhound') {
        // Coiled crouch telegraph
        this.playAnim('guard');
        this.motionAction = 'windup';
      }
      const flashTint =
        this.enemyType === 'ghoul'
          ? 0x52ffda
          : this.enemyType === 'crimson_knight'
            ? 0xffc852
            : this.enemyType === 'hellhound'
              ? 0xff6e26
              : this.enemyType === 'blood_bat'
                ? 0xff3670
                : this.enemyType === 'magma_spider'
                  ? 0xffb336
                  : 0xff4c5e;
      this.sprite.setTint(Math.floor(this.stateTimer / 65) % 2 === 0 ? flashTint : 0xff2b45);
      if (this.stateTimer <= 0) {
        this.sprite.clearTint();
        this.state = 'attack';
        this.stateTimer =
          this.enemyType === 'cultist'
            ? 280
            : this.enemyType === 'crimson_knight'
              ? 320
              : this.enemyType === 'hellhound'
                ? 330
                : this.enemyType === 'blood_bat'
                  ? 420
                  : this.enemyType === 'magma_spider'
                    ? this.attackVariant === 'melee'
                      ? 340
                      : 290
                    : this.enemyType === 'ghoul'
                      ? 250
                      : 240;
        this.attackFired = false;
        this.secondHitFired = false;
        this.diveTargetY = player.groundY;
        const attackAnim =
          this.enemyType === 'cultist'
            ? 'magic'
            : this.enemyType === 'magma_spider'
              ? this.attackVariant === 'ranged'
                ? 'magic'
                : 'attack3'
              : this.enemyType === 'crimson_knight'
                ? 'attack3'
                : 'attack1';
        this.playAnim(attackAnim, false);

        if (this.enemyType === 'cultist' || (this.enemyType === 'magma_spider' && this.attackVariant === 'ranged')) {
          this.setMotionAction('magic', this.stateTimer);
        } else if (this.enemyType === 'crimson_knight') {
          this.setMotionAction('attack_heavy', this.stateTimer);
        } else if (
          this.enemyType === 'wraith' ||
          this.enemyType === 'ghoul' ||
          this.enemyType === 'hellhound' ||
          this.enemyType === 'blood_bat'
        ) {
          this.setMotionAction('enemy_lunge', this.stateTimer);
        } else {
          this.setMotionAction('attack_h1', this.stateTimer);
        }

        if (this.enemyType === 'skeleton') {
          // Crisp forward slash step so skeleton melee feels weighty and unmistakable
          this.vx = this.facing * 145;
        } else if (this.enemyType === 'wraith') {
          this.vx = this.facing * 260;
        } else if (this.enemyType === 'ghoul') {
          // Feral leaping claw lunge
          this.vx = this.facing * 320;
          this.vz = 155;
        } else if (this.enemyType === 'crimson_knight') {
          // Heavy shield-charge thrust
          this.vx = this.facing * 290;
        } else if (this.enemyType === 'hellhound') {
          // Explosive quadruped pounce lunge!
          this.vx = this.facing * 430;
          this.vz = 175;
        } else if (this.enemyType === 'blood_bat') {
          // High-speed aerial dive swoop toward player
          this.vx = this.facing * 350;
          this.vy = Phaser.Math.Clamp((this.diveTargetY - this.groundY) * 2.4, -140, 140);
          this.vz = 0;
        } else if (this.enemyType === 'magma_spider' && this.attackVariant === 'melee') {
          this.vx = this.facing * 180;
        }

        // Emit distinct enemy melee slash / beast claw VFX right as the lunge swings!
        if (this.enemyType !== 'cultist' && !(this.enemyType === 'magma_spider' && this.attackVariant === 'ranged')) {
          const slashStyle: EnemySlashStyle =
            this.enemyType === 'crimson_knight'
              ? 'heavy'
              : this.enemyType === 'magma_spider'
                ? 'bite'
                : this.enemyType === 'ghoul' || this.enemyType === 'hellhound' || this.enemyType === 'blood_bat'
                  ? 'claw'
                  : 'blade';
          this.callbacks.onEnemyAttackSlash?.(this, slashStyle, this.motionTrailTint);
        }

        soundEngine.playSwing(
          this.enemyType === 'hellhound'
            ? 1.55
            : this.enemyType === 'blood_bat'
              ? 1.7
              : this.enemyType === 'magma_spider'
                ? 1.25
                : this.enemyType === 'ghoul'
                  ? 1.45
                  : this.enemyType === 'crimson_knight'
                    ? 0.72
                    : this.enemyType === 'wraith'
                      ? 1.3
                      : 0.9
        );
      }
    } else if (this.state === 'attack') {
      this.stateTimer -= dtMs;
      if (this.enemyType === 'blood_bat') {
        // Dive swoop trajectory: descend steeply during first half, pull back up on second half
        const progress = Phaser.Math.Clamp(1 - this.stateTimer / 420, 0, 1);
        const swoopZ = progress < 0.55 ? 62 - (progress / 0.55) * 50 : 12 + ((progress - 0.55) / 0.45) * 38;
        this.z = swoopZ;
        this.vz = 0;
        this.vx *= Math.pow(0.45, dtSec);
        this.vy *= Math.pow(0.15, dtSec);

        if (!this.attackFired && progress >= 0.35 && progress <= 0.72) {
          if (Math.abs(player.x - this.x) <= 68 && Math.abs(player.groundY - this.groundY) <= 34 && player.z < 58) {
            this.attackFired = true;
            this.callbacks.onEnemyMeleeHit(this, this.attackDamage, 175, 0);
          }
        }
      } else if (this.enemyType === 'hellhound') {
        // Maintain fierce forward pounce momentum across lunge
        this.vx *= Math.pow(0.24, dtSec);
        this.vy = 0;
        if (!this.attackFired && this.stateTimer <= 250 && this.stateTimer >= 60) {
          if (Math.abs(player.x - this.x) <= 74 && Math.abs(player.groundY - this.groundY) <= 34 && player.z < 50) {
            this.attackFired = true;
            this.callbacks.onEnemyMeleeHit(this, this.attackDamage, 210, 125);
          }
        }
      } else if (this.enemyType === 'magma_spider') {
        this.vx *= Math.pow(0.1, dtSec);
        this.vy = 0;
        if (this.attackVariant === 'ranged') {
          if (!this.attackFired && this.stateTimer <= 170) {
            this.attackFired = true;
            if (this.callbacks.onEnemyFireMagmaWeb) {
              this.callbacks.onEnemyFireMagmaWeb(this.x + this.facing * 24, this.groundY, this.facing, this.attackDamage);
            } else {
              this.callbacks.onEnemyFireOrb(this.x + this.facing * 24, this.groundY, this.facing, this.attackDamage);
            }
          }
        } else {
          // Rapid 2-hit fang multi-bite at close range!
          if (!this.attackFired && this.stateTimer <= 240) {
            this.attackFired = true;
            if (Math.abs(player.x - this.x) <= 78 && Math.abs(player.groundY - this.groundY) <= 32 && player.z < 44) {
              this.callbacks.onEnemyMeleeHit(this, Math.round(this.attackDamage * 0.7), 85, 0);
            }
          }
          if (!this.secondHitFired && this.stateTimer <= 115) {
            this.secondHitFired = true;
            soundEngine.playSwing(1.4);
            this.setMotionAction('attack_h2', 140);
            this.callbacks.onEnemyAttackSlash?.(this, 'bite', this.motionTrailTint);
            if (Math.abs(player.x - this.x) <= 82 && Math.abs(player.groundY - this.groundY) <= 32 && player.z < 44) {
              this.callbacks.onEnemyMeleeHit(this, Math.round(this.attackDamage * 0.85), 165, 0);
            }
          }
        }
      } else {
        this.vx *= Math.pow(0.08, dtSec);
        this.vy = 0;
        if (!this.attackFired && this.stateTimer <= 170) {
          this.attackFired = true;
          if (this.enemyType === 'cultist') {
            this.callbacks.onEnemyFireOrb(this.x + this.facing * 24, this.groundY, this.facing, this.attackDamage);
          } else {
            // Check melee reach
            const extraReach = this.enemyType === 'crimson_knight' ? 26 : this.enemyType === 'ghoul' ? 22 : 18;
            if (
              Math.abs(player.x - this.x) <= this.preferredRangeX + extraReach &&
              Math.abs(player.groundY - this.groundY) <= 32 &&
              player.z < 48
            ) {
              const kb = this.enemyType === 'crimson_knight' ? 230 : this.enemyType === 'wraith' ? 180 : 135;
              const lz = this.enemyType === 'crimson_knight' ? 155 : 0;
              this.callbacks.onEnemyMeleeHit(this, this.attackDamage, kb, lz);
            }
          }
        }
      }

      if (this.stateTimer <= 0) {
        this.state = 'recover';
        this.stateTimer =
          this.enemyType === 'hellhound'
            ? 310
            : this.enemyType === 'blood_bat'
              ? 360
              : this.enemyType === 'magma_spider'
                ? 320
                : this.enemyType === 'ghoul'
                  ? 230
                  : this.enemyType === 'wraith'
                    ? 260
                    : this.enemyType === 'crimson_knight'
                      ? 420
                      : 380;
        this.attackCooldown =
          this.enemyType === 'cultist'
            ? 1650
            : this.enemyType === 'magma_spider'
              ? this.attackVariant === 'ranged'
                ? 1450
                : 950
              : this.enemyType === 'hellhound'
                ? 960
                : this.enemyType === 'blood_bat'
                  ? 1120
                  : this.enemyType === 'ghoul'
                    ? 820
                    : this.enemyType === 'wraith'
                      ? 980
                      : this.enemyType === 'crimson_knight'
                        ? 1280
                        : 1200;
        this.playAnim('idle');
      }
    } else if (this.state === 'recover') {
      this.vx = 0;
      this.vy = 0;
      this.stateTimer -= dtMs;
      if (this.enemyType === 'blood_bat') {
        // Ascend back to hovering altitude
        this.z += (50 - this.z) * Math.min(1, dtSec * 6);
        this.vz = 0;
        this.playAnim('walk');
      }
      if (this.stateTimer <= 0) {
        this.state = 'chase';
      }
    } else {
      // Chase / positioning AI
      this.facing = dx >= 0 ? 1 : -1;

      if (this.enemyType === 'cultist') {
        // Keep ranged spacing while aligning Y
        if (absX < 165) {
          this.vx = -this.facing * this.speed * 0.95;
        } else if (absX > this.preferredRangeX) {
          this.vx = this.facing * this.speed;
        } else {
          this.vx = 0;
        }
        const targetDy = dy;
        this.vy = Math.abs(targetDy) > 10 ? Math.sign(targetDy) * this.speed * 0.72 : 0;

        if (absX <= this.preferredRangeX + 45 && absX >= 110 && absY <= 24 && this.attackCooldown <= 0) {
          this.state = 'windup';
          this.stateTimer = 420;
          this.playAnim('magic');
          this.setMotionAction('windup', 420);
        }
      } else if (this.enemyType === 'hellhound') {
        // Fast zigzag bounding chase toward pounce range!
        const targetX = player.x - this.facing * 120;
        const moveDx = targetX - this.x;
        const zigzagY = Math.sin(this.aiTime * 7.2 + this.zigzagPhase) * 86;
        const moveDy = player.groundY - this.groundY;
        this.vx = Math.abs(moveDx) > 16 ? Math.sign(moveDx) * this.speed : 0;
        this.vy = Phaser.Math.Clamp(moveDy * 2.2 + zigzagY, -this.speed * 0.78, this.speed * 0.78);

        if (absX <= 178 && absX >= 48 && absY <= 36 && this.attackCooldown <= 0) {
          this.state = 'windup';
          this.stateTimer = 360;
          this.playAnim('guard');
          this.setMotionAction('windup', 360);
        }
      } else if (this.enemyType === 'blood_bat') {
        // Aerial circling orbit above ground shadow
        const targetHoverZ = 48 + Math.sin(this.aiTime * 5.2 + this.zigzagPhase) * 7;
        this.z += (targetHoverZ - this.z) * Math.min(1, dtSec * 6.5);
        this.vz = 0;

        const orbitX = player.x + Math.cos(this.aiTime * 2.1 + this.zigzagPhase) * 145;
        const orbitY = player.groundY + Math.sin(this.aiTime * 2.8 + this.zigzagPhase) * 44;
        const moveDx = orbitX - this.x;
        const moveDy = orbitY - this.groundY;
        this.vx = Math.abs(moveDx) > 12 ? Math.sign(moveDx) * this.speed : 0;
        this.vy = Math.abs(moveDy) > 10 ? Math.sign(moveDy) * this.speed * 0.65 : 0;

        if (absX <= 205 && absX >= 70 && absY <= 44 && this.attackCooldown <= 0) {
          this.state = 'windup';
          this.stateTimer = 410;
          this.playAnim('guard');
          this.setMotionAction('windup', 410);
        }
      } else if (this.enemyType === 'magma_spider') {
        // Agile lateral scuttling arachnid: shoots magma web from mid-range or multi-bites up close!
        const lateralWave = Math.sin(this.aiTime * 4.4 + this.zigzagPhase) * this.speed * 0.7;
        if (absX < 75) {
          this.vx = 0;
        } else if (absX < 145) {
          this.vx = -this.facing * this.speed * 0.45;
        } else if (absX > this.preferredRangeX) {
          this.vx = this.facing * this.speed;
        } else {
          this.vx = this.facing * Math.cos(this.aiTime * 3.1 + this.zigzagPhase) * 55;
        }
        const alignY = Math.abs(dy) > 16 ? Math.sign(dy) * this.speed * 0.62 : 0;
        this.vy = Phaser.Math.Clamp(alignY + lateralWave * 0.55, -this.speed * 0.78, this.speed * 0.78);

        if (this.attackCooldown <= 0 && absY <= 30) {
          if (absX <= 92) {
            this.attackVariant = 'melee';
            this.state = 'windup';
            this.stateTimer = 310;
            this.playAnim('attack1');
            this.setMotionAction('windup', 310);
          } else if (absX <= this.preferredRangeX + 45) {
            this.attackVariant = 'ranged';
            this.state = 'windup';
            this.stateTimer = 420;
            this.playAnim('magic');
            this.setMotionAction('windup', 420);
          }
        }
      } else {
        // Standard melee chase
        const targetX = player.x - this.facing * (this.preferredRangeX - 10);
        const moveDx = targetX - this.x;
        const moveDy = player.groundY + this.strafeOffsetY - this.groundY;

        this.vx = Math.abs(moveDx) > 12 ? Math.sign(moveDx) * this.speed : 0;
        this.vy = Math.abs(moveDy) > 10 ? Math.sign(moveDy) * this.speed * 0.68 : 0;

        const attackRangeCheck =
          this.enemyType === 'ghoul'
            ? this.preferredRangeX + 42
            : this.enemyType === 'crimson_knight'
              ? this.preferredRangeX + 36
              : this.preferredRangeX + 8;

        if (absX <= attackRangeCheck && absY <= 28 && this.attackCooldown <= 0) {
          if (this.enemyType === 'crimson_knight' && Math.random() < 0.45) {
            this.state = 'guard';
            this.stateTimer = 520;
            this.playAnim('guard');
          } else {
            this.state = 'windup';
            this.stateTimer =
              this.enemyType === 'ghoul' ? 260 : this.enemyType === 'wraith' ? 310 : this.enemyType === 'crimson_knight' ? 420 : 390;
            this.playAnim('idle');
            this.setMotionAction('windup', this.stateTimer);
          }
        }
      }

      if (this.enemyType === 'blood_bat') {
        this.playAnim('walk');
      } else if (Math.abs(this.vx) > 2 || Math.abs(this.vy) > 2) {
        this.playAnim('walk');
      } else {
        this.playAnim('idle');
      }
    }

    // Preserve Blood Bat's controlled hover altitude against Fighter's downward gravity
    if (this.enemyType === 'blood_bat') {
      const savedZ = this.z;
      this.vz = 0;
      this.updateBasePhysics(dtSec, minX, maxX);
      this.z = savedZ;
      this.vz = 0;
      this.syncVisuals();
    } else {
      this.updateBasePhysics(dtSec, minX, maxX);
    }
    this.syncHpBar();
  }

  public syncHpBar(): void {
    if (!this.hpBarBg.active) return;
    const hpRatio = Phaser.Math.Clamp(this.hp / Math.max(1, this.maxHp), 0, 1);
    const trailRatio = this.getDamageTrailRatio();
    const fillW = this.hpBarFill.width;
    const barX = Math.round(this.x);
    const barLeftX = Math.round(this.x - fillW / 2);
    const yOff = this.isExternalSprite
      ? Math.round(this.displayHeightPx * 0.84) + 10
      : this.enemyType === 'crimson_knight'
        ? 90
        : this.enemyType === 'hellhound'
          ? 64
          : this.enemyType === 'magma_spider'
            ? 58
            : this.enemyType === 'blood_bat'
              ? 72
              : 84;
    const barY = Math.round(this.groundY - this.z - yOff);

    this.hpBarBg.setPosition(barX, barY);
    this.hpBarTrail
      .setPosition(barLeftX, barY)
      .setScale(trailRatio, 1)
      .setVisible(trailRatio > 0.001);
    this.hpBarFill
      .setPosition(barLeftX, barY)
      .setScale(hpRatio, 1)
      .setVisible(hpRatio > 0.001);
  }

  private renderStunVisuals(): void {
    if (!this.stunGfx.active) return;
    this.stunGfx.clear();
    if (!this.alive || this.stunTimer <= 0) return;

    const cx = Math.round(this.x);
    const yOff = this.isExternalSprite
      ? Math.max(46, Math.round(this.displayHeightPx * 0.8))
      : this.enemyType === 'crimson_knight'
        ? 76
        : this.enemyType === 'hellhound'
          ? 52
          : this.enemyType === 'magma_spider'
            ? 48
            : this.enemyType === 'blood_bat'
              ? 60
              : 70;
    const cy = Math.round(this.groundY - this.z - yOff);
    this.stunGfx.lineStyle(1.5, 0xffe46b, 0.55);
    this.stunGfx.strokeEllipse(cx, cy, 34, 11);

    for (let i = 0; i < 3; i++) {
      const a = this.stunOrbitTime * 6.5 + (i * Math.PI * 2) / 3;
      const sx = cx + Math.cos(a) * 17;
      const sy = cy + Math.sin(a) * 5.5;
      this.stunGfx.fillStyle(i % 2 === 0 ? 0xffe866 : 0x7ef2ff, 0.98);
      this.stunGfx.fillCircle(sx, sy, 3.2);
      this.stunGfx.fillStyle(0xffffff, 0.95);
      this.stunGfx.fillCircle(sx, sy, 1.4);
    }
  }

  public override destroy(): void {
    this.hpBarBg.destroy();
    this.hpBarTrail.destroy();
    this.hpBarFill.destroy();
    this.stunGfx.destroy();
    super.destroy();
  }
}
