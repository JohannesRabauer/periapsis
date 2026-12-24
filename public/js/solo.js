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
  catchBonus: 13, // extra reach when collecting, so near hits count
  pull: 78,
  dozePull: 0.07, // a dozing star still tugs a little ...
  sinkBelow: 0.5, // ... and tugs hard at a body with less momentum than this
  sinkPull: 0.9,
  sinkDrag: 5, // ... and it slows down quickly: the end is a plunge, not a long drift
  comeback: 0.6, // share of the missing momentum a comet gives back
  rimFrom: 380, // an awake star pulls harder near the rim: a late press can still save you
  rimPull: 0.4,
  pullPerMoon: 0.05, // each swallowed moon adds this share of the base pull
  growPerMoon: 3,
  pullPerSecond: 0.016, // the star also gets stronger with age ...
  growPerSecond: 0.12, // ... and bigger
  lateRamp: 170, // after about this many seconds the pace climbs steeply ...
  lateGrowth: 45, // ... and the star swells until it fills the sky
  drag: 0.05, // everything slowly loses momentum; comets give it back to you
  moonDrag: 0.075, // moons ripen: they lose momentum faster and sink towards the star
  startRadius: 260,
  boostReach: 380,
  comets: 2,
  cometLife: 12,
  moonRate: 0.55, // moon value = moonRate * size * age^2 ...
  moonValueMax: 600, // ... up to this for a single moon
  maxMoons: 9,
  grace: 1.1, // seconds in which a new moon touches nobody
  chainTime: 4, // moons eaten within this time of each other multiply
  chainMax: 5,
  passGap: 48, // closer to the star's face than this is a close pass
  passPoints: 20, // per body in flight
  iceCools: 5, // ice in the star undoes this many meals
  icePoints: 100,
  iceChill: 0.35, // touching ice costs this share of your momentum
  softDrag: 0.55, // the first sky starts with this share of the drag ...
  softFrom: 15, // ... from here on it climbs ...
  softTo: 45, // ... to the full drag here
  gateAt: 44, // seconds in a sky until two gates open
  gateLife: 17,
  gateAgain: 9, // missed both? They return after this pause
  gateRadius: 30,
  gatePoints: 100, // times the number of the sky you enter
  skyPull: 0.2, // every further sky pulls this much harder, starts ...
  skyGrow: 12, // ... with a bigger star ...
  skyHaste: 0.45, // ... and ages faster
};

/** Planets change how the game plays, not just how it looks. */
export const PLANETS = {
  wanderer: {},
  magnet: { catchBonus: 32, drag: 1.2 },
  racer: { pull: 1.35, points: 1.4 },
  gourmet: { points: 0.5, meals: 2 },
  duo: { moons: 2, fed: 6 },
  contrary: { contrary: true, touch: 15 },
  pilgrim: { gate: 0.55, haste: 1.5 },
  daredevil: { lives: 0, points: 1.5, meals: 1.5 },
};

/**
 * Skies behind the gates. Each asks for a different way of flying.
 * visits: what arrives, every: seconds between visits, comets: plain comets at once.
 */
export const SKIES = {
  calm: {},
  rain: { visits: ['shower'], every: 8, comets: 1 },
  giants: { kind: 'giant', visits: ['ice', 'giant'], every: 14 },
  ice: { visits: ['ice'], every: 6.5, icePoints: 3, swell: 2.2 },
  bounce: { bounce: 0.8, visits: ['twin', 'ice', 'twin'], every: 12 },
  feast: { meals: 2, swell: 2, visits: ['twin'], every: 10 },
};
export const GATE_SKIES = Object.keys(SKIES).slice(1);

/** What visits the sky, and when. Afterwards the round of visitors repeats faster. */
const VISITS = [[13, 'twin'], [27, 'ice'], [42, 'shower'], [58, 'giant'], [74, 'ice'], [88, 'shower'], [102, 'twin'], [116, 'ice'], [130, 'giant']];
const LATER = ['shower', 'ice', 'twin', 'giant'];

/** Pull of an awake star: gentle, capped, firmer at the rim. */
export function pullAt(r, strength) {
  const far = Math.min(1, Math.max(0, (r - RULES.rimFrom) / (RULES.arena - RULES.rimFrom)));
  return strength * (1.2 - 0.4 * Math.min(1, r / RULES.arena) + RULES.rimPull * far);
}

/** Speed that would keep a circle at distance r while the star is awake. */
export function circleSpeed(r, strength) {
  return Math.sqrt(pullAt(r, strength) * r);
}

/** Spin (angular momentum) a fresh orbit has at the current strength. */
export function fullSpin(strength) {
  return RULES.startRadius * circleSpeed(RULES.startRadius, strength);
}

export function spinOf(b) {
  return b.x * b.vy - b.y * b.vx;
}

/** Moves one body by dt. Shared by the game, the predicted path and the bots. */
export function moveBody(b, awake, strength, dt, drag = RULES.drag) {
  const r = Math.hypot(b.x, b.y) || 1;
  const weak = Math.max(0, 1 - Math.abs(spinOf(b)) / fullSpin(strength) / RULES.sinkBelow);
  const a = pullAt(r, strength) * (awake ? 1 : RULES.dozePull + RULES.sinkPull * weak) * dt;
  const keep = 1 - drag * (1 + RULES.sinkDrag * weak) * dt;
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

/** 0..1: how much momentum the main body has left. */
export function momentum(s) {
  return Math.min(1, Math.abs(spinOf(s.body)) / fullSpin(s.star.strength));
}

/** The opening forgives: momentum lasts longer until the button has been understood. */
export function bodyDrag(s) {
  const f = s.skyNo > 1 ? 1 : Math.min(1, Math.max(0, (s.time - RULES.softFrom) / (RULES.softTo - RULES.softFrom)));
  return RULES.drag * (s.traits.drag ?? 1) * (RULES.softDrag + (1 - RULES.softDrag) * f);
}

const mealFactor = (s) => (s.traits.meals ?? 1) * (SKIES[s.sky].meals ?? 1);

export function createSolo(seed = 1, planet = 'wanderer', sky = 'calm') {
  const traits = PLANETS[planet];
  const strength = RULES.pull * (traits.pull ?? 1);
  const s = {
    rng: makeRng(seed),
    planet,
    traits,
    sky,
    skyNo: 1,
    skyAge: 0,
    gates: [], // two at a time, one further in, one further out
    gateAt: RULES.gateAt * (traits.gate ?? 1),
    lastSkies: [sky],
    lives: traits.lives ?? 1, // one second chance per run
    time: 0,
    score: 0,
    awake: false,
    over: null, // 'star' | 'edge'
    star: { radius: RULES.starRadius, strength, eaten: 0, cooled: -(traits.fed ?? 0) },
    body: { x: 0, y: RULES.startRadius, vx: circleSpeed(RULES.startRadius, strength), vy: 0, r: RULES.bodyRadius },
    moons: [],
    comets: [],
    ice: [],
    placed: 0,
    cometTimer: 1.5,
    visit: 0,
    visitAt: sky === 'calm' ? VISITS[0][0] : SKIES[sky].every,
    shower: 0,
    showerTimer: 0,
    meanRadius: RULES.startRadius,
    chain: 0,
    chainUntil: 0,
    passFrom: 0, // farthest distance since the last close pass
    passMin: Infinity,
    nextId: 1,
    best: 1, // most bodies in flight at once
    paid: 0,
    collected: 0,
    stats: { topValue: 0, chain: 0, passes: 0, ice: 0, touches: 0, merges: 0, nova: 0, rescues: 0 },
    events: [],
  };
  // The first comet lies on the way of a player who simply holds.
  addComet(s, 215, 150, 0, 0, 'plain', 60);
  s.placed = 1;
  for (let i = 0; i < (traits.moons ?? 0); i++) {
    addMoon(s, i ? 230 : -230, i ? -120 : -40);
  }
  return s;
}

export function bodiesInFlight(s) {
  return 1 + s.moons.length;
}

export function pointsPerSecond(s) {
  const n = bodiesInFlight(s);
  return n * n * (s.traits.points ?? 1);
}

/** What the star pays for this moon right now, before chains. */
export function moonValue(m) {
  return Math.min(RULES.moonValueMax * m.size, m.saved + RULES.moonRate * m.size * m.age * m.age);
}

/** Everything still flying: what a run that ends now leaves behind. */
export function unpaid(s) {
  return Math.round(s.moons.reduce((sum, m) => sum + moonValue(m), 0) * mealFactor(s));
}

function addComet(s, x, y, vx, vy, kind = 'plain', life = RULES.cometLife) {
  s.comets.push({ id: s.nextId++, kind, x, y, vx, vy, age: 0, life });
}

function placeComet(s, kind = 'plain') {
  const { rng, body, star } = s;
  let best = null;
  if (s.placed < 3 && kind === 'plain') {
    // Opening: ahead of the player, first a little outside, then a little inside.
    const dir = spinOf(body) >= 0 ? 1 : -1;
    const a = Math.atan2(body.y, body.x) + dir * rng.range(1.5, 1.9);
    best = { a, r: s.placed === 1 ? 325 : 205 };
  } else {
    // Later comets avoid the ring the player has been circling in: parking never pays.
    const near = star.radius + 75;
    const inner = s.meanRadius > 265 && near < 300;
    for (let i = 0; i < 12; i++) {
      const r = inner ? rng.range(near, Math.max(215, near + 35)) : rng.range(Math.min(400, Math.max(315, near)), 415);
      const a = rng.range(0, Math.PI * 2);
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      let gap = Math.hypot(x - body.x, y - body.y);
      for (const o of s.comets) gap = Math.min(gap, Math.hypot(x - o.x, y - o.y));
      if (!best || gap > best.gap) best = { r, a, gap };
      if (gap > 220) break;
    }
  }
  if (kind === 'plain') s.placed++;
  const v = rng.range(5, 12) * rng.sign();
  addComet(s, Math.cos(best.a) * best.r, Math.sin(best.a) * best.r, -Math.sin(best.a) * v, Math.cos(best.a) * v, kind);
}

/** Sends a moon off with full momentum: outwards when you go in, so one button cannot please both. */
function launch(s, m, flip = 1) {
  const { body, star, rng } = s;
  const dir = (spinOf(body) >= 0 ? 1 : -1) * (s.traits.contrary ? -1 : 1);
  const r = Math.hypot(m.x, m.y) || 1;
  const ux = m.x / r, uy = m.y / r;
  const radial = -Math.sign(body.x * body.vx + body.y * body.vy || 1) * flip * rng.range(30, 55);
  const across = dir * boostSpeed(r, star.strength) * rng.range(0.86, 0.98);
  m.vx = ux * radial - uy * across;
  m.vy = uy * radial + ux * across;
  m.grace = RULES.grace;
}

function addMoon(s, x, y, { size = 1, flip = 1 } = {}) {
  if (s.moons.length >= RULES.maxMoons) return;
  const m = { id: s.nextId++, x, y, vx: 0, vy: 0, r: moonRadius(size), age: 0, saved: 0, grace: 0, size, merged: size };
  launch(s, m, flip);
  s.moons.push(m);
}

const moonRadius = (size) => RULES.moonRadius * Math.min(1.9, Math.sqrt(size));

function boostBody(s) {
  const { body, star } = s;
  const dir = spinOf(body) >= 0 ? 1 : -1;
  const r = Math.hypot(body.x, body.y);
  const lack = (boostSpeed(r, star.strength) - Math.abs(spinOf(body)) / r) * RULES.comeback;
  if (lack > 0) {
    body.vx += (-body.y / r) * dir * lack;
    body.vy += (body.x / r) * dir * lack;
  }
}

function collect(s, c) {
  s.collected++;
  boostBody(s);
  addMoon(s, c.x, c.y, { size: c.kind === 'giant' ? 3 : 1 });
  if (c.kind === 'twin') addMoon(s, c.x, c.y, { flip: -1 });
  s.best = Math.max(s.best, bodiesInFlight(s));
  s.events.push({ type: 'collect', kind: c.kind, x: c.x, y: c.y, bodies: bodiesInFlight(s) });
}

/** The two gates lie one behind the other: go in or stay out, that is the choice. */
function openGates(s) {
  const { rng, body, star } = s;
  const pool = GATE_SKIES.filter((k) => !s.lastSkies.includes(k));
  const first = pool.splice(Math.floor(rng() * pool.length), 1)[0];
  const second = pool[Math.floor(rng() * pool.length)];
  const a = Math.atan2(body.y, body.x) + (spinOf(body) >= 0 ? 1 : -1) * rng.range(2.4, 3.4);
  const inner = Math.min(270, Math.max(200, star.radius + 85));
  for (const [sky, r, turn] of [[first, inner, 0], [second, Math.min(405, inner + 170), rng.range(-0.25, 0.25)]]) {
    s.gates.push({ id: s.nextId++, sky, x: Math.cos(a + turn) * r, y: Math.sin(a + turn) * r, age: 0, life: RULES.gateLife });
  }
  s.events.push({ type: 'gates' });
}

/** Through a gate: the old star eats every moon as one chain, then a fresh one takes over. */
function enterGate(s, g) {
  const { star, body, stats } = s;
  const moons = [...s.moons].sort((a, b) => moonValue(a) - moonValue(b));
  let value = RULES.gatePoints * (s.skyNo + 1);
  moons.forEach((m, i) => { value += Math.round(moonValue(m) * Math.min(RULES.chainMax, i + 1) * mealFactor(s)); });
  s.score += value;
  s.paid += value;
  star.eaten += moons.length;
  star.cooled = star.eaten;
  stats.nova = Math.max(stats.nova, moons.length);
  s.events.push({ type: 'nova', from: s.sky, sky: g.sky, x: g.x, y: g.y, value, moons: moons.map((m) => ({ x: m.x, y: m.y })) });
  s.sky = g.sky;
  s.lastSkies = [...s.lastSkies, g.sky].slice(-2);
  s.skyNo++;
  s.skyAge = 0;
  s.gateAt = RULES.gateAt * (s.traits.gate ?? 1);
  s.visit = 0;
  s.visitAt = SKIES[g.sky].every * 0.6;
  s.moons = []; s.comets = []; s.ice = []; s.gates = [];
  s.shower = 0; s.chain = 0; s.passMin = Infinity; s.passFrom = 0;
  s.cometTimer = 0.4;
  const at = starAt(s);
  star.radius = at.radius;
  star.strength = at.strength;
  // Everyone starts a new sky with full momentum on a calm circle.
  const r = Math.hypot(body.x, body.y), dir = spinOf(body) >= 0 ? 1 : -1, v = boostSpeed(r, star.strength);
  body.vx = (-body.y / r) * dir * v;
  body.vy = (body.x / r) * dir * v;
}

/** Strength and size of the star right now, from its age, its meals and the number of the sky. */
function starAt(s) {
  const meals = Math.max(0, s.star.eaten - s.star.cooled), further = s.skyNo - 1;
  const age = s.skyAge * (1 + further * RULES.skyHaste) * (s.traits.haste ?? 1), late = (age / RULES.lateRamp) ** 3;
  return {
    strength: RULES.pull * (s.traits.pull ?? 1) * (1 + further * RULES.skyPull + meals * RULES.pullPerMoon + age * RULES.pullPerSecond + late),
    radius: RULES.starRadius + further * RULES.skyGrow + Math.min(RULES.mealsMax, meals * RULES.growPerMoon)
      + age * RULES.growPerSecond * (SKIES[s.sky].swell ?? 1) + late * RULES.lateGrowth,
  };
}

/** Sends a body back from the rim. */
function bounce(b, keep) {
  const r = Math.hypot(b.x, b.y), ux = b.x / r, uy = b.y / r, out = b.vx * ux + b.vy * uy;
  if (out > 0) { b.vx -= ux * out * (1 + keep); b.vy -= uy * out * (1 + keep); }
  b.x = ux * (RULES.arena - 1); b.y = uy * (RULES.arena - 1);
}

/** The second chance: star or rim throw you back once, with fresh momentum. */
function rescue(s, reason) {
  const { body, star } = s;
  const r = Math.hypot(body.x, body.y) || 1, ux = body.x / r, uy = body.y / r, dir = spinOf(body) >= 0 ? 1 : -1;
  const at = reason === 'star' ? star.radius + body.r + 2 : RULES.arena - 2;
  const across = boostSpeed(at, star.strength), away = reason === 'star' ? 120 : -70;
  body.x = ux * at; body.y = uy * at;
  body.vx = ux * away - uy * dir * across;
  body.vy = uy * away + ux * dir * across;
  s.lives--;
  s.stats.rescues++;
  s.passMin = Infinity; s.passFrom = 0;
  s.events.push({ type: 'rescue', reason, x: body.x, y: body.y });
}

function visitors(s, dt) {
  const own = SKIES[s.sky];
  if (s.skyAge >= s.visitAt) {
    const kind = own.visits ? own.visits[s.visit % own.visits.length] : VISITS[s.visit]?.[1] ?? LATER[(s.visit - VISITS.length) % LATER.length];
    s.visit++;
    s.visitAt = own.visits ? s.skyAge + own.every : VISITS[s.visit]?.[0] ?? s.skyAge + 11;
    s.events.push({ type: 'visit', kind });
    if (kind === 'shower') { s.shower = 6; s.showerTimer = 0; }
    else if (kind === 'ice') {
      const a = Math.atan2(s.body.y, s.body.x) + Math.PI + s.rng.range(-0.5, 0.5);
      const r = Math.min(400, Math.max(350, s.star.radius + 90));
      const v = boostSpeed(r, s.star.strength) * 0.62 * (spinOf(s.body) >= 0 ? 1 : -1);
      s.ice.push({ id: s.nextId++, x: Math.cos(a) * r, y: Math.sin(a) * r, vx: -Math.sin(a) * v, vy: Math.cos(a) * v, r: 20, age: 0 });
    } else placeComet(s, kind);
  }
  // A shower crosses the sky quickly: grab what you can.
  s.showerTimer -= dt;
  if (s.shower > 0 && s.showerTimer <= 0) {
    s.shower--;
    s.showerTimer = 0.55;
    const a = s.rng.range(0, Math.PI * 2), q = a + Math.PI + s.rng.range(-0.55, 0.55);
    addComet(s, Math.cos(a) * 470, Math.sin(a) * 470, Math.cos(q) * 85, Math.sin(q) * 85, 'plain', 9);
  }
}

/** One fixed step. `hold` is the only input there is. */
export function stepSolo(s, hold, dt = DT) {
  if (s.over) return;
  s.time += dt;
  s.skyAge += dt;
  if (hold !== s.awake) {
    s.awake = hold;
    s.events.push({ type: hold ? 'wake' : 'doze' });
  }
  const { star, body, traits, stats } = s;
  const sky = SKIES[s.sky], due = starAt(s);
  star.strength = due.strength;
  star.radius += (due.radius - star.radius) * Math.min(1, 3 * dt);

  s.score += pointsPerSecond(s) * dt;

  moveBody(body, hold, star.strength, dt, bodyDrag(s));
  for (const m of s.moons) {
    moveBody(m, hold, star.strength, dt, RULES.moonDrag);
    m.age += dt;
    m.grace = Math.max(0, m.grace - dt);
  }

  // Comets
  for (const c of s.comets) {
    c.x += c.vx * dt; c.y += c.vy * dt; c.age += dt;
    if (Math.hypot(c.x - body.x, c.y - body.y) < RULES.cometRadius + body.r + (traits.catchBonus ?? RULES.catchBonus)) {
      c.gone = true;
      collect(s, c);
    } else if (c.age > c.life || Math.hypot(c.x, c.y) > RULES.arena) {
      c.gone = true;
      s.events.push({ type: 'fade', x: c.x, y: c.y });
    } else if (Math.hypot(c.x, c.y) < star.radius) c.gone = true;
  }
  s.comets = s.comets.filter((c) => !c.gone);
  s.cometTimer -= dt;
  const own = sky.kind ?? 'plain', plain = s.comets.filter((c) => c.kind === own).length;
  if (plain === 0) s.cometTimer = Math.min(s.cometTimer, 0.8);
  if (s.cometTimer <= 0 && plain < (sky.comets ?? RULES.comets)) {
    placeComet(s, own);
    s.cometTimer = 4;
  }
  visitors(s, dt);

  // Gates
  if (!s.gates.length && s.skyAge >= s.gateAt) openGates(s);
  for (const g of s.gates) {
    g.age += dt;
    if (Math.hypot(g.x - body.x, g.y - body.y) < RULES.gateRadius + body.r) { enterGate(s, g); return; }
  }
  if (s.gates.length && s.gates[0].age > RULES.gateLife) { s.gates = []; s.gateAt = s.skyAge + RULES.gateAgain; }

  // Ice obeys the button too. Steer it into the star, and stay clear of it yourself.
  for (const c of s.ice) {
    c.age += dt;
    moveBody(c, hold, star.strength, dt, RULES.moonDrag);
    const r = Math.hypot(c.x, c.y);
    if (Math.hypot(c.x - body.x, c.y - body.y) < c.r + body.r) {
      c.gone = true;
      body.vx *= 1 - RULES.iceChill; body.vy *= 1 - RULES.iceChill;
      s.events.push({ type: 'chill', x: c.x, y: c.y });
    } else if (r < star.radius + c.r * 0.5) {
      c.gone = true;
      star.cooled = Math.min(star.eaten + RULES.iceCools, star.cooled + RULES.iceCools);
      const value = RULES.icePoints * (sky.icePoints ?? 1);
      s.score += value;
      stats.ice++;
      s.events.push({ type: 'ice', x: c.x, y: c.y, value });
    } else if (r > RULES.arena) c.gone = true;
  }
  s.ice = s.ice.filter((c) => !c.gone);

  // You touch a moon: it gets fresh momentum. Moons touch: they merge.
  for (let i = 0; i < s.moons.length; i++) {
    const m = s.moons[i];
    if (m.gone || m.grace > 0) continue;
    if (Math.hypot(m.x - body.x, m.y - body.y) < m.r + body.r) {
      launch(s, m);
      stats.touches++;
      const value = (traits.touch ?? 0) * bodiesInFlight(s);
      s.score += value;
      s.events.push({ type: 'touch', x: m.x, y: m.y, value });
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
      m.size += o.size;
      m.r = moonRadius(m.size);
      o.gone = true;
      stats.merges++;
      s.events.push({ type: 'merge', x: m.x, y: m.y });
    }
  }

  // Moons that end: into the star pays, over the edge does not
  if (s.time > s.chainUntil) s.chain = 0;
  for (const m of s.moons) {
    if (m.gone) continue;
    const r = Math.hypot(m.x, m.y);
    if (r < star.radius + m.r * 0.5) {
      m.gone = true;
      s.chain = Math.min(RULES.chainMax, s.chain + 1);
      s.chainUntil = s.time + RULES.chainTime;
      const plainValue = moonValue(m);
      const value = Math.round(plainValue * s.chain * mealFactor(s));
      s.score += value;
      s.paid += value;
      star.eaten++;
      stats.topValue = Math.max(stats.topValue, Math.round(plainValue));
      stats.chain = Math.max(stats.chain, s.chain);
      s.events.push({ type: 'payout', x: m.x, y: m.y, value, chain: s.chain });
    } else if (r > RULES.arena && sky.bounce) {
      bounce(m, sky.bounce);
      s.events.push({ type: 'bounce', x: m.x, y: m.y });
    } else if (r > RULES.arena) {
      m.gone = true;
      s.events.push({ type: 'lost', x: m.x, y: m.y, value: Math.round(moonValue(m)) });
    }
  }
  s.moons = s.moons.filter((m) => !m.gone);

  const r = Math.hypot(body.x, body.y);
  s.meanRadius += (r - s.meanRadius) * dt * 0.25;

  // The periapsis: swing past the star's face and out again
  const gap = r - star.radius - body.r;
  s.passFrom = Math.max(s.passFrom, gap);
  if (gap < RULES.passGap && s.passFrom > 130) s.passMin = Math.min(s.passMin, gap);
  if (s.passMin < Infinity && gap > s.passMin + 14) {
    const value = RULES.passPoints * bodiesInFlight(s) * (s.passMin < RULES.passGap / 3 ? 2 : 1);
    s.score += value;
    stats.passes++;
    s.events.push({ type: 'pass', x: body.x, y: body.y, value });
    s.passMin = Infinity;
    s.passFrom = 0;
  }

  const end = r < star.radius + body.r * 0.5 ? 'star' : r > RULES.arena ? 'edge' : null;
  if (end === 'edge' && sky.bounce) {
    bounce(body, sky.bounce);
    s.events.push({ type: 'bounce', x: body.x, y: body.y });
  } else if (end && s.lives > 0) rescue(s, end);
  else s.over = end;
  if (s.over) s.events.push({ type: 'over', reason: s.over, x: body.x, y: body.y });
}

const outside = (b, starRadius) => {
  const r = Math.hypot(b.x, b.y);
  return r < starRadius + 6 ? 'star' : r > RULES.arena ? 'edge' : null;
};

/** Path of the main body if the button stays as given. */
export function predict(s, awake, seconds, step = 1 / 30) {
  const b = { x: s.body.x, y: s.body.y, vx: s.body.vx, vy: s.body.vy };
  const points = [];
  for (let t = 0; t < seconds; t += step) {
    moveBody(b, awake, s.star.strength, step, bodyDrag(s));
    points.push({ x: b.x, y: b.y });
    if (outside(b, s.star.radius)) break;
  }
  return points;
}

/** The way into the star, if holding from now on would drop this moon; otherwise null. */
export function dropPath(s, m, seconds = 2.2, step = 1 / 20) {
  const b = { x: m.x, y: m.y, vx: m.vx, vy: m.vy };
  const points = [];
  for (let t = 0; t < seconds; t += step) {
    moveBody(b, true, s.star.strength, step, RULES.moonDrag);
    points.push({ x: b.x, y: b.y });
    const end = outside(b, s.star.radius);
    if (end) return end === 'star' ? points : null;
  }
  return null;
}

/** Seconds of path shown: long for newcomers, short once the score is high. */
export function previewSeconds(score) {
  return Math.max(0.6, 2.4 / (1 + score / 1500));
}
