import type { RegularEnemyType, StageId, WaveDefinition, WaveSpawn } from '../types/game';

export type Formation = 'advance' | 'pincer' | 'pack' | 'crossfire' | 'ambush' | 'authored';

const formations: Record<StageId, Formation[]> = {
  stage1:  ['advance', 'pincer', 'ambush', 'crossfire'],
  stage2a: ['ambush', 'pack', 'pincer'],
  stage2b: ['advance', 'crossfire', 'pincer'],
  stage3:  ['pack', 'crossfire', 'pincer'],
  stage4:  ['pack', 'ambush', 'pincer'],
  stage4b: ['advance', 'pincer', 'ambush', 'crossfire'],
  stage5:  ['crossfire', 'ambush', 'pincer', 'advance'],
};

const isRanged = (sp: WaveSpawn) => ['cultist', 'magma_spider', 'fire_serpent', 'intellect_devourer'].includes(sp.type);
const isFast = (sp: WaveSpawn) => ['hellhound', 'flaming_sword', 'ghoul', 'blood_bat', 'spore_mite'].includes(sp.type);

export function chooseFormation(stage: StageId, wave: WaveDefinition, previous?: Formation, roll = Math.random()): Formation {
  if (wave.authoredFormation) return 'authored';
  // Give first-time players a readable front line before introducing rear attacks.
  if (stage === 'stage1' && wave.id === 1) return 'advance';
  const choices = formations[stage].filter(f => f !== previous &&
    (f !== 'crossfire' || wave.spawns.some(isRanged)) && (f !== 'pack' || wave.spawns.some(isFast)));
  return choices[Math.floor(roll * choices.length)] ?? 'advance';
}

interface Position {
  x: number;
  groundY: number;
}

export interface Arrival extends Position {
  type: RegularEnemyType;
}

export interface SpawnWarning extends Arrival {
  progress: number;
}

interface Deployment extends Arrival {
  at: number;
  reserve: boolean;
}

const warningMs = 580;

// Each entry keeps its authored monster. Timing is relative to either the start
// of the fight or the moment reserves are called, measured in simulation time.
function makePlan(wave: WaveDefinition, formation: Formation, flipLanes: boolean): Deployment[] {
  const roster = wave.spawns.slice();
  if (formation === 'pack') roster.sort((a, b) => Number(isFast(b)) - Number(isFast(a)));
  if (formation === 'crossfire') roster.sort((a, b) => Number(isRanged(b)) - Number(isRanged(a)));
  const frontCount = Math.ceil(roster.length / 2);
  return roster.map((sp, i) => {
    const reserve = i >= frontCount;
    const j = reserve ? i - frontCount : i;
    let left = sp.offsetX < 0;
    let inset = 64;
    let lane = sp.groundY;
    let at: number;
    switch (formation) {
      case 'authored': {
        // These coordinates describe a set piece around the trigger. A whole
        // line can enter together. Even the first unit gets the full warning.
        const target = wave.triggerX + sp.offsetX;
        inset = left ? target - wave.lockMinX : wave.lockMaxX - target;
        at = (reserve ? 0 : warningMs) + (sp.delayMs ?? 0);
        break;
      }
      case 'advance':
        // Staggered shield line, then the authored rear escort.
        left = reserve && left;
        inset = left ? 62 : Math.max(60, wave.lockMaxX - wave.triggerX - Math.abs(sp.offsetX));
        at = reserve ? j * 520 : i === 0 ? 0 : warningMs + (sp.delayMs ?? i * 300);
        break;
      case 'pincer':
        // Simultaneous pairs attack on opposing diagonals.
        left = i % 2 === 1;
        lane = (left !== reserve) ? 450 : 354;
        inset = j < 2 ? 68 : 164;
        at = (reserve ? 0 : warningMs) + Math.floor(j / 2) * 730;
        break;
      case 'pack':
        // The quickest hunters come through in a file, then the opposite side opens.
        left = reserve;
        lane = [400, 344, 456][j % 3];
        inset = 64 + (2 - j) * 46;
        at = j * 310 + (!reserve && j > 0 ? 340 : 0);
        break;
      case 'crossfire':
        // Ranged units stay on the edges, with melee screens closer to the party.
        left = i % 2 === 1;
        inset = isRanged(sp) ? 56 : 188;
        lane = [352, 450, 404][j % 3];
        at = j * 410 + (reserve ? 0 : warningMs);
        break;
      case 'ambush':
        // Alternating summoning circles inside the arena, always marked first.
        left = i % 2 === 1;
        inset = [225, 126, 82][j % 3];
        lane = [436, 368, 402][j % 3];
        at = j * 620 + (reserve ? 0 : warningMs);
        break;
    }
    inset = Math.min((wave.lockMaxX - wave.lockMinX) / 2, Math.max(52, inset));
    const x = left ? wave.lockMinX + inset : wave.lockMaxX - inset;
    return { type: sp.type, x, groundY: flipLanes ? 800 - lane : lane, at, reserve };
  });
}

export class WaveDirector {
  private elapsed = 0;
  private started = false;
  private reserveTime: number | null = null;
  private queue: Deployment[];
  public warnings: SpawnWarning[] = [];

  constructor(private readonly wave: WaveDefinition, readonly formation: Formation, flipLanes: boolean, thief: boolean, reverse = false) {
    this.queue = makePlan(wave, formation, flipLanes);
    if (thief) {
      this.queue.push({ type: 'shadow_thief', x: wave.lockMaxX - 54, groundY: 408, at: 2200, reserve: false });
    }
    if (reverse) {
      for (const spawn of this.queue) spawn.x = wave.lockMinX + wave.lockMaxX - spawn.x;
    }
  }

  public get pending(): number {
    return this.queue.length + this.warnings.length;
  }

  // Resolve the location before showing the marker. Never move it under a dodging player.
  private choosePosition(sp: Deployment, players: Position[]): Position {
    const mirrored = this.wave.lockMinX + this.wave.lockMaxX - sp.x;
    const options = [sp.x, mirrored].flatMap(x => [sp.groundY, 344, 460, 402].map(groundY => ({ x, groundY })));
    const clearance = (p: Position) => Math.min(1,
      ...players.map(hero => Math.hypot((hero.x - p.x) / 160, (hero.groundY - p.groundY) / 84)),
      ...this.warnings.map(w => Math.hypot((w.x - p.x) / 66, (w.groundY - p.groundY) / 38)));
    return options.reduce((best, option) => clearance(option) > clearance(best) ? option : best);
  }

  public tick(dtMs: number, alive: number, players: Position[]): Arrival[] {
    if (this.started && dtMs <= 0) return [];
    this.started = true;
    this.elapsed += dtMs;
    const arrivals: Arrival[] = [];
    this.warnings = this.warnings.filter(marker => {
      marker.progress += dtMs / warningMs;
      if (marker.progress < 1) return true;
      arrivals.push(marker);
      return false;
    });

    // Let quick clears pull the second group forward. A slow clear still gets
    // reinforcements after a bounded wait, even with altar summons on screen.
    if (this.reserveTime === null && !this.queue.some(sp => !sp.reserve && sp.type !== 'shadow_thief')) {
      const pressure = alive + arrivals.length + this.warnings.length;
      if (pressure <= 1 || this.elapsed >= 3950) this.reserveTime = this.elapsed;
    }

    this.queue = this.queue.filter(sp => {
      const warnAt = sp.reserve ? (this.reserveTime ?? Infinity) + sp.at : sp.at - warningMs;
      if (this.elapsed < warnAt) return true;
      const position = this.choosePosition(sp, players);
      const arrival = { ...position, type: sp.type };
      if (!sp.reserve && sp.at === 0) arrivals.push(arrival);
      else this.warnings.push({ ...arrival, progress: 0 });
      return false;
    });
    return arrivals;
  }
}
