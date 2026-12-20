import type { ClassId } from '../types/game';

export const REVIVE_RADIUS_X = 72;
export const REVIVE_RADIUS_Y = 40;
export const REVIVE_BASE_MS = 2400;
export const REVIVE_DECAY_RATE = 0.4;

export interface DownedHero {
  slot: number;
  x: number;
  groundY: number;
}

export interface RescuerHero {
  slot: number;
  classId: ClassId;
  x: number;
  groundY: number;
  z: number;
  alive: boolean;
  incapacitated: boolean;
}

export interface SanctuaryBounds {
  x: number;
  groundY: number;
  radiusX: number;
  radiusY: number;
}

export interface ReviveEvent {
  slot: number;
  hpRatio: number;
  byCleric: boolean;
  reviveCount: number;
}

export function reviveHpRatio(reviveCountAfter: number, byCleric: boolean): number {
  const base = reviveCountAfter <= 1 ? 0.5 : reviveCountAfter === 2 ? 0.35 : 0.25;
  return Math.min(0.7, base + (byCleric ? 0.15 : 0));
}

export function reviveSpeedMultiplier(rescuers: readonly { classId: ClassId }[], inSanctuary: boolean): number {
  if (rescuers.length <= 0) return 0;
  const teamScale = 1 + (rescuers.length - 1) * 0.5;
  const clericScale = rescuers.some((r) => r.classId === 'cleric') ? 1.65 : 1;
  const sanctuaryScale = inSanctuary ? 1.4 : 1;
  return teamScale * clericScale * sanctuaryScale;
}

export class CoopReviveTracker {
  private progressMs = new Map<number, number>();
  private counts = new Map<number, number>();

  public reset(): void {
    this.progressMs.clear();
    this.counts.clear();
  }

  public clearSlot(slot: number): void {
    this.progressMs.delete(slot);
  }

  public getProgress(slot: number): number {
    return Math.min(1, (this.progressMs.get(slot) ?? 0) / REVIVE_BASE_MS);
  }

  public getReviveCount(slot: number): number {
    return this.counts.get(slot) ?? 0;
  }

  public tick(
    dtMs: number,
    downed: readonly DownedHero[],
    rescuers: readonly RescuerHero[],
    sanctuaries: readonly SanctuaryBounds[] = []
  ): ReviveEvent[] {
    const activeSlots = new Set(downed.map((d) => d.slot));
    for (const slot of this.progressMs.keys()) {
      if (!activeSlots.has(slot)) this.progressMs.delete(slot);
    }

    const revived: ReviveEvent[] = [];
    for (const target of downed) {
      const nearby = rescuers.filter(
        (r) =>
          r.alive &&
          !r.incapacitated &&
          r.slot !== target.slot &&
          r.z <= 12 &&
          Math.abs(r.x - target.x) <= REVIVE_RADIUS_X &&
          Math.abs(r.groundY - target.groundY) <= REVIVE_RADIUS_Y
      );
      const inSanctuary = sanctuaries.some((sz) => {
        const dx = (target.x - sz.x) / sz.radiusX;
        const dy = (target.groundY - sz.groundY) / sz.radiusY;
        return dx * dx + dy * dy <= 1.05;
      });
      const prev = this.progressMs.get(target.slot) ?? 0;
      if (nearby.length > 0) {
        const speed = reviveSpeedMultiplier(nearby, inSanctuary);
        const next = prev + dtMs * speed;
        if (next >= REVIVE_BASE_MS) {
          this.progressMs.delete(target.slot);
          const count = (this.counts.get(target.slot) ?? 0) + 1;
          this.counts.set(target.slot, count);
          const byCleric = inSanctuary || nearby.some((r) => r.classId === 'cleric');
          revived.push({
            slot: target.slot,
            hpRatio: reviveHpRatio(count, byCleric),
            byCleric,
            reviveCount: count,
          });
        } else {
          this.progressMs.set(target.slot, next);
        }
      } else if (prev > 0) {
        const decayed = Math.max(0, prev - dtMs * REVIVE_DECAY_RATE);
        if (decayed <= 0) this.progressMs.delete(target.slot);
        else this.progressMs.set(target.slot, decayed);
      }
    }
    return revived;
  }
}
