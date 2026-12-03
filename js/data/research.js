// Exodus Engine: technologies (PLAN.md §8): the Sol chain that ends in FTL I, the colony-ship phase
// (data/fleet.js), then the FTL drives that carry the frontier across the galaxy (data/galaxy.js).
//
// needs:   technologies that must be researched first
// cost:    paid once (tune)
// effects: unlock     { building }            makes a building available
//          mult       { building | resource, x } multiplies a building's or a resource's output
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
// needsFlag: a story flag that must be set first (selfSustaining: the hundredth colony)
// Any technology that costs energy needs orbital_solar, so energy is visible before it is asked for.
(function (EE) {
  'use strict';
  EE.data.research = [
    {
      id: 'drill_heads', name: 'Composite Drill Heads', cost: { research: 10 },
      effects: [{ type: 'mine', x: 3 }],
      about: 'Diamond-composite bits cut bedrock three times as fast.',
    },
    {
      id: 'orbital_solar', name: 'Orbital Solar Power', cost: { research: 30 },
      effects: [{ type: 'unlock', building: 'solar' }],
      about: 'Launch is finally cheap enough to put power stations in orbit.',
    },
    {
      id: 'swarm', name: 'Swarm Robotics', cost: { research: 80 },
      effects: [{ type: 'mult', building: 'drones', x: 2 }],
      about: 'Drones that coordinate like ants: twice the output from the same hardware.',
    },
    {
      id: 'lunar_return', name: 'Lunar Return', cost: { research: 150, energy: 100 }, needs: ['orbital_solar'],
      effects: [{ type: 'unlock', building: 'lunar' }],
      about: 'Permanent crews on the Moon, this time with a reason to stay.',
    },
    {
      id: 'auto_mining', name: 'Autonomous Mining', cost: { research: 300 }, needs: ['drill_heads'],
      effects: [{ type: 'autoMine', perSecond: 5 }],
      about: 'Excavators that dig without an operator. Clicking is now optional.',
    },
    {
      id: 'open_data', name: 'Open Data Networks', cost: { research: 400 },
      effects: [{ type: 'mult', building: 'institute', x: 3 }],
      about: 'Every institute reads every other institute’s results the day they come in. Output triples.',
    },
    {
      id: 'plasma', name: 'Plasma Cutting', cost: { research: 700, energy: 300 }, needs: ['auto_mining', 'orbital_solar'],
      effects: [{ type: 'minePct', pct: 0.05 }],
      about: 'Arc torches slice ore faces apart. Each press pays out in proportion to your industry.',
    },
    {
      id: 'mars_direct', name: 'Mars Direct', cost: { research: 1000, energy: 600 }, needs: ['lunar_return'],
      effects: [{ type: 'unlock', building: 'mars' }],
      about: 'Fuel made on Mars from its own atmosphere makes the trip affordable.',
    },
    {
      id: 'thin_film', name: 'Thin-Film Photovoltaics', cost: { research: 1500 }, needs: ['orbital_solar'],
      effects: [{ type: 'mult', building: 'solar', x: 2 }],
      about: 'Perovskite films a micron thick double what a collector delivers.',
    },
    {
      id: 'regolith', name: 'Regolith Refining', cost: { research: 2500, energy: 1500 }, needs: ['lunar_return'],
      effects: [{ type: 'mult', building: 'lunar', x: 2 }],
      about: 'Molten-salt electrolysis pulls oxygen and metals out of lunar dust.',
    },
    {
      id: 'fusion', name: 'Fusion Ignition', cost: { research: 4000, energy: 3000 }, needs: ['thin_film'],
      effects: [{ type: 'unlock', building: 'fusion' }],
      about: 'High-temperature superconducting magnets make tokamaks small enough to build in quantity.',
    },
    {
      id: 'martian_industry', name: 'Martian Industry', cost: { research: 6000, energy: 5000 }, needs: ['mars_direct'],
      effects: [{ type: 'mult', building: 'mars', x: 2 }],
      about: 'Mars smelts its own steel and prints its own labs.',
    },
    {
      id: 'asteroid_capture', name: 'Asteroid Capture', cost: { research: 10000, energy: 15000 }, needs: ['mars_direct', 'fusion'],
      effects: [{ type: 'unlock', building: 'belt' }],
      about: 'Fusion tugs can move a mountain of nickel-iron into a convenient orbit.',
    },
    {
      id: 'quantum', name: 'Quantum Computing', cost: { research: 15000 }, needs: ['open_data'],
      effects: [{ type: 'mult', resource: 'research', x: 2 }],
      about: 'Error-corrected processors simulate materials faster than labs can make them.',
    },
    {
      id: 'breeder', name: 'Breeder Blankets', cost: { research: 25000, energy: 30000 }, needs: ['fusion'],
      effects: [{ type: 'mult', building: 'fusion', x: 2 }],
      about: 'Lithium blankets breed their own tritium and double reactor output.',
    },
    {
      id: 'lagrange', name: 'Lagrange Colonies', cost: { research: 40000, energy: 80000 }, needs: ['asteroid_capture'],
      effects: [{ type: 'unlock', building: 'lagrange' }],
      about: 'Rotating habitats at L5, built from asteroid metal, with room for laboratories.',
    },
    {
      id: 'warp_theory', name: 'Warp Field Theory', cost: { research: 80000 }, needs: ['lagrange'],
      effects: [],
      about: 'The full equations for a stable warp bubble around a ship-sized hull.',
    },
    {
      id: 'exotic_matter', name: 'Exotic Matter Synthesis', cost: { research: 120000, energy: 400000 }, needs: ['warp_theory'],
      effects: [],
      about: 'Negative energy density, made in quantities a ship could carry.',
    },
    {
      id: 'ftl1', name: 'FTL I: Alcubierre Prototype', cost: { research: 250000, energy: 1000000, materials: 6000000 }, needs: ['exotic_matter'],
      effects: [{ type: 'flag', id: 'ftl1', text: 'Completes the Sol phase' }, { type: 'frontier', ly: 20 }],
      about: 'A working warp drive. Its range covers the nearest stars.',
      log: 'FTL I is complete. The first warp drive holds its bubble, and the nearest stars are in reach.',
    },

    // ----- colony ships (after FTL I) -----
    {
      id: 'modular_hulls', name: 'Modular Hulls', cost: { research: 300000 }, needs: ['ftl1'],
      effects: [{ type: 'hull', x: 0.5 }],
      about: 'Every ship is assembled from the same few standard sections, made by the thousand.',
    },
    {
      id: 'drydocks', name: 'Orbital Drydocks', cost: { research: 400000, energy: 500000 }, needs: ['ftl1'],
      effects: [{ type: 'build', x: 0.5 }],
      about: 'Hulls are built in orbit, where nothing has to be lifted out of a gravity well.',
    },
    {
      id: 'seed_factories', name: 'Seed Factories', cost: { research: 600000 }, needs: ['ftl1'],
      effects: [{ type: 'colony', x: 2 }],
      about: 'Each ship carries a compact factory that builds the rest of the colony from local rock.',
    },
    {
      id: 'fleet_logistics', name: 'Fleet Logistics', cost: { research: 800000 }, needs: ['drydocks'],
      effects: [{ type: 'queue', add: 4 }],
      about: 'Parts are ordered months ahead, so the yard can take several ships on order at once.',
    },
    {
      id: 'thin_shell', name: 'Thin-Shell Warp Bubbles', cost: { research: 1000000, energy: 1500000 }, needs: ['ftl1'],
      effects: [{ type: 'launch', x: 0.5 }],
      about: 'A thinner bubble wall needs half the exotic matter, and half the energy, for every trip.',
    },
    {
      id: 'autonav', name: 'Autonomous Navigation', cost: { research: 1500000 }, needs: ['fleet_logistics'],
      effects: [{ type: 'autoLaunch' }],
      about: 'Ships plot their own course and leave the moment they are fuelled.',
    },
    {
      id: 'courier_net', name: 'Courier Network', cost: { research: 2500000 }, needs: ['seed_factories'],
      effects: [{ type: 'colony', resource: 'research', x: 3 }],
      about: 'Small warp drones carry every colony’s data back to Earth each day.',
    },
    {
      id: 'colonial_grids', name: 'Colonial Power Grids', cost: { research: 3000000 }, needs: ['seed_factories'],
      effects: [{ type: 'colony', resource: 'energy', x: 3 }],
      about: 'Each colony rings its star with collectors before it builds anything else.',
    },
    {
      id: 'assembly_lines', name: 'Hull Assembly Lines', cost: { research: 4000000 }, needs: ['fleet_logistics', 'modular_hulls'],
      effects: [{ type: 'build', x: 0.5 }, { type: 'queue', add: 5 }],
      about: 'Hulls move down a line of drydocks, and a new one starts as soon as the last moves on.',
    },
    {
      id: 'standing_orders', name: 'Standing Orders', cost: { research: 8000000 }, needs: ['autonav'],
      effects: [{ type: 'autoBuild' }],
      about: 'The yard keeps ships on order without being asked, whenever it can pay for the hulls.',
    },

    // ----- the frontier (after the hundredth colony; costs tuned by tools/sim.js) -----
    {
      id: 'ftl2', name: 'FTL II: Compact Bubbles', cost: { research: 7e7, energy: 1.5e8, materials: 8e7 }, needs: ['ftl1'],
      needsFlag: 'selfSustaining',
      effects: [{ type: 'frontier', ly: 50 }],
      about: 'A bubble only atoms wide on the outside, with room for a ship inside. A trip takes a tiny fraction of the energy it did.',
    },
    {
      id: 'ftl3', name: 'FTL III: Positive-Energy Solitons', cost: { research: 1e10, energy: 1.9e10, materials: 1.4e10 }, needs: ['ftl2'],
      effects: [{ type: 'frontier', ly: 153 }],
      about: 'Warp bubbles shaped from ordinary energy instead of exotic matter. Any fusion plant can feed one.',
    },
    {
      id: 'ftl4', name: 'FTL IV: Horizon Steering', cost: { research: 2.9e11, energy: 5.4e11, materials: 4e11 }, needs: ['ftl3'],
      effects: [{ type: 'frontier', ly: 444 }],
      about: 'The front of a bubble is cut off from the ship inside it. Control lattices laid ahead of time let pilots steer it anyway.',
    },
    {
      id: 'ftl5', name: 'FTL V: Bow-Wave Venting', cost: { research: 6.3e12, energy: 1.2e13, materials: 8.8e12 }, needs: ['ftl4'],
      effects: [{ type: 'frontier', ly: 1344 }],
      about: 'Particles swept up on a long trip would arrive as a blast of radiation. Venting them on the way makes long voyages safe for the colony at the end.',
    },
    {
      id: 'ftl6', name: 'FTL VI: Pulsar Navigation', cost: { research: 1.3e14, energy: 2.5e14, materials: 1.9e14 }, needs: ['ftl5'],
      effects: [{ type: 'frontier', ly: 3000 }],
      about: 'Millisecond pulsars serve as a clock and a map, so a ship can fix its position anywhere in the arm.',
    },
    {
      id: 'ftl7', name: 'FTL VII: Spacetime Tubes', cost: { research: 9.7e14, energy: 1.8e15, materials: 1.4e15 }, needs: ['ftl6'],
      effects: [{ type: 'frontier', ly: 10000 }],
      about: 'The first ship on a route leaves a tube of altered spacetime behind it, and every ship after it rides the tube.',
    },
    {
      id: 'ftl8', name: 'FTL VIII: Core Transit', cost: { research: 1.8e16, energy: 3.5e16, materials: 2.6e16 }, needs: ['ftl7'],
      effects: [{ type: 'frontier', ly: 26000 }],
      about: 'Hardened bubbles cross the crowded, radiation-soaked stars of the bulge.',
    },
    {
      id: 'ftl9', name: 'FTL IX: Galactic Tube Network', cost: { research: 5.4e17, energy: 1e18, materials: 7.5e17 }, needs: ['ftl8'],
      effects: [{ type: 'frontier', ly: 76000 }],
      about: 'Tubes run from every arm of the galaxy to every other. No star in the Milky Way is out of reach.',
    },
  ];
})(globalThis.EE);
