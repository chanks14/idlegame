// Exodus Engine: game math. No DOM here, so tools/test.js and tools/sim.js run it in Node.
(function (EE) {
  'use strict';
  const C = EE.config;

  let buildingMap = null;
  let techMap = null;
  function byId(list) {
    const m = {};
    for (const x of list) m[x.id] = x;
    return m;
  }
  function building(id) {
    if (!buildingMap) buildingMap = byId(EE.data.sol.buildings);
    return buildingMap[id];
  }
  function tech(id) {
    if (!techMap) techMap = byId(EE.data.research);
    return techMap[id];
  }

  // ----- multipliers from research -----
  function mods(s) {
    const m = {
      building: {}, resource: { materials: 1, energy: 1, research: 1 }, mine: 1, minePct: 0, autoMine: 0,
      colony: { materials: 1, energy: 1, research: 1 },
      hull: 1, build: 1, launch: 1, queue: EE.data.fleet.queue, autoLaunch: false, autoBuild: false,
    };
    for (const t of EE.data.research) {
      if (!s.techs[t.id]) continue;
      for (const e of t.effects) {
        if (e.type === 'mult' && e.building) m.building[e.building] = (m.building[e.building] || 1) * e.x;
        else if (e.type === 'mult' && e.resource) m.resource[e.resource] *= e.x;
        else if (e.type === 'mine') m.mine *= e.x;
        else if (e.type === 'minePct') m.minePct += e.pct;
        else if (e.type === 'autoMine') m.autoMine += e.perSecond;
        else if (e.type === 'colony') for (const r of e.resource ? [e.resource] : EE.data.resourceIds) m.colony[r] *= e.x;
        else if (e.type === 'hull' || e.type === 'build' || e.type === 'launch') m[e.type] *= e.x;
        else if (e.type === 'queue') m.queue += e.add;
        else if (e.type === 'autoLaunch' || e.type === 'autoBuild') m[e.type] = true;
      }
    }
    return m;
  }

  // Output of one building of this kind per second, with multipliers.
  function unitOutput(def, m) {
    const out = {};
    for (const r of Object.keys(def.makes)) out[r] = def.makes[r] * (m.building[def.id] || 1) * m.resource[r];
    return out;
  }

  // Output of one colony per second, with multipliers.
  function colonyOutput(m) {
    const out = {};
    const base = EE.data.fleet.colony;
    for (const r of Object.keys(base)) out[r] = base[r] * m.colony[r] * m.resource[r];
    return out;
  }

  // Everything produced per second, and what one press of Mine yields.
  function rates(s) {
    const m = mods(s);
    const prod = { materials: EE.data.sol.earth.materialsPerSecond * m.resource.materials, energy: 0, research: 0 };
    for (const def of EE.data.sol.buildings) {
      const n = s.buildings[def.id] || 0;
      if (!n) continue;
      const each = unitOutput(def, m);
      for (const r of Object.keys(each)) prod[r] += n * each[r];
    }
    if (s.fleet.founded) {
      const each = colonyOutput(m);
      for (const r of Object.keys(each)) prod[r] += s.fleet.founded * each[r];
    }
    const press = EE.data.sol.mine.materials * m.mine * m.resource.materials + m.minePct * prod.materials;
    const auto = m.autoMine * press;
    prod.materials += auto;
    return { prod, press, auto, mods: m };
  }

  function production(s) {
    return rates(s).prod;
  }

  function tick(s, dt) {
    const r = rates(s);
    for (const id of EE.data.resourceIds) {
      const gain = r.prod[id] * dt;
      s.resources[id] += gain;
      s.lifetime[id] += gain;
    }
    s.time.cycle += dt;
    s.time.total += dt;
    fleetTick(s, dt, r.mods);
  }

  // Simulates `seconds` in at most `maxSteps` equal steps. Production only changes when the
  // player buys something or a colony is founded, so long steps are close; later phases use
  // closed forms.
  function advance(s, seconds, maxSteps) {
    if (!(seconds > 0)) return 0;
    const cap = maxSteps || C.MAX_CATCHUP_STEPS;
    const steps = Math.max(1, Math.min(cap, Math.ceil(seconds / C.TICK_SECONDS)));
    const dt = seconds / steps;
    for (let i = 0; i < steps; i++) tick(s, dt);
    return seconds;
  }

  // Brings the state up to `now` after time away (offline, sleep, a throttled tab),
  // crediting at most `capSeconds`.
  function catchUp(s, now, capSeconds) {
    const gap = (now - s.lastTick) / 1000;
    s.lastTick = now;
    if (!(gap > 0)) return { seconds: 0, gap: 0, capped: false };
    const seconds = Math.min(gap, capSeconds);
    advance(s, seconds);
    s.stats.offlineSeconds += seconds;
    return { seconds, gap, capped: gap > capSeconds };
  }

  function mine(s) {
    const amount = rates(s).press;
    s.resources.materials += amount;
    s.lifetime.materials += amount;
    s.stats.mined += amount;
    s.stats.minePresses += 1;
    return amount;
  }

  // ----- costs -----
  function canPay(have, cost) {
    for (const r of Object.keys(cost)) if (!(have[r] >= cost[r] * (1 - 1e-9))) return false;
    return true;
  }

  function pay(s, cost) {
    for (const r of Object.keys(cost)) s.resources[r] = Math.max(0, s.resources[r] - cost[r]);
  }

  // Total price of the next k buildings when `owned` are already built.
  function costOf(def, owned, k) {
    const g = EE.data.sol.growth;
    const f = (Math.pow(g, owned) * (Math.pow(g, k) - 1)) / (g - 1);
    const out = {};
    for (const r of Object.keys(def.cost)) out[r] = def.cost[r] * f;
    return out;
  }

  function maxAffordable(def, owned, have) {
    const g = EE.data.sol.growth;
    let k = Infinity;
    for (const r of Object.keys(def.cost)) {
      const next = def.cost[r] * Math.pow(g, owned);
      k = Math.min(k, Math.floor(Math.log(1 + ((have[r] || 0) * (g - 1)) / next) / Math.log(g)));
    }
    if (!Number.isFinite(k) || k < 0) k = 0;
    while (k > 0 && !canPay(have, costOf(def, owned, k))) k--;      // floating-point guard
    while (canPay(have, costOf(def, owned, k + 1))) k++;
    return k;
  }

  // Seconds until `cost` is affordable at the current rates (0 if it already is).
  function eta(have, cost, prod) {
    let t = 0;
    for (const r of Object.keys(cost)) {
      const short = cost[r] - (have[r] || 0);
      if (short <= 0) continue;
      t = Math.max(t, prod[r] > 0 ? short / prod[r] : Infinity);
    }
    return t;
  }

  // ----- buildings -----
  function isAvailable(s, def) {
    return !def.requires || !!s.techs[def.requires];
  }

  // Buildings unlocked by research show at once; the starting ones appear when the player
  // first holds half of their price, so the opening screen is not crowded.
  function isVisible(s, def) {
    if (!isAvailable(s, def)) return false;
    if (s.seen[def.id] || s.buildings[def.id] || def.requires) return true;
    for (const r of Object.keys(def.cost)) if (!(s.resources[r] >= def.cost[r] / 2)) return false;
    return true;
  }

  function updateSeen(s) {
    let changed = false;
    for (const def of EE.data.sol.buildings) {
      if (!s.seen[def.id] && isVisible(s, def)) { s.seen[def.id] = true; changed = true; }
    }
    return changed;
  }

  // What one press of Buy gets in this mode ('1', '10' or 'max'). Max with nothing
  // affordable quotes the price of one.
  function plan(s, id, mode) {
    const def = building(id);
    const owned = s.buildings[id] || 0;
    const count = mode === 'max' ? maxAffordable(def, owned, s.resources) : Number(mode) || 1;
    const shown = Math.max(1, count);
    const cost = costOf(def, owned, shown);
    return { count: shown, cost, ok: count >= 1 && canPay(s.resources, cost) };
  }

  function buy(s, id, mode, now) {
    const def = building(id);
    if (!def || !isAvailable(s, def)) return 0;
    const p = plan(s, id, mode || '1');
    if (!p.ok) return 0;
    const owned = s.buildings[id] || 0;
    pay(s, p.cost);
    s.buildings[id] = owned + p.count;
    s.seen[id] = true;
    s.stats.built += p.count;
    if (owned === 0) {
      if (def.reveals) s.unlocks[def.reveals] = true;
      if (def.first) EE.state.log(s, def.first, now);
    }
    return p.count;
  }

  // Spends everything on buildings, one at a time, always taking the one whose next unit
  // uses the smallest share of the scarcest resource it needs. Returns how many were bought.
  function buyAll(s, now) {
    let total = 0;
    for (let guard = 0; guard < 10000; guard++) {
      let best = null;
      let bestShare = Infinity;
      for (const def of EE.data.sol.buildings) {
        if (!isVisible(s, def)) continue;
        const cost = costOf(def, s.buildings[def.id] || 0, 1);
        if (!canPay(s.resources, cost)) continue;
        let share = 0;
        for (const r of Object.keys(cost)) share = Math.max(share, cost[r] / Math.max(s.resources[r], 1e-9));
        if (share < bestShare) { bestShare = share; best = def; }
      }
      if (!best) break;
      total += buy(s, best.id, '1', now);
    }
    return total;
  }

  // ----- research -----
  function techAvailable(s, t) {
    return !s.techs[t.id] && (t.needs || []).every((n) => s.techs[n]);
  }

  function canResearch(s, id) {
    const t = tech(id);
    return !!t && techAvailable(s, t) && canPay(s.resources, t.cost);
  }

  function research(s, id, now) {
    if (!canResearch(s, id)) return false;
    const t = tech(id);
    pay(s, t.cost);
    s.techs[id] = true;
    for (const e of t.effects) {
      if (e.type !== 'flag') continue;
      s.flags[e.id] = true;
      if (e.id === 'ftl1' && !s.stats.ftl1At) s.stats.ftl1At = Math.max(s.time.cycle, 1e-9);
    }
    EE.state.log(s, t.log || 'Research complete: ' + t.name + '.', now);
    return true;
  }

  // ----- colony ships (data/fleet.js) -----
  // A ship is paid for when it is ordered, waits in the yard's queue while it is built (one at a
  // time), then waits as ready until it is launched to the next site in data/stars.js.
  function fleetOpen(s) {
    return !!s.flags.ftl1 && !s.flags.selfSustaining;
  }

  function shipsOrdered(s) {
    return s.fleet.founded + s.fleet.ready + s.fleet.queue;
  }

  function hullCost(s, m) {
    const F = EE.data.fleet;
    const k = Math.pow(F.growth, shipsOrdered(s)) * (m || mods(s)).hull;
    const out = {};
    for (const r of Object.keys(F.hull)) out[r] = F.hull[r] * k;
    return out;
  }

  function buildTime(s, m) {
    return EE.data.fleet.buildSeconds * (m || mods(s)).build;
  }

  // The site the next launch goes to (null once every colony is founded).
  function nextSite(s) {
    return s.fleet.founded < EE.data.fleet.goal ? EE.data.stars[s.fleet.founded] : null;
  }

  function launchCost(s, m) {
    const site = nextSite(s);
    return { energy: site ? EE.data.fleet.launchPerLy * site.ly * (m || mods(s)).launch : 0 };
  }

  // Why the yard cannot take an order right now ('' when it can, apart from the price).
  function orderBlock(s, m) {
    if (!fleetOpen(s)) return 'closed';
    if (shipsOrdered(s) >= EE.data.fleet.goal) return 'enough';
    if (s.fleet.queue >= (m || mods(s)).queue) return 'full';
    return '';
  }

  function canOrder(s, m) {
    const mm = m || mods(s);
    return !orderBlock(s, mm) && canPay(s.resources, hullCost(s, mm));
  }

  function orderShip(s) {
    const m = mods(s);
    if (!canOrder(s, m)) return false;
    pay(s, hullCost(s, m));
    s.fleet.queue += 1;
    return true;
  }

  function canLaunch(s, m) {
    return fleetOpen(s) && s.fleet.ready > 0 && canPay(s.resources, launchCost(s, m));
  }

  function tierOf(id) {
    return EE.data.tiers.find((t) => t.id === id);
  }

  // Launches a ready ship and founds the colony. Returns the site, or null.
  function launch(s, now, m) {
    const mm = m || mods(s);
    if (!canLaunch(s, mm)) return null;
    const site = nextSite(s);
    pay(s, launchCost(s, mm));
    s.fleet.ready -= 1;
    s.fleet.founded += 1;
    s.stats.lyFlown += site.ly;
    const kind = tierOf(site.type).one;
    EE.state.log(s, 'Colony established: ' + site.name + ', ' + (/^[aeiou]/.test(kind) ? 'an ' : 'a ') + kind + ' ' +
      EE.format.distance(site.ly) + ' from Sol.', now);
    if (s.fleet.founded >= EE.data.fleet.goal) {
      s.flags.selfSustaining = true;
      s.stats.colony100At = Math.max(s.time.cycle, 1e-9);
      s.fleet.progress = 0;
      EE.state.log(s, EE.data.fleet.milestoneLog, now);
    }
    return site;
  }

  // The yard works through its queue; automation research launches and reorders by itself.
  // Long steps (catch-up) are cut at each finished ship, so automation keeps up offline.
  function fleetTick(s, dt, m) {
    if (!fleetOpen(s)) return;
    const f = s.fleet;
    const T = buildTime(s, m);
    let left = dt;
    for (;;) {
      if (m.autoLaunch && f.autoLaunch) while (launch(s, undefined, m));
      if (m.autoBuild && f.autoBuild) while (canOrder(s, m)) orderShip(s);
      if (!fleetOpen(s)) return;
      if (!f.queue) { f.progress = 0; return; }
      const need = Math.max(0, T - f.progress);  // research can shorten a build already under way
      if (left < need) { f.progress += left; return; }
      left -= need;
      f.progress = 0;
      f.queue -= 1;
      f.ready += 1;
      s.stats.shipsBuilt += 1;
    }
  }

  EE.engine = {
    building,
    tech,
    mods,
    unitOutput,
    colonyOutput,
    rates,
    production,
    tick,
    advance,
    catchUp,
    mine,
    canPay,
    costOf,
    maxAffordable,
    eta,
    isAvailable,
    isVisible,
    updateSeen,
    plan,
    buy,
    buyAll,
    techAvailable,
    canResearch,
    research,
    fleetOpen,
    shipsOrdered,
    hullCost,
    buildTime,
    nextSite,
    launchCost,
    orderBlock,
    canOrder,
    orderShip,
    canLaunch,
    launch,
    tierOf,
  };
})(globalThis.EE);
