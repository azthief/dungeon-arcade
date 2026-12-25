import type { Enemy } from '../entities/Enemy';
import type { Player } from '../entities/Player';
import type { StageGimmickCallbacks } from '../entities/StageGimmick';
import type { GimmickPlacement } from '../types/game';
import type { RouteKind } from './StageRoute';

// World coordinates. A warning and its impact share an id so guests can
// animate them without choosing a target or replaying the hit.
export type RouteCue = {
  id: number;
  type: 'captain' | 'gaze' | 'spores' | 'sanctuary' | 'storm';
  x: number;
  y: number;
  progress: number;
  active: boolean;
  stance?: Enemy['captainStance'];
};

export function routeFixtures(kind: RouteKind | undefined, left: number): GimmickPlacement[] {
  if (kind === 'braziers') return [
    { id: 'chapel-west', type: 'soul_brazier', x: left + 285, groundY: 350, labelKo: '[타격] 성화 점화' },
    { id: 'chapel-east', type: 'soul_brazier', x: left + 710, groundY: 452, labelKo: '[타격] 성화 점화' },
  ];
  if (kind === 'altars') return [
    { id: 'eclipse-west', type: 'blood_altar', x: left + 145, groundY: 346, maxHp: 100, labelKo: '소환 제단 ① 파괴' },
    { id: 'eclipse-east', type: 'blood_altar', x: left + 788, groundY: 354, maxHp: 100, labelKo: '소환 제단 ② 파괴' },
  ];
  return [];
}

const timings = {
  gaze: { warning: 1800, duration: 350, rest: 4200 },
  storm: { warning: 1150, duration: 420, rest: 3400 },
  spores: { warning: 860, duration: 1600, rest: 0 },
};

type Cast = {
  id: number;
  type: keyof typeof timings;
  x: number;
  y: number;
  age: number;
  poisoned?: Set<Player>;
};

function inside(p: Player, x: number, y: number, rx: number, ry: number): boolean {
  return ((p.x - x) / rx) ** 2 + ((p.groundY - y) / ry) ** 2 <= 1;
}

// One instance per physical combat room. Dropping the instance cancels all
// pending attacks, including those from enemies killed on the final frame.
export class RouteEncounter {
  readonly cues: RouteCue[] = [];
  private casts: Cast[] = [];
  private nextId = 1;
  private wait: number;
  private target = 0;
  private bellUsed = false;
  private heldMs = 0;

  constructor(readonly kind: RouteKind, private left: number, private right: number) {
    this.wait = kind === 'storm' ? 2200 : 2400;
  }

  get sanctified(): boolean { return this.heldMs >= 3000; }

  ring(x: number, party: Player[]): boolean {
    if (this.kind !== 'bells' || this.bellUsed || x < this.left || x > this.right) return false;
    this.bellUsed = true;
    for (const p of party) if (p.alive) p.eclipse.earn('bell');
    return true;
  }

  kill(enemy: Enemy, enemies: Enemy[], cb: StageGimmickCallbacks): void {
    if (this.kind === 'captain' && enemy.enemyType === 'mirror_knight') {
      for (const ally of enemies) if (ally.alive && ally !== enemy) ally.applyStun(3000);
      cb.onRingBurst(enemy.x, enemy.groundY - 42, 220, 0xffda76, 520);
      cb.onBanner('호위대장 격파!  ◆  남은 호위대가 3초간 기절합니다', '#ffe89c', 1700);
    }
    if (this.kind === 'spores' && enemy.enemyType === 'spore_mite') {
      this.casts.push({ type: 'spores', x: enemy.x, y: enemy.groundY, id: this.nextId++, age: 0, poisoned: new Set() });
    }
  }

  update(ms: number, party: Player[], enemies: Enemy[], cb: StageGimmickCallbacks): void {
    this.cues.length = 0;
    const type = this.kind;
    if (type === 'captain') {
      const leader = enemies.find(e => e.alive && e.enemyType === 'mirror_knight');
      if (leader) this.cues.push({
        type, id: 0, x: leader.x, y: leader.getLabelY(), progress: 0, active: true, stance: leader.captainStance,
      });
    }
    if (type === 'sanctuary') {
      const x = this.left + 450, y = 420;
      if (!this.sanctified && party.some(p => p.alive && !p.captureKind && p.z <= 0 && inside(p, x, y, 96, 45))) {
        this.heldMs = Math.min(3000, this.heldMs + ms);
        if (this.sanctified) {
          cb.onRingBurst(x, y, 180, 0xffef93, 540);
          cb.onBanner('성역 수호 성공!  ◆  이 방의 일식이 멎었습니다', '#ffeb96', 2000);
        }
      }
      this.cues.push({ type, id: 0, x, y, progress: this.heldMs / 3000, active: this.sanctified });
    }
    if ((type === 'storm' || type === 'gaze') && !this.casts.length) {
      this.wait -= ms;
      if (this.wait <= 0) {
        const heroes = party.filter(p => p.alive);
        if (!heroes.length) return;
        const hero = heroes[this.target++ % heroes.length];
        const x = type === 'storm' ? hero.x : (this.left + this.right) / 2;
        const y = type === 'storm' ? hero.groundY : 186;
        this.casts.push({ type, x, y, id: this.nextId++, age: 0 });
      }
      return;
    }
    for (let i = this.casts.length - 1; i >= 0; i--) {
      const cast = this.casts[i];
      const { type, id, x, y } = cast;
      const { warning, duration, rest } = timings[type];
      const before = cast.age;
      cast.age += ms;
      const active = cast.age >= warning;
      if (active && before < warning) {
        if (type === 'storm') {
          for (const p of party) {
            if (p.alive && p.z < 54 && inside(p, x, y, 62, 32)) cb.onHitPlayer(p, 16, x, 110, 150, true);
          }
          cb.onHitEnemiesInRadius(x, y, 62, 32, 44, 110, 125, 0x95eaff, 1, 1100);
        } else if (type === 'gaze') {
          for (const p of party) {
            if (p.alive && !p.captureKind && !p.awakened && p.invulnTimer <= 0 &&
                !p.isEvadeInvuln() && (x - p.x) * p.facing > 0) p.petrify(8);
          }
        }
      }
      if (cast.age >= warning + duration) {
        this.casts.splice(i, 1);
        this.wait = rest;
        continue;
      }
      if (active && cast.poisoned) {
        for (const p of party) {
          if (!p.alive || p.z >= 36 || p.awakened || p.captureKind || p.invulnTimer > 0 ||
              p.isEvadeInvuln() || cast.poisoned.has(p) || !inside(p, x, y, 68, 31)) continue;
          cast.poisoned.add(p);
          p.applyPoison(3200);
          cb.onFloatingText(p.x, p.groundY - 94, '맹독 포자!', '#bdff68');
        }
      }
      this.cues.push({ type, id, x, y, active, progress: active ? (cast.age - warning) / duration : cast.age / warning });
    }
  }
}
