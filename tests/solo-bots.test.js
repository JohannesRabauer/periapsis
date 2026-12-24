// Balance: simulated players of different skill.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOTS, playSolo, median } from '../tools/bots.js';

const play = (name, runs, limit = 200) => Array.from({ length: runs }, (_, i) => playSolo(BOTS[name], i + 1, { limit }));
const scores = (r) => median(r.map((x) => x.score));

test('a beginner lasts about 30 to 90 seconds', () => {
  const time = median(play('beginner', 31).map((x) => x.time));
  assert.ok(time >= 25 && time <= 90, `median ${time.toFixed(1)} s`);
});
