// Exodus Engine: technologies (PLAN.md §8). Milestone 2 holds the Sol chain that ends in FTL I.
//
// needs:   technologies that must be researched first
// cost:    paid once (tune)
// effects: unlock     { building }            makes a building available
//          mult       { building | resource, x } multiplies a building's or a resource's output
//          mine       { x }                   multiplies what one press of Mine yields
//          minePct    { pct }                 each press also yields pct × materials per second
//          autoMine   { perSecond }           Mine presses itself this many times a second
//          flag       { id, text }            sets state.flags[id] (story milestones); text describes it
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
      effects: [{ type: 'flag', id: 'ftl1', text: 'Completes the Sol phase' }],
      about: 'A working warp drive. Its range covers the nearest stars.',
      log: 'FTL I is complete. The first warp drive holds its bubble, and the nearest stars are in reach.',
    },
  ];
})(globalThis.EE);
