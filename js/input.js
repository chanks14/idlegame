// Exodus Engine: keyboard shortcuts. M mine · B buy the most of every structure (of every piece of
// infrastructure on the Expansion tab) · C build a colony ship · L launch · J twice: the next intergalactic
// jump · 1-9 tabs · S save.
// Ignored while typing in a field or with a modifier held; holding M down does not repeat.
(function (EE) {
  'use strict';

  function typing(t) {
    if (!t) return false;
    if (t.tagName === 'INPUT') return !/^(checkbox|radio|button|submit|reset)$/.test(t.type);
    return t.isContentEditable || /^(TEXTAREA|SELECT)$/.test(t.tagName);
  }

  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    const k = e.key.toLowerCase();
    if (k === 'm') {
      e.preventDefault();
      if (!e.repeat) EE.ui.mine();
    } else if (k === 'b') {
      e.preventDefault();
      if (!e.repeat) EE.ui.buyAll();
    } else if ((k === 'c' || k === 'l') && EE.engine.fleetOpen(EE.game.state)) {
      e.preventDefault();
      if (!e.repeat) (k === 'c' ? EE.ui.orderShip : EE.ui.launch)();
    } else if (k === 'j' && EE.engine.jumpOpen(EE.game.state)) {
      e.preventDefault();
      if (!e.repeat) EE.ui.jump(true);
    } else if (k === 's') {
      e.preventDefault();
      if (!e.repeat) EE.game.saveNow(true);
    } else if (/^[1-9]$/.test(k)) {
      const tab = EE.ui.visibleTabs()[Number(k) - 1];
      if (tab) {
        e.preventDefault();
        EE.ui.show(tab.id);
      }
    }
  }

  EE.input = {
    init() { document.addEventListener('keydown', onKey); },
  };
})(globalThis.EE);
