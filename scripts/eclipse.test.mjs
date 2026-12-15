import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const { module: { EclipseGauge, SEGMENT, MAX_ECLIPSE, RELEASE_MS } } =
  await runnerImport('./src/systems/EclipseGauge.ts');

test('opens with one segment and rewards clean hits and perfect guards up to three', () => {
  const g = new EclipseGauge();
  assert.equal(g.points, SEGMENT);
  g.earn('light');
  g.earn('heavy');
  assert.equal(g.points, 7);
  g.earn('parry');
  assert.equal(g.points, 11);
  g.earn('heavy');
  assert.equal(g.points, MAX_ECLIPSE);
});

test('an obstructed step or insufficient energy does not spend charge or start cooldown', () => {
  const g = new EclipseGauge();
  assert.equal(g.spend('release', 0), 'empty');
  assert.equal(g.spend('step', 31), 'wall');
  assert.equal(g.points, SEGMENT);
  assert.equal(g.spend('step', 32), undefined);
  assert.equal(g.points, 0);
  g.tick(380);
  assert.equal(g.spend('step', 184), 'empty');
});

test('a held or buffered input cannot immediately spend a second segment', () => {
  const g = new EclipseGauge();
  g.restore(MAX_ECLIPSE);
  g.spend('step', 184);
  g.tick(379);
  assert.equal(g.spend('step', 184), 'cooldown');
  assert.equal(g.points, SEGMENT * 2);
  g.tick(1);
  assert.equal(g.spend('step', 184), undefined);
  assert.equal(g.points, SEGMENT);
});

test('release lasts six seconds, stacks no duration and permits earning new charges', () => {
  const g = new EclipseGauge();
  g.restore(MAX_ECLIPSE);
  assert.equal(g.spend('release', 0), undefined);
  assert.equal(g.activeMs, 6000);
  assert.equal(g.points, 0);
  for (let i=0; i<3; i++) g.earn('parry');
  g.tick(RELEASE_MS - 1);
  assert.equal(g.spend('release', 0), 'active');
  assert.equal(g.points, MAX_ECLIPSE);
  assert.equal(g.attackMultiplier, 1.3);
  g.tick(1);
  assert.equal(g.attackMultiplier, 1);
  assert.equal(g.activeMs, 0);
});

test('scene changes carry points only and guest snapshots also restore remaining buff time', () => {
  const g = new EclipseGauge();
  g.restore(3, 2500);
  assert.equal(g.activeMs, 2500);
  assert.equal(g.points, 3);
  g.restore(0);
  assert.equal(g.points, 0);
  assert.equal(g.activeMs, 0);
  g.restore(99, 8000);
  assert.equal(g.points, MAX_ECLIPSE);
  assert.equal(g.activeMs, RELEASE_MS);
});
