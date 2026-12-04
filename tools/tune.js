// Prices everything after the hundredth colony from the pacing bot (tools/sim.js, active play), so the
// expansion keeps its pacing when the rules or the content change:
//   FTL II becomes affordable FIRST seconds after the hundredth colony.
//   FTL III to IX each become affordable when the frontier before them is --fill full (PLAN.md §5 C). Each
//   costs research, energy and half as much materials, in proportion to the bot's income when it buys
//   it; the scale is found by bisection, playing the bot on from the drive before.
//   Every other technology costs a share (ANCHOR) of the drive after the one that opens it, in its own
//   resources: repeatable research the price of its first level. Infrastructure: its first piece costs
//   a share of that drive's materials.
//   The intergalactic jumps (data/intergalactic.js): the first becomes affordable JUMP1 seconds after 70% of
//   the Milky Way is settled (the price per galaxy is bisected). Then costGrowth is bisected until the
//   second half of the jumps, to the whole observable universe, takes as long on average as the first half.
//   Intergalactic Logistics costs LOGISTICS of the first jump's research, and energy in the proportion of
//   the bot's income at 70%.
// Run: node tools/tune.js [--fill 0.85] [--write]   (about three minutes)
//   --write   writes the prices into js/data/research.js, js/data/infrastructure.js and
//             js/data/intergalactic.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const sim = require('./sim.js');

const FIRST = 660;
const JUMP1 = 2 * 3600;
const LOGISTICS = 0.1;
const SHAPE = { research: 1, energy: 1, materials: 0.5 };
const ANCHOR = {
  planetary_engineering: ['ftl3', 0.02], twilight_2: ['ftl3', 0.04], arid_2: ['ftl3', 0.05], furnace_2: ['ftl3', 0.05],
  ice_2: ['ftl3', 0.08], habitat_2: ['ftl3', 0.3],
  climate_engineering: ['ftl5', 0.03], twilight_3: ['ftl5', 0.05], arid_3: ['ftl5', 0.06], furnace_3: ['ftl5', 0.06],
  ice_3: ['ftl5', 0.1], habitat_3: ['ftl5', 0.4],
  biosphere_engineering: ['ftl7', 0.03], twilight_4: ['ftl7', 0.05], arid_4: ['ftl7', 0.06], furnace_4: ['ftl7', 0.06],
  ice_4: ['ftl7', 0.1], habitat_4: ['ftl7', 0.4],
  shipbuilding: ['ftl3', 0.01], orbital_smelting: ['ftl4', 0.05], seed_foundries: ['ftl4', 0.02],
  molecular_assembly: ['ftl6', 0.1], self_replication: ['ftl6', 0.02],
  antimatter: ['ftl4', 0.08], dyson_swarms: ['ftl6', 0.15], stellar_lifting: ['ftl9', 0.1],
  colonial_universities: ['ftl3', 0.04], machine_scientists: ['ftl5', 0.06], galactic_archive: ['ftl8', 0.08],
  drive_efficiency: ['ftl3', 0.002], industrial_automation: ['ftl3', 0.0005], power_distribution: ['ftl3', 0.0005],
  automated_laboratories: ['ftl3', 0.0005],
  shipyards: ['ftl3', 0.001], foundries: ['ftl4', 0.001], fabricators: ['ftl6', 0.001],  // infrastructure
};

const args = process.argv.slice(2);
const fillArg = args.indexOf('--fill');
const FILL = fillArg >= 0 ? Number(args[fillArg + 1]) : 0.85;

const start = sim.run({ cps: 4, every: 1, fleet: true });  // a new game up to the hundredth colony
const EE = globalThis.EE;
const E = EE.engine;
const F = EE.format;
const item = (id) => EE.data.research.find((t) => t.id === id) || EE.data.infrastructure.find((d) => d.id === id);
const sig = (x) => Number(x.toPrecision(2));
const hms = (sec) => Math.floor(sec / 3600) + 'h ' + String(Math.floor((sec % 3600) / 60)).padStart(2, '0') + 'm';
for (const id of Object.keys(ANCHOR)) if (!item(id)) throw new Error('unknown id in ANCHOR: ' + id);

// Prices a drive, and everything anchored to it.
function price(id, cost) {
  item(id).cost = cost;
  for (const [other, [drive, share]] of Object.entries(ANCHOR)) {
    if (drive !== id) continue;
    const x = item(other);
    const out = {};
    for (const r of Object.keys(x.cost)) out[r] = sig(share * cost[r]);
    x.cost = out;
  }
}

// Plays the bot from `from` until it researches the drive priced at `scale` × `shape`.
function play(from, id, scale, shape) {
  const cost = {};
  for (const r of Object.keys(shape)) cost[r] = sig(scale * shape[r]);
  price(id, cost);
  const name = item(id).name;
  const r = sim.run({ state: from, hours: 60, stop: (s) => !!s.techs[id] });
  return { r, cost, at: r.techAt[name], fill: r.fillAt[name] };
}

// Bisects the scale (seconds of income) until `measure` of the result reaches `target`.
function tune(from, id, shape, measure, target) {
  let lo = 0;
  let hi = Math.log(1e6);
  for (let i = 0; i < 26; i++) {
    const mid = (lo + hi) / 2;
    const p = play(from, id, Math.exp(mid), shape);
    if (p.at !== undefined && measure(p) < target) lo = mid;
    else hi = mid;
  }
  return play(from, id, Math.exp(hi), shape);
}

let from = start.state;
const t100 = from.time.cycle;
const rows = [];
for (let k = 2; k <= 9; k++) {
  const id = 'ftl' + k;
  let income = E.production(from);
  let p = null;
  for (let round = 0; round < 3; round++) {  // the shape follows the income when the drive is bought
    const shape = {};
    for (const r of Object.keys(SHAPE)) shape[r] = SHAPE[r] * income[r];
    p = k === 2 ? tune(from, id, shape, (x) => x.at, t100 + FIRST) : tune(from, id, shape, (x) => x.fill, FILL);
    income = p.r.timeline.filter((e) => e[1] === item(id).name).pop()[2];
  }
  const s = p.r.state;
  const m = E.mods(s);
  rows.push({ id, at: p.at, fill: p.fill, cost: p.cost, growth: m.growth, range: m.range, income,
    infra: EE.data.infrastructure.map((d) => s.buildings[d.id] || 0).join('/') });
  from = s;
}

const all = sim.run({ cps: 4, every: 1, hours: 40 });
console.log('drive      time    after   full  growth  range  infra          materials/s           energy/s         research/s');
let prev = t100;
for (const x of rows) {
  console.log(x.id.padEnd(6) + hms(x.at).padStart(9) + (Math.round((x.at - prev) / 60) + 'm').padStart(9) +
    F.percent(x.fill).padStart(7) + ('×' + x.growth.toFixed(2)).padStart(8) + F.percent(x.range).padStart(7) +
    x.infra.padStart(9) + F.num(x.income.materials).padStart(21) + F.num(x.income.energy).padStart(19) +
    F.num(x.income.research).padStart(19));
  prev = x.at;
}
console.log('70% of the Milky Way at ' + (all.shareAt[0.7] ? hms(all.shareAt[0.7]) : 'never') + ' (a new game, active bot)');

// ----- the jumps, played on from the bot's game at 70% of the Milky Way -----
const IG = EE.data.intergalactic;
const t70 = all.shareAt[0.7];
const at70 = E.production(all.state);
const logistics = item('intergalactic_logistics');
function firstJump(scale) {
  IG.cost = { research: sig(scale * at70.research) };
  return sim.run({ state: all.state, hours: 80, jumps: 1 }).jumpAt[1];
}
let lo = Math.log(60);
let hi = Math.log(1e7);
for (let i = 0; i < 24; i++) {
  const mid = (lo + hi) / 2;
  const at = firstJump(Math.exp(mid));
  if (at !== undefined && at - t70 < JUMP1) lo = mid;
  else hi = mid;
}
const jump1 = firstJump(Math.exp(hi));
logistics.cost = {
  research: sig(LOGISTICS * IG.cost.research),
  energy: sig((LOGISTICS * IG.cost.research * at70.energy) / at70.research),
};
// Plays every jump with the price growing ×g per jump; ratio: the second half's mean time per jump over the
// first half's (Infinity when a day passes without a jump).
function cycle(g) {
  IG.costGrowth = g;
  const r = sim.run({ state: all.state, hours: 5000, jumps: 99, stop: (s) => E.jumps(s) >= 1 && s.time.cycle - s.stats.lastJumpAt > 86400 });
  const at = r.jumpAt.slice(1);
  const gaps = at.slice(1).map((x, i) => x - at[i]);
  const half = Math.floor(gaps.length / 2);
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const ratio = E.jumpBlock(r.state) === 'universe' ? mean(gaps.slice(half)) / mean(gaps.slice(0, half)) : Infinity;
  return { r, at, gaps, ratio };
}
lo = 1;
hi = 1.6;
for (let i = 0; i < 9; i++) {
  const mid = (lo + hi) / 2;
  if (cycle(mid).ratio < 1) lo = mid;
  else hi = mid;
}
const run = cycle(Number(((lo + hi) / 2).toFixed(3)));
console.log('\njump    time    after  galaxies held     research/s');
run.r.timeline.filter((x) => x[3] === 'jump').forEach((x, i) => {
  console.log(String(x[1]).padStart(4) + hms(x[0]).padStart(9) + (i ? (Math.round((x[0] - run.at[i - 1]) / 60) + 'm') : '').padStart(9) +
    F.short(run.r.state.expansion.waves.slice(0, x[1] + 1).reduce((n, w) => n + w.galaxies, 0)).padStart(15) + F.num(x[2].research).padStart(15));
});
console.log('First jump at ' + hms(jump1) + ' (' + Math.round((jump1 - t70) / 60) + ' minutes after 70%), ' + F.num(IG.cost.research) +
  ' research per galaxy held, ×' + IG.costGrowth + ' per jump; the observable universe at ' + hms(run.at[run.at.length - 1]) +
  ' (later half ×' + run.ratio.toFixed(2) + ' the earlier half). Intergalactic Logistics: ' + literal(logistics.cost));

// Rewrites the cost literals in the data files.
function literal(c) {
  const num = (x) => {
    if (x < 1e6) return String(x);
    const [m, e] = x.toExponential(1).split('e');
    return m.replace(/\.0$/, '') + 'e' + Number(e);
  };
  return '{ ' + ['research', 'energy', 'materials'].filter((r) => r in c).map((r) => r + ': ' + num(c[r])).join(', ') + ' }';
}
function rewrite(file, ids) {
  const p = path.join(__dirname, '..', 'js', 'data', file);
  let src = fs.readFileSync(p, 'utf8');
  for (const id of ids) {
    const x = item(id);
    const stage = /^(\w+)_(\d)$/.exec(id);
    const re = stage && EE.data.tiers.some((t) => t.id === stage[1])
      ? new RegExp("(stage\\('" + stage[1] + "', " + stage[2] + ', \\[[^\\]]*\\], )\\{[^}]*\\}', 'g')
      : new RegExp("(id: '" + id + "',[^]*?cost: )\\{[^}]*\\}", 'g');
    const found = src.match(re);
    if (!found || found.length !== 1) throw new Error('cannot find the cost of ' + id + ' in ' + file);
    src = src.replace(re, (all, head) => head + literal(x.cost));
  }
  fs.writeFileSync(p, src);
}
if (args.includes('--write')) {
  const techs = EE.data.research.filter((t) => /^ftl[2-9]$/.test(t.id) || ANCHOR[t.id] || t === logistics).map((t) => t.id);
  rewrite('research.js', techs);
  rewrite('infrastructure.js', EE.data.infrastructure.map((d) => d.id));
  const p = path.join(__dirname, '..', 'js', 'data', 'intergalactic.js');
  let src = fs.readFileSync(p, 'utf8');
  for (const [re, value] of [[/(\n {4}cost: )\{[^}]*\}/g, literal(IG.cost)], [/(\n {4}costGrowth: )[0-9.]+/g, String(IG.costGrowth)]]) {
    if ((src.match(re) || []).length !== 1) throw new Error('cannot find ' + re + ' in intergalactic.js');
    src = src.replace(re, (whole, head) => head + value);
  }
  fs.writeFileSync(p, src);
  console.log('Prices written to js/data/research.js, js/data/infrastructure.js and js/data/intergalactic.js.');
}
