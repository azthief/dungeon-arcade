import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const {
  module: {
    CHEST_TRAPS,
    PickpocketTracker,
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
  module: { createInitialRingSlots, ATTACK_ITEM_COOLDOWN_MS },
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
      enforce: 'pre',
      resolveId(id) {
        if (id.endsWith('.css')) return '\0styles';
        if (id === 'virtual:renderer') return '\0renderer';
        if (id === 'virtual:sound') return '\0sound';
      },
      load(id) {
        if (id === '\0styles') return '';
        if (id === '\0renderer') return `export default {
          Scene: class {}, Renderer: { WebGL: { Pipelines: { PostFXPipeline: class {} } } },
          BlendModes: { ADD: 1 }, Math: { Clamp: (n, lo, hi) => Math.min(hi, Math.max(lo, n)) },
        }`;
        if (id === '\0sound') return 'export const soundEngine = { playHolyWater() {}, playSwing() {}, playHeal() {}, playImpact() {}, playHit() {} };';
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

const { module: { BaseStageScene } } = await runnerImport('./src/scenes/BaseStageScene.ts', headless);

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

function forgeEncounter(kind, gear) {
  const stage = new BaseStageScene('test', 'stage4');
  const member = x => ({ player: {
    x, groundY: 405, z: 0, hp: 50, heal(amount) { this.hp += amount; return amount; },
  } });
  const party = [member(120), member(260), member(470)];
  stage.partyMembers = party;
  stage.player = party[0].player;
  const owner = party[1].player;
  owner.ignisGear = gear;
  const { scene } = projectileFixture();
  const shot = new Projectile(scene, kind, true, 480, 405, 36, -410, 0, 20, 1600, true);
  shot.ownerPlayer = owner;
  stage.projectiles.push(shot);
  const credits = [];
  stage.registerComboHit = attacker => { if (attacker) credits.push(attacker); };
  for (const method of ['spawnFloatingText', 'spawnHitSparks', 'emitProjectileImpact', 'castEffect',
    'drawGroundShockwaveEllipseVfx', 'drawRingBurstVfx', 'notifyElementalResist', 'strikeLandmark']) {
    stage[method] = () => {};
  }
  const targets = [480, 410, 270].map(x => ({
    x, groundY: 405, hp: 100, alive: true, getLabelY: () => 300,
    canReflectProjectiles: () => false, isFrontalGuarding: () => false,
    takeDamage(amount, dir) { this.hp -= amount; this.dir = dir; return false; },
  }));
  stage.enemies = targets;
  return { stage, shot, owner, party, targets, credits };
}

test('a forged silver bolt explodes once, respects fire resistance and only charges the shooter on direct hits', () => {
  const { stage, shot, targets, owner, credits } = forgeEncounter('silver_bolt', 'flame_crossbow');
  targets[1].elementalResistances = ['fire'];
  stage.updateProjectiles(0);
  assert.deepEqual(targets.map(t => t.hp), [70, 97, 100]);
  assert.equal(targets[0].dir, -1);
  shot.x = targets[2].x;
  stage.updateProjectiles(0);
  assert.deepEqual(targets.map(t => t.hp), [70, 97, 80]);
  assert.deepEqual(credits, [owner, owner]);
});

test('a holy orb saves its heal through a guard and heals once around its owner, including nearby teammates', () => {
  const { stage, shot, targets, party } = forgeEncounter('holy_orb', 'phoenix_reliquary');
  const hp = () => party.map(m => m.player.hp);
  targets[0].isFrontalGuarding = () => true;
  stage.updateProjectiles(0);
  assert.deepEqual(hp(), [50, 50, 50]);
  for (const target of targets.slice(1)) {
    shot.x = target.x;
    stage.updateProjectiles(0);
    assert.deepEqual(hp(), [53, 53, 50]);
  }
});

test('a piercing bolt can trigger its first explosion on a vulnerable boss', () => {
  const { stage, targets, credits, owner } = forgeEncounter('silver_bolt', 'flame_crossbow');
  const boss = targets.shift();
  stage.boss = boss;
  Object.assign(boss, {
    isInvulnerable: () => false,
    isStoneGuarding: () => false,
    getHitTargets: () => [{ x: boss.x, groundY: boss.groundY, rx: 30, ry: 20 }],
    takePartDamage(_part, amount, dir) { return this.takeDamage(amount, dir); },
  });
  stage.bossBlocks = () => false;
  stage.updateProjectiles(0);
  assert.deepEqual([boss.hp, ...targets.map(t => t.hp)], [70, 90, 100]);
  assert.deepEqual(credits, [owner]);
});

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

test('oil fire boosts damage against large enemies and bosses', () => {
  assert.equal(oilFireDamage('skeleton'), 12);
  assert.equal(oilFireDamage('giant_skeleton'), 16);
  assert.equal(oilFireDamage('magma_spider'), 16);
  assert.equal(oilFireDamage('boss'), 16);
});

test('attack items share recovery across keyboard, ring and guest packets without blocking healing', () => {
  const scene = new BaseStageScene('test', 'stage1');
  const hero = (classId = 'paladin') => ({
    ringItems: createInitialRingSlots(CLASS_MAP[classId]),
    player: {
      alive: true, attackItemCooldownMs: 0, stunTimer: 0, z: 0, knockdownTimer: 0, invulnTimer: 0,
      facing: 1, x: 220, groundY: 400, maxHp: 100, hp: 30, bonuses: { potionRatio: 0.45 },
      isSleeping: () => false, isKnockedDown: () => false, scaleAwakenedAttack: n => n,
      heal(amount) { this.hp += amount; return amount; },
    },
  });
  const local = hero();
  const remote = hero();
  const count = (member, id) => member.ringItems.find(slot => slot.id === id).count;
  const attacks = [];
  scene.refreshHud = scene.queueNetEvent = scene.spawnFloatingText = scene.drawRingBurstVfx = () => {};
  scene.spawnPlayerProjectile = kind => attacks.push(kind);
  scene.executeUltimateMagicScroll = () => attacks.push('scroll');
  scene.getLocalPartyMember = () => local;
  scene.player = local.player;
  scene.ringMenu = {
    consumeItem(id) {
      const slot = local.ringItems.find(slot => slot.id === id);
      if (!slot?.count) return false;
      slot.count--;
      return true;
    },
  };
  scene.useQuickSlot(4);
  assert.equal(attacks.length, 0);
  scene.useQuickSlot(2);
  assert.equal(scene.player.attackItemCooldownMs, 1200);
  scene.triggerQuickItem('burning_oil');
  scene.useQuickSlot(2);
  scene.useQuickSlot(1);
  scene.useQuickSlot(6);
  assert.deepEqual(attacks, ['holy_flask']);
  assert.deepEqual(local.ringItems.map(s => s.count), [7, 2, 2, 2, 2]);
  scene.useQuickSlot(5);
  assert.equal(scene.player.hp, 75);
  assert.equal(scene.player.attackItemCooldownMs, ATTACK_ITEM_COOLDOWN_MS);
  scene.player.attackItemCooldownMs = 0;
  scene.useQuickSlot(6);
  assert.deepEqual(attacks, ['holy_flask', 'scroll']);
  assert.equal(scene.player.attackItemCooldownMs, ATTACK_ITEM_COOLDOWN_MS);
  const useRemote = itemId => scene.applyRemoteActionPacket(remote, { action: 'use_item', itemId });
  useRemote('burning_oil');
  useRemote('burning_oil');
  useRemote('war_hammer');
  useRemote('holy_water');
  assert.equal(count(remote, 'burning_oil'), 1);
  assert.equal(count(remote, 'holy_water'), 3);
  assert.deepEqual(attacks, ['holy_flask', 'scroll', 'oil_flask']);
  remote.player.attackItemCooldownMs = 0;
  useRemote('dagger');
  assert.equal(remote.player.attackItemCooldownMs, 1200);
  assert.equal(count(remote, 'dagger'), 6);

  const mage = hero('mage');
  scene.player = mage.player;
  scene.classId = 'mage';
  scene.getLocalPartyMember = () => mage;
  scene.ringMenu = { consumeItem(id) {
    assert.equal(id, 'potion');
    mage.ringItems[0].count--;
    return true;
  } };
  const spells = [];
  scene.triggerSpell = slot => spells.push(slot);
  for (let key = 1; key <= 6; key++) scene.useQuickSlot(key);
  assert.deepEqual(spells, [1, 2, 3, 4, 5]);
  assert.equal(mage.player.hp, 75);
  assert.equal(count(mage, 'potion'), 1);
});

test('non-mage heroes and merchants retain oil but no longer carry hammers', () => {
  const paladinSlots = createInitialRingSlots(CLASS_MAP.paladin);
  assert.deepEqual(
    paladinSlots.map((s) => s.id),
    ['dagger', 'holy_water', 'burning_oil', 'potion', 'magic_scroll']
  );
  assert.deepEqual(createInitialRingSlots(CLASS_MAP.mage).map(s => s.id), ['potion']);

  let oilStocked = 0;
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
      if (offer.kind === 'goods') assert.ok(offer.contents.every(([id]) => id !== 'war_hammer'));
    }
  }
  assert.ok(oilStocked >= 3);
  for (const stage of Object.values(STAGE_DEFS)) {
    assert.ok(stage.props.every(p => p.guaranteedDrop !== 'hammer_pack'));
  }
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
  assert.equal(disarmChestReward('arrow_volley').bonusDrop, 'potion_pack');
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
