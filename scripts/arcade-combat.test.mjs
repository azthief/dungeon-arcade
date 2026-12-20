import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const {
  module: { grabTarget, ThrowArc, spinBody, FinishWindow, FINISH_WINDOW_MS, gradeWave, WaveMerit },
} = await runnerImport('./src/systems/ArcadeCombat.ts');
const {
  module: { trialWaves, trialScore, recordTrial, TRIAL_MS, TRIAL_FORMATIONS },
} = await runnerImport('./src/systems/ArenaTrial.ts');

const {
  module: { CHARMS, DAWN_SHARD, charmBonuses },
} = await runnerImport('./src/data/charms.ts');

test('grab chooses the requested side, then the closest reachable target in the lane', () => {
  const back = { x: 95, groundY: 410, z: 0, alive: true, knockdownTimer: 0 };
  const front = { ...back, x: 145 };
  const nearer = { ...back, x: 113 };
  const foes = [back, front, nearer];
  assert.equal(
    grabTarget(100, 410, 1, foes, () => false),
    nearer
  );
  assert.equal(
    grabTarget(100, 410, -1, foes, () => false),
    back
  );
  assert.equal(
    grabTarget(100, 410, 1, foes, (e) => e === nearer),
    front
  );
  assert.equal(
    grabTarget(100, 410, 1, [back], () => false),
    back
  );
  const invalid = [{ x: 165 }, { groundY: 440 }, { alive: false }, { z: 13 }, { knockdownTimer: 2 }].map((v) => ({
    ...nearer,
    ...v,
  }));
  assert.equal(
    grabTarget(100, 410, 1, invalid, () => false),
    undefined
  );
});

test('throw lands on the same spot at 20 and 60 FPS in both directions', () => {
  for (const frame of [16, 50])
    for (const dir of [1, -1]) {
      const arc = new ThrowArc(490, 390, 410, 480, dir, 30, 930);
      let pos = arc.advance(frame);
      assert.equal(pos.released, false);
      assert.ok(pos.z > 0);
      for (let i = 0; !pos.landed && i < 40; i++) pos = arc.advance(frame);
      assert.deepEqual(pos, { x: 480 + 276 * dir, y: 410, z: 0, released: true, landed: true });
      assert.equal(arc.rotation, dir * 360);
      assert.equal(arc.wall, false);
    }
});

test('an over-the-shoulder throw stops at either wall with a shorter arc', () => {
  for (const [center, dir, end] of [
    [50, -1, 26],
    [910, 1, 934],
  ]) {
    const arc = new ThrowArc(center - dir * 40, 400, 410, center, dir, 26, 934);
    assert.ok(arc.wall);
    assert.ok(arc.duration < 300);
    assert.equal(arc.advance(500).x, end);
    const sprite = { x: center, y: 410, angle: 0 };
    spinBody(sprite, dir * 90);
    assert.equal(sprite.x, center - 32 * dir);
    assert.equal(sprite.y, 378);
  }
});

test('a timed finish requires a fresh input before expiry and resets when interrupted', () => {
  const w = new FinishWindow();
  w.press();
  assert.equal(w.armed, false);
  w.open();
  w.tick(FINISH_WINDOW_MS - 1);
  w.press();
  assert.ok(w.armed);
  assert.equal(w.remaining, 0);
  w.reset();
  assert.equal(w.armed, false);
  w.open();
  w.tick(FINISH_WINDOW_MS);
  w.press();
  assert.equal(w.armed, false);
  w.open();
  w.reset();
  w.press();
  assert.equal(w.armed, false);
});

test('the fox charm grants exactly 100 extra milliseconds, including when restored twice', () => {
  const w = new FinishWindow();
  const { finishBonusMs } = charmBonuses(['stage1', 'stage1']);
  w.open(finishBonusMs);
  w.tick(FINISH_WINDOW_MS + 99);
  w.press();
  assert.equal(w.armed, true);
  w.open(finishBonusMs);
  w.tick(FINISH_WINDOW_MS + 100);
  w.press();
  assert.equal(w.armed, false);
});

test('route charms stack with later areas and reset on a new run', () => {
  const crypt = charmBonuses(['stage2a', 'stage3', 'stage4']);
  assert.equal(crypt.potionRatio, 0.65);
  assert.equal(crypt.spellSupplySeconds, 2);
  assert.equal(crypt.specialCooldown, 1);
  assert.equal(crypt.throwDamage, 1.35);
  assert.equal(crypt.lightCharge, 'heavy');
  const abbey = charmBonuses(['stage2b']);
  assert.equal(abbey.potionRatio, 0.45);
  assert.equal(abbey.spellSupplySeconds, 0);
  assert.equal(abbey.specialCooldown, 0.8);
  assert.deepEqual(charmBonuses([]), {
    attackMultiplier: 1,
    finishBonusMs: 0,
    potionRatio: 0.45,
    spellSupplySeconds: 0,
    specialCooldown: 1,
    throwDamage: 1,
    lightCharge: 'light',
  });
});

test('the Dawn Shard is a secret reward and is never stocked by a merchant', async () => {
  const { module: { MERCHANT_STAGES, shopCatalog } } = await runnerImport('./src/data/merchant.ts');
  const shard = CHARMS[DAWN_SHARD];
  assert.equal(shard.price, 0);
  assert.equal(charmBonuses([DAWN_SHARD, DAWN_SHARD]).attackMultiplier, 1.1);
  for (const stage of MERCHANT_STAGES) {
    const offers = Object.values(shopCatalog(stage, 'paladin')).flat();
    assert.ok(!offers.some(offer => offer.iconKey === shard.iconKey || offer.stageId === DAWN_SHARD));
  }
});

test('team goals use consecutive hits, remember damage and pay one award per wave', () => {
  const m = new WaveMerit();
  m.begin();
  for (let i = 0; i < 5; i++) m.hit();
  m.breakChain(false);
  m.hit();
  assert.deepEqual(m.current, { unhurt: true, chain: false, technique: false });
  for (let i = 0; i < 5; i++) m.hit();
  m.technique();
  assert.deepEqual(m.claim(), { rank: 'S', score: 1000, gold: 50, chain: true, unhurt: true, technique: true });
  assert.equal(m.claim(), undefined);
  m.begin();
  m.breakChain(true);
  assert.equal(m.claim().rank, 'C');
  assert.equal(gradeWave({ unhurt: true, chain: false, technique: true }).rank, 'A');
  assert.equal(gradeWave({ unhurt: true, chain: false, technique: false }).rank, 'B');
});

test('seven trials have a stable roster, three groups and one final guardian', () => {
  const trials = ['stage1', 'stage2a', 'stage2b', 'stage3', 'stage4', 'stage4b', 'stage5'].map(trialWaves);
  assert.equal(new Set(trials.map((waves) => JSON.stringify(waves))).size, 7);
  for (const waves of trials) {
    assert.equal(waves.length, TRIAL_FORMATIONS.length + 1);
    assert.equal(waves.flatMap((w) => w.spawns).length, 11);
    assert.ok(waves.at(-1).isBoss);
    assert.ok(waves.slice(0, -1).every((w) => !w.isBoss));
  }
  assert.equal(TRIAL_MS, 90000);
  assert.deepEqual(trialScore(10, true, 24999), { seconds: 24, bonus: 2400, total: 2410 });
  assert.equal(trialScore(10, false, 4000).total, 10);
  assert.equal(trialScore(10, true, 0).total, 10);
});

test('local records never decrease and blocked storage does not prevent a replay', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    const values = new Map();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k) => values.get(k),
        setItem: (k, v) => values.set(k, v),
      },
    });
    assert.deepEqual(recordTrial('one', 500), { best: 500, improved: true });
    assert.deepEqual(recordTrial('one', 250), { best: 500, improved: false });
    assert.equal(recordTrial('two', 100).best, 100);
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('disabled');
      },
    });
    assert.equal(recordTrial('one', 550), undefined);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});
