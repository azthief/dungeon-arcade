import type { Player } from '../entities/Player';
import type { RouteCue } from './RouteEncounter';

const ordinary = { rx: 68, ry: 31, warning: 480 };
const garden = { rx: 96, ry: 44, warning: 860 };
const CLOUD_MS = 2000;
const POISON_MS = 2000;

export const sporeArea = (inGarden = false) => inGarden ? garden : ordinary;

type Cloud = {
  id: number;
  x: number;
  y: number;
  inGarden: boolean;
  age: number;
  poisoned: Set<Player>;
};

// Clouds can outlive the last enemy of a wave, including in secret rooms,
// the arena and boss fights. Only the host runs the contact checks.
export class SporeClouds {
  readonly cues: RouteCue[] = [];
  private clouds: Cloud[] = [];
  private nextId = -1; // Route attacks use non-negative IDs.

  emit(x: number, groundY: number, inGarden: boolean): void {
    this.clouds.push({ x, y: groundY, id: this.nextId--, inGarden, age: 0, poisoned: new Set() });
  }

  clear(): void {
    this.clouds.length = 0;
    this.cues.length = 0;
  }

  update(ms: number, party: Player[]): void {
    this.cues.length = 0;
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const cloud = this.clouds[i];
      const { x, y, id, inGarden } = cloud;
      const { rx, ry, warning } = sporeArea(inGarden);
      cloud.age += ms;
      if (cloud.age >= warning + CLOUD_MS) {
        this.clouds.splice(i, 1);
        continue;
      }
      const active = cloud.age >= warning;
      if (active) {
        for (const p of party) {
          if (!p.alive || p.z >= 36 || p.awakened || p.captureKind || p.invulnTimer > 0 ||
              p.isEvadeInvuln() || cloud.poisoned.has(p)) continue;
          if (((p.x - x) / rx) ** 2 + ((p.groundY - y) / ry) ** 2 > 1) continue;
          cloud.poisoned.add(p);
          p.applyPoison(POISON_MS);
        }
      }
      const progress = active ? (cloud.age - warning) / CLOUD_MS : cloud.age / warning;
      this.cues.push({ type: 'spores', id, x, y, active, progress, inGarden });
    }
  }
}
