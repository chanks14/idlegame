// Exodus Engine: the game state, its defaults, validation and migrations.
// The state is plain JSON: no classes, no functions, no cycles.
(function (EE) {
  'use strict';

  const VERSION = 1;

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
      stats: { mined: 0, minePresses: 0, offlineSeconds: 0 },
      time: { cycle: 0, total: 0 },  // simulated seconds: this Big Bang cycle, all time
      settings: { notation: 'named', autosave: 10 },
      ui: { tab: 'earth' },
      logSeq: 0,
      log: [],       // oldest first: { id, t, msg }
    };
  }

  // migrations[n] turns a version-n save into a version-(n + 1) save.
  const migrations = {};

  function isObj(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  // Lays `raw` over the defaults: keys and types come from `def`, so missing fields get
  // defaults and wrongly typed or unknown fields are dropped. A default of {} marks a map
  // with free keys (research levels and the like in later milestones): copied as given.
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
    if (!EE.format.NOTATIONS.includes(out.settings.notation)) out.settings.notation = 'named';
    if (!EE.config.AUTOSAVE_CHOICES.includes(out.settings.autosave)) out.settings.autosave = 10;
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

  EE.state = { VERSION, create, normalize, log, migrations };
})(globalThis.EE);
