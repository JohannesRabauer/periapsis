// Connects rules, drawing, sound, controls and menus.
import { DT, RULES, createSolo, stepSolo, pointsPerSecond, unpaid, momentum } from './solo.js';
import { GOALS, PLANET_ORDER, activeGoals, isUnlocked, parseGoals, progress, starsFor, unlockAt } from './goals.js';
import { DUEL, createDuel, stepDuel } from './duel.js';
import { soloLayout } from './layout.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { pickLanguage, translate } from './i18n.js';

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

let lang = pickLanguage(store.get('lang'), navigator.language);
const t = (key, values) => translate(lang, key, values);
let muted = store.get('muted') === '1';
audio.setMuted(muted);
// Scores from before there were planets belong to the first one.
const bests = Object.fromEntries(PLANET_ORDER.map((p) => [p, Number(store.get(`best.${p}`)) || (p === 'wanderer' && Number(store.get('best'))) || 0]));
const done = parseGoals(store.get('goals'));
let planet = store.get('planet');
if (!PLANET_ORDER.includes(planet) || !isUnlocked(planet, done)) planet = 'wanderer';
let runGoals = [], freshGoals = [];
let logOpen = false;

// mode: menu | solo | duel. phase: ready (frozen until pressed) | play | over | paused
let mode = 'menu', phase = 'ready', resumed = false;
let game = null, demo = null;
let stop = 0; // short freeze that gives big moments weight
let rest = 0, last = 0, overAt = 0, cardShown = false, newBest = false;
let ready = [false, false];
let beaten = 0; // the best score this run had to beat
let shareText = '';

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
document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('#card, #log')) e.preventDefault(); }, { passive: false });

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (logOpen) { if (e.code === 'Escape') closeLog(); return; }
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
  game = createSolo((Math.random() * 2 ** 32) >>> 0, planet);
  runGoals = activeGoals(done);
  freshGoals = [];
  begin('solo');
  teach.begin();
  arrange();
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
    beaten = bests[planet];
    if (points > beaten) { bests[planet] = points; newBest = true; store.set(`best.${planet}`, String(points)); }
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
    if (e.type === 'payout') { audio.payout(e.value, e.chain); halt(0.05 + e.chain * 0.02, Math.min(1, 0.3 + e.value / 500)); draw.gulp(0); draw.burst(e.x, e.y, 16, colors.RED); draw.note(e.chain > 1 ? t('chain', { n: e.value, chain: e.chain }) : `+${e.value}`, e.x, e.y, { size: 26 + e.chain * 5 }); teach.show('hintPayout', 5); }
    if (e.type === 'lost') { audio.lost(); draw.note(t('lost'), e.x, e.y, { size: 20 }); teach.show('hintLost', 4); }
    if (e.type === 'merge') { audio.merge(); draw.burst(e.x, e.y, 8, colors.INK); }
    if (e.type === 'touch') { audio.swing(); draw.burst(e.x, e.y, 6, colors.CREAM); if (e.value) draw.note(`+${e.value}`, e.x, e.y, { size: 20 }); }
    if (e.type === 'pass') { audio.pass(); draw.note(t('pass', { n: e.value }), e.x, e.y); draw.burst(e.x, e.y, 10, colors.CREAM); teach.show('hintGraze', 4); }
    if (e.type === 'visit') { audio.visit(); draw.announce(t(`visit_${e.kind}`)); if (e.kind === 'ice') teach.show('hintIce', 6); }
    if (e.type === 'ice') { audio.ice(); halt(0.08, 0.6); draw.gulp(0); draw.burst(e.x, e.y, 20, colors.CREAM); draw.note(t('shrink', { n: e.value }), e.x, e.y); }
    if (e.type === 'chill') { audio.chill(); halt(0.06, 0.5); draw.burst(e.x, e.y, 16, colors.CREAM); draw.note(t('chill'), e.x, e.y); }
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
    draw.announce(won ? t('unlocked', { planet: t(won) }) : t('goalDone', { goal: goalText(i) }), 2.6);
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
  $('sound').classList.toggle('muted', muted);
  $('sound').setAttribute('aria-label', t(muted ? 'soundOff' : 'soundOn'));
  $('menu').hidden = mode !== 'menu';
  $('hud').hidden = mode !== 'solo';
  $('pause').hidden = mode === 'menu' || phase === 'over' || phase === 'paused';
  $('best').textContent = `${t(planet)}${bests[planet] ? ` · ${t('best', { n: number(bests[planet]) })}` : ''}`;
  $('open-log').textContent = `${t('logbook')} ${done.size}/${GOALS.length}`;
  $('info').hidden = mode !== 'solo' || phase === 'over' || phase === 'paused';
  $('goals').hidden = !(mode === 'solo' && phase === 'ready' && !resumed) || !runGoals.length;
  $('goals').replaceChildren(...runGoals.map((i) => goalItem(i)));
  $('log').hidden = !logOpen;
  if (logOpen) fillLog();
  const open = phase === 'paused' || (phase === 'over' && cardShown);
  $('card').hidden = !open;
  $('tools').hidden = logOpen || (phase === 'over' && cardShown);
  if (open) fillCard();
}

const number = (n) => Math.floor(n).toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB');

function fillCard() {
  const over = phase === 'over', solo = mode === 'solo';
  let near = '', title = t('paused'), why = '', points = '', record = '', stats = [];
  if (over && solo) {
    title = t(game.over === 'star' ? 'overStar' : 'overEdge');
    why = t(game.over === 'edge' ? 'overEdgeWhy' : momentum(game) < 0.5 ? 'overSinkWhy' : 'overStarWhy');
    points = number(game.score);
    const gap = beaten - Math.floor(game.score) + 1;
    record = newBest ? t('newBest') : gap < beaten * 0.3 ? t('toBest', { n: number(gap) }) : t('best', { n: number(beaten) });
    const value = unpaid(game);
    if (value >= 10) near = t(game.moons.length === 1 ? 'unpaidOne' : 'unpaidMany', { n: number(value), count: game.moons.length });
    stats = [['statTime', t('seconds', { n: Math.floor(game.time) })], ['statBodies', game.best], ['statPaid', number(game.paid)]];
    shareText = t('shareSolo', { score: points, time: Math.floor(game.time), bodies: game.best, url: location.origin + location.pathname });
  } else if (over) {
    const [a, b] = game.stars.map((x) => x.score);
    title = t(game.winner ? 'winBlue' : 'winRed');
    points = `${a} : ${b}`;
    shareText = t('shareDuel', { winner: title, a, b, url: location.origin + location.pathname });
  }
  $('card-title').textContent = title;
  $('card-why').textContent = why;
  $('card-score').textContent = points;
  $('card').classList.toggle('wide', over && solo);
  const won = over && solo && freshGoals.length && PLANET_ORDER.find((p) => unlockAt(p) > done.size - freshGoals.length && unlockAt(p) <= done.size);
  $('try').hidden = !won;
  if (won) { $('try').textContent = t('tryPlanet', { planet: t(won) }); $('try').dataset.planet = won; }
  $('card-near').textContent = won ? t('unlocked', { planet: t(won) }) : near;
  $('card-goals').replaceChildren(...(over && solo ? runGoals.map((i) => goalItem(i, game)) : []));
  $('card-best').textContent = record;
  $('card-best').className = over && newBest ? 'new' : '';
  $('card-stats').replaceChildren(...stats.flatMap(([key, value]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = t(key); dd.textContent = value;
    return [dt, dd];
  }));
  $('again').textContent = t(!over ? 'resume' : solo ? 'again' : 'rematch');
  $('copy').hidden = !over;
  $('copy').textContent = t('copy');
}

function fillLog() {
  $('log-planets').replaceChildren(...PLANET_ORDER.map((p) => {
    const open = isUnlocked(p, done), stars = starsFor(bests[p]);
    const button = document.createElement('button'), art = document.createElement('canvas');
    const name = document.createElement('strong'), text = document.createElement('span'), rank = document.createElement('span');
    button.className = 'planet';
    button.dataset.planet = p;
    button.disabled = !open;
    button.setAttribute('aria-pressed', String(p === planet));
    art.width = art.height = 102;
    const brush = art.getContext('2d');
    brush.scale(3, 3);
    draw.planet(brush, 34, p);
    name.textContent = t(p);
    text.textContent = t(`${p}Text`);
    rank.textContent = !open ? t('lockedAt', { n: unlockAt(p), have: done.size })
      : `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} ${bests[p] ? t('best', { n: number(bests[p]) }) : ''}`;
    if (open) rank.setAttribute('aria-label', `${t('starsOf', { n: stars })} ${bests[p] ? t('best', { n: number(bests[p]) }) : ''}`);
    button.append(art, name, text, rank);
    button.addEventListener('click', () => { planet = p; store.set('planet', p); refresh(); $('log').querySelector(`[data-planet=${p}]`).focus({ preventScroll: true }); });
    return button;
  }));
  if (done.size === GOALS.length) {
    const li = document.createElement('li');
    li.textContent = t('goalsDone');
    $('log-goals').replaceChildren(li);
  } else $('log-goals').replaceChildren(...activeGoals(done).map((i) => goalItem(i)));
}

function openLog() { logOpen = true; refresh(); $('log').scrollTop = 0; $('close-log').focus({ preventScroll: true }); }
function closeLog() { logOpen = false; refresh(); $('open-log').focus({ preventScroll: true }); }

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
click('solo', startSolo);
click('duel', startDuel);
click('pause', pause);
click('open-log', openLog);
click('try', () => { planet = $('try').dataset.planet; store.set('planet', planet); startSolo(); });
click('close-log', closeLog);
click('again', () => (phase === 'paused' ? resume() : restart()));
click('to-menu', toMenu);
click('copy', copyResult);
click('sound', () => { muted = !muted; store.set('muted', muted ? '1' : '0'); audio.setMuted(muted); refresh(); });
for (const el of document.querySelectorAll('#lang button')) {
  el.addEventListener('click', () => { lang = el.dataset.lang; store.set('lang', lang); refresh(); });
}

// ---- drawing ----
function fit(box) {
  const r = Math.max(60, Math.min(box.width, box.height) / 2 - 6);
  return { x: Math.round(box.left + box.width / 2), y: Math.round(box.top + box.height / 2), r: Math.round(r) };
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
  const base = { w: size.w, h: size.h, hudBottom: hud.bottom, edge: hud.left, column: Math.max(12.5 * rem, hud.width) };
  const place = ({ left, top, width, height }) => Object.assign(info.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: height ? `${height}px` : 'auto' });
  info.hidden = goals.hidden = hint.hidden = false;
  hint.textContent = t('hintStart');
  place({ ...soloLayout({ ...base, textHeight: 0 }).box, height: 0 });
  const layout = soloLayout({ ...base, textHeight: Math.max(info.offsetHeight, 4.4 * rem) });
  place(layout.box);
  arena = layout.view;
  [info.hidden, goals.hidden, hint.hidden, hint.textContent] = was;
}
let arena = { x: 0, y: 0, r: 60 };

function duelLines() {
  if (phase === 'over') return [0, 1].map((i) => [t(game.winner === i ? 'duelWon' : 'duelLost')]);
  if (phase === 'ready') return [0, 1].map((i) => ready[i] ? [t('duelWait')]
    : [coarse ? t('duelTouch') : t('duelKey', { key: 'AL'[i] }), t('duelGoal', { n: DUEL.goal }), t('duelTire')]);
  if (game.sudden) return [[t('duelSudden')], [t('duelSudden')]];
  return [[], []];
}

let shownScore = null;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  if (canvas.clientWidth !== size.w || canvas.clientHeight !== size.h || devicePixelRatio !== size.d) measure();

  if (mode === 'menu') {
    runDemo(dt);
    draw.solo(demo, fit($('slot').getBoundingClientRect()), dt, { rest, demo: true });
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
      rest, frozen, you: phase === 'ready' ? t('you') : '',
    });
    const points = number(game.score);
    if (points !== shownScore) { $('score').textContent = shownScore = points; }
    const rate = t('perSecond', { n: pointsPerSecond(game).toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB', { maximumFractionDigits: 1 }) });
    if ($('rate').textContent !== rate) $('rate').textContent = rate;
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
