import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import test from 'node:test';
import { runnerImport } from 'vite';

const {
  module: { STAGE_DEFS },
} = await runnerImport('./src/data/stages.ts');

const {
  module: { CLASS_LIST },
} = await runnerImport('./src/data/classes.ts');

test('each fork counts only the active party and gives the host the deciding vote on ties', async () => {
  const { module: { journeyRoutes, decideBranch } } = await runnerImport('./src/net/CoopProtocol.ts');
  const { module: { MERCHANTS, merchantStage } } = await runnerImport('./src/data/merchant.ts');
  for (const [from, a, b, onward] of [
    ['stage1', 'stage2a', 'stage2b', 'stage3'],
    ['stage3', 'stage4', 'stage4b', 'stage5'],
  ]) {
    const choices = journeyRoutes(MERCHANTS[from].destination);
    assert.deepEqual(choices, [a, b]);
    for (const stage of choices) {
      assert.deepEqual(journeyRoutes(MERCHANTS[merchantStage(stage)].destination), [onward]);
    }
    const votes = { 0: a, 1: b, 2: b, 3: a };
    assert.equal(decideBranch(votes, [0, 1, 2], 0, choices).winner, b);
    assert.equal(decideBranch(votes, [0, 1], 0, choices).winner, a);
    assert.equal(decideBranch(votes, [0, 1], 1, choices).winner, b);
  }
  assert.equal(STAGE_DEFS.stage2a.bossType, 'lich');
  assert.equal(STAGE_DEFS.stage4.bossType, 'vesper');
  assert.equal(STAGE_DEFS.stage4b.bossType, 'ossian');
});

test(
  'co-op accepts every hero and campaign stage, including a direct final-stage start',
  {
    timeout: 5000,
    skip: typeof WebSocket === 'undefined' && 'Requires the native Node WebSocket client',
  },
  async (t) => {
    // Port zero gives this test a private listener, separate from any running game.
    const relay = spawn(process.execPath, ['server/relay.mjs'], {
      env: { ...process.env, HOST: '127.0.0.1', PORT: '0' },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    t.after(() => relay.kill('SIGTERM'));
    const [line] = await once(relay.stdout, 'data');
    const [url] = String(line).match(/ws:\/\/127\.0\.0\.1:\d+/);
    const socket = new WebSocket(url);
    t.after(() => socket.close());
    await once(socket, 'open');

    async function request(type, startStageId, classId) {
      const reply = once(socket, 'message');
      socket.send(JSON.stringify({ type, startStageId, classId }));
      const [event] = await reply;
      return JSON.parse(event.data);
    }

    const created = await request('create_room', 'stage5');
    assert.equal(created.room.startStageId, 'stage5');
    for (const { id } of CLASS_LIST) {
      const changed = await request('update_member', undefined, id);
      assert.equal(changed.room.members[0].classId, id);
    }
    for (const id of Object.keys(STAGE_DEFS)) {
      const changed = await request('update_member', id);
      assert.equal(changed.room.startStageId, id);
    }
    await request('update_member', 'stage1');
    const launched = await request('start_game', 'stage5');
    assert.equal(launched.type, 'game_start');
    assert.equal(launched.stageId, 'stage5');
    assert.equal(launched.room.startStageId, 'stage5');
  }
);
