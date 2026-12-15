import Phaser from 'phaser';
import { StageId } from '../types/game';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';

export type SecretMidBossArchetype =
  | 'minotaur'
  | 'mimic'
  | 'gargoyle'
  | 'cerberus'
  | 'griffin'
  | 'chimera';

interface MidBossProfile {
  archetype: SecretMidBossArchetype;
  nameKo: string;
  nameEn: string;
  bannerKo: string;
  maxHp: number;
  score: number;
  undead: boolean;
  flying: boolean;
  primaryColor: number;
  accentColor: number;
  borderColor: number;
  speedX: number;
}

const MID_BOSS_BY_STAGE: Record<StageId, MidBossProfile> = {
  stage1: {
    archetype: 'minotaur',
    nameKo: '미궁의 미노타우로스 광전사',
    nameEn: 'CRYPT MINOTAUR BERSERKER',
    bannerKo: 'MID-BOSS — 미궁의 미노타우로스 광전사 출현!',
    maxHp: 290,
    score: 2200,
    undead: false,
    flying: false,
    primaryColor: 0x7c3824,
    accentColor: 0xffb84d,
    borderColor: 0xf2b949,
    speedX: 124,
  },
  stage2a: {
    archetype: 'mimic',
    nameKo: '탐욕의 거대 미믹 관짝',
    nameEn: 'ABYSSAL OSSUARY MIMIC',
    bannerKo: 'MID-BOSS — 보물상자가 깨어났다! 거대 미믹 출현!',
    maxHp: 325,
    score: 2600,
    undead: true,
    flying: false,
    primaryColor: 0x5c3626,
    accentColor: 0x5ae8ff,
    borderColor: 0x4cf0ff,
    speedX: 118,
  },
  stage2b: {
    archetype: 'gargoyle',
    nameKo: '진홍의 가고일 처형자',
    nameEn: 'CRIMSON GARGOYLE EXECUTIONER',
    bannerKo: 'MID-BOSS — 석상이 깨어났다! 진홍의 가고일 출현!',
    maxHp: 355,
    score: 2900,
    undead: false,
    flying: true,
    primaryColor: 0x524656,
    accentColor: 0xff3b68,
    borderColor: 0xff5a78,
    speedX: 138,
  },
  stage3: {
    archetype: 'cerberus',
    nameKo: '용암 삼두견 케르베로스',
    nameEn: 'MOLTEN CERBERUS',
    bannerKo: 'MID-BOSS — 용암 삼두견 케르베로스 출현!',
    maxHp: 395,
    score: 3400,
    undead: false,
    flying: false,
    primaryColor: 0x451a16,
    accentColor: 0xff7a24,
    borderColor: 0xff9a36,
    speedX: 150,
  },
  stage4: {
    archetype: 'griffin',
    nameKo: '폭풍의 그리폰 수호수',
    nameEn: 'TEMPEST STORM GRIFFIN',
    bannerKo: 'MID-BOSS — 폭풍의 그리폰 수호수 강림!',
    maxHp: 425,
    score: 3800,
    undead: false,
    flying: true,
    primaryColor: 0x3b4d6e,
    accentColor: 0x7ef4ff,
    borderColor: 0x8ce8ff,
    speedX: 158,
  },
  stage5: {
    archetype: 'chimera',
    nameKo: '심연의 일식 키메라',
    nameEn: 'ABYSSAL ECLIPSE CHIMERA',
    bannerKo: 'MID-BOSS — 왕좌의 괴수, 심연의 키메라 출현!',
    maxHp: 470,
    score: 4400,
    undead: true,
    flying: false,
    primaryColor: 0x36143b,
    accentColor: 0xff3666,
    borderColor: 0xff4275,
    speedX: 154,
  },
};

type MidBossAction =
  | 'intro'
  | 'stalk'
  | 'recover'
  // Minotaur (Stage 1)
  | 'bull_charge_windup'
  | 'bull_charge'
  | 'axe_whirlwind'
  | 'earth_cleave_windup'
  | 'earth_cleave'
  // Mimic (Stage 2A)
  | 'tongue_windup'
  | 'tongue_lash'
  | 'coin_spit'
  | 'chest_hop'
  // Gargoyle (Stage 2B)
  | 'stone_guard'
  | 'sky_dive_rise'
  | 'sky_dive'
  | 'blood_cross'
  // Cerberus (Stage 3)
  | 'tri_breath'
  | 'hound_pounce'
  | 'magma_eruption'
  // Griffin (Stage 4)
  | 'gale_flap'
  | 'storm_swoop_rise'
  | 'storm_swoop'
  | 'thunder_call'
  // Chimera (Stage 5)
  | 'lion_roar_windup'
  | 'lion_roar'
  | 'serpent_venom'
  | 'abyss_blink_fade'
  | 'abyss_blink_strike';

/**
 * 6 COMPLETELY DISTINCT D&D-inspired non-humanoid Secret Room Mid-Bosses:
 * - Stage 1 Minotaur: Wall-crash Bull Charge (drops rocks & self-dazes), Axe Whirlwind, Earth Cleave
 * - Stage 2A Mimic: Long Tongue Lash, 5-Way Cursed Coin Spit, 3-Chain Chest Crush Hops
 * - Stage 2B Gargoyle: Stone Armor Guard + Burst, Diagonal Sky Dive, Twin Blood Cross Waves
 * - Stage 3 Cerberus: Sequential 3-Head Flame Breath, 2-Chain Zigzag Hound Pounce, Magma Eruption
 * - Stage 4 Griffin: Wing Gale Push + Feather Bolts, Full-Room Storm Swoop, 4-Pillar Thunder Call
 * - Stage 5 Chimera: Fiery Lion Roar Nova, Serpent Tail Poison Spray (5s Poison!), Abyss Blink + Meteors
 */
export class SecretMidBoss extends BossBase {
  public readonly displayNameKo: string;
  public readonly displayNameEn: string;
  public readonly phase2BannerKo: string;
  public readonly phase2LabelKo = 'MID-BOSS 광폭화';
  public readonly hudBarColorPhase1: number;
  public readonly hudBarColorPhase2: number;
  public readonly hudBorderColor: number;
  public readonly introBannerKo: string;
  public readonly archetype: SecretMidBossArchetype;

  private profile: MidBossProfile;
  private state: MidBossAction = 'intro';
  private stateTimer = 820;
  private attackCooldown = 620;
  private patternIndex = 0;
  private hitTriggered = false;
  private subStep = 0;
  private subTimerMs = 0;
  private chargeDir: 1 | -1 = -1;
  private targetX = 520;
  private targetY = 400;
  private animTime = 0;
  private flashMs = 0;
  private tongueExtend = 0;

  private bodyGfx: Phaser.GameObjects.Graphics;
  private telegraphGfx: Phaser.GameObjects.Graphics;
  private callbacks: BossCallbacks;

  constructor(scene: Phaser.Scene, stageId: StageId, x: number, groundY: number, callbacks: BossCallbacks) {
    const prof = MID_BOSS_BY_STAGE[stageId] ?? MID_BOSS_BY_STAGE.stage1;
    super(scene, 'enemy_malakor', x, groundY, prof.maxHp, 1.85);
    this.profile = prof;
    this.archetype = prof.archetype;
    this.displayNameKo = prof.nameKo;
    this.displayNameEn = prof.nameEn;
    this.introBannerKo = prof.bannerKo;
    this.phase2BannerKo = `${prof.nameKo} — 광폭화!`;
    this.hudBarColorPhase1 = prof.primaryColor === 0x5c3626 ? 0x38b8d9 : prof.accentColor;
    this.hudBarColorPhase2 = 0xff2b4e;
    this.hudBorderColor = prof.borderColor;
    this.scoreValue = prof.score;
    this.isUndead = prof.undead;
    this.facing = -1;
    this.callbacks = callbacks;

    this.sprite.setVisible(false);
    this.telegraphGfx = scene.add.graphics().setDepth(310);
    this.bodyGfx = scene.add.graphics().setDepth(groundY + 14);
    soundEngine.playBossRoar();
  }

  public getCurrentPatternName(): string {
    return this.state;
  }

  public override getHitTargets() {
    return [{ x: this.x, groundY: this.groundY, rx: 62, ry: 40 }];
  }

  public isInvulnerable(): boolean {
    return !this.alive || this.state === 'intro' || this.state === 'abyss_blink_fade' || this.state === 'sky_dive_rise' || this.state === 'storm_swoop_rise';
  }

  public takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number): boolean {
    if (this.isInvulnerable()) return false;
    const prevHp = this.hp;
    // Gargoyle's Stone Guard petrification reduces incoming damage by 75%!
    const dmg = this.state === 'stone_guard' ? Math.max(2, Math.round(amount * 0.25)) : amount;
    if (this.state === 'stone_guard') {
      soundEngine.playGuard(false);
    }
    this.hp = Math.max(0, this.hp - dmg);
    this.recordDamageTrailHit(prevHp);
    this.flashMs = 95;
    this.triggerHitFlash(80);

    if (this.state === 'stalk' || this.state === 'recover') {
      this.vx = dirX * knockbackX * 0.28;
      if (launchZ > 180) this.hurtTimer = 95;
    }

    if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
      this.phase = 2;
      soundEngine.playBossRoar();
      this.callbacks.onFloatingText?.(this.x, this.groundY - 125, '광폭화!', '#ff6e80');
      this.callbacks.onPhase2Awaken(this);
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.telegraphGfx.clear();
      this.bodyGfx.clear();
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
    this.telegraphGfx.clear();

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dtMs);
      this.vx *= Math.pow(0.06, dtSec);
      this.vy = 0;
      this.tongueExtend = 0;
      this.updateBasePhysics(dtSec, minX, maxX);
      this.renderMidBoss();
      this.renderBossStunVisuals(dtSec);
      return;
    }

    if (this.hurtTimer > 0) {
      this.hurtTimer = Math.max(0, this.hurtTimer - dtMs);
      this.vx *= Math.pow(0.05, dtSec);
      this.updateBasePhysics(dtSec, minX, maxX);
      this.renderMidBoss();
      this.renderBossStunVisuals(dtSec);
      return;
    }

    this.stateTimer -= dtMs;
    const dx = player.x - this.x;
    const dy = player.groundY - this.groundY;
    const pulse = 0.55 + 0.45 * Math.sin(this.animTime * 26);

    if (this.profile.flying && this.state === 'stalk') {
      const targetZ = 28 + Math.sin(this.animTime * 4.8) * 9;
      this.z += (targetZ - this.z) * Math.min(1, dtSec * 6);
      this.vz = 0;
    }

    switch (this.state) {
      case 'intro': {
        this.vx = 0;
        this.vy = 0;
        this.facing = -1;
        if (this.stateTimer <= 0) {
          this.state = 'stalk';
          this.attackCooldown = 480;
        }
        break;
      }

      case 'stalk': {
        this.facing = dx >= 0 ? 1 : -1;
        const mult = this.phase === 2 ? 1.22 : 1.0;
        const pref = this.archetype === 'mimic' ? 185 : this.archetype === 'minotaur' ? 115 : 155;
        this.vx = Math.abs(dx) > pref ? Math.sign(dx) * this.profile.speedX * mult : 0;
        this.vy = Math.abs(dy) > 14 ? Math.sign(dy) * this.profile.speedX * 0.72 * mult : 0;
        this.attackCooldown -= dtMs;
        if (this.attackCooldown <= 0) {
          this.chooseNextUniquePattern(player, minX, maxX);
        }
        break;
      }

      // ==================== STAGE 1: MINOTAUR ====================
      case 'bull_charge_windup': {
        this.vx = 0;
        this.vy = 0;
        this.facing = this.chargeDir;
        const rx = this.chargeDir > 0 ? this.x : minX;
        const rw = this.chargeDir > 0 ? maxX - this.x : this.x - minX;
        this.telegraphGfx.fillStyle(0xffb84d, 0.22 * pulse);
        this.telegraphGfx.fillRect(rx, this.groundY - 26, Math.max(120, rw), 52);
        this.telegraphGfx.lineStyle(2.5, 0xffe46b, 0.9 * pulse);
        this.telegraphGfx.strokeRect(rx, this.groundY - 26, Math.max(120, rw), 52);
        if (this.stateTimer <= 0) {
          this.state = 'bull_charge';
          this.stateTimer = 1100;
          this.hitTriggered = false;
          soundEngine.playBossRoar();
          soundEngine.playDash();
        }
        break;
      }
      case 'bull_charge': {
        this.vx = this.chargeDir * (this.phase === 2 ? 600 : 490);
        this.vy = 0;
        if (!this.hitTriggered && player.alive && Math.abs(player.x - this.x) <= 72 && Math.abs(player.groundY - this.groundY) <= 38 && player.z < 52) {
          this.hitTriggered = true;
          this.callbacks.onBossMeleeHit(this.phase === 2 ? 23 : 18, 310, 220);
        }
        const hitWall = (this.chargeDir > 0 && this.x >= maxX - 52) || (this.chargeDir < 0 && this.x <= minX + 52);
        if (hitWall || this.stateTimer <= 0) {
          this.vx = 0;
          if (hitWall) {
            // Crashing into the wall shakes loose 2 ceiling rocks & briefly dazes Minotaur!
            soundEngine.playBossSlam();
            this.callbacks.onCameraShake(300, 0.013);
            this.callbacks.onFloatingText?.(this.x, this.groundY - 122, '벽 충돌! 잠깐 기절!', '#ffe875');
            this.callbacks.onSpawnTelegraphStrike(player.x, player.groundY, 16, 'molten_drop', 820, 48, 26);
            this.callbacks.onSpawnTelegraphStrike(Phaser.Math.Clamp(player.x + 120, minX + 60, maxX - 60), 400, 16, 'molten_drop', 960, 48, 26);
            this.enterRecover(1050);
          } else {
            this.enterRecover(620);
          }
        }
        break;
      }
      case 'axe_whirlwind': {
        // Spinning 360° Greataxe Whirlwind slowly tracking the player!
        this.vx = Math.sign(dx) * (this.phase === 2 ? 125 : 95);
        this.vy = Math.abs(dy) > 10 ? Math.sign(dy) * 75 : 0;
        this.telegraphGfx.lineStyle(3, 0xffb84d, 0.78);
        this.telegraphGfx.strokeEllipse(this.x, this.groundY, 168, 68);
        this.subTimerMs -= dtMs;
        if (this.subTimerMs <= 0) {
          this.subTimerMs = 310;
          soundEngine.playSwing(0.75);
          if (player.alive && Math.abs(player.x - this.x) <= 92 && Math.abs(player.groundY - this.groundY) <= 44 && player.z < 52) {
            this.callbacks.onBossMeleeHit(12, 145, 95);
          }
        }
        if (this.stateTimer <= 0) {
          this.enterRecover(680);
        }
        break;
      }
      case 'earth_cleave_windup': {
        this.vx = 0;
        this.vy = 0;
        this.telegraphGfx.fillStyle(0xff7a24, 0.25 * pulse);
        this.telegraphGfx.fillEllipse(this.x + this.facing * 52, this.groundY, 146, 56);
        if (this.stateTimer <= 0) {
          this.state = 'earth_cleave';
          this.stateTimer = 340;
          this.hitTriggered = false;
        }
        break;
      }
      case 'earth_cleave': {
        if (!this.hitTriggered) {
          this.hitTriggered = true;
          soundEngine.playBossSlam();
          this.callbacks.onCameraShake(240, 0.011);
          if (player.alive && Math.abs(player.x - (this.x + this.facing * 52)) <= 84 && Math.abs(player.groundY - this.groundY) <= 42 && player.z < 46) {
            this.callbacks.onBossMeleeHit(21, 240, 210);
          }
          this.callbacks.onSpawnProjectile('boss_shockwave', this.x + this.facing * 42, this.groundY, 12, this.facing * 310, 0, 16, 1500);
          if (this.phase === 2) {
            this.callbacks.onSpawnProjectile('boss_shockwave', this.x - this.facing * 42, this.groundY, 12, -this.facing * 290, 0, 16, 1500);
          }
        }
        if (this.stateTimer <= 0) this.enterRecover(600);
        break;
      }

      // ==================== STAGE 2A: GIANT MIMIC ====================
      case 'tongue_windup': {
        this.vx = 0;
        this.vy = 0;
        this.facing = dx >= 0 ? 1 : -1;
        const rx = this.facing > 0 ? this.x + 24 : this.x - 270;
        this.telegraphGfx.fillStyle(0xe62e6e, 0.22 * pulse);
        this.telegraphGfx.fillRect(rx, this.groundY - 22, 246, 44);
        this.telegraphGfx.lineStyle(2, 0xff8fb0, 0.9 * pulse);
        this.telegraphGfx.strokeRect(rx, this.groundY - 22, 246, 44);
        if (this.stateTimer <= 0) {
          this.state = 'tongue_lash';
          this.stateTimer = 420;
          this.hitTriggered = false;
          soundEngine.playSwing(1.4);
        }
        break;
      }
      case 'tongue_lash': {
        const p = Phaser.Math.Clamp(1 - this.stateTimer / 420, 0, 1);
        this.tongueExtend = Math.sin(p * Math.PI) * 240;
        if (!this.hitTriggered && p >= 0.25 && p <= 0.72) {
          const relX = (player.x - this.x) * this.facing;
          if (player.alive && relX >= 10 && relX <= this.tongueExtend + 28 && Math.abs(player.groundY - this.groundY) <= 32 && player.z < 52) {
            this.hitTriggered = true;
            this.callbacks.onBossMeleeHit(17, -180, 120); // Yanks player toward the Mimic!
            this.callbacks.onFloatingText?.(player.x, player.groundY - 90, '혀 채찍 강타!', '#ff8fb0');
          }
        }
        if (this.stateTimer <= 0) {
          this.tongueExtend = 0;
          this.enterRecover(560);
        }
        break;
      }
      case 'coin_spit': {
        this.vx = 0;
        this.vy = 0;
        if (!this.hitTriggered && this.stateTimer <= 280) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          const spread = this.phase === 2 ? [-100, -50, 0, 50, 100] : [-72, -24, 24, 72];
          for (const vy of spread) {
            this.callbacks.onSpawnProjectile('soul_orb', this.x + this.facing * 36, this.groundY, 34, this.facing * 290, vy, 14, 1950);
          }
        }
        if (this.stateTimer <= 0) this.enterRecover(620);
        break;
      }
      case 'chest_hop': {
        // 3 rapid bouncing crush-hops chasing player!
        this.subTimerMs -= dtMs;
        if (this.subTimerMs <= 0 && this.z <= 2) {
          if (this.subStep > 0) {
            soundEngine.playBossSlam();
            this.callbacks.onCameraShake(160, 0.008);
            if (player.alive && Math.abs(player.x - this.x) <= 78 && Math.abs(player.groundY - this.groundY) <= 40 && player.z < 42) {
              this.callbacks.onBossMeleeHit(18, 220, 185);
            }
          }
          if (this.subStep >= (this.phase === 2 ? 3 : 2)) {
            this.vx = 0;
            this.vy = 0;
            this.enterRecover(640);
            break;
          }
          this.subStep++;
          this.subTimerMs = 480;
          this.facing = dx >= 0 ? 1 : -1;
          this.vx = Phaser.Math.Clamp(dx * 1.9, -310, 310);
          this.vy = Phaser.Math.Clamp(dy * 1.8, -140, 140);
          this.vz = 320;
          soundEngine.playJump();
        }
        break;
      }

      // ==================== STAGE 2B: CRIMSON GARGOYLE ====================
      case 'stone_guard': {
        // Petrifies into stone armor (75% dmg reduction), then erupts 360° stone shockwave!
        this.vx = 0;
        this.vy = 0;
        this.z = Math.max(0, this.z - 220 * dtSec);
        this.telegraphGfx.lineStyle(3, 0xb8c4d4, 0.85 * pulse);
        this.telegraphGfx.strokeEllipse(this.x, this.groundY, 178, 72);
        if (this.stateTimer <= 0) {
          soundEngine.playBossSlam();
          this.callbacks.onCameraShake(240, 0.011);
          this.callbacks.onFloatingText?.(this.x, this.groundY - 115, '석화 해제 충격파!', '#ff8aa0');
          if (player.alive && Math.abs(player.x - this.x) <= 104 && Math.abs(player.groundY - this.groundY) <= 48 && player.z < 52) {
            this.callbacks.onBossMeleeHit(20, 280, 210);
          }
          this.enterRecover(580);
        }
        break;
      }
      case 'sky_dive_rise': {
        this.z = Math.min(185, this.z + 390 * dtSec);
        this.vx = 0;
        this.vy = 0;
        this.targetX = Phaser.Math.Clamp(player.x, minX + 70, maxX - 70);
        this.targetY = Phaser.Math.Clamp(player.groundY, 350, 462);
        this.telegraphGfx.fillStyle(0xff2e63, 0.25 * pulse);
        this.telegraphGfx.fillEllipse(this.targetX, this.targetY, 152, 62);
        this.telegraphGfx.lineStyle(2.5, 0xffe066, 0.9 * pulse);
        this.telegraphGfx.strokeEllipse(this.targetX, this.targetY, 152, 62);
        if (this.stateTimer <= 0) {
          this.state = 'sky_dive';
          this.stateTimer = 420;
          this.hitTriggered = false;
          soundEngine.playDash();
        }
        break;
      }
      case 'sky_dive': {
        this.x += (this.targetX - this.x) * Math.min(1, dtSec * 9.5);
        this.groundY += (this.targetY - this.groundY) * Math.min(1, dtSec * 9.5);
        this.z = Math.max(0, this.z - 680 * dtSec);
        if (!this.hitTriggered && this.z <= 12) {
          this.hitTriggered = true;
          soundEngine.playBossSlam();
          this.callbacks.onCameraShake(220, 0.011);
          if (player.alive && Math.abs(player.x - this.x) <= 88 && Math.abs(player.groundY - this.groundY) <= 44 && player.z < 48) {
            this.callbacks.onBossMeleeHit(21, 260, 200);
          }
        }
        if (this.stateTimer <= 0) this.enterRecover(620);
        break;
      }
      case 'blood_cross': {
        this.vx = 0;
        this.vy = 0;
        this.z += (42 - this.z) * Math.min(1, dtSec * 6);
        this.subTimerMs -= dtMs;
        if (this.subTimerMs <= 0 && this.subStep < 2) {
          this.subStep++;
          this.subTimerMs = 260;
          soundEngine.playSwing(1.2);
          const vy = this.subStep === 1 ? -55 : 55;
          this.callbacks.onSpawnProjectile('blood_wave', this.x + this.facing * 42, this.groundY, 34, this.facing * 340, vy, 16, 1750);
          this.callbacks.onSpawnProjectile('blood_wave', this.x + this.facing * 42, this.groundY, 34, this.facing * 340, -vy, 16, 1750);
        }
        if (this.stateTimer <= 0) this.enterRecover(580);
        break;
      }

      // ==================== STAGE 3: 3-HEADED CERBERUS ====================
      case 'tri_breath': {
        // 3 heads fire sequential upper/mid/lower magma fireballs + lava wave!
        this.vx = 0;
        this.vy = 0;
        this.facing = dx >= 0 ? 1 : -1;
        this.subTimerMs -= dtMs;
        if (this.subTimerMs <= 0 && this.subStep < 3) {
          const lanes = [-70, 0, 70];
          const vy = lanes[this.subStep];
          this.subStep++;
          this.subTimerMs = 240;
          soundEngine.playMagic();
          this.callbacks.onSpawnProjectile('magma_orb', this.x + this.facing * 48, this.groundY, 34, this.facing * 320, vy, 15, 1900);
          if (this.subStep === 2) {
            this.callbacks.onSpawnProjectile('lava_wave', this.x + this.facing * 44, this.groundY, 10, this.facing * 290, 0, 17, 1750);
          }
        }
        if (this.stateTimer <= 0) this.enterRecover(580);
        break;
      }
      case 'hound_pounce': {
        // 2-chain explosive zigzag pounce!
        this.subTimerMs -= dtMs;
        if (this.subTimerMs <= 0 && this.z <= 2) {
          if (this.subStep >= (this.phase === 2 ? 3 : 2)) {
            this.vx = 0;
            this.vy = 0;
            this.enterRecover(560);
            break;
          }
          this.subStep++;
          this.subTimerMs = 460;
          this.hitTriggered = false;
          this.facing = dx >= 0 ? 1 : -1;
          this.vx = this.facing * 460;
          this.vy = Phaser.Math.Clamp(dy * 2.1, -150, 150);
          this.vz = 230;
          soundEngine.playDash();
        }
        if (!this.hitTriggered && player.alive && Math.abs(player.x - this.x) <= 72 && Math.abs(player.groundY - this.groundY) <= 36 && player.z < 52) {
          this.hitTriggered = true;
          this.callbacks.onBossMeleeHit(17, 230, 160);
        }
        break;
      }
      case 'magma_eruption': {
        this.vx = 0;
        this.vy = 0;
        if (!this.hitTriggered && this.stateTimer <= 340) {
          this.hitTriggered = true;
          soundEngine.playTrapTelegraph();
          const spots = this.phase === 2 ? 4 : 3;
          for (let i = 0; i < spots; i++) {
            const tx = i === 0 ? player.x : Phaser.Math.Clamp(player.x + (i % 2 === 1 ? -120 : 120) * Math.ceil(i / 2), minX + 60, maxX - 60);
            const ty = i === 0 ? player.groundY : Phaser.Math.Clamp(358 + ((i * 43) % 100), 350, 464);
            this.callbacks.onSpawnTelegraphStrike(tx, ty, 19, 'molten_drop', 850, 50, 26);
          }
        }
        if (this.stateTimer <= 0) this.enterRecover(600);
        break;
      }

      // ==================== STAGE 4: STORM GRIFFIN ====================
      case 'gale_flap': {
        this.vx = 0;
        this.vy = 0;
        this.z += (42 - this.z) * Math.min(1, dtSec * 6);
        if (player.alive) {
          const pushDir = player.x >= this.x ? 1 : -1;
          player.x = Phaser.Math.Clamp(player.x + pushDir * 145 * dtSec, minX + 28, maxX - 28);
        }
        if (!this.hitTriggered && this.stateTimer <= 340) {
          this.hitTriggered = true;
          soundEngine.playLightning();
          const spread = this.phase === 2 ? [-95, -35, 35, 95] : [-65, 0, 65];
          for (const vy of spread) {
            this.callbacks.onSpawnProjectile('storm_bolt', this.x + this.facing * 46, this.groundY, 40, this.facing * 330, vy, 16, 1950);
          }
        }
        if (this.stateTimer <= 0) this.enterRecover(560);
        break;
      }
      case 'storm_swoop_rise': {
        this.z = Math.min(175, this.z + 390 * dtSec);
        const edgeX = this.chargeDir > 0 ? minX + 64 : maxX - 64;
        this.x += (edgeX - this.x) * Math.min(1, dtSec * 6.5);
        this.groundY += (this.targetY - this.groundY) * Math.min(1, dtSec * 6.5);
        this.facing = this.chargeDir;
        this.telegraphGfx.fillStyle(0x46d8ff, 0.24 * pulse);
        this.telegraphGfx.fillRect(minX + 20, this.targetY - 28, maxX - minX - 40, 56);
        this.telegraphGfx.lineStyle(2.5, 0xffe46b, 0.9 * pulse);
        this.telegraphGfx.strokeRect(minX + 20, this.targetY - 28, maxX - minX - 40, 56);
        if (this.stateTimer <= 0) {
          this.state = 'storm_swoop';
          this.stateTimer = 980;
          this.hitTriggered = false;
          this.z = 22;
          soundEngine.playDash();
          soundEngine.playBossRoar();
        }
        break;
      }
      case 'storm_swoop': {
        this.vx = this.chargeDir * (this.phase === 2 ? 680 : 560);
        this.vy = 0;
        this.z = 22;
        if (!this.hitTriggered && player.alive && Math.abs(player.x - this.x) <= 76 && Math.abs(player.groundY - this.groundY) <= 40 && player.z < 58) {
          this.hitTriggered = true;
          this.callbacks.onBossMeleeHit(22, 290, 210);
        }
        const atEnd = (this.chargeDir > 0 && this.x >= maxX - 72) || (this.chargeDir < 0 && this.x <= minX + 72);
        if (atEnd || this.stateTimer <= 0) {
          this.vx = 0;
          this.enterRecover(640);
        }
        break;
      }
      case 'thunder_call': {
        this.vx = 0;
        this.vy = 0;
        this.subTimerMs -= dtMs;
        if (this.subTimerMs <= 0 && this.subStep < (this.phase === 2 ? 4 : 3)) {
          this.subStep++;
          this.subTimerMs = 220;
          soundEngine.playTrapTelegraph();
          const tx = Phaser.Math.Clamp(player.x + (this.subStep - 2) * 85, minX + 60, maxX - 60);
          this.callbacks.onSpawnTelegraphStrike(tx, player.groundY, 18, 'cursed_bolt', 800, 48, 26);
        }
        if (this.stateTimer <= 0) this.enterRecover(580);
        break;
      }

      // ==================== STAGE 5: ABYSSAL CHIMERA ====================
      case 'lion_roar_windup': {
        this.vx = 0;
        this.vy = 0;
        this.telegraphGfx.fillStyle(0xff2b55, 0.25 * pulse);
        this.telegraphGfx.fillEllipse(this.x, this.groundY, 210, 88);
        this.telegraphGfx.lineStyle(2.5, 0xffe066, 0.9 * pulse);
        this.telegraphGfx.strokeEllipse(this.x, this.groundY, 210, 88);
        if (this.stateTimer <= 0) {
          this.state = 'lion_roar';
          this.stateTimer = 340;
          this.hitTriggered = false;
        }
        break;
      }
      case 'lion_roar': {
        if (!this.hitTriggered) {
          this.hitTriggered = true;
          soundEngine.playBossRoar();
          soundEngine.playBossSlam();
          this.callbacks.onCameraShake(260, 0.012);
          if (player.alive && Math.abs(player.x - this.x) <= 118 && Math.abs(player.groundY - this.groundY) <= 52 && player.z < 52) {
            this.callbacks.onBossMeleeHit(23, 300, 215);
          }
          this.callbacks.onSpawnProjectile('eclipse_slash', this.x + 36, this.groundY, 22, 330, 0, 18, 1500);
          this.callbacks.onSpawnProjectile('eclipse_slash', this.x - 36, this.groundY, 22, -330, 0, 18, 1500);
        }
        if (this.stateTimer <= 0) this.enterRecover(560);
        break;
      }
      case 'serpent_venom': {
        // Serpent tail sprays 3 toxic venom bolts that inflict 5s Poison!
        this.vx = 0;
        this.vy = 0;
        if (!this.hitTriggered && this.stateTimer <= 260) {
          this.hitTriggered = true;
          soundEngine.playMagic();
          const spawnPoison = this.callbacks.onSpawnPoisonProjectile ?? this.callbacks.onSpawnProjectile;
          [-78, 0, 78].forEach((vy) => {
            spawnPoison('magma_web', this.x + this.facing * 42, this.groundY, 30, this.facing * 310, vy, 15, 1900);
          });
          this.callbacks.onFloatingText?.(this.x, this.groundY - 118, '뱀꼬리 맹독 분사!', '#6eff78');
        }
        if (this.stateTimer <= 0) this.enterRecover(580);
        break;
      }
      case 'abyss_blink_fade': {
        this.vx = 0;
        this.vy = 0;
        this.telegraphGfx.lineStyle(3, 0xff4275, 0.9 * pulse);
        this.telegraphGfx.strokeEllipse(this.targetX, this.targetY, 108, 44);
        if (this.stateTimer <= 0) {
          this.x = this.targetX;
          this.groundY = this.targetY;
          this.facing = player.x >= this.x ? 1 : -1;
          soundEngine.playTeleport();
          this.state = 'abyss_blink_strike';
          this.stateTimer = 420;
          this.hitTriggered = false;
        }
        break;
      }
      case 'abyss_blink_strike': {
        if (!this.hitTriggered && this.stateTimer <= 240) {
          this.hitTriggered = true;
          soundEngine.playTrapTelegraph();
          for (let i = 0; i < 3; i++) {
            const tx = i === 0 ? player.x : Phaser.Math.Clamp(player.x + (i === 1 ? -115 : 115), minX + 60, maxX - 60);
            this.callbacks.onSpawnTelegraphStrike(tx, player.groundY, 20, 'eclipse_meteor', 820, 50, 26);
          }
        }
        if (this.stateTimer <= 0) this.enterRecover(540);
        break;
      }

      case 'recover': {
        this.vx = 0;
        this.vy = 0;
        if (this.stateTimer <= 0) {
          this.state = 'stalk';
          this.attackCooldown = this.phase === 2 ? 360 : 540;
        }
        break;
      }
    }

    const useFlyingHover =
      this.profile.flying &&
      this.state !== 'sky_dive_rise' &&
      this.state !== 'sky_dive' &&
      this.state !== 'storm_swoop_rise' &&
      this.state !== 'storm_swoop' &&
      this.state !== 'stone_guard';
    if (useFlyingHover) {
      const savedZ = this.z;
      this.vz = 0;
      this.updateBasePhysics(dtSec, minX, maxX);
      this.z = savedZ;
      this.vz = 0;
      this.syncVisuals();
    } else {
      this.updateBasePhysics(dtSec, minX, maxX);
    }
    this.renderMidBoss();
    this.renderBossStunVisuals(dtSec);
  }

  private enterRecover(ms: number): void {
    this.state = 'recover';
    this.stateTimer = this.phase === 2 ? Math.round(ms * 0.8) : ms;
    this.vx = 0;
    this.vy = 0;
  }

  private chooseNextUniquePattern(player: Player, minX: number, maxX: number): void {
    this.facing = player.x >= this.x ? 1 : -1;
    this.hitTriggered = false;
    this.subStep = 0;
    this.subTimerMs = 0;
    const pat = this.patternIndex % 3;
    this.patternIndex++;

    if (this.archetype === 'minotaur') {
      if (pat === 0) {
        this.chargeDir = this.facing;
        this.state = 'bull_charge_windup';
        this.stateTimer = 600;
        soundEngine.playTrapTelegraph();
        this.callbacks.onFloatingText?.(this.x, this.groundY - 118, '황소 광란 돌진!', '#ffb84d');
      } else if (pat === 1) {
        this.state = 'axe_whirlwind';
        this.stateTimer = 1280;
        this.callbacks.onFloatingText?.(this.x, this.groundY - 118, '대도끼 휠윈드!', '#ffe066');
      } else {
        this.state = 'earth_cleave_windup';
        this.stateTimer = 540;
        soundEngine.playTrapTelegraph();
      }
    } else if (this.archetype === 'mimic') {
      if (pat === 0) {
        this.state = 'tongue_windup';
        this.stateTimer = 540;
        soundEngine.playTrapTelegraph();
      } else if (pat === 1) {
        this.state = 'coin_spit';
        this.stateTimer = 520;
        this.callbacks.onFloatingText?.(this.x, this.groundY - 112, '저주 보물 난사!', '#7ef4ff');
      } else {
        this.state = 'chest_hop';
        this.stateTimer = 1800;
        this.callbacks.onFloatingText?.(this.x, this.groundY - 112, '미믹 연속 압사!', '#ffe066');
      }
    } else if (this.archetype === 'gargoyle') {
      if (pat === 0) {
        this.state = 'stone_guard';
        this.stateTimer = 1150;
        soundEngine.playGuard(true);
        this.callbacks.onFloatingText?.(this.x, this.groundY - 118, '석화 방어 태세!', '#c8d6e5');
      } else if (pat === 1) {
        this.state = 'sky_dive_rise';
        this.stateTimer = 680;
        soundEngine.playJump();
      } else {
        this.state = 'blood_cross';
        this.stateTimer = 680;
      }
    } else if (this.archetype === 'cerberus') {
      if (pat === 0) {
        this.state = 'tri_breath';
        this.stateTimer = 860;
        this.callbacks.onFloatingText?.(this.x, this.groundY - 115, '삼두 화염 브레스!', '#ff8c2e');
      } else if (pat === 1) {
        this.state = 'hound_pounce';
        this.stateTimer = 1500;
      } else {
        this.state = 'magma_eruption';
        this.stateTimer = 660;
        this.callbacks.onFloatingText?.(this.x, this.groundY - 115, '용암 지면 폭발!', '#ffae42');
      }
    } else if (this.archetype === 'griffin') {
      if (pat === 0) {
        this.state = 'gale_flap';
        this.stateTimer = 760;
        this.callbacks.onFloatingText?.(this.x, this.groundY - 118, '폭풍 날개 돌풍!', '#9cf4ff');
      } else if (pat === 1) {
        this.chargeDir = this.x > (minX + maxX) * 0.5 ? -1 : 1;
        this.targetY = Phaser.Math.Clamp(player.groundY, 355, 456);
        this.state = 'storm_swoop_rise';
        this.stateTimer = 720;
        soundEngine.playJump();
      } else {
        this.state = 'thunder_call';
        this.stateTimer = 960;
        this.callbacks.onFloatingText?.(this.x, this.groundY - 118, '천둥 낙뢰 호출!', '#8ce8ff');
      }
    } else {
      // Chimera (Stage 5)
      if (pat === 0) {
        this.state = 'lion_roar_windup';
        this.stateTimer = 560;
        soundEngine.playTrapTelegraph();
      } else if (pat === 1) {
        this.state = 'serpent_venom';
        this.stateTimer = 560;
      } else {
        this.state = 'abyss_blink_fade';
        this.stateTimer = 460;
        this.targetX = Phaser.Math.Clamp(player.x - player.facing * 130, minX + 70, maxX - 70);
        this.targetY = Phaser.Math.Clamp(player.groundY, 354, 458);
        soundEngine.playTeleport();
      }
    }
  }

  private renderMidBoss(): void {
    this.bodyGfx.clear();
    if (!this.alive || this.state === 'abyss_blink_fade') return;

    const cx = Math.round(this.x);
    const cy = Math.round(this.groundY - this.z - 46);
    const f = this.facing;
    const flash = this.flashMs > 0;
    const stoneMode = this.state === 'stone_guard';
    const bodyCol = flash ? 0xffffff : stoneMode ? 0x7c8594 : this.profile.primaryColor;
    const accCol = stoneMode ? 0xc8d6e5 : this.phase === 2 ? 0xff426e : this.profile.accentColor;
    const bob = Math.sin(this.animTime * 5.2) * 3;
    this.bodyGfx.setDepth(this.groundY + 14);

    if (this.phase === 2) {
      this.bodyGfx.lineStyle(2.5, accCol, 0.7);
      this.bodyGfx.strokeEllipse(cx, this.groundY, 122, 42);
    }

    const arch = this.profile.archetype;
    if (arch === 'mimic') {
      const chomp = this.state === 'tongue_lash' || this.state === 'coin_spit' ? 24 : Math.abs(Math.sin(this.animTime * 8.5)) * 16;
      this.bodyGfx.fillStyle(bodyCol, 0.98);
      this.bodyGfx.fillRoundedRect(cx - 46, cy - 2, 92, 46, 6);
      this.bodyGfx.lineStyle(3, 0xe8b954, 0.96);
      this.bodyGfx.strokeRoundedRect(cx - 46, cy - 2, 92, 46, 6);
      this.bodyGfx.fillStyle(0x1a040e, 0.98);
      this.bodyGfx.fillRect(cx - 40, cy - 18 - chomp * 0.5, 80, 22 + chomp * 0.5);
      // Whipping crimson tongue (extends up to 240px during tongue_lash!)
      const tongueLen = this.tongueExtend > 10 ? this.tongueExtend : 48 + Math.sin(this.animTime * 11) * 12;
      this.bodyGfx.lineStyle(9, 0xe62e6e, 0.96);
      this.bodyGfx.lineBetween(cx, cy - 2, cx + f * tongueLen, cy - 4 + Math.cos(this.animTime * 12) * 6);
      this.bodyGfx.fillStyle(0xff6b9d, 0.98);
      this.bodyGfx.fillCircle(cx + f * tongueLen, cy - 4, 8);
      this.bodyGfx.fillStyle(bodyCol, 0.98);
      this.bodyGfx.fillRoundedRect(cx - 48, cy - 42 - chomp, 96, 26, 8);
      this.bodyGfx.lineStyle(3, 0xe8b954, 0.96);
      this.bodyGfx.strokeRoundedRect(cx - 48, cy - 42 - chomp, 96, 26, 8);
      this.bodyGfx.fillStyle(0xffffff, 0.96);
      for (let t = -32; t <= 32; t += 16) {
        this.bodyGfx.fillTriangle(cx + t - 5, cy - 16 - chomp, cx + t + 5, cy - 16 - chomp, cx + t, cy - 4 - chomp);
        this.bodyGfx.fillTriangle(cx + t - 5, cy, cx + t + 5, cy, cx + t, cy - 12);
      }
      for (const ox of [-18, 0, 18]) {
        this.bodyGfx.fillStyle(accCol, 0.98);
        this.bodyGfx.fillCircle(cx + ox, cy - 29 - chomp, 5.5);
      }
    } else if (arch === 'minotaur') {
      const spin = this.state === 'axe_whirlwind' ? this.animTime * 18 : 0;
      this.bodyGfx.fillStyle(bodyCol, 0.98);
      this.bodyGfx.fillRoundedRect(cx - 34, cy - 36 + bob, 68, 72, 12);
      this.bodyGfx.lineStyle(3, 0x3a1810, 0.96);
      this.bodyGfx.strokeRoundedRect(cx - 34, cy - 36 + bob, 68, 72, 12);
      this.bodyGfx.fillStyle(flash ? 0xffffff : 0x5c2618, 0.98);
      this.bodyGfx.fillEllipse(cx + f * 6, cy - 46 + bob, 44, 34);
      this.bodyGfx.fillStyle(0xf0e4cf, 0.98);
      this.bodyGfx.fillTriangle(cx - 14, cy - 52 + bob, cx - 44, cy - 78 + bob, cx - 4, cy - 60 + bob);
      this.bodyGfx.fillTriangle(cx + 22, cy - 52 + bob, cx + 52, cy - 78 + bob, cx + 12, cy - 60 + bob);
      this.bodyGfx.fillStyle(accCol, 0.98);
      this.bodyGfx.fillCircle(cx + f * 14, cy - 48 + bob, 4.5);
      this.bodyGfx.lineStyle(2.5, 0xffd066, 0.96);
      this.bodyGfx.strokeCircle(cx + f * 20, cy - 38 + bob, 6);
      if (this.state === 'axe_whirlwind') {
        const ax = cx + Math.cos(spin) * 76;
        const ay = cy + Math.sin(spin) * 28;
        this.bodyGfx.lineStyle(5, 0xffe066, 0.96);
        this.bodyGfx.lineBetween(cx, cy, ax, ay);
        this.bodyGfx.fillStyle(0xd8e6f5, 0.96);
        this.bodyGfx.fillCircle(ax, ay, 14);
      } else {
        this.bodyGfx.lineStyle(5, 0x4f3a2e, 0.96);
        this.bodyGfx.lineBetween(cx + f * 26, cy + 28, cx + f * 48, cy - 54 + bob);
        this.bodyGfx.fillStyle(0xb8c4d4, 0.96);
        this.bodyGfx.fillTriangle(cx + f * 44, cy - 44 + bob, cx + f * 68, cy - 64 + bob, cx + f * 66, cy - 22 + bob);
      }
    } else if (arch === 'cerberus') {
      this.bodyGfx.fillStyle(bodyCol, 0.98);
      this.bodyGfx.fillEllipse(cx - f * 8, cy + 4 + bob, 94, 48);
      this.bodyGfx.lineStyle(3, accCol, 0.9);
      this.bodyGfx.strokeEllipse(cx - f * 8, cy + 4 + bob, 94, 48);
      const stride = Math.sin(this.animTime * 11) * 10;
      this.bodyGfx.lineStyle(9, 0x260c0a, 0.96);
      this.bodyGfx.lineBetween(cx - 28, cy + 16, cx - 34 + stride, cy + 46);
      this.bodyGfx.lineBetween(cx + 22, cy + 16, cx + 28 - stride, cy + 46);
      const heads = [
        [f * 36, -24],
        [f * 48, -4],
        [f * 34, 14],
      ];
      for (const [hx, hy] of heads) {
        this.bodyGfx.fillStyle(flash ? 0xffffff : 0x5c1f16, 0.98);
        this.bodyGfx.fillEllipse(cx + hx, cy + hy + bob, 32, 22);
        this.bodyGfx.fillStyle(accCol, 0.98);
        this.bodyGfx.fillCircle(cx + hx + f * 6, cy + hy - 3 + bob, 4);
      }
      this.bodyGfx.lineStyle(6, accCol, 0.92);
      this.bodyGfx.lineBetween(cx - f * 48, cy, cx - f * 78, cy - 24 + Math.sin(this.animTime * 10) * 10);
    } else if (arch === 'gargoyle' || arch === 'griffin') {
      const flap = stoneMode ? -16 : Math.sin(this.animTime * 9) * 26;
      for (const side of [-1, 1]) {
        this.bodyGfx.fillStyle(stoneMode ? 0x6c7585 : arch === 'griffin' ? 0x32568a : 0x3b2c40, 0.92);
        this.bodyGfx.fillTriangle(cx, cy - 8, cx + side * 88, cy - 52 - flap, cx + side * 52, cy + 12);
        this.bodyGfx.lineStyle(2.5, accCol, 0.9);
        this.bodyGfx.lineBetween(cx, cy - 8, cx + side * 88, cy - 52 - flap);
      }
      this.bodyGfx.fillStyle(bodyCol, 0.98);
      this.bodyGfx.fillEllipse(cx, cy + bob, 66, 52);
      this.bodyGfx.lineStyle(3, accCol, 0.9);
      this.bodyGfx.strokeEllipse(cx, cy + bob, 66, 52);
      this.bodyGfx.fillStyle(flash ? 0xffffff : stoneMode ? 0x8a94a6 : arch === 'griffin' ? 0xdbe8f5 : 0x625268, 0.98);
      this.bodyGfx.fillCircle(cx + f * 24, cy - 26 + bob, 18);
      if (arch === 'griffin') {
        this.bodyGfx.fillStyle(0xffd066, 0.98);
        this.bodyGfx.fillTriangle(cx + f * 36, cy - 28 + bob, cx + f * 58, cy - 20 + bob, cx + f * 36, cy - 14 + bob);
      } else {
        this.bodyGfx.fillStyle(0x281e2c, 0.98);
        this.bodyGfx.fillTriangle(cx + f * 18, cy - 38 + bob, cx + f * 4, cy - 64 + bob, cx + f * 28, cy - 42 + bob);
      }
      this.bodyGfx.fillStyle(accCol, 0.98);
      this.bodyGfx.fillCircle(cx + f * 30, cy - 28 + bob, 4.5);
    } else {
      const flap = Math.sin(this.animTime * 8) * 20;
      this.bodyGfx.fillStyle(0x521242, 0.9);
      this.bodyGfx.fillTriangle(cx, cy - 12, cx - f * 82, cy - 56 - flap, cx - f * 32, cy + 8);
      this.bodyGfx.fillStyle(bodyCol, 0.98);
      this.bodyGfx.fillEllipse(cx, cy + 4 + bob, 92, 50);
      this.bodyGfx.lineStyle(3, accCol, 0.92);
      this.bodyGfx.strokeEllipse(cx, cy + 4 + bob, 92, 50);
      this.bodyGfx.fillStyle(flash ? 0xffffff : 0x661a4a, 0.98);
      this.bodyGfx.fillCircle(cx + f * 42, cy - 12 + bob, 22);
      this.bodyGfx.fillCircle(cx + f * 20, cy - 32 + bob, 16);
      this.bodyGfx.fillStyle(accCol, 0.98);
      this.bodyGfx.fillCircle(cx + f * 50, cy - 15 + bob, 4.5);
      this.bodyGfx.fillCircle(cx + f * 26, cy - 34 + bob, 4);
      this.bodyGfx.lineStyle(7, 0x4dff6a, 0.96);
      this.bodyGfx.lineBetween(cx - f * 44, cy, cx - f * 88, cy - 28 + Math.sin(this.animTime * 9) * 14);
      this.bodyGfx.fillStyle(0x5cff68, 0.98);
      this.bodyGfx.fillCircle(cx - f * 88, cy - 28 + Math.sin(this.animTime * 9) * 14, 9);
    }
  }

  public override destroy(): void {
    this.telegraphGfx.destroy();
    this.bodyGfx.destroy();
    super.destroy();
  }
}
