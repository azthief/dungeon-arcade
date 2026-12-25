import Phaser from 'phaser';
import { boltBreadth, boltLength, channelIndex, channels, type Point } from './Bolt';
import { spellImage } from './SpellArt';

const key = 'magic_discharge';
const w = 256, margin = 24, h = boltLength + margin * 2;
const add = Phaser.BlendModes.ADD;

// Bake tintable corona, hot core and secondary filaments once. An entire
// branching discharge then costs three sprites, with no per-frame uploads.
function bake(scene: Phaser.Scene) {
  if (scene.textures.exists(key)) return;
  const atlas = scene.textures.createCanvas(key, w * channels.length, h * 3)!;
  const c = atlas.getContext();
  c.strokeStyle = 'white';
  c.lineJoin = c.lineCap = 'round';
  function stroke(path: Point[], width: number, alpha: number) {
    c.beginPath();
    c.lineWidth = width;
    c.globalAlpha = alpha;
    c.moveTo(...path[0]);
    for (let i = 1; i < path.length; i++) c.lineTo(...path[i]);
    c.stroke();
  }
  function taper(path: Point[]) {
    const gradient = c.createLinearGradient(...path[0], ...path[path.length - 1]);
    gradient.addColorStop(0, 'white');
    gradient.addColorStop(0.52, 'rgba(255,255,255,.7)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    c.strokeStyle = gradient;
  }
  channels.forEach(({ trunk, forks, twigs }, i) => {
    for (let row = 0; row < 3; row++) {
      atlas.add(i + '-' + row, 0, i * w, h * row, w, h);
      c.save();
      c.translate(i * w + w / 2, row * h + margin);
      c.beginPath();
      c.rect(1 - w / 2, 1 - margin, w - 2, h - 2);
      c.clip();
      if (row === 0) {
        for (let width = 66; width > 3; width *= 0.84) {
          stroke(trunk, width, Math.min(0.94, 15 / (width * width)));
        }
        for (const fork of forks) {
          taper(fork);
          stroke(fork, 10, 0.1);
          stroke(fork, 4, 0.27);
          stroke(fork, 2, 0.9);
        }
        for (const twig of twigs) {
          taper(twig);
          stroke(twig, 1.6, 0.69);
        }
      } else if (row === 1) {
        stroke(trunk, 3.5, 1);
        for (const fork of forks) {
          taper(fork);
          stroke(fork.slice(0, Math.ceil(fork.length * 0.74)), 1.25, 0.78);
          stroke(fork, 0.7, 0.45);
        }
      } else {
        // A second discharge retraces the main channel but can split off
        // between junctions. Both terminals remain fixed, even on short arcs.
        const echo: Point[] = trunk.map(([x, y], j) =>
          [x + 16 * Math.sin(j * 0.57 + i) * Math.sin(Math.PI * y / boltLength), y]);
        stroke(echo, 5, 0.23);
        stroke(echo, 1.8, 0.95);
        for (const path of [...forks, ...twigs]) {
          taper(path);
          stroke(path, 1.25, 0.91);
        }
      }
      c.restore();
    }
  });
  atlas.setFilter(Phaser.Textures.FilterMode.LINEAR);
  atlas.refresh();
}

// Two fast peaks followed by an ionized trail. Reuse the same geometry for
// chain links, sky strikes and bridge hazards, with the tint set by the caster.
export function createArc(
  scene: Phaser.Scene, [x, y]: Point, [tx, ty]: Point,
  outer: number, inner: number, depth: number, name: string
) {
  bake(scene);
  const id = channelIndex(tx, ty);
  const length = Math.hypot(tx - x, ty - y);
  const breadth = boltBreadth(length);
  const angle = Math.atan2(ty - y, tx - x) - Math.PI / 2;
  const layers = [outer, inner, inner].map((color, row) =>
    scene.add.image(x, y, key, id + '-' + row).setName(name)
      .setOrigin(0.5, margin / h).setDisplaySize(w * breadth, h * length / boltLength)
      .setRotation(angle).setDepth(depth).setTint(color).setBlendMode(add));
  function render(p: number) {
    const flash = (1 - p) * (Math.exp(-5 * p) + 0.95 * Math.exp(-100 * (p - 0.33) ** 2));
    const residual = (1 - p) ** 0.7;
    layers[0].setAlpha(Math.min(1, flash + 0.49 * residual));
    layers[1].setAlpha(Math.min(1, 1.3 * flash + 0.27 * residual));
    layers[2].setAlpha(residual * (0.56 + 0.42 * Math.cos(29 * p)));
  }
  return { layers, render };
}

export function createSkyStrike(
  scene: Phaser.Scene, x: number, y: number, width: number, inner: number, outer: number
) {
  const bolt = createArc(scene, [x, -8], [x, y], outer, inner, y + 22, 'spell:thunder');
  const glow = spellImage(scene, 'light', x, y - 49, width * 3.3, 245)
    .setDepth(y - 2).setTint(outer).setBlendMode(add);
  const contact = spellImage(scene, 'star', x, y - 4, 1, 1)
    .setDepth(y + 25).setTint(inner).setBlendMode(add);
  const wave = spellImage(scene, 'wave', x, y, 1, 1)
    .setDepth(y + 2).setTint(outer).setBlendMode(add);
  const sparks = scene.add.graphics().setPosition(x, y).setDepth(y + 24).setBlendMode(add);
  const bits = Array.from({ length: 16 }, (_, i) => ({
    dx: (i % 2 ? -1 : 1) * width * (0.4 + 1.35 * Math.sin(i * 7 + x) ** 2),
    dy: 18 + Math.cos(i * 21 + y) ** 2 * 68,
    delay: 0.17 * Math.sin(i * 9) ** 2,
  }));
  function render(p: number) {
    bolt.render(p);
    const fade = 1 - p;
    const burst = 1 - fade ** 4;
    glow.setAlpha(0.76 * fade);
    contact.setDisplaySize(width * (1.8 + 2.8 * burst), 85 * fade ** 2).setAlpha(fade ** 2);
    wave.setDisplaySize(width * 2.8 * burst, width * 0.93 * burst).setAlpha(fade ** 1.9);
    sparks.clear();
    for (const { dx, dy, delay } of bits) {
      const t = (p - delay) / (1 - delay);
      if (t < 0) continue;
      const px = dx * t * (2 - t), py = dy * t * (2.95 * t - 3.32);
      const sx = dx * (2 - 2 * t) * 0.07, sy = dy * (5.9 * t - 3.32) * 0.07;
      sparks.lineStyle(3.8, outer, 0.48 * fade).lineBetween(px, py, px - sx, py - sy);
      sparks.lineStyle(1.3, inner, fade).lineBetween(px, py, px - sx, py - sy);
    }
  }
  return { layers: [...bolt.layers, glow, wave, contact, sparks], render };
}
