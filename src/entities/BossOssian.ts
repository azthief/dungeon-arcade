import Phaser from 'phaser';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';

type OssianState =
  | 'intro'
  | 'float_stalk'
  | 'barrage_windup'
  | 'barrage_fire'
  | 'summon_cast'
  | 'curse_cast'
  | 'teleport_fade'
  | 'teleport_arrive'
  | 'phase2_roar'
  | 'recover';

/**
 * Stage 2A Boss: 백골의 대사제 오시안 (Ossian, Arch-Lich of Bones)
 * Patterns:
 * 1. Fan Soul Barrage (3-way P1 / 5-way P2)
 * 2. Bone Legion Summon (summons skeleton/ghoul with portal telegraph, capped)
 * 3. Cursed Necro-Bolt Pillars (cyan-violet telegraphed floor circles -> lightning blasts)
 * 4. Spectral Teleport + Bone Nova (teleports across arena with clear destination ring telegraph)
 */
export class BossOssian extends BossBase {
  public readonly displayNameKo = '백골의 대사제 오시안';
  public readonly displayNameEn = 'OSSIAN, ARCH-LICH OF BONES';
  public readonly phase2BannerKo = '오시안 — 사령 군단 각성! (PHASE 2)';
  public readonly phase2LabelKo = 'PHASE 2 — 사령 군단 각성';
  public readonly hudBarColorPhase1 = 0x26b8d9;
  public readonly hudBarColorPhase2 = 0x7a52ff;
  public readonly hudBorderColor = 0x3ec6e8;

  private state: OssianState = 'intro';
  private stateTimer = 1100;
  private attackCooldown = 800;
  private patternIndex = 0;
  private hitTriggered = false;
  private teleportTargetX = 0;
  private teleportTargetY = 400;
  private telegraphGfx: Phaser.GameObjects.Graphics;
  private auraGfx: Phaser.GameObjects.Graphics;
  private callbacks: BossCallbacks;
  private auraTime = 0;

  constructor(scene: Phaser.Scene, x: number, groundY: number, callbacks: BossCallbacks) {
    super(scene, 'enemy_ossian', x, groundY, 520, 1.5);
    this.scoreValue = 3600;
    this.isUndead = true;
    this.facing = -1;
    this.callbacks = callbacks;
    this.telegraphGfx = scene.add.graphics().setDepth(310);
    this.auraGfx = scene.add.graphics().setDepth(309);
    this.playAnim('idle');
    soundEngine.playBossRoar();
  }

  public isInvulnerable(): boolean {
    return !this.alive || this.state === 'phase2_roar' || this.state === 'intro' || this.state === 'teleport_fade';
  }

  public takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number): boolean {
    if (this.isInvulnerable()) return false;
    const prevHp = this.hp;
    this.hp = Math.max(0, this.hp - amount);
    this.recordDamageTrailHit(prevHp);
    this.triggerHitFlash(80);

    if (this.state === 'float_stalk' || this.state === 'recover') {
      this.vx = dirX * knockbackX * 0.25;
      if (launchZ > 180) {
        this.hurtTimer = 110;
      }
    }

    if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
      this.phase = 2;
      this.state = 'phase2_roar';
      this.stateTimer = 1150;
      this.telegraphGfx.clear();
      this.vx = 0;
      this.vy = 0;
      this.sprite.setAlpha(1);
      this.playAnim('magic', false);
      soundEngine.playBossRoar();
      this.callbacks.onPhase2Awaken(this);
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.vx = 0;
      this.vy = 0;
      this.sprite.setAlpha(1);
      this.sprite.clearTint();
      this.playAnim('hurt', false);
      this.telegraphGfx.clear();
      this.auraGfx.clear();
      return true;
    }
    return false;
  }

  public updateBoss(
    dtSec: number,
    player: Player,
    minX: number,
    maxX: number,
    activeMinionCount = 0
  ): void {
    if (!this.alive) return;
    const dtMs = dtSec * 1000;
    this.auraTime += dtSec;

    if (this.attackCooldown > 0) {
      this.attackCooldown -= dtMs;
    }

    // Spectral floating aura beneath Ossian
    this.auraGfx.clear();
    const auraPulse = 0.45 + 0.35 * Math.sin(this.auraTime * 7);
    this.auraGfx.setDepth(this.groundY - 1);
    const auraColor = this.phase === 2 ? 0x7c4dff : 0x26d0f2;
    this.auraGfx.fillStyle(auraColor, (this.phase === 2 ? 0.28 : 0.16) * auraPulse);
    this.auraGfx.fillEllipse(this.x, this.groundY, 126, 42);
    this.auraGfx.lineStyle(2, 0x5ef2ff, (this.phase === 2 ? 0.85 : 0.45) * auraPulse);
    this.auraGfx.strokeEllipse(this.x, this.groundY, 112 + Math.sin(this.auraTime * 9) * 8, 36);

    this.telegraphGfx.clear();

    if (
      this.stunTimer > 0 &&
      this.state !== 'intro' &&
      this.state !== 'phase2_roar' &&
      this.state !== 'teleport_fade'
    ) {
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
    const spd = this.phase === 2 ? 124 : 96;

    switch (this.state) {
      case 'intro':
      case 'phase2_roar': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        if (this.stateTimer <= 0) {
          this.state = 'float_stalk';
          this.attackCooldown = 420;
          this.playAnim('idle');
        }
        break;
      }

      case 'float_stalk': {
        this.facing = dx >= 0 ? 1 : -1;
        // Prefers mid-distance spacing
        if (absX < 180) {
          this.vx = -Math.sign(dx || 1) * spd * 0.85;
        } else if (absX > 310) {
          this.vx = Math.sign(dx) * spd;
        } else {
          this.vx = 0;
        }
        this.vy = absY > 14 ? Math.sign(dy) * spd * 0.72 : 0;
        this.playAnim(Math.abs(this.vx) > 2 || Math.abs(this.vy) > 2 ? 'walk' : 'idle');

        if (this.attackCooldown <= 0) {
          this.chooseNextPattern(player, minX, maxX, activeMinionCount);
        }
        break;
      }

      // Pattern 1: Fan Soul Barrage
      case 'barrage_windup': {
        this.vx = 0;
        this.vy = 0;
        this.facing = dx >= 0 ? 1 : -1;
        this.stateTimer -= dtMs;
        const pulse = 0.5 + 0.5 * Math.sin(this.auraTime * 24);
        this.telegraphGfx.setDepth(this.groundY - 2);
        this.telegraphGfx.lineStyle(2, 0x4cf0ff, 0.75 * pulse);
        const rays = this.phase === 2 ? [-110, -55, 0, 55, 110] : [-70, 0, 70];
        rays.forEach((ry) => {
          this.telegraphGfx.lineBetween(this.x + this.facing * 24, this.groundY - 24, this.x + this.facing * 320, this.groundY - 24 + ry);
        });
        this.sprite.setTint(Math.floor(this.stateTimer / 70) % 2 === 0 ? 0x62f2ff : 0xffffff);

        if (this.stateTimer <= 0) {
          this.sprite.clearTint();
          this.state = 'barrage_fire';
          this.stateTimer = 340;
          this.hitTriggered = false;
          this.playAnim('attack2', false);
        }
        break;
      }
      case 'barrage_fire': {
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 240) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          const spreads = this.phase === 2 ? [-105, -52, 0, 52, 105] : [-68, 0, 68];
          const speedX = this.phase === 2 ? 335 : 290;
          const dmg = this.phase === 2 ? 21 : 16;
          spreads.forEach((vy) => {
            this.callbacks.onSpawnProjectile(
              'soul_orb',
              this.x + this.facing * 34,
              this.groundY,
              36,
              this.facing * speedX,
              vy,
              dmg,
              2100
            );
          });
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 2 ? 450 : 650);
        }
        break;
      }

      // Pattern 2: Bone Legion Summon
      case 'summon_cast': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        const sx1 = Phaser.Math.Clamp(this.x - 120, minX + 55, maxX - 55);
        const sx2 = Phaser.Math.Clamp(this.x + 120, minX + 55, maxX - 55);
        const pulse = 0.5 + 0.5 * Math.sin(this.auraTime * 22);
        this.telegraphGfx.setDepth(this.groundY - 2);
        this.telegraphGfx.lineStyle(2.5, 0x52ffda, 0.9 * pulse);
        this.telegraphGfx.strokeEllipse(sx1, 375, 68, 28);
        if (this.phase === 2) {
          this.telegraphGfx.strokeEllipse(sx2, 445, 68, 28);
        }

        if (!this.hitTriggered && this.stateTimer <= 420) {
          this.hitTriggered = true;
          soundEngine.playTeleport();
          this.callbacks.onFloatingText?.(this.x, this.groundY - 118, '망령 소환!', '#5ef2ff');
          this.callbacks.onSummonMinion(this.phase === 2 ? 'ghoul' : 'skeleton', sx1, 375);
          if (this.phase === 2) {
            this.callbacks.onSummonMinion('skeleton', sx2, 445);
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 2 ? 520 : 720);
        }
        break;
      }

      // Pattern 3: Cursed Necro-Bolt Pillars
      case 'curse_cast': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 620) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          const count = this.phase === 2 ? 5 : 3;
          this.callbacks.onSpawnTelegraphStrike(player.x, player.groundY, this.phase === 2 ? 24 : 19, 'cursed_bolt', 860);
          for (let i = 1; i < count; i++) {
            const tx = Phaser.Math.Clamp(
              player.x + (i % 2 === 0 ? 1 : -1) * (95 + i * 58),
              minX + 60,
              maxX - 60
            );
            const ty = Phaser.Math.Clamp(335 + ((i * 57) % 138), 330, 475);
            this.callbacks.onSpawnTelegraphStrike(tx, ty, this.phase === 2 ? 24 : 19, 'cursed_bolt', 860);
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 2 ? 480 : 680);
        }
        break;
      }

      // Pattern 4: Spectral Teleport + Arrival Nova
      case 'teleport_fade': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        const progress = Phaser.Math.Clamp(1 - this.stateTimer / 650, 0, 1);
        this.sprite.setAlpha(Math.max(0.12, 1 - progress * 1.1));
        // Clear cyan destination telegraph ring so player sees where Ossian will materialize
        const pulse = 0.55 + 0.45 * Math.sin(this.auraTime * 26);
        this.telegraphGfx.setDepth(this.teleportTargetY - 2);
        this.telegraphGfx.fillStyle(0x28e0ff, 0.2 * pulse);
        this.telegraphGfx.fillEllipse(this.teleportTargetX, this.teleportTargetY, 150, 60);
        this.telegraphGfx.lineStyle(2.5, 0x80f8ff, 0.92 * pulse);
        this.telegraphGfx.strokeEllipse(
          this.teleportTargetX,
          this.teleportTargetY,
          150 * (1.2 - progress * 0.2),
          60 * (1.2 - progress * 0.2)
        );

        if (this.stateTimer <= 0) {
          this.x = this.teleportTargetX;
          this.groundY = this.teleportTargetY;
          this.facing = player.x >= this.x ? 1 : -1;
          this.sprite.setAlpha(1);
          this.state = 'teleport_arrive';
          this.stateTimer = 340;
          this.hitTriggered = false;
          this.playAnim('attack3', false);
          soundEngine.playTeleport();
          this.callbacks.onCameraShake(160, 0.008);
        }
        break;
      }
      case 'teleport_arrive': {
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 260) {
          this.hitTriggered = true;
          // Close arrival bone burst
          if (Math.abs(player.x - this.x) <= 92 && Math.abs(player.groundY - this.groundY) <= 44 && player.z < 52) {
            this.callbacks.onBossMeleeHit(this.phase === 2 ? 23 : 18, 260, 190);
          }
          // Phase 2 fires twin horizontal soul orbs on arrival!
          if (this.phase === 2) {
            this.callbacks.onSpawnProjectile('soul_orb', this.x + 28, this.groundY, 34, 300, 0, 18, 1700);
            this.callbacks.onSpawnProjectile('soul_orb', this.x - 28, this.groundY, 34, -300, 0, 18, 1700);
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 2 ? 420 : 620);
        }
        break;
      }

      case 'recover': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        this.playAnim('idle');
        if (this.stateTimer <= 0) {
          this.state = 'float_stalk';
          this.attackCooldown = this.phase === 2 ? 380 : 620;
        }
        break;
      }
    }

    this.updateBasePhysics(dtSec, minX, maxX);
  }

  private chooseNextPattern(player: Player, minX: number, maxX: number, activeMinionCount: number): void {
    const seq: Array<'barrage' | 'curse' | 'teleport' | 'summon'> =
      this.phase === 2
        ? ['barrage', 'teleport', 'curse', 'summon', 'barrage', 'curse']
        : ['barrage', 'curse', 'summon', 'teleport', 'barrage'];

    let chosen = seq[this.patternIndex % seq.length];
    this.patternIndex++;

    // Cap active minions so the boss arena stays exciting & readable
    const maxMinions = this.phase === 2 ? 3 : 2;
    if (chosen === 'summon' && activeMinionCount >= maxMinions) {
      chosen = 'barrage';
    }

    if (chosen === 'barrage') {
      this.state = 'barrage_windup';
      this.stateTimer = this.phase === 2 ? 480 : 620;
      this.playAnim('magic');
    } else if (chosen === 'curse') {
      this.state = 'curse_cast';
      this.stateTimer = 960;
      this.hitTriggered = false;
      this.playAnim('magic', false);
    } else if (chosen === 'summon') {
      this.state = 'summon_cast';
      this.stateTimer = 980;
      this.hitTriggered = false;
      this.playAnim('magic', false);
    } else {
      // Teleport to opposite side of arena from player
      const midX = (minX + maxX) / 2;
      this.teleportTargetX =
        player.x >= midX
          ? Phaser.Math.Clamp(minX + 140 + Math.random() * 110, minX + 80, maxX - 80)
          : Phaser.Math.Clamp(maxX - 140 - Math.random() * 110, minX + 80, maxX - 80);
      this.teleportTargetY = Phaser.Math.Clamp(player.groundY + (Math.random() - 0.5) * 70, 336, 470);
      this.state = 'teleport_fade';
      this.stateTimer = 650;
      soundEngine.playTeleport();
    }
  }

  private enterRecover(ms: number): void {
    this.state = 'recover';
    this.stateTimer = ms;
    this.vx = 0;
    this.vy = 0;
    this.sprite.setAlpha(1);
    this.sprite.clearTint();
  }

  public override destroy(): void {
    this.telegraphGfx.destroy();
    this.auraGfx.destroy();
    super.destroy();
  }
}
