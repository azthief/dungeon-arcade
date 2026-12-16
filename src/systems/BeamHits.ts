type Target = { x: number; groundY: number; z: number };

export type Beam =
  | { kind: 'eye'; x: number; y: number; tx: number; ty: number }
  | { kind: 'breath' | 'eclipse'; x: number; lane: number; facing: number };

function touches(beam: Beam, p: Target): boolean {
  if (beam.kind === 'eye') {
    const dx = beam.tx - beam.x;
    const dy = beam.ty - beam.y;
    const px = p.x - beam.x;
    const py = p.groundY - 26 - beam.y;
    const t = Math.max(0, Math.min(1, (px * dx + py * dy) / Math.max(1, dx * dx + dy * dy)));
    return Math.hypot(px - t * dx, py - t * dy) < 34;
  }

  const forward = (p.x - beam.x) * beam.facing;
  const offset = Math.abs(p.groundY - beam.lane);
  return beam.kind === 'breath'
    ? forward >= -18 && forward <= 425 && offset <= 44 && p.z < 58
    : forward >= 12 && offset <= 34 && p.z < 80;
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
