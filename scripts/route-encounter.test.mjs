import test from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const { module: { RouteEncounter, routeFixtures } } = await runnerImport('./src/systems/RouteEncounter.ts');
const { module: { SporeClouds } } = await runnerImport('./src/systems/SporeClouds.ts');
const { module: { EclipseGauge, SEGMENT, MAX_ECLIPSE } } = await runnerImport('./src/systems/EclipseGauge.ts');
const { module: { STAGE_DEFS } } = await runnerImport('./src/data/stages.ts');
const { module: { routeWave } } = await runnerImport('./src/systems/StageRoute.ts');

function hero(x, extra) {
  return {
    alive: true, x, groundY: 420, facing: 1, z: 0, invulnTimer: 0, eclipse: new EclipseGauge(),
    petrified: [], poisons: [],
    isEvadeInvuln() { return false; },
    petrify(damage) { this.petrified.push(damage); },
    applyPoison(ms) { this.poisons.push(ms); },
    ...extra,
  };
}

function room(kind, party, enemies = []) {
  const encounter = new RouteEncounter(kind, 100, 1060);
  const log = [];
  const cb = Object.fromEntries(['onBanner', 'onHitPlayer', 'onHitEnemiesInRadius',
    'onFloatingText', 'onRingBurst'].map(name => [name, (...args) => log.push([name, ...args])]));
  return {
    encounter, log,
    tick(ms) { encounter.update(ms, party, enemies, cb); return encounter.cues.slice(); },
    kill(e) { e.alive = false; encounter.kill(e, enemies, cb); },
  };
}

test('bell charge is shared once per room without resetting an eclipse step cooldown', () => {
  const party = [hero(300), hero(500), hero(580, { alive: false })];
  const { encounter } = room('bells', party);
  party[0].eclipse.spend('step', 100);
  party[1].eclipse.restore(MAX_ECLIPSE - 1);
  assert.equal(encounter.ring(90, party), false);
  assert.equal(encounter.ring(210, party), true);
  assert.equal(encounter.ring(210, party), false);
  assert.deepEqual(party.map(p => p.eclipse.points), [SEGMENT, MAX_ECLIPSE, SEGMENT]);
  assert.equal(party[0].eclipse.spend('step', 100), 'cooldown');
  assert.equal(room('bones', party).encounter.ring(210, party), false);
});

test('captain crest tracks the knight and his defeat stuns only living escorts', () => {
  const knight = { alive: true, enemyType: 'mirror_knight', x: 330, getLabelY: () => 200 };
  const escort = { alive: true, applyStun(ms) { this.stun = ms; } };
  const { tick, kill } = room('captain', [], [knight, escort, { alive: false }]);
  assert.equal(tick(10)[0].x, 330);
  knight.x += 4;
  assert.equal(tick(10)[0].x, 334);
  kill(knight);
  assert.equal(escort.stun, 3000);
  assert.deepEqual(tick(10), []);
});

test('the storm locks one spot per warning, hits once, and alternates between surviving targets', () => {
  const party = [hero(330), hero(350, { alive: false }), hero(880), hero(350, { z: 54 })];
  const { tick, log } = room('storm', party);
  tick(2200);
  party[0].x = 600;
  const [warning] = tick(1149);
  assert.equal(warning.x, 330);
  assert.equal(warning.active, false);
  assert.deepEqual(log, []);
  const [impact] = tick(1);
  assert.equal(impact.id, warning.id);
  assert.equal(impact.active, true);
  assert.equal(log.filter(([kind]) => kind === 'onHitPlayer').length, 0);
  assert.deepEqual(log.at(-1).slice(0, 6), ['onHitEnemiesInRadius', 330, 420, 62, 32, 44]);
  tick(400);
  assert.deepEqual(tick(20), []);
  tick(3400);
  assert.equal(tick(200)[0].x, 880);
  tick(950);
  tick(100);
  assert.equal(log.filter(([kind]) => kind === 'onHitEnemiesInRadius').length, 2);
  const hits = log.filter(([kind]) => kind === 'onHitPlayer');
  assert.equal(hits.length, 1);
  assert.equal(hits[0][1], party[2]);
  assert.equal(hits[0][2], 16);
});

test('gaze samples facing on impact, ignoring heroes looking away, dead, dodging or immune', () => {
  const party = [hero(200), hero(380), hero(750, { facing: -1 }), hero(930),
    hero(320, { invulnTimer: 50 }), hero(330, { isEvadeInvuln: () => true }), hero(330, { alive: false })];
  const { tick } = room('gaze', party);
  tick(2400);
  const [warn] = tick(1799);
  assert.equal(warn.x, 580);
  assert.ok(party.every(p => !p.petrified.length));
  party[0].facing = -1;
  tick(1);
  tick(349);
  assert.deepEqual(party.map(p => p.petrified), [[], [8], [8], [], [], [], []]);
  assert.deepEqual(tick(1), []);
});

test('death smoke affects each living hero once per cloud, even outside the garden', () => {
  const party = [hero(200), hero(201, { z: 40 }), hero(250, { groundY: 450 }),
    hero(200, { alive: false }), hero(200, { isEvadeInvuln: () => true })];
  const smoke = new SporeClouds();
  const tick = ms => smoke.update(ms, party);
  smoke.emit(200, 420, false);
  smoke.emit(700, 420, false);
  tick(479);
  assert.equal(new Set(smoke.cues.map(c => c.id)).size, 2);
  assert.ok(smoke.cues.every(c => !c.active));
  tick(1);
  assert.deepEqual(party.map(p => p.poisons), [[2000], [], [], [], []]);
  party[1].z = 0;
  tick(500);
  party[0].x = 700;
  tick(1499);
  assert.deepEqual(party.map(p => p.poisons), [[2000, 2000], [2000], [], [], []]);
  assert.equal(smoke.cues.length, 2);
  tick(1);
  assert.deepEqual(smoke.cues, []);
});

test('the garden gives its wider spore cloud a longer tell and never also spawns the old pool', () => {
  const party = [hero(285)];
  const { tick, kill } = room('spores', party);
  kill({ enemyType: 'spore_mite', x: 200, groundY: 420 });
  assert.deepEqual(tick(1000), []);
  const smoke = new SporeClouds();
  smoke.emit(200, 420, false);
  smoke.emit(200, 420, true);
  smoke.update(859, party);
  assert.deepEqual(party[0].poisons, []);
  smoke.update(1, party);
  assert.deepEqual(party[0].poisons, [2000]);
  assert.ok(smoke.cues.some(c => c.active && c.inGarden));
  smoke.clear();
  smoke.update(1500, party);
  assert.deepEqual(smoke.cues, []);
});

test('sanctuary shares cumulative ground time without multiplying it by party size', () => {
  const party = [hero(550), hero(600), hero(550, { alive: false })];
  const { tick, log, encounter } = room('sanctuary', party);
  assert.equal(tick(1500)[0].progress, 0.5);
  party[0].z = 100;
  party[1].groundY = 480;
  assert.equal(tick(1000)[0].progress, 0.5);
  party[1].groundY = 420;
  tick(1499);
  assert.equal(encounter.sanctified, false);
  assert.ok(tick(1)[0].active);
  tick(3000);
  assert.equal(log.filter(([kind]) => kind === 'onBanner').length, 1);
  assert.equal(room('altars', party).encounter.sanctified, false);
});

test('route devices are deterministic, inside the arena and confined to their own paths', () => {
  for (const [id, next, choice, kind] of [['stage2b', 3, 1, 'braziers'], ['stage5', 2, 0, 'altars']]) {
    const stage = STAGE_DEFS[id];
    const { lockMinX, lockMaxX } = routeWave(stage, next, { next, choice });
    const devices = routeFixtures(kind, lockMinX);
    assert.deepEqual(devices, routeFixtures(kind, lockMinX));
    assert.equal(new Set(devices.map(d => d.id)).size, 2);
    for (const d of devices) {
      assert.ok(d.x > lockMinX + 60 && d.x < lockMaxX - 60 && d.groundY >= 340 && d.groundY <= 465);
      assert.ok(!stage.gimmicks.some(g => g.id === d.id));
      if (kind === 'braziers') assert.equal(stage.hazards.filter(h => Math.abs(h.x - d.x) <= 180).length, 1);
    }
  }
  assert.deepEqual(routeFixtures('captain', 100), []);
  assert.deepEqual(routeFixtures('sanctuary', 100), []);
});
