import test from 'node:test';
import assert from 'node:assert/strict';
import { RULES, DT, PLANETS, GATE_SKIES, unpaid, dropPath, spinOf, createSolo, stepSolo, pointsPerSecond, moonValue, predict, previewSeconds, momentum, boostSpeed, moveBody } from '../public/js/solo.js';

const run = (s, seconds, hold = true) => { for (let t = 0; t < seconds && !s.over; t += DT) stepSolo(s, hold); return s; };
const moon = (over = {}) => ({ id: 99, x: 0, y: -300, vx: 0, vy: 0, r: RULES.moonRadius, age: 10, saved: 0, grace: 0, merged: 1, size: 1, ...over });

test('the same seed and presses give the same run', () => {
  const play = () => { const s = createSolo(42); for (let i = 0; i < 6000; i++) stepSolo(s, i % 170 < 120); s.events = []; delete s.rng; return JSON.stringify(s); };
  assert.equal(play(), play());
});

test('never pressing leaves the sky, always pressing ends in the star', () => {
  assert.equal(run(createSolo(1), 20, false).over, 'edge');
  assert.equal(run(createSolo(1), 200, true).over, 'star');
});

test('an awake star bends the path, a dozing one hardly does', () => {
  const bend = (awake) => { const b = { x: 0, y: 300, vx: 100, vy: 0 }; for (let i = 0; i < 120; i++) moveBody(b, awake, RULES.pull, DT); return -b.vy; };
  assert.ok(bend(true) > 50);
  assert.ok(bend(false) < 10 && bend(false) > 0);
});

test('points per second grow with the square of the bodies', () => {
  const s = createSolo(1);
  assert.equal(pointsPerSecond(s), 1);
  s.moons.push(moon(), moon());
  assert.equal(pointsPerSecond(s), 9);
});

test('a comet becomes a moon and gives momentum back', () => {
  const s = createSolo(1);
  s.body.vx *= 0.4;
  const before = momentum(s);
  s.comets = [{ id: 5, x: s.body.x, y: s.body.y, vx: 0, vy: 0, age: 0, life: 9 }];
  stepSolo(s, true);
  assert.equal(s.moons.length, 1);
  assert.ok(momentum(s) > before + 0.3);
});

test('no boost throws a body out while the star is awake', () => {
  for (const r of [90, 130, 200, 300, 380]) {
    const b = { x: 0, y: r, vx: boostSpeed(r, RULES.pull), vy: 0 };
    for (let i = 0; i < 1800; i++) { moveBody(b, true, RULES.pull, DT); assert.ok(Math.hypot(b.x, b.y) < RULES.arena - 40); }
  }
});

test('a moon in the star pays and feeds it, a moon over the edge does not', () => {
  const s = createSolo(1);
  const value = Math.round(moonValue(moon()));
  s.moons = [moon({ y: -20 })];
  stepSolo(s, true);
  assert.equal(s.paid, value);
  assert.equal(s.star.eaten, 1);
  s.moons = [moon({ y: -RULES.arena - 5 })];
  stepSolo(s, true);
  assert.equal(s.paid, value);
  assert.equal(s.moons.length, 0);
  assert.equal(s.over, null, 'losing a moon never ends the run');
});

test('touching moons merge and keep their value', () => {
  const s = createSolo(1);
  s.moons = [moon(), moon({ id: 100, x: 10 })];
  const sum = moonValue(s.moons[0]) + moonValue(s.moons[1]);
  stepSolo(s, true);
  assert.equal(s.moons.length, 1);
  assert.ok(moonValue(s.moons[0]) >= sum);
});

test('the shown path is the path that is flown, and gets shorter', () => {
  const s = createSolo(1);
  const path = predict(s, true, 1);
  run(s, 1);
  assert.ok(Math.hypot(path.at(-1).x - s.body.x, path.at(-1).y - s.body.y) < 12);
  assert.ok(previewSeconds(0) > 2 && previewSeconds(6000) < 0.8);
});

test('a run without input or catch ends crisply: no endless drift', () => {
  for (let seed = 1; seed <= 6; seed++) for (let hold = 0; hold < 40; hold += 1.3) {
    const s = createSolo(seed);
    let quiet = hold, caught = 0;
    while (!s.over) {
      stepSolo(s, s.time < hold);
      if (s.collected + s.stats.rescues > caught) { caught = s.collected + s.stats.rescues; quiet = Math.max(quiet, s.time); }
    }
    assert.ok(s.time - quiet < 15, `seed ${seed}, held ${hold.toFixed(1)}: ${(s.time - quiet).toFixed(1)} s`);
  }
});

test('simply holding catches the first comet within five seconds', () => {
  const s = run(createSolo(9), 5);
  assert.ok(s.collected >= 1);
});

test('moons dropped in quick succession multiply, a pause resets', () => {
  const s = createSolo(1);
  const value = Math.round(moonValue(moon({ age: 10 + DT })));
  for (const [chain, wait] of [[1, 0], [2, RULES.chainTime + 0.1], [1, 0]]) {
    s.events = [];
    s.moons = [moon({ y: -20 })];
    stepSolo(s, true);
    const e = s.events.find((x) => x.type === 'payout');
    assert.equal(e.chain, chain);
    assert.ok(Math.abs(e.value - value * chain) <= 1);
    s.time += wait;
  }
});

test('the drop mark is honest: holding does drop that moon', () => {
  const s = createSolo(1);
  s.moons = [moon({ y: -190, vx: 45, vy: 0 })];
  assert.ok(dropPath(s, s.moons[0]));
  run(s, 2.4);
  assert.equal(s.star.eaten, 1);
  s.moons = [moon({ y: -300, vx: 160 })];
  assert.equal(dropPath(s, s.moons[0]), null);
});

test('ice in the star shrinks it, ice on you costs momentum', () => {
  const s = createSolo(1);
  s.star.eaten = 8;
  s.ice = [{ id: 1, x: 0, y: -20, vx: 0, vy: 0, r: 20, age: 0 }];
  stepSolo(s, true);
  assert.equal(s.star.cooled, RULES.iceCools);
  assert.equal(s.stats.ice, 1);
  const before = momentum(s);
  s.ice = [{ id: 2, x: s.body.x, y: s.body.y, vx: 0, vy: 0, r: 20, age: 0 }];
  stepSolo(s, true);
  assert.ok(momentum(s) < before * 0.8);
});

test('swinging past the star pays once per approach', () => {
  const s = createSolo(1);
  s.comets = []; s.cometTimer = 1e9; s.passFrom = 200;
  Object.assign(s.body, { x: -150, y: 85, vx: 300, vy: 0 });
  run(s, 1, false);
  assert.equal(s.stats.passes, 1);
});

test('visitors arrive in turn: twin, ice, shower, giant', () => {
  const s = createSolo(1);
  const seen = [];
  for (let i = 0; i < 60 * 120; i++) {
    Object.assign(s.body, { x: 0, y: 260, vx: 150, vy: 0 });
    stepSolo(s, true);
    for (const e of s.events) if (e.type === 'visit') seen.push(e.kind);
    s.events.length = 0;
  }
  assert.deepEqual(seen, ['twin', 'ice', 'shower', 'giant']);
});

test('planets change the rules', () => {
  assert.equal(createSolo(1, 'duo').moons.length, PLANETS.duo.moons);
  assert.ok(createSolo(1, 'racer').body.vx > createSolo(1).body.vx);
  const s = createSolo(1, 'contrary');
  s.comets[0].x = s.body.x; s.comets[0].y = s.body.y;
  stepSolo(s, true);
  assert.ok(spinOf(s.moons[0]) * spinOf(s.body) < 0);
  const g = createSolo(1, 'gourmet');
  assert.equal(pointsPerSecond(g), 0.5);
  g.moons = [moon()];
  assert.equal(unpaid(g), Math.round(moonValue(moon()) * 2));
});

const still = (s) => { s.comets = []; s.cometTimer = 1e9; s.visitAt = 1e9; return s; };

test('star and rim forgive once per run, the daredevil never', () => {
  const s = still(createSolo(1));
  Object.assign(s.body, { x: 0, y: 20, vx: 50, vy: -50 });
  stepSolo(s, true);
  assert.equal(s.over, null);
  assert.equal(s.lives, 0);
  run(s, 1.5);
  assert.equal(s.over, null, 'thrown clear of the star');
  Object.assign(s.body, { x: 0, y: RULES.arena + 1, vx: 0, vy: 90 });
  stepSolo(s, true);
  assert.equal(s.over, 'edge');
  const rim = still(createSolo(1));
  Object.assign(rim.body, { x: 0, y: RULES.arena + 1, vx: 0, vy: 90 });
  stepSolo(rim, false);
  assert.ok(rim.over === null && rim.body.vy < 0);
  const d = still(createSolo(1, 'daredevil'));
  Object.assign(d.body, { x: 0, y: 20 });
  stepSolo(d, true);
  assert.equal(d.over, 'star');
});

test('two gates open, one in, one out, and fade if ignored', () => {
  const s = still(createSolo(3));
  s.skyAge = RULES.gateAt;
  stepSolo(s, true);
  assert.equal(s.gates.length, 2);
  const [a, b] = s.gates;
  assert.notEqual(a.sky, b.sky);
  const r = (g) => Math.hypot(g.x, g.y);
  assert.ok(r(b) - r(a) > 110 && r(a) > s.star.radius + 60 && r(b) < RULES.arena - 60);
  s.gates.forEach((g) => { g.age = RULES.gateLife; });
  stepSolo(s, true);
  assert.equal(s.gates.length, 0);
  assert.ok(s.gateAt > s.skyAge);
});

test('a gate pays all moons as one chain and brings a fresh star', () => {
  const s = still(createSolo(1));
  s.star.eaten = 12; s.star.radius = 90;
  s.moons = [moon({ age: 20, y: -300 }), moon({ id: 100, x: 300, y: 0 })];
  const [big, small] = s.moons.map(moonValue);
  s.gates = [{ id: 7, sky: 'ice', x: s.body.x, y: s.body.y, age: 0, life: 9 }];
  s.skyAge = 50;
  const before = s.score;
  stepSolo(s, true);
  assert.equal(s.sky, 'ice');
  assert.equal(s.skyNo, 2);
  assert.equal(s.moons.length, 0);
  assert.ok(s.star.radius < 70);
  assert.ok(momentum(s) > 0.95);
  assert.ok(Math.abs(s.score - before - (RULES.gatePoints * 2 + small + big * 2)) < 25);
});

test('every sky plays by its own rule', () => {
  const kinds = (sky, seconds = 30) => {
    const s = createSolo(5, 'wanderer', sky), seen = [];
    for (let i = 0; i < seconds * 120; i++) {
      Object.assign(s.body, { x: 0, y: 260, vx: 150, vy: 0 });
      stepSolo(s, true);
      for (const e of s.events) if (e.type === 'visit') seen.push(e.kind);
      s.events.length = 0;
    }
    return { s, seen };
  };
  assert.ok(kinds('rain').seen.every((k) => k === 'shower'));
  assert.ok(kinds('ice').seen.length >= 4);
  const g = kinds('giants', 3).s;
  assert.ok(g.comets.some((c) => c.kind === 'giant') || g.moons.some((m) => m.size >= 3));
  const b = still(createSolo(1, 'wanderer', 'bounce'));
  b.moons = [moon({ y: -RULES.arena - 1, vy: -80 })];
  Object.assign(b.body, { x: 0, y: RULES.arena + 1, vx: 30, vy: 90 });
  stepSolo(b, false);
  assert.ok(b.over === null && b.lives === 1 && b.body.vy < 0 && b.moons[0].vy > 0);
  const f = still(createSolo(1, 'wanderer', 'feast'));
  f.moons = [moon()];
  assert.equal(unpaid(f), Math.round(moonValue(moon()) * 2));
  assert.equal(GATE_SKIES.length, 5);
});

test('the opening is gentle: momentum fades more slowly at first', () => {
  const s = still(createSolo(1)), late = still(createSolo(1));
  late.time = RULES.softTo;
  run(s, 6, true); run(late, 6, true);
  assert.ok(momentum(s) > momentum(late) + 0.05);
});
