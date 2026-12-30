/* Grid connection: the one place the farm meets the grid. It is part of the design itself, not one of its items */
export default {
  id: 'grid-connection', k: 'hub', cat: 'grid', name: 'Grid connection', words: 'poc point of connection kv mw export limit substation', place: 'point',
  icon: '<path d="M12 2.5 6.5 21M12 2.5 17.5 21M8.2 15.5h7.6M9.9 9.5h4.2M4.5 9.5h15M9.9 9.5l5.9 6M14.1 9.5l-5.9 6"/>',
  fields: (F, q, app) => F.group('Grid connection', F.row(F.num('grid.mw', 'Limit', { unit: 'MW', min: 0.1, blank: 'Set this' }), F.num('grid.kv', 'Voltage', { unit: 'kV', min: 1 })), F.row(F.num('hub.x', 'Easting', { unit: 'm' }), F.num('hub.y', 'Northing', { unit: 'm' })), F.num('money.grid', 'Cost of the connection', { unit: 'US$', min: 0, blank: 'Not counted' })),
};
