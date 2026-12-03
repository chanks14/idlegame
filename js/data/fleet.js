// Exodus Engine: the colony-ship phase (PLAN.md §5, phase B).
// After FTL I the player orders colony ships, waits for the yard to build them, and launches each one
// to the next site in data/stars.js. The hundredth colony ends the phase: the fleet is retired and the
// colonies grow on their own (data/galaxy.js). A colony makes what a stage-I world of its kind makes
// (data/tiers.js). Every number marked (tune) is set by tools/sim.js against the target of about one
// hour from a new game to 100 colonies.
(function (EE) {
  'use strict';
  EE.data.fleet = {
    goal: 100,                                   // colonies founded by ship; the last one ends the phase
    reach: 20,                                   // light-years: FTL I reaches every site in data/stars.js
    hull: { materials: 1.8e6, energy: 2e5 },     // price of the first ship (tune)
    growth: 1.015,                               // each ship ordered costs ×1.015 the one before (tune)
    launchPerLy: 3e4,                            // energy to launch, per light-year of the trip (tune)
    buildSeconds: 20,                            // time in the yard for one ship (tune)
    queue: 1,                                    // ships on order at once, before research

    interlude: [
      'One hundred colonies.',
      'Twenty light-years of space now hold a hundred settlements, and the oldest of them build ships of their own.',
      'Nobody on Earth chooses where the next one goes. The expansion sustains itself.',
      'The colony fleet stands down.',
    ],
    milestoneLog: 'Self-Sustaining Expansion: the hundredth colony is founded. The colonies build their own ships now, and the colony fleet stands down.',
  };
})(globalThis.EE);
