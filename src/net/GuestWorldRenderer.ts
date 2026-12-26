import { showCast } from '../graphics/fx/SpellEffects';
import { showLightning } from '../graphics/fx/Lightning';
import { showBossImpact } from '../graphics/fx/BossImpacts';
import {
  showBloodDrainStream, showEyeLaunch, showFrostNova, showHoundLaunch, showProjectileImpact,
  showTrapVolley, showWebLanding, showWebLaunch,
} from '../graphics/fx/CombatFx';
import { drawWardDome } from '../graphics/WardAura';
import { drawStrikeWarning } from '../graphics/fx/Strike';
import type { Award } from '../systems/ArcadeCombat';
import { usesBossSprite } from '../graphics/boss/Pose';
import { BossArtwork } from '../graphics/boss/BossArtwork';
import { EnemyMagic, type EnemySpellPose } from '../graphics/fx/EnemyMagic';
import { drawStrikeCue } from '../graphics/StrikeCue';
import { showImpact } from '../graphics/Impact';
import Phaser from 'phaser';
import { CLASS_MAP } from '../data/classes';
import { FieldPickup } from '../entities/PropAndPickup';
import { midBossEntrance } from '../entities/SecretMidBoss';
import { ProjectileArt } from '../graphics/fx/ProjectileArt';
import { ProjectileZone, syncBurnArt } from '../graphics/fx/ProjectileZone';
import { TelegraphStrikeStyle } from '../entities/BossBase';
import {
  computeKnockdownPose,
  computeSingleFrameMotion,
  drawKnockdownStars,
  FighterMotionAction,
  KnockdownPhase,
} from '../entities/Fighter';
import { EnemySlashStyle } from '../entities/Enemy';
import {
  NetBossState,
  NetEnemyState,
  NetPickupState,
  NetPlayerState,
  NetProjectileState,
  NetStrikeState,
  NetVfxEvent,
  NetZoneState,
  WorldSnapshot,
} from './CoopProtocol';
import { soundEngine } from '../audio/SoundEngine';
import { resolveFighterSprite } from '../assets/AssetManifest';
import { drawRestraint } from '../graphics/Restraint';

interface GuestPlayerPuppet {
  captureKind?: NetPlayerState['captureKind'];
  captureMs?: number;
  webTimerMs?: number;
  webAttackSlowed?: boolean;
  carmillaStunned?: boolean;
  wardMs?: number;
  burning?: boolean;
  slot: number;
  classId: string;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  guardGfx: Phaser.GameObjects.Graphics;
  kdFxGfx: Phaser.GameObjects.Graphics;
  tagText: Phaser.GameObjects.Text;
  baseScale: number;
  isSingleFrame: boolean;
  defaultFacing: 1 | -1;
  displayHeight: number;
  animSuffix: string;
  motionAction: FighterMotionAction;
  motionProg: number;
  phase: number;
  trailTint: number;
  landingSquashTimer: number;
  dustTimer: number;
  trailTimer: number;
  wasAirborne: boolean;
  targetX: number;
  targetGroundY: number;
  targetZ: number;
  x: number;
  groundY: number;
  z: number;
  estVz: number;
  facing: 1 | -1;
  alive: boolean;
  guarding: boolean;
  crouching?: boolean;
  invuln: boolean;
  knockdown: boolean;
  kdPhase: KnockdownPhase;
  kdDir: 1 | -1;
  kdProg: number;
  kdBounced: boolean;
}

interface GuestEnemyPuppet {
  burning?: boolean;
  magic: EnemyMagic;
  spell?: EnemySpellPose;
  strikeMs?: number;
  id: number;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  hpBg: Phaser.GameObjects.Rectangle;
  hpTrail: Phaser.GameObjects.Rectangle;
  hpFill: Phaser.GameObjects.Rectangle;
  barFillW: number;
  baseScale: number;
  isSingleFrame: boolean;
  defaultFacing: 1 | -1;
  displayHeight: number;
  isFloating: boolean;
  isQuadruped: boolean;
  animSuffix: string;
  motionAction: FighterMotionAction;
  motionProg: number;
  phase: number;
  trailTint: number;
  landingSquashTimer: number;
  dustTimer: number;
  trailTimer: number;
  wasAirborne: boolean;
  targetX: number;
  targetGroundY: number;
  targetZ: number;
  x: number;
  groundY: number;
  z: number;
  estVz: number;
  facing: 1 | -1;
  knockdown: boolean;
}

interface GuestBossPuppet {
  burning?: boolean;
  artwork: BossArtwork;
  art?: NetBossState['art'];
  type: string;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  baseScale: number;
  isSingleFrame: boolean;
  defaultFacing: 1 | -1;
  animSuffix: string;
  motionAction: FighterMotionAction;
  motionProg: number;
  phase: number;
  landingSquashTimer: number;
  dustTimer: number;
  trailTimer: number;
  wasAirborne: boolean;
  targetX: number;
  targetGroundY: number;
  targetZ: number;
  x: number;
  groundY: number;
  z: number;
  estVz: number;
  facing: 1 | -1;
}

interface GuestProjPuppet {
  art: ProjectileArt;
  target: NetProjectileState;
  webProgress?: number;
  x: number;
  groundY: number;
  z: number;
}

interface GuestPickupPuppet {
  item: FieldPickup;
  targetX: number;
  targetGroundY: number;
  targetZ: number;
}

export interface GuestEventReplayHooks {
  onEclipse: (event: Extract<NetVfxEvent, { t: 'eclipse' }>) => void;
  onVoice: (event: Extract<NetVfxEvent, { t: 'voice' }>) => void;
  onFloatingText: (x: number, y: number, text: string, color: string, size?: string) => void;
  onHitSparks: (x: number, y: number, color: number, count: number) => void;
  onRingBurst: (x: number, y: number, radius: number, color: number, dur: number) => void;
  onPillar: (x: number, gy: number, w: number, inner: number, outer: number, dur: number, style?: TelegraphStrikeStyle) => void;
  onShockwave: (x: number, gy: number, rx: number, ry: number, color: number, dur: number) => void;
  onSlashVfx: (
    x: number,
    gy: number,
    z: number,
    facing: 1 | -1,
    weaponId: import('../types/game').WeaponId,
    style: 'combo' | 'combo1' | 'combo2' | 'heavy' | 'thrust' | 'stun' | 'launcher',
    classId: import('../types/game').ClassId
  ) => void;
  onEnemySlashVfx?: (
    x: number,
    gy: number,
    z: number,
    facing: 1 | -1,
    style: EnemySlashStyle,
    color: number,
    scale?: number
  ) => void;
  onAward: (result: Award) => void;
  onBanner: (text: string, color: string, dur: number) => void;
  onGoldFly?: (x: number, y: number, amount: number, slot: number) => void;
}

/**
 * Smoothly renders Host-authoritative WorldSnapshots on Guest clients with
 * 60fps position interpolation and synchronized VFX/SFX replay.
 */
export class GuestWorldRenderer {
  private scene: Phaser.Scene;
  private hooks: GuestEventReplayHooks;
  private strikeCues: Phaser.GameObjects.Graphics;

  private players = new Map<number, GuestPlayerPuppet>();
  private enemies = new Map<number, GuestEnemyPuppet>();
  private boss: GuestBossPuppet | null = null;
  private secondBoss: GuestBossPuppet | null = null;
  private projectiles = new Map<number, GuestProjPuppet>();
  private pickups = new Map<number, GuestPickupPuppet>();
  private firePools = new Map<number, ProjectileZone>();
  private sanctuaryZones = new Map<number, ProjectileZone>();
  private strikes = new Map<number, Phaser.GameObjects.Graphics>();
  private animTime = 0;

  constructor(scene: Phaser.Scene, hooks: GuestEventReplayHooks) {
    this.scene = scene;
    this.hooks = hooks;
    this.strikeCues = scene.add.graphics().setDepth(3050);
  }

  public applySnapshot(snap: WorldSnapshot, mySlot: number): void {
    this.syncPlayers(snap.players, mySlot);
    this.syncEnemies(snap.enemies);
    // The snapshot type in secret rooms still names the stage's final boss.
    // Only the first live snapshot counts, even when a twin takes over the HUD.
    if (!this.boss && snap.boss?.alive && !(snap.boss.art?.kind === 'gargoyle' && snap.boss.art.azure)) {
      soundEngine.playBossEntrance(snap.isSecretRoom ? midBossEntrance(snap.stageId) : snap.boss.type);
    }
    this.boss = this.syncBoss(this.boss, snap.boss);
    this.secondBoss = this.syncBoss(this.secondBoss, snap.secondBoss ?? null);
    this.syncProjectiles(snap.projectiles);
    this.syncPickups(snap.pickups);
    this.syncZones(snap.firePools, this.firePools, false);
    this.syncZones(snap.sanctuaryZones, this.sanctuaryZones, true);
    this.syncStrikes(snap.strikes);

    for (const ev of snap.events) {
      this.replayEvent(ev);
    }
  }

  private extractAnimSuffix(rawAnimKey?: string): string {
    if (!rawAnimKey) return 'idle';
    const lastUnderscore = rawAnimKey.lastIndexOf('_');
    return lastUnderscore > 0 ? rawAnimKey.slice(lastUnderscore + 1) : rawAnimKey;
  }

  private resolveMotionAction(animSuffix: string, explicitMotion?: string): FighterMotionAction {
    if (explicitMotion) return explicitMotion as FighterMotionAction;
    if (animSuffix === 'attack1') return 'attack_h1';
    if (animSuffix === 'attack2') return 'attack_h2';
    if (animSuffix === 'attack3') return 'attack_heavy';
    if (animSuffix === 'slide') return 'slide';
    if (animSuffix === 'backhop') return 'backhop';
    if (animSuffix === 'guard') return 'guard';
    if (animSuffix === 'hurt') return 'hurt';
    if (animSuffix === 'magic') return 'magic';
    if (animSuffix === 'jump') return 'jump';
    if (animSuffix === 'run') return 'dash';
    if (animSuffix === 'down') return 'hurt';
    if (animSuffix === 'walk') return 'walk';
    return 'idle';
  }

  private spawnPuppetDust(x: number, groundY: number, facing: 1 | -1, isDash: boolean, tint: number): void {
    if (!this.scene?.sys?.isActive()) return;
    const gy = Math.round(groundY);
    const fx = Math.round(x - facing * (isDash ? 14 : 9));
    const count = isDash ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const puff = this.scene.add
        .circle(fx + (Math.random() - 0.5) * 8, gy - 2 - Math.random() * 4, isDash ? 4.5 + Math.random() * 3 : 3 + Math.random() * 2, isDash ? 0xe8d9c8 : 0xc8b9aa, isDash ? 0.6 : 0.42)
        .setDepth(gy + 4);
      this.scene.tweens.add({
        targets: puff,
        x: puff.x - facing * (isDash ? 22 + Math.random() * 16 : 10 + Math.random() * 8),
        y: puff.y - (isDash ? 8 + Math.random() * 8 : 4 + Math.random() * 6),
        scale: isDash ? 1.8 : 1.45,
        alpha: 0,
        duration: isDash ? 210 : 185,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
    if (isDash) {
      const wind = this.scene.add.graphics().setDepth(gy + 12);
      const wy = gy - 10 - Math.random() * 22;
      wind.lineStyle(2, 0xf2f6ff, 0.7);
      wind.lineBetween(fx, wy, fx - facing * 24, wy);
      wind.lineStyle(1.5, tint, 0.8);
      wind.lineBetween(fx + facing * 4, gy - 4, fx - facing * 20, gy - 6);
      this.scene.tweens.add({
        targets: wind,
        x: -facing * 16,
        alpha: 0,
        duration: 155,
        onComplete: () => wind.destroy(),
      });
    }
  }

  private spawnPuppetLandingDust(x: number, groundY: number): void {
    if (!this.scene?.sys?.isActive()) return;
    const cx = Math.round(x);
    const cy = Math.round(groundY);
    const ring = this.scene.add.graphics().setDepth(cy + 3);
    ring.lineStyle(2.5, 0xdfd0be, 0.72);
    ring.strokeEllipse(0, 0, 26, 9);
    ring.setPosition(cx, cy);
    this.scene.tweens.add({
      targets: ring,
      scaleX: 2.3,
      scaleY: 1.95,
      alpha: 0,
      duration: 230,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  private spawnPuppetAfterimage(sprite: Phaser.GameObjects.Sprite, isSingleFrame: boolean, tint: number): void {
    if (!this.scene?.sys?.isActive() || !sprite.visible) return;
    const frameName = isSingleFrame ? 0 : (sprite.frame?.name ?? 0);
    const ghost = this.scene.add
      .sprite(sprite.x, sprite.y, sprite.texture.key, frameName)
      .setOrigin(sprite.originX, sprite.originY)
      .setScale(sprite.scaleX, sprite.scaleY)
      .setFlipX(sprite.flipX)
      .setAngle(sprite.angle)
      .setTint(tint)
      .setAlpha(0.46)
      .setDepth(Math.max(1, sprite.depth - 1));
    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: 185,
      ease: 'Quad.easeOut',
      onComplete: () => ghost.destroy(),
    });
  }

  private applySingleFramePuppetMotion(
    sprite: Phaser.GameObjects.Sprite,
    x: number,
    groundY: number,
    z: number,
    vz: number,
    facing: 1 | -1,
    baseScale: number,
    action: FighterMotionAction,
    progress: number,
    phase: number,
    isFloating: boolean,
    isQuadruped: boolean,
    knockdown: boolean,
    landingSquashTimer: number
  ): void {
    const out = computeSingleFrameMotion({
      action,
      progress,
      motionTime: this.animTime + phase,
      facing,
      baseScale,
      z,
      vz,
      isFloating,
      isQuadruped,
      knockdown,
      landingSquashRatio: landingSquashTimer / 155,
    });
    sprite.setPosition(Math.round(x + out.offsetX), Math.round(groundY - z + out.offsetY));
    sprite.setScale(out.scaleX, out.scaleY);
    sprite.setAngle(out.angle);
  }

  public interpolate(dtSec: number): void {
    this.animTime += dtSec;
    const dtMs = dtSec * 1000;
    const lerp = Math.min(1, dtSec * 19);
    let captive: GuestPlayerPuppet | undefined;

    for (const p of this.players.values()) {
      if (p.captureKind === 'carmilla') captive = p;
      const prevX = p.x;
      const prevY = p.groundY;
      const prevZ = p.z;
      if (Math.hypot(p.targetX - p.x, p.targetGroundY - p.groundY) > 180) {
        p.x = p.targetX;
        p.groundY = p.targetGroundY;
        p.z = p.targetZ;
      } else {
        p.x += (p.targetX - p.x) * lerp;
        p.groundY += (p.targetGroundY - p.groundY) * lerp;
        p.z += (p.targetZ - p.z) * lerp;
      }
      p.estVz = (p.z - prevZ) / Math.max(0.008, dtSec);
      syncBurnArt(p, p.burning);
      const speedPx = Math.hypot(p.x - prevX, p.groundY - prevY) / Math.max(0.008, dtSec);
      if (p.wasAirborne && p.z <= 1.5) {
        if (p.kdPhase === 'launch') {
          this.spawnPuppetLandingDust(p.x, p.groundY);
        } else if (p.alive && !p.knockdown && p.kdPhase === 'none') {
          p.landingSquashTimer = 155;
          this.spawnPuppetLandingDust(p.x, p.groundY);
        }
      }
      p.wasAirborne = p.z > 6;
      if (p.landingSquashTimer > 0) p.landingSquashTimer = Math.max(0, p.landingSquashTimer - dtMs);
      p.motionProg = Math.min(1, p.motionProg + dtSec * 3.4);
      if (p.kdPhase === 'launch' && !p.kdBounced) {
        p.kdProg = Math.min(1, p.kdProg + dtSec * 3.6);
      } else if (p.kdPhase === 'getup') {
        p.kdProg = Math.min(1, p.kdProg + dtSec * 3.2);
      }

      const effectiveKdPhase: KnockdownPhase =
        p.kdPhase !== 'none' ? p.kdPhase : !p.alive ? 'down' : p.knockdown ? 'down' : 'none';

      p.sprite.setFlipX(p.facing !== p.defaultFacing);
      const hasDownAnim = !p.isSingleFrame && this.scene.anims.exists(`${p.sprite.texture.key}_down`);
      if (effectiveKdPhase !== 'none') {
        if (hasDownAnim) {
          if (effectiveKdPhase === 'launch') {
            const rotP = p.kdBounced ? 1 : 1 - Math.pow(1 - p.kdProg, 2);
            p.sprite.setPosition(Math.round(p.x), Math.round(p.groundY - p.z));
            p.sprite.setScale(p.baseScale, p.baseScale);
            p.sprite.setAngle(p.kdBounced ? 0 : p.kdDir * Phaser.Math.Linear(14, 28, rotP));
          } else if (effectiveKdPhase === 'down') {
            const downKey = `${p.sprite.texture.key}_down`;
            if (p.sprite.anims.currentAnim?.key !== downKey) {
              p.sprite.play(downKey, true);
            }
            p.sprite.setPosition(Math.round(p.x), Math.round(p.groundY - p.z));
            p.sprite.setScale(p.baseScale, p.baseScale);
            p.sprite.setAngle(0);
          } else {
            const sq = Math.sin(p.kdProg * Math.PI);
            p.sprite.setPosition(Math.round(p.x), Math.round(p.groundY - p.z));
            p.sprite.setScale(p.baseScale * (1 + 0.1 * sq), p.baseScale * (1 - 0.08 * sq));
            p.sprite.setAngle(0);
          }
        } else {
          const kdOut = computeKnockdownPose({
            phase: effectiveKdPhase,
            dir: p.kdDir,
            baseScale: p.baseScale,
            progress: p.kdProg,
            bounced: p.kdBounced,
            z: p.z,
          });
          p.sprite.setPosition(Math.round(p.x + kdOut.offsetX), Math.round(p.groundY - p.z + kdOut.offsetY));
          p.sprite.setScale(kdOut.scaleX, kdOut.scaleY);
          p.sprite.setAngle(kdOut.angle);
        }
      } else if (p.isSingleFrame) {
        this.applySingleFramePuppetMotion(
          p.sprite,
          p.x,
          p.groundY,
          p.z,
          p.estVz,
          p.facing,
          p.baseScale,
          p.motionAction,
          p.motionProg,
          p.phase,
          false,
          false,
          false,
          p.landingSquashTimer
        );
      } else {
        p.sprite.setPosition(Math.round(p.x), Math.round(p.groundY - p.z));
        p.sprite.setScale(p.baseScale, p.baseScale);
        p.sprite.setAngle(0);
      }
      p.sprite.setDepth(p.groundY + 10);

      if (p.crouching && effectiveKdPhase === 'none' && p.z <= 2) {
        p.sprite.setScale(p.baseScale * 1.07, p.baseScale * 0.74);
        p.sprite.y += 4;
      }

      // Wakeup / hit invulnerability arcade blinking on Guest puppets
      if (!p.alive) {
        p.sprite.setAlpha(0.55);
      } else if (p.invuln && effectiveKdPhase === 'none') {
        const dim = p.animSuffix === 'magic' ? 0.84 : 0.45;
        p.sprite.setAlpha(Math.floor(this.animTime * 18) % 2 === 0 ? dim : 1);
      } else {
        p.sprite.setAlpha(1);
      }

      // Knockdown dizzy stars above prone player
      if (effectiveKdPhase === 'down') {
        drawKnockdownStars(p.kdFxGfx, p.x, p.groundY, p.z, p.kdDir, this.animTime + p.phase, p.alive);
      } else {
        p.kdFxGfx.clear();
      }

      // Guest footstep dust & 3~4 layer dash/slide/whirlwind afterimages
      if (p.alive && !p.knockdown) {
        const isDashing = p.motionAction === 'dash';
        const isTrailed =
          isDashing ||
          p.motionAction === 'slide' ||
          p.motionAction === 'attack_whirlwind' ||
          p.motionAction === 'attack_dive';
        if (p.z <= 2 && (isDashing || (p.motionAction === 'walk' && speedPx > 35))) {
          p.dustTimer -= dtMs;
          if (p.dustTimer <= 0) {
            p.dustTimer = isDashing ? 45 : 185;
            this.spawnPuppetDust(p.x, p.groundY, p.facing, isDashing, p.trailTint);
          }
        }
        if (isTrailed) {
          p.trailTimer -= dtMs;
          if (p.trailTimer <= 0) {
            p.trailTimer = 44;
            this.spawnPuppetAfterimage(
              p.sprite,
              p.isSingleFrame,
              p.motionAction === 'attack_whirlwind' ? 0xff6229 : p.trailTint
            );
          }
        }
      }

      // Render player guard shield aura on Guest screen
      p.guardGfx.clear();
      if (p.alive && (p.captureKind || p.webTimerMs || p.carmillaStunned)) {
        p.guardGfx.setDepth(p.groundY + 26);
        drawRestraint(p.guardGfx, p.x, p.groundY, p.captureKind, p.captureMs, p.webTimerMs,
          p.carmillaStunned, !!p.webAttackSlowed);
      }
      if (p.alive && p.guarding) {
        const cy = p.groundY - p.z - 40;
        const startA = p.facing > 0 ? -Math.PI * 0.44 : Math.PI * 0.56;
        const endA = p.facing > 0 ? Math.PI * 0.44 : Math.PI * 1.44;
        p.guardGfx.setDepth(p.groundY + 16);
        p.guardGfx.fillStyle(p.trailTint, 0.2);
        p.guardGfx.fillEllipse(p.x + p.facing * 24, cy, 24, 62);
        p.guardGfx.lineStyle(4, p.trailTint, 0.82);
        p.guardGfx.beginPath();
        p.guardGfx.arc(p.x + p.facing * 4, cy, 34, startA, endA, false);
        p.guardGfx.strokePath();
        p.guardGfx.lineStyle(2, 0xffffff, 0.78);
        p.guardGfx.beginPath();
        p.guardGfx.arc(p.x + p.facing * 5, cy, 31, startA + 0.08, endA - 0.08, false);
        p.guardGfx.strokePath();
      }
      if (p.wardMs && p.wardMs > 0) {
        p.wardMs = Math.max(0, p.wardMs - dtMs);
        if (p.alive) {
          p.guardGfx.setDepth(p.groundY + 17);
          drawWardDome(p.guardGfx, p.x, p.groundY, p.z, this.animTime + p.phase, Math.min(1, p.wardMs / 320));
        }
      }

      const zRatio = Phaser.Math.Clamp(1 - p.z / 280, 0.35, 1);
      const isProne = effectiveKdPhase === 'down';
      p.shadow
        .setPosition(Math.round(p.x + (isProne ? p.kdDir * 8 : 0)), Math.round(p.groundY))
        .setScale(isProne ? 1.42 : 1.05 * zRatio, isProne ? 0.9 : 1.05 * zRatio)
        .setDepth(p.groundY - 1);
      p.tagText
        .setPosition(Math.round(p.x), Math.round(p.groundY - p.z - (isProne ? 52 : Math.max(88, p.displayHeight + 12))))
        .setDepth(p.groundY + 22);
    }

    this.strikeCues.clear();
    for (const e of this.enemies.values()) {
      const prevX = e.x;
      const prevY = e.groundY;
      const prevZ = e.z;
      if (Math.hypot(e.targetX - e.x, e.targetGroundY - e.groundY) > 180) {
        e.x = e.targetX;
        e.groundY = e.targetGroundY;
        e.z = e.targetZ;
      } else {
        e.x += (e.targetX - e.x) * lerp;
        e.groundY += (e.targetGroundY - e.groundY) * lerp;
        e.z += (e.targetZ - e.z) * lerp;
      }
      e.estVz = (e.z - prevZ) / Math.max(0.008, dtSec);
      syncBurnArt(e, e.burning);
      const speedPx = Math.hypot(e.x - prevX, e.groundY - prevY) / Math.max(0.008, dtSec);
      if (e.wasAirborne && e.z <= 1.5 && !e.isFloating && !e.knockdown) {
        e.landingSquashTimer = 155;
        this.spawnPuppetLandingDust(e.x, e.groundY);
      }
      e.wasAirborne = e.z > 6;
      if (e.landingSquashTimer > 0) e.landingSquashTimer = Math.max(0, e.landingSquashTimer - dtMs);
      e.motionProg = Math.min(1, e.motionProg + dtSec * 3.4);

      e.sprite.setFlipX(e.facing !== e.defaultFacing);
      if (e.isSingleFrame) {
        this.applySingleFramePuppetMotion(
          e.sprite,
          e.x,
          e.groundY,
          e.z,
          e.estVz,
          e.facing,
          e.baseScale,
          e.motionAction,
          e.motionProg,
          e.phase,
          e.isFloating,
          e.isQuadruped,
          e.knockdown,
          e.landingSquashTimer
        );
      } else {
        e.sprite.setPosition(Math.round(e.x), Math.round(e.groundY - e.z));
        const hasDownAnim = this.scene.anims.exists(`${e.sprite.texture.key}_down`);
        if (e.knockdown && e.z <= 2) {
          if (hasDownAnim) {
            const downKey = `${e.sprite.texture.key}_down`;
            if (e.sprite.anims.currentAnim?.key !== downKey) e.sprite.play(downKey, true);
            e.sprite.setAngle(0);
          } else {
            e.sprite.setAngle(e.facing > 0 ? -70 : 70);
          }
        } else {
          e.sprite.setAngle(0);
        }
      }
      e.magic.sync(e, e.spell);
      const clinging = e.animSuffix === 'cling' || e.animSuffix === 'gnaw';
      e.sprite.setDepth(e.groundY + (clinging ? 14 : 10));

      if (!e.knockdown && !e.isFloating && e.z <= 2 && e.motionAction === 'walk' && speedPx > 38) {
        e.dustTimer -= dtMs;
        if (e.dustTimer <= 0) {
          e.dustTimer = e.isQuadruped ? 145 : 200;
          this.spawnPuppetDust(e.x, e.groundY, e.facing, false, e.trailTint);
        }
      }
      if (e.motionAction === 'enemy_lunge' && speedPx > 190) {
        e.trailTimer -= dtMs;
        if (e.trailTimer <= 0) {
          e.trailTimer = 54;
          this.spawnPuppetAfterimage(e.sprite, e.isSingleFrame, e.trailTint);
        }
      }

      const zRatio = Phaser.Math.Clamp(1 - e.z / 280, 0.35, 1);
      e.shadow
        .setPosition(Math.round(e.x), Math.round(e.groundY))
        .setScale(zRatio)
        .setDepth(e.groundY - 1);

      const bx = Math.round(e.x);
      const by = Math.round(e.groundY - e.z - Math.max(58, e.displayHeight + 12));
      if (e.strikeMs !== undefined) {
        drawStrikeCue(this.strikeCues, bx, by, e.strikeMs);
        e.strikeMs = Math.max(0, e.strikeMs - dtMs);
      }
      e.hpBg.setPosition(bx, by).setDepth(e.groundY + 30);
      e.hpTrail.setPosition(bx - e.barFillW / 2, by).setDepth(e.groundY + 31);
      e.hpFill.setPosition(bx - e.barFillW / 2, by).setDepth(e.groundY + 32);
    }

    for (const b of [this.boss, this.secondBoss]) {
      if (!b) continue;
      const prevZ = b.z;
      if (Math.hypot(b.targetX - b.x, b.targetGroundY - b.groundY) > 220) {
        b.x = b.targetX;
        b.groundY = b.targetGroundY;
        b.z = b.targetZ;
      } else {
        b.x += (b.targetX - b.x) * lerp;
        b.groundY += (b.targetGroundY - b.groundY) * lerp;
        b.z += (b.targetZ - b.z) * lerp;
      }
      b.estVz = (b.z - prevZ) / Math.max(0.008, dtSec);
      syncBurnArt(b, b.burning, true);
      if (b.wasAirborne && b.z <= 1.5) {
        b.landingSquashTimer = 155;
        this.spawnPuppetLandingDust(b.x, b.groundY);
      }
      b.wasAirborne = b.z > 6;
      if (b.landingSquashTimer > 0) b.landingSquashTimer = Math.max(0, b.landingSquashTimer - dtMs);
      b.motionProg = Math.min(1, b.motionProg + dtSec * 3.0);

      b.sprite.setFlipX(b.facing !== b.defaultFacing);
      if (b.isSingleFrame) {
        this.applySingleFramePuppetMotion(
          b.sprite,
          b.x,
          b.groundY,
          b.z,
          b.estVz,
          b.facing,
          b.baseScale,
          b.motionAction,
          b.motionProg,
          b.phase,
          false,
          false,
          false,
          b.landingSquashTimer
        );
      } else {
        b.sprite.setPosition(Math.round(b.x), Math.round(b.groundY - b.z));
      }
      b.sprite.setDepth(b.groundY + 12);
      // Keep the silk attached to the interpolated hero between snapshots.
      const pose = b.art;
      b.artwork.sync(b, captive && pose?.kind === 'arachne' && pose.prey
        ? { ...pose, prey: { x: captive.x, y: captive.groundY } }
        : pose);
      b.shadow.setPosition(Math.round(b.x), Math.round(b.groundY)).setDepth(b.groundY - 1);
    }

    for (const pr of this.projectiles.values()) {
      const { target } = pr;
      const follow = Math.min(1, dtSec * 28);
      pr.x += (target.x - pr.x) * follow;
      pr.groundY += (target.groundY - pr.groundY) * follow;
      pr.z += (target.z - pr.z) * follow;
      if (pr.webProgress !== undefined && target.webProgress !== undefined) {
        pr.webProgress += (target.webProgress - pr.webProgress) * follow;
      }
      pr.art.sync(dtSec, pr.x, pr.groundY, pr.z, target.vx, target.fromPlayer, target.inflictsPoison, pr.webProgress);
    }
    for (const pool of this.firePools.values()) pool.advance(dtMs);
    for (const zone of this.sanctuaryZones.values()) zone.advance(dtMs);

    for (const pk of this.pickups.values()) {
      const { item } = pk;
      item.x += (pk.targetX - item.x) * lerp;
      item.groundY += (pk.targetGroundY - item.groundY) * lerp;
      item.z += (pk.targetZ - item.z) * lerp;
      item.render(dtSec);
    }
  }

  private resolveRemoteAnimKey(spriteTexKey: string, rawAnimKey?: string, explicitState?: string): string | null {
    if (explicitState) {
      const candidates =
        explicitState === 'run'
          ? [`${spriteTexKey}_run`, `${spriteTexKey}_walk`]
          : explicitState === 'down'
            ? [`${spriteTexKey}_down`, `${spriteTexKey}_hurt`]
            : explicitState === 'attack'
              ? [`${spriteTexKey}_attack`, `${spriteTexKey}_attack1`]
              : [`${spriteTexKey}_${explicitState}`];
      for (const c of candidates) {
        if (this.scene.anims.exists(c)) return c;
      }
    }
    if (!rawAnimKey) return null;
    if (rawAnimKey.startsWith(`${spriteTexKey}_`) && this.scene.anims.exists(rawAnimKey)) {
      return rawAnimKey;
    }
    const lastUnderscore = rawAnimKey.lastIndexOf('_');
    if (lastUnderscore > 0) {
      const suffix = rawAnimKey.slice(lastUnderscore + 1);
      const remapped = `${spriteTexKey}_${suffix}`;
      if (this.scene.anims.exists(remapped)) return remapped;
    }
    return this.scene.anims.exists(rawAnimKey) ? rawAnimKey : null;
  }

  public getPlayerVisualPos(slot: number): { x: number; groundY: number; z: number } | null {
    const p = this.players.get(slot);
    if (!p) return null;
    return { x: p.x, groundY: p.groundY, z: p.z };
  }

  private syncPlayers(list: NetPlayerState[], mySlot: number): void {
    const seen = new Set<number>();
    for (const ps of list) {
      seen.add(ps.slot);
      let puppet = this.players.get(ps.slot);
      const resolvedHero = resolveFighterSprite(this.scene, `hero_${ps.classId}`);
      if (!puppet || puppet.classId !== ps.classId) {
        if (puppet) {
          puppet.sprite.destroy();
          puppet.shadow.destroy();
          puppet.guardGfx.destroy();
          puppet.kdFxGfx.destroy();
          puppet.tagText.destroy();
        }
        const cls = CLASS_MAP[ps.classId] ?? CLASS_MAP.paladin;
        const shadow = this.scene.add.image(ps.x, ps.groundY, 'fx_shadow').setScale(1.05).setAlpha(0.75);
        const guardGfx = this.scene.add.graphics().setDepth(ps.groundY + 16);
        const kdFxGfx = this.scene.add.graphics().setDepth(ps.groundY + 24);
        const sprite = this.scene.add
          .sprite(ps.x, ps.groundY - ps.z, resolvedHero.textureKey, 0)
          .setOrigin(resolvedHero.originX, resolvedHero.originY)
          .setScale(resolvedHero.scale);
        const isMe = ps.slot === mySlot;
        const tagLabel = ps.slot === 0 ? `P1 ★` : `P${ps.slot + 1}`;
        const tagText = this.scene.add
          .text(ps.x, ps.groundY - ps.z - 88, isMe ? `${tagLabel} (나)` : tagLabel, {
            fontSize: '10.5px',
            fontStyle: 'bold',
            color: isMe ? '#ffe66d' : cls.accentHex,
            stroke: '#12060e',
            strokeThickness: 3,
            backgroundColor: 'rgba(14, 7, 18, 0.65)',
            padding: { x: 4, y: 1 },
          })
          .setOrigin(0.5);
        puppet = {
          slot: ps.slot,
          classId: ps.classId,
          sprite,
          shadow,
          guardGfx,
          kdFxGfx,
          tagText,
          baseScale: resolvedHero.scale,
          isSingleFrame: resolvedHero.isSingleFrame,
          defaultFacing: resolvedHero.defaultFacing,
          displayHeight: resolvedHero.displayHeight,
          animSuffix: 'idle',
          motionAction: 'idle',
          motionProg: 0,
          phase: Math.random() * Math.PI * 2,
          trailTint: cls.accentColor,
          landingSquashTimer: 0,
          dustTimer: 0,
          trailTimer: 0,
          wasAirborne: ps.z > 6,
          targetX: ps.x,
          targetGroundY: ps.groundY,
          targetZ: ps.z,
          x: ps.x,
          groundY: ps.groundY,
          z: ps.z,
          estVz: 0,
          facing: ps.facing,
          alive: ps.alive,
          guarding: ps.guarding,
          invuln: ps.invuln,
          knockdown: ps.knockdown,
          kdPhase: ps.kdPhase ?? (!ps.alive ? 'down' : ps.knockdown ? 'down' : 'none'),
          kdDir: ps.kdDir ?? (ps.facing > 0 ? -1 : 1),
          kdProg: ps.kdProg ?? 1,
          kdBounced: Boolean(ps.kdBounced),
        };
        this.players.set(ps.slot, puppet);
      }

      puppet.targetX = ps.x;
      puppet.targetGroundY = ps.groundY;
      puppet.targetZ = ps.z;
      puppet.facing = ps.facing;
      puppet.alive = ps.alive;
      puppet.burning = ps.burning;
      puppet.guarding = ps.guarding;
      puppet.crouching = ps.crouching;
      puppet.invuln = ps.invuln;
      puppet.knockdown = ps.knockdown;
      const nextKdPhase: KnockdownPhase = ps.kdPhase ?? (!ps.alive ? 'down' : ps.knockdown ? 'down' : 'none');
      if (nextKdPhase !== puppet.kdPhase || (ps.kdProg !== undefined && ps.kdProg < puppet.kdProg - 0.15)) {
        puppet.kdProg = ps.kdProg ?? 0;
      } else if (ps.kdProg !== undefined) {
        puppet.kdProg = ps.kdProg;
      }
      puppet.kdPhase = nextKdPhase;
      puppet.kdDir = ps.kdDir ?? (ps.facing > 0 ? -1 : 1);
      puppet.kdBounced = Boolean(ps.kdBounced);
      puppet.animSuffix = ps.animState ?? this.extractAnimSuffix(ps.animKey);
      const nextMotion = this.resolveMotionAction(puppet.animSuffix, ps.motion);
      if (nextMotion !== puppet.motionAction || (ps.motionProg !== undefined && ps.motionProg < puppet.motionProg - 0.15)) {
        puppet.motionProg = ps.motionProg ?? 0;
      } else if (ps.motionProg !== undefined) {
        puppet.motionProg = ps.motionProg;
      }
      puppet.motionAction = nextMotion;

      if (!puppet.isSingleFrame) {
        const targetAnim = this.resolveRemoteAnimKey(puppet.sprite.texture.key, ps.animKey, ps.animState);
        if (targetAnim && this.scene.anims.exists(targetAnim)) {
          if (puppet.sprite.anims.currentAnim?.key !== targetAnim) {
            puppet.sprite.play(targetAnim, true);
          }
        }
      }

      puppet.captureKind = ps.captureKind;
      puppet.captureMs = ps.captureMs;
      puppet.webTimerMs = ps.webTimerMs;
      puppet.webAttackSlowed = ps.webAttackSlowed;
      puppet.carmillaStunned = ps.carmillaStunned;
      puppet.wardMs = ps.wardMs;
      puppet.sprite.anims.timeScale = ps.webAttackSlowed && /^(attack|magic)/.test(puppet.animSuffix) ? 0.7 : 1;
      puppet.sprite.setVisible(ps.captureKind !== 'mimic');
      puppet.shadow.setVisible(ps.captureKind !== 'mimic');
      if (ps.petrified) {
        puppet.sprite.setTint(0x998eae);
      } else if (ps.hitFlash) {
        puppet.sprite.setTintFill(0xffffff);
      } else if (!ps.alive) {
        puppet.sprite.setTint(0x6e5466);
      } else if (ps.carmillaStunned) {
        puppet.sprite.setTint(0xff95a3);
      } else if (ps.webTimerMs && !ps.webAttackSlowed) {
        puppet.sprite.setTint(0x5cff68);
      } else {
        puppet.sprite.clearTint();
      }
      puppet.sprite.setAlpha(!ps.alive ? 0.55 : ps.invuln ? 0.65 : 1);

      const isMe = ps.slot === mySlot;
      const baseTag = ps.slot === 0 ? 'P1 ★' : `P${ps.slot + 1}`;
      const revPct = !ps.alive && (ps.reviveProgress ?? 0) > 0 ? Math.round((ps.reviveProgress ?? 0) * 100) : 0;
      const suffix = !ps.alive
        ? revPct > 0
          ? ` [✚ 부활 ${revPct}%]`
          : ' [✚ 소생 대기]'
        : ps.ringOpen
          ? ' [RING]'
          : isMe
            ? ' (나)'
            : '';
      puppet.tagText.setText(`${baseTag}${suffix}`);
    }

    for (const [slot, puppet] of Array.from(this.players.entries())) {
      if (!seen.has(slot)) {
        puppet.sprite.destroy();
        puppet.shadow.destroy();
        puppet.guardGfx.destroy();
        puppet.kdFxGfx.destroy();
        puppet.tagText.destroy();
        this.players.delete(slot);
      }
    }
  }

  private syncEnemies(list: NetEnemyState[]): void {
    const seen = new Set<number>();
    for (const es of list) {
      if (!es.alive) continue;
      seen.add(es.id);
      let puppet = this.enemies.get(es.id);
      if (!puppet) {
        const resolvedEnemy = resolveFighterSprite(this.scene, `enemy_${es.type}`);
        const shadow = this.scene.add.image(es.x, es.groundY, 'fx_shadow').setScale(1.0).setAlpha(0.75);
        const sprite = this.scene.add
          .sprite(es.x, es.groundY - es.z, resolvedEnemy.textureKey, 0)
          .setOrigin(resolvedEnemy.originX, resolvedEnemy.originY)
          .setScale(resolvedEnemy.scale);
        const barW = es.type === 'crimson_knight' || es.type === 'magma_spider' ? 54 : 48;
        const fillW = barW - 2;
        const hpBg = this.scene.add
          .rectangle(es.x, es.groundY - 84, barW, 6, 0x120810, 0.88)
          .setStrokeStyle(1, 0x3d1422, 0.85);
        const hpTrail = this.scene.add.rectangle(es.x - fillW / 2, es.groundY - 84, fillW, 4, 0xffffff, 0.96).setOrigin(0, 0.5);
        const hpFill = this.scene.add.rectangle(es.x - fillW / 2, es.groundY - 84, fillW, 4, 0xd93448, 1).setOrigin(0, 0.5);
        const trailTint =
          es.type === 'ghoul'
            ? 0x38d9a9
            : es.type === 'hellhound' || es.type === 'fire_serpent' || es.type === 'flaming_sword'
              ? 0xff5a26
              : es.type === 'blood_bat'
                ? 0xe82868
                : es.type === 'magma_spider'
                  ? 0xff9426
                  : es.type === 'wraith'
                    ? 0x9c66ff
                    : 0xff4c5e;
        puppet = {
          id: es.id,
          magic: new EnemyMagic(this.scene),
          sprite,
          shadow,
          hpBg,
          hpTrail,
          hpFill,
          barFillW: fillW,
          baseScale: resolvedEnemy.scale,
          isSingleFrame: resolvedEnemy.isSingleFrame,
          defaultFacing: resolvedEnemy.defaultFacing,
          displayHeight: resolvedEnemy.displayHeight,
          isFloating: es.type === 'wraith' || es.type === 'blood_bat' || es.type === 'flaming_sword',
          isQuadruped: es.type === 'hellhound' || es.type === 'magma_spider',
          animSuffix: 'idle',
          motionAction: 'idle',
          motionProg: 0,
          phase: Math.random() * Math.PI * 2,
          trailTint,
          landingSquashTimer: 0,
          dustTimer: 0,
          trailTimer: 0,
          wasAirborne: es.z > 6,
          targetX: es.x,
          targetGroundY: es.groundY,
          targetZ: es.z,
          x: es.x,
          groundY: es.groundY,
          z: es.z,
          estVz: 0,
          facing: es.facing,
          knockdown: es.knockdown,
        };
        this.enemies.set(es.id, puppet);
      }

      puppet.targetX = es.x;
      puppet.targetGroundY = es.groundY;
      puppet.targetZ = es.z;
      puppet.facing = es.facing;
      puppet.strikeMs = es.strikeMs;
      puppet.spell = es.spell;
      if (es.type === 'shadow_thief') {
        puppet.sprite.setAlpha(es.concealed ? 0.2 : 1);
        puppet.shadow.setVisible(!es.concealed);
        puppet.hpBg.setVisible(!es.concealed);
        puppet.hpTrail.setVisible(!es.concealed);
        puppet.hpFill.setVisible(!es.concealed);
      }
      puppet.burning = es.burning;
      puppet.knockdown = es.knockdown;
      puppet.animSuffix = es.animState ?? this.extractAnimSuffix(es.animKey);
      if (es.type === 'ghoul') puppet.shadow.setVisible(puppet.animSuffix !== 'cling' && puppet.animSuffix !== 'gnaw');
      const nextEnemyMotion = this.resolveMotionAction(puppet.animSuffix, es.motion);
      if (
        nextEnemyMotion !== puppet.motionAction ||
        (es.motionProg !== undefined && es.motionProg < puppet.motionProg - 0.15)
      ) {
        puppet.motionProg = es.motionProg ?? 0;
      } else if (es.motionProg !== undefined) {
        puppet.motionProg = es.motionProg;
      }
      puppet.motionAction = nextEnemyMotion;

      if (!puppet.isSingleFrame) {
        const targetAnim = this.resolveRemoteAnimKey(puppet.sprite.texture.key, es.animKey, es.animState);
        if (targetAnim && this.scene.anims.exists(targetAnim)) {
          if (puppet.sprite.anims.currentAnim?.key !== targetAnim) {
            puppet.sprite.play(targetAnim, true);
          }
        }
      }
      if (es.hitFlash) puppet.sprite.setTintFill(0xffffff);
      else if (es.stun) puppet.sprite.setTint(0xffe680);
      else puppet.sprite.clearTint();

      const hpRatio = Phaser.Math.Clamp(es.hp / Math.max(1, es.maxHp), 0, 1);
      const trailRatio = Phaser.Math.Clamp(Math.max(es.trailHp, es.hp) / Math.max(1, es.maxHp), 0, 1);
      puppet.hpFill.setDisplaySize(Math.round(puppet.barFillW * hpRatio), 4);
      puppet.hpTrail.setDisplaySize(Math.round(puppet.barFillW * trailRatio), 4);
    }

    for (const [id, puppet] of Array.from(this.enemies.entries())) {
      if (!seen.has(id)) {
        puppet.sprite.destroy();
        puppet.shadow.destroy();
        puppet.magic.destroy();
        puppet.hpBg.destroy();
        puppet.hpTrail.destroy();
        puppet.hpFill.destroy();
        this.enemies.delete(id);
      }
    }
  }

  private destroyBoss(puppet: GuestBossPuppet | null): void {
    if (!puppet) return;
    puppet.artwork.destroy();
    puppet.sprite.destroy();
    puppet.shadow.destroy();
  }

  private syncBoss(puppet: GuestBossPuppet | null, bs: NetBossState | null): GuestBossPuppet | null {
    if (!bs?.alive) {
      this.destroyBoss(puppet);
      return null;
    }
    const resolvedBoss = resolveFighterSprite(this.scene, `enemy_${bs.type}`);
    const switchedTwin = bs.art?.kind === 'gargoyle' && puppet?.art?.kind === 'gargoyle' && bs.art.azure !== puppet.art.azure;
    if (!puppet || puppet.type !== bs.type || switchedTwin) {
      this.destroyBoss(puppet);
      const shadow = this.scene.add.image(bs.x, bs.groundY, 'fx_shadow').setScale(1.55).setAlpha(0.78);
      const sprite = this.scene.add
        .sprite(bs.x, bs.groundY - bs.z, resolvedBoss.textureKey, 0)
        .setOrigin(resolvedBoss.originX, resolvedBoss.originY)
        .setScale(resolvedBoss.scale);
      puppet = {
        type: bs.type,
        artwork: new BossArtwork(this.scene),
        sprite,
        shadow,
        baseScale: resolvedBoss.scale,
        isSingleFrame: resolvedBoss.isSingleFrame,
        defaultFacing: resolvedBoss.defaultFacing,
        animSuffix: 'idle',
        motionAction: 'idle',
        motionProg: 0,
        phase: Math.random() * Math.PI * 2,
        landingSquashTimer: 0,
        dustTimer: 0,
        trailTimer: 0,
        wasAirborne: bs.z > 6,
        targetX: bs.x,
        targetGroundY: bs.groundY,
        targetZ: bs.z,
        x: bs.x,
        groundY: bs.groundY,
        z: bs.z,
        estVz: 0,
        facing: bs.facing,
      };
    }

    puppet.art = bs.art;
    puppet.burning = bs.burning;
    puppet.sprite.setVisible(usesBossSprite(bs.art));
    puppet.shadow.setVisible(bs.art?.kind !== 'ignis');
    puppet.targetX = bs.x;
    puppet.targetGroundY = bs.groundY;
    puppet.targetZ = bs.z;
    puppet.facing = bs.facing;
    puppet.animSuffix = bs.animState ?? this.extractAnimSuffix(bs.animKey);
    const nextBossMotion = this.resolveMotionAction(puppet.animSuffix, bs.motion);
    if (
      nextBossMotion !== puppet.motionAction ||
      (bs.motionProg !== undefined && bs.motionProg < puppet.motionProg - 0.15)
    ) {
      puppet.motionProg = bs.motionProg ?? 0;
    } else if (bs.motionProg !== undefined) {
      puppet.motionProg = bs.motionProg;
    }
    puppet.motionAction = nextBossMotion;
    if (!puppet.isSingleFrame) {
      puppet.sprite.anims.timeScale = bs.animRate ?? 1;
      const bossAnim = this.resolveRemoteAnimKey(puppet.sprite.texture.key, bs.animKey, bs.animState);
      if (bossAnim && this.scene.anims.exists(bossAnim)) {
        if (puppet.sprite.anims.currentAnim?.key !== bossAnim) {
          puppet.sprite.play(bossAnim, true);
        }
      }
    }
    if (bs.hitFlash) puppet.sprite.setTintFill(0xffffff);
    else if (bs.stun) puppet.sprite.setTint(0xffe680);
    else puppet.sprite.clearTint();
    puppet.sprite.setAlpha(bs.invuln ? 0.6 : 1);
    return puppet;
  }

  private syncProjectiles(list: NetProjectileState[]): void {
    const seen = new Set<number>();
    for (const pr of list) {
      seen.add(pr.id);
      const puppet = this.projectiles.get(pr.id);
      if (puppet) {
        puppet.target = pr;
        puppet.art.sprite.setAngle(pr.angle);
      } else {
        const art = new ProjectileArt(this.scene, pr.skin ?? pr.kind, pr.x, pr.groundY, pr.z);
        art.sprite.setAngle(pr.angle);
        art.sync(0, pr.x, pr.groundY, pr.z, pr.vx, pr.fromPlayer, pr.inflictsPoison, pr.webProgress);
        this.projectiles.set(pr.id, { art, target: pr, x: pr.x, groundY: pr.groundY, z: pr.z, webProgress: pr.webProgress });
      }
    }

    for (const [id, puppet] of this.projectiles) {
      if (!seen.has(id)) {
        puppet.art.destroy();
        this.projectiles.delete(id);
      }
    }
  }

  private syncPickups(list: NetPickupState[]): void {
    const seen = new Set<number>();
    for (const pk of list) {
      seen.add(pk.id);
      let puppet = this.pickups.get(pk.id);
      if (!puppet) {
        const item = new FieldPickup(this.scene, pk.type, pk.x, pk.groundY, pk);
        item.z = pk.z;
        puppet = { item, targetX: pk.x, targetGroundY: pk.groundY, targetZ: pk.z };
        this.pickups.set(pk.id, puppet);
      }
      puppet.targetX = pk.x;
      puppet.targetGroundY = pk.groundY;
      puppet.targetZ = pk.z;
    }

    for (const [id, puppet] of Array.from(this.pickups.entries())) {
      if (!seen.has(id)) {
        puppet.item.destroy();
        this.pickups.delete(id);
      }
    }
  }

  private syncZones(list: NetZoneState[], map: Map<number, ProjectileZone>, isSanctuary: boolean): void {
    const seen = new Set<number>();
    for (const z of list) {
      seen.add(z.id);
      let art = map.get(z.id);
      if (!art) {
        art = new ProjectileZone(this.scene, z.x, z.groundY, isSanctuary ? 'sanctuary' : (z.variant ?? 'holy'));
        map.set(z.id, art);
      }
      art.sync(z.lifeMs);
    }
    for (const [id, art] of map) {
      if (!seen.has(id)) {
        art.destroy();
        map.delete(id);
      }
    }
  }

  private syncStrikes(list: NetStrikeState[]): void {
    const seen = new Set<number>();
    for (const st of list) {
      seen.add(st.id);
      let gfx = this.strikes.get(st.id);
      if (!gfx) {
        gfx = this.scene.add.graphics().setDepth(st.groundY - 2);
        this.strikes.set(st.id, gfx);
      }
      drawStrikeWarning(gfx, st, st.progress);
    }
    for (const [id, gfx] of Array.from(this.strikes.entries())) {
      if (!seen.has(id)) {
        gfx.destroy();
        this.strikes.delete(id);
      }
    }
  }

  private replayEvent(ev: NetVfxEvent): void {
    switch (ev.t) {
      case 'float':
        this.hooks.onFloatingText(ev.x, ev.y, ev.text, ev.color, ev.size);
        break;
      case 'voice':
        this.hooks.onVoice(ev);
        break;
      case 'cast':
        showCast(this.scene, ev);
        break;
      case 'lightning':
        showLightning(this.scene, ev);
        break;
      case 'boss_fx':
        showBossImpact(this.scene, ev);
        break;
      case 'eye_launch':
        showEyeLaunch(this.scene, ev);
        break;
      case 'hound_launch':
        showHoundLaunch(this.scene, ev);
        break;
      case 'trap_volley':
        showTrapVolley(this.scene, ev);
        break;
      case 'web_launch':
        showWebLaunch(this.scene, ev);
        break;
      case 'web_land':
        showWebLanding(this.scene, ev.x, ev.gy, ev.burning);
        break;
      case 'proj_hit':
        showProjectileImpact(this.scene, ev.kind, ev.x, ev.y, ev.poison);
        break;
      case 'frost':
        showFrostNova(this.scene, ev.x, ev.gy, ev.rx, ev.ry);
        break;
      case 'drain':
        showBloodDrainStream(this.scene, ev.x, ev.y, ev.tx, ev.ty);
        break;
      case 'eclipse':
        this.hooks.onEclipse(ev);
        break;
      case 'award':
        this.hooks.onAward(ev.result);
        break;
      case 'impact':
        showImpact(this.scene, ev.hit);
        soundEngine.playImpact(ev.hit.kind, (ev.hit.x - this.scene.cameras.main.scrollX) / this.scene.cameras.main.width - 0.5);
        break;
      case 'sparks':
        this.hooks.onHitSparks(ev.x, ev.y, ev.color, ev.count);
        break;
      case 'ring':
        this.hooks.onRingBurst(ev.x, ev.y, ev.radius, ev.color, ev.dur);
        break;
      case 'pillar':
        this.hooks.onPillar(ev.x, ev.gy, ev.w, ev.inner, ev.outer, ev.dur, ev.style);
        break;
      case 'shock':
        this.hooks.onShockwave(ev.x, ev.gy, ev.rx, ev.ry, ev.color, ev.dur);
        break;
      case 'slash':
        this.hooks.onSlashVfx(ev.x, ev.gy, ev.z, ev.facing, ev.weaponId, ev.style, ev.classId);
        break;
      case 'enemy_slash':
        this.hooks.onEnemySlashVfx?.(ev.x, ev.gy, ev.z, ev.facing, ev.style, ev.color, ev.scale);
        break;
      case 'banner':
        this.hooks.onBanner(ev.text, ev.color, ev.dur);
        break;
      case 'shake':
        this.scene.cameras.main.shake(ev.dur, ev.inten);
        break;
      case 'flash':
        this.scene.cameras.main.flash(ev.dur, ev.r, ev.g, ev.b, false);
        break;
      case 'sfx':
        this.playSfx(ev.name, ev.arg);
        break;
      case 'bgm':
        soundEngine.playBgm(ev.track as Parameters<typeof soundEngine.playBgm>[0]);
        break;
      case 'gold_fly':
        this.hooks.onGoldFly?.(ev.x, ev.y, ev.amount, ev.slot);
        break;
    }
  }

  private playSfx(name: string, arg?: number): void {
    switch (name) {
      case 'hit':
        soundEngine.playHit(Boolean(arg));
        break;
      case 'swing':
        soundEngine.playSwing(arg ?? 1);
        break;
      case 'magic':
        soundEngine.playMagic();
        break;
      case 'heal':
        soundEngine.playHeal();
        break;
      case 'pickup':
        soundEngine.playPickup();
        break;
      case 'mega':
        soundEngine.playMegaCrash();
        break;
      case 'slam':
        soundEngine.playBossSlam();
        break;
      case 'roar':
        soundEngine.playBossRoar();
        break;
      case 'lightning':
        soundEngine.playLightning();
        break;
      case 'holy_water':
        soundEngine.playHolyWater();
        break;
      case 'equip':
        soundEngine.playWeaponEquip();
        break;
      case 'treasure':
        soundEngine.playTreasureFanfare();
        break;
      case 'thud':
        soundEngine.playBodyThud(Boolean(arg));
        break;
      case 'coin_tick':
        soundEngine.playCoinTick(arg ?? 0);
        break;
    }
  }

  public destroy(): void {
    this.strikeCues.destroy();
    for (const p of this.players.values()) {
      p.sprite.destroy();
      p.shadow.destroy();
      p.guardGfx.destroy();
      p.kdFxGfx.destroy();
      p.tagText.destroy();
    }
    for (const e of this.enemies.values()) {
      e.sprite.destroy();
      e.shadow.destroy();
      e.magic.destroy();
      e.hpBg.destroy();
      e.hpTrail.destroy();
      e.hpFill.destroy();
    }
    this.destroyBoss(this.boss);
    this.destroyBoss(this.secondBoss);
    this.boss = this.secondBoss = null;
    for (const pr of this.projectiles.values()) {
      pr.art.destroy();
    }
    for (const pk of this.pickups.values()) {
      pk.item.destroy();
    }
    for (const g of this.firePools.values()) g.destroy();
    for (const g of this.sanctuaryZones.values()) g.destroy();
    for (const g of this.strikes.values()) g.destroy();
    this.players.clear();
    this.enemies.clear();
    this.projectiles.clear();
    this.pickups.clear();
    this.firePools.clear();
    this.sanctuaryZones.clear();
    this.strikes.clear();
  }
}
