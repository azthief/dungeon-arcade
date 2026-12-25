import type { BossPose } from '../graphics/boss/Pose';
import Phaser from 'phaser';
import { StageId } from '../types/game';
import { BossBase, BossCallbacks } from './BossBase';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';
import { chooseBossMove } from '../systems/BossTactics';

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

export const MID_BOSS_BY_STAGE: Record<StageId, MidBossProfile> = {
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
    bannerKo: '진홍의 가고일 처형자  ◆  석상에 금이 가면 물러나세요!',
    maxHp: 225,
    score: 1800,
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
  stage4b: {
    archetype: 'griffin',
    nameKo: '마안에 홀린 그리폰',
    nameEn: 'GRIFFIN OF THE EVIL EYE',
    bannerKo: 'MID-BOSS — 마안에 홀린 그리폰 강림!',
    maxHp: 425,
    score: 3800,
    undead: false,
    flying: true,
    primaryColor: 0x693a8e,
    accentColor: 0xc590ff,
    borderColor: 0x77ffe4,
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

export function midBossEntrance(stageId: StageId) {
  return stageId === 'stage4b' ? 'enthralled_griffin' : MID_BOSS_BY_STAGE[stageId].archetype;
}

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
  | 'swallow'
  | 'coin_spit'
  | 'chest_hop'
  // Gargoyle (Stage 2B)
  | 'stone_guard'
  | 'stone_break'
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
  private lastMove?: string;
  private readonly chargeHits = new Set<Player>();
  private hitTriggered = false;
  private subStep = 0;
  private subTimerMs = 0;
  private chargeDir: 1 | -1 = -1;
  private targetX = 520;
  private targetY = 400;
  private animTime = 0;
  private flashMs = 0;
  private tongueExtend = 0;
  private swallowed?: Player;

  private mark?: BossPose['mark'];
  private callbacks: BossCallbacks;

  constructor(scene: Phaser.Scene, stageId: StageId, x: number, groundY: number, callbacks: BossCallbacks,
    public readonly azure = false) {
    const prof = MID_BOSS_BY_STAGE[stageId] ?? MID_BOSS_BY_STAGE.stage1;
    super(scene, 'enemy_malakor', x, groundY, prof.maxHp, 1.85);
    this.profile = prof;
    this.archetype = prof.archetype;
    this.elementalResistances =
      prof.archetype === 'cerberus' || prof.archetype === 'chimera'
        ? ['fire']
        : prof.archetype === 'griffin' || (prof.archetype === 'gargoyle' && azure)
          ? ['lightning']
          : prof.archetype === 'gargoyle'
            ? ['dark']
            : [];
    this.displayNameKo = azure ? '창공의 가고일 감시자' : prof.nameKo;
    this.displayNameEn = azure ? 'AZURE GARGOYLE SENTINEL' : prof.nameEn;
    this.introBannerKo = prof.bannerKo;
    this.phase2BannerKo = `${this.displayNameKo} — 광폭화!`;
    this.hudBarColorPhase1 = azure ? 0x3ebae7 : prof.primaryColor === 0x5c3626 ? 0x38b8d9 : prof.accentColor;
    this.hudBarColorPhase2 = azure ? 0x897bff : 0xff2b4e;
    this.hudBorderColor = prof.borderColor;
    this.scoreValue = prof.score;
    this.isUndead = prof.undead;
    this.facing = -1;
    this.callbacks = callbacks;

    this.sprite.setVisible(false);
    if (this.archetype === 'gargoyle') {
      if (azure) {
        // The background flight ends here. Resolve the impact through the
        // usual dive hitbox, then let the player punish its recovery.
        this.state = 'sky_dive';
        this.stateTimer = 120;
        this.lastMove = 'dive';
        this.targetX = x;
        this.targetY = groundY;
      } else {
        this.enterStoneGuard(2850);
        this.lastMove = 'stone';
      }
    }
    // The second guardian makes its own wing and impact sounds.
    if (!azure) soundEngine.playBossEntrance(midBossEntrance(stageId));
  }

  public getCurrentPatternName(): string {
    return this.state;
  }

  public override getHitTargets() {
    return [{ x: this.x, groundY: this.groundY, rx: 62, ry: 40 }];
  }

  public isInvulnerable(): boolean {
    return this.phase2Pending || !this.alive || this.state === 'intro' || this.state === 'abyss_blink_fade' || this.state === 'sky_dive_rise' || this.state === 'storm_swoop_rise';
  }

  public override applyStun(durationMs: number): boolean {
    if (this.isStoneGuarding() || this.state === 'stone_break' || this.state === 'swallow') return false;
    return super.applyStun(durationMs);
  }

  public override isStoneGuarding(): boolean {
    return this.state === 'stone_guard';
  }

  private enterStoneGuard(ms: number): void {
    this.state = 'stone_guard';
    this.stateTimer = ms;
    this.magicImmune = true;
    this.clearBurn();
  }

  public override applyBurn(damagePerTick?: number, ticks?: number): void {
    if (!this.isStoneGuarding()) super.applyBurn(damagePerTick, ticks);
  }

  private releaseVictim(): void {
    this.swallowed?.releaseCapture(this);
    this.swallowed = undefined;
  }

  public override destroy(): void {
    this.releaseVictim();
    super.destroy();
  }

  public takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number): boolean {
    if (this.isInvulnerable()) return false;
    const prevHp = this.hp;
    const dmg = this.isStoneGuarding() ? Math.min(1, amount) : amount;
    if (this.isStoneGuarding()) {
      soundEngine.playGuard(false);
    }
    this.hp = Math.max(0, this.hp - dmg);
    if (this.swallowed?.isCapturedBy(this) && this.hp < prevHp) {
      // Share actual damage only, never the overkill on a finishing blow.
      this.swallowed.takeSharedDamage(this, Math.max(1, Math.round((prevHp - this.hp) * 0.25)));
    }
    this.recordDamageTrailHit(prevHp);
    this.flashMs = 95;
    this.triggerHitFlash(80);

    if (this.state === 'stalk' || this.state === 'recover') {
      this.vx = dirX * knockbackX * 0.28;
      if (launchZ > 180) this.hurtTimer = 95;
    }

    if (this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
      this.beginPhase2(this.callbacks, () => {
        this.phase = 2;
        soundEngine.playBossRoar();
        this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '광폭화!', '#ff6e80');
        this.callbacks.onPhase2Awaken(this);
      });
    }

    if (this.hp <= 0) {
      this.releaseVictim();
      this.alive = false;
      this.mark = undefined;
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
    this.mark = undefined;

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dtMs);
      this.vx *= Math.pow(0.06, dtSec);
      this.vy = 0;
      this.tongueExtend = 0;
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
        const pref = this.archetype === 'mimic' ? 185 : this.archetype === 'minotaur' ? 115
          : this.archetype === 'gargoyle' ? (this.azure ? 198 : 108) : 155;
        this.vx = Math.abs(dx) > pref ? Math.sign(dx) * this.profile.speedX * mult : 0;
        const laneOffset = this.archetype === 'gargoyle' ? (this.azure ? 30 : -30) : 0;
        this.vy = Math.abs(dy + laneOffset) > 14 ? Math.sign(dy + laneOffset) * this.profile.speedX * 0.72 * mult : 0;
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
        if (this.stateTimer <= 0) {
          this.state = 'bull_charge';
          this.stateTimer = 1100;
          this.chargeHits.clear();
          soundEngine.playBossRoar();
          soundEngine.playDash();
        }
        break;
      }
      case 'bull_charge': {
        this.vx = this.chargeDir * (this.phase === 2 ? 600 : 490);
        this.vy = 0;
        const seconds = (dtMs + Math.min(0, this.stateTimer)) / 1000;
        const wall = this.chargeDir > 0 ? maxX - 52 : minX + 52;
        const travel = Math.max(0, Math.min((wall - this.x) * this.chargeDir, Math.abs(this.vx) * seconds));
        const endX = this.x + this.chargeDir * travel;
        // Sweep the full distance before physics advances the body. A hero
        // already contacted cannot be hit again during this pass.
        for (const hero of this.callbacks.getAliveHeroes?.() ?? [player]) {
          if (!hero.alive || this.chargeHits.has(hero) || hero.z >= 52 || Math.abs(hero.groundY - this.groundY) > 38) continue;
          if (hero.x < Math.min(this.x, endX) - 72 || hero.x > Math.max(this.x, endX) + 72) continue;
          this.chargeHits.add(hero);
          this.callbacks.onBossTargetHit?.(hero, this.phase === 2 ? 23 : 18, 310, 220, this.x);
        }
        const hitWall = (wall - endX) * this.chargeDir <= 0;
        if (hitWall || this.stateTimer <= 0) {
          this.x = endX;
          this.vx = 0;
          if (hitWall) {
            // Crashing into the wall shakes loose 2 ceiling rocks & briefly dazes Minotaur!
            soundEngine.playBossSlam();
            this.callbacks.onCameraShake(300, 0.013);
            this.callbacks.onBossImpactVfx?.({
              t: 'boss_fx', kind: 'earth_slam', x: this.x + this.chargeDir * 24, y: this.groundY,
              color: 0xd4a46a, accent: 0xffe8a8, scale: 1.08,
            });
            this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '벽 충돌! 잠깐 기절!', '#ffe875');
            this.callbacks.onSpawnTelegraphStrike(player.x, player.groundY, 16, 'falling_rock', 820, 48, 26);
            this.callbacks.onSpawnTelegraphStrike(Phaser.Math.Clamp(player.x + 120, minX + 60, maxX - 60), 400, 16, 'falling_rock', 960, 48, 26);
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
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'earth_slam', x: this.x + this.facing * 48, y: this.groundY,
            color: 0xff9a36, accent: 0xffe494, scale: 1.05,
          });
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
          const heroes = this.callbacks.getAliveHeroes?.() ?? [player];
          const candidates = heroes.filter(hero => {
            const relX = (hero.x - this.x) * this.facing;
            return hero.alive && relX >= 0 && relX <= this.tongueExtend + 28 &&
              Math.abs(hero.groundY - this.groundY) <= 32 && hero.z < 52;
          });
          // Only the first body caught by the extending tongue is swallowed.
          candidates.sort((a, b) => (a.x - b.x) * this.facing);
          const victim = candidates.find(hero => hero.tryCapture(this, 'mimic'));
          if (victim) {
            this.swallowed = victim;
            this.state = 'swallow';
            this.vx = this.vy = this.vz = this.tongueExtend = 0;
            soundEngine.playBossSlam();
            this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '삼키기! 피해 25% 공유', '#ff8fb0');
            break;
          }
        }
        if (this.stateTimer <= 0) {
          this.tongueExtend = 0;
          this.enterRecover(560);
        }
        break;
      }
      case 'swallow': {
        // Player owns the capture clock so its final tick runs before release.
        this.vx = this.vy = this.vz = 0;
        if (!this.swallowed?.isCapturedBy(this)) {
          this.releaseVictim();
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
            this.callbacks.onSpawnProjectile('cursed_coin', this.x + this.facing * 36, this.groundY, 34, this.facing * 290, vy, 14, 1950);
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
            this.callbacks.onBossImpactVfx?.({
              t: 'boss_fx', kind: 'earth_slam', x: this.x, y: this.groundY,
              color: 0xffc852, accent: 0xfff0a8, scale: 0.85,
            });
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
        this.vx = this.vy = 0;
        this.z = Math.max(0, this.z - 220 * dtSec);
        if (this.stateTimer <= 0) {
          // The statue cracks before its attack. Armor is already gone during this opening.
          this.state = 'stone_break';
          this.magicImmune = false;
          this.stateTimer = 620;
          this.facing = dx >= 0 ? 1 : -1;
          soundEngine.playTrapTelegraph();
          this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '균열!', this.azure ? '#8feeff' : '#ff8aa0');
        }
        break;
      }
      case 'stone_break': {
        if (this.stateTimer <= 0) {
          soundEngine.playBossSlam();
          this.callbacks.onCameraShake(170, 0.008);
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'stone_shatter', x: this.x, y: this.groundY,
            color: this.azure ? 0x3cceff : 0xff3b68, accent: 0xfff0b8, scale: 1.0,
          });
          this.callbacks.onBossMeleeHit(16, 240, 180);
          // Counterattack as the stone shell opens.
          this.chooseNextUniquePattern(player, minX, maxX);
        }
        break;
      }
      case 'sky_dive_rise': {
        this.z = Math.min(185, this.z + 390 * dtSec);
        this.vx = 0;
        this.vy = 0;
        this.targetX = Phaser.Math.Clamp(player.x, minX + 70, maxX - 70);
        this.targetY = Phaser.Math.Clamp(player.groundY, 350, 462);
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
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'stone_shatter', x: this.x, y: this.groundY,
            color: this.azure ? 0x3cceff : 0xff3b68, accent: 0xfff0b8, scale: 1.06,
          });
          this.callbacks.onBossMeleeHit(19, 260, 200);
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
          const headHeights = [62, 42, 30];
          const vy = lanes[this.subStep];
          const hz = headHeights[this.subStep];
          this.subStep++;
          this.subTimerMs = 240;
          soundEngine.playMagic();
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'flame_jet', x: this.x + this.facing * 52, y: this.groundY,
            z: hz, facing: this.facing, color: 0xff5a18, accent: 0xffe678, scale: 1.0,
          });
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
          soundEngine.playMagic();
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
        if (this.stateTimer <= 0) {
          this.state = 'storm_swoop';
          this.stateTimer = 980;
          this.hitTriggered = false;
          this.z = 22;
          soundEngine.playWing();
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
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'roar_wave', x: this.x, y: this.groundY,
            color: 0xff4785, accent: 0xffd888, scale: 1.08,
          });
          if (player.alive && Math.abs(player.x - this.x) <= 118 && Math.abs(player.groundY - this.groundY) <= 52 && player.z < 52) {
            this.callbacks.onBossMeleeHit(23, 300, 215, true);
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
          this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '뱀꼬리 맹독 분사!', '#6eff78');
        }
        if (this.stateTimer <= 0) this.enterRecover(580);
        break;
      }
      case 'abyss_blink_fade': {
        this.vx = 0;
        this.vy = 0;
        this.mark = {
          shape: 'warp', x: this.targetX, y: this.targetY,
          progress: Phaser.Math.Clamp(1 - this.stateTimer / 460, 0, 1),
        };
        if (this.stateTimer <= 0) {
          this.x = this.targetX;
          this.groundY = this.targetY;
          this.facing = player.x >= this.x ? 1 : -1;
          soundEngine.playTeleport();
          this.callbacks.onBossImpactVfx?.({
            t: 'boss_fx', kind: 'teleport_burst', x: this.x, y: this.groundY,
            color: 0xac43ff, accent: 0xff4785, scale: 1.0,
          });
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
      this.state !== 'stone_guard' && this.state !== 'stone_break';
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
    const dx = Math.abs(player.x - this.x);
    const dy = Math.abs(player.groundY - this.groundY);
    const close = dx <= 140 && dy <= 50;

    if (this.archetype === 'minotaur') {
      const room = this.facing > 0 ? maxX - this.x : this.x - minX;
      this.lastMove = chooseBossMove({
        charge: room < 100 ? 0 : dy <= 38 && dx > 95 ? 6 : 2,
        whirlwind: close ? 6 : dx < 280 ? 2 : 0,
        cleave: dy <= 42 ? 4 : 2,
      }, this.lastMove);
      if (this.lastMove === 'charge') {
        this.chargeDir = this.facing;
        this.state = 'bull_charge_windup';
        this.stateTimer = 600;
        soundEngine.playTrapTelegraph();
        this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '황소 광란 돌진!', '#ffb84d');
      } else if (this.lastMove === 'whirlwind') {
        this.state = 'axe_whirlwind';
        this.stateTimer = 1280;
        this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '대도끼 휠윈드!', '#ffe066');
      } else {
        this.state = 'earth_cleave_windup';
        this.stateTimer = 540;
        soundEngine.playTrapTelegraph();
      }
    } else if (this.archetype === 'mimic') {
      this.lastMove = chooseBossMove({
        tongue: dx <= 268 && dy <= 32 && player.z <= 40 ? 6 : 0,
        coins: dx > 240 ? 5 : 2,
        hop: !close && dy > 32 ? 5 : 2,
      }, this.lastMove);
      if (this.lastMove === 'tongue') {
        this.state = 'tongue_windup';
        this.stateTimer = 540;
        this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '혀 잡기 · 방어 불가!', '#ff9872');
        soundEngine.playTrapTelegraph();
      } else if (this.lastMove === 'coins') {
        this.state = 'coin_spit';
        this.stateTimer = 520;
        this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '저주 보물 난사!', '#7ef4ff');
      } else {
        this.state = 'chest_hop';
        this.stateTimer = 1800;
        this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '미믹 연속 압사!', '#ffe066');
      }
    } else if (this.archetype === 'gargoyle') {
      this.lastMove = chooseBossMove({
        stone: this.state === 'stone_break' ? 0 : close ? 3 : 1,
        dive: dx > 210 || !this.azure ? 5 : 2,
        cross: this.azure || close ? 5 : 2,
      }, this.lastMove);
      if (this.lastMove === 'stone') {
        this.enterStoneGuard(3000);
        soundEngine.playGuard(true);
        this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '석화 방어 태세!', '#c8d6e5');
      } else if (this.lastMove === 'dive') {
        this.state = 'sky_dive_rise';
        this.stateTimer = 680;
        soundEngine.playWing();
      } else {
        this.state = 'blood_cross';
        this.subTimerMs = 310;
        this.stateTimer = 860;
      }
    } else if (this.archetype === 'cerberus') {
      this.lastMove = chooseBossMove({
        fire: dy < 32 ? 5 : 2,
        pounce: dx > 170 ? 5 : 2,
        eruption: close || dy > 52 ? 5 : 2,
      }, this.lastMove);
      if (this.lastMove === 'fire') {
        this.state = 'tri_breath';
        this.stateTimer = 860;
        this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '삼두 화염 브레스!', '#ff8c2e');
      } else if (this.lastMove === 'pounce') {
        this.state = 'hound_pounce';
        this.stateTimer = 1500;
      } else {
        this.state = 'magma_eruption';
        this.stateTimer = 660;
        this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '용암 지면 폭발!', '#ffae42');
      }
    } else if (this.archetype === 'griffin') {
      this.lastMove = chooseBossMove({
        gust: close ? 6 : 2,
        swoop: dx >= 230 ? 5 : 3,
        thunder: dy > 32 || player.guarding ? 6 : 2,
      }, this.lastMove);
      if (this.lastMove === 'gust') {
        this.state = 'gale_flap';
        this.stateTimer = 760;
        this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '폭풍 날개 돌풍!', '#9cf4ff');
      } else if (this.lastMove === 'swoop') {
        this.chargeDir = this.x > (minX + maxX) * 0.5 ? -1 : 1;
        this.targetY = Phaser.Math.Clamp(player.groundY, 355, 456);
        this.state = 'storm_swoop_rise';
        this.stateTimer = 720;
        soundEngine.playWing();
      } else {
        this.state = 'thunder_call';
        this.stateTimer = 960;
        this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '천둥 낙뢰 호출!', '#8ce8ff');
      }
    } else {
      // Chimera (Stage 5)
      this.lastMove = chooseBossMove({
        roar: close ? 6 : 1,
        venom: dy < 32 && !close ? 5 : 2,
        blink: dx >= 230 || player.guarding ? 6 : 2,
      }, this.lastMove);
      if (this.lastMove === 'roar') {
        this.state = 'lion_roar_windup';
        this.stateTimer = 560;
        soundEngine.playTrapTelegraph();
      } else if (this.lastMove === 'venom') {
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

  public override getArtPose(): BossPose {
    return {
      mark: this.mark,
      kind: this.archetype, t: this.animTime, state: this.state, phase: this.phase,
      flash: this.flashMs > 0, tongue: this.tongueExtend, azure: this.azure || undefined,
      enthralled: this.profile === MID_BOSS_BY_STAGE.stage4b || undefined,
      moving: Math.abs(this.vx) + Math.abs(this.vy) > 5,
    };
  }
}
