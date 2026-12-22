import { VESPER_BREATH } from '../data/vesper';

type Target = { x: number; groundY: number; z: number };

export type Beam =
  | { kind: 'eye'; x: number; y: number; tx: number; ty: number; blocked?: boolean }
  | { kind: 'breath'; x: number; lane: number; endLane?: number; facing: number; reach?: number }
  | { kind: 'eclipse'; x: number; lane: number; facing: number };

type EyeBeam = Extract<Beam, { kind: 'eye' }>;

// Intersect the ray with each resting guardian's silhouette, starting at
// the eye. Both the renderer and collision checks use the nearest cutoff.
export function clipEyeBeam(beam: EyeBeam, statues: ReadonlyArray<Pick<Target, 'x' | 'groundY'>>): EyeBeam {
  const dx = beam.tx - beam.x;
  const dy = beam.ty - beam.y;
  if (!dx) return beam;
  let end = 1;
  for (const statue of statues) {
    const t = (statue.x - beam.x) / dx;
    if (t <= 0 || t > end) continue;
    const y = beam.y + t * dy;
    if (y >= statue.groundY - 94 && y <= statue.groundY) end = t;
  }
  return end < 1 ? { ...beam, tx: beam.x + dx * end, ty: beam.y + dy * end, blocked: true } : beam;
}

function touches(beam: Beam, p: Target): boolean {
  if (beam.kind === 'eye') {
    const dx = beam.tx - beam.x;
    const dy = beam.ty - beam.y;
    const px = p.x - beam.x;
    if (beam.blocked && (p.x - beam.tx) * dx > 0) return false;
    const py = p.groundY - 26 - beam.y;
    const t = Math.max(0, Math.min(1, (px * dx + py * dy) / Math.max(1, dx * dx + dy * dy)));
    return Math.hypot(px - t * dx, py - t * dy) < 34;
  }

  const forward = (p.x - beam.x) * beam.facing;
  if (beam.kind === 'breath') {
    const reach = beam.reach ?? VESPER_BREATH.reach;
    if (forward < VESPER_BREATH.near || forward > reach || p.z >= VESPER_BREATH.clearHeight) return false;
    // Each hero crosses a different point on the sloping ray.
    const t = Math.max(0, forward) / reach;
    const lane = beam.lane + ((beam.endLane ?? beam.lane) - beam.lane) * t;
    return Math.abs(p.groundY - lane) <= VESPER_BREATH.halfWidth;
  }
  return forward >= 12 && Math.abs(p.groundY - beam.lane) <= 34 && p.z < 80;
}

// One tracker per boss. A blocked or evaded contact still consumes that
// player's pulse. A second player can be hit independently in the same frame.
export class BeamHits {
  private next = new Map<Target, number>();

  reset(): void {
    this.next.clear();
  }

  contact(beam: Beam, player: Target, nowMs: number): boolean {
    if (nowMs < (this.next.get(player) ?? 0) || !touches(beam, player)) return false;
    const interval = beam.kind === 'eye' ? 780 : beam.kind === 'breath' ? 440 : Infinity;
    this.next.set(player, nowMs + interval);
    return true;
  }
}
