import Phaser from 'phaser';
import { CLASS_MAP } from '../data/classes';
import { WEAPON_MAP } from '../data/weapons';
import { ProjectileKind } from '../entities/Projectile';
import { TelegraphStrikeStyle } from '../entities/BossBase';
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
import { resolveFighterSprite, resolvePickupVisual } from '../assets/AssetManifest';

interface GuestPlayerPuppet {
  slot: number;
  classId: string;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  tagText: Phaser.GameObjects.Text;
  baseScale: number;
  isSingleFrame: boolean;
  defaultFacing: 1 | -1;
  displayHeight: number;
  animSuffix: string;
  phase: number;
  targetX: number;
  targetGroundY: number;
  targetZ: number;
  x: number;
  groundY: number;
  z: number;
  facing: 1 | -1;
  alive: boolean;
  knockdown: boolean;
}

interface GuestEnemyPuppet {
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
  animSuffix: string;
  phase: number;
  targetX: number;
  targetGroundY: number;
  targetZ: number;
  x: number;
  groundY: number;
  z: number;
  facing: 1 | -1;
  knockdown: boolean;
}

interface GuestBossPuppet {
  type: string;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  baseScale: number;
  isSingleFrame: boolean;
  defaultFacing: 1 | -1;
  animSuffix: string;
  phase: number;
  targetX: number;
  targetGroundY: number;
  targetZ: number;
  x: number;
  groundY: number;
  z: number;
  facing: 1 | -1;
}

interface GuestProjPuppet {
  id: number;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  targetX: number;
  targetGroundY: number;
  targetZ: number;
  x: number;
  groundY: number;
  z: number;
}

interface GuestPickupPuppet {
  id: number;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  glow?: Phaser.GameObjects.Arc;
  targetX: number;
  targetGroundY: number;
  targetZ: number;
  x: number;
  groundY: number;
  z: number;
}

const PROJ_TEX_MAP: Record<ProjectileKind, string> = {
  dagger: 'proj_dagger',
  silver_bolt: 'proj_silver_bolt',
  holy_orb: 'proj_holy_orb',
  holy_flask: 'proj_holy_flask',
  cultist_orb: 'proj_cultist_orb',
  boss_shockwave: 'proj_shockwave',
  soul_orb: 'proj_soul_orb',
  blood_wave: 'proj_blood_wave',
  magma_web: 'proj_magma_web',
  lava_wave: 'proj_lava_wave',
  magma_orb: 'proj_magma_orb',
  eclipse_slash: 'proj_eclipse_slash',
};

export interface GuestEventReplayHooks {
  onFloatingText: (x: number, y: number, text: string, color: string, size?: string) => void;
  onHitSparks: (x: number, y: number, color: number, count: number) => void;
  onRingBurst: (x: number, y: number, radius: number, color: number, dur: number) => void;
  onPillar: (x: number, gy: number, w: number, inner: number, outer: number, dur: number) => void;
  onShockwave: (x: number, gy: number, rx: number, ry: number, color: number, dur: number) => void;
  onSlashVfx: (
    x: number,
    gy: number,
    z: number,
    facing: 1 | -1,
    weaponId: import('../types/game').WeaponId,
    style: 'combo' | 'heavy' | 'stun' | 'launcher',
    classId: import('../types/game').ClassId
  ) => void;
  onBanner: (text: string, color: string, dur: number) => void;
}

/**
 * Smoothly renders Host-authoritative WorldSnapshots on Guest clients with
 * 60fps position interpolation and synchronized VFX/SFX replay.
 */
export class GuestWorldRenderer {
  private scene: Phaser.Scene;
  private hooks: GuestEventReplayHooks;

  private players = new Map<number, GuestPlayerPuppet>();
  private enemies = new Map<number, GuestEnemyPuppet>();
  private boss: GuestBossPuppet | null = null;
  private projectiles = new Map<number, GuestProjPuppet>();
  private pickups = new Map<number, GuestPickupPuppet>();
  private firePools = new Map<number, Phaser.GameObjects.Graphics>();
  private sanctuaryZones = new Map<number, Phaser.GameObjects.Graphics>();
  private strikes = new Map<number, Phaser.GameObjects.Graphics>();
  private animTime = 0;

  constructor(scene: Phaser.Scene, hooks: GuestEventReplayHooks) {
    this.scene = scene;
    this.hooks = hooks;
  }

  public applySnapshot(snap: WorldSnapshot, mySlot: number): void {
    this.syncPlayers(snap.players, mySlot);
    this.syncEnemies(snap.enemies);
    this.syncBoss(snap.boss);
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

  private applySingleFramePuppetMotion(
    sprite: Phaser.GameObjects.Sprite,
    x: number,
    groundY: number,
    z: number,
    facing: 1 | -1,
    baseScale: number,
    animSuffix: string,
    phase: number,
    isFloating: boolean,
    knockdown: boolean
  ): void {
    let ox = 0;
    let oy = 0;
    let sx = baseScale;
    let sy = baseScale;
    let angle = 0;
    const t = this.animTime + phase;

    if (knockdown && z <= 2) {
      angle = facing > 0 ? -70 : 70;
    } else if (z > 4) {
      sx = baseScale * 0.96;
      sy = baseScale * 1.05;
      angle = animSuffix === 'backhop' ? -facing * 14 : facing * 6;
    } else if (animSuffix === 'hurt') {
      ox = -facing * 4;
      sx = baseScale * 0.92;
      sy = baseScale * 1.06;
      angle = -facing * 12;
    } else if (animSuffix === 'attack1' || animSuffix === 'attack2' || animSuffix === 'attack3') {
      const pulse = 0.55 + 0.45 * Math.abs(Math.sin(t * 16));
      const heavy = animSuffix === 'attack3';
      ox = facing * (heavy ? 11 : 7) * pulse;
      oy = -(heavy ? 3 : 2) * pulse;
      sx = baseScale * (1 + (heavy ? 0.12 : 0.08) * pulse);
      sy = baseScale * (1 - (heavy ? 0.06 : 0.04) * pulse);
      angle = facing * (heavy ? 13 : 8) * pulse;
    } else if (animSuffix === 'magic') {
      oy = -4;
      sx = baseScale * 0.95;
      sy = baseScale * 1.08;
    } else if (animSuffix === 'slide') {
      sx = baseScale * 1.2;
      sy = baseScale * 0.72;
      angle = -facing * 20;
    } else if (animSuffix === 'guard') {
      sx = baseScale * 1.06;
      sy = baseScale * 0.91;
      angle = -facing * 5;
    } else if (animSuffix === 'walk') {
      if (isFloating) {
        oy = Math.sin(t * 5.6) * 4 - 3;
        angle = facing * 4;
      } else {
        const stride = t * 11.5;
        const hop = Math.abs(Math.sin(stride));
        oy = -hop * 5.2;
        angle = facing * (3 + Math.sin(stride) * 3.2);
        sx = baseScale * (1 + (1 - hop) * 0.03);
        sy = baseScale * (1 - (1 - hop) * 0.035);
      }
    } else {
      const breath = Math.sin(t * 3.4);
      oy = isFloating ? Math.sin(t * 4.2) * 4 - 4 : 0;
      sx = baseScale * (1 - breath * 0.015);
      sy = baseScale * (1 + breath * 0.024);
    }

    sprite.setPosition(Math.round(x + ox), Math.round(groundY - z + oy));
    sprite.setScale(sx, sy);
    sprite.setAngle(angle);
  }

  public interpolate(dtSec: number): void {
    this.animTime += dtSec;
    const lerp = Math.min(1, dtSec * 19);

    for (const p of this.players.values()) {
      if (Math.hypot(p.targetX - p.x, p.targetGroundY - p.groundY) > 180) {
        p.x = p.targetX;
        p.groundY = p.targetGroundY;
        p.z = p.targetZ;
      } else {
        p.x += (p.targetX - p.x) * lerp;
        p.groundY += (p.targetGroundY - p.groundY) * lerp;
        p.z += (p.targetZ - p.z) * lerp;
      }
      p.sprite.setFlipX(p.facing !== p.defaultFacing);
      if (p.isSingleFrame) {
        this.applySingleFramePuppetMotion(
          p.sprite,
          p.x,
          p.groundY,
          p.z,
          p.facing,
          p.baseScale,
          p.animSuffix,
          p.phase,
          false,
          !p.alive || p.knockdown
        );
      } else {
        p.sprite.setPosition(Math.round(p.x), Math.round(p.groundY - p.z));
        p.sprite.setAngle((!p.alive || p.knockdown) && p.z <= 2 ? (p.facing > 0 ? -70 : 70) : 0);
      }
      p.sprite.setDepth(p.groundY + 10);
      const zRatio = Phaser.Math.Clamp(1 - p.z / 280, 0.35, 1);
      p.shadow
        .setPosition(Math.round(p.x), Math.round(p.groundY))
        .setScale(1.05 * zRatio)
        .setDepth(p.groundY - 1);
      p.tagText
        .setPosition(Math.round(p.x), Math.round(p.groundY - p.z - Math.max(88, p.displayHeight + 12)))
        .setDepth(p.groundY + 22);
    }

    for (const e of this.enemies.values()) {
      if (Math.hypot(e.targetX - e.x, e.targetGroundY - e.groundY) > 180) {
        e.x = e.targetX;
        e.groundY = e.targetGroundY;
        e.z = e.targetZ;
      } else {
        e.x += (e.targetX - e.x) * lerp;
        e.groundY += (e.targetGroundY - e.groundY) * lerp;
        e.z += (e.targetZ - e.z) * lerp;
      }
      e.sprite.setFlipX(e.facing !== e.defaultFacing);
      if (e.isSingleFrame) {
        this.applySingleFramePuppetMotion(
          e.sprite,
          e.x,
          e.groundY,
          e.z,
          e.facing,
          e.baseScale,
          e.animSuffix,
          e.phase,
          e.isFloating,
          e.knockdown
        );
      } else {
        e.sprite.setPosition(Math.round(e.x), Math.round(e.groundY - e.z));
        e.sprite.setAngle(e.knockdown && e.z <= 2 ? (e.facing > 0 ? -70 : 70) : 0);
      }
      e.sprite.setDepth(e.groundY + 10);
      const zRatio = Phaser.Math.Clamp(1 - e.z / 280, 0.35, 1);
      e.shadow
        .setPosition(Math.round(e.x), Math.round(e.groundY))
        .setScale(zRatio)
        .setDepth(e.groundY - 1);

      const bx = Math.round(e.x);
      const by = Math.round(e.groundY - e.z - (e.isSingleFrame ? e.displayHeight + 8 : 84));
      e.hpBg.setPosition(bx, by).setDepth(e.groundY + 30);
      e.hpTrail.setPosition(bx - e.barFillW / 2, by).setDepth(e.groundY + 31);
      e.hpFill.setPosition(bx - e.barFillW / 2, by).setDepth(e.groundY + 32);
    }

    if (this.boss) {
      const b = this.boss;
      if (Math.hypot(b.targetX - b.x, b.targetGroundY - b.groundY) > 220) {
        b.x = b.targetX;
        b.groundY = b.targetGroundY;
        b.z = b.targetZ;
      } else {
        b.x += (b.targetX - b.x) * lerp;
        b.groundY += (b.targetGroundY - b.groundY) * lerp;
        b.z += (b.targetZ - b.z) * lerp;
      }
      b.sprite.setFlipX(b.facing !== b.defaultFacing);
      if (b.isSingleFrame) {
        this.applySingleFramePuppetMotion(
          b.sprite,
          b.x,
          b.groundY,
          b.z,
          b.facing,
          b.baseScale,
          b.animSuffix,
          b.phase,
          false,
          false
        );
      } else {
        b.sprite.setPosition(Math.round(b.x), Math.round(b.groundY - b.z));
      }
      b.sprite.setDepth(b.groundY + 12);
      b.shadow.setPosition(Math.round(b.x), Math.round(b.groundY)).setDepth(b.groundY - 1);
    }

    for (const pr of this.projectiles.values()) {
      pr.x += (pr.targetX - pr.x) * Math.min(1, dtSec * 28);
      pr.groundY += (pr.targetGroundY - pr.groundY) * Math.min(1, dtSec * 28);
      pr.z += (pr.targetZ - pr.z) * Math.min(1, dtSec * 28);
      pr.sprite.setPosition(Math.round(pr.x), Math.round(pr.groundY - pr.z)).setDepth(pr.groundY + 12);
      pr.shadow.setPosition(Math.round(pr.x), Math.round(pr.groundY)).setDepth(pr.groundY - 1);
    }

    for (const pk of this.pickups.values()) {
      pk.x += (pk.targetX - pk.x) * lerp;
      pk.groundY += (pk.targetGroundY - pk.groundY) * lerp;
      pk.z += (pk.targetZ - pk.z) * lerp;
      const py = Math.round(pk.groundY - pk.z);
      pk.sprite.setPosition(Math.round(pk.x), py).setDepth(pk.groundY + 8);
      pk.shadow.setPosition(Math.round(pk.x), Math.round(pk.groundY)).setDepth(pk.groundY - 1);
      pk.glow?.setPosition(Math.round(pk.x), py - 16).setDepth(pk.groundY + 7);
    }
  }

  private resolveRemoteAnimKey(spriteTexKey: string, rawAnimKey?: string): string | null {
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
          puppet.tagText.destroy();
        }
        const cls = CLASS_MAP[ps.classId] ?? CLASS_MAP.paladin;
        const shadow = this.scene.add.image(ps.x, ps.groundY, 'fx_shadow').setScale(1.05).setAlpha(0.75);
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
          tagText,
          baseScale: resolvedHero.scale,
          isSingleFrame: resolvedHero.isSingleFrame,
          defaultFacing: resolvedHero.defaultFacing,
          displayHeight: resolvedHero.displayHeight,
          animSuffix: 'idle',
          phase: Math.random() * Math.PI * 2,
          targetX: ps.x,
          targetGroundY: ps.groundY,
          targetZ: ps.z,
          x: ps.x,
          groundY: ps.groundY,
          z: ps.z,
          facing: ps.facing,
          alive: ps.alive,
          knockdown: ps.knockdown,
        };
        this.players.set(ps.slot, puppet);
      }

      puppet.targetX = ps.x;
      puppet.targetGroundY = ps.groundY;
      puppet.targetZ = ps.z;
      puppet.facing = ps.facing;
      puppet.alive = ps.alive;
      puppet.knockdown = ps.knockdown;
      puppet.animSuffix = this.extractAnimSuffix(ps.animKey);

      if (!puppet.isSingleFrame) {
        const targetAnim = this.resolveRemoteAnimKey(puppet.sprite.texture.key, ps.animKey);
        if (targetAnim && this.scene.anims.exists(targetAnim)) {
          if (puppet.sprite.anims.currentAnim?.key !== targetAnim) {
            puppet.sprite.play(targetAnim, true);
          }
        }
      }

      if (ps.hitFlash) {
        puppet.sprite.setTintFill(0xffffff);
      } else if (!ps.alive) {
        puppet.sprite.setTint(0x6e5466);
      } else {
        puppet.sprite.clearTint();
      }
      puppet.sprite.setAlpha(!ps.alive ? 0.55 : ps.invuln ? 0.65 : 1);

      const isMe = ps.slot === mySlot;
      const baseTag = ps.slot === 0 ? 'P1 ★' : `P${ps.slot + 1}`;
      const suffix = !ps.alive ? ' [DOWN]' : ps.ringOpen ? ' [RING]' : isMe ? ' (나)' : '';
      puppet.tagText.setText(`${baseTag}${suffix}`);
    }

    for (const [slot, puppet] of Array.from(this.players.entries())) {
      if (!seen.has(slot)) {
        puppet.sprite.destroy();
        puppet.shadow.destroy();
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
        puppet = {
          id: es.id,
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
          isFloating: es.type === 'wraith' || es.type === 'blood_bat',
          animSuffix: 'idle',
          phase: Math.random() * Math.PI * 2,
          targetX: es.x,
          targetGroundY: es.groundY,
          targetZ: es.z,
          x: es.x,
          groundY: es.groundY,
          z: es.z,
          facing: es.facing,
          knockdown: es.knockdown,
        };
        this.enemies.set(es.id, puppet);
      }

      puppet.targetX = es.x;
      puppet.targetGroundY = es.groundY;
      puppet.targetZ = es.z;
      puppet.facing = es.facing;
      puppet.knockdown = es.knockdown;
      puppet.animSuffix = this.extractAnimSuffix(es.animKey);

      if (!puppet.isSingleFrame) {
        const targetAnim = this.resolveRemoteAnimKey(puppet.sprite.texture.key, es.animKey);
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
        puppet.hpBg.destroy();
        puppet.hpTrail.destroy();
        puppet.hpFill.destroy();
        this.enemies.delete(id);
      }
    }
  }

  private syncBoss(bs: NetBossState | null): void {
    if (!bs || !bs.alive) {
      if (this.boss) {
        this.boss.sprite.destroy();
        this.boss.shadow.destroy();
        this.boss = null;
      }
      return;
    }
    const resolvedBoss = resolveFighterSprite(this.scene, `enemy_${bs.type}`);
    if (!this.boss || this.boss.type !== bs.type) {
      if (this.boss) {
        this.boss.sprite.destroy();
        this.boss.shadow.destroy();
      }
      const shadow = this.scene.add.image(bs.x, bs.groundY, 'fx_shadow').setScale(1.55).setAlpha(0.78);
      const sprite = this.scene.add
        .sprite(bs.x, bs.groundY - bs.z, resolvedBoss.textureKey, 0)
        .setOrigin(resolvedBoss.originX, resolvedBoss.originY)
        .setScale(resolvedBoss.scale);
      this.boss = {
        type: bs.type,
        sprite,
        shadow,
        baseScale: resolvedBoss.scale,
        isSingleFrame: resolvedBoss.isSingleFrame,
        defaultFacing: resolvedBoss.defaultFacing,
        animSuffix: 'idle',
        phase: Math.random() * Math.PI * 2,
        targetX: bs.x,
        targetGroundY: bs.groundY,
        targetZ: bs.z,
        x: bs.x,
        groundY: bs.groundY,
        z: bs.z,
        facing: bs.facing,
      };
    }

    this.boss.targetX = bs.x;
    this.boss.targetGroundY = bs.groundY;
    this.boss.targetZ = bs.z;
    this.boss.facing = bs.facing;
    this.boss.animSuffix = this.extractAnimSuffix(bs.animKey);
    if (!this.boss.isSingleFrame) {
      const bossAnim = this.resolveRemoteAnimKey(this.boss.sprite.texture.key, bs.animKey);
      if (bossAnim && this.scene.anims.exists(bossAnim)) {
        if (this.boss.sprite.anims.currentAnim?.key !== bossAnim) {
          this.boss.sprite.play(bossAnim, true);
        }
      }
    }
    if (bs.hitFlash) this.boss.sprite.setTintFill(0xffffff);
    else if (bs.stun) this.boss.sprite.setTint(0xffe680);
    else this.boss.sprite.clearTint();
    this.boss.sprite.setAlpha(bs.invuln ? 0.6 : 1);
  }

  private syncProjectiles(list: NetProjectileState[]): void {
    const seen = new Set<number>();
    for (const pr of list) {
      seen.add(pr.id);
      let puppet = this.projectiles.get(pr.id);
      if (!puppet) {
        const tex = PROJ_TEX_MAP[pr.kind] ?? 'proj_dagger';
        const shadow = this.scene.add.image(pr.x, pr.groundY, 'fx_shadow').setScale(0.45).setAlpha(0.5);
        const sprite = this.scene.add.sprite(pr.x, pr.groundY - pr.z, tex);
        sprite.setFlipX(pr.vx < 0);
        if (pr.kind === 'boss_shockwave' || pr.kind === 'lava_wave') sprite.setScale(1.48);
        else if (pr.kind === 'eclipse_slash') sprite.setScale(1.52);
        else if (pr.kind === 'blood_wave') sprite.setScale(1.35);
        else if (pr.kind === 'soul_orb' || pr.kind === 'magma_orb' || pr.kind === 'holy_orb') sprite.setScale(1.24);
        puppet = {
          id: pr.id,
          sprite,
          shadow,
          targetX: pr.x,
          targetGroundY: pr.groundY,
          targetZ: pr.z,
          x: pr.x,
          groundY: pr.groundY,
          z: pr.z,
        };
        this.projectiles.set(pr.id, puppet);
      }
      puppet.targetX = pr.x;
      puppet.targetGroundY = pr.groundY;
      puppet.targetZ = pr.z;
      puppet.sprite.setAngle(pr.angle);
    }

    for (const [id, puppet] of Array.from(this.projectiles.entries())) {
      if (!seen.has(id)) {
        puppet.sprite.destroy();
        puppet.shadow.destroy();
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
        let fallbackKey = 'pickup_gold';
        if (pk.type === 'weapon' && pk.weaponId) {
          fallbackKey = WEAPON_MAP[pk.weaponId]?.iconKey ?? 'icon_weapon_storm';
        } else if (pk.type === 'meat') fallbackKey = 'pickup_meat';
        else if (pk.type === 'scroll') fallbackKey = 'pickup_scroll';
        else if (pk.type === 'dagger_pack') fallbackKey = 'pickup_dagger_pack';
        else if (pk.type === 'holy_water_pack') fallbackKey = 'pickup_holy_water_pack';

        const resolvedPickup = resolvePickupVisual(this.scene, pk.type, fallbackKey, pk.type === 'weapon' ? 1.2 : 1.0);
        const shadow = this.scene.add
          .image(pk.x, pk.groundY, 'fx_shadow')
          .setScale(pk.type === 'weapon' ? 0.66 : 0.54)
          .setAlpha(0.74);
        let glow: Phaser.GameObjects.Arc | undefined;
        if (pk.type === 'weapon' && pk.weaponId) {
          const wDef = WEAPON_MAP[pk.weaponId];
          glow = this.scene.add
            .circle(pk.x, pk.groundY - pk.z - 16, 22, wDef.rarityColor, 0.28)
            .setStrokeStyle(2, wDef.rarityColor, 0.85);
        }
        const sprite = this.scene.add
          .image(pk.x, pk.groundY - pk.z, resolvedPickup.textureKey)
          .setOrigin(resolvedPickup.originX, resolvedPickup.originY)
          .setScale(resolvedPickup.scale);
        puppet = {
          id: pk.id,
          sprite,
          shadow,
          glow,
          targetX: pk.x,
          targetGroundY: pk.groundY,
          targetZ: pk.z,
          x: pk.x,
          groundY: pk.groundY,
          z: pk.z,
        };
        this.pickups.set(pk.id, puppet);
      }
      puppet.targetX = pk.x;
      puppet.targetGroundY = pk.groundY;
      puppet.targetZ = pk.z;
    }

    for (const [id, puppet] of Array.from(this.pickups.entries())) {
      if (!seen.has(id)) {
        puppet.sprite.destroy();
        puppet.shadow.destroy();
        puppet.glow?.destroy();
        this.pickups.delete(id);
      }
    }
  }

  private syncZones(list: NetZoneState[], map: Map<number, Phaser.GameObjects.Graphics>, isSanctuary: boolean): void {
    const seen = new Set<number>();
    for (const z of list) {
      seen.add(z.id);
      let gfx = map.get(z.id);
      if (!gfx) {
        gfx = this.scene.add.graphics().setDepth(z.groundY - 2);
        map.set(z.id, gfx);
      }
      gfx.clear();
      const alpha = Math.min(1, z.lifeMs / 700);
      if (isSanctuary) {
        gfx.fillStyle(0x9b52ff, 0.22 * alpha);
        gfx.fillEllipse(z.x, z.groundY, 252, 116);
        gfx.lineStyle(2.5, 0xffe066, 0.88 * alpha);
        gfx.strokeEllipse(z.x, z.groundY, 252, 116);
      } else {
        gfx.fillStyle(0x1f7ae0, 0.36 * alpha);
        gfx.fillEllipse(z.x, z.groundY, 136, 60);
        gfx.lineStyle(2, 0x62d9ff, 0.8 * alpha);
        gfx.strokeEllipse(z.x, z.groundY, 118, 48);
      }
    }
    for (const [id, gfx] of Array.from(map.entries())) {
      if (!seen.has(id)) {
        gfx.destroy();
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
      const color = this.getStrikeColor(st.style);
      gfx.clear();
      gfx.fillStyle(color.fill, 0.18 + 0.28 * st.progress);
      gfx.fillEllipse(st.x, st.groundY, st.radiusX * 2, st.radiusY * 1.35);
      gfx.lineStyle(2.5, color.line, 0.92);
      gfx.strokeEllipse(
        st.x,
        st.groundY,
        st.radiusX * 2 * (1.15 - st.progress * 0.2),
        st.radiusY * 1.35 * (1.15 - st.progress * 0.2)
      );
    }
    for (const [id, gfx] of Array.from(this.strikes.entries())) {
      if (!seen.has(id)) {
        gfx.destroy();
        this.strikes.delete(id);
      }
    }
  }

  private getStrikeColor(style: TelegraphStrikeStyle): { fill: number; line: number } {
    if (style === 'cursed_bolt') return { fill: 0x26e0ff, line: 0x9b6bff };
    if (style === 'blood_drain') return { fill: 0xc90e3a, line: 0xffd066 };
    if (style === 'molten_drop') return { fill: 0xff4a14, line: 0xffd052 };
    if (style === 'eclipse_meteor') return { fill: 0x8c14c8, line: 0xffd466 };
    return { fill: 0xff1e42, line: 0xff5e78 };
  }

  private replayEvent(ev: NetVfxEvent): void {
    switch (ev.t) {
      case 'float':
        this.hooks.onFloatingText(ev.x, ev.y, ev.text, ev.color, ev.size);
        break;
      case 'sparks':
        this.hooks.onHitSparks(ev.x, ev.y, ev.color, ev.count);
        break;
      case 'ring':
        this.hooks.onRingBurst(ev.x, ev.y, ev.radius, ev.color, ev.dur);
        break;
      case 'pillar':
        this.hooks.onPillar(ev.x, ev.gy, ev.w, ev.inner, ev.outer, ev.dur);
        break;
      case 'shock':
        this.hooks.onShockwave(ev.x, ev.gy, ev.rx, ev.ry, ev.color, ev.dur);
        break;
      case 'slash':
        this.hooks.onSlashVfx(ev.x, ev.gy, ev.z, ev.facing, ev.weaponId, ev.style, ev.classId);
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
    }
  }

  public destroy(): void {
    for (const p of this.players.values()) {
      p.sprite.destroy();
      p.shadow.destroy();
      p.tagText.destroy();
    }
    for (const e of this.enemies.values()) {
      e.sprite.destroy();
      e.shadow.destroy();
      e.hpBg.destroy();
      e.hpTrail.destroy();
      e.hpFill.destroy();
    }
    if (this.boss) {
      this.boss.sprite.destroy();
      this.boss.shadow.destroy();
      this.boss = null;
    }
    for (const pr of this.projectiles.values()) {
      pr.sprite.destroy();
      pr.shadow.destroy();
    }
    for (const pk of this.pickups.values()) {
      pk.sprite.destroy();
      pk.shadow.destroy();
      pk.glow?.destroy();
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
