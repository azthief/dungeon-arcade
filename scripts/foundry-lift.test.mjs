import test from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const { module: { FoundryLift, LIFT } } = await runnerImport('./src/systems/FoundryLift.ts');
const { module: { STAGE_DEFS } } = await runnerImport('./src/data/stages.ts');
const { module: { junctions, routeWave } } = await runnerImport('./src/systems/StageRoute.ts');
const next = Number(Object.keys(junctions.stage3).find(i => junctions.stage3[i][0].arrival === 'lift'));
const room = routeWave(STAGE_DEFS.stage3, next, { next, choice: 0 });

function fighter(spawn) {
  return {
    ...spawn, enemyType: spawn.type, alive: true, vx: 0, vy: 0, vz: 0, z: 0,
    hasAnim: () => true, playAnim(key) { this.anim = key; },
    syncVisuals() {}, syncHpBar() {}, setMotionAction() {},
    updateBasePhysics(dt) {
      this.x += this.vx * dt;
      this.groundY += this.vy * dt;
      this.z = Math.max(0, this.z + this.vz * dt);
      this.vz -= 1280 * dt;
    },
  };
}

test('lift drops the authored roster above the deck at a fixed cadence and waits until the top', () => {
  const lift = new FoundryLift(room);
  const drops = [];
  const landings = [];
  let last;
  for (let time = 0; time < 20000; time += 20) {
    if (last && lift.control(last, .02) === 'land') {
      landings.push(last.enemyType);
      assert.equal(last.z, 0);
      last.alive = false;
    }
    const spawn = lift.advance(20);
    if (spawn) {
      assert.ok(spawn.x > room.lockMinX && spawn.x < room.lockMaxX);
      if (drops.length) assert.equal(time - drops.at(-1), LIFT.intervalMs);
      drops.push(time);
      last = fighter(spawn);
      lift.drop(last);
      assert.ok(last.z > last.groundY);
    }
    if (lift.pending === 0 && time < 14000) assert.ok(!lift.arrived);
  }
  assert.deepEqual(landings, room.spawns.map(s => s.type));
  assert.equal(lift.pending, 0);
  assert.equal(lift.arrived, true);
  assert.equal(lift.cue.progress, 1);
  assert.equal(lift.hitSwitch(lift.x, LIFT.switchY), false);
});

test('both hounds must reach and strike the lever, which only an in-range player hit can restart', () => {
  const lift = new FoundryLift(room);
  const enemies = [];
  let stops = 0;
  for (let i = 0; i < 1000 && !lift.arrived; i++) {
    for (const enemy of enemies) {
      const action = lift.control(enemy, .02);
      if (action !== 'strike') continue;
      stops++;
      assert.equal(enemy.enemyType, 'hellhound');
      assert.equal(enemy.anim, 'attack1');
      assert.ok(Math.abs(enemy.x - lift.x) <= 56);
      const cue = lift.cue;
      assert.equal(cue.stopped, true);
      assert.equal(lift.hitSwitch(lift.x + 200, LIFT.switchY, 76, 10), false);
      assert.equal(lift.hitSwitch(lift.x, LIFT.switchY - 100), false);
      const pending = lift.pending;
      for (let j = 0; j < 1200; j++) assert.equal(lift.advance(50), undefined);
      assert.equal(lift.pending, pending);
      assert.deepEqual(lift.cue, cue);
      // First a melee swing, then a projectile hits the red knob.
      assert.ok(stops === 1 ? lift.hitSwitch(lift.x - 76, LIFT.switchY, 65, 14) : lift.hitSwitch(lift.x + 40, LIFT.switchY));
      assert.equal(lift.cue.stopped, false);
    }
    const drop = lift.advance(20);
    if (drop) {
      enemies.push(fighter(drop));
      lift.drop(enemies.at(-1));
    }
  }
  assert.equal(stops, 2);
  assert.equal(lift.arrived, true);
  assert.equal(enemies.length, room.spawns.length);
});

test('interrupting the hound during windup returns it to normal AI and prevents sabotage', () => {
  const lift = new FoundryLift(room);
  const hound = fighter({ type: 'hellhound', x: lift.x + 140, groundY: 350 });
  lift.drop(hound);
  for (let i = 0; i < 200 && !(lift.cue.attacker?.windup > .6); i++) lift.control(hound, .02);
  assert.ok(lift.cue.attacker.windup > .6);
  hound.hurtTimer = 90;
  assert.equal(lift.control(hound, .02), undefined);
  hound.hurtTimer = 0;
  assert.equal(lift.control(hound, .02), undefined);
  assert.equal(lift.cue.attacker, undefined);
  assert.equal(lift.cue.stopped, false);
});
