// Connects rules, drawing, sound, controls and menus.
import { DT, RULES, createSolo, stepSolo, pointsPerSecond, unpaid, momentum, GATE_SKIES } from './solo.js';
import { GOALS, PLANET_ORDER, activeGoals, dailyOf, isUnlocked, parseGoals, progress, starsFor, unlockAt } from './goals.js';
import { DUEL, createDuel, stepDuel } from './duel.js';
import { soloLayout } from './layout.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { TEXTS, translate } from './i18n.js';
import { ICONS, getLang, getMuted, openMoreGames, setLang, setMuted } from './series.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(key) { try { return localStorage.getItem(`periapsis.${key}`); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(`periapsis.${key}`, value); } catch { /* storage blocked: play on */ } },
};

const canvas = $('sky');
const draw = createRenderer(canvas);
const audio = createAudio();
const calm = matchMedia('(prefers-reduced-motion: reduce)');
draw.setStill(calm.matches);
calm.addEventListener?.('change', () => draw.setStill(calm.matches));

let lang = getLang(store.get('lang'));
const t = (key, values) => translate(lang, key, values);
let muted = getMuted(store.get('muted') === '1');
audio.setMuted(muted);
// Scores from before there were planets belong to the first one.
const bests = Object.fromEntries(PLANET_ORDER.map((p) => [p, Number(store.get(`best.${p}`)) || (p === 'wanderer' && Number(store.get('best'))) || 0]));
const done = parseGoals(store.get('goals'));
let planet = store.get('planet');
if (!PLANET_ORDER.includes(planet) || !isUnlocked(planet, done)) planet = 'wanderer';
let runGoals = [], freshGoals = [];
let sheet = null; // 'goals' | 'help'
let daily = null; // today's run, while it is being flown
let looked = null; // a locked planet whose rule is being read

// mode: menu | solo | duel. phase: ready (frozen until pressed) | play | over | paused
let mode = 'menu', phase = 'ready', resumed = false;
let game = null, demo = null;
let stop = 0; // short freeze that gives big moments weight
let rest = 0, last = 0, overAt = 0, cardShown = false, newBest = false;
let ready = [false, false];
let beaten = 0; // the best score this run had to beat
let shareText = '';

/** Today's best score of the daily run. */
function dailyBest(day) {
  try { const d = JSON.parse(store.get('daily')); return d.day === day ? Number(d.best) || 0 : 0; } catch { return 0; }
}

// ---- input: every pointer and key belongs to a player ----
const pointers = new Map();
const keys = new Set();
const KEYS = { solo: { Space: 0, Enter: 0, ArrowUp: 0 }, duel: { KeyA: 0, KeyL: 1 } };
const holds = (player) => [...pointers.values(), ...[...keys].map((k) => KEYS[mode]?.[k])].includes(player);
let coarse = matchMedia('(pointer: coarse)').matches;

function letGo() { pointers.clear(); keys.clear(); }

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.start();
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  coarse = e.pointerType === 'touch';
  if (mode === 'menu') return;
  if (phase === 'over') {
    if (!canRestart() || mode !== 'solo') return;
    restart(); // the same press already flies the next run
  }
  if (phase === 'paused') return;
  let player = 0;
  if (mode === 'duel') player = draw.isUpright() ? (e.clientY < innerHeight / 2 ? 1 : 0) : (e.clientX < innerWidth / 2 ? 0 : 1);
  try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  pointers.set(e.pointerId, player);
  pressed(player);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(type, (e) => pointers.delete(e.pointerId), true);
for (const type of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(type, (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.gs-card')) e.preventDefault(); }, { passive: false });

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (sheet) { if (e.code === 'Escape') closeSheet(); return; }
  if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
    if (phase === 'paused') resume(); else if (mode !== 'menu' && phase !== 'over') pause(); else if (mode !== 'menu') toMenu();
    return;
  }
  if (e.target.closest?.('button')) return; // a focused button keeps Space and Enter
  const player = KEYS[mode]?.[e.code];
  if (phase === 'over' && !e.repeat && ['Space', 'Enter'].includes(e.code)) {
    e.preventDefault();
    if (!canRestart()) return;
    restart();
    if (mode !== 'solo') return;
  }
  if (player === undefined) return;
  e.preventDefault();
  if (e.repeat || phase === 'paused' || phase === 'over') return;
  audio.start();
  coarse = false;
  keys.add(e.code);
  pressed(player);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { letGo(); pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { letGo(); pause(); } });

function pressed(player) {
  if (phase !== 'ready') return;
  ready[player] = true;
  if (mode === 'solo' || (ready[0] && ready[1])) {
    phase = 'play';
    rest = 0;
    resumed = false;
    $('goals').hidden = true;
  }
}

// ---- flow ----
function startSolo() {
  game = daily ? createSolo(daily.seed, daily.planet, daily.sky) : createSolo((Math.random() * 2 ** 32) >>> 0, planet);
  runGoals = activeGoals(done);
  freshGoals = [];
  begin('solo');
  teach.begin();
  arrange();
  if (daily) draw.announce(t('daily'), 4, { more: t('dailyToday', { planet: t(daily.planet), sky: t(daily.sky) }) });
}
function startDuel() { game = createDuel((Math.random() * 2 ** 32) >>> 0); begin('duel'); }

function begin(next) {
  mode = next;
  phase = 'ready';
  ready = [false, false];
  resumed = false;
  cardShown = false;
  stop = 0;
  letGo();
  draw.reset();
  document.activeElement?.blur?.();
  refresh();
}

const canRestart = () => performance.now() - overAt > (cardShown ? 200 : 500);
const restart = () => (mode === 'duel' ? startDuel() : startSolo());

function toMenu() { mode = 'menu'; phase = 'ready'; game = null; cardShown = false; letGo(); audio.quiet(); draw.reset(); refresh(); $('solo').focus({ preventScroll: true }); }

function pause() {
  if (mode === 'menu' || phase === 'over' || phase === 'paused') return;
  if (phase === 'ready' && !resumed && game.time === 0 && document.hidden) return;
  phase = 'paused';
  letGo();
  audio.quiet();
  refresh();
  $('again').focus({ preventScroll: true });
}

function resume() { phase = 'ready'; ready = [false, false]; resumed = true; letGo(); document.activeElement?.blur?.(); refresh(); }

function finish() {
  phase = 'over';
  overAt = performance.now();
  letGo();
  audio.quiet();
  newBest = false;
  if (mode === 'solo') {
    const points = Math.floor(game.score);
    beaten = daily ? dailyBest(daily.day) : bests[planet];
    newBest = points > beaten;
    if (newBest && daily) store.set('daily', JSON.stringify({ day: daily.day, best: points }));
    else if (newBest) { bests[planet] = points; store.set(`best.${planet}`, String(points)); }
  }
  refresh();
}

// ---- teaching: short hints, each only until it has been understood ----
const teach = {
  text: null, until: 0, seen: {},
  begin() { this.text = null; this.until = 0; this.step = Number(store.get('taught')) >= 2 ? 9 : 0; },
  show(key, seconds) {
    const count = this.seen[key] ?? (Number(store.get(`seen.${key}`)) || 0);
    if (count >= 2) return;
    this.seen[key] = count + 1;
    store.set(`seen.${key}`, String(count + 1));
    this.text = key; this.until = game.time + seconds;
  },
  /** Which hint fits this very moment? */
  current() {
    if (mode !== 'solo') return null;
    if (phase === 'ready') return resumed ? 'hintResume' : 'hintStart';
    if (phase !== 'play') return null;
    const b = game.body, r = Math.hypot(b.x, b.y), out = (b.x * b.vx + b.y * b.vy) / r;
    if (this.step < 9 && !game.awake && r + out * 1.3 > RULES.arena) return 'hintEdge';
    if (this.step === 0 && game.time > 0.9) this.step = 1;
    if (this.step === 0) return 'hintStart';
    if (this.step === 1) { if (!game.awake) { this.step = 2; this.since = game.time; } return 'hintRelease'; }
    if (this.step === 2) {
      if (game.collected) { this.step = 9; store.set('taught', String((Number(store.get('taught')) || 0) + 1)); }
      else return game.time - this.since < 1.4 ? 'hintRelease' : 'hintComet';
    }
    if (game.gates.length && this.text !== 'hintGate') this.show('hintGate', 7);
    if (this.text && game.time < this.until) return this.text;
    if (draw.hasDrop()) this.show('hintValue', 4);
    return momentum(game) < 0.5 ? 'hintSink' : null;
  },
};

// ---- things that just happened ----
function soloEvents() {
  const { colors } = draw;
  for (const e of game.events) {
    if (e.type === 'wake' || e.type === 'doze') audio.hum(e.type === 'wake');
    if (e.type === 'collect') { audio.collect(e.bodies); draw.burst(e.x, e.y, 14, colors.YELLOW); teach.show('hintMoon', 4); if (e.kind !== 'plain') halt(0.05, 0.3); }
    if (e.type === 'payout') { if (e.chain > 1) draw.glad(); audio.payout(e.value, e.chain); halt(0.05 + e.chain * 0.02, Math.min(1, 0.3 + e.value / 500)); draw.gulp(0); draw.burst(e.x, e.y, 16, colors.RED); draw.note(e.chain > 1 ? t('chain', { n: e.value, chain: e.chain }) : `+${e.value}`, e.x, e.y, { size: 26 + e.chain * 5 }); teach.show('hintPayout', 5); }
    if (e.type === 'lost') { audio.lost(); draw.note(t('lost'), e.x, e.y, { size: 20 }); teach.show('hintLost', 4); }
    if (e.type === 'merge') { audio.merge(); draw.burst(e.x, e.y, 8, colors.INK); }
    if (e.type === 'touch') { audio.swing(); draw.burst(e.x, e.y, 6, colors.CREAM); if (e.value) draw.note(`+${e.value}`, e.x, e.y, { size: 20 }); }
    if (e.type === 'pass') { audio.pass(); draw.note(t('pass', { n: e.value }), e.x, e.y); draw.burst(e.x, e.y, 10, colors.CREAM); teach.show('hintGraze', 4); }
    if (e.type === 'visit') { audio.visit(); draw.announce(t(`visit_${e.kind}`)); if (e.kind === 'ice') teach.show('hintIce', 6); }
    if (e.type === 'ice') { audio.ice(); halt(0.08, 0.6); draw.gulp(0); draw.burst(e.x, e.y, 20, colors.CREAM); draw.note(t('shrink', { n: e.value }), e.x, e.y); }
    if (e.type === 'chill') { audio.chill(); halt(0.06, 0.5); draw.burst(e.x, e.y, 16, colors.CREAM); draw.note(t('chill'), e.x, e.y); }
    if (e.type === 'gates') { audio.visit(); draw.announce(t('gatesOpen')); }
    if (e.type === 'bounce') { audio.swing(); draw.burst(e.x, e.y, 5, colors.CREAM); }
    if (e.type === 'rescue') { audio.rescue(e.reason); halt(0.16, 1); draw.dizzy(e.reason === 'star'); draw.burst(e.x, e.y, 18, colors.CREAM); draw.announce(t(e.reason === 'star' ? 'sneeze' : 'boing')); teach.show('hintRescue', 4); }
    if (e.type === 'nova') {
      audio.nova(e.moons.length); halt(0.22, 1); draw.nova(e); draw.announce(t('nova', { n: number(e.value) }), 2.4, { more: t('sky', { n: game.skyNo }) + ': ' + t(e.sky) });
      teach.text = null; teach.show(`${e.sky}Text`, 6);
    }
    if (e.type === 'over') { draw.announce('', 0); audio.over(false); halt(0, 1); draw.burst(e.x, e.y, 26, colors.INK); if (e.reason === 'star') draw.gulp(0); }
  }
  game.events.length = 0;
  for (const i of runGoals) {
    if (done.has(i) || progress(i, game) < GOALS[i].need) continue;
    done.add(i);
    freshGoals.push(i);
    store.set('goals', JSON.stringify([...done]));
    audio.goal();
    const won = PLANET_ORDER.find((p) => unlockAt(p) === done.size);
    draw.announce(won ? t('unlocked', { planet: t(won) }) : t('goalDone'), 2.6, { more: goalText(i), wait: true });
  }
}

/** A short freeze and a shake. Both stay out of the way when motion is reduced. */
function halt(seconds, force) {
  if (calm.matches) return;
  stop = Math.max(stop, seconds);
  draw.shake(force);
}

const goalText = (i) => t(`goal${i}`, { n: number(GOALS[i].need) });

function goalItem(i, run) {
  const li = document.createElement('li'), text = document.createElement('span'), count = document.createElement('b');
  const got = done.has(i);
  li.className = got ? 'goal done' : 'goal';
  text.textContent = goalText(i);
  if (run && !got && GOALS[i].need > 1) count.textContent = `${number(progress(i, run))}/${number(GOALS[i].need)}`;
  li.append(text, count);
  return li;
}

function duelEvents() {
  const { colors } = draw;
  for (const e of game.events) {
    if (e.type === 'wake' || e.type === 'doze') audio.hum(e.type === 'wake', e.player);
    if (e.type === 'tired') audio.tired(e.player);
    if (e.type === 'eat') {
      audio.eat(e.kind, e.player); draw.gulp(e.player);
      draw.burst(e.x, e.y, 14, e.kind === 'thorn' ? colors.INK : colors.YELLOW);
      draw.note(e.value > 0 ? `+${e.value}` : `−${-e.value}`, e.x, e.y, { size: 34, turn: draw.isUpright() && e.player ? Math.PI : 0 });
    }
    if (e.type === 'eat' && e.kind !== 'plain') halt(0.07, 0.6);
    if (e.type === 'shower') { audio.visit(); draw.announce(t('visit_shower')); }
    if (e.type === 'win') { audio.over(true); halt(0, 0.8); }
  }
  game.events.length = 0;
}

// ---- texts and panels ----
function refresh() {
  document.documentElement.lang = lang;
  document.title = t('pageTitle');
  document.querySelector('meta[name=description]').content = t('description');
  document.body.dataset.mode = mode;
  for (const el of document.querySelectorAll('[data-text]')) el.textContent = t(el.dataset.text);
  for (const el of document.querySelectorAll('[data-label]')) el.setAttribute('aria-label', t(el.dataset.label));
  for (const el of document.querySelectorAll('#lang button')) el.setAttribute('aria-pressed', String(el.dataset.lang === lang));
  $('pause').innerHTML = ICONS.pause;
  for (const el of document.querySelectorAll('.sound')) {
    el.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
    el.setAttribute('aria-label', t(muted ? 'soundOff' : 'soundOn'));
  }
  const open = phase === 'paused' || (phase === 'over' && cardShown);
  $('menu').hidden = mode !== 'menu' || Boolean(sheet);
  $('sheet').hidden = !sheet;
  $('card').hidden = !open;
  $('hud').hidden = mode !== 'solo' || (phase === 'over' && cardShown);
  $('tools').hidden = mode === 'menu' || open;
  $('pause').hidden = phase === 'over';
  $('info').hidden = mode !== 'solo' || phase === 'over' || phase === 'paused';
  $('goals').hidden = !(mode === 'solo' && phase === 'ready' && !resumed) || !runGoals.length;
  $('goals').replaceChildren(...runGoals.map((i) => goalItem(i)));
  if (mode === 'menu') fillMenu();
  if (sheet) fillSheet();
  if (open) fillCard();
}

const number = (n) => Math.floor(n).toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB');

function fillCard() {
  const over = phase === 'over', solo = mode === 'solo';
  let near = '', title = t('pause'), points = '', record = '';
  if (over && solo) {
    title = t(game.over === 'edge' ? 'overEdgeWhy' : momentum(game) < 0.5 ? 'overSinkWhy' : 'overStarWhy');
    points = number(game.score);
    const gap = beaten - Math.floor(game.score) + 1;
    record = newBest ? t('newBest') : gap < beaten * 0.3 ? t('toBest', { n: number(gap) }) : t(daily ? 'dailyBest' : 'best', { n: number(beaten) });
    const value = unpaid(game), time = Math.floor(game.time);
    near = value >= 10 ? t(game.moons.length === 1 ? 'unpaidOne' : 'unpaidMany', { n: number(value), count: game.moons.length })
      : t('runLine', { sky: game.skyNo, time });
    shareText = t('shareSolo', { score: points, time, sky: game.skyNo, url: location.origin + location.pathname });
  } else if (over) {
    const [a, b] = game.stars.map((x) => x.score);
    title = t('duelWin', { player: t(game.winner ? 'player2' : 'player1') });
    points = `${a} : ${b}`;
    shareText = t('shareDuel', { winner: title, a, b, url: location.origin + location.pathname });
  }
  $('card-title').textContent = title;
  $('card-score').textContent = points;
  $('card').classList.toggle('wide', over && solo);
  const won = over && solo && freshGoals.length && PLANET_ORDER.find((p) => unlockAt(p) > done.size - freshGoals.length && unlockAt(p) <= done.size);
  $('try').hidden = !won;
  if (won) { $('try').textContent = t('flyNow', { planet: t(won) }); $('try').dataset.planet = won; }
  $('card-near').textContent = won ? t('unlocked', { planet: t(won) }) : near;
  $('card-goals').replaceChildren(...(over && solo ? runGoals.map((i) => goalItem(i, game)) : []));
  $('card-best').textContent = record;
  $('card-best').className = over && newBest ? 'gs-new' : '';
  $('again').textContent = t(!over ? 'resume' : solo ? 'again' : 'rematch');
  $('copy').hidden = !over;
  $('copy').textContent = t('copy');
}

/** A small picture drawn with the brush of the game. */
function picture(width, height, paint) {
  const art = document.createElement('canvas');
  art.width = width * 3; art.height = height * 3;
  const brush = art.getContext('2d');
  brush.scale(3, 3);
  paint(brush);
  return art;
}

function fillMenu() {
  if ($('planets').childElementCount !== PLANET_ORDER.length) {
    $('planets').replaceChildren(...PLANET_ORDER.map((p) => {
      const button = document.createElement('button');
      button.className = 'planet';
      button.dataset.planet = p;
      button.append(picture(44, 42, (brush) => draw.planet(brush, 22, 21, 12, p)));
      button.addEventListener('click', () => {
        looked = isUnlocked(p, done) ? null : p;
        if (!looked) { planet = p; store.set('planet', p); }
        refresh();
      });
      return button;
    }));
  }
  for (const button of $('planets').children) {
    const p = button.dataset.planet, open = isUnlocked(p, done);
    button.classList.toggle('locked', !open);
    button.setAttribute('aria-pressed', String(p === (looked ?? planet)));
    button.setAttribute('aria-label', open ? t(p) : `${t(p)}. ${t('lockedAt', { n: unlockAt(p), have: done.size })}`);
  }
  const p = looked ?? planet, name = document.createElement('b'), rule = document.createElement('span'), rank = document.createElement('span');
  const stars = starsFor(bests[p]);
  name.textContent = t(p);
  rule.textContent = t(`${p}Text`);
  rank.textContent = looked ? t('lockedAt', { n: unlockAt(p), have: done.size })
    : bests[p] ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} ${t('best', { n: number(bests[p]) })}` : '';
  if (rank.textContent && !looked) rank.setAttribute('aria-label', `${t('starsOf', { n: stars })}, ${t('best', { n: number(bests[p]) })}`);
  $('planet-text').replaceChildren(name, rule, rank);
}

function fillSheet() {
  const list = $('sheet-list');
  $('sheet-title').textContent = t(sheet);
  list.className = sheet === 'goals' ? 'gs-goals' : '';
  if (sheet === 'goals') {
    const now = activeGoals(done), rest = GOALS.map((_, i) => i).filter((i) => !now.includes(i));
    $('sheet-note').textContent = done.size === GOALS.length ? t('goalsDone') : `${t('allPlanets', { have: done.size, n: GOALS.length })}. ${t('nextPlanet')}`;
    list.replaceChildren(...[...now, ...rest.filter((i) => !done.has(i)), ...rest.filter((i) => done.has(i))].map((i) => {
      const li = goalItem(i);
      if (!now.includes(i) && !done.has(i)) li.className = 'later';
      return li;
    }));
    return;
  }
  $('sheet-note').textContent = '';
  list.replaceChildren(...['help1', 'help2', 'help3', 'help4', 'help5', 'help6', 'help7'].map((key) => {
    const li = document.createElement('li'), text = document.createElement('span');
    li.className = 'how';
    text.textContent = t(key);
    li.append(picture(52, 44, (brush) => draw.sample(brush, key)), text);
    return li;
  }));
}

function openSheet(kind) { sheet = kind; refresh(); $('sheet-list').scrollTop = 0; $('close-sheet').focus({ preventScroll: true }); }
function closeSheet() { const from = sheet; sheet = null; refresh(); $(`open-${from}`).focus({ preventScroll: true }); }

async function copyResult() {
  let ok = false;
  try { await navigator.clipboard.writeText(shareText); ok = true; } catch {
    const area = document.createElement('textarea');
    area.value = shareText;
    document.body.append(area); area.select();
    try { ok = document.execCommand('copy'); } catch { /* reported below */ }
    area.remove();
  }
  $('copy').textContent = t(ok ? 'copied' : 'copyFailed');
}

const click = (id, action) => $(id).addEventListener('click', (e) => {
  audio.start();
  if (e.detail > 0) $(id).blur(); // after a mouse click or tap, Space belongs to the star again
  action();
});
click('solo', () => { daily = null; startSolo(); });
click('daily', () => { daily = dailyOf(new Date(), GATE_SKIES); startSolo(); });
click('duel', startDuel);
click('pause', pause);
click('open-goals', () => openSheet('goals'));
click('open-help', () => openSheet('help'));
click('close-sheet', closeSheet);
click('more', () => openMoreGames('periapsis', lang));
click('try', () => { planet = $('try').dataset.planet; store.set('planet', planet); daily = null; startSolo(); });
click('again', () => (phase === 'paused' ? resume() : restart()));
click('to-menu', toMenu);
click('copy', copyResult);
for (const el of document.querySelectorAll('.sound')) {
  el.addEventListener('click', (e) => {
    audio.start();
    if (e.detail > 0) el.blur();
    muted = !muted; setMuted(muted); audio.setMuted(muted); refresh();
  });
}
for (const el of document.querySelectorAll('#lang button')) {
  el.addEventListener('click', () => { lang = el.dataset.lang; setLang(lang); refresh(); });
}

// ---- drawing ----
/** In the menu the star sits beside or above the card, where it can be seen. */
function menuView() {
  const card = document.querySelector('#menu .gs-card').getBoundingClientRect();
  const { w, h } = size;
  if (!card.width) return { x: w / 2, y: h / 2, r: Math.min(w, h) / 2 };
  return w > h ? { x: Math.round(card.left * 0.52), y: Math.round(h * 0.5), r: Math.round(h * 0.6) }
    : { x: Math.round(w / 2), y: Math.round(Math.max(50, card.top * 0.5)), r: Math.round(w * 0.75) };
}

/** The menu shows the game playing itself, gently. */
function runDemo(dt) {
  if (!demo || demo.over || demo.time > 45) { demo = createSolo(5); demo.comets.length = 0; demo.fed = 0; draw.reset(); }
  const b = demo.body, r = Math.hypot(b.x, b.y);
  if (demo.fed < 3 && demo.time > 0.6 + demo.fed * 2.3) {
    demo.fed++;
    demo.comets.push({ id: demo.nextId++, x: b.x, y: b.y, vx: 0, vy: 0, age: 0, life: 9 });
  }
  const hold = r + ((b.x * b.vx + b.y * b.vy) / r) * 0.8 > 285;
  for (rest += dt; rest >= DT; rest -= DT) stepSolo(demo, hold);
  demo.events.length = 0;
}

/** Places the arena and the texts beside it, from the real size of those texts. */
function arrange() {
  if (mode !== 'solo') return;
  $('rate').textContent = t('perSecond', { n: 100 }); // the widest it gets; the next frame shows the real one
  const info = $('info'), goals = $('goals'), hint = $('hint'), hud = $('hud').getBoundingClientRect();
  const was = [info.hidden, goals.hidden, hint.hidden, hint.textContent];
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const base = { w: size.w, h: size.h, hudBottom: hud.bottom, edge: hud.left, column: Math.max(13.5 * rem, hud.width) };
  const place = ({ left, top, width, height }) => Object.assign(info.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: height ? `${height}px` : 'auto' });
  info.hidden = goals.hidden = hint.hidden = false;
  hint.textContent = t('hintStart');
  place({ ...soloLayout({ ...base, textHeight: 0 }).box, height: 0 });
  let textHeight = info.offsetHeight;
  goals.hidden = true;
  for (const key of HINTS) { hint.textContent = t(key); textHeight = Math.max(textHeight, info.offsetHeight); }
  const layout = soloLayout({ ...base, textHeight });
  place(layout.box);
  arena = layout.view;
  [info.hidden, goals.hidden, hint.hidden, hint.textContent] = was;
}
const HINTS = [...Object.keys(TEXTS.en).filter((k) => k.startsWith('hint')), ...GATE_SKIES.map((k) => `${k}Text`)];
let arena = { x: 0, y: 0, r: 60 };

function duelLines() {
  if (phase === 'over') return [0, 1].map((i) => [t(game.winner === i ? 'duelWon' : 'duelLost')]);
  if (phase === 'ready') return [0, 1].map((i) => ready[i] ? [t('duelReady')]
    : [coarse ? t('duelTouch') : t('duelKey', { key: 'AL'[i] }), t('duelGoal', { n: DUEL.goal }), t('duelTire')]);
  if (game.sudden) return [[t('duelSudden')], [t('duelSudden')]];
  return [[], []];
}

const skyNames = () => Object.fromEntries(GATE_SKIES.map((k) => [k, t(k)]));
let shownScore = null;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  if (canvas.clientWidth !== size.w || canvas.clientHeight !== size.h || devicePixelRatio !== size.d) measure();

  if (mode === 'menu') {
    runDemo(dt);
    draw.solo(demo, menuView(), dt, { rest, demo: true });
    return;
  }
  if (stop > 0) stop -= dt;
  else if (phase === 'play') {
    const input = [holds(0), holds(1)];
    for (rest += dt; rest >= DT && phase === 'play'; rest -= DT) {
      if (mode === 'solo') { stepSolo(game, input[0]); if (game.over) finish(); }
      else { stepDuel(game, input); if (game.winner !== null) finish(); }
    }
    if (mode === 'solo') soloEvents(); else duelEvents();
  }
  if (phase === 'over' && !cardShown && now - overAt > 750) { cardShown = true; overAt = now; refresh(); }

  const frozen = phase !== 'play';
  if (mode === 'solo') {
    draw.solo(game, arena, phase === 'paused' ? 0 : dt, {
      rest, frozen, you: phase === 'ready' ? t('you') : '', names: skyNames(),
    });
    const points = number(game.score);
    if (points !== shownScore) { $('score').textContent = shownScore = points; }
    const rate = t('perSecond', { n: pointsPerSecond(game).toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB', { maximumFractionDigits: 1 }) });
    if ($('rate').textContent !== rate) $('rate').textContent = rate;
    const used = game.lives < 1;
    if ($('life').classList.contains('used') !== used || !$('life').hasAttribute('aria-label')) {
      $('life').classList.toggle('used', used);
      $('life').setAttribute('aria-label', t(used ? 'noLife' : 'life'));
    }
  } else {
    draw.duel(game, phase === 'paused' ? 0 : dt, {
      rest, frozen, lines: duelLines(), linesAt: phase === 'over' ? 398 : 118,
      legend: phase === 'ready' && !resumed ? [['plain', t('duelPlain'), '+1'], ['gold', t('duelGold'), '+3'], ['thorn', t('duelThorn'), '−1']] : null,
    });
  }
  const key = teach.current();
  const hint = key ? t(key) : '';
  if ($('hint').textContent !== hint) $('hint').textContent = hint;
  $('hint').hidden = !hint;
}

const size = { w: 0, h: 0, d: 0 };
function measure() { draw.resize(); size.w = canvas.clientWidth; size.h = canvas.clientHeight; size.d = devicePixelRatio; arrange(); }

measure();
refresh();
requestAnimationFrame(frame);

// Read-only view for browser tests.
Object.defineProperty(window, 'periapsis', { value: { get state() { return { mode, phase, game, arena }; } } });
