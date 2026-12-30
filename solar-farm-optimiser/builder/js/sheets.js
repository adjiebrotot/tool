/* Solar Farm Site Optimiser: the Sheets tab. The four things to take away, each with what it is
 * at the size it would come out, and the uncertainty behind the energy. */
import { S, on, emit } from './state.js';
import { $, $$, esc, fmt, debounce } from '../../../farm-kit/builder-shell.js';
import { num, txt, pick } from './inputs.js';

/* What the drawings pick for this land: a scale and a sheet. export.js draws with the same ones. */
export const deps = { plan: null, cut: null };
const CARDS = [['3d', '3D in three steps', '03', '3D', [['3d', 'PNG']]], ['plan', 'Plan drawing', '01', 'GA', [['plan-dxf', 'DXF'], ['plan-pdf', 'PDF']]], ['cut', 'Cut and fill drawing', '01', 'CV', [['cut-dxf', 'DXF'], ['cut-pdf', 'PDF']]], ['yield', 'Energy yield report', '01', 'EY', [['yield-csv', 'CSV'], ['yield-pdf', 'PDF']]]];
export const number = k => { const n = txt('sheetNo') || 'SF-GA-001', m = { plan: 'GA', cut: 'CV', yield: 'EY', '3d': '3D' }[k]; return k === 'plan' ? n : /GA/.test(n) ? n.replace('GA', m) : `${n}-${m}`; };
/* The whole uncertainty of a year's energy, one standard step: measured on real farms as a whole, or the reader's own list of
 * causes, which add up as the root of their squares. */
export const CAUSES = [['uSun', 'Sunlight on flat ground'], ['uPlane', 'Light on the panel'], ['uShade', 'Shade from rows, hills and objects'], ['uPanel', 'Dirt, heat and the panels'], ['uPower', 'Inverters, cable and transformers'], ['uYear', 'One year against the next']];
export const spread = () => { const whole = pick('uKind') !== 'list', s = (whole ? num('uAll') : Math.hypot(...CAUSES.map(([k]) => num(k)))) / 100; return { whole, s, p75: 1 - 0.6745 * s, p90: 1 - 1.2816 * s }; };
export function sheets() {
  const f = S.fig, ready = !!(f && f.pdc), t = k => { if (!ready) return 'Needs a layout'; if (k === '3d') return S.job.E.dig ? 'Raw land, cut and fill, finished' : 'Raw land, finished'; if (k === 'yield') return '5 pages, A4'; const d = deps[k] && deps[k](); return d ? `${d.scale} on ${d.paper}` : ''; };
  $('#sheetCards').innerHTML = CARDS.map(([k, n, , , b]) => { const off = !ready || (k === 'cut' && !S.h); return `<div class="fk-sheet"><div class="fk-thumb" data-thumb="${k}"></div><b>${n}</b><small>${esc(k === 'cut' && ready && !S.h ? 'Needs heights' : t(k))}</small><div class="fk-pills"><span>${esc(number(k))}</span>${b.map(([e, l]) => `<button type="button" class="btn-secondary" data-export="${e}"${off ? ' disabled' : ''}>${l}</button>`).join('')}</div></div>`; }).join(''); $$('[data-export]', $('#fkExportMenu')).forEach(b => { const k = b.dataset.export; b.disabled = !ready && k !== 'kml' && k !== 'geojson'; if (k === 'kml' || k === 'geojson') b.disabled = !S.doc.rings.length; if (k.startsWith('cut') && !S.h) b.disabled = true; }); $('#takeAll').disabled = !ready;
  emit('thumbs'); const u = spread(); $$('[data-u]').forEach(e => { e.hidden = (e.dataset.u === 'whole') !== u.whole; }); $('#uNote').textContent = ready ? `${u.whole ? '' : `Together ${fmt(100 * u.s, 1)}%. `}Three years in four reach ${fmt(f.mwh * u.p75 / 1000)} GWh, nine in ten ${fmt(f.mwh * u.p90 / 1000)}.` : u.whole ? '' : `Together ${fmt(100 * u.s, 1)}%.`;
}
export const wireSheets = () => on('fig change restored data', debounce(sheets, 60));
