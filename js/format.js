// Exodus Engine: number, time and distance formatting (plan §11).
//
//   below 1,000          plain, floored to 2 / 1 / 0 decimals by size (never shows more than you have)
//   1,000 to 999,999     grouped integers: 12,345
//   1 million and up     named: 1.23 million, 312.4 billion ... quadrillion
//   1e18 and up          scientific: 4.21e21
//
// Settings can switch large numbers to scientific or engineering notation.
(function (EE) {
  'use strict';

  const NAMES = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion'];
  const GROUP_BELOW = 1e6;
  const NAMED_BELOW = 1e18;
  const NOTATIONS = ['named', 'scientific', 'engineering'];
  let notation = 'named';

  function setNotation(n) {
    if (NOTATIONS.includes(n)) notation = n;
  }

  function group(n) {
    return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  // Floors to `p` decimals; the epsilon keeps 0.3 from showing as 0.29.
  function fixedFloor(abs, p) {
    const f = Math.pow(10, p);
    return (Math.floor(abs * f + 1e-9) / f).toFixed(p);
  }

  // abs = mant × 10^exp with 1 <= mant < 10^step and exp a multiple of step.
  function split(abs, step) {
    const base = Math.pow(10, step);
    let exp = Math.floor(Math.log10(abs) / step) * step;
    let mant = abs / Math.pow(10, exp);
    if (mant >= base) { mant /= base; exp += step; }
    else if (mant < 1) { mant *= base; exp -= step; }
    return { mant, exp };
  }

  // Like split, but rounds the mantissa for display and carries 9.999 → 10.00 into the next power.
  function roundSplit(abs, step, placesFor) {
    const base = Math.pow(10, step);
    let { mant, exp } = split(abs, step);
    let text = mant.toFixed(placesFor(mant));
    if (parseFloat(text) >= base) {
      mant /= base;
      exp += step;
      text = mant.toFixed(placesFor(mant));
    }
    return { text, exp };
  }

  function scientific(abs, step) {
    const r = roundSplit(abs, step, () => 2);
    return r.text + 'e' + r.exp;
  }

  function named(abs) {
    const r = roundSplit(abs, 3, (m) => (m < 100 ? 2 : 1));
    const tier = r.exp / 3;
    return tier < NAMES.length ? r.text + ' ' + NAMES[tier] : scientific(abs, 1);
  }

  function num(x, opts) {
    const o = opts || {};
    if (typeof x !== 'number' || Number.isNaN(x)) return '?';
    if (!Number.isFinite(x)) return x > 0 ? '∞' : '-∞';
    const abs = Math.abs(x);
    if (abs === 0 || (o.int && abs < 1)) return '0';
    const sign = x < 0 ? '-' : '';
    if (abs < GROUP_BELOW) {
      if (o.int || abs >= 1000) return sign + group(abs);
      if (abs < 0.001) return sign + scientific(abs, 1);
      if (Number.isInteger(abs)) return sign + String(abs);
      let p = abs < 10 ? 2 : abs < 100 ? 1 : 0;
      let t = fixedFloor(abs, p);
      while (p > 0 && parseFloat(t) >= Math.pow(10, 3 - p)) t = fixedFloor(abs, --p);
      return sign + (parseFloat(t) >= 1000 ? group(1000) : t);
    }
    const mode = o.notation || notation;
    if (mode === 'scientific') return sign + scientific(abs, 1);
    if (mode === 'engineering') return sign + scientific(abs, 3);
    return sign + (abs < NAMED_BELOW ? named(abs) : scientific(abs, 1));
  }

  function int(x, opts) {
    return num(x, Object.assign({}, opts, { int: true }));
  }

  // For prose: num() without trailing zeros ("16 million", "2.2 billion", "1e21").
  function short(x, opts) {
    return num(x, opts).replace(/(\.\d*?)0+(?=[\se]|$)/, '$1').replace(/\.(?=[\se]|$)/, '');
  }

  function rate(x, opts) {
    return (x > 0 ? '+' : '') + num(x, opts) + '/s';
  }

  // A fraction (0.5) as a percentage ("50.0%"), floored so 99.99% never reads as 100%.
  function percent(frac) {
    const p = frac * 100;
    if (!Number.isFinite(p)) return '?';
    if (p === 0) return '0%';
    const sign = p < 0 ? '-' : '';
    const abs = Math.abs(p);
    if (abs < 0.001) return sign + scientific(abs, 1) + '%';
    return sign + fixedFloor(abs, abs < 1 ? 3 : abs < 10 ? 2 : 1) + '%';
  }

  // Seconds as the two largest units: "45s", "12m 5s", "3h 12m", "2d 4h", "1y 35d".
  function time(sec) {
    if (typeof sec !== 'number' || Number.isNaN(sec)) return '?';
    if (!Number.isFinite(sec)) return '∞';
    let s = Math.max(0, Math.floor(sec));
    const y = Math.floor(s / 31536000); s -= y * 31536000;
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60); s -= m * 60;
    if (y) return y + 'y ' + d + 'd';
    if (d) return d + 'd ' + h + 'h';
    if (h) return h + 'h ' + m + 'm';
    if (m) return m + 'm ' + s + 's';
    return s + 's';
  }

  function ago(then, now) {
    const sec = ((typeof now === 'number' ? now : Date.now()) - then) / 1000;
    return sec < 2 ? 'just now' : time(sec) + ' ago';
  }

  // Light-years: "4.37 ly", "26,000 ly" (whole light-years inside a galaxy), "160 kly", "2.54 Mly", "93 Gly".
  const UNITS = [['ly', 1], ['kly', 1e3], ['Mly', 1e6], ['Gly', 1e9]];
  function distance(ly) {
    if (typeof ly !== 'number' || !Number.isFinite(ly) || ly < 0) return '?';
    if (ly >= 999.5 && ly < 99999.5) return group(Math.round(ly)) + ' ly';
    let i = 0;
    while (i < UNITS.length - 1 && ly >= UNITS[i + 1][1]) i++;
    const show = (v) => {
      const t = v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0);
      return t.includes('.') ? t.replace(/\.?0+$/, '') : t;
    };
    let t = show(ly / UNITS[i][1]);
    if (parseFloat(t) >= 1000 && i < UNITS.length - 1) t = show(ly / UNITS[++i][1]);
    return t + ' ' + UNITS[i][0];
  }

  EE.format = {
    NOTATIONS,
    setNotation,
    getNotation: () => notation,
    num,
    int,
    short,
    rate,
    percent,
    time,
    ago,
    distance,
  };
})(globalThis.EE);
