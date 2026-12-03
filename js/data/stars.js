// Exodus Engine: colony sites for the colony-ship phase (PLAN.md §5, phase B), nearest first.
// Each entry is one place a colony ship can found a colony; the order is the order of launches.
//
// Source: Wikipedia, "List of nearest stars" and "List of nearest exoplanets", both as edited on
// 3 December 2026. Every star system within 20 light-years is here except systems made only of brown
// dwarfs. Distances are rounded to 0.01 ly; planets are the confirmed ones (candidates are left out).
// A system with confirmed planets gives one site per planet: first the planets the list marks as
// potentially habitable, then the rest from the star outward. A system with no confirmed planet gives
// one site, an orbital habitat.
//
// type: the game's reading of each world (data/tiers.js), from its orbit and mass in the list:
//   twilight  marked potentially habitable, around a red dwarf (Gliese 251 c is not marked, but its
//             orbit lies inside its star's habitable zone; estimate)
//   garden    marked potentially habitable, around a Sun-like star
//   furnace   orbits inside its star's habitable zone: too hot
//   arid      rocky, under 5 Earth masses, beyond the habitable zone
//   ice       a giant beyond the habitable zone (the colony is on its moons) or a cold planet over
//             5 Earth masses
//   habitat   no confirmed planet, or a warm giant with no surface: the colony is an orbital habitat
// star: the stars of the system, by spectral class (brown dwarfs left out).
(function (EE) {
  'use strict';
  EE.data.stars = [
    { name: 'Proxima Centauri b',        ly:  4.25, type: 'twilight', star: 'red dwarf' },
    { name: 'Proxima Centauri d',        ly:  4.25, type: 'furnace',  star: 'red dwarf' },
    { name: 'Alpha Centauri',            ly:  4.34, type: 'habitat',  star: 'yellow and orange dwarf pair' },
    { name: 'Barnard’s Star d',          ly:  5.96, type: 'furnace',  star: 'red dwarf' },
    { name: 'Barnard’s Star b',          ly:  5.96, type: 'furnace',  star: 'red dwarf' },
    { name: 'Barnard’s Star c',          ly:  5.96, type: 'furnace',  star: 'red dwarf' },
    { name: 'Barnard’s Star e',          ly:  5.96, type: 'furnace',  star: 'red dwarf' },
    { name: 'Wolf 359',                  ly:  7.86, type: 'habitat',  star: 'red dwarf' },
    { name: 'Lalande 21185 b',           ly:  8.30, type: 'furnace',  star: 'red dwarf' },
    { name: 'Lalande 21185 c',           ly:  8.30, type: 'ice',      star: 'red dwarf' },  // 10
    { name: 'Sirius',                    ly:  8.71, type: 'habitat',  star: 'white star and white dwarf' },
    { name: 'Luyten 726-8',              ly:  8.77, type: 'habitat',  star: 'red dwarf pair' },
    { name: 'Ross 154',                  ly:  9.71, type: 'habitat',  star: 'red dwarf' },
    { name: 'Ross 248',                  ly: 10.31, type: 'habitat',  star: 'red dwarf' },
    { name: 'Epsilon Eridani b (Ægir)',  ly: 10.47, type: 'ice',      star: 'orange dwarf' },
    { name: 'Gliese 887 d',              ly: 10.72, type: 'twilight', star: 'red dwarf' },
    { name: 'Gliese 887 e',              ly: 10.72, type: 'furnace',  star: 'red dwarf' },
    { name: 'Gliese 887 b',              ly: 10.72, type: 'furnace',  star: 'red dwarf' },
    { name: 'Gliese 887 c',              ly: 10.72, type: 'furnace',  star: 'red dwarf' },
    { name: 'Ross 128 b',                ly: 11.01, type: 'twilight', star: 'red dwarf' },  // 20
    { name: 'EZ Aquarii',                ly: 11.11, type: 'habitat',  star: 'three red dwarfs' },
    { name: '61 Cygni',                  ly: 11.40, type: 'habitat',  star: 'orange dwarf pair' },
    { name: 'Procyon',                   ly: 11.46, type: 'habitat',  star: 'yellow-white star and white dwarf' },
    { name: 'Gliese 725 Bc',             ly: 11.49, type: 'twilight', star: 'red dwarf pair' },
    { name: 'Gliese 725 Ab',             ly: 11.49, type: 'furnace',  star: 'red dwarf pair' },
    { name: 'Groombridge 34 Ab',         ly: 11.62, type: 'furnace',  star: 'red dwarf pair' },
    { name: 'Groombridge 34 Ac',         ly: 11.62, type: 'ice',      star: 'red dwarf pair' },
    { name: 'DX Cancri',                 ly: 11.68, type: 'habitat',  star: 'red dwarf' },
    { name: 'Epsilon Indi Ab',           ly: 11.87, type: 'ice',      star: 'orange dwarf' },
    { name: 'Tau Ceti',                  ly: 11.91, type: 'habitat',  star: 'yellow dwarf' },  // 30
    { name: 'GJ 1061 c',                 ly: 11.98, type: 'twilight', star: 'red dwarf' },
    { name: 'GJ 1061 d',                 ly: 11.98, type: 'twilight', star: 'red dwarf' },
    { name: 'GJ 1061 b',                 ly: 11.98, type: 'furnace',  star: 'red dwarf' },
    { name: 'YZ Ceti b',                 ly: 12.12, type: 'furnace',  star: 'red dwarf' },
    { name: 'YZ Ceti c',                 ly: 12.12, type: 'furnace',  star: 'red dwarf' },
    { name: 'YZ Ceti d',                 ly: 12.12, type: 'furnace',  star: 'red dwarf' },
    { name: 'Luyten’s Star b',           ly: 12.35, type: 'twilight', star: 'red dwarf' },
    { name: 'Luyten’s Star c',           ly: 12.35, type: 'furnace',  star: 'red dwarf' },
    { name: 'Teegarden’s Star b',        ly: 12.50, type: 'twilight', star: 'red dwarf' },
    { name: 'Teegarden’s Star c',        ly: 12.50, type: 'twilight', star: 'red dwarf' },  // 40
    { name: 'Teegarden’s Star d',        ly: 12.50, type: 'arid',     star: 'red dwarf' },
    { name: 'Kapteyn’s Star',            ly: 12.83, type: 'habitat',  star: 'red subdwarf' },
    { name: 'Lacaille 8760',             ly: 12.95, type: 'habitat',  star: 'red dwarf' },
    { name: 'SCR 1845−6357',             ly: 13.06, type: 'habitat',  star: 'red dwarf' },
    { name: 'Kruger 60',                 ly: 13.07, type: 'habitat',  star: 'red dwarf pair' },
    { name: 'DENIS J1048−3956',          ly: 13.19, type: 'habitat',  star: 'red dwarf' },
    { name: 'Ross 614',                  ly: 13.36, type: 'habitat',  star: 'red dwarf pair' },
    { name: 'Wolf 1061 c',               ly: 14.05, type: 'twilight', star: 'red dwarf' },
    { name: 'Wolf 1061 b',               ly: 14.05, type: 'furnace',  star: 'red dwarf' },
    { name: 'Wolf 1061 d',               ly: 14.05, type: 'ice',      star: 'red dwarf' },  // 50
    { name: 'Van Maanen’s Star',         ly: 14.07, type: 'habitat',  star: 'white dwarf' },
    { name: 'Gliese 1',                  ly: 14.17, type: 'habitat',  star: 'red dwarf' },
    { name: 'TZ Arietis b',              ly: 14.58, type: 'ice',      star: 'red dwarf' },
    { name: 'Wolf 424',                  ly: 14.60, type: 'habitat',  star: 'red dwarf pair' },
    { name: 'Gliese 687 b',              ly: 14.84, type: 'habitat',  star: 'red dwarf' },
    { name: 'Gliese 687 c',              ly: 14.84, type: 'ice',      star: 'red dwarf' },
    { name: 'Gliese 674 b',              ly: 14.85, type: 'habitat',  star: 'red dwarf' },
    { name: 'LHS 292',                   ly: 14.87, type: 'habitat',  star: 'red dwarf' },
    { name: 'Gliese 440',                ly: 15.12, type: 'habitat',  star: 'white dwarf' },
    { name: 'GJ 1245',                   ly: 15.20, type: 'habitat',  star: 'three red dwarfs' },  // 60
    { name: 'Gliese 876 d',              ly: 15.24, type: 'furnace',  star: 'red dwarf' },
    { name: 'Gliese 876 c',              ly: 15.24, type: 'habitat',  star: 'red dwarf' },
    { name: 'Gliese 876 b',              ly: 15.24, type: 'habitat',  star: 'red dwarf' },
    { name: 'Gliese 876 e',              ly: 15.24, type: 'ice',      star: 'red dwarf' },
    { name: 'LHS 288',                   ly: 15.76, type: 'habitat',  star: 'red dwarf' },
    { name: 'GJ 1002 b',                 ly: 15.81, type: 'twilight', star: 'red dwarf' },
    { name: 'GJ 1002 c',                 ly: 15.81, type: 'twilight', star: 'red dwarf' },
    { name: 'Groombridge 1618',          ly: 15.89, type: 'habitat',  star: 'orange dwarf' },
    { name: 'Gliese 412',                ly: 16.00, type: 'habitat',  star: 'red dwarf pair' },
    { name: 'AD Leonis',                 ly: 16.19, type: 'habitat',  star: 'red dwarf' },  // 70
    { name: 'Gliese 832 b',              ly: 16.20, type: 'ice',      star: 'red dwarf' },
    { name: 'Gliese 682',                ly: 16.33, type: 'habitat',  star: 'red dwarf' },
    { name: '40 Eridani',                ly: 16.33, type: 'habitat',  star: 'orange, white and red dwarfs' },
    { name: 'EV Lacertae',               ly: 16.48, type: 'habitat',  star: 'red dwarf' },
    { name: '70 Ophiuchi',               ly: 16.71, type: 'habitat',  star: 'orange dwarf pair' },
    { name: 'Altair',                    ly: 16.73, type: 'habitat',  star: 'white star' },
    { name: 'EI Cancri',                 ly: 16.80, type: 'habitat',  star: 'red dwarf pair' },
    { name: 'GJ 3379',                   ly: 16.99, type: 'habitat',  star: 'red dwarf' },
    { name: 'Gliese 445',                ly: 17.14, type: 'habitat',  star: 'red dwarf' },
    { name: '2MASS J15404342−5101357',   ly: 17.37, type: 'habitat',  star: 'red dwarf' },  // 80
    { name: 'GJ 3323 b',                 ly: 17.53, type: 'furnace',  star: 'red dwarf' },
    { name: 'GJ 3323 c',                 ly: 17.53, type: 'arid',     star: 'red dwarf' },
    { name: 'Gliese 526',                ly: 17.73, type: 'habitat',  star: 'red dwarf' },
    { name: 'Stein 2051',                ly: 17.99, type: 'habitat',  star: 'red dwarf and white dwarf' },
    { name: 'Gliese 251 c',              ly: 18.21, type: 'twilight', star: 'red dwarf' },
    { name: 'Gliese 251 b',              ly: 18.21, type: 'furnace',  star: 'red dwarf' },
    { name: 'LP 816-60',                 ly: 18.33, type: 'habitat',  star: 'red dwarf' },
    { name: 'Gliese 205',                ly: 18.60, type: 'habitat',  star: 'red dwarf' },
    { name: 'Gliese 229',                ly: 18.79, type: 'habitat',  star: 'red dwarf' },
    { name: 'Alsafi',                    ly: 18.80, type: 'habitat',  star: 'orange dwarf' },  // 90
    { name: 'Ross 47',                   ly: 18.89, type: 'habitat',  star: 'red dwarf' },
    { name: 'Gliese 570',                ly: 19.20, type: 'habitat',  star: 'orange dwarf and two red dwarfs' },
    { name: 'Gliese 693',                ly: 19.21, type: 'habitat',  star: 'red dwarf' },
    { name: 'Gliese 754',                ly: 19.27, type: 'habitat',  star: 'red dwarf' },
    { name: 'Gliese 908',                ly: 19.27, type: 'habitat',  star: 'red dwarf' },
    { name: 'Gliese 752 Ab',             ly: 19.29, type: 'ice',      star: 'red dwarf pair' },
    { name: 'Gliese 588',                ly: 19.30, type: 'habitat',  star: 'red dwarf' },
    { name: 'Eta Cassiopeiae',           ly: 19.33, type: 'habitat',  star: 'yellow and orange dwarf pair' },
    { name: '36 Ophiuchi',               ly: 19.42, type: 'habitat',  star: 'three orange dwarfs' },
    { name: 'YZ Canis Minoris',          ly: 19.53, type: 'habitat',  star: 'red dwarf' },  // 100
    { name: 'GJ 1005',                   ly: 19.58, type: 'habitat',  star: 'red dwarf pair' },
    { name: 'HR 7703',                   ly: 19.61, type: 'habitat',  star: 'orange and red dwarf pair' },
    { name: '82 G. Eridani d',           ly: 19.70, type: 'garden',   star: 'yellow dwarf' },
    { name: '82 G. Eridani b',           ly: 19.70, type: 'furnace',  star: 'yellow dwarf' },
    { name: '82 G. Eridani c',           ly: 19.70, type: 'furnace',  star: 'yellow dwarf' },
    { name: 'Gliese 268',                ly: 19.74, type: 'habitat',  star: 'red dwarf pair' },
    { name: 'Delta Pavonis',             ly: 19.89, type: 'habitat',  star: 'yellow subgiant' },
  ];
})(globalThis.EE);
