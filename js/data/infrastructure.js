// Exodus Engine: infrastructure (PLAN.md §5, phase C): structures built with materials across the
// colonies, each one making the colonies spread faster (growth g, data/galaxy.js). Industry research
// unlocks them. They are bought like Sol's structures (data/sol.js), and the counts are kept with them
// in state.buildings.
//
// costGrowth: each one costs ×costGrowth the one before (tune)
// effects:    growth { pct }: every one adds pct to the colonies' growth rate (they add up with
//             repeatable research, then multiply)
// Costs are set by tools/tune.js (PROGRESS.md, balance notes).
(function (EE) {
  'use strict';
  EE.data.infrastructure = [
    {
      id: 'shipyards', name: 'Orbital Shipyard', plural: 'Orbital Shipyards', where: 'colony orbits',
      cost: { materials: 4e7 }, costGrowth: 3, requires: 'shipbuilding',
      effects: [{ type: 'growth', pct: 0.01 }],
      about: 'Yards above the older colonies build ships for the next ones.',
      first: 'The first colony shipyard launches a ship of its own design.',
    },
    {
      id: 'foundries', name: 'Seed Foundry', plural: 'Seed Foundries', where: 'colony worlds',
      cost: { materials: 9.1e9 }, costGrowth: 3, requires: 'seed_foundries',
      effects: [{ type: 'growth', pct: 0.015 }],
      about: 'Each one turns out a complete colony kit every day.',
      first: 'The first seed foundry ships its first colony kit.',
    },
    {
      id: 'fabricators', name: 'von Neumann Fabricator', plural: 'von Neumann Fabricators', where: 'asteroid belts',
      cost: { materials: 3.5e13 }, costGrowth: 3, requires: 'self_replication',
      effects: [{ type: 'growth', pct: 0.02 }],
      about: 'Machines that copy themselves out of asteroids, then build colonies for whoever comes next.',
      first: 'The first self-replicating fabricator finishes a copy of itself.',
    },
  ];
})(globalThis.EE);
