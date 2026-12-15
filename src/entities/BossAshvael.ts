import Phaser from 'phaser';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';

type AshvaelState =
  | 'intro'
  | 'stalk'
  | 'combo_windup'
  | 'combo_hit1'
  | 'combo_hit2'
  | 'wave3_windup'
  | 'wave3_fire'
  | 'teleport_vanish'
  | 'teleport_telegraph'
  | 'teleport_ambush'
  | 'meteor_cast'
  | 'beam_windup'
  | 'beam_fire'
  | 'summon_cast'
  | 'chain_dash_windup'
  | 'chain_dash_rush'
  | 'nova_windup'
  | 'nova_burst'
  | 'phase_roar'
  | 'recover';

/**
 * Final Stage 4 Boss: 일식의 군주 아슈바엘 (Ashvael, Sovereign of the Blood Eclipse)
 * 3-Phase Final Boss:
 * - Phase 1 (100%~65%): Abyss Greatsword 2-hit combo, 3-way crimson eclipse waves, shadow teleport ambush
 * - Phase 2 (65%~30%): Eclipse meteor/lightning circle barrage, telegraphed horizontal abyss beam, wraith summon
 * - Phase 3 (30%~0% — 붉은 일식 개방): High-speed chained eclipse dashes + omnidirectional eclipse shockwave
 */
export class BossAshvael extends BossBase {
  public readonly displayNameKo = '일식의 군주 아슈바엘';
  public readonly displayNameEn = 'ASHVAEL, SOVEREIGN OF THE BLOOD ECLIPSE';
  public readonly phase2BannerKo = '아슈바엘 — 심연 마룡 각성! 일식의 날개 개방 (PHASE 2)';
  public readonly phase2LabelKo = 'PHASE 2 — 심연 마룡 각성';
  public override readonly phase3BannerKo = '아슈바엘 — 붉은 일식 마룡 완전 개방! 최후의 심판 (PHASE 3)';
  public override readonly phase3LabelKo = 'PHASE 3 — 붉은 일식 마룡';
  public readonly hudBarColorPhase1 = 0xb82468;
  public readonly hudBarColorPhase2 = 0xe61c4f;
  public override readonly hudBarColorPhase3 = 0xff2b38;
  public readonly hudBorderColor = 0xff4275;

  private state: AshvaelState = 'intro';
  private stateTimer = 1200;
  private attackCooldown = 800;
  private patternIndex = 0;
  private hitTriggered = false;
  private dashDir: 1 | -1 = -1;
  private chainDashRemaining = 0;
  private teleportTargetX = 2700;
  private teleportTargetY = 400;
  private beamLaneY = 400;
  private afterimageTimer = 0;
  private telegraphGfx: Phaser.GameObjects.Graphics;
  private beamGfx: Phaser.GameObjects.Graphics;
  private auraGfx: Phaser.GameObjects.Graphics;
  private dragonWingGfx: Phaser.GameObjects.Graphics;
  private demonBodyGfx: Phaser.GameObjects.Graphics;
  private callbacks: BossCallbacks;
  private auraTime = 0;
  private demonFlashMs = 0;
  public round: 1 | 2 = 1;
  private transformingToRound2 = false;

  constructor(scene: Phaser.Scene, x: number, groundY: number, callbacks: BossCallbacks) {
    super(scene, 'enemy_ashvael', x, groundY, 820, 1.85);
    this.scoreValue = 12000;
    this.isUndead = true;
    this.facing = -1;
    this.callbacks = callbacks;
    if (!this.isExternalSprite) {
      this.applyScaleMultiplier(1.14);
    }
    this.telegraphGfx = scene.add.graphics().setDepth(310);
    this.beamGfx = scene.add.graphics().setDepth(4950);
    this.auraGfx = scene.add.graphics().setDepth(309);
    this.dragonWingGfx = scene.add.graphics().setDepth(groundY - 2);
    this.demonBodyGfx = scene.add.graphics().setDepth(groundY + 14);
    this.playAnim('idle');
    soundEngine.playBossRoar();
  }

  public override getHitTargets() {
    if (this.round === 2) {
      return [{ x: this.x, groundY: this.groundY, rx: 86, ry: 48 }];
    }
    return this.phase >= 2
      ? [{ x: this.x, groundY: this.groundY, rx: 64, ry: 42 }]
      : [{ x: this.x, groundY: this.groundY, rx: 48, ry: 34 }];
  }

  public completeTrueFinalTransform(): void {
    this.round = 2;
    this.phase = 3;
    this.transformingToRound2 = false;
    this.maxHp = 1150;
    this.hp = this.maxHp;
    this.recordDamageTrailHit(this.maxHp);
    this.state = 'stalk';
    this.stateTimer = 0;
    this.attackCooldown = 360;
    this.patternIndex = 0;
    this.vx = 0;
    this.vy = 0;
    this.sprite.setVisible(false);
    this.shadow.setScale(2.7);
    soundEngine.playBossRoar();
    soundEngine.playBossSlam();
    this.callbacks.onCameraShake(480, 0.018);
  }

  public isInvulnerable(): boolean {
    return (
      !this.alive ||
      this.transformingToRound2 ||
      this.state === 'intro' ||
      this.state === 'phase_roar' ||
      this.state === 'teleport_vanish' ||
      this.state === 'teleport_telegraph'
    );
  }

  public takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number): boolean {
    if (this.isInvulnerable()) return false;
    const prevHp = this.hp;
    this.hp = Math.max(0, this.hp - amount);
    this.recordDamageTrailHit(prevHp);
    this.demonFlashMs = 90;
    this.triggerHitFlash(80);

    if (this.state === 'stalk' || this.state === 'recover') {
      this.vx = dirX * knockbackX * (this.round === 2 ? 0.1 : 0.24);
      if (launchZ > 210 && this.round === 1) {
        this.hurtTimer = 95;
      }
    }

    if (this.round === 1) {
      // Phase 2 Transition at 65% HP
      if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.65) {
        this.enterPhaseTransition(2);
      }
      // Phase 3 Transition at 30% HP (붉은 일식 개방!)
      else if (this.phase < 3 && this.hp > 0 && this.hp <= this.maxHp * 0.3) {
        this.enterPhaseTransition(3);
      }

      // ROUND 1 DEFEATED -> TRIGGER STILL-CUT CG & TRANSFORM INTO TRUE FINAL GIANT ARCHDEMON (ROUND 2)!
      if (this.hp <= 0) {
        this.hp = 1;
        this.transformingToRound2 = true;
        this.state = 'phase_roar';
        this.stateTimer = 4200;
        this.vx = 0;
        this.vy = 0;
        this.telegraphGfx.clear();
        this.beamGfx.clear();
        this.callbacks.onRequestTrueFinalTransform?.(this);
        return false;
      }
      return false;
    }

    // Round 2 True Archdemon defeated -> TRUE ENDING!
    if (this.hp <= 0) {
      this.alive = false;
      this.vx = 0;
      this.vy = 0;
      this.sprite.clearTint().setAlpha(1);
      this.playAnim('hurt', false);
      this.telegraphGfx.clear();
      this.beamGfx.clear();
      this.auraGfx.clear();
      this.dragonWingGfx.clear();
      this.demonBodyGfx.clear();
      return true;
    }
    return false;
  }

  private enterPhaseTransition(nextPhase: 2 | 3): void {
    this.phase = nextPhase;
    this.state = 'phase_roar';
    this.stateTimer = 1250;
    this.telegraphGfx.clear();
    this.beamGfx.clear();
    this.vx = 0;
    this.vy = 0;
    this.sprite.setAlpha(1);
    this.playAnim('magic', false);
    soundEngine.playBossSlam();
    soundEngine.playBossRoar();
    if (nextPhase === 2) {
      this.callbacks.onFloatingText?.(this.x, this.groundY - 148, 'PHASE 2 — 심연의 재림!', '#d89eff');
      this.callbacks.onPhase2Awaken(this);
    } else {
      this.callbacks.onFloatingText?.(this.x, this.groundY - 148, 'PHASE 3 — 붉은 일식 개방!', '#ff4268');
      this.callbacks.onPhase3Awaken?.(this);
    }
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
    if (this.demonFlashMs > 0) this.demonFlashMs = Math.max(0, this.demonFlashMs - dtMs);

    if (this.attackCooldown > 0) {
      this.attackCooldown -= dtMs;
    }

    // Dynamic Sovereign Eclipse Aura beneath Ashvael (intensifies across Phase 1 -> 2 -> 3)
    this.auraGfx.clear();
    if (this.state !== 'teleport_vanish' && this.state !== 'teleport_telegraph') {
      const pulse = 0.55 + 0.35 * Math.sin(this.auraTime * (this.phase === 3 ? 13 : this.phase === 2 ? 8 : 5));
      this.auraGfx.setDepth(this.groundY - 1);
      if (this.phase === 3) {
        this.auraGfx.fillStyle(0xff1e4b, 0.36 * pulse);
        this.auraGfx.fillEllipse(this.x, this.groundY, 178, 62);
        this.auraGfx.lineStyle(3, 0xffd466, 0.9 * pulse);
        this.auraGfx.strokeEllipse(this.x, this.groundY, 162 + Math.sin(this.auraTime * 14) * 12, 52);
        this.auraGfx.lineStyle(2, 0xc77dff, 0.8 * pulse);
        this.auraGfx.strokeEllipse(this.x, this.groundY, 128, 38);
      } else if (this.phase === 2) {
        this.auraGfx.fillStyle(0x9b24c8, 0.26 * pulse);
        this.auraGfx.fillEllipse(this.x, this.groundY, 152, 50);
        this.auraGfx.lineStyle(2, 0xff4275, 0.78 * pulse);
        this.auraGfx.strokeEllipse(this.x, this.groundY, 140, 44);
      } else {
        this.auraGfx.fillStyle(0x70164a, 0.18 * pulse);
        this.auraGfx.fillEllipse(this.x, this.groundY, 130, 42);
      }
    }

    this.telegraphGfx.clear();
    this.beamGfx.clear();

    if (
      this.stunTimer > 0 &&
      this.state !== 'intro' &&
      this.state !== 'phase_roar' &&
      this.state !== 'teleport_vanish' &&
      this.state !== 'teleport_telegraph'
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
    const spd = this.round === 2 ? 188 : this.phase === 3 ? 156 : this.phase === 2 ? 128 : 104;

    switch (this.state) {
      case 'intro':
      case 'phase_roar': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        if (this.state === 'phase_roar') {
          this.sprite.setTint(Math.floor(this.stateTimer / 75) % 2 === 0 ? (this.phase === 3 ? 0xff2b55 : 0xc77dff) : 0xffffff);
        }
        if (this.stateTimer <= 0) {
          this.sprite.clearTint();
          this.state = 'stalk';
          this.attackCooldown = 360;
          this.playAnim('idle');
        }
        break;
      }

      case 'stalk': {
        this.facing = dx >= 0 ? 1 : -1;
        this.vx = absX > 112 ? Math.sign(dx) * spd : 0;
        this.vy = absY > 14 ? Math.sign(dy) * spd * 0.78 : 0;
        this.playAnim(Math.abs(this.vx) > 2 || Math.abs(this.vy) > 2 ? 'walk' : 'idle');

        if (this.attackCooldown <= 0) {
          this.chooseNextPattern(absX, absY, activeMinionCount, player, minX, maxX);
        }
        break;
      }

      // ==================== PHASE 1 PATTERN 1: 심연 대검 2연격 ====================
      case 'combo_windup': {
        this.vx = 0;
        this.vy = 0;
        this.facing = dx >= 0 ? 1 : -1;
        this.stateTimer -= dtMs;
        this.drawGroundTelegraphBox(this.x + this.facing * 88, this.groundY, 178, 56, 0xff2454);
        if (this.stateTimer <= 0) {
          this.state = 'combo_hit1';
          this.stateTimer = 280;
          this.hitTriggered = false;
          this.vx = this.facing * 230;
          this.playAnim('attack1', false);
          this.callbacks.onBossAttackSlash?.(this, 'blade', 0xff2864);
          soundEngine.playSwing(0.75);
        }
        break;
      }
      case 'combo_hit1': {
        this.stateTimer -= dtMs;
        this.vx *= Math.pow(0.14, dtSec);
        if (!this.hitTriggered && this.stateTimer <= 180) {
          this.hitTriggered = true;
          if (Math.abs(player.x - (this.x + this.facing * 64)) <= 98 && absY <= 44 && player.z < 58) {
            this.callbacks.onBossMeleeHit(18 + this.phase * 2, 180, 0);
          }
        }
        if (this.stateTimer <= 0) {
          this.facing = dx >= 0 ? 1 : -1;
          this.state = 'combo_hit2';
          this.stateTimer = 340;
          this.hitTriggered = false;
          this.vx = this.facing * 290;
          this.playAnim('attack3', false);
          this.callbacks.onBossAttackSlash?.(this, 'heavy', 0xc752ff);
          soundEngine.playSwing(0.62);
        }
        break;
      }
      case 'combo_hit2': {
        this.stateTimer -= dtMs;
        this.vx *= Math.pow(0.12, dtSec);
        if (!this.hitTriggered && this.stateTimer <= 220) {
          this.hitTriggered = true;
          soundEngine.playBossSlam();
          this.callbacks.onCameraShake(190, 0.011);
          if (Math.abs(player.x - (this.x + this.facing * 72)) <= 112 && absY <= 48 && player.z < 64) {
            this.callbacks.onBossMeleeHit(24 + this.phase * 3, 300, 215);
          }
          // Launch a short-range eclipse shockwave on the heavy 2nd hit
          this.callbacks.onSpawnProjectile(
            'eclipse_slash',
            this.x + this.facing * 50,
            this.groundY,
            24,
            this.facing * 390,
            0,
            18 + this.phase * 2,
            1450
          );
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 3 ? 380 : 540);
        }
        break;
      }

      // ==================== PHASE 1 PATTERN 2: 3방향 붉은 검기 ====================
      case 'wave3_windup': {
        this.vx = 0;
        this.vy = 0;
        this.facing = dx >= 0 ? 1 : -1;
        this.stateTimer -= dtMs;
        this.sprite.setTint(Math.floor(this.stateTimer / 70) % 2 === 0 ? 0xff4275 : 0xffffff);
        this.drawGroundTelegraphBox(this.x + this.facing * 150, this.groundY, 280, 92, 0xc8246e);
        if (this.stateTimer <= 0) {
          this.sprite.clearTint();
          this.state = 'wave3_fire';
          this.stateTimer = 380;
          this.hitTriggered = false;
          this.playAnim('attack2', false);
        }
        break;
      }
      case 'wave3_fire': {
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 260) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          this.callbacks.onCameraShake(150, 0.008);
          const vys = this.phase === 3 ? [-110, -55, 0, 55, 110] : [-78, 0, 78];
          const spdX = this.phase === 3 ? 420 : 350;
          const dmg = 17 + this.phase * 2;
          for (const vy of vys) {
            this.callbacks.onSpawnProjectile(
              'eclipse_slash',
              this.x + this.facing * 46,
              this.groundY,
              30,
              this.facing * spdX,
              vy,
              dmg,
              2100
            );
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 3 ? 360 : 540);
        }
        break;
      }

      // ==================== PHASE 1 PATTERN 3: 그림자 텔레포트 기습 ====================
      case 'teleport_vanish': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        this.sprite.setAlpha(Math.max(0, this.stateTimer / 240));
        if (this.stateTimer <= 0) {
          // Pick ambush target behind/beside player with clear 600ms warning ring!
          const behindX = player.x - player.facing * 92;
          this.teleportTargetX = Phaser.Math.Clamp(
            behindX < minX + 60 || behindX > maxX - 60 ? player.x + player.facing * 92 : behindX,
            minX + 64,
            maxX - 64
          );
          this.teleportTargetY = Phaser.Math.Clamp(player.groundY, 336, 472);
          this.x = this.teleportTargetX;
          this.groundY = this.teleportTargetY;
          this.facing = player.x >= this.x ? 1 : -1;
          this.sprite.setAlpha(0);
          this.state = 'teleport_telegraph';
          this.stateTimer = this.phase === 3 ? 480 : 600;
          soundEngine.playTeleport();
        }
        break;
      }
      case 'teleport_telegraph': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        const progress = Phaser.Math.Clamp(1 - this.stateTimer / (this.phase === 3 ? 480 : 600), 0, 1);
        this.telegraphGfx.setDepth(this.groundY - 2);
        this.telegraphGfx.fillStyle(0x9b24e8, 0.25 + 0.35 * progress);
        this.telegraphGfx.fillEllipse(this.x, this.groundY, 136, 56);
        this.telegraphGfx.lineStyle(3, 0xff3662, 0.95);
        this.telegraphGfx.strokeEllipse(this.x, this.groundY, 152 * (1.2 - 0.25 * progress), 64 * (1.2 - 0.25 * progress));
        this.sprite.setAlpha(progress * 0.45);
        if (this.stateTimer <= 0) {
          this.sprite.setAlpha(1);
          this.facing = player.x >= this.x ? 1 : -1;
          this.state = 'teleport_ambush';
          this.stateTimer = 360;
          this.hitTriggered = false;
          this.playAnim('attack3', false);
          soundEngine.playSwing(0.68);
        }
        break;
      }
      case 'teleport_ambush': {
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 240) {
          this.hitTriggered = true;
          this.callbacks.onCameraShake(180, 0.011);
          this.callbacks.onSpawnAfterimage?.(
            this.x,
            this.groundY,
            this.getFlipX(),
            this.textureKey,
            this.getCurrentFrameIndex(),
            0xb84dff
          );
          if (Math.abs(player.x - (this.x + this.facing * 42)) <= 104 && absY <= 46 && player.z < 64) {
            this.callbacks.onBossMeleeHit(22 + this.phase * 3, 270, 200);
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 3 ? 380 : 540);
        }
        break;
      }

      // ==================== PHASE 2 PATTERN 4: 일식 낙뢰/운석 마법진 세례 ====================
      case 'meteor_cast': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 650) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          this.callbacks.onCameraShake(190, 0.01);
          const count = this.phase === 3 ? 6 : 4;
          const dmg = this.phase === 3 ? 26 : 22;
          // 1st circle locks onto player's current spot
          this.callbacks.onSpawnTelegraphStrike(player.x, player.groundY, dmg, 'eclipse_meteor', 880, 56, 30);
          for (let i = 1; i < count; i++) {
            const tx = Phaser.Math.Clamp(
              player.x + (i % 2 === 0 ? 1 : -1) * (88 + i * 54),
              minX + 64,
              maxX - 64
            );
            const ty = Phaser.Math.Clamp(336 + ((i * 53) % 138), 332, 476);
            this.callbacks.onSpawnTelegraphStrike(tx, ty, dmg, 'eclipse_meteor', 860 + i * 120, 54, 28);
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 3 ? 420 : 580);
        }
        break;
      }

      // ==================== PHASE 2 PATTERN 5: 횡단 심연 레이저/파동 예고 발사 ====================
      case 'beam_windup': {
        this.vx = 0;
        this.vy = 0;
        this.facing = dx >= 0 ? 1 : -1;
        this.stateTimer -= dtMs;
        const total = this.phase === 3 ? 740 : 860;
        const progress = Phaser.Math.Clamp(1 - this.stateTimer / total, 0, 1);
        const pulse = 0.55 + 0.45 * Math.sin(this.auraTime * 34);
        // Full-arena horizontal beam warning corridor at beamLaneY!
        const beamX0 = this.facing > 0 ? this.x + 28 : minX;
        const beamW = this.facing > 0 ? maxX - (this.x + 28) : this.x - 28 - minX;
        this.telegraphGfx.setDepth(this.beamLaneY - 2);
        this.telegraphGfx.fillStyle(0xff1e4b, (0.16 + 0.28 * progress) * pulse);
        this.telegraphGfx.fillRect(beamX0, this.beamLaneY - 26, Math.max(120, beamW), 52);
        this.telegraphGfx.lineStyle(2.5, 0xffd466, 0.92 * pulse);
        this.telegraphGfx.strokeRect(beamX0, this.beamLaneY - 26, Math.max(120, beamW), 52);
        // Aiming laser center hairline
        this.beamGfx.lineStyle(2, 0xff6688, 0.85 * progress);
        this.beamGfx.lineBetween(this.x + this.facing * 26, this.beamLaneY - 38, this.facing > 0 ? maxX : minX, this.beamLaneY - 38);

        if (this.stateTimer <= 0) {
          this.state = 'beam_fire';
          this.stateTimer = 540;
          this.hitTriggered = false;
          this.playAnim('magic', false);
          soundEngine.playLightning();
          soundEngine.playBossSlam();
          this.callbacks.onCameraShake(340, 0.015);
        }
        break;
      }
      case 'beam_fire': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        const fade = Math.min(1, this.stateTimer / 180);
        const beamX0 = this.facing > 0 ? this.x + 26 : minX;
        const beamW = Math.max(120, this.facing > 0 ? maxX - (this.x + 26) : this.x - 26 - minX);
        const by = this.beamLaneY - 38;
        // Massive Crimson-Violet Abyssal Beam!
        this.beamGfx.fillStyle(0x9b14d9, 0.55 * fade);
        this.beamGfx.fillRect(beamX0, by - 30, beamW, 60);
        this.beamGfx.fillStyle(0xff1e4b, 0.85 * fade);
        this.beamGfx.fillRect(beamX0, by - 18, beamW, 36);
        this.beamGfx.fillStyle(0xfff0f5, 0.96 * fade);
        this.beamGfx.fillRect(beamX0, by - 7, beamW, 14);
        // Floor scorch corridor
        this.telegraphGfx.setDepth(this.beamLaneY - 1);
        this.telegraphGfx.fillStyle(0xff2454, 0.35 * fade);
        this.telegraphGfx.fillRect(beamX0, this.beamLaneY - 24, beamW, 48);

        // Hit check (dodgeable by stepping out of Y lane, jumping high > 78px, guarding, or sliding i-frames)
        const inFront = this.facing > 0 ? player.x >= this.x + 12 : player.x <= this.x - 12;
        if (!this.hitTriggered && this.stateTimer > 120 && inFront && Math.abs(player.groundY - this.beamLaneY) <= 34 && player.z < 80) {
          this.hitTriggered = true;
          this.callbacks.onBossMeleeHit(this.round === 2 ? 32 : this.phase === 3 ? 28 : 24, 330, 220);
        }
        if (this.stateTimer <= 0) {
          // Round 2 Archdemon follows up brimstone beam with rolling twin hellfire waves!
          if (this.round === 2) {
            this.callbacks.onSpawnProjectile('lava_wave', this.x + this.facing * 48, 368, 12, this.facing * 320, 0, 22, 1950);
            this.callbacks.onSpawnProjectile('lava_wave', this.x + this.facing * 48, 446, 12, this.facing * 320, 0, 22, 1950);
          }
          this.enterRecover(this.round === 2 ? 310 : this.phase === 3 ? 420 : 600);
        }
        break;
      }

      // ==================== PHASE 2 PATTERN 6: 망령 소환 ====================
      case 'summon_cast': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 460) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          this.callbacks.onFloatingText?.(this.x, this.groundY - 142, '심연의 망령 소환!', '#c77dff');
          const count = Math.max(1, 2 - activeMinionCount);
          for (let i = 0; i < count; i++) {
            const sx = Phaser.Math.Clamp(this.x + (i === 0 ? -130 : 130), minX + 64, maxX - 64);
            const sy = Phaser.Math.Clamp(this.groundY + (i === 0 ? -36 : 36), 340, 470);
            this.callbacks.onSummonMinion('wraith', sx, sy);
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(520);
        }
        break;
      }

      // ==================== PHASE 3 PATTERN 7: 고속 연쇄 돌진 ====================
      case 'chain_dash_windup': {
        this.vx = 0;
        this.vy = 0;
        this.dashDir = player.x >= this.x ? 1 : -1;
        this.facing = this.dashDir;
        this.stateTimer -= dtMs;
        this.drawGroundTelegraphBox(this.x + this.dashDir * 240, this.groundY, 480, 46, 0xff1e4b);
        this.sprite.setTint(Math.floor(this.stateTimer / 55) % 2 === 0 ? 0xff3662 : 0xffffff);
        if (this.stateTimer <= 0) {
          this.sprite.clearTint();
          this.state = 'chain_dash_rush';
          this.stateTimer = 460;
          this.hitTriggered = false;
          this.afterimageTimer = 0;
          this.playAnim('guard', false);
          soundEngine.playDash();
        }
        break;
      }
      case 'chain_dash_rush': {
        this.stateTimer -= dtMs;
        this.vx = this.dashDir * 640;
        this.vy = 0;

        this.afterimageTimer -= dtMs;
        if (this.afterimageTimer <= 0) {
          this.afterimageTimer = 50;
          this.callbacks.onSpawnAfterimage?.(
            this.x,
            this.groundY - this.z,
            this.getFlipX(),
            this.textureKey,
            this.getCurrentFrameIndex(),
            0xff2b55
          );
        }

        if (!this.hitTriggered && Math.abs(player.x - this.x) <= 74 && absY <= 36 && player.z < 56) {
          this.hitTriggered = true;
          this.callbacks.onBossMeleeHit(25, 320, 210);
        }

        if (this.stateTimer <= 0 || this.x <= minX + 36 || this.x >= maxX - 36) {
          this.vx = 0;
          this.chainDashRemaining--;
          if (this.chainDashRemaining > 0) {
            // Re-align briefly to player's Y & show next clear telegraph!
            this.groundY = Phaser.Math.Clamp(
              this.groundY + Phaser.Math.Clamp(player.groundY - this.groundY, -65, 65),
              338,
              472
            );
            this.state = 'chain_dash_windup';
            this.stateTimer = 430;
          } else {
            this.callbacks.onCameraShake(160, 0.01);
            this.enterRecover(460);
          }
        }
        break;
      }

      // ==================== PHASE 3 PATTERN 8: 전방위 일식 충격파 ====================
      case 'nova_windup': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        const progress = Phaser.Math.Clamp(1 - this.stateTimer / 860, 0, 1);
        const pulse = 0.6 + 0.4 * Math.sin(this.auraTime * 30);
        this.telegraphGfx.setDepth(this.groundY - 2);
        this.telegraphGfx.fillStyle(0xff1e4b, 0.16 + 0.28 * progress);
        this.telegraphGfx.fillEllipse(this.x, this.groundY, 370, 152);
        this.telegraphGfx.lineStyle(3.5, 0xffd466, 0.95 * pulse);
        this.telegraphGfx.strokeEllipse(this.x, this.groundY, 370 * (1.15 - 0.15 * progress), 152 * (1.15 - 0.15 * progress));
        this.sprite.setTint(Math.floor(this.stateTimer / 65) % 2 === 0 ? 0xff4268 : 0xffe082);
        if (this.stateTimer <= 0) {
          this.sprite.clearTint();
          this.state = 'nova_burst';
          this.stateTimer = 420;
          this.hitTriggered = false;
          this.playAnim('attack3', false);
        }
        break;
      }
      case 'nova_burst': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 320) {
          this.hitTriggered = true;
          soundEngine.playMegaCrash();
          this.callbacks.onCameraShake(340, 0.016);
          this.callbacks.onFloatingText?.(this.x, this.groundY - 144, '전방위 일식 충격파!', '#ff4268');

          // Close-range ground shockwave (jumpable!)
          if (Math.abs(player.x - this.x) <= 185 && absY <= 78 && player.z < 52) {
            this.callbacks.onBossMeleeHit(28, 340, 230);
          }

          // Omnidirectional 8-way eclipse slash waves!
          const dirs = [
            { vx: 360, vy: 0 },
            { vx: -360, vy: 0 },
            { vx: 310, vy: -95 },
            { vx: 310, vy: 95 },
            { vx: -310, vy: -95 },
            { vx: -310, vy: 95 },
            { vx: 180, vy: -145 },
            { vx: -180, vy: 145 },
          ];
          dirs.forEach((d) => {
            this.callbacks.onSpawnProjectile(
              'eclipse_slash',
              this.x + Math.sign(d.vx) * 28,
              this.groundY,
              24,
              d.vx,
              d.vy,
              22,
              1950
            );
          });
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(560);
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
          this.attackCooldown = this.round === 2 ? 180 : this.phase === 3 ? 280 : this.phase === 2 ? 420 : 580;
        }
        break;
      }
    }

    this.updateBasePhysics(dtSec, minX, maxX);
    this.renderDragonAwakening();
    this.renderTrueArchdemon();
  }

  private renderTrueArchdemon(): void {
    this.demonBodyGfx.clear();
    if (!this.alive || this.round !== 2 || this.state === 'teleport_vanish') return;

    const cx = Math.round(this.x);
    const cy = Math.round(this.groundY - this.z);
    const f = this.facing;
    const flash = this.demonFlashMs > 0;
    const pulse = 0.65 + 0.35 * Math.sin(this.auraTime * 9);
    const flap = Math.sin(this.auraTime * 7.8) * 30;
    const attacking =
      this.state === 'combo_hit1' ||
      this.state === 'combo_hit2' ||
      this.state === 'nova_burst' ||
      this.state === 'chain_dash_rush';

    this.demonBodyGfx.setDepth(this.groundY + 14);

    // 1. Shattered Blazing Blood-Eclipse Halo towering behind the Archdemon!
    this.demonBodyGfx.fillStyle(0x0c0310, 0.94);
    this.demonBodyGfx.fillCircle(cx, cy - 156, 62);
    this.demonBodyGfx.lineStyle(6, 0xff2b55, 0.96);
    this.demonBodyGfx.strokeCircle(cx, cy - 156, 62);
    this.demonBodyGfx.lineStyle(3, 0xffae42, 0.8 * pulse);
    this.demonBodyGfx.strokeCircle(cx, cy - 156, 70 + pulse * 6);

    // 2. Massive 310px-Span Tattered Crimson-Black Archdemon Wings!
    for (const side of [-1, 1]) {
      const tipX = cx + side * 165;
      const tipY = cy - 182 - flap;
      const midX = cx + side * 108;
      const midY = cy - 110 - flap * 0.45;
      const lowX = cx + side * 134;
      const lowY = cy - 42 - flap * 0.2;
      this.demonBodyGfx.fillStyle(0x5c0a1e, 0.92);
      this.demonBodyGfx.fillTriangle(cx + side * 18, cy - 110, tipX, tipY, lowX, lowY);
      this.demonBodyGfx.fillTriangle(cx + side * 14, cy - 82, midX, midY, lowX, lowY);
      this.demonBodyGfx.lineStyle(5, 0x160712, 0.98);
      this.demonBodyGfx.lineBetween(cx + side * 16, cy - 114, tipX, tipY);
      this.demonBodyGfx.lineBetween(tipX, tipY, lowX, lowY);
      this.demonBodyGfx.lineStyle(2.5, 0xff3b68, 0.94);
      this.demonBodyGfx.lineBetween(cx + side * 16, cy - 114, tipX, tipY);
    }

    // 3. Colossal Muscular Obsidian-Demon Legs & Torso with Molten Chest Fissures!
    const torsoCol = flash ? 0xffffff : 0x221024;
    // Muscular legs
    this.demonBodyGfx.fillStyle(torsoCol, 0.98);
    this.demonBodyGfx.fillRoundedRect(cx - 38, cy - 58, 28, 58, 8);
    this.demonBodyGfx.fillRoundedRect(cx + 10, cy - 58, 28, 58, 8);
    // Massive broad chest & spiked demonic pauldrons
    this.demonBodyGfx.fillStyle(torsoCol, 0.98);
    this.demonBodyGfx.fillRoundedRect(cx - 56, cy - 144, 112, 92, 16);
    this.demonBodyGfx.lineStyle(3.5, 0x7c2040, 0.96);
    this.demonBodyGfx.strokeRoundedRect(cx - 56, cy - 144, 112, 92, 16);
    // Glowing molten-gold volcanic chest fissure!
    this.demonBodyGfx.fillStyle(0xff4218, 0.95);
    this.demonBodyGfx.fillTriangle(cx, cy - 134, cx - 14, cy - 98, cx + 14, cy - 98);
    this.demonBodyGfx.fillTriangle(cx, cy - 64, cx - 12, cy - 102, cx + 12, cy - 102);
    this.demonBodyGfx.fillStyle(0xffe066, 0.96 * pulse);
    this.demonBodyGfx.fillEllipse(cx, cy - 100, 12, 44);

    // 4. Giant Roaring Horned Archdemon Head!
    const headY = cy - 166 + Math.sin(this.auraTime * 6) * 3;
    this.demonBodyGfx.fillStyle(flash ? 0xffffff : 0x2a1228, 0.98);
    this.demonBodyGfx.fillCircle(cx + f * 6, headY, 26);
    // Massive curved obsidian-gold demon horns
    this.demonBodyGfx.fillStyle(0x4a2c38, 0.98);
    this.demonBodyGfx.fillTriangle(cx - 12, headY - 14, cx - 54, headY - 56, cx - 2, headY - 22);
    this.demonBodyGfx.fillTriangle(cx + 20, headY - 14, cx + 62, headY - 56, cx + 10, headY - 22);
    // 4 Blazing Crimson-Gold Archdemon Eyes + Roaring Brimstone Maw!
    this.demonBodyGfx.fillStyle(0xff2b55, 0.98);
    this.demonBodyGfx.fillCircle(cx + f * 12 - 6, headY - 6, 4.5);
    this.demonBodyGfx.fillCircle(cx + f * 12 + 8, headY - 6, 4.5);
    this.demonBodyGfx.fillStyle(0xffe066, 0.98);
    this.demonBodyGfx.fillCircle(cx + f * 12 - 6, headY - 6, 2);
    this.demonBodyGfx.fillCircle(cx + f * 12 + 8, headY - 6, 2);
    // Blazing mouth core
    this.demonBodyGfx.fillStyle(0xff5a24, 0.96);
    this.demonBodyGfx.fillEllipse(cx + f * 12, headY + 10, 22, 12);
    this.demonBodyGfx.fillStyle(0xfff0a8, 0.96);
    this.demonBodyGfx.fillEllipse(cx + f * 12, headY + 10, 11, 6);

    // 5. Giant Flaming Demon Claw Arms (lunging forward during attacks!)
    const armReach = attacking ? 88 : 54;
    const armY = attacking ? cy - 68 : cy - 86;
    this.demonBodyGfx.lineStyle(18, torsoCol, 0.98);
    this.demonBodyGfx.lineBetween(cx + f * 36, cy - 124, cx + f * armReach, armY);
    this.demonBodyGfx.lineBetween(cx - f * 36, cy - 124, cx - f * 58, cy - 84);
    // Blazing magma demon claws!
    this.demonBodyGfx.fillStyle(0xff4224, 0.96);
    this.demonBodyGfx.fillCircle(cx + f * armReach, armY, 16);
    this.demonBodyGfx.fillStyle(0xffe066, 0.95);
    this.demonBodyGfx.fillTriangle(
      cx + f * (armReach + 6),
      armY - 12,
      cx + f * (armReach + 28),
      armY,
      cx + f * (armReach + 6),
      armY + 12
    );
  }

  private renderDragonAwakening(): void {
    this.dragonWingGfx.clear();
    if (!this.alive || this.round === 2 || this.phase < 2 || this.state === 'teleport_vanish') return;

    const cx = Math.round(this.x);
    const cy = Math.round(this.groundY - this.z - 88);
    const flap = Math.sin(this.auraTime * (this.phase === 3 ? 7.5 : 5.2)) * 22;
    const span = this.phase === 3 ? 132 : 108;
    const wingFill = this.phase === 3 ? 0x6a092c : 0x3b0b38;
    const wingEdge = this.phase === 3 ? 0xff3662 : 0xb84dff;

    this.dragonWingGfx.setDepth(this.groundY - 2);

    // Massive Blazing Blood Eclipse Solar Corona behind Ashvael's Dragon Form!
    this.dragonWingGfx.fillStyle(0x0c0412, 0.92);
    this.dragonWingGfx.fillCircle(cx, cy - 28, this.phase === 3 ? 52 : 40);
    this.dragonWingGfx.lineStyle(this.phase === 3 ? 6 : 4, this.phase === 3 ? 0xff2b55 : 0xd14eff, 0.92);
    this.dragonWingGfx.strokeCircle(cx, cy - 28, this.phase === 3 ? 52 : 40);

    // Giant Left & Right Articulated Abyssal Dragon Wings!
    for (const side of [-1, 1]) {
      const tipX = cx + side * span;
      const tipY = cy - 64 - flap;
      const midX = cx + side * (span * 0.65);
      const midY = cy - 18 - flap * 0.4;
      const lowX = cx + side * (span * 0.82);
      const lowY = cy + 28 - flap * 0.25;

      this.dragonWingGfx.fillStyle(wingFill, 0.9);
      this.dragonWingGfx.fillTriangle(cx, cy - 8, tipX, tipY, lowX, lowY);
      this.dragonWingGfx.fillTriangle(cx, cy + 12, midX, midY, lowX, lowY);
      this.dragonWingGfx.lineStyle(3.5, wingEdge, 0.96);
      this.dragonWingGfx.lineBetween(cx, cy - 10, tipX, tipY);
      this.dragonWingGfx.lineBetween(tipX, tipY, lowX, lowY);
      this.dragonWingGfx.lineBetween(cx, cy - 4, midX, midY);
    }

    // Whipping Barbed Dragon Tail behind legs
    const tailDir = -this.facing;
    const sway = Math.sin(this.auraTime * 6.4) * 18;
    const t1x = cx + tailDir * 58;
    const t1y = this.groundY - this.z - 22 + sway * 0.5;
    const t2x = cx + tailDir * 108;
    const t2y = this.groundY - this.z - 36 - sway;
    this.dragonWingGfx.lineStyle(9, 0x240a29, 0.95);
    this.dragonWingGfx.lineBetween(cx, this.groundY - this.z - 28, t1x, t1y);
    this.dragonWingGfx.lineBetween(t1x, t1y, t2x, t2y);
    this.dragonWingGfx.lineStyle(3, wingEdge, 0.92);
    this.dragonWingGfx.lineBetween(cx, this.groundY - this.z - 28, t1x, t1y);
    this.dragonWingGfx.lineBetween(t1x, t1y, t2x, t2y);
    // Spiked dragon tail spearhead
    this.dragonWingGfx.fillStyle(wingEdge, 0.96);
    this.dragonWingGfx.fillTriangle(t2x, t2y - 9, t2x, t2y + 9, t2x + tailDir * 22, t2y);
  }

  private chooseNextPattern(
    absX: number,
    absY: number,
    activeMinionCount: number,
    player: Player,
    _minX: number,
    _maxX: number
  ): void {
    type PatternKey = 'combo' | 'wave3' | 'teleport' | 'meteor' | 'beam' | 'summon' | 'chain_dash' | 'nova';

    const seq: PatternKey[] =
      this.phase === 1
        ? ['combo', 'wave3', 'teleport', 'combo', 'wave3']
        : this.phase === 2
          ? ['meteor', 'beam', 'combo', 'summon', 'wave3', 'teleport']
          : ['chain_dash', 'nova', 'beam', 'meteor', 'teleport', 'chain_dash'];

    let chosen = seq[this.patternIndex % seq.length];
    this.patternIndex++;

    if (chosen === 'summon' && activeMinionCount >= 2) {
      chosen = 'meteor';
    }
    if (chosen === 'combo' && absX > 220) {
      chosen = this.phase === 3 ? 'chain_dash' : 'teleport';
    }
    if (chosen === 'wave3' && absX < 105 && absY < 40) {
      chosen = 'combo';
    }

    if (chosen === 'combo') {
      this.state = 'combo_windup';
      this.stateTimer = this.phase === 3 ? 400 : 520;
      this.playAnim('attack1');
    } else if (chosen === 'wave3') {
      this.state = 'wave3_windup';
      this.stateTimer = this.phase === 3 ? 440 : 560;
      this.playAnim('magic');
    } else if (chosen === 'teleport') {
      this.state = 'teleport_vanish';
      this.stateTimer = 240;
      this.playAnim('magic', false);
      soundEngine.playTeleport();
    } else if (chosen === 'meteor') {
      this.state = 'meteor_cast';
      this.stateTimer = 960;
      this.hitTriggered = false;
      this.playAnim('magic', false);
    } else if (chosen === 'beam') {
      this.beamLaneY = Phaser.Math.Clamp(player.groundY, 342, 470);
      this.groundY = this.beamLaneY;
      this.state = 'beam_windup';
      this.stateTimer = this.phase === 3 ? 740 : 860;
      this.playAnim('magic', false);
      soundEngine.playTrapTelegraph();
    } else if (chosen === 'summon') {
      this.state = 'summon_cast';
      this.stateTimer = 860;
      this.hitTriggered = false;
      this.playAnim('magic', false);
    } else if (chosen === 'chain_dash') {
      this.chainDashRemaining = this.round === 2 ? 4 : 3;
      this.state = 'chain_dash_windup';
      this.stateTimer = this.round === 2 ? 380 : 480;
      this.playAnim('guard', false);
    } else {
      this.state = 'nova_windup';
      this.stateTimer = 860;
      this.playAnim('magic', false);
      soundEngine.playTrapTelegraph();
    }
  }

  private enterRecover(ms: number): void {
    this.state = 'recover';
    this.stateTimer = ms;
    this.vx = 0;
    this.vy = 0;
    this.sprite.clearTint().setAlpha(1);
  }

  private drawGroundTelegraphBox(cx: number, cy: number, width: number, height: number, color: number): void {
    const pulse = 0.48 + 0.35 * Math.sin(this.auraTime * 26);
    this.telegraphGfx.setDepth(cy - 2);
    this.telegraphGfx.fillStyle(color, 0.28 * pulse);
    this.telegraphGfx.fillRect(cx - width / 2, cy - height / 2, width, height);
    this.telegraphGfx.lineStyle(2.5, 0xffd466, 0.9 * pulse);
    this.telegraphGfx.strokeRect(cx - width / 2, cy - height / 2, width, height);
  }

  public override destroy(): void {
    this.telegraphGfx.destroy();
    this.beamGfx.destroy();
    this.auraGfx.destroy();
    this.dragonWingGfx.destroy();
    this.demonBodyGfx.destroy();
    super.destroy();
  }
}
