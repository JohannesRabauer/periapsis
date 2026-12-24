// Simple players of different skill, used by the tests and for tuning. Never published.
import { RULES, DT, moveBody, bodyDrag, moonValue, createSolo, stepSolo } from '../public/js/solo.js';
import { DUEL, createDuel, stepDuel, moveComet } from '../public/js/duel.js';
import { makeRng } from '../public/js/rng.js';

const copy = (b) => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy });

/**
 * A look-ahead player: tries a few hold/release rhythms, keeps the best one.
 * delay = reaction time, every = how often it thinks, slip = chance of a wrong press.
 */
export function planner({ delay, every, horizon, slip = 0, comets = true, moons = false, bank = false }) {
  return (seed) => {
    const rng = makeRng(seed * 7919 + 13);
    const queue = [];
    let think = 0, out = false;
    const plans = [];
    for (const first of [true, false]) for (const t1 of [0.12, 0.35, 0.7, 1.2, 2]) for (const t2 of [0.4, 0.9, 1.8]) plans.push([first, t1, t2]);

    const rate = (s, [first, t1, t2]) => {
      const step = 1 / 20;
      const k = s.star.strength, drag = bodyDrag(s);
      const b = copy(s.body);
      const ms = moons ? s.moons.map(copy) : [];
      // People aim ahead of their own reaction time.
      for (let t = 0; t < delay; t += step) { moveBody(b, out, k, step, drag); for (const m of ms) moveBody(m, out, k, step, RULES.moonDrag); }
      const dead = ms.map(() => false);
      let value = 0, near = 1e9;
      for (let t = 0; t < horizon; t += step) {
        const on = t < t1 ? first : t < t1 + t2 ? !first : Math.hypot(b.x, b.y) > 230;
        moveBody(b, on, k, step, drag);
        const r = Math.hypot(b.x, b.y);
        if (r < s.star.radius + 16 || r > RULES.arena - 8) return -1000 + t * 100;
        if (r > RULES.arena - 45) value -= 2;
        if (r < s.star.radius + 45) value -= 2;
        if (comets) for (const c of s.comets) {
          const d = Math.hypot(c.x + c.vx * t - b.x, c.y + c.vy * t - b.y);
          near = Math.min(near, d + t * 25);
        }
        for (const g of s.gates) near = Math.min(near, Math.hypot(g.x - b.x, g.y - b.y) - 20 + t * 25);
        for (const c of s.ice) if (moons && t < 1.2 && Math.hypot(c.x + c.vx * t - b.x, c.y + c.vy * t - b.y) < 45) value -= 15;
        for (let i = 0; i < ms.length; i++) {
          if (dead[i]) continue;
          moveBody(ms[i], on, k, step, RULES.moonDrag);
          const q = Math.hypot(ms[i].x, ms[i].y);
          if (q > RULES.arena) { dead[i] = true; value -= 60; }
          else if (q < s.star.radius + 6) { dead[i] = true; value += bank && moonValue(s.moons[i]) > 220 ? 60 : -45; }
        }
      }
      return value - Math.min(near, 500) * 0.25;
    };

    return (s) => {
      think -= DT;
      if (think <= 0) {
        think = every;
        let top = -Infinity, pick = plans[0];
        for (const p of plans) {
          const v = rate(s, p) + rng() * 4;
          if (v > top) { top = v; pick = p; }
        }
        const want = rng() < slip ? !pick[0] : pick[0];
        queue.push([s.time + delay, want]);
      }
      while (queue.length && queue[0][0] <= s.time) out = queue.shift()[1];
      return out;
    };
  };
}

/** Circles at one distance and ignores everything: the dull, safe strategy. */
export const parker = (radius) => () => (s) => {
  const b = s.body;
  const r = Math.hypot(b.x, b.y);
  const out = (b.x * b.vx + b.y * b.vy) / r;
  return r + out * 0.6 > radius;
};

export const BOTS = {
  hold: () => () => true,
  idle: () => () => false,
  masher: (seed) => { const rng = makeRng(seed); let t = 0, on = false; return () => { t -= DT; if (t <= 0) { t = rng.range(0.15, 0.9); on = !on; } return on; }; },
  parkNear: parker(180),
  parkFar: parker(330),
  beginner: planner({ delay: 0.3, every: 0.3, horizon: 2.8, slip: 0.06 }),
  medium: planner({ delay: 0.2, every: 0.2, horizon: 3, slip: 0.012, moons: true }),
  strong: planner({ delay: 0.12, every: 0.12, horizon: 3, moons: true, bank: true }),
  expert: planner({ delay: 0.06, every: 0.12, horizon: 3, moons: true, bank: true }),
};

export function playSolo(bot, seed, { limit = 600, planet } = {}) {
  const s = createSolo(seed, planet);
  const press = bot(seed);
  const stats = { swings: 0, merges: 0, lost: 0, bodySeconds: 0 };
  while (!s.over && s.time < limit) {
    stepSolo(s, press(s));
    stats.bodySeconds += (1 + s.moons.length) * DT;
    for (const e of s.events) {
      if (e.type === 'touch') stats.swings++;
      if (e.type === 'merge') stats.merges++;
      if (e.type === 'lost') stats.lost++;
    }
    s.events.length = 0;
  }
  return { time: s.time, score: Math.round(s.score), over: s.over, best: s.best, paid: s.paid, eaten: s.star.eaten, collected: s.collected, skies: s.skyNo, ...s.stats, ...stats, mean: stats.bodySeconds / s.time };
}

export const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

// ---- two players ----
const press = (rng, lo, hi) => { let t = 0, on = false; return () => { t -= DT; if (t <= 0) { t = rng.range(lo, hi); on = !on; } return on; }; };

/** Looks ahead for each length of press and assumes the rival stays as they are. */
export const duelPlanner = ({ every, delay, slip }) => (seed, me) => {
  const rng = makeRng(seed * 31 + me * 977);
  let think = 0, out = false;
  const queue = [];
  return (s) => {
    think -= DT;
    if (think <= 0) {
      think = every;
      const mine = s.stars[me], rival = s.stars[1 - me];
      let top = -Infinity, best = 0;
      for (const press of [0, 0.25, 0.6, 1.1, 1.8]) {
        if (press > mine.energy * DUEL.tireSeconds) continue;
        let v = -press * 0.12 + rng() * 0.05;
        for (const c of s.comets) {
          const p = { x: c.x, y: c.y, vx: c.vx, vy: c.vy };
          for (let t = 0; t < 2.6; t += 0.05) {
            const on = [t < press, rival.awake && t < 0.4];
            moveComet(p, me ? [on[1], on[0]] : on, 0.05);
            const hit = [mine, rival].findIndex((o) => Math.hypot(p.x - o.x, p.y - o.y) < o.radius + 5);
            if (hit >= 0) { v += (hit ? -1 : 1) * DUEL.points[c.kind] * (1 - t * 0.2); break; }
          }
          v -= 0.0004 * Math.hypot(p.x - mine.x, p.y - mine.y) * DUEL.points[c.kind];
        }
        if (v > top) { top = v; best = press; }
      }
      queue.push([s.time + delay, rng() < slip ? !(best > 0) : best > 0]);
    }
    while (queue.length && queue[0][0] <= s.time) out = queue.shift()[1];
    return out;
  };
};

export const DUEL_BOTS = {
  hold: () => () => true,
  idle: () => () => false,
  masher: (seed, me) => press(makeRng(seed * 5 + me), 0.2, 1),
  // Pulls whenever rested, pauses just before the star tires: strong without looking.
  pulser: () => { let on = false; return (s, me) => { const e = s.stars[me].energy; if (e > 0.95) on = true; if (e < 0.05) on = false; return on; }; },
  weak: duelPlanner({ every: 0.3, delay: 0.3, slip: 0.15 }),
  good: duelPlanner({ every: 0.12, delay: 0.12, slip: 0.02 }),
};

export function playDuel(left, right, seed) {
  const s = createDuel(seed);
  const bots = [left(seed, 0), right(seed, 1)];
  while (s.winner === null && s.time < 300) {
    stepDuel(s, [bots[0](s, 0), bots[1](s, 1)]);
    s.events.length = 0;
  }
  return { winner: s.winner, time: s.time, scores: s.stars.map((x) => x.score) };
}
