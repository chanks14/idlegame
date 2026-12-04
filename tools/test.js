// Unit tests for the DOM-free modules (data, format, state, engine, save) and the pacing bot.
// Run: node tools/test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const JS = path.join(__dirname, '..', 'js');
for (const f of ['namespace', 'config', 'data/resources', 'data/sol', 'data/tiers', 'data/research', 'data/stars', 'data/fleet', 'data/galaxy', 'data/infrastructure', 'data/intergalactic', 'data/ark',
  'format', 'state', 'engine', 'save']) {
  require(path.join(JS, f + '.js'));
}
const EE = globalThis.EE;
const F = EE.format;

function memoryStore() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

test('format: numbers below a million', () => {
  F.setNotation('named');
  assert.equal(F.num(0), '0');
  assert.equal(F.num(5), '5');
  assert.equal(F.num(1.5), '1.50');
  assert.equal(F.num(9.999), '9.99');   // floored: never shows more than you have
  assert.equal(F.num(0.3), '0.30');     // ...but 0.3 does not drift to 0.29
  assert.equal(F.num(12.345), '12.3');
  assert.equal(F.num(999.99), '999');
  assert.equal(F.num(0.05), '0.05');
  assert.equal(F.num(0.0004), '4.00e-4');
  assert.equal(F.num(-2.5), '-2.50');
  assert.equal(F.num(1000), '1,000');
  assert.equal(F.num(12345.9), '12,345');
  assert.equal(F.num(999999.9), '999,999');
  assert.equal(F.num(NaN), '?');
  assert.equal(F.num(Infinity), '∞');
});

test('format: named words, then scientific', () => {
  F.setNotation('named');
  assert.equal(F.num(1e6), '1.00 million');
  assert.equal(F.num(12345678), '12.35 million');
  assert.equal(F.num(3e8), '300.0 million');        // Earth-like planets around Sun-like stars
  assert.equal(F.num(999999999), '1.00 billion');   // rounding carries into the next word
  assert.equal(F.num(312.44e9), '312.4 billion');
  assert.equal(F.num(1.5e11), '150.0 billion');     // Milky Way star systems
  assert.equal(F.num(2e12), '2.00 trillion');       // galaxies in the observable universe
  assert.equal(F.num(4.5e15), '4.50 quadrillion');
  assert.equal(F.num(999.99e15), '1.00e18');        // past quadrillion it turns scientific
  assert.equal(F.num(2e23), '2.00e23');
  assert.equal(F.num(-3e9), '-3.00 billion');
});

test('format: scientific and engineering settings', () => {
  assert.equal(F.num(1.234e21, { notation: 'scientific' }), '1.23e21');
  assert.equal(F.num(9.999e20, { notation: 'scientific' }), '1.00e21');
  assert.equal(F.num(5e6, { notation: 'scientific' }), '5.00e6');
  assert.equal(F.num(4.21e22, { notation: 'engineering' }), '42.10e21');
  assert.equal(F.num(999.999e21, { notation: 'engineering' }), '1.00e24');
  assert.equal(F.num(12345, { notation: 'scientific' }), '12,345');  // grouping below a million in every notation
  F.setNotation('scientific');
  assert.equal(F.num(3e8), '3.00e8');
  F.setNotation('bogus');                                            // ignored
  assert.equal(F.getNotation(), 'scientific');
  F.setNotation('named');
  assert.equal(F.num(1.5e300), '1.50e300');
});

test('format: counts, rates, percentages, times, distances', () => {
  assert.equal(F.int(99.9), '99');
  assert.equal(F.int(0.6), '0');
  assert.equal(F.int(-0.5), '0');
  assert.equal(F.int(1234567), '1.23 million');
  assert.equal(F.rate(1), '+1/s');
  assert.equal(F.rate(0), '0/s');
  assert.equal(F.rate(0.05), '+0.05/s');
  assert.equal(F.percent(0), '0%');
  assert.equal(F.percent(0.5), '50.0%');
  assert.equal(F.percent(0.99999), '99.9%');        // never rounds up to 100%
  assert.equal(F.percent(0.012), '1.20%');
  assert.equal(F.percent(100 / 1.5e11), '6.67e-8%'); // 100 colonies in the Milky Way
  assert.equal(F.time(0), '0s');
  assert.equal(F.time(59.9), '59s');
  assert.equal(F.time(605), '10m 5s');
  assert.equal(F.time(3725), '1h 2m');
  assert.equal(F.time(90061), '1d 1h');
  assert.equal(F.time(400 * 86400), '1y 35d');
  assert.equal(F.ago(1000, 1500), 'just now');
  assert.equal(F.ago(0, 65000), '1m 5s ago');
  assert.equal(F.distance(4.37), '4.37 ly');         // Alpha Centauri
  assert.equal(F.distance(26000), '26,000 ly');      // Sun to the galactic center
  assert.equal(F.distance(1344), '1,344 ly');        // the Orion Nebula
  assert.equal(F.distance(999.9), '1,000 ly');
  assert.equal(F.distance(160000), '160 kly');       // the Large Magellanic Cloud
  assert.equal(F.distance(2.537e6), '2.54 Mly');     // Andromeda
  assert.equal(F.distance(999.9e3), '1 Mly');
  assert.equal(F.distance(9.3e10), '93 Gly');        // observable universe, diameter
});

test('state: defaults, round trip, repair, versions', () => {
  const s = EE.state.create(1000);
  assert.equal(s.version, EE.state.VERSION);
  assert.equal(s.lastTick, 1000);
  assert.deepEqual(EE.state.normalize(JSON.parse(JSON.stringify(s))), s);

  const n = EE.state.normalize({ version: 1, resources: { materials: 50, energy: 'x' }, settings: { notation: 'nope', autosave: 7 }, bogus: 1 }, 5);
  assert.equal(n.resources.materials, 50);
  assert.equal(n.resources.energy, 0);
  assert.equal(n.settings.notation, 'named');
  assert.equal(n.settings.autosave, 10);
  assert.equal('bogus' in n, false);
  assert.equal(n.created, 5);
  assert.equal(EE.state.normalize({ version: 1, resources: { materials: -5 } }).resources.materials, 0);
  assert.equal(EE.state.normalize({ version: 1, log: [{ id: 1, t: 2, msg: 'ok' }, { msg: 3 }, 'x'] }).log.length, 1);

  assert.throws(() => EE.state.normalize(null), /not readable/);
  assert.throws(() => EE.state.normalize({}), /version/);
  assert.throws(() => EE.state.normalize({ version: 99 }), /newer version/);
});

test('state: the log keeps the newest entries', () => {
  const s = EE.state.create(0);
  for (let i = 0; i < 150; i++) EE.state.log(s, 'entry ' + i, i);
  assert.equal(s.log.length, EE.config.LOG_LIMIT);
  assert.equal(s.log[s.log.length - 1].msg, 'entry 149');
  assert.equal(s.logSeq, 150);
});

test('engine: ticks, bulk simulation, offline cap, mining', () => {
  const s = EE.state.create(0);
  EE.engine.tick(s, 1);
  assert.equal(s.resources.materials, 1);
  assert.equal(s.time.cycle, 1);

  const a = EE.state.create(0);
  const b = EE.state.create(0);
  for (let i = 0; i < 72000; i++) EE.engine.tick(a, 0.05);  // one hour in fixed steps
  EE.engine.advance(b, 3600);                                 // one hour in bulk
  assert.ok(Math.abs(a.resources.materials - b.resources.materials) < 1e-6);
  assert.ok(Math.abs(b.resources.materials - 3600) < 1e-6);
  assert.equal(EE.engine.advance(b, -5), 0);
  assert.equal(EE.engine.advance(b, NaN), 0);

  const c = EE.state.create(0);
  const r = EE.engine.catchUp(c, 20 * 3600 * 1000, EE.config.OFFLINE_CAP_SECONDS);
  assert.equal(r.capped, true);
  assert.equal(r.seconds, 12 * 3600);
  assert.equal(c.lastTick, 20 * 3600 * 1000);
  assert.ok(Math.abs(c.resources.materials - 12 * 3600) < 1e-6);
  assert.equal(c.stats.offlineSeconds, 12 * 3600);

  const d = EE.state.create(5000);
  assert.equal(EE.engine.catchUp(d, 1000, 100).seconds, 0);  // the clock moved backwards
  assert.equal(d.lastTick, 1000);
  assert.equal(EE.engine.mine(d), 1);
  assert.equal(d.stats.minePresses, 1);
  assert.equal(d.lifetime.materials, 1);
});

test('data: every reference points at something that exists', () => {
  const buildings = new Map(EE.data.sol.buildings.map((b) => [b.id, b]));
  const infra = new Map(EE.data.infrastructure.map((d) => [d.id, d]));
  const techs = new Map(EE.data.research.map((t) => [t.id, t]));
  assert.equal(buildings.size, EE.data.sol.buildings.length, 'building ids are unique');
  assert.equal(techs.size, EE.data.research.length, 'technology ids are unique');
  const resources = new Set(EE.data.resourceIds);
  for (const b of buildings.values()) {
    assert.ok(!b.requires || techs.has(b.requires), b.id + ' requires a real technology');
    assert.ok(!b.reveals || resources.has(b.reveals), b.id + ' reveals a real resource');
    for (const r of Object.keys(b.cost).concat(Object.keys(b.makes))) assert.ok(resources.has(r), b.id + ': ' + r);
    assert.ok(b.name && b.plural && b.where && b.about, b.id + ' has its texts');
  }
  const flags = Object.keys(EE.state.create(0).flags);
  const R = EE.data.galaxy.regions;
  for (const t of techs.values()) {
    for (const n of t.needs || []) assert.ok(techs.has(n), t.id + ' needs ' + n);
    assert.ok(!t.needsFlag || flags.includes(t.needsFlag), t.id + ' needs the flag ' + t.needsFlag);
    for (const r of Object.keys(t.cost)) assert.ok(resources.has(r), t.id + ': ' + r);
    for (const e of t.effects) {
      const known = ['unlock', 'mult', 'mine', 'minePct', 'autoMine', 'flag', 'colony', 'hull', 'build', 'launch', 'queue', 'autoLaunch',
        'autoBuild', 'frontier', 'range', 'stage', 'growth', 'supply'];
      assert.ok(known.includes(e.type), t.id + ': ' + e.type);
      if (e.building) assert.ok(buildings.has(e.building) || (e.type === 'unlock' && infra.has(e.building)), t.id + ' names ' + e.building);
      if (e.resource) assert.ok(resources.has(e.resource), t.id + ' names ' + e.resource);
      if (e.type === 'stage') {
        const tier = EE.data.tiers.find((x) => x.id === e.tier);
        assert.ok(tier && e.stage >= 2 && e.stage <= tier.stages.length, t.id + ' raises ' + e.tier + ' to stage ' + e.stage);
      }
      // Shares that add up per level belong to repeatable research.
      if (e.type !== 'minePct') assert.equal(e.pct !== undefined, !!t.repeat, t.id + ': ' + e.type + ' pct only on repeatable research');
      if (e.type === 'flag') assert.ok(flags.includes(e.id), t.id + ' sets the flag ' + e.id);
      // Each drive reaches a region of the anchor table, so the log can name it.
      if (e.type === 'frontier') assert.ok(R.some((x) => x.ly === e.ly), t.id + ' reaches ' + e.ly + ' ly, a region');
    }
  }
  // Every technology can be reached, and anything that costs energy comes after Orbital Solar Power.
  const before = (id, path = []) => {
    const all = new Set();
    for (const n of techs.get(id).needs || []) {
      assert.ok(n !== id && !path.includes(n), 'no loop through ' + n);
      all.add(n);
      for (const m of before(n, path.concat(id))) all.add(m);
    }
    return all;
  };
  for (const t of techs.values()) {
    const all = before(t.id);
    if (t.cost.energy) assert.ok(t.id === 'orbital_solar' || all.has('orbital_solar'), t.id + ' costs energy before solar power');
  }
  assert.ok(before('ftl1').has('exotic_matter'));
  for (const t of techs.values()) {
    const fleetEffect = t.effects.some((e) => ['colony', 'hull', 'build', 'launch', 'queue', 'autoLaunch', 'autoBuild'].includes(e.type));
    if (fleetEffect) assert.ok(before(t.id).has('ftl1'), t.id + ' changes colony ships, so it comes after FTL I');
    const galaxyEffect = t.effects.some((e) => ['range', 'stage', 'growth'].includes(e.type));
    if (galaxyEffect || t.repeat) assert.ok(before(t.id).has('ftl2'), t.id + ' changes the expansion, so it comes after FTL II');
  }

  // Branches: every technology belongs to one.
  const branches = new Set(EE.data.branches.map((x) => x.id));
  assert.equal(branches.size, EE.data.branches.length, 'branch ids are unique');
  for (const br of EE.data.branches) assert.ok(br.name && br.about, br.id + ' has its texts');
  for (const t of techs.values()) assert.ok(branches.has(t.branch), t.id + ' has a branch');
  // Repeatable research: each level costs more, and adds a share.
  for (const t of techs.values()) {
    if (!t.repeat) continue;
    assert.ok(t.repeat.cost > 1, t.id + ' costs more each level');
    assert.ok(t.repeat.max === undefined || (Number.isInteger(t.repeat.max) && t.repeat.max > 0), t.id + ' max');
    assert.ok(t.effects.length && t.effects.every((e) => e.pct > 0), t.id + ' adds a share per level');
  }
  // Terraforming: one technology for each stage of each kind of world, each after the stage before.
  const stageTech = (tier, n) => [...techs.values()].filter((t) => t.effects.some((e) => e.type === 'stage' && e.tier === tier && e.stage === n));
  for (const tier of EE.data.tiers) {
    for (let n = 2; n <= tier.stages.length; n++) {
      const by = stageTech(tier.id, n);
      assert.equal(by.length, 1, tier.id + ' stage ' + n + ' has one technology');
      if (n > 2) assert.ok(before(by[0].id).has(stageTech(tier.id, n - 1)[0].id), tier.id + ' stage ' + n + ' comes after stage ' + (n - 1));
    }
  }
  // Infrastructure: unlocked by research, priced like structures, each piece adds growth.
  assert.equal(infra.size, EE.data.infrastructure.length, 'infrastructure ids are unique');
  for (const d of infra.values()) {
    assert.ok(!buildings.has(d.id), d.id + ' has an id of its own');
    assert.ok(techs.has(d.requires) && techs.get(d.requires).effects.some((e) => e.type === 'unlock' && e.building === d.id),
      d.id + ' is unlocked by ' + d.requires);
    assert.ok(Object.keys(d.cost).every((r) => resources.has(r)) && d.costGrowth > 1, d.id + ' has a price that grows');
    assert.ok(d.effects.length && d.effects.every((e) => e.type === 'growth' && e.pct > 0), d.id + ' adds growth');
    assert.ok(d.name && d.plural && d.where && d.about && d.first, d.id + ' has its texts');
  }
  // The drives: each reaches further than every drive it needs, and the last reaches the whole galaxy.
  const reach = (t) => Math.max(0, ...t.effects.filter((e) => e.type === 'frontier').map((e) => e.ly));
  const drives = [...techs.values()].filter((t) => reach(t) > 0);
  for (const t of drives) {
    for (const n of before(t.id)) assert.ok(reach(techs.get(n)) < reach(t), t.id + ' reaches further than ' + n);
    assert.ok(t.id === 'ftl1' || before(t.id).has('ftl1'), t.id + ' comes after FTL I');
  }
  assert.equal(reach(techs.get('ftl1')), EE.data.fleet.reach, 'FTL I reaches the colony sites');
  assert.equal(Math.max(...drives.map(reach)), R[R.length - 1].ly, 'the last drive reaches the far rim');

  // Colony sites: enough for the goal, nearest first, all within FTL I's reach, each with a real tier.
  const tiers = new Set(EE.data.tiers.map((t) => t.id));
  assert.equal(tiers.size, EE.data.tiers.length, 'tier ids are unique');
  const sites = EE.data.stars;
  const FL = EE.data.fleet;
  assert.ok(sites.length >= FL.goal, sites.length + ' sites for ' + FL.goal + ' colonies');
  assert.equal(new Set(sites.map((x) => x.name)).size, sites.length, 'site names are unique');
  sites.forEach((x, i) => {
    assert.ok(tiers.has(x.type), x.name + ': ' + x.type);
    assert.ok(x.ly > 4 && x.ly <= FL.reach, x.name + ' at ' + x.ly + ' ly');
    assert.ok(x.star && x.name, 'site ' + i + ' has its texts');
    if (i) assert.ok(x.ly >= sites[i - 1].ly, x.name + ' comes after ' + sites[i - 1].name);
  });
  assert.equal(sites[0].name, 'Proxima Centauri b');
  for (const r of Object.keys(FL.hull).concat(Object.keys(EE.data.galaxy.output))) assert.ok(resources.has(r), 'fleet and colonies: ' + r);

  // World kinds: stages yield more as they go, ending at a full colony's output.
  for (const t of EE.data.tiers) {
    assert.ok(t.perSystem > 0 && t.name && t.one && t.about, t.id + ' has its room and texts');
    assert.ok(t.stages.length >= 1 && t.stages.every((x) => x.name), t.id + ' has named stages');
    t.stages.forEach((x, i) => assert.ok(x.yield > (i ? t.stages[i - 1].yield : 0) && x.yield <= 1, t.id + ' stage ' + i));
    assert.equal(t.stages[t.stages.length - 1].yield, 1, t.id + ' ends at full yield');
  }

  // The galaxy: the anchor table starts at the colony sites' reach and ends with every star system.
  const G = EE.data.galaxy;
  assert.deepEqual([R[0].ly, R[0].systems], [FL.reach, 79], 'the census of data/stars.js');
  assert.equal(R[R.length - 1].systems, G.systems);
  R.forEach((x, i) => {
    assert.ok(x.name && x.about, x.ly + ' ly has its texts');
    if (i) assert.ok(x.ly > R[i - 1].ly && x.systems > R[i - 1].systems, x.name + ' is further and holds more');
  });
  assert.equal(new Set(R.map((x) => x.name)).size, R.length, 'region names are unique');
  G.shares.forEach((x, i) => assert.ok(x.at > (i ? G.shares[i - 1].at : 0) && x.at < 1 && x.log, 'share ' + x.at));

  // Intergalactic jumps: opened by the last drive, priced in resources, waves that branch.
  const IG = EE.data.intergalactic;
  assert.equal(IG.universe, 2e12, 'two trillion galaxies (Conselice et al. 2016)');
  assert.equal(reach(techs.get(IG.needs)), R[R.length - 1].ly, 'the jumps open with the drive that reaches the far rim');
  assert.ok(Object.keys(IG.cost).length && Object.keys(IG.cost).every((r) => resources.has(r) && IG.cost[r] > 0), 'jump price');
  assert.ok(IG.costGrowth >= 1 && IG.seeds >= 1 && Number.isInteger(IG.branching) && IG.branching >= 2, 'jump numbers');
  assert.ok(IG.cores.base >= 1 && IG.cores.perDecade > 0, 'Ark Cores per jump');
  IG.named.forEach((x, i) => {
    assert.equal(x.galaxies, i ? Math.pow(IG.branching, i) : 1, 'named wave ' + (i + 1) + ' has the galaxies of the base branching');
    assert.ok(x.to && x.about && x.ly >= 2.5e6 && x.ly <= 1e7, 'named wave ' + (i + 1) + ' is in the Local Group');
  });
  const S = IG.structures;
  assert.deepEqual([S[0].at, S[0].name, S[S.length - 1].at], [1, 'the Milky Way', IG.universe]);
  S.forEach((x, i) => {
    assert.ok(x.name && x.short && x.about, x.name + ' has its texts');
    if (i) assert.ok(x.at > S[i - 1].at && x.log, x.name + ' comes later and is logged');
  });
  assert.equal(new Set(S.map((x) => x.name)).size, S.length, 'structure names are unique');
  assert.ok(S.some((x) => x.wave && x.at > Math.pow(IG.branching, IG.named.length)), 'waves past the named ones have somewhere to go');

  // The Ark tree: known effects, prices in whole Ark Cores, the technologies it needs.
  const ark = new Map(EE.data.ark.map((x) => [x.id, x]));
  assert.equal(ark.size, EE.data.ark.length, 'Ark upgrade ids are unique');
  for (const x of ark.values()) {
    assert.ok(x.name && x.about, x.id + ' has its texts');
    assert.ok(Number.isInteger(x.cost) && x.cost >= 1 && (x.costGrowth === undefined || x.costGrowth > 1), x.id + ' price');
    assert.ok(x.max === undefined || (Number.isInteger(x.max) && x.max >= 1), x.id + ' max');
    assert.ok(!x.needs || techs.has(x.needs), x.id + ' needs ' + x.needs);
    assert.ok(x.max === 1 || x.costGrowth > 1, x.id + ' costs more each level');
    for (const e of x.effects) {
      const ok = {
        branching: () => Number.isInteger(e.add) && e.add > 0, seeds: () => e.x > 1, supply: () => e.x > 1, output: () => e.x > 1,
        growth: () => e.pct > 0, jumpCost: () => e.x > 0 && e.x < 1, offline: () => e.hours > 0, autoBuy: () => x.max === 1, autoJump: () => x.max === 1,
      }[e.type];
      assert.ok(ok && ok(), x.id + ': ' + e.type);
      // Supply multiplies what research starts.
      if (e.type === 'supply') assert.ok(techs.get(x.needs).effects.some((f) => f.type === 'supply'), x.id + ' needs the supply research');
    }
  }
});

test('engine: costs grow per purchase, and Max buys exactly what is affordable', () => {
  const E = EE.engine;
  const drones = E.building('drones');
  const g = EE.data.sol.growth;
  assert.equal(E.costOf(drones, 0, 1).materials, 10);
  assert.ok(Math.abs(E.costOf(drones, 1, 1).materials - 10 * g) < 1e-9);
  const three = 10 + 10 * g + 10 * g * g;
  assert.ok(Math.abs(E.costOf(drones, 0, 3).materials - three) < 1e-9);
  assert.equal(E.maxAffordable(drones, 0, { materials: three }), 3);
  assert.equal(E.maxAffordable(drones, 0, { materials: three - 0.01 }), 2);
  assert.equal(E.maxAffordable(drones, 0, { materials: 9.99 }), 0);
  const huge = E.maxAffordable(drones, 40, { materials: 1e30 });
  assert.ok(huge > 0 && Number.isFinite(huge));
  assert.ok(E.canPay({ materials: 1e30 }, E.costOf(drones, 40, huge)));
  assert.ok(!E.canPay({ materials: 1e30 }, E.costOf(drones, 40, huge + 1)));

  const s = EE.state.create(0);
  s.resources.materials = 100;
  assert.deepEqual(E.plan(s, 'drones', '1'), { count: 1, cost: { materials: 10 }, ok: true });
  assert.equal(E.plan(s, 'drones', '10').ok, false);            // 10 drones cost about 203
  assert.equal(E.plan(s, 'drones', 'max').count, E.maxAffordable(drones, 0, s.resources));
  s.resources.materials = 5;
  assert.deepEqual(E.plan(s, 'drones', 'max'), { count: 1, cost: { materials: 10 }, ok: false });  // quotes one

  s.resources.materials = 100;
  const n = E.buy(s, 'drones', 'max', 0);
  assert.ok(n >= 5);
  assert.equal(s.buildings.drones, n);
  assert.equal(s.stats.built, n);
  assert.ok(s.resources.materials >= 0 && s.resources.materials < E.costOf(drones, n, 1).materials);
  assert.equal(s.seen.drones, true);
  assert.ok(/first drone swarm/.test(s.log[s.log.length - 1].msg));
  assert.equal(E.buy(s, 'drones', '10', 0), 0);                 // cannot afford ten more
  assert.equal(E.buy(s, 'solar', '1', 0), 0);                   // locked until Orbital Solar Power
  assert.equal(E.buy(s, 'nonsense', '1', 0), 0);

  s.resources.materials = 1000;
  assert.equal(s.unlocks.research, false);
  assert.equal(E.buy(s, 'institute', '1', 0), 1);
  assert.equal(s.unlocks.research, true, 'the first institute reveals research');
  assert.ok(E.production(s).research > 0);
});

test('engine: structures appear when nearly affordable and stay', () => {
  const E = EE.engine;
  const s = EE.state.create(0);
  const drones = E.building('drones');
  assert.equal(E.isVisible(s, drones), false);
  s.resources.materials = 5;                                    // half the price
  assert.equal(E.isVisible(s, drones), true);
  assert.equal(E.updateSeen(s), true);
  s.resources.materials = 0;
  assert.equal(E.isVisible(s, drones), true, 'seen once, shown for good');
  assert.equal(E.updateSeen(s), false);
  assert.equal(E.isVisible(s, E.building('solar')), false);
  s.techs.orbital_solar = true;
  assert.equal(E.isVisible(s, E.building('solar')), true, 'unlocked by research: shown at once');
});

test('engine: research effects, prerequisites and the FTL I flag', () => {
  const E = EE.engine;
  const s = EE.state.create(0);
  assert.equal(E.canResearch(s, 'drill_heads'), false);         // no research yet
  s.resources.research = 1e9;
  s.resources.energy = 1e9;
  s.resources.materials = 1e9;
  assert.equal(E.canResearch(s, 'lunar_return'), false, 'needs Orbital Solar Power first');
  assert.equal(E.rates(s).press, 1);
  assert.equal(E.research(s, 'drill_heads', 0), true);
  assert.equal(E.rates(s).press, 3, 'Composite Drill Heads triple each press');
  assert.equal(E.research(s, 'drill_heads', 0), false, 'only once');
  assert.equal(s.resources.research, 1e9 - 10);

  s.buildings.drones = 4;
  const base = E.production(s).materials;                       // Earth 1 + 4 × 0.5
  assert.equal(base, 3);
  E.research(s, 'swarm', 0);
  assert.equal(E.production(s).materials, 5, 'Swarm Robotics doubles drones');
  E.research(s, 'auto_mining', 0);
  assert.equal(E.rates(s).auto, 5 * 3, 'Autonomous Mining presses 5 times a second');
  assert.equal(E.production(s).materials, 5 + 15);
  E.research(s, 'orbital_solar', 0);
  E.research(s, 'plasma', 0);
  const r = E.rates(s);
  assert.ok(Math.abs(r.press - (3 + 0.05 * 5)) < 1e-9, 'Plasma Cutting adds 5% of the income before auto-mining');

  s.buildings.institute = 10;
  const research = E.production(s).research;
  E.research(s, 'open_data', 0);
  E.research(s, 'quantum', 0);
  assert.ok(Math.abs(E.production(s).research - research * 6) < 1e-9);

  for (const t of EE.data.research.slice(0, EE.data.research.findIndex((x) => x.id === 'ftl1'))) s.techs[t.id] = true;
  s.time.cycle = 1234;
  assert.equal(s.flags.ftl1, false);
  assert.equal(E.research(s, 'ftl1', 0), true);
  assert.equal(s.flags.ftl1, true);
  assert.equal(s.stats.ftl1At, 1234);
  assert.ok(/FTL I is complete/.test(s.log[s.log.length - 1].msg));
});

// A game just past FTL I with plenty of everything.
function atFtl1() {
  const s = EE.state.create(0);
  for (const t of EE.data.research.slice(0, EE.data.research.findIndex((x) => x.id === 'ftl1') + 1)) s.techs[t.id] = true;
  s.flags.ftl1 = true;
  for (const r of EE.data.resourceIds) s.resources[r] = 1e12;
  return s;
}

test('engine: colony ships are ordered, built, launched and found colonies', () => {
  const E = EE.engine;
  const FL = EE.data.fleet;
  const closed = EE.state.create(0);
  closed.resources.materials = closed.resources.energy = 1e12;
  assert.equal(E.fleetOpen(closed), false);
  assert.equal(E.orderShip(closed), false, 'no colony ships before FTL I');

  const s = atFtl1();
  const sol = E.production(s);
  assert.deepEqual(E.hullCost(s), FL.hull);
  assert.equal(E.orderShip(s), true);
  assert.equal(s.resources.materials, 1e12 - FL.hull.materials);
  assert.equal(s.fleet.queue, 1);
  assert.equal(E.orderBlock(s), 'full', 'the yard takes one order before research');
  assert.equal(E.orderShip(s), false);
  assert.ok(Math.abs(E.hullCost(s).materials - FL.hull.materials * FL.growth) < 1e-6, 'each ship costs more');
  assert.equal(E.canLaunch(s), false, 'nothing ready yet');

  E.tick(s, FL.buildSeconds - 1);
  assert.equal(s.fleet.ready, 0);
  assert.equal(s.fleet.progress, FL.buildSeconds - 1);
  E.tick(s, 1);
  assert.equal(s.fleet.ready, 1);
  assert.equal(s.fleet.queue, 0);
  assert.equal(s.stats.shipsBuilt, 1);

  const energy = s.resources.energy;
  const site = E.launch(s, 7);
  assert.equal(site.name, 'Proxima Centauri b');
  assert.equal(s.fleet.founded, 1);
  assert.equal(s.fleet.ready, 0);
  assert.ok(Math.abs(energy - s.resources.energy - FL.launchPerLy * site.ly) < 1e-3, 'launch energy grows with distance');
  assert.equal(s.stats.lyFlown, site.ly);
  assert.equal(s.log[s.log.length - 1].msg, 'Colony established: Proxima Centauri b, a twilight world 4.25 ly from Sol.');
  assert.equal(s.log[s.log.length - 1].t, 7);
  const now = E.production(s);
  const each = E.colonyOutput(E.mods(s));
  const G = EE.data.galaxy;
  assert.equal(each.research, G.output.research * 2, 'Quantum Computing doubles colony research too');
  const y = E.yieldOf(E.tierOf(site.type));
  assert.equal(y, 0.1, 'a twilight world starts at stage I');
  assert.equal(E.colonyEquivalents(s), y);
  for (const r of ['energy', 'research']) assert.ok(Math.abs(now[r] - sol[r] - each[r] * y) < 1e-6, 'one colony adds its output: ' + r);
  // Plasma Cutting pays 5% of materials income per press and Autonomous Mining presses 5 times a second.
  assert.ok(Math.abs(now.materials - sol.materials - each.materials * y * 1.25) < 1e-6, 'colony materials feed the Mine');
  assert.equal(E.nextSite(s).name, EE.data.stars[1].name);
  assert.equal(E.launch(s), null, 'no ship left to launch');
});

test('engine: colony-ship research and automation', () => {
  const E = EE.engine;
  const FL = EE.data.fleet;
  const s = atFtl1();
  for (const id of ['modular_hulls', 'drydocks', 'fleet_logistics', 'thin_shell', 'seed_factories']) assert.equal(E.research(s, id, 0), true, id);
  const m = E.mods(s);
  assert.equal(E.hullCost(s, m).materials, FL.hull.materials * 0.5);
  assert.equal(E.buildTime(s, m), FL.buildSeconds * 0.5);
  assert.equal(m.queue, FL.queue + 4);
  assert.equal(E.launchCost(s, m).energy, FL.launchPerLy * EE.data.stars[0].ly * 0.5);
  assert.equal(E.colonyOutput(m).materials, EE.data.galaxy.output.materials * 2);
  for (let i = 0; i < 5; i++) assert.equal(E.orderShip(s), true);
  assert.equal(E.orderBlock(s, m), 'full');

  // Research that shortens building finishes a ship that is already past the new time.
  const t = atFtl1();
  E.orderShip(t);
  E.tick(t, 15);
  E.research(t, 'drydocks', 0);
  E.tick(t, 0.05);
  assert.equal(t.fleet.ready, 1, 'a 15 s old build finishes once ships take 10 s');

  // Automation runs inside the tick, also over long catch-up steps.
  const a = atFtl1();
  for (const id of ['drydocks', 'fleet_logistics', 'autonav', 'standing_orders']) E.research(a, id, 0);
  a.fleet.autoBuild = false;
  E.tick(a, 1);
  assert.equal(a.fleet.queue, 0, 'switched off: no orders');
  a.fleet.autoBuild = true;
  E.tick(a, 0.05);
  assert.equal(a.fleet.queue, 5, 'switched on: the queue fills');
  E.advance(a, 3600, 50);
  assert.equal(a.fleet.founded, FL.goal, 'automation founds every colony');
  assert.equal(a.flags.selfSustaining, true);
  assert.ok(a.stats.colony100At > 0);
  assert.equal(a.fleet.queue + a.fleet.ready, 0, 'no ship is left over');
  assert.equal(a.stats.shipsBuilt, FL.goal);
  assert.equal(a.log[a.log.length - 1].msg, FL.milestoneLog);
  assert.equal(E.fleetOpen(a), false, 'the fleet stands down');
  assert.equal(E.orderShip(a), false);
  assert.equal(E.expansionOpen(a), true, 'the expansion takes over');
  assert.equal(a.expansion.waves.length, 1);
  assert.ok(E.colonyTotal(a) >= FL.goal);
  const after = E.production(a).research;
  assert.ok(after >= E.colonyEquivalents(a) * E.colonyOutput(E.mods(a)).research * (1 - 1e-9), 'the colonies keep producing');
});

test('engine: the yard never builds more ships than colonies remain', () => {
  const E = EE.engine;
  const s = atFtl1();
  s.fleet.founded = EE.data.fleet.goal - 2;
  s.fleet.ready = 1;
  assert.equal(E.orderShip(s), true);
  assert.equal(E.orderBlock(s), 'enough');
  E.tick(s, EE.data.fleet.buildSeconds);
  assert.equal(s.fleet.ready, 2);
  assert.ok(E.launch(s, 0));
  assert.equal(s.flags.selfSustaining, false);
  assert.ok(E.launch(s, 0));
  assert.equal(s.fleet.founded, EE.data.fleet.goal);
  assert.equal(s.flags.selfSustaining, true);
  assert.equal(E.nextSite(s), null);
});

test('engine: Max all spends greedily and never overspends', () => {
  const E = EE.engine;
  const s = EE.state.create(0);
  s.techs.orbital_solar = true;
  s.techs.lunar_return = true;
  s.resources.materials = 50000;
  s.resources.energy = 3000;
  const n = E.buyAll(s, 0);
  assert.ok(n > 20);
  assert.equal(s.stats.built, n);
  for (const r of EE.data.resourceIds) assert.ok(s.resources[r] >= 0);
  for (const def of EE.data.sol.buildings) {
    if (!E.isVisible(s, def)) continue;
    assert.equal(E.canPay(s.resources, E.costOf(def, s.buildings[def.id] || 0, 1)), false, def.id + ' is still affordable');
  }
  assert.equal(E.buyAll(s, 0), 0);
});

// A game at the hundredth colony: the Milky Way seeded from the fleet's colonies (as a v3 save loads).
function atHundred() {
  const s = atFtl1();
  s.fleet.founded = EE.data.fleet.goal;
  return EE.state.normalize(JSON.parse(JSON.stringify(s)), 0);
}

test('engine: star systems within the frontier come from the anchor table', () => {
  const E = EE.engine;
  const R = EE.data.galaxy.regions;
  assert.equal(E.systemsWithin(0), 0);
  assert.equal(E.systemsWithin(NaN), 0);
  assert.equal(E.systemsWithin(20), 79);
  assert.ok(Math.abs(E.systemsWithin(10) - 79 / 8) < 1e-9, 'a sphere at the local density inside 20 ly');
  for (const x of R) assert.ok(Math.abs(E.systemsWithin(x.ly) / x.systems - 1) < 1e-12, x.name);
  assert.equal(E.systemsWithin(1e6), EE.data.galaxy.systems, 'nothing past the far rim');
  // Log-log between anchors: halfway in log distance holds the geometric mean.
  const mid = Math.sqrt(R[4].ly * R[5].ly);
  assert.ok(Math.abs(E.systemsWithin(mid) / Math.sqrt(R[4].systems * R[5].systems) - 1) < 1e-9);
  let prev = 0;
  for (let ly = 1; ly < R[R.length - 1].ly; ly *= 1.07) {
    const n = E.systemsWithin(ly);
    assert.ok(n > prev, 'more systems further out: ' + ly);
    prev = n;
  }
  assert.equal(E.regionIndex(19.9), -1);
  assert.equal(E.regionIndex(20), 0);
  assert.equal(E.regionIndex(1000), 4);
  assert.equal(E.regionLine(26000).name, 'the Galactic Core');
});

test('engine: the hundredth colony seeds the Milky Way, and its room is the frontier', () => {
  const E = EE.engine;
  const s = atHundred();
  assert.equal(E.expansionOpen(s), true);
  assert.equal(E.fleetOpen(s), false);
  assert.equal(E.colonyTotal(s), EE.data.fleet.goal);
  const kinds = {};
  for (const x of EE.data.stars.slice(0, EE.data.fleet.goal)) kinds[x.type] = (kinds[x.type] || 0) + 1;
  for (const t of EE.data.tiers) assert.equal(E.colonyCounts(s)[t.id], kinds[t.id] || 0, t.id);
  const m = E.mods(s);
  assert.equal(E.frontier(s, m), 20);
  const room = E.room(s, m);
  for (const t of EE.data.tiers) assert.ok(Math.abs(room[t.id] - 79 * t.perSystem) < 1e-9, t.id);
  const per = EE.data.tiers.reduce((n, t) => n + t.perSystem, 0);
  assert.equal(E.galaxyRoom(s), EE.data.galaxy.systems * per);
  // Production: every colony at its stage's yield.
  const sol = EE.state.normalize(JSON.parse(JSON.stringify(atFtl1())), 0);
  const ce = E.colonyEquivalents(s);
  assert.ok(Math.abs(ce - EE.data.tiers.reduce((n, t) => n + (kinds[t.id] || 0) * E.yieldOf(t), 0)) < 1e-9);
  assert.ok(Math.abs(E.production(s).research - E.production(sol).research - ce * E.colonyOutput(m).research) < 1e-6);
  // Growth starts at g per second, slowed by the share already settled.
  const { n, reach } = E.frontierTotals(s, m);
  assert.equal(n, 100);
  assert.ok(Math.abs(E.colonyGrowth(s, m) - EE.data.galaxy.growth * n * (reach - n) / reach) < 1e-12);
});

test('engine: colonies grow logistically to the frontier, the same in one step or many', () => {
  const E = EE.engine;
  const a = atHundred();
  const b = JSON.parse(JSON.stringify(a));
  E.tick(a, 1800);
  for (let i = 0; i < 36000; i++) E.tick(b, 0.05);
  const rel = (x, y) => Math.abs(x - y) / Math.max(Math.abs(y), 1e-9);
  assert.ok(rel(E.colonyTotal(a), E.colonyTotal(b)) < 1e-9, E.colonyTotal(a) + ' vs ' + E.colonyTotal(b));
  for (const r of EE.data.resourceIds) {
    assert.ok(rel(a.resources[r], b.resources[r]) < 1e-6, r + ': ' + a.resources[r] + ' vs ' + b.resources[r]);
    assert.ok(rel(a.lifetime[r], b.lifetime[r]) < 1e-6, 'lifetime ' + r);
  }
  // The closed form: n(t) = reach / (1 + (reach / n0 - 1) e^(-g t)).
  const m = E.mods(a);
  const { reach } = E.frontierTotals(a, m);
  const want = reach / (1 + (reach / 100 - 1) * Math.exp(-EE.data.galaxy.growth * 1800));
  assert.ok(rel(E.colonyTotal(a), want) < 1e-9);
  // It never passes the room, and each kind fills its own.
  E.advance(a, 12 * 3600, 100);
  const room = E.room(a, m);
  for (const t of EE.data.tiers) {
    const c = E.colonyCounts(a)[t.id];
    assert.ok(c <= room[t.id] * (1 + 1e-9) && c >= room[t.id] * 0.999, t.id + ': ' + c + ' of ' + room[t.id]);
  }
  assert.equal(E.colonyGrowth(a, m) < 1e-6 * reach, true, 'a full frontier hardly grows');
  const fill = E.frontierFill(a, m, 0.99);
  assert.equal(fill.seconds, 0);
});

test('engine: FTL drives move the frontier after the hundredth colony', () => {
  const E = EE.engine;
  const early = atFtl1();
  const ftl2 = E.tech('ftl2');
  assert.equal(E.techAvailable(early, ftl2), false, 'FTL II waits for Self-Sustaining Expansion');
  const s = atHundred();
  for (const r of EE.data.resourceIds) s.resources[r] = 1e30;
  assert.equal(E.techAvailable(s, ftl2), true);
  const before = E.colonyGrowth(s);
  assert.equal(E.research(s, 'ftl2', 9), true);
  assert.equal(E.frontier(s), 50);
  assert.equal(s.log[s.log.length - 1].msg, 'The frontier reaches Vega, Arcturus and Capella, 50 ly from Sol: 1,200 star systems in reach.');
  assert.ok(E.colonyGrowth(s) > before, 'more room, faster growth');
  for (const id of ['ftl3', 'ftl4', 'ftl5', 'ftl6', 'ftl7', 'ftl8']) assert.equal(E.research(s, id, 0), true, id);
  assert.equal(s.log[s.log.length - 1].msg,
    'The frontier reaches the Galactic Core, 26,000 ly from Sol, past the Galactic Bar: 64 billion star systems in reach.');
  E.research(s, 'ftl9', 0);
  assert.equal(E.systemsWithin(E.frontier(s)), EE.data.galaxy.systems);
  const room = E.room(s);
  const all = Object.values(room).reduce((x, y) => x + y, 0);
  assert.ok(Math.abs(all / E.galaxyRoom(s) - 1) < 1e-12, 'the frontier holds the whole galaxy');
});

test('engine: terraforming stages raise what each kind of world makes', () => {
  const E = EE.engine;
  const s = atHundred();
  for (const r of EE.data.resourceIds) s.resources[r] = 1e30;
  const hab = E.tierOf('habitat');
  assert.equal(E.stageOf(hab, E.mods(s)), 1);
  assert.equal(E.yieldOf(hab, E.mods(s)), 0.1);
  assert.ok(E.research(s, 'ftl2', 0));
  assert.equal(E.canResearch(s, 'habitat_2'), false, 'needs Planetary Engineering');
  assert.ok(E.research(s, 'planetary_engineering', 0));
  const research = E.production(s).research;
  const ce = E.colonyEquivalents(s);
  assert.ok(E.research(s, 'habitat_2', 0));
  const m = E.mods(s);
  assert.equal(E.stageOf(hab, m), 2);
  assert.equal(E.yieldOf(hab, m), 0.35);
  const n = E.colonyCounts(s).habitat;
  assert.ok(Math.abs(E.colonyEquivalents(s, m) - ce - n * 0.25) < 1e-9, 'every habitat makes 35% of a full colony');
  assert.ok(Math.abs(E.production(s).research - research - n * 0.25 * E.colonyOutput(m).research) < 1e-6);
  assert.equal(E.canResearch(s, 'habitat_3'), false, 'stage III needs Climate Engineering');
  for (const id of ['ftl3', 'ftl4', 'climate_engineering', 'habitat_3', 'ftl5', 'ftl6', 'biosphere_engineering', 'habitat_4']) {
    assert.ok(E.research(s, id, 0), id);
  }
  const late = E.mods(s);
  assert.equal(E.yieldOf(hab, late), 1, 'Garden Rings make what an Earth-like world does');
  assert.equal(E.yieldOf(E.tierOf('ice'), late), 0.1, 'each kind of world has its own stages');
  assert.equal(E.stageOf(E.tierOf('garden'), late), 1);
});

test('engine: repeatable research gains levels at rising prices, up to its maximum', () => {
  const E = EE.engine;
  const s = atHundred();
  for (const r of EE.data.resourceIds) s.resources[r] = 1e30;
  const de = E.tech('drive_efficiency');
  assert.equal(E.techAvailable(s, de), false, 'it comes with FTL II');
  E.research(s, 'ftl2', 0);
  assert.equal(E.techAvailable(s, de), true);
  assert.deepEqual(E.techCost(s, de), de.cost);
  const seq = s.logSeq;
  assert.ok(E.research(s, 'drive_efficiency', 0));
  assert.equal(E.levelOf(s, 'drive_efficiency'), 1);
  assert.equal(s.techs.drive_efficiency, undefined, 'never researched for good');
  assert.equal(s.logSeq, seq, 'levels are not logged');
  for (const r of Object.keys(de.cost)) assert.equal(E.techCost(s, de)[r], de.cost[r] * de.repeat.cost);
  assert.ok(Math.abs(E.frontier(s) - 50 * 1.03) < 1e-9, 'the frontier reaches 3% further');
  assert.equal(E.levelPlan(s, de, '10').count, de.repeat.max - 1, '×10 stops at the maximum');
  assert.ok(E.research(s, 'drive_efficiency', 0, '10'));
  assert.equal(E.levelOf(s, 'drive_efficiency'), de.repeat.max);
  assert.equal(E.techAvailable(s, de), false);
  assert.equal(E.research(s, 'drive_efficiency', 0), false, 'not past the maximum');
  assert.ok(Math.abs(E.frontier(s) - 50 * 1.3) < 1e-9);
  for (const id of ['ftl3', 'ftl4', 'ftl5', 'ftl6', 'ftl7', 'ftl8', 'ftl9']) assert.ok(E.research(s, id, 0), id);
  assert.equal(E.frontier(s), EE.data.galaxy.regions[EE.data.galaxy.regions.length - 1].ly, 'never past the far rim');

  // Output: each level adds 10% to everything that makes research, and Max buys whole levels only.
  const t = atHundred();
  t.techs.ftl2 = true;
  const lab = E.tech('automated_laboratories');
  const base = E.production(t).research;
  t.resources.research = lab.cost.research * (1 + 1.5 + 2.25) * 1.001;
  t.resources.energy = 1e30;
  const plan = E.levelPlan(t, lab, 'max');
  assert.deepEqual([plan.count, plan.ok], [3, true]);
  assert.ok(E.research(t, lab.id, 0, 'max'));
  assert.equal(E.levelOf(t, lab.id), 3);
  assert.ok(t.resources.research >= 0 && t.resources.research < lab.cost.research);
  assert.ok(Math.abs(E.production(t).research / base - 1.3) < 1e-9, 'three levels: +30%');
  const none = E.levelPlan(t, lab, 'max');
  assert.deepEqual([none.count, none.ok], [1, false], 'with nothing affordable, Max quotes one level');
});

test('engine: infrastructure and growth research make the colonies spread faster', () => {
  const E = EE.engine;
  const s = atHundred();
  for (const r of EE.data.resourceIds) s.resources[r] = 1e30;
  const g = EE.data.galaxy.growth;
  assert.equal(E.growthRate(s), g);
  const yards = E.building('shipyards');
  assert.equal(E.buy(s, 'shipyards', '1', 0), 0, 'needs Distributed Shipbuilding');
  E.research(s, 'ftl2', 0);
  E.research(s, 'shipbuilding', 0);
  const seq = s.logSeq;
  assert.equal(E.buy(s, 'shipyards', '10', 0), 10);
  assert.equal(s.log[s.log.length - 1].msg, yards.first);
  assert.equal(s.logSeq, seq + 1);
  assert.ok(Math.abs(E.growthRate(s) - g * 1.1) < 1e-15, 'ten shipyards: +10%');
  assert.deepEqual(E.costOf(yards, 10, 1), { materials: yards.cost.materials * Math.pow(yards.costGrowth, 10) });
  E.research(s, 'planetary_engineering', 0);
  assert.ok(Math.abs(E.growthRate(s) - g * 1.1 * 1.1) < 1e-15, 'Planetary Engineering: ×1.1 on top');
  const m = E.mods(s);
  const { n, reach } = E.frontierTotals(s, m);
  assert.ok(Math.abs(E.colonyGrowth(s, m) - g * 1.21 * n * (reach - n) / reach) < 1e-9);

  // Max all with the infrastructure buys infrastructure only, and never overspends.
  const t = atHundred();
  t.techs.ftl2 = true;
  t.techs.shipbuilding = true;
  t.resources.materials = yards.cost.materials * (1 + 3 + 9) * 1.001;
  assert.equal(E.buyAll(t, 0, EE.data.infrastructure), 3);
  assert.deepEqual(t.buildings, { shipyards: 3 });
  assert.ok(t.resources.materials >= 0 && t.resources.materials < yards.cost.materials);
  assert.equal(E.isVisible(t, E.building('foundries')), false, 'Seed Foundries wait for their research');
});

test('engine: growth milestones are logged once', () => {
  const E = EE.engine;
  const s = atHundred();
  s.techs.ftl2 = true;                       // room for about 14,000 colonies within 50 ly
  const seq = s.logSeq;
  E.advance(s, 3 * 3600, 400);
  const lines = s.log.slice(-(s.logSeq - seq)).map((e) => e.msg);
  assert.deepEqual(lines.filter((x) => /colonies\.$/.test(x)), ['1,000 colonies.', '10,000 colonies.']);
  const t = atHundred();
  for (const r of EE.data.resourceIds) t.resources[r] = 1e30;
  for (const id of ['ftl2', 'ftl3', 'ftl4', 'ftl5', 'ftl6', 'ftl7', 'ftl8', 'ftl9']) assert.ok(E.research(t, id, 0), id);
  t.expansion.waves[0].colonies.habitat = 0.0099 * E.galaxyRoom(t);
  const at = t.logSeq;
  E.advance(t, 600, 20);
  const msgs = t.log.slice(-(t.logSeq - at)).map((e) => e.msg);
  assert.equal(msgs.filter((x) => x === EE.data.galaxy.shares[0].log).length, 1, 'one percent, once');
});

test('engine: affordability counts on the colonies still to come', () => {
  const E = EE.engine;
  const s = atHundred();
  for (const r of EE.data.resourceIds) s.resources[r] = 0;
  const cost = E.tech('ftl2').cost;
  const r = E.rates(s);
  const flat = E.eta(s.resources, cost, r.prod);
  const model = E.growthModel(s, r);
  assert.ok(model && model.n === 100 && model.reach > 100);
  const t = E.etaGrowing(s, cost, r, model);
  assert.ok(t > 0 && t < flat, 'sooner than at today\'s income: ' + t + ' < ' + flat);
  assert.equal(E.etaGrowing(s, cost, r), t, 'the model is optional');
  assert.equal(E.colonyTotal(s), 100, 'working out the model leaves the colonies as they were');
  let waited = 0;
  while (!E.canPay(s.resources, cost)) { E.tick(s, 0.5); waited += 0.5; }
  assert.ok(Math.abs(waited - t) <= 1, 'predicted ' + t + ' s, took ' + waited + ' s');
  // Before the expansion, and once the frontier is full, it is the plain estimate.
  const f = atFtl1();
  const rf = E.rates(f);
  assert.equal(E.growthModel(f, rf), null);
  f.resources.research = 0;
  assert.equal(E.etaGrowing(f, { research: 100 }, rf), E.eta(f.resources, { research: 100 }, rf.prod));
});

// The whole Milky Way in reach: every technology but the ones the first jump opens, `share` of it settled.
function atFtl9(share = 0.7) {
  const s = atHundred();
  for (const t of EE.data.research) if (!t.repeat && t.needsFlag !== 'intergalactic') s.techs[t.id] = true;
  const room = EE.engine.room(s);
  for (const id of Object.keys(room)) s.expansion.waves[0].colonies[id] = room[id] * share;
  return s;
}

const newLines = (s, seq) => s.log.slice(-(s.logSeq - seq)).map((e) => e.msg);

test('engine: intergalactic jumps add waves of galaxies at a rising price', () => {
  const E = EE.engine;
  const IG = EE.data.intergalactic;
  const early = atHundred();
  for (const r of EE.data.resourceIds) early.resources[r] = 1e300;
  assert.equal(E.jumpOpen(early), false);
  assert.equal(E.jumpBlock(early), 'closed');
  assert.equal(E.jump(early, 0), null);

  const s = atFtl9();
  assert.deepEqual([E.jumpOpen(s), E.jumpBlock(s), E.jumps(s), E.galaxiesHeld(s), E.nextWaveSize(s)], [true, '', 0, 1, 1]);
  assert.deepEqual(E.jumpCost(s), IG.cost);
  s.resources.research = IG.cost.research * 0.999;
  assert.equal(E.canJump(s), false);
  assert.equal(E.jump(s, 0), null);
  s.resources.research = IG.cost.research * 1.5;
  s.time.cycle = 30000;
  let seq = s.logSeq;
  assert.deepEqual(E.jump(s, 0), { wave: 1, galaxies: 1, cores: 1 });
  assert.ok(Math.abs(s.resources.research / (IG.cost.research * 0.5) - 1) < 1e-12, 'the jump is paid for');
  assert.deepEqual(newLines(s, seq), ['Seed Ark Wave 1 reaches Andromeda, 2.5 Mly away: 100 colonies founded. +1 Ark Core.',
    'Two galaxies: the Milky Way and Andromeda.']);
  const andromeda = s.expansion.waves[1];
  const per = EE.data.tiers.reduce((n, t) => n + t.perSystem, 0);
  assert.equal(andromeda.galaxies, 1);
  for (const t of EE.data.tiers) assert.ok(Math.abs(andromeda.colonies[t.id] - (IG.seeds * t.perSystem) / per) < 1e-9, 'seeded by room: ' + t.id);
  assert.deepEqual([s.ark.cores, s.ark.earned, s.flags.intergalactic], [1, 1, true]);
  assert.deepEqual([s.stats.firstJumpAt, s.stats.lastJumpAt, s.stats.fastestJump], [30000, 30000, 0]);

  // Every galaxy of the newest wave sends `branching` arks; the price is per galaxy held, ×costGrowth a jump.
  s.resources.research = 1e300;
  const want = [
    [7200, 3, 2, 'Seed Ark Wave 2 reaches Triangulum, M32 and M110, up to 2.7 Mly away: 100 colonies founded in each galaxy. +2 Ark Cores.',
      'Five galaxies: the big three of the Local Group and two of Andromeda’s satellites.'],
    [3600, 9, 3, 'Seed Ark Wave 3 reaches nine more galaxies of the Local Group, up to 3 Mly away: 100 colonies founded in each galaxy. +3 Ark Cores.'],
    [5000, 27, 3, 'Seed Ark Wave 4: 27 galaxies across the Local Group, 100 colonies founded in each. +3 Ark Cores.'],
    [9000, 81, 4, 'Seed Ark Wave 5: 81 galaxies out toward the Virgo Cluster, 100 colonies founded in each. +4 Ark Cores.',
      'The Local Group is ours: more than 80 galaxies, 10 million light-years across.'],
  ];
  for (const [gap, galaxies, cores, ...lines] of want) {
    const price = IG.cost.research * E.galaxiesHeld(s) * Math.pow(IG.costGrowth, E.jumps(s));
    assert.ok(Math.abs(E.jumpCost(s).research / price - 1) < 1e-12, 'price of wave ' + s.expansion.waves.length);
    assert.equal(E.nextWaveSize(s), galaxies);
    s.time.cycle += gap;
    seq = s.logSeq;
    const wave = s.expansion.waves.length;
    assert.deepEqual(E.jump(s, 0), { wave, galaxies, cores });
    assert.deepEqual(newLines(s, seq), lines);
  }
  assert.deepEqual([E.jumps(s), E.galaxiesHeld(s), s.ark.cores, s.stats.fastestJump, s.stats.lastJumpAt], [5, 122, 13, 3600, 30000 + 24800]);
  assert.equal(E.structureOf(122).name, 'the Local Group');
  assert.equal(E.nextStructure(122).name, 'the Virgo Cluster');
  assert.equal(E.waveDestination(0, 1, 1).to, 'the Milky Way');

  // The last wave stops at the observable universe.
  const u = atFtl9();
  u.resources.research = 1e300;
  const empty = {};
  for (const t of EE.data.tiers) empty[t.id] = 0;
  u.expansion.waves.push({ galaxies: IG.universe - 10, colonies: empty });
  assert.equal(E.nextWaveSize(u), 9, 'only the galaxies left');
  seq = u.logSeq;
  assert.equal(E.jump(u, 0).galaxies, 9);
  assert.equal(newLines(u, seq).pop(), 'Every galaxy in the observable universe holds a colony.');
  assert.deepEqual([E.galaxiesHeld(u), E.nextWaveSize(u), E.jumpBlock(u), E.canJump(u), E.jump(u, 0)], [IG.universe, 0, 'universe', false, null]);
});

test('engine: wave growth with supply matches small steps, and supply feeds the newer waves', () => {
  const E = EE.engine;
  // dC/dt = (gC + a)(1 − C/K) by fourth-order Runge–Kutta, with the area above the start by trapezoids.
  const steps = (n, free, g, a, t, k) => {
    const K = n + free;
    const f = (c) => (g * c + a) * (1 - c / K);
    const h = t / k;
    let c = n;
    let area = 0;
    for (let i = 0; i < k; i++) {
      const k1 = f(c);
      const k2 = f(c + (h * k1) / 2);
      const k3 = f(c + (h * k2) / 2);
      const k4 = f(c + h * k3);
      const next = c + (h * (k1 + 2 * k2 + 2 * k3 + k4)) / 6;
      area += h * ((c + next) / 2 - n);
      c = next;
    }
    return { gain: c - n, area };
  };
  const cases = [[100, 1e6, 0.001, 0, 3600], [100, 1e6, 0.001, 50, 3600], [0, 1e9, 0.002, 1e3, 7200], [1e8, 1e6, 0.001, 1e4, 600], [5, 1e12, 0.01, 1e6, 1800]];
  for (const [n, free, g, a, t] of cases) {
    const want = steps(n, free, g, a, t, 40000);
    const got = E.waveGrowth(n, free, g, a, t);
    const what = [n, free, g, a, t].join(', ');
    assert.ok(Math.abs(got.gain - want.gain) <= 1e-7 * Math.max(want.gain, 1), what + ': gain ' + got.gain + ' vs ' + want.gain);
    assert.ok(Math.abs(got.area - want.area) <= 1e-5 * Math.max(want.area, 1), what + ': area ' + got.area + ' vs ' + want.area);
    assert.ok(got.gain <= free, what + ': never past the room');
  }
  assert.deepEqual(E.waveGrowth(100, 0, 0.001, 5, 60), { gain: 0, area: 0 }, 'a full wave');
  assert.deepEqual(E.waveGrowth(0, 1e6, 0.001, 0, 60), { gain: 0, area: 0 }, 'no colonies and no supply');
  const long = E.waveGrowth(100, 1e6, 0.001, 0, 1e7);
  assert.equal(long.gain, 1e6);
  assert.ok(Math.abs(long.area / (1e6 * 1e7 - (1e6 + 100) / 0.001 * Math.log((1e6 + 100) / 100)) - 1) < 1e-12, 'long since full');

  // Supply: m.supply colonists a second for every colony of the older waves.
  const s = atFtl9(1);
  for (const r of EE.data.resourceIds) s.resources[r] = 1e30;
  E.jump(s, 0);
  assert.equal(E.mods(s).supply, 0);
  assert.equal(E.tech('intergalactic_logistics').needsFlag, 'intergalactic');
  assert.ok(E.research(s, 'intergalactic_logistics', 0));
  s.ark.levels.supply_lines = 2;
  const m = E.mods(s);
  assert.ok(Math.abs(m.supply / (E.tech('intergalactic_logistics').effects[0].rate * 100) - 1) < 1e-12, 'Supply Lines: ×10 a level');
  E.jump(s, 0);
  const [home, first, second] = E.waveStates(s, m);
  assert.equal(home.a, 0);
  assert.ok(Math.abs(first.a / (m.supply * home.n) - 1) < 1e-12);
  assert.ok(Math.abs(second.a / (m.supply * (home.n + first.n)) - 1) < 1e-12);
  const g = E.growthRate(s, m);
  assert.ok(Math.abs(E.colonyGrowth(s, m) / (E.waveRate(first, g) + E.waveRate(second, g)) - 1) < 1e-12, 'a full Milky Way adds nothing');
  assert.ok(E.waveRate(second, g) > g * second.n, 'supply speeds the newest wave');
  const grows = (ws) => E.waveGrowth(ws.n, ws.free, g, ws.a, 60).gain;
  const before = s.expansion.waves.map((w) => Object.values(w.colonies).reduce((x, y) => x + y, 0));
  E.tick(s, 60);
  const after = s.expansion.waves.map((w) => Object.values(w.colonies).reduce((x, y) => x + y, 0));
  assert.equal(after[0], before[0]);
  assert.ok(Math.abs((after[1] - before[1]) / grows(first) - 1) < 1e-9 && Math.abs((after[2] - before[2]) / grows(second) - 1) < 1e-9,
    'the tick grows each wave in closed form');
});

test('engine: Ark upgrades cost Ark Cores, have limits and change the jumps', () => {
  const E = EE.engine;
  const IG = EE.data.intergalactic;
  const s = atFtl9();
  for (const r of EE.data.resourceIds) s.resources[r] = 1e30;
  const base = E.mods(s);
  assert.deepEqual([base.branching, base.seeds, base.jumpCost, base.offline, base.autoBuy, base.autoJump], [IG.branching, IG.seeds, 1, 0, false, false]);
  assert.equal(E.offlineCap(s), EE.config.OFFLINE_CAP_SECONDS);
  assert.equal(E.canBuyArk(s, 'cargo'), false, 'no Ark Cores yet');
  assert.equal(E.buyArk(s, 'ghost', 0), false);
  s.ark.cores = 100;
  const cargo = E.arkItem('cargo');
  for (let i = 0; i < 4; i++) assert.equal(E.buyArk(s, 'cargo', 0), true);
  assert.deepEqual([s.ark.cores, E.arkLevel(s, 'cargo'), E.arkBlock(s, cargo), E.canBuyArk(s, 'cargo')], [100 - 15, 4, 'max', false]);
  assert.equal(s.log[s.log.length - 1].msg, 'Ark upgrade: Seed Ark Cargo, level 4.');
  assert.equal(E.mods(s).seeds, IG.seeds * 1e4);
  const workshops = E.arkItem('workshops');
  assert.deepEqual([0, 1, 2, 3].map((n) => { s.ark.levels.workshops = n; return E.arkCost(s, workshops); }), [1, 3, 6, 16], 'rounded, ×2.5 a level');
  s.ark.levels.workshops = 0;
  const research = E.production(s).research;
  assert.ok(E.buyArk(s, 'workshops', 0));
  assert.ok(Math.abs(E.production(s).research / research - 2) < 1e-9, 'Ark Workshops: everything ×2');
  const g = E.growthRate(s);
  s.ark.levels.seed_banks = 2;
  assert.ok(Math.abs(E.growthRate(s) / g - 1.5) < 1e-12, 'Seed Banks: +25% a level, on top of the rest');
  s.ark.levels.wave_planning = 2;
  assert.ok(Math.abs(E.jumpCost(s).research / (IG.cost.research * 0.64) - 1) < 1e-12, 'Wave Planning: ×0.8 a level');
  s.ark.levels.long_watch = 3;
  assert.equal(E.offlineCap(s), EE.config.OFFLINE_CAP_SECONDS + 12 * 3600);
  const lines = E.arkItem('supply_lines');
  assert.equal(E.arkBlock(s, lines), 'needs');
  s.techs.intergalactic_logistics = true;
  assert.equal(E.arkBlock(s, lines), '');
  assert.equal(E.buyArk(s, 'builders', 0), true);
  assert.equal(s.log[s.log.length - 1].msg, 'Ark upgrade: Autonomous Builders.');
  s.ark.levels.fleet_size = 1;
  E.jump(s, 0);
  assert.equal(E.nextWaveSize(s), IG.branching + 1, 'Ark Fleet Size: one more ark from each galaxy');
  assert.equal(s.expansion.waves[1].galaxies, 1, 'the first jump is always Andromeda alone');

  // The automation runs in the tick, each part behind its switch.
  const t = atFtl9();
  for (const r of EE.data.resourceIds) t.resources[r] = 1e30;
  const drones = t.buildings.drones;
  t.ark.levels = { builders: 1, standing_arks: 1 };
  t.ark.autoBuy = false;
  t.ark.autoJump = false;
  E.tick(t, 0.05);
  assert.deepEqual([t.buildings.shipyards || 0, E.jumps(t)], [0, 0], 'both switched off');
  t.ark.autoBuy = true;
  E.tick(t, 0.05);
  assert.ok(['shipyards', 'foundries', 'fabricators'].every((id) => t.buildings[id] > 0), 'infrastructure builds itself');
  assert.equal(t.buildings.drones, drones, 'and only infrastructure');
  assert.equal(E.jumps(t), 0);
  t.ark.autoJump = true;
  E.tick(t, 0.05);
  assert.equal(E.jumps(t), 1, 'the next wave launches once it is paid for');
});

test('engine: estimates over several waves, with supply, match play', () => {
  const E = EE.engine;
  const s = atFtl9(1);
  for (const r of EE.data.resourceIds) s.resources[r] = 1e30;
  E.jump(s, 0);
  E.jump(s, 0);
  E.research(s, 'intergalactic_logistics', 0);
  s.ark.levels.supply_lines = 1;
  for (const r of EE.data.resourceIds) s.resources[r] = 0;
  const r = E.rates(s);
  const model = E.growthModel(s, r);
  assert.ok(model && model.waves.length === 2 && model.waves.every((w) => w.a > 0), 'Andromeda and the next wave grow, with supply');
  const cost = { research: r.prod.research * 3 * 3600 };
  const t = E.etaGrowing(s, cost, r, model);
  assert.ok(t > 0 && t < 3 * 3600, 'sooner than at today\'s income: ' + t);
  const fill = E.frontierFill(s, r.mods, 0.99).seconds;
  let waited = 0;
  let paid = 0;
  let filled = 0;
  while (!paid || !filled) {
    E.tick(s, 0.5);
    waited += 0.5;
    if (!paid && E.canPay(s.resources, cost)) paid = waited;
    const { n, reach } = E.frontierTotals(s);
    if (!filled && n >= 0.99 * reach) filled = waited;
    assert.ok(waited < 1e5, 'the frontier fills');
  }
  assert.ok(Math.abs(paid - t) <= 1, 'affordable: predicted ' + t + ' s, took ' + paid + ' s');
  assert.ok(Math.abs(filled - fill) <= 1, 'frontier 99% full: predicted ' + fill + ' s, took ' + filled + ' s');
});

test('engine: after a jump, the share logs still count the Milky Way only', () => {
  const E = EE.engine;
  const s = atFtl9(0.005);
  const room = E.room(s);
  const half = {};
  for (const id of Object.keys(room)) half[id] = room[id] * 0.5;
  s.expansion.waves.push({ galaxies: 1, colonies: half });
  const seq = s.logSeq;
  E.advance(s, 1, 1);
  assert.deepEqual(newLines(s, seq).filter((x) => x === EE.data.galaxy.shares[0].log), [], 'half of Andromeda is not a share of the Milky Way');
  E.advance(s, 900, 30);
  assert.ok(E.milkyWayShare(s) > EE.data.galaxy.shares[0].at);
  assert.equal(newLines(s, seq).filter((x) => x === EE.data.galaxy.shares[0].log).length, 1, 'one percent of the Milky Way, once');
});

test('state: version 5 saves upgrade, and jumps and the Ark are repaired', () => {
  const v5 = atHundred();
  v5.version = 5;
  delete v5.ark;
  delete v5.flags.intergalactic;
  for (const k of ['firstJumpAt', 'lastJumpAt', 'fastestJump']) delete v5.stats[k];
  const s = EE.state.normalize(JSON.parse(JSON.stringify(v5)), 0);
  assert.equal(s.version, EE.state.VERSION);
  assert.deepEqual(s.ark, EE.state.create(0).ark);
  assert.deepEqual([s.flags.intergalactic, s.stats.firstJumpAt, s.stats.fastestJump], [false, 0, 0]);
  assert.equal(EE.engine.colonyTotal(s), EE.data.fleet.goal);

  const IG = EE.data.intergalactic;
  const bad = atHundred();
  bad.expansion.waves.push({ galaxies: 3, colonies: { habitat: 1e300 } }, { galaxies: IG.universe, colonies: {} }, { galaxies: 5, colonies: {} });
  bad.ark = { cores: 7.8, earned: 3, levels: { cargo: 9, workshops: 2, builders: 3, ghost: 1, seed_banks: 1.5, fleet_size: -1 }, autoBuy: 'yes', autoJump: false };
  const t = EE.state.normalize(JSON.parse(JSON.stringify(bad)), 0);
  assert.deepEqual(t.expansion.waves.map((w) => w.galaxies), [1, 3, IG.universe - 4], 'no more galaxies than the observable universe');
  assert.equal(t.expansion.waves[1].colonies.habitat, 3 * EE.data.galaxy.systems * EE.engine.tierOf('habitat').perSystem, 'no more colonies than room');
  assert.equal(t.flags.intergalactic, true);
  assert.deepEqual(t.ark, { cores: 7, earned: 7, levels: { cargo: 4, workshops: 2, builders: 1 }, autoBuy: true, autoJump: false });
});

test('state: version 4 saves upgrade, and research levels are repaired', () => {
  const v4 = atHundred();
  v4.version = 4;
  delete v4.levels;
  const s = EE.state.normalize(JSON.parse(JSON.stringify(v4)), 0);
  assert.equal(s.version, EE.state.VERSION);
  assert.deepEqual(s.levels, {});
  assert.equal(EE.engine.colonyTotal(s), EE.data.fleet.goal);

  const bad = atHundred();
  bad.levels = { drive_efficiency: 15, industrial_automation: 2.5, power_distribution: -1, automated_laboratories: 7, ftl2: 3, ghost: 1 };
  bad.techs.drive_efficiency = true;  // repeatable research is never researched for good
  bad.buildings = { shipyards: 4, foundries: 'x', drones: 2 };
  const t = EE.state.normalize(JSON.parse(JSON.stringify(bad)), 0);
  assert.deepEqual(t.levels, { drive_efficiency: 10, automated_laboratories: 7 });
  assert.equal(t.techs.drive_efficiency, undefined);
  assert.deepEqual(t.buildings, { drones: 2, shipyards: 4 });
});

test('state: version 3 saves upgrade, and the galaxy\'s waves are repaired', () => {
  const v3 = (founded) => {
    const s = atFtl1();
    s.version = 3;
    s.fleet.founded = founded;
    delete s.expansion;
    return JSON.parse(JSON.stringify(s));
  };
  const grown = EE.state.normalize(v3(EE.data.fleet.goal), 0);
  assert.equal(grown.version, EE.state.VERSION);
  assert.equal(grown.flags.selfSustaining, true);
  assert.deepEqual(grown.expansion.waves, [EE.state.firstWave(EE.data.fleet.goal)]);
  assert.equal(EE.engine.colonyTotal(grown), EE.data.fleet.goal);
  const young = EE.state.normalize(v3(40), 0);
  assert.deepEqual(young.expansion.waves, [], 'no galaxy before the hundredth colony');
  assert.equal(EE.engine.colonyTotal(young), 40);

  const fix = (waves, founded = EE.data.fleet.goal) => {
    const s = atFtl1();
    s.fleet.founded = founded;
    s.flags.selfSustaining = founded >= EE.data.fleet.goal;
    s.expansion = { waves };
    return EE.state.normalize(JSON.parse(JSON.stringify(s)), 0).expansion.waves;
  };
  const zero = {};
  for (const t of EE.data.tiers) zero[t.id] = 0;
  assert.deepEqual(fix([{ galaxies: 1, colonies: { habitat: 5e6, ice: -3, arid: 'x', ghost: 9, garden: 1e400 } }]),
    [{ galaxies: 1, colonies: Object.assign({}, zero, { habitat: 5e6 }) }]);
  assert.deepEqual(fix([{ galaxies: 1.5, colonies: { habitat: 1 } }, 'x', null]), [EE.state.firstWave(EE.data.fleet.goal)], 'nothing usable: seeded again');
  assert.deepEqual(fix('nope'), [EE.state.firstWave(EE.data.fleet.goal)]);
  assert.deepEqual(fix([{ galaxies: 1, colonies: { habitat: 5e6 } }], 50), [], 'waves without the hundredth colony are dropped');
});

test('state: version 2 saves upgrade, and fleet data is repaired', () => {
  const v2 = {
    version: 2, created: 5, lastTick: 10, resources: { materials: 50, energy: 7, research: 3 },
    buildings: { drones: 4 }, techs: { drill_heads: true }, flags: { ftl1: true }, stats: { ftl1At: 1300 },
  };
  const s = EE.state.normalize(JSON.parse(JSON.stringify(v2)), 99);
  assert.equal(s.version, EE.state.VERSION);
  assert.deepEqual(s.fleet, EE.state.create(0).fleet);
  assert.equal(s.flags.ftl1, true);
  assert.equal(s.flags.selfSustaining, false);
  assert.equal(s.stats.ftl1At, 1300);
  assert.equal(s.stats.shipsBuilt, 0);

  const goal = EE.data.fleet.goal;
  const fix = (fleet) => EE.state.normalize(Object.assign(EE.state.create(0), { fleet }), 0).fleet;
  assert.deepEqual(fix({ founded: 150, ready: 3, queue: 2, progress: 5 }), { founded: goal, ready: 0, queue: 0, progress: 0, autoLaunch: true, autoBuild: true });
  assert.deepEqual(fix({ founded: 97, ready: 2, queue: 4, progress: 3 }), { founded: 97, ready: 2, queue: 1, progress: 3, autoLaunch: true, autoBuild: true });
  assert.deepEqual(fix({ founded: -4, ready: 1.5, queue: 'x', progress: 8, autoLaunch: false }),
    { founded: 0, ready: 0, queue: 0, progress: 0, autoLaunch: false, autoBuild: true });
  const done = EE.state.normalize(Object.assign(EE.state.create(0), { fleet: { founded: goal } }), 0);
  assert.equal(done.flags.selfSustaining, true);
  assert.equal(done.flags.ftl1, true);
});

test('state: version 1 saves upgrade, and bad structure data is dropped', () => {
  const v1 = {
    version: 1, created: 5, lastTick: 10, resources: { materials: 50, energy: 0, research: 0 },
    settings: { notation: 'scientific', autosave: 30 }, ui: { tab: 'earth' },
  };
  const s = EE.state.normalize(JSON.parse(JSON.stringify(v1)), 99);
  assert.equal(s.version, EE.state.VERSION);
  assert.equal(s.ui.tab, 'sol');
  assert.equal(s.resources.materials, 50);
  assert.deepEqual(s.buildings, {});
  assert.equal(s.settings.buy, '1');
  assert.equal(s.settings.notation, 'scientific');
  assert.equal(s.flags.ftl1, false);

  const bad = EE.state.create(0);
  bad.buildings = { drones: 3, institute: 2.5, solar: -1, lunar: 'x', ghost: 4 };
  bad.techs = { drill_heads: true, swarm: 1, ghost: true };
  bad.seen = { drones: true, ghost: true };
  bad.settings.buy = '100';
  const t = EE.state.normalize(JSON.parse(JSON.stringify(bad)), 0);
  assert.deepEqual(t.buildings, { drones: 3 });
  assert.deepEqual(t.techs, { drill_heads: true });
  assert.deepEqual(t.seen, { drones: true });
  assert.equal(t.settings.buy, '1');
});

test('sim: FTL I takes 10 to 30 minutes of active play, 100 colonies about an hour', () => {
  const sim = require('./sim.js');
  const active = sim.run({ cps: 4, every: 1, hours: 2, fleet: true });
  assert.ok(active.ftl1At >= 600 && active.ftl1At <= 1800, 'active FTL I: ' + active.ftl1At + ' s');
  assert.ok(active.colony100At >= 45 * 60 && active.colony100At <= 75 * 60, 'active 100 colonies: ' + active.colony100At + ' s');
  assert.equal(active.colonyAt.length, EE.data.fleet.goal);
  const idle = sim.run({ cps: 0, every: 300, hours: 3, fleet: true });
  assert.ok(idle.ftl1At > active.ftl1At && idle.ftl1At <= 3600, 'idle FTL I: ' + idle.ftl1At + ' s');
  assert.ok(idle.colony100At > active.colony100At && idle.colony100At <= 2 * 3600, 'idle 100 colonies: ' + idle.colony100At + ' s');
});

test('sim: the colonies settle most of the Milky Way in about 6 to 10 hours', () => {
  const sim = require('./sim.js');
  const E = EE.engine;
  const active = sim.run({ cps: 4, every: 1, hours: 20 });
  const at = active.shareAt[0.7];
  assert.ok(at >= 6 * 3600 && at <= 10 * 3600, 'active 70%: ' + at + ' s');
  assert.ok(active.shareAt[0.01] < active.shareAt[0.1] && active.shareAt[0.1] < at);
  // Every drive is researched on the way, each when the frontier before it is mostly full (tools/tune.js).
  const drives = EE.data.research.filter((t) => t.effects.some((e) => e.type === 'frontier') && t.id !== 'ftl1');
  let last = active.colony100At;
  for (const t of drives) {
    const when = active.techAt[t.name];
    const fill = active.fillAt[t.name];
    assert.ok(when > last, t.name + ' at ' + when + ' s');
    assert.ok(when - last >= 5 * 60 && when - last <= 2.5 * 3600, t.name + ' ' + Math.round((when - last) / 60) + ' minutes after the last');
    if (t.id !== 'ftl2') assert.ok(fill >= 0.75 && fill <= 0.95, t.name + ' with the frontier ' + fill + ' full');
    last = when;
  }
  // By then every technology is researched, and growth research and infrastructure have doubled g.
  for (const t of EE.data.research) if (!t.repeat && !t.needsFlag) assert.equal(active.state.techs[t.id], true, t.id + ' researched');
  assert.equal(E.levelOf(active.state, 'drive_efficiency'), E.tech('drive_efficiency').repeat.max);
  assert.ok(E.growthRate(active.state) > 2 * EE.data.galaxy.growth, 'growth ×' + E.mods(active.state).growth);
  assert.equal(E.frontier(active.state), EE.data.galaxy.regions[EE.data.galaxy.regions.length - 1].ly);
  const idle = sim.run({ cps: 0, every: 300, hours: 24 });
  assert.ok(idle.shareAt[0.7] > at && idle.shareAt[0.7] <= 12 * 3600, 'idle 70%: ' + idle.shareAt[0.7] + ' s');
});

test('sim: the first jump comes 8 to 20 hours in, the later ones at a steady pace', () => {
  const sim = require('./sim.js');
  const E = EE.engine;
  const r = sim.run({ cps: 4, every: 1, hours: 200, jumps: 99 });
  const at = r.jumpAt;
  assert.ok(at[1] > r.shareAt[0.7] && at[1] >= 8 * 3600 && at[1] <= 20 * 3600, 'first jump: ' + at[1] + ' s');
  const gaps = at.slice(2).map((x, i) => x - at[i + 1]);
  assert.ok(gaps.length >= 20 && gaps.every((x) => x >= 30 * 60 && x <= 8 * 3600), 'every gap from 30 minutes to 8 hours: ' + gaps.map((x) => Math.round(x / 60)).join());
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const half = Math.floor(gaps.length / 2);
  const ratio = mean(gaps.slice(half)) / mean(gaps.slice(0, half));
  assert.ok(ratio > 0.7 && ratio < 1.4, 'the later gaps ×' + ratio.toFixed(2) + ' the earlier ones (tools/tune.js)');
  assert.equal(E.galaxiesHeld(r.state), EE.data.intergalactic.universe, 'the observable universe is reached');
  assert.equal(E.jumpBlock(r.state), 'universe');
  assert.equal(r.state.techs.intergalactic_logistics, true);
  for (const id of ['builders', 'standing_arks']) assert.equal(E.arkLevel(r.state, id), 1, 'the bot buys ' + id);
  const earned = r.state.expansion.waves.slice(1).reduce((n, w) => n + E.coresFor(w.galaxies), 0);
  assert.equal(r.state.ark.earned, earned, 'each wave brought its Ark Cores');
});

test('save: export strings round trip, including non-ASCII text', () => {
  const s = EE.state.create(1234);
  s.resources.materials = 98765.4321;
  EE.state.log(s, 'Colony established: Tau Ceti e → “Second Earth” ✓', 1300);
  const text = EE.save.encode(s);
  assert.ok(text.startsWith(EE.config.EXPORT_PREFIX));
  assert.deepEqual(EE.save.decode(text), s);
  assert.deepEqual(EE.save.decode('  ' + text.slice(0, 20) + '\n' + text.slice(20) + ' \n'), s);  // pasted line breaks
  assert.deepEqual(EE.save.decode(JSON.stringify(s)), s);  // raw JSON works too
  assert.throws(() => EE.save.decode('hello'), /not an Exodus Engine save/);
  assert.throws(() => EE.save.decode(EE.config.EXPORT_PREFIX + 'AAAA'), /not an Exodus Engine save/);
  assert.throws(() => EE.save.decode('   '), /Paste/);
  assert.throws(() => EE.save.decode(EE.config.EXPORT_PREFIX + EE.save.toBase64('{"version":7}')), /newer version/);
});

test('save: local storage, backups, damage, no storage', () => {
  const store = memoryStore();
  EE.save.useStore(store);
  const s = EE.state.create(0);
  s.resources.materials = 42;
  assert.equal(EE.save.writeLocal(s, 777), true);
  assert.equal(s.lastSave, 777);
  assert.equal(EE.save.readLocal().state.resources.materials, 42);

  assert.equal(EE.save.hasBackup(), false);
  assert.throws(() => EE.save.readBackup(), /no backup/);
  assert.equal(EE.save.backupLocal(), true);
  assert.equal(EE.save.readBackup().resources.materials, 42);

  store.setItem(EE.config.SAVE_KEY, '{broken');
  const bad = EE.save.readLocal();
  assert.equal(bad.state, null);
  assert.match(bad.error, /backup/);
  assert.equal(store.getItem(EE.config.BACKUP_KEY), '{broken');  // damaged data is kept, not lost

  const full = memoryStore();
  full.setItem = () => { throw new Error('QuotaExceededError'); };
  EE.save.useStore(full);
  const t = EE.state.create(0);
  assert.equal(EE.save.writeLocal(t, 999), false);
  assert.equal(t.lastSave, 0);  // a failed save is not reported as saved

  EE.save.useStore(null);
  assert.equal(EE.save.available(), false);
  assert.equal(EE.save.writeLocal(t), false);
  assert.deepEqual(EE.save.readLocal(), { state: null, error: null });
});
