# CLAUDE.md: Exodus Engine (incremental idle game)

## Start of every session
1. Read `PROGRESS.md` first: what is built, what is next, known issues and balance notes.
2. Read `PLAN.md` (design spec and milestone list, §13) before starting a milestone or a feature.

## Tech rules
- Plain HTML/CSS/JavaScript. **No framework, no build step, no dependencies.** The game must run by
  double-clicking `index.html` (file://): classic `<script>` tags only, no ES modules, no fetch of local files.
  Every script is an IIFE that attaches to the global namespace `globalThis.EE`.
- Numbers are plain JS doubles (PLAN.md §2). Keep every value under about 1e300.
- Game logic (`js/config.js`, `js/data/`, `format.js`, `state.js`, `engine.js`, `save.js`) never touches the DOM,
  so `tools/test.js` and `tools/sim.js` run it in Node. DOM code lives in `ui.js`, `input.js`, `main.js`.
- Content and balance values live in `js/data/*.js`; technical constants in `js/config.js`. Systems read data
  generically: new content is a data entry first. Mark guessed values `(tune)`.
- Real numbers: star and planet counts, distances and region names come from real astronomy (rounded; note the
  estimate in a comment). No aliens and no franchise names or terms.
- Planets and galaxies are tracked as buckets (tier totals, galaxy waves), never individually.
- UI: change only DOM text that changed (the binder in `ui.js`), refresh about 10 times a second, rebuild a view
  only when what it shows changes. Text from saves, imports or the cloud goes in through `textContent`.
- **Whenever the save format changes: bump `VERSION` in `js/state.js` and add a migration** to
  `EE.state.migrations` that upgrades the previous version.

## File map
```
index.html          entry; script order matters (namespace → config → data → format → state → engine → save → cloud → ui → input → main)
css/style.css       one night-sky palette, Jost type
js/config.js        timing, saving and limit constants
js/data/            content and balance: resources, sol (buildings), research (tech tree, branches, repeatables),
                    tiers (world kinds and stages), stars (the real colony sites within 20 ly), fleet (colony ships
                    and the 100-colony milestone), galaxy (the Milky Way's regions, growth rate and colony output),
                    infrastructure (materials-funded growth after the 100th colony), intergalactic (the jumps:
                    universe size, price, seeds, branching, Ark Cores, cosmic structures), ark (the Ark tree)
js/format.js        numbers (named / scientific / engineering), time, %, distance
js/state.js         default state, normalize (validate + repair), migrations, log
js/engine.js        all game math: production, costs, buying, research, colony ships, the expansion and its waves,
                    jumps, the Ark, catch-up
js/save.js          localStorage, export strings, backups
js/cloud.js         cloud saves on claude.ai (per-player db document data/users/<id>/save)
js/ui.js            tabs, views, header, log, toasts
js/input.js         keyboard shortcuts
js/main.js          boot, fixed-step loop, autosave, whole-state replacement
tools/test.js       unit tests (node tools/test.js)
tools/smoke.js      browser checks in headless Chromium (node tools/smoke.js [--shots DIR])
tools/sim.js        pacing bot (node tools/sim.js [--jumps N])
tools/tune.js       prices everything after the 100th colony, the jumps included, from the pacing bot
                    (node tools/tune.js [--write])
```

## Publishing
The playable build is a claude.ai artifact (slug `cea11c52-1be1-478d-8168-105df013f775`), published from these
files with `publish_files` (index.html, css/, js/). It declares the `db` and `user` capabilities for cloud saves.
Republish after each milestone; the `claude.hot` snapshot keeps a player's running game across republishes.

## Git
- Solo project: **all work goes on `main`.** Commit and push directly to `main` (`git push origin main`); do not
  create feature branches or pull requests.

## Workflow
- One milestone at a time; keep the game playable after each change (open index.html, no console errors).
- Before committing: `node tools/test.js` and `node tools/smoke.js` pass. After balance changes run
  `node tools/sim.js` and note the results in PROGRESS.md. After changing anything the expansion's pacing depends
  on (growth, output, the expansion's technologies), rerun `node tools/tune.js --write` first.
- At the end of each session: update `PROGRESS.md` (built, known issues, balance notes) and commit.
