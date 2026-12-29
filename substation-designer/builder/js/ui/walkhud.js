/* What the walk shows over the 3D view (view3d.js): a card at the foot of the free area naming
   what the figure faces (its name and, for a switch, whether it is open, then one line of facts)
   with what it can do there (E operate, M size) or, facing nothing, the keys; over it, a strip to
   go on foot or in a vehicle; a small
   map of the yard in the top corner with the figure on it (a click there takes it there); on a
   touch screen a pad to walk with; and the lengths of the size drawn in the model. Only words and
   boxes: the 3D view decides what they say and where the labels go. */

const ACTS = [['operate', 'E', ''], ['dims', 'M', 'Size']];
const WHO = [['man', 'Person'], ['car', 'Car'], ['truck', 'Truck'], ['ctruck', 'Container truck']];

export function createWalkHud(host, cb) {
  const el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; };
  const root = el('div', 'sdb-walk', host);
  root.hidden = true;
  root.dataset.noAbbr = '';

  // Who goes: the person or a vehicle
  const foot = el('div', 'sdb-walk-foot', root), strip = el('div', 'seg-group sdb-walk-who sdb-card', foot), whoBtn = {};
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', 'Walk or drive');
  strip.dataset.segFit = 'off';
  strip.title = 'V: next';
  for (const [k, label] of WHO) {
    const b = el('button', 'seg-btn', strip);
    b.type = 'button'; b.dataset.figure = k; b.textContent = label;
    // (the focus stays off it: the arrows and Space drive, they do not press it again)
    b.addEventListener('click', () => { b.blur(); cb.ride(k); });
    whoBtn[k] = b;
  }
  let who = 'man';

  // The card
  const card = el('div', 'sdb-walk-card sdb-card', foot);
  card.setAttribute('role', 'status');
  card.setAttribute('aria-live', 'polite');
  const what = el('div', 'sdb-walk-what', card), head = el('div', 'sdb-walk-head', what);
  const name = el('span', 'sdb-walk-name', head), state = el('span', 'sdb-walk-state', head), sub = el('div', 'sdb-walk-sub', what);
  const acts = el('div', 'sdb-walk-acts', card), btn = {};
  for (const [k, key, label] of ACTS) {
    const b = el('button', 'btn-secondary sdb-walk-act', acts);
    b.type = 'button'; b.dataset.act = k;
    b.innerHTML = '<kbd></kbd><span></span>';
    b.firstChild.textContent = key; b.lastChild.textContent = label;
    b.addEventListener('click', () => cb.act(k));
    if (k === 'dims') b.title = 'Draw its length, width and height in the model';
    btn[k] = b;
  }
  // Facing nothing: the keys, and until something has been faced once, what to do
  const help = el('div', 'sdb-walk-keys', card);
  const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const helpFor = walks => {
    help.innerHTML = (touch
      ? walks ? 'Pad: walk, its edge: run.' : 'Pad: drive, its edge: faster.'
      : '<kbd>W A S D</kbd> ' + (walks ? 'walk' : 'drive') + ' <kbd>Shift</kbd> ' + (walks ? 'run' : 'faster') + ' <kbd>Esc</kbd> leave')
      + '<span class="sdb-walk-hint">Face equipment to identify it.</span>';
  };
  helpFor(true);

  // The map
  const map = el('div', 'sdb-walk-map sdb-card', root);
  map.title = 'Jump to a point';
  const cv = el('canvas', '', map), me = el('span', 'sdb-walk-me', map);
  el('span', 'sdb-walk-north', map).textContent = 'N';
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
  let ins = { l: 0, r: 0, t: 0, b: 0 }, dimW = [];
  // The card under the figure (the middle of the canvas), as near as the free area lets it
  const placeCard = () => {
    const free = host.clientWidth - ins.l - ins.r, slack = Math.max(0, (free - Math.max(card.offsetWidth, strip.offsetWidth)) / 2);
    const shift = Math.max(-slack, Math.min(slack, host.clientWidth / 2 - ins.l - free / 2));
    foot.style.transform = shift ? 'translateX(' + shift.toFixed(1) + 'px)' : '';
  };
  return {
    stick,
    // The figure chosen: marked at once, while its model may still be on its way
    who: () => who,
    figure(k) {
      who = k;
      for (const n in whoBtn) { whoBtn[n].classList.toggle('active', n === k); whoBtn[n].setAttribute('aria-pressed', n === k ? 'true' : 'false'); }
      helpFor(k === 'man');
      placeCard();
    },
    show() { root.hidden = false; dimLayer.hidden = false; },
    hide() { root.hidden = true; dimLayer.hidden = true; release(); },
    // The free area between the panels and below the camera's bar, in px from each side of the canvas
    frame(i) {
      ins = i;
      root.style.inset = i.t + 'px ' + i.r + 'px ' + i.b + 'px ' + i.l + 'px';
      placeCard();
    },
    /* What the figure faces: { name, state ('open', 'closed' or ''), sub, op ('Open', 'Close' or ''),
       opTip (what E does there), dims (on or off) }, or null */
    focus(f) {
      const key = f ? [f.name, f.state, f.sub, f.op, f.opTip, f.dims].join('|') : '';
      if (key === shown) return;
      shown = key;
      card.classList.toggle('is-idle', !f);
      if (f) card.classList.add('is-seen');
      queueMicrotask(placeCard);
      name.textContent = f ? f.name : '';
      sub.textContent = f ? f.sub : '';
      state.textContent = f && f.state ? f.state : '';
      state.hidden = !(f && f.state);
      state.classList.toggle('is-open', !!f && f.state === 'open');
      if (!f) return;
      btn.operate.hidden = !f.op;
      btn.operate.lastChild.textContent = f.op || '';
      btn.operate.title = f.opTip || '';
      btn.dims.setAttribute('aria-pressed', f.dims ? 'true' : 'false');
      btn.dims.classList.toggle('active', !!f.dims);
    },
    /* The map picture ({ w, h, data } from walk.js mapPixels) for grid G */
    map(G, pic) {
      mapG = G;
      const box = 150, k = Math.min(box / G.W, box / G.D);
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
      dimW = dimEls.map(e => [e.offsetWidth, e.offsetHeight]);
    },
    // Each label at its point on the canvas (null: out of sight), kept inside the free area
    placeDims(pts) {
      const W = host.clientWidth, H = host.clientHeight;
      pts.forEach((p, i) => {
        const e = dimEls[i];
        if (!e) return;
        e.hidden = !p;
        if (!p) return;
        const [w0, h0] = dimW[i] || [], w = w0 || 60, h = h0 || 20;
        const x = Math.max(ins.l + w / 2 + 4, Math.min(W - ins.r - w / 2 - 4, p[0])), y = Math.max(ins.t + h / 2 + 4, Math.min(H - ins.b - h / 2 - 4, p[1]));
        e.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-50%)';
      });
    },
  };
}
