// Balance: simulated players of different skill.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOTS, playSolo, median } from '../tools/bots.js';

const play = (name, runs, limit = 200) => Array.from({ length: runs }, (_, i) => playSolo(BOTS[name], i + 1, { limit }));
const scores = (r) => median(r.map((x) => x.score));

test('an average player clearly outscores a beginner', () => {
  const [b, m] = ['beginner', 'medium'].map((n) => play(n, 15).reduce((sum, x) => sum + x.score, 0) / 15);
  assert.ok(m > b * 1.5, `medium ${m}, beginner ${b}`);
});
