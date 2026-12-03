// Exodus Engine: local saves, export strings and backups.
// Storage is injectable (useStore) so tests run in Node without localStorage.
(function (EE) {
  'use strict';
  const C = EE.config;

  let store = null;
  let detected = false;

  function detect() {
    try {
      const ls = globalThis.localStorage;
      ls.setItem('exodus-engine.probe', '1');
      ls.removeItem('exodus-engine.probe');
      return ls;
    } catch (e) {
      return null;  // missing, blocked by the browser, or full
    }
  }

  function getStore() {
    if (!detected) { store = detect(); detected = true; }
    return store;
  }

  // Any object with getItem / setItem / removeItem, or null for "no storage".
  function useStore(s) {
    store = s || null;
    detected = true;
  }

  function toBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  function fromBase64(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }

  function encode(s) {
    return C.EXPORT_PREFIX + toBase64(JSON.stringify(s));
  }

  // Accepts an export string (line breaks and spaces from copy-paste are ignored) or raw
  // JSON. Returns a validated state; throws an Error with a message fit for players.
  function decode(text, now) {
    const bad = 'That is not an Exodus Engine save string.';
    if (typeof text !== 'string' || !text.trim()) throw new Error('Paste a save string first.');
    const trimmed = text.trim();
    let raw;
    if (trimmed.startsWith('{')) {
      try { raw = JSON.parse(trimmed); } catch (e) { throw new Error(bad); }
    } else {
      let t = trimmed.replace(/\s+/g, '');
      if (t.startsWith(C.EXPORT_PREFIX)) t = t.slice(C.EXPORT_PREFIX.length);
      try { raw = JSON.parse(fromBase64(t)); } catch (e) { throw new Error(bad); }
    }
    return EE.state.normalize(raw, now);
  }

  function writeLocal(s, now) {
    const st = getStore();
    if (!st) return false;
    const previous = s.lastSave;
    s.lastSave = typeof now === 'number' ? now : Date.now();
    try {
      st.setItem(C.SAVE_KEY, JSON.stringify(s));
      return true;
    } catch (e) {
      s.lastSave = previous;
      return false;
    }
  }

  // { state, error }: state is null for a new player or an unreadable save. An unreadable
  // save is kept under the backup key rather than lost.
  function readLocal(now) {
    const st = getStore();
    if (!st) return { state: null, error: null };
    let text = null;
    try { text = st.getItem(C.SAVE_KEY); } catch (e) { return { state: null, error: 'The saved game could not be read.' }; }
    if (!text) return { state: null, error: null };
    try {
      return { state: EE.state.normalize(JSON.parse(text), now), error: null };
    } catch (e) {
      try { st.setItem(C.BACKUP_KEY, text); } catch (e2) { /* nothing more to do */ }
      return { state: null, error: 'The saved game could not be loaded, so a new one started. The old data is kept as a backup.' };
    }
  }

  // Copies the current local save to the backup slot (before an import or a reset).
  function backupLocal() {
    const st = getStore();
    if (!st) return false;
    try {
      const current = st.getItem(C.SAVE_KEY);
      if (current) st.setItem(C.BACKUP_KEY, current);
      return true;
    } catch (e) {
      return false;
    }
  }

  function hasBackup() {
    const st = getStore();
    try { return !!(st && st.getItem(C.BACKUP_KEY)); } catch (e) { return false; }
  }

  function readBackup(now) {
    const st = getStore();
    let text = null;
    try { text = st ? st.getItem(C.BACKUP_KEY) : null; } catch (e) { text = null; }
    if (!text) throw new Error('There is no backup to restore.');
    try { return EE.state.normalize(JSON.parse(text), now); } catch (e) { throw new Error('The backup is damaged and cannot be restored.'); }
  }

  EE.save = {
    encode,
    decode,
    writeLocal,
    readLocal,
    backupLocal,
    hasBackup,
    readBackup,
    useStore,
    available: () => !!getStore(),
    toBase64,
    fromBase64,
  };
})(globalThis.EE);
