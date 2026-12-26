import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const {
  module: {
    CURSE_BREAK_SWINGS,
    LEVEL_XP_THRESHOLDS,
    MAX_HERO_LEVEL,
    advanceCursedWeapon,
    applyCurseRecoilDamage,
    campaignFieldXp,
    countMidBosses,
    grantHeroXp,
    levelBonuses,
    levelForXp,
    settleStageXp,
    stageXpProgress,
    shouldDropCursedWeapon,
    xpProgress,
  },
} = await runnerImport('./src/systems/HeroProgression.ts');

const {
  module: { SUN_BELL_ID, SUN_BELL_RINGS_REQUIRED, SunBellTracker },
} = await runnerImport('./src/systems/SunBellRitual.ts');

const {
  module: { CLASS_LIST },
} = await runnerImport('./src/data/classes.ts');

const {
  module: { getWeapon, WEAPON_MAP },
} = await runnerImport('./src/data/weapons.ts');

const {
  module: { MERCHANT_STAGES, shopCatalog },
} = await runnerImport('./src/data/merchant.ts');

const {
  module: { STAGE_DEFS },
} = await runnerImport('./src/data/stages.ts');

test('hero XP thresholds advance smoothly from LV.1 to LV.8 with accurate stat milestones', () => {
  assert.equal(levelForXp(0), 1);
  assert.deepEqual(levelBonuses(1), {
    level: 1,
    maxHpBonus: 0,
    atkBonus: 0,
    cooldownMult: 1,
    attackSpeedMult: 1,
    finishBonusMult: 1,
  });

  let state = { level: 1, xp: 0 };
  const lv2 = grantHeroXp(state, LEVEL_XP_THRESHOLDS[1]);
  assert.equal(lv2.newLevel, 2);
  assert.equal(lv2.gainedLevels, 1);
  assert.equal(lv2.maxHpDelta, 8);
  assert.equal(lv2.milestone, undefined);
  state = lv2.state;

  const lv3 = grantHeroXp(state, LEVEL_XP_THRESHOLDS[2] - state.xp);
  assert.equal(lv3.newLevel, 3);
  assert.match(lv3.milestone, /절명타/);
  assert.equal(levelBonuses(3).finishBonusMult, 1.15);
  state = lv3.state;

  const lv5 = grantHeroXp(state, LEVEL_XP_THRESHOLDS[4] - state.xp);
  assert.equal(lv5.newLevel, 5);
  assert.equal(lv5.gainedLevels, 2);
  assert.equal(lv5.maxHpDelta, 16);
  assert.match(lv5.milestone, /공격 속도/);
  assert.equal(levelBonuses(5).attackSpeedMult, 0.92);
  state = lv5.state;

  const cap = grantHeroXp(state, 99999);
  assert.equal(cap.newLevel, MAX_HERO_LEVEL);
  assert.equal(xpProgress(cap.state.xp).maxLevel, true);
  assert.equal(xpProgress(cap.state.xp).ratio, 1);
  assert.equal(grantHeroXp(cap.state, 500).gainedLevels, 0);
});

test('campaign loot and secret room XP remain pending and cannot skip a chapter', () => {
  const hero = { level: 1, xp: campaignFieldXp('stage1', 0, 120 + 370 + 400) };
  assert.deepEqual(stageXpProgress(hero.level, hero.xp), { pending: 0, ratio: 178 / 350, maxLevel: false });
  const clear = settleStageXp(hero, 'stage1', ['stage1']);
  assert.deepEqual(clear.state, { level: 2, xp: 528 });
  assert.equal(clear.maxHpDelta, 8);
  assert.equal(hero.xp, 178);
  assert.equal(campaignFieldXp('stage1', 178, 99999), 350);
  assert.equal(campaignFieldXp('stage1', 400, 300), 400);
});

test('all four routes pace growth through stage five, requiring one real mid-boss per chapter', () => {
  for (const two of ['stage2a', 'stage2b']) for (const four of ['stage4', 'stage4b']) {
    const route = ['stage1', two, 'stage3', four, 'stage5'];
    for (const reward of [0, 1500, 100000]) {
      let hero = { level: 1, xp: 0 };
      for (const [index, stage] of route.entries()) {
        hero.xp = campaignFieldXp(stage, hero.xp, reward);
        assert.equal(xpProgress(hero.xp).maxLevel, false);
        if (stage === 'stage5') {
          for (const skipped of route) {
            const missing = route.filter(s => s !== skipped);
            const gain = settleStageXp(hero, stage, [...missing, ...missing]);
            assert.ok(gain.newLevel < MAX_HERO_LEVEL, skipped);
          }
        }
        const gain = settleStageXp(hero, stage, route.slice(0, index + 1));
        hero = gain.state;
        assert.ok(hero.level <= [2, 3, 5, 6, 8][index], stage);
        if (stage === 'stage5') assert.equal(hero.level, 8);
      }
      assert.equal(settleStageXp(hero, 'stage5', route).maxHpDelta, 0);
    }
  }
  assert.equal(countMidBosses(['stage2a', 'stage2b', 'stage4', 'stage4b', 'stage5']), 3);
  const dragon = settleStageXp({ level: 6, xp: 4700 }, 'dragon_lair', ['stage1','stage2b','stage3','stage4']);
  assert.deepEqual(dragon.state, { level: 7, xp: 5200 });
  assert.equal(settleStageXp(dragon.state, 'stage5', ['stage1','stage2b','stage3','stage4']).newLevel, 7);
  assert.equal(stageXpProgress(8, 6800).maxLevel, true);
});

test('cursed weapon recoils periodically without killing, then liberates at 30 swings into Dawn Legend', () => {
  let swings = 0;
  let recoils = 0;
  let liberatedAt = -1;

  for (let i = 1; i <= CURSE_BREAK_SWINGS + 3; i++) {
    const step = advanceCursedWeapon(swings, 1);
    swings = step.swings;
    if (step.recoil) recoils++;
    if (step.liberated) liberatedAt = i;
  }

  assert.equal(swings, CURSE_BREAK_SWINGS);
  assert.equal(liberatedAt, CURSE_BREAK_SWINGS);
  assert.equal(recoils, 7); // 4, 8, 12, 16, 20, 24, 28

  // Finishing strike (+2) crossing threshold still liberates cleanly without recoil
  const finishBreak = advanceCursedWeapon(CURSE_BREAK_SWINGS - 1, 2);
  assert.equal(finishBreak.liberated, true);
  assert.equal(finishBreak.recoil, false);
  assert.equal(finishBreak.remaining, 0);

  // Non-lethal recoil stops at 1 HP
  assert.deepEqual(applyCurseRecoilDamage(10), { nextHp: 8, drained: 2 });
  assert.deepEqual(applyCurseRecoilDamage(2), { nextHp: 1, drained: 1 });
  assert.deepEqual(applyCurseRecoilDamage(1), { nextHp: 1, drained: 0 });
});

test('every hero has unique cursed and Dawn Legend weapons, never sold by merchants', () => {
  assert.equal(WEAPON_MAP.cursed_blade.cursed, true);
  assert.equal(WEAPON_MAP.dawn_legend.lifestealHp, 2);

  const cursedNames = new Set();
  const legendNames = new Set();
  for (const cls of CLASS_LIST) {
    const cursed = getWeapon('cursed_blade', cls.id);
    const legend = getWeapon('dawn_legend', cls.id);
    cursedNames.add(cursed.nameKo);
    legendNames.add(legend.nameKo);
    assert.ok(legend.atkBonus > getWeapon('eclipse_relic', cls.id).atkBonus);
    assert.equal(legend.lifestealHp, 2);
  }
  assert.equal(cursedNames.size, 5);
  assert.equal(legendNames.size, 5);

  for (const stage of MERCHANT_STAGES) {
    const { combat, supply } = shopCatalog(stage, 'paladin');
    for (const offer of [...combat, ...supply]) {
      assert.notEqual(offer.weaponId, 'cursed_blade');
      assert.notEqual(offer.weaponId, 'dawn_legend');
    }
  }

  assert.equal(shouldDropCursedWeapon('stage2a', ['iron_default']), true);
  assert.equal(shouldDropCursedWeapon('stage2b', ['iron_default', 'eclipse_relic']), true);
  assert.equal(shouldDropCursedWeapon('stage3', ['iron_default']), true);
  assert.equal(shouldDropCursedWeapon('stage2a', ['iron_default', 'cursed_blade']), false);
  assert.equal(shouldDropCursedWeapon('stage2b', ['iron_default', 'dawn_legend']), false);
  assert.equal(shouldDropCursedWeapon('stage1', ['iron_default']), false);
});

test('Stage 5 Sun Bell awakens on 3 rings or instantly resonates with Sera Dawn Shard', () => {
  assert.ok(STAGE_DEFS.stage5.gimmicks.some((g) => g.id === SUN_BELL_ID && g.type === 'cathedral_bell'));

  const standard = new SunBellTracker();
  const r1 = standard.ring(false);
  assert.equal(r1.rings, 1);
  assert.equal(r1.newlyAwakened, false);
  const r2 = standard.ring(false);
  assert.equal(r2.rings, 2);
  assert.equal(r2.newlyAwakened, false);
  const r3 = standard.ring(false);
  assert.equal(r3.rings, SUN_BELL_RINGS_REQUIRED);
  assert.equal(r3.newlyAwakened, true);
  assert.equal(r3.dawnResonance, false);
  assert.equal(standard.awakened, true);
  // Extra rings stay awakened without double-triggering
  assert.equal(standard.ring(false).newlyAwakened, false);

  const blessed = new SunBellTracker();
  const instant = blessed.ring(true);
  assert.equal(instant.rings, SUN_BELL_RINGS_REQUIRED);
  assert.equal(instant.newlyAwakened, true);
  assert.equal(instant.dawnResonance, true);
  assert.equal(blessed.resonatedWithDawnShard, true);
});
