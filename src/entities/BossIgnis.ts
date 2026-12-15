import Phaser from 'phaser';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';

type HandState = 'hover' | 'windup' | 'slamming' | 'embedded' | 'sweep_windup' | 'sweeping' | 'broken';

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
 * - Attacking embedded fists breaks their armor, opening the Central Furnace Core for 1.5x critical damage!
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

  private introTimerMs = 1150;
  private coreActionTimerMs = 1800;
  private corePatternIdx = 0;
  private coreExposedMs = 0;
  private coreFlashMs = 0;
  private closedHintCooldownMs = 0;
  private animTime = 0;
  private arenaMinX = 2400;
  private arenaMaxX = 3360;
  private handTurnIdx = 0;
  private handCooldownMs = 900;

  private leftHand: BehemothHand;
  private rightHand: BehemothHand;

  private bodyGfx: Phaser.GameObjects.Graphics;
  private handGfx: Phaser.GameObjects.Graphics;
  private telegraphGfx: Phaser.GameObjects.Graphics;
  private callbacks: BossCallbacks;

  constructor(scene: Phaser.Scene, x: number, groundY: number, callbacks: BossCallbacks) {
    super(scene, 'enemy_ignis', x, groundY, 580, 2.2);
    this.scoreValue = 4800;
    this.isUndead = false;
    this.magicImmune = true;
    this.facing = -1;
    this.callbacks = callbacks;

    // Anchor colossal furnace chassis near right edge of boss arena
    this.x = x + 70;
    this.groundY = 408;

    // Hide humanoid sprite & shadow — render massive multi-part Furnace Behemoth!
    this.sprite.setVisible(false);
    this.shadow.setVisible(false);

    const handMaxHp = 95;
    this.leftHand = {
      id: 'left_hand',
      x: this.x - 150,
      groundY: 368,
      z: 74,
      homeX: this.x - 150,
      homeY: 368,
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
      x: this.x - 135,
      groundY: 446,
      z: 68,
      homeX: this.x - 135,
      homeY: 446,
      targetX: this.x - 260,
      targetY: 432,
      hp: handMaxHp,
      maxHp: handMaxHp,
      state: 'hover',
      timerMs: 0,
      hitDone: false,
      flashMs: 0,
    };

    this.telegraphGfx = scene.add.graphics().setDepth(310);
    this.bodyGfx = scene.add.graphics().setDepth(355);
    this.handGfx = scene.add.graphics().setDepth(490);
    soundEngine.playBossRoar();
  }

  public isInvulnerable(): boolean {
    return !this.alive || this.introTimerMs > 0;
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

    // Central Furnace Core hitbox:
    // CLOSED (coreExposedMs <= 0) => 0 damage (deflected by armored grate!)
    // OPEN   (coreExposedMs > 0)  => 1.45x critical damage!
    targets.push({
      x: this.x - 42,
      groundY: this.groundY,
      rx: 78,
      ry: 72,
      partId: 'core',
      damageMult: this.coreExposedMs > 0 ? 1.45 : 0,
    });

    // Left & Right Iron Fists when low enough to hit (embedded, slamming, or sweeping)
    for (const h of [this.leftHand, this.rightHand]) {
      if (h.state === 'embedded' || h.state === 'sweeping' || h.state === 'slamming') {
        targets.push({
          x: h.x,
          groundY: h.groundY,
          rx: 56,
          ry: 38,
          partId: h.id,
          damageMult: 1.0,
        });
      }
    }
    return targets;
  }

  private notifyClosedArmor(): void {
    soundEngine.playGuard(false);
    this.coreFlashMs = 70;
    if (this.closedHintCooldownMs <= 0) {
      this.closedHintCooldownMs = 650;
      this.callbacks.onFloatingText?.(this.x - 58, this.groundY - 142, '노심 폐쇄! 주먹을 부숴 열어라!', '#c8d6e5');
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

    if (partId === 'left_hand' || partId === 'right_hand') {
      const hand = partId === 'left_hand' ? this.leftHand : this.rightHand;
      hand.flashMs = 110;
      if (hand.state !== 'broken') {
        hand.hp = Math.max(0, hand.hp - Math.max(1, amount));
        if (hand.hp <= 0) {
          hand.state = 'broken';
          hand.timerMs = 8200;
          hand.z = 12;
          this.coreExposedMs = Math.max(this.coreExposedMs, 7500);
          soundEngine.playBossSlam();
          soundEngine.playBossRoar();
          this.callbacks.onCameraShake(340, 0.014);
          this.callbacks.onFloatingText?.(hand.x, hand.groundY - 82, '철혈 주먹 파괴! 노심 개방!', '#ffe46b');
          this.callbacks.onFloatingText?.(this.x - 60, this.groundY - 148, '노심 개방! 지금 집중 공격!', '#ffae42');
        }
      }
      // Damaging fists breaks armor to open the core; main boss HP only drops while core is OPEN!
      return false;
    }

    if (this.coreExposedMs <= 0) {
      this.notifyClosedArmor();
      return false;
    }

    this.coreFlashMs = 100;
    return this.takeDamage(amount, dirX, knockbackX, launchZ);
  }

  public takeDamage(amount: number, _dirX: number, _knockbackX: number, _launchZ: number): boolean {
    if (this.isInvulnerable()) return false;
    // Closed armor grate blocks ALL direct/AoE damage until a fist is broken to expose the core!
    if (this.coreExposedMs <= 0) {
      this.notifyClosedArmor();
      return false;
    }
    const prevHp = this.hp;
    this.hp = Math.max(0, this.hp - amount);
    this.recordDamageTrailHit(prevHp);
    this.coreFlashMs = 95;

    if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
      this.phase = 2;
      this.coreExposedMs = Math.max(this.coreExposedMs, 4200);
      soundEngine.playBossSlam();
      soundEngine.playBossRoar();
      this.callbacks.onFloatingText?.(this.x - 50, this.groundY - 150, '용광로 노심 폭주! 외갑 파쇄!', '#ffae42');
      this.callbacks.onPhase2Awaken(this);
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.telegraphGfx.clear();
      this.bodyGfx.clear();
      this.handGfx.clear();
      this.stunGfx.clear();
      return true;
    }
    return false;
  }

  public updateBoss(dtSec: number, player: Player, minX: number, maxX: number): void {
    if (!this.alive) return;
    const dtMs = dtSec * 1000;
    this.animTime += dtSec;
    this.arenaMinX = minX;
    this.arenaMaxX = maxX;

    // Keep colossal chassis anchored smoothly near right wall of arena
    const anchorX = maxX - 52;
    this.x = anchorX;
    this.groundY = 408;
    this.leftHand.homeX = anchorX - 155;
    this.rightHand.homeX = anchorX - 140;

    if (this.coreFlashMs > 0) this.coreFlashMs = Math.max(0, this.coreFlashMs - dtMs);
    if (this.coreExposedMs > 0) this.coreExposedMs = Math.max(0, this.coreExposedMs - dtMs);
    if (this.closedHintCooldownMs > 0) this.closedHintCooldownMs = Math.max(0, this.closedHintCooldownMs - dtMs);

    if (this.introTimerMs > 0) {
      this.introTimerMs = Math.max(0, this.introTimerMs - dtMs);
      this.renderBehemoth();
      return;
    }

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dtMs);
      this.coreExposedMs = Math.max(this.coreExposedMs, 400);
      this.renderBehemoth();
      this.renderBossStunVisuals(dtSec);
      return;
    }

    // 1. Update Left & Right articulated Iron Fists
    this.updateHand(this.leftHand, dtSec, dtMs, player);
    this.updateHand(this.rightHand, dtSec, dtMs, player);

    // Trigger next hand attack when cooldown ready
    this.handCooldownMs -= dtMs;
    if (this.handCooldownMs <= 0) {
      const candidate = this.handTurnIdx % 2 === 0 ? this.leftHand : this.rightHand;
      const other = candidate === this.leftHand ? this.rightHand : this.leftHand;
      const chosen = candidate.state === 'hover' ? candidate : other.state === 'hover' ? other : null;
      if (chosen) {
        this.handTurnIdx++;
        const doSweep = this.handTurnIdx % 3 === 0;
        if (doSweep) {
          chosen.state = 'sweep_windup';
          chosen.timerMs = this.phase === 2 ? 680 : 820;
          chosen.targetX = this.arenaMinX + 75;
          chosen.targetY = Phaser.Math.Clamp(player.groundY, 355, 458);
          chosen.hitDone = false;
          soundEngine.playTrapTelegraph();
          this.callbacks.onFloatingText?.(chosen.x, chosen.groundY - 96, '철혈 횡쓸기!', '#ffae42');
        } else {
          chosen.state = 'windup';
          chosen.timerMs = this.phase === 2 ? 700 : 860;
          chosen.targetX = Phaser.Math.Clamp(player.x, this.arenaMinX + 85, this.x - 130);
          chosen.targetY = Phaser.Math.Clamp(player.groundY, 352, 462);
          chosen.hitDone = false;
          soundEngine.playTrapTelegraph();
        }
        this.handCooldownMs = this.phase === 2 ? 1550 : 2100;
      }
    }

    // 2. Central Furnace Core Ranged Patterns
    this.coreActionTimerMs -= dtMs;
    if (this.coreActionTimerMs <= 0) {
      this.fireCorePattern(player);
      this.coreActionTimerMs = this.phase === 2 ? 2700 : 3500;
    }

    this.renderBehemoth();
    this.renderBossStunVisuals(dtSec);
  }

  private updateHand(h: BehemothHand, dtSec: number, dtMs: number, player: Player): void {
    if (h.flashMs > 0) h.flashMs = Math.max(0, h.flashMs - dtMs);

    if (h.state === 'broken') {
      h.timerMs -= dtMs;
      h.x += (h.homeX + 35 - h.x) * Math.min(1, dtSec * 3);
      h.z = 8;
      if (h.timerMs <= 0) {
        h.hp = h.maxHp;
        h.state = 'hover';
        soundEngine.playBossSlam();
        this.callbacks.onFloatingText?.(h.x, h.groundY - 82, '철혈 주먹 재주조!', '#ff9a36');
      }
      return;
    }

    if (h.state === 'hover') {
      const bob = Math.sin(this.animTime * 3.4 + (h.id === 'left_hand' ? 0 : Math.PI)) * 10;
      h.x += (h.homeX - h.x) * Math.min(1, dtSec * 5);
      h.groundY += (h.homeY - h.groundY) * Math.min(1, dtSec * 5);
      h.z += (72 + bob - h.z) * Math.min(1, dtSec * 5);
      return;
    }

    h.timerMs -= dtMs;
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
        // Check slam impact on player
        if (player.alive && Math.abs(player.x - h.x) <= 78 && Math.abs(player.groundY - h.groundY) <= 44 && player.z < 46) {
          this.callbacks.onBossMeleeHit(this.phase === 2 ? 24 : 18, 220, 220);
        }
        // Phase 2 slam emits rolling lava shockwave!
        if (this.phase === 2) {
          this.callbacks.onSpawnProjectile('lava_wave', h.x - 28, h.groundY, 10, -280, 0, 17, 1750);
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
      h.x += (this.x - 125 - h.x) * Math.min(1, dtSec * 6);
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
      if (!h.hitDone && player.alive && Math.abs(player.x - h.x) <= 68 && Math.abs(player.groundY - h.groundY) <= 38 && player.z < 52) {
        h.hitDone = true;
        this.callbacks.onBossMeleeHit(this.phase === 2 ? 22 : 17, 260, 210);
      }
      if (h.timerMs <= 0 || h.x <= this.arenaMinX + 68) {
        h.state = 'embedded';
        h.timerMs = 1100;
      }
    }
  }

  private fireCorePattern(player: Player): void {
    const pat = this.corePatternIdx % 3;
    this.corePatternIdx++;

    if (pat === 0) {
      // Magma Orb Fan Barrage from central furnace mouth
      soundEngine.playMagic();
      const vyList = this.phase === 2 ? [-95, -45, 0, 45, 95] : [-60, 0, 60];
      for (const vy of vyList) {
        this.callbacks.onSpawnProjectile(
          'magma_orb',
          this.x - 82,
          this.groundY,
          44,
          this.phase === 2 ? -310 : -260,
          vy,
          this.phase === 2 ? 17 : 14,
          2100
        );
      }
    } else if (pat === 1) {
      // Rolling Lava Waves along 2 lanes
      soundEngine.playBossSlam();
      this.callbacks.onSpawnProjectile('lava_wave', this.x - 86, 372, 10, -275, 0, 18, 2200);
      this.callbacks.onSpawnProjectile('lava_wave', this.x - 86, 444, 10, -275, 0, 18, 2200);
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

  private renderBehemoth(): void {
    this.telegraphGfx.clear();
    this.bodyGfx.clear();
    this.handGfx.clear();
    if (!this.alive) return;

    const cx = Math.round(this.x);
    const cy = Math.round(this.groundY);
    const pulse = 0.65 + 0.35 * Math.sin(this.animTime * 6.5);
    const exposed = this.coreExposedMs > 0;
    const coreFlash = this.coreFlashMs > 0;

    // 1. Massive Wall-Mounted Ironblood Furnace Chassis on Right Edge
    // Giant iron shoulder citadel & smokestacks
    this.bodyGfx.fillStyle(0x1f171c, 0.98);
    this.bodyGfx.fillRect(cx - 72, cy - 235, 160, 295);
    this.bodyGfx.fillStyle(0x362a30, 0.98);
    this.bodyGfx.fillRect(cx - 86, cy - 210, 125, 250);
    this.bodyGfx.lineStyle(4, this.phase === 2 ? 0xff5a24 : 0x6b5860, 0.96);
    this.bodyGfx.strokeRect(cx - 86, cy - 210, 125, 250);

    // Armored Horned Furnace Head at top
    this.bodyGfx.fillStyle(0x2b2228, 0.98);
    this.bodyGfx.fillRoundedRect(cx - 78, cy - 246, 86, 62, 10);
    // Curved iron horns
    this.bodyGfx.fillStyle(0x5c4c54, 0.98);
    this.bodyGfx.fillTriangle(cx - 72, cy - 232, cx - 108, cy - 266, cx - 54, cy - 246);
    this.bodyGfx.fillTriangle(cx - 4, cy - 232, cx + 28, cy - 266, cx - 22, cy - 246);
    // Blazing molten visor eyes
    this.bodyGfx.fillStyle(this.phase === 2 ? 0xff3b24 : 0xffcc42, 0.98);
    this.bodyGfx.fillRect(cx - 66, cy - 216, 22, 9);
    this.bodyGfx.fillRect(cx - 32, cy - 216, 22, 9);
    this.bodyGfx.fillStyle(0xffffff, 0.9);
    this.bodyGfx.fillRect(cx - 60, cy - 214, 10, 4);
    this.bodyGfx.fillRect(cx - 26, cy - 214, 10, 4);

    // Central Furnace Core Reactor
    const coreX = cx - 44;
    const coreY = cy - 92;
    this.bodyGfx.fillStyle(0x140908, 0.98);
    this.bodyGfx.fillCircle(coreX, coreY, 44);
    if (exposed) {
      // Wide-open blinding molten core (1.55x damage!)
      this.bodyGfx.fillStyle(coreFlash ? 0xffffff : 0xff5218, 0.98);
      this.bodyGfx.fillCircle(coreX, coreY, 38 + pulse * 4);
      this.bodyGfx.fillStyle(0xffe066, 0.96);
      this.bodyGfx.fillCircle(coreX, coreY, 24 + pulse * 3);
      this.bodyGfx.fillStyle(0xffffff, 0.95);
      this.bodyGfx.fillCircle(coreX, coreY, 12);
      this.bodyGfx.lineStyle(3, 0xffe880, 0.9 * pulse);
      this.bodyGfx.strokeCircle(coreX, coreY, 48 + pulse * 6);
    } else {
      // Closed iron shield shutters sealing the core (0 damage until fists are broken!)
      this.bodyGfx.fillStyle(coreFlash ? 0x8ea0b8 : 0x3a2f36, 0.98);
      this.bodyGfx.fillCircle(coreX, coreY, 40);
      this.bodyGfx.lineStyle(3, 0x8a757e, 0.96);
      this.bodyGfx.strokeCircle(coreX, coreY, 40);
      // Heavy interlocking shield bars + faint ember slit
      this.bodyGfx.fillStyle(0x221a20, 0.98);
      this.bodyGfx.fillRect(coreX - 36, coreY - 12, 72, 24);
      this.bodyGfx.fillStyle(0xb83814, 0.55 * pulse);
      this.bodyGfx.fillRect(coreX - 28, coreY - 2, 56, 4);
      this.bodyGfx.lineStyle(2.5, 0x705d64, 0.95);
      this.bodyGfx.lineBetween(coreX - 26, coreY - 26, coreX + 26, coreY + 26);
      this.bodyGfx.lineBetween(coreX + 26, coreY - 26, coreX - 26, coreY + 26);
    }

    // 2. Render Both Articulated Iron Fists + Telegraphs + Chains!
    for (const h of [this.leftHand, this.rightHand]) {
      const shoulderX = cx - 64;
      const shoulderY = h.id === 'left_hand' ? cy - 165 : cy - 120;
      const hy = Math.round(h.groundY - h.z - 26);
      const hx = Math.round(h.x);

      // Telegraph target rings when slamming or sweeping
      if (h.state === 'windup') {
        const prog = Phaser.Math.Clamp(1 - h.timerMs / 860, 0, 1);
        this.telegraphGfx.fillStyle(0xff4218, 0.22 + 0.34 * prog);
        this.telegraphGfx.fillEllipse(h.targetX, h.targetY, 128, 62);
        this.telegraphGfx.lineStyle(3, 0xffd066, 0.92);
        this.telegraphGfx.strokeEllipse(h.targetX, h.targetY, 128 * (1.25 - prog * 0.25), 62 * (1.25 - prog * 0.25));
      } else if (h.state === 'sweep_windup') {
        this.telegraphGfx.fillStyle(0xff4818, 0.24 * pulse);
        this.telegraphGfx.fillRect(this.arenaMinX + 40, h.targetY - 26, cx - 140 - (this.arenaMinX + 40), 52);
        this.telegraphGfx.lineStyle(2.5, 0xffd066, 0.9);
        this.telegraphGfx.strokeRect(this.arenaMinX + 40, h.targetY - 26, cx - 140 - (this.arenaMinX + 40), 52);
      }

      // Ground shadow under fist
      this.handGfx.fillStyle(0x000000, h.state === 'broken' ? 0.2 : 0.45);
      this.handGfx.fillEllipse(hx, h.groundY + 4, 84, 26);

      // Heavy iron chain links connecting Behemoth shoulder to fist
      const segs = 6;
      for (let s = 1; s < segs; s++) {
        const t = s / segs;
        const lx = Phaser.Math.Linear(shoulderX, hx + 22, t);
        const ly = Phaser.Math.Linear(shoulderY, hy, t) + Math.sin(t * Math.PI) * 18;
        this.handGfx.fillStyle(0x473b42, 0.95);
        this.handGfx.fillCircle(lx, ly, 8);
        this.handGfx.lineStyle(2, 0x8a757e, 0.9);
        this.handGfx.strokeCircle(lx, ly, 8);
      }

      // Colossal Iron Gauntlet Fist
      const fistAlpha = h.state === 'broken' ? 0.42 : 0.98;
      const fillCol = h.flashMs > 0 ? 0xffffff : h.state === 'broken' ? 0x261d22 : 0x45373e;
      this.handGfx.fillStyle(fillCol, fistAlpha);
      this.handGfx.fillRoundedRect(hx - 36, hy - 28, 72, 54, 10);
      this.handGfx.lineStyle(3, h.state === 'embedded' ? 0xffe066 : this.phase === 2 ? 0xff5e24 : 0x8a757e, fistAlpha);
      this.handGfx.strokeRoundedRect(hx - 36, hy - 28, 72, 54, 10);

      // Glowing molten knuckle vents
      if (h.state !== 'broken') {
        this.handGfx.fillStyle(this.phase === 2 ? 0xff4218 : 0xffae36, 0.92);
        for (let k = -22; k <= 14; k += 18) {
          this.handGfx.fillRect(hx + k, hy + 8, 12, 10);
        }
        // Fist Armor HP Bar above fist when embedded/sweeping
        const hpRatio = Phaser.Math.Clamp(h.hp / h.maxHp, 0, 1);
        this.handGfx.fillStyle(0x14080a, 0.9);
        this.handGfx.fillRect(hx - 32, hy - 40, 64, 7);
        this.handGfx.fillStyle(h.state === 'embedded' ? 0xffe066 : 0xff7a36, 0.96);
        this.handGfx.fillRect(hx - 31, hy - 39, Math.round(62 * hpRatio), 5);
      }
    }
  }

  public override destroy(): void {
    this.telegraphGfx.destroy();
    this.bodyGfx.destroy();
    this.handGfx.destroy();
    super.destroy();
  }
}
