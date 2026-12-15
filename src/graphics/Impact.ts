import Phaser from 'phaser';

export const impactProfiles = {
  block:  { stop: 24, radius: 30, shake: 0.002, duration: 58 },
  light:  { stop: 30, radius: 39, shake: 0.003, duration: 65 },
  combo:  { stop: 46, radius: 52, shake: 0.004, duration: 82 },
  heavy:  { stop: 82, radius: 74, shake: 0.007, duration: 118 },
  finish: { stop: 98, radius: 88, shake: 0.009, duration: 155 },
};

export type ImpactKind = keyof typeof impactProfiles;
export interface Impact {
  kind: ImpactKind;
  x: number;
  y: number;
  dir: 1 | -1;
  angle: number;
  color: number;
}

// One accent per swing, even when a single attack connects with a group.
export function showImpact(scene: Phaser.Scene, hit: Impact): void {
  const { radius, shake, duration } = impactProfiles[hit.kind];
  const big = hit.kind === 'heavy' || hit.kind === 'finish';
  const burst = scene.add.graphics({ x: hit.x, y: hit.y }).setDepth(5099).setAngle(hit.angle * hit.dir);
  const hue = hit.kind === 'finish' ? 0xff9938 : hit.color;
  const ray = (angle: number, length: number, halfWidth: number, color: number) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    burst.fillStyle(color);
    burst.fillTriangle(-s * halfWidth, c * halfWidth, c * length, s * length, s * halfWidth, -c * halfWidth);
  };
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const length = radius * [1.12, 0.33, 0.64, 0.43, 0.75, 0.26, 0.48, 0.4][i];
    ray(a, length, radius * 0.14, hue);
    ray(a, length * 0.8, radius * 0.085, 0xfffdf4);
  }
  burst.fillStyle(0xffffff).fillCircle(0, 0, radius * 0.105);
  burst.setScale(hit.dir * 0.78, 0.78);
  scene.tweens.add({
    targets: burst, scaleX: hit.dir * 1.15, scaleY: 1.15, duration: duration + 44, ease: 'Quad.easeOut',
    alpha: { from: 1, to: 0, ease: 'Quad.easeIn' },
    onComplete: () => burst.destroy(),
  });

  // Tapered fragments travel through the target, following the cut.
  const shards = scene.add.graphics({ x: hit.x, y: hit.y }).setDepth(5098).setAngle(hit.angle * hit.dir);
  const count = big ? 11 : 6;
  for (let i = 0; i < count; i++) {
    const a = (i / (count - 1) - 0.5) * 2.65 + 0.09 * Math.random();
    const len = radius * (0.51 + Math.random() * 0.52);
    const x = Math.cos(a) * len;
    const y = Math.sin(a) * len;
    shards.fillStyle(i % 3 ? hue : 0xffffff);
    shards.fillTriangle(x * 0.64, y * 0.64, x - 2, y + 1.7, x + 2, y - 1.7);
  }
  shards.setScale(hit.dir * 0.4, 0.4);
  scene.tweens.add({
    targets: shards, scaleX: hit.dir * 1.52, scaleY: 1.52, alpha: 0, duration: duration + 175,
    ease: 'Cubic.easeOut', onComplete: () => shards.destroy(),
  });
  scene.cameras.main.shake(duration, new Phaser.Math.Vector2(shake, shake * 0.65), false);
}
