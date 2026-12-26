import type { ClassId, SecretDoorPlacement, StageId } from '../types/game';
import type { RouteKind } from './StageRoute';
import { boneHits } from './Catacombs';

// Optional side rooms use the same round-trip and loot rules as a vault,
// but never create a guardian, advance the campaign or count as boss kills.
const caches = {
  wall: {
    labelKo: '용병의 병기고', roomTitleEn: 'MERCENARY ARMORY',
    rewardGold: 120, rewardWeaponId: 'crimson_flame', rewardExtraDrop: 'oil_pack',
  },
  floor: {
    labelKo: '이중 바닥 아래 밀실', roomTitleEn: 'HUNTER’S STASH',
    rewardGold: 160, rewardWeaponId: 'silver_storm', rewardExtraDrop: 'dagger_pack',
  },
  spirit: {
    labelKo: '안식의 예배당', roomTitleEn: 'CHAPEL OF REST',
    rewardGold: 100, rewardWeaponId: 'eclipse_relic', rewardExtraDrop: 'holy_water_pack',
  },
  shade: {
    labelKo: '그림자 무기고', roomTitleEn: 'SHADOW ARMORY',
    rewardGold: 180, rewardWeaponId: 'eclipse_relic', rewardExtraDrop: 'scroll',
  },
} as const;

export type Cache = { kind: keyof typeof caches; x: number };

export function cacheDoor({ kind, x }: Cache): SecretDoorPlacement {
  return {
    id: 'cache_' + kind, hiddenCache: true, x,
    roomTitleKo: caches[kind].labelKo, enemies: [], ...caches[kind],
  };
}

export const hatchY = 408;
export type SecretSite = {
  kind: 'keeper' | 'wall' | 'spirit' | 'seal' | 'shade';
  x: number;
  y: number;
};

export type SecretState = {
  rescued?: boolean;
  sealBroken?: boolean;
  caches: Cache[];
};

type Swing = { x: number; groundY: number; rangeX: number; rangeY: number };

export class CathedralSecrets {
  readonly state: SecretState = { caches: [] };
  private readonly bells = new Set<number>();
  readonly sites: SecretSite[] = [];

  constructor(private stage: StageId, private heroes: ClassId[]) {
    if (stage === 'stage1') {
      this.sites.push({ kind: 'keeper', x: 763, y: 344 });
      if (heroes.includes('mercenary')) this.sites.push({ kind: 'wall', x: 1452, y: 338 });
    }
    if (stage === 'stage2a' && heroes.includes('cleric')) {
      this.sites.push({ kind: 'spirit', x: 762, y: 342 });
    }
  }

  enterRoute(kind: RouteKind | undefined, left: number, devices: { x: number; groundY: number }[]) {
    if (this.stage !== 'stage1' || !kind) return;
    this.sites.length = 0;
    if (kind === 'bells') {
      for (const bell of devices) {
        this.sites.push({ kind: 'shade', x: bell.x + 42, y: bell.groundY + 94 });
      }
    }
    if (kind === 'bones') {
      this.sites.push({ kind: 'seal', x: left + 458, y: 404 }, { kind: 'seal', x: left + 1384, y: 404 });
      if (this.heroes.includes('cleric')) this.sites.push({ kind: 'spirit', x: left + 682, y: 340 });
    }
  }

  available(site: SecretSite): boolean {
    if (site.kind === 'keeper') return !this.state.rescued;
    if (site.kind === 'seal') return !this.state.sealBroken;
    return !this.state.caches.some(c => c.kind === site.kind);
  }

  // Both clients keep the same static geometry. Only the host decides when
  // to open a passage, including the actual chest or bell that was used.
  hit(actor: ClassId, released: boolean, swing: Swing, min: number, max: number): SecretSite | undefined {
    for (const site of this.sites) {
      const { x, y, kind } = site;
      if (x < min || x > max || !this.available(site) || kind === 'seal') continue;
      if (Math.abs(x - swing.x) > swing.rangeX + 27 || Math.abs(y - swing.groundY) > swing.rangeY + 15) continue;
      if (kind === 'wall' && actor !== 'mercenary') continue;
      if (kind === 'spirit' && actor !== 'cleric') continue;
      // The keeper gives the clue, not a mandatory key. A returning player
      // who remembers the shadow can use it without rescuing him again.
      if (kind === 'shade' && !released) continue;
      if (kind === 'keeper') this.state.rescued = true;
      else this.state.caches.push({ kind, x: kind === 'shade' ? x + 109 : x });
      return site;
    }
  }

  disarm(x: number): boolean {
    if (this.stage !== 'stage1' || this.state.caches.some(c => c.kind === 'floor')) return false;
    this.state.caches.push({ kind: 'floor', x: x - 103 });
    return true;
  }

  breakSeal(rock: { x: number; y: number }, min: number, max: number): SecretSite | undefined {
    if (this.state.sealBroken) return;
    const site = this.sites.find(s => s.kind === 'seal' && s.x >= min && s.x <= max &&
      boneHits(rock, { x: s.x, groundY: s.y, z: 0 }));
    if (site) this.state.sealBroken = true;
    return site;
  }

  ring(x: number): number {
    if (this.bells.has(x) || !this.sites.some(s => s.kind === 'shade' && s.x === x + 42)) return 0;
    this.bells.add(x);
    return this.bells.size;
  }

  blessings() {
    return new MalakorBlessings(this.bells.size === 2, !!this.state.sealBroken);
  }
}

export class MalakorBlessings {
  constructor(private toll = false, private wall = false) {}

  lightning(phase: number): number {
    if (phase !== 2) return 2;
    if (!this.toll) return 4;
    this.toll = false;
    return 2;
  }

  stopCharge(): boolean {
    if (!this.wall) return false;
    this.wall = false;
    return true;
  }
}
