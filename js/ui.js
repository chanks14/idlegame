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
  let foundedOpen = false;
  let sustainSeen = null;   // flags.selfSustaining at the last refresh (null before the first)

  // ----- header resources -----
  function renderResources() {
    const s = S();
    const vis = EE.data.resources.filter((r) => r.visible(s));
    const sig = vis.map((r) => r.id).join() + (s.flags.ftl1 ? ',colonies' : '');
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
      id: 'research', label: 'Research', visible: (s) => s.unlocks.research, build: buildResearch, sig: researchSig,
      alert: researchReady, alertText: ', a technology is ready',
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
  function pct(frac) {
    return F.percent(frac).replace(/\.0+%$/, '%');
  }

  // "50 materials/s and 10 research/s", in header order.
  function outText(makes, times) {
    const k = times || 1;
    const parts = EE.data.resourceIds.filter((r) => r in makes).map((r) => F.num(makes[r] * k) + ' ' + RES_NAME[r] + '/s');
    return parts.length > 2 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts.join(' and ');
  }

  function effectText(e) {
    const B = EE.engine.building;
    if (e.type === 'unlock') return 'Unlocks ' + B(e.building).plural;
    if (e.type === 'mult' && e.building) return B(e.building).plural + ' output ×' + e.x;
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
      return 'Reaches ' + E.regionLine(e.ly).name + ', ' + F.distance(e.ly) + ': ' + F.short(E.systemsWithin(e.ly)) + ' star systems';
    }
    return '';
  }

  function effectsText(t) {
    const parts = t.effects.map(effectText).filter(Boolean);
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

  function anyAffordable() {
    const s = S();
    const E = EE.engine;
    return EE.data.sol.buildings.some((d) => E.isVisible(s, d) && E.canPay(s.resources, E.costOf(d, s.buildings[d.id] || 0, 1)));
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

    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Amount to buy' }, EE.state.BUY_MODES.map((m) => {
      const btn = h('button', { type: 'button', id: 'mode-' + m, text: MODE_LABEL[m] });
      b.attr(btn, 'aria-pressed', () => S().settings.buy === m);
      btn.addEventListener('click', () => {
        S().settings.buy = m;
        refresh();
      });
      return btn;
    }));
    const all = h('button', { class: 'btn ghost', type: 'button', id: 'buy-all' }, 'Max all', h('kbd', { 'aria-hidden': 'true', text: 'B' }));
    all.addEventListener('click', buyAll);
    b.prop(all, 'disabled', () => !anyAffordable());

    el.append(
      h('div', { class: 'section-head' }, h('h2', { class: 'label', text: 'Structures' }), h('div', { class: 'row' }, seg, all)),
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
    const n = EE.engine.buyAll(S(), Date.now());
    toast(n ? 'Built ' + F.int(n) + (n === 1 ? ' structure.' : ' structures.') : 'Nothing is affordable yet.');
    refresh();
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

  function checkbox(id, label, key) {
    const box = h('input', { type: 'checkbox', id, checked: S().fleet[key] });
    box.addEventListener('change', () => {
      S().fleet[key] = box.checked;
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
    if (mods.autoLaunch) checks.push(checkbox('auto-launch', 'Launch ready ships by themselves', 'autoLaunch'));
    if (mods.autoBuild) checks.push(checkbox('auto-build', 'Keep the yard’s queue full', 'autoBuild'));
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

  // The next FTL drive: the first technology that moves the frontier past where it is.
  function nextDrive(s) {
    const f = EE.engine.frontier(s);
    return EE.data.research.find((t) => !s.techs[t.id] && reachOf(t) > f) || null;
  }

  function expansionSig(s) {
    const d = nextDrive(s);
    return EE.engine.frontier(s) + (d ? d.id : '');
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
    if (!drive && here === R.length - 1) {
      el.append(h('section', { class: 'goal', id: 'galaxy-reach' },
        h('h2', { text: 'The whole Milky Way is in reach' }),
        h('p', { text: 'Every one of its ' + F.short(EE.data.galaxy.systems) + ' star systems is inside the frontier.' }),
        h('p', { class: 'dim', text: 'Intergalactic travel comes in a later build. The colonies keep filling the galaxy in the meantime.' })));
    }

    el.append(
      h('h2', { class: 'label', text: 'Colonies' }),
      b.text(h('p', { class: 'big', id: 'colonies-total' }), () => F.int(cur.colonies)),
      h('p', { class: 'sub' }, b.text(h('span'), () => F.rate(cur.growth)),
        b.text(h('span', { class: 'dim' }), () => ' · ' + share(cur.colonies / E.galaxyRoom(S())) + ' of the Milky Way settled')),
    );

    // The frontier and how full it is.
    const filled = () => cur.fill.colonies / cur.fill.reach;
    const full = h('p', { class: 'note', id: 'frontier-full' });
    if (drive) {
      b.text(full, () => 'The frontier is full. ' + drive.name.split(':')[0] + ', in Research, carries it to ' +
        E.regionLine(reachOf(drive)).name + '.');
    }
    b.prop(full, 'hidden', () => !drive || cur.fill.seconds > 0);
    const rows = [
      ['Frontier', () => F.distance(ly) + ' from Sol'],
      ['Star systems in reach', () => F.int(E.systemsWithin(ly))],
      ['Room for colonies', () => F.int(cur.fill.reach)],
      ['Filled', () => pct(filled())],
      ['Growth', () => (cur.colonies > 0 ? pct((cur.growth / cur.colonies) * 60) : '0%') + ' a minute'],
      ['Nearly full in', () => (cur.fill.seconds > 0 ? F.time(Math.ceil(cur.fill.seconds)) : 'Full')],
      drive && ['Next drive', () => drive.name.split(':')[0] + ', to ' + F.distance(reachOf(drive))],
    ].filter(Boolean);
    el.append(
      h('h2', { class: 'label section-head', text: 'Frontier' }),
      full,
      h('div', { class: 'scroll' }, h('table', { class: 'stats', id: 'frontier' }, h('tbody', null, rows.map(([label, fn]) =>
        h('tr', null, h('th', { scope: 'row', text: label }), b.text(h('td'), fn)))))),
    );

    // Colonies by kind of world.
    const worlds = EE.data.tiers.map((t) => {
      const st = t.stages[0];
      const stage = t.stages.length > 1 ? 'Stage I: ' + st.name + ' · ' + pct(E.yieldOf(t)) + ' yield' : st.name + ' · full yield';
      return h('tr', { id: 'world-' + t.id },
        h('th', { scope: 'row' }, h('span', { text: t.name }), h('span', { class: 'note2', text: stage })),
        b.text(h('td'), () => F.int(local.counts[t.id])),
        b.text(h('td', { class: 'dim' }), () => 'of ' + F.int(local.room[t.id])));
    });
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

  // ----- Research -----
  const FLAG_WAIT = { selfSustaining: 'the hundredth colony' };

  function researchSig(s) {
    const E = EE.engine;
    return EE.data.research.map((t) => (s.techs[t.id] ? 2 : E.techAvailable(s, t) ? 1 : 0)).join('');
  }

  function researchReady(s) {
    return EE.data.research.some((t) => EE.engine.canResearch(s, t.id));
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

    const open = EE.data.research.filter((t) => E.techAvailable(s, t))
      .sort((x, y) => (x.cost.research || 0) - (y.cost.research || 0));
    const done = EE.data.research.filter((t) => s.techs[t.id]);
    // Technologies whose research is done but that wait for a milestone (data/research.js needsFlag).
    const waiting = EE.data.research.filter((t) => !done.includes(t) && !open.includes(t) && (t.needs || []).every((n) => s.techs[n]));
    const locked = EE.data.research.length - open.length - done.length - waiting.length;

    if (open.length) {
      el.append(h('h2', { class: 'label section-head', text: 'Available' }), h('div', { class: 'ledger' }, open.map((t) => techRow(t, b))));
    } else if (!locked && !waiting.length) {
      el.append(h('p', { class: 'note', text: 'Everything known has been researched.' }));
    }
    for (const t of waiting) {
      el.append(h('p', { class: 'note', text: t.name + ' opens with ' + (FLAG_WAIT[t.needsFlag] || 'a later milestone') + '.' }));
    }
    if (locked) {
      el.append(h('p', { class: 'dim', text: locked + (locked === 1 ? ' more technology needs' : ' more technologies need') + ' earlier research first.' }));
    }
    if (done.length) {
      const det = h('details', { class: 'done', id: 'done', open: doneOpen },
        h('summary', { text: 'Researched (' + done.length + ')' }),
        h('ul', null, done.map((t) => h('li', null, h('span', { text: t.name }), h('span', { class: 'dim', text: effectsText(t) })))));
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
      else if (reach) toast('The frontier reaches ' + E.regionLine(reach.ly).name + '.');
      refresh();
    });
    return h('div', { class: 'item tech', id: 't-' + t.id },
      h('div', { class: 'what' },
        h('h3', { id: 'tname-' + t.id, text: t.name }),
        h('p', { class: 'about', text: t.about })),
      h('div', { class: 'nums' },
        h('p', { class: 'out', text: effectsText(t) }),
        priceView(b, Object.keys(t.cost), () => t.cost)),
      btn);
  }

  // ----- Stats -----
  function statsSig(s) {
    return String(!!s.unlocks.energy) + !!s.unlocks.research + !!s.flags.ftl1 + !!s.flags.selfSustaining;
  }

  function buildStats(el, b) {
    const s = S();
    const techs = () => EE.data.research.filter((t) => S().techs[t.id]).length;
    const rows = [
      ['Time played', () => F.time(S().time.cycle)],
      ['Time simulated while away', () => F.time(S().stats.offlineSeconds)],
      ['Time to FTL I', () => (S().stats.ftl1At ? F.time(S().stats.ftl1At) : 'Not yet')],
      s.flags.ftl1 && ['Time to 100 colonies', () => (S().stats.colony100At ? F.time(S().stats.colony100At) : 'Not yet')],
      s.flags.selfSustaining && ['Colonies', () => F.int(cur.colonies)],
      s.flags.selfSustaining && ['Share of the Milky Way settled', () => share(cur.colonies / EE.engine.galaxyRoom(S()))],
      s.flags.selfSustaining && ['Frontier', () => F.distance(EE.engine.frontier(S()))],
      s.flags.ftl1 && ['Colonies founded by ship', () => F.int(S().fleet.founded)],
      s.flags.ftl1 && ['Colony ships built', () => F.int(S().stats.shipsBuilt)],
      s.flags.ftl1 && ['Distance flown by colony ships', () => F.distance(S().stats.lyFlown)],
      ['Materials produced', () => F.int(S().lifetime.materials)],
      s.unlocks.energy && ['Energy produced', () => F.int(S().lifetime.energy)],
      s.unlocks.research && ['Research produced', () => F.int(S().lifetime.research)],
      ['Materials mined by hand', () => F.int(S().stats.mined)],
      ['Mine presses', () => F.int(S().stats.minePresses)],
      ['Structures built', () => F.int(S().stats.built)],
      s.unlocks.research && ['Technologies researched', () => techs() + ' of ' + EE.data.research.length],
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
        (EE.engine.fleetOpen(s) ? ' · C build a colony ship · L launch' : '') + ' · 1 to ' + visibleTabs().length + ' switch tabs · S save' }),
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

  EE.ui = { init, refresh, rebuild, toast, show, visibleTabs, buyAll, mine: () => mine($('mine')), orderShip, launch };
})(globalThis.EE);
