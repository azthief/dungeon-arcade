import Phaser from 'phaser';
import { HazardPlacement, HazardType } from '../types/game';
import { Player } from './Player';
import { Enemy } from './Enemy';
import { soundEngine } from '../audio/SoundEngine';

type HazardState = 'idle' | 'telegraph' | 'active';

export class StageHazard {
  public readonly type: HazardType;
  public readonly x: number;
  public readonly groundY: number;
  public readonly radiusX: number;
  public readonly radiusY: number;
  public readonly damage: number;
  public active = true;

  private intervalMs: number;
  private state: HazardState = 'idle';
  private timerMs: number;
  private telegraphDurationMs: number;
  private activeDurationMs: number;
  private hitCooldownMs = 0;
  private enemyHitCooldownMs = 0;
  private suppressedMs = 0;
  private animTime = 0;
  private gfx: Phaser.GameObjects.Graphics;
  private dropGfx: Phaser.GameObjects.Graphics;
  private chandelierY = 0;

  constructor(scene: Phaser.Scene, def: HazardPlacement) {
    this.type = def.type;
    this.x = def.x;
    this.groundY = def.groundY;
    this.damage = def.damage;
    this.intervalMs = def.intervalMs;
    this.timerMs = def.initialDelayMs;

    this.radiusX =
      def.radiusX ??
      (def.type === 'curse_circle' ||
      def.type === 'falling_chandelier' ||
      def.type === 'molten_slag' ||
      def.type === 'abyss_rift' ||
      def.type === 'lightning_strike'
        ? 56
        : def.type === 'lava_geyser'
          ? 50
          : 46);
    this.radiusY =
      def.radiusY ??
      (def.type === 'curse_circle' ||
      def.type === 'falling_chandelier' ||
      def.type === 'molten_slag' ||
      def.type === 'abyss_rift' ||
      def.type === 'lightning_strike'
        ? 26
        : 22);
    this.telegraphDurationMs =
      def.type === 'lightning_strike'
        ? 860
        : def.type === 'curse_circle' ||
            def.type === 'falling_chandelier' ||
            def.type === 'molten_slag' ||
            def.type === 'abyss_rift'
          ? 920
          : 840;
    this.activeDurationMs =
      def.type === 'falling_chandelier' || def.type === 'molten_slag'
        ? 560
        : def.type === 'lightning_strike'
          ? 520
          : def.type === 'curse_circle' || def.type === 'lava_geyser' || def.type === 'abyss_rift'
            ? 860
            : 680;

    this.gfx = scene.add.graphics().setDepth(this.groundY - 4);
    this.dropGfx = scene.add.graphics().setDepth(this.groundY + 26);
  }

  public getNetState(): { state: HazardState; progress: number } {
    if (this.state === 'telegraph') {
      return { state: 'telegraph', progress: Phaser.Math.Clamp(1 - this.timerMs / this.telegraphDurationMs, 0, 1) };
    }
    if (this.state === 'active') {
      return { state: 'active', progress: Phaser.Math.Clamp(1 - this.timerMs / this.activeDurationMs, 0, 1) };
    }
    return { state: 'idle', progress: 0 };
  }

  public applyNetVisual(state: HazardState, progress: number, dtSec: number): void {
    if (!this.active) return;
    this.animTime += dtSec;
    this.state = state;
    if (state === 'telegraph') {
      this.drawTelegraph(progress);
    } else if (state === 'active') {
      this.drawActive(progress);
    } else {
      this.drawIdle();
    }
  }

  public update(
    dtSec: number,
    player: Player,
    onHitPlayer: (damage: number, sourceX: number, knockX: number, launchZ: number) => void
  ): void {
    this.updateParty(dtSec, [player], (_target, dmg, sx, kx, lz) => onHitPlayer(dmg, sx, kx, lz));
  }

  public suppress(durationMs: number): void {
    this.suppressedMs = Math.max(this.suppressedMs, durationMs);
    this.state = 'idle';
    this.timerMs = this.intervalMs;
    this.dropGfx.clear();
  }

  public updateParty(
    dtSec: number,
    players: Player[],
    onHitPlayer: (target: Player, damage: number, sourceX: number, knockX: number, launchZ: number) => void,
    enemies?: Enemy[],
    onHitEnemy?: (enemy: Enemy, damage: number, sourceX: number, knockX: number, launchZ: number) => void
  ): void {
    if (!this.active) return;
    const dtMs = dtSec * 1000;
    this.animTime += dtSec;
    if (this.hitCooldownMs > 0) this.hitCooldownMs -= dtMs;
    if (this.enemyHitCooldownMs > 0) this.enemyHitCooldownMs -= dtMs;

    if (this.suppressedMs > 0) {
      this.suppressedMs = Math.max(0, this.suppressedMs - dtMs);
      this.drawIdle();
      // Subtle cooling steam ring while suppressed
      this.gfx.lineStyle(2, 0x9ef0ff, 0.55);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.9, this.radiusY * 1.8);
      return;
    }

    const alivePlayers = players.filter((p) => p.alive);
    const distToPlayer =
      alivePlayers.length > 0 ? Math.min(...alivePlayers.map((p) => Math.abs(p.x - this.x))) : Infinity;
    if (this.state === 'idle' && distToPlayer > 680) {
      this.drawIdle();
      return;
    }

    this.timerMs -= dtMs;
    if (this.state === 'idle') {
      this.drawIdle();
      if (this.timerMs <= 0) {
        this.state = 'telegraph';
        this.timerMs = this.telegraphDurationMs;
        if (distToPlayer < 520) {
          soundEngine.playTrapTelegraph();
        }
      }
    } else if (this.state === 'telegraph') {
      const progress = Phaser.Math.Clamp(1 - this.timerMs / this.telegraphDurationMs, 0, 1);
      this.drawTelegraph(progress);
      if (this.timerMs <= 0) {
        this.state = 'active';
        this.timerMs = this.activeDurationMs;
        this.hitCooldownMs = 0;
        this.chandelierY = 0;
        if (distToPlayer < 560) {
          if (this.type === 'falling_chandelier' || this.type === 'molten_slag') {
            soundEngine.playBossSlam();
          } else if (this.type === 'lightning_strike') {
            soundEngine.playLightning();
          } else {
            soundEngine.playTrapTrigger();
          }
        }
      }
    } else {
      const progress = Phaser.Math.Clamp(1 - this.timerMs / this.activeDurationMs, 0, 1);
      this.drawActive(progress);

      // Hit check against any alive player (jump/backhop clears ground traps; slide i-frames evade!)
      const maxHitZ =
        this.type === 'spike_trap'
          ? 34
          : this.type === 'flame_vent'
            ? 42
            : this.type === 'lava_geyser'
              ? 64
              : 54;
      if (this.hitCooldownMs <= 0) {
        let hitAny = false;
        for (const p of alivePlayers) {
          if (
            Math.abs(p.x - this.x) <= this.radiusX - 4 &&
            Math.abs(p.groundY - this.groundY) <= this.radiusY &&
            p.z < maxHitZ
          ) {
            onHitPlayer(p, this.damage, this.x, 140, 165);
            hitAny = true;
          }
        }
        if (hitAny) {
          this.hitCooldownMs = 550;
        }
      }

      // Hazards ALSO damage and launch enemies pushed into them!
      if (enemies && onHitEnemy && this.enemyHitCooldownMs <= 0) {
        let hitAnyEnemy = false;
        for (const e of enemies) {
          if (!e.alive) continue;
          if (
            Math.abs(e.x - this.x) <= this.radiusX + 4 &&
            Math.abs(e.groundY - this.groundY) <= this.radiusY + 6 &&
            e.z < maxHitZ + 12
          ) {
            onHitEnemy(e, Math.round(this.damage * 1.35), this.x, 155, 185);
            hitAnyEnemy = true;
          }
        }
        if (hitAnyEnemy) {
          this.enemyHitCooldownMs = 620;
        }
      }

      if (this.timerMs <= 0) {
        this.state = 'idle';
        this.timerMs = this.intervalMs;
        this.dropGfx.clear();
      }
    }
  }

  private drawIdle(): void {
    this.gfx.clear();
    this.dropGfx.clear();
    if (this.type === 'spike_trap') {
      this.gfx.fillStyle(0x131d2b, 0.85);
      this.gfx.fillRect(this.x - this.radiusX, this.groundY - this.radiusY, this.radiusX * 2, this.radiusY * 2);
      this.gfx.lineStyle(1.5, 0x3b546b, 0.85);
      this.gfx.strokeRect(this.x - this.radiusX, this.groundY - this.radiusY, this.radiusX * 2, this.radiusY * 2);
      // Small spike holes
      this.gfx.fillStyle(0x070c14, 0.9);
      for (let gx = -30; gx <= 30; gx += 20) {
        for (let gy = -10; gy <= 10; gy += 20) {
          this.gfx.fillCircle(this.x + gx, this.groundY + gy, 3.5);
        }
      }
    } else if (this.type === 'curse_circle') {
      this.gfx.lineStyle(1.5, 0x2e8da8, 0.4);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 2);
      this.gfx.lineStyle(1, 0x6b45a8, 0.35);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.4, this.radiusY * 1.4);
    } else if (this.type === 'flame_vent') {
      this.gfx.fillStyle(0x2b1218, 0.85);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 1.8, this.radiusY * 1.7);
      this.gfx.lineStyle(2, 0xb87e34, 0.75);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.8, this.radiusY * 1.7);
    } else if (this.type === 'falling_chandelier') {
      // Faint ceiling shadow ring indicating chandelier overhead
      this.gfx.lineStyle(1, 0xb83852, 0.25);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.5, this.radiusY * 1.5);
    } else if (this.type === 'lava_geyser') {
      // Cracked iron foundry magma vent glowing dimly
      this.gfx.fillStyle(0x2a0f0a, 0.9);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 1.85, this.radiusY * 1.75);
      this.gfx.fillStyle(0xb82e0c, 0.55);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 1.15, this.radiusY * 1.0);
      this.gfx.lineStyle(2, 0x61463a, 0.85);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.85, this.radiusY * 1.75);
    } else if (this.type === 'molten_slag') {
      // Faint heat-scorched drop ring under overhead chain crucible
      this.gfx.lineStyle(1.5, 0xff6e24, 0.3);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.6, this.radiusY * 1.5);
    } else if (this.type === 'abyss_rift') {
      // Cracked obsidian Abyss Rift seam glowing faintly crimson-violet
      this.gfx.fillStyle(0x140622, 0.9);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 1.9, this.radiusY * 1.7);
      this.gfx.lineStyle(2, 0x9b2ce8, 0.65);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.7, this.radiusY * 1.5);
      this.gfx.lineStyle(2, 0xff2b5e, 0.72);
      this.gfx.lineBetween(this.x - 32, this.groundY + 2, this.x - 8, this.groundY - 4);
      this.gfx.lineBetween(this.x - 8, this.groundY - 4, this.x + 12, this.groundY + 5);
      this.gfx.lineBetween(this.x + 12, this.groundY + 5, this.x + 34, this.groundY - 2);
    } else if (this.type === 'lightning_strike') {
      // Storm-scorched rune ring on bridge flagstones
      this.gfx.lineStyle(1.5, 0x6ce8ff, 0.36);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.65, this.radiusY * 1.5);
      this.gfx.lineStyle(1, 0xb880ff, 0.3);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.05, this.radiusY * 0.95);
    }
  }

  private drawTelegraph(progress: number): void {
    this.gfx.clear();
    this.dropGfx.clear();
    const pulse = 0.55 + 0.45 * Math.sin(this.animTime * 28);

    if (this.type === 'spike_trap') {
      this.gfx.fillStyle(0x1f2e3d, 0.9);
      this.gfx.fillRect(this.x - this.radiusX, this.groundY - this.radiusY, this.radiusX * 2, this.radiusY * 2);
      this.gfx.fillStyle(0x4cf0ff, 0.16 + 0.26 * progress);
      this.gfx.fillRect(this.x - this.radiusX, this.groundY - this.radiusY, this.radiusX * 2, this.radiusY * 2);
      this.gfx.lineStyle(2.5, 0xff5a6e, 0.85 * pulse);
      this.gfx.strokeRect(this.x - this.radiusX, this.groundY - this.radiusY, this.radiusX * 2, this.radiusY * 2);
      // Glinting spike tips poking out
      this.gfx.fillStyle(0xd8f5ff, 0.85);
      for (let gx = -30; gx <= 30; gx += 20) {
        for (let gy = -10; gy <= 10; gy += 20) {
          this.gfx.fillTriangle(
            this.x + gx - 4,
            this.groundY + gy,
            this.x + gx + 4,
            this.groundY + gy,
            this.x + gx,
            this.groundY + gy - 5 - progress * 5
          );
        }
      }
    } else if (this.type === 'curse_circle') {
      this.gfx.fillStyle(0x28d6b4, 0.14 + 0.25 * progress);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 2);
      this.gfx.lineStyle(2.5, 0x52fff0, 0.9 * pulse);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 2 * (1.12 - progress * 0.12), this.radiusY * 2 * (1.12 - progress * 0.12));
      this.gfx.lineStyle(1.5, 0xb875ff, 0.85);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.2 * progress, this.radiusY * 1.2 * progress);
    } else if (this.type === 'flame_vent') {
      this.gfx.fillStyle(0xff4224, 0.22 + 0.3 * progress);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 1.9, this.radiusY * 1.8);
      this.gfx.lineStyle(2.5, 0xffc852, 0.9 * pulse);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.9, this.radiusY * 1.8);
    } else if (this.type === 'falling_chandelier') {
      // Shrinking crimson target lock + high chandelier shadow descending slightly
      this.gfx.fillStyle(0xff2448, 0.18 + 0.28 * progress);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 2);
      this.gfx.lineStyle(2.5, 0xffd066, 0.95 * pulse);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 2 * (1.25 - progress * 0.25), this.radiusY * 2 * (1.25 - progress * 0.25));
      // Shaking golden chandelier visible high above
      const shakeX = Math.sin(this.animTime * 45) * 4;
      const topY = this.groundY - 210 + progress * 35;
      this.dropGfx.lineStyle(2, 0x8a6d3b, 0.85);
      this.dropGfx.lineBetween(this.x, 0, this.x + shakeX, topY);
      this.dropGfx.fillStyle(0xd9a441, 0.95);
      this.dropGfx.fillRect(this.x + shakeX - 28, topY, 56, 8);
      this.dropGfx.fillStyle(0xff425c, 0.95);
      this.dropGfx.fillCircle(this.x + shakeX - 20, topY - 4, 4);
      this.dropGfx.fillCircle(this.x + shakeX, topY - 6, 5);
      this.dropGfx.fillCircle(this.x + shakeX + 20, topY - 4, 4);
    } else if (this.type === 'lava_geyser') {
      // Bubbling white-hot magma buildup in iron grate
      this.gfx.fillStyle(0xff4e14, 0.3 + 0.42 * progress);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 1.85);
      this.gfx.fillStyle(0xffe066, 0.45 * progress * pulse);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 1.1, this.radiusY * 0.95);
      this.gfx.lineStyle(2.5, 0xffd052, 0.95 * pulse);
      this.gfx.strokeEllipse(
        this.x,
        this.groundY,
        this.radiusX * 2 * (1.16 - progress * 0.16),
        this.radiusY * 1.85 * (1.16 - progress * 0.16)
      );
      // Rising warning magma bubbles
      for (let b = -1; b <= 1; b++) {
        const by = this.groundY - ((this.animTime * 48 + (b + 2) * 11) % 24) * progress;
        this.dropGfx.fillStyle(0xffaa33, 0.85);
        this.dropGfx.fillCircle(this.x + b * 16, by, 3.5);
      }
    } else if (this.type === 'molten_slag') {
      // Overhead iron chain + glowing slag bucket tilting above shrinking target ring
      this.gfx.fillStyle(0xff4518, 0.2 + 0.32 * progress);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 2);
      this.gfx.lineStyle(2.5, 0xffb842, 0.95 * pulse);
      this.gfx.strokeEllipse(
        this.x,
        this.groundY,
        this.radiusX * 2 * (1.28 - progress * 0.28),
        this.radiusY * 2 * (1.28 - progress * 0.28)
      );
      const swayX = Math.sin(this.animTime * 42) * 5;
      const topY = this.groundY - 210 + progress * 32;
      // Heavy linked iron chain
      this.dropGfx.lineStyle(3, 0x5c5766, 0.92);
      this.dropGfx.lineBetween(this.x, 0, this.x + swayX, topY);
      // Glowing molten slag chunk suspended
      this.dropGfx.fillStyle(0x3a2520, 0.95);
      this.dropGfx.fillRect(this.x + swayX - 18, topY - 4, 36, 12);
      this.dropGfx.fillStyle(0xff6a1a, 0.95);
      this.dropGfx.fillCircle(this.x + swayX, topY + 12, 12 + progress * 4);
      this.dropGfx.fillStyle(0xffe680, 0.92);
      this.dropGfx.fillCircle(this.x + swayX, topY + 11, 6);
    } else if (this.type === 'abyss_rift') {
      // Swirling crimson-violet Abyss Rift buildup before eruption!
      this.gfx.fillStyle(0x6e10a8, 0.28 + 0.36 * progress);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 1.9);
      this.gfx.fillStyle(0xff1e56, 0.22 + 0.38 * progress);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 1.25, this.radiusY * 1.15);
      this.gfx.lineStyle(2.5, 0xffd466, 0.95 * pulse);
      this.gfx.strokeEllipse(
        this.x,
        this.groundY,
        this.radiusX * 2 * (1.18 - progress * 0.18),
        this.radiusY * 1.9 * (1.18 - progress * 0.18)
      );
      for (let i = -1; i <= 1; i++) {
        const py = this.groundY - ((this.animTime * 54 + (i + 2) * 14) % 30) * progress;
        this.dropGfx.fillStyle(i === 0 ? 0xff3662 : 0xc77dff, 0.9);
        this.dropGfx.fillCircle(this.x + i * 18, py, 3.5);
      }
    } else if (this.type === 'lightning_strike') {
      // Crackling electric target sigil on stone bridge before sky lightning strikes
      this.gfx.fillStyle(0x38c8ff, 0.18 + 0.32 * progress);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 1.85);
      this.gfx.lineStyle(2.5, 0x9cf4ff, 0.95 * pulse);
      this.gfx.strokeEllipse(
        this.x,
        this.groundY,
        this.radiusX * 2 * (1.22 - progress * 0.22),
        this.radiusY * 1.85 * (1.22 - progress * 0.22)
      );
      this.gfx.lineStyle(1.5, 0xd19eff, 0.85);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.1 * progress, this.radiusY * 1.1 * progress);
      // Pre-strike static sparks jumping upward
      for (let i = -1; i <= 1; i++) {
        const sy = this.groundY - ((this.animTime * 75 + (i + 2) * 19) % 34) * progress;
        this.dropGfx.fillStyle(i === 0 ? 0xffffff : 0x7ef2ff, 0.92);
        this.dropGfx.fillCircle(this.x + i * 16, sy, 3);
      }
    }
  }

  private drawActive(progress: number): void {
    this.gfx.clear();
    this.dropGfx.clear();
    const fade = 1 - Math.max(0, (progress - 0.65) / 0.35);

    if (this.type === 'spike_trap') {
      this.gfx.fillStyle(0x162230, 0.95);
      this.gfx.fillRect(this.x - this.radiusX, this.groundY - this.radiusY, this.radiusX * 2, this.radiusY * 2);
      this.gfx.lineStyle(2, 0xff5a6e, 0.9 * fade);
      this.gfx.strokeRect(this.x - this.radiusX, this.groundY - this.radiusY, this.radiusX * 2, this.radiusY * 2);

      // Tall razor iron spikes jutting upward
      const spikeH = 34 * (progress < 0.15 ? progress / 0.15 : fade);
      for (let gx = -30; gx <= 30; gx += 20) {
        for (let gy = -10; gy <= 10; gy += 20) {
          this.dropGfx.fillStyle(0x9fb8cc, 0.98);
          this.dropGfx.fillTriangle(
            this.x + gx - 6,
            this.groundY + gy,
            this.x + gx + 6,
            this.groundY + gy,
            this.x + gx,
            this.groundY + gy - spikeH
          );
          this.dropGfx.fillStyle(0xffffff, 0.9);
          this.dropGfx.fillTriangle(
            this.x + gx - 2,
            this.groundY + gy,
            this.x + gx + 2,
            this.groundY + gy,
            this.x + gx,
            this.groundY + gy - spikeH
          );
        }
      }
    } else if (this.type === 'curse_circle') {
      this.gfx.fillStyle(0x28f0c8, 0.45 * fade);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 2);
      this.dropGfx.fillStyle(0x4cf0ff, 0.55 * fade);
      this.dropGfx.fillRect(this.x - this.radiusX * 0.72, this.groundY - 96, this.radiusX * 1.44, 96);
      this.dropGfx.fillStyle(0xb875ff, 0.48 * fade);
      this.dropGfx.fillRect(this.x - this.radiusX * 0.36, this.groundY - 122, this.radiusX * 0.72, 122);
    } else if (this.type === 'flame_vent') {
      this.gfx.fillStyle(0xff4a24, 0.52 * fade);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 1.8);
      for (let i = -2; i <= 2; i++) {
        const fh = (52 + Math.sin(this.animTime * 30 + i * 2) * 14) * fade;
        this.dropGfx.fillStyle(i % 2 === 0 ? 0xff4526 : 0xffcf56, 0.88 * fade);
        this.dropGfx.fillTriangle(
          this.x + i * 14 - 11,
          this.groundY + 4,
          this.x + i * 14 + 11,
          this.groundY + 4,
          this.x + i * 14,
          this.groundY - fh
        );
      }
    } else if (this.type === 'falling_chandelier') {
      // Rapid plunge then fiery crash ring
      const dropT = Math.min(1, progress / 0.22);
      this.chandelierY = this.groundY - 175 * (1 - dropT);
      if (dropT < 1) {
        this.dropGfx.fillStyle(0xe6b85c, 0.95);
        this.dropGfx.fillRect(this.x - 30, this.chandelierY - 10, 60, 12);
      } else {
        this.gfx.fillStyle(0xff384c, 0.45 * fade);
        this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2.1, this.radiusY * 2.1);
        this.dropGfx.fillStyle(0xffb84d, 0.82 * fade);
        this.dropGfx.fillEllipse(this.x, this.groundY - 6, this.radiusX * 1.4, 24);
        this.dropGfx.fillStyle(0xd9a441, 0.9 * fade);
        this.dropGfx.fillRect(this.x - 26, this.groundY - 10, 52, 8);
      }
    } else if (this.type === 'lava_geyser') {
      // Towering molten lava geyser pillar!
      const rise = progress < 0.14 ? progress / 0.14 : 1;
      const pillarH = 136 * rise * fade;
      this.gfx.fillStyle(0xff3814, 0.58 * fade);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2.1, this.radiusY * 1.9);
      this.dropGfx.fillStyle(0xff4a18, 0.82 * fade);
      this.dropGfx.fillRect(this.x - this.radiusX * 0.62, this.groundY - pillarH, this.radiusX * 1.24, pillarH + 6);
      this.dropGfx.fillStyle(0xffb836, 0.88 * fade);
      this.dropGfx.fillRect(this.x - this.radiusX * 0.32, this.groundY - pillarH * 0.94, this.radiusX * 0.64, pillarH * 0.94 + 4);
      this.dropGfx.fillStyle(0xfff4b0, 0.92 * fade);
      this.dropGfx.fillRect(this.x - 8, this.groundY - pillarH * 0.8, 16, pillarH * 0.8);
      // Erupting magma droplets at crest
      for (let i = -2; i <= 2; i++) {
        const dx = i * 16 + Math.sin(this.animTime * 22 + i) * 5;
        const dy = -pillarH - Math.abs(Math.sin(this.animTime * 18 + i * 1.5)) * 18;
        this.dropGfx.fillStyle(i % 2 === 0 ? 0xffe066 : 0xff5a1f, 0.9 * fade);
        this.dropGfx.fillCircle(this.x + dx, this.groundY + dy, 4.5);
      }
    } else if (this.type === 'molten_slag') {
      // Heavy molten slag & iron chain plunge + fiery lava splash!
      const dropT = Math.min(1, progress / 0.22);
      this.chandelierY = this.groundY - 178 * (1 - dropT);
      if (dropT < 1) {
        this.dropGfx.lineStyle(3, 0x6e6978, 0.95);
        this.dropGfx.lineBetween(this.x, 0, this.x, this.chandelierY - 8);
        this.dropGfx.fillStyle(0xff5214, 0.96);
        this.dropGfx.fillCircle(this.x, this.chandelierY, 18);
        this.dropGfx.fillStyle(0xffe882, 0.95);
        this.dropGfx.fillCircle(this.x, this.chandelierY - 2, 9);
      } else {
        this.gfx.fillStyle(0xff3c14, 0.52 * fade);
        this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2.2, this.radiusY * 2.1);
        this.dropGfx.fillStyle(0xff9a2e, 0.85 * fade);
        this.dropGfx.fillEllipse(this.x, this.groundY - 6, this.radiusX * 1.55, 26);
        this.dropGfx.fillStyle(0xfff0a0, 0.9 * fade);
        this.dropGfx.fillEllipse(this.x, this.groundY - 8, this.radiusX * 0.8, 12);
        // Splashing molten globules
        for (let i = -2; i <= 2; i++) {
          const splashT = Math.min(1, (progress - 0.22) / 0.78);
          this.dropGfx.fillStyle(0xff7424, 0.85 * fade);
          this.dropGfx.fillCircle(this.x + i * (18 + splashT * 12), this.groundY - 10 - (1 - splashT) * 28, 4);
        }
      }
    } else if (this.type === 'abyss_rift') {
      // Towering crimson-violet Abyss Rift pillar + jagged void tendrils!
      const rise = progress < 0.14 ? progress / 0.14 : 1;
      const pillarH = 142 * rise * fade;
      this.gfx.fillStyle(0x7c14c8, 0.56 * fade);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2.15, this.radiusY * 1.95);
      this.dropGfx.fillStyle(0x8c18d4, 0.78 * fade);
      this.dropGfx.fillRect(this.x - this.radiusX * 0.65, this.groundY - pillarH, this.radiusX * 1.3, pillarH + 6);
      this.dropGfx.fillStyle(0xff1e56, 0.88 * fade);
      this.dropGfx.fillRect(this.x - this.radiusX * 0.34, this.groundY - pillarH * 0.95, this.radiusX * 0.68, pillarH * 0.95 + 4);
      this.dropGfx.fillStyle(0xffe8f0, 0.92 * fade);
      this.dropGfx.fillRect(this.x - 7, this.groundY - pillarH * 0.82, 14, pillarH * 0.82);
      // Jagged crimson void lightning bolts along sides
      this.dropGfx.lineStyle(2, 0xffd466, 0.88 * fade);
      this.dropGfx.lineBetween(this.x - 24, this.groundY, this.x - 10, this.groundY - pillarH * 0.55);
      this.dropGfx.lineBetween(this.x + 24, this.groundY, this.x + 12, this.groundY - pillarH * 0.65);
    } else if (this.type === 'lightning_strike') {
      // Blinding sky-to-bridge lightning column + jagged forks
      this.gfx.fillStyle(0x5ae8ff, 0.58 * fade);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2.15, this.radiusY * 1.95);
      this.gfx.fillStyle(0xffffff, 0.72 * fade);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 1.15, this.radiusY * 1.0);
      // Main jagged bolt from sky top (y=0) to groundY
      const segs = 7;
      let prevX = this.x;
      let prevY = 0;
      for (let s = 1; s <= segs; s++) {
        const t = s / segs;
        const ny = this.groundY * t;
        const nx = s === segs ? this.x : this.x + Math.sin(this.animTime * 48 + s * 2.7) * 18;
        this.dropGfx.lineStyle(11 * fade, 0x56d8ff, 0.45 * fade);
        this.dropGfx.lineBetween(prevX, prevY, nx, ny);
        this.dropGfx.lineStyle(5 * fade, 0xd8f8ff, 0.92 * fade);
        this.dropGfx.lineBetween(prevX, prevY, nx, ny);
        this.dropGfx.lineStyle(2 * fade, 0xffffff, 0.98 * fade);
        this.dropGfx.lineBetween(prevX, prevY, nx, ny);
        prevX = nx;
        prevY = ny;
      }
    }
  }

  public destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.gfx.destroy();
    this.dropGfx.destroy();
  }
}
