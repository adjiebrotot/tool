/* Switching station: where every circuit ends, when it isn't at the grid connection itself */
export default {
  id: 'switching-station', k: 'sw', cat: 'grid', name: 'Switching station', words: 'substation switchgear collector mv circuits', place: 'point', size: [50, 30], one: true, turns: true,
  icon: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M8 15.5l8-7"/>',
  make: (app, x, y) => ({ k: 'sw', x, y, l: 50, w: 30, a: 0, kv: app.d.cable.kv || 33 }),
  fields: (F, q) => F.group('Switching station', F.row(F.num('l', 'Length', { unit: 'm', min: 5 }), F.num('w', 'Width', { unit: 'm', min: 5 })), F.row(F.num('a', 'Turned', { unit: '°' }), F.num('z', 'Level', { unit: 'm', blank: 'Balanced' })), F.note('Roads and circuits gather here instead of at the grid connection.')),
};
