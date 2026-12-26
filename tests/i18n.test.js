import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GOALS, PLANET_ORDER } from '../public/js/goals.js';
import { TEXTS, translate } from '../public/js/i18n.js';
import { WORDS, getLang } from '../public/js/series.js';
import { GATE_SKIES } from '../public/js/solo.js';

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');

test('both languages have the same keys and placeholders, none empty', () => {
  assert.deepEqual(Object.keys(TEXTS.de).sort(), Object.keys(TEXTS.en).sort());
  const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort();
  for (const key of Object.keys(TEXTS.en)) {
    assert.ok(TEXTS.en[key].trim() && TEXTS.de[key].trim(), key);
    assert.deepEqual(holes(TEXTS.de[key]), holes(TEXTS.en[key]), key);
  }
});

test('every text used in the page exists, and every text is used', () => {
  const html = read('index.html'), js = read('js/main.js');
  for (const [, key] of html.matchAll(/data-(?:text|label)="(\w+)"/g)) assert.ok(key in TEXTS.en || key in WORDS.en, key);
  for (const [, key] of js.matchAll(/\bt\('(\w+)'/g)) assert.ok(key in TEXTS.en || key in WORDS.en, key);
  const built = [...GOALS.map((_, i) => `goal${i}`), ...PLANET_ORDER.flatMap((p) => [p, `${p}Text`]), ...['twin', 'ice', 'shower', 'giant'].map((k) => `visit_${k}`), ...GATE_SKIES.flatMap((k) => [k, `${k}Text`]), 'calm'];
  for (const key of built) assert.ok(key in TEXTS.en, key);
  for (const key of Object.keys(TEXTS.en)) {
    if (!built.includes(key)) assert.match(html + js, new RegExp(`['"]${key}['"]`), `${key} is never used`);
  }
});

test('German uses real umlauts and informal address', () => {
  const all = Object.values(TEXTS.de).join(' ');
  assert.doesNotMatch(all, /\b(fuer|koennen|zurueck|Koerper|muede|Menue|laesst|haelfte)\b/i);
  assert.doesNotMatch(all, /\b(Ihnen|Ihre?n?|Sie (haben|sind|können))\b/);
});

test('language: the shared choice wins, then the old one of this game, then the browser', () => {
  assert.equal(getLang('de'), 'de');
  assert.equal(getLang('en'), 'en');
  assert.ok(['de', 'en'].includes(getLang('toString')));
  assert.equal(translate('de', 'best', { n: 5 }), 'Rekord: 5');
  assert.equal(translate('en', 'play'), 'Play');
});

test('the page asks no other server for anything', () => {
  for (const file of ['index.html', 'style.css', 'js/main.js', 'js/render.js', 'js/audio.js']) {
    assert.doesNotMatch(read(file).replaceAll('http://www.w3.org/2000/svg', ''), /https?:\/\/(?!rabauer\.dev\/)/, file);
  }
  assert.doesNotMatch(read('index.html'), /(src|href)="\//, 'paths must be relative');
});
