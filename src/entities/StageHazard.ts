import Phaser from 'phaser';
import { HazardPlacement, HazardType } from '../types/game';
import { Player } from './Player';
import { Enemy } from './Enemy';
import { drawChain, eruption, floorTrap, hangingFixture } from '../graphics/StageFixtures';
import { FurnaceTrap } from '../graphics/fx/FurnaceTrap';
import { soundEngine } from '../audio/SoundEngine';
import { drawLeader } from '../graphics/fx/Bolt';
import { createSkyStrike } from '../graphics/fx/Discharge';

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
  private heat?: FurnaceTrap;
  private pillar?: Phaser.GameObjects.Image;
  private lightning?: ReturnType<typeof createSkyStrike>;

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
    if (this.type === 'molten_slag' || this.type === 'lava_geyser' || this.type === 'flame_vent') {
      this.heat = new FurnaceTrap(scene, this.type, this.x, this.groundY, this.radiusX, this.radiusY);
    } else if (this.type === 'falling_chandelier') {
      this.suspended = hangingFixture(scene, false, this.x, this.groundY - 210, this.groundY + 18);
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
    if (state !== 'active') this.clearLightning();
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

  private clearLightning(): void {
    if (!this.lightning) return;
    for (const layer of this.lightning.layers) layer.destroy();
    this.lightning = undefined;
  }

  public suppress(durationMs: number): void {
    this.clearLightning();
    this.suppressedMs = Math.max(this.suppressedMs, durationMs);
    this.state = 'idle';
    this.timerMs = this.intervalMs;
    this.drawIdle();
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
            soundEngine.playLightning(distToPlayer);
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
        this.clearLightning();
      }
    }
  }

  private drawIdle(suppressed = this.suppressedMs > 0): void {
    this.gfx.clear();
    this.dropGfx.clear();
    this.heat?.hide();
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

    if (this.heat) {
      this.heat.warn(this.gfx, this.dropGfx, progress);
    } else if (this.type === 'spike_trap') {
      this.gfx.fillStyle(0x4cf0ff, 0.14 + 0.22 * progress);
      this.gfx.fillRect(this.x - this.radiusX, this.groundY - this.radiusY, this.radiusX * 2, this.radiusY * 2);
      this.gfx.lineStyle(2.5, 0xff5a6e, 0.88 * pulse);
      this.gfx.strokeRect(this.x - this.radiusX, this.groundY - this.radiusY, this.radiusX * 2, this.radiusY * 2);
      // Dark spike recesses + glinting steel tips rattling before pop-up
      const rattle = Math.sin(this.animTime * 46) * 0.8 * progress;
      for (let gx = -30; gx <= 30; gx += 20) {
        for (let gy = -9; gy <= 9; gy += 18) {
          const sx = this.x + gx + rattle;
          const sy = this.groundY + gy;
          const tipH = 5 + progress * 6;
          this.gfx.fillStyle(0x141720, 0.72).fillEllipse(this.x + gx, sy + 1, 11, 5);
          this.dropGfx.fillStyle(0x5b6e82, 0.9).fillTriangle(sx - 4.5, sy, sx, sy, sx, sy - tipH);
          this.dropGfx.fillStyle(0xd8f5ff, 0.95).fillTriangle(sx, sy, sx + 4.5, sy, sx, sy - tipH);
        }
      }
    } else if (this.type === 'curse_circle') {
      this.gfx.fillStyle(0x28d6b4, 0.14 + 0.25 * progress);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 2);
      this.gfx.lineStyle(2.5, 0x52fff0, 0.92 * pulse);
      this.gfx.strokeEllipse(
        this.x,
        this.groundY,
        this.radiusX * 2 * (1.12 - progress * 0.12),
        this.radiusY * 2 * (1.12 - progress * 0.12)
      );
      this.gfx.lineStyle(1.6, 0xb875ff, 0.88);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.2 * progress, this.radiusY * 1.2 * progress);
      // Rotating runic ticks & rising ghostly wisps
      for (let i = 0; i < 6; i++) {
        const a = this.animTime * 2.2 + (i * Math.PI) / 3;
        const rx = this.x + Math.cos(a) * this.radiusX * 0.82;
        const ry = this.groundY + Math.sin(a) * this.radiusY * 0.82;
        this.dropGfx.fillStyle(i % 2 ? 0x6efce8 : 0xd09cff, 0.75 * progress);
        this.dropGfx.fillCircle(rx, ry - ((this.animTime * 40 + i * 11) % 24) * progress, 2.5);
      }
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
      this.gfx.lineStyle(1.4, 0xff5a6e, 0.72 * pulse);
      this.gfx.strokeEllipse(this.x, this.groundY, this.radiusX * 1.15 * progress, this.radiusY * 1.15 * progress);
      // Shaking golden chandelier visible high above
      const shakeX = Math.sin(this.animTime * 45) * 4;
      const topY = this.groundY - 210 + progress * 35;
      drawChain(this.dropGfx, this.x, 0, this.x + shakeX, topY - 35);
      this.suspended
        ?.setVisible(true)
        .setAlpha(1)
        .setRotation(shakeX * 0.018)
        .setPosition(this.x + shakeX, topY);
    } else if (this.type === 'abyss_rift') {
      // Swirling crimson-violet Abyss Rift buildup before eruption!
      this.gfx.fillStyle(0x6e10a8, 0.28 + 0.36 * progress);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 1.9);
      this.gfx.fillStyle(0xff1e56, 0.24 + 0.38 * progress);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 1.25, this.radiusY * 1.15);
      this.gfx.lineStyle(2.5, 0xffd466, 0.95 * pulse);
      this.gfx.strokeEllipse(
        this.x,
        this.groundY,
        this.radiusX * 2 * (1.18 - progress * 0.18),
        this.radiusY * 1.9 * (1.18 - progress * 0.18)
      );
      for (let i = 0; i < 6; i++) {
        const a = this.animTime * 2.8 + (i * Math.PI) / 3;
        const u = ((this.animTime * 1.8 + i * 0.19) % 1);
        const px = this.x + Math.cos(a) * this.radiusX * 0.72 * (1 - u * 0.45);
        const py = this.groundY + Math.sin(a) * this.radiusY * 0.55 - u * 38 * progress;
        this.dropGfx.lineStyle(2, i % 2 === 0 ? 0xff3662 : 0xc77dff, (1 - u) * 0.9);
        this.dropGfx.lineBetween(px, py, px, py + 8);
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
      if (progress > 0.4) {
        drawLeader(this.dropGfx, this.x, this.groundY, (progress - 0.4) / 0.6, 0x38c8ff, 0xeafaff);
      }
    }
  }

  private drawActive(progress: number): void {
    this.gfx.clear();
    this.dropGfx.clear();
    const fade = 1 - Math.max(0, (progress - 0.65) / 0.35);

    if (this.heat) {
      this.heat.erupt(this.gfx, this.dropGfx, progress);
    } else if (this.type === 'spike_trap') {
      this.gfx.fillStyle(0xdc273d, 0.26 * fade);
      this.gfx.fillRect(this.x - this.radiusX, this.groundY - this.radiusY, this.radiusX * 2, this.radiusY * 2);
      this.gfx.lineStyle(2, 0xff5a6e, 0.9 * fade);
      this.gfx.strokeRect(this.x - this.radiusX, this.groundY - this.radiusY, this.radiusX * 2, this.radiusY * 2);

      // Tall beveled 3-tone razor iron spikes jutting upward + base dust pop
      const snap = progress < 0.12 ? 1 - (1 - progress / 0.12) ** 3 : fade;
      const spikeH = 38 * snap;
      const popDust = Math.max(0, 1 - progress * 4.2);
      for (let gx = -30; gx <= 30; gx += 20) {
        for (let gy = -9; gy <= 9; gy += 18) {
          const sx = this.x + gx;
          const sy = this.groundY + gy;
          if (popDust > 0.02) {
            this.gfx.lineStyle(1.5, 0xe2d4c2, 0.65 * popDust).strokeEllipse(sx, sy + 1, 14 + (1 - popDust) * 14, 6 + (1 - popDust) * 5);
          }
          // Shadow bevel left
          this.dropGfx.fillStyle(0x4b5d70, 0.98 * fade).fillTriangle(sx - 6.5, sy, sx, sy + 1, sx, sy - spikeH);
          // Steel body right
          this.dropGfx.fillStyle(0xb6cde0, 0.98 * fade).fillTriangle(sx, sy + 1, sx + 6.5, sy, sx, sy - spikeH);
          // Specular razor edge glint
          this.dropGfx.fillStyle(0xffffff, 0.92 * fade).fillTriangle(sx - 0.8, sy - 2, sx + 2.4, sy - 2, sx, sy - spikeH);
          // Crimson glint near tip when fully extended
          if (progress > 0.08 && progress < 0.35) {
            this.dropGfx.lineStyle(1.4, 0xffffff, 0.85 * (1 - (progress - 0.08) / 0.27));
            this.dropGfx.lineBetween(sx - 4, sy - spikeH + 2, sx + 4, sy - spikeH + 2);
          }
        }
      }
    } else if (this.suspended) {
      const dropT = Math.min(1, progress / 0.22);
      const top = 175;
      const x = this.x,
        y = this.groundY;
      const py = y - top + dropT * dropT * (top - 13);
      this.suspended
        .setVisible(true)
        .setPosition(x, py)
        .setRotation(dropT * -0.16)
        .setAlpha(fade);
      if (dropT < 1) {
        drawChain(this.dropGfx, x, 0, x, py - 36);
        // Falling motion streaks
        this.dropGfx.lineStyle(2, 0xffe49c, 0.55 * dropT);
        this.dropGfx.lineBetween(x - 16, py - 24, x - 16, py - 58);
        this.dropGfx.lineBetween(x + 16, py - 24, x + 16, py - 58);
      } else {
        const burst = (progress - 0.22) / 0.78;
        const burstEase = 1 - (1 - burst) ** 3;
        const impactFlash = Math.max(0, 1 - burst * 4.5);
        this.gfx.fillStyle(0xff384c, 0.5 * fade);
        this.gfx.fillEllipse(x, y, this.radiusX * 2.15, this.radiusY * 2.15);
        if (impactFlash > 0.02) {
          this.gfx.fillStyle(0xfff2ba, 0.72 * impactFlash).fillEllipse(x, y - 4, this.radiusX * 1.4, this.radiusY * 1.3);
        }
        // Double expanding impact rings
        this.gfx.lineStyle(3.5, 0xffd46c, fade).strokeEllipse(x, y, this.radiusX * (1.1 + burstEase * 1.15), this.radiusY * (1.1 + burstEase * 1.15));
        this.gfx.lineStyle(1.8, 0xfff6d2, fade * 0.85).strokeEllipse(x, y, this.radiusX * (0.75 + burstEase * 0.9), this.radiusY * (0.75 + burstEase * 0.9));
        // Velocity-stretched glowing debris
        for (let i = 0; i < 12; i++) {
          const dir = i % 2 ? 1 : -1;
          const reach = (14 + i * 4.6) * (0.5 + burstEase * 1.2);
          const dx = dir * reach;
          const dy = Math.sin(Math.PI * Math.min(1, burst * 1.15)) * (26 + (i % 4) * 10);
          const px = x + dx;
          const py2 = y - 6 - dy;
          this.dropGfx.lineStyle(2.6, 0xffb83c, 0.85 * fade);
          this.dropGfx.lineBetween(px, py2, px - dir * 8 * (1 - burst), py2 + 4);
          this.dropGfx.fillStyle(i % 3 ? 0xffd066 : 0xfff6d4, fade).fillCircle(px, py2, 2.4 * (1 - burst * 0.4));
        }
      }
    } else if (this.pillar) {
      const rift = this.type === 'abyss_rift';
      const rise = Math.min(1, progress / 0.14);
      const height = (rift ? 136 : 112) * rise * fade;
      const hue = rift ? 0xcc4ef4 : 0x53ffda;
      const hot = rift ? 0xff70a6 : 0xe0fff8;
      const burstRing = Math.min(1, progress * 2.8);
      this.gfx.fillStyle(hue, 0.48 * fade).fillEllipse(this.x, this.groundY, this.radiusX * 2.05, this.radiusY * 2.05);
      this.gfx.lineStyle(2.6, hot, 0.78 * (1 - burstRing * 0.7) * fade).strokeEllipse(
        this.x,
        this.groundY,
        this.radiusX * (1.3 + burstRing * 0.95),
        this.radiusY * (1.3 + burstRing * 0.95)
      );
      const flicker = Math.sin(this.animTime * 23);
      this.pillar
        .setVisible(true)
        .setAlpha(0.94 * fade)
        .setScale((this.radiusX / 100) * (1 + 0.05 * Math.cos(this.animTime * 19)), (height * (1 + 0.08 * flicker)) / 286);
      this.pillar.setRotation(0.045 * flicker);
      // Swirling helical wisps & velocity-stretched embers climbing the pillar
      for (let i = 0; i < 6; i++) {
        const u = ((this.animTime * 2.2 + i * 0.17) % 1);
        const a = this.animTime * 5.2 + i * 1.15;
        const spread = this.radiusX * 0.62 * (1 - u * 0.35);
        const px = this.x + Math.cos(a) * spread;
        const py = this.groundY - height * (0.15 + 0.95 * u);
        this.dropGfx.lineStyle(2.4, i % 2 ? hue : hot, (1 - u * 0.75) * fade);
        this.dropGfx.lineBetween(px, py, px - Math.sin(a) * 6, py + 12);
        this.dropGfx.fillStyle(hot, (1 - u * 0.6) * fade).fillCircle(px, py, 2.6 * (1 - u * 0.45));
      }
    } else if (this.type === 'lightning_strike') {
      this.lightning ??= createSkyStrike(this.gfx.scene, this.x, this.groundY, this.radiusX, 0xe2fbff, 0x38c8ff);
      this.lightning.render(progress);
      // Damage stays active after the return flash fades.
      this.gfx.fillStyle(0x5ae8ff, 0.34 * fade);
      this.gfx.fillEllipse(this.x, this.groundY, this.radiusX * 2, this.radiusY * 1.95);
    }
  }

  public destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.clearLightning();
    this.plate.destroy();
    this.suspended?.destroy();
    this.pillar?.destroy();
    this.heat?.destroy();
    this.gfx.destroy();
    this.dropGfx.destroy();
  }
}
