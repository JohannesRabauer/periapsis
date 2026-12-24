// Balance: simulated players of different skill.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOTS, playSolo, median } from '../tools/bots.js';

const play = (name, runs, limit = 200) => Array.from({ length: runs }, (_, i) => playSolo(BOTS[name], i + 1, { limit }));
const scores = (r) => median(r.map((x) => x.score));

test('a strong player clearly outscores a beginner', () => {
  const [b, s] = ['beginner', 'strong'].map((n) => scores(play(n, 15)));
  assert.ok(s > b * 2.5, `strong ${s}, beginner ${b}`);
});
