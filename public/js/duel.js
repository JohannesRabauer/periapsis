// Rules for the two-player game. No DOM access. x runs from player 0 to player 1.
import { makeRng } from './rng.js';

export const DUEL = {
  halfW: 500,
  halfH: 270,
  starX: 285,
  starRadius: 40,
  cometRadius: 13,
  pull: 210, // right at the star; fades with distance
  reach: 780, // distance at which the pull is gone
  drag: 0.06,
  wall: 0.85, // speed kept when a comet bumps into the frame
  tireSeconds: 2.6, // pulling without a break
  restSeconds: 3.2, // from empty to fully rested
  wakeAt: 0.3, // an exhausted star sleeps until it is this rested
  shock: 1.3, // forced sleep after eating a thorn
  goal: 10,
  waves: [28, 58, 84], // comet showers: four at once
  timeLimit: 100, // afterwards the next lead wins
  points: { plain: 1, gold: 3, thorn: -1 },
};

export function duelPull(d) {
  return DUEL.pull * Math.max(0, 1 - d / DUEL.reach);
}

export function createDuel(seed = 1) {
  const s = {
    rng: makeRng(seed),
    time: 0,
    stars: [-1, 1].map((side) => ({
      x: side * DUEL.starX, y: 0, radius: DUEL.starRadius, score: 0,
      energy: 1, awake: false, tired: false, shock: 0,
    })),
    comets: [],
    timer: 0.2,
    side: 0,
    spawned: 0,
    nextId: 1,
    wave: 0, // showers so far
    sudden: false,
    winner: null, // 0 | 1
    events: [],
  };
  s.side = s.rng.sign();
  return s;
}

function spawn(s) {
  s.spawned++;
  s.side = -s.side; // drift alternates, so neither side is favoured
  const top = s.rng.sign();
  const roll = s.rng();
  const kind = s.spawned <= 2 ? 'plain' : roll < 0.14 ? 'gold' : roll < 0.38 ? 'thorn' : 'plain';
  s.comets.push({
    id: s.nextId++, kind, age: 0,
    x: 0, y: top * (DUEL.halfH - DUEL.cometRadius - 1),
    vx: s.side * s.rng.range(8, 34), vy: -top * s.rng.range(55, 105),
  });
}

export function moveComet(c, awake, dt) {
  for (let i = 0; i < 2; i++) {
    if (!awake[i]) continue;
    const dx = (i ? DUEL.starX : -DUEL.starX) - c.x, dy = -c.y;
    const d = Math.hypot(dx, dy) || 1;
    const a = duelPull(d) * dt;
    c.vx += (dx / d) * a;
    c.vy += (dy / d) * a;
  }
  const keep = 1 - DUEL.drag * dt;
  c.vx *= keep; c.vy *= keep;
  c.x += c.vx * dt; c.y += c.vy * dt;
  const mx = DUEL.halfW - DUEL.cometRadius, my = DUEL.halfH - DUEL.cometRadius;
  if (Math.abs(c.x) > mx) { c.x = Math.sign(c.x) * mx; c.vx *= -DUEL.wall; }
  if (Math.abs(c.y) > my) { c.y = Math.sign(c.y) * my; c.vy *= -DUEL.wall; }
}

export function stepDuel(s, holds, dt = 1 / 120) {
  if (s.winner !== null) return;
  s.time += dt;
  s.stars.forEach((star, i) => {
    star.shock = Math.max(0, star.shock - dt);
    if (star.tired && star.energy >= DUEL.wakeAt && !holds[i]) star.tired = false;
    const awake = holds[i] && !star.tired && star.shock === 0;
    if (awake !== star.awake) s.events.push({ type: awake ? 'wake' : 'doze', player: i });
    star.awake = awake;
    if (awake) {
      star.energy -= dt / DUEL.tireSeconds;
      if (star.energy <= 0) {
        star.energy = 0;
        star.tired = true;
        s.events.push({ type: 'tired', player: i, x: star.x, y: star.y });
      }
    } else star.energy = Math.min(1, star.energy + dt / DUEL.restSeconds);
  });

  const awake = s.stars.map((x) => x.awake);
  for (const c of s.comets) {
    c.age += dt;
    moveComet(c, awake, dt);
    for (let i = 0; i < 2; i++) {
      const star = s.stars[i];
      if (c.gone || Math.hypot(c.x - star.x, c.y - star.y) > star.radius + DUEL.cometRadius * 0.4) continue;
      c.gone = true;
      const value = DUEL.points[c.kind];
      star.score = Math.max(0, star.score + value);
      if (c.kind === 'thorn') star.shock = DUEL.shock;
      s.events.push({ type: 'eat', player: i, kind: c.kind, value, x: c.x, y: c.y });
    }
  }
  s.comets = s.comets.filter((c) => !c.gone);

  const most = s.time < 12 ? 2 : s.time < 40 ? 3 : 4;
  s.timer -= dt;
  if (s.timer <= 0 && s.comets.length < most) {
    spawn(s);
    s.timer = 1.6;
  }

  if (s.time >= DUEL.waves[s.wave]) {
    s.wave++;
    for (let i = 0; i < 4; i++) spawn(s);
    s.events.push({ type: 'shower' });
  }

  const [a, b] = s.stars;
  if (!s.sudden && s.time >= DUEL.timeLimit) {
    s.sudden = true;
    s.events.push({ type: 'sudden' });
  }
  const need = s.sudden ? 1 : DUEL.goal;
  if (a.score !== b.score && Math.max(a.score, b.score) >= need) {
    s.winner = a.score > b.score ? 0 : 1;
    s.events.push({ type: 'win', player: s.winner });
  }
}
