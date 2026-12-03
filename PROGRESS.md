# PROGRESS

## Milestones (PLAN.md §13)
- [x] 1. Skeleton (build 0.1.0)
- [x] 2. Sol phase (build 0.2.0)
- [ ] 3. Colony ships
- [ ] 4. Expansion engine; extend `tools/sim.js` to the galaxy
- [ ] 5. Research tree
- [ ] 6. Intergalactic jumps
- [ ] 7. Quality of life (offline summary, achievements, tooltips)
- [ ] 8. Big Crunch / Big Bang
- [ ] 9. Balancing pass
- [ ] 10. Polish

## Log
### Milestone 1: skeleton (0.1.0)
- Global namespace `EE`, classic scripts, runs from file://. Engine, state, format and save are DOM-free.
- Fixed 20 Hz simulation measured from wall-clock time; gaps over 10 s (background tab, sleep) are simulated in
  bulk with the offline cap (12 h).
- State is plain JSON with `version`, `normalize()` (repairs missing or wrongly typed fields, drops unknown ones)
  and a migration table.
- Saves: localStorage autosave (10/30/60 s), save on hide/close, export string (`EXODUS:` + base64 JSON),
  import (also raw JSON), backup slot with Restore, Erase progress behind typed RESET, damaged saves kept as
  backup.
- Cloud saves on claude.ai: one private document per player; the newer of cloud and local wins at boot.
- Number formats: named (to quadrillion, then scientific), scientific, engineering; time, %, distance helpers.
- Earth: 1 material/s, Mine button (+1), keys M / S / 1–9, Stats and Settings tabs, log.

### Milestone 2: Sol phase (0.2.0)
- Eight Sol structures in `js/data/sol.js` (Mining Drones, Research Institute, Solar Collector, Lunar Mine,
  Mars Outpost, Fusion Reactor, Asteroid Miner, Lagrange Laboratory). Costs grow ×1.15 per purchase.
  The starting ones appear when half affordable; the rest are unlocked by research.
- 19 technologies in `js/data/research.js`, ending in FTL I: Alcubierre Prototype. Effects are data
  (unlock, mult, mine, minePct, autoMine, flag) and the Research tab writes their text from the data.
- Sol tab: materials headline, Mine (its yield and auto-presses shown), a ledger of structures (count, output
  each and in total, cost with what is short in amber, time until affordable, Buy), buy modes ×1 / ×10 / Max
  (stored in the save), Max all and the B key (buys greedily across every structure).
- Research tab (appears with the first institute): available technologies with effect, cost and time until
  affordable; a dot on the tab when one is affordable; a count of locked ones; researched ones in a fold-out list.
- FTL I sets `flags.ftl1`, writes the log, shows a completion panel on Sol and Research ("colony ships come in
  the next build") and records the time in Stats. Stats also counts structures built and technologies researched.
- Save version 2: buildings, techs, seen, flags, buy mode; migration from version 1 (Earth tab → Sol tab).
- `tools/sim.js`: the pacing bot. It researches whatever it can afford, picks the nearest technology as its goal,
  then buys the structure with the best time-to-afford plus payback that does not delay that goal (it saves up
  for a better structure instead of buying worse ones). Prints the timeline with production after each technology.
- Tests: data cross-references, costs and Max, visibility, research effects and the FTL I flag, Max all, the
  v1 → v2 migration, and the sim's 10–30 minute target (16 unit tests); 73 browser checks including buy modes,
  B key, focus kept on Buy when the list grows, Research tab and FTL I, and no sideways scrolling at 1280/720/390
  px with a mid-game save.

## Known issues
- None known.

## Balance notes
- Sol phase, `node tools/sim.js` (build 0.2.0). FTL I reached at:
  - **21m 35s**: active (4 presses/s until Autonomous Mining, decides every second)
  - 24m 00s: casual (2 presses/s, decides every 30 s)
  - 28m 00s: never clicks, decides every minute
  - 45m 00s: never clicks, checks in every 5 minutes
- Active timeline: Drill Heads 0:25, Orbital Solar 0:43, Lunar Return 1:58, Autonomous Mining 2:59, Open Data
  4:05, Mars Direct 5:24, Fusion 9:06, Asteroid Capture 11:40, Lagrange 15:08, Warp Theory 16:58, Exotic Matter
  18:09, FTL I 21:35. At FTL I: 37k materials/s, 6.6k energy/s, 2.4k research/s.
- The last stretch (exotic matter → FTL I, about 3.5 min) is saving up for FTL I's 6 million materials and
  1 million energy; the bot buys nothing in that time.
- Lagrange Laboratories are bought only 1–4 times before FTL I; they matter more once the colony phase needs research.
- First tuning found the economy stalls when energy is scarce (lunar mines and Mars outposts wait on it) and when
  a player never saves for a better tier; cheaper energy and stronger mid tiers fixed it.
