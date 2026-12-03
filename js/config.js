// Exodus Engine: technical constants (timing, saving, limits).
// Game-balance numbers live in js/data/*.js.
(function (EE) {
  'use strict';
  EE.config = Object.freeze({
    BUILD: '0.4.0',                  // milestone 4: the expansion engine across the Milky Way
    TICK_SECONDS: 0.05,              // fixed simulation step (20 Hz)
    RENDER_MS: 100,                  // UI refresh (10 Hz)
    MAX_FRAME_STEPS: 200,            // a gap longer than this many steps (10 s) is simulated in bulk
    MAX_CATCHUP_STEPS: 2000,         // bulk simulation uses at most this many (longer) steps
    OFFLINE_CAP_SECONDS: 12 * 3600,  // base offline limit; Ark upgrades raise it later (plan §9)
    OFFLINE_NOTICE_SECONDS: 60,      // shorter absences pass without a log entry
    AUTOSAVE_CHOICES: [10, 30, 60],  // seconds
    CLOUD_PUSH_MS: 60 * 1000,        // cloud save interval while the page is visible
    LOG_LIMIT: 100,                  // log entries kept in the save
    SAVE_KEY: 'exodus-engine.save',
    BACKUP_KEY: 'exodus-engine.backup',
    EXPORT_PREFIX: 'EXODUS:',
  });
})(globalThis.EE);
