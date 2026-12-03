// Exodus Engine: Solar System content (plan §5, phase A).
// Milestone 1 has Earth's starting industry and hand mining only;
// milestone 2 adds the Sol buildings and the research chain to FTL I.
(function (EE) {
  'use strict';
  EE.data.sol = {
    earth: { materialsPerSecond: 1 },  // (tune)
    mine: { materials: 1 },            // per press of Mine (tune)
  };
})(globalThis.EE);
