import test from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

const { module: { CathedralSecrets, cacheDoor } } = await runnerImport('./src/systems/CathedralSecrets.ts');
const { module: { routeFixtures } } = await runnerImport('./src/systems/RouteEncounter.ts');
const { module: { STAGE1_PROPS } } = await runnerImport('./src/data/stage1.ts');
const bells = routeFixtures('bells', 2500);

const strike = (secrets, hero, point, active = false, min = 0, max = 3360) => secrets.hit(
  hero, active, { x: point.x, groundY: point.y, rangeX: 28, rangeY: 22 }, min, max
);

test('each belfry bell counts once even after the encounter cooldown', () => {
  const secrets = new CathedralSecrets('stage1', ['mage']);
  secrets.enterRoute('bells', 2500, bells);
  assert.equal(secrets.ring(10), 0);
  assert.equal(secrets.ring(bells[1].x), 1);
  assert.equal(secrets.ring(bells[1].x), 0);
  assert.equal(secrets.blessings().lightning(2), 4);
  assert.equal(secrets.ring(bells[0].x), 2);
  const blessing = secrets.blessings();
  assert.deepEqual([1, 2, 2].map(n => blessing.lightning(n)), [2, 2, 4]);
  assert.equal(blessing.stopCharge(), false);
});

test('a bone crossing a seal must be in its lane and in the active room', () => {
  const secrets = new CathedralSecrets('stage1', ['cleric']);
  secrets.enterRoute('bones', 1640, []);
  const seals = secrets.sites.filter(s => s.kind === 'seal');
  assert.equal(seals.length, 2);
  assert.equal(strike(secrets, 'cleric', seals[0], true), undefined);
  assert.equal(secrets.breakSeal(seals[1], 1640, 2600), undefined);
  assert.equal(secrets.breakSeal({ ...seals[0], y: 334 }, 1640, 2600), undefined);
  assert.equal(secrets.breakSeal(seals[1], 2500, 3460), seals[1]);
  assert.equal(secrets.breakSeal(seals[1], 2500, 3460), undefined);
  const ward = secrets.blessings();
  assert.deepEqual([ward.stopCharge(), ward.stopCharge(), ward.lightning(2)], [true, false, 4]);
});

test('the keeper gives a clue, but only an actual released attack on the shadow opens the armory', () => {
  for (const knowsClue of [false, true]) {
    const secrets = new CathedralSecrets('stage1', ['paladin']);
    const keeper = secrets.sites.find(s => s.kind === 'keeper');
    if (knowsClue) {
      assert.equal(strike(secrets, 'paladin', keeper), keeper);
      assert.equal(strike(secrets, 'paladin', keeper), undefined);
    }
    secrets.enterRoute('bells', 2500, bells);
    const [a, b] = secrets.sites;
    assert.equal(strike(secrets, 'paladin', a), undefined);
    assert.equal(strike(secrets, 'paladin', { x: bells[0].x, y: bells[0].groundY }, true), undefined);
    assert.equal(strike(secrets, 'paladin', b, true, 2500, 3460), undefined);
    assert.equal(strike(secrets, 'paladin', a, true), a);
    assert.equal(strike(secrets, 'paladin', b, true), undefined);
    assert.deepEqual(secrets.state.caches.map(c => c.kind), ['shade']);
  }
});

test('the three optional hero routes award distinct treasure without replacing a guardian', () => {
  const party = new CathedralSecrets('stage1', ['mercenary', 'cleric', 'witchhunter']);
  const crack = party.sites.find(s => s.kind === 'wall');
  assert.equal(strike(party, 'paladin', crack), undefined);
  assert.equal(strike(party, 'mercenary', crack), crack);
  assert.equal(strike(party, 'mercenary', crack), undefined);
  const traps = STAGE1_PROPS.filter(p => p.trap);
  assert.equal(party.disarm(traps[0].x), true);
  assert.equal(party.disarm(traps[1].x), false);
  party.enterRoute('bones', 1640, []);
  const ghost = party.sites.find(s => s.kind === 'spirit');
  assert.equal(strike(party, 'mercenary', ghost), undefined);
  assert.equal(strike(party, 'cleric', ghost), ghost);
  const all = party.state.caches.map(cacheDoor);
  assert.deepEqual(all.map(d => d.id), ['cache_wall', 'cache_floor', 'cache_spirit']);
  assert.equal(new Set(all.map(d => d.rewardWeaponId)).size, 3);
  assert.ok(all.every(d => d.hiddenCache && !d.enemies.length));
  const crypt = new CathedralSecrets('stage2a', ['cleric']);
  assert.equal(strike(crypt, 'cleric', crypt.sites[0]).kind, 'spirit');
  assert.equal(new CathedralSecrets('stage2a', ['paladin']).sites.length, 0);
});
