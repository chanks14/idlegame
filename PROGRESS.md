# PROGRESS

## Milestones (PLAN.md §13)
- [x] 1. Skeleton (build 0.1.0)
- [x] 2. Sol phase (build 0.2.0)
- [x] 3. Colony ships (build 0.3.0)
- [x] 4. Expansion engine (build 0.4.0)
- [x] 5. Research tree (build 0.5.0)
- [x] 6. Intergalactic jumps (build 0.6.0)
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

### Milestone 5: research tree (0.5.0)
- Five branches in `js/data/research.js`: Propulsion, Planetology, Industry, Energy and Science. Every technology
  has one, and the Research tab groups by them. 70 technologies in all: 66 researched once, 4 repeatable.
- After the hundredth colony, besides the drives:
  - Planetology: Planetary Engineering (after FTL II), Climate Engineering (after FTL IV) and Biosphere
    Engineering (after FTL VI). Each speeds the colonies' spread ×1.1 and opens the next terraforming stage of
    every kind of world: stages II–IV (yields 0.35, 0.70, 1.00), 15 technologies, each needing the stage before.
  - Industry: Distributed Shipbuilding, Automated Seed Foundries and Self-Replicating Machines open the three
    kinds of infrastructure; Orbital Smelting (materials ×2) and Molecular Assembly (×3).
  - Energy: Antimatter Factories (×2), Dyson Swarms (×5), Stellar Lifting (energy and materials ×2).
  - Science: Colonial Universities (×2), Machine Scientists (×2), Galactic Archive Network (×3).
- Repeatable research, open from FTL II, stored as levels:
  - Drive Efficiency: the frontier reaches 3% further per level, up to 10 levels (+30%), ×4 the price per level.
    It stretches the radius between drives, so the regions and star counts follow it.
  - Industrial Automation, Power Distribution and Automated Laboratories: +10% materials, energy or research
    per level (the levels add up), ×1.5 the price per level, no maximum.
- Infrastructure (`js/data/infrastructure.js`), bought with materials like Sol's structures (×3 the price per
  piece): Orbital Shipyards (+1% growth each), Seed Foundries (+1.5%) and von Neumann Fabricators (+2%). The
  shares add up and multiply g with the Engineering technologies. The first of each writes a log line.
- Engine: a kind of world yields its researched stage; `mods()` gathers growth, range and the output pools;
  `levelPlan()` prices one press of a repeatable in the buy mode (×1, ×10, Max).
- Research tab:
  - each technology shows its branch; the available ones are sorted by price
  - a Repeatable section: level, the next level's effect and the total so far, the shared ×1 / ×10 / Max
    switch, Maxed at the cap
  - a fold-out Locked list, by branch, saying what each technology needs ("Needs FTL IV: Horizon Steering")
  - the Researched list by branch
  - the tab's dot ignores repeatable levels, since one is nearly always affordable

  Effect text is written from the data, for example "Each orbital habitat makes 35% of a full colony's output".
- Expansion tab: an Infrastructure ledger (count, growth each and in total, cost, Buy, the buy modes, Max all;
  the B key buys infrastructure on this tab). The frontier table adds Drive Efficiency's range, the growth
  multiplier and the top growth rate. The worlds table shows each kind's stage and yield.
- Stats counts one-time technologies and, separately, levels of repeatable research.
- Save version 5: `levels`; infrastructure counts live with the structures in `buildings`. The migration from
  version 4 starts both empty. Loading drops unknown ids and caps levels at their maximum.
- `tools/sim.js`: after the hundredth colony the bot researches every technology it can afford, then buys
  repeatable levels and infrastructure one at a time while a purchase brings its goal (the open technology it can
  afford soonest) closer or leaves it where it was, taking the one that brings it closest. It decides every 5 s.
- `tools/tune.js` (new) prices everything after the hundredth colony from the bot. It plays from each drive to
  the next and bisects the price, then writes the costs into the data files with `--write` (see the balance
  notes below).
- Tests: 32 unit tests and 153 browser checks.
  - New unit tests: terraforming stages and yields; repeatable levels, prices and the cap; infrastructure and
    growth research; the v4 → v5 migration and level repair; the sim's expansion target (6–10 h, every drive
    from FTL III at 75–95% full, everything researched, Drive Efficiency maxed, growth more than doubled, and
    within 12 h checking in every 5 minutes).
  - New browser checks: branch tags, ×10 research up to Maxed, the totals, the locked list's needs, the
    researched list by branch, the dot and repeatable levels, stage text, the stretched frontier, the growth
    rows, the infrastructure ledger and the B key on the Expansion tab.
  - The browser checks now seed a save from another local page before opening the game. A save written by an
    init script sometimes came up empty after a reload in headless Chromium, so the reload checks failed in some
    runs (milestone 4's too).

### Milestone 6: intergalactic jumps (0.6.0)
- FTL IX (the whole Milky Way in reach) opens the Intergalactic tab. A jump is paid for in research, resets
  nothing and adds a wave of galaxies (`js/data/intergalactic.js`):
  - Seed Ark Wave 1 goes to Andromeda (2.5 million ly). After that, every galaxy of the newest wave sends B arks
    (the branching factor, 3), so the base waves are 1, 3, 9, 27, 81… galaxies. The last wave stops at the
    observable universe, 2 trillion galaxies.
  - The first three waves have real destinations (Andromeda; Triangulum, M32 and M110; nine more galaxies of the
    Local Group, from the Magellanic Clouds to WLM). Later waves are named by the structure they settle in
    ("Seed Ark Wave 5: 81 galaxies out toward the Virgo Cluster, 100 colonies founded in each. +4 Ark Cores.").
  - Each galaxy of a new wave gets 100 seed colonies, spread over the kinds of world by room.
  - Price: 5.9e21 research for every galaxy held, ×1.248 for every jump already made (`tools/tune.js`).
  - Ark Cores: 1 + floor(log10(galaxies in the wave + 1) × 2), so 1, 2, 3, 3, 4, 5, 6… for the base waves.
  - Nine real cosmic structures, each logged when the galaxies held reach it: the Milky Way, Andromeda,
    Andromeda's neighbors (5), the Local Group (80), the Virgo Cluster (1,500), the Local Supercluster (47,000),
    Laniakea (100,000), the Pisces–Cetus Supercluster Complex (about a million) and the observable universe.
- Waves grow by themselves: dC/dt = (gC + a)(1 − C/K) per wave, where a is the supply from the older waves.
  It keeps a closed form (a logistic in C + a/g), so a step of any length is exact, offline included.
  Production, estimates ("affordable in"), "nearly full in" and the logs all work over every wave.
  The share logs (1%, 10%, 50%, 99%) still count the Milky Way only.
- Intergalactic Logistics (Propulsion, opens with the first jump) starts the supply: older waves send the newer
  ones a colonist a second for every 100 billion colonies they hold.
- The Ark tree (`js/data/ark.js`), bought with Ark Cores and kept from jump to jump:
  - Seed Ark Cargo: seed colonies ×10 a level (4 levels)
  - Ark Workshops: everything produced ×2 a level
  - Seed Banks: growth +25% a level, on top of the rest
  - Supply Lines: supply ×10 a level (5 levels, after Intergalactic Logistics)
  - Wave Planning: jump research ×0.8 a level (5 levels)
  - Ark Fleet Size: one more ark from each galaxy of the newest wave (branching +1)
  - Long Watch: the offline cap +4 hours a level (6 levels)
  - Autonomous Builders: infrastructure builds itself, as Max all does
  - Standing Ark Orders: each wave launches as soon as its research is paid for

  The two automations have switches on the Ark tab and run in catch-up too. Repeatable research is not
  automated, since research is what the jumps cost.
- UI:
  - Intergalactic tab (between Expansion and Research):
    - galaxies held, the structure reached and the share of the observable universe
    - the next wave: where it goes, its galaxies, seed colonies and Ark Cores, the price, when it is affordable,
      and Jump
    - the seed-ark numbers: jumps, the newest wave's share settled, branching, seeds, supply, the price per
      galaxy and its growth
    - the structures ladder
    - an introduction before the first jump, and a dot on the tab when a jump is ready (unless Standing Ark
      Orders will make it)
  - Ark tab (after Research, from the first jump): Ark Cores, the tree with levels, effects, totals and prices,
    and the automation switches.
  - The Expansion tab adds a wave table: each wave's galaxies, destination, colonies, growth and share settled.
  - The header shows galaxies held and the structure reached. Stats adds galaxies held, the share of the
    observable universe, jumps, time to the first jump, the fastest jump and Ark Cores earned.
  - J twice (within 2 s) makes the jump; Research points to the next wave.
  - With seven tabs, the tab bar wraps onto a second row on a phone, and the tabs' key hints are hidden below
    900 px. Before this, tabs could shrink into each other on a narrow screen.
- Save version 6: `ark` (cores, earned, levels, switches), `flags.intergalactic` (from the waves) and the jump
  stats; the migration from version 5 starts them empty. Loading caps the waves at the observable universe and
  each wave's colonies at its room, drops unknown Ark ids and caps levels at their maximum.
- `tools/sim.js --jumps N` plays on through N jumps (or to the observable universe). The bot treats the jump as
  one more goal, researches Intergalactic Logistics, and spends Ark Cores (automation first, then the cheapest
  upgrade it can use). It prints each jump and the gaps between them.
- `tools/tune.js` also prices the jumps:
  - the first jump's price per galaxy, so the jump comes 2 hours after 70% of the Milky Way
  - Intergalactic Logistics: 10% of that in research, plus energy in proportion to income
  - the price growth per jump, bisected until the later half of the gaps matches the earlier half
- Tests: 39 unit tests and 189 browser checks.
  - New unit tests: the jump and Ark data; jumps (sizes, prices, Ark Cores, log lines, structures, stats, the
    universe); wave growth with supply against Runge–Kutta; the Ark's effects, prices, limits and automation;
    estimates over several waves against play; the share logs per Milky Way; the v5 → v6 migration and repairs;
    the sim's jump pacing.
  - New browser checks:
    - the Intergalactic tab at FTL IX, J twice, the toast and log, and the header
    - the Ark tab: Buy, Owned, the switches, and Standing Ark Orders jumping by itself
    - the wave table, Stats, Research and Settings
    - a reload
    - at 1280, 720 and 390 px with a six-jump save: no sideways scrolling, and all seven tabs showing without
      overlap

## Next: milestone 7 (quality of life)
- The offline summary should count what the automation did while away: jumps (Standing Ark Orders) and
  infrastructure bought. Catch-up runs the Ark's automation, and Long Watch raises the cap (`offlineCap()`).
- Achievements (PLAN §10) such as First Jump, Andromeda Arrives and Laniakea can hang on `stats.firstJumpAt`,
  the waves and `structureOf()`.
- Tooltips on numbers: `mods()` gathers every multiplier. The Ark's output and growth are separate pools
  (Seed Banks multiplies all other growth).
- Number keys move when the Intergalactic (3) and Ark (5) tabs appear; the Settings line lists the keys.
- After the hundredth colony Sol's structures barely matter (colonies make thousands of times more). Their
  costs or a late Sol multiplier could keep them worth a look.

## Known issues
- Later jumps come every 1.5–4 hours, and the observable universe is held after about 66 hours of play. The
  PLAN's targets are 6–16 hours a jump and 2–4 weeks to the first Big Bang (balancing pass, milestone 9).
- Once the observable universe is held there is nothing left to do until the Big Crunch (milestone 8).

## Balance notes
- Intergalactic jumps, `node tools/sim.js --jumps 99` (build 0.6.0). 70% of the Milky Way at 7h 43m and 99% at
  8h 08m, as in 0.5.0. Then:

  | Jump | Time | Gap | Galaxies held | Jump | Time | Gap | Galaxies held |
  |---|---|---|---|---|---|---|---|
  | 1 | 9h 45m | | 2 | 13 | 38h 40m | 2h 01m | 797,162 |
  | 2 | 13h 23m | 3h 38m | 5 | 14 | 40h 38m | 1h 58m | 2.39 million |
  | 3 | 16h 03m | 2h 39m | 14 | 15 | 42h 56m | 2h 18m | 8.77 million |
  | 4 | 18h 51m | 2h 47m | 41 | 16 | 44h 32m | 1h 35m | 34.3 million |
  | 5 | 21h 54m | 3h 03m | 122 | 17 | 46h 19m | 1h 46m | 136 million |
  | 6 | 23h 50m | 1h 55m | 365 | 18 | 48h 20m | 2h 01m | 545 million |
  | 7 | 25h 58m | 2h 07m | 1,094 | 19 | 50h 19m | 1h 58m | 2.18 billion |
  | 8 | 28h 12m | 2h 14m | 3,281 | 20 | 52h 38m | 2h 19m | 10.3 billion |
  | 9 | 30h 40m | 2h 27m | 9,842 | 21 | 55h 24m | 2h 45m | 51.2 billion |
  | 10 | 33h 04m | 2h 23m | 29,525 | 22 | 58h 39m | 3h 14m | 255 billion |
  | 11 | 34h 44m | 1h 40m | 88,574 | 23 | 62h 27m | 3h 48m | 1.28 trillion |
  | 12 | 36h 38m | 1h 53m | 265,721 | 24 | 66h 09m | 3h 42m | 2 trillion |

  - The first jump comes 2h 02m after 70% of the Milky Way, inside the PLAN's 8–20 h. Checking in every
    5 minutes: 70% at 8h 35m, the first jump at 10h 40m, the observable universe at 67h 24m (the jumps are
    automatic by then).
  - The bot buys Seed Ark Cargo 4, Ark Workshops 4, Seed Banks 5, Supply Lines 5, Wave Planning 5, Ark Fleet
    Size 2 and both automations: 291 Ark Cores earned, 24 unspent. Branching ends at 5, so 24 jumps instead of
    the 27 of B = 3. At the end, growth is ×10, research and the Ark multiply output about 2,800 / 4,700 / 6,100
    times (materials, energy, research), and Wave Planning makes the jump price per galaxy ×0.33.
  - Prices from `node tools/tune.js --write` (about 4 minutes): 5.9e21 research per galaxy held, ×1.248 per
    jump (the later half of the gaps ×1.01 the earlier half); Intergalactic Logistics 5.9e20 research and
    1.6e21 energy.
- Tuning notes:
  - With the price in proportion to the galaxies held alone, the gaps collapsed from 2h 19m to about 10
    minutes, and the observable universe came at 23 h: the Ark's seeds, supply and branching fill each wave
    faster, so income outgrows the price. Hence the price growth per jump.
  - The PLAN's first formula (an hour of base output at 70% of every galaxy held, no multipliers) prices the
    first jump at 1.8e18 research, about 3 seconds of income at 70%.
  - Longer gaps (the PLAN's 6–16 h) need a higher price per galaxy with the same growth per jump, which also
    moves the first jump later. Left for the balancing pass, once the Big Bang (milestone 8) sets what a cycle
    should take.
- Research tree, `node tools/sim.js` (build 0.5.0). 70% of the Milky Way at:
  - **7h 43m**: active (4 presses/s until Autonomous Mining, decides every second)
  - 7h 48m: casual (2 presses/s, decides every 30 s)
  - 7h 52m: never clicks, decides every minute
  - 8h 35m: never clicks, checks in every 5 minutes
  - 20h 03m: checks in once an hour (FTL I at 5h 00m, 100 colonies at 7h 14m)
- Active timeline (FTL I at 21m 37s and 100 colonies at 1h 00m, as in 0.3.0):

  | Time | Event | Time | Event |
  |---|---|---|---|
  | 1h 11m | FTL II | 5h 57m | FTL VI |
  | 1h 41m | 1,000 colonies | 6h 10m | 1 billion |
  | 2h 32m | 10,000 | 6h 28m | FTL VII |
  | 2h 52m | FTL III | 6h 41m | 10 billion |
  | 3h 22m | 100,000 | 6h 46m | 1% of the galaxy |
  | 4h 07m | FTL IV | 7h 05m | FTL VIII |
  | 4h 15m | 1 million | 7h 10m | 100 billion |
  | 4h 53m | 10 million | 7h 15m | 10% |
  | 5h 08m | FTL V | 7h 38m | FTL IX, 50% |
  | 5h 31m | 100 million | 7h 40m | 1 trillion |
  |  |  | 7h 43m | 70% |

  At 70%: 1.45e18 materials/s, 1.74e18 energy/s, 558 quadrillion research/s. The largest cost, FTL IX's energy,
  is 8.1e20. By then growth is ×2.53 (27 shipyards, 22 seed foundries, 15 fabricators and the three Engineering
  technologies), each output repeatable is at about 69 levels, and research multiplies output ×95 materials,
  ×158 energy and ×190 research. Drive Efficiency gets its first level at 2h 29m and its tenth at 5h 15m.
- Prices come from `node tools/tune.js --write` (about 40 s):
  - FTL II becomes affordable 11 minutes after the hundredth colony. Each later drive becomes affordable when
    the frontier before it is 85% full (the bot measured 85.0–85.7%), so nobody waits long at a full frontier.
    The gaps between drives: 101, 75, 61, 49, 31, 37 and 33 minutes.
  - A drive costs research, energy and half as much materials, each in proportion to the bot's income when it
    buys it.
  - Every other technology costs a share (`ANCHOR` in the tuner) of the drive after the one that opens it, for
    example stage II of the habitats 30% of FTL III and Distributed Shipbuilding 1%. For repeatable research and
    infrastructure the share sets the price of the first level or piece.
- Tuning notes:
  - With each drive priced by how full the frontier is, growth sets the pace of the expansion: growth research
    and infrastructure (×2.5 by the end) are what make it shorter than in 0.4.0 (10h 36m). Stages and output
    multipliers raise income, but each drive's price follows the income when it is bought.
  - Checking in every 5 minutes, the drives come at 86–91% full; once an hour, the frontier is full (99%)
    before each drive.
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
