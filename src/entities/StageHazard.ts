import Phaser from 'phaser';
import { HazardPlacement, HazardType } from '../types/game';
import { Player } from './Player';
import { Enemy } from './Enemy';
import { drawChain, eruption, floorTrap, hangingFixture } from '../graphics/StageFixtures';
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
  private plate: Phaser.GameObjects.Image;
  private suspended?: Phaser.GameObjects.Image;
  private pillar?: Phaser.GameObjects.Image;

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

    this.plate = floorTrap(scene, this.type, this.x, this.groundY, this.radiusX, this.radiusY);
    this.gfx = scene.add.graphics().setDepth(306);
    if (this.type === 'molten_slag' || this.type === 'falling_chandelier') {
      this.suspended = hangingFixture(scene, this.type === 'molten_slag', this.x, this.groundY - 210, this.groundY + 18);
      this.suspended.setVisible(false);
    } else if (this.type !== 'spike_trap' && this.type !== 'lightning_strike') {
      this.pillar = eruption(scene, this.type, this.x, this.groundY).setVisible(false);
    }
    this.dropGfx = scene.add.graphics().setDepth(this.groundY + 26);
  }

  public getNetState(): { state: HazardState; progress: number; suppressed?: boolean } {
    if (this.state === 'telegraph') {
      return { state: 'telegraph', progress: Phaser.Math.Clamp(1 - this.timerMs / this.telegraphDurationMs, 0, 1) };
    }
    if (this.state === 'active') {
      return { state: 'active', progress: Phaser.Math.Clamp(1 - this.timerMs / this.activeDurationMs, 0, 1) };
    }
    return { state: 'idle', progress: 0, suppressed: this.suppressedMs > 0 };
  }

  public applyNetVisual(state: HazardState, progress: number, dtSec: number, suppressed = false): void {
    if (!this.active) return;
    this.animTime += dtSec;
    this.state = state;
    if (state === 'telegraph') {
      this.drawTelegraph(progress);
    } else if (state === 'active') {
      this.drawActive(progress);
    } else {
      this.drawIdle(suppressed);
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
        this.type === 'spike_trap' ? 34 : this.type === 'flame_vent' ? 42 : this.type === 'lava_geyser' ? 64 : 54;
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

  private drawIdle(suppressed = this.suppressedMs > 0): void {
    this.gfx.clear();
    this.dropGfx.clear();
    this.suspended?.setVisible(false);
    this.pillar?.setVisible(false);
    this.plate.setTint(suppressed ? 0x608dab : 0xffffff);
    if (suppressed) {
      // Subtle cooling steam ring while suppressed
      this.gfx.lineStyle(2, 0x9ef0ff, 0.55);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.9, this.radiusY * 1.8);
    }
  }

  private drawTelegraph(progress: number): void {
    this.plate.setTint(0xffffff);
    this.gfx.clear();
    this.dropGfx.clear();
    this.pillar?.setVisible(false);
    const pulse = 0.66 + 0.34 * Math.sin(this.animTime * 22);

    if (this.type === 'spike_trap') {
      this.gfx.fillStyle(0x4cf0ff, 0.16 + 0.26 * progress);
      this.gfx.fillRect(this.x - this.radiusX, this.groundY - this.radiusY, this.radiusX * 2, this.radiusY * 2);
      this.gfx.lineStyle(2.5, 0xff5a6e, 0.85 * pulse);
      this.gfx.strokeRect(this.x - this.radiusX, this.groundY - this.radiusY, this.radiusX * 2, this.radiusY * 2);
      // Glinting spike tips poking out
      this.gfx.fillStyle(0xd8f5ff, 0.85);
      for (let gx = -30; gx <= 30; gx += 20) {
        for (let gy = -9; gy <= 9; gy += 18) {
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
      this.gfx.strokeEllipse(
        this.x,
        this.groundY,
        this.radiusX * 2 * (1.12 - progress * 0.12),
        this.radiusY * 2 * (1.12 - progress * 0.12)
      );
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
      this.gfx.strokeEllipse(
        this.x,
        this.groundY,
        this.radiusX * 2 * (1.25 - progress * 0.25),
        this.radiusY * 2 * (1.25 - progress * 0.25)
      );
      // Shaking golden chandelier visible high above
      const shakeX = Math.sin(this.animTime * 45) * 4;
      const topY = this.groundY - 210 + progress * 35;
      drawChain(this.dropGfx, this.x, 0, this.x + shakeX, topY - 35);
      this.suspended
        ?.setVisible(true)
        .setAlpha(1)
        .setRotation(shakeX * 0.018)
        .setPosition(this.x + shakeX, topY);
    } else if (this.type === 'lava_geyser') {
      // Bubbling white-hot magma buildup in iron grate
      this.gfx.fillStyle(0xff4e14, 0.13 + 0.35 * progress);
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
      drawChain(this.dropGfx, this.x, 0, this.x + swayX, topY - 35);
      this.suspended
        ?.setVisible(true)
        .setAlpha(1)
        .setRotation(swayX * 0.018 + progress * 0.24)
        .setPosition(this.x + swayX, topY);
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
      this.gfx.fillStyle(0xdc273d, 0.26 * fade);
      this.gfx.fillRect(this.x - this.radiusX, this.groundY - this.radiusY, this.radiusX * 2, this.radiusY * 2);
      this.gfx.lineStyle(2, 0xff5a6e, 0.9 * fade);
      this.gfx.strokeRect(this.x - this.radiusX, this.groundY - this.radiusY, this.radiusX * 2, this.radiusY * 2);

      // Tall razor iron spikes jutting upward
      const spikeH = 34 * (progress < 0.15 ? progress / 0.15 : fade);
      for (let gx = -30; gx <= 30; gx += 20) {
        for (let gy = -9; gy <= 9; gy += 18) {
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
    } else if (this.suspended) {
      const molten = this.type === 'molten_slag';
      const dropT = Math.min(1, progress / 0.22);
      const top = molten ? 178 : 175;
      const x = this.x,
        y = this.groundY;
      const py = y - top + dropT * dropT * (top - 13);
      this.suspended
        .setVisible(true)
        .setPosition(x, py)
        .setRotation(dropT * (molten ? 0.84 : -0.16))
        .setAlpha(fade);
      if (dropT < 1) {
        drawChain(this.dropGfx, x, 0, x, py - 36);
      } else {
        const burst = (progress - 0.22) / 0.78;
        this.gfx.fillStyle(molten ? 0xff3c14 : 0xff384c, 0.52 * fade);
        this.gfx.fillEllipse(x, y, this.radiusX * 2.1, this.radiusY * 2.1);
        this.gfx.lineStyle(3, 0xffd46c, fade).strokeEllipse(x, y, this.radiusX * (1 + burst), this.radiusY * (1 + burst));
        for (let i = 0; i < 10; i++) {
          const dx = (i % 2 ? 1 : -1) * (8 + i * 4) * (1 + burst);
          const dy = Math.sin(Math.PI * burst) * (22 + i * 3);
          this.dropGfx.fillStyle(i % 3 ? 0xff9f2b : 0xffedab, fade).fillCircle(x + dx, y - 6 - dy, 2.6);
        }
      }
    } else if (this.pillar) {
      const lava = this.type === 'lava_geyser';
      const rift = this.type === 'abyss_rift';
      const curse = this.type === 'curse_circle';
      const rise = Math.min(1, progress / 0.14);
      const height = (lava || rift ? 136 : curse ? 112 : 62) * rise * fade;
      const hue = rift ? 0xcc4ef4 : curse ? 0x53ffda : 0xff6c19;
      this.gfx.fillStyle(hue, 0.5 * fade).fillEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 2);
      const flicker = Math.sin(this.animTime * 23);
      this.pillar
        .setVisible(true)
        .setAlpha(0.92 * fade)
        .setScale(this.radiusX / 100, (height * (1 + 0.07 * flicker)) / 286);
      this.pillar.setRotation(0.042 * flicker);
      for (let i = -2; i <= 2; i++) {
        const u = Math.abs(Math.sin(this.animTime * 8 + i * 1.7));
        const dx = this.radiusX * i * 0.32 + Math.sin(this.animTime * 18 + i) * 5;
        const py = this.groundY - height * (0.6 + 0.55 * u);
        this.dropGfx.fillStyle(i % 2 ? hue : 0xfff2ba, fade).fillCircle(this.x + dx, py, 3.2 - u);
      }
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
    this.plate.destroy();
    this.suspended?.destroy();
    this.pillar?.destroy();
    this.gfx.destroy();
    this.dropGfx.destroy();
  }
}
