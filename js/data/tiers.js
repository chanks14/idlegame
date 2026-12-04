// Exodus Engine: kinds of colony world, the planet tiers of PLAN.md §3.
// The colony sites of data/stars.js each have one of these kinds; from the hundredth colony on, each
// kind is one bucket of colonies in the galaxy (data/galaxy.js, engine.js).
//
// perSystem: worlds of this kind per star system, which sets its room in the galaxy (tune). With
// 1.5e11 systems in the Milky Way:
//   garden    3e8 Earth-like planets around Sun-like stars (Kepler estimate, NASA 2020)
//   twilight  about 4e10 habitable-zone rocky planets once red dwarfs are counted (estimate)
//   arid, furnace, ice: rocky planets outside the habitable zone and large icy moons (estimate)
//   habitat   artificial, built from asteroid belts (game value)
// stages: what a colony of this kind is at each stage of terraforming, and its yield: the share of a
// full colony's output (data/galaxy.js) it makes. The colony fleet settled every kind but garden
// worlds at stage I; Planetology research raises the stage (data/research.js).
(function (EE) {
  'use strict';
  const stages = (a, b, c, d) => [
    { name: a, yield: 0.10 },   // low-infrastructure outposts (tune)
    { name: b, yield: 0.35 },
    { name: c, yield: 0.70 },
    { name: d, yield: 1.00 },   // as productive as an Earth-like world
  ];
  EE.data.tiers = [
    {
      id: 'garden', name: 'Garden Worlds', one: 'garden world', perSystem: 0.002,
      about: 'Earth-like planets around Sun-like stars.',
      stages: [{ name: 'Earth-like', yield: 1 }],
    },
    {
      id: 'twilight', name: 'Twilight Worlds', one: 'twilight world', perSystem: 0.265,
      about: 'Rocky planets in a red dwarf’s habitable zone, one face always toward the star.',
      stages: stages('Terminator Outposts', 'Flare Shelters', 'Heat-Spreading Atmospheres', 'Second Earths'),
    },
    {
      id: 'arid', name: 'Arid Worlds', one: 'arid world', perSystem: 0.35,
      about: 'Cold, dry rocky planets like Mars.',
      stages: stages('Sealed Domes', 'Thickened Atmospheres', 'Greenhouse Warming', 'Second Earths'),
    },
    {
      id: 'ice', name: 'Ice Worlds', one: 'ice world', perSystem: 0.7,
      about: 'Frozen planets and the icy moons of giants.',
      stages: stages('Sealed Outposts', 'Subsurface Oceans', 'Atmospheric Seeding', 'Second Earths'),
    },
    {
      id: 'furnace', name: 'Furnace Worlds', one: 'furnace world', perSystem: 0.35,
      about: 'Planets too close to their star: hot super-Earths and Venus-like worlds.',
      stages: stages('Cloud-Top Stations', 'Orbital Sunshades', 'Carbon Capture', 'Second Earths'),
    },
    {
      id: 'habitat', name: 'Orbital Habitats', one: 'orbital habitat', perSystem: 10,
      about: 'Rotating stations built from a system’s asteroids and dust.',
      stages: stages('Hollowed Asteroids', 'Rotating Cylinders', 'Ring Habitats', 'Garden Rings'),
    },
  ];
})(globalThis.EE);
