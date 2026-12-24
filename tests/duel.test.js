import test from 'node:test';
import assert from 'node:assert/strict';
import { DUEL, createDuel, stepDuel } from '../public/js/duel.js';
import { DUEL_BOTS, playDuel } from '../tools/bots.js';

const comet = (over) => ({ id: 77, kind: 'plain', age: 0, x: 0, y: 0, vx: 0, vy: 0, ...over });
const quiet = () => { const s = createDuel(3); s.timer = 1e9; return s; };
const run = (s, seconds, holds) => { for (let i = 0; i < seconds * 120; i++) stepDuel(s, holds); return s; };

test('both stars pull on every comet', () => {
  for (const [holds, sign] of [[[true, false], -1], [[false, true], 1], [[true, true], 0]]) {
    const s = quiet();
    s.comets = [comet({ y: 100 })];
    run(s, 0.5, holds);
    assert.equal(Math.sign(Math.round(s.comets[0].x)), sign);
  }
});

test('comet kinds pay as printed, a thorn also shocks the star', () => {
  const s = quiet();
  s.comets = [comet({ x: -DUEL.starX, kind: 'gold' }), comet({ x: DUEL.starX })];
  stepDuel(s, [false, false]);
  assert.deepEqual(s.stars.map((x) => x.score), [3, 1]);
  s.comets = [comet({ x: -DUEL.starX, kind: 'thorn' })];
  run(s, 0.1, [true, false]);
  assert.equal(s.stars[0].score, 2);
  assert.equal(s.stars[0].awake, false);
});

test('a star that never rests falls asleep until the player lets go', () => {
  const s = quiet();
  run(s, DUEL.tireSeconds + 2, [true, false]);
  assert.equal(s.stars[0].awake, false);
  run(s, 0.05, [false, false]);
  run(s, 0.05, [true, false]);
  assert.equal(s.stars[0].awake, true);
});

test('ten points win, and after the time limit the next lead does', () => {
  const s = quiet();
  s.stars[1].score = 9;
  s.comets = [comet({ x: DUEL.starX })];
  stepDuel(s, [false, false]);
  assert.equal(s.winner, 1);
  const late = quiet();
  late.time = DUEL.timeLimit;
  stepDuel(late, [false, false]);
  assert.equal(late.winner, null);
  late.comets = [comet({ x: -DUEL.starX })];
  stepDuel(late, [false, false]);
  assert.equal(late.winner, 0);
});

test('timing beats both holding on and drumming', () => {
  const wins = (a, b, n = 16) => Array.from({ length: n }, (_, i) => i % 2
    ? playDuel(DUEL_BOTS[b], DUEL_BOTS[a], i).winner === 1 : playDuel(DUEL_BOTS[a], DUEL_BOTS[b], i).winner === 0).filter(Boolean).length;
  assert.ok(wins('good', 'hold') >= 15);
  assert.ok(wins('good', 'pulser') >= 13);
  assert.ok(wins('good', 'masher') >= 13);
  assert.ok(wins('good', 'weak') >= 11);
});

test('neither side is favoured, and a match ends in reasonable time', () => {
  const games = Array.from({ length: 80 }, (_, i) => playDuel(DUEL_BOTS.masher, DUEL_BOTS.masher, i + 1));
  const left = games.filter((g) => g.winner === 0).length;
  assert.ok(left > 25 && left < 55, `left won ${left} of 80`);
  assert.ok(games.every((g) => g.winner !== null && g.time < 200));
});
