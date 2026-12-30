/* Turbine, own hub height: the same turbine, its height kept apart from the farm's */
import { fields } from './turbine.js';
export default {
  id: 'turbine-own-hub-height', k: 'wt', cat: 'turb', name: 'Turbine, own hub height', words: 'tower tall short second hub height', place: 'point',
  icon: '<circle cx="7" cy="10" r="2"/><circle cx="17" cy="5" r="2"/><path d="M7 12v9M17 7v14"/>',
  make: (app, x, y) => ({ k: 'wt', x, y, H: Math.round((app.E.hubRange(app.E.typeOf(null)) || [0, 160])[1] / 2.5) * 2.5 }), fields,
};
