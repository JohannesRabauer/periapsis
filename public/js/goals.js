// Goals across runs. Each one teaches something; every three unlock a planet. No DOM access.
export const GOALS = [
  { need: 3, of: (s) => s.collected },
  { need: 1, of: (s) => s.star.eaten },
  { need: 4, of: (s) => s.best },
  { need: 1, of: (s) => s.stats.passes },
  { need: 150, of: (s) => s.stats.topValue },
  { need: 60, of: (s) => s.time },
  { need: 2, of: (s) => s.stats.chain },
  { need: 3, of: (s) => s.stats.touches },
  { need: 2500, of: (s) => s.score },
  { need: 1, of: (s) => s.stats.ice },
  { need: 6, of: (s) => s.best },
  { need: 400, of: (s) => s.stats.topValue },
  { need: 4, of: (s) => s.stats.chain },
  { need: 8000, of: (s) => s.score },
  { need: 150, of: (s) => s.time },
  // Skies behind the gates
  { need: 2, of: (s) => s.skyNo },
  { need: 3, of: (s) => s.stats.nova },
  { need: 3, of: (s) => s.skyNo },
  { need: 4, of: (s) => s.stats.ice },
  { need: 20000, of: (s) => s.score },
  { need: 5, of: (s) => s.skyNo },
];

export const PLANET_ORDER = ['wanderer', 'magnet', 'racer', 'gourmet', 'duo', 'contrary', 'pilgrim', 'daredevil'];
const PER_PLANET = 3;

/** Scores that earn one, two and three stars with any planet. */
export const STARS = [2000, 6000, 12000];

export const starsFor = (score) => STARS.filter((x) => score >= x).length;

export const isUnlocked = (planet, done) => done.size >= PLANET_ORDER.indexOf(planet) * PER_PLANET;

export const unlockAt = (planet) => PLANET_ORDER.indexOf(planet) * PER_PLANET;

/** The three goals to work on now. */
export const activeGoals = (done) => GOALS.map((_, i) => i).filter((i) => !done.has(i)).slice(0, 3);

export const progress = (i, s) => Math.min(GOALS[i].need, Math.floor(GOALS[i].of(s)));

/** Reads what was saved; anything odd is dropped. */
export function parseGoals(text) {
  try {
    const list = JSON.parse(text ?? '[]');
    return new Set(Array.isArray(list) ? list.filter((i) => Number.isInteger(i) && i >= 0 && i < GOALS.length) : []);
  } catch { return new Set(); }
}

/** The daily run: same planet, sky and seed for everyone on that day. */
export function dailyOf(date, skies) {
  const day = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  const n = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5);
  return { day, seed: day, planet: PLANET_ORDER[n % PLANET_ORDER.length], sky: skies[(n * 2 + 1) % skies.length] };
}
