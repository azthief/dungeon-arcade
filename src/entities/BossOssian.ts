import Phaser from 'phaser';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';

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
 * Stage 2A Non-Humanoid Boss: 심연의 백골 비홀더 오시안 (Ossian, The Abyssal Beholder)
 * Giant floating bone-sphere monster with a central tracking abyssal eye & 6 writhing eye-stalks!
 * Patterns:
 * 1. Sweeping Necro Eye-Beam (central eye fires a sweeping cyan-violet laser lane!)
 * 2. 6-Stalk Soul Barrage (fan of spectral soul orbs from all eye stalks)
 * 3. Gaze of Petrification (wide frontal eye-glare — step behind or face away to evade!)
 * 4. Cursed Necro-Bolt Pillars (telegraphed floor strikes)
 * 5. Spectral Teleport + Bone Minion Summon
 */
export class BossOssian extends BossBase {
  public readonly displayNameKo = '심연의 백골 비홀더 오시안';
  public readonly displayNameEn = 'OSSIAN, THE ABYSSAL BEHOLDER';
  public readonly phase2BannerKo = '오시안 — 심연의 대마안 완전 개안! (PHASE 2)';
  public readonly phase2LabelKo = 'PHASE 2 — 심연 대마안 개안';
  public readonly hudBarColorPhase1 = 0x26b8d9;
  public readonly hudBarColorPhase2 = 0x9b5cff;
  public readonly hudBorderColor = 0x4cf0ff;

  private state: OssianState = 'intro';
  private stateTimer = 1100;
  private attackCooldown = 780;
  private patternIndex = 0;
  private hitTriggered = false;
  private teleportTargetX = 0;
  private teleportTargetY = 400;
  private beamAngle = Math.PI;
  private beamSweepDir = 1;
  private beamHitCooldown = 0;
  private eyeLookX = -1;
  private eyeLookY = 0;
  private animTime = 0;
  private flashTimerMs = 0;
  private antiMagicFlashMs = 0;

  private bodyGfx: Phaser.GameObjects.Graphics;
  private telegraphGfx: Phaser.GameObjects.Graphics;
  private beamGfx: Phaser.GameObjects.Graphics;
  private callbacks: BossCallbacks;

  constructor(scene: Phaser.Scene, x: number, groundY: number, callbacks: BossCallbacks) {
    super(scene, 'enemy_ossian', x, groundY, 540, 1.65);
    this.scoreValue = 3800;
    this.isUndead = true;
    this.magicImmune = true;
    this.facing = -1;
    this.z = 38;
    this.callbacks = callbacks;

    // Hide humanoid fallback sprite — render full giant floating Beholder!
    this.sprite.setVisible(false);
    this.bodyGfx = scene.add.graphics().setDepth(groundY + 12);
    this.telegraphGfx = scene.add.graphics().setDepth(310);
    this.beamGfx = scene.add.graphics().setDepth(4920);
    soundEngine.playBossRoar();
  }

  public override getHitTargets() {
    return [{ x: this.x, groundY: this.groundY, rx: 58, ry: 40 }];
  }

  public override onMagicBlocked(): void {
    this.antiMagicFlashMs = 460;
    soundEngine.playGuard(true);
  }

  public isInvulnerable(): boolean {
    return !this.alive || this.state === 'phase2_roar' || this.state === 'intro' || this.state === 'teleport_fade';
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
      this.phase = 2;
      this.state = 'phase2_roar';
      this.stateTimer = 1150;
      this.telegraphGfx.clear();
      this.beamGfx.clear();
      this.vx = 0;
      this.vy = 0;
      soundEngine.playBossRoar();
      this.callbacks.onPhase2Awaken(this);
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.telegraphGfx.clear();
      this.beamGfx.clear();
      this.bodyGfx.clear();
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
    if (this.beamHitCooldown > 0) this.beamHitCooldown = Math.max(0, this.beamHitCooldown - dtMs);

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
      this.telegraphGfx.clear();
      this.beamGfx.clear();
      this.z = 16;
      this.updateBasePhysics(dtSec, minX, maxX);
      this.renderBeholder();
      this.renderBossStunVisuals(dtSec);
      return;
    }

    if (this.hurtTimer > 0) {
      this.hurtTimer = Math.max(0, this.hurtTimer - dtMs);
      this.vx *= Math.pow(0.04, dtSec);
      this.updateBasePhysics(dtSec, minX, maxX);
      this.renderBeholder();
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
        }
        break;
      }

      case 'phase2_roar': {
        this.vx = 0;
        this.vy = 0;
        if (this.stateTimer <= 0) {
          this.state = 'eyebeam_windup';
          this.stateTimer = 760;
          this.facing = dx >= 0 ? 1 : -1;
          this.beamAngle = this.facing > 0 ? -0.35 : Math.PI + 0.35;
          this.beamSweepDir = this.facing > 0 ? 1 : -1;
          soundEngine.playTrapTelegraph();
          this.callbacks.onFloatingText?.(this.x, this.groundY - 148, '대마안 광선 전개!', '#7ef4ff');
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
        const eyeX = this.x + this.facing * 24;
        const eyeY = this.groundY - this.z - 52;
        this.beamGfx.clear();
        this.beamGfx.lineStyle(2.5, 0x7ef4ff, 0.4 + 0.55 * progress);
        this.beamGfx.lineBetween(eyeX, eyeY, eyeX + Math.cos(this.beamAngle) * 520, eyeY + Math.sin(this.beamAngle) * 260);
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
        const eyeX = this.x + this.facing * 24;
        const eyeY = this.groundY - this.z - 52;
        const endX = eyeX + Math.cos(this.beamAngle) * 540;
        const endY = Phaser.Math.Clamp(eyeY + Math.sin(this.beamAngle) * 240, 320, 480);

        this.beamGfx.clear();
        this.beamGfx.lineStyle(22, this.phase === 2 ? 0x9b5cff : 0x28d6f0, 0.34);
        this.beamGfx.lineBetween(eyeX, eyeY, endX, endY);
        this.beamGfx.lineStyle(11, 0x7ef4ff, 0.84);
        this.beamGfx.lineBetween(eyeX, eyeY, endX, endY);
        this.beamGfx.lineStyle(4, 0xffffff, 0.98);
        this.beamGfx.lineBetween(eyeX, eyeY, endX, endY);
        this.beamGfx.fillStyle(0x7ef4ff, 0.72);
        this.beamGfx.fillEllipse(endX, endY, 44, 18);

        // Distance from player point to beam segment
        if (this.beamHitCooldown <= 0 && player.alive) {
          const px = player.x;
          const py = player.groundY - 26;
          const vx = endX - eyeX;
          const vy = endY - eyeY;
          const segLen2 = Math.max(1, vx * vx + vy * vy);
          const t = Phaser.Math.Clamp(((px - eyeX) * vx + (py - eyeY) * vy) / segLen2, 0, 1);
          const cx = eyeX + vx * t;
          const cy = eyeY + vy * t;
          if (Math.hypot(px - cx, py - cy) < 34) {
            this.beamHitCooldown = 780;
            // First deal eye-beam impact, THEN put player into 10-second Sleep so the beam itself doesn't wake them!
            this.callbacks.onBossMeleeHit(this.phase === 2 ? 15 : 11, 70, 0);
            if (player.alive && !player.isEvadeInvuln()) {
              this.callbacks.onInflictPlayerSleep?.(player, 10000);
            }
          }
        }

        if (this.stateTimer <= 0) {
          this.beamGfx.clear();
          this.state = 'recover';
          this.stateTimer = this.phase === 2 ? 520 : 680;
        }
        break;
      }

      case 'petrify_windup': {
        this.vx = 0;
        this.vy = 0;
        const progress = Phaser.Math.Clamp(1 - this.stateTimer / 860, 0, 1);
        const pulse = 0.55 + 0.45 * Math.sin(this.animTime * 28);
        this.telegraphGfx.clear();
        const originX = this.x + this.facing * 26;
        const originY = this.groundY;
        const tip1X = originX + this.facing * 290;
        const tip1Y = originY - 68;
        const tip2X = originX + this.facing * 290;
        const tip2Y = originY + 68;
        this.telegraphGfx.fillStyle(0x9b5cff, 0.14 + 0.26 * progress);
        this.telegraphGfx.fillTriangle(originX, originY, tip1X, tip1Y, tip2X, tip2Y);
        this.telegraphGfx.lineStyle(2.5, 0xffe46b, 0.9 * pulse);
        this.telegraphGfx.strokeTriangle(originX, originY, tip1X, tip1Y, tip2X, tip2Y);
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
          this.telegraphGfx.clear();
          soundEngine.playLightning();
          this.callbacks.onCameraShake(200, 0.008);
          const relX = (player.x - this.x) * this.facing;
          if (relX > 0 && relX < 295 && Math.abs(player.groundY - this.groundY) < 72) {
            const lookingAtBoss = player.facing !== this.facing;
            if (lookingAtBoss) {
              this.callbacks.onFloatingText?.(player.x, player.groundY - 96, '석화 시선 직격!', '#d49eff');
              this.callbacks.onBossMeleeHit(this.phase === 2 ? 25 : 19, 120, 140);
            } else {
              this.callbacks.onFloatingText?.(player.x, player.groundY - 96, '시선 회피 성공!', '#7ef4ff');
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
        const progress = Phaser.Math.Clamp(1 - this.stateTimer / 520, 0, 1);
        this.telegraphGfx.clear();
        this.telegraphGfx.lineStyle(2.5, 0x56f0ff, 0.85);
        this.telegraphGfx.strokeEllipse(this.x, this.groundY, 120 * (1.2 - progress * 0.2), 46);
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
          this.telegraphGfx.clear();
          soundEngine.playMagic();
          const count = this.phase === 2 ? 5 : 3;
          const speed = this.phase === 2 ? 320 : 275;
          const vySpread = this.phase === 2 ? [-92, -46, 0, 46, 92] : [-58, 0, 58];
          for (let i = 0; i < count; i++) {
            this.callbacks.onSpawnProjectile(
              'soul_orb',
              this.x + this.facing * 42,
              this.groundY,
              46,
              this.facing * speed,
              vySpread[i],
              this.phase === 2 ? 18 : 14,
              2150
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
          this.callbacks.onSummonMinion(this.phase === 2 ? 'wraith' : 'ghoul', sx1, sy1);
          if (activeMinionCount < 1) {
            const sx2 = Phaser.Math.Clamp(this.x + this.facing * 120, minX + 55, maxX - 55);
            const sy2 = Phaser.Math.Clamp(this.groundY + 28, 352, 462);
            this.callbacks.onSummonMinion('blood_bat', sx2, sy2);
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
        this.telegraphGfx.clear();
        this.telegraphGfx.lineStyle(3, 0x7ef4ff, 0.9);
        this.telegraphGfx.strokeEllipse(this.teleportTargetX, this.teleportTargetY, 110 * (1.2 - progress * 0.2), 46);
        if (this.stateTimer <= 0) {
          this.x = this.teleportTargetX;
          this.groundY = this.teleportTargetY;
          this.facing = player.x >= this.x ? 1 : -1;
          this.telegraphGfx.clear();
          soundEngine.playTeleport();
          this.state = 'teleport_arrive';
          this.stateTimer = 360;
          this.hitTriggered = false;
        }
        break;
      }

      case 'teleport_arrive': {
        if (!this.hitTriggered && this.stateTimer <= 200) {
          this.hitTriggered = true;
          this.callbacks.onCameraShake(140, 0.006);
          this.callbacks.onSpawnProjectile('soul_orb', this.x + 24, this.groundY, 44, 240, 0, 14, 1500);
          this.callbacks.onSpawnProjectile('soul_orb', this.x - 24, this.groundY, 44, -240, 0, 14, 1500);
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
    this.renderBeholder();
    this.renderBossStunVisuals(dtSec);
  }

  private chooseNextPattern(player: Player, minX: number, maxX: number, activeMinionCount: number): void {
    this.facing = player.x >= this.x ? 1 : -1;
    this.hitTriggered = false;
    this.telegraphGfx.clear();
    this.beamGfx.clear();

    const pat = this.patternIndex % 5;
    this.patternIndex++;

    if (pat === 0) {
      this.state = 'eyebeam_windup';
      this.stateTimer = 760;
      this.beamAngle = this.facing > 0 ? -0.4 : Math.PI + 0.4;
      this.beamSweepDir = this.facing > 0 ? 1 : -1;
      soundEngine.playTrapTelegraph();
      this.callbacks.onFloatingText?.(this.x, this.groundY - 144, '심연 마안 광선!', '#7ef4ff');
    } else if (pat === 1) {
      this.state = 'barrage_windup';
      this.stateTimer = 520;
      soundEngine.playTrapTelegraph();
    } else if (pat === 2) {
      this.state = 'petrify_windup';
      this.stateTimer = 860;
      soundEngine.playTrapTelegraph();
      this.callbacks.onFloatingText?.(this.x, this.groundY - 144, '석화의 시선! (등을 돌려 회피)', '#d8a6ff');
    } else if (pat === 3 && activeMinionCount < 2) {
      this.state = 'summon_cast';
      this.stateTimer = 760;
      this.callbacks.onFloatingText?.(this.x, this.groundY - 144, '사령 소환!', '#8cf2ff');
    } else if (pat === 4) {
      this.state = 'teleport_fade';
      this.stateTimer = 520;
      const midX = (minX + maxX) * 0.5;
      this.teleportTargetX = player.x > midX ? minX + 165 : maxX - 165;
      this.teleportTargetY = Phaser.Math.Clamp(385 + (Math.random() * 64 - 32), 356, 456);
      soundEngine.playTeleport();
    } else {
      this.state = 'curse_cast';
      this.stateTimer = 720;
      this.callbacks.onFloatingText?.(this.x, this.groundY - 144, '저주 낙뢰!', '#a68cff');
    }
  }

  private renderBeholder(): void {
    this.bodyGfx.clear();
    if (!this.alive) return;

    const alpha = this.state === 'teleport_fade' ? 0.25 : 1.0;
    const cx = Math.round(this.x);
    const cy = Math.round(this.groundY - this.z - 52);
    const r = this.phase === 2 ? 48 : 44;
    const flash = this.flashTimerMs > 0;
    const accent = this.phase === 2 ? 0xb470ff : 0x4cf0ff;

    this.bodyGfx.setDepth(this.groundY + 12);

    // Outer arcane halo aura + pulsing hexagonal Anti-Magic Barrier!
    this.bodyGfx.fillStyle(accent, 0.14 * alpha);
    this.bodyGfx.fillCircle(cx, cy, r + 18 + Math.sin(this.animTime * 6) * 5);

    const amBoost = this.antiMagicFlashMs > 0 ? this.antiMagicFlashMs / 460 : 0;
    const hexR = r + 24 + amBoost * 10;
    this.bodyGfx.lineStyle(amBoost > 0 ? 3.5 : 1.6, amBoost > 0 ? 0xf0c2ff : 0x9b66ff, (0.34 + amBoost * 0.62) * alpha);
    this.bodyGfx.beginPath();
    for (let h = 0; h <= 6; h++) {
      const a = this.animTime * 0.9 + (h * Math.PI) / 3;
      const hx = cx + Math.cos(a) * hexR;
      const hy = cy + Math.sin(a) * hexR;
      if (h === 0) this.bodyGfx.moveTo(hx, hy);
      else this.bodyGfx.lineTo(hx, hy);
    }
    this.bodyGfx.strokePath();
    if (amBoost > 0) {
      this.bodyGfx.fillStyle(0xb870ff, 0.24 * amBoost);
      this.bodyGfx.fillCircle(cx, cy, hexR);
    }

    // 6 Writhing Eye-Stalks radiating around the top/sides!
    const stalkAngles = [-2.55, -2.15, -1.72, -1.35, -0.95, -0.52];
    stalkAngles.forEach((baseAng, idx) => {
      const sway = Math.sin(this.animTime * 4.5 + idx * 1.15) * 0.26;
      const ang = baseAng + sway;
      const sx = cx + Math.cos(ang) * (r - 4);
      const sy = cy + Math.sin(ang) * (r - 4);
      const midX = cx + Math.cos(ang + sway * 0.6) * (r + 22);
      const midY = cy + Math.sin(ang + sway * 0.6) * (r + 22);
      const tipX = cx + Math.cos(ang - sway * 0.4) * (r + 40);
      const tipY = cy + Math.sin(ang - sway * 0.4) * (r + 40);

      this.bodyGfx.lineStyle(6, 0x252a3d, 0.95 * alpha);
      this.bodyGfx.lineBetween(sx, sy, midX, midY);
      this.bodyGfx.lineBetween(midX, midY, tipX, tipY);
      this.bodyGfx.lineStyle(3, 0xb8c8d8, 0.92 * alpha);
      this.bodyGfx.lineBetween(sx, sy, midX, midY);
      this.bodyGfx.lineBetween(midX, midY, tipX, tipY);

      // Glowing stalk eyeball at tip
      this.bodyGfx.fillStyle(0x141829, alpha);
      this.bodyGfx.fillCircle(tipX, tipY, 8.5);
      this.bodyGfx.fillStyle(flash ? 0xffffff : accent, 0.95 * alpha);
      this.bodyGfx.fillCircle(tipX + this.eyeLookX * 2, tipY + this.eyeLookY * 2, 5.5);
      this.bodyGfx.fillStyle(0xffffff, alpha);
      this.bodyGfx.fillCircle(tipX + this.eyeLookX * 3, tipY + this.eyeLookY * 3, 2);
    });

    // Main Giant Floating Bone-Chitin Sphere
    this.bodyGfx.fillStyle(flash ? 0xffffff : 0x222738, 0.98 * alpha);
    this.bodyGfx.fillCircle(cx, cy, r);
    this.bodyGfx.fillStyle(flash ? 0xffffff : 0x3b445e, 0.92 * alpha);
    this.bodyGfx.fillCircle(cx - 4, cy - 4, r - 6);
    this.bodyGfx.lineStyle(3.5, 0x9fb8cc, 0.92 * alpha);
    this.bodyGfx.strokeCircle(cx, cy, r);

    // Cracked bony ridges & lower fang-jaw
    this.bodyGfx.fillStyle(0x0c0e18, 0.96 * alpha);
    this.bodyGfx.fillEllipse(cx + this.facing * 8, cy + 25, 44, 18);
    this.bodyGfx.fillStyle(0xe6edf5, 0.95 * alpha);
    for (let t = -16; t <= 16; t += 8) {
      this.bodyGfx.fillTriangle(
        cx + this.facing * 8 + t - 3,
        cy + 17,
        cx + this.facing * 8 + t + 3,
        cy + 17,
        cx + this.facing * 8 + t,
        cy + 27
      );
    }

    // Giant Central Abyssal Eye (tracks player!)
    const ex = cx + this.facing * 12;
    const ey = cy - 4;
    this.bodyGfx.fillStyle(0x0c0818, alpha);
    this.bodyGfx.fillEllipse(ex, ey, 40, 32);
    this.bodyGfx.fillStyle(flash ? 0xffffff : 0xd8f8ff, 0.96 * alpha);
    this.bodyGfx.fillEllipse(ex, ey, 34, 26);
    // Glowing Iris
    const irisX = ex + this.eyeLookX * 8;
    const irisY = ey + this.eyeLookY * 5;
    this.bodyGfx.fillStyle(this.state === 'petrify_windup' ? 0xffe066 : accent, 0.98 * alpha);
    this.bodyGfx.fillCircle(irisX, irisY, 11);
    // Vertical demonic slit pupil
    this.bodyGfx.fillStyle(0x090412, alpha);
    this.bodyGfx.fillEllipse(irisX, irisY, 5, 16);
    this.bodyGfx.fillStyle(0xffffff, 0.92 * alpha);
    this.bodyGfx.fillCircle(irisX - 3, irisY - 4, 2.5);
  }

  public override destroy(): void {
    this.bodyGfx.destroy();
    this.telegraphGfx.destroy();
    this.beamGfx.destroy();
    super.destroy();
  }
}
