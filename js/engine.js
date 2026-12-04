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
  // Sol's structures and the expansion's infrastructure (data/infrastructure.js) share one id space.
  function building(id) {
    if (!buildingMap) buildingMap = byId(EE.data.sol.buildings.concat(EE.data.infrastructure));
    return buildingMap[id];
  }
  function tech(id) {
    if (!techMap) techMap = byId(EE.data.research);
    return techMap[id];
  }

  // ----- multipliers from research and infrastructure -----
  // Effects with x multiply once. Effects with pct count every level of repeatable research and every
  // piece of infrastructure: they add up, and the sum multiplies (1 + sum).
  function mods(s) {
    const m = {
      building: {}, resource: { materials: 1, energy: 1, research: 1 }, mine: 1, minePct: 0, autoMine: 0,
      colony: { materials: 1, energy: 1, research: 1 },
      hull: 1, build: 1, launch: 1, queue: EE.data.fleet.queue, autoLaunch: false, autoBuild: false,
      frontier: 0, growth: 1, range: 0, stage: {},
    };
    const add = { materials: 0, energy: 0, research: 0, growth: 0, range: 0 };
    const apply = (e, n) => {
      if (e.type === 'mult' && e.building) m.building[e.building] = (m.building[e.building] || 1) * e.x;
      else if (e.type === 'mult' && e.resource && e.pct) add[e.resource] += e.pct * n;
      else if (e.type === 'mult' && e.resource) m.resource[e.resource] *= e.x;
      else if (e.type === 'mine') m.mine *= e.x;
      else if (e.type === 'minePct') m.minePct += e.pct;
      else if (e.type === 'autoMine') m.autoMine += e.perSecond;
      else if (e.type === 'colony') for (const r of e.resource ? [e.resource] : EE.data.resourceIds) m.colony[r] *= e.x;
      else if (e.type === 'hull' || e.type === 'build' || e.type === 'launch') m[e.type] *= e.x;
      else if (e.type === 'queue') m.queue += e.add;
      else if (e.type === 'autoLaunch' || e.type === 'autoBuild') m[e.type] = true;
      else if (e.type === 'frontier') m.frontier = Math.max(m.frontier, e.ly);
      else if (e.type === 'range') add.range += e.pct * n;
      else if (e.type === 'stage') m.stage[e.tier] = Math.max(m.stage[e.tier] || 1, e.stage);
      else if (e.type === 'growth' && e.pct) add.growth += e.pct * n;
      else if (e.type === 'growth') m.growth *= e.x;
    };
    for (const t of EE.data.research) {
      const n = t.repeat ? levelOf(s, t.id) : s.techs[t.id] ? 1 : 0;
      if (n) for (const e of t.effects) apply(e, n);
    }
    for (const def of EE.data.infrastructure) {
      const n = s.buildings[def.id] || 0;
      if (n) for (const e of def.effects) apply(e, n);
    }
    for (const r of EE.data.resourceIds) m.resource[r] *= 1 + add[r];
    m.growth *= 1 + add.growth;
    m.range = add.range;
    return m;
  }

  // Levels of a repeatable technology researched so far.
  function levelOf(s, id) {
    return (s.levels && s.levels[id]) || 0;
  }

  // Output of one building of this kind per second, with multipliers.
  function unitOutput(def, m) {
    const out = {};
    for (const r of Object.keys(def.makes)) out[r] = def.makes[r] * (m.building[def.id] || 1) * m.resource[r];
    return out;
  }

  // Output per second of one colony at full yield (an Earth-like world), with multipliers.
  function colonyOutput(m) {
    const out = {};
    const base = EE.data.galaxy.output;
    for (const r of Object.keys(base)) out[r] = base[r] * m.colony[r] * m.resource[r];
    return out;
  }

  // ----- colonies by kind (data/tiers.js) -----
  function tierOf(id) {
    return EE.data.tiers.find((t) => t.id === id);
  }

  // The terraforming stage a kind of world has reached (1 to its number of stages), and the share of a
  // full colony's output that one of its colonies makes there. `m` is mods(s); without it, stage I.
  function stageOf(t, m) {
    return Math.min(t.stages.length, (m && m.stage[t.id]) || 1);
  }

  function yieldOf(t, m) {
    return t.stages[stageOf(t, m) - 1].yield;
  }

  function expansionOpen(s) {
    return !!s.flags.selfSustaining;
  }

  // Colonies of each kind: the sites the fleet founded, then (from the hundredth on) the galaxy's buckets.
  function colonyCounts(s) {
    const out = {};
    for (const t of EE.data.tiers) out[t.id] = 0;
    if (expansionOpen(s)) {
      for (const w of s.expansion.waves) for (const id of Object.keys(out)) out[id] += w.colonies[id] || 0;
    } else {
      for (let i = 0; i < s.fleet.founded; i++) out[EE.data.stars[i].type] += 1;
    }
    return out;
  }

  function colonyTotal(s) {
    const n = colonyCounts(s);
    let total = 0;
    for (const id of Object.keys(n)) total += n[id];
    return total;
  }

  // Colonies weighted by yield: how many full colonies' output they make together.
  function colonyEquivalents(s, m) {
    const mm = m || mods(s);
    const n = colonyCounts(s);
    let total = 0;
    for (const t of EE.data.tiers) total += n[t.id] * yieldOf(t, mm);
    return total;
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
    const ce = colonyEquivalents(s, m);
    if (ce > 0) {
      const each = colonyOutput(m);
      for (const r of Object.keys(each)) prod[r] += ce * each[r];
    }
    const press = EE.data.sol.mine.materials * m.mine * m.resource.materials + m.minePct * prod.materials;
    const auto = m.autoMine * press;
    prod.materials += auto;
    return { prod, press, auto, mods: m };
  }

  function production(s) {
    return rates(s).prod;
  }

  // Production is linear in the colonies, so over a step in which they grow it averages the rates
  // before and after by how the growth was spread over the step (exact for one galaxy).
  function tick(s, dt) {
    const r = rates(s);
    const grown = expansionTick(s, dt, r.mods);
    let prod = r.prod;
    if (grown && grown.to > grown.from) {
      const after = rates(s).prod;
      const w = Math.min(1, Math.max(0, grown.area / ((grown.to - grown.from) * dt)));
      prod = {};
      for (const id of EE.data.resourceIds) prod[id] = r.prod[id] + (after[id] - r.prod[id]) * w;
    }
    for (const id of EE.data.resourceIds) {
      const gain = prod[id] * dt;
      s.resources[id] += gain;
      s.lifetime[id] += gain;
    }
    s.time.cycle += dt;
    s.time.total += dt;
    fleetTick(s, dt, r.mods);
    if (grown) logGrowth(s, grown.from, grown.to);
  }

  // Simulates `seconds` in at most `maxSteps` equal steps. Production only changes when the
  // player buys something or a colony is founded, and the colonies' growth has a closed form,
  // so long steps are close.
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
    const g = def.costGrowth || EE.data.sol.growth;
    const f = (Math.pow(g, owned) * (Math.pow(g, k) - 1)) / (g - 1);
    const out = {};
    for (const r of Object.keys(def.cost)) out[r] = def.cost[r] * f;
    return out;
  }

  function maxAffordable(def, owned, have) {
    const g = def.costGrowth || EE.data.sol.growth;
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

  // Spends everything on buildings (Sol's, or the list given, such as the infrastructure), one at a
  // time, always taking the one whose next unit uses the smallest share of the scarcest resource it
  // needs. Returns how many were bought.
  function buyAll(s, now, list) {
    let total = 0;
    for (let guard = 0; guard < 10000; guard++) {
      let best = null;
      let bestShare = Infinity;
      for (const def of list || EE.data.sol.buildings) {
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
  // Repeatable research (t.repeat) is never "researched": it gains levels, up to t.repeat.max.
  function techAvailable(s, t) {
    if (t.repeat ? t.repeat.max && levelOf(s, t.id) >= t.repeat.max : s.techs[t.id]) return false;
    return (t.needs || []).every((n) => s.techs[n]) && (!t.needsFlag || !!s.flags[t.needsFlag]);
  }

  // The price of a technology, or of the next level of a repeatable one.
  function techCost(s, t) {
    if (!t.repeat) return t.cost;
    const f = Math.pow(t.repeat.cost, levelOf(s, t.id));
    const out = {};
    for (const r of Object.keys(t.cost)) out[r] = t.cost[r] * f;
    return out;
  }

  function canResearch(s, id) {
    const t = tech(id);
    return !!t && techAvailable(s, t) && canPay(s.resources, techCost(s, t));
  }

  // What one press of Research gets for a repeatable technology in this buy mode ('1', '10' or 'max'),
  // never past its maximum. Max with nothing affordable quotes one level.
  function levelPlan(s, t, mode) {
    const level = levelOf(s, t.id);
    const left = t.repeat.max ? Math.max(0, t.repeat.max - level) : Infinity;
    const priced = { cost: t.cost, costGrowth: t.repeat.cost };
    const count = Math.min(left, mode === 'max' ? maxAffordable(priced, level, s.resources) : Number(mode) || 1);
    const shown = Math.max(1, count);
    const cost = costOf(priced, level, shown);
    return { count: shown, cost, ok: count >= 1 && canPay(s.resources, cost) };
  }

  // Researches a technology, or levels of a repeatable one (`mode` as in levelPlan, default one level).
  function research(s, id, now, mode) {
    const t = tech(id);
    if (!t || !techAvailable(s, t)) return false;
    const p = t.repeat ? levelPlan(s, t, mode || '1') : { count: 1, cost: t.cost, ok: canPay(s.resources, t.cost) };
    if (!p.ok) return false;
    const reach = frontier(s);
    pay(s, p.cost);
    if (t.repeat) {
      s.levels[id] = levelOf(s, id) + p.count;
    } else {
      s.techs[id] = true;
      for (const e of t.effects) {
        if (e.type !== 'flag') continue;
        s.flags[e.id] = true;
        if (e.id === 'ftl1' && !s.stats.ftl1At) s.stats.ftl1At = Math.max(s.time.cycle, 1e-9);
      }
      EE.state.log(s, t.log || 'Research complete: ' + t.name + '.', now);
    }
    const further = frontier(s);
    if (reach > 0 && further > reach) logFrontier(s, reach, further, now);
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
      s.expansion.waves = [EE.state.firstWave(s.fleet.founded)];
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


  // ----- the expansion (data/galaxy.js) -----
  // From the hundredth colony on, colonies are buckets per kind of world in each wave of galaxies (one
  // wave, the Milky Way, until intergalactic travel). A bucket's room is the star systems within the
  // frontier times its worlds per system; the colonies of a wave grow logistically toward the wave's
  // room, and new colonies go to each kind in proportion to its free room.

  // The frontier radius in light-years: the best FTL drive researched, stretched by Drive Efficiency,
  // never past the far rim of the galaxy.
  function frontier(s, m) {
    const mm = m || mods(s);
    return driveReach(mm.frontier, mm);
  }

  // How far a drive of `ly` reaches with the efficiency researched.
  function driveReach(ly, m) {
    const R = EE.data.galaxy.regions;
    return ly > 0 ? Math.min(R[R.length - 1].ly, ly * (1 + m.range)) : 0;
  }

  // Star systems within `ly` of Sol: log-log interpolation in the anchor table.
  function systemsWithin(ly) {
    const R = EE.data.galaxy.regions;
    if (!(ly > 0)) return 0;
    if (ly <= R[0].ly) return R[0].systems * Math.pow(ly / R[0].ly, 3);  // a sphere at the local density
    for (let i = 1; i < R.length; i++) {
      const a = R[i - 1];
      const b = R[i];
      if (ly >= b.ly) continue;
      const f = Math.log(ly / a.ly) / Math.log(b.ly / a.ly);
      return a.systems * Math.pow(b.systems / a.systems, f);
    }
    return EE.data.galaxy.systems;
  }

  // Index of the furthest region within `ly` of Sol (-1 for none).
  function regionIndex(ly) {
    const R = EE.data.galaxy.regions;
    let i = -1;
    while (i + 1 < R.length && R[i + 1].ly <= ly) i++;
    return i;
  }

  function growthRate(s, m) {
    return EE.data.galaxy.growth * (m || mods(s)).growth;
  }

  // Room for colonies of each kind, over all waves, within the frontier.
  function room(s, m) {
    const sys = systemsWithin(frontier(s, m));
    let galaxies = 0;
    for (const w of s.expansion.waves) galaxies += w.galaxies;
    const out = {};
    for (const t of EE.data.tiers) out[t.id] = galaxies * sys * t.perSystem;
    return out;
  }

  // Room for colonies in every galaxy held, frontier or not: what "settled" is measured against.
  function galaxyRoom(s) {
    let galaxies = 0;
    for (const w of s.expansion.waves) galaxies += w.galaxies;
    let per = 0;
    for (const t of EE.data.tiers) per += t.perSystem;
    return galaxies * EE.data.galaxy.systems * per;
  }

  // One wave's colonies, free room and how far they can grow (colonies plus free room).
  function waveState(w, systems) {
    let n = 0;
    let free = 0;
    const freeBy = {};
    for (const t of EE.data.tiers) {
      const c = w.colonies[t.id] || 0;
      const f = Math.max(0, w.galaxies * systems * t.perSystem - c);
      n += c;
      free += f;
      freeBy[t.id] = f;
    }
    return { n, free, freeBy, reach: n + free };
  }

  // Grows every wave for dt seconds (closed-form logistic). Returns the colonies before and after,
  // and area: the integral over the step of colonies above their starting count.
  function expansionTick(s, dt, m) {
    if (!expansionOpen(s) || !(dt > 0)) return null;
    const g = growthRate(s, m);
    const sys = systemsWithin(frontier(s, m));
    const out = { from: 0, to: 0, area: 0 };
    for (const w of s.expansion.waves) {
      const ws = waveState(w, sys);
      out.from += ws.n;
      let gain = 0;
      if (ws.n > 0 && ws.free > 0 && g > 0) {
        const k = Math.expm1(g * dt);
        gain = Math.min(ws.free, (ws.n * k * ws.free) / (ws.reach + ws.n * k));
        const area = (ws.reach / g) * Math.log1p((ws.n * k) / ws.reach) - ws.n * dt;
        out.area += Math.min(gain * dt, Math.max(0, area));
        for (const t of EE.data.tiers) {
          if (ws.freeBy[t.id] > 0) w.colonies[t.id] = (w.colonies[t.id] || 0) + (gain * ws.freeBy[t.id]) / ws.free;
        }
      }
      out.to += ws.n + gain;
    }
    return out;
  }

  // New colonies per second right now.
  function colonyGrowth(s, m) {
    if (!expansionOpen(s)) return 0;
    const g = growthRate(s, m);
    const sys = systemsWithin(frontier(s, m));
    let rate = 0;
    for (const w of s.expansion.waves) {
      const ws = waveState(w, sys);
      if (ws.reach > 0) rate += (g * ws.n * ws.free) / ws.reach;
    }
    return rate;
  }

  // Colonies now and the most the frontier holds, over all waves.
  function frontierTotals(s, m) {
    const sys = systemsWithin(frontier(s, m));
    let n = 0;
    let reach = 0;
    for (const w of s.expansion.waves) {
      const ws = waveState(w, sys);
      n += ws.n;
      reach += ws.reach;
    }
    return { n, reach };
  }

  // Colonies, the most the frontier holds, and the seconds until they reach `share` of it (0 if they
  // already have, Infinity if they cannot grow).
  function frontierFill(s, m, share) {
    const { n, reach } = frontierTotals(s, m);
    const target = (share || 0.99) * reach;
    const g = growthRate(s, m);
    let seconds = 0;
    if (n < target) seconds = n > 0 && g > 0 && target < reach ? Math.log((target / (reach - target)) / (n / (reach - n))) / g : Infinity;
    return { colonies: n, reach, seconds };
  }

  // How production will rise as the colonies grow toward the frontier: colonies now, the most the
  // frontier holds, g, and production per extra colony. null when there is no growth to count on.
  // `r` is rates(s).
  function growthModel(s, r) {
    if (!expansionOpen(s)) return null;
    const g = growthRate(s, r.mods);
    const { n, reach } = frontierTotals(s, r.mods);
    if (!(reach > n) || !(n > 0) || !(g > 0)) return null;
    // Production per extra colony: the rates with a few more colonies, spread the way growth spreads them.
    const sys = systemsWithin(frontier(s, r.mods));
    const saved = s.expansion.waves.map((w) => Object.assign({}, w.colonies));
    const d = Math.max(1, n * 1e-6);  // production is linear in the colonies, so any step size will do
    const free = reach - n;
    for (const w of s.expansion.waves) {
      const ws = waveState(w, sys);
      for (const id of Object.keys(ws.freeBy)) w.colonies[id] = (w.colonies[id] || 0) + (d * ws.freeBy[id]) / free;
    }
    let more;
    try {
      more = rates(s).prod;
    } finally {
      s.expansion.waves.forEach((w, i) => { w.colonies = saved[i]; });
    }
    const slope = {};
    for (const id of Object.keys(more)) slope[id] = (more[id] - r.prod[id]) / d;
    return { n, reach, g, slope };
  }

  // Seconds until `cost` is affordable while the colonies keep growing toward the frontier.
  // `r` is rates(s); pass growthModel(s, r) as `model` to reuse it across several costs.
  function etaGrowing(s, cost, r, model) {
    const flat = eta(s.resources, cost, r.prod);
    const gm = model === undefined ? growthModel(s, r) : model;
    if (!(flat > 0) || !gm) return flat;
    const above = (t) => (gm.reach / gm.g) * Math.log1p((gm.n * Math.expm1(gm.g * t)) / gm.reach) - gm.n * t;
    const enough = (t) => {
      const a = above(t);
      return Object.keys(cost).every((id) => (s.resources[id] || 0) + r.prod[id] * t + gm.slope[id] * a >= cost[id] * (1 - 1e-9));
    };
    let hi = Number.isFinite(flat) ? flat : 3600;
    for (let i = 0; i < 60 && !enough(hi); i++) hi *= 2;
    if (!enough(hi)) return Infinity;
    let lo = 0;
    for (let i = 0; i < 50 && hi - lo > 0.05; i++) {
      const mid = (lo + hi) / 2;
      if (enough(mid)) hi = mid;
      else lo = mid;
    }
    return hi;
  }

  function regionLine(ly) {
    const R = EE.data.galaxy.regions;
    return R[regionIndex(ly)];
  }

  // Log line when research moves the frontier: the furthest region reached, the ones passed on the way.
  function logFrontier(s, from, to, now) {
    const R = EE.data.galaxy.regions;
    const passed = R.filter((x) => x.ly > from && x.ly <= to);
    if (!passed.length) return;
    const last = passed[passed.length - 1];
    const past = passed.slice(0, -1).map((x) => x.name);
    EE.state.log(s, 'The frontier reaches ' + last.name + ', ' + EE.format.distance(last.ly) + ' from Sol' +
      (past.length ? ', past ' + past.join(' and ') : '') + ': ' + EE.format.short(systemsWithin(to)) + ' star systems in reach.', now);
  }

  // Log lines as the colonies pass each power of ten from a thousand, and each share of the galaxy.
  function logGrowth(s, from, to, now) {
    if (!(to > from)) return;
    for (let n = 1000; n <= to; n *= 10) {
      if (from < n) EE.state.log(s, EE.format.short(n) + ' colonies.', now);
    }
    const all = galaxyRoom(s);
    for (const mark of EE.data.galaxy.shares) {
      if (from < mark.at * all && to >= mark.at * all) EE.state.log(s, mark.log, now);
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
    levelPlan,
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
    stageOf,
    yieldOf,
    levelOf,
    techCost,
    driveReach,
    expansionOpen,
    colonyCounts,
    colonyTotal,
    colonyEquivalents,
    frontier,
    systemsWithin,
    regionIndex,
    regionLine,
    growthRate,
    room,
    galaxyRoom,
    expansionTick,
    colonyGrowth,
    frontierTotals,
    frontierFill,
    growthModel,
    etaGrowing,
  };
})(globalThis.EE);
