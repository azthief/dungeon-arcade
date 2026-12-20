import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const config = {
  resolve: { alias: { phaser: 'virtual:phaser' } },
  plugins: [
    {
      name: 'headless-stage3',
      resolveId(id) {
        if (id === 'virtual:phaser') return '\0' + id;
      },
      load(id) {
        if (id === '\0virtual:phaser') {
          return `export default {
            Math: {
              Clamp: (v, min, max) => Math.min(max, Math.max(v, min)),
              Linear: (a, b, t) => a + (b - a) * t,
              Wrap: (v, min, max) => { const r = max - min; return min + ((((v - min) % r) + r) % r); },
            },
            Utils: { String: { UUID: () => 'uuid' } },
            Input: { Keyboard: { KeyCodes: new Proxy({}, { get: (_, key) => key }), JustDown: key => key.just } }
          }`;
        }
      },
    },
  ],
};

globalThis.window = {};

const ArcadeCombat = await runnerImport('./src/systems/ArcadeCombat.ts');
const {
  module: { createEmptyInputSnapshot },
} = await runnerImport('./src/systems/InputManager.ts', config);
const {
  module: {
    MAX_ARCADE_CONTINUES,
    applyContinueScorePenalty,
    canArcadeContinue,
    difficultyConfig,
    isOneCoinClear,
    loadArcadeRecords,
    recordArcadeRunResult,
    scaleStat,
  },
} = await runnerImport('./src/systems/ArcadeRun.ts');
const {
  module: { charmBonuses },
} = await runnerImport('./src/data/charms.ts');
const {
  module: { CLASS_LIST },
} = await runnerImport('./src/data/classes.ts');
const {
  module: { Player },
} = await runnerImport('./src/entities/Player.ts', config);
const {
  module: { Enemy },
} = await runnerImport('./src/entities/Enemy.ts', config);
const {
  module: { BossCrimsonDragon },
} = await runnerImport('./src/entities/BossCrimsonDragon.ts', config);

function mockScene() {
  const draw = new Proxy({ active: false, visible: false }, { get: (obj, key) => obj[key] ?? (() => draw) });
  return {
    add: draw,
    textures: { exists: () => false, get: () => null },
    anims: { exists: () => false },
    time: { now: 0 },
  };
}

test('enemy throw mechanics are removed cleanly and stage3 charm empowers heavy attacks', () => {
  assert.equal('grabTarget' in ArcadeCombat.module, false);
  assert.equal('ThrowArc' in ArcadeCombat.module, false);
  assert.equal('spinBody' in ArcadeCombat.module, false);

  const empty = createEmptyInputSnapshot();
  assert.equal('throwPressed' in empty, false);

  const bonus = charmBonuses(['stage3']);
  assert.equal(bonus.heavyDamageMult, 1.25);
});

test('ArcadeRun scales difficulties, applies continue score penalty, and persists 1CC/Loop2 records safely', () => {
  assert.equal(difficultyConfig('normal').enemyHpMult, 1.0);
  assert.equal(difficultyConfig('nightmare').scoreMult, 1.5);
  assert.equal(difficultyConfig('loop2').scoreMult, 2.0);
  assert.equal(scaleStat(100, difficultyConfig('nightmare').enemyHpMult), 135);

  assert.equal(isOneCoinClear(true, 0), true);
  assert.equal(isOneCoinClear(true, 1), false);
  assert.equal(canArcadeContinue(MAX_ARCADE_CONTINUES - 1), true);
  assert.equal(canArcadeContinue(MAX_ARCADE_CONTINUES), false);
  assert.equal(applyContinueScorePenalty(10000, 1), 8501);
  assert.equal(applyContinueScorePenalty(10000, 2), 8502);

  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    const store = new Map();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    });

    assert.equal(loadArcadeRecords().loop2Unlocked, false);
    const r1 = recordArcadeRunResult({
      classId: 'paladin',
      difficulty: 'nightmare',
      score: 42000,
      victory: true,
      finalClear: true,
      continuesUsed: 0,
      dragonSlain: true,
    });
    assert.equal(r1.loop2Unlocked, true);
    assert.equal(r1.bestByHero.paladin?.best1CC, true);
    assert.equal(r1.bestByHero.paladin?.dragonSlain, true);
    assert.equal(r1.bestByHero.paladin?.nightmareClear, true);
    assert.equal(r1.bestByHero.paladin?.bestScore, 42000);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});

test('Crouch enables low-profile ducking and Crouch Attack triggers low sweep + OTG', () => {
  const hits = [];
  const ukemis = [];
  const p = new Player(mockScene(), CLASS_LIST[0], 100, 400, {
    onSlideDust() {},
    onClassSpecial() {},
    onMeleeHitbox: (evt) => hits.push(evt),
    onParryCounter() {},
    onEclipse() {},
    onMegaCrash() {},
    onMegaCrashLowHp() {},
    onBackhopBurst() {},
    onBackhopAfterimage() {},
    onFireSilverBolt() {},
    onUkemi: (pl) => ukemis.push(pl),
  });
  p.spawnFootDustPuff = p.spawnLandingDustRing = () => {};

  const step = (input, dt = 1 / 60) => p.updatePlayer(dt, { ...createEmptyInputSnapshot(), ...input }, 0, 960, false);

  // Hold Guard + Down -> enters crouch + low profile
  step({ guardHeld: true, moveY: 1 });
  assert.equal(p.crouching, true);
  assert.equal(p.guarding, true);
  assert.equal(p.isLowProfile(), true);

  // Guard + Down + Attack -> Crouch Low Sweep with isOtg
  step({ guardHeld: true, moveY: 1, attackPressed: true });
  for (let i = 0; i < 20 && !hits.length; i++) step({});
  assert.equal(hits.length, 1);
  assert.equal(hits[0].isLowSweep, true);
  assert.equal(hits[0].isOtg, true);
  assert.equal(hits[0].heavy, true);

  // Wait for attack finish, release Down while guarding -> stands up from crouch
  for (let i = 0; i < 25; i++) step({ guardHeld: true, moveY: 0 });
  assert.equal(p.crouching, false);
  assert.equal(p.isLowProfile(), false);

  // Knockdown -> Jump executes Ukemi quick recovery with i-frames
  p.startKnockdown(-1, 240, 260);
  assert.equal(p.knockdownPhase, 'launch');
  step({ jumpPressed: true, moveX: 1 });
  assert.equal(ukemis.length, 1);
  assert.equal(p.knockdownPhase, 'none');
  assert.ok(p.invulnTimer >= 600);
  assert.ok(p.vx > 0);
  assert.ok(p.vz > 0);

  // Dragon Slayer blessing gives +15% ATK
  const baseAtk = p.getEffectiveAtk();
  p.dragonSlain = true;
  assert.equal(p.getEffectiveAtk(), Math.round(baseAtk * 1.15));
});

test('Enemies wall-bounce once per knockdown and BossCrimsonDragon shrugs off fire & awakens Phase 2', () => {
  const bounces = [];
  const player = new Player(mockScene(), CLASS_LIST[0], 300, 400, {
    onSlideDust() {},
    onClassSpecial() {},
    onMeleeHitbox() {},
    onParryCounter() {},
    onEclipse() {},
    onMegaCrash() {},
    onMegaCrashLowHp() {},
    onBackhopBurst() {},
    onBackhopAfterimage() {},
    onFireSilverBolt() {},
  });
  player.spawnFootDustPuff = player.spawnLandingDustRing = () => {};

  const enemy = new Enemy(mockScene(), 'skeleton', 925, 400, {
    onEnemyMeleeHit: () => false,
    onEnemyFireOrb() {},
    onWallBounce: (e, dir) => bounces.push({ e, dir }),
  });
  enemy.spawnFootDustPuff = enemy.spawnLandingDustRing = () => {};
  enemy.takeDamage(10, 1, 320, 210);
  enemy.updateEnemy(0.05, player, 40, 930);
  assert.equal(bounces.length, 1);
  assert.equal(bounces[0].dir, 1);
  assert.equal(enemy.hasWallBounced, true);
  assert.ok(enemy.vx < 0);
  assert.ok(enemy.vz >= 240);
  assert.ok(enemy.z > 0);
  assert.equal(enemy.takeWallBounceDamage(12), false);

  let phase2Called = false;
  const dragon = new BossCrimsonDragon(mockScene(), 760, 410, {
    onPhase2Awaken: () => {
      phase2Called = true;
    },
    onBossMeleeHit() {},
    onSpawnProjectile() {},
    onSpawnTelegraphStrike() {},
    onSummonMinion() {},
    onCameraShake() {},
  });
  dragon.applyBurn();
  assert.equal(dragon.isBurning(), false);
  assert.equal(dragon.getArtPose()?.kind, 'crimson_dragon');
  dragon.updateBoss(1.2, player, 40, 920);
  dragon.takeDamage(Math.ceil(dragon.maxHp * 0.5), 1, 100, 0);
  assert.equal(phase2Called, true);
  assert.equal(dragon.phase, 2);
});
