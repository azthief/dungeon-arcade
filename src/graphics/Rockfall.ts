import Phaser from 'phaser';
import type { NetRockfall } from '../net/CoopProtocol';
import { STAGE1_CONFIG } from '../data/stage1';
import { BONE_ROCK } from '../systems/Catacombs';
import { bone, Ink, ink } from './boss/Ink';

// Keep a visible hazard even if the illustrated texture failed to load.
function fallbackBonePile() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 156;
  const c = canvas.getContext('2d')!;
  c.translate(78, 78);
  c.scale(2, 2);
  c.lineJoin = c.lineCap = 'round';
  const d = new Ink(c);
  d.oval(0, 0, 28, 28, '#402337');
  for (let i = 0; i < 9; i++) {
    d.at(0, 0, i * 2.4, () => {
      const radius = 15 + (i % 3) * 3;
      d.at(0, radius, 0.15, () => {
        d.path('M-20 -3Q-23 -10 -27 -5Q-30 -2 -26 0Q-29 5 -24 6L-19 2H17Q22 8 25 5Q28 2 24 -1Q27 -7 19 -6L16 -3Z', d.metal(-5, 10, bone));
        d.stroke('M-19 -1L16 -1', bone[0], 1.5);
      });
      d.stroke('M-22 -10Q0 4 21 -10', ink, 6);
      d.stroke('M-22 -10Q0 4 21 -10', bone[i % 3], 3);
    });
  }
  for (const [x, y, angle, scale] of [[-10, 12, 0.6, 0.8], [12, -8, -0.6, 0.9], [-6, -8, -0.2, 1.1]]) {
    d.at(x, y, angle, () => {
      d.path('M-11 -2C-14 -18 14 -18 11 -2L10 4L6 6L6 10Q0 13 -6 10L-6 6L-10 4Z', d.metal(-11, 23, bone));
      d.path('M0 1L-2 5H2Z', ink, null);
      d.stroke('M-3 8V10M0 8V11M3 8V10', ink, 1.3);
      d.pair(() => {
        d.oval(5, 0, 3.5, 3.5, ink, null);
        d.glow(5, 0, 6, '#ff5b20');
        d.oval(5, 0, 1.6, 1.2, '#ffcb59', null);
      });
    }, scale);
  }
  return canvas;
}

function rock(scene: Phaser.Scene) {
  const key = 'rolling_bones';
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, fallbackBonePile());
  const { diameter, rollRadius } = BONE_ROCK;
  const body = scene.add.image(0, 4 - rollRadius, key).setDisplaySize(diameter, diameter);
  const shadow = scene.add.image(0, 5, 'fx_shadow').setDisplaySize(186, 54);
  const heat = scene.add
    .image(12, 0, 'fx_soft_glow')
    .setTint(0xff7728)
    .setDisplaySize(200, 66)
    .setBlendMode(Phaser.BlendModes.ADD);
  const sparks = scene.add.graphics();
  const group = scene.add.container(0, 0, [shadow, heat, body, sparks]);
  return { body, heat, sparks, group };
}

// Reuse the sprites across successive crossings. Rotation, the dust trail and the
// sparks all follow distance travelled, so hit-stop freezes the entire effect.
export class Rockfall {
  private readonly warning: Phaser.GameObjects.Graphics;
  private readonly stones: ReturnType<typeof rock>[] = [];
  constructor(private scene: Phaser.Scene) {
    this.warning = scene.add.graphics().setDepth(4201);
  }

  draw(state: NetRockfall | undefined, right: number, interpolate: number) {
    const cue = this.warning.clear();
    const left = right - this.scene.scale.width;
    if (state?.warning) {
      const { y, progress, dir } = state.warning;
      const pulse = Math.sin(progress * Math.PI * 4) ** 2;
      // Mark the full sweep, even outside the hero's light in the crypt.
      const top = Math.max(STAGE1_CONFIG.walkMinY, y - BONE_ROCK.halfLane);
      const bottom = Math.min(STAGE1_CONFIG.walkMaxY, y + BONE_ROCK.halfLane);
      cue.fillStyle(0xff4a18, 0.05 + 0.05 * pulse).fillRect(left, top, right - left, bottom - top);
      for (const edge of [top, bottom]) {
        cue.lineStyle(1.5, 0xff582b, 0.38 + 0.28 * pulse).lineBetween(left, edge, right, edge);
        cue.lineStyle(2, 0xffc76b, 0.55 + 0.32 * pulse);
        for (let x = left + (dir * progress * 160) % 40 - 40; x < right; x += 40) {
          if (x + 17 > left) cue.lineBetween(Math.max(left, x), edge, Math.min(x + 17, right), edge);
        }
      }
      for (let j = 0; j < 3; j++) {
        const x = (dir === 1 ? left : right) + dir * (24 + j * 21 + 8 * pulse);
        const alpha = 0.65 + 0.35 * Math.sin(progress * 14 + j);
        for (const [width, color] of [
          [8, 0x270f12],
          [5, 0xff6030],
          [2, 0xffefa7],
        ]) {
          cue
            .lineStyle(width, color, alpha)
            .beginPath()
            .moveTo(x, y - 21)
            .lineTo(x + dir * 15, y)
            .lineTo(x, y + 21)
            .strokePath();
        }
      }
    }

    const count = state?.stones.length ?? 0;
    while (this.stones.length < count) this.stones.push(rock(this.scene));
    this.stones.forEach(({ body, heat, sparks, group }, i) => {
      const b = state?.stones[i];
      if (!b) {
        group.setVisible(false);
        return;
      }
      const catchUp = !group.visible || group.y !== b.y || Math.abs(b.x - group.x) > 60;
      const x = catchUp ? b.x : Phaser.Math.Linear(group.x, b.x, interpolate);
      const distance = (b.dir === 1 ? x - left : right - x) + BONE_ROCK.entryOffset;
      group
        .setVisible(true)
        .setPosition(x, b.y)
        .setDepth(b.y + 3);
      body.setRotation(b.dir * distance / BONE_ROCK.rollRadius);
      heat.setX(-12 * b.dir);
      sparks.setScale(-1.65 * b.dir, 1.65);
      heat.setAlpha(0.7 + 0.24 * Math.sin(distance * 0.14));
      sparks.clear();
      for (let k = 0; k < 13; k++) {
        const u = (distance / (76 + (k % 3) * 16) + k * 0.618) % 1;
        const dx = 6 + u * (48 + (k % 5) * 10);
        const dy = (k % 4) * 2 - 4 * u * (1 - u) * (6 + (k % 5) * 5);
        const size = 1 - u;
        if (k % 3 === 0) {
          sparks.fillStyle(0xbca99d, size * 0.19).fillEllipse(dx, dy + 1, 5 + 19 * u, 4 + 10 * u);
        } else {
          sparks
            .fillStyle(k % 2 ? 0xffad51 : 0xffefbf, size)
            .fillTriangle(dx, dy, dx + 6 * size, dy - 1, dx + size, dy + 2);
        }
      }
    });
  }
  destroy() {
    this.warning.destroy();
    this.stones.forEach((s) => s.group.destroy());
  }
}
