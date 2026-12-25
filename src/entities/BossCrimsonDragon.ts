import Phaser from 'phaser';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';
import { STAGE1_CONFIG } from '../data/stage1';
import { chooseBossMove } from '../systems/BossTactics';
import type { BossPose } from '../graphics/boss/Pose';

const DRAGON_BREATH = { mouthX: 118, mouthY: 70, near: 18, reach: 540, halfWidth: 46, clearHeight: 74, windupMs: 760 };
const DRAGON_GUST = { range: 370, windupMs: 700, durationMs: 360 };

type CrimsonDragonMove = 'breath' | 'swoop' | 'fireballs' | 'tail' | 'flap' | 'meteor';

type CrimsonDragonState =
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
  | 'meteor_roar'
  | 'phase2_roar'
  | 'landed_recover';

/**
 * Optional Hidden Boss (D&D2 Red Dragon Synn position):
 * 홍련의 고룡 신나스 (Synnath, The Crimson Wyrm)
 */
export class BossCrimsonDragon extends BossBase {
  public readonly displayNameKo = '홍련의 고룡 신나스';
  public readonly displayNameEn = 'SYNNATH, THE CRIMSON WYRM';
  public readonly phase2BannerKo = '신나스 — 홍련의 역린 각성! 태고의 용염 폭주 (PHASE 2)';
  public readonly phase2LabelKo = 'PHASE 2 — 홍련의 역린';
  public readonly hudBarColorPhase1 = 0xd92b2b;
  public readonly hudBarColorPhase2 = 0xff621a;
  public readonly hudBorderColor = 0xffb84d;
  public override readonly elementalResistances = ['fire'] as const;

  private state: CrimsonDragonState = 'intro';
  private stateTimer = 1100;
  private attackCooldown = 700;
  private previousMove?: CrimsonDragonMove;
  private readonly flapTargets = new Map<Player, number>();
  private hitTriggered = false;
  private swoopDir: 1 | -1 = -1;
  private swoopLaneY = 408;
  private animTime = 0;
  private flashMs = 0;
  private breathTotalMs = 940;
  private galeCenterX = 480;
  private ray?: BossPose['ray'];
  private callbacks: BossCallbacks;

  constructor(scene: Phaser.Scene, x: number, groundY: number, callbacks: BossCallbacks) {
    super(scene, 'enemy_vesper', x, groundY, 940, 2.55);
    this.scoreValue = 9000;
    this.isUndead = false;
    this.facing = -1;
    this.z = 52;
    this.gravity = 0;
    this.isFloatingSprite = true;
    this.callbacks = callbacks;
    this.sprite.setVisible(false);
    soundEngine.playBossEntrance('crimson_dragon');
  }

  public override applyBurn(): void {
    // Ancient Red Dragon scales shrug off ordinary flames.
  }

  public override getHitTargets() {
    return [{ x: this.x, groundY: this.groundY, rx: 90, ry: 48 }];
  }

  public isInvulnerable(): boolean {
    return this.phase2Pending || !this.alive || this.state === 'intro' || this.state === 'phase2_roar' || this.state === 'swoop_rise';
  }

  public takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number): boolean {
    if (this.isInvulnerable()) return false;
    const prevHp = this.hp;
    this.hp = Math.max(0, this.hp - amount);
    this.recordDamageTrailHit(prevHp);
    this.flashMs = 95;
    this.triggerHitFlash(80);

    if (this.state === 'landed_recover' || this.state === 'hover_stalk') {
      this.vx = dirX * knockbackX * 0.18;
      if (launchZ > 220) this.hurtTimer = 85;
    }

    if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.55) {
      this.beginPhase2(this.callbacks, () => {
        this.phase = 2;
        this.state = 'phase2_roar';
        this.stateTimer = 1150;
        this.ray = undefined;
        this.flapTargets.clear();
        this.vx = 0;
        this.vy = 0;
        soundEngine.playBossRoar();
        soundEngine.playBossSlam();
        this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '역린 개방! 태고의 용염!', '#ffae42');
        this.callbacks.onPhase2Awaken(this);
      });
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
      case 'intro':
        this.vx = this.vy = 0;
        this.facing = -1;
        this.z = 50 + Math.sin(this.animTime * 4) * 10;
        if (this.stateTimer <= 0) {
          this.state = 'hover_stalk';
          this.attackCooldown = 600;
        }
        break;

      case 'phase2_roar':
        this.vx = this.vy = 0;
        this.z += (54 - this.z) * Math.min(1, dtSec * 5);
        if (this.stateTimer <= 0) {
          this.state = 'meteor_roar';
          this.previousMove = 'meteor';
          this.stateTimer = 860;
          this.hitTriggered = false;
        }
        break;

      case 'hover_stalk': {
        this.facing = dx >= 0 ? 1 : -1;
        const targetZ = 28 + Math.sin(this.animTime * 4) * 9;
        this.z += (targetZ - this.z) * Math.min(1, dtSec * 6);
        const prefDist = this.phase === 2 ? 215 : 245;
        const spdX = this.phase === 2 ? 156 : 128;
        const spdY = this.phase === 2 ? 110 : 92;
        if (Math.abs(dx) > prefDist + 40) this.vx = Math.sign(dx) * spdX;
        else if (Math.abs(dx) < prefDist - 54) this.vx = -Math.sign(dx) * spdX * 0.7;
        else this.vx = Math.sin(this.animTime * 2.5) * 44;
        this.vy = Math.abs(dy) > 14 ? Math.sign(dy) * spdY : 0;

        this.attackCooldown -= dtMs;
        if (this.attackCooldown <= 0) this.chooseNextPattern(player, minX, maxX);
        break;
      }

      case 'breath_windup':
        this.vx = this.vy = 0;
        this.z += (14 - this.z) * Math.min(1, dtSec * 6);
        if (this.stateTimer <= 0) {
          this.state = 'breath_fire';
          this.beamHits.reset();
          this.breathTotalMs = this.phase === 2 ? 1180 : 940;
          this.stateTimer = this.breathTotalMs;
          soundEngine.playBossSlam();
          this.callbacks.onCameraShake(300, 0.012);
        }
        break;

      case 'breath_fire': {
        this.vx = this.vy = 0;
        this.z = 12;
        const mouthX = this.x + this.facing * DRAGON_BREATH.mouthX;
        const mouthY = this.groundY - this.z - DRAGON_BREATH.mouthY;
        const endX = mouthX + this.facing * DRAGON_BREATH.reach;
        const endY = this.groundY - 22;
        this.ray = { x: mouthX, y: mouthY, tx: endX, ty: endY };

        const hitRay = this.callbacks.getAliveHeroes?.() ?? [player];
        for (const h of hitRay) {
          if (!h.alive) continue;
          const forward = (h.x - mouthX) * this.facing;
          const offY = Math.abs(h.groundY - this.groundY);
          if (forward >= DRAGON_BREATH.near && forward <= DRAGON_BREATH.reach && offY <= DRAGON_BREATH.halfWidth && h.z < DRAGON_BREATH.clearHeight) {
            if (this.beamHits.contact({ kind: 'eclipse', x: mouthX, lane: this.groundY, facing: this.facing }, h, this.animTime * 1000)) {
              this.callbacks.onBossTargetHit?.(h, this.phase === 2 ? 25 : 20, 260, 185, this.x);
            }
          }
        }
        if (this.stateTimer <= 0) {
          this.ray = undefined;
          this.state = 'landed_recover';
          this.stateTimer = this.phase === 2 ? 720 : 940;
        }
        break;
      }

      case 'swoop_rise': {
        this.vx = this.vy = 0;
        this.z = Math.min(210, this.z + 440 * dtSec);
        const startX = this.swoopDir > 0 ? minX + 76 : maxX - 76;
        this.x += (startX - this.x) * Math.min(1, dtSec * 6.5);
        this.groundY += (this.swoopLaneY - this.groundY) * Math.min(1, dtSec * 6.5);
        this.facing = this.swoopDir;
        if (this.stateTimer <= 0) {
          this.state = 'swoop_rush';
          this.stateTimer = 1120;
          this.hitTriggered = false;
          this.z = 24;
          soundEngine.playBossRoar();
          soundEngine.playDash();
        }
        break;
      }

      case 'swoop_rush': {
        const rushSpeed = this.phase === 2 ? 740 : 610;
        this.vx = this.swoopDir * rushSpeed;
        this.vy = 0;
        this.z = 20;
        for (const h of this.callbacks.getAliveHeroes?.() ?? [player]) {
          if (!this.hitTriggered && h.alive && Math.abs(h.x - this.x) <= 92 && Math.abs(h.groundY - this.groundY) <= 46 && h.z < 66) {
            this.hitTriggered = true;
            this.callbacks.onBossMeleeHit(this.phase === 2 ? 28 : 23, 320, 235);
            this.callbacks.onCameraShake(240, 0.012);
          }
        }
        const reachedEnd = (this.swoopDir > 0 && this.x >= maxX - 88) || (this.swoopDir < 0 && this.x <= minX + 88);
        if (this.stateTimer <= 0 || reachedEnd) {
          this.vx = 0;
          this.state = 'landed_recover';
          this.stateTimer = this.phase === 2 ? 700 : 900;
        }
        break;
      }

      case 'wing_buffet':
        this.vx = this.vy = 0;
        this.z += (38 - this.z) * Math.min(1, dtSec * 6);
        if (!this.hitTriggered && this.stateTimer <= 380) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          const vyList = this.phase === 2 ? [-108, -54, 0, 54, 108] : [-72, 0, 72];
          for (const vy of vyList) {
            this.callbacks.onSpawnProjectile(
              'magma_orb',
              this.x + this.facing * 72,
              this.groundY,
              46,
              this.facing * (this.phase === 2 ? 345 : 295),
              vy,
              this.phase === 2 ? 20 : 16,
              2200
            );
          }
        }
        if (this.stateTimer <= 0) {
          this.state = 'hover_stalk';
          this.attackCooldown = 600;
        }
        break;

      case 'wing_windup':
        this.vx = this.vy = 0;
        this.z += (56 - this.z) * Math.min(1, dtSec * 6);
        if (this.stateTimer <= 0) {
          this.galeCenterX = (minX + maxX) / 2;
          this.state = 'wing_flap';
          this.stateTimer = DRAGON_GUST.durationMs;
          for (const hero of this.callbacks.getAliveHeroes?.() ?? [player]) {
            const dxHero = hero.x - this.x;
            if (!hero.alive || hero.captureKind || Math.abs(dxHero) > DRAGON_GUST.range || hero.evadeInvulnTimer > 0) continue;
            const dir = Math.sign(dxHero) || this.facing;
            const mult = hero.guarding && hero.facing === -dir ? 0.25 : 1;
            this.flapTargets.set(hero, dir * mult * (this.phase === 2 ? 210 : 175));
          }
          soundEngine.playWing();
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'roar_wave', x: this.x, y: this.groundY, z: this.z,
            color: 0xff5a18, accent: 0xffe478, scale: 1.15,
          });
          this.callbacks.onCameraShake(220, 0.01);
        }
        break;

      case 'wing_flap': {
        this.z = Math.max(0, this.z - 160 * dtSec);
        const before = (this.stateTimer + dtMs) / DRAGON_GUST.durationMs;
        const after = Math.max(0, this.stateTimer) / DRAGON_GUST.durationMs;
        for (const [hero, distance] of this.flapTargets) {
          const step = distance * (before ** 2 - after ** 2);
          if (step > 0 && hero.x < maxX) hero.x = Math.min(maxX, hero.x + step);
          if (step < 0 && hero.x > minX) hero.x = Math.max(minX, hero.x + step);
        }
        if (this.stateTimer <= 0) {
          this.flapTargets.clear();
          this.state = 'landed_recover';
          this.stateTimer = this.phase === 2 ? 560 : 720;
        }
        break;
      }

      case 'tail_windup':
        this.vx = this.vy = 0;
        this.z = Math.max(0, this.z - 280 * dtSec);
        if (this.stateTimer <= 0) {
          this.state = 'tail_slam';
          this.stateTimer = 360;
          this.hitTriggered = false;
        }
        break;

      case 'tail_slam':
        this.z = 0;
        if (!this.hitTriggered) {
          this.hitTriggered = true;
          soundEngine.playBossSlam();
          this.callbacks.onCameraShake(280, 0.014);
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'tail_slam', x: this.x, y: this.groundY,
            facing: this.facing, color: 0xff4b1f, accent: 0xffe478, scale: 1.15,
          });
          this.callbacks.onBossMeleeHit(this.phase === 2 ? 26 : 21, 290, 225);
          this.callbacks.onSpawnProjectile('boss_shockwave', this.x + 28, this.groundY, 10, 320, 0, 17, 1500);
          this.callbacks.onSpawnProjectile('boss_shockwave', this.x - 28, this.groundY, 10, -320, 0, 17, 1500);
        }
        if (this.stateTimer <= 0) {
          this.state = 'landed_recover';
          this.stateTimer = this.phase === 2 ? 820 : 1040;
        }
        break;

      case 'meteor_roar':
        this.vx = this.vy = 0;
        this.z += (48 - this.z) * Math.min(1, dtSec * 6);
        if (!this.hitTriggered && this.stateTimer <= 420) {
          this.hitTriggered = true;
          soundEngine.playTrapTelegraph();
          const strikes = this.phase === 2 ? 6 : 4;
          for (let i = 0; i < strikes; i++) {
            const tx = i === 0 ? player.x : Phaser.Math.Clamp(minX + 95 + i * 145, minX + 60, maxX - 60);
            const ty = i === 0 ? player.groundY : 350 + ((i * 41) % 112);
            this.callbacks.onSpawnTelegraphStrike(tx, ty, this.phase === 2 ? 23 : 19, 'molten_drop', 880, 54, 30);
          }
        }
        if (this.stateTimer <= 0) {
          this.state = 'landed_recover';
          this.stateTimer = 740;
        }
        break;

      case 'landed_recover':
        this.vx = this.vy = 0;
        this.z = Math.max(0, this.z - 240 * dtSec);
        if (this.stateTimer <= 0) {
          this.state = 'hover_stalk';
          this.attackCooldown = this.phase === 2 ? 420 : 600;
        }
        break;
    }

    this.updateBasePhysics(dtSec, minX, maxX);
    this.renderBossStunVisuals(dtSec);
  }

  private selectMove(player: Player): CrimsonDragonMove {
    const dx = Math.abs(player.x - this.x);
    const dy = Math.abs(player.groundY - this.groundY);
    const inBreath = dx >= DRAGON_BREATH.mouthX + DRAGON_BREATH.near && dx <= DRAGON_BREATH.mouthX + DRAGON_BREATH.reach;
    return chooseBossMove<CrimsonDragonMove>({
      breath: inBreath && dy <= DRAGON_BREATH.halfWidth ? 5 : 0,
      swoop: dx > DRAGON_GUST.range || dy > DRAGON_BREATH.halfWidth ? 5 : 1,
      fireballs: dx > 120 ? 4 : 1,
      tail: dx <= 150 && dy <= 64 ? 6 : 0,
      flap: dx < 180 ? 4 : 2,
      meteor: this.phase === 2 ? 4 : 2,
    }, this.previousMove);
  }

  private chooseNextPattern(player: Player, minX: number, maxX: number): void {
    const move = this.selectMove(player);
    this.facing = player.x >= this.x ? 1 : -1;
    this.hitTriggered = false;
    this.ray = undefined;
    this.vx = this.vy = 0;
    this.flapTargets.clear();
    this.previousMove = move;

    if (move === 'breath') {
      this.state = 'breath_windup';
      this.stateTimer = DRAGON_BREATH.windupMs;
      soundEngine.playTrapTelegraph();
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '홍련룡 브레스!', '#ff8c42');
    } else if (move === 'swoop') {
      this.swoopDir = this.x > (minX + maxX) * 0.5 ? -1 : 1;
      this.swoopLaneY = Phaser.Math.Clamp(player.groundY, 356, 456);
      this.state = 'swoop_rise';
      this.stateTimer = 820;
      soundEngine.playWing();
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '초열 급강하!', '#ffd066');
    } else if (move === 'fireballs') {
      this.state = 'wing_buffet';
      this.stateTimer = 760;
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '화염구 난사!', '#ff9a36');
    } else if (move === 'flap') {
      this.state = 'wing_windup';
      this.stateTimer = DRAGON_GUST.windupMs;
      soundEngine.playTrapTelegraph();
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '홍련의 돌풍!', '#ffae5c');
    } else if (move === 'tail') {
      this.state = 'tail_windup';
      this.stateTimer = 620;
      soundEngine.playTrapTelegraph();
    } else {
      this.state = 'meteor_roar';
      this.stateTimer = 840;
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '유성 용염 낙하!', '#ff6e42');
    }
  }

  public override getArtPose(): BossPose {
    let mark: BossPose['mark'];
    let windup: number | undefined;
    if (this.state === 'breath_windup') {
      const mouth = this.x + DRAGON_BREATH.mouthX * this.facing;
      const x = mouth + (this.facing > 0 ? DRAGON_BREATH.near : -DRAGON_BREATH.reach);
      windup = Phaser.Math.Clamp(1 - this.stateTimer / DRAGON_BREATH.windupMs, 0, 1);
      mark = { shape: 'lane', x, y: this.groundY, width: DRAGON_BREATH.reach - DRAGON_BREATH.near, progress: windup };
    } else if (this.state === 'wing_windup') {
      const y = (STAGE1_CONFIG.walkMinY + STAGE1_CONFIG.walkMaxY) / 2;
      const progress = Phaser.Math.Clamp(1 - this.stateTimer / DRAGON_GUST.windupMs, 0, 1);
      mark = { shape: 'lane', x: this.x - DRAGON_GUST.range, y, width: DRAGON_GUST.range * 2, progress };
    }
    return {
      ray: this.state === 'breath_fire' ? this.ray : undefined,
      breathMs: this.state === 'breath_fire' ? Math.max(0, this.breathTotalMs - this.stateTimer) : undefined,
      gale: this.alive && this.state === 'wing_flap' ? {
        elapsedMs: Math.max(0, DRAGON_GUST.durationMs - this.stateTimer),
        durationMs: DRAGON_GUST.durationMs,
        centerX: this.galeCenterX,
        fire: true,
      } : undefined,
      mark,
      windup,
      kind: 'crimson_dragon',
      t: this.animTime,
      state: this.state,
      phase: this.phase,
      flash: this.flashMs > 0,
    };
  }
}
