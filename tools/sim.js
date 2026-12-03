// Pacing bot: plays the Sol phase, the colony-ship phase and the expansion headless and reports when
// each technology is researched, when FTL I is reached (PLAN.md target: about 10–30 minutes of play),
// when the 100th colony is founded (target: about an hour from a new game), and how the colonies
// spread through the Milky Way after that.
//
// Run: node tools/sim.js [--cps 4] [--every 1] [--hours 30] [--fleet] [--quiet]
//   --cps N      presses of Mine per second until Autonomous Mining (0 = never clicks)
//   --every N    seconds between the bot's decisions (300 = a player checking in every 5 minutes)
//   --hours N    give up after this much game time
//   --fleet      stop at the 100th colony
//
// The bot researches whatever it can afford. It launches every ready colony ship it can fuel and
// keeps the yard's queue full. Then it picks a goal, the open technology it can afford soonest,
// and buys buildings while a purchase does not push that goal (or the next ship) back, taking the
// one that raises its income the most per second of income spent. A player saving up for the
// next technology does the same. After the hundredth colony it only researches: Sol's structures no
// longer matter.
'use strict';
const path = require('node:path');

function load() {
  if (globalThis.EE && globalThis.EE.engine && globalThis.EE.data.research) return globalThis.EE;
  const JS = path.join(__dirname, '..', 'js');
  for (const f of ['namespace', 'config', 'data/resources', 'data/sol', 'data/research', 'data/tiers', 'data/stars',
    'data/fleet', 'data/galaxy', 'format', 'state', 'engine']) {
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
  for (;;) {
    const ready = EE.data.research.filter((t) => E.canResearch(s, t.id));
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

// Adds the expansion's marks passed since `before` colonies: every power of ten from a thousand and
// the shares of the galaxy in SHARES.
const SHARES = [0.01, 0.1, 0.5, 0.7, 0.99];
function noteGrowth(E, s, before, timeline) {
  const after = E.colonyTotal(s);
  const p = () => Object.assign({}, E.production(s));
  for (let n = 1000; n <= after; n *= 10) if (before < n) timeline.push([s.time.cycle, n, p(), 'colonies']);
  const all = E.galaxyRoom(s);
  for (const f of SHARES) if (before < f * all && after >= f * all) timeline.push([s.time.cycle, f, p(), 'share']);
}

function run(opts) {
  const o = Object.assign({ cps: 4, every: 1, hours: 30, fleet: false, share: 0.7 }, opts);
  const EE = load();
  const E = EE.engine;
  const s = EE.state.create(0);
  const timeline = [];
  let nextDecision = 0;
  let presses = 0;
  const colonyAt = [];
  const shareAt = {};
  const done = () => (o.fleet ? s.flags.selfSustaining : E.expansionOpen(s) && E.colonyTotal(s) >= o.share * E.galaxyRoom(s));
  for (let t = 0; t < o.hours * 3600 && !done();) {
    // The expansion's growth has a closed form, so its steps can be long.
    const step = E.expansionOpen(s) ? Math.min(5, o.every) : 0.25;
    const founded = s.fleet.founded;
    const before = E.expansionOpen(s) ? E.colonyTotal(s) : Infinity;
    E.tick(s, step);
    t += step;
    noteColonies(E, s, founded, timeline, ' (automatic)');
    if (before < Infinity) noteGrowth(E, s, before, timeline);
    if (o.cps > 0 && !E.mods(s).autoMine) {
      presses += o.cps * step;
      for (; presses >= 1; presses -= 1) E.mine(s);
    }
    if (t >= nextDecision) {
      nextDecision += o.every;
      decide(EE, s, o, timeline);
    }
    while (colonyAt.length < s.fleet.founded) colonyAt.push(s.time.cycle);
  }
  for (const [t, what, , kind] of timeline) if (kind === 'share' && !(what in shareAt)) shareAt[what] = t;
  const techAt = {};
  for (const [t, what, , kind] of timeline) if (!kind) techAt[what] = t;
  return {
    state: s,
    timeline,
    ftl1At: s.flags.ftl1 ? s.stats.ftl1At : null,
    colony100At: s.flags.selfSustaining ? s.stats.colony100At : null,
    colonyAt,  // seconds at which each colony was founded
    shareAt,   // seconds at which the colonies first filled each share of the galaxy (SHARES)
    techAt,    // seconds at which each technology was researched, by name
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const opt = (name, dflt) => {
    const i = args.indexOf('--' + name);
    return i >= 0 ? Number(args[i + 1]) : dflt;
  };
  const o = { cps: opt('cps', 4), every: opt('every', 1), hours: opt('hours', 30), fleet: args.includes('--fleet') };
  const EE = load();
  const r = run(o);
  const hms = (sec) => (sec >= 3600 ? Math.floor(sec / 3600) + 'h ' + String(Math.floor((sec % 3600) / 60)).padStart(2, '0') + 'm'
    : Math.floor(sec / 60) + 'm ' + String(Math.floor(sec % 60)).padStart(2, '0') + 's');
  const F = EE.format;
  if (!args.includes('--quiet')) {
    console.log('     time  event                                       materials/s          energy/s        research/s (after it)');
    for (const [t, what, p, kind] of r.timeline) {
      const name = kind === 'colonies' ? F.short(what) + ' colonies'
        : kind === 'share' ? F.percent(what) + ' of the Milky Way' : what;
      console.log(hms(t).padStart(9) + '  ' + name.padEnd(36) + F.num(p.materials).padStart(19) +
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
}

module.exports = { run };
