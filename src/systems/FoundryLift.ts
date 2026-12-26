import type { Enemy } from '../entities/Enemy';
import type { WaveDefinition } from '../types/game';
import type { Arrival } from './WaveDirector';

export const LIFT = { intervalMs: 2500, switchOffset: 546, switchY: 411, windupMs: 820 } as const;
export type LiftCue = {
  x: number;
  travelMs: number;
  progress: number;
  stopped: boolean;
  falling?: { x: number; y: number; z: number };
  attacker?: { x: number; y: number; windup: number };
};

// Only the host runs the lift. Each fixed interval consumes exactly one slot
// in the original formation, even if the switch stays off indefinitely.
export class FoundryLift {
  readonly x: number;
  private travelMs = 0;
  private next = 0;
  private falling?: Enemy;
  private attacker?: Enemy;
  private windupMs = 0;
  private stopped = false;

  constructor(private readonly room: WaveDefinition) {
    this.x = room.lockMinX + LIFT.switchOffset;
  }

  get pending() { return this.room.spawns.length - this.next; }
  get durationMs() { return this.room.spawns.length * LIFT.intervalMs; }
  get arrived() { return this.travelMs >= this.durationMs; }

  get cue(): LiftCue {
    const fall = this.falling, hound = this.attacker;
    return {
      x: this.x, travelMs: Math.round(this.travelMs), stopped: this.stopped,
      progress: this.travelMs / this.durationMs,
      falling: fall?.alive ? { x: fall.x, y: fall.groundY, z: Math.round(fall.z) } : undefined,
      attacker: hound?.alive ? { x: Math.round(hound.x), y: Math.round(hound.groundY), windup: this.windupMs / LIFT.windupMs } : undefined,
    };
  }

  advance(dtMs: number): Arrival | undefined {
    if (this.stopped || this.arrived || dtMs <= 0) return;
    this.travelMs = Math.min(this.durationMs, this.travelMs + dtMs);
    if (!this.pending || this.travelMs < 400 + this.next * LIFT.intervalMs) return;
    const { type, offsetX, groundY } = this.room.spawns[this.next++];
    // Keep the landing target visible inside the shaft columns.
    const x = Math.max(this.room.lockMinX + 110, Math.min(this.room.lockMaxX - 110, this.room.triggerX + offsetX));
    return { type, x, groundY };
  }

  drop(enemy: Enemy) {
    this.falling = enemy;
    enemy.z = enemy.groundY + 55;
    enemy.vz = -30;
    enemy.playAnim(enemy.hasAnim('jump') ? 'jump' : 'walk');
    enemy.syncVisuals();
    enemy.syncHpBar();
  }

  // Replace regular AI only during the fall and the hound's one attempt.
  // Striking or stunning it interrupts the attempt before actual contact.
  control(enemy: Enemy, dtSec: number): 'land' | 'strike' | 'moving' | undefined {
    if (enemy !== this.falling && enemy !== this.attacker) return;
    if (!enemy.alive || enemy.hurtTimer > 0 || enemy.stunTimer > 0 || enemy.knockdownTimer > 0) {
      if (enemy === this.falling) this.falling = undefined;
      if (enemy === this.attacker) this.attacker = undefined;
      return;
    }
    const step = () => {
      enemy.updateBasePhysics(dtSec, this.room.lockMinX + 20, this.room.lockMaxX - 20);
      enemy.syncHpBar();
    };
    if (this.falling === enemy) {
      step();
      if (enemy.z > 0) return 'moving';
      this.falling = undefined;
      if (enemy.enemyType === 'hellhound' && !this.stopped && !this.arrived) {
        this.attacker = enemy;
        this.windupMs = 0;
      }
      return 'land';
    }
    if (this.arrived || this.stopped) {
      this.attacker = undefined;
      return;
    }
    const dx = this.x - enemy.x, dy = LIFT.switchY - enemy.groundY;
    enemy.facing = dx >= 0 ? 1 : -1;
    if (Math.abs(dx) > 56 || Math.abs(dy) > 14) {
      enemy.vx = Math.abs(dx) > 56 ? enemy.facing * 178 : 0;
      enemy.vy = Math.abs(dy) > 14 ? Math.sign(dy) * 126 : 0;
      enemy.playAnim('run');
      this.windupMs = 0;
    } else {
      enemy.vx = enemy.vy = 0;
      if (!this.windupMs) {
        enemy.playAnim('idle');
        enemy.setMotionAction('windup', LIFT.windupMs);
      }
      this.windupMs += dtSec * 1000;
      if (this.windupMs >= LIFT.windupMs - 110) enemy.playAnim('attack1');
      if (this.windupMs >= LIFT.windupMs) {
        this.attacker = undefined;
        this.stopped = true;
        step();
        return 'strike';
      }
    }
    step();
    return 'moving';
  }

  hitSwitch(x: number, y: number, reachX = 0, reachY = 0): boolean {
    if (!this.stopped || x < this.x - 32 - reachX || x > this.x + 52 + reachX ||
        Math.abs(y - LIFT.switchY) > 26 + reachY) return false;
    this.stopped = false;
    return true;
  }
}
