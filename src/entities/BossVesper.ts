import type { BossPose, StormEyePose } from '../graphics/boss/Pose';
import Phaser from 'phaser';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';
import { STAGE1_CONFIG } from '../data/stage1';
import { VESPER_BREATH as breath, VESPER_EYE as eye, VESPER_GALE as gale, VESPER_SCALE, vesperJaw } from '../data/vesper';
import { chooseBossMove } from '../systems/BossTactics';

const nearbyRange = 360;
type VesperMove = 'breath' | 'swoop' | 'eye' | 'tail' | 'flap' | 'storm';

type VesperState =
  | 'intro'
  | 'hover_stalk'
  | 'breath_windup'
  | 'breath_fire'
  | 'swoop_rise'
  | 'swoop_rush'
  | 'storm_eye'
  | 'wing_windup'
  | 'wing_rush'
  | 'wing_charge'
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
 * - Patterns: Lightning Breath, Dive Swoop, Eye of the Storm, Wing Gale, Tail Slam, Storm Call
 */
export class BossVesper extends BossBase {
  public readonly displayNameKo = '폭풍의 해골룡 베스페르';
  public readonly displayNameEn = 'VESPER, THE STORM WYRM';
  public readonly phase2BannerKo = '베스페르 — 천둥의 해골룡 폭주! 뇌운 각성 (PHASE 2)';
  public readonly phase2LabelKo = 'PHASE 2 — 천둥의 해골룡 폭주';
  public readonly hudBarColorPhase1 = 0x38b8ff;
  public readonly hudBarColorPhase2 = 0x8c66ff;
  public readonly hudBorderColor = 0x8ce8ff;
  public override readonly elementalResistances = ['lightning'] as const;

  private state: VesperState = 'intro';
  private stateTimer = 1150;
  private attackCooldown = 760;
  private previousMove?: VesperMove;
  private readonly contactHits = new Set<Player>();
  private galeCenterX = 0;
  private shelter?: StormEyePose;
  private perchX = 0;
  private hitTriggered = false;
  private swoopDir: 1 | -1 = -1;
  private swoopLaneY = 408;
  private animTime = 0;
  private flashMs = 0;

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
    soundEngine.playBossEntrance('vesper');
  }

  public override getHitTargets() {
    return [{ x: this.x, groundY: this.groundY, rx: 76 * VESPER_SCALE, ry: 44 * VESPER_SCALE }];
  }

  public isInvulnerable(): boolean {
    return this.phase2Pending || !this.alive || this.state === 'intro' || this.state === 'phase2_roar' || this.state === 'swoop_rise';
  }

  public get performingGale(): boolean {
    return this.alive && this.state.startsWith('wing_');
  }

  public get performingEye(): boolean {
    return this.alive && this.state === 'storm_eye';
  }

  public override applyStun(durationMs: number): boolean {
    if (!super.applyStun(durationMs)) return false;
    if (this.performingGale || this.performingEye || this.state === 'breath_fire') {
      this.state = 'landed_recover';
      this.stateTimer = 720;
      this.contactHits.clear();
    }
    return true;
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
      this.beginPhase2(this.callbacks, () => {
        this.phase = 2;
        this.state = 'phase2_roar';
        this.stateTimer = 1200;
        this.contactHits.clear();
        this.vx = 0;
        this.vy = 0;
        soundEngine.playLightning();
        soundEngine.playBossRoar();
        this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '폭풍 각성! 뇌전 해골룡!', '#9cf4ff');
        this.callbacks.onPhase2Awaken(this);
      });
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.contactHits.clear();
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
    // Avoid an extra active frame after 300 steps of 1000 / 60 ms.
    if (Math.abs(this.stateTimer) < 1e-6) this.stateTimer = 0;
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
          this.stateTimer = breath.durationMs;
          this.z = 12;
          this.callbacks.onCameraShake(300, 0.011);
          this.fireBreath();
        }
        break;
      }

      case 'breath_fire': {
        if (this.stateTimer <= 0) {
          this.state = 'landed_recover';
          this.stateTimer = this.phase === 2 ? 750 : 980;
        } else this.fireBreath();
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
          soundEngine.playWing();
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

      case 'storm_eye': {
        const field = this.shelter!;
        const prev = field.elapsedMs;
        field.elapsedMs = field.warningMs + field.durationMs - Math.max(0, this.stateTimer);
        const activeMs = field.elapsedMs - field.warningMs;
        // Settle beside the far end of the refuge while the warning is up.
        // The party can then punish the landing without crossing the arena.
        const settle = Math.min(1, dtMs / Math.max(1, field.warningMs * 0.72 - prev));
        this.x += (this.perchX - this.x) * settle;
        this.groundY += (field.y + 12 - this.groundY) * settle;
        this.z += (11 + 4 * Math.sin(field.elapsedMs * 0.007) - this.z) * Math.min(1, dtSec * 6);
        const u = Math.max(0, activeMs / field.durationMs);
        // Ease into motion. Even the slowest walk can match the fastest
        // part of the passage (1.5 * 240 / 2.2 = 164 px/s).
        field.x = field.fromX + (field.toX - field.fromX) * u * u * (3 - 2 * u);
        if (activeMs < 0 || dtMs <= 0) break;
        if (prev < field.warningMs) this.callbacks.onCameraShake?.(180, 0.006);
        for (const hero of this.callbacks.getAliveHeroes?.() ?? [player]) {
          if (!hero.alive || hero.captureKind || this.contactHits.has(hero)) continue;
          // Lightning spans the whole column. Test the projected feet against
          // exactly the same ellipse drawn on both clients.
          const dx = (hero.x - field.x) / eye.rx;
          const dy = (hero.groundY - field.y) / eye.ry;
          if (dx * dx + dy * dy <= 1) continue;
          this.contactHits.add(hero);
          this.callbacks.onBossTargetHit?.(hero, eye[this.phase === 2 ? 2 : 1].damage, 100, 125, this.x, true);
          if (!this.performingEye) break;
        }
        if (this.performingEye && this.stateTimer <= 0) {
          this.contactHits.clear();
          this.state = 'landed_recover';
          this.stateTimer = 1180;
        }
        break;
      }

      // Lock the dive lane before the rush. Turning at the wall is the only
      // direction change, even if another hero becomes the nearest target.
      case 'wing_windup': {
        const remaining = Math.max(1, this.stateTimer + dtMs);
        this.groundY += (this.swoopLaneY - this.groundY) * Math.min(1, dtMs / remaining);
        this.z += (46 - this.z) * Math.min(1, dtSec * 8);
        if (this.stateTimer <= 0) {
          this.state = 'wing_rush';
          soundEngine.playWing();
        }
        break;
      }

      case 'wing_rush': {
        const edge = this.facing > 0 ? maxX - gale.edgeInset : minX + gale.edgeInset;
        const speed = this.phase === 2 ? 1000 : 850;
        const from = this.x;
        this.x = this.facing > 0 ? Math.min(edge, from + speed * dtSec) : Math.max(edge, from - speed * dtSec);
        this.z = Math.max(16, this.z - 320 * dtSec);
        for (const hero of this.callbacks.getAliveHeroes?.() ?? [player]) {
          // Sweep from the trailing shoulder to the leading skull, including
          // the final strip at the wall even when a frame spans the target.
          if (!hero.alive || hero.captureKind || this.contactHits.has(hero) || hero.z >= 64 ||
              Math.abs(hero.groundY - this.groundY) > 44 ||
              (hero.x - from) * this.facing < -60 || (hero.x - this.x) * this.facing > 112) continue;
          this.contactHits.add(hero);
          this.callbacks.onBossTargetHit?.(hero, this.phase === 2 ? 17 : 14, 205, 95, hero.x - this.facing * 72);
          // A paladin's counter can stun or kill Vesper during the contact.
          if (!this.alive || this.state !== 'wing_rush') break;
        }
        if (this.alive && this.state === 'wing_rush' && this.x === edge) {
          this.contactHits.clear();
          this.facing = this.facing === 1 ? -1 : 1;
          this.state = 'wing_charge';
          this.stateTimer = gale.chargeMs;
          soundEngine.playTrapTelegraph();
          this.callbacks.onCameraShake(140, 0.006);
        }
        break;
      }

      case 'wing_charge': {
        this.z += (38 - this.z) * Math.min(1, dtSec * 8);
        if (this.stateTimer > 0) break;
        this.state = 'wing_flap';
        this.stateTimer = breath.durationMs;
        this.beamHits.reset();
        this.callbacks.onCameraShake(200, 0.009);
        this.blowGale(player, minX, maxX, 0);
        break;
      }

      case 'wing_flap': {
        if (dtMs <= 0) break;
        this.blowGale(player, minX, maxX, dtMs);
        if (this.stateTimer <= 0) {
          this.state = 'landed_recover';
          this.stateTimer = this.phase === 2 ? 850 : 1100;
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
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'tail_slam', x: this.x, y: this.groundY,
            facing: this.facing, color: this.phase === 2 ? 0x9b66ff : 0x38d8ff, accent: 0xe8ffff, scale: 1.12,
          });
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
        // Fold the wings behind heroes at the centre of the former refuge.
        if (this.previousMove === 'eye') {
          this.groundY += (eye.y - 10 - this.groundY) * Math.min(1, dtSec * 16);
        }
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

  // Rotate the jaw about the same vertebra used in both renderers. Starting
  // in the warned lane, Vesper sweeps twice and returns to neutral.
  private breathPose() {
    const progress = 1 - this.stateTimer / breath.durationMs;
    const pitch = -Math.sin(progress * 4 * Math.PI);
    const neckAngle = pitch * breath.maxAngle;
    const jaw = vesperJaw(neckAngle);
    const x = this.x + this.facing * jaw.x;
    const y = this.groundY - this.z + jaw.y;
    const tx = this.state === 'wing_flap'
      ? this.galeCenterX + this.facing * STAGE1_CONFIG.screenWidth / 2
      : x + this.facing * breath.reach;
    // Shorten the outward swing at the top and bottom of the bridge.
    const room = pitch < 0 ? this.groundY - STAGE1_CONFIG.walkMinY : STAGE1_CONFIG.walkMaxY - this.groundY;
    const ty = this.groundY - breath.targetHeight + pitch * Math.min(breath.sweep, room + 16);
    return { neckAngle, breathMs: breath.durationMs - this.stateTimer, ray: { x, y, tx, ty } };
  }

  private fireBreath(): void {
    const { x, y, tx, ty } = this.breathPose().ray;
    const inGale = this.state === 'wing_flap';
    const damage = inGale ? (this.phase === 2 ? 13 : 10) : (this.phase === 2 ? 22 : 17);
    this.callbacks.onBossBeam?.(
      {
        kind: 'breath', x, facing: this.facing, reach: Math.abs(tx - x),
        lane: y + breath.targetHeight, endLane: ty + breath.targetHeight,
      },
      this.beamHits, this.animTime * 1000, damage, inGale ? 105 : 230, inGale ? 0 : 175
    );
  }

  private blowGale(player: Player, minX: number, maxX: number, dtMs: number): void {
    const elapsed = breath.durationMs - Math.max(0, this.stateTimer);
    const before = breath.durationMs - (this.stateTimer + dtMs);
    const beat = Math.floor(elapsed / gale.beatMs);
    const speed = this.phase === 2 ? 180 : 150;
    const omega = 2 * Math.PI / gale.beatMs;
    this.z = 30 + 8 * Math.cos(omega * elapsed);

    // Integrate the stroke so it pushes hardest as the wings sweep down.
    const pushMs = elapsed - before + 0.6 * (Math.cos(omega * before) - Math.cos(omega * elapsed)) / omega;
    const heroes = this.callbacks.getAliveHeroes?.() ?? [player];
    for (const hero of heroes) {
      this.pushHero(hero, this.windFactor(hero, this.facing) * speed * pushMs / 1000, minX, maxX);
    }
    if (this.stateTimer <= 0) return;

    if (dtMs === 0 || beat > Math.floor(before / gale.beatMs)) {
      // Spread the same two or three lightning strikes over the longer cast.
      const strikeEvery = this.phase === 2 ? 4 : 5;
      if (beat % strikeEvery === 0 && this.stateTimer > gale.lightningDelayMs) {
        // Lock the impact point now, leading the wind so standing still is risky.
        const targets = heroes.filter(h => h.alive && !h.captureKind);
        if (targets.length) {
          const target = targets[(beat / strikeEvery) % targets.length];
          const drift = this.windFactor(target, this.facing) * speed * gale.lightningDelayMs / 1000;
          const x = Phaser.Math.Clamp(target.x + drift, minX, maxX);
          this.callbacks.onSpawnTelegraphStrike(x, target.groundY, this.phase === 2 ? 18 : 14,
            'gale_lightning', gale.lightningDelayMs, 48, 26);
        }
      }
    }
    // A normal breath knocks the hero down. Keep them on their feet here
    // so they can still sidestep the incoming bolt or guard the next stroke.
    this.fireBreath();
  }

  private windFactor(hero: Player, dir: number): number {
    if (hero.evadeInvulnTimer > 0 || hero.captureKind || !hero.alive) return 0;
    return hero.guarding && hero.facing === -dir ? dir * 0.25 : dir;
  }

  private pushHero(hero: Player, dx: number, minX: number, maxX: number): void {
    if (!hero.alive || hero.captureKind || !dx) return;
    // The player's walkable bounds can extend slightly past the boss's bounds.
    if (dx > 0 && hero.x < maxX) hero.x = Math.min(maxX, hero.x + dx);
    if (dx < 0 && hero.x > minX) hero.x = Math.max(minX, hero.x + dx);
  }

  private beginEye(player: Player, minX: number, maxX: number): void {
    // Lock the route once, even if the nearest hero changes mid-cast.
    const party = this.callbacks.getAliveHeroes?.() ?? [player];
    let left = player.x, right = player.x;
    for (const hero of party) {
      left = Math.min(left, hero.x);
      right = Math.max(right, hero.x);
    }
    const centerX = (minX + maxX) / 2;
    const mid = (left + right) / 2;
    // Split parties meet halfway. For a clustered group, leave a short
    // approach to the circle, turning inward if the bridge edge is near.
    const offset = Math.max(0, 180 - (right - left) / 2);
    const low = minX + eye.rx, high = maxX - eye.rx;
    const near = mid + this.facing * offset;
    const fromX = Phaser.Math.Clamp(near < low || near > high ? mid - this.facing * offset : near, low, high);
    const direction = fromX < centerX ? 1 : -1;
    const toX = this.phase === 2 ? fromX + direction * eye.travel : fromX;
    this.perchX = Phaser.Math.Clamp(toX + direction * 160, minX + 52, maxX - 52);
    this.facing = direction === 1 ? -1 : 1;
    const distance = Math.max(right - fromX, fromX - left);
    // Allow a reaction beat plus the slowest class's walk to the near rim.
    const warningMs = Math.max(eye.warningMs, 600 + Math.ceil((distance - 72) * 1000 / 172));
    const { durationMs } = eye[this.phase === 2 ? 2 : 1];
    this.shelter = { x: fromX, y: eye.y, fromX, toX, centerX, warningMs, durationMs, elapsedMs: 0 };
    this.state = 'storm_eye';
    this.stateTimer = warningMs + durationMs;
  }

  private selectMove(player: Player): VesperMove {
    const dx = Math.abs(player.x - this.x);
    const dy = Math.abs(player.groundY - this.groundY);
    const nearby = (this.callbacks.getAliveHeroes?.() ?? [player])
      .filter(h => h.alive && Math.abs(h.x - this.x) <= nearbyRange).length;
    const inBreath = dx >= breath.mouthX + breath.near && dx <= breath.mouthX + breath.reach;
    return chooseBossMove<VesperMove>({
      breath: inBreath && dy <= breath.halfWidth ? 5 : 0,
      swoop: dx > nearbyRange || dy > breath.halfWidth ? 5 : 1,
      eye: dx > 120 ? 3 : 1,
      tail: dx <= 140 && dy <= 60 ? 6 : 0,
      flap: nearby > 1 ? 6 : dx < 160 ? 4 : 2,
      storm: this.phase === 2 ? 3 : 1,
    }, this.previousMove);
  }

  private chooseNextPattern(player: Player, minX: number, maxX: number, move = this.selectMove(player)): void {
    this.facing = player.x >= this.x ? 1 : -1;
    this.hitTriggered = false;
    this.vx = this.vy = 0;
    this.contactHits.clear();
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
      soundEngine.playWing();
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '폭풍 급강하 활공!', '#ffe680');
    } else if (move === 'eye') {
      this.beginEye(player, minX, maxX);
    } else if (move === 'flap') {
      this.galeCenterX = (minX + maxX) / 2;
      // If backed against the destination wall, charge across the bridge.
      const room = this.facing > 0 ? maxX - this.x : this.x - minX;
      if (room < 260) this.facing = this.facing === 1 ? -1 : 1;
      this.swoopLaneY = player.groundY;
      this.state = 'wing_windup';
      this.stateTimer = gale.windupMs;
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
    if (this.state === 'breath_windup') {
      const mouth = this.x + breath.mouthX * this.facing;
      const x = mouth + (this.facing > 0 ? breath.near : -breath.reach);
      windup = Phaser.Math.Clamp(1 - this.stateTimer / breath.windupMs, 0, 1);
      mark = { shape: 'lane', x, y: this.groundY, width: breath.reach - breath.near, progress: windup };
    } else if (this.state === 'wing_charge') {
      windup = Phaser.Math.Clamp(1 - this.stateTimer / gale.chargeMs, 0, 1);
    }
    return {
      eye: this.performingEye && this.shelter ? { ...this.shelter } : undefined,
      ...(this.alive && (this.state === 'breath_fire' || this.state === 'wing_flap') ? this.breathPose() : undefined),
      gale: this.alive && this.state === 'wing_flap' ? {
        elapsedMs: breath.durationMs - this.stateTimer, durationMs: breath.durationMs, centerX: this.galeCenterX,
      } : undefined,
      mark,
      windup,
      kind: 'vesper', t: this.animTime, state: this.state, phase: this.phase, flash: this.flashMs > 0,
    };
  }
}
