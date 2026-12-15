import Phaser from 'phaser';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';

type VesperState =
  | 'intro'
  | 'hover_stalk'
  | 'breath_windup'
  | 'breath_fire'
  | 'swoop_rise'
  | 'swoop_rush'
  | 'wing_buffet'
  | 'tail_windup'
  | 'tail_slam'
  | 'storm_call'
  | 'phase2_roar'
  | 'landed_recover';

/**
 * NEW Stage 4 Non-Humanoid Dragon Boss:
 * 폭풍의 해골룡 베스페르 (Vesper, The Storm Wyrm)
 *
 * Colossal winged skeletal storm dragon patrolling the Tempest Spire Bridge!
 * - Dynamic flight/landing cycle with full animated flapping bone wings, articulated neck, skull & tail
 * - Patterns: Lightning Breath Sweep, Full-Bridge Dive Swoop, Wing Gale Buffet, Tail Slam, Storm Call
 */
export class BossVesper extends BossBase {
  public readonly displayNameKo = '폭풍의 해골룡 베스페르';
  public readonly displayNameEn = 'VESPER, THE STORM WYRM';
  public readonly phase2BannerKo = '베스페르 — 천둥의 해골룡 폭주! 뇌운 각성 (PHASE 2)';
  public readonly phase2LabelKo = 'PHASE 2 — 천둥의 해골룡 폭주';
  public readonly hudBarColorPhase1 = 0x38b8ff;
  public readonly hudBarColorPhase2 = 0x8c66ff;
  public readonly hudBorderColor = 0x8ce8ff;

  private state: VesperState = 'intro';
  private stateTimer = 1150;
  private attackCooldown = 760;
  private patternIndex = 0;
  private hitTriggered = false;
  private swoopDir: 1 | -1 = -1;
  private swoopLaneY = 408;
  private breathHitCooldown = 0;
  private animTime = 0;
  private flashMs = 0;

  private dragonGfx: Phaser.GameObjects.Graphics;
  private breathGfx: Phaser.GameObjects.Graphics;
  private telegraphGfx: Phaser.GameObjects.Graphics;
  private callbacks: BossCallbacks;

  constructor(scene: Phaser.Scene, x: number, groundY: number, callbacks: BossCallbacks) {
    super(scene, 'enemy_vesper', x, groundY, 720, 2.35);
    this.scoreValue = 5800;
    this.isUndead = true;
    this.facing = -1;
    this.z = 55;
    this.callbacks = callbacks;

    // Render full giant animated skeletal dragon directly!
    this.sprite.setVisible(false);
    this.telegraphGfx = scene.add.graphics().setDepth(310);
    this.dragonGfx = scene.add.graphics().setDepth(groundY + 14);
    this.breathGfx = scene.add.graphics().setDepth(4930);
    soundEngine.playBossRoar();
  }

  public override getHitTargets() {
    return [{ x: this.x, groundY: this.groundY, rx: 76, ry: 44 }];
  }

  public isInvulnerable(): boolean {
    return !this.alive || this.state === 'intro' || this.state === 'phase2_roar' || this.state === 'swoop_rise';
  }

  public takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number): boolean {
    if (this.isInvulnerable()) return false;
    const prevHp = this.hp;
    this.hp = Math.max(0, this.hp - amount);
    this.recordDamageTrailHit(prevHp);
    this.flashMs = 95;
    this.triggerHitFlash(80);

    if (this.state === 'landed_recover' || this.state === 'hover_stalk') {
      this.vx = dirX * knockbackX * 0.2;
      if (launchZ > 210) this.hurtTimer = 90;
    }

    if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
      this.phase = 2;
      this.state = 'phase2_roar';
      this.stateTimer = 1200;
      this.telegraphGfx.clear();
      this.breathGfx.clear();
      this.vx = 0;
      this.vy = 0;
      soundEngine.playLightning();
      soundEngine.playBossRoar();
      this.callbacks.onFloatingText?.(this.x, this.groundY - 155, '폭풍 각성! 뇌전 해골룡!', '#9cf4ff');
      this.callbacks.onPhase2Awaken(this);
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.telegraphGfx.clear();
      this.breathGfx.clear();
      this.dragonGfx.clear();
      this.stunGfx.clear();
      return true;
    }
    return false;
  }

  public updateBoss(dtSec: number, player: Player, minX: number, maxX: number): void {
    if (!this.alive) return;
    const dtMs = dtSec * 1000;
    this.animTime += dtSec;
    if (this.flashMs > 0) this.flashMs = Math.max(0, this.flashMs - dtMs);
    if (this.breathHitCooldown > 0) this.breathHitCooldown = Math.max(0, this.breathHitCooldown - dtMs);

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dtMs);
      this.vx *= Math.pow(0.06, dtSec);
      this.vy = 0;
      this.z = Math.max(0, this.z - 220 * dtSec);
      this.telegraphGfx.clear();
      this.breathGfx.clear();
      this.updateBasePhysics(dtSec, minX, maxX);
      this.renderDragon();
      this.renderBossStunVisuals(dtSec);
      return;
    }

    if (this.hurtTimer > 0) {
      this.hurtTimer = Math.max(0, this.hurtTimer - dtMs);
      this.vx *= Math.pow(0.05, dtSec);
      this.updateBasePhysics(dtSec, minX, maxX);
      this.renderDragon();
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
        this.z = 48 + Math.sin(this.animTime * 4) * 10;
        if (this.stateTimer <= 0) {
          this.state = 'hover_stalk';
          this.attackCooldown = 620;
        }
        break;
      }

      case 'phase2_roar': {
        this.vx = 0;
        this.vy = 0;
        this.z += (52 - this.z) * Math.min(1, dtSec * 5);
        if (this.stateTimer <= 0) {
          this.state = 'storm_call';
          this.stateTimer = 850;
          this.hitTriggered = false;
        }
        break;
      }

      case 'hover_stalk': {
        this.facing = dx >= 0 ? 1 : -1;
        const targetZ = 28 + Math.sin(this.animTime * 4.2) * 10;
        this.z += (targetZ - this.z) * Math.min(1, dtSec * 6);
        const prefDist = this.phase === 2 ? 210 : 240;
        const spdX = this.phase === 2 ? 150 : 120;
        const spdY = this.phase === 2 ? 108 : 88;
        if (Math.abs(dx) > prefDist + 38) {
          this.vx = Math.sign(dx) * spdX;
        } else if (Math.abs(dx) < prefDist - 52) {
          this.vx = -Math.sign(dx) * spdX * 0.7;
        } else {
          this.vx = Math.sin(this.animTime * 2.5) * 42;
        }
        this.vy = Math.abs(dy) > 14 ? Math.sign(dy) * spdY : 0;

        this.attackCooldown -= dtMs;
        if (this.attackCooldown <= 0) {
          this.chooseNextPattern(player, minX, maxX);
        }
        break;
      }

      // Pattern 1: Lightning Breath Sweep across bridge!
      case 'breath_windup': {
        this.vx = 0;
        this.vy = 0;
        this.z += (14 - this.z) * Math.min(1, dtSec * 6);
        const prog = Phaser.Math.Clamp(1 - this.stateTimer / 760, 0, 1);
        const pulse = 0.55 + 0.45 * Math.sin(this.animTime * 28);
        this.telegraphGfx.clear();
        const bx = this.x + this.facing * 240;
        this.telegraphGfx.fillStyle(0x46d8ff, 0.16 + 0.28 * prog);
        this.telegraphGfx.fillRect(bx - 210, this.groundY - 34, 420, 68);
        this.telegraphGfx.lineStyle(2.5, 0x9cf8ff, 0.9 * pulse);
        this.telegraphGfx.strokeRect(bx - 210, this.groundY - 34, 420, 68);
        if (this.stateTimer <= 0) {
          this.telegraphGfx.clear();
          this.state = 'breath_fire';
          this.stateTimer = this.phase === 2 ? 1150 : 920;
          soundEngine.playLightning();
          this.callbacks.onCameraShake(300, 0.011);
        }
        break;
      }

      case 'breath_fire': {
        this.vx = 0;
        this.vy = 0;
        this.z = 12;
        const mouthX = this.x + this.facing * 72;
        const mouthY = this.groundY - this.z - 64;
        const endX = mouthX + this.facing * 420;
        const endY = this.groundY - 22;

        // Blazing multi-strand dragon lightning breath!
        this.breathGfx.clear();
        this.breathGfx.lineStyle(32, 0x38b6ff, 0.34);
        this.breathGfx.lineBetween(mouthX, mouthY, endX, endY);
        this.breathGfx.lineStyle(14, 0x8cf4ff, 0.86);
        this.breathGfx.lineBetween(mouthX, mouthY, endX, endY);
        // Jagged crackling bolt core
        let px = mouthX;
        let py = mouthY;
        for (let s = 1; s <= 7; s++) {
          const t = s / 7;
          const nx = Phaser.Math.Linear(mouthX, endX, t);
          const ny = Phaser.Math.Linear(mouthY, endY, t) + (s < 7 ? Math.sin(this.animTime * 55 + s * 3.1) * 14 : 0);
          this.breathGfx.lineStyle(4, 0xffffff, 0.98);
          this.breathGfx.lineBetween(px, py, nx, ny);
          px = nx;
          py = ny;
        }

        if (this.breathHitCooldown <= 0 && player.alive) {
          const relX = (player.x - mouthX) * this.facing;
          if (relX >= -18 && relX <= 425 && Math.abs(player.groundY - this.groundY) <= 44 && player.z < 58) {
            this.breathHitCooldown = 440;
            this.callbacks.onBossMeleeHit(this.phase === 2 ? 22 : 17, 230, 175);
          }
        }

        if (this.stateTimer <= 0) {
          this.breathGfx.clear();
          this.state = 'landed_recover';
          this.stateTimer = this.phase === 2 ? 750 : 980;
        }
        break;
      }

      // Pattern 2: Full-Bridge Aerial Dive Swoop!
      case 'swoop_rise': {
        this.vx = 0;
        this.vy = 0;
        this.z = Math.min(210, this.z + 440 * dtSec);
        const startX = this.swoopDir > 0 ? minX + 72 : maxX - 72;
        this.x += (startX - this.x) * Math.min(1, dtSec * 6.5);
        this.groundY += (this.swoopLaneY - this.groundY) * Math.min(1, dtSec * 6.5);
        this.facing = this.swoopDir;

        // Full-bridge runway telegraph!
        const pulse = 0.55 + 0.45 * Math.sin(this.animTime * 26);
        this.telegraphGfx.clear();
        this.telegraphGfx.fillStyle(0x46d8ff, 0.24 * pulse);
        this.telegraphGfx.fillRect(minX + 20, this.swoopLaneY - 32, maxX - minX - 40, 64);
        this.telegraphGfx.lineStyle(2.5, 0xffe46b, 0.92 * pulse);
        this.telegraphGfx.strokeRect(minX + 20, this.swoopLaneY - 32, maxX - minX - 40, 64);

        if (this.stateTimer <= 0) {
          this.telegraphGfx.clear();
          this.state = 'swoop_rush';
          this.stateTimer = 1150;
          this.hitTriggered = false;
          this.z = 26;
          soundEngine.playBossRoar();
          soundEngine.playDash();
        }
        break;
      }

      case 'swoop_rush': {
        const rushSpeed = this.phase === 2 ? 720 : 590;
        this.vx = this.swoopDir * rushSpeed;
        this.vy = 0;
        this.z = 22;

        if (!this.hitTriggered && player.alive && Math.abs(player.x - this.x) <= 84 && Math.abs(player.groundY - this.groundY) <= 44 && player.z < 64) {
          this.hitTriggered = true;
          this.callbacks.onBossMeleeHit(this.phase === 2 ? 26 : 21, 310, 230);
          this.callbacks.onCameraShake(240, 0.011);
        }

        const reachedEnd =
          (this.swoopDir > 0 && this.x >= maxX - 88) || (this.swoopDir < 0 && this.x <= minX + 88);
        if (this.stateTimer <= 0 || reachedEnd) {
          this.vx = 0;
          this.state = 'landed_recover';
          this.stateTimer = this.phase === 2 ? 720 : 940;
        }
        break;
      }

      // Pattern 3: Wing Gale Buffet + Storm Bolt Fan!
      case 'wing_buffet': {
        this.vx = 0;
        this.vy = 0;
        this.z += (38 - this.z) * Math.min(1, dtSec * 6);
        // Push player away with colossal wing flaps
        if (player.alive) {
          const pushDir = player.x >= this.x ? 1 : -1;
          player.x = Phaser.Math.Clamp(player.x + pushDir * 135 * dtSec, minX + 28, maxX - 28);
        }
        if (!this.hitTriggered && this.stateTimer <= 420) {
          this.hitTriggered = true;
          soundEngine.playLightning();
          const vyList = this.phase === 2 ? [-100, -50, 0, 50, 100] : [-65, 0, 65];
          for (const vy of vyList) {
            this.callbacks.onSpawnProjectile(
              'storm_bolt',
              this.x + this.facing * 56,
              this.groundY,
              46,
              this.facing * (this.phase === 2 ? 335 : 285),
              vy,
              this.phase === 2 ? 18 : 14,
              2150
            );
          }
        }
        if (this.stateTimer <= 0) {
          this.state = 'hover_stalk';
          this.attackCooldown = 620;
        }
        break;
      }

      // Pattern 4: Close-range Landed Tail Slam (great melee punish after!)
      case 'tail_windup': {
        this.vx = 0;
        this.vy = 0;
        this.z = Math.max(0, this.z - 280 * dtSec);
        this.telegraphGfx.clear();
        this.telegraphGfx.fillStyle(0x56d8ff, 0.25);
        this.telegraphGfx.fillEllipse(this.x, this.groundY, 210, 88);
        this.telegraphGfx.lineStyle(2.5, 0xffe46b, 0.9);
        this.telegraphGfx.strokeEllipse(this.x, this.groundY, 210, 88);
        if (this.stateTimer <= 0) {
          this.telegraphGfx.clear();
          this.state = 'tail_slam';
          this.stateTimer = 360;
          this.hitTriggered = false;
        }
        break;
      }

      case 'tail_slam': {
        this.z = 0;
        if (!this.hitTriggered) {
          this.hitTriggered = true;
          soundEngine.playBossSlam();
          this.callbacks.onCameraShake(260, 0.012);
          if (player.alive && Math.abs(player.x - this.x) <= 116 && Math.abs(player.groundY - this.groundY) <= 52 && player.z < 48) {
            this.callbacks.onBossMeleeHit(this.phase === 2 ? 24 : 19, 270, 215);
          }
        }
        if (this.stateTimer <= 0) {
          this.state = 'landed_recover';
          this.stateTimer = this.phase === 2 ? 850 : 1120;
        }
        break;
      }

      // Pattern 5: Storm Call (targeted lightning pillars!)
      case 'storm_call': {
        this.vx = 0;
        this.vy = 0;
        this.z += (46 - this.z) * Math.min(1, dtSec * 6);
        if (!this.hitTriggered && this.stateTimer <= 440) {
          this.hitTriggered = true;
          soundEngine.playTrapTelegraph();
          const strikes = this.phase === 2 ? 5 : 3;
          for (let i = 0; i < strikes; i++) {
            const tx = i === 0 ? player.x : Phaser.Math.Clamp(minX + 110 + i * 165, minX + 60, maxX - 60);
            const ty = i === 0 ? player.groundY : 356 + ((i * 37) % 102);
            this.callbacks.onSpawnTelegraphStrike(tx, ty, this.phase === 2 ? 21 : 17, 'cursed_bolt', 860, 52, 28);
          }
        }
        if (this.stateTimer <= 0) {
          this.state = 'landed_recover';
          this.stateTimer = 760;
        }
        break;
      }

      // Grounded Recovery Window (Dragon lands heavily on the bridge so melee heroes can combo freely!)
      case 'landed_recover': {
        this.vx = 0;
        this.vy = 0;
        this.z = Math.max(0, this.z - 240 * dtSec);
        if (this.stateTimer <= 0) {
          this.state = 'hover_stalk';
          this.attackCooldown = this.phase === 2 ? 420 : 620;
        }
        break;
      }
    }

    this.updateBasePhysics(dtSec, minX, maxX);
    this.renderDragon();
    this.renderBossStunVisuals(dtSec);
  }

  private chooseNextPattern(player: Player, minX: number, maxX: number): void {
    this.facing = player.x >= this.x ? 1 : -1;
    this.hitTriggered = false;
    this.telegraphGfx.clear();
    this.breathGfx.clear();

    const pat = this.patternIndex % 5;
    this.patternIndex++;

    if (pat === 0) {
      this.state = 'breath_windup';
      this.stateTimer = 760;
      soundEngine.playTrapTelegraph();
      this.callbacks.onFloatingText?.(this.x, this.groundY - 148, '뇌전 드래곤 브레스!', '#9cf4ff');
    } else if (pat === 1) {
      this.swoopDir = this.x > (minX + maxX) * 0.5 ? -1 : 1;
      this.swoopLaneY = Phaser.Math.Clamp(player.groundY, 356, 456);
      this.state = 'swoop_rise';
      this.stateTimer = 860;
      soundEngine.playJump();
      this.callbacks.onFloatingText?.(this.x, this.groundY - 148, '폭풍 급강하 활공!', '#ffe680');
    } else if (pat === 2) {
      this.state = 'wing_buffet';
      this.stateTimer = 760;
      this.callbacks.onFloatingText?.(this.x, this.groundY - 148, '폭풍 날개 돌풍!', '#8ce8ff');
    } else if (pat === 3) {
      this.state = 'tail_windup';
      this.stateTimer = 640;
      soundEngine.playTrapTelegraph();
    } else {
      this.state = 'storm_call';
      this.stateTimer = 820;
      this.callbacks.onFloatingText?.(this.x, this.groundY - 148, '천둥 낙뢰 소환!', '#b89eff');
    }
  }

  private renderDragon(): void {
    this.dragonGfx.clear();
    if (!this.alive) return;

    const cx = Math.round(this.x);
    const cy = Math.round(this.groundY - this.z - 56);
    const f = this.facing;
    const flash = this.flashMs > 0;
    const flapSpeed = this.state === 'wing_buffet' ? 18 : this.state === 'landed_recover' ? 3.2 : 7.5;
    const flap = Math.sin(this.animTime * flapSpeed) * (this.state === 'landed_recover' ? 12 : 34);
    const stormColor = this.phase === 2 ? 0x9b66ff : 0x5ae8ff;
    const boneLight = flash ? 0xffffff : 0xdde7f2;
    const boneMid = flash ? 0xffffff : 0x8ea0b8;
    const boneDark = 0x263247;

    this.dragonGfx.setDepth(this.groundY + 14);

    // 1. Colossal Back & Front Skeletal Storm Wings!
    const wingSpan = 128;
    for (const back of [true, false]) {
      const dir = back ? -f * 0.72 : -f * 0.28;
      const tipX = cx + dir * wingSpan - f * (back ? 18 : -24);
      const tipY = cy - 72 - flap * (back ? 0.85 : 1.0);
      const elbowX = cx + dir * (wingSpan * 0.52);
      const elbowY = cy - 42 - flap * 0.55;
      const trailX = cx - f * (back ? 88 : 54);
      const trailY = cy + 12 - flap * 0.2;

      // Translucent crackling storm wing membrane
      this.dragonGfx.fillStyle(stormColor, back ? 0.26 : 0.36);
      this.dragonGfx.fillTriangle(cx - f * 12, cy - 10, tipX, tipY, trailX, trailY);
      this.dragonGfx.fillTriangle(elbowX, elbowY, tipX, tipY, trailX + f * 22, trailY + 8);
      // Wing bone struts
      this.dragonGfx.lineStyle(5, boneDark, 0.96);
      this.dragonGfx.lineBetween(cx - f * 8, cy - 14, elbowX, elbowY);
      this.dragonGfx.lineBetween(elbowX, elbowY, tipX, tipY);
      this.dragonGfx.lineStyle(3, boneLight, 0.96);
      this.dragonGfx.lineBetween(cx - f * 8, cy - 14, elbowX, elbowY);
      this.dragonGfx.lineBetween(elbowX, elbowY, tipX, tipY);
      this.dragonGfx.lineStyle(2, stormColor, 0.82);
      this.dragonGfx.lineBetween(elbowX, elbowY, trailX, trailY);
    }

    // 2. Whipping Segmented Skeletal Tail
    const tailWave = Math.sin(this.animTime * 6.5) * 16;
    const t1x = cx - f * 58;
    const t1y = cy + 20 + tailWave * 0.4;
    const t2x = cx - f * 102;
    const t2y = cy + 8 - tailWave * 0.8;
    const t3x = cx - f * 136;
    const t3y = cy - 6 + tailWave;
    this.dragonGfx.lineStyle(10, boneDark, 0.96);
    this.dragonGfx.lineBetween(cx - f * 20, cy + 16, t1x, t1y);
    this.dragonGfx.lineBetween(t1x, t1y, t2x, t2y);
    this.dragonGfx.lineBetween(t2x, t2y, t3x, t3y);
    this.dragonGfx.lineStyle(5, boneLight, 0.96);
    this.dragonGfx.lineBetween(cx - f * 20, cy + 16, t1x, t1y);
    this.dragonGfx.lineBetween(t1x, t1y, t2x, t2y);
    this.dragonGfx.lineBetween(t2x, t2y, t3x, t3y);
    // Tail lightning barb
    this.dragonGfx.fillStyle(stormColor, 0.96);
    this.dragonGfx.fillTriangle(t3x, t3y - 10, t3x, t3y + 10, t3x - f * 20, t3y);

    // 3. Exposed Dragon Ribcage & Crackling Storm Heart Core
    this.dragonGfx.fillStyle(boneDark, 0.96);
    this.dragonGfx.fillEllipse(cx, cy + 6, 68, 44);
    // Glowing Storm Heart inside ribcage
    this.dragonGfx.fillStyle(stormColor, 0.85);
    this.dragonGfx.fillCircle(cx + f * 4, cy + 6, 15 + Math.sin(this.animTime * 11) * 3);
    this.dragonGfx.fillStyle(0xffffff, 0.95);
    this.dragonGfx.fillCircle(cx + f * 4, cy + 6, 7);
    // Curved white bone ribs wrapping the storm heart
    this.dragonGfx.lineStyle(4, boneLight, 0.96);
    for (let r = -18; r <= 18; r += 12) {
      this.dragonGfx.lineBetween(cx + r, cy - 12, cx + r - f * 4, cy + 24);
    }

    // 4. Curved Skeletal Neck + Horned Dragon Skull!
    const neckX = cx + f * 36;
    const neckY = cy - 18;
    const headX = cx + f * 58;
    const headY = cy - 28 + Math.sin(this.animTime * 4.5) * 4;
    this.dragonGfx.lineStyle(12, boneDark, 0.96);
    this.dragonGfx.lineBetween(cx + f * 18, cy - 4, neckX, neckY);
    this.dragonGfx.lineBetween(neckX, neckY, headX, headY);
    this.dragonGfx.lineStyle(6, boneMid, 0.96);
    this.dragonGfx.lineBetween(cx + f * 18, cy - 4, neckX, neckY);
    this.dragonGfx.lineBetween(neckX, neckY, headX, headY);

    // Dragon Skull & Snout
    this.dragonGfx.fillStyle(boneLight, 0.98);
    this.dragonGfx.fillEllipse(headX, headY, 34, 24);
    this.dragonGfx.fillRect(headX + (f > 0 ? 4 : -26), headY - 6, 22, 12);
    // Swept-back Dragon Horns
    this.dragonGfx.fillStyle(boneMid, 0.98);
    this.dragonGfx.fillTriangle(headX - f * 4, headY - 8, headX - f * 26, headY - 28, headX + f * 4, headY - 12);
    this.dragonGfx.fillTriangle(headX - f * 10, headY - 2, headX - f * 30, headY - 14, headX - f * 2, headY - 6);
    // Snapping Lower Jaw (opens wide during breath/roar!)
    const jawOpen = this.state === 'breath_fire' || this.state === 'breath_windup' || this.state === 'phase2_roar' ? 12 : 4;
    this.dragonGfx.fillStyle(boneMid, 0.96);
    this.dragonGfx.fillRect(headX + (f > 0 ? 2 : -22), headY + 4 + jawOpen, 20, 6);
    if (jawOpen > 6) {
      this.dragonGfx.fillStyle(stormColor, 0.95);
      this.dragonGfx.fillCircle(headX + f * 14, headY + 6, 8);
    }
    // Blazing Cyan-Violet Dragon Eye
    this.dragonGfx.fillStyle(stormColor, 0.98);
    this.dragonGfx.fillCircle(headX + f * 6, headY - 4, 4.5);
    this.dragonGfx.fillStyle(0xffffff, 0.98);
    this.dragonGfx.fillCircle(headX + f * 7, headY - 4, 2);

    // Dragon Bone Claws hanging beneath body
    this.dragonGfx.lineStyle(4, boneLight, 0.92);
    this.dragonGfx.lineBetween(cx + f * 16, cy + 20, cx + f * 24, cy + 44);
    this.dragonGfx.lineBetween(cx - f * 14, cy + 20, cx - f * 20, cy + 42);
  }

  public override destroy(): void {
    this.telegraphGfx.destroy();
    this.breathGfx.destroy();
    this.dragonGfx.destroy();
    super.destroy();
  }
}
