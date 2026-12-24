// Rules for the one-player game. No DOM access: state in, state out.
import { makeRng } from './rng.js';

export const DT = 1 / 120;

export const RULES = {
  arena: 500,
  starRadius: 50,
  mealsMax: 90, // eaten moons add at most this much radius
  bodyRadius: 17,
  moonRadius: 14,
  cometRadius: 18,
  catchBonus: 9, // extra reach when collecting, so near hits count
  pull: 78,
  dozePull: 0.07, // a dozing star still tugs a little: without momentum you sink
  pullPerMoon: 0.06, // each swallowed moon adds this share of the base pull
  growPerMoon: 3,
  pullPerSecond: 0.009, // the star also gets stronger with age ...
  growPerSecond: 0.12, // ... and bigger
  lateRamp: 170, // after about this many seconds the pace climbs steeply ...
  lateGrowth: 45, // ... and the star swells until it fills the sky
  drag: 0.04, // everything slowly loses momentum; comets give it back to you
  startRadius: 260,
  boostReach: 390,
  comets: 2,
  cometLife: 15,
  moonRate: 0.55, // moon value = moonRate * age^2 ...
  moonValueMax: 600, // ... up to this
  maxMoons: 9,
  grace: 1.1, // seconds in which a new moon touches nobody
};

/** Pull towards the star: gentle, capped, and only a little weaker far out. */
export function pullAt(r, strength) {
  return strength * (1.2 - 0.4 * Math.min(1, r / RULES.arena));
}

/** Speed that would keep a circle at distance r while the star is awake. */
export function circleSpeed(r, strength) {
  return Math.sqrt(pullAt(r, strength) * r);
}

/** Moves one body by dt. Shared by the game, the predicted path and the bots. */
export function moveBody(b, awake, strength, dt) {
  const r = Math.hypot(b.x, b.y) || 1;
  const a = pullAt(r, strength) * (awake ? 1 : RULES.dozePull) * dt;
  const keep = 1 - RULES.drag * dt;
  b.vx = (b.vx - (b.x / r) * a) * keep;
  b.vy = (b.vy - (b.y / r) * a) * keep;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
}

/**
 * Sideways speed handed out at distance r: a fresh orbit's momentum, but never so
 * much that the body must overshoot the arena while the star is awake.
 */
export function boostSpeed(r, strength) {
  const top = RULES.boostReach;
  const wanted = fullSpin(strength) / r;
  if (r >= top) return wanted;
  const height = (q) => strength * (1.2 * q - (0.2 * q * q) / RULES.arena);
  return Math.min(wanted, Math.sqrt((2 * (height(top) - height(r))) / (1 - (r * r) / (top * top))));
}

/** Spin (angular momentum) a fresh orbit has at the current strength. */
export function fullSpin(strength) {
  return RULES.startRadius * circleSpeed(RULES.startRadius, strength);
}

export function spinOf(b) {
  return b.x * b.vy - b.y * b.vx;
}

/** 0..1: how much momentum the main body has left. */
export function momentum(s) {
  return Math.min(1, Math.abs(spinOf(s.body)) / fullSpin(s.star.strength));
}

export function createSolo(seed = 1) {
  const rng = makeRng(seed);
  const s = {
    rng,
    time: 0,
    score: 0,
    awake: false,
    over: null, // 'star' | 'edge'
    star: { radius: RULES.starRadius, strength: RULES.pull, eaten: 0 },
    body: { x: 0, y: RULES.startRadius, vx: 0, vy: 0, r: RULES.bodyRadius },
    moons: [],
    comets: [],
    cometTimer: 0,
    meanRadius: RULES.startRadius,
    nextId: 1,
    best: 1, // most bodies in flight at once
    paid: 0,
    collected: 0,
    events: [],
  };
  s.body.vx = circleSpeed(RULES.startRadius, RULES.pull);
  // The first comet waits on the way of a player who simply finds the rhythm.
  s.comets.push({ id: s.nextId++, x: -255, y: -40, vx: 0, vy: 0, age: 0, life: 40 });
  s.cometTimer = 5;
  return s;
}

export function bodiesInFlight(s) {
  return 1 + s.moons.length;
}

export function pointsPerSecond(s) {
  const n = bodiesInFlight(s);
  return n * n;
}

export function moonValue(m) {
  return Math.min(RULES.moonValueMax, m.saved + RULES.moonRate * m.age * m.age);
}

function spawnComet(s) {
  // Comets avoid the ring the player has been circling in: parking never pays.
  const near = s.star.radius + 75;
  const inner = s.meanRadius > 265 && near < 300;
  let best = null;
  for (let i = 0; i < 12; i++) {
    const r = inner ? s.rng.range(near, Math.max(215, near + 35)) : s.rng.range(Math.min(410, Math.max(315, near)), 425);
    const a = s.rng.range(0, Math.PI * 2);
    const c = { x: Math.cos(a) * r, y: Math.sin(a) * r };
    let gap = Math.hypot(c.x - s.body.x, c.y - s.body.y);
    for (const o of s.comets) gap = Math.min(gap, Math.hypot(c.x - o.x, c.y - o.y));
    if (!best || gap > best.gap) best = { ...c, gap, a };
    if (gap > 220) break;
  }
  const v = s.rng.range(5, 12) * s.rng.sign();
  s.comets.push({
    id: s.nextId++, x: best.x, y: best.y,
    vx: -Math.sin(best.a) * v, vy: Math.cos(best.a) * v,
    age: 0, life: RULES.cometLife,
  });
}

/** Sends a moon off with full momentum: outwards when you go in, so one button cannot please both. */
function launch(s, m) {
  const { body, star } = s;
  const dir = spinOf(body) >= 0 ? 1 : -1;
  const r = Math.hypot(m.x, m.y);
  const ux = m.x / r, uy = m.y / r;
  const radial = -Math.sign(body.x * body.vx + body.y * body.vy || 1) * s.rng.range(35, 65);
  const across = dir * boostSpeed(r, star.strength) * s.rng.range(0.88, 1);
  m.vx = ux * radial - uy * across;
  m.vy = uy * radial + ux * across;
  m.grace = RULES.grace;
}

function collect(s, c) {
  const { body, star } = s;
  s.collected++;
  const dir = spinOf(body) >= 0 ? 1 : -1;

  // The comet gives the main body its momentum back.
  const r = Math.hypot(body.x, body.y);
  const lack = boostSpeed(r, star.strength) - Math.abs(spinOf(body)) / r;
  if (lack > 0) {
    body.vx += (-body.y / r) * dir * lack;
    body.vy += (body.x / r) * dir * lack;
  }

  if (s.moons.length < RULES.maxMoons) {
    const m = { id: s.nextId++, x: c.x, y: c.y, vx: 0, vy: 0, r: RULES.moonRadius, age: 0, saved: 0, grace: 0, merged: 1 };
    launch(s, m);
    s.moons.push(m);
  }
  s.best = Math.max(s.best, bodiesInFlight(s));
  s.events.push({ type: 'collect', x: c.x, y: c.y, bodies: bodiesInFlight(s) });
}

/** One fixed step. `hold` is the only input there is. */
export function stepSolo(s, hold, dt = DT) {
  if (s.over) return;
  s.time += dt;
  if (hold !== s.awake) {
    s.awake = hold;
    s.events.push({ type: hold ? 'wake' : 'doze' });
  }
  const { star, body } = s;
  const late = (s.time / RULES.lateRamp) ** 3;
  star.strength = RULES.pull * (1 + star.eaten * RULES.pullPerMoon + s.time * RULES.pullPerSecond + late);
  const target = RULES.starRadius + Math.min(RULES.mealsMax, star.eaten * RULES.growPerMoon)
    + s.time * RULES.growPerSecond + late * RULES.lateGrowth;
  star.radius += (target - star.radius) * Math.min(1, 3 * dt);

  s.score += pointsPerSecond(s) * dt;

  moveBody(body, hold, star.strength, dt);
  for (const m of s.moons) {
    moveBody(m, hold, star.strength, dt);
    m.age += dt;
    m.grace = Math.max(0, m.grace - dt);
  }

  // Comets
  for (const c of s.comets) {
    c.x += c.vx * dt; c.y += c.vy * dt; c.age += dt;
    if (Math.hypot(c.x - body.x, c.y - body.y) < RULES.cometRadius + body.r + RULES.catchBonus) {
      c.gone = true;
      collect(s, c);
    } else if (c.age > c.life) {
      c.gone = true;
      s.events.push({ type: 'fade', x: c.x, y: c.y });
    }
  }
  s.comets = s.comets.filter((c) => !c.gone);
  s.cometTimer -= dt;
  if (s.comets.length === 0) s.cometTimer = Math.min(s.cometTimer, 0.8);
  if (s.cometTimer <= 0 && s.comets.length < RULES.comets) {
    spawnComet(s);
    s.cometTimer = 4;
  }

  // You touch a moon: it gets fresh momentum. Moons touch: they merge.
  for (let i = 0; i < s.moons.length; i++) {
    const m = s.moons[i];
    if (m.gone || m.grace > 0) continue;
    if (Math.hypot(m.x - body.x, m.y - body.y) < m.r + body.r) {
      launch(s, m);
      s.events.push({ type: 'swing', x: m.x, y: m.y });
    }
    for (let j = i + 1; j < s.moons.length; j++) {
      const o = s.moons[j];
      if (o.gone || o.grace > 0 || Math.hypot(m.x - o.x, m.y - o.y) >= m.r + o.r) continue;
      const wm = m.merged, wo = o.merged, w = wm + wo;
      m.saved = moonValue(m) + moonValue(o);
      m.age = 0;
      m.x = (m.x * wm + o.x * wo) / w; m.y = (m.y * wm + o.y * wo) / w;
      m.vx = (m.vx * wm + o.vx * wo) / w; m.vy = (m.vy * wm + o.vy * wo) / w;
      m.merged = w;
      m.r = RULES.moonRadius * Math.min(1.8, Math.sqrt(w));
      o.gone = true;
      s.events.push({ type: 'merge', x: m.x, y: m.y });
    }
  }

  // Moons that end: into the star pays, over the edge does not
  for (const m of s.moons) {
    if (m.gone) continue;
    const r = Math.hypot(m.x, m.y);
    if (r < star.radius + m.r * 0.5) {
      m.gone = true;
      const value = Math.round(moonValue(m));
      s.score += value;
      s.paid += value;
      star.eaten++;
      s.events.push({ type: 'payout', x: m.x, y: m.y, value });
    } else if (r > RULES.arena) {
      m.gone = true;
      s.events.push({ type: 'lost', x: m.x, y: m.y, value: Math.round(moonValue(m)) });
    }
  }
  s.moons = s.moons.filter((m) => !m.gone);

  const r = Math.hypot(body.x, body.y);
  s.meanRadius += (r - s.meanRadius) * dt * 0.25;
  if (r < star.radius + body.r * 0.5) s.over = 'star';
  else if (r > RULES.arena) s.over = 'edge';
  if (s.over) s.events.push({ type: 'over', reason: s.over, x: body.x, y: body.y });
}

/** Path of the main body if the button stays as given. */
export function predict(s, awake, seconds, step = 1 / 30) {
  const b = { x: s.body.x, y: s.body.y, vx: s.body.vx, vy: s.body.vy };
  const points = [];
  for (let t = 0; t < seconds; t += step) {
    moveBody(b, awake, s.star.strength, step);
    points.push({ x: b.x, y: b.y });
    const r = Math.hypot(b.x, b.y);
    if (r < s.star.radius + 4 || r > RULES.arena) break;
  }
  return points;
}

/** Seconds of path shown: long for newcomers, short once the score is high. */
export function previewSeconds(score) {
  return Math.max(0.55, 2.4 / (1 + score / 700));
}
