/* Crane pad: every turbine has one, turned and levelled by the tool until the reader sets it. It snaps to a turbine */
export default {
  id: 'crane-pad', k: 'pad', cat: 'earth', name: 'Crane pad', words: 'hardstand hardstanding level platform', place: 'snap',
  icon: '<path d="M7.5 7h13l-4 10h-13z"/>',
  take: (app, t, x, y) => { const p = app.E.padOf(t.id) || {}, a = p.ang || 0, c = [x - t.x, y - t.y], s = -Math.sin(a * Math.PI / 180) * c[0] + Math.cos(a * Math.PI / 180) * c[1] >= 0 ? 1 : -1; t.pad = { ...(t.pad || {}), ang: a, side: s }; delete t.pad.cx; delete t.pad.cy; },
};
