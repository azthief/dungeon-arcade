import type { BossPose } from '../graphics/boss/Pose';
import Phaser from 'phaser';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';
import { STAGE1_CONFIG } from '../data/stage1';
import { chooseBossMove, OSSIAN_SKULLS } from '../systems/BossTactics';

const { barrage, warp } = OSSIAN_SKULLS;

type OssianMove = 'beam' | 'barrage' | 'gaze' | 'awaken' | 'warp' | 'curse';

type OssianState =
  | 'intro'
  | 'float_stalk'
  | 'eyebeam_windup'
  | 'eyebeam_sweep'
  | 'barrage_windup'
  | 'barrage_fire'
  | 'petrify_windup'
  | 'petrify_flash'
  | 'curse_cast'
  | 'summon_cast'
  | 'teleport_fade'
  | 'teleport_arrive'
  | 'phase2_roar'
  | 'recover';

/**
 * Stage 4B: 심연의 백골 비홀더 오시안 (Ossian, The Abyssal Beholder)
 * Giant floating bone-sphere monster with a central tracking abyssal eye & 6 writhing eye-stalks!
 * Patterns:
 * 1. Sweeping Necro Eye-Beam (central eye fires a sweeping cyan-violet laser lane!)
 * 2. The forward eye stalks channel a fan of skulls through a single rift.
 * 3. Room-wide Gaze of Petrification (turn away before the flash)
 * 4. Cursed Necro-Bolt Pillars (telegraphed floor strikes)
 * 5. Spectral Teleport + Statue Awakening
 */
export class BossOssian extends BossBase {
  public readonly displayNameKo = '심연의 백골 비홀더 오시안';
  public readonly displayNameEn = 'OSSIAN, THE ABYSSAL BEHOLDER';
  public readonly phase2BannerKo = '오시안 — 심연의 대마안 완전 개안! (PHASE 2)';
  public readonly phase2LabelKo = 'PHASE 2 — 심연 대마안 개안';
  public readonly hudBarColorPhase1 = 0x26b8d9;
  public readonly hudBarColorPhase2 = 0x9b5cff;
  public readonly hudBorderColor = 0x4cf0ff;
  public override readonly elementalResistances = ['dark'] as const;

  private state: OssianState = 'intro';
  private stateTimer = 1100;
  private attackCooldown = 780;
  private lastMove?: OssianMove;
  private hitTriggered = false;
  private teleportTargetX = 0;
  private teleportTargetY = 400;
  private beamAngle = Math.PI;
  private beamSweepDir = 1;
  private eyeLookX = -1;
  private eyeLookY = 0;
  private animTime = 0;
  private flashTimerMs = 0;
  private antiMagicFlashMs = 0;

  private mark?: BossPose['mark'];
  private ray?: BossPose['ray'];
  private callbacks: BossCallbacks;

  constructor(scene: Phaser.Scene, x: number, groundY: number, callbacks: BossCallbacks) {
    super(scene, 'enemy_ossian', x, groundY, 720, 1.65);
    this.scoreValue = 5800;
    this.isUndead = true;
    this.magicImmune = true;
    this.facing = -1;
    this.z = 38;
    this.callbacks = callbacks;

    // Hide humanoid fallback sprite — render full giant floating Beholder!
    this.sprite.setVisible(false);
    soundEngine.playBossEntrance('ossian');
  }

  public override getHitTargets() {
    return [{ x: this.x, groundY: this.groundY, rx: 58, ry: 40 }];
  }

  public override onMagicBlocked(): void {
    this.antiMagicFlashMs = 460;
    soundEngine.playGuard(true);
  }

  public isInvulnerable(): boolean {
    return this.phase2Pending || !this.alive || this.state === 'phase2_roar' || this.state === 'intro' || this.state === 'teleport_fade';
  }

  public takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number): boolean {
    if (this.isInvulnerable()) return false;
    const prevHp = this.hp;
    this.hp = Math.max(0, this.hp - amount);
    this.recordDamageTrailHit(prevHp);
    this.flashTimerMs = 95;
    this.triggerHitFlash(80);

    if (this.state === 'float_stalk' || this.state === 'recover') {
      this.vx = dirX * knockbackX * 0.28;
      if (launchZ > 180) {
        this.hurtTimer = 110;
      }
    }

    if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
      this.beginPhase2(this.callbacks, () => {
        this.phase = 2;
        this.state = 'phase2_roar';
        this.stateTimer = 1150;
        this.mark = undefined;
        this.ray = undefined;
        this.vx = 0;
        this.vy = 0;
        soundEngine.playBossRoar();
        this.callbacks.onPhase2Awaken(this);
      });
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.mark = undefined;
      this.ray = undefined;
      this.stunGfx.clear();
      return true;
    }
    return false;
  }

  public updateBoss(dtSec: number, player: Player, minX: number, maxX: number, activeMinionCount = 0): void {
    if (!this.alive) return;
    const dtMs = dtSec * 1000;
    this.animTime += dtSec;
    if (this.flashTimerMs > 0) this.flashTimerMs = Math.max(0, this.flashTimerMs - dtMs);
    if (this.antiMagicFlashMs > 0) this.antiMagicFlashMs = Math.max(0, this.antiMagicFlashMs - dtMs);

    // Track player with the giant central pupil
    const toPx = player.x - this.x;
    const toPy = player.groundY - 40 - (this.groundY - this.z - 52);
    const len = Math.max(1, Math.hypot(toPx, toPy));
    this.eyeLookX = toPx / len;
    this.eyeLookY = toPy / len;

    // Gentle hovering bob (swoops lower during recover/float_stalk so melee classes reach easily)
    const targetZ = this.state === 'recover' ? 18 : this.state === 'eyebeam_sweep' ? 30 : 34 + Math.sin(this.animTime * 3.1) * 11;
    this.z += (targetZ - this.z) * Math.min(1, dtSec * 6);

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dtMs);
      this.vx *= Math.pow(0.05, dtSec);
      this.vy = 0;
      this.mark = undefined;
      this.ray = undefined;
      this.z = 16;
      this.updateBasePhysics(dtSec, minX, maxX);
      this.renderBossStunVisuals(dtSec);
      return;
    }

    if (this.hurtTimer > 0) {
      this.hurtTimer = Math.max(0, this.hurtTimer - dtMs);
      this.vx *= Math.pow(0.04, dtSec);
      this.updateBasePhysics(dtSec, minX, maxX);
      this.renderBossStunVisuals(dtSec);
      return;
    }

    this.stateTimer -= dtMs;
    const dx = player.x - this.x;
    const dy = player.groundY - this.groundY;

    switch (this.state) {
      case 'intro': {
        this.vx = 0;
        this.vy = 0;
        this.facing = -1;
        if (this.stateTimer <= 0) {
          this.state = 'float_stalk';
          this.attackCooldown = 650;
          this.callbacks.onSummonMinion('weeping_statue', minX + (maxX - minX) * 0.36, 367);
          this.callbacks.onSummonMinion('weeping_statue', minX + (maxX - minX) * 0.6, 440);
        }
        break;
      }

      case 'phase2_roar': {
        this.vx = 0;
        this.vy = 0;
        if (this.stateTimer <= 0) {
          this.lastMove = 'beam';
          this.state = 'eyebeam_windup';
          this.stateTimer = 760;
          this.facing = dx >= 0 ? 1 : -1;
          this.beamAngle = this.facing > 0 ? -0.35 : Math.PI + 0.35;
          this.beamSweepDir = this.facing > 0 ? 1 : -1;
          soundEngine.playTrapTelegraph();
          this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '대마안 광선 전개!', '#7ef4ff');
        }
        break;
      }

      case 'float_stalk': {
        this.facing = dx >= 0 ? 1 : -1;
        const preferredDist = this.phase === 2 ? 220 : 250;
        const speedX = this.phase === 2 ? 128 : 102;
        const speedY = this.phase === 2 ? 96 : 78;

        if (Math.abs(dx) > preferredDist + 36) {
          this.vx = Math.sign(dx) * speedX;
        } else if (Math.abs(dx) < preferredDist - 55) {
          this.vx = -Math.sign(dx) * speedX * 0.72;
        } else {
          this.vx = Math.sin(this.animTime * 2.2) * 45;
        }
        this.vy = Math.abs(dy) > 14 ? Math.sign(dy) * speedY : 0;

        this.attackCooldown -= dtMs;
        if (this.attackCooldown <= 0) {
          this.chooseNextPattern(player, minX, maxX, activeMinionCount);
        }
        break;
      }

      case 'eyebeam_windup': {
        this.vx = 0;
        this.vy = 0;
        const progress = Phaser.Math.Clamp(1 - this.stateTimer / 760, 0, 1);
        this.ray = { ...this.eyeBeam(), charge: progress };
        if (this.stateTimer <= 0) {
          this.state = 'eyebeam_sweep';
          this.stateTimer = this.phase === 2 ? 1250 : 980;
          soundEngine.playLightning();
          this.callbacks.onCameraShake(260, 0.008);
        }
        break;
      }

      case 'eyebeam_sweep': {
        this.vx = 0;
        this.vy = 0;
        const sweepRate = this.phase === 2 ? 1.05 : 0.85;
        this.beamAngle += this.beamSweepDir * sweepRate * dtSec;
        const beam = this.eyeBeam();
        this.ray = beam;

        this.callbacks.onBossBeam?.(
          beam,
          this.beamHits, this.animTime * 1000, this.phase === 2 ? 15 : 11, 70, 0
        );

        if (this.stateTimer <= 0) {
          this.ray = undefined;
          this.state = 'recover';
          this.stateTimer = this.phase === 2 ? 520 : 680;
        }
        break;
      }

      case 'petrify_windup': {
        this.vx = 0;
        this.vy = 0;
        const progress = Phaser.Math.Clamp(1 - this.stateTimer / 860, 0, 1);
        const { walkMinY, walkMaxY } = STAGE1_CONFIG;
        this.mark = { shape: 'gaze', x: (minX + maxX) / 2, y: (walkMinY + walkMaxY) / 2, progress };
        if (this.stateTimer <= 0) {
          this.state = 'petrify_flash';
          this.stateTimer = 320;
          this.hitTriggered = false;
        }
        break;
      }

      case 'petrify_flash': {
        if (!this.hitTriggered) {
          this.hitTriggered = true;
          this.mark = undefined;
          soundEngine.playLightning();
          this.callbacks.onCameraShake(200, 0.008);
          for (const hero of this.callbacks.getAliveHeroes?.() ?? [player]) {
            if (!hero.alive) continue;
            if ((this.x - hero.x) * hero.facing > 0) {
              this.callbacks.onPetrify?.(hero, this.phase === 2 ? 25 : 19);
            } else {
              this.callbacks.onFloatingText?.(hero.x, hero.groundY - 96, '시선 회피 성공!', '#7ef4ff');
            }
          }
        }
        if (this.stateTimer <= 0) {
          this.state = 'recover';
          this.stateTimer = 600;
        }
        break;
      }

      case 'barrage_windup': {
        this.vx = 0;
        this.vy = 0;
        if (this.stateTimer <= 0) {
          this.state = 'barrage_fire';
          this.stateTimer = 360;
          this.hitTriggered = false;
        }
        break;
      }

      case 'barrage_fire': {
        if (!this.hitTriggered) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          const { speed, spread, damage } = this.phase === 2 ? barrage.enraged : barrage.normal;
          const x = this.x + this.facing * barrage.forward;
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'ossian_barrage', x, y: this.groundY, z: barrage.height,
            facing: this.facing, color: this.phase === 2 ? 0xbb74ff : 0x40eeff,
          });
          for (const vy of spread) {
            this.callbacks.onSpawnProjectile(
              'soul_orb', x, this.groundY, barrage.height, this.facing * speed,
              vy, damage, 2150, 'ossian_skull'
            );
          }
        }
        if (this.stateTimer <= 0) {
          this.state = 'recover';
          this.stateTimer = 560;
        }
        break;
      }

      case 'curse_cast': {
        this.vx = 0;
        this.vy = 0;
        if (!this.hitTriggered && this.stateTimer <= 340) {
          this.hitTriggered = true;
          soundEngine.playTrapTelegraph();
          const strikes = this.phase === 2 ? 4 : 3;
          for (let i = 0; i < strikes; i++) {
            const tx = i === 0 ? player.x : Phaser.Math.Clamp(player.x + (i % 2 === 1 ? -115 : 115) * Math.ceil(i / 2), minX + 55, maxX - 55);
            const ty = i === 0 ? player.groundY : Phaser.Math.Clamp(358 + ((i * 39) % 100), 350, 465);
            this.callbacks.onSpawnTelegraphStrike(tx, ty, this.phase === 2 ? 21 : 17, 'cursed_bolt', 880, 52, 28);
          }
        }
        if (this.stateTimer <= 0) {
          this.state = 'recover';
          this.stateTimer = 580;
        }
        break;
      }

      case 'summon_cast': {
        this.vx = 0;
        this.vy = 0;
        if (!this.hitTriggered && this.stateTimer <= 420) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          const sx1 = Phaser.Math.Clamp(this.x - this.facing * 95, minX + 55, maxX - 55);
          const sy1 = Phaser.Math.Clamp(this.groundY - 26, 352, 462);
          this.callbacks.onAwakenStatues?.();
          if (activeMinionCount < 2) {
            this.callbacks.onSummonMinion(this.phase === 2 ? 'intellect_devourer' : 'spore_mite', sx1, sy1);
          }
          if (activeMinionCount < 1) {
            const sx2 = Phaser.Math.Clamp(this.x + this.facing * 120, minX + 55, maxX - 55);
            const sy2 = Phaser.Math.Clamp(this.groundY + 28, 352, 462);
            this.callbacks.onSummonMinion('weeping_statue', sx2, sy2);
          }
        }
        if (this.stateTimer <= 0) {
          this.state = 'recover';
          this.stateTimer = 580;
        }
        break;
      }

      case 'teleport_fade': {
        this.vx = 0;
        this.vy = 0;
        const progress = Phaser.Math.Clamp(1 - this.stateTimer / 520, 0, 1);
        this.mark = { shape: 'warp', x: this.teleportTargetX, y: this.teleportTargetY, progress };
        if (this.stateTimer <= 0) {
          this.x = this.teleportTargetX;
          this.groundY = this.teleportTargetY;
          this.facing = player.x >= this.x ? 1 : -1;
          this.mark = undefined;
          soundEngine.playTeleport();
          this.state = 'teleport_arrive';
          this.stateTimer = warp.arriveMs;
          this.hitTriggered = false;
        }
        break;
      }

      case 'teleport_arrive': {
        if (!this.hitTriggered && this.stateTimer <= warp.arriveMs - warp.windupMs) {
          this.hitTriggered = true;
          this.callbacks.onCameraShake(140, 0.006);
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'ossian_warp', x: this.x, y: this.groundY, z: warp.height,
            color: this.phase === 2 ? 0xbb74ff : 0x40eeff,
          });
          for (const dir of [1, -1]) {
            this.callbacks.onSpawnProjectile(
              'soul_orb', this.x + dir * warp.forward, this.groundY, warp.height,
              dir * warp.speed, 0, 14, 1500, 'ossian_skull'
            );
          }
        }
        if (this.stateTimer <= 0) {
          this.state = 'recover';
          this.stateTimer = 480;
        }
        break;
      }

      case 'recover': {
        this.vx = 0;
        this.vy = 0;
        if (this.stateTimer <= 0) {
          this.state = 'float_stalk';
          this.attackCooldown = this.phase === 2 ? 420 : 640;
        }
        break;
      }
    }

    this.updateBasePhysics(dtSec, minX, maxX);
    this.renderBossStunVisuals(dtSec);
  }

  private eyeBeam() {
    const x = this.x + this.facing * 24;
    const y = this.groundY - this.z - 52;
    const beam = {
      kind: 'eye' as const, x, y,
      tx: x + Math.cos(this.beamAngle) * 540,
      ty: Phaser.Math.Clamp(y + Math.sin(this.beamAngle) * 240, 320, 480),
    };
    return this.callbacks.clipEyeBeam?.(beam) ?? beam;
  }

  private chooseNextPattern(player: Player, minX: number, maxX: number, activeMinionCount: number, preview?: OssianMove): void {
    this.facing = player.x >= this.x ? 1 : -1;
    this.hitTriggered = false;
    this.mark = undefined;
    this.ray = undefined;

    const distance = Math.abs(player.x - this.x);
    const aligned = Math.abs(player.groundY - this.groundY) < 38;
    const watching = (this.callbacks.getAliveHeroes?.() ?? [player]).some(hero => (this.x - hero.x) * hero.facing > 0);
    const move = preview ?? chooseBossMove({
      beam: distance < 520 ? 5 : 1,
      barrage: aligned ? 4 : 2,
      gaze: watching ? 5 : 1,
      awaken: activeMinionCount < 2 ? 3 : 0,
      warp: distance < 155 ? 5 : 1,
      curse: !aligned || distance > 520 ? 5 : 2,
    }, this.lastMove);
    this.lastMove = move;

    if (move === 'beam') {
      this.state = 'eyebeam_windup';
      this.stateTimer = 760;
      this.beamAngle = this.facing > 0 ? -0.4 : Math.PI + 0.4;
      this.beamSweepDir = this.facing > 0 ? 1 : -1;
      soundEngine.playTrapTelegraph();
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '심연 마안 광선!', '#7ef4ff');
    } else if (move === 'barrage') {
      this.state = 'barrage_windup';
      this.stateTimer = barrage.windupMs;
      soundEngine.playTrapTelegraph();
    } else if (move === 'gaze') {
      this.state = 'petrify_windup';
      this.stateTimer = 860;
      soundEngine.playTrapTelegraph();
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '석화의 시선! (등을 돌려 회피)', '#d8a6ff');
    } else if (move === 'awaken') {
      this.state = 'summon_cast';
      this.stateTimer = 760;
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '마안의 부름!', '#8cf2ff');
    } else if (move === 'warp') {
      this.state = 'teleport_fade';
      this.stateTimer = 520;
      const midX = (minX + maxX) * 0.5;
      this.teleportTargetX = player.x > midX ? minX + 165 : maxX - 165;
      this.teleportTargetY = Phaser.Math.Clamp(385 + (Math.random() * 64 - 32), 356, 456);
      soundEngine.playTeleport();
    } else {
      this.callbacks.onAwakenStatues?.();
      this.state = 'curse_cast';
      this.stateTimer = 720;
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '저주 낙뢰!', '#a68cff');
    }
  }

  public override getArtPose(): BossPose {
    let windup: number | undefined;
    if (this.state === 'barrage_windup') windup = 1 - this.stateTimer / barrage.windupMs;
    else if (this.state === 'barrage_fire' && !this.hitTriggered) windup = 1;
    else if (this.state === 'teleport_arrive' && !this.hitTriggered) windup = (warp.arriveMs - this.stateTimer) / warp.windupMs;
    return {
      windup,
      ray: this.ray,
      mark: this.mark,
      kind: 'ossian', t: this.animTime, state: this.state, phase: this.phase,
      flash: this.flashTimerMs > 0, barrier: this.antiMagicFlashMs / 460,
      lookX: this.eyeLookX * this.facing, lookY: this.eyeLookY,
    };
  }
}
