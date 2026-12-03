# PROGRESS

## Milestones (PLAN.md §13)
- [x] 1. Skeleton (build 0.1.0)
- [x] 2. Sol phase (build 0.2.0)
- [x] 3. Colony ships (build 0.3.0)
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

### Milestone 3: colony ships (0.3.0)
- FTL I opens the Fleet tab. A colony ship is paid for when it is ordered (materials and energy; each ship
  ordered costs ×1.015 the one before), the yard builds one at a time (20 s), and a ready ship launches to
  the next site for energy per light-year of the trip. Launching founds the colony and writes the log line
  ("Colony established: Ross 128 b, a twilight world 11 ly from Sol."). Keys C (build) and L (launch).
- 107 real colony sites in `js/data/stars.js`, nearest first: every star system within 20 light-years except
  brown-dwarf-only ones (79 systems), one site per confirmed planet, or one orbital habitat where a system has
  no confirmed planet. Each world's type (`js/data/tiers.js`, the PLAN §3 tiers) comes from its orbit and mass.
  The first site is Proxima Centauri b, the hundredth YZ Canis Minoris (19.5 ly). The first 100 are
  55 orbital habitats, 20 furnace, 13 twilight, 10 ice and 2 arid worlds; the one garden world within 20 ly
  (82 G. Eridani d, 19.7 ly) is site 103, just past the fleet's last colony.
- Each colony makes 500 materials, 150 energy and 40 research per second, times research
  (`js/data/fleet.js`). The header shows Colonies after FTL I.
- 10 fleet technologies after FTL I: Modular Hulls (ships ×0.5), Orbital Drydocks (build time ×0.5),
  Seed Factories (colony output ×2), Fleet Logistics (4 more ships on order), Thin-Shell Warp Bubbles (launch
  energy ×0.5), Autonomous Navigation (ships launch themselves), Courier Network (colony research ×3),
  Colonial Power Grids (colony energy ×3), Hull Assembly Lines (build ×0.5, 5 more on order), Standing Orders
  (the yard orders ships itself). Each automation has a switch on the Fleet tab and runs during catch-up.
- Fleet tab: colonies and their output, the shipyard (ships on order, build time left, hull price) and the dock
  (ships ready, next destination, launch energy), the next five sites, and a fold-out table of colonies founded
  with a count by kind. A dot on the tab when a ship can be built or launched by hand.
- The 100th colony: Self-Sustaining Expansion. Log entry, toast, an interlude panel on Sol, and the Fleet tab
  is gone for good. Stats adds time to 100 colonies, colonies founded, ships built and distance flown.
- Save version 3: fleet (founded, on order, ready, build progress, automation switches), `flags.selfSustaining`
  and the new stats, with a migration from version 2. Loading repairs the fleet counts (never more ships than
  colonies remain).
- `tools/sim.js` plays on to 100 colonies: it launches whatever it can, orders ships unless that delays the
  technology it is saving for (switching Standing Orders off meanwhile, as a player would), and prints every
  tenth colony.
- Tests: 20 unit tests (adds ordering, building and launching, research and automation, the yard limit, the
  v2 → v3 migration, and the sim's 100-colony target); 106 browser checks (adds the Fleet tab, C and L keys,
  automation switches, the 100th colony removing the tab, the interlude after a reload, and no sideways
  scrolling with a fleet save at 1280/720/390 px).

## Next: milestone 4 (expansion engine)
- Start the tier buckets from the 100 founded sites: 55 orbital habitats, 20 furnace, 13 twilight, 10 ice and
  2 arid worlds (count `data/stars.js` types, do not hard-code).
- The fleet already holds everything within 20 ly (79 systems), so the anchor table's first row is 20 ly with
  about 80 systems (PLAN §5, phase C).
- Colony output is 500 materials, 150 energy and 40 research per second per colony (PLAN §4). At 1e8 and more
  colonies that has to become a per-tier yield that shrinks, or the economy explodes; settle it with the sim.
- The Sol tab's interlude panel says the expansion engine "comes in the next build": replace it with the
  Expansion tab.

## Known issues
- None known.

## Balance notes
- Colony ships, `node tools/sim.js` (build 0.3.0). 100 colonies at:
  - **60m 08s** (38m 33s after FTL I): active
  - 62m 47s: casual (2 presses/s, decides every 30 s)
  - 65m 56s: never clicks, decides every minute
  - 89m 20s: never clicks, checks in every 5 minutes
- Active timeline: Modular Hulls 21:58, first colony 22:20, Drydocks 24:32, colony 10 27:07, Seed Factories
  27:48, Fleet Logistics 30:39, colony 20 31:40, Thin-Shell 33:46, colony 30 36:16, Autonomous Navigation 37:16,
  colony 40 39:24, Courier Network 41:57, colony 50 42:33, Colonial Grids 43:49, colony 60 45:46, Assembly
  Lines 46:04, colony 70 49:01, Standing Orders 49:56, colony 80 52:30, colony 90 56:12, colony 100 60:08.
  At 100 colonies: 166k materials/s, 103k energy/s, 50k research/s.
- A colony takes 25–30 s early on (launch energy is the limit) and 16–20 s in the middle stretch.
- Tuning: hull growth ×1.04 made the last 30 colonies crawl, so growth is ×1.015 from a higher first price.
  Fleet technologies that cost large amounts of materials or energy stalled ship orders for minutes, so the
  later ones cost research only.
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
