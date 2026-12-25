// Only the host chooses a landing point. Snapshots carry its simulation clock
// so the cracks, warning and dive all freeze together during hitstop.
export type GargoyleCue = { elapsedMs: number; x: number; y: number };
export const GARGOYLE = {
  perchX: 682, perchY: 216,
  breakMs: 540, diveMs: 1190, impactMs: 1590,
  radiusX: 88, radiusY: 44,
} as const;

export class GargoyleAmbush {
  private waitMs = 7800;
  cue?: GargoyleCue;

  update(dtMs: number, health: number, hero: { x: number; groundY: number }, crimsonX?: number): boolean {
    if (!this.cue) {
      this.waitMs -= dtMs;
      if (health > 0.7 && this.waitMs > 0) return false;
      // Dive at the hero's open flank, still within the 88px impact. Two
      // direct dives at the same point would hide one twin behind the other.
      const flank = crimsonX === undefined ? 0
        : hero.x < 168 || (hero.x <= 792 && crimsonX < hero.x) ? 64 : -64;
      this.cue = {
        elapsedMs: 0,
        x: Math.min(864, Math.max(96, hero.x + flank)),
        y: Math.min(462, Math.max(350, hero.groundY)),
      };
      return false;
    }
    const previous = this.cue.elapsedMs;
    this.cue.elapsedMs = Math.min(previous + dtMs, GARGOYLE.impactMs);
    return previous < GARGOYLE.impactMs && this.cue.elapsedMs === GARGOYLE.impactMs;
  }
}
