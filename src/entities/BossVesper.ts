import type { BossPose } from '../graphics/boss/Pose';
import Phaser from 'phaser';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';
import { STAGE1_CONFIG } from '../data/stage1';
import { VESPER_BREATH as breath, VESPER_SCALE } from '../data/vesper';
import { chooseBossMove } from '../systems/BossTactics';

const flap = { range: 360, windupMs: 700, durationMs: 360 };
type VesperMove = 'breath' | 'swoop' | 'fan' | 'tail' | 'flap' | 'storm';

type VesperState =
  | 'intro'
  | 'hover_stalk'
  | 'breath_windup'
  | 'breath_fire'
  | 'swoop_rise'
  | 'swoop_rush'
  | 'wing_buffet'
  | 'wing_windup'
  | 'wing_flap'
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
 * - Patterns: Lightning Breath, Dive Swoop, Storm Bolt Fan, Wing Gale, Tail Slam, Storm Call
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
  private previousMove?: VesperMove;
  private readonly flapTargets = new Map<Player, number>();
  private hitTriggered = false;
  private swoopDir: 1 | -1 = -1;
  private swoopLaneY = 408;
  private animTime = 0;
  private flashMs = 0;

  private ray?: BossPose['ray'];
  private callbacks: BossCallbacks;

  constructor(scene: Phaser.Scene, x: number, groundY: number, callbacks: BossCallbacks) {
    super(scene, 'enemy_vesper', x, groundY, 720, 2.35 * VESPER_SCALE);
    this.scoreValue = 5800;
    this.isUndead = true;
    this.facing = -1;
    this.z = 55;
    // Every flight and landing is scripted. Gravity would also lower the
    // dragon after the lightning ray was anchored to its jaw.
    this.gravity = 0;
    this.isFloatingSprite = true;
    this.callbacks = callbacks;

    // Render full giant animated skeletal dragon directly!
    this.sprite.setVisible(false);
    soundEngine.playBossRoar();
  }

  public override getHitTargets() {
    return [{ x: this.x, groundY: this.groundY, rx: 76 * VESPER_SCALE, ry: 44 * VESPER_SCALE }];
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
      this.ray = undefined;
      this.flapTargets.clear();
      this.vx = 0;
      this.vy = 0;
      soundEngine.playLightning();
      soundEngine.playBossRoar();
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '폭풍 각성! 뇌전 해골룡!', '#9cf4ff');
      this.callbacks.onPhase2Awaken(this);
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.ray = undefined;
      this.flapTargets.clear();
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

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dtMs);
      this.vx *= Math.pow(0.06, dtSec);
      this.vy = 0;
      this.z = Math.max(0, this.z - 220 * dtSec);
      this.ray = undefined;
      this.updateBasePhysics(dtSec, minX, maxX);
      this.renderBossStunVisuals(dtSec);
      return;
    }

    if (this.hurtTimer > 0) {
      this.hurtTimer = Math.max(0, this.hurtTimer - dtMs);
      this.vx *= Math.pow(0.05, dtSec);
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
          this.previousMove = 'storm';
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

      // Lightning breath
      case 'breath_windup': {
        this.vx = 0;
        this.vy = 0;
        this.z += (14 - this.z) * Math.min(1, dtSec * 6);
        if (this.stateTimer <= 0) {
          this.state = 'breath_fire';
          this.beamHits.reset();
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
        const mouthX = this.x + this.facing * breath.mouthX;
        const mouthY = this.groundY - this.z - breath.mouthY;
        const endX = mouthX + this.facing * breath.reach;
        const endY = this.groundY - 22;

        this.ray = { x: mouthX, y: mouthY, tx: endX, ty: endY };

        this.callbacks.onBossBeam?.(
          { kind: 'breath', x: mouthX, lane: this.groundY, facing: this.facing },
          this.beamHits, this.animTime * 1000, this.phase === 2 ? 22 : 17, 230, 175
        );

        if (this.stateTimer <= 0) {
          this.ray = undefined;
          this.state = 'landed_recover';
          this.stateTimer = this.phase === 2 ? 750 : 980;
        }
        break;
      }

      // Full-bridge dive
      case 'swoop_rise': {
        this.vx = 0;
        this.vy = 0;
        this.z = Math.min(210, this.z + 440 * dtSec);
        const startX = this.swoopDir > 0 ? minX + 72 : maxX - 72;
        this.x += (startX - this.x) * Math.min(1, dtSec * 6.5);
        this.groundY += (this.swoopLaneY - this.groundY) * Math.min(1, dtSec * 6.5);
        this.facing = this.swoopDir;

        if (this.stateTimer <= 0) {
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

      // Storm Bolt Fan retains a light, sustained gust.
      case 'wing_buffet': {
        this.vx = 0;
        this.vy = 0;
        this.z += (38 - this.z) * Math.min(1, dtSec * 6);
        for (const hero of this.callbacks.getAliveHeroes?.() ?? [player]) {
          this.pushHero(hero, this.windFactor(hero) * 135 * dtSec, minX, maxX);
        }
        if (!this.hitTriggered && this.stateTimer <= 420) {
          this.hitTriggered = true;
          soundEngine.playLightning();
          const vyList = this.phase === 2 ? [-100, -50, 0, 50, 100] : [-65, 0, 65];
          for (const vy of vyList) {
            this.callbacks.onSpawnProjectile(
              'storm_bolt',
              this.x + this.facing * 56 * VESPER_SCALE,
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

      // Wing Gale locks in the affected heroes, guard and dodge at the downstroke.
      case 'wing_windup': {
        this.vx = this.vy = 0;
        this.z += (54 - this.z) * Math.min(1, dtSec * 6);
        if (this.stateTimer <= 0) {
          this.state = 'wing_flap';
          this.stateTimer = flap.durationMs;
          for (const hero of this.callbacks.getAliveHeroes?.() ?? [player]) {
            const factor = this.windFactor(hero);
            if (factor) this.flapTargets.set(hero, factor * (this.phase === 2 ? 216 : 180));
          }
          soundEngine.playDash();
          this.callbacks.onCameraShake(200, 0.009);
        }
        break;
      }

      case 'wing_flap': {
        this.z = Math.max(0, this.z - 160 * dtSec);
        // Integrate a decelerating impulse, including the final partial frame.
        const before = (this.stateTimer + dtMs) / flap.durationMs;
        const after = Math.max(0, this.stateTimer) / flap.durationMs;
        for (const [hero, distance] of this.flapTargets) {
          this.pushHero(hero, distance * (before ** 2 - after ** 2), minX, maxX);
        }
        if (this.stateTimer <= 0) {
          this.flapTargets.clear();
          this.state = 'landed_recover';
          this.stateTimer = this.phase === 2 ? 560 : 720;
        }
        break;
      }

      // Tail slam leaves the dragon grounded for a counterattack.
      case 'tail_windup': {
        this.vx = 0;
        this.vy = 0;
        this.z = Math.max(0, this.z - 280 * dtSec);
        if (this.stateTimer <= 0) {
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

      // Storm Call targets the nearest hero and additional lanes.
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
    this.renderBossStunVisuals(dtSec);
  }

  private windFactor(hero: Player): number {
    const dx = hero.x - this.x;
    if (Math.abs(dx) > flap.range || hero.evadeInvulnTimer > 0 || hero.captureKind || !hero.alive) return 0;
    const dir = Math.sign(dx) || this.facing;
    return hero.guarding && hero.facing === -dir ? dir * 0.25 : dir;
  }

  private pushHero(hero: Player, dx: number, minX: number, maxX: number): void {
    if (!hero.alive || hero.captureKind || !dx) return;
    // The player's walkable bounds can extend slightly past the boss's bounds.
    if (dx > 0 && hero.x < maxX) hero.x = Math.min(maxX, hero.x + dx);
    if (dx < 0 && hero.x > minX) hero.x = Math.max(minX, hero.x + dx);
  }

  private selectMove(player: Player): VesperMove {
    const dx = Math.abs(player.x - this.x);
    const dy = Math.abs(player.groundY - this.groundY);
    const nearby = (this.callbacks.getAliveHeroes?.() ?? [player])
      .filter(h => h.alive && Math.abs(h.x - this.x) <= flap.range).length;
    const inBreath = dx >= breath.mouthX + breath.near && dx <= breath.mouthX + breath.reach;
    return chooseBossMove<VesperMove>({
      breath: inBreath && dy <= breath.halfWidth ? 5 : 0,
      swoop: dx > flap.range || dy > breath.halfWidth ? 5 : 1,
      fan: dx > 120 ? 3 : 1,
      tail: dx <= 140 && dy <= 60 ? 6 : 0,
      flap: nearby > 1 ? 6 : nearby === 1 ? (dx < 160 ? 4 : 2) : 0,
      storm: this.phase === 2 ? 3 : 1,
    }, this.previousMove);
  }

  private chooseNextPattern(player: Player, minX: number, maxX: number, move = this.selectMove(player)): void {
    this.facing = player.x >= this.x ? 1 : -1;
    this.hitTriggered = false;
    this.ray = undefined;
    this.vx = this.vy = 0;
    this.flapTargets.clear();
    this.previousMove = move;

    if (move === 'breath') {
      this.state = 'breath_windup';
      this.stateTimer = breath.windupMs;
      soundEngine.playTrapTelegraph();
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '뇌전 드래곤 브레스!', '#9cf4ff');
    } else if (move === 'swoop') {
      this.swoopDir = this.x > (minX + maxX) * 0.5 ? -1 : 1;
      this.swoopLaneY = Phaser.Math.Clamp(player.groundY, 356, 456);
      this.state = 'swoop_rise';
      this.stateTimer = 860;
      soundEngine.playJump();
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '폭풍 급강하 활공!', '#ffe680');
    } else if (move === 'fan') {
      this.state = 'wing_buffet';
      this.stateTimer = 760;
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '뇌전 연사!', '#8ce8ff');
    } else if (move === 'flap') {
      this.state = 'wing_windup';
      this.stateTimer = flap.windupMs;
      soundEngine.playTrapTelegraph();
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '폭풍의 날갯짓!', '#8ce8ff');
    } else if (move === 'tail') {
      this.state = 'tail_windup';
      this.stateTimer = 640;
      soundEngine.playTrapTelegraph();
    } else {
      this.state = 'storm_call';
      this.stateTimer = 820;
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '천둥 낙뢰 소환!', '#b89eff');
    }
  }

  public override getArtPose(): BossPose {
    let mark: BossPose['mark'];
    let windup: number | undefined;
    if (this.state === 'breath_windup' || this.state === 'breath_fire') {
      const mouth = this.x + breath.mouthX * this.facing;
      const x = mouth + (this.facing > 0 ? breath.near : -breath.reach);
      if (this.state === 'breath_windup') windup = Phaser.Math.Clamp(1 - this.stateTimer / breath.windupMs, 0, 1);
      mark = { shape: 'lane', x, y: this.groundY, width: breath.reach - breath.near, progress: windup ?? 1 };
    } else if (this.state === 'wing_windup' || this.state === 'wing_flap') {
      const y = (STAGE1_CONFIG.walkMinY + STAGE1_CONFIG.walkMaxY) / 2;
      const duration = this.state === 'wing_windup' ? flap.windupMs : flap.durationMs;
      const progress = Phaser.Math.Clamp(1 - this.stateTimer / duration, 0, 1);
      mark = { shape: 'lane', x: this.x - flap.range, y, width: flap.range * 2, progress };
    }
    return {
      ray: this.state === 'breath_fire' ? this.ray : undefined,
      mark,
      windup,
      kind: 'vesper', t: this.animTime, state: this.state, phase: this.phase, flash: this.flashMs > 0,
    };
  }
}
