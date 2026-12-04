// Exodus Engine: the Ark tree (PLAN.md §9). Upgrades bought with Ark Cores, which every intergalactic jump
// grants (data/intergalactic.js). They are kept from jump to jump; only the Big Bang (a later build) clears
// them.
//
// cost:       Ark Cores for the first level; each level costs ×costGrowth the one before, rounded (tune)
// max:        the most levels (none: no limit)
// needs:      a technology that must be researched first
// effects:    branching { add }   each galaxy of the newest wave sends this many more arks to the next
//             seeds { x }         seed arks found ×x colonies in each galaxy
//             supply { x }        settled galaxies send ×x more colonists to the newer waves
//             output { x }        everything produced ×x
//             growth { pct }      colonies spread +pct faster per level (multiplies all other growth)
//             jumpCost { x }      the jumps' research ×x
//             offline { hours }   time away is simulated for this many more hours
//             autoBuy             infrastructure builds itself (the most of every kind, as Max all does)
//             autoJump            each wave launches as soon as the next jump is affordable
// The automation has a switch on the Ark tab. Repeatable research is not automated: research is what the
// jumps cost.
// Each level of an effect with x multiplies by x again.
(function (EE) {
  'use strict';
  EE.data.ark = [
    {
      id: 'cargo', name: 'Seed Ark Cargo', cost: 1, costGrowth: 2, max: 4,
      effects: [{ type: 'seeds', x: 10 }],
      about: 'Deeper holds and denser cargo: every ark lands ten times as many colonies.',
    },
    {
      id: 'workshops', name: 'Ark Workshops', cost: 1, costGrowth: 2.5,
      effects: [{ type: 'output', x: 2 }],
      about: 'The arks’ fabrication decks, copied into every colony.',
    },
    {
      id: 'seed_banks', name: 'Seed Banks', cost: 2, costGrowth: 2,
      effects: [{ type: 'growth', pct: 0.25 }],
      about: 'Frozen embryos, crops and microbes for every kind of world, so a colony grows from day one.',
    },
    {
      id: 'supply_lines', name: 'Supply Lines', cost: 2, costGrowth: 2, max: 5, needs: 'intergalactic_logistics',
      effects: [{ type: 'supply', x: 10 }],
      about: 'Regular freighters between the galaxies, carrying colonists outward.',
    },
    {
      id: 'wave_planning', name: 'Wave Planning', cost: 2, costGrowth: 2, max: 5,
      effects: [{ type: 'jumpCost', x: 0.8 }],
      about: 'Each wave reuses the designs, routes and surveys of the last.',
    },
    {
      id: 'fleet_size', name: 'Ark Fleet Size', cost: 8, costGrowth: 3,
      effects: [{ type: 'branching', add: 1 }],
      about: 'Every galaxy of the newest wave builds one more ark for the next.',
    },
    {
      id: 'long_watch', name: 'Long Watch', cost: 1, costGrowth: 2, max: 6,
      effects: [{ type: 'offline', hours: 4 }],
      about: 'Governors who keep the expansion going without instructions for longer.',
    },
    {
      id: 'builders', name: 'Autonomous Builders', cost: 3, max: 1,
      effects: [{ type: 'autoBuy' }],
      about: 'Infrastructure that orders more of itself.',
    },
    {
      id: 'standing_arks', name: 'Standing Ark Orders', cost: 5, max: 1,
      effects: [{ type: 'autoJump' }],
      about: 'Ark crews who launch the next wave the moment its research is paid for.',
    },
  ];
})(globalThis.EE);
