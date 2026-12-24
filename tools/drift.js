// Longest time a run can go on after the player stops touching the button.
import { createSolo, stepSolo } from '../public/js/solo.js';
let worst = [0, 0];
for (let seed = 1; seed <= 12; seed++) for (let hold = 0; hold < 45; hold += 0.7) {
  const s = createSolo(seed);
  while (!s.over) stepSolo(s, s.time < hold);
  if (s.time - hold > worst[0]) worst = [s.time - hold, hold];
}
console.log(`longest idle end: ${worst[0].toFixed(1)} s (after holding ${worst[1].toFixed(1)} s)`);
