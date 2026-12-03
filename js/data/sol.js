// Exodus Engine: Solar System content (PLAN.md §5, phase A).
// Every number marked (tune) is set by tools/sim.js against the 10–30 minute target
// for reaching FTL I.
(function (EE) {
  'use strict';
  EE.data.sol = {
    earth: { materialsPerSecond: 1 },   // Earth's existing industry (tune)
    mine: { materials: 1 },             // per press of Mine, before research (tune)
    growth: 1.15,                       // every building's cost grows ×1.15 per purchase (tune)

    // requires: technology that unlocks the building (none = available from the start)
    // reveals:  resource shown in the header once the first one is built
    // makes:    output per building per second, before multipliers (tune)
    buildings: [
      {
        id: 'drones', name: 'Mining Drones', plural: 'Mining Drones', where: 'Earth',
        cost: { materials: 10 }, makes: { materials: 0.5 },
        about: 'Small autonomous excavators reworking the tailings of old mines.',
        first: 'The first drone swarm starts reworking old mine tailings.',
      },
      {
        id: 'institute', name: 'Research Institute', plural: 'Research Institutes', where: 'Earth',
        cost: { materials: 30 }, makes: { research: 0.4 }, reveals: 'research',
        about: 'Physicists and engineers turning the warp-bubble result into hardware.',
        first: 'The first research institute opens. Research now accumulates.',
      },
      {
        id: 'solar', name: 'Solar Collector', plural: 'Solar Collectors', where: 'Earth orbit',
        cost: { materials: 150 }, makes: { energy: 2 }, requires: 'orbital_solar', reveals: 'energy',
        about: 'Kilometre-wide photovoltaic sheets in high orbit, beaming power to the ground.',
        first: 'The first orbital solar collector beams power to the ground.',
      },
      {
        id: 'lunar', name: 'Lunar Mine', plural: 'Lunar Mines', where: 'Moon',
        cost: { materials: 1000, energy: 50 }, makes: { materials: 12 }, requires: 'lunar_return',
        about: 'Regolith strip mines feeding a mass driver on the lunar equator.',
        first: 'Lunar regolith arrives by mass driver.',
      },
      {
        id: 'mars', name: 'Mars Outpost', plural: 'Mars Outposts', where: 'Mars',
        cost: { materials: 6000, energy: 500 }, makes: { research: 10, materials: 50 }, requires: 'mars_direct',
        about: 'Pressurised habitats in Jezero crater: half laboratory, half foundry.',
        first: 'People live on Mars. The outpost’s labs start publishing.',
      },
      {
        id: 'fusion', name: 'Fusion Reactor', plural: 'Fusion Reactors', where: 'Earth',
        cost: { materials: 30000 }, makes: { energy: 250 }, requires: 'fusion',
        about: 'Deuterium–tritium tokamaks that finally put out more than they take in.',
        first: 'The first commercial fusion reactor comes online.',
      },
      {
        id: 'belt', name: 'Asteroid Miner', plural: 'Asteroid Miners', where: 'Main Belt',
        cost: { materials: 100000, energy: 10000 }, makes: { materials: 2500 }, requires: 'asteroid_capture',
        about: 'Tugs that nudge metal-rich asteroids into processing orbits.',
        first: 'A nickel-iron asteroid is captured and opened up.',
      },
      {
        id: 'lagrange', name: 'Lagrange Laboratory', plural: 'Lagrange Laboratories', where: 'Earth–Moon L5',
        cost: { materials: 600000, energy: 150000 }, makes: { research: 400 }, requires: 'lagrange',
        about: 'Zero-gravity laboratories at the L5 point, where the exotic-matter work happens.',
        first: 'The first laboratory at L5 is pressurised.',
      },
    ],
  };
})(globalThis.EE);
