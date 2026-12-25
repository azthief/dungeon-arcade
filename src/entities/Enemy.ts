import {
  CULTIST_ORB, GIANT_SLAM, HOUND_ORB, MAGMA_WEB, SERPENT_BREATH, SERPENT_LEAP, SWORD_DASH,
  inSerpentBreath, inStrikeRange, planApproach, serpentLeapHeight, type AttackVariant, type SquadMember,
} from '../systems/EnemyTactics';
import { EnemyMagic, spellFrame, type EnemySpellPose } from '../graphics/fx/EnemyMagic';
import { drawStrikeCue } from '../graphics/StrikeCue';
import Phaser from 'phaser';
import { stageEnemy, nextStageAttack, type StageEnemy } from '../systems/StageEnemies';
import { RegularEnemyType, RingItemId, StageId } from '../types/game';
import { Fighter } from './Fighter';
import { Player } from './Player';
import { soundEngine } from '../audio/SoundEngine';
import { getEnemyResistances, type AttackElement } from '../systems/ElementalResistance';

export type EnemySlashStyle = 'blade' | 'claw' | 'heavy' | 'bite';

export interface EnemyCallbacks {
  getAliveHeroes?: () => Player[];
  // Test all party members at contact time. Swept attacks continue until one intersects.
  onEnemyMeleeHit: (enemy: Enemy, damage: number, knockbackX: number, launchZ: number, magic?: boolean) => boolean;
  onEnemyFireOrb: (x: number, groundY: number, facing: 1 | -1, damage: number, vy?: number, kind?: 'cultist_orb' | 'magma_orb' | 'cultist_soul', height?: number) => void;
  onEnemyFireMagmaWeb?: (x: number, groundY: number, facing: 1 | -1, damage: number, spread: number, range: number) => void;
  onSerpentBreathHit?: (enemy: Enemy, hero: Player, damage: number) => void;
  onEnemyCastCurse?: (x: number, groundY: number, damage: number) => void;
  onEnemyShockwave?: (x: number, groundY: number, facing: 1 | -1, damage: number) => void;
  onEnemyAttackSlash?: (enemy: Enemy, style: EnemySlashStyle, color: number) => void;
  onThiefSteal?: (thief: Enemy, targetPlayer: Player) => void;
  onThiefEscaped?: (thief: Enemy) => void;
  onWallBounce?: (enemy: Enemy, wallDir: 1 | -1) => void;
  onStoneWard?: (statue: Enemy) => void;
}

export class Enemy extends Fighter {
  public readonly enemyType: RegularEnemyType;
  public readonly displayName: string;
  public readonly elementalResistances: readonly AttackElement[];
  public scoreValue: number;

  private speed: number;
  private attackDamage: number;
  private role?: StageEnemy;
  private roleStep = 0;
  private balconyCaptain = false;
  private preferredRangeX: number;
  private attackCooldown = 0;
  private state: 'chase' | 'windup' | 'attack' | 'recover' | 'guard' | 'special_move' | 'feeding' = 'chase';
  private biteCooldown = 0;
  private stateTimer = 0;
  private attackFired = false;
  private breathHits?: Set<Player>;
  private secondHitFired = false;
  private attackVariant: AttackVariant = 'melee';
  private attackStartX = 0;
  private attackStartY = 0;
  private target?: Player;
  private committedMs = 0;
  private waitingMs = 0;
  private specialKind: 'none' | 'wraith_phase' | 'cultist_blink' | 'hound_backhop' | 'ghoul_sidestep'
    | 'serpent_coil' | 'serpent_leap' = 'none';
  private specialCooldown = 2600;
  private flankSide: 1 | -1 = 1;
  private specialTargetX = 0;
  private specialTargetY = 400;
  public thiefState: 'hunt' | 'flee' = 'hunt';
  public stolenGold = 0;
  public stolenItemId: RingItemId | null = null;
  public thiefFleeTimerMs = 6800;
  public thiefFleeDir: 1 | -1 = 1;
  public hasWallBounced = false;
  public otgHitsTaken = 0;
  private readonly magic: EnemyMagic;
  private telegraphGfx: Phaser.GameObjects.Graphics;
  private aiTime = 0;
  private stoneWardNoticeAt = 0;
  private zigzagPhase: number;
  private diveTargetY = 0;
  private hpBarBg: Phaser.GameObjects.Rectangle;
  private hpBarTrail: Phaser.GameObjects.Rectangle;
  private hpBarFill: Phaser.GameObjects.Rectangle;
  private stunGfx: Phaser.GameObjects.Graphics;
  private stunOrbitTime = 0;
  private callbacks: EnemyCallbacks;

  constructor(
    scene: Phaser.Scene,
    enemyType: RegularEnemyType,
    x: number,
    groundY: number,
    callbacks: EnemyCallbacks
  ) {
    const cfg: Record<
      RegularEnemyType,
      { name: string; hp: number; spd: number; dmg: number; range: number; score: number; undead: boolean }
    > = {
      giant_skeleton: { name: '거대 해골', hp: 145, spd: 77, dmg: 19, range: 98, score: 650, undead: true },
      skeleton: { name: '해골 병사', hp: 58, spd: 102, dmg: 12, range: 64, score: 250, undead: true },
      cultist: { name: '적월 광신도', hp: 44, spd: 94, dmg: 13, range: 265, score: 320, undead: false },
      wraith: { name: '갑주 망령', hp: 82, spd: 132, dmg: 16, range: 74, score: 480, undead: true },
      ghoul: { name: '납골당 구울', hp: 52, spd: 158, dmg: 14, range: 66, score: 340, undead: true },
      crimson_knight: { name: '핏빛 기사', hp: 108, spd: 98, dmg: 18, range: 78, score: 540, undead: false },
      mirror_knight: { name: '거울 방패 기사', hp: 96, spd: 104, dmg: 16, range: 76, score: 580, undead: false },
      shadow_thief: { name: '그림자 도적', hp: 46, spd: 215, dmg: 8, range: 54, score: 750, undead: false },
      hellhound: { name: '지옥 사냥개', hp: 58, spd: 178, dmg: 15, range: 140, score: 380, undead: false },
      fire_serpent: { name: '화염뱀', hp: 68, spd: 126, dmg: 14, range: SERPENT_BREATH.length + 20, score: 460, undead: false },
      flaming_sword: { name: '불타는 플라잉 소드', hp: 56, spd: 162, dmg: 16, range: 260, score: 500, undead: false },
      blood_bat: { name: '거대 흡혈박쥐', hp: 48, spd: 156, dmg: 14, range: 155, score: 360, undead: false },
      magma_spider: { name: '용암 거미', hp: 72, spd: 142, dmg: 14, range: 230, score: 420, undead: false },
      weeping_statue: { name: '눈물의 석상 가디언', hp: 118, spd: 0, dmg: 19, range: 52, score: 620, undead: false },
      spore_mite: { name: '스포어 마이트', hp: 46, spd: 176, dmg: 9, range: 72, score: 380, undead: false },
      intellect_devourer: { name: '인텔렉트 바우어', hp: 67, spd: 114, dmg: 16, range: 280, score: 510, undead: false },
    };
    const stats = cfg[enemyType];

    const shadowScale =
      enemyType === 'giant_skeleton' ? 1.36 : enemyType === 'wraith'
        ? 0.95
        : enemyType === 'crimson_knight'
          ? 1.12
          : enemyType === 'hellhound'
            ? 1.15
            : enemyType === 'magma_spider'
              ? 1.18
              : enemyType === 'blood_bat'
                ? 0.85
                : 1.0;

    super(scene, `enemy_${enemyType}`, x, groundY, stats.hp, shadowScale);
    this.enemyType = enemyType;
    this.displayName = stats.name;
    this.elementalResistances = getEnemyResistances(enemyType);
    this.speed = stats.spd;
    this.attackDamage = stats.dmg;
    this.preferredRangeX = stats.range;
    this.scoreValue = stats.score;
    this.isUndead = stats.undead;
    this.callbacks = callbacks;
    this.specialCooldown = enemyType === 'giant_skeleton' || enemyType === 'fire_serpent' ? 0 : 2200 + Math.random() * 1800;
    this.zigzagPhase = Math.random() * Math.PI * 2;
    this.attackCooldown = 450 + Math.random() * 500;
    this.magic = new EnemyMagic(scene);
    this.telegraphGfx = scene.add.graphics().setDepth(308);
    this.motionTrailTint =
      enemyType === 'ghoul'
        ? 0x38d9a9
        : enemyType === 'hellhound' || enemyType === 'fire_serpent' || enemyType === 'flaming_sword'
          ? 0xff5a26
          : enemyType === 'blood_bat'
            ? 0xe82868
            : enemyType === 'magma_spider'
              ? 0xff9426
              : enemyType === 'wraith'
                ? 0x9c66ff
          : enemyType === 'crimson_knight' || enemyType === 'mirror_knight'
            ? 0xff3b52
            : enemyType === 'shadow_thief'
              ? 0xffd066
              : 0xff6e7a;

    if (enemyType === 'blood_bat' || enemyType === 'flaming_sword') {
      this.z = enemyType === 'blood_bat' ? 50 : 34;
      this.syncVisuals();
    }

    // Arcade white damage-trail tuning for regular enemies
    this.trailDelayMs = 320;
    this.deathTrailDelayMs = 160;
    this.trailDecayPerSec = 0.68;
    this.trailEaseFactor = 1.8;

    // Compact 2-tier floating enemy HP bar: dark bg -> white damage trail -> colored HP fill
    const barW = enemyType === 'crimson_knight' || enemyType === 'magma_spider' ? 54 : 48;
    const fillW = barW - 2;
    const fillColor =
      enemyType === 'ghoul'
        ? 0x38d9a9
        : enemyType === 'hellhound'
          ? 0xff542e
          : enemyType === 'blood_bat'
            ? 0xe02868
            : enemyType === 'magma_spider'
              ? 0xff9426
              : 0xd93448;
    this.hpBarBg = scene.add
      .rectangle(x, groundY - 84, barW, 6, 0x120810, 0.88)
      .setStrokeStyle(1, 0x3d1422, 0.85)
      .setDepth(3000);
    this.hpBarTrail = scene.add
      .rectangle(x - fillW / 2, groundY - 84, fillW, 4, 0xffffff, 0.98)
      .setOrigin(0, 0.5)
      .setDepth(3001);
    this.hpBarFill = scene.add
      .rectangle(x - fillW / 2, groundY - 84, fillW, 4, fillColor, 1)
      .setOrigin(0, 0.5)
      .setDepth(3002);
    this.stunGfx = scene.add.graphics().setDepth(3050);

    if (enemyType === 'wraith') {
      this.sprite.setAlpha(0.92);
    } else if (enemyType === 'crimson_knight' && !this.isExternalSprite) {
      this.applyScaleMultiplier(1.08);
    }
    this.playAnim(enemyType === 'weeping_statue' ? 'guard' : 'idle');
    this.syncHpBar();
  }

  public get concealed(): boolean {
    return this.enemyType === 'shadow_thief' && this.thiefState === 'hunt';
  }

  public isStoneCover(): boolean {
    return this.enemyType === 'weeping_statue' && this.alive && this.state === 'chase' &&
      this.hurtTimer <= 0 && this.knockdownTimer <= 0 && this.stunTimer <= 0;
  }

  private statueWatched(target: Player): boolean {
    const heroes = this.callbacks.getAliveHeroes?.() ?? [target];
    return heroes.some(hero => hero.alive && (this.x - hero.x) * hero.facing >= 0);
  }

  public awakenStatue(target: Player): void {
    if (!this.isStoneCover() || this.statueWatched(target)) return;
    this.target = target;
    this.facing = target.x >= this.x ? 1 : -1;
    this.diveTargetY = target.groundY;
    this.attackVariant = this.nextStageMove(Math.abs(target.x - this.x)) === 'heavy_slam' ? 'heavy_slam' : 'melee';
    this.state = 'windup';
    this.stateTimer = this.attackVariant === 'heavy_slam' ? 720 : 560;
    this.playAnim('magic');
    this.setMotionAction('windup', this.stateTimer);
    soundEngine.playTrapTelegraph();
  }

  public enterFormation(targetX: number, stage?: StageId): void {
    this.role = stageEnemy(stage, this.enemyType);
    if (this.role) {
      this.motionTrailTint = this.role.color;
      // Catacomb ghouls can sidestep into their first attack.
      if (this.enemyType === 'ghoul') this.specialCooldown = 950;
    }
    this.facing = this.x < targetX ? 1 : -1;
    this.attackCooldown = Math.max(650, this.attackCooldown);
    this.syncVisuals();
  }

  public get formationColor(): number | undefined {
    return this.role?.color;
  }

  // Promote only the mirror knight spawned in the balcony formation, after
  // difficulty scaling. Other routes still use the standard sentinel.
  public promoteCaptain(): void {
    if (this.enemyType !== 'mirror_knight' || this.balconyCaptain) return;
    this.balconyCaptain = true;
    this.maxHp *= 2;
    this.hp = this.trailHp = this.maxHp;
    this.specialCooldown = 0;
  }

  public get captainStance(): 'guard' | 'counter' | undefined {
    if (!this.balconyCaptain || !this.alive) return;
    if (this.state === 'guard') return 'guard';
    if (this.attackVariant === 'heavy_slam' && (this.state === 'windup' || this.state === 'attack')) return 'counter';
  }

  // Only direct melee can trigger the riposte. Keep his facing and the
  // original contact time locked even if both players hit the shield.
  public tryCaptainGuard(dirX: number, launchZ: number, stunMs = 0): boolean {
    if (!this.balconyCaptain || !this.alive || dirX === this.facing || launchZ > 120 || stunMs > 0) return false;
    if (this.state === 'windup' && this.attackVariant === 'heavy_slam') return true;
    if (this.state !== 'guard') return false;
    this.state = 'windup';
    this.attackVariant = 'heavy_slam';
    this.stateTimer = 360;
    this.setMotionAction('windup', this.stateTimer);
    soundEngine.playGuard(true);
    return true;
  }

  private nextStageMove(distance: number) {
    return this.role && nextStageAttack(this.role, this.roleStep++, distance);
  }

  public isPhased(): boolean {
    return this.state === 'special_move' && this.specialKind === 'wraith_phase' && this.stateTimer > 120;
  }

  public canHitHero(hero: Player): boolean {
    return this.alive && hero.alive && inStrikeRange(
      this.enemyType, this.attackVariant, this.secondHitFired, this.preferredRangeX,
      this, this.attackStartX, hero
    );
  }

  private squadMember(order: number): SquadMember {
    const busy = this.state !== 'chase' && !(this.state === 'recover' && this.stateTimer <= 170);
    const ranged = this.enemyType === 'cultist' || this.attackVariant === 'ranged' ||
      this.attackVariant === 'curse' || this.specialKind === 'hound_backhop';
    return {
      type: this.enemyType, x: this.x, groundY: this.groundY, target: this.target,
      pressure: busy ? (ranged ? 'ranged' : 'melee') : undefined,
      elapsedMs: this.committedMs, waitingMs: this.waitingMs, cooldown: this.attackCooldown, order,
    };
  }

  public isFlyingHigh(): boolean {
    return (this.enemyType === 'blood_bat' && this.z > 36) ||
      (this.specialKind === 'serpent_leap' && this.z > 68) ||
      (this.attackVariant === 'jump_slam' && this.state === 'attack' && this.z > 68);
  }

  public isFrontalGuarding(hitDirX: number): boolean {
    if ((this.enemyType !== 'crimson_knight' && this.enemyType !== 'mirror_knight' && this.enemyType !== 'skeleton') || this.state !== 'guard') return false;
    // hitDirX is player's attack direction; guarding blocks attacks coming from the front
    return hitDirX !== this.facing;
  }

  /**
   * Mirror Shield Sentinel ALWAYS reflects frontal bows/daggers unless stunned/knocked down!
   * Crimson Knight also reflects frontal projectiles while actively shield-guarding.
   */
  public canReflectProjectiles(projVx: number): boolean {
    if (!this.alive || this.stunTimer > 0 || this.knockdownTimer > 0) return false;
    const comingFromFront = Math.sign(projVx) !== 0 && Math.sign(projVx) !== this.facing;
    if (!comingFromFront) return false;
    if (this.enemyType === 'mirror_knight') return true;
    if (this.enemyType === 'crimson_knight' && this.state === 'guard') return true;
    return false;
  }

  private holdGhoulBite(player: Player): void {
    const biting = player.ghoulBiting;
    this.vx = this.vy = this.vz = 0;
    this.groundY = player.groundY;
    // Mouth offsets differ between the curled and open-jaw drawings.
    this.x = player.biteShoulderX - this.facing * (biting ? 21 : 25);
    this.z = player.z + Math.max(14, player.biteShoulderHeight - (biting ? 47 : 56));
    this.playAnim(this.isExternalSprite ? (biting ? 'gnaw' : 'cling') : 'attack1');
    this.syncVisuals();
    this.sprite.setDepth(this.groundY + 14);
    this.shadow.setVisible(false);
    this.syncHpBar();
  }

  private detachGhoul(): void {
    if (this.state !== 'feeding') return;
    this.target?.releaseCapture(this);
    this.shadow.setVisible(true);
  }

  private interruptBreath(): void {
    if (this.enemyType !== 'fire_serpent') return;
    this.specialKind = 'none';
    this.breathHits = undefined;
    this.magic.sync(this);
  }

  public applyStun(durationMs: number): void {
    if (!this.alive) return;
    this.interruptBreath();
    this.detachGhoul();
    this.stunTimer = Math.max(this.stunTimer, durationMs);
    this.state = 'chase';
    this.stateTimer = 0;
    this.playAnim('hurt', false);
  }

  // Test before applying the hit's knockback. Friction can leave a tiny
  // residual velocity even after the statue has visibly stopped.
  private stoneWard(amount: number): number {
    if (this.enemyType !== 'weeping_statue' || amount <= 0 || this.z > 0 || this.vz !== 0 ||
        Math.abs(this.vx) >= 1 || Math.abs(this.vy) >= 1) return amount;
    if (this.aiTime >= this.stoneWardNoticeAt) {
      this.stoneWardNoticeAt = this.aiTime + 1.2;
      this.callbacks.onStoneWard?.(this);
    }
    return Math.max(1, Math.round(amount / 5));
  }

  public takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number, stunMs = 0): boolean {
    if (!this.alive) return false;
    this.detachGhoul();
    const prevHp = this.hp;

    // Frontal shield guard (Crimson Knight & Skeleton) halves light hits; Crimson Knight counters fast!
    if (this.isFrontalGuarding(dirX) && launchZ <= 120 && stunMs <= 0) {
      const reduced = Math.max(2, Math.round(amount * (this.enemyType === 'crimson_knight' ? 0.4 : 0.55)));
      this.hp = Math.max(0, this.hp - reduced);
      this.recordDamageTrailHit(prevHp);
      this.triggerHitFlash(70);
      this.vx = dirX * knockbackX * 0.3;
      soundEngine.playGuard(false);
      // Crimson Knight immediately transitions into a counter-strike windup when struck on shield!
      if (this.enemyType === 'crimson_knight' && this.hp > 0) {
        this.state = 'windup';
        this.attackVariant = 'heavy_slam';
        this.stateTimer = 260;
        this.setMotionAction('windup', 260);
      }
      if (this.hp <= 0) {
        this.alive = false;
        this.stunGfx.clear();
        this.telegraphGfx.clear();
        this.syncHpBar();
        return true;
      }
      this.syncHpBar();
      return false;
    }

    // Wraith intangible phase ambush briefly evades while fully phased out
    if (this.isPhased()) return false;
    if (this.state === 'special_move') {
      this.specialKind = 'none';
      this.sprite.setAlpha(this.enemyType === 'wraith' ? 0.92 : 1);
    }

    this.hp = Math.max(0, this.hp - this.stoneWard(amount));
    this.recordDamageTrailHit(prevHp);
    this.triggerHitFlash(95);
    this.interruptBreath();
    this.state = 'chase';
    this.stateTimer = 0;

    const wasAirborneBat = this.enemyType === 'blood_bat' && this.z > 18;
    const stunMod = this.enemyType === 'crimson_knight' ? 0.72 : 1.0;
    this.applyKnockback(
      dirX,
      knockbackX * (this.enemyType === 'crimson_knight' ? 0.65 : 1),
      launchZ * (this.enemyType === 'crimson_knight' ? 0.7 : 1),
      Math.round((launchZ > 0 ? 340 : 220) * stunMod)
    );
    // Shooting down a hovering Giant Blood Bat crashes it to the ground for follow-up combos!
    if (wasAirborneBat && this.hp > 0) {
      this.knockdownTimer = Math.max(this.knockdownTimer, 900);
      this.vz = launchZ > 180 ? 120 : -90;
    }
    if (stunMs > 0 && this.hp > 0) {
      this.applyStun(stunMs);
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.stunTimer = 0;
      this.magic.sync(this);
      this.stunGfx.clear();
      this.telegraphGfx.clear();
      this.sprite.setAlpha(1);
      this.playAnim('down', false);
      this.syncHpBar();
      return true;
    }
    this.syncHpBar();
    return false;
  }

  // Fire already on a monster ignores facing and never interrupts its attacks.
  public takeBurnDamage(amount: number): void {
    if (!this.alive || amount <= 0) return;
    amount = this.stoneWard(amount);
    if (this.hp <= amount) {
      this.forceVanquish();
      this.stunGfx.clear();
      this.telegraphGfx.clear();
      this.playAnim('down', false);
      return;
    }
    const prevHp = this.hp;
    this.hp -= amount;
    this.recordDamageTrailHit(prevHp);
  }

  public forceVanquish(): void {
    if (!this.alive) return;
    this.detachGhoul();
    const prevHp = this.hp;
    this.alive = false;
    this.magic.sync(this);
    this.hp = 0;
    this.vx = 0;
    this.vy = 0;
    this.recordDamageTrailHit(prevHp);
    this.syncHpBar();
  }

  protected override onArenaWallHit(wallDir: 1 | -1, impactSpeedX: number): void {
    if (
      !this.alive ||
      this.hasWallBounced ||
      (this.knockdownTimer <= 0 && this.hurtTimer <= 0) ||
      Math.abs(impactSpeedX) < 135 ||
      (this.enemyType === 'shadow_thief' && this.thiefState === 'flee')
    ) {
      return;
    }
    this.hasWallBounced = true;
    this.vx = -wallDir * Math.max(155, Math.min(265, Math.abs(impactSpeedX) * 0.72));
    this.vz = Math.max(this.vz, 255);
    this.z = Math.max(this.z, 8);
    this.knockdownTimer = Math.max(this.knockdownTimer, 680);
    this.hurtTimer = Math.max(this.hurtTimer, 340);
    this.callbacks.onWallBounce?.(this, wallDir);
  }

  public takeWallBounceDamage(amount: number): boolean {
    if (!this.alive || amount <= 0) return false;
    const prevHp = this.hp;
    this.hp = Math.max(0, prevHp - this.stoneWard(amount));
    this.recordDamageTrailHit(prevHp);
    this.triggerHitFlash(85);
    if (this.hp <= 0) {
      this.alive = false;
      this.stunTimer = 0;
      this.magic.sync(this);
      this.stunGfx.clear();
      this.telegraphGfx.clear();
      this.playAnim('down', false);
      this.syncHpBar();
      return true;
    }
    this.syncHpBar();
    return false;
  }

  public getHpBarObjects(): Phaser.GameObjects.Rectangle[] {
    return [this.hpBarBg, this.hpBarTrail, this.hpBarFill];
  }

  public updateEnemy(dtSec: number, player: Player, minX: number, maxX: number, peerEnemies?: Enemy[]): void {
    if (!this.alive) return;
    const dtMs = dtSec * 1000;
    this.aiTime += dtSec;
    this.biteCooldown = Math.max(0, this.biteCooldown - dtMs);
    this.magic.sync(this);
    this.telegraphGfx.clear();

    if (this.attackCooldown > 0) {
      this.attackCooldown -= dtMs;
    }
    if (this.specialCooldown > 0) {
      this.specialCooldown -= dtMs;
    }

    if (this.stunTimer > 0) {
      this.stunOrbitTime += dtSec;
      this.state = 'chase';
      this.specialKind = 'none';
      this.sprite.setAlpha(this.enemyType === 'wraith' ? 0.92 : 1);
      this.stateTimer = 0;
      this.playAnim('hurt');
      if (this.hitFlashTimer <= 0) {
        this.sprite.setTint(Math.floor(this.stunOrbitTime * 10) % 2 === 0 ? 0xfff0a0 : 0xffffff);
      }
      this.updateBasePhysics(dtSec, minX, maxX);
      if (this.stunTimer <= 0 && this.hitFlashTimer <= 0) {
        this.sprite.clearTint();
      }
      this.syncHpBar();
      this.renderStunVisuals();
      return;
    } else if (this.stunGfx.active) {
      this.stunGfx.clear();
    }

    if (this.hurtTimer > 0 || this.knockdownTimer > 0) {
      this.updateBasePhysics(dtSec, minX, maxX);
      this.syncHpBar();
      return;
    }

    if (this.z <= 1) {
      this.hasWallBounced = false;
      this.otgHitsTaken = 0;
    }

    // A returning gaze petrifies a statue even mid-charge, before contact.
    if (this.enemyType === 'weeping_statue' && this.statueWatched(player)) {
      this.state = 'chase';
      this.stateTimer = 0;
      this.vx = this.vy = 0;
      this.sprite.clearTint();
      this.playAnim('guard');
      this.updateBasePhysics(dtSec, minX, maxX);
      this.syncHpBar();
      return;
    }

    // Commit to the telegraphed target even if another hero walks closer.
    if (this.state === 'chase') {
      this.waitingMs = this.target === player && this.attackCooldown <= 0 ? this.waitingMs + dtMs : 0;
      this.target = player;
      this.committedMs = 0;
    } else {
      this.waitingMs = 0;
      this.committedMs += dtMs;
      if (this.target?.alive) player = this.target;
      else this.target = player;
    }
    const dx = player.x - this.x;
    const dy = player.groundY - this.groundY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    // Shadow Thief unique hunt -> steal -> flee AI!
    if (this.enemyType === 'shadow_thief') {
      if (this.thiefState === 'hunt') {
        this.facing = dx >= 0 ? 1 : -1;
        this.vx = Math.abs(dx) > 10 ? Math.sign(dx) * this.speed : 0;
        this.vy = Math.abs(dy) > 8 ? Math.sign(dy) * this.speed * 0.85 : 0;
        this.playAnim('walk');
        if (absX <= 46 && absY <= 26 && player.alive && this.attackCooldown <= 0) {
          this.thiefState = 'flee';
          this.thiefFleeDir = this.x > (minX + maxX) * 0.5 ? 1 : -1;
          this.thiefFleeTimerMs = 6400;
          this.vz = 155;
          this.callbacks.onThiefSteal?.(this, player);
        }
      } else {
        // Fleeing rapidly with stolen loot bag!
        this.thiefFleeTimerMs -= dtMs;
        this.facing = this.thiefFleeDir;
        this.vx = this.thiefFleeDir * (this.speed * 1.46);
        this.vy = Math.sin(this.aiTime * 6.5) * 115;
        this.playAnim('walk');
        // Render golden loot sack & escape timer warning!
        const sx = Math.round(this.x - this.facing * 18);
        const sy = Math.round(this.groundY - this.z - 32);
        this.telegraphGfx.fillStyle(0xd99b2e, 0.96);
        this.telegraphGfx.fillCircle(sx, sy, 12);
        this.telegraphGfx.lineStyle(2, 0xffe880, 0.95);
        this.telegraphGfx.strokeCircle(sx, sy, 12);
        const hitEdge =
          (this.thiefFleeDir > 0 && this.x >= maxX - 32) || (this.thiefFleeDir < 0 && this.x <= minX + 32);
        if (this.thiefFleeTimerMs <= 0 || (hitEdge && this.thiefFleeTimerMs < 4800)) {
          this.alive = false;
          this.telegraphGfx.clear();
          this.callbacks.onThiefEscaped?.(this);
          this.destroy();
          return;
        }
      }
      this.updateBasePhysics(dtSec, minX, maxX);
      this.syncHpBar();
      return;
    }

    if (this.state === 'feeding') {
      if (player.isCapturedBy(this)) return this.holdGhoulBite(player);
      this.detachGhoul();
      this.state = 'recover';
      this.stateTimer = 360;
      this.attackCooldown = 900;
      this.vx = -this.facing * 150;
      this.vz = 65;
      this.playAnim(this.isExternalSprite ? 'release' : 'idle');
    } else if (this.state === 'special_move') {
      this.stateTimer -= dtMs;
      if (this.specialKind === 'serpent_coil') {
        if (this.stateTimer <= 0) {
          // Sample the committed target once, at takeoff. A sidestep can
          // then escape both the landing lane and the ensuing breath.
          this.facing = dx >= 0 ? 1 : -1;
          this.attackStartX = this.x;
          this.attackStartY = this.groundY;
          this.specialTargetX = Phaser.Math.Clamp(player.x - this.facing * SERPENT_LEAP.standOff, minX, maxX);
          this.specialTargetY = player.groundY;
          this.specialKind = 'serpent_leap';
          this.stateTimer = SERPENT_LEAP.airMs;
          this.playAnim('jump');
          soundEngine.playJump();
        }
      } else if (this.specialKind === 'serpent_leap') {
        const t = 1 - Math.max(0, this.stateTimer) / SERPENT_LEAP.airMs;
        this.x = this.attackStartX + (this.specialTargetX - this.attackStartX) * t;
        this.groundY = this.attackStartY + (this.specialTargetY - this.attackStartY) * t;
        this.z = serpentLeapHeight(t);
        this.vz = 0;
        if (this.stateTimer <= 0) {
          this.wasAirborneLastTick = true;
          this.state = 'windup';
          this.stateTimer = SERPENT_LEAP.chargeMs;
          this.playAnim('magic');
          this.setMotionAction('windup', this.stateTimer);
        }
      } else if (this.specialKind === 'wraith_phase') {
        // Wraith turns semi-transparent and glides rapidly behind the player's back!
        this.sprite.setAlpha(0.28);
        this.vx = (this.specialTargetX - this.x) * 5.2;
        this.vy = (this.specialTargetY - this.groundY) * 5.2;
        if (this.stateTimer <= 0) {
          this.sprite.setAlpha(0.92);
          this.vx = 0;
          this.vy = 0;
          this.facing = player.x >= this.x ? 1 : -1;
          this.specialKind = 'none';
          this.attackVariant = 'combo2';
          this.state = 'windup';
          this.stateTimer = 260;
          this.setMotionAction('windup', 260);
        }
      } else if (this.specialKind === 'cultist_blink') {
        // Cultist teleports away from close-range pressure!
        this.sprite.setAlpha(0.25);
        this.vx = 0;
        this.vy = 0;
        if (this.stateTimer <= 0) {
          this.x = Phaser.Math.Clamp(this.specialTargetX, minX + 34, maxX - 34);
          this.groundY = Phaser.Math.Clamp(this.specialTargetY, 342, 466);
          this.sprite.setAlpha(1);
          this.facing = player.x >= this.x ? 1 : -1;
          this.specialKind = 'none';
          this.attackVariant = 'ranged';
          this.state = 'windup';
          this.stateTimer = 340;
          soundEngine.playTeleport();
        }
      } else if (this.specialKind === 'hound_backhop') {
        // Hellhound hops backward and prepares an ember fireball or second pounce!
        this.vx = -this.facing * 260;
        this.vy = 0;
        if (this.stateTimer <= 0) {
          this.specialKind = 'none';
          this.attackVariant = 'ranged';
          this.state = 'windup';
          this.stateTimer = 320;
          this.playAnim('guard');
        }
      } else if (this.specialKind === 'ghoul_sidestep') {
        // Ghoul darts diagonally along Y-axis to flank around player's front!
        // Curve out of the lane, then return to the advertised landing spot.
        const step = 1 - Math.max(0, this.stateTimer) / 240;
        const arc = Math.sin(step * Math.PI) * 30 * this.flankSide;
        this.vx = Phaser.Math.Clamp((this.specialTargetX - this.x) * 12, -225, 225);
        this.vy = Phaser.Math.Clamp((this.specialTargetY + arc - this.groundY) * 20, -310, 310);
        if (this.stateTimer <= 0) {
          this.specialKind = 'none';
          this.attackVariant = 'combo2';
          this.state = 'windup';
          this.stateTimer = 220;
        }
      } else {
        this.state = 'chase';
      }
    } else if (this.state === 'guard') {
      this.vx = 0;
      this.vy = 0;
      this.stateTimer -= dtMs;
      this.playAnim('guard');
      if (this.stateTimer <= 0) {
        if (this.balconyCaptain) {
          // Baiting out the guard leaves a short opening instead of a free swing.
          this.state = 'recover';
          this.stateTimer = 370;
          this.playAnim('idle');
        } else {
          this.state = 'windup';
          this.stateTimer = 340;
          this.setMotionAction('windup', 340);
        }
      }
    } else if (this.state === 'windup') {
      this.vx = 0;
      this.vy = 0;
      // Lock the final tell. A well-timed dash past a swing should dodge it.
      const riposte = this.captainStance === 'counter';
      if (!riposte && this.stateTimer > 200 && this.attackVariant !== 'jump_slam' && this.specialKind !== 'serpent_leap') {
        this.facing = dx >= 0 ? 1 : -1;
        this.diveTargetY = player.groundY;
      }
      this.stateTimer -= dtMs;
      if (this.motionAction !== 'windup') {
        this.setMotionAction('windup', Math.max(120, this.stateTimer));
      }
      if (this.enemyType === 'blood_bat') {
        // Wing-fold telegraph while rising slightly before dive swoop or sonic screech
        this.z += (62 - this.z) * Math.min(1, dtSec * 8);
        this.vz = 0;
        this.playAnim('guard');
        this.motionAction = 'windup';
      } else if (
        this.enemyType === 'hellhound' ||
        (this.enemyType === 'crimson_knight' && this.attackVariant === 'heavy_slam')
      ) {
        // Brace in the guard pose until the lunge or heavy swing actually starts.
        if (this.currentAnimSuffix !== 'guard') {
          this.playAnim('guard');
          this.setMotionAction('windup', Math.max(120, this.stateTimer));
        }
      }
      const flashTint =
        this.enemyType === 'ghoul'
          ? 0x52ffda
          : this.enemyType === 'crimson_knight'
            ? 0xffc852
            : this.enemyType === 'hellhound'
              ? 0xff6e26
              : this.enemyType === 'blood_bat'
                ? 0xff3670
                : this.enemyType === 'magma_spider'
                  ? 0xffb336
                  : 0xff4c5e;
      this.sprite.setTint(Math.floor(this.stateTimer / 65) % 2 === 0 ? flashTint : 0xff2b45);
      if (this.stateTimer <= 0) {
        this.sprite.clearTint();
        this.state = 'attack';
        this.stateTimer = this.attackDurationMs();
        this.attackFired = false;
        this.secondHitFired = false;
        this.attackStartX = this.x;
        const casting = this.enemyType === 'cultist' || this.enemyType === 'intellect_devourer' ||
          this.attackVariant === 'spores' || (this.attackVariant === 'ranged' &&
          (this.enemyType === 'magma_spider' || this.enemyType === 'fire_serpent' || this.enemyType === 'hellhound'));
        const heavyAxe = this.enemyType === 'giant_skeleton' && this.attackVariant === 'heavy_slam';
        const attackAnim = casting || this.attackVariant === 'jump_slam' ? 'magic' : heavyAxe || riposte ? 'attack3' :
          this.enemyType === 'magma_spider' || this.enemyType === 'crimson_knight' ? 'attack3' : 'attack1';
        this.playAnim(this.attackVariant === 'bite' && this.isExternalSprite ? 'pounce' : attackAnim, false);

        if (casting) {
          this.setMotionAction('magic', this.stateTimer);
        } else if (this.enemyType === 'crimson_knight' || heavyAxe || riposte) {
          this.setMotionAction('attack_heavy', this.stateTimer);
        } else if (
          this.enemyType === 'wraith' ||
          this.enemyType === 'ghoul' ||
          this.enemyType === 'hellhound' ||
          this.enemyType === 'flaming_sword' ||
          this.enemyType === 'blood_bat'
        ) {
          this.setMotionAction('enemy_lunge', this.stateTimer);
        } else {
          this.setMotionAction('attack_h1', this.stateTimer);
        }

        if (this.attackVariant === 'jump_slam') {
          this.attackStartY = this.groundY;
          soundEngine.playJump();
        } else if (this.enemyType === 'flaming_sword') {
          this.vx = this.facing * SWORD_DASH.speed;
          soundEngine.playDash();
        } else if (this.enemyType === 'fire_serpent') {
          if (casting) {
            this.specialKind = 'none';
            this.breathHits = new Set();
            soundEngine.playMagic();
          } else this.vx = this.facing * 230;
        } else if (this.enemyType === 'weeping_statue') {
          this.vx = this.facing * (this.attackVariant === 'heavy_slam' ? 640 : 530);
          this.vy = Phaser.Math.Clamp((this.diveTargetY - this.groundY) * 3, -235, 235);
        } else if (this.attackVariant === 'bite') {
          const flightSec = (this.attackDurationMs() - this.contactThresholdMs()) / 1000;
          this.vx = this.facing * Phaser.Math.Clamp((absX - 23) / flightSec, 0, 600);
          this.vz = 275;
        } else if (this.enemyType === 'skeleton') {
          // Crisp forward slash step so skeleton melee feels weighty and unmistakable
          this.vx = this.facing * 145;
        } else if (this.enemyType === 'wraith') {
          this.vx = this.facing * 260;
        } else if (this.enemyType === 'ghoul') {
          // Feral leaping claw lunge
          this.vx = this.facing * 320;
          this.vz = 155;
        } else if (riposte) {
          this.vx = this.facing * 350;
        } else if (this.enemyType === 'crimson_knight') {
          // Heavy shield-charge thrust
          this.vx = this.facing * 290;
        } else if (this.enemyType === 'hellhound') {
          if (this.attackVariant === 'ranged') {
            this.vx = -this.facing * 50;
          } else {
            // Explosive quadruped pounce lunge!
            this.vx = this.facing * 430;
            this.vz = 175;
          }
        } else if (this.enemyType === 'blood_bat') {
          if (this.attackVariant === 'sonic') {
            this.vx = 0;
            this.vy = 0;
          } else {
            // High-speed aerial dive swoop toward player
            this.vx = this.facing * 350;
            this.vy = Phaser.Math.Clamp((this.diveTargetY - this.groundY) * 2.4, -140, 140);
            this.vz = 0;
          }
        } else if (this.enemyType === 'magma_spider' && this.attackVariant === 'melee') {
          this.vx = this.facing * 180;
        }

        // Emit distinct enemy melee slash / beast claw VFX right as the lunge swings!
        if (!casting && this.attackVariant !== 'bite' && this.enemyType !== 'giant_skeleton') {
          const slashStyle: EnemySlashStyle =
            this.enemyType === 'crimson_knight' || riposte
              ? 'heavy'
              : this.enemyType === 'magma_spider' || this.enemyType === 'fire_serpent'
                ? 'bite'
                : this.enemyType === 'ghoul' || this.enemyType === 'hellhound' || this.enemyType === 'blood_bat'
                  ? 'claw'
                  : 'blade';
          this.callbacks.onEnemyAttackSlash?.(this, slashStyle, riposte ? 0xffce62 : this.motionTrailTint);
        }

        soundEngine.playSwing(
          this.enemyType === 'hellhound'
            ? 1.55
            : this.enemyType === 'blood_bat'
              ? 1.7
              : this.enemyType === 'magma_spider'
                ? 1.25
                : this.enemyType === 'ghoul'
                  ? 1.45
                  : this.enemyType === 'crimson_knight'
                    ? 0.72
                    : this.enemyType === 'wraith'
                      ? 1.3
                      : 0.9
        );
      }
    } else if (this.state === 'attack') {
      this.stateTimer -= dtMs;
      if (this.attackVariant === 'jump_slam') {
        // The landing mark is fixed at windup. Resolve the hit only at touchdown.
        const t = Math.min(1, 1 - this.stateTimer / GIANT_SLAM.airMs);
        this.x = this.attackStartX + (this.specialTargetX - this.attackStartX) * t;
        this.groundY = this.attackStartY + (this.specialTargetY - this.attackStartY) * t;
        // Leave room for the giant's head under the HUD in the back lane.
        const apexY = (this.attackStartY + this.specialTargetY) / 2;
        const peak = Phaser.Math.Clamp(apexY - 250, 84, GIANT_SLAM.peak);
        this.z = 4 * peak * t * (1 - t);
        this.vz = 0;
        if (this.stateTimer <= 115 && this.currentAnimSuffix !== 'attack3') this.playAnim('attack3', false);
        if (this.stateTimer <= 0) {
          this.attackFired = true;
          soundEngine.playBossSlam();
          this.callbacks.onEnemyAttackSlash?.(this, 'heavy', 0x87ebff);
          this.callbacks.onEnemyMeleeHit(this, 27, 275, 235);
        }
      } else if (this.enemyType === 'flaming_sword') {
        const t = Math.min(1, 1 - this.stateTimer / this.attackDurationMs());
        this.z = 34 - 20 * Math.sin(Math.PI * t);
        if (!this.attackFired) this.attackFired = this.callbacks.onEnemyMeleeHit(this, this.attackDamage, 215, 115);
      } else if (this.enemyType === 'fire_serpent') {
        if (this.attackVariant === 'ranged') {
          // Sixty 1/60 s ticks can leave a fractional nanosecond on the timer.
          if (this.stateTimer < 1e-6) this.stateTimer = 0;
        } else {
          this.vx *= Math.pow(0.015, dtSec);
          if (!this.attackFired && this.stateTimer <= this.contactThresholdMs()) {
            this.attackFired = true;
            this.callbacks.onEnemyMeleeHit(this, this.attackDamage, 170, 85);
          }
        }
      } else if (this.attackVariant === 'bite') {
        if (!this.attackFired && this.stateTimer <= this.contactThresholdMs()) {
          this.attackFired = true;
          this.vx = this.vy = 0;
          if (this.canHitHero(player) && player.tryCapture(this, 'ghoul')) {
            this.state = 'feeding';
            this.setMotionAction('idle', 0);
            return this.holdGhoulBite(player);
          }
        }
      } else if (this.enemyType === 'weeping_statue') {
        if (!this.attackFired && this.stateTimer <= this.contactThresholdMs()) {
          this.attackFired = this.callbacks.onEnemyMeleeHit(this, this.attackDamage, 245, 146);
          if (this.attackFired) this.stateTimer = 0;
        }
      } else if (this.attackVariant === 'spores') {
        if (!this.attackFired && this.stateTimer <= this.contactThresholdMs()) {
          this.attackFired = true;
          this.callbacks.onEnemyMeleeHit(this, this.attackDamage, 92, 0, true);
        }
      } else if (this.enemyType === 'blood_bat') {
        if (this.attackVariant === 'sonic') {
          // Aerial crimson sonic screech ring!
          this.z += (52 - this.z) * Math.min(1, dtSec * 6);
          this.vz = 0;
          if (!this.attackFired && this.stateTimer <= this.contactThresholdMs()) {
            this.attackFired = true;
            soundEngine.playTrapTrigger();
            this.callbacks.onEnemyMeleeHit(this, Math.round(this.attackDamage * 0.95), 165, 110, true);
          }
        } else {
          // Dive swoop trajectory: descend steeply during first half, pull back up on second half
          const progress = Phaser.Math.Clamp(1 - this.stateTimer / 420, 0, 1);
          const swoopZ = progress < 0.55 ? 62 - (progress / 0.55) * 50 : 12 + ((progress - 0.55) / 0.45) * 38;
          this.z = swoopZ;
          this.vz = 0;
          this.vx *= Math.pow(0.45, dtSec);
          this.vy *= Math.pow(0.15, dtSec);

          if (!this.attackFired && this.stateTimer <= this.contactThresholdMs() && progress <= 0.72) {
            this.attackFired = this.callbacks.onEnemyMeleeHit(this, this.attackDamage, 175, 0);
          }
        }
      } else if (this.enemyType === 'hellhound') {
        if (this.attackVariant === 'ranged') {
          this.vx *= Math.pow(0.1, dtSec);
          this.vy = 0;
          if (!this.attackFired && this.stateTimer <= 170) {
            this.attackFired = true;
            this.callbacks.onEnemyFireOrb(this.x + this.facing * HOUND_ORB.forward, this.groundY, this.facing,
              this.attackDamage, 0, 'magma_orb', HOUND_ORB.height);
          }
        } else {
          // Maintain fierce forward pounce momentum across lunge
          this.vx *= Math.pow(0.24, dtSec);
          this.vy = 0;
          if (!this.attackFired && this.stateTimer <= this.contactThresholdMs() && this.stateTimer >= 60) {
            this.attackFired = this.callbacks.onEnemyMeleeHit(this, this.attackDamage, 210, 125);
          }
        }
      } else if (this.enemyType === 'magma_spider') {
        this.vx *= Math.pow(0.1, dtSec);
        this.vy = 0;
        if (this.attackVariant === 'ranged') {
          if (!this.attackFired && this.stateTimer <= 170) {
            this.attackFired = true;
            const mouthX = this.x + this.facing * MAGMA_WEB.forward;
            if (this.callbacks.onEnemyFireMagmaWeb) {
              // Foundry spiders alternate a wide fan with a narrow split.
              const move = this.nextStageMove(absX);
              const spread = move === 'wide_web' ? 68 : move === 'narrow_web' ? 24 : 42;
              const range = Phaser.Math.Clamp((player.x - mouthX) * this.facing, 100, 310);
              this.callbacks.onEnemyFireMagmaWeb(mouthX, this.groundY, this.facing, this.attackDamage, spread, range);
            } else {
              this.callbacks.onEnemyFireOrb(mouthX, this.groundY, this.facing, this.attackDamage);
            }
          }
        } else {
          // Rapid 2-hit fang multi-bite at close range!
          if (!this.attackFired && this.stateTimer <= this.contactThresholdMs()) {
            this.attackFired = true;
            this.callbacks.onEnemyMeleeHit(this, Math.round(this.attackDamage * 0.7), 85, 0);
          }
          if (!this.secondHitFired && this.stateTimer <= 115) {
            this.secondHitFired = true;
            soundEngine.playSwing(1.4);
            this.setMotionAction('attack_h2', 140);
            this.callbacks.onEnemyAttackSlash?.(this, 'bite', this.motionTrailTint);
            this.callbacks.onEnemyMeleeHit(this, Math.round(this.attackDamage * 0.85), 165, 0);
          }
        }
      } else {
        this.vx *= Math.pow(0.08, dtSec);
        this.vy = 0;
        if (this.attackVariant === 'combo2') {
          // 2-Hit Combo Slash (Skeleton, Ghoul, Wraith)!
          if (!this.attackFired && this.stateTimer <= this.contactThresholdMs()) {
            this.attackFired = true;
            this.callbacks.onEnemyMeleeHit(this, Math.round(this.attackDamage * 0.72), 95, 0);
          }
          if (!this.secondHitFired && this.stateTimer <= 110) {
            this.secondHitFired = true;
            this.vx = this.facing * 175;
            soundEngine.playSwing(1.35);
            this.setMotionAction('attack_h2', 140);
            this.callbacks.onEnemyAttackSlash?.(this, this.enemyType === 'ghoul' ? 'claw' : 'blade', this.motionTrailTint);
            this.callbacks.onEnemyMeleeHit(this, Math.round(this.attackDamage * 0.92), 185, 110);
          }
        } else if (!this.attackFired && this.stateTimer <= this.contactThresholdMs()) {
          this.attackFired = true;
          if (this.enemyType === 'intellect_devourer') {
            this.callbacks.onEnemyCastCurse?.(player.x, player.groundY, this.attackDamage);
          } else if (this.enemyType === 'cultist') {
            if (this.attackVariant === 'curse' && this.callbacks.onEnemyCastCurse) {
              this.callbacks.onEnemyCastCurse(player.x, player.groundY, Math.round(this.attackDamage * 1.15));
            } else {
              // Both casts leave the glowing hand on the caster's lane, even after a blink.
              this.callbacks.onEnemyFireOrb(
                this.x + this.facing * CULTIST_ORB.forward, this.groundY, this.facing,
                this.attackDamage, 0, this.role ? 'cultist_soul' : 'cultist_orb', CULTIST_ORB.height
              );
            }
          } else if (this.enemyType === 'giant_skeleton') {
            const slam = this.attackVariant === 'heavy_slam';
            if (slam) soundEngine.playBossSlam();
            this.callbacks.onEnemyAttackSlash?.(this, slam ? 'heavy' : 'blade', 0x87ebff);
            this.callbacks.onEnemyMeleeHit(this, this.attackDamage + (slam ? 6 : 0), slam ? 260 : 210, slam ? 200 : 90);
          } else if (this.captainStance === 'counter') {
            this.callbacks.onEnemyMeleeHit(this, Math.round(this.attackDamage * 1.25), 245, 145);
          } else if (this.enemyType === 'crimson_knight' && this.attackVariant === 'heavy_slam') {
            soundEngine.playBossSlam();
            this.callbacks.onEnemyShockwave?.(this.x + this.facing * 30, this.groundY, this.facing, this.attackDamage);
            this.callbacks.onEnemyMeleeHit(this, Math.round(this.attackDamage * 1.15), 255, 180);
          } else {
            const kb = this.enemyType === 'crimson_knight' ? 230 : this.enemyType === 'wraith' ? 180 : 135;
            const lz = this.enemyType === 'crimson_knight' ? 155 : 0;
            this.callbacks.onEnemyMeleeHit(this, this.attackDamage, kb, lz);
          }
        }
      }

      if (this.stateTimer <= 0) {
        this.breathHits = undefined;
        this.state = 'recover';
        this.stateTimer =
          this.enemyType === 'hellhound'
            ? 310
            : this.enemyType === 'blood_bat'
              ? 360
              : this.enemyType === 'magma_spider'
                ? 320
                : this.enemyType === 'ghoul'
                  ? 230
                  : this.enemyType === 'wraith'
                    ? 260
                    : this.enemyType === 'crimson_knight'
                      ? 420
                      : 380;
        this.attackCooldown =
          this.enemyType === 'cultist'
            ? 1650
            : this.enemyType === 'magma_spider'
              ? this.attackVariant === 'ranged'
                ? 1450
                : 950
              : this.enemyType === 'hellhound'
                ? 960
                : this.enemyType === 'blood_bat'
                  ? 1120
                  : this.enemyType === 'ghoul'
                    ? 820
                    : this.enemyType === 'wraith'
                      ? 980
                      : this.enemyType === 'crimson_knight'
                        ? 1280
                        : 1200;
        if (this.attackVariant === 'jump_slam') {
          this.stateTimer = 680;
          this.playAnim('attack3');
        } else {
          this.playAnim('idle');
        }
      }
    } else if (this.state === 'recover') {
      if (this.attackVariant !== 'bite' || this.z <= 0) this.vx = 0;
      this.vy = 0;
      this.stateTimer -= dtMs;
      if (this.enemyType === 'blood_bat') {
        // Ascend back to hovering altitude
        this.z += (50 - this.z) * Math.min(1, dtSec * 6);
        this.vz = 0;
        this.playAnim('walk');
      }
      if (this.stateTimer <= 0) {
        this.state = 'chase';
      }
    } else {
      const squad: SquadMember[] = [];
      let order = 0;
      peerEnemies?.forEach((peer, i) => {
        if (peer === this) order = i;
        else if (peer.alive && peer.hurtTimer <= 0 && peer.stunTimer <= 0 && peer.knockdownTimer <= 0 &&
                 peer.enemyType !== 'shadow_thief') squad.push(peer.squadMember(i));
      });
      const plan = planApproach(this.squadMember(order), squad, player, minX, maxX, this.preferredRangeX);
      // New tells start only after the hero regains control. An already
      // committed swing or projectile still follows its original timeline.
      const ready = player.alive && player.hurtTimer <= 0 && player.knockdownTimer <= 0 &&
        !player.isKnockedDown() && this.attackCooldown <= 0;
      const canMelee = ready && plan.melee;
      const canShoot = ready && plan.ranged;
      this.facing = dx >= 0 ? 1 : -1;

      if (this.balconyCaptain && this.specialCooldown <= 0 && absX <= 142 && absY <= 40) {
        this.state = 'guard';
        this.stateTimer = 900;
        this.specialCooldown = 4800;
        this.attackVariant = 'melee';
        this.vx = this.vy = 0;
        this.playAnim('guard');
      } else if (this.enemyType === 'giant_skeleton' && canMelee && this.specialCooldown <= 0 &&
          absX <= 320 && (absX > 110 || absY > 45 || this.roleStep >= 2)) {
        this.attackVariant = 'jump_slam';
        this.specialTargetX = Phaser.Math.Clamp(player.x, minX, maxX);
        this.specialTargetY = player.groundY;
        this.specialCooldown = 5600;
        this.roleStep = 0;
        this.state = 'windup';
        this.stateTimer = GIANT_SLAM.windupMs;
        this.playAnim('guard');
        this.setMotionAction('windup', this.stateTimer);
        soundEngine.playTrapTelegraph();
      } else if (this.enemyType === 'flaming_sword') {
        this.z += (34 + 6 * Math.sin(this.aiTime * 5) - this.z) * Math.min(1, dtSec * 8);
        this.vx = absX > 195 ? this.facing * this.speed : absX < 115 ? -this.facing * 85 : 0;
        this.vy = Phaser.Math.Clamp(dy * 3.5, -112, 112);
        if (canMelee && absX <= this.preferredRangeX && absY <= 22) {
          this.attackVariant = 'melee';
          this.state = 'windup';
          this.stateTimer = 500;
          this.playAnim('guard');
          this.setMotionAction('windup', this.stateTimer);
        }
      } else if (this.enemyType === 'fire_serpent') {
        const near = absX <= 95;
        // Leave room for the leap while waiting for the party's ranged
        // attack slot or the initial spawn cooldown.
        const leapReady = this.specialCooldown <= 0;
        const approachRange = leapReady ? SERPENT_LEAP.standOff * 2 : this.preferredRangeX;
        this.vx = absX > approachRange ? this.facing * this.speed : 0;
        this.vy = Phaser.Math.Clamp(dy * 3 + Math.sin(this.aiTime * 6 + this.zigzagPhase) * 42, -105, 105);
        if (this.z > 0) {
          // Finish falling from an interrupted leap before choosing a new attack.
          this.vx = this.vy = 0;
        } else if (canShoot && leapReady && absX > this.preferredRangeX && absX <= SERPENT_LEAP.range) {
          this.attackVariant = 'ranged';
          this.state = 'special_move';
          this.specialKind = 'serpent_coil';
          this.stateTimer = SERPENT_LEAP.coilMs;
          this.specialCooldown = SERPENT_LEAP.cooldownMs;
          this.playAnim('coil');
          this.setMotionAction('windup', this.stateTimer);
        } else if (absX <= this.preferredRangeX && absY <= 26 && (near ? canMelee : canShoot)) {
          this.attackVariant = near ? 'melee' : 'ranged';
          this.state = 'windup';
          this.stateTimer = near ? 330 : 610;
          this.playAnim(near ? 'guard' : 'magic');
          this.setMotionAction('windup', this.stateTimer);
        }
      } else if (this.enemyType === 'weeping_statue') {
        this.playAnim('guard');
        this.vx = this.vy = 0;
        if (canMelee) this.awakenStatue(player);
      } else if (this.enemyType === 'intellect_devourer') {
        this.vx = absX > 280 ? this.facing * this.speed : absX < 145 ? -this.facing * this.speed : 0;
        this.vy = Phaser.Math.Clamp(dy, -72, 72);
        if (canShoot && absX <= 330) {
          this.attackVariant = 'curse';
          this.state = 'windup';
          this.stateTimer = 490;
          this.playAnim('magic');
          this.setMotionAction('windup', this.stateTimer);
        }
      } else if (this.enemyType === 'cultist') {
        // Emergency blink away if player crowds Cultist!
        if (canShoot && absX < 105 && this.specialCooldown <= 0) {
          this.specialCooldown = 4400;
          this.specialKind = 'cultist_blink';
          this.state = 'special_move';
          this.stateTimer = 340;
          const awayDir = this.x < (minX + maxX) * 0.5 ? 1 : -1;
          this.specialTargetX = Phaser.Math.Clamp(player.x + awayDir * 240, minX + 42, maxX - 42);
          this.specialTargetY = Phaser.Math.Clamp(player.groundY + (Math.random() * 64 - 32), 348, 460);
          soundEngine.playTeleport();
        } else {
          // Keep ranged spacing while aligning Y
          if (absX < 165) {
            this.vx = -this.facing * this.speed * 0.95;
          } else if (absX > this.preferredRangeX) {
            this.vx = this.facing * this.speed;
          } else {
            this.vx = 0;
          }
          const targetDy = dy;
          this.vy = Math.abs(targetDy) > 10 ? Math.sign(targetDy) * this.speed * 0.72 : 0;

          if (absX <= this.preferredRangeX + 45 && absX >= 110 && absY <= 26 && canShoot) {
            const cast = this.nextStageMove(absX);
            const curse = cast ? cast === 'curse' : Math.random() < 0.42;
            this.attackVariant = curse ? 'curse' : 'ranged';
            this.state = 'windup';
            this.stateTimer = 420;
            this.playAnim('magic');
            this.setMotionAction('windup', 420);
          }
        }
      } else if (this.enemyType === 'hellhound') {
        // Fast zigzag bounding chase toward pounce range + backhop fireball!
        if (canShoot && absX < 85 && this.specialCooldown <= 0) {
          this.specialCooldown = 3600;
          this.specialKind = 'hound_backhop';
          this.state = 'special_move';
          this.stateTimer = 260;
          this.vz = 140;
        } else {
          const targetX = player.x - this.facing * 120;
          const moveDx = targetX - this.x;
          const zigzagY = Math.sin(this.aiTime * 7.2 + this.zigzagPhase) * 86;
          const moveDy = player.groundY - this.groundY;
          this.vx = Math.abs(moveDx) > 16 ? Math.sign(moveDx) * this.speed : 0;
          this.vy = Phaser.Math.Clamp(moveDy * 2.2 + zigzagY, -this.speed * 0.78, this.speed * 0.78);

          // At the far edge of the pounce, use fire instead of lunging short.
          const useFire = absX > 150 || (absX >= 120 && !canMelee);
          if (absX <= 195 && absX >= 48 && absY <= 34 && (useFire ? canShoot : canMelee)) {
            this.attackVariant = useFire ? 'ranged' : 'melee';
            this.state = 'windup';
            this.stateTimer = 350;
            this.playAnim('guard');
            this.setMotionAction('windup', 350);
          }
        }
      } else if (this.enemyType === 'blood_bat') {
        // Aerial circling orbit above ground shadow
        const targetHoverZ = 48 + Math.sin(this.aiTime * 5.2 + this.zigzagPhase) * 7;
        this.z += (targetHoverZ - this.z) * Math.min(1, dtSec * 6.5);
        this.vz = 0;

        const orbitX = player.x + Math.cos(this.aiTime * 2.1 + this.zigzagPhase) * 145;
        const orbitY = player.groundY + Math.sin(this.aiTime * 2.8 + this.zigzagPhase) * 44;
        const moveDx = orbitX - this.x;
        const moveDy = orbitY - this.groundY;
        this.vx = Math.abs(moveDx) > 12 ? Math.sign(moveDx) * this.speed : 0;
        this.vy = Math.abs(moveDy) > 10 ? Math.sign(moveDy) * this.speed * 0.65 : 0;

        if (absX <= 149 && absY <= 42 && canMelee) {
          const swoop = this.nextStageMove(absX);
          const screech = swoop ? swoop === 'sonic' : absX < 95 && Math.random() < 0.55;
          this.attackVariant = screech ? 'sonic' : 'melee';
          this.state = 'windup';
          this.stateTimer = 390;
          this.playAnim('guard');
          this.setMotionAction('windup', 390);
        }
      } else if (this.enemyType === 'magma_spider') {
        // Agile lateral scuttling arachnid: shoots twin magma webs from mid-range or multi-bites up close!
        const lateralWave = Math.sin(this.aiTime * 4.4 + this.zigzagPhase) * this.speed * 0.7;
        if (absX < 75) {
          this.vx = 0;
        } else if (absX < 145) {
          this.vx = -this.facing * this.speed * 0.45;
        } else if (absX > this.preferredRangeX) {
          this.vx = this.facing * this.speed;
        } else {
          this.vx = this.facing * Math.cos(this.aiTime * 3.1 + this.zigzagPhase) * 55;
        }
        const alignY = Math.abs(dy) > 16 ? Math.sign(dy) * this.speed * 0.62 : 0;
        this.vy = Phaser.Math.Clamp(alignY + lateralWave * 0.55, -this.speed * 0.78, this.speed * 0.78);

        if (absY <= 30) {
          if (absX <= 92 && canMelee) {
            this.attackVariant = 'melee';
            this.state = 'windup';
            this.stateTimer = 310;
            this.playAnim('attack1');
            this.setMotionAction('windup', 310);
          } else if (absX > 92 && absX <= this.preferredRangeX + 45 && canShoot) {
            this.attackVariant = 'ranged';
            this.state = 'windup';
            this.stateTimer = 420;
            this.playAnim('magic');
            this.setMotionAction('windup', 420);
          }
        }
      } else {
        // Tactical flanking chase: enemies split left/right around player instead of stacking!
        if (canMelee && this.enemyType === 'ghoul' && this.biteCooldown <= 0 && absX <= 110 && absY <= 25) {
          this.biteCooldown = 4800;
          this.attackVariant = 'bite';
          this.state = 'windup';
          this.stateTimer = 410;
          this.playAnim('guard');
          this.setMotionAction('windup', this.stateTimer);
        } else if (canMelee && this.enemyType === 'wraith' && absX > 110 && absX < 320 && this.specialCooldown <= 0) {
          this.specialCooldown = 4800;
          this.specialKind = 'wraith_phase';
          this.state = 'special_move';
          this.stateTimer = 540;
          this.specialTargetX = Phaser.Math.Clamp(player.x - player.facing * 72, minX + 40, maxX - 40);
          this.specialTargetY = Phaser.Math.Clamp(player.groundY, 346, 464);
          soundEngine.playTeleport();
        } else if (canMelee && this.enemyType === 'ghoul' && absX < 135 && absY < 26 && this.specialCooldown <= 0) {
          this.specialTargetX = player.x - this.facing * 68;
          this.specialTargetY = player.groundY;
          this.specialCooldown = 3400;
          this.flankSide = this.groundY > 406 ? -1 : 1;
          this.specialKind = 'ghoul_sidestep';
          this.state = 'special_move';
          this.stateTimer = 240;
        } else {
          const moveDx = plan.x - this.x;
          const moveDy = plan.groundY - this.groundY;

          const enragedMult = this.enemyType === 'ghoul' && this.hp < this.maxHp * 0.5 ? 1.24 : 1.0;
          this.vx = Math.abs(moveDx) > 14 ? Math.sign(moveDx) * this.speed * enragedMult : 0;
          this.vy = Math.abs(moveDy) > 10 ? Math.sign(moveDy) * this.speed * 0.72 * enragedMult : 0;

          const attackRangeCheck =
            this.enemyType === 'ghoul'
              ? this.preferredRangeX + 44
              : this.enemyType === 'crimson_knight'
                ? this.preferredRangeX + 38
                : this.preferredRangeX + 10;

          if (canMelee && absX <= attackRangeCheck && absY <= 28 && (!plan.flank || absX < 54)) {
            this.attackVariant = 'melee';
            const move = this.nextStageMove(absX);
            const knight = this.enemyType === 'crimson_knight' || this.enemyType === 'mirror_knight';
            const guard = move ? move === 'guard' :
              !this.balconyCaptain && (knight || this.enemyType === 'skeleton') && Math.random() < (knight ? 0.45 : 0.25);
            if (guard) {
              this.state = 'guard';
              this.stateTimer = knight ? 540 : 420;
              this.playAnim('guard');
            } else if (this.enemyType === 'giant_skeleton') {
              const slam = this.roleStep++ % 2 === 1;
              this.attackVariant = slam ? 'heavy_slam' : 'melee';
              this.state = 'windup';
              this.stateTimer = slam ? 640 : 460;
              this.playAnim(slam ? 'magic' : 'guard');
              this.setMotionAction('windup', this.stateTimer);
            } else {
              if (this.enemyType === 'spore_mite') {
                this.attackVariant = 'spores';
              } else if (move === 'melee' || move === 'combo2' || move === 'heavy_slam') {
                this.attackVariant = move;
              } else if (this.enemyType === 'crimson_knight') {
                this.attackVariant = Math.random() < 0.48 ? 'heavy_slam' : 'melee';
              } else if (this.enemyType === 'skeleton' || this.enemyType === 'ghoul' || this.enemyType === 'wraith') {
                this.attackVariant = Math.random() < 0.52 ? 'combo2' : 'melee';
              } else {
                this.attackVariant = 'melee';
              }
              this.state = 'windup';
              this.stateTimer =
                this.enemyType === 'ghoul'
                  ? 250
                  : this.enemyType === 'wraith'
                    ? 290
                    : this.enemyType === 'crimson_knight'
                      ? 410
                      : 360;
              this.playAnim('idle');
              this.setMotionAction('windup', this.stateTimer);
            }
          }
        }
      }

      if (this.state === 'chase' && this.enemyType !== 'weeping_statue') {
        this.vx += plan.pushX;
        this.vy += plan.pushY;
        const moving = this.enemyType === 'blood_bat' || Math.abs(this.vx) > 2 || Math.abs(this.vy) > 2;
        this.playAnim(moving ? 'walk' : 'idle');
      } else {
        // Plant feet on the first windup frame and retain the chosen animation.
        this.vx = this.vy = 0;
      }
    }

    // Preserve scripted hover altitude against gravity.
    if (this.enemyType === 'blood_bat' || this.enemyType === 'flaming_sword') {
      const savedZ = this.z;
      this.vz = 0;
      this.updateBasePhysics(dtSec, minX, maxX);
      this.z = savedZ;
      this.vz = 0;
      this.syncVisuals();
    } else {
      this.updateBasePhysics(dtSec, minX, maxX);
    }
    const pose = this.getSpellPose();
    if (pose?.kind === 'serpent_breath' && this.breathHits) {
      // Check the entire party throughout the cast, including late entrants.
      for (const hero of this.callbacks.getAliveHeroes?.() ?? [player]) {
        if (!hero.alive || hero.captureKind === 'mimic' || this.breathHits.has(hero)) continue;
        if (!inSerpentBreath(this, hero, pose.frame) || hero.isLowProfile()) continue;
        this.breathHits.add(hero);
        this.callbacks.onSerpentBreathHit?.(this, hero, SERPENT_BREATH.damage);
      }
    }
    this.magic.sync(this, pose);
    this.syncHpBar();
  }

  public getSpellPose(): EnemySpellPose | undefined {
    if (!this.alive || this.stunTimer > 0 || this.knockdownTimer > 0 || this.hurtTimer > 0) return;
    const frame = spellFrame((this.aiTime * 1.55) % 1);
    if (this.attackVariant === 'jump_slam' && (this.state === 'windup' || this.state === 'attack')) {
      const remaining = this.stateTimer + (this.state === 'windup' ? GIANT_SLAM.airMs : 0);
      return { kind: 'landing', x: this.specialTargetX, y: this.specialTargetY,
        frame: spellFrame(1 - remaining / (GIANT_SLAM.windupMs + GIANT_SLAM.airMs)) };
    }
    if (this.enemyType === 'mirror_knight') return { kind: 'shield', frame };
    if (this.state === 'special_move' && this.specialKind === 'serpent_leap') {
      return {
        kind: 'serpent_leap', frame: Math.round((1 - this.stateTimer / SERPENT_LEAP.airMs) * SERPENT_LEAP.frames),
        dx: this.specialTargetX - this.attackStartX, dy: this.specialTargetY - this.attackStartY,
      };
    }
    if (this.state === 'special_move' && (this.specialKind === 'wraith_phase' || this.specialKind === 'cultist_blink')) {
      return {
        kind: this.specialKind === 'wraith_phase' ? 'phase' : 'blink',
        x: this.specialTargetX, y: this.specialTargetY, frame,
      };
    }
    if (this.state === 'attack' && this.attackVariant === 'sonic') {
      return { kind: 'screech', frame: spellFrame(1 - this.stateTimer / this.attackDurationMs()) };
    }
    if (this.enemyType === 'fire_serpent' && this.attackVariant === 'ranged') {
      if (this.state === 'windup') return { kind: 'serpent_charge', frame: spellFrame(this.getMotionProgress()) };
      if (this.state === 'attack') {
        const { durationMs, frames } = SERPENT_BREATH;
        const frame = Math.floor((durationMs - this.stateTimer) * frames / durationMs + 1e-6);
        return { kind: 'serpent_breath', frame: Math.min(frames - 1, frame) };
      }
    }
    if (this.state !== 'windup' && !(this.state === 'attack' && !this.attackFired)) return;
    const charge = this.state === 'windup' ? spellFrame(this.getMotionProgress() * 0.82) : spellFrame(1);
    if (this.attackVariant === 'spores' || this.attackVariant === 'bite') {
      return { kind: this.attackVariant, frame: charge };
    }
    if (this.enemyType === 'cultist' || this.enemyType === 'intellect_devourer') {
      if (this.enemyType === 'cultist' && !this.role && this.attackVariant === 'ranged') {
        return { kind: 'cultist_eye', frame: charge };
      }
      return { kind: this.attackVariant === 'curse' ? 'curse' : 'orb', frame: charge };
    }
    if (this.attackVariant === 'ranged') {
      if (this.enemyType === 'hellhound') return { kind: 'fire', frame: charge };
      if (this.enemyType === 'magma_spider') return { kind: 'web', frame: charge };
    }
  }

  private attackDurationMs(): number {
    switch (this.enemyType) {
      case 'weeping_statue': return this.attackVariant === 'heavy_slam' ? 620 : 490;
      case 'giant_skeleton': return this.attackVariant === 'jump_slam' ? GIANT_SLAM.airMs : 370;
      case 'flaming_sword': return 400;
      case 'fire_serpent': return this.attackVariant === 'ranged' ? SERPENT_BREATH.durationMs : 270;
      case 'cultist': return 300;
      case 'crimson_knight': return 360;
      case 'hellhound': return this.attackVariant === 'ranged' ? 280 : 330;
      case 'blood_bat': return this.attackVariant === 'sonic' ? 340 : 420;
      case 'magma_spider': return this.attackVariant === 'melee' ? 340 : 300;
      default: return this.attackVariant === 'combo2' ? 350 : 250;
    }
  }

  // The AI counts down. Keep damage timing and the guard cue on the same clock.
  private contactThresholdMs(): number {
    if (this.attackVariant === 'jump_slam') return 0;
    if (this.attackVariant === 'bite') return this.attackDurationMs() - 150;
    if (this.enemyType === 'weeping_statue') return this.attackDurationMs() - 35;
    if (this.enemyType === 'giant_skeleton') return 265;
    if (this.enemyType === 'magma_spider') return 240;
    if (this.enemyType === 'hellhound' || this.attackVariant === 'combo2') return 250;
    if (this.enemyType === 'blood_bat') return this.attackVariant === 'sonic' ? 187 : 273;
    return 170;
  }

  public getStrikeCueMs(): number | undefined {
    // Reserve the gold guard cue for attacks any class can parry.
    if (this.attackVariant === 'bite' || this.attackVariant === 'spores' || this.attackVariant === 'sonic') return;
    if (!this.alive || this.stunTimer > 0 || this.knockdownTimer > 0 || this.hurtTimer > 0 ||
        this.enemyType === 'cultist' || this.attackVariant === 'curse' || this.attackVariant === 'ranged') return;
    if (this.enemyType === 'flaming_sword' && this.target && (this.state === 'windup' || this.state === 'attack')) {
      const remaining = (this.target.x - this.x) * this.facing;
      if (this.state === 'attack' && (this.attackFired || remaining < -SWORD_DASH.reach)) return;
      const travel = Math.max(0, remaining - SWORD_DASH.reach) * 1000 / SWORD_DASH.speed;
      return (this.state === 'windup' ? this.stateTimer : 0) + travel;
    }
    if (this.state === 'windup') return this.stateTimer + this.attackDurationMs() - this.contactThresholdMs();
    if (this.state !== 'attack') return;
    if (this.attackFired) {
      if (this.secondHitFired) return;
      if (this.attackVariant === 'combo2') return Math.max(0, this.stateTimer - 110);
      if (this.enemyType === 'magma_spider') return Math.max(0, this.stateTimer - 115);
      return;
    }
    return Math.max(0, this.stateTimer - this.contactThresholdMs());
  }

  public getLabelY(): number {
    return this.groundY - this.z - this.getDisplayHeight() - 28;
  }

  public syncHpBar(): void {
    if (!this.hpBarBg.active) return;
    if (this.enemyType === 'shadow_thief') {
      this.sprite.setAlpha(this.concealed ? 0.2 : 1);
      this.shadow.setVisible(!this.concealed);
      this.hpBarBg.setVisible(!this.concealed);
      this.hpBarTrail.setVisible(!this.concealed);
      this.hpBarFill.setVisible(!this.concealed);
    }
    const hpRatio = Phaser.Math.Clamp(this.hp / Math.max(1, this.maxHp), 0, 1);
    const trailRatio = this.getDamageTrailRatio();
    const fillW = this.hpBarFill.width;
    const barX = Math.round(this.x);
    const barLeftX = Math.round(this.x - fillW / 2);
    const yOff = this.isExternalSprite || this.enemyType === 'giant_skeleton'
      ? this.displayHeightPx + 12
      : this.enemyType === 'crimson_knight'
        ? 90
        : this.enemyType === 'hellhound'
          ? 64
          : this.enemyType === 'magma_spider'
            ? 58
            : this.enemyType === 'blood_bat'
              ? 72
              : 84;
    const barY = Math.round(this.groundY - this.z - yOff);

    const strike = this.getStrikeCueMs();
    if (strike !== undefined) drawStrikeCue(this.stunGfx, barX, barY, strike);
    this.hpBarBg.setPosition(barX, barY);
    this.hpBarTrail
      .setPosition(barLeftX, barY)
      .setScale(trailRatio, 1)
      .setVisible(trailRatio > 0.001);
    this.hpBarFill
      .setPosition(barLeftX, barY)
      .setScale(hpRatio, 1)
      .setVisible(hpRatio > 0.001);
  }

  private renderStunVisuals(): void {
    if (!this.stunGfx.active) return;
    this.stunGfx.clear();
    if (!this.alive || this.stunTimer <= 0) return;

    const cx = Math.round(this.x);
    const yOff = this.isExternalSprite || this.enemyType === 'giant_skeleton'
      ? this.displayHeightPx + 26
      : this.enemyType === 'crimson_knight'
        ? 76
        : this.enemyType === 'hellhound'
          ? 52
          : this.enemyType === 'magma_spider'
            ? 48
            : this.enemyType === 'blood_bat'
              ? 60
              : 70;
    const cy = Math.round(this.groundY - this.z - yOff);
    this.stunGfx.lineStyle(1.5, 0xffe46b, 0.55);
    this.stunGfx.strokeEllipse(cx, cy, 34, 11);

    for (let i = 0; i < 3; i++) {
      const a = this.stunOrbitTime * 6.5 + (i * Math.PI * 2) / 3;
      const sx = cx + Math.cos(a) * 17;
      const sy = cy + Math.sin(a) * 5.5;
      this.stunGfx.fillStyle(i % 2 === 0 ? 0xffe866 : 0x7ef2ff, 0.98);
      this.stunGfx.fillCircle(sx, sy, 3.2);
      this.stunGfx.fillStyle(0xffffff, 0.95);
      this.stunGfx.fillCircle(sx, sy, 1.4);
    }
  }

  public override destroy(): void {
    this.detachGhoul();
    this.hpBarBg.destroy();
    this.hpBarTrail.destroy();
    this.hpBarFill.destroy();
    this.stunGfx.destroy();
    this.magic.destroy();
    this.telegraphGfx.destroy();
    super.destroy();
  }
}
