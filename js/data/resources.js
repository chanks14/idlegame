// Exodus Engine: the three resources (plan §4), in display order.
// `visible` decides when a resource appears in the header.
(function (EE) {
  'use strict';
  EE.data.resources = [
    { id: 'materials', name: 'Materials', visible: () => true },
    { id: 'energy', name: 'Energy', visible: (s) => s.unlocks.energy },
    { id: 'research', name: 'Research', visible: (s) => s.unlocks.research },
  ];
  EE.data.resourceIds = EE.data.resources.map((r) => r.id);
})(globalThis.EE);
