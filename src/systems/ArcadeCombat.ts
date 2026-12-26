/** Local arcade rules use simulation time so hitstop never shortens a window. */
export const FINISH_WINDOW_MS = 185;

export class FinishWindow {
  remaining = 0;
  armed = false;
  // Only a confirmed second normal exposes the two escape routes. A
  // four-hit chain still needs to time its finisher after the third hit.
  branchTargetX?: number;

  tick(ms: number): void {
    this.remaining = Math.max(0, this.remaining - ms);
    if (!this.remaining) this.branchTargetX = undefined;
  }
  open(bonusMs = 0, branchTargetX?: number): void {
    this.branchTargetX = branchTargetX;
    this.remaining = FINISH_WINDOW_MS + bonusMs;
  }
  press(): void {
    this.armed = this.remaining > 0;
    this.branchTargetX = undefined;
    this.remaining = 0;
  }
  reset(): void {
    this.branchTargetX = undefined;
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
