/* Wind mast */
export default {
  id: 'wind-mast', k: 'mast', cat: 'site', name: 'Wind mast', words: 'met mast anemometer measure', place: 'point',
  icon: '<path d="M12 6v15M5 6h14M8.5 21h7"/><circle cx="5" cy="5" r="1.7"/><circle cx="19" cy="5" r="1.7"/>',
  make: (app, x, y) => ({ k: 'mast', x, y, h: app.d.wind.h || 100 }),
  fields: (F, q) => F.group('Mast', F.num('h', 'Height', { unit: 'm', min: 5, max: 250 }), F.note('Marks the mast on the drawings. Its readings go in under Wind.')),
};
