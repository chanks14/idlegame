// Exodus Engine: DOM rendering (header resources, tabs, views, log, toasts).
// Views are built once per tab switch; bindings refresh their text 10 times a second
// and only touch the DOM when the text changed.
(function (EE) {
  'use strict';
  const F = EE.format;
  const $ = (id) => document.getElementById(id);
  const S = () => EE.game.state;
  const cur = { rates: null, prod: null, now: 0, plans: {}, colonies: 0, growth: 0, fill: null, model: null };  // once per refresh
  const RES_NAME = {};
  for (const r of EE.data.resources) RES_NAME[r.id] = r.name.toLowerCase();

  function h(tag, props) {
    const el = document.createElement(tag);
    if (props) {
      for (const k of Object.keys(props)) {
        const v = props[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    for (let i = 2; i < arguments.length; i++) {
      const kid = arguments[i];
      if (kid === null || kid === undefined || kid === false) continue;
      if (Array.isArray(kid)) kid.forEach((k) => el.append(k));
      else el.append(kid);
    }
    return el;
  }

  function binder() {
    const fns = [];
    return {
      fns,
      text(el, fn) {
        fns.push(() => {
          const v = String(fn());
          if (el.__v !== v) { el.__v = v; el.textContent = v; }
        });
        return el;
      },
      cls(el, name, fn) {
        fns.push(() => {
          const v = !!fn();
          if (el.classList.contains(name) !== v) el.classList.toggle(name, v);
        });
        return el;
      },
      prop(el, key, fn) {
        fns.push(() => {
          const v = fn();
          if (el[key] !== v) el[key] = v;
        });
        return el;
      },
      attr(el, name, fn) {
        fns.push(() => {
          const v = String(fn());
          if (el.getAttribute(name) !== v) el.setAttribute(name, v);
        });
        return el;
      },
      run(fn) { fns.push(fn); },
    };
  }

  let res = binder();
  let shell = binder();
  let view = binder();
  let resSig = null;
  let tabSig = null;
  let tabShown = null;
  let viewSig = null;
  let viewTab = null;
  let logSeen = -1;
  let doneOpen = false;
  let lockedOpen = false;
  let foundedOpen = false;
  let sustainSeen = null;   // flags.selfSustaining at the last refresh (null before the first)
  let jumpsSeen = null;     // jumps made at the last refresh (null before the first)
  let jumpArmed = 0;        // when J was first pressed (a second press within JUMP_CONFIRM_MS jumps)
  const JUMP_CONFIRM_MS = 3000;

  // ----- header resources -----
  function renderResources() {
    const s = S();
    const vis = EE.data.resources.filter((r) => r.visible(s));
    const sig = vis.map((r) => r.id).join() + (s.flags.ftl1 ? ',colonies' : '') + (s.flags.intergalactic ? ',galaxies' : '');
    if (sig === resSig) return;
    resSig = sig;
    res = binder();
    const items = vis.map((r) => {
      const val = res.text(h('span', { class: 'res-val', id: 'res-' + r.id }), () => F.num(S().resources[r.id]));
      const rate = res.text(h('span', { class: 'res-rate' }), () => F.rate(cur.prod[r.id]));
      return h('div', { class: 'res-item' }, h('dt', { text: r.name }), h('dd', null, val, rate));
    });
    if (s.flags.ftl1) {
      const val = res.text(h('span', { class: 'res-val', id: 'res-colonies' }), () => F.int(cur.colonies));
      const of = res.text(h('span', { class: 'res-rate' }), () => (EE.engine.fleetOpen(S()) ? 'of ' + EE.data.fleet.goal
        : EE.engine.expansionOpen(S()) ? F.rate(cur.growth) : ''));
      items.push(h('div', { class: 'res-item' }, h('dt', { text: 'Colonies' }), h('dd', null, val, of)));
    }
    if (s.flags.intergalactic) {
      const E = EE.engine;
      const val = res.text(h('span', { class: 'res-val', id: 'res-galaxies' }), () => F.int(E.galaxiesHeld(S())));
      const where = res.text(h('span', { class: 'res-rate' }), () => E.structureOf(E.galaxiesHeld(S())).short);
      items.push(h('div', { class: 'res-item' }, h('dt', { text: 'Galaxies' }), h('dd', null, val, where)));
    }
    $('res').replaceChildren(...items);
  }

  // ----- tabs -----
  // sig(s): what the view shows; the view is rebuilt when it changes.
  // alert(s): shows a dot on the tab (something is ready), described by alertText.
  const TABS = [
    { id: 'sol', label: 'Sol', visible: () => true, build: buildSol, sig: solSig },
    {
      id: 'fleet', label: 'Fleet', visible: (s) => EE.engine.fleetOpen(s), build: buildFleet, sig: fleetSig,
      alert: fleetReady, alertText: ', a ship can be built or launched',
    },
    { id: 'expansion', label: 'Expansion', visible: (s) => EE.engine.expansionOpen(s), build: buildExpansion, sig: expansionSig },
    {
      id: 'intergalactic', label: 'Intergalactic', visible: (s) => EE.engine.jumpOpen(s), build: buildIntergalactic, sig: interSig,
      alert: jumpReady, alertText: ', the next jump is ready',
    },
    {
      id: 'research', label: 'Research', visible: (s) => s.unlocks.research, build: buildResearch, sig: researchSig,
      alert: researchReady, alertText: ', a technology is ready',
    },
    {
      id: 'ark', label: 'Ark', visible: (s) => !!s.flags.intergalactic, build: buildArk, sig: arkSig,
      alert: arkReady, alertText: ', an upgrade is affordable',
    },
    { id: 'stats', label: 'Stats', visible: () => true, build: buildStats, sig: statsSig },
    { id: 'options', label: 'Settings', visible: () => true, build: buildSettings },
  ];

  function visibleTabs() {
    const s = S();
    return TABS.filter((t) => t.visible(s));
  }

  function currentTab() {
    return TABS.find((x) => x.id === S().ui.tab);
  }

  function renderTabs() {
    const s = S();
    const vis = visibleTabs();
    if (!vis.some((t) => t.id === s.ui.tab)) {
      // The Expansion tab takes the Fleet tab's place when the hundredth colony is founded.
      s.ui.tab = s.ui.tab === 'fleet' && vis.some((t) => t.id === 'expansion') ? 'expansion' : vis[0].id;
    }
    const sig = vis.map((t) => t.id).join();
    if (sig !== tabSig) {
      tabSig = sig;
      tabShown = null;
      $('tabs').replaceChildren(...vis.map((t, i) => h('button', {
        class: 'tab', type: 'button', role: 'tab', id: 'tab-' + t.id, 'aria-controls': 'view', onclick: () => show(t.id),
      }, t.label,
      t.alert ? h('span', { class: 'dot', hidden: true }, h('span', { class: 'sr', text: t.alertText })) : null,
      h('kbd', { 'aria-hidden': 'true', text: String(i + 1) }))));
    }
    if (tabShown !== s.ui.tab) {
      tabShown = s.ui.tab;
      for (const b of $('tabs').children) b.setAttribute('aria-selected', String(b.id === 'tab-' + s.ui.tab));
    }
    for (const t of vis) {
      if (!t.alert) continue;
      const dot = $('tab-' + t.id).querySelector('.dot');
      const on = t.alert(s);
      if (dot.hidden === on) dot.hidden = !on;
    }
  }

  function show(id) {
    S().ui.tab = id;
    buildView();
  }

  // Builds the current tab's view. Keyboard focus stays on the same control when it still exists.
  function buildViewOnly() {
    renderTabs();
    const t = currentTab();
    const el = $('view');
    const active = document.activeElement;
    const keep = active && active.id && el.contains(active) ? active.id : null;
    view = binder();
    cur.plans = {};
    el.replaceChildren();
    el.setAttribute('aria-labelledby', 'tab-' + t.id);
    viewSig = t.sig ? t.sig(S()) : null;
    viewTab = t.id;
    t.build(el, view);
    if (keep) {
      const again = $(keep);
      if (again) again.focus({ preventScroll: true });
    }
  }

  function buildView() {
    buildViewOnly();
    refresh();
  }

  // ----- shared pieces -----
  // "35%", "1.5%", "7.68%": a percentage without trailing zeros.
  function pct(frac) {
    return F.percent(frac).replace(/(\.\d*?)0+%$/, '$1%').replace(/\.%$/, '%');
  }

  // "50 materials/s and 10 research/s", in header order.
  function outText(makes, times) {
    const k = times || 1;
    const parts = EE.data.resourceIds.filter((r) => r in makes).map((r) => F.num(makes[r] * k) + ' ' + RES_NAME[r] + '/s');
    return parts.length > 2 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts.join(' and ');
  }

  // `live`: a drive's reach with the Drive Efficiency researched so far (for drives still to research).
  function effectText(e, live) {
    const B = EE.engine.building;
    if (e.type === 'unlock') return 'Unlocks ' + B(e.building).plural;
    if (e.type === 'mult' && e.building) return B(e.building).plural + ' output ×' + e.x;
    if (e.type === 'mult' && e.pct) return 'All ' + RES_NAME[e.resource] + ' output +' + pct(e.pct) + ' per level';
    if (e.type === 'mult') return 'All ' + RES_NAME[e.resource] + ' output ×' + e.x;
    if (e.type === 'mine') return 'Mine yields ×' + e.x;
    if (e.type === 'minePct') return 'Each press of Mine adds ' + pct(e.pct) + ' of your materials per second';
    if (e.type === 'autoMine') return 'Mine presses itself ' + e.perSecond + ' times a second';
    if (e.type === 'flag') return e.text || '';
    if (e.type === 'colony') return (e.resource ? 'Colony ' + RES_NAME[e.resource] : 'Colony output') + ' ×' + e.x;
    if (e.type === 'hull') return 'Colony ships cost ×' + e.x;
    if (e.type === 'build') return 'Build time ×' + e.x;
    if (e.type === 'launch') return 'Launch energy ×' + e.x;
    if (e.type === 'queue') return 'The yard takes ' + e.add + ' more ships on order';
    if (e.type === 'autoLaunch') return 'Ready ships launch themselves';
    if (e.type === 'autoBuild') return 'The yard orders ships by itself';
    if (e.type === 'frontier') {
      const E = EE.engine;
      const ly = live ? E.driveReach(e.ly, mods()) : e.ly;
      return 'Reaches ' + E.regionLine(e.ly).name + ': ' + F.distance(ly) + (ly > e.ly ? ' with Drive Efficiency' : '') + ', ' +
        F.short(E.systemsWithin(ly)) + ' star systems';
    }
    if (e.type === 'range') return 'The frontier reaches ' + pct(e.pct) + ' further per level';
    if (e.type === 'stage') {
      const t = EE.engine.tierOf(e.tier);
      return 'Each ' + t.one + ' makes ' + pct(t.stages[e.stage - 1].yield) + ' of a full colony’s output';
    }
    if (e.type === 'growth') return e.pct ? 'Colonies spread ' + pct(e.pct) + ' faster each' : 'Colonies spread ×' + e.x + ' faster';
    if (e.type === 'supply') return 'Older waves send the newer ones 1 colonist a second for every ' + F.short(1 / e.rate) + ' colonies they hold';
    return '';
  }

  // The multipliers in effect (research and infrastructure), from the last refresh.
  function mods() {
    return cur.rates ? cur.rates.mods : EE.engine.mods(S());
  }

  // What the levels of a repeatable technology add up to: "+120% in total".
  function levelsText(t, n) {
    return t.effects.map((e) => '+' + pct(n * e.pct)).join(', ') + ' in total';
  }

  const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
  function branchName(id) {
    const br = EE.data.branches.find((x) => x.id === id);
    return br ? br.name : '';
  }

  function effectsText(t, live) {
    const parts = t.effects.map((e) => effectText(e, live)).filter(Boolean);
    if (parts.length) return parts.join('. ');
    const next = EE.data.research.filter((x) => (x.needs || []).includes(t.id)).map((x) => x.name);
    return next.length ? 'Leads to ' + next.join(' and ') : '';
  }

  // What one press of Buy gets in the current buy mode, worked out once per refresh.
  function planOf(id) {
    if (!cur.plans[id]) cur.plans[id] = EE.engine.plan(S(), id, S().settings.buy);
    return cur.plans[id];
  }

  // "1,520 materials · 76 energy", with each amount the player is short of marked.
  function costView(b, keys, getCost) {
    const parts = [];
    keys.forEach((r, i) => {
      if (i) parts.push(' · ');
      const span = h('span');
      b.text(span, () => F.num(getCost()[r]) + ' ' + RES_NAME[r]);
      b.cls(span, 'short', () => !(S().resources[r] >= getCost()[r] * (1 - 1e-9)));
      parts.push(span);
    });
    return h('span', { class: 'cost' }, parts);
  }

  function etaText(cost) {
    const s = S();
    const t = EE.engine.etaGrowing(s, cost, cur.rates, cur.model);
    if (!(t > 0)) return '';
    if (!Number.isFinite(t)) {
      const r = Object.keys(cost).find((k) => s.resources[k] < cost[k] && !(cur.prod[k] > 0));
      return 'needs ' + RES_NAME[r] + ' income';
    }
    return 'affordable in ' + F.time(Math.ceil(t));
  }

  // The cost line, then when it will be affordable (empty once it is).
  function priceView(b, keys, getCost) {
    return [
      h('p', { class: 'price' }, costView(b, keys, getCost)),
      b.text(h('p', { class: 'eta' }), () => etaText(getCost())),
    ];
  }

  function ftlPanel() {
    return h('section', { class: 'goal', id: 'ftl-done' },
      h('h2', { text: 'FTL I complete' }),
      h('p', { text: 'The Alcubierre prototype holds its bubble, and every star within ' + EE.data.fleet.reach +
        ' light-years is in reach. Build colony ships and launch them from the Fleet tab.' }),
      h('p', { class: 'dim', text: 'Reached after ' + F.time(S().stats.ftl1At) + ' of play.' }));
  }

  function sustainPanel() {
    return h('section', { class: 'goal', id: 'sustained' },
      h('h2', { text: 'Self-Sustaining Expansion' }),
      EE.data.fleet.interlude.map((line) => h('p', { text: line })),
      h('p', { class: 'dim', text: 'Reached after ' + F.time(S().stats.colony100At) + ' of play. From here the colonies settle every ' +
        'world within the frontier by themselves. FTL II, in Research, carries the frontier past ' + EE.data.fleet.reach + ' light-years.' }));
  }

  // ----- Sol -----
  const MODE_LABEL = { 1: '×1', 10: '×10', max: 'Max' };

  function solSig(s) {
    const E = EE.engine;
    return EE.data.sol.buildings.map((d) => (E.isVisible(s, d) ? 1 : 0)).join('') + (E.fleetOpen(s) ? 'F' : '') +
      (s.unlocks.research ? 'R' : '');
  }

  function pressText() {
    const r = cur.rates;
    let t = '+' + F.num(r.press) + ' per press';
    if (r.mods.autoMine) t += ', pressed ' + r.mods.autoMine + ' times a second by Autonomous Mining';
    return t;
  }

  function anyAffordable(list) {
    const s = S();
    const E = EE.engine;
    return list.some((d) => E.isVisible(s, d) && E.canPay(s.resources, E.costOf(d, s.buildings[d.id] || 0, 1)));
  }

  function maxAllButton(b, list) {
    const all = h('button', { class: 'btn ghost', type: 'button', id: 'buy-all' }, 'Max all', h('kbd', { 'aria-hidden': 'true', text: 'B' }));
    all.addEventListener('click', buyAll);
    b.prop(all, 'disabled', () => !anyAffordable(list));
    return all;
  }

  // The ×1 / ×10 / Max switch: one setting for structures, infrastructure and research levels.
  function modeSeg(b) {
    return h('div', { class: 'seg', role: 'group', 'aria-label': 'Amount to buy' }, EE.state.BUY_MODES.map((m) => {
      const btn = h('button', { type: 'button', id: 'mode-' + m, text: MODE_LABEL[m] });
      b.attr(btn, 'aria-pressed', () => S().settings.buy === m);
      btn.addEventListener('click', () => {
        S().settings.buy = m;
        refresh();
      });
      return btn;
    }));
  }

  function buildSol(el, b) {
    const s = S();
    const E = EE.engine;
    if (E.fleetOpen(s)) el.append(ftlPanel());

    const mineBtn = h('button', { class: 'btn', type: 'button', id: 'mine' }, 'Mine', h('kbd', { 'aria-hidden': 'true', text: 'M' }));
    mineBtn.addEventListener('click', () => mine(mineBtn));
    el.append(
      h('h2', { class: 'label', text: 'Materials' }),
      b.text(h('p', { class: 'big', id: 'materials-big' }), () => F.num(S().resources.materials)),
      h('p', { class: 'sub' }, b.text(h('span'), () => F.rate(cur.prod.materials)), ' from industry'),
      h('div', { class: 'actions' }, mineBtn, b.text(h('span', { class: 'dim', id: 'press' }), pressText)),
    );

    const vis = EE.data.sol.buildings.filter((d) => E.isVisible(s, d));
    if (!vis.length) {
      el.append(h('p', { class: 'note', text: 'Metals and minerals from Earth’s crust. Mine enough to afford the first structure.' }));
      return;
    }

    el.append(
      h('div', { class: 'section-head' }, h('h2', { class: 'label', text: 'Structures' }), h('div', { class: 'row' }, modeSeg(b), maxAllButton(b, EE.data.sol.buildings))),
      h('div', { class: 'ledger' }, vis.map((d) => buildingRow(d, b))),
    );
    if (s.unlocks.research && EE.data.sol.buildings.some((d) => !E.isAvailable(s, d))) {
      el.append(h('p', { class: 'dim', text: 'More structures unlock through research.' }));
    }
  }

  function buildingRow(def, b) {
    const id = def.id;
    const E = EE.engine;
    const owned = () => S().buildings[id] || 0;
    const each = () => E.unitOutput(def, cur.rates.mods);
    const btn = h('button', { class: 'btn', type: 'button', id: 'buy-' + id, 'aria-describedby': 'name-' + id });
    b.text(btn, () => (planOf(id).count > 1 ? 'Buy ' + F.int(planOf(id).count) : 'Buy'));
    b.prop(btn, 'disabled', () => !planOf(id).ok);
    btn.addEventListener('click', () => {
      const s = S();
      if (E.buy(s, id, s.settings.buy, Date.now())) refresh();
    });
    return h('div', { class: 'item', id: 'b-' + id },
      b.text(h('span', { class: 'n' }), () => F.int(owned())),
      h('div', { class: 'what' },
        h('h3', { id: 'name-' + id }, def.name, h('span', { class: 'where', text: ' · ' + def.where })),
        h('p', { class: 'about', text: def.about })),
      h('div', { class: 'nums' },
        b.text(h('p', { class: 'out' }), () => outText(each()) + ' each'),
        b.text(h('p', { class: 'total' }), () => (owned() ? outText(each(), owned()) + ' in total' : '')),
        priceView(b, Object.keys(def.cost), () => planOf(id).cost)),
      btn);
  }

  function buyAll() {
    const s = S();
    if (s.ui.tab === 'expansion' && EE.engine.expansionOpen(s)) {
      const list = EE.data.infrastructure;
      const before = list.map((d) => s.buildings[d.id] || 0);
      EE.engine.buyAll(s, Date.now(), list);
      const got = list.map((d, i) => [d, (s.buildings[d.id] || 0) - before[i]]).filter(([, n]) => n > 0);
      toast(got.length ? 'Built ' + and(got.map(([d, n]) => F.int(n) + ' ' + (n === 1 ? d.name : d.plural))) + '.'
        : 'No infrastructure is affordable yet.');
    } else {
      const n = EE.engine.buyAll(s, Date.now());
      toast(n ? 'Built ' + F.int(n) + (n === 1 ? ' structure.' : ' structures.') : 'Nothing is affordable yet.');
    }
    refresh();
  }

  // "a, b and c"
  function and(parts) {
    return parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts.join('');
  }

  const reduceMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

  function mine(anchor) {
    const amount = EE.engine.mine(S());
    if (anchor && anchor.isConnected) pop(anchor, '+' + F.num(amount));
    refresh();
  }

  function pop(anchor, text) {
    if ((reduceMotion && reduceMotion.matches) || anchor.querySelectorAll('.pop').length > 6) return;
    const p = h('span', { class: 'pop', 'aria-hidden': 'true', text });
    p.addEventListener('animationend', () => p.remove());
    anchor.append(p);
  }

  // ----- Fleet (colony ships, until the 100th colony) -----
  function fleetSig(s) {
    const m = EE.engine.mods(s);
    return String(m.autoLaunch) + m.autoBuild;
  }

  // A dot on the tab when the player could build or launch and automation will not do it.
  function fleetReady(s) {
    const E = EE.engine;
    const m = E.mods(s);
    return (E.canLaunch(s, m) && !(m.autoLaunch && s.fleet.autoLaunch)) || (E.canOrder(s, m) && !(m.autoBuild && s.fleet.autoBuild));
  }

  function kindOf(site) {
    const one = EE.engine.tierOf(site.type).one;
    return one.charAt(0).toUpperCase() + one.slice(1);
  }

  function yardStatus() {
    const s = S();
    const f = s.fleet;
    if (f.queue) {
      const left = Math.max(0, EE.engine.buildTime(s, cur.rates.mods) - f.progress);
      return 'Building: ' + F.time(Math.ceil(left)) + ' left' + (f.queue > 1 ? ', then ' + (f.queue - 1) + ' more' : '');
    }
    return EE.engine.orderBlock(s, cur.rates.mods) === 'enough' ? 'Every remaining colony has its ship' : 'The yard is idle';
  }

  function dockStatus() {
    const s = S();
    const n = s.fleet.ready;
    const auto = cur.rates.mods.autoLaunch && s.fleet.autoLaunch;
    if (!n) return auto ? 'Ships launch as soon as they are built and fuelled' : 'No ship ready yet';
    return (n === 1 ? '1 ship ready' : n + ' ships ready') + (auto ? ', launching once fuelled' : '');
  }

  function siteRow(site) {
    return h('tr', null, h('th', { scope: 'row', text: site.name }), h('td', { class: 'kind', text: kindOf(site) }),
      h('td', { text: F.distance(site.ly) }));
  }

  // A switch for the boolean `key` of the object get() returns (the fleet's or the Ark's automation).
  function checkbox(id, label, get, key) {
    const box = h('input', { type: 'checkbox', id, checked: get()[key] });
    box.addEventListener('change', () => {
      get()[key] = box.checked;
      refresh();
    });
    return h('label', { class: 'check', for: id }, box, label);
  }

  function buildFleet(el, b) {
    const s = S();
    const E = EE.engine;
    const FL = EE.data.fleet;
    const m = () => cur.rates.mods;
    const next = () => E.nextSite(S()) || EE.data.stars[FL.goal - 1];

    el.append(
      h('h2', { class: 'label', text: 'Colonies' }),
      b.text(h('p', { class: 'big', id: 'colonies-big' }), () => F.int(S().fleet.founded)),
      b.text(h('p', { class: 'sub' }), () => {
        const n = S().fleet.founded;
        const each = E.colonyOutput(m());
        return 'of ' + FL.goal + '. ' + (n ? 'Together they make ' + outText(each, E.colonyEquivalents(S()))
          : 'Each one makes ' + outText(each, E.yieldOf(E.tierOf(next().type)))) + '.';
      }),
    );

    const build = h('button', { class: 'btn', type: 'button', id: 'build-ship', 'aria-describedby': 'name-ship' },
      'Build', h('kbd', { 'aria-hidden': 'true', text: 'C' }));
    b.prop(build, 'disabled', () => !E.canOrder(S(), m()));
    build.addEventListener('click', orderShip);
    const go = h('button', { class: 'btn', type: 'button', id: 'launch', 'aria-describedby': 'name-next' },
      'Launch', h('kbd', { 'aria-hidden': 'true', text: 'L' }));
    b.prop(go, 'disabled', () => !E.canLaunch(S(), m()));
    go.addEventListener('click', launch);

    const hullPrice = priceView(b, Object.keys(FL.hull), () => E.hullCost(S(), m()));
    for (const p of hullPrice) b.prop(p, 'hidden', () => E.orderBlock(S(), m()) === 'enough');
    const yard = h('div', { class: 'item', id: 'yard' },
      b.text(h('span', { class: 'n', title: 'Ships on order' }), () => F.int(S().fleet.queue)),
      h('div', { class: 'what' },
        h('h3', { id: 'name-ship' }, 'Colony ship', h('span', { class: 'where', text: ' · Earth orbit' })),
        b.text(h('p', { class: 'about' }), () => 'A warp hull with a seed factory and a crew in cold sleep. Each takes ' +
          F.time(Math.ceil(E.buildTime(S(), m()))) + ' in the yard.')),
      h('div', { class: 'nums' },
        b.text(h('p', { class: 'out', id: 'yard-status' }), yardStatus),
        b.text(h('p', { class: 'total' }), () => (m().queue > 1 ? S().fleet.queue + ' of ' + m().queue + ' on order' : '')),
        hullPrice),
      build);

    const dock = h('div', { class: 'item', id: 'dock' },
      b.text(h('span', { class: 'n', title: 'Ships ready' }), () => F.int(S().fleet.ready)),
      h('div', { class: 'what' },
        h('h3', { id: 'name-next' }, b.text(h('span', { id: 'next-name' }), () => next().name),
          b.text(h('span', { class: 'where' }), () => ' · ' + F.distance(next().ly))),
        b.text(h('p', { class: 'about' }), () => 'Next destination: ' + kindOf(next()).toLowerCase() + ', ' + next().star)),
      h('div', { class: 'nums' },
        b.text(h('p', { class: 'out', id: 'dock-status' }), dockStatus),
        priceView(b, ['energy'], () => E.launchCost(S(), m()))),
      go);

    el.append(
      h('h2', { class: 'label section-head', text: 'Shipyard' }),
      h('div', { class: 'ledger' }, yard, dock),
    );

    const mods = E.mods(s);
    const checks = [];
    if (mods.autoLaunch) checks.push(checkbox('auto-launch', 'Launch ready ships by themselves', () => S().fleet, 'autoLaunch'));
    if (mods.autoBuild) checks.push(checkbox('auto-build', 'Keep the yard’s queue full', () => S().fleet, 'autoBuild'));
    if (checks.length) el.append(h('div', { class: 'row checks' }, checks));

    // The five sites after the next one.
    const rows = [];
    for (let i = 1; i <= 5; i++) {
      const at = () => S().fleet.founded + i;
      const site = () => EE.data.stars[Math.min(at(), FL.goal - 1)];
      const tr = h('tr', null,
        b.text(h('th', { scope: 'row' }), () => site().name),
        b.text(h('td', { class: 'kind' }), () => kindOf(site())),
        b.text(h('td'), () => F.distance(site().ly)));
      b.prop(tr, 'hidden', () => at() >= FL.goal);
      rows.push(tr);
    }
    el.append(
      h('h2', { class: 'label section-head', text: 'After that' }),
      h('div', { class: 'scroll' }, h('table', { class: 'stats sites', id: 'upcoming' }, h('tbody', null, rows))),
    );

    // Colonies founded so far, oldest first; new ones are appended as they are founded.
    const list = h('tbody');
    b.run(() => {
      const n = S().fleet.founded;
      while (list.children.length > n) list.lastChild.remove();
      while (list.children.length < n) list.append(siteRow(EE.data.stars[list.children.length]));
    });
    const kinds = h('p', { class: 'dim' });
    b.text(kinds, () => {
      const count = {};
      for (let i = 0; i < S().fleet.founded; i++) count[EE.data.stars[i].type] = (count[EE.data.stars[i].type] || 0) + 1;
      return EE.data.tiers.filter((t) => count[t.id]).map((t) => count[t.id] + ' ' + (count[t.id] === 1 ? t.one : t.name.toLowerCase())).join(' · ');
    });
    const det = h('details', { class: 'done', id: 'founded', open: foundedOpen },
      b.text(h('summary'), () => 'Colonies founded (' + S().fleet.founded + ')'), kinds,
      h('div', { class: 'scroll' }, h('table', { class: 'stats sites' }, list)));
    det.addEventListener('toggle', () => { foundedOpen = det.open; });
    b.prop(det, 'hidden', () => !S().fleet.founded);
    el.append(det);
  }

  // Orders a ship (button or C key). From the keyboard, says why when it cannot.
  function orderShip() {
    const s = S();
    const E = EE.engine;
    if (!E.fleetOpen(s)) return;
    if (!E.orderShip(s)) {
      const why = E.orderBlock(s);
      toast(why === 'enough' ? 'Every remaining colony already has a ship.' : why === 'full' ? 'The yard’s queue is full.' : 'Not enough to pay for a hull yet.');
      return;
    }
    refresh();
  }

  // Launches a ready ship (button or L key).
  function launch() {
    const s = S();
    const E = EE.engine;
    if (!E.fleetOpen(s)) return;
    const site = E.launch(s, Date.now());
    if (!site) {
      toast(s.fleet.ready ? 'Not enough energy to launch yet.' : 'No ship is ready to launch.');
      return;
    }
    if (s.fleet.founded === 1) toast('First colony: ' + site.name + '.');
    refresh();
  }


  // ----- Expansion (from the hundredth colony) -----
  // A share of the galaxy, readable when it is tiny.
  function share(frac) {
    return frac > 0 && frac < 1e-5 ? 'under 0.001%' : pct(frac);
  }

  function reachOf(t) {
    let ly = 0;
    for (const e of t.effects) if (e.type === 'frontier') ly = Math.max(ly, e.ly);
    return ly;
  }

  // The next FTL drive: the first one not researched yet.
  function nextDrive(s) {
    return EE.data.research.find((t) => !s.techs[t.id] && reachOf(t) > 0) || null;
  }

  function expansionSig(s) {
    const d = nextDrive(s);
    return EE.engine.frontier(s) + (d ? d.id : '') + EE.data.infrastructure.map((x) => (EE.engine.isAvailable(s, x) ? 1 : 0)).join('') +
      ',' + s.expansion.waves.length;
  }

  // "12.5% of the Milky Way settled", or with more galaxies "3.2% of 14 galaxies settled".
  function settledText() {
    const s = S();
    const E = EE.engine;
    const n = E.galaxiesHeld(s);
    return share(cur.colonies / E.galaxyRoom(s)) + ' of ' + (n > 1 ? F.int(n) + ' galaxies' : 'the Milky Way') + ' settled';
  }

  // Where each wave went, and how many galaxies were held once it arrived.
  function waveTo(s, i) {
    let held = 0;
    for (let k = 0; k <= i; k++) held += s.expansion.waves[k].galaxies;
    return EE.engine.waveDestination(i, s.expansion.waves[i].galaxies, held).to;
  }

  // A wave's growth a second, or nothing once it is all but full.
  function growthText(rate) {
    return rate >= 0.01 ? F.rate(rate) : '';
  }

  // The waves of galaxies: where each went and its galaxies, its colonies and their growth, the share settled.
  function waveTable(el, b) {
    const s = S();
    const E = EE.engine;
    const local = { list: [], g: 0 };
    b.run(() => {
      local.list = E.waveStates(S(), cur.rates.mods);
      local.g = E.growthRate(S(), cur.rates.mods);
    });
    const per = E.roomPerGalaxy();
    const rows = s.expansion.waves.map((w, i) => {
      const at = () => local.list[i] || { n: 0, reach: 0, free: 0, a: 0 };
      return h('tr', { id: 'wave-' + i },
        h('th', { scope: 'row' }, h('span', { text: (i ? 'Wave ' + i : 'Home') + ' · ' + F.int(w.galaxies) + (w.galaxies === 1 ? ' galaxy' : ' galaxies') }),
          h('span', { class: 'note2', text: cap(waveTo(s, i)) })),
        h('td', null, b.text(h('span'), () => F.int(at().n)), b.text(h('span', { class: 'note2' }), () => growthText(E.waveRate(at(), local.g)))),
        b.text(h('td'), () => share(at().n / (w.galaxies * per))));
    });
    el.append(
      h('h2', { class: 'label section-head', text: 'Waves' }),
      h('div', { class: 'scroll' }, h('table', { class: 'stats named regions', id: 'waves' },
        h('thead', null, h('tr', null, ['Wave', 'Colonies', 'Settled'].map((x) => h('th', { scope: 'col', text: x })))),
        h('tbody', null, rows))),
    );
  }

  function cap(text) {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  // "Stage II: Rotating Cylinders · 35% yield" for the stage a kind of world has reached.
  function stageText(t) {
    const E = EE.engine;
    if (t.stages.length < 2) return t.stages[0].name + ' · full yield';
    const n = E.stageOf(t, mods());
    return 'Stage ' + ROMAN[n - 1] + ': ' + t.stages[n - 1].name + ' · ' + pct(E.yieldOf(t, mods())) + ' yield';
  }

  // A piece of infrastructure: what one adds to growth, what they add together, the price and Buy.
  function infraRow(def, b) {
    const id = def.id;
    const E = EE.engine;
    const owned = () => S().buildings[id] || 0;
    const btn = h('button', { class: 'btn', type: 'button', id: 'buy-' + id, 'aria-describedby': 'name-' + id });
    b.text(btn, () => (planOf(id).count > 1 ? 'Buy ' + F.int(planOf(id).count) : 'Buy'));
    b.prop(btn, 'disabled', () => !planOf(id).ok);
    btn.addEventListener('click', () => {
      const s = S();
      if (E.buy(s, id, s.settings.buy, Date.now())) refresh();
    });
    return h('div', { class: 'item', id: 'b-' + id },
      b.text(h('span', { class: 'n' }), () => F.int(owned())),
      h('div', { class: 'what' },
        h('h3', { id: 'name-' + id }, def.name, h('span', { class: 'where', text: ' · ' + def.where })),
        h('p', { class: 'about', text: def.about })),
      h('div', { class: 'nums' },
        h('p', { class: 'out', text: def.effects.map(effectText).join('. ') }),
        b.text(h('p', { class: 'total' }), () => (owned() ? def.effects.map((e) => '+' + pct(owned() * e.pct)).join(', ') + ' growth in total' : '')),
        priceView(b, Object.keys(def.cost), () => planOf(id).cost)),
      btn);
  }

  function buildExpansion(el, b) {
    const s = S();
    const E = EE.engine;
    const R = EE.data.galaxy.regions;
    const ly = E.frontier(s);
    const here = Math.max(0, E.regionIndex(ly));
    const drive = nextDrive(s);
    const local = { counts: null, room: null };
    b.run(() => {
      local.counts = E.colonyCounts(S());
      local.room = E.room(S(), cur.rates.mods);
    });

    if (ly <= EE.data.fleet.reach) el.append(sustainPanel());
    if (!drive && here === R.length - 1 && !s.flags.intergalactic) {
      el.append(h('section', { class: 'goal', id: 'galaxy-reach' },
        h('h2', { text: 'The whole Milky Way is in reach' }),
        h('p', { text: 'Every one of its ' + F.short(EE.data.galaxy.systems) + ' star systems is inside the frontier.' }),
        h('p', { class: 'dim', text: 'Seed arks can now cross to Andromeda: the first intergalactic jump is on the Intergalactic tab. ' +
          'The colonies keep filling the galaxy in the meantime.' })));
    }

    el.append(
      h('h2', { class: 'label', text: 'Colonies' }),
      b.text(h('p', { class: 'big', id: 'colonies-total' }), () => F.int(cur.colonies)),
      h('p', { class: 'sub' }, b.text(h('span'), () => F.rate(cur.growth)),
        b.text(h('span', { class: 'dim', id: 'settled' }), () => ' · ' + settledText())),
    );
    if (s.expansion.waves.length > 1) waveTable(el, b);

    // The frontier and how full it is.
    const filled = () => cur.fill.colonies / cur.fill.reach;
    const full = h('p', { class: 'note', id: 'frontier-full' });
    if (drive) {
      b.text(full, () => 'The frontier is full. ' + drive.name.split(':')[0] + ', in Research, carries it to ' +
        E.regionLine(reachOf(drive)).name + '.');
    }
    b.prop(full, 'hidden', () => !drive || cur.fill.seconds > 0);
    const range = mods().range;
    const rows = [
      ['Frontier', () => F.distance(ly) + ' from Sol'],
      range > 0 && ['Drive Efficiency', () => '+' + pct(mods().range) + ' range'],
      ['Star systems in reach', () => F.int(E.systemsWithin(ly))],
      ['Room for colonies', () => F.int(cur.fill.reach)],
      ['Filled', () => pct(filled())],
      ['Growth', () => (cur.colonies > 0 ? pct((cur.growth / cur.colonies) * 60) : '0%') + ' a minute'],
      ['Top growth', () => pct(E.growthRate(S(), mods()) * 60) + ' a minute' +
        (mods().growth > 1 + 1e-9 ? ' (×' + mods().growth.toFixed(2) + ')' : '')],
      ['Nearly full in', () => (cur.fill.seconds > 0 ? F.time(Math.ceil(cur.fill.seconds)) : 'Full')],
      drive && ['Next drive', () => drive.name.split(':')[0] + ', to ' + F.distance(E.driveReach(reachOf(drive), mods()))],
    ].filter(Boolean);
    el.append(
      h('h2', { class: 'label section-head', text: 'Frontier' }),
      full,
      h('div', { class: 'scroll' }, h('table', { class: 'stats', id: 'frontier' }, h('tbody', null, rows.map(([label, fn]) =>
        h('tr', null, h('th', { scope: 'row', text: label }), b.text(h('td'), fn)))))),
    );

    // Infrastructure: bought with materials, each piece makes the colonies spread faster.
    const infra = EE.data.infrastructure.filter((d) => E.isAvailable(s, d));
    if (infra.length) {
      el.append(
        h('div', { class: 'section-head' }, h('h2', { class: 'label', text: 'Infrastructure' }),
          h('div', { class: 'row' }, modeSeg(b), maxAllButton(b, EE.data.infrastructure))),
        h('div', { class: 'ledger' }, infra.map((d) => infraRow(d, b))),
      );
    }
    if (infra.length < EE.data.infrastructure.length) {
      el.append(h('p', { class: 'dim', text: infra.length ? 'More infrastructure unlocks through Industry research.'
        : 'Industry research unlocks infrastructure that makes the colonies spread faster.' }));
    }

    // Colonies by kind of world, with the terraforming stage each kind has reached.
    const worlds = EE.data.tiers.map((t) => h('tr', { id: 'world-' + t.id },
      h('th', { scope: 'row' }, h('span', { text: t.name }), b.text(h('span', { class: 'note2' }), () => stageText(t))),
      b.text(h('td'), () => F.int(local.counts[t.id])),
      b.text(h('td', { class: 'dim' }), () => 'of ' + F.int(local.room[t.id]))));
    el.append(
      h('h2', { class: 'label section-head', text: 'Worlds' }),
      h('div', { class: 'scroll' }, h('table', { class: 'stats named', id: 'worlds' }, h('tbody', null, worlds))),
    );

    // The regions on the way across the galaxy.
    const ladder = R.map((x, i) => {
      const by = i > here ? EE.data.research.find((t) => reachOf(t) >= x.ly) : null;
      const tag = i === here ? 'frontier' : by ? by.name.split(':')[0] : '';
      return h('tr', { class: i < here ? 'reached' : i === here ? 'here' : 'ahead' },
        h('th', { scope: 'row' }, h('span', { text: x.name }), tag ? h('span', { class: 'tag', text: ' · ' + tag }) : null,
          h('span', { class: 'note2', text: x.about })),
        h('td', { text: F.distance(x.ly) }),
        h('td', { text: F.short(x.systems) }));
    });
    el.append(
      h('h2', { class: 'label section-head', text: 'Regions' }),
      h('div', { class: 'scroll' }, h('table', { class: 'stats named regions', id: 'regions' },
        h('thead', null, h('tr', null, h('th', { scope: 'col', text: 'Region' }), h('th', { scope: 'col', text: 'From Sol' }),
          h('th', { scope: 'col', text: 'Star systems' }))),
        h('tbody', null, ladder))),
    );
  }

  // ----- Intergalactic (from FTL IX: the jumps) -----
  function interSig(s) {
    const E = EE.engine;
    const m = E.mods(s);
    return E.jumps(s) + E.jumpBlock(s) + (m.autoJump && s.ark.autoJump ? 'A' : '') + (m.supply > 0 ? 'S' : '');
  }

  // A dot on the tab when the next jump can be made and Standing Ark Orders will not make it.
  function jumpReady(s) {
    const E = EE.engine;
    const m = E.mods(s);
    return E.canJump(s, m) && !(m.autoJump && s.ark.autoJump);
  }

  // The next wave: its number, galaxies, where it goes and the Ark Cores it brings.
  function nextWave(s, m) {
    const E = EE.engine;
    const index = s.expansion.waves.length;
    const size = E.nextWaveSize(s, m);
    const dest = E.waveDestination(index, size, E.galaxiesHeld(s) + size);
    return { index, size, dest, cores: E.coresFor(size), from: s.expansion.waves[index - 1] };
  }

  function waveAbout(w, m) {
    if (w.dest.named) return w.dest.named.about;
    return 'Each of the ' + F.int(w.from.galaxies) + ' galaxies of Wave ' + (w.index - 1) + ' sends ' + m.branching + ' arks ' + w.dest.to + '.';
  }

  // "Galaxies of the newest wave: 34% settled".
  function newestText() {
    const s = S();
    const E = EE.engine;
    const i = s.expansion.waves.length - 1;
    const w = s.expansion.waves[i];
    let n = 0;
    for (const t of EE.data.tiers) n += w.colonies[t.id] || 0;
    return (i ? 'Wave ' + i : 'The Milky Way') + ', ' + share(n / (w.galaxies * E.roomPerGalaxy())) + ' settled';
  }

  function supplyText(m) {
    const E = EE.engine;
    if (!(m.supply > 0)) return S().flags.intergalactic ? 'Needs Intergalactic Logistics' : 'After the first jump';
    const list = E.waveStates(S(), m);
    return F.num(list[list.length - 1].a) + ' colonists a second';
  }

  function buildIntergalactic(el, b) {
    const s = S();
    const E = EE.engine;
    const IG = EE.data.intergalactic;
    const m = () => cur.rates.mods;
    const held = () => E.galaxiesHeld(S());
    const full = E.jumpBlock(s) === 'universe';

    if (!s.flags.intergalactic) {
      el.append(h('section', { class: 'goal', id: 'jump-intro' },
        h('h2', { text: 'Seed arks' }),
        h('p', { text: 'With the whole Milky Way in reach, seed arks can cross the ' + F.distance(IG.named[0].ly) + ' to Andromeda. A jump is ' +
          'paid for in research and resets nothing: it adds a wave of galaxies that the colonies fill by themselves.' }),
        h('p', { class: 'dim', text: 'After Andromeda, every galaxy of the newest wave sends ' + IG.branching + ' arks onward. Each jump ' +
          'brings Ark Cores, spent on the Ark tab, and costs more research for every galaxy held.' })));
    }
    el.append(
      h('h2', { class: 'label', text: 'Galaxies' }),
      b.text(h('p', { class: 'big', id: 'galaxies-big' }), () => F.int(held())),
      h('p', { class: 'sub' }, b.text(h('span', { id: 'structure' }), () => cap(E.structureOf(held()).name)),
        b.text(h('span', { class: 'dim' }), () => ' · ' + share(held() / IG.universe) + ' of the observable universe')),
    );

    if (full) {
      el.append(h('section', { class: 'goal', id: 'universe-held' },
        h('h2', { text: 'The observable universe is held' }),
        h('p', { text: 'All ' + F.short(IG.universe) + ' of its galaxies hold colonies, and the colonies keep filling them.' }),
        h('p', { class: 'dim', text: 'The Big Crunch comes in a later build.' })));
    } else {
      const go = h('button', { class: 'btn', type: 'button', id: 'jump', 'aria-describedby': 'name-wave' }, 'Jump', h('kbd', { 'aria-hidden': 'true', text: 'J' }));
      b.prop(go, 'disabled', () => !E.canJump(S(), m()));
      go.addEventListener('click', () => jump(false));
      const nw = () => nextWave(S(), m());
      el.append(
        h('h2', { class: 'label section-head', text: 'Next jump' }),
        h('div', { class: 'ledger' }, h('div', { class: 'item', id: 'next-wave' },
          b.text(h('span', { class: 'n', title: 'Wave' }), () => F.int(nw().index)),
          h('div', { class: 'what' },
            h('h3', { id: 'name-wave' }, b.text(h('span'), () => 'Seed Ark Wave ' + nw().index),
              b.text(h('span', { class: 'where' }), () => (nw().dest.named ? ' · ' + F.distance(nw().dest.named.ly) : ''))),
            b.text(h('p', { class: 'about' }), () => waveAbout(nw(), m()))),
          h('div', { class: 'nums' },
            b.text(h('p', { class: 'out', id: 'wave-size' }), () => F.int(nw().size) + (nw().size === 1 ? ' galaxy, ' : ' galaxies, ') +
              F.short(m().seeds) + ' colonies founded in each'),
            b.text(h('p', { class: 'total' }), () => '+' + nw().cores + (nw().cores === 1 ? ' Ark Core' : ' Ark Cores')),
            priceView(b, Object.keys(IG.cost), () => E.jumpCost(S(), m()))),
          go)),
      );
      const auto = h('p', { class: 'dim', id: 'auto-jump-note', text: 'Standing Ark Orders launch each wave as soon as its research is paid for (switch on the Ark tab).' });
      b.prop(auto, 'hidden', () => !(m().autoJump && S().ark.autoJump));
      el.append(auto);
    }

    const rows = [
      ['Jumps made', () => F.int(E.jumps(S()))],
      ['Newest wave', newestText],
      ['Branching factor', () => m().branching + ' arks per galaxy'],
      ['Seed colonies', () => F.short(m().seeds) + ' per galaxy'],
      ['Supply to the newest wave', () => supplyText(m())],
      ['Price per galaxy held', () => F.num(E.jumpCost(S(), m()).research / held()) + ' research'],
      ['Price growth', () => '×' + IG.costGrowth + ' per jump'],
      ['Ark Cores to spend', () => F.int(S().ark.cores)],
    ];
    el.append(
      h('h2', { class: 'label section-head', text: 'Seed arks' }),
      h('div', { class: 'scroll' }, h('table', { class: 'stats wrap', id: 'jump-stats' }, h('tbody', null, rows.map(([label, fn]) =>
        h('tr', null, h('th', { scope: 'row', text: label }), b.text(h('td'), fn)))))),
    );

    // The structures on the way out, by galaxies held.
    const here = E.structureOf(held());
    const ladder = IG.structures.map((x) => h('tr', { class: x.at < here.at ? 'reached' : x === here ? 'here' : 'ahead' },
      h('th', { scope: 'row' }, h('span', { text: cap(x.name) }), x.at <= here.at ? h('span', { class: 'tag', text: ' · reached' }) : null,
        h('span', { class: 'note2', text: x.about })),
      h('td', { text: F.short(x.at) })));
    el.append(
      h('h2', { class: 'label section-head', text: 'Structures' }),
      h('div', { class: 'scroll' }, h('table', { class: 'stats named regions', id: 'structures' },
        h('thead', null, h('tr', null, h('th', { scope: 'col', text: 'Structure' }), h('th', { scope: 'col', text: 'Galaxies' }))),
        h('tbody', null, ladder))),
    );
  }

  // Makes the next jump (button, or J pressed twice within JUMP_CONFIRM_MS). Says why when it cannot.
  function jump(fromKey) {
    const s = S();
    const E = EE.engine;
    if (!E.jumpOpen(s)) return;
    if (E.jumpBlock(s) === 'universe') {
      toast('Every galaxy in the observable universe is already held.');
      return;
    }
    if (!E.canJump(s)) {
      jumpArmed = 0;
      const wait = etaText(E.jumpCost(s));
      toast('Not enough research for the next jump yet' + (wait ? ': ' + wait : '') + '.');
      return;
    }
    const now = Date.now();
    if (fromKey && now - jumpArmed > JUMP_CONFIRM_MS) {
      jumpArmed = now;
      toast('Press J again to launch Seed Ark Wave ' + s.expansion.waves.length + '.');
      return;
    }
    jumpArmed = 0;
    if (E.jump(s, now)) refresh();
  }

  // ----- Ark (from the first jump) -----
  function arkSig(s) {
    const E = EE.engine;
    const m = E.mods(s);
    return EE.data.ark.map((d) => E.arkBlock(s, d) || '-').join() + (m.autoBuy ? 'B' : '') + (m.autoJump ? 'J' : '');
  }

  function arkReady(s) {
    return EE.data.ark.some((d) => EE.engine.canBuyArk(s, d.id));
  }

  function arkEffect(e) {
    if (e.type === 'branching') return 'Each galaxy of the newest wave sends ' + e.add + ' more ark' + (e.add === 1 ? '' : 's');
    if (e.type === 'seeds') return 'Seed arks found ×' + e.x + ' colonies';
    if (e.type === 'supply') return 'Supply ×' + e.x;
    if (e.type === 'output') return 'Everything produced ×' + e.x;
    if (e.type === 'growth') return 'Colonies spread ' + pct(e.pct) + ' faster';
    if (e.type === 'jumpCost') return 'Jumps cost ×' + e.x + ' research';
    if (e.type === 'offline') return 'Time away counts for ' + e.hours + ' more hours';
    if (e.type === 'autoBuy') return 'Infrastructure builds itself, as Max all does';
    if (e.type === 'autoJump') return 'Each wave launches as soon as its research is paid for';
    return '';
  }

  // What `n` levels of an effect add up to: "×1,000", "+50%", "+2 arks".
  function arkTotal(e, n) {
    if (e.type === 'branching') return '+' + e.add * n + (e.add * n === 1 ? ' ark' : ' arks');
    if (e.type === 'growth') return '+' + pct(e.pct * n) + ' growth';
    if (e.type === 'offline') return '+' + e.hours * n + ' hours';
    if (e.x) return '×' + F.short(Math.pow(e.x, n));
    return '';
  }

  function arkRow(def, b) {
    const E = EE.engine;
    const id = def.id;
    const level = () => E.arkLevel(S(), id);
    const block = () => E.arkBlock(S(), def);
    const cost = () => E.arkCost(S(), def);
    const btn = h('button', { class: 'btn', type: 'button', id: 'ark-' + id, 'aria-describedby': 'aname-' + id });
    b.text(btn, () => (block() === 'max' ? (def.max === 1 ? 'Owned' : 'Maxed') : 'Buy'));
    b.prop(btn, 'disabled', () => !E.canBuyArk(S(), id));
    btn.addEventListener('click', () => {
      if (E.buyArk(S(), id, Date.now())) refresh();
    });
    const price = h('p', { class: 'price' });
    b.text(price, () => (block() === 'max' ? '' : block() === 'needs' ? 'Needs ' + E.tech(def.needs).name
      : F.int(cost()) + (cost() === 1 ? ' Ark Core' : ' Ark Cores')));
    b.cls(price, 'short', () => !block() && S().ark.cores < cost());
    return h('div', { class: 'item', id: 'a-' + id },
      b.text(h('span', { class: 'n', title: 'Level' }), () => F.int(level())),
      h('div', { class: 'what' }, h('h3', { id: 'aname-' + id, text: def.name }), h('p', { class: 'about', text: def.about })),
      h('div', { class: 'nums' },
        h('p', { class: 'out', text: def.effects.map(arkEffect).join('. ') + (def.max > 1 ? ', up to ' + def.max + ' levels' : '') }),
        b.text(h('p', { class: 'total' }), () => (level() && def.max !== 1 ? def.effects.map((e) => arkTotal(e, level())).join(', ') + ' in total' : '')),
        price),
      btn);
  }

  function buildArk(el, b) {
    const E = EE.engine;
    const m = E.mods(S());
    el.append(
      h('h2', { class: 'label', text: 'Ark Cores' }),
      b.text(h('p', { class: 'big', id: 'cores-big' }), () => F.int(S().ark.cores)),
      h('p', { class: 'sub' }, b.text(h('span'), () => F.int(S().ark.earned)),
        h('span', { class: 'dim', text: ' earned from the jumps so far. The upgrades last through every jump.' })),
    );
    const checks = [];
    if (m.autoBuy) checks.push(checkbox('auto-infra', 'Build infrastructure by itself', () => S().ark, 'autoBuy'));
    if (m.autoJump) checks.push(checkbox('auto-jump', 'Launch each wave once it is paid for', () => S().ark, 'autoJump'));
    if (checks.length) el.append(h('div', { class: 'row checks' }, checks));
    el.append(
      h('h2', { class: 'label section-head', text: 'Ark tree' }),
      h('div', { class: 'ledger' }, EE.data.ark.map((d) => arkRow(d, b))),
    );
  }

  // ----- Research -----
  const FLAG_WAIT = { selfSustaining: 'the hundredth colony', intergalactic: 'the first intergalactic jump' };

  function researchSig(s) {
    const E = EE.engine;
    return EE.data.research.map((t) => (s.techs[t.id] ? 2 : E.techAvailable(s, t) ? 1 : 0)).join('');
  }

  // A dot on the tab when a technology can be researched. Repeatable levels do not count: once they
  // open, one is nearly always affordable.
  function researchReady(s) {
    return EE.data.research.some((t) => !t.repeat && EE.engine.canResearch(s, t.id));
  }

  // What one press of Research gets for a repeatable technology in the current buy mode.
  function levelPlanOf(t) {
    const key = 'level:' + t.id;
    if (!cur.plans[key]) cur.plans[key] = EE.engine.levelPlan(S(), t, S().settings.buy);
    return cur.plans[key];
  }

  // The technologies of each branch that are in `list`, in branch order.
  function byBranch(list) {
    return EE.data.branches.map((br) => ({ br, list: list.filter((t) => t.branch === br.id) })).filter((g) => g.list.length);
  }

  function costSize(cost) {
    let n = 0;
    for (const r of Object.keys(cost)) n += cost[r];
    return n;
  }

  // "Needs FTL III and Automated Seed Foundries": what a locked technology still waits for.
  function needsText(t) {
    const s = S();
    const missing = (t.needs || []).filter((n) => !s.techs[n]).map((n) => EE.engine.tech(n).name);
    if (t.needsFlag && !s.flags[t.needsFlag]) missing.push(FLAG_WAIT[t.needsFlag] || 'a later milestone');
    return 'Needs ' + and(missing);
  }

  function buildResearch(el, b) {
    const s = S();
    const E = EE.engine;
    el.append(
      h('h2', { class: 'label', text: 'Research' }),
      b.text(h('p', { class: 'big', id: 'research-big' }), () => F.num(S().resources.research)),
      h('p', { class: 'sub' }, b.text(h('span'), () => F.rate(cur.prod.research)),
        b.text(h('span', { class: 'dim' }), () => (S().fleet.founded ? ' from institutes, laboratories and colonies' : ' from institutes and laboratories'))),
    );

    const ready = (t) => (t.needs || []).every((n) => s.techs[n]) && (!t.needsFlag || !!s.flags[t.needsFlag]);
    const once = EE.data.research.filter((t) => !t.repeat);
    const open = once.filter((t) => E.techAvailable(s, t)).sort((x, y) => costSize(x.cost) - costSize(y.cost));
    const done = once.filter((t) => s.techs[t.id]);
    // Technologies whose research is done but that wait for a milestone (data/research.js needsFlag).
    const waiting = once.filter((t) => !s.techs[t.id] && !ready(t) && (t.needs || []).every((n) => s.techs[n]));
    const repeat = EE.data.research.filter((t) => t.repeat && ready(t));
    const locked = EE.data.research.filter((t) => !s.techs[t.id] && !ready(t) && !waiting.includes(t));

    if (open.length) {
      el.append(h('h2', { class: 'label section-head', text: 'Available' }), h('div', { class: 'ledger' }, open.map((t) => techRow(t, b))));
    } else if (!locked.length && !waiting.length && !repeat.some((t) => E.techAvailable(s, t))) {
      el.append(h('p', { class: 'note', text: 'Everything known has been researched.' }));
    }
    for (const t of waiting) {
      el.append(h('p', { class: 'note', text: t.name + ' opens with ' + (FLAG_WAIT[t.needsFlag] || 'a later milestone') + '.' }));
    }
    if (E.jumpOpen(s) && E.jumpBlock(s) !== 'universe') {
      el.append(b.text(h('p', { class: 'note', id: 'next-jump-note' }), () => 'Next: Seed Ark Wave ' +
        S().expansion.waves.length + ', on the Intergalactic tab.'));
    }
    if (repeat.length) {
      el.append(
        h('div', { class: 'section-head' }, h('h2', { class: 'label', text: 'Repeatable' }), modeSeg(b)),
        h('div', { class: 'ledger' }, repeat.map((t) => repeatRow(t, b))),
      );
    }
    if (locked.length) {
      const det = h('details', { class: 'done', id: 'locked', open: lockedOpen },
        h('summary', { text: 'Locked (' + locked.length + ')' }),
        byBranch(locked).flatMap((g) => [h('h3', { text: g.br.name }),
          h('ul', null, g.list.map((t) => h('li', null, h('span', { text: t.name }), h('span', { class: 'dim', text: needsText(t) }))))]));
      det.addEventListener('toggle', () => { lockedOpen = det.open; });
      el.append(det);
    }
    if (done.length) {
      const det = h('details', { class: 'done', id: 'done', open: doneOpen },
        h('summary', { text: 'Researched (' + done.length + ')' }),
        byBranch(done).flatMap((g) => [h('h3', { text: g.br.name }),
          h('ul', null, g.list.map((t) => h('li', null, h('span', { text: t.name }), h('span', { class: 'dim', text: effectsText(t) }))))]));
      det.addEventListener('toggle', () => { doneOpen = det.open; });
      el.append(det);
    }
  }

  function techRow(t, b) {
    const E = EE.engine;
    const btn = h('button', { class: 'btn', type: 'button', id: 'research-' + t.id, 'aria-describedby': 'tname-' + t.id, text: 'Research' });
    b.prop(btn, 'disabled', () => !E.canResearch(S(), t.id));
    btn.addEventListener('click', () => {
      if (!E.research(S(), t.id, Date.now())) return;
      const reach = t.effects.find((e) => e.type === 'frontier');
      if (t.id === 'ftl1') toast('FTL I is complete.');
      else if (reach) toast('The frontier reaches ' + E.regionLine(E.frontier(S())).name + '.');
      refresh();
    });
    return h('div', { class: 'item tech', id: 't-' + t.id },
      h('div', { class: 'what' },
        h('h3', { id: 'tname-' + t.id }, t.name, h('span', { class: 'where', text: ' · ' + branchName(t.branch) })),
        h('p', { class: 'about', text: t.about })),
      h('div', { class: 'nums' },
        b.text(h('p', { class: 'out' }), () => effectsText(t, true)),
        priceView(b, Object.keys(t.cost), () => t.cost)),
      btn);
  }

  // A repeatable technology: levels so far, what each adds and they add together, the price of the
  // levels one press buys, and Research.
  function repeatRow(t, b) {
    const E = EE.engine;
    const id = t.id;
    const level = () => E.levelOf(S(), id);
    const maxed = () => !!t.repeat.max && level() >= t.repeat.max;
    const btn = h('button', { class: 'btn', type: 'button', id: 'research-' + id, 'aria-describedby': 'tname-' + id });
    b.text(btn, () => (maxed() ? 'Maxed' : levelPlanOf(t).count > 1 ? 'Research ' + F.int(levelPlanOf(t).count) : 'Research'));
    b.prop(btn, 'disabled', () => maxed() || !levelPlanOf(t).ok);
    btn.addEventListener('click', () => {
      const s = S();
      if (E.research(s, id, Date.now(), s.settings.buy)) refresh();
    });
    const price = priceView(b, Object.keys(t.cost), () => levelPlanOf(t).cost);
    for (const p of price) b.prop(p, 'hidden', maxed);
    return h('div', { class: 'item', id: 't-' + id },
      b.text(h('span', { class: 'n', title: 'Levels' }), () => F.int(level())),
      h('div', { class: 'what' },
        h('h3', { id: 'tname-' + id }, t.name, h('span', { class: 'where', text: ' · ' + branchName(t.branch) })),
        h('p', { class: 'about', text: t.about })),
      h('div', { class: 'nums' },
        h('p', { class: 'out', text: effectsText(t) + (t.repeat.max ? ', up to ' + t.repeat.max + ' levels' : '') }),
        b.text(h('p', { class: 'total' }), () => (level() ? levelsText(t, level()) : '')),
        price),
      btn);
  }

  // ----- Stats -----
  function statsSig(s) {
    return String(!!s.unlocks.energy) + !!s.unlocks.research + !!s.flags.ftl1 + !!s.flags.selfSustaining + !!s.flags.intergalactic;
  }

  function buildStats(el, b) {
    const s = S();
    const once = EE.data.research.filter((t) => !t.repeat);
    const techs = () => once.filter((t) => S().techs[t.id]).length;
    const levels = () => EE.data.research.reduce((n, t) => n + EE.engine.levelOf(S(), t.id), 0);
    const rows = [
      ['Time played', () => F.time(S().time.cycle)],
      ['Time simulated while away', () => F.time(S().stats.offlineSeconds)],
      ['Time to FTL I', () => (S().stats.ftl1At ? F.time(S().stats.ftl1At) : 'Not yet')],
      s.flags.ftl1 && ['Time to 100 colonies', () => (S().stats.colony100At ? F.time(S().stats.colony100At) : 'Not yet')],
      s.flags.selfSustaining && ['Colonies', () => F.int(cur.colonies)],
      s.flags.selfSustaining && ['Share of the Milky Way settled', () => share(EE.engine.milkyWayShare(S()))],
      s.flags.selfSustaining && ['Frontier', () => F.distance(EE.engine.frontier(S()))],
      s.flags.intergalactic && ['Galaxies held', () => F.int(EE.engine.galaxiesHeld(S()))],
      s.flags.intergalactic && ['Share of the observable universe', () => share(EE.engine.galaxiesHeld(S()) / EE.data.intergalactic.universe)],
      s.flags.intergalactic && ['Intergalactic jumps', () => F.int(EE.engine.jumps(S()))],
      s.flags.intergalactic && ['Time to the first jump', () => F.time(S().stats.firstJumpAt)],
      s.flags.intergalactic && ['Fastest jump', () => (S().stats.fastestJump ? F.time(S().stats.fastestJump) : 'After the second jump')],
      s.flags.intergalactic && ['Ark Cores earned', () => F.int(S().ark.earned)],
      s.flags.ftl1 && ['Colonies founded by ship', () => F.int(S().fleet.founded)],
      s.flags.ftl1 && ['Colony ships built', () => F.int(S().stats.shipsBuilt)],
      s.flags.ftl1 && ['Distance flown by colony ships', () => F.distance(S().stats.lyFlown)],
      ['Materials produced', () => F.int(S().lifetime.materials)],
      s.unlocks.energy && ['Energy produced', () => F.int(S().lifetime.energy)],
      s.unlocks.research && ['Research produced', () => F.int(S().lifetime.research)],
      ['Materials mined by hand', () => F.int(S().stats.mined)],
      ['Mine presses', () => F.int(S().stats.minePresses)],
      ['Structures built', () => F.int(S().stats.built)],
      s.unlocks.research && ['Technologies researched', () => techs() + ' of ' + once.length],
      s.flags.selfSustaining && ['Levels of repeatable research', () => F.int(levels())],
      ['Game started', () => new Date(S().created).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' })],
    ].filter(Boolean);
    el.append(
      h('h2', { class: 'label', text: 'Statistics' }),
      h('div', { class: 'scroll' }, h('table', { class: 'stats' }, h('tbody', null, rows.map(([label, fn]) =>
        h('tr', null, h('th', { scope: 'row', text: label }), b.text(h('td'), fn)))))),
    );
  }

  // ----- Settings -----
  const NOTATION_LABEL = { named: 'Named', scientific: 'Scientific', engineering: 'Engineering' };

  function section(title, ...kids) {
    return h('section', { class: 'panel' }, h('h2', { text: title }), kids);
  }

  function field(id, label, control) {
    return h('div', { class: 'field' }, h('label', { for: id, text: label }), control);
  }

  function saveText() {
    const s = S();
    const now = cur.now || Date.now();
    let text;
    if (!EE.save.available()) text = 'This browser blocks saving here, so use Export to keep your progress';
    else if (!s.lastSave) text = 'Not saved yet';
    else text = 'Saved ' + F.ago(s.lastSave, now);
    const c = EE.cloud;
    if (c.status === 'on') text += ' · Cloud save on' + (c.lastPush ? ', synced ' + F.ago(c.lastPush, now) : '');
    else if (c.status === 'connecting') text += ' · Connecting cloud save';
    else if (c.note) text += ' · ' + c.note;
    return text;
  }

  function buildSettings(el, b) {
    const s = S();

    const notation = h('select', { id: 'set-notation' }, F.NOTATIONS.map((n) =>
      h('option', { value: n, selected: s.settings.notation === n }, NOTATION_LABEL[n] + ' (' + F.num(312.4e9, { notation: n }) + ')')));
    notation.addEventListener('change', () => {
      S().settings.notation = notation.value;
      EE.game.saveNow(false);
      rebuild();
      const again = $('set-notation');
      if (again) again.focus();
    });

    const autosave = h('select', { id: 'set-autosave' }, EE.config.AUTOSAVE_CHOICES.map((n) =>
      h('option', { value: n, selected: s.settings.autosave === n }, 'Every ' + n + ' seconds')));
    autosave.addEventListener('change', () => {
      S().settings.autosave = Number(autosave.value);
      EE.game.saveNow(false);
    });

    const saveBtn = h('button', { class: 'btn ghost', type: 'button', id: 'save-now' }, 'Save now', h('kbd', { 'aria-hidden': 'true', text: 'S' }));
    saveBtn.addEventListener('click', () => EE.game.saveNow(true));
    const cloudHelp = EE.cloud.status === 'off'
      ? 'Cloud save turns on when the game is opened from its claude.ai link while signed in, and keeps one game across your devices.'
      : 'Cloud save keeps one game across your devices.';

    const out = h('textarea', { id: 'export-text', rows: 3, readonly: true, spellcheck: 'false', placeholder: 'Your save string appears here', 'aria-label': 'Exported save string' });
    const copy = h('button', { class: 'btn', type: 'button', id: 'export-copy' }, 'Copy save');
    copy.addEventListener('click', async () => {
      out.value = EE.save.encode(S());
      out.focus();
      out.select();
      try {
        await navigator.clipboard.writeText(out.value);
        toast('Save copied. Keep it somewhere safe.');
      } catch (e) {
        toast('Copying was blocked. The save is selected in the box, so copy it from there.');
      }
    });

    const inp = h('textarea', { id: 'import-text', rows: 3, spellcheck: 'false', placeholder: 'Paste a save string', 'aria-label': 'Save string to import' });
    const msg = h('p', { class: 'msg', id: 'import-msg', role: 'status' });
    const fail = (e) => { msg.textContent = e.message; msg.className = 'msg err'; };
    const load = h('button', { class: 'btn', type: 'button', id: 'import-load' }, 'Load save');
    load.addEventListener('click', () => {
      let next;
      try { next = EE.save.decode(inp.value); } catch (e) { fail(e); return; }
      EE.game.replace(next, 'import');
      toast('Save loaded. The game it replaced is kept as a backup.');
    });
    const restore = h('button', { class: 'btn ghost', type: 'button', id: 'restore-backup', disabled: !EE.save.hasBackup() }, 'Restore backup');
    restore.addEventListener('click', () => {
      let next;
      try { next = EE.save.readBackup(); } catch (e) { fail(e); return; }
      EE.game.replace(next, 'restore');
      toast('Backup restored. The game it replaced is now the backup.');
    });

    const confirmIn = h('input', { id: 'reset-confirm', type: 'text', autocomplete: 'off', spellcheck: 'false', 'aria-describedby': 'reset-help' });
    const resetBtn = h('button', { class: 'btn danger', type: 'button', id: 'reset-go', disabled: true }, 'Erase progress');
    confirmIn.addEventListener('input', () => { resetBtn.disabled = confirmIn.value.trim() !== 'RESET'; });
    resetBtn.addEventListener('click', () => {
      if (confirmIn.value.trim() !== 'RESET') return;
      EE.game.hardReset();
      toast('Progress erased. The old game is kept as a backup.');
    });

    el.append(
      section('Numbers', field('set-notation', 'Large numbers', notation)),
      section('Saving',
        field('set-autosave', 'Autosave', autosave),
        b.text(h('p', { id: 'save-detail' }), saveText),
        h('p', { class: 'dim', text: cloudHelp }),
        h('div', { class: 'row' }, saveBtn)),
      section('Export',
        h('p', { class: 'dim', text: 'Copy your save as text to back it up or move it to another browser.' }),
        out,
        h('div', { class: 'row' }, copy)),
      section('Import',
        h('p', { class: 'dim', text: 'Loading a save replaces the current game, which is kept as a backup.' }),
        inp,
        h('div', { class: 'row' }, load, restore),
        msg),
      section('Erase progress',
        h('p', { class: 'dim', id: 'reset-help', text: 'Starts a new game. Type RESET to confirm. The current game is kept as a backup you can restore above.' }),
        field('reset-confirm', 'Confirmation', confirmIn),
        h('div', { class: 'row' }, resetBtn)),
      h('p', { class: 'dim keys', text: 'Keys: M mine · B buy the most of every structure' +
        (EE.engine.expansionOpen(s) ? ' (on the Expansion tab, of every piece of infrastructure)' : '') +
        (EE.engine.fleetOpen(s) ? ' · C build a colony ship · L launch' : '') +
        (EE.engine.jumpOpen(s) ? ' · J twice to make the next intergalactic jump' : '') + ' · 1 to ' + visibleTabs().length + ' switch tabs · S save' }),
    );
  }

  // ----- log -----
  function stamp(t, now) {
    const d = new Date(t);
    const n = new Date(now);
    const sameDay = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
    return sameDay
      ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  function renderLog() {
    const s = S();
    if (s.logSeq === logSeen) return;
    logSeen = s.logSeq;
    const now = Date.now();
    $('log').replaceChildren(...s.log.slice().reverse().map((e) =>
      h('li', null, h('span', { class: 'when', text: stamp(e.t, now) }), h('span', { text: e.msg }))));
  }

  // ----- toasts -----
  let toastTimer = 0;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('on'), 3600);
  }

  // ----- starfield (decoration: real star colours by spectral class) -----
  function sky() {
    const svg = $('sky');
    if (!svg) return;
    const classes = [['#9bb0ff', 1], ['#aabfff', 2], ['#cad7ff', 4], ['#f8f7ff', 6], ['#fff4ea', 8], ['#ffd2a1', 10], ['#ffcc6f', 14]];
    const total = classes.reduce((n, c) => n + c[1], 0);
    let seed = 20261203;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let out = '';
    for (let i = 0; i < 170; i++) {
      let pick = rnd() * total;
      let color = classes[0][0];
      for (const [c, w] of classes) { if ((pick -= w) <= 0) { color = c; break; } }
      const r = 0.35 + Math.pow(rnd(), 3) * 1.5;
      out += '<circle cx="' + (rnd() * 1600).toFixed(1) + '" cy="' + (rnd() * 220).toFixed(1) + '" r="' + r.toFixed(2) +
        '" fill="' + color + '" opacity="' + (0.3 + rnd() * 0.6).toFixed(2) + '"/>';
    }
    svg.innerHTML = out;
  }

  // ----- lifecycle -----
  function refresh() {
    const s = S();
    EE.engine.updateSeen(s);
    cur.rates = EE.engine.rates(s);
    cur.prod = cur.rates.prod;
    cur.colonies = EE.engine.colonyTotal(s);
    cur.growth = EE.engine.colonyGrowth(s, cur.rates.mods);
    cur.fill = EE.engine.expansionOpen(s) ? EE.engine.frontierFill(s, cur.rates.mods, 0.99) : null;
    cur.model = EE.engine.growthModel(s, cur.rates);
    cur.now = Date.now();
    cur.plans = {};
    renderResources();
    renderTabs();
    const t = currentTab();
    if (t.id !== viewTab || (t.sig && t.sig(s) !== viewSig)) buildViewOnly();
    if (sustainSeen === false && s.flags.selfSustaining) toast('Self-Sustaining Expansion: one hundred colonies.');
    sustainSeen = s.flags.selfSustaining;
    const jumps = EE.engine.jumps(s);
    if (jumpsSeen !== null && jumps > jumpsSeen) {
      const w = s.expansion.waves[jumps];
      const cores = EE.engine.coresFor(w.galaxies);
      toast('Seed Ark Wave ' + jumps + ': ' + F.int(w.galaxies) + (w.galaxies === 1 ? ' galaxy' : ' galaxies') + ' seeded. +' + cores +
        (cores === 1 ? ' Ark Core.' : ' Ark Cores.'));
    }
    jumpsSeen = jumps;
    for (const f of res.fns) f();
    for (const f of shell.fns) f();
    for (const f of view.fns) f();
    renderLog();
  }

  // After the whole state is replaced (import, reset, cloud) or the notation changes.
  function rebuild() {
    resSig = null;
    tabSig = null;
    tabShown = null;
    logSeen = -1;
    sustainSeen = null;
    jumpsSeen = null;
    F.setNotation(S().settings.notation);
    buildView();
  }

  function init() {
    sky();
    $('build').textContent = 'Build ' + EE.config.BUILD;
    shell = binder();
    shell.text($('save-status'), saveText);
    rebuild();
  }

  EE.ui = { init, refresh, rebuild, toast, show, visibleTabs, buyAll, mine: () => mine($('mine')), orderShip, launch, jump };
})(globalThis.EE);
