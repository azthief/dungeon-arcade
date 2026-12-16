import Phaser from 'phaser';
import type { NetRockfall } from '../net/CoopProtocol';
import { fixtureSprite } from './FixtureArt';

const radius = 30;
export const ROCK_ENTRY_OFFSET = 26;

function rock(scene: Phaser.Scene) {
  const body =
    fixtureSprite(scene, 'boulder', 0, -radius + 2, radius * 2 + 3, radius * 2 + 3) ??
    scene.add.circle(0, -radius + 2, radius, 0x726978).setStrokeStyle(3, 0xfca95d);
  const shadow = scene.add.image(0, 3, 'fx_shadow').setDisplaySize(93, 27);
  const heat = scene.add
    .image(6, 0, 'fx_soft_glow')
    .setTint(0xff7728)
    .setDisplaySize(100, 33)
    .setBlendMode(Phaser.BlendModes.ADD);
  const sparks = scene.add.graphics();
  const eyes = [-8, 8].map((x) =>
    scene.add.image(x, -4, 'fx_soft_glow').setDisplaySize(17, 14).setTint(0xff901e).setBlendMode(Phaser.BlendModes.ADD)
  );
  const face = scene.add.container(0, body.y, eyes);
  const group = scene.add.container(0, 0, [shadow, heat, body, face, sparks]);
  return { body, heat, face, sparks, group };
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
    if (state?.warning) {
      const { y, progress } = state.warning;
      const pulse = Math.sin(progress * Math.PI * 4) ** 2;
      // An incoming cue at the mouth of the tunnel leaves the walking lane clear.
      for (let j = 0; j < 3; j++) {
        const x = right - 26 - j * 17 - 8 * pulse;
        const alpha = 0.65 + 0.35 * Math.sin(progress * 14 + j);
        for (const [width, color] of [
          [8, 0x270f12],
          [5, 0xff6030],
          [2, 0xffefa7],
        ]) {
          cue
            .lineStyle(width, color, alpha)
            .beginPath()
            .moveTo(x, y - 16)
            .lineTo(x - 11, y - 3)
            .lineTo(x, y + 10)
            .strokePath();
        }
      }
    }

    const count = state?.stones.length ?? 0;
    while (this.stones.length < count) this.stones.push(rock(this.scene));
    this.stones.forEach(({ body, heat, face, sparks, group }, i) => {
      const b = state?.stones[i];
      if (!b) {
        group.setVisible(false);
        return;
      }
      const catchUp = !group.visible || group.y !== b.y || Math.abs(b.x - group.x) > 60;
      const x = catchUp ? b.x : Phaser.Math.Linear(group.x, b.x, interpolate);
      const distance = right + ROCK_ENTRY_OFFSET - x;
      group
        .setVisible(true)
        .setPosition(x, b.y)
        .setDepth(b.y + 3);
      body.setRotation(-distance / radius);
      face.setRotation(body.rotation);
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
