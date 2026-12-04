// Exodus Engine: intergalactic jumps (PLAN.md §5 phase D and §6). Once FTL IX puts a whole galaxy in reach,
// seed arks cross to other galaxies. Each jump is a research project that adds a wave of galaxies; nothing is
// reset. Every galaxy counts as the size of the Milky Way (data/galaxy.js) and is tracked only as part of its
// wave's buckets (state.expansion.waves).
//
// universe:   galaxies in the observable universe, about two trillion (Conselice et al. 2016)
// needs:      the technology that opens the jumps
// cost:       research for the next jump, per galaxy already held (tune)
// costGrowth: the price per galaxy grows ×costGrowth with every jump made, so the jumps keep pace with the
//             Ark's upgrades (tune). tools/tune.js sets both (PROGRESS.md, balance notes).
// seeds:      colonies a seed ark founds in each galaxy of a new wave (tune)
// branching:  arks each galaxy of the newest wave sends to the next (tune); the first jump is always one
//             galaxy, Andromeda
// cores:      Ark Cores for a jump: base + floor(log10(galaxies in the new wave + 1) × perDecade) (tune)
// named:      the first waves' real destinations, used while a wave has `galaxies` galaxies (it has with
//             the base branching); ly is the distance from the Milky Way (the furthest, for a group), rounded
// structures: milestones by galaxies held. `at` is a rounded real count of the galaxies in the structure;
//             real estimates vary widely (sources in the comments). `wave` describes a wave that leaves
//             the empire inside this structure; `log` is written when the galaxies held reach `at`.
(function (EE) {
  'use strict';
  EE.data.intergalactic = {
    universe: 2e12,
    needs: 'ftl9',
    cost: { research: 5.9e21 },
    costGrowth: 1.248,
    seeds: 100,
    branching: 3,
    cores: { base: 1, perDecade: 2 },
    named: [
      {
        galaxies: 1, to: 'Andromeda', ly: 2.5e6,  // M31: 2.5 million light-years
        about: 'The nearest large galaxy, a spiral of about a trillion stars.',
      },
      {
        galaxies: 3, to: 'Triangulum, M32 and M110', ly: 2.7e6,  // M33 2.7, M32 2.5, M110 2.7 million light-years
        about: 'Triangulum, the third-largest galaxy of the Local Group, and Andromeda’s two bright satellites.',
      },
      {
        galaxies: 9, to: 'nine more galaxies of the Local Group', ly: 3e6,  // the Magellanic Clouds at 160,000 and 200,000 ly to WLM at 3 million
        about: 'From the Large and Small Magellanic Clouds, 160,000 light-years out, to the lonely dwarf WLM, 3 million light-years away.',
      },
    ],
    structures: [
      {
        at: 1, name: 'the Milky Way', short: 'Milky Way',
        about: '150 billion star systems in a disc 100,000 light-years across.',
      },
      {
        at: 2, name: 'Andromeda', short: 'Andromeda',
        about: 'M31, the nearest large galaxy, 2.5 million light-years away.',
        log: 'Two galaxies: the Milky Way and Andromeda.',
      },
      {
        at: 5, name: 'Andromeda’s neighbors', short: 'Triangulum',
        about: 'Triangulum (M33) and M32 and M110, the satellites of Andromeda.',
        log: 'Five galaxies: the big three of the Local Group and two of Andromeda’s satellites.',
      },
      {
        // "more than 80" known members, about 3 megaparsecs across
        at: 80, name: 'the Local Group', short: 'Local Group', wave: 'across the Local Group',
        about: 'More than 80 galaxies bound together by gravity, 10 million light-years across.',
        log: 'The Local Group is ours: more than 80 galaxies, 10 million light-years across.',
      },
      {
        // about 1,300 to 2,000 members, 16.5 megaparsecs away
        at: 1500, name: 'the Virgo Cluster', short: 'Virgo Cluster', wave: 'out toward the Virgo Cluster',
        about: 'About 1,500 galaxies around the giant elliptical M87, 54 million light-years away.',
        log: 'The empire reaches the Virgo Cluster: about 1,500 galaxies around M87, with Markarian’s Chain across its core.',
      },
      {
        // the Virgo Supercluster: about 100 groups and clusters, 33 megaparsecs across; 47,000 galaxies or
        // more (some estimates are nearer 10,000)
        at: 47000, name: 'the Local Supercluster', short: 'Local Supercluster', wave: 'across the Local Supercluster',
        about: 'About a hundred groups and clusters, the Virgo Cluster at the centre, 110 million light-years across.',
        log: 'The Local Supercluster is settled: a hundred groups and clusters, 110 million light-years across.',
      },
      {
        // 100,000 galaxies, 160 megaparsecs across (Tully et al. 2014)
        at: 1e5, name: 'Laniakea', short: 'Laniakea', wave: 'across Laniakea',
        about: '“Immeasurable heaven” in Hawaiian: 100,000 galaxies flowing toward the Great Attractor, 520 million light-years across.',
        log: 'Laniakea, “immeasurable heaven”: 100,000 galaxies, all falling toward the Great Attractor.',
      },
      {
        // about 60 clusters and 1e18 solar masses, ten times Laniakea's mass, so about a million galaxies
        // (estimate); about a billion light-years long
        at: 1e6, name: 'the Pisces–Cetus Supercluster Complex', short: 'Pisces–Cetus',
        wave: 'along the Pisces–Cetus Supercluster Complex',
        about: 'A filament of about 60 galaxy clusters, a billion light-years long: perhaps a million galaxies.',
        log: 'The Pisces–Cetus Supercluster Complex: a filament a billion light-years long, held end to end.',
      },
      {
        at: 2e12, name: 'the observable universe', short: 'Observable universe', wave: 'across the cosmic web',
        about: 'Every galaxy whose light has had time to reach us: two trillion, along the filaments of the cosmic web, 93 billion light-years across.',
        log: 'Every galaxy in the observable universe holds a colony.',
      },
    ],
  };
})(globalThis.EE);
