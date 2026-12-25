import type { BossPose } from '../graphics/boss/Pose';
import Phaser from 'phaser';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';
import { ASHVAEL_COUNTER, ASHVAEL_SLASH as slash, ASHVAEL_SLASH_RATE, chooseBossMove } from '../systems/BossTactics';

type AshvaelMove = 'combo' | 'wave3' | 'teleport' | 'meteor' | 'beam' | 'summon' | 'chain_dash' | 'nova';

type AshvaelState =
  | 'intro'
  | 'stalk'
  | 'counter_windup'
  | 'counter_slash'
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
 * Final Stage Boss: 일식의 군주 아슈바엘 (Ashvael, Sovereign of the Blood Eclipse)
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
  public override readonly elementalResistances = ['dark'] as const;

  private state: AshvaelState = 'intro';
  private stateTimer = 1200;
  private attackCooldown = 800;
  private lastMove?: AshvaelMove;
  private hitTriggered = false;
  private dashDir: 1 | -1 = -1;
  private chainDashRemaining = 0;
  private teleportTargetX = 2700;
  private teleportTargetY = 400;
  private beamLaneY = 400;
  private afterimageTimer = 0;
  private mark?: BossPose['mark'];
  private ray?: BossPose['ray'];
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
    this.playAnim('idle');
    soundEngine.playBossEntrance('ashvael');
  }

  public override playAnim(suffix: string, ignoreIfPlaying = true, rate = 1): void {
    super.playAnim(suffix, ignoreIfPlaying);
    // Phaser keeps timeScale between animations, including an interrupting stun.
    this.sprite.anims.timeScale = rate;
    if (rate !== 1) this.setMotionAction(this.motionAction, this.motionActionDuration / rate);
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
    this.lastMove = undefined;
    this.guardMs = 0;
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
      this.phase2Pending || !this.alive ||
      this.transformingToRound2 ||
      this.state === 'intro' ||
      this.state === 'phase_roar' ||
      this.state === 'teleport_vanish' ||
      this.state === 'teleport_telegraph'
    );
  }

  public override get countering(): boolean {
    return this.state === 'counter_windup';
  }

  public override tryGuard(hitDirX: number, melee: boolean): 'guard' | 'perfect' | undefined {
    if (this.round !== 1 || !super.tryGuard(hitDirX, melee)) return;
    if (!melee || BossBase.GUARD_DURATION_MS - this.guardMs > 110) return 'guard';
    // The blade stays aimed at the blocked side. A sidestep or an ally's
    // stun can prevent the reply. Even a miss leaves a full opening.
    this.guardMs = 0;
    this.guardCooldownMs = 6000;
    this.state = 'counter_windup';
    this.stateTimer = ASHVAEL_COUNTER.windupMs;
    this.setMotionAction('windup', this.stateTimer);
    soundEngine.playTrapTelegraph();
    return 'perfect';
  }

  public takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number): boolean {
    if (this.isInvulnerable()) return false;
    this.guardMs = 0;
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
        this.beginPhase2(this.callbacks, () => this.enterPhaseTransition(2));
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
        this.mark = undefined;
        this.ray = undefined;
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
      this.mark = undefined;
      this.ray = undefined;
      return true;
    }
    return false;
  }

  private enterPhaseTransition(nextPhase: 2 | 3): void {
    this.phase = nextPhase;
    this.state = 'phase_roar';
    this.stateTimer = 1250;
    this.mark = undefined;
    this.ray = undefined;
    this.vx = 0;
    this.vy = 0;
    this.sprite.setAlpha(1);
    this.playAnim('magic', false);
    soundEngine.playBossSlam();
    soundEngine.playBossRoar();
    if (nextPhase === 2) {
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), 'PHASE 2 — 심연의 재림!', '#d89eff');
      this.callbacks.onPhase2Awaken(this);
    } else {
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), 'PHASE 3 — 붉은 일식 개방!', '#ff4268');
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

    this.mark = undefined;
    this.ray = undefined;

    if (this.updateGuard(dtMs, player, this.round === 1 && this.state === 'stalk')) {
      this.updateBasePhysics(dtSec, minX, maxX);
      return;
    }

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
          this.chooseNextPattern(absX, absY, activeMinionCount, player);
        }
        break;
      }

      case 'counter_windup': {
        this.stateTimer -= dtMs;
        if (this.stateTimer <= 0) {
          this.state = 'counter_slash';
          this.stateTimer = 240;
          this.playAnim('attack1', false);
          this.callbacks.onBossAttackSlash?.(this, 'blade', 0xffcb65);
          soundEngine.playSwing(0.86);
          const { reach, halfWidth, height } = ASHVAEL_COUNTER;
          for (const hero of this.callbacks.getAliveHeroes?.() ?? [player]) {
            const forward = (hero.x - this.x) * this.facing;
            if (!hero.alive || forward < 0 || forward > reach || Math.abs(hero.groundY - this.groundY) > halfWidth || hero.z >= height) continue;
            this.callbacks.onBossTargetHit?.(hero, 15, 185, 0, this.x);
          }
        }
        break;
      }
      case 'counter_slash': {
        this.stateTimer -= dtMs;
        if (this.stateTimer <= 0) this.enterRecover(690);
        break;
      }

      // ==================== PHASE 1 PATTERN 1: 심연 대검 2연격 ====================
      case 'combo_windup': {
        this.vx = 0;
        this.vy = 0;
        this.facing = dx >= 0 ? 1 : -1;
        this.stateTimer -= dtMs;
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
          this.stateTimer = slash.heavy.swingMs + slash.heavy.recoveryMs;
          this.hitTriggered = false;
          this.vx = this.facing * 290;
          this.playAnim('attack3', false, ASHVAEL_SLASH_RATE);
          this.callbacks.onBossAttackSlash?.(this, 'heavy', 0xff5821);
          soundEngine.playSwing(0.62);
        }
        break;
      }
      case 'combo_hit2': {
        this.stateTimer -= dtMs;
        this.vx *= Math.pow(0.12, dtSec);
        if (!this.hitTriggered && this.stateTimer <= slash.heavy.recoveryMs) {
          this.hitTriggered = true;
          soundEngine.playBossSlam();
          this.callbacks.onCameraShake(190, 0.011);
          if (Math.abs(player.x - (this.x + this.facing * 72)) <= 112 && absY <= 48 && player.z < 64) {
            this.callbacks.onBossMeleeHit(24 + this.phase * 3, 300, 215);
          }
          this.releaseSlash('heavy');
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
        if (this.stateTimer <= 0) {
          this.sprite.clearTint();
          this.state = 'wave3_fire';
          this.stateTimer = slash.wave.swingMs + slash.wave.recoveryMs;
          this.hitTriggered = false;
          this.playAnim('attack2', false, ASHVAEL_SLASH_RATE);
        }
        break;
      }
      case 'wave3_fire': {
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= slash.wave.recoveryMs) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          this.callbacks.onCameraShake(150, 0.008);
          this.releaseSlash('wave');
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
        this.mark = { shape: 'warp', x: this.x, y: this.groundY, progress };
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
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'teleport_burst', x: this.x, y: this.groundY,
            color: this.phase === 3 ? 0xff2458 : 0xb84dff, accent: 0xffd066, scale: 1.08,
          });
          this.callbacks.onBossAttackSlash?.(this, 'heavy', this.phase === 3 ? 0xff2458 : 0xc752ff);
          if (this.sprite.visible) this.callbacks.onSpawnAfterimage?.(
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
        // Full-arena horizontal beam warning corridor at beamLaneY!
        const beamX0 = this.facing > 0 ? this.x + 28 : minX;
        const beamW = this.facing > 0 ? maxX - (this.x + 28) : this.x - 28 - minX;
        this.mark = { shape: 'lane', x: beamX0, y: this.beamLaneY, width: Math.max(120, beamW), progress };
        this.ray = {
          x: this.x + this.facing * 72, y: this.beamLaneY - 63, charge: progress,
          tx: this.facing > 0 ? maxX : minX, ty: this.beamLaneY - 63,
        };

        if (this.stateTimer <= 0) {
          this.state = 'beam_fire';
          this.stateTimer = 540;
          this.beamHits.reset();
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
        const by = this.beamLaneY - 63;
        this.ray = {
          x: this.x + this.facing * 72, y: by,
          tx: this.facing > 0 ? beamX0 + beamW : beamX0, ty: by, fade: Math.max(0, fade),
        };
        this.mark = { shape: 'scorch', x: beamX0, y: this.beamLaneY, width: beamW, progress: Math.max(0, fade) };

        // Only Leonis can guard magic. Other heroes can change lanes, jump or evade.
        if (this.stateTimer > 120) {
          this.callbacks.onBossBeam?.(
            { kind: 'eclipse', x: this.x, lane: this.beamLaneY, facing: this.facing },
            this.beamHits, this.auraTime * 1000, this.round === 2 ? 32 : this.phase === 3 ? 28 : 24, 330, 220
          );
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
          this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '심연의 망령 소환!', '#c77dff');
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
          if (this.sprite.visible) this.callbacks.onSpawnAfterimage?.(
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
            this.setMotionAction('windup', this.stateTimer);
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
        const progress = Phaser.Math.Clamp(1 - this.stateTimer / slash.nova.windupMs, 0, 1);
        this.mark = { shape: 'nova', x: this.x, y: this.groundY, progress };
        this.sprite.setTint(Math.floor(this.stateTimer / 65) % 2 === 0 ? 0xff4268 : 0xffe082);
        if (this.stateTimer <= 0) {
          this.sprite.clearTint();
          this.state = 'nova_burst';
          this.stateTimer = slash.nova.swingMs + slash.nova.recoveryMs;
          this.hitTriggered = false;
          this.playAnim('attack3', false, ASHVAEL_SLASH_RATE);
        }
        break;
      }
      case 'nova_burst': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= slash.nova.recoveryMs) {
          this.hitTriggered = true;
          soundEngine.playMegaCrash();
          this.callbacks.onCameraShake(340, 0.016);
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'eclipse_nova', x: this.x, y: this.groundY,
            color: this.round === 2 ? 0xff3b22 : 0xff2458, accent: 0xffd066, scale: this.round === 2 ? 1.18 : 1.0,
          });
          this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '전방위 일식 충격파!', '#ff4268');

          // Close-range ground shockwave (jumpable!)
          if (Math.abs(player.x - this.x) <= 185 && absY <= 78 && player.z < 52) {
            this.callbacks.onBossMeleeHit(28, 340, 230, true);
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
              d.vx * ASHVAEL_SLASH_RATE,
              d.vy * ASHVAEL_SLASH_RATE,
              22,
              1950,
              'ashvael_slash'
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
  }

  private releaseSlash(style: 'wave' | 'heavy'): void {
    const { height, forward } = slash[style];
    const x = this.x + this.facing * forward;
    this.callbacks.onBossImpactVfx?.({
      t: 'boss_fx', kind: 'ashvael_slash', slash: style, x, y: this.groundY, z: height, facing: this.facing,
    });
    const heavy = style === 'heavy';
    const lanes = heavy ? [0] : this.phase === 3 ? [-110, -55, 0, 55, 110] : [-78, 0, 78];
    const speed = heavy ? slash.heavy.speed : (this.phase === 3 ? 420 : 350) * ASHVAEL_SLASH_RATE;
    for (const vy of lanes) {
      this.callbacks.onSpawnProjectile(
        'eclipse_slash', x, this.groundY, height, this.facing * speed, vy * ASHVAEL_SLASH_RATE,
        (heavy ? 18 : 17) + this.phase * 2, heavy ? 1450 : 2100, 'ashvael_slash'
      );
    }
  }

  private get waveWindupMs(): number {
    return this.phase === 3 ? slash.wave.fastWindupMs : slash.wave.windupMs;
  }

  private slashPose() {
    if (!this.alive || this.stunTimer > 0 || this.transformingToRound2) return;
    const style = this.state === 'wave3_windup' || this.state === 'wave3_fire' ? 'wave'
      : this.state === 'nova_windup' || this.state === 'nova_burst' ? 'nova'
      : this.state === 'combo_hit2' ? 'heavy' : undefined;
    if (!style) return;
    const preparing = this.state.endsWith('_windup');
    if (!preparing && this.hitTriggered) return;
    const { swingMs, recoveryMs } = slash[style];
    const duration = swingMs + (style === 'wave' ? this.waveWindupMs : style === 'nova' ? slash.nova.windupMs : 0);
    const remaining = this.stateTimer + (preparing ? swingMs : -recoveryMs);
    return { slash: style, windup: Phaser.Math.Clamp(1 - remaining / duration, 0, 1) } as const;
  }

  public override getArtPose(): BossPose | undefined {
    const charge = this.slashPose();
    if (this.round !== 2 && this.phase < 2 && !charge && !this.mark && !this.ray && !this.guardMs && this.state !== 'counter_windup') return;
    return {
      ...charge,
      ray: this.ray,
      mark: this.mark,
      kind: this.round === 2 ? 'archdemon' : 'corona', t: this.auraTime, state: this.guardMs ? 'guard' : this.state,
      phase: this.phase, flash: this.demonFlashMs > 0,
    };
  }

  private chooseNextPattern(
    absX: number,
    absY: number,
    activeMinionCount: number,
    player: Player,
    preview?: AshvaelMove
  ): void {
    const aligned = absY <= 40;
    const close = absX <= 150 && aligned;
    const chosen = preview ?? chooseBossMove({
      combo: this.phase < 3 && absX <= 220 ? (close ? 7 : 2) : 0,
      wave3: this.phase < 3 ? (aligned && !close ? 5 : 1) : 0,
      teleport: !aligned || absX > 320 ? 5 : 2,
      meteor: this.phase >= 2 ? (close ? 2 : 4) : 0,
      beam: this.phase >= 2 ? (absX > 240 ? 5 : 2) : 0,
      summon: this.phase === 2 && activeMinionCount < 2 ? 3 : 0,
      chain_dash: this.phase === 3 ? (close ? 3 : 6) : 0,
      nova: this.phase === 3 && absX < 310 ? (close ? 6 : 2) : 0,
    }, this.lastMove);
    this.lastMove = chosen;

    if (chosen === 'combo') {
      this.state = 'combo_windup';
      this.stateTimer = this.phase === 3 ? 400 : 520;
      this.playAnim('guard');
      this.setMotionAction('windup', this.stateTimer);
    } else if (chosen === 'wave3') {
      this.state = 'wave3_windup';
      this.stateTimer = this.waveWindupMs;
      this.playAnim('magic');
    } else if (chosen === 'teleport') {
      this.state = 'teleport_vanish';
      this.stateTimer = 240;
      this.playAnim('magic', false);
      soundEngine.playTeleport();
      this.callbacks.onBossImpactVfx?.({
        t: 'boss_fx', kind: 'teleport_burst', x: this.x, y: this.groundY,
        color: 0xb84dff, accent: 0xff3b78, scale: 0.92,
      });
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
      this.setMotionAction('windup', this.stateTimer);
    } else {
      this.state = 'nova_windup';
      this.stateTimer = slash.nova.windupMs;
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
}
