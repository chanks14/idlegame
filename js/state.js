// Exodus Engine: the game state, its defaults, validation and migrations.
// The state is plain JSON: no classes, no functions, no cycles.
(function (EE) {
  'use strict';

  const VERSION = 6;
  const BUY_MODES = ['1', '10', 'max'];

  function create(now) {
    const t = typeof now === 'number' ? now : Date.now();
    return {
      version: VERSION,
      created: t,
      lastTick: t,   // wall-clock ms the simulation has reached
      lastSave: 0,   // wall-clock ms of the last local save
      resources: { materials: 0, energy: 0, research: 0 },
      lifetime: { materials: 0, energy: 0, research: 0 },
      unlocks: { energy: false, research: false },
      buildings: {}, // building id → number owned (Sol's structures and the infrastructure)
      techs: {},     // technology id → true once researched
      levels: {},    // repeatable technology id → levels researched
      seen: {},      // building id → true once it has been shown
      // Colony ships (data/fleet.js): colonies founded, ships on order in the yard (the first is being
      // built, `progress` seconds in), ships built and waiting to launch, and the automation switches.
      fleet: { founded: 0, queue: 0, ready: 0, progress: 0, autoLaunch: true, autoBuild: true },
      // The expansion (data/galaxy.js), from the hundredth colony on: waves of galaxies (the Milky Way, then
      // one per intergalactic jump), each with its colonies of every kind of world (fractional bucket
      // totals). Empty before then.
      expansion: { waves: [] },
      // The Ark tree (data/ark.js): Ark Cores to spend, all earned this cycle, upgrade levels, and the
      // automation switches.
      ark: { cores: 0, earned: 0, levels: {}, autoBuy: true, autoJump: true },
      flags: { ftl1: false, selfSustaining: false, intergalactic: false },
      stats: {
        mined: 0, minePresses: 0, offlineSeconds: 0, built: 0, ftl1At: 0,
        shipsBuilt: 0, lyFlown: 0, colony100At: 0,
        firstJumpAt: 0, lastJumpAt: 0, fastestJump: 0,  // cycle seconds; the shortest time between two jumps
      },
      time: { cycle: 0, total: 0 },  // simulated seconds: this Big Bang cycle, all time
      settings: { notation: 'named', autosave: 10, buy: '1' },
      ui: { tab: 'sol' },
      logSeq: 0,
      log: [],       // oldest first: { id, t, msg }
    };
  }

  // migrations[n] turns a version-n save into a version-(n + 1) save.
  const migrations = {
    1: (s) => {  // 0.2.0: the Earth tab became the Sol tab
      if (s.ui && s.ui.tab === 'earth') s.ui.tab = 'sol';
      return s;
    },
    2: (s) => s,  // 0.3.0: colony ships; the new fields start at their defaults
    3: (s) => s,  // 0.4.0: the expansion; normalize() seeds the Milky Way from the fleet's colonies
    4: (s) => s,  // 0.5.0: repeatable research levels and infrastructure start empty
    5: (s) => s,  // 0.6.0: intergalactic jumps; the Ark tree starts empty
  };

  // The Milky Way as the colony fleet leaves it: one colony per site founded, by kind of world.
  function firstWave(founded) {
    const colonies = {};
    for (const t of EE.data.tiers) colonies[t.id] = 0;
    for (let i = 0; i < founded; i++) colonies[EE.data.stars[i].type] += 1;
    return { galaxies: 1, colonies };
  }

  // Keeps waves with a whole number of galaxies, no more in all than the observable universe holds, and
  // for every kind a finite count between 0 and the wave's room.
  function cleanWaves(list) {
    const out = [];
    let left = EE.data.intergalactic.universe;
    for (const w of Array.isArray(list) ? list : []) {
      if (!isObj(w) || !Number.isInteger(w.galaxies) || w.galaxies < 1 || !isObj(w.colonies)) continue;
      const galaxies = Math.min(w.galaxies, left);
      if (galaxies < 1) break;
      left -= galaxies;
      const colonies = {};
      for (const t of EE.data.tiers) {
        const n = w.colonies[t.id];
        const most = galaxies * EE.data.galaxy.systems * t.perSystem;
        colonies[t.id] = typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.min(n, most) : 0;
      }
      out.push({ galaxies, colonies });
    }
    return out;
  }

  function isObj(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  // Lays `raw` over the defaults: keys and types come from `def`, so missing fields get
  // defaults and wrongly typed or unknown fields are dropped. A default of {} marks a map
  // with free keys (buildings, techs): copied as given, then checked in normalize().
  function merge(def, raw) {
    if (!isObj(raw)) return def;
    const out = {};
    for (const k of Object.keys(def)) {
      const d = def[k];
      const r = raw[k];
      if (isObj(d)) out[k] = Object.keys(d).length ? merge(d, r) : isObj(r) ? Object.assign({}, r) : {};
      else if (Array.isArray(d)) out[k] = Array.isArray(r) ? r : d;
      else if (typeof d === 'number') out[k] = typeof r === 'number' && Number.isFinite(r) ? r : d;
      else out[k] = typeof r === typeof d ? r : d;
    }
    return out;
  }

  // Keeps only known ids whose values pass `ok`.
  function cleanMap(map, ids, ok) {
    const out = {};
    for (const id of ids) if (Object.prototype.hasOwnProperty.call(map, id) && ok(map[id])) out[id] = map[id];
    return out;
  }

  // Validates and upgrades a parsed save. Throws an Error with a message fit for players.
  function normalize(raw, now) {
    if (!isObj(raw)) throw new Error('The save data is not readable.');
    let v = raw.version;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) throw new Error('The save data has no valid version.');
    if (v > VERSION) {
      throw new Error('This save comes from a newer version of the game (save v' + v + ', game v' + VERSION + ').');
    }
    let s = raw;
    while (v < VERSION) {
      s = migrations[v](s);
      v += 1;
      s.version = v;
    }
    const out = merge(create(now), s);
    out.version = VERSION;
    for (const id of EE.data.resourceIds) {
      out.resources[id] = Math.max(0, out.resources[id]);
      out.lifetime[id] = Math.max(0, out.lifetime[id]);
    }
    const buildingIds = EE.data.sol.buildings.concat(EE.data.infrastructure).map((b) => b.id);
    out.buildings = cleanMap(out.buildings, buildingIds, (n) => Number.isInteger(n) && n > 0);
    out.techs = cleanMap(out.techs, EE.data.research.filter((t) => !t.repeat).map((t) => t.id), (x) => x === true);
    out.levels = cleanMap(out.levels, EE.data.research.filter((t) => t.repeat).map((t) => t.id), (n) => Number.isInteger(n) && n > 0);
    for (const t of EE.data.research) if (t.repeat && t.repeat.max && out.levels[t.id] > t.repeat.max) out.levels[t.id] = t.repeat.max;
    out.seen = cleanMap(out.seen, buildingIds, (x) => x === true);
    if (!EE.format.NOTATIONS.includes(out.settings.notation)) out.settings.notation = 'named';
    if (!EE.config.AUTOSAVE_CHOICES.includes(out.settings.autosave)) out.settings.autosave = 10;
    if (!BUY_MODES.includes(out.settings.buy)) out.settings.buy = '1';
    const f = out.fleet;
    const goal = EE.data.fleet.goal;
    const count = (n, max) => (Number.isInteger(n) ? Math.min(Math.max(n, 0), max) : 0);
    f.founded = count(f.founded, goal);
    f.ready = count(f.ready, goal - f.founded);
    f.queue = count(f.queue, goal - f.founded - f.ready);
    f.progress = f.queue ? Math.max(0, f.progress) : 0;
    out.flags.selfSustaining = f.founded >= goal;
    if (f.founded) out.flags.ftl1 = true;
    out.expansion.waves = out.flags.selfSustaining ? cleanWaves(out.expansion.waves) : [];
    if (out.flags.selfSustaining && !out.expansion.waves.length) out.expansion.waves = [firstWave(f.founded)];
    out.flags.intergalactic = out.expansion.waves.length > 1;
    const a = out.ark;
    a.levels = cleanMap(a.levels, EE.data.ark.map((x) => x.id), (n) => Number.isInteger(n) && n > 0);
    for (const x of EE.data.ark) if (x.max && a.levels[x.id] > x.max) a.levels[x.id] = x.max;
    a.cores = Math.max(0, Math.floor(a.cores));
    a.earned = Math.max(a.cores, Math.floor(a.earned));
    out.log = out.log
      .filter((e) => isObj(e) && typeof e.id === 'number' && typeof e.t === 'number' && typeof e.msg === 'string')
      .slice(-EE.config.LOG_LIMIT)
      .map((e) => ({ id: e.id, t: e.t, msg: e.msg }));
    return out;
  }

  function log(s, msg, now) {
    s.logSeq += 1;
    s.log.push({ id: s.logSeq, t: typeof now === 'number' ? now : Date.now(), msg: String(msg) });
    if (s.log.length > EE.config.LOG_LIMIT) s.log.splice(0, s.log.length - EE.config.LOG_LIMIT);
  }

  EE.state = { VERSION, BUY_MODES, create, normalize, log, migrations, firstWave };
})(globalThis.EE);
