// Balance: no safe, dull strategy, and no endless run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOTS, playSolo, median } from '../tools/bots.js';

const play = (name, runs, limit = 200) => Array.from({ length: runs }, (_, i) => playSolo(BOTS[name], i + 1, { limit }));
const scores = (r) => median(r.map((x) => x.score));

test('dull strategies end by themselves and score little', () => {
  const medium = scores(play('medium', 21));
  for (const name of ['hold', 'idle', 'parkNear', 'parkFar']) {
    const r = play(name, 21, 400);
    assert.ok(r.every((x) => x.over), `${name} never ended`);
    assert.ok(scores(r) < medium / 3, `${name} scored ${scores(r)}, medium ${medium}`);
  }
});

test('even a perfect player is caught in the end', () => {
  for (const seed of [1, 2]) assert.ok(playSolo(BOTS.expert, seed, { limit: 900 }).over);
});
