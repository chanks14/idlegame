# PROGRESS

## Milestones (PLAN.md §13)
- [x] 1. Skeleton (build 0.1.0)
- [x] 2. Sol phase (build 0.2.0)
- [x] 3. Colony ships (build 0.3.0)
- [x] 4. Expansion engine (build 0.4.0)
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

### Milestone 4: expansion engine (0.4.0)
- The hundredth colony opens the expansion. The Milky Way is one wave of colony buckets, one per kind of world,
  seeded from the fleet's colonies (55 habitats, 20 furnace, 13 twilight, 10 ice, 2 arid, counted from
  `data/stars.js`). Every kind is open at stage I.
- `js/data/galaxy.js`: the anchor table, 12 regions from 20 ly to 76,000 ly. Each row has a distance, star
  systems within it and a description. The rows are:
  - the Solar Neighborhood, 79 systems
  - Vega, Arcturus and Capella
  - the Ursa Major Moving Group
  - the Hyades
  - the Pleiades
  - the Orion Nebula
  - the Orion Arm
  - the Sagittarius and Perseus Arms
  - the Galactic Bar
  - the Galactic Core
  - the far side of the Core
  - the Far Rim, 1.5e11 systems

  Counts come from a galaxy model fitted to the 20 ly census: a thin disc and a thick disc, both exponential
  (scale length 6,000 ly), plus a bulge holding the rest. The Sun sits 26,000 ly from the centre. Between rows
  the count is interpolated on a log-log scale.
- Room for each kind = galaxies × star systems within the frontier × worlds per system (`data/tiers.js`).
  - Colonies grow logistically: g = 0.001/s, 6% a minute, slowing as the room fills.
  - The engine uses the closed form per step. New colonies go to each kind in proportion to its free room.
  - Production during a step uses the average colony count over the step. One 30-minute step matches 36,000
    small steps, so offline catch-up is exact.
- Colony output: a colony at full yield makes 5,000 materials, 1,500 energy and 400 research per second, times
  research. Each kind's stage sets its yield: garden worlds 1, every other kind 0.1 at stage I. The fleet's
  colonies therefore make what they did in 0.3.0. Stage names for I–IV are in `data/tiers.js`. Their research
  comes in milestone 5.
- FTL drives II–IX (8 technologies, 37 in all) move the frontier through the regions:
  - FTL II opens at the hundredth colony and reaches 50 ly. Research says so beforehand.
  - The later drives reach 153, 444, 1,344, 3,000, 10,000, 26,000 and 76,000 ly.
  - Each drive costs research, energy and materials. Energy is the largest part.
  - Each drive logs where the frontier reached, for example "The frontier reaches the Galactic Core, 26,000 ly
    from Sol, past the Galactic Bar: 64 billion star systems in reach."
  - The log also marks every power of ten from 1,000 colonies and 1%, 10%, 50% and 99% of the Milky Way.
- Expansion tab (in the Fleet tab's place):
  - colonies, growth per second and the share of the Milky Way settled
  - the frontier: distance, star systems in reach, room, % filled, growth per minute, time until it is nearly
    full, and the next drive
  - a note pointing to Research when the frontier is full
  - worlds by kind, with their stage, yield and room
  - the regions on the way out, with the drive that reaches each and the frontier marked
  - the interlude until FTL II, and a panel once the whole galaxy is in reach

  The header shows colonies and colonies per second. Stats shows colonies, share settled and the frontier.
- Every "affordable in" estimate counts on the colonies still to come. It solves the logistic integral, so
  saving up for a drive shows the real wait.
- Save version 4: `expansion.waves` ([{ galaxies, colonies by kind }]). The migration from version 3 seeds the
  Milky Way from the fleet's colonies. Loading repairs bad waves, drops them before the hundredth colony, and
  reseeds when nothing usable is left.
- `tools/sim.js` plays on until 70% of the Milky Way. It prints each drive, each power of ten and each share
  of the galaxy (`--fleet` stops at the hundredth colony). The drives' costs were tuned with it.
- Tests: 28 unit tests and 137 browser checks.
  - New unit tests: the anchor table and interpolation; the seeded galaxy and its room; logistic growth in one
    step vs many, against the closed form; the frontier and its log lines; growth milestones; growth-aware
    estimates against a simulation; the v3 → v4 migration and wave repair; the sim's galaxy target.
  - New browser checks: the Expansion tab replacing the Fleet tab; FTL II from Research; the full-frontier note;
    the last drive; Stats; no sideways scrolling on the Expansion and Research tabs at 1280/720/390 px with a
    four-hour save.

## Next: milestone 5 (research tree)
- Tier stages II–IV: names and yields (0.35 / 0.70 / 1.00) are already in `data/tiers.js`. `engine.yieldOf(t)`
  reads stage I, so it must read the researched stage instead. Raising yields multiplies all colony output (up
  to ×10), so the drives' costs (tuned for stage I) need the sim again.
- Growth: `mods().growth` multiplies g (it is 1 now) and is ready for growth research and infrastructure
  repeatables. Drive Efficiency adds a share of radius between drives: `frontier()` is the largest
  `frontier` effect today.
- After the hundredth colony, Sol's structures barely matter (colonies make thousands of times more). Their
  costs or a late Sol multiplier could keep them worth a look.
- The jump (milestone 6) uses `galaxyRoom()` and `colonyTotal()`. Waves already carry `galaxies`.

## Known issues
- None known.

## Balance notes
- Expansion, `node tools/sim.js` (build 0.4.0). 70% of the Milky Way (the first jump's bar, PLAN §5 D) at:
  - **10h 36m**: active (4 presses/s until Autonomous Mining, decides every second)
  - 10h 41m: casual (2 presses/s, decides every 30 s)
  - 10h 45m: never clicks, decides every minute
  - 11h 24m: never clicks, checks in every 5 minutes
  - 21h 19m: checks in once an hour (FTL I at 5h 00m, 100 colonies at 7h 14m)
- Active timeline:

  | Time | Event | Time | Event |
  |---|---|---|---|
  | 1h 00m | 100 colonies | 6h 38m | FTL VI |
  | 1h 11m | FTL II | 7h 29m | 1 billion |
  | 1h 41m | 1,000 colonies | 7h 36m | FTL VII |
  | 2h 39m | 10,000 | 8h 20m | 10 billion |
  | 2h 45m | FTL III | 8h 40m | 1% of the galaxy |
  | 3h 26m | 100,000 | 8h 50m | FTL VIII |
  | 4h 06m | FTL IV | 9h 18m | 100 billion |
  | 4h 27m | 1 million | 9h 30m | 10% |
  | 5h 23m | FTL V | 10h 11m | FTL IX |
  | 5h 29m | 10 million | 10h 22m | 50% |
  | 6h 19m | 100 million | 10h 27m | 1 trillion |
  |  |  | 10h 36m | 70% |

  At 70%: 1.53 quadrillion materials/s, 1.10 quadrillion energy/s, 589 trillion research/s. The largest
  cost, FTL IX's energy, is 1e18.
- Each drive is priced to become affordable when its frontier is about 80% full, so a player does not wait at
  a full frontier. Drives come about every 1–1.5 hours.
- Tuning notes:
  - With g = 0.002, the frontier filled in minutes and each drive took 45–60 minutes of waiting at a full
    frontier, so g is now 0.001.
  - Output is linear in colonies, with no shrinking yield. The costs grow with it, and the numbers stay far
    below 1e300.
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
