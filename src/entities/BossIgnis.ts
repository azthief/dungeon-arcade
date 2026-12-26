import type { BossPose } from '../graphics/boss/Pose';
import Phaser from 'phaser';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';
import { chooseBossMove, IGNIS_ORB, IGNIS_SCALE, IGNIS_SLAM, IGNIS_VENT, IGNIS_WAVE, ignisWaveLanes } from '../systems/BossTactics';

type CorePattern = { move: 'fan' | 'slag' } | { move: 'waves'; lanes: readonly [number, number] };
type HandState = 'hover' | 'windup' | 'slamming' | 'embedded' | 'sweep_windup' | 'sweeping' | 'broken';
const SHARD_WINDOW_MS = 6000;

interface BehemothHand {
  id: 'left_hand' | 'right_hand';
  x: number;
  groundY: number;
  z: number;
  homeX: number;
  homeY: number;
  targetX: number;
  targetY: number;
  hp: number;
  maxHp: number;
  state: HandState;
  timerMs: number;
  hitDone: boolean;
  flashMs: number;
}

/**
 * Stage 3 Non-Humanoid Multi-Part Giant Boss:
 * 철혈의 용광로 거수 이그니스 (Ignis, The Ironblood Furnace Behemoth)
 *
 * Anchored as a colossal furnace titan on the right side of the arena!
 * - Two independent articulated Iron Fists (Left & Right) slam and sweep across the floor.
 * - Breaking both fists exposes the furnace core for 1.45x damage and summons one flaming sword.
 * - Core fires molten lava waves, furnace fireballs, and overhead slag barrages.
 */
export class BossIgnis extends BossBase {
  public readonly displayNameKo = '철혈의 용광로 거수 이그니스';
  public readonly displayNameEn = 'IGNIS, THE IRONBLOOD FURNACE BEHEMOTH';
  public readonly phase2BannerKo = '이그니스 — 용광로 노심 폭주! 철혈 거수 과열 (PHASE 2)';
  public readonly phase2LabelKo = 'PHASE 2 — 용광로 노심 폭주';
  public readonly hudBarColorPhase1 = 0xe85a1c;
  public readonly hudBarColorPhase2 = 0xff2b1f;
  public readonly hudBorderColor = 0xff8c2e;
  public override readonly elementalResistances = ['fire'] as const;

  private introTimerMs = 1150;
  private coreActionTimerMs = 1800;
  private lastCoreMove?: CorePattern['move'];
  private pendingCore?: CorePattern;
  private coreExposedMs = 0;
  private sinceFirstBreakMs?: number;
  private shardDropped = false;
  private coreFlashMs = 0;
  private closedHintCooldownMs = 0;
  private animTime = 0;
  private arenaMinX = 2400;
  private lastHandMove?: 'sweep' | 'slam';
  private handCooldownMs = 900;

  private leftHand: BehemothHand;
  private rightHand: BehemothHand;

  private callbacks: BossCallbacks;

  constructor(scene: Phaser.Scene, x: number, groundY: number, callbacks: BossCallbacks) {
    super(scene, 'enemy_ignis', x, groundY, 580, 2.2);
    this.scoreValue = 4800;
    this.isUndead = false;
    this.magicImmune = true;
    this.facing = -1;
    this.callbacks = callbacks;

    // Anchor colossal furnace chassis near right edge of boss arena
    this.x = x + 70 * IGNIS_SCALE;
    this.groundY = 408;

    // Hide humanoid sprite & shadow — render massive multi-part Furnace Behemoth!
    this.sprite.setVisible(false);
    this.shadow.setVisible(false);

    const handMaxHp = 95;
    this.leftHand = {
      id: 'left_hand',
      x: this.x - 155 * IGNIS_SCALE,
      groundY: 360,
      z: 82,
      homeX: this.x - 155 * IGNIS_SCALE,
      homeY: 360,
      targetX: this.x - 240,
      targetY: 380,
      hp: handMaxHp,
      maxHp: handMaxHp,
      state: 'hover',
      timerMs: 0,
      hitDone: false,
      flashMs: 0,
    };
    this.rightHand = {
      id: 'right_hand',
      x: this.x - 140 * IGNIS_SCALE,
      groundY: 454,
      z: 62,
      homeX: this.x - 140 * IGNIS_SCALE,
      homeY: 454,
      targetX: this.x - 260,
      targetY: 432,
      hp: handMaxHp,
      maxHp: handMaxHp,
      state: 'hover',
      timerMs: 0,
      hitDone: false,
      flashMs: 0,
    };

    soundEngine.playBossEntrance('ignis');
  }

  public isInvulnerable(): boolean {
    return this.phase2Pending || !this.alive || this.introTimerMs > 0;
  }

  public override onMagicBlocked(): void {
    this.coreFlashMs = 120;
    soundEngine.playGuard(true);
  }

  public override getHitTargets(): Array<{
    x: number;
    groundY: number;
    rx: number;
    ry: number;
    partId?: string;
    damageMult?: number;
  }> {
    const targets: Array<{
      x: number;
      groundY: number;
      rx: number;
      ry: number;
      partId?: string;
      damageMult?: number;
    }> = [];

    // A strike can overlap the closed grate and a fist. Resolve the fist first.
    for (const h of [this.leftHand, this.rightHand]) {
      if (h.state === 'embedded' || h.state === 'sweeping' || h.state === 'slamming') {
        targets.push({
          x: h.x,
          groundY: h.groundY,
          rx: 56 * IGNIS_SCALE,
          ry: 38 * IGNIS_SCALE,
          partId: h.id,
          damageMult: 1.0,
        });
      }
    }
    targets.push({
      x: this.x - 42 * IGNIS_SCALE,
      groundY: this.groundY,
      rx: 78 * IGNIS_SCALE,
      ry: 72 * IGNIS_SCALE,
      partId: 'core',
      damageMult: this.coreOpen ? 1.45 : 0,
    });
    return targets;
  }

  private get bothHandsBroken(): boolean {
    return this.leftHand.state === 'broken' && this.rightHand.state === 'broken';
  }

  private get coreOpen(): boolean {
    return this.coreExposedMs > 0 && this.bothHandsBroken;
  }

  public get shardWindowMs(): number | undefined {
    if (this.sinceFirstBreakMs === undefined || this.shardDropped) return;
    const remaining = SHARD_WINDOW_MS - this.sinceFirstBreakMs;
    return remaining < -1e-6 ? undefined : Math.max(0, remaining);
  }

  private reforgeHands(): void {
    this.coreExposedMs = 0;
    this.sinceFirstBreakMs = undefined;
    this.handCooldownMs = 900;
    for (const h of [this.leftHand, this.rightHand]) {
      h.hp = h.maxHp;
      h.state = 'hover';
      h.x = h.homeX;
      h.groundY = h.homeY;
      h.z = h === this.leftHand ? 82 : 62;
      h.timerMs = h.flashMs = 0;
      h.hitDone = false;
    }
    soundEngine.playBossSlam();
    this.callbacks.onFloatingText?.(this.x - 100, this.groundY - 150, '노심 폐쇄! 양쪽 주먹 재주조!', '#ffae42');
  }

  private notifyClosedArmor(): void {
    soundEngine.playGuard(false);
    this.coreFlashMs = 70;
    if (this.closedHintCooldownMs <= 0) {
      this.closedHintCooldownMs = 650;
      this.callbacks.onFloatingText?.(this.x - 58, this.groundY - 142, '노심 폐쇄! 두 주먹을 모두 부숴라!', '#c8d6e5');
    }
  }

  public override takePartDamage(
    partId: string | undefined,
    amount: number,
    dirX: number,
    knockbackX: number,
    launchZ: number
  ): boolean {
    if (this.isInvulnerable()) return false;

    if (partId !== 'left_hand' && partId !== 'right_hand') {
      return this.takeDamage(amount, dirX, knockbackX, launchZ);
    }

    const hand = partId === 'left_hand' ? this.leftHand : this.rightHand;
    if (hand.state === 'broken') return false;
    hand.flashMs = 110;
    hand.hp = Math.max(0, hand.hp - Math.max(1, amount));
    if (hand.hp > 0) return false;

    hand.state = 'broken';
    hand.timerMs = 0;
    hand.z = 12;
    soundEngine.playBossSlam();
    this.callbacks.onCameraShake(340, 0.014);
    this.callbacks.onBossImpactVfx?.({
      t: 'boss_fx', kind: 'stone_shatter', x: hand.x, y: hand.groundY,
      color: 0xff7a22, accent: 0xffe878, scale: 1.08 * IGNIS_SCALE,
    });
    if (this.bothHandsBroken) {
      this.coreExposedMs = 7500;
      // Count combat time only, and only breaks from the same pair of hands.
      if (this.shardWindowMs !== undefined) {
        this.shardDropped = true;
        this.callbacks.onCoreShard?.(hand.x, hand.groundY);
      }
      soundEngine.playBossRoar();
      this.callbacks.onFloatingText?.(this.x - 100, this.groundY - 148, '노심 개방! 지금 집중 공격!', '#ffae42');
      this.callbacks.onSummonMinion('flaming_sword', this.x - 95 * IGNIS_SCALE, this.groundY);
    } else {
      this.sinceFirstBreakMs = 0;
      const hint = this.shardDropped ? '주먹 파괴! 남은 주먹 1개' : `${SHARD_WINDOW_MS / 1000}초 안에 나머지 주먹을 부숴라!`;
      this.callbacks.onFloatingText?.(hand.x, hand.groundY - 102, hint, '#ffe46b');
    }
    return false;
  }

  public takeDamage(amount: number, _dirX: number, _knockbackX: number, _launchZ: number): boolean {
    if (this.isInvulnerable()) return false;
    if (!this.coreOpen) {
      this.notifyClosedArmor();
      return false;
    }
    const prevHp = this.hp;
    this.hp = Math.max(0, this.hp - amount);
    this.recordDamageTrailHit(prevHp);
    this.coreFlashMs = 95;

    if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
      this.beginPhase2(this.callbacks, () => {
        this.phase = 2;
        this.reforgeHands();
        soundEngine.playBossRoar();
        this.callbacks.onPhase2Awaken(this);
      });
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.stunGfx.clear();
      return true;
    }
    return false;
  }

  public updateBoss(dtSec: number, player: Player, minX: number, maxX: number): void {
    if (!this.alive) return;
    const dtMs = dtSec * 1000;
    if (this.sinceFirstBreakMs !== undefined) this.sinceFirstBreakMs += dtMs;
    this.animTime += dtSec;
    this.arenaMinX = minX;

    // Keep colossal chassis anchored smoothly near right wall of arena
    const anchorX = maxX - 52 * IGNIS_SCALE;
    this.x = anchorX;
    this.groundY = 408;
    this.leftHand.homeX = anchorX - 155 * IGNIS_SCALE;
    this.rightHand.homeX = anchorX - 140 * IGNIS_SCALE;

    if (this.coreFlashMs > 0) this.coreFlashMs = Math.max(0, this.coreFlashMs - dtMs);
    if (this.coreExposedMs > 0) {
      this.coreExposedMs -= dtMs;
      if (this.coreExposedMs <= 0) this.reforgeHands();
    }
    if (this.closedHintCooldownMs > 0) this.closedHintCooldownMs = Math.max(0, this.closedHintCooldownMs - dtMs);

    if (this.introTimerMs > 0) {
      this.introTimerMs = Math.max(0, this.introTimerMs - dtMs);
      return;
    }

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dtMs);
      this.renderBossStunVisuals(dtSec);
      return;
    }

    // 1. Update Left & Right articulated Iron Fists
    this.updateHand(this.leftHand, dtSec, dtMs, player);
    this.updateHand(this.rightHand, dtSec, dtMs, player);

    // Trigger next hand attack when cooldown ready
    this.handCooldownMs -= dtMs;
    if (this.handCooldownMs <= 0 && !this.bothHandsBroken) {
      const ready = [this.leftHand, this.rightHand].filter(hand => hand.state === 'hover');
      const favorLeft = player.groundY < 405;
      const chosen = ready.length === 2 && Math.random() >= (favorLeft ? 0.75 : 0.25) ? ready[1] : ready[0];
      if (chosen) {
        this.lastHandMove = chooseBossMove({
          sweep: player.x < this.x - 255 ? 5 : 2,
          slam: 5,
        }, this.lastHandMove);
        const doSweep = this.lastHandMove === 'sweep';
        chosen.timerMs = this.handWindupMs(doSweep);
        if (doSweep) {
          chosen.state = 'sweep_windup';
          chosen.targetX = this.arenaMinX + 75;
          chosen.targetY = Phaser.Math.Clamp(player.groundY, 355, 458);
          chosen.hitDone = false;
          soundEngine.playTrapTelegraph();
          this.callbacks.onFloatingText?.(chosen.x, chosen.groundY - 96, '철혈 횡쓸기!', '#ffae42');
        } else {
          chosen.state = 'windup';
          chosen.targetX = Phaser.Math.Clamp(player.x, this.arenaMinX + 85, this.x - 130 * IGNIS_SCALE);
          chosen.targetY = Phaser.Math.Clamp(player.groundY, 352, 462);
          chosen.hitDone = false;
          soundEngine.playTrapTelegraph();
        }
        this.handCooldownMs = this.phase === 2 ? 1550 : 2100;
      }
    }

    // 2. Central Furnace Core Ranged Patterns
    this.coreActionTimerMs -= dtMs;
    if (this.coreActionTimerMs <= IGNIS_WAVE.windupMs) this.pendingCore ??= this.planCorePattern(player);
    if (this.coreActionTimerMs <= 0) {
      this.fireCorePattern(player);
      this.coreActionTimerMs = this.phase === 2 ? 2700 : 3500;
    }

    this.renderBossStunVisuals(dtSec);
  }

  private get handSpeed(): number {
    return this.phase === 2 ? 1.5 : 1;
  }

  private handWindupMs(sweep: boolean): number {
    return sweep ? (this.phase === 2 ? 680 : 820) : (this.phase === 2 ? 700 : 860);
  }

  private updateHand(h: BehemothHand, dtSec: number, dtMs: number, player: Player): void {
    if (h.flashMs > 0) h.flashMs = Math.max(0, h.flashMs - dtMs);

    if (h.state === 'broken') {
      h.x += (h.homeX - h.x) * Math.min(1, dtSec * 3);
      h.groundY += (h.homeY - h.groundY) * Math.min(1, dtSec * 3);
      h.z = 8;
      return;
    }

    // Accelerate the whole motion, preserving sweep distance and the window to punish a grounded fist.
    const speed = this.handSpeed;
    dtSec *= speed;
    if (h.state === 'hover') {
      const side = h === this.leftHand ? 1 : -1;
      const bob = side * (10 + Math.sin(this.animTime * 3.4 * speed) * 8);
      h.x += (h.homeX - h.x) * Math.min(1, dtSec * 5);
      h.groundY += (h.homeY - h.groundY) * Math.min(1, dtSec * 5);
      h.z += (72 + bob - h.z) * Math.min(1, dtSec * 5);
      return;
    }

    h.timerMs -= h.state === 'embedded' ? dtMs : dtMs * speed;
    if (h.state === 'windup') {
      // Hover rapidly over player's target coordinates before slamming!
      h.x += (h.targetX - h.x) * Math.min(1, dtSec * 7.5);
      h.groundY += (h.targetY - h.groundY) * Math.min(1, dtSec * 7.5);
      h.z += (138 - h.z) * Math.min(1, dtSec * 8);
      if (h.timerMs <= 0) {
        h.state = 'slamming';
        h.timerMs = 210;
        h.hitDone = false;
      }
    } else if (h.state === 'slamming') {
      h.z = Math.max(0, h.z - 820 * dtSec);
      if (h.z <= 2 && !h.hitDone) {
        h.hitDone = true;
        soundEngine.playBossSlam();
        this.callbacks.onCameraShake(260, 0.012);
        this.callbacks.onBossImpactVfx?.({
          t: 'boss_fx', kind: 'fist_slam', x: h.x, y: h.groundY,
          color: this.phase === 2 ? 0xff3b14 : 0xff6218, accent: 0xffe678, scale: (this.phase === 2 ? 1.14 : 1.0) * IGNIS_SCALE,
        });
        // Check slam impact on player
        if (player.alive && Math.abs(player.x - h.x) <= IGNIS_SLAM.rx && Math.abs(player.groundY - h.groundY) <= IGNIS_SLAM.ry && player.z < 46) {
          this.callbacks.onBossMeleeHit(this.phase === 2 ? 24 : 18, 220, 220);
        }
        // Phase 2 slam emits rolling lava shockwave!
        if (this.phase === 2) {
          this.launchWave(h.x - 28 * IGNIS_SCALE, h.groundY, 'fist');
        }
      }
      if (h.timerMs <= 0) {
        h.z = 0;
        h.state = 'embedded';
        h.timerMs = this.phase === 2 ? 1550 : 1900; // Clear punish window to smash the fist!
      }
    } else if (h.state === 'embedded') {
      h.z = 0;
      if (h.timerMs <= 0) {
        h.state = 'hover';
      }
    } else if (h.state === 'sweep_windup') {
      h.x += (this.x - 125 * IGNIS_SCALE - h.x) * Math.min(1, dtSec * 6);
      h.groundY += (h.targetY - h.groundY) * Math.min(1, dtSec * 7);
      h.z += (18 - h.z) * Math.min(1, dtSec * 8);
      if (h.timerMs <= 0) {
        h.state = 'sweeping';
        h.timerMs = 1150;
        h.hitDone = false;
        soundEngine.playBossRoar();
      }
    } else if (h.state === 'sweeping') {
      const sweepSpeed = this.phase === 2 ? 520 : 420;
      h.x = Math.max(this.arenaMinX + 62, h.x - sweepSpeed * dtSec);
      h.z = 12;
      if (!h.hitDone && player.alive && Math.abs(player.x - h.x) <= 68 * IGNIS_SCALE && Math.abs(player.groundY - h.groundY) <= 38 * IGNIS_SCALE && player.z < 52) {
        h.hitDone = true;
        this.callbacks.onBossMeleeHit(this.phase === 2 ? 22 : 17, 260, 210);
      }
      if (h.timerMs <= 0 || h.x <= this.arenaMinX + 68) {
        h.state = 'embedded';
        h.timerMs = 1100;
      }
    }
  }

  private launchWave(x: number, y: number, source: 'core' | 'fist'): void {
    const core = source === 'core';
    const z = 10;
    this.callbacks.onBossImpactVfx?.({
      t: 'boss_fx', kind: 'ignis_wave', x, y, z, facing: -1,
      vent: core ? { x: this.x + IGNIS_VENT.x * IGNIS_SCALE, y: this.groundY + IGNIS_VENT.y * IGNIS_SCALE } : undefined,
    });
    this.callbacks.onSpawnProjectile(
      'lava_wave', x, y, z, core ? -IGNIS_WAVE.speed : -280, 0, core ? 18 : 17, core ? 2200 : 1750, 'ignis_wave'
    );
  }

  // Lock in both lanes before the warning appears so clients see the actual paths.
  private planCorePattern(player: Player): CorePattern {
    const move = chooseBossMove({
      fan: this.x - player.x > 275 ? 5 : 2,
      waves: player.z < 30 ? 5 : 1,
      slag: this.x - player.x < 200 ? 5 : 2,
    }, this.lastCoreMove);
    return move === 'waves' ? { move, lanes: ignisWaveLanes() } : { move };
  }

  private get orbFan(): 3 | 5 {
    return this.phase === 2 ? 5 : 3;
  }

  private fireCorePattern(player: Player): void {
    const pattern = this.pendingCore ?? this.planCorePattern(player);
    this.pendingCore = undefined;
    this.lastCoreMove = pattern.move;

    if (pattern.move === 'fan') {
      const orbFan = this.orbFan;
      const { speed, vy, damage } = IGNIS_ORB[orbFan];
      const x = this.x - IGNIS_ORB.forward, y = this.groundY, z = IGNIS_ORB.height;
      soundEngine.playMagic();
      this.callbacks.onBossImpactVfx?.({ t: 'boss_fx', kind: 'ignis_orb', x, y, z, facing: -1, orbFan });
      for (const drift of vy) {
        this.callbacks.onSpawnProjectile('magma_orb', x, y, z, -speed, drift, damage, 2100, 'ignis_orb');
      }
    } else if (pattern.move === 'waves') {
      soundEngine.playBossSlam();
      for (const y of pattern.lanes) this.launchWave(this.x - IGNIS_WAVE.forward, y, 'core');
    } else {
      // Overhead Molten Slag Barrage targeting player
      soundEngine.playTrapTelegraph();
      const count = this.phase === 2 ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const tx = i === 0 ? player.x : Phaser.Math.Clamp(this.arenaMinX + 120 + i * 165, this.arenaMinX + 80, this.x - 140);
        const ty = i === 0 ? player.groundY : 362 + ((i * 41) % 96);
        this.callbacks.onSpawnTelegraphStrike(tx, ty, this.phase === 2 ? 21 : 17, 'molten_drop', 920, 52, 28);
      }
    }
  }

  public override getArtPose(): BossPose {
    return {
      kind: 'ignis', t: this.animTime, state: 'forge', phase: this.phase,
      flash: this.coreFlashMs > 0, open: this.coreOpen,
      windup: this.pendingCore ? 1 - this.coreActionTimerMs / IGNIS_WAVE.windupMs : undefined,
      waveLanes: this.pendingCore?.move === 'waves' ? this.pendingCore.lanes : undefined,
      orbFan: this.pendingCore?.move === 'fan' ? this.orbFan : undefined,
      hands: [this.leftHand, this.rightHand].map(h => ({
        x: h.x - this.x, y: h.groundY - this.groundY, height: h.z,
        state: h.state, hp: h.hp / h.maxHp, flash: h.flashMs > 0,
        windup: h.state === 'windup' || h.state === 'sweep_windup'
          ? Phaser.Math.Clamp(1 - h.timerMs / this.handWindupMs(h.state === 'sweep_windup'), 0, 1)
          : 0,
      })),
    };
  }
}
