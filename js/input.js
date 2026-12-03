// Exodus Engine: keyboard shortcuts. M mine · B buy the most of every structure · 1-9 tabs · S save.
// Ignored while typing in a field or with a modifier held; holding M down does not repeat.
(function (EE) {
  'use strict';

  function typing(t) {
    return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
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
