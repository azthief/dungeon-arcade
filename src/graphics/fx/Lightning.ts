import type Phaser from 'phaser';
import type { Point } from './Bolt';
import { createArc } from './Discharge';
import { animateSpell, flare } from './SpellEffects';

export { boltPath } from './Bolt';
export type Lightning = { t: 'lightning'; path: Point[]; color: number; thrust?: boolean };

export function showLightning(scene: Phaser.Scene, ev: Lightning) {
  const { path, color, thrust } = ev;
  if (path.length < 2) return;
  const ms = thrust ? 230 : 460;
  const links = path.slice(1).map((target, i) => {
    flare(scene, ...target, color, thrust ? 82 : 106, ms * 0.78);
    return createArc(scene, path[i], target, color, 0xeffaff, 5088, 'spell:chain');
  });
  animateSpell(scene, ms, links.flatMap((link) => link.layers), (p) => {
    // All hits land immediately. Let the return pulse travel down the chain.
    links.forEach((link, i) => link.render(p ** (1 + 0.14 * i)));
  });
}
