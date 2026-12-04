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

  // ----- multipliers from research, infrastructure and the Ark tree -----
  // Effects with x multiply once. Effects with pct count every level of repeatable research and every
  // piece of infrastructure: they add up, and the sum multiplies (1 + sum). Ark upgrades (data/ark.js)
  // apply once per level: x multiplies again each level, and the Ark's growth shares make a pool of their own.
  function mods(s) {
    const IG = EE.data.intergalactic;
    const m = {
      building: {}, resource: { materials: 1, energy: 1, research: 1 }, mine: 1, minePct: 0, autoMine: 0,
      colony: { materials: 1, energy: 1, research: 1 },
      hull: 1, build: 1, launch: 1, queue: EE.data.fleet.queue, autoLaunch: false, autoBuild: false,
      frontier: 0, growth: 1, range: 0, stage: {},
      supply: 0, branching: IG.branching, seeds: IG.seeds, jumpCost: 1, offline: 0, autoBuy: false, autoJump: false,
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
      else if (e.type === 'supply') m.supply += e.rate;
    };
    for (const t of EE.data.research) {
      const n = t.repeat ? levelOf(s, t.id) : s.techs[t.id] ? 1 : 0;
      if (n) for (const e of t.effects) apply(e, n);
    }
    for (const def of EE.data.infrastructure) {
      const n = s.buildings[def.id] || 0;
      if (n) for (const e of def.effects) apply(e, n);
    }
    let arkGrowth = 0;
    let supplyX = 1;
    const levels = (s.ark && s.ark.levels) || {};
    for (const def of EE.data.ark) {
      const n = levels[def.id] || 0;
      if (!n) continue;
      for (const e of def.effects) {
        if (e.type === 'branching') m.branching += e.add * n;
        else if (e.type === 'seeds') m.seeds *= Math.pow(e.x, n);
        else if (e.type === 'supply') supplyX *= Math.pow(e.x, n);
        else if (e.type === 'output') for (const r of EE.data.resourceIds) m.resource[r] *= Math.pow(e.x, n);
        else if (e.type === 'growth') arkGrowth += e.pct * n;
        else if (e.type === 'jumpCost') m.jumpCost *= Math.pow(e.x, n);
        else if (e.type === 'offline') m.offline += e.hours * 3600 * n;
        else if (e.type === 'autoBuy' || e.type === 'autoJump') m[e.type] = true;
      }
    }
    for (const r of EE.data.resourceIds) m.resource[r] *= 1 + add[r];
    m.growth *= (1 + add.growth) * (1 + arkGrowth);
    m.range = add.range;
    m.supply *= supplyX;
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
    if (grown) logGrowth(s, grown);
    arkTick(s, r.mods);
  }

  // The Ark's automation, offline too: infrastructure builds itself, and the next wave launches as soon as
  // its research is paid for.
  function arkTick(s, m) {
    if (m.autoBuy && s.ark.autoBuy) buyAll(s, undefined, EE.data.infrastructure);
    if (m.autoJump && s.ark.autoJump) jump(s, undefined, m);
  }

  // The most time away that is simulated: the base cap plus the Ark's Long Watch.
  function offlineCap(s) {
    return C.OFFLINE_CAP_SECONDS + mods(s).offline;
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
  // From the hundredth colony on, colonies are buckets per kind of world in each wave of galaxies: the Milky
  // Way, then one wave per intergalactic jump. Every galaxy counts as the size of the Milky Way, and the
  // frontier reaches as far in each. A bucket's room is the star systems within the frontier times its
  // worlds per system; the colonies of a wave grow logistically toward the wave's room, fed by the colonists
  // older waves send (supply), and new colonies go to each kind in proportion to its free room.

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

  function galaxiesHeld(s) {
    let n = 0;
    for (const w of s.expansion.waves) n += w.galaxies;
    return n;
  }

  // Room for colonies of each kind, over all waves, within the frontier.
  function room(s, m) {
    const sys = systemsWithin(frontier(s, m));
    const galaxies = galaxiesHeld(s);
    const out = {};
    for (const t of EE.data.tiers) out[t.id] = galaxies * sys * t.perSystem;
    return out;
  }

  // Room for colonies in one whole galaxy.
  function roomPerGalaxy() {
    let per = 0;
    for (const t of EE.data.tiers) per += t.perSystem;
    return EE.data.galaxy.systems * per;
  }

  // Room for colonies in every galaxy held, frontier or not: what "settled" is measured against.
  function galaxyRoom(s) {
    return galaxiesHeld(s) * roomPerGalaxy();
  }

  // The share of the Milky Way (the first wave) settled.
  function milkyWayShare(s) {
    const w = s.expansion.waves[0];
    if (!w) return 0;
    let n = 0;
    for (const t of EE.data.tiers) n += w.colonies[t.id] || 0;
    return n / roomPerGalaxy();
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

  // Every wave's state (as waveState, plus `wave` itself) and `a`, the supply it receives: m.supply
  // colonists a second for every colony in the waves before it.
  function waveStates(s, m) {
    const mm = m || mods(s);
    const sys = systemsWithin(frontier(s, mm));
    let older = 0;
    return s.expansion.waves.map((w) => {
      const ws = waveState(w, sys);
      ws.wave = w;
      ws.a = mm.supply * older;
      older += ws.n;
      return ws;
    });
  }

  // One wave's growth over t seconds in closed form. dC/dt = (gC + a)(1 − C/K): C colonies, K the most
  // the wave holds, a the supply. With u = C + a/g this is a logistic in u, with rate g(K + a/g)/K and
  // room K + a/g. Returns the colonies gained and `area`, the integral over the t seconds of the colonies
  // above their starting count.
  function waveGrowth(n, free, g, a, t) {
    if (!(free > 0) || !(t > 0) || !(g > 0) || !(n > 0 || a > 0)) return { gain: 0, area: 0 };
    const K = n + free;
    const c = a > 0 ? a / g : 0;
    const u0 = n + c;
    const K2 = K + c;
    const rt = ((g * K2) / K) * t;
    if (rt > 700) return { gain: free, area: Math.max(0, free * t - (K / g) * Math.log(K2 / u0)) };  // long since full
    const k = Math.expm1(rt);
    const gain = Math.min(free, (u0 * k * free) / (K2 + u0 * k));
    const area = (K / g) * Math.log1p((u0 * k) / K2) - u0 * t;
    return { gain, area: Math.min(gain * t, Math.max(0, area)) };
  }

  // New colonies per second in one wave right now.
  function waveRate(ws, g) {
    return ws.reach > 0 ? ((g * ws.n + ws.a) * ws.free) / ws.reach : 0;
  }

  // Grows every wave for dt seconds. Returns the colonies before and after, the area (the integral over the
  // step of colonies above their starting count) and the Milky Way's colonies before and after (`home`).
  function expansionTick(s, dt, m) {
    if (!expansionOpen(s) || !(dt > 0)) return null;
    const mm = m || mods(s);
    const g = growthRate(s, mm);
    const out = { from: 0, to: 0, area: 0, home: null };
    for (const ws of waveStates(s, mm)) {
      const { gain, area } = waveGrowth(ws.n, ws.free, g, ws.a, dt);
      if (gain > 0) {
        for (const t of EE.data.tiers) {
          if (ws.freeBy[t.id] > 0) ws.wave.colonies[t.id] = (ws.wave.colonies[t.id] || 0) + (gain * ws.freeBy[t.id]) / ws.free;
        }
      }
      if (!out.home) out.home = { from: ws.n, to: ws.n + gain };
      out.from += ws.n;
      out.to += ws.n + gain;
      out.area += area;
    }
    return out;
  }

  // New colonies per second right now.
  function colonyGrowth(s, m) {
    if (!expansionOpen(s)) return 0;
    const mm = m || mods(s);
    const g = growthRate(s, mm);
    let rate = 0;
    for (const ws of waveStates(s, mm)) rate += waveRate(ws, g);
    return rate;
  }

  // Colonies now and the most the frontier holds, over all waves.
  function frontierTotals(s, m) {
    let n = 0;
    let reach = 0;
    for (const ws of waveStates(s, m)) {
      n += ws.n;
      reach += ws.reach;
    }
    return { n, reach };
  }

  // The first time t (within a twentieth of a second) at which ok(t) holds, for an ok that keeps holding
  // once it does; Infinity if that is more than about a million years away. `guess` is a time to start from.
  function firstTime(ok, guess) {
    let hi = guess > 0 && Number.isFinite(guess) ? guess : 3600;
    for (let i = 0; i < 40 && !ok(hi); i++) hi *= 2;
    if (!ok(hi)) return Infinity;
    let lo = 0;
    for (let i = 0; i < 90 && hi - lo > 0.05; i++) {
      const mid = (lo + hi) / 2;
      if (ok(mid)) hi = mid;
      else lo = mid;
    }
    return hi;
  }

  // Colonies, the most the frontier holds, and the seconds until they reach `share` of it (0 if they
  // already have, Infinity if they cannot grow). Each wave's supply stays as it is now.
  function frontierFill(s, m, share) {
    const mm = m || mods(s);
    const g = growthRate(s, mm);
    const list = waveStates(s, mm);
    let n = 0;
    let reach = 0;
    for (const ws of list) {
      n += ws.n;
      reach += ws.reach;
    }
    const target = (share || 0.99) * reach;
    let seconds = 0;
    if (n < target) {
      const at = (t) => {
        let c = 0;
        for (const ws of list) c += ws.n + waveGrowth(ws.n, ws.free, g, ws.a, t).gain;
        return c >= target * (1 - 1e-12);
      };
      seconds = firstTime(at);
    }
    return { colonies: n, reach, seconds };
  }

  // How production will rise as the colonies grow toward the frontier: colonies now, the most the
  // frontier holds, g, the waves that can grow, and production per extra colony. null when there is no
  // growth to count on. `r` is rates(s).
  function growthModel(s, r) {
    if (!expansionOpen(s)) return null;
    const g = growthRate(s, r.mods);
    const all = waveStates(s, r.mods);
    const waves = all.filter((ws) => ws.free > 0 && (ws.n > 0 || ws.a > 0));
    if (!waves.length || !(g > 0)) return null;
    let n = 0;
    let reach = 0;
    for (const ws of all) {
      n += ws.n;
      reach += ws.reach;
    }
    // Production per extra colony: the rates with a few more colonies, spread the way growth spreads them.
    const saved = s.expansion.waves.map((w) => Object.assign({}, w.colonies));
    const d = Math.max(1, n * 1e-6);  // production is linear in the colonies, so any step size will do
    const free = reach - n;
    for (const ws of all) {
      for (const id of Object.keys(ws.freeBy)) ws.wave.colonies[id] = (ws.wave.colonies[id] || 0) + (d * ws.freeBy[id]) / free;
    }
    let more;
    try {
      more = rates(s).prod;
    } finally {
      s.expansion.waves.forEach((w, i) => { w.colonies = saved[i]; });
    }
    const slope = {};
    for (const id of Object.keys(more)) slope[id] = (more[id] - r.prod[id]) / d;
    return { n, reach, g, slope, waves: waves.map((ws) => ({ n: ws.n, free: ws.free, a: ws.a })) };
  }

  // Seconds until `cost` is affordable while the colonies keep growing toward the frontier.
  // `r` is rates(s); pass growthModel(s, r) as `model` to reuse it across several costs.
  function etaGrowing(s, cost, r, model) {
    const flat = eta(s.resources, cost, r.prod);
    const gm = model === undefined ? growthModel(s, r) : model;
    if (!(flat > 0) || !gm) return flat;
    const above = (t) => {
      let a = 0;
      for (const w of gm.waves) a += waveGrowth(w.n, w.free, gm.g, w.a, t).area;
      return a;
    };
    const enough = (t) => {
      const a = above(t);
      return Object.keys(cost).every((id) => (s.resources[id] || 0) + r.prod[id] * t + gm.slope[id] * a >= cost[id] * (1 - 1e-9));
    };
    return firstTime(enough, flat);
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

  // Log lines as the colonies pass each power of ten from a thousand, and as the Milky Way passes each
  // share settled. `grown` is what expansionTick returned.
  function logGrowth(s, grown, now) {
    if (grown.to > grown.from) {
      for (let n = 1000; n <= grown.to; n *= 10) {
        if (grown.from < n) EE.state.log(s, EE.format.short(n) + ' colonies.', now);
      }
    }
    const h = grown.home;
    if (!h || !(h.to > h.from)) return;
    const all = roomPerGalaxy();
    for (const mark of EE.data.galaxy.shares) {
      if (h.from < mark.at * all && h.to >= mark.at * all) EE.state.log(s, mark.log, now);
    }
  }

  // ----- intergalactic jumps (data/intergalactic.js) -----
  // Once FTL IX puts the whole Milky Way in reach, each jump sends seed arks to a new wave of galaxies:
  // Andromeda first, then B (the branching factor) for every galaxy of the newest wave. A jump costs research
  // for every galaxy held, resets nothing, and grants Ark Cores for the Ark tree (data/ark.js).
  function jumpOpen(s) {
    return expansionOpen(s) && !!s.techs[EE.data.intergalactic.needs];
  }

  // Jumps made so far: every wave after the Milky Way.
  function jumps(s) {
    return Math.max(0, s.expansion.waves.length - 1);
  }

  // Galaxies in the next wave: one for the first jump, then B for every galaxy of the newest wave, never
  // more than the galaxies of the observable universe not held yet.
  function nextWaveSize(s, m) {
    const waves = s.expansion.waves;
    if (!waves.length) return 0;
    const size = waves.length === 1 ? 1 : waves[waves.length - 1].galaxies * (m || mods(s)).branching;
    return Math.max(0, Math.min(size, EE.data.intergalactic.universe - galaxiesHeld(s)));
  }

  // The next jump's price: research for every galaxy held, ×costGrowth for every jump already made.
  function jumpCost(s, m) {
    const IG = EE.data.intergalactic;
    const c = IG.cost;
    const k = galaxiesHeld(s) * Math.pow(IG.costGrowth || 1, jumps(s)) * (m || mods(s)).jumpCost;
    const out = {};
    for (const r of Object.keys(c)) out[r] = c[r] * k;
    return out;
  }

  // Ark Cores for a jump to a wave of `size` galaxies.
  function coresFor(size) {
    const c = EE.data.intergalactic.cores;
    return c.base + Math.floor(Math.log10(size + 1) * c.perDecade + 1e-9);
  }

  // Why the next jump cannot be made right now ('' when it can, apart from the price).
  function jumpBlock(s, m) {
    if (!jumpOpen(s)) return 'closed';
    if (!(nextWaveSize(s, m) >= 1)) return 'universe';
    return '';
  }

  function canJump(s, m) {
    const mm = m || mods(s);
    return !jumpBlock(s, mm) && canPay(s.resources, jumpCost(s, mm));
  }

  // The structure reached with `held` galaxies (the largest whose count is held), and the next one.
  function structureOf(held) {
    const list = EE.data.intergalactic.structures;
    let out = list[0];
    for (const x of list) if (x.at <= held) out = x;
    return out;
  }

  function nextStructure(held) {
    return EE.data.intergalactic.structures.find((x) => x.at > held) || null;
  }

  // Where wave `index` (1 for the first jump) of `size` galaxies goes, if the galaxies held after it are
  // `heldAfter`: the real galaxies of the first waves (named), else the structure it settles in (wave).
  function waveDestination(index, size, heldAfter) {
    const IG = EE.data.intergalactic;
    if (index === 0) return { to: IG.structures[0].name };
    const named = IG.named[index - 1];
    if (named && named.galaxies === size) return { to: named.to, named };
    const st = IG.structures.find((x) => x.wave && x.at >= heldAfter) || IG.structures[IG.structures.length - 1];
    return { to: st.wave };
  }

  // A new wave: `galaxies` galaxies with `seeds` colonies each, spread over the kinds of world by room.
  function seedWave(galaxies, seeds) {
    let per = 0;
    for (const t of EE.data.tiers) per += t.perSystem;
    const colonies = {};
    for (const t of EE.data.tiers) colonies[t.id] = (galaxies * seeds * t.perSystem) / per;
    return { galaxies, colonies };
  }

  // Makes the next jump: pays for it, seeds the new wave and grants its Ark Cores. Returns
  // { wave, galaxies, cores }, or null.
  function jump(s, now, m) {
    const mm = m || mods(s);
    if (!canJump(s, mm)) return null;
    const index = s.expansion.waves.length;
    const size = nextWaveSize(s, mm);
    const before = galaxiesHeld(s);
    pay(s, jumpCost(s, mm));
    s.expansion.waves.push(seedWave(size, mm.seeds));
    const cores = coresFor(size);
    s.ark.cores += cores;
    s.ark.earned += cores;
    const t = Math.max(s.time.cycle, 1e-9);
    if (s.stats.firstJumpAt) {
      const gap = t - s.stats.lastJumpAt;
      if (!s.stats.fastestJump || gap < s.stats.fastestJump) s.stats.fastestJump = Math.max(gap, 1e-9);
    } else {
      s.stats.firstJumpAt = t;
    }
    s.stats.lastJumpAt = t;
    s.flags.intergalactic = true;
    const F = EE.format;
    const dest = waveDestination(index, size, before + size);
    const seeds = F.short(mm.seeds) + (mm.seeds === 1 ? ' colony' : ' colonies');
    const head = 'Seed Ark Wave ' + index;
    const msg = dest.named
      ? head + ' reaches ' + dest.to + ', ' + (size > 1 ? 'up to ' : '') + F.distance(dest.named.ly) + ' away: ' + seeds +
        ' founded' + (size > 1 ? ' in each galaxy.' : '.')
      : head + ': ' + F.short(size) + (size === 1 ? ' galaxy ' : ' galaxies ') + dest.to + ', ' + seeds + ' founded in each.';
    EE.state.log(s, msg + ' +' + cores + (cores === 1 ? ' Ark Core.' : ' Ark Cores.'), now);
    for (const x of EE.data.intergalactic.structures) {
      if (x.log && before < x.at && before + size >= x.at) EE.state.log(s, x.log, now);
    }
    return { wave: index, galaxies: size, cores };
  }

  // ----- the Ark tree (data/ark.js) -----
  function arkItem(id) {
    return EE.data.ark.find((x) => x.id === id);
  }

  function arkLevel(s, id) {
    return (s.ark.levels && s.ark.levels[id]) || 0;
  }

  // Ark Cores for the next level of an upgrade.
  function arkCost(s, def) {
    return Math.round(def.cost * Math.pow(def.costGrowth || 1, arkLevel(s, def.id)));
  }

  // Why an upgrade cannot be bought right now ('' when it can, apart from the price): 'max' or 'needs'.
  function arkBlock(s, def) {
    if (def.max && arkLevel(s, def.id) >= def.max) return 'max';
    if (def.needs && !s.techs[def.needs]) return 'needs';
    return '';
  }

  function canBuyArk(s, id) {
    const def = arkItem(id);
    return !!def && !arkBlock(s, def) && s.ark.cores >= arkCost(s, def);
  }

  function buyArk(s, id, now) {
    if (!canBuyArk(s, id)) return false;
    const def = arkItem(id);
    s.ark.cores -= arkCost(s, def);
    s.ark.levels[id] = arkLevel(s, id) + 1;
    EE.state.log(s, 'Ark upgrade: ' + def.name + (def.max === 1 ? '.' : ', level ' + s.ark.levels[id] + '.'), now);
    return true;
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
    roomPerGalaxy,
    galaxyRoom,
    milkyWayShare,
    waveStates,
    waveGrowth,
    waveRate,
    expansionTick,
    colonyGrowth,
    frontierTotals,
    frontierFill,
    growthModel,
    etaGrowing,
    offlineCap,
    jumpOpen,
    galaxiesHeld,
    jumps,
    nextWaveSize,
    jumpCost,
    coresFor,
    jumpBlock,
    canJump,
    jump,
    structureOf,
    nextStructure,
    waveDestination,
    seedWave,
    arkItem,
    arkLevel,
    arkCost,
    arkBlock,
    canBuyArk,
    buyArk,
  };
})(globalThis.EE);
