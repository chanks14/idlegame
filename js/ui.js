// Exodus Engine: DOM rendering (header resources, tabs, views, log, toasts).
// Views are built once per tab switch; bindings refresh their text 10 times a second
// and only touch the DOM when the text changed.
(function (EE) {
  'use strict';
  const F = EE.format;
  const $ = (id) => document.getElementById(id);
  const S = () => EE.game.state;
  const cur = { prod: null, now: 0 };  // computed once per refresh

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
      run(fn) { fns.push(fn); },
    };
  }

  let res = binder();
  let shell = binder();
  let view = binder();
  let resSig = null;
  let tabSig = null;
  let tabShown = null;
  let logSeen = -1;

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
  const TABS = [
    { id: 'earth', label: 'Earth', visible: () => true, build: buildEarth },
    { id: 'stats', label: 'Stats', visible: () => true, build: buildStats },
    { id: 'options', label: 'Settings', visible: () => true, build: buildSettings },
  ];

  function visibleTabs() {
    const s = S();
    return TABS.filter((t) => t.visible(s));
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
      }, t.label, h('kbd', { 'aria-hidden': 'true', text: String(i + 1) }))));
    }
    if (tabShown !== s.ui.tab) {
      tabShown = s.ui.tab;
      for (const b of $('tabs').children) b.setAttribute('aria-selected', String(b.id === 'tab-' + s.ui.tab));
    }
  }

  function show(id) {
    S().ui.tab = id;
    buildView();
  }

  function buildView() {
    renderTabs();
    const t = TABS.find((x) => x.id === S().ui.tab);
    view = binder();
    const el = $('view');
    el.replaceChildren();
    el.setAttribute('aria-labelledby', 'tab-' + t.id);
    t.build(el, view);
    refresh();
  }

  // ----- Earth -----
  function buildEarth(el, b) {
    const mineBtn = h('button', { class: 'btn', type: 'button', id: 'mine' }, 'Mine', h('kbd', { 'aria-hidden': 'true', text: 'M' }));
    mineBtn.addEventListener('click', () => mine(mineBtn));
    el.append(
      h('h2', { class: 'label', text: 'Materials' }),
      b.text(h('p', { class: 'big', id: 'materials-big' }), () => F.num(S().resources.materials)),
      h('p', { class: 'sub' }, b.text(h('span'), () => F.rate(cur.prod.materials)), ' from Earth’s industry'),
      h('div', { class: 'actions' }, mineBtn, h('span', { class: 'dim', text: '+' + F.num(EE.data.sol.mine.materials) + ' per press' })),
      b.text(h('p', { class: 'dim' }), () => 'Mined by hand: ' + F.int(S().stats.mined)),
      h('p', { class: 'note', text: 'Metals and minerals from Earth’s crust. Every later structure, from lunar mines to colony ships, is built from them.' }),
    );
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

  // ----- Stats -----
  function buildStats(el, b) {
    const rows = [
      ['Time played', () => F.time(S().time.cycle)],
      ['Time simulated while away', () => F.time(S().stats.offlineSeconds)],
      ['Materials produced', () => F.int(S().lifetime.materials)],
      ['Materials mined by hand', () => F.int(S().stats.mined)],
      ['Mine presses', () => F.int(S().stats.minePresses)],
      ['Game started', () => new Date(S().created).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' })],
    ];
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
      h('p', { class: 'dim keys', text: 'Keys: M mine · 1 to ' + visibleTabs().length + ' switch tabs · S save' }),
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
    cur.prod = EE.engine.production(s);
    cur.now = Date.now();
    renderResources();
    renderTabs();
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

  EE.ui = { init, refresh, rebuild, toast, show, visibleTabs, mine: () => mine($('mine')) };
})(globalThis.EE);
