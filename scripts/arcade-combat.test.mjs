import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const {
  module: { FinishWindow, FINISH_WINDOW_MS, gradeWave, WaveMerit },
} = await runnerImport('./src/systems/ArcadeCombat.ts');
const {
  module: { trialWaves, trialScore, recordTrial, TRIAL_MS, TRIAL_FORMATIONS },
} = await runnerImport('./src/systems/ArenaTrial.ts');

const {
  module: { CHARMS, DAWN_SHARD, charmBonuses },
} = await runnerImport('./src/data/charms.ts');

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
  assert.equal(crypt.heavyDamageMult, 1.25);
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
    heavyDamageMult: 1,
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
