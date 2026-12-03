// Exodus Engine: global namespace.
// Every script attaches to globalThis.EE, so the game runs from file:// with plain
// <script> tags and the DOM-free parts (format, state, engine, save) load in Node.
(function (root) {
  'use strict';
  root.EE = root.EE || {};
  root.EE.data = root.EE.data || {};
})(globalThis);
