/** A segment is four clean hits, two heavy hits or one perfect guard. */
export const SEGMENT = 4;
export const MAX_ECLIPSE = SEGMENT * 3;
export const RELEASE_MS = 6000;
export type EclipseAction = 'step' | 'release';
export type EclipseBlock = 'cooldown' | 'empty' | 'wall' | 'active';

export class EclipseGauge {
  private energy = SEGMENT;
  private remaining = 0;
  private cooldown = 0;

  get points(): number { return this.energy; }
  get activeMs(): number { return this.remaining; }
  get attackMultiplier(): number { return this.remaining > 0 ? 1.3 : 1; }

  restore(points = SEGMENT, activeMs = 0): void {
    this.energy = Math.max(0, Math.min(MAX_ECLIPSE, Math.floor(points)));
    this.remaining = Math.max(0, Math.min(RELEASE_MS, activeMs));
    this.cooldown = 0;
  }

  tick(dtMs: number): void {
    this.remaining = Math.max(0, this.remaining - dtMs);
    this.cooldown = Math.max(0, this.cooldown - dtMs);
  }

  earn(source: 'light' | 'heavy' | 'parry' | 'bell'): void {
    const gain = source === 'parry' || source === 'bell' ? SEGMENT : source === 'heavy' ? 2 : 1;
    this.energy = Math.min(MAX_ECLIPSE, this.energy + gain);
  }

  spend(action: EclipseAction, distance: number): EclipseBlock | undefined {
    if (this.cooldown > 0) return 'cooldown';
    if (action === 'release' && this.remaining > 0) return 'active';
    const cost = action === 'step' ? SEGMENT : MAX_ECLIPSE;
    if (this.energy < cost) return 'empty';
    if (action === 'step' && distance < 32) return 'wall';
    this.energy -= cost;
    this.cooldown = 380;
    if (action === 'release') this.remaining = RELEASE_MS;
  }
}
