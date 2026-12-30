/* Foundation: counted for the soil only. It snaps to a turbine */
export default {
  id: 'foundation', k: 'base', cat: 'earth', name: 'Foundation', words: 'base footing pit concrete', place: 'snap',
  icon: '<path d="M10 4v7M14 4v7M7 14l3-3h4l3 3M4 18.5h16l-3-4.5H7z"/>',
  take: (app, t) => { t.base = { w: app.d.base.w, d: app.d.base.d, ...(t.base || {}) }; },
};
