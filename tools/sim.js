// Pacing bot: plays the Sol phase, the colony-ship phase, the expansion and the intergalactic jumps
// headless and reports when each technology is researched, when FTL I is reached (PLAN.md target: about
// 10–30 minutes of play), when the 100th colony is founded (target: about an hour from a new game), how the
// colonies spread through the Milky Way after that, and when each jump is made.
//
// Run: node tools/sim.js [--cps 4] [--every 1] [--hours 30] [--fleet] [--jumps N] [--quiet]
//   --cps N      presses of Mine per second until Autonomous Mining (0 = never clicks)
//   --every N    seconds between the bot's decisions (300 = a player checking in every 5 minutes); after
//                the hundredth colony it decides at most every 5 seconds
//   --hours N    give up after this much game time
//   --fleet      stop at the 100th colony
//   --jumps N    play on until N intergalactic jumps (default: stop at 70% of the Milky Way)
//
// The bot researches whatever it can afford. It launches every ready colony ship it can fuel and
// keeps the yard's queue full. Then it picks a goal, the open technology it can afford soonest,
// and buys buildings while a purchase does not push that goal (or the next ship) back, taking the
// one that raises its income the most per second of income spent. A player saving up for the
// next technology does the same. After the hundredth colony Sol's structures no longer matter: it
// researches every technology it can afford, then buys repeatable research and infrastructure one at a
// time while a purchase brings the goal closer (or leaves it where it was), taking the one that brings
// it closest. With nothing left to save for, it buys the cheapest. The next intergalactic jump is a goal
// like a technology, and the bot jumps as soon as it can. It spends Ark Cores at once on the cheapest Ark
// upgrade, leaving out Long Watch (only the offline cap).
'use strict';
const path = require('node:path');

function load() {
  if (globalThis.EE && globalThis.EE.engine && globalThis.EE.data.research) return globalThis.EE;
  const JS = path.join(__dirname, '..', 'js');
  for (const f of ['namespace', 'config', 'data/resources', 'data/sol', 'data/tiers', 'data/research', 'data/stars',
    'data/fleet', 'data/galaxy', 'data/infrastructure', 'data/intergalactic', 'data/ark', 'format', 'state', 'engine']) {
    require(path.join(JS, f + '.js'));
  }
  return globalThis.EE;
}

// What one more building of this kind adds to production (exact, auto-mining included).
function gainOf(E, s, def, prod) {
  const id = def.id;
  const owned = s.buildings[id] || 0;
  s.buildings[id] = owned + 1;
  const after = E.production(s);
  if (owned) s.buildings[id] = owned;
  else delete s.buildings[id];
  const gain = {};
  for (const r of Object.keys(after)) gain[r] = after[r] - prod[r];
  return gain;
}

// Seconds until `cost` is affordable after paying `spend` now, with production raised by `extra`.
function etaAfter(have, prod, cost, spend, extra) {
  let t = 0;
  for (const r of Object.keys(cost)) {
    const short = cost[r] - ((have[r] || 0) - (spend[r] || 0));
    if (short <= 0) continue;
    const p = (prod[r] || 0) + (extra[r] || 0);
    t = Math.max(t, p > 0 ? short / p : Infinity);
  }
  return t;
}

// Adds the colonies founded since `before` to the timeline (the first and every tenth).
function noteColonies(E, s, before, timeline, how) {
  for (let n = before + 1; n <= s.fleet.founded; n++) {
    if (n === 1 || n % 10 === 0) timeline.push([s.time.cycle, 'Colony ' + n + how, Object.assign({}, E.production(s))]);
  }
}

// Launches what it can fuel and fills the yard's queue while an order does not push back the
// goal. Returns the price of the next ship action it is waiting for (null when there is none).
function fleetStep(E, s, goal, timeline) {
  if (!E.fleetOpen(s)) return null;
  const before = s.fleet.founded;
  const m = E.mods(s);
  while (E.launch(s, 0, m));
  // A player saving up switches Standing Orders off so the yard does not spend the savings.
  const delays = () => {
    const prod = E.production(s);
    return !!goal && etaAfter(s.resources, prod, goal.cost, E.hullCost(s, m), {}) > E.eta(s.resources, goal.cost, prod) * (1 + 1e-9) + 1e-9;
  };
  while (E.canOrder(s, m) && !delays()) E.orderShip(s);
  s.fleet.autoBuild = !delays();
  noteColonies(E, s, before, timeline, '');
  if (!E.fleetOpen(s)) return null;
  if (s.fleet.ready) return E.launchCost(s, m);
  if (!E.orderBlock(s, m)) return E.hullCost(s, m);
  return null;
}

function decide(EE, s, o, timeline) {
  const E = EE.engine;
  if (E.expansionOpen(s)) return expansionStep(EE, s, timeline);
  for (;;) {
    const ready = EE.data.research.filter((t) => !t.repeat && E.canResearch(s, t.id));
    if (!ready.length) break;
    ready.sort((a, b) => (a.cost.research || 0) - (b.cost.research || 0));
    E.research(s, ready[0].id, 0);
    timeline.push([s.time.cycle, ready[0].name, Object.assign({}, E.production(s))]);
  }

  let prod = E.production(s);
  let goal = null;
  for (const t of EE.data.research) {
    if (E.techAvailable(s, t) && (!goal || E.eta(s.resources, t.cost, prod) < E.eta(s.resources, goal.cost, prod))) goal = t;
  }
  const ship = fleetStep(E, s, goal, timeline);
  if (E.expansionOpen(s)) return;
  prod = E.production(s);

  for (let guard = 0; guard < 2000; guard++) {
    // Rank buildings by time to afford plus time to pay back (growth summed over resources).
    const ranked = [];
    for (const def of EE.data.sol.buildings) {
      if (!E.isVisible(s, def)) continue;
      const cost = E.costOf(def, s.buildings[def.id] || 0, 1);
      const gain = gainOf(E, s, def, prod);
      let seconds = 0;
      for (const r of Object.keys(cost)) seconds = Math.max(seconds, cost[r] / Math.max(prod[r], 1e-9));
      let worth = 0;
      for (const r of Object.keys(gain)) worth += gain[r] / Math.max(prod[r], 1e-9);
      if (worth > 0) ranked.push({ def, cost, gain, score: E.eta(s.resources, cost, prod) + seconds / worth });
    }
    ranked.sort((a, b) => a.score - b.score);

    // Buy the best one that does not push back the goal, the next ship or the best building still
    // being saved for.
    const holds = (goal ? [goal.cost] : []).concat(ship ? [ship] : []);
    let saving = false;
    let bought = false;
    for (const c of ranked) {
      const delays = holds.some((h) => etaAfter(s.resources, prod, h, c.cost, c.gain) > E.eta(s.resources, h, prod) * (1 + 1e-9) + 1e-9);
      if (delays) continue;
      if (!E.canPay(s.resources, c.cost)) {
        if (!saving) { holds.push(c.cost); saving = true; }
        continue;
      }
      E.buy(s, c.def.id, '1');
      bought = true;
      break;
    }
    if (!bought) break;
    prod = E.production(s);
  }
  E.updateSeen(s);
}

// Researches every one-time technology it can afford, cheapest first. Drives note how full the
// frontier was when they were bought.
function researchAll(EE, s, timeline) {
  const E = EE.engine;
  for (;;) {
    const ready = EE.data.research.filter((t) => !t.repeat && E.canResearch(s, t.id));
    if (!ready.length) return;
    ready.sort((a, b) => (a.cost.research || 0) - (b.cost.research || 0));
    const t = ready[0];
    const drive = t.effects.some((e) => e.type === 'frontier') && E.expansionOpen(s);
    const f = drive ? E.frontierTotals(s) : null;
    E.research(s, t.id, 0);
    timeline.push([s.time.cycle, t.name, Object.assign({}, E.production(s)), undefined, f ? f.n / f.reach : undefined]);
  }
}

// What the bot can buy after the hundredth colony besides one-time research: the next level of each
// repeatable technology and the next piece of each kind of infrastructure, with their prices.
function extras(EE, s) {
  const E = EE.engine;
  const out = [];
  for (const t of EE.data.research) if (t.repeat && E.techAvailable(s, t)) out.push({ id: t.id, tech: true, cost: E.techCost(s, t) });
  for (const def of EE.data.infrastructure) {
    if (E.isAvailable(s, def)) out.push({ id: def.id, tech: false, cost: E.costOf(def, s.buildings[def.id] || 0, 1) });
  }
  return out;
}

// Seconds until the goal is affordable if `c` were bought now (the purchase is undone).
function etaWith(E, s, goal, c) {
  const map = c.tech ? s.levels : s.buildings;
  const had = map[c.id];
  const saved = Object.assign({}, s.resources);
  for (const r of Object.keys(c.cost)) s.resources[r] -= c.cost[r];
  map[c.id] = (had || 0) + 1;
  try {
    return E.etaGrowing(s, goal, E.rates(s));
  } finally {
    Object.assign(s.resources, saved);
    if (had) map[c.id] = had;
    else delete map[c.id];
  }
}

// Jumps while it can, then spends the Ark Cores.
function jumpStep(EE, s) {
  const E = EE.engine;
  while (E.jump(s, 0));
  for (let guard = 0; guard < 1000; guard++) {
    let best = null;
    let price = Infinity;
    for (const def of EE.data.ark) {
      if (E.arkBlock(s, def) || def.effects.every((e) => e.type === 'offline')) continue;
      const c = E.arkCost(s, def);
      if (c < price) { best = def; price = c; }
    }
    if (!best || !E.buyArk(s, best.id, 0)) return;
  }
}

function expansionStep(EE, s, timeline) {
  const E = EE.engine;
  researchAll(EE, s, timeline);
  jumpStep(EE, s);
  const r = E.rates(s);
  const model = E.growthModel(s, r);
  let goal = null;
  let wait = Infinity;
  for (const t of EE.data.research) {
    if (t.repeat || !E.techAvailable(s, t)) continue;
    const eta = E.etaGrowing(s, t.cost, r, model);
    if (!goal || eta < wait) { goal = t; wait = eta; }
  }
  if (!E.jumpBlock(s)) {
    const cost = E.jumpCost(s);
    const eta = E.etaGrowing(s, cost, r, model);
    if (!goal || eta < wait) { goal = { cost }; wait = eta; }
  }
  for (let guard = 0; guard < 1000; guard++) {
    const list = extras(EE, s).filter((c) => E.canPay(s.resources, c.cost));
    if (!list.length) return;
    let best = null;
    if (goal) {
      let bestEta = Infinity;
      for (const c of list) {
        const eta = etaWith(E, s, goal.cost, c);
        if (eta < bestEta) { bestEta = eta; best = c; }
      }
      if (!(bestEta <= wait * (1 + 1e-9) + 1e-6)) return;
      wait = bestEta;
    } else {
      let bestShare = Infinity;
      for (const c of list) {
        let share = 0;
        for (const id of Object.keys(c.cost)) share = Math.max(share, c.cost[id] / Math.max(s.resources[id], 1e-9));
        if (share < bestShare) { bestShare = share; best = c; }
      }
    }
    if (best.tech) E.research(s, best.id, 0);
    else E.buy(s, best.id, '1', 0);
  }
}

// Adds the expansion's marks passed since `before` colonies (`home`: the share of the Milky Way settled
// then): every power of ten from a thousand and the shares of the Milky Way in SHARES.
const SHARES = [0.01, 0.1, 0.5, 0.7, 0.99];
function noteGrowth(E, s, before, home, timeline) {
  const after = E.colonyTotal(s);
  const p = () => Object.assign({}, E.production(s));
  for (let n = 1000; n <= after; n *= 10) if (before < n) timeline.push([s.time.cycle, n, p(), 'colonies']);
  const share = E.milkyWayShare(s);
  for (const f of SHARES) if (home < f && share >= f) timeline.push([s.time.cycle, f, p(), 'share']);
}

// o.state: play on from this state (a copy) instead of a new game; o.stop(s): stop when it returns true;
// o.jumps: play on until this many jumps instead of stopping at o.share of the Milky Way.
function run(opts) {
  const o = Object.assign({ cps: 4, every: 1, hours: 30, fleet: false, share: 0.7, jumps: 0 }, opts);
  const EE = load();
  const E = EE.engine;
  const s = o.state ? JSON.parse(JSON.stringify(o.state)) : EE.state.create(0);
  const timeline = [];
  const start = s.time.cycle;
  let nextDecision = start;
  let presses = 0;
  const colonyAt = [];
  const shareAt = {};
  const done = () => (o.fleet ? s.flags.selfSustaining
    : o.jumps ? E.jumps(s) >= o.jumps || E.jumpBlock(s) === 'universe'
      : E.expansionOpen(s) && E.milkyWayShare(s) >= o.share) || (o.stop && o.stop(s));
  // Jumps made by the bot or by Standing Ark Orders go in the timeline after each step.
  let jumpsSeen = E.jumps(s);
  const noteJumps = () => {
    for (; jumpsSeen < E.jumps(s); jumpsSeen++) {
      timeline.push([s.time.cycle, jumpsSeen + 1, Object.assign({}, E.production(s)), 'jump', s.expansion.waves[jumpsSeen + 1].galaxies]);
    }
  };
  for (let t = start; t < o.hours * 3600 && !done();) {
    // The expansion's growth has a closed form, so its steps can be long, and the bot decides less often.
    const every = E.expansionOpen(s) ? Math.max(5, o.every) : o.every;
    const step = E.expansionOpen(s) ? 5 : 0.25;
    const founded = s.fleet.founded;
    const before = E.expansionOpen(s) ? E.colonyTotal(s) : Infinity;
    const home = E.expansionOpen(s) ? E.milkyWayShare(s) : 0;
    E.tick(s, step);
    t += step;
    noteColonies(E, s, founded, timeline, ' (automatic)');
    if (before < Infinity) noteGrowth(E, s, before, home, timeline);
    if (o.cps > 0 && !E.mods(s).autoMine) {
      presses += o.cps * step;
      for (; presses >= 1; presses -= 1) E.mine(s);
    }
    noteJumps();
    if (t >= nextDecision - 1e-9) {
      nextDecision = Math.max(nextDecision + every, t);
      decide(EE, s, o, timeline);
      noteJumps();
    }
    while (colonyAt.length < s.fleet.founded) colonyAt.push(s.time.cycle);
  }
  for (const [t, what, , kind] of timeline) if (kind === 'share' && !(what in shareAt)) shareAt[what] = t;
  const jumpAt = [];
  for (const [t, what, , kind] of timeline) if (kind === 'jump') jumpAt[what] = t;
  const techAt = {};
  const fillAt = {};
  for (const [t, what, , kind, fill] of timeline) {
    if (kind) continue;
    techAt[what] = t;
    if (fill !== undefined) fillAt[what] = fill;
  }
  return {
    state: s,
    timeline,
    ftl1At: s.flags.ftl1 ? s.stats.ftl1At : null,
    colony100At: s.flags.selfSustaining ? s.stats.colony100At : null,
    colonyAt,  // seconds at which each colony was founded
    shareAt,   // seconds at which the colonies first filled each share of the Milky Way (SHARES)
    jumpAt,    // seconds at which each jump was made (jumpAt[1] is the first)
    techAt,    // seconds at which each technology was researched, by name
    fillAt,    // how full the frontier was when each drive after the hundredth colony was researched, by name
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const opt = (name, dflt) => {
    const i = args.indexOf('--' + name);
    return i >= 0 ? Number(args[i + 1]) : dflt;
  };
  const o = { cps: opt('cps', 4), every: opt('every', 1), hours: opt('hours', 30), fleet: args.includes('--fleet'), jumps: opt('jumps', 0) };
  const EE = load();
  const E = EE.engine;
  const r = run(o);
  const hms = (sec) => (sec >= 3600 ? Math.floor(sec / 3600) + 'h ' + String(Math.floor((sec % 3600) / 60)).padStart(2, '0') + 'm'
    : Math.floor(sec / 60) + 'm ' + String(Math.floor(sec % 60)).padStart(2, '0') + 's');
  const F = EE.format;
  if (!args.includes('--quiet')) {
    console.log('     time  event                                                     materials/s          energy/s        research/s (after it)');
    for (const [t, what, p, kind] of r.timeline) {
      const name = kind === 'colonies' ? F.short(what) + ' colonies'
        : kind === 'share' ? F.percent(what) + ' of the Milky Way'
          : kind === 'jump' ? 'Jump ' + what + ': ' + F.short(r.timeline.find((x) => x[3] === 'jump' && x[1] === what)[4]) + ' galaxies' : what;
      console.log(hms(t).padStart(9) + '  ' + name.padEnd(50) + F.num(p.materials).padStart(19) +
        F.num(p.energy).padStart(18) + F.num(p.research).padStart(18));
    }
  }
  const owned = EE.data.sol.buildings.map((b) => b.name + ' ' + (r.state.buildings[b.id] || 0)).join(', ');
  console.log('\nBot: ' + o.cps + ' presses/s until Autonomous Mining, decides every ' + o.every + ' s');
  console.log(r.ftl1At ? 'FTL I reached at ' + hms(r.ftl1At) : 'FTL I not reached within ' + o.hours + ' h');
  console.log(r.colony100At ? '100 colonies at ' + hms(r.colony100At) + ' (' + hms(r.colony100At - r.ftl1At) + ' after FTL I)'
    : 'Colonies within ' + o.hours + ' h: ' + r.state.fleet.founded);
  if (!o.fleet && r.colony100At) {
    for (const f of SHARES) {
      if (r.shareAt[f]) console.log(F.percent(f).padStart(4) + ' of the Milky Way at ' + hms(r.shareAt[f]));
    }
  }
  console.log('Buildings: ' + owned);
  if (r.colony100At) {
    const s = r.state;
    const drives = Object.keys(r.fillAt).map((name) => name.split(':')[0] + ' ' + hms(r.techAt[name]) + ' (' +
      F.percent(r.fillAt[name]) + ' full)');
    console.log('Drives, with how full the frontier was: ' + drives.join(', '));
    const levels = EE.data.research.filter((t) => t.repeat).map((t) => t.name + ' ' + E.levelOf(s, t.id));
    console.log('Repeatable research: ' + levels.join(', '));
    const infra = EE.data.infrastructure.map((d) => d.plural + ' ' + (s.buildings[d.id] || 0));
    const m = E.mods(s);
    console.log('Infrastructure: ' + infra.join(', ') + '. Growth ×' + m.growth.toFixed(2) + ', range +' +
      F.percent(m.range) + ', output ×' + ['materials', 'energy', 'research'].map((id) => m.resource[id].toPrecision(3)).join(' / '));
    if (r.jumpAt.length) {
      const gaps = [];
      for (let k = 1; k < r.jumpAt.length; k++) gaps.push(k + ': ' + hms(r.jumpAt[k]) + (k > 1 ? ' (+' + hms(r.jumpAt[k] - r.jumpAt[k - 1]) + ')' : ''));
      console.log('Jumps: ' + gaps.join(', '));
      const ark = EE.data.ark.filter((d) => E.arkLevel(s, d.id)).map((d) => d.name + ' ' + E.arkLevel(s, d.id));
      console.log('Galaxies held ' + F.short(E.galaxiesHeld(s)) + ', Ark Cores earned ' + s.ark.earned + ' (' + s.ark.cores +
        ' unspent). Ark: ' + (ark.join(', ') || 'none') + '. Branching ' + m.branching + ', seeds ' + F.short(m.seeds) +
        ', supply ' + m.supply.toPrecision(3) + ', jump price ×' + m.jumpCost.toPrecision(3));
    }
  }
}

module.exports = { run };
