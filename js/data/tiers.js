// Exodus Engine: kinds of colony world, the planet tiers of PLAN.md §3.
// Milestone 3 uses their names for the colony sites (data/stars.js); the expansion engine
// (milestone 4) adds capacity, stages and yields.
//
// perSystem: worlds of this kind per star system, for the galaxy-wide buckets (tune). With
// 1.5e11 systems in the Milky Way:
//   garden    3e8 Earth-like planets around Sun-like stars (Kepler estimate, NASA 2020)
//   twilight  about 4e10 habitable-zone rocky planets once red dwarfs are counted (estimate)
//   arid, furnace, ice: rocky planets outside the habitable zone and large icy moons (estimate)
//   habitat   artificial, built from asteroid belts (game value)
(function (EE) {
  'use strict';
  EE.data.tiers = [
    {
      id: 'garden', name: 'Garden Worlds', one: 'garden world', perSystem: 0.002,
      about: 'Earth-like planets around Sun-like stars.',
    },
    {
      id: 'twilight', name: 'Twilight Worlds', one: 'twilight world', perSystem: 0.265,
      about: 'Rocky planets in a red dwarf’s habitable zone, one face always toward the star.',
    },
    {
      id: 'arid', name: 'Arid Worlds', one: 'arid world', perSystem: 0.35,
      about: 'Cold, dry rocky planets like Mars.',
    },
    {
      id: 'ice', name: 'Ice Worlds', one: 'ice world', perSystem: 0.7,
      about: 'Frozen planets and the icy moons of giants.',
    },
    {
      id: 'furnace', name: 'Furnace Worlds', one: 'furnace world', perSystem: 0.35,
      about: 'Planets too close to their star: hot super-Earths and Venus-like worlds.',
    },
    {
      id: 'habitat', name: 'Orbital Habitats', one: 'orbital habitat', perSystem: 10,
      about: 'Rotating stations built from a system’s asteroids and dust.',
    },
  ];
})(globalThis.EE);
