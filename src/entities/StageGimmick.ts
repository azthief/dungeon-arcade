import Phaser from 'phaser';
import {
  GimmickPlacement,
  RegularEnemyType,
  StageGimmickType,
  StageMechanicType,
  WaveGimmickEvent,
} from '../types/game';
import { BONE_ROCK, boneHits, bonePath, cryptView, type BonePath, type CryptHero } from '../systems/Catacombs';
import { Rockfall } from '../graphics/Rockfall';
import { FoundryBelt } from '../graphics/FoundryMachinery';
import type { NetGimmickState, NetRockfall, NetStageOverlay } from '../net/CoopProtocol';
import { Player } from './Player';
import { Enemy } from './Enemy';
import { StageHazard } from './StageHazard';
import { fixtureParts, hangingFixture, drawChain } from '../graphics/StageFixtures';
import { SUN_BELL_ID, SUN_BELL_RING_COOLDOWN_MS } from '../systems/SunBellRitual';
import { soundEngine } from '../audio/SoundEngine';

const fixtureLights: Record<StageGimmickType, number> = {
  cathedral_bell: 0xffb736, soul_brazier: 0x43efff, blood_altar: 0xff2946,
  steam_valve: 0x46caff, lightning_rod: 0x75defe, chandelier_drop: 0xffbb53,
};

export interface StageGimmickCallbacks {
  onHitEnemiesInRadius: (
    x: number,
    groundY: number,
    rx: number,
    ry: number,
    damage: number,
    knockX: number,
    launchZ: number,
    color: number,
    undeadMult?: number,
    stunMs?: number,
    inflictsBurn?: boolean
  ) => void;
  onHitPlayer: (
    player: Player,
    damage: number,
    sourceX: number,
    knockX: number,
    launchZ: number,
    magic?: boolean,
    unblockable?: boolean
  ) => void;
  onSpawnReinforcement: (type: RegularEnemyType, x: number, groundY: number) => void;
  onSuppressHazardsNear: (x: number, radius: number, durationMs: number) => void;
  onFloatingText: (x: number, y: number, text: string, color: string, size?: string) => void;
  onBanner: (text: string, color: string, durationMs?: number) => void;
  onCameraShake: (durationMs: number, intensity: number) => void;
  onRingBurst: (x: number, y: number, radius: number, color: number, durationMs?: number) => void;
  onAddScore: (pts: number) => void;
  onBellRing: (gimmick: StageGimmickObject) => boolean;
  onBoneCrossing?: (rock: { x: number; y: number }) => boolean;
  onSunBellRing?: (gimmick: StageGimmickObject) => void;
  isSunBellAwakened?: () => boolean;
  onSunSafeZoneBuff?: (player: Player) => void;
  onSunEclipseDamageBoss?: (damage: number) => void;
}

/**
 * Interactive stage gimmick objects that break up uniform belt-scrolling combat:
 * - cathedral_bell (Stage 1): Ring with an attack to send a golden sonic wave stunning undead!
 * - soul_brazier (Stage 2A): Ignite in the dark catacombs to illuminate the area & weaken nearby wraiths!
 * - blood_altar (Stage 2B): Destructible crimson ritual altar that spawns/buffs foes until shattered!
 * - chandelier_drop (Stage 2B): Attackable chain anchor that drops a fiery chandelier directly onto enemies!
 * - steam_valve (Stage 3): Strike to blast cooling steam stunning foes & suppressing nearby lava geysers!
 * - lightning_rod (Stage 4): Strike to discharge chained storm lightning onto nearby enemies!
 */
export class StageGimmickObject {
  public readonly id: string;
  public readonly type: StageGimmickType;
  public readonly x: number;
  public readonly groundY: number;
  public readonly labelKo: string;
  public hp: number;
  public maxHp: number;
  public active = true;
  public activated = false; // e.g., lit brazier or dropped chandelier
  public destroyed = false;

  private cooldownMs = 0;
  private pulseTime = 0;
  private hitFlashMs = 0;
  private summonTimerMs = 5600;
  private gfx: Phaser.GameObjects.Graphics;
  private topGfx: Phaser.GameObjects.Graphics;
  private parts: ReturnType<typeof fixtureParts>;
  private lamp?: Phaser.GameObjects.Image;
  private readonly partScale: { x: number; y: number };
  private readonly glow: Phaser.GameObjects.Image;
  private labelTxt: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, def: GimmickPlacement) {
    this.id = def.id;
    this.type = def.type;
    this.x = def.x;
    this.groundY = def.groundY;
    this.maxHp = def.maxHp ?? (def.type === 'blood_altar' ? 140 : 1);
    this.hp = this.maxHp;

    const defaultLabels: Record<StageGimmickType, string> = {
      cathedral_bell: '[타격] 성당 종 (언데드 스턴)',
      soul_brazier: '[타격] 꺼진 화로 (점화)',
      blood_altar: '적월의 제단 [파괴 목표]',
      chandelier_drop: '[타격] 샹들리에 사슬',
      steam_valve: '[타격] 냉각 증기 밸브',
      lightning_rod: '[타격] 피뢰침 방전',
    };
    this.labelKo = def.labelKo ?? defaultLabels[def.type];

    this.gfx = scene.add.graphics().setDepth(this.groundY - 2);
    this.parts = fixtureParts(scene, this.type, this.x, this.groundY);
    const { part } = this.parts;
    this.partScale = { x: part.scaleX, y: part.scaleY };
    const centerY = part.y + (this.type === 'cathedral_bell' ? 28 : this.type === 'soul_brazier' ? -10 : 0);
    this.glow = scene.add.image(this.x, centerY, 'fx_soft_glow')
      .setDepth(this.groundY + 1)
      .setTint(fixtureLights[this.type])
      .setDisplaySize(87, 87)
      .setBlendMode(Phaser.BlendModes.ADD);
    if (this.type === 'chandelier_drop') {
      this.lamp = hangingFixture(scene, false, this.x + 110, this.groundY - 180, this.groundY + 1);
    }
    this.topGfx = scene.add.graphics().setDepth(this.groundY + 24);
    this.labelTxt = scene.add
      .text(this.x, this.groundY - (this.type === 'blood_altar' ? 128 : 121), this.labelKo, {
        fontSize: '11px',
        fontStyle: 'bold',
        color: this.type === 'blood_altar' ? '#ff8fa3' : '#ffe89c',
        stroke: '#120718',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(this.groundY + 28)
      .setVisible(this.type === 'blood_altar');
    this.draw();
  }

  public getNetState(idx: number): NetGimmickState {
    return {
      idx, hp: this.hp, active: this.active, activated: this.activated,
      brazier: this.type === 'soul_brazier' ? [this.x, this.groundY] : undefined,
      cooldownMs: Math.round(this.cooldownMs), hitFlashMs: Math.round(this.hitFlashMs),
    };
  }

  // Guests animate the host's state without spawning enemies or applying damage.
  public applyNetVisual(state: NetGimmickState, dtSec: number, playerX: number): void {
    if (!this.active) return;
    this.hp = state.hp;
    if (!state.active) {
      this.destroyed = true;
      this.destroy();
      return;
    }
    this.pulseTime += dtSec;
    this.cooldownMs = state.cooldownMs;
    this.hitFlashMs = state.hitFlashMs;
    if (this.type === 'soul_brazier' && state.activated && !this.activated) {
      this.labelTxt.setText('성화 점화됨').setColor('#7ef4ff');
    }
    this.activated = state.activated;
    this.updateLabel(Math.abs(this.x - playerX));
    this.draw();
  }

  public setBellLabel(text: string, color = '#ffe878'): void {
    this.labelTxt.setText(text).setColor(color);
  }

  public isAttackable(left = -Infinity, right = Infinity): boolean {
    if (!this.active || this.destroyed) return false;
    // Rooms three and four meet at their far ends. Don't let a swing or
    // projectile light the neighbouring crypt through a locked boundary.
    if (this.type === 'soul_brazier' && (this.activated || this.x < left || this.x > right)) return false;
    if (this.type === 'chandelier_drop' && this.activated) return false;
    if (this.cooldownMs > 0) return false;
    return true;
  }

  public isObjectiveAlive(): boolean {
    return this.type === 'blood_altar' && this.active && !this.destroyed;
  }

  public getHitRadius(): { rx: number; ry: number } {
    if (this.type === 'blood_altar') return { rx: 42, ry: 34 };
    if (this.type === 'cathedral_bell') return { rx: 46, ry: 38 };
    return { rx: 38, ry: 32 };
  }

  public onHitByPlayer(damage: number, cb: StageGimmickCallbacks): boolean {
    if (!this.isAttackable()) return false;
    this.hitFlashMs = 130;

    if (this.type === 'cathedral_bell') {
      if (this.id === SUN_BELL_ID && cb.onSunBellRing) {
        const alreadyAwakened = cb.isSunBellAwakened?.() ?? false;
        this.cooldownMs = alreadyAwakened ? 5500 : SUN_BELL_RING_COOLDOWN_MS;
        soundEngine.playGoChime();
        soundEngine.playBossSlam();
        cb.onCameraShake(260, 0.011);
        cb.onRingBurst(this.x, this.groundY - 46, 380, 0xffe678, 560);
        cb.onHitEnemiesInRadius(this.x, this.groundY, 440, 180, 28, 135, 120, 0xffe27a, 1.85, 2200);
        cb.onSunBellRing(this);
        return true;
      }
      this.cooldownMs = 7500;
      soundEngine.playGoChime();
      soundEngine.playBossSlam();
      cb.onCameraShake(260, 0.011);
      cb.onRingBurst(this.x, this.groundY - 46, 360, 0xffe27a, 520);
      const charged = cb.onBellRing(this);
      cb.onFloatingText(this.x, this.groundY - 105, charged ? '종소리! 아군 전원 일식 +1칸' : '성당 종 울림! 언데드 전원 경직!', '#ffe680', '16px');
      cb.onHitEnemiesInRadius(this.x, this.groundY, 440, 180, 26, 130, 120, 0xffe27a, 1.8, 2200);
      cb.onAddScore(200);
      return true;
    }

    if (this.type === 'soul_brazier') {
      this.activated = true;
      soundEngine.playHolyWater();
      cb.onRingBurst(this.x, this.groundY - 32, 180, 0x5cf2ff, 420);
      const effect = this.id.startsWith('chapel-') ? '주변 함정 봉쇄!' : '시야 회복!';
      cb.onFloatingText(this.x, this.groundY - 95, '성화 점화! ' + effect, '#7ef4ff', '16px');
      cb.onHitEnemiesInRadius(this.x, this.groundY, 210, 110, 22, 160, 140, 0x5cf2ff, 1.5, 1100, true);
      cb.onAddScore(250);
      this.labelTxt.setText('성화 점화됨').setColor('#7ef4ff');
      return true;
    }

    if (this.type === 'blood_altar') {
      const dealt = Math.max(12, Math.round(damage));
      this.hp = Math.max(0, this.hp - dealt);
      soundEngine.playHit(true);
      cb.onFloatingText(this.x, this.groundY - 96, `-${dealt}`, '#ff809a', '17px');
      cb.onCameraShake(90, 0.004);
      if (this.hp <= 0) {
        this.destroyed = true;
        this.active = false;
        soundEngine.playBossSlam();
        cb.onCameraShake(280, 0.012);
        cb.onRingBurst(this.x, this.groundY - 34, 150, 0xff3b68, 440);
        cb.onFloatingText(this.x, this.groundY - 110, '적월의 제단 파괴!', '#ffe27a', '18px');
        cb.onHitEnemiesInRadius(this.x, this.groundY, 200, 95, 28, 190, 170, 0xff426e, 1.2, 900);
        cb.onAddScore(500);
        this.labelTxt.setVisible(false);
        this.glow.setVisible(false);
        this.parts.base.setVisible(false);
        this.parts.part.setVisible(false);
        this.gfx.clear();
        this.topGfx.clear();
      }
      return true;
    }

    if (this.type === 'chandelier_drop') {
      this.activated = true;
      this.cooldownMs = 9500;
      soundEngine.playBossSlam();
      cb.onCameraShake(300, 0.013);
      cb.onRingBurst(this.x + 110, this.groundY, 155, 0xffae42, 460);
      cb.onFloatingText(this.x + 110, this.groundY - 95, '샹들리에 낙하 강타!', '#ffd266', '17px');
      cb.onHitEnemiesInRadius(this.x + 110, this.groundY, 165, 95, 68, 220, 240, 0xff9a36, 1.35, 1300, true);
      cb.onAddScore(300);
      this.labelTxt.setText('재장전 중...').setColor('#b89a8c');
      return true;
    }

    if (this.type === 'steam_valve') {
      this.cooldownMs = 7000;
      soundEngine.playHolyWater();
      cb.onCameraShake(200, 0.008);
      cb.onRingBurst(this.x, this.groundY - 24, 240, 0x9ef0ff, 440);
      cb.onSuppressHazardsNear(this.x, 380, 6500);
      cb.onFloatingText(this.x, this.groundY - 96, '냉각 증기 분출! 용암 억제 & 적 경직!', '#9ef0ff', '15px');
      cb.onHitEnemiesInRadius(this.x, this.groundY, 270, 125, 24, 240, 140, 0x9ef0ff, 1.0, 1700);
      cb.onAddScore(220);
      return true;
    }

    if (this.type === 'lightning_rod') {
      this.cooldownMs = 6800;
      soundEngine.playLightning();
      cb.onCameraShake(240, 0.01);
      cb.onRingBurst(this.x, this.groundY - 40, 310, 0x7ef2ff, 450);
      cb.onFloatingText(this.x, this.groundY - 102, '피뢰침 과부하 방전!', '#9cf4ff', '16px');
      cb.onHitEnemiesInRadius(this.x, this.groundY, 340, 150, 44, 175, 190, 0x7ef2ff, 1.25, 1350);
      cb.onAddScore(280);
      return true;
    }

    return false;
  }

  public update(
    dtSec: number,
    players: Player[],
    activeWaveEnemiesCount: number,
    waveActive: boolean,
    arenaMinX: number,
    arenaMaxX: number,
    cb: StageGimmickCallbacks
  ): void {
    if (!this.active || this.destroyed) return;
    const dtMs = dtSec * 1000;
    this.pulseTime += dtSec;
    if (this.hitFlashMs > 0) this.hitFlashMs = Math.max(0, this.hitFlashMs - dtMs);

    if (this.cooldownMs > 0) {
      this.cooldownMs = Math.max(0, this.cooldownMs - dtMs);
      if (this.cooldownMs <= 0 && this.type === 'chandelier_drop') {
        this.activated = false;
        this.labelTxt.setText(this.labelKo).setColor('#ffe89c');
      }
    }

    // Blood Altar periodically summons reinforcements while active inside an active wave
    if (this.type === 'blood_altar' && waveActive && this.x >= arenaMinX && this.x <= arenaMaxX) {
      this.summonTimerMs -= dtMs;
      if (this.summonTimerMs <= 0) {
        this.summonTimerMs = 6200;
        if (activeWaveEnemiesCount < 6) {
          const spawnType: RegularEnemyType = Math.random() < 0.5 ? 'blood_bat' : 'cultist';
          const sx = Phaser.Math.Clamp(this.x + (Math.random() < 0.5 ? -56 : 56), arenaMinX + 40, arenaMaxX - 40);
          const sy = Phaser.Math.Clamp(this.groundY + (Math.random() * 44 - 22), 348, 464);
          cb.onRingBurst(sx, sy - 16, 48, 0xff2e5c, 340);
          cb.onSpawnReinforcement(spawnType, sx, sy);
          cb.onFloatingText(this.x, this.groundY - 94, '제단 소환!', '#ff6e8e', '14px');
        }
      }
    }

    // Auto-hint distance check for clean UI
    const nearestDist = players.reduce((best, p) => (p.alive ? Math.min(best, Math.abs(p.x - this.x)) : best), Infinity);
    this.updateLabel(nearestDist);
    this.draw();
  }

  public avoidCrest(x: number, y: number): void {
    if (this.type !== 'chandelier_drop') return;
    const overlap = Math.abs(x - this.x) < 135 && Math.abs(y - (this.groundY - 121)) < 30;
    if (overlap) this.labelTxt.setY(this.groundY - 175);
  }

  private updateLabel(nearestDist: number): void {
    if (this.type === 'chandelier_drop') this.labelTxt.setY(this.groundY - 121);
    const showLabel = this.type === 'blood_altar' || nearestDist < 360;
    this.labelTxt.setVisible(showLabel);
    if (showLabel && this.type !== 'soul_brazier' && this.type !== 'blood_altar') {
      if (this.cooldownMs > 0) {
        this.labelTxt.setText(`재충전 ${(this.cooldownMs / 1000).toFixed(1)}s`).setColor('#b8a5b8');
      } else {
        this.labelTxt.setText(this.labelKo).setColor('#ffe89c');
      }
    }
  }

  private draw(): void {
    this.gfx.clear();
    this.topGfx.clear();
    const { x, groundY: y, pulseTime: t } = this;
    const pulse = 0.65 + 0.35 * Math.sin(t * 5.2);
    const ready = this.cooldownMs <= 0;
    const part = this.parts.part;
    const strength = this.type === 'soul_brazier' ? (this.activated ? 0.96 : 0.16) : ready ? 0.48 : 0.08;
    this.glow.setAlpha(this.hitFlashMs > 0 ? 1 : strength * pulse);
    part.setTint(ready ? (this.type === 'chandelier_drop' ? 0xffb974 : 0xffffff) : 0x858394);
    if (this.hitFlashMs > 0) part.setTintFill(0xfff5ca);

    // Ground the painted objects without scaling their shadows with the moving parts.
    const width = this.parts.base.displayWidth;
    this.gfx.fillStyle(0x0a0514, 0.52).fillEllipse(x, y + 2, width, 12);
    if (this.type === 'cathedral_bell') {
      // Swing from the upper loop after a strike and settle under gravity.
      const elapsed = (7500 - this.cooldownMs) / 1000;
      part.setRotation(Math.sin(t * 2.4) * 0.045 + 0.47 * Math.sin(elapsed * 13) * Math.exp(-elapsed * 0.88));
      if (ready) {
        const sx = x - 11 + Math.sin(t * 2) * 2;
        this.topGfx.lineStyle(1.2, 0xfff9cb, pulse).lineBetween(sx - 5, y - 50, sx + 5, y - 50);
        this.topGfx.lineBetween(sx, y - 56, sx, y - 44);
      }
    } else if (this.type === 'soul_brazier') {
      part.setVisible(this.activated).setScale(
        this.partScale.x * (0.98 + pulse * 0.07),
        this.partScale.y * (0.9 + 0.2 * Math.sin(t * 11) ** 2)
      );
      for (let i = 0; i < 5; i++) {
        const u = (t * 0.69 + i * 0.2) % 1;
        const px = x + 13 * Math.sin(i * 7.5 + u * 3);
        this.topGfx.fillStyle(0x91fff7, 1 - u).fillCircle(px, y - 47 - u * (this.activated ? 54 : 18), 1.6 - u);
      }
    } else if (this.type === 'blood_altar') {
      part.setY(y - 69 + Math.sin(t * 4.5) * 4);
      this.topGfx.fillStyle(0x160710, 0.92).fillRoundedRect(x - 30, y - 112, 60, 8, 2);
      this.topGfx.fillStyle(0xff3864).fillRect(x - 28, y - 110, (56 * this.hp) / this.maxHp, 4);
      this.topGfx.fillStyle(0xffb080).fillRect(x - 28, y - 110, (56 * this.hp) / this.maxHp, 1);
    } else if (this.type === 'chandelier_drop' && this.lamp) {
      const elapsed = 9500 - this.cooldownMs;
      const ty = ready ? y - 180 + 3 * Math.sin(t * 3) : y - 18 - 162 * (1 - Math.min(1, elapsed / 140)) ** 2;
      this.lamp
        .setY(ty)
        .setVisible(ready || elapsed < 680)
        .setAlpha(ready ? 1 : Math.min(1, (680 - elapsed) / 500));
      if (ready) {
        drawChain(this.gfx, x, y - 52, x + 110, 0);
        drawChain(this.gfx, x + 110, 0, x + 110, ty - 35);
        this.gfx.lineStyle(1.8, 0xffae42, 0.48 * pulse).strokeEllipse(x + 110, y, 130, 56);
      }
    } else if (this.type === 'steam_valve') {
      const elapsed = (7000 - this.cooldownMs) / 1000;
      part.setRotation(ready ? t * 0.55 : t * 0.55 + 4 * Math.PI * (1 - Math.exp(-elapsed * 2)));
      if (!ready) {
        for (const side of [-1, 1])
          for (let i = 0; i < 6; i++) {
            const k = (t * 1.45 + i / 6) % 1;
            this.topGfx
              .fillStyle(0xb2efff, 0.34 * (1 - k))
              .fillCircle(x + side * (19 + 12 * k), y - 25 - k * 48, 2 + k * 9);
          }
      }
    } else if (this.type === 'lightning_rod' && ready) {
      for (const side of [-1, 1]) {
        const dx = 3 * Math.sin(t * 35 + side);
        const g = this.topGfx.lineStyle(1.5, 0xb1fcff, pulse);
        g.beginPath()
          .moveTo(x + side * 3, y - 86)
          .lineTo(x + side * 12 + dx, y - 96)
          .lineTo(x + side * 11, y - 99)
          .lineTo(x + side * 18, y - 105 + dx)
          .strokePath();
      }
    }
  }

  public destroy(): void {
    this.active = false;
    this.gfx.destroy();
    this.topGfx.destroy();
    this.labelTxt.destroy();
    this.glow.destroy();
    this.parts.base.destroy();
    this.parts.part.destroy();
    this.lamp?.destroy();
  }
}

const BONE_WARNING_MS = 820;
const BONE_HINT = '뼈바위 방어 불가 · 점프 또는 상하 회피';
const LIGHT_RADIUS_PX = 128;

interface RollingBones extends BonePath {
  x: number;
  hitPlayers: Set<object>;
  hitEnemies: Set<object>;
}

/**
 * Manages stage-wide dynamic mechanics and wave-specific gimmick events:
 * - catacombs_darkness (Stage 2A): Shadow shroud that lifts as players light soul braziers
 * - rolling_bones (Stage 2A Wave 2): Bone heaps cross the room from either side, damaging heroes and enemies.
 * - foundry_conveyor (Stage 3 Wave 2): Moving foundry belt pulling fighters leftward with tread VFX
 * - tempest_wind (Stage 4): Periodic storm gale gusts pushing across the bridge with rain streaks
 * - blood_eclipse_pulse (Stage 5): Rising eclipse gauge + Solar Safe-Zone sigil survival mechanic
 */
export class StageDynamicEventController {
  private scene: Phaser.Scene;
  private mechanic: StageMechanicType;
  private activeWaveEvent: WaveGimmickEvent | null = null;

  private worldOverlayGfx: Phaser.GameObjects.Graphics;
  private screenOverlayGfx: Phaser.GameObjects.Graphics;
  private statusText: Phaser.GameObjects.Text;
  public overlay?: NetStageOverlay;

  // Rolling bones (Stage 2A)
  private bonePiles: RollingBones[] = [];
  private rockfall?: Rockfall;
  private darkness?: Phaser.GameObjects.Image;
  private pools: Phaser.GameObjects.Image[] = [];
  private warningActive = false;
  private boneSpawnTimerMs = 1200;
  private boneWarning: BonePath | null = null;
  private boneWarningTimerMs = 0;

  // Conveyor belt (Stage 3)
  private conveyorOffset = 0;
  private belt?: FoundryBelt;

  // Tempest wind (Stage 4)
  private windPhase: 'calm' | 'warning' | 'gust' = 'calm';
  private windTimerMs = 4600;
  private windAnimTime = 0;

  // Blood Eclipse pulse (Stage 5)
  private eclipsePhase: 'charging' | 'warning' | 'blast' = 'charging';
  private eclipseTimerMs = 11500;
  private safeZoneX = 0;
  private safeZoneY = 408;
  private safeZoneRadiusX = 96;
  private safeZoneRadiusY = 48;
  private eclipseBlastHitDone = false;

  constructor(scene: Phaser.Scene, mechanic: StageMechanicType) {
    this.scene = scene;
    this.mechanic = mechanic;

    this.worldOverlayGfx = scene.add.graphics().setDepth(320);
    this.screenOverlayGfx = scene.add.graphics().setScrollFactor(0).setDepth(4200);
    this.statusText = scene.add
      .text(scene.scale.width / 2, 167, '', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffe89c',
        backgroundColor: '#1b0a1acc',
        padding: { x: 10, y: 4 },
        stroke: '#0d0410',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(4600)
      .setVisible(false);
  }

  // Gusts and the eclipse target positions in the room being left behind.
  // Start a fresh warning cycle on arrival so a new room is always dodgeable.
  public restAtJunction(): void {
    this.windPhase = 'calm';
    this.windTimerMs = 4600;
    this.eclipsePhase = 'charging';
    this.eclipseTimerMs = 11500;
  }

  public setWaveEvent(evt: WaveGimmickEvent | null, arenaMinX: number, arenaMaxX: number, cb: StageGimmickCallbacks, announce = true): void {
    this.activeWaveEvent = evt;
    if (evt !== 'foundry_conveyor') {
      this.belt?.destroy();
      this.belt = undefined;
    }
    this.rockfall?.draw(undefined, arenaMaxX, 1);
    this.bonePiles = [];
    this.boneWarning = null;
    this.boneSpawnTimerMs = 1400;

    this.safeZoneX = (arenaMinX + arenaMaxX) * 0.5;
    if (evt === 'storm_gauntlet') this.windTimerMs = Math.min(this.windTimerMs, 1800);
    if (!announce) return;
    if (evt === 'destroy_altars') {
      cb.onBanner('목표 — 적월의 피 제단을 모두 파괴하라!', '#ff7ea0', 2500);
    } else if (evt === 'foundry_conveyor') {
      cb.onBanner('기믹 구간 — 용암 이송 컨베이어 벨트 가동!', '#ffae42', 2400);
    } else if (evt === 'storm_gauntlet') {
      cb.onBanner('기믹 구간 — 폭풍 강풍 & 낙뢰 돌파전!', '#9cf4ff', 2400);
    }
  }

  public update(
    dtSec: number,
    players: Player[],
    enemies: Enemy[],
    gimmicks: StageGimmickObject[],
    arenaMinX: number,
    arenaMaxX: number,
    bossActive: boolean,
    localHero: Player,
    cb: StageGimmickCallbacks,
    suppressWind = false,
    suppressEclipse = false
  ): void {
    const dtMs = dtSec * 1000;
    this.worldOverlayGfx.clear();
    this.screenOverlayGfx.clear();
    this.windAnimTime += dtSec;

    this.overlay = undefined;
    let gust: true | undefined;
    let eclipse: NetStageOverlay['eclipse'];
    let hudMsg = '';
    let hudColor = '#ffe89c';

    // Both the ossuary route and the catacombs use this crossing.
    if (this.activeWaveEvent === 'rolling_bones') {
      if (this.boneWarning !== null) {
        this.boneWarningTimerMs -= dtMs;
        if (this.boneWarningTimerMs <= 0) {
          this.bonePiles.push({
            ...this.boneWarning,
            x: this.boneWarning.dir === 1 ? arenaMinX - BONE_ROCK.entryOffset : arenaMaxX + BONE_ROCK.entryOffset,
            hitPlayers: new Set(),
            hitEnemies: new Set(),
          });
          soundEngine.playBossSlam();
          this.boneWarning = null;
          this.boneSpawnTimerMs = 2400;
        }
      } else {
        this.boneSpawnTimerMs -= dtMs;
        if (this.boneSpawnTimerMs <= 0) {
          this.boneWarning = bonePath();
          // At the branch seal, let players bait the stone into the seal's
          // lane. Freeze its path before showing the warning on either peer.
          if (cb.onBoneCrossing) {
            const bait = players.find(p => p.alive);
            if (bait) this.boneWarning.y = Phaser.Math.Clamp(Math.round(bait.groundY), 334, 472);
          }
          this.boneWarningTimerMs = BONE_WARNING_MS;
          soundEngine.playTrapTelegraph();
        }
      }

      for (let i = this.bonePiles.length - 1; i >= 0; i--) {
        const b = this.bonePiles[i];
        b.x += b.dir * BONE_ROCK.speed * dtSec;
        if (cb.onBoneCrossing?.(b)) {
          this.bonePiles.splice(i, 1);
          continue;
        }
        for (const p of players) {
          if (!p.alive || b.hitPlayers.has(p)) continue;
          if (boneHits(b, p)) {
            b.hitPlayers.add(p);
            cb.onHitPlayer(p, 16, b.x - b.dir * 20, 220, 200, false, true);
          }
        }
        // Also bowls over enemies!
        for (const e of enemies) {
          if (!e.alive || b.hitEnemies.has(e)) continue;
          if (boneHits(b, e, true)) {
            b.hitEnemies.add(e);
            cb.onHitEnemiesInRadius(e.x, e.groundY, 34, 24, 34, 260, 220, 0xd8e8ff, 1.0, 500);
          }
        }

        if (b.x < arenaMinX - 80 || b.x > arenaMaxX + 80) {
          this.bonePiles.splice(i, 1);
        }
      }
    }
    if (this.mechanic === 'catacombs_darkness' || this.activeWaveEvent === 'rolling_bones') {
      this.drawCatacombs(players, gimmicks, localHero, this.getRockfall(), arenaMinX, arenaMaxX);
      return;
    }

    // 3. Stage 2B Wave 2: Blood Altar objective indicator
    if (this.activeWaveEvent === 'destroy_altars') {
      const remaining = gimmicks.filter(
        (g) => g.isObjectiveAlive() && g.x >= arenaMinX - 40 && g.x <= arenaMaxX + 40
      ).length;
      if (remaining > 0) {
        hudMsg = `목표 — 적월의 피 제단 파괴 (남은 제단: ${remaining}개)`;
        hudColor = '#ff7ea0';
      }
    }

    // 4. Stage 3 Wave 2: Foundry Conveyor Belt (D&D raft/moving platform homage!)
    if (this.activeWaveEvent === 'foundry_conveyor') {
      const beltSpeed = 76; // pulls everyone leftward!
      this.conveyorOffset = (this.conveyorOffset + beltSpeed * dtSec) % 512;

      // Gently drift grounded players & enemies leftward
      for (const p of players) {
        if (!p.alive || p.z > 6) continue;
        p.x = Math.max(arenaMinX + 30, p.x - beltSpeed * dtSec);
      }
      for (const e of enemies) {
        if (!e.alive || e.z > 6) continue;
        e.x = Math.max(arenaMinX + 26, e.x - beltSpeed * 0.85 * dtSec);
      }
      hudMsg = '용암 컨베이어 가동 중 ◀◀ (좌측으로 이송됨)';
      hudColor = '#ffbe66';
    }

    // 5. Stage 4: Tempest Wind Gusts across the Spire Bridge!
    if (this.mechanic === 'tempest_wind' && suppressWind) {
      // Don't counter the dragon with a second, leftward gust or resume
      // one without its warning when the dragon lands.
      this.windPhase = 'calm';
      this.windTimerMs = 4600;
    } else if (this.mechanic === 'tempest_wind') {
      this.windTimerMs -= dtMs;
      if (this.windPhase === 'calm') {
        if (this.windTimerMs <= 0) {
          this.windPhase = 'warning';
          this.windTimerMs = 1500;
          soundEngine.playTrapTelegraph();
        }
      } else if (this.windPhase === 'warning') {
        hudMsg = '⚠ 폭풍 돌풍 예고! (곧 좌측으로 강풍)';
        hudColor = '#9cf4ff';
        if (this.windTimerMs <= 0) {
          this.windPhase = 'gust';
          this.windTimerMs = this.activeWaveEvent === 'storm_gauntlet' ? 3200 : 2600;
          cb.onCameraShake(220, 0.005);
        }
      } else {
        // Active storm gust! Push players & enemies leftward + draw dramatic wind/rain streaks
        const pushSpeed = this.activeWaveEvent === 'storm_gauntlet' ? 128 : 98;
        for (const p of players) {
          if (!p.alive) continue;
          const mult = p.guarding ? 0.25 : 1.0;
          p.x = Math.max(arenaMinX + 28, p.x - pushSpeed * mult * dtSec);
        }
        for (const e of enemies) {
          if (!e.alive) continue;
          e.x = Math.max(arenaMinX + 24, e.x - pushSpeed * 0.8 * dtSec);
        }

        gust = true;
        hudMsg = '🌪 폭풍 강풍 몰아치는 중! ◀◀ (가드로 버티기 가능)';
        hudColor = '#7ef2ff';

        if (this.windTimerMs <= 0) {
          this.windPhase = 'calm';
          this.windTimerMs = this.activeWaveEvent === 'storm_gauntlet' ? 3600 : 5400;
        }
      }
    }

    // 6. Stage 5: Blood Eclipse Pulse & Solar Safe-Zone Sigil!
    if (this.mechanic === 'blood_eclipse_pulse' && !suppressEclipse) {
      const sunBlessed = cb.isSunBellAwakened?.() ?? false;
      const zoneRx = this.safeZoneRadiusX * (sunBlessed ? 1.4 : 1);
      const zoneRy = this.safeZoneRadiusY * (sunBlessed ? 1.4 : 1);
      this.eclipseTimerMs -= dtMs;
      if (this.eclipsePhase === 'charging') {
        const pct = Math.round(Phaser.Math.Clamp(1 - this.eclipseTimerMs / 11500, 0, 1) * 100);
        if (pct >= 65) {
          hudMsg = sunBlessed ? `☀ 태양의 종 공명 중... ${pct}%` : `붉은 일식 공명 중... ${pct}%`;
          hudColor = sunBlessed ? '#ffe885' : '#ff8fb0';
        }
        if (this.eclipseTimerMs <= 0) {
          this.eclipsePhase = 'warning';
          this.eclipseTimerMs = 3100;
          this.eclipseBlastHitDone = false;
          const aliveP = players.find((p) => p.alive);
          const anchorX = aliveP ? aliveP.x : (arenaMinX + arenaMaxX) * 0.5;
          const offset = (Math.random() < 0.5 ? -1 : 1) * (95 + Math.random() * 75);
          this.safeZoneX = Phaser.Math.Clamp(anchorX + offset, arenaMinX + 115, arenaMaxX - 115);
          this.safeZoneY = Phaser.Math.Clamp(385 + (Math.random() * 56 - 28), 362, 446);
          soundEngine.playTrapTelegraph();
          cb.onFloatingText(
            this.safeZoneX,
            this.safeZoneY - 70,
            sunBlessed ? '☀ 태양의 종 성역 출현! (ATK +20%)' : '☀ 태양 문양 안전지대 출현!',
            '#ffe680',
            '16px'
          );
        }
      } else if (this.eclipsePhase === 'warning') {
        eclipse = { x: this.safeZoneX, y: this.safeZoneY, rx: zoneRx, ry: zoneRy, blessed: sunBlessed };
        hudMsg = sunBlessed
          ? `☀ 태양 파동 ${(this.eclipseTimerMs / 1000).toFixed(1)}초 전 — 문양 안 공격력 +20% · 일식 무효`
          : `☀ 붉은 일식 폭발 ${(this.eclipseTimerMs / 1000).toFixed(1)}초 전 — 태양 문양 안으로 대피!`;
        hudColor = '#ffe680';

        if (this.eclipseTimerMs <= 0) {
          this.eclipsePhase = 'blast';
          this.eclipseTimerMs = 650;
          soundEngine.playBossSlam();
          cb.onCameraShake(340, 0.014);
        }
      } else {
        // Blast! Purified Sun Bell pulse harms enemies/boss and empowers allies instead of hurting heroes!
        const fade = Phaser.Math.Clamp(this.eclipseTimerMs / 650, 0, 1);
        eclipse = { x: this.safeZoneX, y: this.safeZoneY, rx: zoneRx, ry: zoneRy, blessed: sunBlessed, blastFade: fade };
        if (!this.eclipseBlastHitDone) {
          this.eclipseBlastHitDone = true;
          if (sunBlessed) {
            for (const p of players) {
              if (!p.alive) continue;
              const dx = (p.x - this.safeZoneX) / zoneRx;
              const dy = (p.groundY - this.safeZoneY) / zoneRy;
              if (dx * dx + dy * dy <= 1.15) {
                cb.onSunSafeZoneBuff?.(p);
                cb.onFloatingText(p.x, p.groundY - 90, '☀ 태양의 가호! ATK +20%', '#ffe87a', '16px');
              } else {
                cb.onFloatingText(p.x, p.groundY - 88, '☀ 태양의 종 가호 (일식 무효)', '#fff0a8', '14px');
              }
            }
            cb.onHitEnemiesInRadius(this.safeZoneX, this.safeZoneY, 520, 220, 28, 120, 90, 0xffe678, 1.5, 900);
            cb.onSunEclipseDamageBoss?.(42);
          } else {
            for (const p of players) {
              if (!p.alive) continue;
              const dx = (p.x - this.safeZoneX) / zoneRx;
              const dy = (p.groundY - this.safeZoneY) / zoneRy;
              if (dx * dx + dy * dy <= 1.15) {
                cb.onFloatingText(p.x, p.groundY - 88, '태양 가호! 회피!', '#ffe87a', '15px');
              } else {
                cb.onHitPlayer(p, 22, this.safeZoneX, 140, 175, true);
              }
            }
          }
        }
        hudMsg = sunBlessed ? '☀ 태양의 파동 발동! 심연이 흔들린다!' : '붉은 일식 심판 발동!';
        hudColor = sunBlessed ? '#ffe87a' : '#ff5a7a';

        if (this.eclipseTimerMs <= 0) {
          this.eclipsePhase = 'charging';
          this.eclipseTimerMs = bossActive ? 14500 : 12000;
        }
      }
    }

    const unlit = gimmicks.filter(g => g.id.startsWith('chapel-') && !g.activated).length;
    if (unlit) {
      hudMsg = '화로를 공격해 성화를 밝히세요  ◆  ' + (2 - unlit) + '/2';
      hudColor = '#92faff';
    }
    if (hudMsg) this.overlay = { text: hudMsg, color: hudColor, gust, eclipse };
    if (this.overlay && this.activeWaveEvent === 'foundry_conveyor') {
      this.overlay.belt = { x: arenaMinX, distance: this.conveyorOffset };
    }
    this.drawOverlay(this.overlay);
  }

  // Guests render the same warnings and safe area, without running wind
  // physics, choosing a random fallback position or applying a second hit.
  public drawNetOverlay(overlay: NetStageOverlay | undefined, dtSec: number): void {
    if (this.mechanic === 'catacombs_darkness') return;
    this.windAnimTime += dtSec;
    this.screenOverlayGfx.clear();
    this.worldOverlayGfx.clear();
    this.drawOverlay(overlay);
  }

  private drawOverlay(overlay?: NetStageOverlay): void {
    if (overlay?.belt) {
      this.belt ??= new FoundryBelt(this.scene, overlay.belt.x);
      this.belt.update(overlay.belt.distance);
    } else if (this.belt) {
      this.belt.destroy();
      this.belt = undefined;
    }
    this.statusText.setVisible(!!overlay);
    if (!overlay) return;
    this.statusText.setText(overlay.text).setColor(overlay.color);
    const { width, height } = this.scene.scale;
    if (overlay.gust) {
      // Screen-space diagonal wind streaks
      this.screenOverlayGfx.lineStyle(2, 0xa8f2ff, 0.34);
      for (let i = 0; i < 18; i++) {
        const sx = ((width - ((this.windAnimTime * 950 + i * 97) % (width + 160))) + 80);
        const sy = ((i * 53 + this.windAnimTime * 180) % height);
        this.screenOverlayGfx.lineBetween(sx, sy, sx - 85, sy + 24);
      }
    }
    if (!overlay.eclipse) return;
    const { x, y, rx, ry, blessed, blastFade: fade } = overlay.eclipse;
    if (fade === undefined) {
      const pulse = 0.55 + 0.45 * Math.sin(this.windAnimTime * 18);
      // Crimson dimming across screen (softened to golden dawn when Sun Bell awakened)
      this.screenOverlayGfx.fillStyle(blessed ? 0x3b2a0c : 0x4a041a, (blessed ? 0.14 : 0.22) * pulse);
      this.screenOverlayGfx.fillRect(0, 0, width, height);

      this.worldOverlayGfx.fillStyle(0xffe066, (blessed ? 0.3 : 0.24) + 0.16 * pulse);
      this.worldOverlayGfx.fillEllipse(x, y, rx * 2, ry * 2);
      this.worldOverlayGfx.lineStyle(3, 0xfff099, 0.95);
      this.worldOverlayGfx.strokeEllipse(x, y, rx * 2, ry * 2);
      this.worldOverlayGfx.lineStyle(1.8, 0xffae42, 0.85);
      this.worldOverlayGfx.strokeEllipse(x, y, rx * 1.25, ry * 1.25);
    } else {
      this.screenOverlayGfx.fillStyle(blessed ? 0xffd866 : 0xff1e56, (blessed ? 0.26 : 0.36) * fade);
      this.screenOverlayGfx.fillRect(0, 0, width, height);
      this.worldOverlayGfx.fillStyle(0xfff2a8, 0.38 * fade);
      this.worldOverlayGfx.fillEllipse(x, y, rx * 2, ry * 2);
    }
  }

  public getRockfall(): NetRockfall | undefined {
    if (this.activeWaveEvent !== 'rolling_bones') return;
    return {
      warning: this.boneWarning === null
        ? undefined
        : { ...this.boneWarning, progress: 1 - this.boneWarningTimerMs / BONE_WARNING_MS },
      stones: this.bonePiles.map(b => ({ x: Math.round(b.x * 10) / 10, y: b.y, dir: b.dir })),
    };
  }

  // Share the lighting, cue and moving artwork. Only the host chooses lanes
  // and runs the damage checks.
  public drawCatacombs(
    players: readonly CryptHero[],
    gimmicks: StageGimmickObject[],
    localHero: CryptHero,
    state: NetRockfall | undefined,
    left: number,
    right: number,
    guestDt?: number
  ): void {
    if (this.mechanic !== 'catacombs_darkness' && !state && !this.rockfall) return;
    if (guestDt !== undefined) {
      if (state?.warning && !this.warningActive) soundEngine.playTrapTelegraph();
      this.warningActive = !!state?.warning;
    }
    if (state && !this.rockfall) this.rockfall = new Rockfall(this.scene);
    this.rockfall?.draw(state, right, guestDt === undefined ? 1 : Math.min(1, guestDt * 36));

    if (this.mechanic !== 'catacombs_darkness') {
      if (state) this.statusText.setText(BONE_HINT).setColor('#ffcf70').setVisible(true);
      return;
    }
    const braziers = gimmicks.filter(g => g.type === 'soul_brazier');
    const lit = braziers.filter(g => g.activated);
    const hero = localHero.alive ? localHero : players.find(p => p.alive) ?? localHero;
    const view = cryptView(braziers, hero, left, right);
    if (view) {
      this.darkness ??= this.createDarkness();
      this.darkness.setVisible(true).setPosition(view.x, view.y).setScale(view.radius / LIGHT_RADIUS_PX);
    } else this.darkness?.setVisible(false);

    let index = 0;
    const illuminate = (x: number, y: number, size: number, intensity: number) => {
      const light = this.pools[index++] ?? this.addPool();
      light.setVisible(true).setPosition(x, y).setDisplaySize(size, size * 0.55).setAlpha(intensity);
    };
    if (braziers.length) {
      for (const p of players) if (p.alive) illuminate(p.x, p.groundY - 26, 300, 0.14);
      for (const b of lit) illuminate(b.x, b.groundY - 20, 405, 0.34);
    }
    for (; index < this.pools.length; index++) this.pools[index].setVisible(false);

    const tips = [];
    if (view) {
      const direction = view.brazierX < hero.x - 65 ? '◀ ' : view.brazierX > hero.x + 65 ? '▶ ' : '';
      tips.push(direction + '성화 화로를 쳐서 시야 회복');
    }
    if (state) tips.push(BONE_HINT);
    this.statusText.setText(tips.join('  ◆  ')).setColor(state ? '#ffcf70' : '#8cf2ff').setVisible(tips.length > 0);
  }

  // Bake the falloff once. The opaque padding covers the whole camera even
  // when the hero is against an edge. World coordinates keep the light on
  // the sprite through camera pans and shake, below the warning arrows and HUD.
  private createDarkness(): Phaser.GameObjects.Image {
    const key = 'catacombs_darkness';
    if (!this.scene.textures.exists(key)) {
      const canvas = document.createElement('canvas');
      canvas.width = LIGHT_RADIUS_PX * 10;
      canvas.height = LIGHT_RADIUS_PX * 6;
      const ctx = canvas.getContext('2d')!;
      const x = canvas.width / 2, y = canvas.height / 2;
      const shade = ctx.createRadialGradient(x, y, 0, x, y, LIGHT_RADIUS_PX);
      shade.addColorStop(0.35, '#03061500');
      shade.addColorStop(0.50, '#0306150b');
      shade.addColorStop(0.64, '#03061538');
      shade.addColorStop(0.78, '#03061591');
      shade.addColorStop(0.91, '#030615e6');
      shade.addColorStop(1, '#030615fa');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      this.scene.textures.addCanvas(key, canvas)?.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    return this.scene.add.image(0, 0, key).setDepth(4200);
  }

  private addPool(): Phaser.GameObjects.Image {
    const pool = this.scene.add.image(0, 0, 'fx_soft_glow').setDepth(320)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(0x5ae8ff);
    this.pools.push(pool);
    return pool;
  }

  public destroy(): void {
    this.belt?.destroy();
    this.rockfall?.destroy();
    this.darkness?.destroy();
    for (const pool of this.pools) pool.destroy();
    this.worldOverlayGfx.destroy();
    this.screenOverlayGfx.destroy();
    this.statusText.destroy();
  }
}
