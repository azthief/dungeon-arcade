import Phaser from 'phaser';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';

type IgnisState =
  | 'intro'
  | 'stalk'
  | 'hammer_windup'
  | 'hammer_impact'
  | 'barrage_windup'
  | 'barrage_fire'
  | 'charge_windup'
  | 'charge_dash'
  | 'molten_cast'
  | 'phase2_roar'
  | 'recover';

/**
 * Stage 3 Boss: 철혈의 골렘 이그니스 (Ignis, The Ironblood Colossus)
 * 2-Phase colossal forge boss with furnace overheat, giant hammer earth-shatter waves,
 * molten fireball barrage, ironblood bull charge, and overhead molten slag drops.
 */
export class BossIgnis extends BossBase {
  public readonly displayNameKo = '철혈의 골렘 이그니스';
  public readonly displayNameEn = 'IGNIS, THE IRONBLOOD COLOSSUS';
  public readonly phase2BannerKo = '이그니스 — 용광로 노심 과열! 철혈 각성 (PHASE 2)';
  public readonly phase2LabelKo = 'PHASE 2 — 용광로 노심 과열';
  public readonly hudBarColorPhase1 = 0xe85a1c;
  public readonly hudBarColorPhase2 = 0xff2b1f;
  public readonly hudBorderColor = 0xff8c2e;

  private state: IgnisState = 'intro';
  private stateTimer = 1150;
  private attackCooldown = 850;
  private patternIndex = 0;
  private hitTriggered = false;
  private chargeDir: 1 | -1 = -1;
  private afterimageTimer = 0;
  private telegraphGfx: Phaser.GameObjects.Graphics;
  private auraGfx: Phaser.GameObjects.Graphics;
  private callbacks: BossCallbacks;
  private auraTime = 0;

  constructor(scene: Phaser.Scene, x: number, groundY: number, callbacks: BossCallbacks) {
    super(scene, 'enemy_ignis', x, groundY, 620, 1.75);
    this.scoreValue = 4500;
    this.isUndead = false;
    this.facing = -1;
    this.callbacks = callbacks;
    if (!this.isExternalSprite) {
      this.applyScaleMultiplier(1.06);
    }
    this.telegraphGfx = scene.add.graphics().setDepth(310);
    this.auraGfx = scene.add.graphics().setDepth(309);
    this.playAnim('idle');
    soundEngine.playBossRoar();
  }

  public isInvulnerable(): boolean {
    return !this.alive || this.state === 'phase2_roar' || this.state === 'intro';
  }

  public takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number): boolean {
    if (this.isInvulnerable()) return false;
    const prevHp = this.hp;
    this.hp = Math.max(0, this.hp - amount);
    this.recordDamageTrailHit(prevHp);
    this.triggerHitFlash(80);

    // Massive colossus armor resists knockback except brief recoil while stalking/recovering
    if (this.state === 'stalk' || this.state === 'recover') {
      this.vx = dirX * knockbackX * 0.2;
      if (launchZ > 210) {
        this.hurtTimer = 95;
      }
    }

    // Trigger Phase 2 (Furnace Overheat / Armor Fracture) at 50% HP
    if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
      this.phase = 2;
      this.state = 'phase2_roar';
      this.stateTimer = 1200;
      this.telegraphGfx.clear();
      this.vx = 0;
      this.vy = 0;
      this.playAnim('magic', false);
      soundEngine.playBossSlam();
      soundEngine.playBossRoar();
      this.callbacks.onFloatingText?.(this.x, this.groundY - 140, '외갑 파쇄! 노심 과열!', '#ffae42');
      this.callbacks.onPhase2Awaken(this);
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.vx = 0;
      this.vy = 0;
      this.sprite.clearTint();
      this.playAnim('hurt', false);
      this.telegraphGfx.clear();
      this.auraGfx.clear();
      return true;
    }
    return false;
  }

  public updateBoss(dtSec: number, player: Player, minX: number, maxX: number): void {
    if (!this.alive) return;
    const dtMs = dtSec * 1000;
    this.auraTime += dtSec;

    if (this.attackCooldown > 0) {
      this.attackCooldown -= dtMs;
    }

    // Blazing molten furnace aura beneath Ignis (intensifies dramatically in Phase 2)
    this.auraGfx.clear();
    const auraPulse = 0.5 + 0.35 * Math.sin(this.auraTime * (this.phase === 2 ? 10 : 5));
    this.auraGfx.setDepth(this.groundY - 1);
    if (this.phase === 2) {
      this.auraGfx.fillStyle(0xff4214, 0.32 * auraPulse);
      this.auraGfx.fillEllipse(this.x, this.groundY, 152, 52);
      this.auraGfx.lineStyle(2.5, 0xffd052, 0.8 * auraPulse);
      this.auraGfx.strokeEllipse(this.x, this.groundY, 138 + Math.sin(this.auraTime * 12) * 10, 44);
    } else {
      this.auraGfx.fillStyle(0xd93a12, 0.16 * auraPulse);
      this.auraGfx.fillEllipse(this.x, this.groundY, 126, 40);
    }

    this.telegraphGfx.clear();

    if (this.stunTimer > 0 && this.state !== 'intro' && this.state !== 'phase2_roar') {
      this.vx *= Math.pow(0.08, dtSec);
      this.vy = 0;
      this.state = 'recover';
      this.stateTimer = Math.max(this.stateTimer, 220);
      this.playAnim('hurt');
      this.updateBasePhysics(dtSec, minX, maxX);
      this.renderBossStunVisuals(dtSec);
      return;
    }
    this.renderBossStunVisuals(dtSec);

    const dx = player.x - this.x;
    const dy = player.groundY - this.groundY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const spd = this.phase === 2 ? 116 : 86;

    switch (this.state) {
      case 'intro':
      case 'phase2_roar': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        if (this.state === 'phase2_roar') {
          this.sprite.setTint(Math.floor(this.stateTimer / 80) % 2 === 0 ? 0xff9233 : 0xffffff);
        }
        if (this.stateTimer <= 0) {
          this.sprite.clearTint();
          this.state = 'stalk';
          this.attackCooldown = 420;
          this.playAnim('idle');
        }
        break;
      }

      case 'stalk': {
        this.facing = dx >= 0 ? 1 : -1;
        this.vx = absX > 102 ? Math.sign(dx) * spd : 0;
        this.vy = absY > 14 ? Math.sign(dy) * spd * 0.72 : 0;
        this.playAnim(Math.abs(this.vx) > 2 || Math.abs(this.vy) > 2 ? 'walk' : 'idle');

        if (this.attackCooldown <= 0) {
          this.chooseNextPattern(absX, absY);
        }
        break;
      }

      // Pattern 1: Giant Forge Hammer Earth-Shatter Shockwave
      case 'hammer_windup': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        this.drawGroundTelegraphBox(this.x + this.facing * 102, this.groundY, 210, 58, 0xff5a1f);
        if (this.phase === 2) {
          this.drawGroundTelegraphBox(this.x - this.facing * 95, this.groundY, 170, 52, 0xff5a1f);
        }
        if (this.stateTimer <= 0) {
          this.state = 'hammer_impact';
          this.stateTimer = 390;
          this.hitTriggered = false;
          this.playAnim('attack3', false);
        }
        break;
      }
      case 'hammer_impact': {
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 270) {
          this.hitTriggered = true;
          soundEngine.playBossSlam();
          this.callbacks.onCameraShake(280, 0.014);
          // Direct hammer slam damage
          if (Math.abs(player.x - (this.x + this.facing * 68)) <= 108 && absY <= 46 && player.z < 52) {
            this.callbacks.onBossMeleeHit(this.phase === 2 ? 30 : 23, 280, 230);
          }
          // Launch blazing rolling lava waves!
          this.callbacks.onSpawnProjectile(
            'lava_wave',
            this.x + this.facing * 52,
            this.groundY,
            10,
            this.facing * 355,
            0,
            this.phase === 2 ? 23 : 18,
            2000
          );
          if (this.phase === 2) {
            // Bidirectional + angled triple lava wave in Phase 2
            this.callbacks.onSpawnProjectile(
              'lava_wave',
              this.x - this.facing * 52,
              this.groundY,
              10,
              -this.facing * 355,
              0,
              21,
              2000
            );
            this.callbacks.onSpawnProjectile(
              'lava_wave',
              this.x + this.facing * 46,
              this.groundY,
              10,
              this.facing * 320,
              -72,
              19,
              1850
            );
            this.callbacks.onSpawnProjectile(
              'lava_wave',
              this.x + this.facing * 46,
              this.groundY,
              10,
              this.facing * 320,
              72,
              19,
              1850
            );
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 2 ? 480 : 720);
        }
        break;
      }

      // Pattern 2: Furnace Magma Fireball Barrage
      case 'barrage_windup': {
        this.vx = 0;
        this.vy = 0;
        this.facing = dx >= 0 ? 1 : -1;
        this.stateTimer -= dtMs;
        this.sprite.setTint(Math.floor(this.stateTimer / 70) % 2 === 0 ? 0xffaa33 : 0xffffff);
        if (this.stateTimer <= 0) {
          this.sprite.clearTint();
          this.state = 'barrage_fire';
          this.stateTimer = 460;
          this.hitTriggered = false;
          this.playAnim('magic', false);
        }
        break;
      }
      case 'barrage_fire': {
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 320) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          this.callbacks.onCameraShake(160, 0.008);
          const vys = this.phase === 2 ? [-110, -55, 0, 55, 110] : [-68, 0, 68];
          const dmg = this.phase === 2 ? 20 : 16;
          for (const vy of vys) {
            this.callbacks.onSpawnProjectile(
              'magma_orb',
              this.x + this.facing * 44,
              this.groundY,
              40,
              this.facing * (this.phase === 2 ? 330 : 280),
              vy,
              dmg,
              2200
            );
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 2 ? 460 : 680);
        }
        break;
      }

      // Pattern 3: Ironblood Bull Charge
      case 'charge_windup': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        this.drawGroundTelegraphBox(this.x + this.chargeDir * 240, this.groundY, 480, 48, 0xff3d1f);
        this.sprite.setTint(Math.floor(this.stateTimer / 65) % 2 === 0 ? 0xff7029 : 0xffffff);
        if (this.stateTimer <= 0) {
          this.sprite.clearTint();
          this.state = 'charge_dash';
          this.stateTimer = 680;
          this.hitTriggered = false;
          this.afterimageTimer = 0;
          this.playAnim('attack2', false);
          soundEngine.playDash();
          soundEngine.playBossRoar();
        }
        break;
      }
      case 'charge_dash': {
        this.stateTimer -= dtMs;
        const dashSpeed = this.phase === 2 ? 560 : 450;
        this.vx = this.chargeDir * dashSpeed;
        this.vy = 0;

        this.afterimageTimer -= dtMs;
        if (this.afterimageTimer <= 0) {
          this.afterimageTimer = 65;
          this.callbacks.onSpawnAfterimage?.(
            this.x,
            this.groundY - this.z,
            this.getFlipX(),
            this.textureKey,
            this.getCurrentFrameIndex(),
            0xff6a24
          );
        }

        if (!this.hitTriggered && Math.abs(player.x - this.x) <= 76 && absY <= 38 && player.z < 56) {
          this.hitTriggered = true;
          this.callbacks.onBossMeleeHit(this.phase === 2 ? 28 : 22, 340, 225);
        }
        if (this.stateTimer <= 0 || this.x <= minX + 34 || this.x >= maxX - 34) {
          this.vx = 0;
          this.callbacks.onCameraShake(180, 0.01);
          soundEngine.playBossSlam();
          this.enterRecover(this.phase === 2 ? 480 : 680);
        }
        break;
      }

      // Pattern 4: Overhead Molten Slag Meteor Drops
      case 'molten_cast': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 680) {
          this.hitTriggered = true;
          soundEngine.playBossSlam();
          this.callbacks.onCameraShake(200, 0.01);
          const dropCount = this.phase === 2 ? 5 : 3;
          const dmg = this.phase === 2 ? 25 : 20;
          // 1st drop targets player's current spot
          this.callbacks.onSpawnTelegraphStrike(player.x, player.groundY, dmg, 'molten_drop', 900, 56, 30);
          for (let i = 1; i < dropCount; i++) {
            const tx = Phaser.Math.Clamp(
              player.x + (i % 2 === 0 ? 1 : -1) * (95 + i * 58),
              minX + 64,
              maxX - 64
            );
            const ty = Phaser.Math.Clamp(335 + ((i * 57) % 140), 330, 476);
            this.callbacks.onSpawnTelegraphStrike(tx, ty, dmg, 'molten_drop', 900 + i * 110, 54, 28);
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 2 ? 500 : 720);
        }
        break;
      }

      case 'recover': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        this.playAnim('idle');
        if (this.stateTimer <= 0) {
          this.state = 'stalk';
          this.attackCooldown = this.phase === 2 ? 380 : 640;
        }
        break;
      }
    }

    this.updateBasePhysics(dtSec, minX, maxX);
  }

  private chooseNextPattern(absX: number, absY: number): void {
    const seq: Array<'hammer' | 'barrage' | 'charge' | 'molten'> =
      this.phase === 2
        ? ['hammer', 'molten', 'charge', 'barrage', 'hammer', 'molten']
        : ['hammer', 'barrage', 'charge', 'molten'];

    let chosen = seq[this.patternIndex % seq.length];
    this.patternIndex++;

    if (absX > 290 && chosen === 'hammer') {
      chosen = 'charge';
    } else if (absX < 110 && absY < 42 && chosen === 'charge') {
      chosen = 'hammer';
    }

    if (chosen === 'hammer') {
      this.state = 'hammer_windup';
      this.stateTimer = this.phase === 2 ? 520 : 690;
      this.playAnim('attack3');
    } else if (chosen === 'barrage') {
      this.state = 'barrage_windup';
      this.stateTimer = this.phase === 2 ? 460 : 600;
      this.playAnim('magic');
    } else if (chosen === 'charge') {
      this.chargeDir = this.facing;
      this.state = 'charge_windup';
      this.stateTimer = this.phase === 2 ? 540 : 680;
      this.playAnim('guard');
    } else {
      this.state = 'molten_cast';
      this.stateTimer = 1020;
      this.hitTriggered = false;
      this.playAnim('magic', false);
    }
  }

  private enterRecover(ms: number): void {
    this.state = 'recover';
    this.stateTimer = ms;
    this.vx = 0;
    this.vy = 0;
    this.sprite.clearTint();
  }

  private drawGroundTelegraphBox(cx: number, cy: number, width: number, height: number, color: number): void {
    const pulse = 0.48 + 0.35 * Math.sin(this.auraTime * 24);
    this.telegraphGfx.setDepth(cy - 2);
    this.telegraphGfx.fillStyle(color, 0.28 * pulse);
    this.telegraphGfx.fillRect(cx - width / 2, cy - height / 2, width, height);
    this.telegraphGfx.lineStyle(2.5, 0xffd066, 0.9 * pulse);
    this.telegraphGfx.strokeRect(cx - width / 2, cy - height / 2, width, height);
  }

  public override destroy(): void {
    this.telegraphGfx.destroy();
    this.auraGfx.destroy();
    super.destroy();
  }
}
