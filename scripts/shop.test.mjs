import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runnerImport } from 'vite';

const {
  module: {
    MERCHANT_STAGES,
    MERCHANTS,
    shopCatalog,
    merchantStage,
    talkToMerchant,
    previewMerchant,
    nextStall,
    prepareShopState,
    forgeCoreShard,
    quoteOffer,
    purchaseOffer,
    offerDetails,
  },
} = await runnerImport('./src/data/merchant.ts');
const {
  module: { CHARMS, DAWN_SHARD },
} = await runnerImport('./src/data/charms.ts');
const {
  module: { CLASS_LIST },
} = await runnerImport('./src/data/classes.ts');
const {
  module: { createInitialRingSlots },
} = await runnerImport('./src/data/items.ts');
const {
  module: { getClassSkill },
} = await runnerImport('./src/data/skills.ts');
const {
  module: { getWeapon, getWeaponDisplayName, weaponFrame, ARMORY_URL },
} = await runnerImport('./src/data/weapons.ts');

function hero(patch = {}) {
  return {
    classId: 'paladin',
    hp: 50,
    maxHp: 140,
    gold: 1800,
    score: 14203,
    kills: 34,
    elapsedSeconds: 121,
    maxCombo: 53,
    eclipsePoints: 7,
    equippedWeaponId: 'iron_default',
    ownedWeapons: ['iron_default'],
    unlockedSkills: [],
    hpUpgradesPurchased: 0,
    ringSlots: [],
    ...patch,
  };
}

test('Dorn forges one unique item per hero without replacing weapons or trading shards for gold', () => {
  for (const { id } of CLASS_LIST) {
    const empty = hero({ classId: id });
    assert.equal(forgeCoreShard(empty), empty);
    const source = { ...empty, ignisGear: 'core_shard' };
    const crafted = forgeCoreShard(prepareShopState(source));
    const gear = { paladin: 'sun_shield', mercenary: 'ember_axe', witchhunter: 'flame_crossbow',
      cleric: 'phoenix_reliquary', mage: 'dawn_orb' }[id];
    assert.equal(crafted.ignisGear, gear);
    assert.equal(crafted.gold, source.gold);
    assert.equal(crafted.equippedWeaponId, source.equippedWeaponId);
    assert.equal(forgeCoreShard(crafted), crafted);
    assert.equal(source.ignisGear, 'core_shard');
  }
});

test('each merchant tells a distinct story and leaves the inventory alone until the gift', () => {
  const original = hero();
  const lines = new Set();
  for (const stage of MERCHANT_STAGES) {
    const first = talkToMerchant(stage, 0, original);
    assert.ok(first.total > 1);
    for (let i = 0; i < first.total; i++) {
      const reply = talkToMerchant(stage, i, original);
      assert.equal(reply.turn, i + 1);
      assert.ok(reply.text.trim());
      assert.ok(!lines.has(reply.text));
      lines.add(reply.text);
      if (stage !== 'stage4' || i < 9) {
        assert.equal(reply.state, original);
        assert.equal(reply.grant, false);
      }
    }
    if (stage === 'stage4') assert.equal(first.total, 10);
    else assert.deepEqual(talkToMerchant(stage, first.total, original), first);
  }
  assert.equal(original.charms, undefined);
});

test('both paths to Sera give one free shard per hero after ten uninterrupted interactions', () => {
  for (const route of ['stage4', 'stage4b']) {
    const stage = merchantStage(route);
    const before = hero({ charms: ['stage1', 'stage4'], gold: 0 });
    let state = before;
    for (const length of [9, 10, 10]) {
      let turn = 0;
      for (let i = 1; i <= length; i++) {
        const reply = talkToMerchant(stage, turn, state);
        turn = reply.turn;
        assert.equal(reply.grant, i === 10 && state === before);
        state = reply.state;
      }
      if (length === 9) assert.equal(state, before);
      else assert.deepEqual(state, { ...before, charms: ['stage1', 'stage4', DAWN_SHARD] });
    }
    assert.deepEqual(before.charms, ['stage1', 'stage4']);
    const revisit = prepareShopState(nextStall(stage, 1, state).carryover);
    assert.equal(talkToMerchant(stage, 9, revisit).grant, false);
    assert.deepEqual(revisit.charms, state.charms);
  }
});

test('the title has a default stall and each route has its own stock, charm and departure', () => {
  assert.equal(merchantStage(), 'stage1');
  assert.equal(merchantStage('stage5'), 'stage1');
  assert.equal(merchantStage('stage4b'), 'stage4');
  assert.deepEqual(MERCHANT_STAGES, ['stage1', 'stage2a', 'stage2b', 'stage3', 'stage4']);
  assert.deepEqual(
    MERCHANT_STAGES.map((id) => MERCHANTS[id].destination),
    ['stage2_branch', 'stage3', 'stage3', 'stage4_branch', 'stage5']
  );
  const absent = ['eclipse_relic', 'eclipse_relic', 'crimson_flame', 'silver_storm', 'crimson_flame'];
  const bundles = new Set();
  const provisions = new Set();
  for (const [index, stage] of MERCHANT_STAGES.entries()) {
    const { combat, supply } = shopCatalog(stage, 'paladin');
    assert.equal(combat.length, 6);
    assert.equal(supply.length, 6);
    assert.equal(combat.filter((offer) => offer.kind === 'weapon').length, 2);
    assert.equal(
      combat.some((o) => o.weaponId === absent[index]),
      false
    );
    assert.ok(combat.some((o) => (o.weaponId ?? o.skillId) === MERCHANTS[stage].special && o.badge));
    const bundle = combat.find((offer) => offer.kind === 'goods');
    const charm = combat.find((offer) => offer.kind === 'charm');
    assert.equal(charm.titleKo, CHARMS[stage].nameKo);
    assert.equal(charm.stageId, stage);
    bundles.add(JSON.stringify(bundle.contents));
    provisions.add(JSON.stringify(supply.map((o) => o.contents)));
    const purchase = purchaseOffer(hero(), bundle);
    assert.equal(purchase.ok, true);
    assert.equal(purchase.state.gold, 1800 - bundle.price);
    assert.deepEqual(
      purchase.state.ringSlots,
      bundle.contents.map(([id, count]) => ({ id, count }))
    );
  }
  assert.equal(bundles.size, 5);
  assert.equal(provisions.size, 5);
});

test('all classes see their own skills and equipment, and unlocks survive subsequent purchases', () => {
  for (const cls of CLASS_LIST) {
    for (const stage of MERCHANT_STAGES) {
      const { combat } = shopCatalog(stage, cls.id);
      let state = hero({ classId: cls.id });
      for (const offer of combat.filter((o) => o.kind === 'skill')) {
        assert.equal(offer.titleKo, getClassSkill(cls.id, offer.skillId).nameKo);
        const result = purchaseOffer(state, offer);
        assert.equal(result.ok, true);
        assert.equal(result.state.gold, state.gold - offer.price);
        state = result.state;
        assert.equal(purchaseOffer(state, offer).ok, false);
      }
      const gear = combat.filter((o) => o.kind === 'weapon');
      for (const offer of gear) {
        assert.equal(offer.titleKo, getWeaponDisplayName(offer.weaponId, cls.id));
        assert.equal(offer.descKo, getWeapon(offer.weaponId, cls.id).shortDescKo);
        const result = purchaseOffer(state, offer);
        assert.equal(result.ok, true);
        assert.equal(result.state.gold, state.gold - offer.price);
        state = result.state;
        assert.equal(state.equippedWeaponId, offer.weaponId);
        assert.equal(purchaseOffer(state, offer).ok, false);
      }
      const swap = purchaseOffer({ ...state, gold: 0 }, gear[0]);
      assert.equal(swap.ok, true);
      assert.equal(swap.state.gold, 0);
      assert.equal(swap.state.equippedWeaponId, gear[0].weaponId);
      assert.deepEqual(swap.state.ownedWeapons, ['iron_default', ...gear.map((o) => o.weaponId)]);
      assert.deepEqual(swap.state.unlockedSkills, ['stun_strike', 'rising_launcher']);
    }
  }
});

test('Leonis keeps all spells and can only buy potions among consumables', () => {
  const mage = CLASS_LIST.find(hero => hero.id === 'mage');
  assert.deepEqual(createInitialRingSlots(mage).map(({ id, count, maxCount }) => [id, count, maxCount]), [['potion', 2, 5]]);
  const cooldowns = [1250, 1500, 0, 0, 3200];
  const state = hero({ classId: 'mage', spellCooldownsMs: cooldowns, ringSlots: [{ id: 'potion', count: 2 }] });
  for (const stage of MERCHANT_STAGES) {
    const { combat, supply } = shopCatalog(stage, 'mage');
    assert.ok(combat.every(offer => offer.kind !== 'goods'));
    assert.deepEqual(supply.map(offer => offer.kind), ['goods', 'meal', 'boost']);
    const potion = supply[0];
    assert.equal(potion.id, 'potion');
    const item = shopCatalog(stage, 'paladin').supply.find(offer => offer.kind === 'goods' && offer.id !== 'potion');
    assert.equal(purchaseOffer(state, item).ok, false);
    const charm = combat.find(offer => offer.kind === 'charm');
    if (stage === 'stage2a') assert.match(charm.descKo, /주문/);
    const purchased = purchaseOffer(state, potion);
    assert.equal(purchased.ok, true);
    assert.deepEqual(purchased.state.spellCooldownsMs, cooldowns);
    assert.deepEqual(purchased.state.ringSlots, [{ id: 'potion', count: 2 + potion.contents[0][1] }]);
    assert.equal(quoteOffer({ ...state, ringSlots: [{ id: 'potion', count: 5 }] }, potion).price, 0);
  }
  assert.deepEqual(prepareShopState({ ...state, ringSlots: [...state.ringSlots, { id: 'war_hammer', count: 2 }] }).ringSlots,
    state.ringSlots);
});

test('charms stack once each, leaving previous party snapshots unchanged', () => {
  const initial = hero({ gold: 5000 });
  let state = initial;
  for (const stage of MERCHANT_STAGES) {
    const charm = shopCatalog(stage, state.classId).combat.find((o) => o.kind === 'charm');
    const result = purchaseOffer(state, charm);
    assert.equal(result.ok, true);
    assert.equal(result.state.gold, state.gold - CHARMS[stage].price);
    assert.equal(state.charms?.includes(stage) ?? false, false);
    state = result.state;
    assert.equal(purchaseOffer(state, charm).ok, false);
  }
  assert.deepEqual(state.charms, MERCHANT_STAGES);
  assert.equal(state.eclipsePoints, initial.eclipsePoints);
  assert.equal(state.score, initial.score);
  assert.equal(initial.charms, undefined);
});

test('overflow and partial packs charge only the discounted goods that can be received', () => {
  const { combat, supply } = shopCatalog('stage1', 'paladin');
  const bundle = combat.find((o) => o.kind === 'goods');
  const almostFull = hero({
    ringSlots: [
      { id: 'potion', count: 5 },
      { id: 'dagger', count: 11 },
    ],
  });
  const before = structuredClone(almostFull);
  const quote = quoteOffer(almostFull, bundle);
  assert.deepEqual(quote.received, [['dagger', 1]]);
  assert.equal(quote.price, Math.ceil((165 * 30) / 210));
  assert.match(offerDetails(almostFull, bundle, quote), /단검 ×1/);
  const result = purchaseOffer(almostFull, bundle);
  assert.equal(result.state.gold, almostFull.gold - quote.price);
  assert.equal(result.state.ringSlots[1].count, 12);
  assert.deepEqual(almostFull, before);
  assert.equal(purchaseOffer(result.state, bundle).ok, false);
  const single = supply.find((o) => o.id === 'dagger');
  assert.equal(quoteOffer(almostFull, single).price, 30);
  const earlier = hero({
    ringSlots: createInitialRingSlots(CLASS_LIST[0]).map((s) => ({ id: s.id, count: s.maxCount })),
  });
  for (const offer of supply.filter((o) => o.kind === 'goods')) assert.equal(purchaseOffer(earlier, offer).ok, false);
});

test('all purchases reject insufficient gold without modifying a save, including partially affordable packs', () => {
  const catalog = shopCatalog('stage3', 'mercenary');
  for (const offer of [...catalog.combat, ...catalog.supply]) {
    const state = hero({ classId: 'mercenary', gold: offer.price - 1 });
    const before = structuredClone(state);
    assert.equal(purchaseOffer(state, offer).ok, false);
    assert.deepEqual(state, before);
  }
});

test('meals respect max HP and the two-upgrade limit persists across merchants', () => {
  const catalog = shopCatalog('stage1', 'paladin');
  const meal = catalog.supply.find((o) => o.kind === 'meal');
  let state = purchaseOffer(hero({ hp: 135 }), meal).state;
  assert.equal(state.hp, 140);
  assert.equal(purchaseOffer(state, meal).ok, false);
  for (const stage of ['stage1', 'stage2b', 'stage3']) {
    const boost = shopCatalog(stage, state.classId).supply.find((o) => o.kind === 'boost');
    const result = purchaseOffer(state, boost);
    if (stage === 'stage3') assert.equal(result.ok, false);
    else state = result.state;
  }
  assert.equal(state.hpUpgradesPurchased, 2);
  assert.equal(state.hp, 170);
  assert.equal(state.maxHp, 170);
});

test('browsing all stalls retains purchases, gold, rank, equipped weapon and hero class', () => {
  const initial = prepareShopState(undefined, 'cleric');
  assert.equal(initial.gold, 850);
  const { combat } = shopCatalog('stage1', initial.classId);
  let paid = initial;
  for (const kind of ['charm', 'skill', 'weapon', 'goods']) {
    const purchase = purchaseOffer(
      paid,
      combat.find((o) => o.kind === kind)
    );
    assert.equal(purchase.ok, true);
    paid = purchase.state;
  }
  assert.equal(paid.gold, 850 - CHARMS.stage1.price - 160 - 220 - 165);
  let stage = 'stage1',
    current = paid;
  for (const dir of [-1, -1, -1, -1, -1, 1, 1, 1, 1, 1]) {
    const next = nextStall(stage, dir, current);
    stage = next.preview;
    current = prepareShopState(next.carryover);
    assert.deepEqual(current, paid);
    assert.notEqual(current.ringSlots, paid.ringSlots);
    assert.notEqual(current.charms, paid.charms);
  }
  assert.equal(stage, 'stage1');
  assert.equal(prepareShopState({ ...current, gold: 0 }).gold, 0);
  assert.equal(initial.gold, 850);
});

test('the apothecary charm updates the potion description for later shops', () => {
  const { supply } = shopCatalog('stage3', 'paladin');
  const potion = supply.find((offer) => offer.id === 'potion');
  for (const [charms, effect] of [
    [[], /45%/],
    [['stage2a'], /65%/],
  ]) {
    const state = hero({ charms });
    assert.match(offerDetails(state, potion, quoteOffer(state, potion)), effect);
  }
});

test('shop links open only real merchants and every painting is packed', () => {
  assert.equal(previewMerchant(''), undefined);
  assert.equal(previewMerchant('?shop=5'), undefined);
  for (const stage of MERCHANT_STAGES) assert.equal(previewMerchant('?shop=' + stage.slice(5)), stage);
  for (const file of [...MERCHANT_STAGES, 'wares', 'relics', 'ledger']) {
    const bytes = readFileSync('public/assets/merchants/' + file + '.webp');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', file);
  }
});

test('each hero gets distinct weapons while sharing the same saved tier and price', async () => {
  const { default: sharp } = await import('sharp');
  const sheet = await sharp('public/' + ARMORY_URL).metadata();
  assert.equal(sheet.width, 5 * 256);
  assert.equal(sheet.height, 4 * 256);
  assert.ok(sheet.hasAlpha);
  const frames = new Set(), names = new Set();
  for (const tier of ['iron_default', 'crimson_flame', 'silver_storm', 'eclipse_relic']) {
    const gear = CLASS_LIST.map(c => getWeapon(tier, c.id));
    assert.equal(new Set(gear.map(w => w.price)).size, 1);
    for (const { id } of CLASS_LIST) {
      const w = getWeapon(tier, id);
      assert.equal(w.id, tier);
      names.add(w.nameKo);
      frames.add(weaponFrame(tier, id));
      assert.equal(w.burnDamage > 0, tier === 'crimson_flame');
      assert.equal(w.lightningEffect, tier === 'silver_storm');
      assert.equal(w.critChance > 0, tier === 'eclipse_relic');
    }
    if (tier === 'iron_default') {
      assert.ok(gear.every(w => w.atkBonus === 0 && w.spellCooldownMult === 1));
      continue;
    }
    assert.equal(new Set(gear.map(w => w.shortDescKo)).size, 5);
    for (const [key, hero, select] of [
      ['rangeBonus', 'paladin', Math.max], ['atkBonus', 'mercenary', Math.max],
      ['speedMult', 'witchhunter', Math.min], ['undeadBonusAdd', 'cleric', Math.max],
      ['spellCooldownMult', 'mage', Math.min],
    ]) {
      const best = select(...gear.map(w => w[key]));
      assert.deepEqual(gear.filter(w => w[key] === best), [getWeapon(tier, hero)]);
    }
  }
  assert.equal(names.size, 20);
  assert.deepEqual([...frames].sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i));
});

test('inventory sheets cover every class and merchant without sharing weapon or charm art', async () => {
  const {
    module: { shopFrame },
  } = await runnerImport('./src/graphics/shop/ShopArt.ts');
  const weapons = new Set(),
    charms = new Set(),
    bundles = new Set();
  for (const stage of MERCHANT_STAGES) {
    for (const { id } of CLASS_LIST) {
      const { combat, supply } = shopCatalog(stage, id);
      for (const offer of [...combat, ...supply]) {
        const [sheet, frame] = shopFrame(offer, stage, id);
        assert.ok(Number.isInteger(frame) && frame >= 0 && frame < (sheet === 'armory' ? 20 : 16));
        if (offer.kind === 'weapon') {
          assert.equal(sheet, 'armory');
          assert.equal(frame, weaponFrame(offer.weaponId, id));
          assert.ok(frame >= 5);
          weapons.add(frame);
        } else if (offer.kind === 'charm') {
          assert.equal(sheet, 'wares');
          charms.add(frame);
        } else if (offer.kind === 'goods' && offer.contents.length > 1) {
          assert.equal(sheet, 'wares');
          bundles.add(frame);
        }
      }
    }
  }
  assert.equal(weapons.size, 15);
  assert.equal(bundles.size, 5);
  assert.equal(charms.size, 5);
  assert.equal(new Set([...bundles, ...charms]).size, 10);
});
