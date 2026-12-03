// Unit tests for the DOM-free modules (format, state, engine, save).
// Run: node tools/test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const JS = path.join(__dirname, '..', 'js');
for (const f of ['namespace', 'config', 'data/resources', 'data/sol', 'format', 'state', 'engine', 'save']) {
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
  assert.equal(F.distance(26000), '26 kly');         // Sun to the galactic center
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
