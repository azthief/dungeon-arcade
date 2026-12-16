/** Local arcade rules use simulation time so hitstop never shortens a window. */
export const THROW_REACH = 64;
export const THROW_LANE = 29;
export const TOSS_MS = 485;
export const FINISH_WINDOW_MS = 185;

type Facing = -1 | 1;
type Body = { x: number; groundY: number; z: number; alive: boolean; knockdownTimer: number };

/** Prefer the requested side, but allow an over-the-shoulder throw from behind. */
export function grabTarget<T extends Body>(
  x: number,
  y: number,
  dir: Facing,
  enemies: readonly T[],
  unavailable: (enemy: T) => boolean
): T | undefined {
  let best: T | undefined,
    nearest = Infinity;
  for (const e of enemies) {
    const dx = e.x - x;
    const dy = Math.abs(e.groundY - y);
    if (
      !e.alive ||
      e.z > 12 ||
      e.knockdownTimer > 0 ||
      Math.abs(dx) > THROW_REACH ||
      dy > THROW_LANE ||
      unavailable(e)
    )
      continue;
    const score = Math.abs(dx) + dy * 1.6 + (dx * dir < 0 ? THROW_REACH : 0);
    if (score < nearest) {
      best = e;
      nearest = score;
    }
  }
  return best;
}

export class ThrowArc {
  readonly hit = new Set<object>();
  readonly wall: boolean;
  readonly endX: number;
  readonly duration: number;
  elapsed = 0;
  rotation = 0;

  constructor(
    private startX: number,
    private startY: number,
    private lane: number,
    private pivot: number,
    readonly dir: Facing,
    minX: number,
    maxX: number
  ) {
    const destination = pivot + dir * 276;
    this.endX = Math.max(minX, Math.min(maxX, destination));
    this.wall = this.endX !== destination;
    this.duration = Math.min(TOSS_MS, 245 + Math.abs(this.endX - pivot) * 0.87);
  }

  advance(dtMs: number) {
    this.elapsed = Math.min(this.duration, this.elapsed + dtMs);
    // Pull to the shoulder before release. A low arc intersects the next enemy's torso.
    const lift = Math.min(1, this.elapsed / 112);
    const flight = Math.max(0, (this.elapsed - 112) / (this.duration - 112));
    const releaseX = this.pivot + this.dir * Math.min(24, Math.abs(this.endX - this.pivot));
    const x = this.startX + (releaseX - this.startX) * lift + (this.endX - releaseX) * flight;
    const y = this.startY + (this.lane - this.startY) * lift;
    const z = 57 * lift * (1 - flight) + 148 * flight * (1 - flight);
    this.rotation = this.dir * (85 * lift + 275 * flight);
    return { x, y, z, released: lift === 1, landed: this.elapsed >= this.duration };
  }
}

// The sprite pivot is at the feet. Compensate for that offset to rotate around the torso.
export function spinBody(sprite: { x: number; y: number; angle: number }, angle: number): void {
  const rad = (angle * Math.PI) / 180;
  sprite.angle = angle;
  sprite.x -= 32 * Math.sin(rad);
  sprite.y -= 32 * (1 - Math.cos(rad));
}

export class FinishWindow {
  remaining = 0;
  armed = false;

  tick(ms: number): void {
    this.remaining = Math.max(0, this.remaining - ms);
  }
  open(bonusMs = 0): void {
    this.remaining = FINISH_WINDOW_MS + bonusMs;
  }
  press(): void {
    this.armed = this.remaining > 0;
    this.remaining = 0;
  }
  reset(): void {
    this.armed = false;
    this.remaining = 0;
  }
}

export interface Merit {
  unhurt: boolean;
  chain: boolean;
  technique: boolean;
}

export type Award = ReturnType<typeof gradeWave> & { routeGold?: number };

export function gradeWave(merit: Merit) {
  const n = Number(merit.unhurt) + Number(merit.chain) + Number(merit.technique);
  return { ...merit, rank: ['C', 'B', 'A', 'S'][n], gold: [0, 15, 30, 50][n], score: [100, 300, 600, 1000][n] };
}

/** A single set of goals for the party. The host pays each wave exactly once. */
export class WaveMerit {
  current?: Merit;
  private consecutive = 0;

  begin(): void {
    this.current = { unhurt: true, chain: false, technique: false };
    this.consecutive = 0;
  }

  hit(): void {
    if (this.current && ++this.consecutive >= 6) this.current.chain = true;
  }

  breakChain(damaged: boolean): void {
    if (damaged && this.current) this.current.unhurt = false;
    this.consecutive = 0;
  }

  technique(): void {
    if (this.current) this.current.technique = true;
  }

  claim(): Award | undefined {
    const earned = this.current;
    this.current = undefined;
    return earned && gradeWave(earned);
  }
}
