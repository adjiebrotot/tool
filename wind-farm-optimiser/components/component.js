/* A part page: the reader picks a type or a size, and the outline, the figures and the DXF follow, all from
   shapes.js. The page arrives with its first pick drawn (_build/pages.mjs), so nothing loads before a change. */
const id = document.body.dataset.part, $ = k => document.getElementById(k), picks = [...document.querySelectorAll('[data-pick]')];
const name = document.querySelector('h1').textContent.trim(), msg = $('wpMsg'), note = msg.textContent;
let kept = null;
const load = () => (kept = kept || Promise.all([import('./shapes.js'), id === 'wind-turbine' ? fetch('../../turbines.json').then(r => r.json()).then(j => j.turbines) : []]).catch(e => { kept = null; throw e; }));
const picked = () => Object.fromEntries(picks.map(s => [s.dataset.pick, s.value]));
const say = (t, bad) => { msg.textContent = t; msg.classList.toggle('is-err', !!bad); };

const narrow = () => $('wpDraw').clientWidth < 460; // a phone gets a drawing laid out for it, so its figures stay readable

async function draw() {
  try {
    const [S, cat] = await load(), P = S.PARTS[id], o = picked(); $('wpDraw').innerHTML = S.svg(P.views(o, cat), { label: 'Outline of the ' + name.toLowerCase(), ...(id === 'wind-turbine' ? { w: 430, h: 350 } : narrow() ? { w: 400, h: 430 } : { w: 680, h: 400 }) }); $('wpDims').textContent = P.size(o, cat);
    const c = $('wpCurve'); if (c) { c.querySelector('svg').outerHTML = S.curve(cat.find(t => t.id === o.type)); point = null; } say(note);
  } catch (e) { say('The drawing could not load. Check the connection and pick again.', true); }
}
picks.forEach(s => s.addEventListener('change', draw));
if (narrow() && id !== 'wind-turbine') draw();
// Where the farm is wider than the screen, the part in green is what shows first
const frame = document.querySelector('.wp-frame'), on = frame.querySelector('.pl.is-on'); { const r = on.getBoundingClientRect(), f = frame.getBoundingClientRect(); frame.scrollLeft = r.left + r.width / 2 - f.left - f.width / 2; }

$('wpDxf').addEventListener('click', async e => {
  const b = e.currentTarget; b.setAttribute('aria-busy', 'true');
  try {
    const [S, cat] = await load(), P = S.PARTS[id], o = picked(), file = [id, ...picks.map(s => s.value)].join('-').replace(/[^a-z0-9.-]+/gi, '-') + '.dxf', text = await S.dxf(P.views(o, cat), `${name}, ${P.size(o, cat)}`), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/dxf' })); a.download = file; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    if (window.gtag) window.gtag('event', 'file_download', { file_name: file, file_extension: 'dxf' });
  } catch (err) { say('The DXF could not be made. Check the connection and try again.', true); } finally { b.removeAttribute('aria-busy'); }
});

/* The power at the wind speed under the pointer */
const box = $('wpCurve'); let point = null;
if (box) {
  const read = $('wpRead');
  box.addEventListener('pointermove', async e => {
    const [, cat] = await load(), svg = box.querySelector('svg'), g = svg.querySelector('.wp-at'), r = svg.getBoundingClientRect(), k = 270 / r.width, v = ((e.clientX - r.left) * k - 20) / 228 * 26, t = cat.find(q => q.id === picked().type); if (v < 0 || v > 25) { g.setAttribute('hidden', ''); read.hidden = true; return; }
    const i = Math.max(0, Math.min(t.v.length - 1, Math.round((v - t.v[0]) / 0.25))), kw = v < t.v[0] ? 0 : t.kw[i], at = v < t.v[0] ? Math.round(v * 4) / 4 : t.v[i], X = 20 + at / 26 * 228, Y = 34 + 252 - kw / (t.mw * 1000) * 252; g.removeAttribute('hidden'); g.querySelector('path').setAttribute('transform', `translate(${X} 0)`); const c = g.querySelector('circle'); c.setAttribute('cx', X); c.setAttribute('cy', Y);
    read.hidden = false; read.textContent = `${at.toLocaleString('en-AU', { maximumFractionDigits: 2 })} m/s, ${(kw / 1000).toLocaleString('en-AU', { maximumFractionDigits: 2 })} MW`; point = at;
  });
  box.addEventListener('pointerleave', () => { box.querySelector('.wp-at').setAttribute('hidden', ''); read.hidden = true; });
}
document.getElementById('themeToggle').addEventListener('click', () => document.body.classList.toggle('light'));
