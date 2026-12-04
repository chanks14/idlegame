// Prices everything after the hundredth colony from the pacing bot (tools/sim.js, active play), so the
// expansion keeps its pacing when the rules or the content change:
//   FTL II becomes affordable FIRST seconds after the hundredth colony.
//   FTL III to IX each become affordable when the frontier before them is --fill full (PLAN.md §5 C). Each
//   costs research, energy and half as much materials, in proportion to the bot's income when it buys
//   it; the scale is found by bisection, playing the bot on from the drive before.
//   Every other technology costs a share (ANCHOR) of the drive after the one that opens it, in its own
//   resources: repeatable research the price of its first level. Infrastructure: its first piece costs
//   a share of that drive's materials.
// Run: node tools/tune.js [--fill 0.85] [--write]   (about a minute)
//   --write   writes the prices into js/data/research.js and js/data/infrastructure.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const sim = require('./sim.js');

const FIRST = 660;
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
  const techs = EE.data.research.filter((t) => /^ftl[2-9]$/.test(t.id) || ANCHOR[t.id]).map((t) => t.id);
  rewrite('research.js', techs);
  rewrite('infrastructure.js', EE.data.infrastructure.map((d) => d.id));
  console.log('Prices written to js/data/research.js and js/data/infrastructure.js.');
}
