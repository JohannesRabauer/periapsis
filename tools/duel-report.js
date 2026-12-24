// Every duel bot against every other: share of games the first one wins, and the usual length.
import { DUEL_BOTS, playDuel, median } from './bots.js';
const runs = Number(process.argv[2]) || 20;
const names = Object.keys(DUEL_BOTS);
for (const a of names) for (const b of names) {
  if (names.indexOf(b) > names.indexOf(a)) continue;
  const r = Array.from({ length: runs }, (_, i) => i % 2 ? playDuel(DUEL_BOTS[b], DUEL_BOTS[a], i) : playDuel(DUEL_BOTS[a], DUEL_BOTS[b], i));
  const wins = r.filter((x, i) => x.winner === (i % 2 ? 1 : 0)).length;
  const sum = r.reduce((t, x, i) => [t[0] + x.scores[i % 2 ? 1 : 0], t[1] + x.scores[i % 2 ? 0 : 1]], [0, 0]);
  console.log(`${a} vs ${b}`.padEnd(18), `wins ${wins}/${runs}`, `points ${sum.map((x) => (x / runs).toFixed(1)).join(':')}`, `time ${median(r.map((x) => x.time)).toFixed(0)}`, `none ${r.filter((x) => x.winner === null).length}`);
}
