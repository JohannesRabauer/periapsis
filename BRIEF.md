# Periapsis: brief

A body without an engine coasts through space. Hold to switch the central star's gravity on, release to switch it off. That one button is throttle, brake and steering. Touching the star or leaving the arena ends the run.

## The twist: one button moves a whole solar system

Everything you collect becomes a moon that flies on its own path, and every moon obeys the same button.
- With one body you learn the button. With four, every press is right for one moon and wrong for another.
- Points come in per second and rise steeply with the number of bodies in flight, so you always want one more.
- A moon that falls into the star is not simply lost: it pays out its saved-up value and makes the star grow and pull harder. Cash in on purpose, or keep it flying?
- Bodies that touch each other merge or bounce, whichever plays better: decide by prototype. Only the loss of the main body ends the run, and it must be unmistakable which one that is.
- Give the star a character: it is awake when it pulls and dozes when it does not, so the state of the button is always visible.

Use a gentle, capped pull rather than true inverse-square gravity, and show a short predicted path early on that shortens as the score rises.

## Two players

One button each. Two stars, and each player controls the gravity of their own. Comets drift between them, and you pull them into your star. Both pulls act on every comet, so timing against the rival is the whole game. On a phone each player has one half of the screen; on a keyboard one key each.

## Controls

Hold anywhere on screen, a mouse button or Space.

## Main risk

The first minute may feel uncontrollable, and later a safe, dull orbit must not pay. Place pickups so that parking is punished.

## Requirements for every game in this series

**Languages.** German and English, complete: every menu, hint, result, button, aria-label, page title and copied result text. Pick the language from `navigator.language` (German for `de*`, otherwise English), with a visible DE/EN switch that is remembered. Keep all strings in one file with the same keys for both languages, and test that the keys match. German uses informal "du", real umlauts and natural phrasing, not word-for-word translation. German text is longer: check it fits on a phone.

**Devices.** Equally good on phone and desktop. Touch, mouse and keyboard all work. Test 360x640 and 390x844 portrait, 844x390 landscape and 1440x900. No sideways scrolling, no page scroll or zoom while playing, touch targets at least 44 px, respect safe areas.

**Two players.** On one shared device, no server and no accounts. It must work both with two people touching one phone or tablet and with one keyboard on desktop. Single player stays the main mode.

**Feel.** Rules clear within 10 seconds of playing, taught inside the first run rather than by a wall of text. Instant restart. When you lose, it is clear why. Hard to master: skill must beat luck. Best scores kept in localStorage, and the game still runs when storage is blocked.

**Tech.** Plain HTML, CSS and JavaScript modules, no build step and no runtime dependencies, no requests to other servers (no web fonts, no CDN, no tracking). Graphics drawn in code, sound synthesised with WebAudio, with a mute button. Rules live in their own module without DOM access, use a seeded random generator and a fixed time step, so play is identical at 60 and 144 Hz. Runs from any static server, including from a subfolder.

**Look.** Its own distinct art direction that fits this game. Not a generic neon-on-black look, and not a copy of the sister games.

**Accessibility.** Respect `prefers-reduced-motion`, no harsh flashing, never rely on colour alone.

**Tests.** `node --test` for the rules and the translations. Also write simple bots of different skill, and use them to tune: a beginner's run lasts about 30 to 90 seconds, a stronger bot clearly outscores a weaker one, and no bot survives forever with a dull safe strategy. Keep each simulation under about a minute.

## Publishing

The user asked for each game to be published on GitHub Pages by GitHub Actions. Pages is already enabled for this repository, and `.github/workflows/pages.yml` is in place: on a push to `main` it runs `npm test`, and only if that passes it publishes the folder `public/`.
- Everything the browser needs lives in `public/`, with `public/index.html` as the start page. Nothing else gets published, and the site is open to anyone with the link, so keep notes, bots and tests outside it.
- Tests live in `tests/`, and `package.json` has a `test` script running `node --test`.
- The game is served from the subfolder `/periapsis/`, so all paths are relative.
- The first push that contains `public/` starts the pipeline, so push only once the game is playable.
- Address: https://johannesrabauer.github.io/periapsis/

## Done means

- Playable start to finish in one-player and two-player mode, in both languages, checked in a real browser at the sizes above with no console errors
- Tests pass
- `README.md` in English with a German section: what it is, how to play, controls, how to run and test it
- The pipeline has run green and the published page loads and plays
- Committed in sensible steps and pushed to `main` of this repository

Not included unless the user asks: making the repository public (it stays private), a licence, accounts, online play, ads.

Local test server: use port 4174, since sister games are built at the same time on this computer.
