// Exodus Engine: game math. No DOM here, so tools/test.js and the balance
// simulator (milestone 4) can run it in Node.
(function (EE) {
  'use strict';
  const C = EE.config;

  // Resources per second. Later milestones add Sol buildings, colonies and multipliers.
  function production(s) {
    return {
      materials: EE.data.sol.earth.materialsPerSecond,
      energy: 0,
      research: 0,
    };
  }

  function tick(s, dt) {
    const p = production(s);
    for (const id of EE.data.resourceIds) {
      const gain = p[id] * dt;
      s.resources[id] += gain;
      s.lifetime[id] += gain;
    }
    s.time.cycle += dt;
    s.time.total += dt;
  }

  // Simulates `seconds` in at most `maxSteps` equal steps: exact while production is
  // linear; later phases switch to closed forms where long steps would drift.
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
    const amount = EE.data.sol.mine.materials;
    s.resources.materials += amount;
    s.lifetime.materials += amount;
    s.stats.mined += amount;
    s.stats.minePresses += 1;
    return amount;
  }

  EE.engine = { production, tick, advance, catchUp, mine };
})(globalThis.EE);
