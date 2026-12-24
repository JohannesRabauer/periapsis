// npm run bots [runs] [rules as JSON] [bots]: how the bots fare, spread over several threads.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { RULES } from '../public/js/solo.js';
import { BOTS, playSolo, median } from './bots.js';

if (isMainThread) {
  const runs = Number(process.argv[2]) || 20;
  const extra = JSON.parse(process.argv[3] || '{}');
  const names = process.argv[4]?.split(',') ?? Object.keys(BOTS);
  const jobs = names.flatMap((name) => Array.from({ length: runs }, (_, i) => ({ name, seed: i + 1 }))).reverse();
  const results = Object.fromEntries(names.map((n) => [n, []]));
  const threads = Math.max(1, Math.min(4, availableParallelism() - 2));
  await Promise.all(Array.from({ length: threads }, () => new Promise((done, fail) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: extra });
    const next = () => { const job = jobs.pop(); if (job) w.postMessage(job); else w.terminate().then(done); };
    w.on('message', ({ name, result }) => { results[name].push(result); next(); });
    w.on('error', fail);
    next();
  })));
  for (const [name, r] of Object.entries(results)) {
    const m = (k) => median(r.map((x) => x[k]));
    const avg = (k) => (r.reduce((a, x) => a + x[k], 0) / runs).toFixed(1);
    const times = r.map((x) => x.time).sort((a, b) => a - b);
    const at = (q) => times[Math.floor((runs - 1) * q)].toFixed(0);
    console.log([name.padEnd(9), `time ${at(0.2)}/${at(0.5)}/${at(0.8)} max ${at(1)}`, `score ${m('score')} paid ${avg('paid')}`,
      `skies ${avg('skies')} max ${Math.max(...r.map((x) => x.skies))} nova ${avg('nova')}`, `bodies ${avg('mean')} best ${m('best')}`, `got ${avg('collected')} eaten ${avg('eaten')} lost ${avg('lost')} touch ${avg('swings')} merge ${avg('merges')} pass ${avg('passes')} ice ${avg('ice')} chain ${avg('chain')}`,
      `edge ${r.filter((x) => x.over === 'edge').length}/${runs}`].join('  '));
  }
} else {
  const { planet, ...rules } = workerData;
  Object.assign(RULES, rules);
  parentPort.on('message', ({ name, seed }) => parentPort.postMessage({ name, result: playSolo(BOTS[name], seed, { limit: 500, planet }) }));
}
