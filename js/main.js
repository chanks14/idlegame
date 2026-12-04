// Exodus Engine: boot, the fixed-step loop, autosave and whole-state replacement.
(function (EE) {
  'use strict';
  const C = EE.config;
  const game = (EE.game = { state: null, bootStamp: 0 });
  let acc = 0;
  let lastRender = 0;
  let lastCloud = 0;
  let started = false;

  function opening(s) {
    EE.state.log(s, 'Earth. A lab team has just shown that a warp bubble can hold. Turning it into a drive will take industry first.');
  }

  function welcomeBack(s, res) {
    if (res.seconds < C.OFFLINE_NOTICE_SECONDS) return;
    const capped = res.capped ? ' (the offline limit is ' + EE.format.time(EE.engine.offlineCap(s)) + ')' : '';
    EE.state.log(s, 'Welcome back. ' + EE.format.time(res.seconds) + ' of progress simulated' + capped + '.');
  }

  function saveLocal(now) {
    return EE.save.writeLocal(game.state, now);
  }

  function pushCloud(now) {
    lastCloud = now || Date.now();
    EE.cloud.push(game.state);
  }

  // Runs every 50 ms, but measures real time: browsers slow timers in background tabs,
  // and a sleeping laptop stops them, so long gaps are simulated in bulk.
  function loop() {
    const s = game.state;
    const now = Date.now();
    const gap = (now - s.lastTick) / 1000;
    if (gap > C.TICK_SECONDS * C.MAX_FRAME_STEPS) {
      acc = 0;
      EE.engine.catchUp(s, now, EE.engine.offlineCap(s));
    } else if (gap > 0) {
      s.lastTick = now;
      acc += gap;
      while (acc >= C.TICK_SECONDS) {
        EE.engine.tick(s, C.TICK_SECONDS);
        acc -= C.TICK_SECONDS;
      }
    } else if (gap < 0) {
      s.lastTick = now;  // the clock moved backwards
    }
    if (EE.save.available() && now - s.lastSave >= s.settings.autosave * 1000) saveLocal(now);
    if (EE.cloud.status === 'on' && !document.hidden && now - lastCloud >= C.CLOUD_PUSH_MS) pushCloud(now);
    if (!document.hidden && now - lastRender >= C.RENDER_MS) {
      lastRender = now;
      EE.ui.refresh();
    }
  }

  game.saveNow = function (announce) {
    const ok = saveLocal();
    pushCloud();
    if (announce) {
      if (ok) EE.ui.toast('Game saved.');
      else if (EE.cloud.status === 'on') EE.ui.toast('Saved to the cloud. This browser blocks saving here.');
      else EE.ui.toast('This browser blocks saving here. Use Export in Settings to keep your progress.');
    }
    return ok;
  };

  // Replaces the whole game: an import, a restored backup, a reset, or a newer cloud save.
  // The game being replaced goes to the backup slot first.
  game.replace = function (next, why) {
    const now = Date.now();
    saveLocal(now);
    EE.save.backupLocal();
    if (why === 'cloud') {
      const res = EE.engine.catchUp(next, now, EE.engine.offlineCap(next));
      const since = res.seconds >= C.OFFLINE_NOTICE_SECONDS ? ' and simulated ' + EE.format.time(res.seconds) + ' since it was made' : '';
      EE.state.log(next, 'Loaded your newer cloud save' + since + '.');
    } else {
      next.lastTick = now;  // no offline credit for imported or restored saves
      if (why === 'import') EE.state.log(next, 'Save imported.');
      if (why === 'restore') EE.state.log(next, 'Backup restored.');
    }
    if (why !== 'reset') next.ui.tab = game.state.ui.tab;  // stay on the open tab; a reset starts on Earth
    game.state = next;
    acc = 0;
    saveLocal(now);
    EE.ui.rebuild();
    if (why !== 'cloud') pushCloud(now);
  };

  game.hardReset = function () {
    const fresh = EE.state.create(Date.now());
    opening(fresh);
    game.replace(fresh, 'reset');
  };

  function start(hot) {
    if (started) return;
    started = true;
    const now = Date.now();
    let s = null;
    let source = 'new';
    let note = null;
    if (hot && typeof hot === 'object' && hot.version) {
      try { s = EE.state.normalize(hot, now); source = 'hot'; } catch (e) { s = null; }
    }
    if (!s) {
      const r = EE.save.readLocal(now);
      if (r.state) { s = r.state; source = 'local'; }
      note = r.error;
    }
    if (!s) {
      s = EE.state.create(now);
      opening(s);
    }
    if (note) EE.state.log(s, note);
    game.state = s;
    game.bootStamp = source === 'new' ? 0 : s.lastTick;  // a brand-new game always yields to a cloud save
    const res = EE.engine.catchUp(s, now, EE.engine.offlineCap(s));
    if (source === 'local') welcomeBack(s, res);

    EE.ui.init();
    EE.input.init();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { saveLocal(); pushCloud(); } else { loop(); }
    });
    window.addEventListener('pagehide', () => saveLocal());
    setInterval(loop, C.TICK_SECONDS * 1000);

    const hotApi = globalThis.claude && globalThis.claude.hot;
    if (hotApi && typeof hotApi.snapshot === 'function') hotApi.snapshot(() => game.state);
    EE.cloud.init(game).then(() => EE.ui.refresh());
  }

  // On claude.ai a republish keeps the running game (hot snapshot); anywhere else, boot now.
  const hotApi = globalThis.claude && globalThis.claude.hot;
  if (hotApi && typeof hotApi.ready === 'function') hotApi.ready(start);
  else start((hotApi && hotApi.data) || {});
})(globalThis.EE);
