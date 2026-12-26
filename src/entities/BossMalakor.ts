import type { BossPose } from '../graphics/boss/Pose';
import Phaser from 'phaser';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';
import { chooseBossMove } from '../systems/BossTactics';
import { MalakorBlessings } from '../systems/CathedralSecrets';

type MalakorMove = 'cleave' | 'slam' | 'charge' | 'lightning';

type BossState =
  | 'intro'
  | 'stalk'
  | 'cleave_windup'
  | 'cleave_hit'
  | 'slam_windup'
  | 'slam_impact'
  | 'charge_windup'
  | 'charge_dash'
  | 'lightning_cast'
  | 'phase2_roar'
  | 'recover';

export class BossMalakor extends BossBase {
  public readonly displayNameKo = '재의 심판관 말라코르';
  public readonly displayNameEn = 'MALAKOR, JUDGE OF ASH';
  public readonly phase2BannerKo = '말라코르 — 붉은 일식 각성! (PHASE 2)';
  public readonly phase2LabelKo = 'PHASE 2 — 붉은 일식 각성';
  public readonly hudBarColorPhase1 = 0xd91c3c;
  public readonly hudBarColorPhase2 = 0xff4526;
  public readonly hudBorderColor = 0xc92642;

  private state: BossState = 'intro';
  private stateTimer = 1100;
  private attackCooldown = 900;
  private lastMove?: MalakorMove;
  private hitTriggered = false;
  private chargeDir: 1 | -1 = -1;
  private callbacks: BossCallbacks;
  private auraTime = 0;

  constructor(
    scene: Phaser.Scene, x: number, groundY: number, callbacks: BossCallbacks,
    private blessings = new MalakorBlessings()
  ) {
    super(scene, 'enemy_malakor', x, groundY, 460, 1.55);
    this.scoreValue = 3000;
    this.isUndead = true;
    this.facing = -1;
    this.callbacks = callbacks;
    this.playAnim('idle');
    soundEngine.playBossEntrance('malakor');
  }

  public override getArtPose(): BossPose | undefined {
    if (this.phase < 2 && !this.guardMs) return;
    return { kind: 'malakor', t: this.auraTime, phase: this.phase, state: this.guardMs ? 'guard' : this.state, flash: false };
  }

  public isInvulnerable(): boolean {
    return this.phase2Pending || !this.alive || this.state === 'phase2_roar' || this.state === 'intro';
  }

  public takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number): boolean {
    if (this.isInvulnerable()) return false;
    this.guardMs = 0;
    const prevHp = this.hp;
    this.hp = Math.max(0, this.hp - amount);
    this.recordDamageTrailHit(prevHp);
    this.triggerHitFlash(80);

    // Boss has heavy super-armor during attack patterns; only lightly flinches while stalking/recovering
    if (this.state === 'stalk' || this.state === 'recover') {
      this.vx = dirX * knockbackX * 0.28;
      if (launchZ > 180) {
        this.hurtTimer = 120;
      }
    }

    // Trigger Phase 2 at 50% HP
    if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
      this.beginPhase2(this.callbacks, () => {
        this.phase = 2;
        this.state = 'phase2_roar';
        this.stateTimer = 1150;
        this.vx = 0;
        this.vy = 0;
        this.playAnim('magic', false);
        soundEngine.playBossRoar();
        this.callbacks.onPhase2Awaken(this);
      });
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.vx = 0;
      this.vy = 0;
      this.sprite.clearTint();
      this.playAnim('hurt', false);
      return true;
    }
    return false;
  }

  public updateBoss(dtSec: number, player: Player, minX: number, maxX: number): void {
    if (!this.alive) return;
    const dtMs = dtSec * 1000;
    this.auraTime += dtSec;
    if (this.updateGuard(dtMs, player, this.state === 'stalk')) {
      this.updateBasePhysics(dtSec, minX, maxX);
      return;
    }

    if (this.attackCooldown > 0) {
      this.attackCooldown -= dtMs;
    }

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
    const spd = this.phase === 2 ? 128 : 96;

    switch (this.state) {
      case 'intro':
      case 'phase2_roar': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        if (this.stateTimer <= 0) {
          this.state = 'stalk';
          this.attackCooldown = 450;
          this.playAnim('idle');
        }
        break;
      }

      case 'stalk': {
        this.facing = dx >= 0 ? 1 : -1;
        this.vx = absX > 92 ? Math.sign(dx) * spd : 0;
        this.vy = absY > 14 ? Math.sign(dy) * spd * 0.72 : 0;
        this.playAnim(Math.abs(this.vx) > 2 || Math.abs(this.vy) > 2 ? 'walk' : 'idle');

        if (this.attackCooldown <= 0) {
          this.chooseNextPattern(absX, absY);
        }
        break;
      }

      // Pattern 1: Close Greatsword Cleave
      case 'cleave_windup': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        if (this.stateTimer <= 0) {
          this.state = 'cleave_hit';
          this.stateTimer = 290;
          this.hitTriggered = false;
          this.playAnim('attack1', false);
          this.callbacks.onBossAttackSlash?.(this, 'blade', 0xff5a36);
          soundEngine.playSwing(0.62);
        }
        break;
      }
      case 'cleave_hit': {
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 200) {
          this.hitTriggered = true;
          if (Math.abs(player.x - (this.x + this.facing * 68)) <= 84 && absY <= 38 && player.z < 52) {
            this.callbacks.onBossMeleeHit(this.phase === 2 ? 24 : 18, 220, 140);
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 2 ? 420 : 620);
        }
        break;
      }

      // Pattern 2: Ash Greatsword Slam -> Shockwave
      case 'slam_windup': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        if (this.stateTimer <= 0) {
          this.state = 'slam_impact';
          this.stateTimer = 360;
          this.hitTriggered = false;
          this.playAnim('attack3', false);
          this.callbacks.onBossAttackSlash?.(this, 'heavy', 0xff3b2f);
        }
        break;
      }
      case 'slam_impact': {
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 260) {
          this.hitTriggered = true;
          soundEngine.playBossSlam();
          this.callbacks.onCameraShake(240, 0.012);
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'earth_slam', x: this.x + this.facing * 54, y: this.groundY,
            color: 0xff4c28, accent: 0xffe078, scale: 1.05,
          });
          // Direct slam hitbox
          if (Math.abs(player.x - (this.x + this.facing * 60)) <= 98 && absY <= 44 && player.z < 50) {
            this.callbacks.onBossMeleeHit(this.phase === 2 ? 28 : 22, 260, 220);
          }
          // Spawn rolling flame shockwaves!
          this.callbacks.onSpawnProjectile(
            'boss_shockwave',
            this.x + this.facing * 45,
            this.groundY,
            10,
            this.facing * 340,
            0,
            this.phase === 2 ? 22 : 17,
            1900
          );
          if (this.phase === 2) {
            this.callbacks.onSpawnProjectile(
              'boss_shockwave',
              this.x - this.facing * 45,
              this.groundY,
              10,
              -this.facing * 340,
              0,
              20,
              1900
            );
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 2 ? 520 : 760);
        }
        break;
      }

      // Pattern 3: Judge's Charge Dash
      case 'charge_windup': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        this.sprite.setTint(Math.floor(this.stateTimer / 65) % 2 === 0 ? 0xff4455 : 0xffffff);
        if (this.stateTimer <= 0) {
          this.sprite.clearTint();
          this.state = 'charge_dash';
          this.stateTimer = 640;
          this.hitTriggered = false;
          this.playAnim('attack2', false);
          soundEngine.playDash();
        }
        break;
      }
      case 'charge_dash': {
        this.stateTimer -= dtMs;
        const dashSpeed = this.phase === 2 ? 540 : 440;
        this.vx = this.chargeDir * dashSpeed;
        this.vy = 0;
        if ((this.stateTimer <= 535 || absX <= 110) && this.blessings.stopCharge()) {
          const x = Phaser.Math.Clamp(this.x + this.chargeDir * 60, minX + 24, maxX - 24);
          this.callbacks.onBossImpactVfx?.({ t: 'boss_fx', kind: 'ossuary_wall', x, y: this.groundY });
          this.callbacks.onFloatingText?.(x, this.groundY - 147, '납골당 석벽 · 돌진 차단!', '#aaf3ff');
          this.callbacks.onCameraShake(230, 0.011);
          soundEngine.playBossSlam();
          this.enterRecover(1550);
          break;
        }
        if (!this.hitTriggered && Math.abs(player.x - this.x) <= 68 && absY <= 34 && player.z < 52) {
          this.hitTriggered = true;
          this.callbacks.onBossMeleeHit(this.phase === 2 ? 26 : 20, 320, 210);
        }
        if (this.stateTimer <= 0 || this.x <= minX + 32 || this.x >= maxX - 32) {
          this.vx = 0;
          this.enterRecover(this.phase === 2 ? 480 : 680);
        }
        break;
      }

      // Pattern 4: Blood Eclipse Lightning Strikes
      case 'lightning_cast': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 650) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          const strikeCount = this.blessings.lightning(this.phase);
          if (this.phase === 2 && strikeCount === 2) {
            this.callbacks.onFloatingText?.(this.x, this.groundY - 136, '종탑의 가호 · 낙뢰 절반!', '#ffe885');
            soundEngine.playGoChime();
          }
          // 1st strike targets player's current position
          this.callbacks.onSpawnTelegraphStrike(player.x, player.groundY, this.phase === 2 ? 25 : 20, 'crimson_lightning', 850);
          // Additional strikes across the arena
          for (let i = 1; i < strikeCount; i++) {
            const tx = Phaser.Math.Clamp(
              player.x + (i % 2 === 0 ? 1 : -1) * (95 + i * 55),
              minX + 60,
              maxX - 60
            );
            const ty = Phaser.Math.Clamp(340 + ((i * 53) % 130), 330, 475);
            this.callbacks.onSpawnTelegraphStrike(tx, ty, this.phase === 2 ? 25 : 20, 'crimson_lightning', 850);
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 2 ? 520 : 720);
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
          this.attackCooldown = this.phase === 2 ? 420 : 680;
        }
        break;
      }
    }

    this.updateBasePhysics(dtSec, minX, maxX);
  }

  private chooseNextPattern(absX: number, absY: number, preview?: MalakorMove): void {
    const aligned = absY <= 38;
    const chosen = preview ?? chooseBossMove({
      cleave: absX <= 152 && aligned ? 6 : 0,
      slam: absX < 195 ? 4 : 2,
      charge: absX < 105 ? 0 : aligned ? 6 : 1,
      lightning: !aligned || absX > 350 ? 6 : this.phase === 2 ? 3 : 1,
    }, this.lastMove);
    this.lastMove = chosen;

    if (chosen === 'cleave') {
      this.state = 'cleave_windup';
      this.stateTimer = this.phase === 2 ? 380 : 500;
      this.playAnim('guard');
      this.setMotionAction('windup', this.stateTimer);
    } else if (chosen === 'slam') {
      this.state = 'slam_windup';
      this.stateTimer = this.phase === 2 ? 520 : 680;
      this.playAnim('magic');
      this.setMotionAction('windup', this.stateTimer);
    } else if (chosen === 'charge') {
      this.chargeDir = this.facing;
      this.state = 'charge_windup';
      this.stateTimer = this.phase === 2 ? 520 : 660;
      this.playAnim('guard');
      this.setMotionAction('windup', this.stateTimer);
    } else {
      this.state = 'lightning_cast';
      this.stateTimer = 980;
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
}
