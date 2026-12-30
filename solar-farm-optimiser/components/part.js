/* Solar Farm Site Optimiser: a part page's outline follows the size picked, and saves as DXF. */
import { drawingOf, sizeText, picture, drawingDxf } from './outline.js';
const D = JSON.parse(document.getElementById('partData').textContent), pick = document.getElementById('partPick'), $ = id => document.getElementById(id);
const now = () => drawingOf(D.kind, pick.value);
function show() { const o = now(), p = picture(o); $('partSheet').innerHTML = `<svg class="sfp-draw" viewBox="0 0 ${p.w} ${p.h}" role="img" aria-label="Outline of the ${D.name.toLowerCase()}, ${o.pick}">${p.inner}</svg>`; $('partSize').textContent = sizeText(o); }
pick.addEventListener('change', show); if (pick.selectedIndex > 0) show();          // the page comes with the first size drawn
$('partDxf').addEventListener('click', () => {
  const o = now(), a = document.createElement('a'), url = URL.createObjectURL(new Blob([drawingDxf(o, D.name)], { type: 'image/vnd.dxf' }));
  a.href = url; a.download = `${D.slug}-${o.pick.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-|-$/g, '')}.dxf`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
});
/* A narrow screen shows a piece of the side view: start at the part itself. */
{ const box = document.querySelector('.cmp-place .cmp-scroll'), hi = box && box.querySelector('.is-hi'); if (hi && box.scrollWidth > box.clientWidth) { const a = hi.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollLeft += a.left + a.width / 2 - b.left - b.width / 2; } }
