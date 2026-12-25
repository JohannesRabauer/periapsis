# Periapsis

One button moves a whole sky. A gravity game for one or two players, in German and English, for phone and desktop.

**Play:** https://johannesrabauer.github.io/periapsis/

You are a small planet without an engine. Hold, and the star wakes up and pulls. Let go, and it dozes off while you glide straight on. That one button is throttle, brake and steering.

![Periapsis: the star pulls comets and moons across a paper sky](docs/screenshots/play.webp)

<p align="center">
  <img src="docs/screenshots/menu.webp" height="200" alt="Start screen">
  <img src="docs/screenshots/two-players.webp" height="200" alt="Two players on one device">
  <img src="docs/screenshots/phone.webp" height="200" alt="On a phone, in German">
</p>

## How to play

- **Catch comets.** Each one gives you momentum and becomes a moon.
- **Every moon obeys the same button.** Moons start out moving outwards when you move inwards, so one press rarely suits everybody.
- **More bodies, far more points.** Points per second are the number of bodies in flight, squared.
- **The number on a moon** is what the star pays when it eats that moon. A yellow number means: hold now and it drops. Several moons in quick succession multiply. The star then grows and pulls harder. A moon that leaves the sky pays nothing.
- **Moons that touch** merge and add up their numbers. Touch a moon yourself and it gets fresh momentum.
- **Watch your momentum.** It is the red ring around you. Below half of it you sink fast, so parking does not pay.
- **Visitors** bring twin comets, showers, giants and ice. Steer ice into the star to shrink it, and stay clear of it yourself.
- **Periapsis:** swing closely past the star for extra points.
- **Two gates** open after about 45 seconds in a sky, one further in, one further out. Each leads to a different sky with its own rule: comet showers, giant comets, ice, a bouncy rim or a feast. The old star pays for all the moons you bring, as one chain, and a fresh star takes over. Every further sky is harder.
- **Second chance:** the first time you touch the star or cross the rim, you are thrown back. The second time ends the run.
- **Goals** unlock seven more planets, each with its own rules and best score. You choose one in the menu.
- **Daily run:** the same planet, sky and seed for everyone that day.

### Two players

Each player owns a star. Both pulls act on every comet, so time yours against your rival's. A comet is worth 1 point, a crowned comet 3, and a thorn costs 1 and stuns your star. Stars get tired from pulling and need to doze. First to 10 wins; after 100 seconds the next lead does.

## Controls

| | One player | Two players |
|---|---|---|
| Touch | Hold anywhere | Hold your half of the screen |
| Keyboard | Space (or Enter, arrow up) | A for red, L for blue |
| Mouse | Hold the button | |
| Pause | P or Esc | P or Esc |

On an upright phone the players sit opposite each other, and the upper half is turned round for the second player.

## Run and test

There is no build step and there are no dependencies. You need Node 22 or newer for the local server and the tests.

```
npm start        # http://localhost:4174
npm test         # rules, translations and balance
npm run bots     # how simulated players of different skill fare
```

| Path | What |
|---|---|
| `public/` | The published game |
| `public/js/solo.js`, `duel.js` | Rules, without DOM, seeded, fixed step of 1/120 s |
| `public/js/goals.js` | Goals, planets to unlock, stars |
| `public/js/i18n.js` | All texts in both languages |
| `public/series.css`, `public/js/series.js` | Look and words shared by all ten games, see `STYLE.md`. Do not edit here |
| `tools/bots.js` | Simulated players for tests and tuning |
| `tests/` | Tests |

A push to `main` runs the tests and, if they pass, publishes `public/` to GitHub Pages.

---

# Periapsis (Deutsch)

Ein Knopf bewegt den ganzen Himmel. Ein Schwerkraftspiel für eine Person oder zwei, auf Deutsch und Englisch, für Handy und Desktop.

**Spielen:** https://johannesrabauer.github.io/periapsis/

Du bist ein kleiner Planet ohne Antrieb. Hältst du den Knopf, wacht der Stern auf und zieht dich an. Lässt du los, döst er ein und du gleitest geradeaus weiter.

## So geht's

- **Fang Kometen.** Jeder gibt dir Schwung und wird zu deinem Mond.
- **Alle Monde hören auf denselben Knopf.** Was dir hilft, schadet oft einem Mond.
- **Mehr Körper, viel mehr Punkte.** Pro Sekunde gibt es die Zahl der fliegenden Körper im Quadrat.
- **Die Zahl am Mond** bekommst du, wenn der Stern ihn frisst. Ist sie gelb, dann halte jetzt, und er fällt hinein. Mehrere Monde kurz nacheinander zählen mehrfach. Dafür wächst der Stern und zieht stärker. Fliegt ein Mond aus dem Himmel, gibt es nichts.
- **Berühren sich zwei Monde**, verschmelzen sie und ihre Zahlen werden addiert. Berührst du selbst einen Mond, bekommt er neuen Schwung.
- **Achte auf deinen Schwung.** Ihn zeigt der rote Ring. Unter der Hälfte sinkst du schnell, Parken lohnt sich also nicht.
- **Besucher** bringen Zwillingskometen, Schauer, Riesen und Eis. Lenk Eis in den Stern, dann schrumpft er. Bleib selbst weg davon.
- **Periapsis:** Flieg ganz knapp am Stern vorbei, das gibt Extrapunkte.
- **Zwei Tore** öffnen sich nach etwa 45 Sekunden in einem Himmel, eins weiter innen, eins weiter außen. Jedes führt in einen anderen Himmel mit eigener Regel: Kometenschauer, Riesenkometen, Eis, ein federnder Rand oder ein Festmahl. Für alle Monde, die du mitbringst, gibt es auf einen Schlag Punkte, und ein frischer Stern übernimmt. Jeder weitere Himmel ist schwerer.
- **Zweite Chance:** Beim ersten Absturz wirst du zurückgeworfen, erst der zweite beendet den Flug.
- **Ziele** schalten sieben weitere Planeten frei, jeder mit eigenen Regeln und eigenem Rekord. Du wählst sie im Menü.
- **Tagesrunde:** An einem Tag fliegen alle mit demselben Planeten im selben Himmel.

**Zu zweit:** Jeder hat einen Stern, und beide ziehen an allen Kometen. Komet +1, Krone +3, Dorn −1. Sterne werden müde und müssen dösen. Wer zuerst 10 Punkte hat, gewinnt.

**Steuerung:** Allein irgendwo auf den Bildschirm tippen und halten, Maustaste oder Leertaste. Zu zweit hält jeder seine Bildschirmhälfte oder die Taste A (Rot) und L (Blau). Pause mit P oder Esc.

**Starten und testen:** `npm start` startet das Spiel unter http://localhost:4174, `npm test` prüft Regeln, Texte und Spielbalance.

## Licence / Lizenz

[MIT](LICENSE) © 2026 Johannes Rabauer
