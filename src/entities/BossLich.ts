import type Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';
import type { BossPose } from '../graphics/boss/Pose';
import { BossBase, type BossCallbacks } from './BossBase';
import type { Player } from './Player';
import { chooseBossMove, LICH_VOLLEY } from '../systems/BossTactics';

type Spell = 'raise_dead' | 'soul_volley' | 'grave_curse';
type LichState = Spell | 'intro' | 'stalk' | 'recover' | 'phase2_roar';

const castTime: Record<Spell, number> = {
  raise_dead: 960,
  soul_volley: LICH_VOLLEY.windupMs,
  grave_curse: 540,
};

export class BossLich extends BossBase {
  public readonly displayNameKo = '네크로맨서 리치';
  public readonly displayNameEn = 'LICH, NECROMANCER OF THE CRYPT';
  public readonly phase2BannerKo = '리치 — 죽은 자들이여, 다시 일어나라!';
  public readonly phase2LabelKo = 'PHASE 2 — 망자의 군단';
  public readonly hudBarColorPhase1 = 0x21b793;
  public readonly hudBarColorPhase2 = 0x9c58ed;
  public readonly hudBorderColor = 0x97ffde;
  public override readonly elementalResistances = ['dark'] as const;

  private state: LichState = 'intro';
  private stateTimer = 1000;
  private raiseTimer = 0;
  private lastSpell?: Spell;
  private animTime = 0;

  constructor(scene: Phaser.Scene, x: number, groundY: number, private readonly callbacks: BossCallbacks) {
    super(scene, 'enemy_lich', x, groundY, 540, 1.5);
    this.scoreValue = 3800;
    this.isUndead = true;
    this.facing = -1;
    this.sprite.setVisible(false);
    soundEngine.playBossEntrance('lich');
  }

  public isInvulnerable(): boolean {
    return this.phase2Pending || !this.alive || this.state === 'intro' || this.state === 'phase2_roar';
  }

  public takeDamage(amount: number, dirX: number, knockbackX: number, launchZ: number): boolean {
    if (this.isInvulnerable()) return false;
    this.guardMs = 0;
    const before = this.hp;
    this.hp = Math.max(0, before - amount);
    this.recordDamageTrailHit(before);
    this.triggerHitFlash(95);
    if (!this.hp) {
      this.alive = false;
      this.stunGfx.clear();
      return true;
    }
    if (this.phase === 1 && this.hp <= this.maxHp * 0.5) {
      this.beginPhase2(this.callbacks, () => {
        this.phase = 2;
        this.raiseTimer = 0;
        this.state = 'phase2_roar';
        this.stateTimer = 900;
        this.vx = this.vy = 0;
        soundEngine.playBossRoar();
        this.callbacks.onPhase2Awaken(this);
      });
    } else if (this.state === 'stalk' || this.state === 'recover') {
      this.vx = dirX * knockbackX * 0.25;
      if (launchZ > 180) this.hurtTimer = 100;
    }
    return false;
  }

  public override getArtPose(): BossPose {
    const moving = this.state === 'stalk' && (this.vx !== 0 || this.vy !== 0);
    return {
      kind: 'lich', t: this.animTime, state: this.guardMs ? 'guard' : this.state, phase: this.phase, flash: this.hitFlashTimer > 0,
      drift: moving ? (this.vx * this.facing < 0 ? 'retreat' : 'advance') : undefined,
      windup: this.state === 'raise_dead' || this.state === 'soul_volley' || this.state === 'grave_curse'
        ? 1 - this.stateTimer / castTime[this.state] : 0,
    };
  }

  public updateBoss(dtSec: number, player: Player, minX: number, maxX: number, activeMinionCount = 0): void {
    if (!this.alive) return;
    this.animTime += dtSec;
    const dtMs = dtSec * 1000;
    const bracing = this.updateGuard(dtMs, player, this.state === 'stalk');
    if (!bracing && this.stunTimer <= 0 && this.hurtTimer <= 0) {
      this.stateTimer -= dtMs;
      this.raiseTimer -= dtMs;
      this.vx = this.vy = 0;
      const enraged = this.phase === 2;
      switch (this.state) {
        case 'intro':
        case 'phase2_roar':
        case 'recover':
          if (this.stateTimer <= 0) {
            this.state = 'stalk';
            this.stateTimer = enraged ? 400 : 610;
          }
          break;
        case 'stalk': {
          const dx = player.x - this.x;
          const dy = player.groundY - this.groundY;
          this.facing = dx >= 0 ? 1 : -1;
          const speed = enraged ? 135 : 110;
          if (Math.abs(dx) > 230) this.vx = this.facing * speed;
          else if (Math.abs(dx) < 160) this.vx = -this.facing * speed;
          if (Math.abs(dy) > 12) this.vy = Math.sign(dy) * speed * 0.75;
          if (this.stateTimer <= 0) {
            this.vx = this.vy = 0;
            // Preserve the resurrection cooldown. At other times, punish
            // staying in the firing lane or moving away from the volley.
            this.state = this.raiseTimer <= 0 && activeMinionCount < 3
              ? 'raise_dead'
              : chooseBossMove({
                soul_volley: Math.abs(dy) < 30 ? 5 : 2,
                grave_curse: Math.abs(dy) >= 30 || Math.abs(dx) < 100 ? 5 : 2,
              }, this.lastSpell === 'raise_dead' ? undefined : this.lastSpell);
            this.lastSpell = this.state;
            this.stateTimer = castTime[this.state];
            soundEngine.playTrapTelegraph();
            if (this.state === 'raise_dead') {
              this.callbacks.onFloatingText?.(this.x, this.getLabelY(), '시체 소환!', '#8bffcf');
            }
          }
          break;
        }
        default:
          if (this.stateTimer <= 0) {
            this.cast(this.state, player, minX, maxX, activeMinionCount);
            this.state = 'recover';
            this.stateTimer = enraged ? 390 : 580;
          }
      }
    }
    this.updateBasePhysics(dtSec, minX, maxX);
    this.renderBossStunVisuals(dtSec);
  }

  private cast(spell: Spell, player: Player, minX: number, maxX: number, activeMinionCount: number): void {
    const enraged = this.phase === 2;
    const inside = (x: number) => Math.max(minX + 50, Math.min(maxX - 50, x));
    soundEngine.playMagic();
    if (spell === 'raise_dead') {
      // Recheck the cap at release in case another creature joined during the cast.
      this.raiseTimer = enraged ? 5000 : 7000;
      if (activeMinionCount < 3) this.callbacks.onSummonMinion('ghoul', inside(this.x + this.facing * 120), 365);
      if (activeMinionCount < 2) this.callbacks.onSummonMinion('skeleton', inside(this.x - this.facing * 105), 446);
    } else if (spell === 'soul_volley') {
      const { spread, color, scale } = enraged ? LICH_VOLLEY.enraged : LICH_VOLLEY.normal;
      const x = this.x + this.facing * LICH_VOLLEY.forward;
      this.callbacks.onBossImpactVfx?.({
        t: 'boss_fx', kind: 'lich_volley', x, y: this.groundY, z: LICH_VOLLEY.height, facing: this.facing,
        color, scale,
      });
      for (const vy of spread) {
        this.callbacks.onSpawnProjectile('soul_orb', x, this.groundY, LICH_VOLLEY.height,
          this.facing * (enraged ? 330 : 285), vy, enraged ? 17 : 14, 2400, 'lich_skull');
      }
    } else {
      for (const offset of [0, -135, 135]) {
        if (offset > 0 && !enraged) break;
        const x = inside(player.x + offset * this.facing);
        const y = offset === 0 ? player.groundY : player.groundY < 405 ? 446 : 365;
        this.callbacks.onSpawnTelegraphStrike(x, y, enraged ? 21 : 17, 'cursed_bolt', 900, 51, 30);
      }
    }
  }
}
