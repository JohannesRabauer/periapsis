import test from 'node:test';
import assert from 'node:assert/strict';
import { GOALS, PLANET_ORDER, activeGoals, dailyOf, isUnlocked, parseGoals, progress, starsFor, unlockAt } from '../public/js/goals.js';
import { GATE_SKIES, PLANETS, createSolo } from '../public/js/solo.js';
import { BOTS, playSolo } from '../tools/bots.js';

test('three goals at a time, three goals per planet', () => {
  assert.deepEqual(activeGoals(new Set([0, 2])), [1, 3, 4]);
  assert.deepEqual(activeGoals(new Set(GOALS.keys())), []);
  assert.deepEqual(PLANET_ORDER, Object.keys(PLANETS));
  assert.ok(isUnlocked('wanderer', new Set()));
  assert.ok(!isUnlocked('magnet', new Set([0, 1])));
  assert.equal(unlockAt(PLANET_ORDER.at(-1)), GOALS.length);
});

test('nothing is done at the start of a run, and progress stops at the target', () => {
  const s = createSolo(1);
  GOALS.forEach((g, i) => assert.ok(progress(i, s) < g.need));
  s.collected = 50;
  assert.equal(progress(0, s), GOALS[0].need);
});

test('damaged or foreign saves never break the game', () => {
  for (const text of [null, '', '{', '{"a":1}', '5']) assert.equal(parseGoals(text).size, 0);
  assert.deepEqual([...parseGoals('[1,99,"x",-1,3]')], [1, 3]);
});

test('stars', () => assert.deepEqual([0, 2000, 6000, 50000].map(starsFor), [0, 1, 2, 3]));

test('a beginner finishes the first goals within a few runs', () => {
  const runs = [1, 2, 3, 4, 5].map((seed) => playSolo(BOTS.beginner, seed));
  assert.ok(runs.some((r) => r.collected >= 3));
  assert.ok(runs.some((r) => r.eaten >= 1));
  assert.ok(runs.some((r) => r.best >= 4));
});

test('the daily run is the same all day and differs from the next one', () => {
  const at = (d, h) => dailyOf(new Date(2026, 11, d, h), GATE_SKIES);
  assert.deepEqual(at(24, 0), at(24, 23));
  assert.equal(at(24, 5).day, 20261224);
  const week = [24, 25, 26, 27, 28].map((d) => at(d, 9));
  assert.equal(new Set(week.map((x) => x.planet)).size, 5);
  assert.equal(new Set(week.map((x) => x.sky)).size, 5);
  for (const x of week) assert.ok(createSolo(x.seed, x.planet, x.sky).sky === x.sky);
});
