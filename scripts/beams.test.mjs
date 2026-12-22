import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const { module: { BeamHits, clipEyeBeam } } = await runnerImport('./src/systems/BeamHits.ts');
const hero = (x, groundY = 400, z = 0) => ({ x, groundY, z });

for (const facing of [-1, 1]) {
  test(`Ossian's beam stops at the first stone silhouette facing ${facing}`, () => {
    const beam = { kind: 'eye', x: 500, y: 310, tx: 500 + facing * 450, ty: 400 };
    const at = (distance, y) => hero(500 + distance * facing, y);
    const offLane = at(80, 469);
    const cover = at(200, 390);
    const behind = at(206, 376);
    const hits = new BeamHits();
    const clipped = clipEyeBeam(beam, [at(300, 399), offLane, cover]);
    assert.equal(clipped.tx, cover.x);
    assert.equal(clipped.ty, 350);
    assert.equal(hits.contact(clipped, behind, 0), false);
    assert.equal(hits.contact(clipped, at(170, 370), 0), true);
    assert.equal(hits.contact(clipEyeBeam(beam, [offLane]), behind, 0), true);
  });

  test(`Vesper breath facing ${facing} hits the distant hero independently of the nearest hero`, () => {
    const hits = new BeamHits();
    const beam = { kind: 'breath', x: 500 + 90 * facing, facing, lane: 400, endLane: 376 };
    const near = hero(500 + 100 * facing, 441);
    const far = hero(beam.x + 540 * facing, 336);
    assert.equal(hits.contact(beam, near, 0), false);
    assert.equal(hits.contact(beam, far, 0), true);
    near.groundY = 400;
    assert.equal(hits.contact(beam, near, 10), true);
    assert.equal(hits.contact(beam, far, 439), false);
    assert.equal(hits.contact(beam, far, 440), true);
    assert.equal(hits.contact(beam, hero(beam.x + 541 * facing), 441), false);
    assert.equal(hits.contact(beam, hero(beam.x - 19 * facing), 441), false);
    assert.equal(hits.contact(beam, hero(far.x, 400, 58), 441), false);
  });

  test(`Vesper's moving breath checks each hero along the ray facing ${facing}`, () => {
    const hits = new BeamHits();
    const beam = { kind: 'breath', x: 500, facing, lane: 320, endLane: 460, reach: 740 };
    const at = (distance, y) => hero(beam.x + distance * facing, y);
    assert.equal(hits.contact(beam, at(0, 320), 0), true);
    assert.equal(hits.contact(beam, at(0, 460), 0), false);
    assert.equal(hits.contact(beam, at(370, 390), 0), true);
    assert.equal(hits.contact(beam, at(370, 431), 0), false);
    const far = at(740, 320);
    assert.equal(hits.contact(beam, far, 0), false);
    assert.equal(hits.contact(beam, at(740, 460), 0), true);
    assert.equal(hits.contact({ ...beam, endLane: 320 }, far, 100), true);
  });

  test(`Ashvael beam facing ${facing} hits each hero once per cast and respects dodges`, () => {
    const hits = new BeamHits();
    const beam = { kind: 'eclipse', x: 500, facing, lane: 400 };
    const p = hero(500 + 424 * facing);
    assert.equal(hits.contact(beam, hero(500 - 40 * facing), 0), false);
    assert.equal(hits.contact(beam, hero(p.x, 435), 0), false);
    assert.equal(hits.contact(beam, hero(p.x, 400, 80), 0), false);
    assert.equal(hits.contact(beam, p, 1), true);
    assert.equal(hits.contact(beam, hero(p.x), 1), true);
    assert.equal(hits.contact(beam, p, 390), false);
    hits.reset();
    assert.equal(hits.contact(beam, p, 1000), true);
  });
}

test('Ossian checks the eye ray segment, with 780 ms between contacts', () => {
  const hits = new BeamHits();
  const beam = { kind: 'eye', x: 100, y: 290, tx: 600, ty: 390 };
  const p = hero(520);
  assert.equal(hits.contact(beam, hero(100, 410), 0), false);
  assert.equal(hits.contact(beam, hero(700, 436), 0), false);
  assert.equal(hits.contact(beam, p, 0), true);
  assert.equal(hits.contact(beam, p, 779), false);
  assert.equal(hits.contact(beam, p, 780), true);
});
