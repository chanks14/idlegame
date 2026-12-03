// Exodus Engine: the Milky Way for the expansion phase (PLAN.md §5, phase C).
// After the hundredth colony the colonies spread on their own: each kind of world (data/tiers.js) is a
// bucket, its room is the star systems within the frontier times its worlds per system, and the buckets
// fill by logistic growth. FTL research moves the frontier (data/research.js).
//
// regions: the anchor table. systems = star systems within `ly` of Sol; between two rows the count is
// interpolated on a log-log scale. Brown-dwarf-only systems are not counted (as in data/stars.js).
//   20 ly is the census of data/stars.js (79 systems). The other counts come from a model of the galaxy
//   (estimate): a thin and a thick exponential disc (scale length 6,000 ly, scale heights 1,000 and
//   2,900 ly, the thick disc 12% of the local density) set to that census near the Sun, plus a bulge
//   (exponential, scale 2,000 ly) holding the rest of 1.5e11 systems, a third of the total. The Sun is
//   26,000 ly from the centre and the disc ends 50,000 ly from it, so the far rim is 76,000 ly from Sol.
//   Distances to the landmarks are rounded published values.
(function (EE) {
  'use strict';
  EE.data.galaxy = {
    name: 'the Milky Way',
    systems: 1.5e11,             // star systems (PLAN §3: 100 to 400 billion stars, many in pairs)
    growth: 0.001,               // g: colonies grow 0.1% a second (6% a minute) while there is room (tune)
    output: { materials: 5000, energy: 1500, research: 400 },  // one colony at full yield, per second (tune)

    regions: [
      {
        ly: 20, systems: 79, name: 'the Solar Neighborhood',
        about: 'Every star system the colony fleet reached.',
      },
      {
        ly: 50, systems: 1200, name: 'Vega, Arcturus and Capella',
        about: 'The bright stars of Earth’s sky: Vega at 25 light-years, Arcturus at 37, Capella at 43.',
      },
      {
        ly: 80, systems: 4900, name: 'the Ursa Major Moving Group',
        about: 'Five stars of the Big Dipper, born together and still drifting through space as a group.',
      },
      {
        ly: 153, systems: 34000, name: 'the Hyades',
        about: 'The nearest open star cluster, the V-shaped face of Taurus.',
      },
      {
        ly: 444, systems: 750000, name: 'the Pleiades',
        about: 'The Seven Sisters, a young cluster passing through a cloud of dust.',
      },
      {
        ly: 1344, systems: 1.6e7, name: 'the Orion Nebula',
        about: 'The nearest great star nursery, seen from Earth as the middle star of Orion’s sword.',
      },
      {
        ly: 3000, systems: 1.2e8, name: 'the Orion Arm',
        about: 'The spur of the galaxy the Sun belongs to, about 3,500 light-years wide.',
      },
      {
        ly: 10000, systems: 2.2e9, name: 'the Sagittarius and Perseus Arms',
        about: 'The great spiral arms on either side of ours: Sagittarius toward the core, Perseus outward.',
      },
      {
        ly: 20000, systems: 1.9e10, name: 'the Galactic Bar',
        about: 'A bar of old stars laid across the middle of the galaxy.',
      },
      {
        ly: 26000, systems: 6.4e10, name: 'the Galactic Core',
        about: 'The crowded bulge around Sagittarius A*, a black hole of four million solar masses.',
      },
      {
        ly: 52000, systems: 1.48e11, name: 'the far side of the Core',
        about: 'The half of the galaxy that Earth never saw through the dust of the core.',
      },
      {
        ly: 76000, systems: 1.5e11, name: 'the Far Rim',
        about: 'The outer edge of the disc: every star system in the Milky Way is in reach.',
      },
    ],

    // Log lines when the colonies first fill each share of the galaxy's room.
    shares: [
      { at: 0.01, log: 'One percent of the Milky Way is settled.' },
      { at: 0.1, log: 'A tenth of the Milky Way is settled.' },
      { at: 0.5, log: 'Half of the Milky Way is settled.' },
      { at: 0.99, log: 'The Milky Way is settled: every world and habitat in it holds a colony.' },
    ],
  };
})(globalThis.EE);
