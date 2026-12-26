import type { BossPose } from '../graphics/boss/Pose';
import Phaser from 'phaser';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';
import { chooseBossMove, CARMILLA_WAVE, CARMILLA_SNARE, type CarmillaWebTarget } from '../systems/BossTactics';
import type { Projectile } from './Projectile';
import { STAGE1_CONFIG } from '../data/stage1';

type CarmillaMove = 'dash' | 'wave' | 'dive' | 'siphon' | 'snare';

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
  | 'snare_windup'
  | 'snare_flight'
  | 'web_pull'
  | 'devour'
  | 'phase2_roar'
  | 'recover';

/**
 * Stage 2B Boss: 적월의 대주교 카밀라 (Archbishop Carmilla)
 * Patterns:
 * 1. Crimson Phantom Dash Slash (high-speed dash leaving red clone afterimages; chains 2x in Phase 2!)
 * 2. Blood Crescent Wave (one crimson blade accompanied by one arcing venom net in Phase 2)
 * 3. Blood Moon Dive Slam (tracks the player while ascending, then drops with a shockwave)
 * 4. Crimson Siphon Zone (telegraphed blood-drain ritual circles; hitting player heals Carmilla!)
 * 5. Spider Queen's snare (reel in one hero, bite six times, then stun and poison)
 */
export class BossCarmilla extends BossBase {
  public readonly displayNameKo = '적월의 혈거미 여왕 카밀라';
  public readonly displayNameEn = 'CARMILLA, BLOOD ARACHNE QUEEN';
  public readonly phase2BannerKo = '카밀라 — 혈거미 여왕 「블러드 아라크네」 괴수 변신! (PHASE 2)';
  public readonly phase2LabelKo = 'PHASE 2 — 혈거미 여왕 각성';
  public readonly hudBarColorPhase1 = 0xc91a4a;
  public readonly hudBarColorPhase2 = 0xff2e63;
  public readonly hudBorderColor = 0xe8b04b;
  public override readonly elementalResistances = ['dark'] as const;

  private state: CarmillaState = 'intro';
  private stateTimer = 1100;
  private attackCooldown = 780;
  private lastMove?: CarmillaMove;
  private hitTriggered = false;
  private dashDir: 1 | -1 = -1;
  private dashRemainingChains = 0;
  private afterimageTimer = 0;
  private diveTargetX = 0;
  private diveTargetY = 400;
  private spiderFlashMs = 0;
  private callbacks: BossCallbacks;
  private auraTime = 0;
  private webTarget?: CarmillaWebTarget;
  private web?: Projectile;
  private prey?: Player;
  private snareCooldownMs = 0;
  private bites = 0;

  constructor(scene: Phaser.Scene, x: number, groundY: number, callbacks: BossCallbacks) {
    super(scene, 'enemy_carmilla', x, groundY, 580, 1.55);
    this.scoreValue = 4000;
    this.isUndead = true;
    this.facing = -1;
    this.callbacks = callbacks;
    this.playAnim('idle');
    soundEngine.playBossEntrance('carmilla');
  }

  public override getHitTargets() {
    return this.phase === 2
      ? [{ x: this.x, groundY: this.groundY, rx: 66, ry: 42 }]
      : [{ x: this.x, groundY: this.groundY, rx: 46, ry: 34 }];
  }

  public isInvulnerable(): boolean {
    return this.phase2Pending || !this.alive || this.state === 'phase2_roar' || this.state === 'intro' || this.state === 'dive_leap';
  }

  public healFromSiphon(amount: number): void {
    if (!this.alive) return;
    const prev = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    if (this.hp > prev) {
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(), `+${this.hp - prev} 흡혈!`, '#ff7096');
    }
  }

  public override applyStun(durationMs: number): boolean {
    if (!super.applyStun(durationMs)) return false;
    if (this.prey || this.webTarget?.snare) {
      this.cancelWeb();
      this.enterRecover(520);
    }
    return true;
  }

  public takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number): boolean {
    if (this.isInvulnerable()) return false;
    this.guardMs = 0;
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
      this.beginPhase2(this.callbacks, () => {
        this.phase = 2;
        this.state = 'phase2_roar';
        this.stateTimer = 1250;
        this.vx = 0;
        this.vy = 0;
        this.z = 0;
        this.vz = 0;
        // Hide humanoid sprite and reveal Giant 8-Legged Blood Arachne Queen!
        this.sprite.setVisible(false);
        this.shadow.setScale(2.2);
        soundEngine.playBossSlam();
        soundEngine.playBossRoar();
        this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '괴수 변신! 블러드 아라크네!', '#ff5c8a');
        this.callbacks.onPhase2Awaken(this);
      });
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.cancelWeb();
      this.vx = 0;
      this.vy = 0;
      this.z = 0;
      this.vz = 0;
      this.sprite.clearTint();
      this.playAnim('hurt', false);
      return true;
    }
    return false;
  }

  public updateBoss(dtSec: number, player: Player, minX: number, maxX: number, activeMinionCount = 0): void {
    if (!this.alive) return;
    const dtMs = dtSec * 1000;
    this.auraTime += dtSec;
    this.snareCooldownMs = Math.max(0, this.snareCooldownMs - dtMs);
    if (this.web && !this.web.active) {
      this.web = undefined;
      this.webTarget = undefined;
    }
    if (this.spiderFlashMs > 0) this.spiderFlashMs = Math.max(0, this.spiderFlashMs - dtMs);
    if (this.updateGuard(dtMs, player, this.state === 'stalk' && this.phase === 1)) {
      this.updateBasePhysics(dtSec, minX, maxX);
      return;
    }

    if (this.attackCooldown > 0) {
      this.attackCooldown -= dtMs;
    }

    if (
      this.stunTimer > 0 &&
      this.state !== 'intro' &&
      this.state !== 'phase2_roar' &&
      this.state !== 'dive_leap' &&
      this.state !== 'dive_drop'
    ) {
      // A launched venom net is independent of its caster. Only the
      // windup or an attached capture can be broken by stunning her.
      if (!this.web?.active) this.webTarget = undefined;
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
          if (this.sprite.visible) this.callbacks.onSpawnAfterimage?.(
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
            this.setMotionAction('windup', this.stateTimer);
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
        this.facing = (this.webTarget?.x ?? player.x) >= this.x ? 1 : -1;
        this.stateTimer -= dtMs;
        if (this.stateTimer <= 0) {
          this.state = 'wave_fire';
          this.stateTimer = CARMILLA_WAVE.fireMs;
          this.hitTriggered = false;
          this.playAnim('attack2', false);
          soundEngine.playSwing(0.85);
        }
        break;
      }
      case 'wave_fire': {
        this.stateTimer -= dtMs;
        if (!this.hitTriggered && this.stateTimer <= CARMILLA_WAVE.fireMs - CARMILLA_WAVE.releaseMs) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          const dmg = this.phase === 2 ? 22 : 18;
          const speedX = this.phase === 2 ? CARMILLA_WAVE.spiderSpeed : CARMILLA_WAVE.speed;
          const x = this.x + this.facing * CARMILLA_WAVE.forward;
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'carmilla_wave', x, y: this.groundY, z: CARMILLA_WAVE.height, facing: this.facing,
          });
          this.callbacks.onSpawnProjectile(
            'blood_wave', x, this.groundY, CARMILLA_WAVE.height, this.facing * speedX, 0, dmg, 1900, 'carmilla_wave'
          );
          if (this.phase === 2) {
            this.throwWeb(16);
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
          if (this.webTarget) this.webTarget = { x: this.diveTargetX, y: this.diveTargetY, snare: false };
        }
        this.x += (this.diveTargetX - this.x) * Math.min(1, dtSec * 4.5);
        this.groundY += (this.diveTargetY - this.groundY) * Math.min(1, dtSec * 4.5);
        this.z = Math.min(175, this.z + 420 * dtSec);
        this.vz = 0;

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
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'blood_dive', x: this.x, y: this.groundY,
            z: this.phase === 1 ? CARMILLA_WAVE.landing.height : undefined,
            color: 0xd90f3f, accent: this.phase === 2 ? 0x76ff45 : 0xff94ae, scale: this.phase === 2 ? 1.16 : 1.0,
          });
          if (Math.abs(player.x - this.x) <= 98 && Math.abs(player.groundY - this.groundY) <= 46 && player.z < 50) {
            this.callbacks.onBossMeleeHit(this.phase === 2 ? 25 : 22, 290, 230);
            if (this.phase === 2 && player.alive) {
              this.callbacks.onInflictPlayerPoison?.(player, 5000);
            }
          }
          if (this.phase === 2) {
            this.throwWeb(14);
            if (activeMinionCount < 2) {
              const bx = Phaser.Math.Clamp(this.x + (Math.random() < 0.5 ? -80 : 80), minX + 55, maxX - 55);
              this.callbacks.onSummonMinion('blood_bat', bx, this.groundY);
            }
          } else {
            const { forward, height, speed } = CARMILLA_WAVE.landing;
            for (const dir of [1, -1]) {
              this.callbacks.onSpawnProjectile(
                'blood_wave', this.x + dir * forward, this.groundY, height, dir * speed, 0, 19, 1400, 'carmilla_wave'
              );
            }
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

      case 'snare_windup': {
        this.stateTimer -= dtMs;
        if (this.stateTimer <= 0) {
          this.state = 'snare_flight';
          this.playAnim('attack2', false);
          soundEngine.playMagic();
          this.throwWeb(0);
        }
        break;
      }
      case 'snare_flight': {
        // A miss or a projectile-clearing ability ends the attack without a pull.
        if (!this.web?.active) this.enterRecover(650);
        break;
      }
      case 'web_pull':
      case 'devour': {
        this.updateBite(dtMs, minX, maxX);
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
  }

  private get waveWindupMs(): number {
    return this.phase === 2 ? CARMILLA_WAVE.spiderWindupMs : CARMILLA_WAVE.windupMs;
  }

  private throwWeb(damage: number): void {
    if (!this.webTarget) return;
    this.web = this.callbacks.onCarmillaWeb?.(this, this.webTarget, damage);
    if (!this.web) this.webTarget = undefined;
  }

  // Only the hero actually struck by this cast is reeled in, even if another
  // party member becomes the nearest target during the pull.
  public catchWeb(web: Projectile, hero: Player): boolean {
    if (this.state !== 'snare_flight' || web !== this.web || !web.active || this.stunTimer > 0 ||
        !hero.tryCapture(this, 'carmilla')) return false;
    this.prey = hero;
    this.webTarget = undefined;
    this.facing = hero.x >= this.x ? 1 : -1;
    hero.facing = this.facing === 1 ? -1 : 1;
    this.state = 'web_pull';
    this.stateTimer = CARMILLA_SNARE.pullMs;
    this.callbacks.onFloatingText?.(hero.x, hero.groundY - 124, '포획!', '#ffd28a');
    soundEngine.playDash();
    return true;
  }

  // Intersect the *whole* strand with the splash ellipse, including the cocoon
  // at the end of the pull. The ally need not hit the captive's feet.
  public cutWebWithHolyWater(owner: Player | undefined, x: number, gy: number, rx: number, ry: number): boolean {
    const hero = this.prey;
    if (!owner || !this.alive || !hero?.alive || owner === hero || !hero.isCapturedBy(this)) return false;
    const ax = (this.state === 'web_pull' ? this.x + this.facing * 44 : hero.x) - x;
    const ay = (this.state === 'web_pull' ? this.groundY : hero.groundY) - gy;
    const dx = (hero.x - x - ax) / rx;
    const dy = (hero.groundY - gy - ay) / ry;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq ? Phaser.Math.Clamp(-(ax / rx * dx + ay / ry * dy) / lengthSq, 0, 1) : 0;
    if (Math.hypot(ax / rx + dx * t, ay / ry + dy * t) > 1) return false;
    this.cancelWeb();
    this.enterRecover(850);
    this.callbacks.onFloatingText?.(hero.x, hero.groundY - 106, '성수로 실 절단! 구출!', '#93f7ff');
    return true;
  }

  private updateBite(dtMs: number, minX: number, maxX: number): void {
    const hero = this.prey;
    if (!hero?.alive || !hero.isCapturedBy(this)) {
      this.cancelWeb();
      this.enterRecover(520);
      return;
    }
    const { biteMs, tickMs, damage } = CARMILLA_SNARE;
    if (this.state === 'web_pull') {
      const fraction = Math.min(1, dtMs / this.stateTimer);
      const reach = Math.min(76, Math.abs(hero.x - this.x));
      const x = Phaser.Math.Clamp(this.x + this.facing * reach, minX, maxX);
      const y = Math.min(this.groundY + 8, STAGE1_CONFIG.walkMaxY);
      hero.x += (x - hero.x) * fraction;
      hero.groundY += (y - hero.groundY) * fraction;
      hero.syncVisuals();
      this.stateTimer -= dtMs;
      if (this.stateTimer > 1e-6) return;
      this.state = 'devour';
      this.bites = 0;
      this.stateTimer += biteMs;
    } else {
      this.stateTimer -= dtMs;
    }
    const elapsed = Math.min(biteMs, biteMs - this.stateTimer + 1e-6);
    while ((this.bites + 1) * tickMs <= elapsed) {
      this.bites++;
      this.healFromSiphon(hero.takeCarmillaBite(this, damage));
      if (!hero.isCapturedBy(this) || !hero.alive) {
        this.cancelWeb();
        this.enterRecover(520);
        return;
      }
    }
    if (this.stateTimer <= 1e-6) {
      hero.finishCarmillaBite(this);
      this.prey = undefined;
      this.callbacks.onFloatingText?.(hero.x, hero.groundY - 112, '기절! (2초)', '#ffcf63');
      this.enterRecover(1800);
    }
  }

  private cancelWeb(): void {
    this.prey?.releaseCapture(this);
    this.prey = undefined;
    if (this.web?.active) this.web.destroy();
    this.web = undefined;
    this.webTarget = undefined;
  }

  public override destroy(): void {
    this.cancelWeb();
    super.destroy();
  }

  public override getArtPose(): BossPose {
    let windup: number | undefined;
    if (this.state === 'wave_windup') windup = 1 - this.stateTimer / this.waveWindupMs;
    else if (this.state === 'wave_fire' && !this.hitTriggered) windup = 1;
    else if (this.state === 'snare_windup') windup = 1 - this.stateTimer / CARMILLA_SNARE.windupMs;
    else if (this.state === 'web_pull') windup = 1 - this.stateTimer / CARMILLA_SNARE.pullMs;
    else if (this.state === 'devour') windup = 1 - this.stateTimer / CARMILLA_SNARE.biteMs;
    return {
      windup,
      webTarget: this.web?.active === false ? undefined : this.webTarget,
      prey: this.prey && { x: this.prey.x, y: this.prey.groundY },
      kind: 'arachne', t: this.auraTime, state: this.guardMs ? 'guard' : this.state, phase: this.phase,
      flash: this.spiderFlashMs > 0, moving: Math.abs(this.vx) + Math.abs(this.vy) > 5,
    };
  }

  private chooseNextPattern(player: Player, preview?: CarmillaMove): void {
    const aligned = Math.abs(this.groundY - player.groundY) <= 34;
    const close = Math.abs(this.x - player.x) < 145;
    const chosen = preview ?? chooseBossMove({
      dash: aligned && close ? 6 : this.phase === 2 ? 3 : 1,
      wave: aligned && !close ? 5 : 1,
      dive: !aligned ? 5 : close ? 2 : 3,
      siphon: this.hp < this.maxHp * 0.7 ? 4 : 1,
      snare: this.phase === 2 && this.snareCooldownMs <= 0 && !player.captureKind ? (close ? 3 : 6) : 0,
    }, this.lastMove);
    this.lastMove = chosen;
    if (this.phase === 2 && (chosen === 'wave' || chosen === 'dive' || chosen === 'snare')) {
      this.webTarget = { x: player.x, y: player.groundY, snare: chosen === 'snare' };
      const snare = this.webTarget.snare;
      this.callbacks.onFloatingText?.(this.x, this.getLabelY(),
        snare ? '흡혈 포획! 방어 불가' : '맹독 그물! 방어 불가', snare ? '#ffbf69' : '#88ff7a');
    }

    if (chosen === 'dash') {
      this.dashDir = player.x >= this.x ? 1 : -1;
      this.dashRemainingChains = this.phase === 2 ? 1 : 0;
      this.state = 'dash_windup';
      this.stateTimer = this.phase === 2 ? 440 : 560;
      this.playAnim('guard');
      this.setMotionAction('windup', this.stateTimer);
    } else if (chosen === 'snare') {
      this.state = 'snare_windup';
      this.stateTimer = CARMILLA_SNARE.windupMs;
      this.snareCooldownMs = CARMILLA_SNARE.cooldownMs;
      this.facing = player.x >= this.x ? 1 : -1;
      this.vx = this.vy = 0;
      this.playAnim('magic');
      this.setMotionAction('windup', this.stateTimer);
    } else if (chosen === 'wave') {
      this.state = 'wave_windup';
      this.stateTimer = this.waveWindupMs;
      this.playAnim('magic');
      this.setMotionAction('windup', this.stateTimer);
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
}
