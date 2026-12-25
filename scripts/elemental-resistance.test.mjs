import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runnerImport } from 'vite';

const mockPhaser = {
  resolve: { alias: { phaser: 'virtual:elem-phaser' } },
  plugins: [
    {
      name: 'elem-phaser',
      resolveId(id) {
        if (id === 'virtual:elem-phaser') return '\0' + id;
      },
      load(id) {
        if (id === '\0virtual:elem-phaser') {
          return `
            export default {
              BlendModes: { ADD: 1 },
              Math: { Clamp: (v, a, b) => Math.max(a, Math.min(b, v)) },
            };
          `;
        }
      },
    },
  ],
};

const {
  module: {
    ELEMENTAL_RESIST_MULT,
    applyElementalResistance,
    getEnemyResistances,
    megaCrashElement,
    playerProjectileElement,
    weaponAttackElement,
  },
} = await runnerImport('./src/systems/ElementalResistance.ts', mockPhaser);

const {
  module: { bossFrame, layouts },
} = await runnerImport('./src/graphics/boss/BossFrames.ts', mockPhaser);

test('fire enemies and fire bosses resist fire attacks to 1/3 damage while taking full damage from other elements', () => {
  assert.equal(ELEMENTAL_RESIST_MULT, 1 / 3);
  for (const type of ['hellhound', 'fire_serpent', 'flaming_sword', 'magma_spider']) {
    const res = getEnemyResistances(type);
    assert.ok(res.includes('fire'), `${type} should resist fire`);
    const fireHit = applyElementalResistance(30, 'fire', res);
    assert.equal(fireHit.resisted, true);
    assert.equal(fireHit.damage, 10);
    assert.equal(fireHit.labelKo, '화염 내성!');

    const oilTick = applyElementalResistance(16, 'fire', res);
    assert.equal(oilTick.resisted, true);
    assert.equal(oilTick.damage, 5);

    const lightningHit = applyElementalResistance(30, 'lightning', res);
    assert.equal(lightningHit.resisted, false);
    assert.equal(lightningHit.damage, 30);

    const physHit = applyElementalResistance(30, 'physical', res);
    assert.equal(physHit.resisted, false);
    assert.equal(physHit.damage, 30);
  }

  // Tiny damage floors cleanly at 1 instead of 0
  const floorHit = applyElementalResistance(2, 'fire', ['fire']);
  assert.equal(floorHit.damage, 1);
  assert.equal(floorHit.resisted, true);
});

test('lightning, dark, holy, and stone enemies resist matching elements to 1/3 damage', () => {
  // Vesper / Storm Griffin / Azure Gargoyle resist lightning
  const vesperHit = applyElementalResistance(45, 'lightning', ['lightning']);
  assert.equal(vesperHit.resisted, true);
  assert.equal(vesperHit.damage, 15);
  assert.equal(vesperHit.labelKo, '번개 내성!');

  // Dark enemies resist dark weapons
  for (const type of ['cultist', 'wraith', 'shadow_thief', 'intellect_devourer']) {
    const darkHit = applyElementalResistance(36, 'dark', getEnemyResistances(type));
    assert.equal(darkHit.resisted, true);
    assert.equal(darkHit.damage, 12);
    assert.equal(darkHit.labelKo, '암흑 내성!');
    // Holy deals full damage (no dark resistance interference)
    const holyHit = applyElementalResistance(36, 'holy', getEnemyResistances(type));
    assert.equal(holyHit.resisted, false);
    assert.equal(holyHit.damage, 36);
  }

  // Mirror knight resists holy; weeping statue resists fire and lightning
  assert.equal(applyElementalResistance(30, 'holy', getEnemyResistances('mirror_knight')).damage, 10);
  assert.equal(applyElementalResistance(30, 'fire', getEnemyResistances('weeping_statue')).damage, 10);
  assert.equal(applyElementalResistance(30, 'lightning', getEnemyResistances('weeping_statue')).damage, 10);
  assert.equal(applyElementalResistance(30, 'physical', getEnemyResistances('weeping_statue')).damage, 30);
});

test('weapons, mega crashes, and player projectiles resolve expected attack elements', () => {
  assert.equal(weaponAttackElement('iron_default'), 'physical');
  assert.equal(weaponAttackElement('crimson_flame'), 'fire');
  assert.equal(weaponAttackElement('silver_storm'), 'lightning');
  assert.equal(weaponAttackElement('eclipse_relic'), 'dark');
  assert.equal(weaponAttackElement('cursed_blade'), 'dark');
  assert.equal(weaponAttackElement('dawn_legend'), 'holy');

  assert.equal(megaCrashElement('mercenary'), 'fire');
  assert.equal(megaCrashElement('witchhunter'), 'lightning');
  assert.equal(megaCrashElement('paladin'), 'holy');
  assert.equal(megaCrashElement('cleric'), 'holy');
  assert.equal(megaCrashElement('mage'), 'physical');

  assert.equal(playerProjectileElement('oil_flask'), 'fire');
  assert.equal(playerProjectileElement('holy_flask'), 'holy');
  assert.equal(playerProjectileElement('holy_orb'), 'holy');
  assert.equal(playerProjectileElement('silver_bolt', 'silver_storm'), 'lightning');
  assert.equal(playerProjectileElement('silver_bolt', 'crimson_flame'), 'fire');
  assert.equal(playerProjectileElement('dagger', 'crimson_flame'), 'physical');
  assert.equal(playerProjectileElement('war_hammer', 'crimson_flame'), 'physical');
});

test('Crimson Dragon atlas layout, pose mapping, and high-res oil/hammer icons are valid', () => {
  assert.deepEqual(layouts.crimson_dragon, { width: 848, height: 520, feet: 486, columns: 3 });
  const states = [
    ['hover_stalk', 0],
    ['breath_windup', 3],
    ['breath_fire', 4],
    ['swoop_rush', 5],
    ['tail_slam', 6],
    ['phase2_roar', 7],
    ['meteor_roar', 7],
    ['landed_recover', 8],
  ];
  for (const [state, expected] of states) {
    assert.equal(bossFrame({ kind: 'crimson_dragon', state, t: 0, phase: 1, flash: false }), expected, state);
  }

  // Verify shipped WebP atlas header (2544x1560 with alpha) & 128x128 RGBA PNG icons
  const webp = readFileSync('public/assets/monsters/crimson_dragon.webp');
  assert.equal(webp.toString('ascii', 8, 16), 'WEBPVP8X');
  assert.ok(webp[20] & 16, 'crimson_dragon.webp must have alpha');
  assert.equal(webp.readUIntLE(24, 3) + 1, 2544);
  assert.equal(webp.readUIntLE(27, 3) + 1, 1560);

  for (const icon of ['public/assets/icons/burning_oil.png', 'public/assets/icons/war_hammer.png']) {
    const png = readFileSync(icon);
    assert.equal(png.readUInt32BE(16), 128, icon);
    assert.equal(png.readUInt32BE(20), 128, icon);
    assert.equal(png[25], 6, `${icon} must be RGBA`);
  }
});
