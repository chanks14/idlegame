// Exodus Engine: technologies (PLAN.md §8): the Sol chain that ends in FTL I, the colony-ship phase
// (data/fleet.js), then the research of the expansion: FTL drives that carry the frontier across the
// galaxy (data/galaxy.js), terraforming stages for each kind of world (data/tiers.js), multipliers,
// infrastructure (data/infrastructure.js) and repeatable research.
//
// branch:  one of EE.data.branches, for the Research tab
// needs:   technologies that must be researched first
// needsFlag: a story flag that must be set first (selfSustaining: the hundredth colony; intergalactic: the
//          first intergalactic jump)
// cost:    paid once (tune); for repeatable research, the price of the first level
// repeat:  { cost, max? } repeatable research: each level costs ×cost the one before, up to max levels
// effects: unlock     { building }            makes a building or a kind of infrastructure available
//          mult       { building | resource, x } multiplies a building's or a resource's output
//          mult       { resource, pct }       repeatable: +pct output per level (levels add up)
//          mine       { x }                   multiplies what one press of Mine yields
//          minePct    { pct }                 each press also yields pct × materials per second
//          autoMine   { perSecond }           Mine presses itself this many times a second
//          flag       { id, text }            sets state.flags[id] (story milestones); text describes it
//          colony     { x, resource? }        multiplies colony output (one resource, or all of it)
//          hull | build | launch { x }        multiplies the price of a ship, its time in the yard, or
//                                             the energy to launch it
//          queue      { add }                 the yard takes this many more ships on order
//          autoLaunch, autoBuild              ready ships launch themselves; the yard reorders by itself
//          frontier   { ly }                  the colonies can reach every star within ly of Sol
//          range      { pct }                 repeatable: the frontier reaches +pct further per level
//          stage      { tier, stage }         a kind of world reaches this terraforming stage (its yield)
//          growth     { x } | { pct }         colonies spread ×x faster; or +pct per level (levels and
//                                             infrastructure add up)
//          supply     { rate }                settled galaxies send the newer waves `rate` colonists a
//                                             second for every colony they hold (data/intergalactic.js)
// Any technology that costs energy needs orbital_solar, so energy is visible before it is asked for.
// Costs after the hundredth colony are set by tools/tune.js from the pacing bot (PROGRESS.md, balance notes):
// rerun it after changing anything the expansion's pacing depends on.
(function (EE) {
  'use strict';
  EE.data.branches = [
    { id: 'propulsion', name: 'Propulsion', about: 'Warp drives and the frontier.' },
    { id: 'planetology', name: 'Planetology', about: 'Settling worlds and terraforming them.' },
    { id: 'industry', name: 'Industry', about: 'Materials, ships and the infrastructure that spreads the colonies.' },
    { id: 'energy', name: 'Energy', about: 'Power, from orbital collectors to whole stars.' },
    { id: 'science', name: 'Science', about: 'Research output.' },
  ];

  // A terraforming stage of one kind of world (data/tiers.js), named after it.
  const stage = (tier, n, needs, cost, about) => {
    const t = EE.data.tiers.find((x) => x.id === tier);
    const roman = ['I', 'II', 'III', 'IV'][n - 1];
    return {
      id: tier + '_' + n, name: t.name + ' ' + roman + ': ' + t.stages[n - 1].name, branch: 'planetology', needs,
      cost,
      effects: [{ type: 'stage', tier, stage: n }],
      about,
    };
  };

  EE.data.research = [
    {
      id: 'drill_heads', name: 'Composite Drill Heads', branch: 'industry',
      cost: { research: 10 },
      effects: [{ type: 'mine', x: 3 }],
      about: 'Diamond-composite bits cut bedrock three times as fast.',
    },
    {
      id: 'orbital_solar', name: 'Orbital Solar Power', branch: 'energy',
      cost: { research: 30 },
      effects: [{ type: 'unlock', building: 'solar' }],
      about: 'Launch is finally cheap enough to put power stations in orbit.',
    },
    {
      id: 'swarm', name: 'Swarm Robotics', branch: 'industry',
      cost: { research: 80 },
      effects: [{ type: 'mult', building: 'drones', x: 2 }],
      about: 'Drones that coordinate like ants: twice the output from the same hardware.',
    },
    {
      id: 'lunar_return', name: 'Lunar Return', branch: 'planetology', needs: ['orbital_solar'],
      cost: { research: 150, energy: 100 },
      effects: [{ type: 'unlock', building: 'lunar' }],
      about: 'Permanent crews on the Moon, this time with a reason to stay.',
    },
    {
      id: 'auto_mining', name: 'Autonomous Mining', branch: 'industry', needs: ['drill_heads'],
      cost: { research: 300 },
      effects: [{ type: 'autoMine', perSecond: 5 }],
      about: 'Excavators that dig without an operator. Clicking is now optional.',
    },
    {
      id: 'open_data', name: 'Open Data Networks', branch: 'science',
      cost: { research: 400 },
      effects: [{ type: 'mult', building: 'institute', x: 3 }],
      about: 'Every institute reads every other institute’s results the day they come in. Output triples.',
    },
    {
      id: 'plasma', name: 'Plasma Cutting', branch: 'industry', needs: ['auto_mining', 'orbital_solar'],
      cost: { research: 700, energy: 300 },
      effects: [{ type: 'minePct', pct: 0.05 }],
      about: 'Arc torches slice ore faces apart. Each press pays out in proportion to your industry.',
    },
    {
      id: 'mars_direct', name: 'Mars Direct', branch: 'planetology', needs: ['lunar_return'],
      cost: { research: 1000, energy: 600 },
      effects: [{ type: 'unlock', building: 'mars' }],
      about: 'Fuel made on Mars from its own atmosphere makes the trip affordable.',
    },
    {
      id: 'thin_film', name: 'Thin-Film Photovoltaics', branch: 'energy', needs: ['orbital_solar'],
      cost: { research: 1500 },
      effects: [{ type: 'mult', building: 'solar', x: 2 }],
      about: 'Perovskite films a micron thick double what a collector delivers.',
    },
    {
      id: 'regolith', name: 'Regolith Refining', branch: 'industry', needs: ['lunar_return'],
      cost: { research: 2500, energy: 1500 },
      effects: [{ type: 'mult', building: 'lunar', x: 2 }],
      about: 'Molten-salt electrolysis pulls oxygen and metals out of lunar dust.',
    },
    {
      id: 'fusion', name: 'Fusion Ignition', branch: 'energy', needs: ['thin_film'],
      cost: { research: 4000, energy: 3000 },
      effects: [{ type: 'unlock', building: 'fusion' }],
      about: 'High-temperature superconducting magnets make tokamaks small enough to build in quantity.',
    },
    {
      id: 'martian_industry', name: 'Martian Industry', branch: 'industry', needs: ['mars_direct'],
      cost: { research: 6000, energy: 5000 },
      effects: [{ type: 'mult', building: 'mars', x: 2 }],
      about: 'Mars smelts its own steel and prints its own labs.',
    },
    {
      id: 'asteroid_capture', name: 'Asteroid Capture', branch: 'industry', needs: ['mars_direct', 'fusion'],
      cost: { research: 10000, energy: 15000 },
      effects: [{ type: 'unlock', building: 'belt' }],
      about: 'Fusion tugs can move a mountain of nickel-iron into a convenient orbit.',
    },
    {
      id: 'quantum', name: 'Quantum Computing', branch: 'science', needs: ['open_data'],
      cost: { research: 15000 },
      effects: [{ type: 'mult', resource: 'research', x: 2 }],
      about: 'Error-corrected processors simulate materials faster than labs can make them.',
    },
    {
      id: 'breeder', name: 'Breeder Blankets', branch: 'energy', needs: ['fusion'],
      cost: { research: 25000, energy: 30000 },
      effects: [{ type: 'mult', building: 'fusion', x: 2 }],
      about: 'Lithium blankets breed their own tritium and double reactor output.',
    },
    {
      id: 'lagrange', name: 'Lagrange Colonies', branch: 'planetology', needs: ['asteroid_capture'],
      cost: { research: 40000, energy: 80000 },
      effects: [{ type: 'unlock', building: 'lagrange' }],
      about: 'Rotating habitats at L5, built from asteroid metal, with room for laboratories.',
    },
    {
      id: 'warp_theory', name: 'Warp Field Theory', branch: 'propulsion', needs: ['lagrange'],
      cost: { research: 80000 },
      effects: [],
      about: 'The full equations for a stable warp bubble around a ship-sized hull.',
    },
    {
      id: 'exotic_matter', name: 'Exotic Matter Synthesis', branch: 'propulsion', needs: ['warp_theory'],
      cost: { research: 120000, energy: 400000 },
      effects: [],
      about: 'Negative energy density, made in quantities a ship could carry.',
    },
    {
      id: 'ftl1', name: 'FTL I: Alcubierre Prototype', branch: 'propulsion', needs: ['exotic_matter'],
      cost: { research: 250000, energy: 1000000, materials: 6000000 },
      effects: [{ type: 'flag', id: 'ftl1', text: 'Completes the Sol phase' }, { type: 'frontier', ly: 20 }],
      about: 'A working warp drive. Its range covers the nearest stars.',
      log: 'FTL I is complete. The first warp drive holds its bubble, and the nearest stars are in reach.',
    },

    // ----- colony ships (after FTL I) -----
    {
      id: 'modular_hulls', name: 'Modular Hulls', branch: 'industry', needs: ['ftl1'],
      cost: { research: 300000 },
      effects: [{ type: 'hull', x: 0.5 }],
      about: 'Every ship is assembled from the same few standard sections, made by the thousand.',
    },
    {
      id: 'drydocks', name: 'Orbital Drydocks', branch: 'industry', needs: ['ftl1'],
      cost: { research: 400000, energy: 500000 },
      effects: [{ type: 'build', x: 0.5 }],
      about: 'Hulls are built in orbit, where nothing has to be lifted out of a gravity well.',
    },
    {
      id: 'seed_factories', name: 'Seed Factories', branch: 'industry', needs: ['ftl1'],
      cost: { research: 600000 },
      effects: [{ type: 'colony', x: 2 }],
      about: 'Each ship carries a compact factory that builds the rest of the colony from local rock.',
    },
    {
      id: 'fleet_logistics', name: 'Fleet Logistics', branch: 'industry', needs: ['drydocks'],
      cost: { research: 800000 },
      effects: [{ type: 'queue', add: 4 }],
      about: 'Parts are ordered months ahead, so the yard can take several ships on order at once.',
    },
    {
      id: 'thin_shell', name: 'Thin-Shell Warp Bubbles', branch: 'propulsion', needs: ['ftl1'],
      cost: { research: 1000000, energy: 1500000 },
      effects: [{ type: 'launch', x: 0.5 }],
      about: 'A thinner bubble wall needs half the exotic matter, and half the energy, for every trip.',
    },
    {
      id: 'autonav', name: 'Autonomous Navigation', branch: 'propulsion', needs: ['fleet_logistics'],
      cost: { research: 1500000 },
      effects: [{ type: 'autoLaunch' }],
      about: 'Ships plot their own course and leave the moment they are fuelled.',
    },
    {
      id: 'courier_net', name: 'Courier Network', branch: 'science', needs: ['seed_factories'],
      cost: { research: 2500000 },
      effects: [{ type: 'colony', resource: 'research', x: 3 }],
      about: 'Small warp drones carry every colony’s data back to Earth each day.',
    },
    {
      id: 'colonial_grids', name: 'Colonial Power Grids', branch: 'energy', needs: ['seed_factories'],
      cost: { research: 3000000 },
      effects: [{ type: 'colony', resource: 'energy', x: 3 }],
      about: 'Each colony rings its star with collectors before it builds anything else.',
    },
    {
      id: 'assembly_lines', name: 'Hull Assembly Lines', branch: 'industry', needs: ['fleet_logistics', 'modular_hulls'],
      cost: { research: 4000000 },
      effects: [{ type: 'build', x: 0.5 }, { type: 'queue', add: 5 }],
      about: 'Hulls move down a line of drydocks, and a new one starts as soon as the last moves on.',
    },
    {
      id: 'standing_orders', name: 'Standing Orders', branch: 'industry', needs: ['autonav'],
      cost: { research: 8000000 },
      effects: [{ type: 'autoBuild' }],
      about: 'The yard keeps ships on order without being asked, whenever it can pay for the hulls.',
    },

    // ----- the frontier (after the hundredth colony; costs from tools/tune.js) -----
    {
      id: 'ftl2', name: 'FTL II: Compact Bubbles', branch: 'propulsion', needs: ['ftl1'], needsFlag: 'selfSustaining',
      cost: { research: 7.1e7, energy: 1.4e8, materials: 1.1e8 },
      effects: [{ type: 'frontier', ly: 50 }],
      about: 'A bubble only atoms wide on the outside, with room for a ship inside. A trip takes a tiny fraction of the energy it did.',
    },
    {
      id: 'ftl3', name: 'FTL III: Positive-Energy Solitons', branch: 'propulsion', needs: ['ftl2'],
      cost: { research: 3.8e10, energy: 5.5e10, materials: 4e10 },
      effects: [{ type: 'frontier', ly: 153 }],
      about: 'Warp bubbles shaped from ordinary energy instead of exotic matter. Any fusion plant can feed one.',
    },
    {
      id: 'ftl4', name: 'FTL IV: Horizon Steering', branch: 'propulsion', needs: ['ftl3'],
      cost: { research: 8.2e12, energy: 1.2e13, materials: 9.1e12 },
      effects: [{ type: 'frontier', ly: 444 }],
      about: 'The front of a bubble is cut off from the ship inside it. Control lattices laid ahead of time let pilots steer it anyway.',
    },
    {
      id: 'ftl5', name: 'FTL V: Bow-Wave Venting', branch: 'propulsion', needs: ['ftl4'],
      cost: { research: 3.7e14, energy: 4.3e14, materials: 3.1e14 },
      effects: [{ type: 'frontier', ly: 1344 }],
      about: 'Particles swept up on a long trip would arrive as a blast of radiation. Venting them on the way makes long voyages safe for the colony at the end.',
    },
    {
      id: 'ftl6', name: 'FTL VI: Pulsar Navigation', branch: 'propulsion', needs: ['ftl5'],
      cost: { research: 2e16, energy: 8.6e16, materials: 3.5e16 },
      effects: [{ type: 'frontier', ly: 3000 }],
      about: 'Millisecond pulsars serve as a clock and a map, so a ship can fix its position anywhere in the arm.',
    },
    {
      id: 'ftl7', name: 'FTL VII: Spacetime Tubes', branch: 'propulsion', needs: ['ftl6'],
      cost: { research: 1.2e17, energy: 4.9e17, materials: 1.9e17 },
      effects: [{ type: 'frontier', ly: 10000 }],
      about: 'The first ship on a route leaves a tube of altered spacetime behind it, and every ship after it rides the tube.',
    },
    {
      id: 'ftl8', name: 'FTL VIII: Core Transit', branch: 'propulsion', needs: ['ftl7'],
      cost: { research: 1.3e19, energy: 2.6e19, materials: 1.1e19 },
      effects: [{ type: 'frontier', ly: 26000 }],
      about: 'Hardened bubbles cross the crowded, radiation-soaked stars of the bulge.',
    },
    {
      id: 'ftl9', name: 'FTL IX: Galactic Tube Network', branch: 'propulsion', needs: ['ftl8'],
      cost: { research: 2.9e20, energy: 8.1e20, materials: 3.4e20 },
      effects: [{ type: 'frontier', ly: 76000 }],
      about: 'Tubes run from every arm of the galaxy to every other. No star in the Milky Way is out of reach.',
    },
    {
      id: 'intergalactic_logistics', name: 'Intergalactic Logistics', branch: 'propulsion', needs: ['ftl9'],
      needsFlag: 'intergalactic',
      cost: { research: 5.9e20, energy: 1.6e21 },
      effects: [{ type: 'supply', rate: 1e-11 }],
      about: 'Freighters from the settled galaxies carry colonists and seed kits to the newer ones.',
    },

    // ----- terraforming: each kind of world through stages II to IV (yields in data/tiers.js) -----
    {
      id: 'planetary_engineering', name: 'Planetary Engineering', branch: 'planetology', needs: ['ftl2'],
      cost: { research: 7.6e8, energy: 1.1e9 },
      effects: [{ type: 'growth', x: 1.1 }],
      about: 'Domes, tunnels and sunshades built to standard designs, so a colony on a hostile world can grow past its first outpost.',
    },
    stage('twilight', 2, ['planetary_engineering'], { research: 1.5e9, energy: 2.2e9 },
      'Red dwarfs flare without warning. Shielded towns on the day side let the colonies spread out from the terminator.'),
    stage('arid', 2, ['planetary_engineering'], { research: 1.9e9, energy: 2.8e9 },
      'Comets steered into cold, dry worlds bring air and water. Work outside needs a pressure suit, not a hard suit.'),
    stage('furnace', 2, ['planetary_engineering'], { research: 1.9e9, energy: 2.8e9 },
      'Shades the size of continents, parked between a hot world and its star, cut its sunlight until the surface starts to cool.'),
    stage('ice', 2, ['planetary_engineering'], { research: 3e9, energy: 4.4e9 },
      'The colonies move into the liquid oceans under the ice, kept warm by each world’s own heat.'),
    stage('habitat', 2, ['planetary_engineering'], { research: 1.1e10, energy: 1.7e10 },
      'Cylinders kilometres long, spun for gravity, with farmland on the inside.'),
    {
      id: 'climate_engineering', name: 'Climate Engineering', branch: 'planetology', needs: ['ftl4', 'planetary_engineering'],
      cost: { research: 1.1e13, energy: 1.3e13 },
      effects: [{ type: 'growth', x: 1.1 }],
      about: 'Changing the climate of a whole world on purpose: thicker air, warmer poles, oceans that stay liquid.',
    },
    stage('twilight', 3, ['twilight_2', 'climate_engineering'], { research: 1.9e13, energy: 2.2e13 },
      'A thicker atmosphere carries heat from the day side to the night side, and the whole world opens up.'),
    stage('arid', 3, ['arid_2', 'climate_engineering'], { research: 2.2e13, energy: 2.6e13 },
      'Engineered greenhouse gases warm the planet until its ice caps melt into shallow seas.'),
    stage('furnace', 3, ['furnace_2', 'climate_engineering'], { research: 2.2e13, energy: 2.6e13 },
      'Microbes bred for the clouds pull carbon dioxide out of the air and lock it away as rock.'),
    stage('ice', 3, ['ice_2', 'climate_engineering'], { research: 3.7e13, energy: 4.3e13 },
      'Mirrors in orbit and seeded greenhouse gases melt the surface ice into open water.'),
    stage('habitat', 3, ['habitat_2', 'climate_engineering'], { research: 1.5e14, energy: 1.7e14 },
      'Rings thousands of kilometres around their star, each with the land of a continent.'),
    {
      id: 'biosphere_engineering', name: 'Biosphere Engineering', branch: 'planetology', needs: ['ftl6', 'climate_engineering'],
      cost: { research: 3.6e15, energy: 1.5e16 },
      effects: [{ type: 'growth', x: 1.1 }],
      about: 'Ecosystems designed from the soil microbes up, for worlds that never had life of their own.',
    },
    stage('twilight', 4, ['twilight_3', 'biosphere_engineering'], { research: 6e15, energy: 2.5e16 },
      'Oceans, weather and open sky on a world that keeps one face to its star.'),
    stage('arid', 4, ['arid_3', 'biosphere_engineering'], { research: 7.2e15, energy: 2.9e16 },
      'Breathable air and running rivers on a world that was red dust.'),
    stage('furnace', 4, ['furnace_3', 'biosphere_engineering'], { research: 7.2e15, energy: 2.9e16 },
      'A cooled, thinner atmosphere and the first rain in a billion years.'),
    stage('ice', 4, ['ice_3', 'biosphere_engineering'], { research: 1.2e16, energy: 4.9e16 },
      'A frozen world, warmed and planted until it holds forests and seas.'),
    stage('habitat', 4, ['habitat_3', 'biosphere_engineering'], { research: 4.8e16, energy: 2e17 },
      'Rings with whole biospheres of their own: forests, rivers and weather, as productive as any Earth-like world.'),

    // ----- industry -----
    {
      id: 'shipbuilding', name: 'Distributed Shipbuilding', branch: 'industry', needs: ['ftl2'],
      cost: { research: 3.8e8, materials: 4e8 },
      effects: [{ type: 'unlock', building: 'shipyards' }],
      about: 'Every colony can build the ships that found the next one.',
    },
    {
      id: 'orbital_smelting', name: 'Orbital Smelting', branch: 'industry', needs: ['ftl3'],
      cost: { research: 4.1e11, energy: 6e11 },
      effects: [{ type: 'mult', resource: 'materials', x: 2 }],
      about: 'Ore is refined in orbit, in furnaces heated by focused sunlight, with no gravity well to lift it out of.',
    },
    {
      id: 'seed_foundries', name: 'Automated Seed Foundries', branch: 'industry', needs: ['ftl3', 'shipbuilding'],
      cost: { research: 1.6e11, materials: 1.8e11 },
      effects: [{ type: 'unlock', building: 'foundries' }],
      about: 'Colonies turn out complete colony kits: a seed factory, a gene bank and a crew in cold sleep.',
    },
    {
      id: 'molecular_assembly', name: 'Molecular Assembly', branch: 'industry', needs: ['ftl5', 'orbital_smelting'],
      cost: { research: 2e15, energy: 8.6e15 },
      effects: [{ type: 'mult', resource: 'materials', x: 3 }],
      about: 'Machines that build materials atom by atom, with nothing wasted.',
    },
    {
      id: 'self_replication', name: 'Self-Replicating Machines', branch: 'industry', needs: ['ftl5', 'seed_foundries'],
      cost: { research: 4e14, materials: 7e14 },
      effects: [{ type: 'unlock', building: 'fabricators' }],
      about: 'Factories that build copies of themselves out of raw asteroids, then build colonies.',
    },

    // ----- energy -----
    {
      id: 'antimatter', name: 'Antimatter Factories', branch: 'energy', needs: ['ftl3'],
      cost: { research: 6.6e11, materials: 7.3e11 },
      effects: [{ type: 'mult', resource: 'energy', x: 2 }],
      about: 'Solar-powered accelerators the size of moons store energy at the density of antimatter.',
    },
    {
      id: 'dyson_swarms', name: 'Dyson Swarms', branch: 'energy', needs: ['ftl5', 'antimatter'],
      cost: { research: 3e15, materials: 5.3e15 },
      effects: [{ type: 'mult', resource: 'energy', x: 5 }],
      about: 'Clouds of collectors around whole stars catch a share of everything they shine.',
    },
    {
      id: 'stellar_lifting', name: 'Stellar Lifting', branch: 'energy', needs: ['ftl8', 'dyson_swarms'],
      cost: { research: 2.9e19, materials: 3.4e19 },
      effects: [{ type: 'mult', resource: 'energy', x: 2 }, { type: 'mult', resource: 'materials', x: 2 }],
      about: 'Material pulled out of stars: fuel for power plants, and metals for industry.',
    },

    // ----- science -----
    {
      id: 'colonial_universities', name: 'Colonial Universities', branch: 'science', needs: ['ftl2'],
      cost: { research: 1.5e9, energy: 2.2e9 },
      effects: [{ type: 'mult', resource: 'research', x: 2 }],
      about: 'Every colony trains scientists of its own instead of waiting for them from Earth.',
    },
    {
      id: 'machine_scientists', name: 'Machine Scientists', branch: 'science', needs: ['ftl4', 'colonial_universities'],
      cost: { energy: 2.6e13, materials: 1.9e13 },
      effects: [{ type: 'mult', resource: 'research', x: 2 }],
      about: 'Artificial researchers design, run and write up their own experiments.',
    },
    {
      id: 'galactic_archive', name: 'Galactic Archive Network', branch: 'science', needs: ['ftl7', 'machine_scientists'],
      cost: { energy: 2.1e18, materials: 8.8e17 },
      effects: [{ type: 'mult', resource: 'research', x: 3 }],
      about: 'Every result from every colony, copied to every other one.',
    },

    // ----- repeatable research -----
    {
      id: 'drive_efficiency', name: 'Drive Efficiency', branch: 'propulsion', needs: ['ftl2'], repeat: { cost: 4, max: 10 },
      cost: { research: 7.6e7, energy: 1.1e8 },
      effects: [{ type: 'range', pct: 0.03 }],
      about: 'Tuning each bubble to the ship it carries. Every level carries the frontier a little further.',
    },
    {
      id: 'industrial_automation', name: 'Industrial Automation', branch: 'industry', needs: ['ftl2'], repeat: { cost: 1.5 },
      cost: { research: 1.9e7, materials: 2e7 },
      effects: [{ type: 'mult', resource: 'materials', pct: 0.1 }],
      about: 'Each round of automation takes more of the work out of human hands.',
    },
    {
      id: 'power_distribution', name: 'Power Distribution', branch: 'energy', needs: ['ftl2'], repeat: { cost: 1.5 },
      cost: { research: 1.9e7, energy: 2.8e7 },
      effects: [{ type: 'mult', resource: 'energy', pct: 0.1 }],
      about: 'Better superconductors and storage lose less of what is generated.',
    },
    {
      id: 'automated_laboratories', name: 'Automated Laboratories', branch: 'science', needs: ['ftl2'], repeat: { cost: 1.5 },
      cost: { research: 1.9e7, energy: 2.8e7 },
      effects: [{ type: 'mult', resource: 'research', pct: 0.1 }],
      about: 'More of every experiment runs without anyone in the room.',
    },
  ];
})(globalThis.EE);
