# Exodus Engine — Design & Build Plan

An idle/incremental browser game. Humanity has just cracked faster-than-light travel. There are no aliens: only stars, planets, resources and exponential growth. The player runs a civilization-wide expansion and never picks individual planets.

This document is the spec for Claude Code to build from. Numbers marked *(tune)* are starting values for balancing, not fixed requirements.

**Progress:** see `PROGRESS.md` for what is built, known issues and balance notes.

---

## 1. Design pillars

1. **Real numbers.** Star and planet counts, distances and region names come from real astronomy (rounded). Reaching "30% of the Milky Way" should mean about 45 billion star systems.
2. **No micromanagement after the start.** Individual actions matter only for the first ~100 colonies. After that, the player manages rates, multipliers and research.
3. **Buckets, not simulations.** Each planet tier is one number (`colonized`) with one capacity. Flavor text describes colonies growing and maturing, but the math only multiplies buckets.
4. **Deterministic.** No random events. The same choices always give the same result.
5. **Pure text UI.** Numbers, buttons, tabs and a text log. No canvas map.
6. **Slow burn.** The first intergalactic jump takes several hours to a day with offline progress counted.
7. **One reset.** Intergalactic jumps only add galaxies to the empire and never reset anything. The **Big Bang** is the only prestige reset, and it makes the next universe 1000× bigger.

---

## 2. Tech & architecture

- **Plain HTML + CSS + JavaScript. No framework, no build step, no dependencies.** It must run by double-clicking `index.html` (`file://`), so use classic `<script>` tags, not ES modules. Everything hangs off one global namespace, `window.EE`.
- **Keep logic separate from the DOM.** `engine.js` contains pure functions (`tick(state, dt)`, cost and rate formulas) and never touches the DOM. That lets a Node script (`tools/sim.js`) run the same engine headless for balancing.
- **Numbers:** plain JS doubles, which reach about 1e308. Galaxy counts top out around 1e23. Keep costs and multipliers designed to stay under about 1e300, and add an assert in dev builds. Revisit `break_eternity.js` only if the Big Crunch loop pushes past that.
- **Loop:** simulate at a fixed 20 Hz (`dt` = 0.05 s) and redraw the UI at about 10 Hz (only change text that changed). The loop measures wall-clock time, so a throttled background tab or a sleeping laptop is caught up in bulk (capped like offline time).
- **Hosting:** published as a claude.ai artifact from the files below. There it gets per-player cloud saves (`js/cloud.js`, the artifact's `db` capability under `data/users/<id>/save`) and keeps a running game across republishes (the `claude.hot` snapshot). Opened from disk it uses localStorage only.
- **Optional:** `tools/bundle.js` inlines everything into a single `dist/exodus-engine.html` for sharing.

### File layout
```
exodus-engine/
  index.html
  css/style.css
  js/
    namespace.js        // window.EE = {}
    config.js           // timing, saving and limit constants
    format.js           // number, time, % and distance formatting
    data/resources.js   // the three resources and when each appears
    data/stars.js       // the real colony sites within 20 ly, nearest first (colony-ship phase)
    data/fleet.js       // colony-ship prices, timings, the 100-colony milestone
    data/galaxy.js      // the Milky Way: frontier anchor table (regions), growth rate, colony output
    data/tiers.js       // planet tiers: worlds per system, stages and their yields
    data/sol.js         // Solar System buildings
    data/research.js    // tech tree + repeatables
    data/infrastructure.js // materials-funded growth: Orbital Shipyards, Seed Foundries, von Neumann Fabricators
    data/intergalactic.js // the jumps: universe size, price, seeds, branching, Ark Cores, cosmic structures
    data/ark.js         // prestige (Ark) tree
    data/cosmic.js      // Big Bang (Cosmic Constants) tree
    data/achievements.js
    state.js            // default state, versioning, migrations
    engine.js           // pure game math: tick, rates, costs, prestige
    save.js             // localStorage, export strings, backups
    cloud.js            // cloud saves on claude.ai (per-player db document)
    ui.js               // DOM rendering, tabs, log, tooltips
    input.js            // hotkeys, buy-max
    main.js             // boot, loop
  tools/
    test.js             // unit tests for the DOM-free modules (node --test tools/)
    smoke.js            // browser checks in headless Chromium (node tools/smoke.js)
    sim.js              // headless balance simulator (Node)
    tune.js             // prices the expansion's technologies from sim.js (node tools/tune.js --write)
    bundle.js           // optional single-file build
```

---

## 3. Real-world numbers

All values are rounded from published estimates, with a comment giving the source or estimate next to each. They live in the data file that uses them: `data/galaxy.js` (the galaxy and its regions), `data/tiers.js` (planet tiers), `data/stars.js` (the colony sites).

| Quantity | Value used | Real estimate |
|---|---|---|
| Milky Way stars | 2e11 | 100–400 billion |
| Milky Way star systems | **1.5e11** | ~1/3 of stars are in multiple-star systems |
| Galaxy disc diameter | ~100,000 ly | 87,000–100,000 ly |
| Sun's distance from galactic center | 26,000 ly | ~26,000 ly |
| Local stellar density | 0.004 systems/ly³ | ~0.004 stars/ly³ near the Sun |
| Earth-like planets around Sun-like stars | **3e8** | NASA 2020 (Kepler): ~300 million |
| Habitable-zone rocky planets incl. red dwarfs | **4e10** | up to ~40 billion |

### Planet tiers (fraction per star system *(tune)*)

| # | Tier | Per system | Milky Way total | Real basis |
|---|---|---|---|---|
| 1 | **Garden Worlds** (Earth-like, Sun-like stars) | 0.002 | 3e8 | NASA 300M |
| 2 | **Twilight Worlds** (red-dwarf habitable zone, tidally locked) | 0.265 | ~4e10 | 40B total HZ estimate |
| 3 | **Arid Worlds** (Mars-like) | 0.35 | ~5e10 | rocky planets outside the HZ |
| 4 | **Ice Worlds** (incl. large icy moons) | 0.7 | ~1e11 | |
| 5 | **Furnace Worlds** (Venus-like, hot super-Earths) | 0.35 | ~5e10 | |
| 6 | **Orbital Habitats** (artificial, built from asteroid belts) | 10 | ~1.5e12 | late-game, artificial |

Every tier is open from the hundredth colony, at stage I (§5, phase C): the colony fleet has already settled every kind but garden worlds. Research improves the tiers through their stages (milestone 5).

---

## 4. Resources

| Resource | Source | Main sinks |
|---|---|---|
| **Materials** (metals, minerals) | Sol mines, colonies | Sol buildings, colony ships, infrastructure repeatables (growth rate) |
| **Energy** | Sol solar collectors, colonies, later Dyson swarms | FTL drive upgrades (frontier), terraforming techs |
| **Research** | Sol institutes, colonies | Tech tree, repeatables, the Intergalactic Jump tech |

There is no population resource. *Colonies* is the core count. A flavor-only "population" stat (colonies × an average) can appear on the Stats page.

**Colony output:** a colony at full yield produces `5000 materials/s`, `1500 energy/s`, `400 research/s` *(tune)* × research multipliers (`data/galaxy.js`), times its tier's stage yield. Garden worlds yield 1. Every other tier starts at stage I, 0.1, so a colony-ship colony makes 500 / 150 / 40 (set in milestone 3 so that 100 colonies take about an hour). Output is linear in colonies: about 1e15 materials/s at 70% of the Milky Way, and the costs past FTL II are tuned to it.

---

## 5. Game phases (one run)

### Phase A: Sol (active, about 10–30 min)
- Start on Earth. A **"Mine"** button gives materials per click. Clicking matters only early on.
- Buildings with costs that grow ×1.15 per purchase *(tune)*: Lunar Mines, Asteroid Miners, Mars Outpost, Solar Collectors (energy), Research Institutes (research), plus an automation upgrade that replaces clicking.
- An early research chain leads to **FTL I: "Alcubierre Prototype"**.

### Phase B: Colony ships (active, up to 100 colonies) ✅ built in 0.3.0
- FTL I opens the **Fleet** tab. **Build** orders a colony ship (paid on order in materials + energy, each ship ×1.015 the last *(tune)*); the yard builds one at a time (20 s *(tune)*). **Launch** sends a ready ship to the next site for energy per light-year of the trip, and founds the colony. Keys `C` and `L`.
- Launches go to **real colony sites in distance order**, from `data/stars.js`: every star system within 20 ly except brown-dwarf-only ones (79 systems, source and rules in the file's header). A system with confirmed planets gives one site per planet, the potentially habitable ones first; a system without one gives one orbital habitat. Each site's world type (a §3 tier) comes from its orbit and mass. The order starts Proxima Centauri b, Proxima Centauri d, Alpha Centauri, Barnard's Star d…; colony 100 is YZ Canis Minoris (19.5 ly). Each launch writes a log line ("Colony established: Ross 128 b, a twilight world 11 ly from Sol.").
- The 107 real sites cover all 100 colonies, so no catalog designations were needed.
- Upgrades (10 technologies after FTL I): cheaper ships, faster builds, a longer queue, cheaper launches, more colony output, then automation: Autonomous Navigation launches ready ships and Standing Orders keeps the queue full, each with an on/off switch.
- **At 100 colonies: milestone "Self-Sustaining Expansion."** The Fleet tab is removed for good, a log entry, a toast and a short text interlude mark the moment, and the Expansion engine takes over (Phase C, milestone 4).

### Phase C: Expansion (idle, hours) ✅ the Milky Way built in 0.4.0, its research in 0.5.0
The main loop.

**Frontier (range).** FTL research sets a frontier radius. The number of reachable systems comes from an **anchor table** (`data/galaxy.js`, shared by every galaxy) with named regions (displayed as milestones), using log-log interpolation between anchors. The counts come from a model of the galaxy: a thin and a thick exponential disc (scale length 6,000 ly) set to the census within 20 ly, plus a bulge holding the rest of 1.5e11 systems. The Sun is 26,000 ly from the centre and the disc ends 50,000 ly from it. Milky Way table:

| Radius | Region (displayed) | Reachable systems | Reached by |
|---|---|---|---|
| 20 ly | the Solar Neighborhood | 79 (the systems of `data/stars.js`, all held at 100 colonies) | FTL I |
| 50 ly | Vega, Arcturus and Capella | 1,200 | FTL II |
| 80 ly | the Ursa Major Moving Group | 4,900 | FTL III |
| 153 ly | the Hyades | 34,000 | FTL III |
| 444 ly | the Pleiades | 750,000 | FTL IV |
| 1,344 ly | the Orion Nebula | 1.6e7 | FTL V |
| 3,000 ly | the Orion Arm | 1.2e8 | FTL VI |
| 10,000 ly | the Sagittarius and Perseus Arms | 2.2e9 | FTL VII |
| 20,000 ly | the Galactic Bar | 1.9e10 | FTL VIII |
| 26,000 ly | the Galactic Core | 6.4e10 | FTL VIII |
| 52,000 ly | the far side of the Core | 1.48e11 | FTL IX |
| 76,000 ly | the Far Rim (whole galaxy) | 1.5e11 | FTL IX |

FTL drives I–IX step through these radii: 20, 50, 153, 444, 1,344, 3,000, 10,000, 26,000 and 76,000 ly. FTL II opens at the hundredth colony. Each drive costs research, energy and materials, with energy the largest part. It is priced to become affordable when the frontier before it is about 85% full *(tune)*: `tools/tune.js` sets every price after the hundredth colony by playing the pacing bot. Repeatable Drive Efficiency research stretches the radius between drives, 3% per level up to +30%.

**Galaxy-wave buckets.** Galaxies are grouped into **waves**, one per jump: wave 0 is the Milky Way, wave 1 is Andromeda, wave 2 is the next 3 galaxies, and so on. Each wave is one bucket: `galaxies_w`, `colonized_w,t` per tier. Individual galaxies are never tracked. Every galaxy is Milky Way–sized, so all galaxies share the anchor table below. FTL tech applies to all galaxies at once, since the seed arks carry the current technology.

**Capacity:** for each wave and unlocked tier, `capacity_w,t = galaxies_w × reachableSystems(radius) × perSystem_t`.

**Growth (logistic per wave, bucket math):**
```
C_w     = colonies in wave w (all tiers)
Cap_w   = capacity of wave w over unlocked tiers
dC_w/dt = g × C_w × (1 − C_w / Cap_w)  +  supply × C_older × (1 − C_w / Cap_w)
```
- Each wave grows from its own seed colonies, not from the whole empire's total. Otherwise a jump would fill the new galaxies almost instantly.
- `supply` starts at 0. **Intergalactic Logistics** research and Ark upgrades raise it, so established galaxies speed up new ones. This is the main lever for keeping later jumps from feeling slower. Built in 0.6.0: Intergalactic Logistics (after the first jump) sets supply to 1e-11, one colonist a second for every 100 billion colonies of the older waves, and the Ark's Supply Lines multiply it ×10 a level, up to 5 *(tune)*.
- Within a wave, new colonies are split across unlocked tiers in proportion to each tier's free capacity (`capacity − colonized`).
- `g` is the growth rate: base 0.001/s (6% a minute) *(tune)*. Materials-funded infrastructure (`data/infrastructure.js`) adds to it: Orbital Shipyards +1%, Seed Foundries +1.5% and von Neumann Fabricators +2% each, every piece ×3 the price of the last *(tune)*. Planetary, Climate and Biosphere Engineering each multiply it ×1.1. The pacing bot ends the Milky Way at about ×2.5.
- With no frontier cap, growing from 100 to 1e11 takes about ln(1e9)/g ≈ 6 hours. In practice the frontier is the bottleneck, so research decides the pace. The pacing bot reaches 70% of the Milky Way at about 7.7 h of active play, 8.6 h checking in every 5 minutes (0.5.0; 10.5 h and 11.5 h in 0.4.0, before growth research).
- The engine uses the closed form of the logistic per step, and production during a step uses the average colony count over it, so offline catch-up gives the same result as live play. With supply `a` it is still a logistic, in `u = C + a/g`, with rate `g(Cap + a/g)/Cap` and room `Cap + a/g`, so it keeps a closed form (0.6.0).

**Terraforming = tier stages (flavor over multipliers).** Each non-Garden tier has four research stages that set its yield multiplier:

| Stage | Example (Ice Worlds) | Flavor | Yield |
|---|---|---|---|
| I | "Ice Worlds I: Sealed Outposts" | low-infrastructure colonies that can't grow | 0.10 |
| II | "Ice Worlds II: Subsurface Oceans" | colonies can expand | 0.35 |
| III | "Ice Worlds III: Atmospheric Seeding" | partial terraforming | 0.70 |
| IV | "Ice Worlds IV: Second Earths" | as productive as Earth-like worlds | 1.00 |

Every tier is at stage I from the hundredth colony. Planetary Engineering (after FTL II) opens stage II of every tier, Climate Engineering (after FTL IV) stage III and Biosphere Engineering (after FTL VI) stage IV; each stage is researched per tier and needs the one before (0.5.0). Output is `colonized_t × yield_t`. Individual colonies are never tracked.

### Phase D: Intergalactic Jumps (expansion, no reset)
- Each jump is a research project: **"Seed Ark Wave N"**, made on the Intergalactic tab, which opens with FTL IX (the whole Milky Way in reach). It costs research for every galaxy held, and the price per galaxy rises with every jump *(tune)*:
  `cost_N = c × galaxiesHeld × costGrowth^(N−1)`, ×0.8 for each level of the Ark's Wave Planning
  - `tools/tune.js` sets `c` so the first jump comes about 2 h after 70% of the Milky Way (9h 45m of active play in 0.6.0), and `costGrowth` (×1.248) so the later jumps keep a steady pace while the Ark and the repeatable research raise income.
  - The first plan, about one hour of base output at 70% of every galaxy held with no multipliers, was far too cheap: by then research multiplies a colony's output thousands of times.
  - New waves are about 2/3 of all galaxies held, so most of the income that pays for a jump comes from the wave before it.
- **A jump resets nothing.** It adds a new wave of galaxies, each seeded with `seedColonies` colonies (base 100 per galaxy *(tune)*), and those galaxies start growing.
- **Branching:**
  - Jump 1: Milky Way → **Andromeda** (1 galaxy, always).
  - Jump 2 onward: every galaxy in the newest wave sends out `B` arks, so the new wave has `B × previous wave` galaxies.
  - `B` (the **branching factor**) starts at **3** and goes up through Ark upgrades and Cosmic Constants.
  - Base progression: waves of 1, 1, 3, 9, 27, 81…, holding 1, 2, 5, 14, 41, 122… galaxies in total.
- The final wave is clamped to the galaxies left in the observable universe.
- Each jump grants **Ark Cores**, the currency for the Ark tree (section 9). Ark Cores are kept through jumps and lost only at the Big Bang. `cores = 1 + floor(log10(galaxiesInNewWave + 1) × 2)` *(tune)*: 1, 2, 3, 3, 4, 5, 6… for the base waves.
- Each wave grows by itself (section 4), and **Intergalactic Logistics**, which opens with the first jump, starts the supply from the older waves.

---

## 6. Cosmic structure (milestones by galaxies held)

The player's empire grows through real structures, shown as milestones and log entries. Counts are approximate; real estimates vary widely.

| Galaxies held | Structure reached | Reached at (B = 3) |
|---|---|---|
| 1 | Milky Way | start |
| 2 | Andromeda (M31) | jump 1 |
| ~5 | Andromeda's neighbors (Triangulum M33, M32, M110) | jump 2 (5 held) |
| ~80 | **Local Group** | jump 5 (122) |
| ~1,500 | **Virgo Cluster** (M87, Markarian's Chain) | jump 8 (3,281) |
| ~47,000 | **Local (Virgo) Supercluster** | jump 11 (88,574) |
| ~100,000 | **Laniakea** ("immeasurable heaven", Great Attractor) | jump 12 (265,721) |
| ~1 million | **Pisces–Cetus Supercluster Complex** | jump 14 (2.39 million) |
| ~2e12 | **Observable Universe** (cosmic web, voids, Hubble horizon) | jump 27 |

Built in 0.6.0 (`data/intergalactic.js`): each structure is logged when the galaxies held reach it, and the Intergalactic tab shows the ladder. Galaxies held after jump N at B = 3: 1 + (3^N − 1)/2, so 2, 5, 14, 41, 122, 365, 1,094, 3,281, 9,842, 29,525, 88,574, 265,721…

- **Jumps per universe** at B = 3: about **27**. At B = 4: about 21. At B = 5: about 18. The pacing bot buys Ark Fleet Size twice and reaches the observable universe in 24 jumps.
- **Galaxy names:** use real names for the early waves (Andromeda, then Triangulum and its neighbors, then other Local Group members). After that, waves are described by structure ("Seed Ark Wave 5: 81 galaxies out toward the Virgo Cluster"). Every galaxy is Milky Way–sized for the math (1.5e11 systems) regardless of its real size.
- **Universe size** at the start: `universeGalaxies = 2e12` (the 2016 Hubble-based estimate). It grows ×1000 with each Big Bang (section 7).

## 7. Big Crunch → Big Bang (the only reset)
- **Unlock:** hold every galaxy in the current observable universe and colonize 70% of it (matching the jump rule). That unlocks **Big Crunch**.
- **Reset:** a text ending sequence plays, then the Big Bang resets everything: resources, colonies, waves, research, Ark Cores and the Ark tree. You start again on Earth in the Milky Way.
- **The universe expands ×1000:** `universeGalaxies = 2e12 × 1000^cycles` (2e12 → 2e15 → 2e18…). At B = 3 each cycle needs about log₃(1000) ≈ 6.3 more jumps than the last, so branching upgrades from Cosmic Constants matter more and more.
- **Reward:** **Singularity Points** (scaling with the log of colonies at the crunch). They are spent on **Cosmic Constants**, permanent upgrades flavored as fine-tuning physics:
  - "Gravitational Constant: +X% growth"
  - "Fine-Structure: research ×2"
  - "Inflation: start each cycle at FTL III"
  - "Dark Energy: +1 branching factor"
  - "Planck Efficiency: Ark Core gain ×"
- The loop has no end. Doubles hold until roughly cycle 90, so no special number library is needed. Add an assert anyway.

---

## 8. Research (`data/research.js`) ✅ built in 0.5.0; Intergalactic Logistics in 0.6.0

Tech tree with branches, plus repeatables:

- **Propulsion:** FTL I–IX (frontier radius), Intergalactic Logistics (supply); repeatable Drive Efficiency.
- **Planetology:** tier stages I–IV for Twilight, Arid, Ice, Furnace; Orbital Habitats I–IV.
- **Industry:** materials multipliers; unlocks for infrastructure repeatables (growth `g`).
- **Energy:** Fusion → Antimatter → Dyson Swarms (big energy multiplier) → Stellar Lifting.
- **Science:** research multipliers; Galactic Archive Network.
- The jumps are not technologies: they are made on the Intergalactic tab (section 5 D). Intergalactic Logistics (supply) opens with the first jump.
- **Repeatables:** each resource +10% per level (×1.5 the price per level *(tune)*), Drive Efficiency +3% range per level (×4, up to 10 levels). Growth comes from the infrastructure (Phase C) instead of a growth repeatable.

Each tech needs a cost, prerequisites, effect, one or two lines of flavor text, and a branch. Data-driven: the UI renders the tree straight from the data file.

## 9. Ark tree (prestige upgrades, `data/ark.js`) ✅ built in 0.6.0

Bought with Ark Cores earned at each jump. Kept for the rest of the cycle and lost at the Big Bang. Built, with the price of the first level and its growth per level *(tune)*:
- **Ark Fleet Size:** +1 branching factor per level (3 → 4 → 5…). The most important upgrade: 8 Cores, ×3.
- **Seed Ark Cargo:** seed colonies ×10 per level (100 → 1,000 → … → 1 million), 4 levels: 1 Core, ×2.
- **Supply Lines:** `supply` ×10 per level, 5 levels, once **Intergalactic Logistics** (research) has started it: 2, ×2.
- **Ark Workshops:** everything produced ×2 per level: 1, ×2.5.
- **Seed Banks:** growth `g` +25% per level, multiplying the rest: 2, ×2.
- **Wave Planning:** jump research ×0.8 per level, 5 levels: 2, ×2.
- **Long Watch:** offline cap +4 h per level, 6 levels: 1, ×2.
- **Autonomous Builders:** infrastructure builds itself, as Max all does: 3, with a switch.
- **Standing Ark Orders:** the next wave launches as soon as it can be afforded: 5, with a switch.
- Repeatable research is not automated: research is what the jumps cost.

## 10. Achievements (`data/achievements.js`)
Each gives a small permanent multiplier (e.g. +1% to all production, multiplicative across achievements) and survives every reset. Examples:
- First Light (first colony), Centaurian (Alpha Centauri), Self-Sustaining (100 colonies)
- Bubble Burst (frontier past 50 ly), Armed (Orion Arm), Heart of the Galaxy (Core)
- One in a Million, One in a Billion (colonies)
- Second Earths (any tier at stage IV), Full House (all tiers at stage IV)
- Seventy Percent, Whole Galaxy (100% of the Milky Way)
- First Jump, Andromeda Arrives, Laniakea ("immeasurable heaven"), Let There Be Light (first Big Bang)
- Speed-runs: jump within N hours

---

## 11. UI (pure text)

- **Top bar:** Materials / Energy / Research with per-second rates, total colonies, galaxies held, % of the observable universe, current cosmic structure.
- **Tabs:** Sol → Fleet (removed at 100) → Expansion → Intergalactic (from FTL IX) → Research → Ark (from the first jump) → Cosmos (after the first Big Bang) → Achievements → Stats → Settings. Tabs appear as they unlock, and wrap onto a second row on a phone.
- **Expansion tab:** frontier radius and region (per galaxy), reachable systems, and a table of tiers (stage, colonized/capacity, yield, output). A wave table (wave #, galaxies, % colonized, growth/s). Growth rate and time-to-capacity estimate. Built in 0.4.0 (the wave table in 0.6.0):
  - colonies, growth per second and the share of the Milky Way settled
  - the frontier: radius, systems in reach, room, % filled, growth per minute, time until it is nearly full, the next drive
  - worlds by tier: stage, yield, colonies of room
  - the regions ladder, with the drive that reaches each region
- **Intergalactic tab** (from FTL IX): next jump cost and progress, branching factor, next wave size, structure milestones reached. Built in 0.6.0:
  - galaxies held, the structure reached and the share of the observable universe
  - the next wave: where it goes, its galaxies and seed colonies, its Ark Cores, the price and when it is affordable, Jump (J twice)
  - the seed arks: jumps made, the newest wave's share settled, branching, seed colonies, supply, the price per galaxy and its growth
  - the structures ladder
- **Ark tab** (from the first jump, 0.6.0): Ark Cores, the Ark tree with levels, effects and prices, and the automation switches.
- **Log panel:** a stream of flavor text lines (new colonies by name early on, milestones, regions reached, techs finished).
- Tooltips on every number showing how it is calculated (base × multipliers).
- Clean monospace or sci-fi-terminal styling. Readable on mobile widths too.

### Number formatting (`format.js`)
- Below 1,000: plain, floored to 2 / 1 / 0 decimals by size, so a display never shows more than the player has.
- 1,000 to 999,999: grouped integers ("12,345").
- 1 million to 1e18: named words: million, billion, trillion, quadrillion (e.g. "312.4 billion").
- 1e18 and up: scientific ("4.21e21").
- Settings: named+scientific (default), always scientific, engineering.
- Distances: ly → kly → Mly → Gly, with whole light-years grouped inside a galaxy ("26,000 ly", up to 99,999 ly).

## 12. Quality-of-life systems
- **Offline progress:** on load, compute the time since the last save and simulate it. The logistic model has a closed form per segment, so use it, or step in about 1,000 chunks. Base offline cap is 12 h *(tune)*, extendable with the Ark tree. Show a "While you were away" summary.
- **Save:** autosave to localStorage every 10 s (setting: 10/30/60 s), and when the tab is hidden or closed. The state has a `version` field and a migration list; unknown or wrongly typed fields are repaired on load. A damaged save is kept in the backup slot instead of being lost.
- **Cloud save** (claude.ai only): written every 60 s while visible and when hidden. On load, a cloud save newer than the local one wins, with its offline time simulated.
- **Export/import:** `EXODUS:` + base64-encoded JSON, with copy and paste buttons. Validated before applying. The replaced game goes to a backup slot with a Restore button; Erase progress needs RESET typed.
- **Stats page:** colonies per tier, galaxies held, waves, % of universe, lifetime totals, time played (this cycle / total), jumps, Big Bangs, fastest jump.
- **Buy max / hotkeys:** buy-1 / buy-10 / buy-max toggle. Keys: `M` mine, `1–9` switch tabs, `B` buy the most of every structure ("Max all"; there is no selected item in a text UI), `C` build a colony ship and `L` launch (until 100 colonies), `J` jump (with confirm), `S` save.
- **Settings:** notation, autosave interval, confirm dialogs on/off, hard reset (typed confirm).

---

## 13. Build order (milestones for Claude Code)

Each milestone should be playable and committed before moving on.

1. ✅ **Skeleton:** namespace, state, fixed-step loop, save/load and export/import, `format.js` with unit tests (a small `tools/test.js` in Node). *Done when:* a counter ticks, survives a reload, and exports/imports. Also built: cloud saves, backups, offline catch-up (12 h cap), the Mine button and M/S/1–9 keys, and `tools/smoke.js`.
2. ✅ **Sol phase:** Mine button, Sol buildings with growing costs, buy-max, first research chain up to FTL I. *Done when:* FTL I can be reached in about 10–30 min of play. Built: 8 structures, 19 technologies, buy modes ×1/×10/Max, Max all (B key), Research tab, and the pacing bot `tools/sim.js` (FTL I at about 22 min active, 45 min checking in every 5 min).
3. ✅ **Colony ships:** build and launch, the named-star list, log, upgrades, the 100-colony milestone that removes the panel. Built: the Fleet tab (shipyard, dock, next sites, colonies founded), 107 real sites within 20 ly, 10 fleet technologies with launch and build automation, the Self-Sustaining Expansion interlude, save version 3, and the sim played to 100 colonies (about 60 min active, 90 min checking in every 5 min).
4. ✅ **Expansion engine:** anchor tables and interpolation, tiers, capacity, logistic growth, Expansion tab. Extend `tools/sim.js` (written in milestone 2 for the Sol phase) to the galaxy. Built:
   - the Milky Way's anchor table (12 real regions from a galaxy model)
   - tier buckets seeded from the fleet's colonies, all at stage I
   - closed-form logistic growth (exact over catch-up)
   - FTL II–IX
   - the Expansion tab
   - estimates that count on growth
   - save version 4
   - the sim played to 70% of the Milky Way (about 10.5 h active, 11.5 h checking in every 5 min)
5. ✅ **Research tree:** all branches, tier stages I–IV, repeatables, infrastructure repeatables, data-driven rendering. Built:
   - five branches and 70 technologies (66 one-time, 4 repeatable), with Engineering technologies opening terraforming stages II–IV for every kind of world
   - three kinds of infrastructure that raise growth, bought with materials on the Expansion tab
   - Drive Efficiency and the three output repeatables, with the ×1 / ×10 / Max switch
   - a Research tab grouped by branch, with locked technologies and what they need
   - save version 5
   - `tools/tune.js`, which prices the expansion from the pacing bot: 70% of the Milky Way at about 7.7 h active, 8.6 h checking in every 5 min
6. ✅ **Intergalactic Jumps:** galaxy waves, the jump cost formula, branching factor, Ark Cores and Ark tree, structure milestones, Intergalactic tab. No reset logic is needed here. Built:
   - jumps from FTL IX: Andromeda, then B arks from every galaxy of the newest wave, priced per galaxy held and ×1.248 per jump, clamped at the observable universe
   - waves that grow in closed form with supply from the older waves (Intergalactic Logistics, after the first jump)
   - 9 real cosmic structures, logged as they are reached
   - the Ark tree: 9 upgrades, with automation of infrastructure and jumps
   - the Intergalactic and Ark tabs, the wave table, the galaxies in the header, the J key
   - save version 6
   - the pacing bot and `tools/tune.js` extended to the jumps: first jump at about 9.7 h active (10.7 h checking in every 5 min), then a jump every 1.5–4 h, the observable universe at about 66 h
7. **QoL:** offline progress plus summary, stats, achievements, hotkeys, settings, tooltips.
8. **Big Crunch / Big Bang:** full reset, universe ×1000, ending text, Singularity Points, Cosmic Constants.
9. **Balancing pass:** use `tools/sim.js` with a simple greedy "bot" (always buy the cheapest useful upgrade) to measure time to 100 colonies, to first jump, to each later jump, and to the Big Crunch. Targets *(tune)*:
   - Sol phase: 10–30 min
   - 100 colonies: about 1 h
   - **First jump (Andromeda): 8–20 h of combined active and offline time**
   - Later jumps: roughly flat time per jump (around 6–16 h), with Ark upgrades and supply offsetting the growing jump costs.
   - First Big Bang: about 27 jumps, so roughly **2–4 weeks**. Later cycles take a similar real time despite the 1000× bigger universe, thanks to Cosmic Constants.
10. **Polish:** styling, flavor text, optional single-file bundle.

---

## 14. Open decisions (defaulted; change if desired)
- Exact tier fractions and yields (section 3) are gameplay estimates built on the real numbers.
- Jump cost is research per galaxy held, ×1.248 per jump, set by the pacing bot (section 5 D). It could be a lifetime-research requirement instead.
- The Sol and colony-ship phases happen once per Big Bang cycle. A Cosmic Constant could let later cycles skip them.
- Each wave grows from its own seeds, with an upgradable `supply` term from older galaxies. This keeps every jump an hours-long climb instead of an instant fill.
- Every galaxy is Milky Way–sized (1.5e11 systems), and real galaxy names are flavor only.
- Big Crunch: hold all galaxies in the observable universe and colonize 70% of it.
