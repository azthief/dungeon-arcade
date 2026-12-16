import test from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const {
  module: { STAGE_DEFS },
} = await runnerImport('./src/data/stages.ts');
const {
  module: { crossesWave, GateHold, junctions, placeExits, routeOptions, routeWave },
} = await runnerImport('./src/systems/StageRoute.ts');
const {
  module: { WaveDirector },
} = await runnerImport('./src/systems/WaveDirector.ts');

test('all paths preserve secret entrances, objectives, every encounter and the original boss room', () => {
  const completed = [];
  for (const stage of Object.values(STAGE_DEFS)) {
    const { id, waves } = stage;
    const before = structuredClone(waves);
    for (const door of stage.secretDoors) {
      const index = waves.findIndex((w) => w.triggerX > door.x);
      assert.deepEqual(routeOptions(stage, index), [], id + ' secret corridor');
    }
    const visit = (index, state, previous, visited) => {
      const current = state && junctions[id][state.next][state.choice];
      const options = routeOptions(stage, index, current);
      if (current?.reverse && waves[index].isBoss) assert.equal(options.length, 1);
      for (const gate of placeExits(options, previous?.lockMinX ?? 0)) {
        assert.ok(gate.x > previous.lockMinX + 100 && gate.x < previous.lockMaxX - 100, id);
        for (const door of stage.secretDoors) {
          if (gate.direction === 'up') assert.ok(Math.abs(door.x - gate.x) > 78 + 58, id + ' colliding doors');
        }
      }
      const branches = options.length ? options.map((_, choice) => ({ next: index, choice })) : [state];
      for (const branch of branches) {
        const route = waves[index].isBoss ? undefined : branch;
        const passage = route && junctions[id][route.next][route.choice];
        const room = routeWave(stage, index, route);
        assert.equal(room.id, index + 1);
        assert.equal(room.gimmickEvent, waves[index].gimmickEvent);
        if (room.gimmickEvent) assert.equal(room.lockMinX, waves[index].lockMinX);
        assert.equal(room.lockMaxX - room.lockMinX, 960);
        assert.ok(!visited.includes(room.lockMinX), id + ' repeated room');
        const reverse = !!passage?.reverse;
        const entry = reverse ? room.lockMaxX - 244 : room.lockMinX + 244;
        assert.equal(crossesWave(room, reverse, entry), false, id + ' premature battle');
        assert.equal(crossesWave(room, reverse, reverse ? room.lockMinX + 28 : room.lockMaxX - 28), true);
        if (previous && options.length === 0) {
          assert.equal(crossesWave(room, reverse, reverse ? previous.lockMinX : previous.lockMaxX), false);
          assert.ok(reverse ? room.lockMinX < previous.lockMinX : room.lockMinX > previous.lockMinX);
        }
        if (room.isBoss) {
          assert.deepEqual(room, waves.at(-1));
          assert.equal(visited.length, waves.length - 1);
          completed.push(id);
        } else visit(index + 1, route, room, [...visited, room.lockMinX]);
      }
    };
    visit(0, undefined, undefined, []);
    assert.deepEqual(waves, before);
  }
  assert.equal(completed.length, 10);
});

test('only the first room of a bounty path gets the advertised reinforcements', () => {
  for (const stage of Object.values(STAGE_DEFS)) {
    for (const [after, options] of Object.entries(junctions[stage.id])) {
      for (const [choice, p] of options.entries()) {
        const next = Number(after);
        for (let i = next; i < stage.waves.length - 1; i++) {
          const wave = routeWave(stage, i, { next, choice });
          const extras = i === next ? (p.challenge?.enemies ?? []) : [];
          assert.deepEqual(
            wave.spawns.map((s) => s.type),
            [...stage.waves[i].spawns.map((s) => s.type), ...extras]
          );
          if (p.challenge) assert.ok(p.hint.includes('+' + p.challenge.gold + 'G'));
        }
      }
    }
  }
});

test('deployments, including reserves and the thief, mirror in the same room at the same time', () => {
  const wave = routeWave(STAGE_DEFS.stage1, 3, { next: 2, choice: 0 });
  for (const formation of ['authored', 'advance', 'pack', 'ambush', 'pincer', 'crossfire']) {
    const normal = new WaveDirector(wave, formation, false, true);
    const reverse = new WaveDirector(wave, formation, false, true, true);
    for (let t = 0; t < 9000 && normal.pending; t += 40) {
      const expected = normal
        .tick(40, 1, [])
        .map((spawn) => ({ ...spawn, x: wave.lockMinX + wave.lockMaxX - spawn.x }));
      assert.deepEqual(reverse.tick(40, 1, []), expected);
    }
    assert.equal(reverse.pending, 0);
  }
});

test('a continuous directional hold by one hero selects a path, with a grace period and cancellation', () => {
  const exits = placeExits(junctions.stage1[2], 840);
  const up = { slot: 3, x: exits[0].x, y: 318, moveY: -1 };
  const down = { slot: 0, x: exits[1].x, y: 488, moveY: 1 };
  const hold = new GateHold();
  assert.equal(hold.tick(400, exits, [up]), false);
  assert.equal(hold.progress, 0);
  for (const invalid of [{ x: up.x + 80 }, { moveY: 1 }, { y: 400 }, { moveY: 0 }]) {
    hold.tick(100, exits, [up]);
    assert.equal(hold.index, 0);
    assert.equal(hold.tick(250, exits, [{ ...up, ...invalid }]), false);
    assert.equal(hold.progress, 0);
  }
  hold.tick(180, exits, [up]);
  assert.equal(hold.tick(100, exits, [down, up]), false);
  assert.equal(hold.index, 0);
  assert.equal(hold.tick(160, exits, [down]), false);
  assert.equal(hold.index, 1);
  assert.equal(hold.progress, 0.5);
  assert.equal(hold.tick(160, exits, [down]), true);
});
