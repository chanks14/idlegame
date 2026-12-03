// Exodus Engine: DOM rendering (header resources, tabs, views, log, toasts).
// Views are built once per tab switch; bindings refresh their text 10 times a second
// and only touch the DOM when the text changed.
(function (EE) {
  'use strict';
  const F = EE.format;
  const $ = (id) => document.getElementById(id);
  const S = () => EE.game.state;
  const cur = { rates: null, prod: null, now: 0, plans: {} };  // computed once per refresh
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
  let logSeen = -1;
  let doneOpen = false;

  // ----- header resources -----
  function renderResources() {
    const s = S();
    const vis = EE.data.resources.filter((r) => r.visible(s));
    const sig = vis.map((r) => r.id).join();
    if (sig === resSig) return;
    resSig = sig;
    res = binder();
    $('res').replaceChildren(...vis.map((r) => {
      const val = res.text(h('span', { class: 'res-val', id: 'res-' + r.id }), () => F.num(S().resources[r.id]));
      const rate = res.text(h('span', { class: 'res-rate' }), () => F.rate(cur.prod[r.id]));
      return h('div', { class: 'res-item' }, h('dt', { text: r.name }), h('dd', null, val, rate));
    }));
  }

  // ----- tabs -----
  // sig(s): what the view shows; the view is rebuilt when it changes.
  // alert(s): shows a dot on the tab (a technology is ready to research).
  const TABS = [
    { id: 'sol', label: 'Sol', visible: () => true, build: buildSol, sig: solSig },
    { id: 'research', label: 'Research', visible: (s) => s.unlocks.research, build: buildResearch, sig: researchSig, alert: researchReady },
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
    if (!vis.some((t) => t.id === s.ui.tab)) s.ui.tab = vis[0].id;
    const sig = vis.map((t) => t.id).join();
    if (sig !== tabSig) {
      tabSig = sig;
      tabShown = null;
      $('tabs').replaceChildren(...vis.map((t, i) => h('button', {
        class: 'tab', type: 'button', role: 'tab', id: 'tab-' + t.id, 'aria-controls': 'view', onclick: () => show(t.id),
      }, t.label,
      t.alert ? h('span', { class: 'dot', hidden: true }, h('span', { class: 'sr', text: ', a technology is ready' })) : null,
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
    return EE.data.resourceIds.filter((r) => r in makes).map((r) => F.num(makes[r] * k) + ' ' + RES_NAME[r] + '/s').join(' and ');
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
    const t = EE.engine.eta(s.resources, cost, cur.prod);
    if (!(t > 0)) return '';
    if (!Number.isFinite(t)) {
      const r = Object.keys(cost).find((k) => s.resources[k] < cost[k] && !(cur.prod[k] > 0));
      return 'needs ' + RES_NAME[r] + ' income';
    }
    return 'ready in ' + F.time(Math.ceil(t));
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
      h('p', { text: 'The Alcubierre prototype holds its bubble, and the nearest stars are in reach. Colony ships come in the next build.' }),
      h('p', { class: 'dim', text: 'Reached after ' + F.time(S().stats.ftl1At) + ' of play. Sol keeps producing in the meantime.' }));
  }

  // ----- Sol -----
  const MODE_LABEL = { 1: '×1', 10: '×10', max: 'Max' };

  function solSig(s) {
    const E = EE.engine;
    return EE.data.sol.buildings.map((d) => (E.isVisible(s, d) ? 1 : 0)).join('') + (s.flags.ftl1 ? 'F' : '') + (s.unlocks.research ? 'R' : '');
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
    if (s.flags.ftl1) el.append(ftlPanel());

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

  // ----- Research -----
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
    if (s.flags.ftl1) el.append(ftlPanel());
    el.append(
      h('h2', { class: 'label', text: 'Research' }),
      b.text(h('p', { class: 'big', id: 'research-big' }), () => F.num(S().resources.research)),
      h('p', { class: 'sub' }, b.text(h('span'), () => F.rate(cur.prod.research)), ' from institutes and laboratories'),
    );

    const open = EE.data.research.filter((t) => E.techAvailable(s, t))
      .sort((x, y) => (x.cost.research || 0) - (y.cost.research || 0));
    const done = EE.data.research.filter((t) => s.techs[t.id]);
    const locked = EE.data.research.length - open.length - done.length;

    if (open.length) {
      el.append(h('h2', { class: 'label section-head', text: 'Available' }), h('div', { class: 'ledger' }, open.map((t) => techRow(t, b))));
    } else if (!locked) {
      el.append(h('p', { class: 'note', text: 'Everything known has been researched.' }));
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
      if (S().flags.ftl1 && t.effects.some((e) => e.type === 'flag')) toast('FTL I is complete.');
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
    return String(!!s.unlocks.energy) + !!s.unlocks.research;
  }

  function buildStats(el, b) {
    const s = S();
    const techs = () => EE.data.research.filter((t) => S().techs[t.id]).length;
    const rows = [
      ['Time played', () => F.time(S().time.cycle)],
      ['Time simulated while away', () => F.time(S().stats.offlineSeconds)],
      ['Time to FTL I', () => (S().stats.ftl1At ? F.time(S().stats.ftl1At) : 'Not yet')],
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
      h('p', { class: 'dim keys', text: 'Keys: M mine · B buy the most of every structure · 1 to ' + visibleTabs().length + ' switch tabs · S save' }),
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
    cur.now = Date.now();
    cur.plans = {};
    renderResources();
    renderTabs();
    const t = currentTab();
    if (t.sig && t.sig(s) !== viewSig) buildViewOnly();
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

  EE.ui = { init, refresh, rebuild, toast, show, visibleTabs, buyAll, mine: () => mine($('mine')) };
})(globalThis.EE);
