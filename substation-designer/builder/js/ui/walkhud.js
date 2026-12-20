/* What the walk shows over the 3D view (view3d.js): a card at the foot of the free area naming
   what the figure faces, with what it can do there (E operate, I details, M size) or, facing
   nothing, the keys; a small map of the yard with the figure on it (a click there takes it
   there); on a touch screen a pad to walk with; and the lengths of the size drawn in the model.
   Only words and boxes: the 3D view decides what they say and where the labels go. */

const ACTS = [['operate', 'E', ''], ['details', 'I', 'Details'], ['dims', 'M', 'Size']];

export function createWalkHud(host, cb) {
  const el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; };
  const root = el('div', 'sdb-walk', host);
  root.hidden = true;
  root.dataset.noAbbr = '';

  // The card
  const card = el('div', 'sdb-walk-card sdb-card', root);
  card.setAttribute('role', 'status');
  card.setAttribute('aria-live', 'polite');
  const what = el('div', 'sdb-walk-what', card);
  const name = el('div', 'sdb-walk-name', what), sub = el('div', 'sdb-walk-sub', what);
  const acts = el('div', 'sdb-walk-acts', card), btn = {};
  for (const [k, key, label] of ACTS) {
    const b = el('button', 'btn-secondary sdb-walk-act', acts);
    b.type = 'button'; b.dataset.act = k;
    b.innerHTML = '<kbd></kbd><span></span>';
    b.firstChild.textContent = key; b.lastChild.textContent = label;
    b.addEventListener('click', () => cb.act(k));
    btn[k] = b;
  }
  const help = el('div', 'sdb-walk-keys', card);
  const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  help.innerHTML = touch
    ? 'Drag the pad to walk, to its edge to run, and drag the view to look round. Walk up to equipment to see what it is.'
    : '<kbd>W A S D</kbd> walk <kbd>Shift</kbd> run <kbd>Space</kbd> jump <kbd>Esc</kbd> leave<span>Walk up to equipment to see what it is.</span>';

  // The map
  const map = el('div', 'sdb-walk-map sdb-card', root);
  map.title = 'The yard from above. Click to go there.';
  const cv = el('canvas', '', map), me = el('span', 'sdb-walk-me', map);
  me.innerHTML = '<svg viewBox="-10 -10 20 20" width="18" height="18" aria-hidden="true"><path d="M0-8 6 7 0 3-6 7z"/></svg>';
  let mapG = null;
  map.addEventListener('click', e => {
    if (!mapG) return;
    const r = cv.getBoundingClientRect();
    cb.teleport((e.clientX - r.left) / r.width * mapG.W, (1 - (e.clientY - r.top) / r.height) * mapG.D);
  });

  // The pad, on a touch screen
  const stick = { x: 0, y: 0, on: false };
  const pad = el('div', 'sdb-walk-stick', root), knob = el('span', '', pad);
  pad.hidden = !touch;
  pad.setAttribute('aria-hidden', 'true');
  let pid = null;
  const push = e => {
    const r = pad.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R;
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    stick.x = x; stick.y = y; stick.on = true;
    knob.style.transform = 'translate(' + (x * R * 0.6).toFixed(1) + 'px,' + (y * R * 0.6).toFixed(1) + 'px)';
  };
  const release = () => { pid = null; stick.x = stick.y = 0; stick.on = false; knob.style.transform = ''; };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pid = e.pointerId; pad.setPointerCapture(pid); push(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === pid) push(e); });
  pad.addEventListener('pointerup', release); pad.addEventListener('pointercancel', release);

  // The lengths of the size, on their own layer over the whole canvas
  const dimLayer = el('div', 'sdb-walk-dims', host);
  dimLayer.hidden = true;
  let dimEls = [];

  let shown = null; // not '' (facing nothing), so the first call draws the keys
  return {
    stick,
    show() { root.hidden = false; dimLayer.hidden = false; },
    hide() { root.hidden = true; dimLayer.hidden = true; release(); },
    // The free area between the panels, in px from each side of the canvas
    frame(ins) {
      root.style.inset = ins.t + 'px ' + ins.r + 'px ' + ins.b + 'px ' + ins.l + 'px';
      // Too narrow for the card beside the map: it goes above it
      root.classList.toggle('is-narrow', host.clientWidth - ins.l - ins.r < 760);
    },
    /* What the figure faces: { name, sub, op ('Open', 'Close' or ''), dims (on or off) }, or null */
    focus(f) {
      const key = f ? [f.name, f.sub, f.op, f.dims].join('|') : '';
      if (key === shown) return;
      shown = key;
      card.classList.toggle('is-idle', !f);
      name.textContent = f ? f.name : '';
      sub.textContent = f ? f.sub : '';
      if (!f) return;
      btn.operate.hidden = !f.op;
      btn.operate.lastChild.textContent = f.op || '';
      btn.dims.setAttribute('aria-pressed', f.dims ? 'true' : 'false');
      btn.dims.classList.toggle('active', !!f.dims);
    },
    /* The map picture ({ w, h, data } from walk.js mapPixels) for grid G */
    map(G, pic) {
      mapG = G;
      const box = 168, k = Math.min(box / G.W, (box * 0.8) / G.D);
      cv.style.width = Math.round(G.W * k) + 'px'; cv.style.height = Math.round(G.D * k) + 'px';
      cv.width = pic.w; cv.height = pic.h;
      cv.getContext('2d').putImageData(new ImageData(pic.data, pic.w, pic.h), 0, 0);
    },
    // The figure on the map at (x, y), looking along the angle a (radians from +x)
    me(x, y, a) {
      if (!mapG) return;
      const w = cv.clientWidth, h = cv.clientHeight;
      me.style.transform = 'translate(' + (x / mapG.W * w).toFixed(1) + 'px,' + ((1 - y / mapG.D) * h).toFixed(1) + 'px) rotate(' + (90 - a * 180 / Math.PI).toFixed(1) + 'deg)';
    },
    dimLabels(texts) {
      for (const e of dimEls) e.remove();
      dimEls = texts.map(t => { const e = el('span', 'sdb-walk-dim', dimLayer); e.textContent = t; return e; });
    },
    // Each label at its point on the canvas (null: out of sight)
    placeDims(pts) {
      pts.forEach((p, i) => {
        const e = dimEls[i];
        if (!e) return;
        e.hidden = !p;
        if (p) e.style.transform = 'translate(' + p[0].toFixed(1) + 'px,' + p[1].toFixed(1) + 'px) translate(-50%,-50%)';
      });
    },
  };
}
