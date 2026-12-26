// Shared parts of the ten paper games. Identical in every repository: do not edit per game.
// All games are served from one address, so language and sound carry over between them.

const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* storage blocked: keep going */ } };

/** Language shared by all games. `own` is what this game saved before it joined the series. */
export function getLang(own) {
  const saved = read('series.lang') ?? own;
  if (saved === 'de' || saved === 'en') return saved;
  return (navigator.language || 'en').toLowerCase().startsWith('de') ? 'de' : 'en';
}
export const setLang = lang => write('series.lang', lang);
/** Mute shared by all games. */
export const getMuted = own => { const saved = read('series.mute'); return saved === null ? Boolean(own) : saved === '1'; };
export const setMuted = muted => write('series.mute', muted ? '1' : '0');

/** The same words in every game. Use these instead of own versions. */
export const WORDS = {
  de: { play: 'Spielen', two: 'Zu zweit', daily: 'Tagesrunde', goals: 'Ziele', help: "So geht's", again: 'Nochmal', menu: 'Menü', resume: 'Weiter', pause: 'Pause',
    score: 'Punkte', best: 'Rekord', newBest: 'Neuer Rekord', copy: 'Ergebnis kopieren', copied: 'Kopiert', soundOn: 'Ton an', soundOff: 'Ton aus', more: 'Mehr Spiele', close: 'Schließen', player1: 'Spieler 1', player2: 'Spieler 2' },
  en: { play: 'Play', two: 'Two players', daily: 'Daily run', goals: 'Goals', help: 'How to play', again: 'Play again', menu: 'Menu', resume: 'Resume', pause: 'Pause',
    score: 'Score', best: 'Best', newBest: 'New best', copy: 'Copy result', copied: 'Copied', soundOn: 'Sound on', soundOff: 'Sound off', more: 'More games', close: 'Close', player1: 'Player 1', player2: 'Player 2' },
};

const icon = body => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const ICONS = {
  pause: icon('<path d="M8 5v14M16 5v14" stroke-width="4"/>'),
  play: icon('<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>'),
  soundOn: icon('<path d="M4 9.5v5h3.5L12 19V5L7.500 9.500z" fill="currentColor"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18.300 6.500a8 8 0 0 1 0 11"/>'),
  soundOff: icon('<path d="M4 9.5v5h3.5L12 19V5L7.500 9.500z" fill="currentColor"/><path d="M16 9.500l5 5M21 9.500l-5 5"/>'),
  close: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
  player1: icon('<circle cx="12" cy="12" r="7" fill="#c8324f" stroke="#2b1b33"/>'),
  player2: icon('<path d="M12 3.500l8.500 8.500-8.500 8.500L3.500 12z" fill="#1f6f96" stroke="#2b1b33"/>'),
};

const tile = (ground, body) => `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="1.500" y="1.500" width="45" height="45" rx="9" fill="${ground}" stroke="#2b1b33" stroke-width="3"/><g stroke="#2b1b33" stroke-width="2.500" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
export const GAMES = [
  { id: 'twang', name: 'Twang', de: 'Gummibänder machen Musik', en: 'Rubber bands make music',
    art: tile('#f5c13d', '<path d="M12 33L15 14L34 12L37 31L24 37z" fill="#f08aa5" stroke="#c8324f" stroke-width="3"/>' + [[12, 33], [15, 14], [34, 12], [37, 31], [24, 37]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.400" fill="#2b1b33"/>`).join('')) },
  { id: 'matador', name: 'Matador', de: 'Rot ist nasse Farbe', en: 'Red is wet paint',
    art: tile('#f1dfb8', '<path d="M12 18C5 16 6 9 9 7c0 5 4 6 8 7M36 18c7-2 6-9 3-11 0 5-4 6-8 7" fill="#fff6e0"/><path d="M14 14h20l-2 17c-1 9-15 9-16 0z" fill="#8fa9b3"/><path d="M14 14h20l-1 8c-5 5-8-1-11 2-3 2-6 0-7-2z" fill="#c8324f"/><ellipse cx="24" cy="34" rx="6.500" ry="4.500" fill="#f3b8ae"/><path d="M21.500 34h.1M26.500 34h.1M20 25.500h.1M28 25.500h.1" stroke-width="3.500"/>') },
  { id: 'lag', name: 'Lag', de: 'Befehle brauchen Zeit', en: 'Orders take time',
    art: tile('#e0a03a', '<path d="M8 25a10 10 0 0 0 14 14z" fill="#fff6e0"/><path d="M15 32l5-5"/><path d="M23 24l3-3M29 18l3-3" stroke-dasharray=".1 5" stroke-width="4"/><path d="M39 9l-3 11-8-8z" fill="#c8324f"/>') },
  { id: 'periapsis', name: 'Periapsis', de: 'Ein Knopf, viele Monde', en: 'One button, many moons',
    art: tile('#a9c6cc', '<ellipse cx="24" cy="25" rx="18" ry="9" fill="none" transform="rotate(-20 24 25)"/><circle cx="24" cy="25" r="8.500" fill="#d9593a"/><path d="M20 24.500q1.500 1.500 3 0M26 24.500q1.500 1.500 3 0" stroke-width="2"/><circle cx="39" cy="16" r="3.600" fill="#fff6e0"/>') },
  { id: 'powder-trail', name: 'Powder Trail', de: 'Reite deine Explosionen', en: 'Ride your own explosions',
    art: tile('#2f4a7a', '<path d="M9 38Q18 38 20 30T30 20" fill="none" stroke="#f5c13d" stroke-dasharray=".1 6" stroke-width="4.500"/><path d="M33 6l2.500 6 6-2-2 6 5 3-5.500 2.500 1 6-5.500-3-4 4-.500-6-6-1 4-4.500-3-5.500 6 .800z" fill="#f07a3c"/>') },
  { id: 'fighter-kite', name: 'Fighter Kite', de: 'Drachenduell im Gewitter', en: 'A kite duel in a storm',
    art: tile('#8fb7b5', '<path d="M27 6l12 12-14 12L15 16z" fill="#fff6e0"/><path d="M27 6l12 12-14 12z" fill="#c8324f"/><path d="M25 30c-1 5-8 3-9 8s-5 3-6 4" fill="none"/><path d="M12 8l-5 8h5l-3 7" fill="none" stroke="#f5c13d" stroke-width="3.500"/>') },
  { id: 'figure-eight', name: 'Figure Eight', de: 'Der Teich hat zwei Seiten', en: 'The pond has two sides',
    art: tile('#dfeaf0', '<path d="M24 24c-13-6-10-16 0-16s13 10 0 16-15 17 0 17 14-11 0-17z" fill="none" stroke="#1f4f8f" stroke-width="4"/><path d="M19 24l3-4 5 1 2 4-4 3-5-1z" fill="#1f4f8f"/>') },
  { id: 'same-sheep', name: 'Same Sheep', de: 'Der Schatten verrät den Wolf', en: 'The shadow gives the wolf away',
    art: tile('#b9c98a', '<path d="M22 38l6-14 2-9 4 5 7-3-2 8 4 5-6 2-3 6z" fill="#2b1b33"/><path d="M12 32v5M22 32v5"/><path d="M9 28c-4-3-1-8 3-7 1-5 8-5 10-1 5-1 6 6 2 8 0 5-13 6-15 0z" fill="#fff6e0"/><circle cx="25" cy="23" r="3.500" fill="#2b1b33"/>') },
  { id: 'time-loan', name: 'Time Loan', de: 'Wirf deine Schulden', en: 'Throw your debt',
    art: tile('#a9cbb0', '<path d="M14 13l-4-5M34 13l4-5M15 37l-4 4M33 37l4 4"/><circle cx="24" cy="25" r="14" fill="#fff6e0"/><path d="M24 25V11a14 14 0 0 1 14 14z" fill="#c8324f"/><path d="M24 15v10l6 5" fill="none"/>') },
  { id: 'swapfall', name: 'Swapfall', de: 'Du bist der Hut', en: 'You are the hat',
    art: tile('#5f9c86', '<path d="M14 32l-1-20q11-4 22 0l-1 20z" fill="#3f63c8"/><path d="M13.700 26q10 3 20.600 0V31q-10 3-20.300 0z" fill="#f5c13d"/><ellipse cx="24" cy="34" rx="18" ry="5" fill="#3f63c8"/><circle cx="20" cy="19" r="3" fill="#fff6e0"/><circle cx="28" cy="19" r="3" fill="#fff6e0"/>') },
];

/** Age rating (required by § 5c JMStV) with its main reasons, set by the provider. Changes in a game may need a new rating. */
const RATINGS = {
  twang: [6, 'Zeitdruck', 'time pressure'], lag: [6, 'Zeitdruck', 'time pressure'], periapsis: [6, 'Zeitdruck', 'time pressure'],
  'figure-eight': [6, 'Zeitdruck', 'time pressure'], 'fighter-kite': [6, 'Zeitdruck', 'time pressure'], 'same-sheep': [6, 'Zeitdruck', 'time pressure'],
  matador: [6, 'Zeitdruck, Slapstick-Gewalt', 'time pressure, slapstick violence'], swapfall: [6, 'Slapstick-Gewalt', 'slapstick violence'],
  'time-loan': [6, 'Zeitdruck, Comic-Gewalt', 'time pressure, cartoon violence'], 'powder-trail': [6, 'Zeitdruck, Comic-Explosionen', 'time pressure, cartoon explosions'],
  dibs: [12, 'Gewalt, Blut (abschaltbar)', 'violence, blood (can be turned off)'],
};
const LEGAL = 'https://rabauer.dev/';
/** `<gs-legal game="lag">` on the start screen: rating, Impressum and privacy. The style sheet shows the page's language. */
if (globalThis.customElements && !customElements.get('gs-legal')) customElements.define('gs-legal', class extends HTMLElement {
  connectedCallback() {
    const [age, de, en] = RATINGS[this.getAttribute('game')];
    const line = (lang, rating, by, privacy) => `<span lang="${lang}"><b>${rating}</b> ${by} <a href="${LEGAL}impressum/" target="_blank" rel="noopener">Impressum</a> <a href="${LEGAL}datenschutz/" target="_blank" rel="noopener">${privacy}</a></span>`;
    this.innerHTML = line('de', `Ab ${age} Jahren`, `${de} (Einstufung durch Anbieter)`, 'Datenschutz') + line('en', `Ages ${age}+`, `${en} (rated by the provider)`, 'Privacy');
    // The links are not part of the game: keep taps and Enter away from its controls.
    for (const type of ['pointerdown', 'touchstart', 'mousedown', 'click']) this.addEventListener(type, e => e.stopPropagation(), { passive: true });
    this.addEventListener('keydown', e => { if (e.key === 'Enter') e.stopPropagation(); });
  }
});

/** Opens the shared "More games" card. `lang` is 'de' or 'en', `current` the id of this game. */
export function openMoreGames(current, lang) {
  const words = WORDS[lang], back = document.activeElement, box = document.createElement('div');
  box.className = 'gs gs-dialog';
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', words.more);
  box.innerHTML = `<div class="gs-card wide"><h2 class="gs-title">${words.more}</h2><div class="gs-games">${GAMES.filter(g => g.id !== current)
    .map(g => `<a class="gs-game" href="../${g.id}/">${g.art}<div><b>${g.name}</b><span>${g[lang]}</span></div></a>`).join('')}</div><button class="gs-btn" type="button">${words.close}</button></div>`;
  const close = () => { box.remove(); back?.focus?.({ preventScroll: true }); };
  box.addEventListener('click', e => { if (e.target === box || e.target.closest('button')) close(); });
  // Keep keys away from the game below, and keep Tab inside the card.
  box.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { close(); return; }
    if (e.key !== 'Tab') return;
    const all = [...box.querySelectorAll('a, button')], first = all[0], last = all.at(-1);
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  document.body.append(box);
  box.querySelector('a').focus({ preventScroll: true });
  return close;
}
