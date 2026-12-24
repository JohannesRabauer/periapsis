import test from 'node:test';
import assert from 'node:assert/strict';
import { RULES, DT, createSolo, stepSolo, pointsPerSecond, moonValue, predict, previewSeconds, momentum, boostSpeed, moveBody } from '../public/js/solo.js';

const run = (s, seconds, hold = true) => { for (let t = 0; t < seconds && !s.over; t += DT) stepSolo(s, hold); return s; };
const moon = (over = {}) => ({ id: 99, x: 0, y: -300, vx: 0, vy: 0, r: RULES.moonRadius, age: 10, saved: 0, grace: 0, merged: 1, ...over });

test('the same seed and presses give the same run', () => {
  const play = () => { const s = createSolo(42); for (let i = 0; i < 6000; i++) stepSolo(s, i % 170 < 120); s.events = []; delete s.rng; return JSON.stringify(s); };
  assert.equal(play(), play());
});

test('never pressing leaves the sky, always pressing ends in the star', () => {
  assert.equal(run(createSolo(1), 20, false).over, 'edge');
  assert.equal(run(createSolo(1), 200, true).over, 'star');
});

test('an awake star bends the path, a dozing one hardly does', () => {
  const bend = (awake) => { const b = { x: 0, y: 300, vx: 100, vy: 0 }; for (let i = 0; i < 120; i++) moveBody(b, awake, RULES.pull, DT); return -b.vy; };
  assert.ok(bend(true) > 50);
  assert.ok(bend(false) < 10 && bend(false) > 0);
});

test('points per second grow with the square of the bodies', () => {
  const s = createSolo(1);
  assert.equal(pointsPerSecond(s), 1);
  s.moons.push(moon(), moon());
  assert.equal(pointsPerSecond(s), 9);
});

test('a comet becomes a moon and gives momentum back', () => {
  const s = createSolo(1);
  s.body.vx *= 0.4;
  const before = momentum(s);
  s.comets = [{ id: 5, x: s.body.x, y: s.body.y, vx: 0, vy: 0, age: 0, life: 9 }];
  stepSolo(s, true);
  assert.equal(s.moons.length, 1);
  assert.ok(momentum(s) > before + 0.3);
});

test('no boost throws a body out while the star is awake', () => {
  for (const r of [90, 130, 200, 300, 380]) {
    const b = { x: 0, y: r, vx: boostSpeed(r, RULES.pull), vy: 0 };
    for (let i = 0; i < 1800; i++) { moveBody(b, true, RULES.pull, DT); assert.ok(Math.hypot(b.x, b.y) < RULES.arena - 40); }
  }
});

test('a moon in the star pays and feeds it, a moon over the edge does not', () => {
  const s = createSolo(1);
  const value = Math.round(moonValue(moon()));
  s.moons = [moon({ y: -20 })];
  stepSolo(s, true);
  assert.equal(s.paid, value);
  assert.equal(s.star.eaten, 1);
  s.moons = [moon({ y: -RULES.arena - 5 })];
  stepSolo(s, true);
  assert.equal(s.paid, value);
  assert.equal(s.moons.length, 0);
  assert.equal(s.over, null, 'losing a moon never ends the run');
});

test('touching moons merge and keep their value', () => {
  const s = createSolo(1);
  s.moons = [moon(), moon({ id: 100, x: 10 })];
  const sum = moonValue(s.moons[0]) + moonValue(s.moons[1]);
  stepSolo(s, true);
  assert.equal(s.moons.length, 1);
  assert.ok(moonValue(s.moons[0]) >= sum);
});

test('the shown path is the path that is flown, and gets shorter', () => {
  const s = createSolo(1);
  const path = predict(s, true, 1);
  run(s, 1);
  assert.ok(Math.hypot(path.at(-1).x - s.body.x, path.at(-1).y - s.body.y) < 12);
  assert.ok(previewSeconds(0) > 2 && previewSeconds(3000) < 0.8);
});
