import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const {
  module: {
    CHEST_TRAPS,
    HammerStunTracker,
    PickpocketTracker,
    WAR_HAMMER_BOSS_DIMINISHED_STUN_MS,
    WAR_HAMMER_BOSS_STUN_MS,
    canDetectChestTrap,
    canDisarmChestTrap,
    disarmChestReward,
    oilFireDamage,
  },
} = await runnerImport('./src/systems/TrapAndThief.ts');

const {
  module: { CoopReviveTracker, REVIVE_BASE_MS, reviveHpRatio, reviveSpeedMultiplier },
} = await runnerImport('./src/systems/CoopRevive.ts');

const {
  module: { createInitialRingSlots },
} = await runnerImport('./src/data/items.ts');

const {
  module: { CLASS_MAP },
} = await runnerImport('./src/data/classes.ts');

const {
  module: { MERCHANT_STAGES, purchaseOffer, shopCatalog },
} = await runnerImport('./src/data/merchant.ts');

const {
  module: { STAGE_DEFS },
} = await runnerImport('./src/data/stages.ts');

const headless = {
  resolve: {
    alias: {
      phaser: 'virtual:renderer',
      '../audio/SoundEngine': 'virtual:sound',
    },
  },
  plugins: [
    {
      name: 'headless-stage1',
      resolveId(id) {
        if (id === 'virtual:renderer') return '\0renderer';
        if (id === 'virtual:sound') return '\0sound';
      },
      load(id) {
        if (id === '\0renderer') return 'export default { Math: { Clamp: (n, lo, hi) => Math.min(hi, Math.max(lo, n)) } }';
        if (id === '\0sound') return 'export const soundEngine = { playHolyWater() {} };';
      },
    },
  ],
};

const {
  module: { HolyFirePool, Projectile },
} = await runnerImport('./src/entities/Projectile.ts', headless);

const {
  module: { DestructibleProp, FieldPickup, OpenChest },
} = await runnerImport('./src/entities/PropAndPickup.ts', headless);

function projectileFixture() {
  const live = new Set();
  function image(x, y, key, frame) {
    const object = {
      scene,
      key,
      frame: { name: frame },
      angle: 0,
      setTexture(k, frame) {
        this.key = k;
        this.frame.name = frame;
        return this;
      },
      setFrame(n) {
        this.frame.name = n;
        return this;
      },
      setFlipX(left) {
        this.left = left;
        return this;
      },
      destroy() {
        assert.ok(live.delete(this), 'destroyed twice');
      },
    };
    const sprite = new Proxy(object, { get: (target, field) => target[field] ?? (() => sprite) });
    live.add(sprite);
    return sprite;
  }
  const scene = { textures: { exists: () => true }, add: { image, sprite: image } };
  return { scene, live };
}

test('burning oil flask arcs to ground, triggers oil pool, and stays non-magic for boss melting', () => {
  const { scene, live } = projectileFixture();
  const flask = new Projectile(scene, 'oil_flask', true, 120, 410, 42, 265, 285, 0);
  assert.equal(flask.isMagic, false);
  let holyHits = 0;
  let landed = null;
  for (let i = 0; i < 80 && flask.active; i++) {
    flask.update(
      1 / 60,
      () => {
        holyHits++;
      },
      (x, y) => {
        landed = { x, y };
      }
    );
  }
  assert.equal(holyHits, 0);
  assert.ok(landed && landed.x > 250 && landed.y === 410);
  assert.equal(flask.active, false);

  const pool = new HolyFirePool(scene, landed.x, landed.y, undefined, 'oil');
  assert.equal(pool.variant, 'oil');
  assert.deepEqual([pool.radiusX, pool.radiusY, pool.lifeMs], [86, 38, 4200]);
  const ticks = [];
  for (let ms = 10; ms <= 4200; ms += 10) {
    pool.update(0.01, (...bounds) => {
      assert.deepEqual(bounds, [landed.x, landed.y, 86, 38]);
      ticks.push(ms);
    });
  }
  assert.equal(ticks[0], 10);
  assert.equal(ticks[1] - ticks[0], 240);
  assert.equal(ticks.length, 18);
  assert.equal(pool.active, false);
  assert.equal(live.size, 0);
});

test('oil fire boosts damage against large enemies and bosses; war hammer stun diminishes on rapid spam', () => {
  assert.equal(oilFireDamage('skeleton'), 12);
  assert.equal(oilFireDamage('giant_skeleton'), 16);
  assert.equal(oilFireDamage('magma_spider'), 16);
  assert.equal(oilFireDamage('boss'), 16);

  const { scene, live } = projectileFixture();
  const hammer = new Projectile(scene, 'war_hammer', true, 200, 400, 38, 460, 0, 34);
  assert.equal(hammer.isMagic, false);
  hammer.update(0.1);
  assert.ok(hammer.sprite.angle > 50);
  hammer.destroy();
  assert.equal(live.size, 0);

  const tracker = new HammerStunTracker();
  const boss = {};
  assert.deepEqual(tracker.resolveBossStunMs(boss, 1000), {
    stunMs: WAR_HAMMER_BOSS_STUN_MS,
    fullInterrupt: true,
  });
  assert.deepEqual(tracker.resolveBossStunMs(boss, 2100), {
    stunMs: WAR_HAMMER_BOSS_DIMINISHED_STUN_MS,
    fullInterrupt: false,
  });
  assert.deepEqual(tracker.resolveBossStunMs(boss, 5000), {
    stunMs: WAR_HAMMER_BOSS_STUN_MS,
    fullInterrupt: true,
  });
});

test('non-mage heroes start with oil and hammers, and merchants stock both across routes', () => {
  const paladinSlots = createInitialRingSlots(CLASS_MAP.paladin);
  assert.deepEqual(
    paladinSlots.map((s) => s.id),
    ['dagger', 'holy_water', 'burning_oil', 'war_hammer', 'potion', 'magic_scroll']
  );
  assert.deepEqual(createInitialRingSlots(CLASS_MAP.mage), []);

  let oilStocked = 0;
  let hammerStocked = 0;
  for (const stage of MERCHANT_STAGES) {
    const { supply } = shopCatalog(stage, 'paladin');
    for (const offer of supply) {
      if (offer.kind === 'goods' && offer.id === 'burning_oil') {
        oilStocked++;
        const bought = purchaseOffer(
          {
            classId: 'paladin',
            hp: 100,
            maxHp: 140,
            gold: 1000,
            score: 0,
            kills: 0,
            maxCombo: 0,
            elapsedSeconds: 0,
            ringSlots: [{ id: 'burning_oil', count: 1 }],
          },
          offer
        );
        assert.equal(bought.ok, true);
      }
      if (offer.kind === 'goods' && offer.id === 'war_hammer') {
        hammerStocked++;
      }
    }
  }
  assert.ok(oilStocked >= 3);
  assert.ok(hammerStocked >= 3);
});

test('only collecting the last drop from a chest empties it, even with overlapping loot', () => {
  const { scene } = projectileFixture();
  const prop = new DestructibleProp(scene, 'chest', 100, 400);
  prop.sprite.visible = false;
  assert.equal(prop.syncState(0, true), true);
  const chest = prop.openChest;
  const gold = new FieldPickup(scene, 'gold', 100, 400, { chest });
  const bonus = new FieldPickup(scene, 'meat', 100, 400, { chest });
  const other = new FieldPickup(scene, 'gold', 100, 400);
  gold.collect();
  gold.collect();
  assert.equal(prop.sprite.frame.name, 1);
  assert.equal(chest.empty, false);
  bonus.collect();
  assert.equal(chest.empty, true);
  assert.equal(other.active, true);
  assert.equal(prop.syncState(0, true), false);
  assert.equal(prop.sprite.frame.name, 2);
});

test('a guest can receive an already empty grand chest without spawning local drops', () => {
  const { scene } = projectileFixture();
  const sprite = scene.add.sprite(520, 402, 'prop_grand_chest', 0);
  let stopped = 0;
  const glow = { visible: true, setFillStyle() {}, setVisible(value) { this.visible = value; } };
  scene.tweens = { killTweensOf(target) { assert.equal(target, glow); stopped++; } };
  const chest = new OpenChest(sprite, glow);
  chest.setEmpty();
  chest.setEmpty();
  assert.equal(sprite.key, 'prop_grand_chest');
  assert.equal(sprite.frame.name, 2);
  assert.equal(glow.visible, false);
  assert.equal(stopped, 1);
});

test('every campaign stage places valid trapped chests and only alive Sylvia can detect and disarm them', () => {
  for (const def of Object.values(STAGE_DEFS)) {
    const trapped = def.props.filter((p) => p.type === 'chest' && p.trap);
    assert.ok(trapped.length >= 2, `${def.id} should have at least 2 trapped chests`);
    for (const prop of trapped) {
      assert.ok(prop.trap in CHEST_TRAPS);
    }
  }

  assert.equal(canDetectChestTrap('witchhunter', true, 100, 40), true);
  assert.equal(canDetectChestTrap('witchhunter', false, 20, 10), false);
  assert.equal(canDetectChestTrap('paladin', true, 20, 10), false);
  assert.equal(canDisarmChestTrap('witchhunter', true, 70, 35), true);
  assert.equal(canDisarmChestTrap('witchhunter', true, 110, 35), false);
  assert.equal(canDisarmChestTrap('mercenary', true, 10, 10), false);

  assert.equal(disarmChestReward('poison_gas').bonusDrop, 'holy_water_pack');
  assert.equal(disarmChestReward('arrow_volley').bonusDrop, 'hammer_pack');
  assert.equal(disarmChestReward('fire_blast').bonusDrop, 'oil_pack');
});

test('Sylvia sliding pickpocket respects per-enemy limit, shadow thief counter-steal, and boss cooldown', () => {
  const tracker = new PickpocketTracker();
  const skeleton = {};
  const first = tracker.attempt(skeleton, 1000, 'regular', false, 0.1);
  assert.equal(first.stolen, true);
  assert.equal(first.gold, 45);
  assert.ok(first.drop);
  assert.equal(tracker.attempt(skeleton, 9000, 'regular', false, 0.1).stolen, false);

  const thief = {};
  const counter = tracker.attempt(thief, 2000, 'shadow_thief', false, 0.5);
  assert.equal(counter.stolen, true);
  assert.equal(counter.gold, 120);
  assert.equal(counter.stunsTarget, true);
  assert.equal(tracker.attempt(thief, 10000, 'shadow_thief', false, 0.5).stolen, false);

  const boss = {};
  const b1 = tracker.attempt(boss, 3000, 'boss', false, 0.2);
  assert.equal(b1.stolen, true);
  assert.equal(b1.drop, 'oil_pack');
  assert.equal(tracker.attempt(boss, 6000, 'boss', false, 0.2).stolen, false);
  const b2 = tracker.attempt(boss, 9500, 'boss', false, 0.2);
  assert.equal(b2.stolen, true);
  assert.equal(b2.drop, 'scroll');
  assert.equal(tracker.attempt(boss, 20000, 'boss', true, 0.2).stolen, false);
});

test('co-op field revive channels faster for clerics/sanctuaries, decays gently, and scales restored HP', () => {
  const tracker = new CoopReviveTracker();
  const downed = [{ slot: 1, x: 400, groundY: 400 }];
  const paladin = { slot: 0, classId: 'paladin', x: 430, groundY: 405, z: 0, alive: true, incapacitated: false };

  // Channel halfway, step away briefly -> gentle decay instead of instant reset
  assert.deepEqual(tracker.tick(1200, downed, [paladin]), []);
  assert.equal(tracker.getProgress(1), 0.5);
  assert.deepEqual(tracker.tick(500, downed, [{ ...paladin, x: 600 }]), []);
  assert.ok(tracker.getProgress(1) > 0.4 && tracker.getProgress(1) < 0.5);

  // Airborne or stunned rescuer cannot channel
  const beforeInc = tracker.getProgress(1);
  tracker.tick(200, downed, [{ ...paladin, incapacitated: true }]);
  assert.ok(tracker.getProgress(1) < beforeInc);

  // Finish 1st revive
  const ev1 = tracker.tick(REVIVE_BASE_MS, downed, [paladin]);
  assert.equal(ev1.length, 1);
  assert.deepEqual(ev1[0], { slot: 1, hpRatio: 0.5, byCleric: false, reviveCount: 1 });
  assert.equal(tracker.getProgress(1), 0);

  // 2nd revive by Cleric inside Sanctuary is much faster and restores +15% bonus HP
  const cleric = { slot: 2, classId: 'cleric', x: 410, groundY: 402, z: 0, alive: true, incapacitated: false };
  const sanctuary = [{ x: 400, groundY: 400, radiusX: 126, radiusY: 58 }];
  const speed = reviveSpeedMultiplier([cleric], true);
  assert.ok(speed > 2.2);
  const ev2 = tracker.tick(1100, downed, [cleric], sanctuary);
  assert.equal(ev2.length, 1);
  assert.equal(ev2[0].byCleric, true);
  assert.equal(ev2[0].reviveCount, 2);
  assert.equal(ev2[0].hpRatio, reviveHpRatio(2, true));
  assert.ok(Math.abs(ev2[0].hpRatio - 0.5) < 1e-9);
});
