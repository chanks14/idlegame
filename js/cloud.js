// Exodus Engine: cloud saves through the artifact's per-person store
// (data/users/<id>/save, private to each player). Opened anywhere else (file://, a
// signed-out visitor, a view-only share) the game keeps local saves only.
(function (EE) {
  'use strict';

  const cloud = { status: 'off', lastPush: 0, note: '' };  // off | connecting | on | readonly | error
  let ref = null;
  let writing = false;
  let queued = null;

  function within(promise, ms) {
    let timer;
    const limit = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject({ code: 'timeout' }), ms);
    });
    return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
  }

  // Connects, loads the cloud save if it is newer than the game this page booted with,
  // then writes the current game back.
  cloud.init = async function (game) {
    const host = globalThis.claude;
    if (!host || typeof host.use !== 'function') return;
    cloud.status = 'connecting';
    try {
      const [db, user] = await Promise.all([host.use('db'), host.use('user')]);
      const id = db && user ? await user.id() : null;
      if (!db || !id) { cloud.status = 'off'; return; }
      ref = db.doc('data/users/' + id + '/save');
      const snap = await within(ref.get(), 10000);
      const body = snap.exists ? snap.data() : null;
      if (body && typeof body.save === 'string' && typeof body.savedAt === 'number' && body.savedAt > game.bootStamp) {
        try { game.replace(EE.save.decode(body.save), 'cloud'); } catch (e) { cloud.note = 'The cloud save could not be read: ' + e.message; }
      }
      cloud.status = 'on';
      await cloud.push(game.state);
    } catch (e) {
      ref = null;
      cloud.status = 'error';
      cloud.note = e && e.code === 'timeout' ? 'Cloud save is not answering; saving in this browser only.' : 'Cloud save is unavailable; saving in this browser only.';
    }
  };

  // One write at a time; a save requested mid-write goes out right after it.
  cloud.push = async function (s) {
    if (!ref || cloud.status === 'readonly') return false;
    const body = { savedAt: s.lastTick, version: s.version, save: EE.save.encode(s) };
    if (writing) { queued = body; return false; }
    writing = true;
    let next = body;
    let ok = false;
    try {
      while (next) {
        try {
          await within(ref.set(next), 15000);
          ok = true;
          cloud.status = 'on';
          cloud.lastPush = Date.now();
          cloud.note = '';
        } catch (e) {
          const code = e && e.code;
          if (code === 'invalid_argument') {
            cloud.status = 'readonly';
            cloud.note = 'Your access to this page does not include saving, so progress stays in this browser.';
            queued = null;
          } else if (code === 'revoked') {
            ref = null;
            cloud.status = 'off';
            queued = null;
          } else {
            cloud.status = 'error';
            cloud.note = 'Cloud save failed; it will try again.';
          }
        }
        next = queued;
        queued = null;
        if (!ref || cloud.status === 'readonly') break;
      }
    } finally {
      writing = false;
    }
    return ok;
  };

  EE.cloud = cloud;
})(globalThis.EE);
