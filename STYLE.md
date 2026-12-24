# One look for all ten games

Ten different worlds in one picture-book: everything looks cut from printed paper, with a dark ink outline. The **scene** belongs to the game (its place, palette and creatures stay as they are). The **frame** belongs to the series: menus, buttons, HUD, hints, results, wording. Someone who knows one game finds their way in all the others at once.

`series.css` and `series.js` are identical in every repository. Never edit them per game; if something is missing, add it in the game's own stylesheet and report it.

## Frame

- **Fonts:** the two stacks from `series.css`: slab serif for title, main button and numbers, humanist sans for the rest. No other fonts. Nothing below 14 px.
- **Ink:** `#2b1b33` for every interface outline and text. Interface outlines are 3 px.
- **Cards:** menu, pause, help, goals and results sit on a cream paper card (`gs-card`) over the live scene. No dark, glassy or see-through panels.
- **Accent:** each game picks one accent from its scene for the main button, by setting `--gs-accent`.
- **Menu, in this order:** title, one-line tagline, game choices if any (kite, hat, dog...), `Spielen`, then `Zu zweit` and `Tagesrunde`, then `Ziele` and `So geht's`, further modes, and at the bottom DE/EN, sound, `Mehr Spiele`.
- **Title:** the game's name set in `gs-title`. It may carry one small drawing from the game, but no special lettering. Names are the same in both languages, only the tagline is translated.
- **In play:** score top left with lives or energy next to it, pause and sound top right as icon buttons, one hint at a time as `gs-hint` at the bottom centre, never over the action. On dark scenes numbers may be cream.
- **Results, in this order:** what happened in one sentence, score, record or gap to it, what you nearly had, progress on goals, then `Nochmal` as the main button, `Menü` and `Ergebnis kopieren`.
- **Two players:** player 1 is raspberry with a round mark, player 2 is blue with a diamond, on the left/bottom and right/top. Where a game's figures have other colours, add the marks.
- **Wording:** take shared words from `WORDS`.
- **Language and sound:** use `getLang`, `setLang`, `getMuted`, `setMuted`, so the choice carries over to the other games. Pass the game's old saved value so nobody loses their setting.
- **More games:** a button that calls `openMoreGames(id, lang)`.

## Scene

- Flat shapes with a dark ink outline of even weight, one light direction (top left), one flat shadow. No glow, blur, neon, or photo-like shading. Soft light is fine where it is a rule of the game (moonlight, charge).
- Slight paper character: tiny irregularities, a quiet print pattern. Never noisy behind moving things.
- Figures have faces or clear gestures and react: they look, duck, celebrate, get dizzy.
- Motion is snappy with a little overshoot. Big moments get a short freeze and shake.

## Language

- German: informal "du", short, natural and lively, as a native speaker would say it, with real umlauts and correct quotation marks. No word-for-word translations, no anglicisms where a good German word exists. English: equally natural, not translated German.
- One term per thing, everywhere. Hints say what to do, not what the system does.
