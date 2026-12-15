import Phaser from 'phaser';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';

type CarmillaState =
  | 'intro'
  | 'stalk'
  | 'dash_windup'
  | 'dash_slash'
  | 'wave_windup'
  | 'wave_fire'
  | 'dive_leap'
  | 'dive_drop'
  | 'siphon_cast'
  | 'phase2_roar'
  | 'recover';

/**
 * Stage 2B Boss: 적월의 대주교 카밀라 (Archbishop Carmilla)
 * Patterns:
 * 1. Crimson Phantom Dash Slash (high-speed dash leaving red clone afterimages; chains 2x in Phase 2!)
 * 2. Blood Crescent Wave (wide crimson sword beam; 3-way spread in Phase 2)
 * 3. Blood Moon Dive Slam (leaps skyward -> pulsing floor lock -> slams down with shockwave)
 * 4. Crimson Siphon Zone (telegraphed blood-drain ritual circles; hitting player heals Carmilla!)
 */
export class BossCarmilla extends BossBase {
  public readonly displayNameKo = '적월의 혈거미 여왕 카밀라';
  public readonly displayNameEn = 'CARMILLA, BLOOD ARACHNE QUEEN';
  public readonly phase2BannerKo = '카밀라 — 혈거미 여왕 「블러드 아라크네」 괴수 변신! (PHASE 2)';
  public readonly phase2LabelKo = 'PHASE 2 — 혈거미 여왕 각성';
  public readonly hudBarColorPhase1 = 0xc91a4a;
  public readonly hudBarColorPhase2 = 0xff2e63;
  public readonly hudBorderColor = 0xe8b04b;

  private state: CarmillaState = 'intro';
  private stateTimer = 1100;
  private attackCooldown = 780;
  private patternIndex = 0;
  private hitTriggered = false;
  private dashDir: 1 | -1 = -1;
  private dashRemainingChains = 0;
  private afterimageTimer = 0;
  private diveTargetX = 0;
  private diveTargetY = 400;
  private telegraphGfx: Phaser.GameObjects.Graphics;
  private auraGfx: Phaser.GameObjects.Graphics;
  private spiderGfx: Phaser.GameObjects.Graphics;
  private spiderFlashMs = 0;
  private callbacks: BossCallbacks;
  private auraTime = 0;

  constructor(scene: Phaser.Scene, x: number, groundY: number, callbacks: BossCallbacks) {
    super(scene, 'enemy_carmilla', x, groundY, 580, 1.55);
    this.scoreValue = 4000;
    this.isUndead = true;
    this.facing = -1;
    this.callbacks = callbacks;
    this.telegraphGfx = scene.add.graphics().setDepth(310);
    this.auraGfx = scene.add.graphics().setDepth(309);
    this.spiderGfx = scene.add.graphics().setDepth(groundY + 14);
    this.playAnim('idle');
    soundEngine.playBossRoar();
  }

  public override getHitTargets() {
    return this.phase === 2
      ? [{ x: this.x, groundY: this.groundY, rx: 66, ry: 42 }]
      : [{ x: this.x, groundY: this.groundY, rx: 46, ry: 34 }];
  }

  public isInvulnerable(): boolean {
    return !this.alive || this.state === 'phase2_roar' || this.state === 'intro' || this.state === 'dive_leap';
  }

  public healFromSiphon(amount: number): void {
    if (!this.alive) return;
    const prev = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    if (this.hp > prev) {
      this.callbacks.onFloatingText?.(this.x, this.groundY - 122, `+${this.hp - prev} 흡혈!`, '#ff7096');
    }
  }

  public takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number): boolean {
    if (this.isInvulnerable()) return false;
    const prevHp = this.hp;
    this.hp = Math.max(0, this.hp - amount);
    this.recordDamageTrailHit(prevHp);
    this.spiderFlashMs = 90;
    this.triggerHitFlash(80);

    if (this.state === 'stalk' || this.state === 'recover') {
      this.vx = dirX * knockbackX * 0.28;
      if (launchZ > 180) {
        this.hurtTimer = 110;
      }
    }

    if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.58) {
      this.phase = 2;
      this.state = 'phase2_roar';
      this.stateTimer = 1250;
      this.telegraphGfx.clear();
      this.vx = 0;
      this.vy = 0;
      this.z = 0;
      this.vz = 0;
      // Hide humanoid sprite and reveal Giant 8-Legged Blood Arachne Queen!
      this.sprite.setVisible(false);
      this.shadow.setScale(2.2);
      soundEngine.playBossSlam();
      soundEngine.playBossRoar();
      this.callbacks.onFloatingText?.(this.x, this.groundY - 140, '괴수 변신! 블러드 아라크네!', '#ff5c8a');
      this.callbacks.onPhase2Awaken(this);
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.vx = 0;
      this.vy = 0;
      this.z = 0;
      this.vz = 0;
      this.sprite.clearTint();
      this.playAnim('hurt', false);
      this.telegraphGfx.clear();
      this.auraGfx.clear();
      this.spiderGfx.clear();
      return true;
    }
    return false;
  }

  public updateBoss(dtSec: number, player: Player, minX: number, maxX: number, activeMinionCount = 0): void {
    if (!this.alive) return;
    const dtMs = dtSec * 1000;
    this.auraTime += dtSec;
    if (this.spiderFlashMs > 0) this.spiderFlashMs = Math.max(0, this.spiderFlashMs - dtMs);

    if (this.attackCooldown > 0) {
      this.attackCooldown -= dtMs;
    }

    // Swirling crimson-gold blood moon aura beneath Carmilla
    this.auraGfx.clear();
    const pulse = 0.5 + 0.35 * Math.sin(this.auraTime * 8.5);
    this.auraGfx.setDepth(this.groundY - 1);
    this.auraGfx.fillStyle(0xb80d38, (this.phase === 2 ? 0.3 : 0.16) * pulse);
    this.auraGfx.fillEllipse(this.x, this.groundY, 128, 44);
    this.auraGfx.lineStyle(2, this.phase === 2 ? 0xffd066 : 0xff3b68, (this.phase === 2 ? 0.85 : 0.5) * pulse);
    this.auraGfx.strokeEllipse(this.x, this.groundY, 118 + Math.sin(this.auraTime * 11) * 9, 38);

    this.telegraphGfx.clear();

    if (
      this.stunTimer > 0 &&
      this.state !== 'intro' &&
      this.state !== 'phase2_roar' &&
      this.state !== 'dive_leap' &&
      this.state !== 'dive_drop'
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
    const spd = this.phase === 2 ? 148 : 114;

    switch (this.state) {
      case 'intro':
      case 'phase2_roar': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        if (this.stateTimer <= 0) {
          this.state = 'stalk';
          this.attackCooldown = 420;
          this.playAnim('idle');
        }
        break;
      }

      case 'stalk': {
        this.facing = dx >= 0 ? 1 : -1;
        this.vx = absX > 105 ? Math.sign(dx) * spd : 0;
        this.vy = absY > 14 ? Math.sign(dy) * spd * 0.78 : 0;
        this.playAnim(Math.abs(this.vx) > 2 || Math.abs(this.vy) > 2 ? 'walk' : 'idle');

        if (this.attackCooldown <= 0) {
          this.chooseNextPattern(player);
        }
        break;
      }

      // Pattern 1: Crimson Phantom Dash Slash (chains 2x in Phase 2!)
      case 'dash_windup': {
        this.vx = 0;
        this.vy = 0;
        this.facing = this.dashDir;
        this.stateTimer -= dtMs;
        this.drawTelegraphRect(this.x + this.dashDir * 230, this.groundY, 460, 44, 0xff2454);
        this.sprite.setTint(Math.floor(this.stateTimer / 60) % 2 === 0 ? 0xff426e : 0xffffff);
        if (this.stateTimer <= 0) {
          this.sprite.clearTint();
          this.state = 'dash_slash';
          this.stateTimer = 480;
          this.hitTriggered = false;
          this.afterimageTimer = 0;
          this.playAnim('attack1', false);
          soundEngine.playDash();
          soundEngine.playSwing(1.35);
        }
        break;
      }
      case 'dash_slash': {
        this.stateTimer -= dtMs;
        const dashSpd = this.phase === 2 ? 640 : 520;
        this.vx = this.dashDir * dashSpd;
        this.vy = 0;

        this.afterimageTimer -= dtMs;
        if (this.afterimageTimer <= 0) {
          this.afterimageTimer = 55;
          this.callbacks.onSpawnAfterimage?.(
            this.x,
            this.groundY - this.z,
            this.getFlipX(),
            this.textureKey,
            this.getCurrentFrameIndex(),
            0xff2454
          );
        }

        if (!this.hitTriggered && Math.abs(player.x - this.x) <= 72 && absY <= 34 && player.z < 52) {
          this.hitTriggered = true;
          this.callbacks.onBossMeleeHit(this.phase === 2 ? 22 : 20, 290, 185);
          if (this.phase === 2 && player.alive) {
            this.callbacks.onInflictPlayerPoison?.(player, 5000);
          }
        }

        if (this.stateTimer <= 0 || this.x <= minX + 34 || this.x >= maxX - 34) {
          this.vx = 0;
          if (this.dashRemainingChains > 0) {
            this.dashRemainingChains--;
            this.dashDir = player.x >= this.x ? 1 : -1;
            this.state = 'dash_windup';
            this.stateTimer = 340;
            this.playAnim('guard');
          } else {
            this.enterRecover(this.phase === 2 ? 420 : 620);
          }
        }
        break;
      }

      // Pattern 2: Blood Crescent Wave
      case 'wave_windup': {
        this.vx = 0;
        this.vy = 0;
        this.facing = dx >= 0 ? 1 : -1;
        this.stateTimer -= dtMs;
        this.drawTelegraphRect(this.x + this.facing * 180, this.groundY, 340, 52, 0xffd066);
        if (this.stateTimer <= 0) {
          this.state = 'wave_fire';
          this.stateTimer = 310;
          this.hitTriggered = false;
          this.playAnim('attack2', false);
          soundEngine.playSwing(0.85);
        }
        break;
      }
      case 'wave_fire': {
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 210) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          const dmg = this.phase === 2 ? 22 : 18;
          const speedX = this.phase === 2 ? 430 : 370;
          this.callbacks.onSpawnProjectile(
            'blood_wave',
            this.x + this.facing * 40,
            this.groundY,
            30,
            this.facing * speedX,
            0,
            dmg,
            1900
          );
          if (this.phase === 2) {
            // Phase 2 Blood Arachne sprays 3-way toxic venom web orbs that inflict 5s Poison!
            const spawnVenom = this.callbacks.onSpawnPoisonProjectile ?? this.callbacks.onSpawnProjectile;
            [-85, 0, 85].forEach((vy) => {
              spawnVenom('magma_web', this.x + this.facing * 38, this.groundY, 30, this.facing * (speedX * 0.88), vy, 16, 1950);
            });
            this.callbacks.onFloatingText?.(this.x, this.groundY - 115, '맹독 거미줄 분사!', '#6eff78');
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 2 ? 420 : 620);
        }
        break;
      }

      // Pattern 3: Blood Moon Dive Slam
      case 'dive_leap': {
        this.stateTimer -= dtMs;
        // Track player smoothly during early ascent, then lock onto target spot
        if (this.stateTimer > 280) {
          this.diveTargetX = Phaser.Math.Clamp(player.x, minX + 60, maxX - 60);
          this.diveTargetY = Phaser.Math.Clamp(player.groundY, 336, 470);
        }
        this.x += (this.diveTargetX - this.x) * Math.min(1, dtSec * 4.5);
        this.groundY += (this.diveTargetY - this.groundY) * Math.min(1, dtSec * 4.5);
        this.z = Math.min(175, this.z + 420 * dtSec);
        this.vz = 0;

        // Pulsing floor target telegraph
        const p = 0.5 + 0.5 * Math.sin(this.auraTime * 28);
        this.telegraphGfx.setDepth(this.diveTargetY - 2);
        this.telegraphGfx.fillStyle(0xff1e4d, 0.25 * p);
        this.telegraphGfx.fillEllipse(this.diveTargetX, this.diveTargetY, 170, 68);
        this.telegraphGfx.lineStyle(3, 0xffd066, 0.92 * p);
        this.telegraphGfx.strokeEllipse(this.diveTargetX, this.diveTargetY, 160, 64);

        if (this.stateTimer <= 0) {
          this.state = 'dive_drop';
          this.stateTimer = 420;
          this.hitTriggered = false;
          this.playAnim('attack3', false);
        }
        break;
      }
      case 'dive_drop': {
        this.stateTimer -= dtMs;
        this.z = Math.max(0, this.z - 980 * dtSec);
        this.vz = 0;

        if (!this.hitTriggered && this.z <= 8) {
          this.hitTriggered = true;
          this.z = 0;
          soundEngine.playBossSlam();
          this.callbacks.onCameraShake(260, 0.014);
          if (Math.abs(player.x - this.x) <= 98 && Math.abs(player.groundY - this.groundY) <= 46 && player.z < 50) {
            this.callbacks.onBossMeleeHit(this.phase === 2 ? 25 : 22, 290, 230);
            if (this.phase === 2 && player.alive) {
              this.callbacks.onInflictPlayerPoison?.(player, 5000);
            }
          }
          // Phase 2 Spider Queen also sprays venomous crimson web orbs & hatches blood brood!
          if (this.phase === 2) {
            const spawnVenom = this.callbacks.onSpawnPoisonProjectile ?? this.callbacks.onSpawnProjectile;
            spawnVenom('magma_web', this.x + 26, this.groundY, 26, 260, -55, 14, 1700);
            spawnVenom('magma_web', this.x - 26, this.groundY, 26, -260, 55, 14, 1700);
            if (activeMinionCount < 2) {
              const bx = Phaser.Math.Clamp(this.x + (Math.random() < 0.5 ? -80 : 80), minX + 55, maxX - 55);
              this.callbacks.onSummonMinion('blood_bat', bx, this.groundY);
            }
          } else {
            this.callbacks.onSpawnProjectile('blood_wave', this.x + 38, this.groundY, 16, 330, 0, 19, 1400);
            this.callbacks.onSpawnProjectile('blood_wave', this.x - 38, this.groundY, 16, -330, 0, 19, 1400);
          }
        }
        if (this.stateTimer <= 0) {
          this.z = 0;
          this.enterRecover(this.phase === 2 ? 480 : 700);
        }
        break;
      }

      // Pattern 4: Crimson Siphon Zone (Lifesteal floor circles!)
      case 'siphon_cast': {
        this.vx = 0;
        this.vy = 0;
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= 640) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          const count = this.phase === 2 ? 4 : 2;
          const dmg = this.phase === 2 ? 24 : 19;
          const drainHeal = this.phase === 2 ? 26 : 18;
          this.callbacks.onSpawnTelegraphStrike(
            player.x,
            player.groundY,
            dmg,
            'blood_drain',
            880,
            54,
            30,
            () => this.healFromSiphon(drainHeal)
          );
          for (let i = 1; i < count; i++) {
            const tx = Phaser.Math.Clamp(
              player.x + (i % 2 === 0 ? 1 : -1) * (105 + i * 56),
              minX + 60,
              maxX - 60
            );
            const ty = Phaser.Math.Clamp(340 + ((i * 59) % 130), 332, 474);
            this.callbacks.onSpawnTelegraphStrike(tx, ty, dmg, 'blood_drain', 880, 54, 30, () =>
              this.healFromSiphon(drainHeal)
            );
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(this.phase === 2 ? 480 : 680);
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
          this.attackCooldown = this.phase === 2 ? 360 : 580;
        }
        break;
      }
    }

    // Skip normal gravity during scripted airborne dive_leap/dive_drop
    if (this.state === 'dive_leap' || this.state === 'dive_drop') {
      this.x = Phaser.Math.Clamp(this.x, minX, maxX);
      this.groundY = Phaser.Math.Clamp(this.groundY, 318, 488);
      if (this.hitFlashTimer > 0) {
        this.hitFlashTimer -= dtMs;
        if (this.hitFlashTimer <= 0) this.sprite.clearTint();
      }
      this.syncVisuals();
    } else {
      this.updateBasePhysics(dtSec, minX, maxX);
    }
    this.renderSpiderQueen();
  }

  private renderSpiderQueen(): void {
    this.spiderGfx.clear();
    if (!this.alive || this.phase < 2) return;

    const cx = Math.round(this.x);
    const cy = Math.round(this.groundY - this.z - 42);
    const flash = this.spiderFlashMs > 0;
    const f = this.facing;
    this.spiderGfx.setDepth(this.groundY + 14);

    // Ceiling crimson silk tether during ceiling dive leap!
    if (this.state === 'dive_leap' || this.state === 'dive_drop') {
      this.spiderGfx.lineStyle(2.5, 0xff8fa3, 0.82);
      this.spiderGfx.lineBetween(cx, 0, cx, cy - 28);
    }

    // 8 Articulated Spider Legs (4 per side) animated with skittering gait!
    const skitter = Math.abs(this.vx) > 5 || Math.abs(this.vy) > 5 ? 14 : 4;
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 4; i++) {
        const phase = this.auraTime * skitter + i * 1.45 + (side < 0 ? Math.PI : 0);
        const lift = Math.max(0, Math.sin(phase)) * 12;
        const spreadX = side * (26 + i * 14);
        const kneeX = cx + spreadX * 0.92;
        const kneeY = cy - 24 - (i % 2) * 10 - lift * 0.6;
        const footX = cx + side * (46 + i * 14) + Math.cos(phase) * 7;
        const footY = this.groundY - this.z + (i - 1.5) * 7 - lift;

        this.spiderGfx.lineStyle(6, 0x1a0710, 0.96);
        this.spiderGfx.lineBetween(cx + side * 14, cy + 4, kneeX, kneeY);
        this.spiderGfx.lineBetween(kneeX, kneeY, footX, footY);
        this.spiderGfx.lineStyle(3, flash ? 0xffffff : 0xb81a44, 0.96);
        this.spiderGfx.lineBetween(cx + side * 14, cy + 4, kneeX, kneeY);
        this.spiderGfx.lineBetween(kneeX, kneeY, footX, footY);
      }
    }

    // Bulbous Blood-Moon Spider Abdomen behind torso
    const abdX = cx - f * 32;
    const abdY = cy - 12 + Math.sin(this.auraTime * 6) * 3;
    this.spiderGfx.fillStyle(flash ? 0xffffff : 0x260814, 0.98);
    this.spiderGfx.fillEllipse(abdX, abdY, 72, 54);
    this.spiderGfx.lineStyle(3, 0xff2e63, 0.92);
    this.spiderGfx.strokeEllipse(abdX, abdY, 72, 54);
    // Glowing crimson hourglass / blood-moon sigil on abdomen
    this.spiderGfx.fillStyle(0xff2b5c, 0.9);
    this.spiderGfx.fillCircle(abdX, abdY, 15);
    this.spiderGfx.fillStyle(0xffd066, 0.85);
    this.spiderGfx.fillCircle(abdX - f * 4, abdY - 3, 7);

    // Armored Spider Cephalothorax + Ornate Crimson Crown
    this.spiderGfx.fillStyle(flash ? 0xffffff : 0x3b0c20, 0.98);
    this.spiderGfx.fillEllipse(cx + f * 12, cy + 4, 52, 38);
    this.spiderGfx.lineStyle(2.5, 0xe8b04b, 0.92);
    this.spiderGfx.strokeEllipse(cx + f * 12, cy + 4, 52, 38);

    // 6 Glowing Spider Eyes + Venomous Fangs
    const eyeBaseX = cx + f * 24;
    const eyeOffsets = [
      [-6, -6, 4.5],
      [2, -8, 5],
      [9, -4, 4],
      [-4, 1, 3.5],
      [4, 2, 3.5],
      [10, 3, 3],
    ];
    for (const [ox, oy, er] of eyeOffsets) {
      this.spiderGfx.fillStyle(0xff3864, 0.98);
      this.spiderGfx.fillCircle(eyeBaseX + ox * f * 0.6, cy + oy, er);
      this.spiderGfx.fillStyle(0xffffff, 0.92);
      this.spiderGfx.fillCircle(eyeBaseX + ox * f * 0.6, cy + oy - 1, er * 0.4);
    }
    // Dripping curved fangs
    this.spiderGfx.fillStyle(0xffe6f0, 0.96);
    this.spiderGfx.fillTriangle(cx + f * 28, cy + 12, cx + f * 38, cy + 14, cx + f * 33, cy + 28);
    this.spiderGfx.fillTriangle(cx + f * 18, cy + 14, cx + f * 26, cy + 14, cx + f * 22, cy + 27);
  }

  private chooseNextPattern(player: Player): void {
    const seq: Array<'dash' | 'wave' | 'dive' | 'siphon'> =
      this.phase === 2
        ? ['dash', 'siphon', 'dive', 'wave', 'dash', 'siphon']
        : ['dash', 'wave', 'dive', 'siphon', 'wave'];

    const chosen = seq[this.patternIndex % seq.length];
    this.patternIndex++;

    if (chosen === 'dash') {
      this.dashDir = player.x >= this.x ? 1 : -1;
      this.dashRemainingChains = this.phase === 2 ? 1 : 0;
      this.state = 'dash_windup';
      this.stateTimer = this.phase === 2 ? 440 : 560;
      this.playAnim('guard');
    } else if (chosen === 'wave') {
      this.state = 'wave_windup';
      this.stateTimer = this.phase === 2 ? 420 : 540;
      this.playAnim('attack1');
    } else if (chosen === 'dive') {
      this.diveTargetX = player.x;
      this.diveTargetY = player.groundY;
      this.state = 'dive_leap';
      this.stateTimer = this.phase === 2 ? 680 : 800;
      this.playAnim('jump');
      soundEngine.playJump();
    } else {
      this.state = 'siphon_cast';
      this.stateTimer = 960;
      this.hitTriggered = false;
      this.playAnim('magic', false);
    }
  }

  private enterRecover(ms: number): void {
    this.state = 'recover';
    this.stateTimer = ms;
    this.vx = 0;
    this.vy = 0;
    this.z = 0;
    this.vz = 0;
    this.sprite.clearTint();
  }

  private drawTelegraphRect(cx: number, cy: number, width: number, height: number, color: number): void {
    const pulse = 0.45 + 0.35 * Math.sin(this.auraTime * 22);
    this.telegraphGfx.setDepth(cy - 2);
    this.telegraphGfx.fillStyle(color, 0.24 * pulse);
    this.telegraphGfx.fillRect(cx - width / 2, cy - height / 2, width, height);
    this.telegraphGfx.lineStyle(2, color, 0.88 * pulse);
    this.telegraphGfx.strokeRect(cx - width / 2, cy - height / 2, width, height);
  }

  public override destroy(): void {
    this.telegraphGfx.destroy();
    this.auraGfx.destroy();
    this.spiderGfx.destroy();
    super.destroy();
  }
}
