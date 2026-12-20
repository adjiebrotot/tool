'use strict';
/* ============================================================
   RANDOM PICKER
   Four picking modes sharing one choices list:
     wheel  — spinning wheel, uniform over choices
     dice   — 3D six-sided die (three.js, rigid-body throw), a true 1-in-6 per face
     slot   — 3-reel slot machine, pays out on ~75% of pulls
     galton — bean machine, deliberately NON-uniform (binomial)

   FAIRNESS RULE (wheel / dice / slot): the outcome is picked with
   Math.random() BEFORE any animation starts. The animation is then
   driven to land on that pre-chosen result — it never decides the
   outcome itself.

   NO-WIN RULE (slot / dice): these two modes can come up empty, like the
   machines they imitate.
     slot — SLOT_WIN_CHANCE of pulls land three of a kind and return a
       winner; the rest land a mismatched combination and return
       { noWin: true }. Which choice wins is still uniform: the payout
       roll only decides whether the pull pays at all.
     dice — the die is rolled honestly, every face 1/6. Face f picks
       choice f; with fewer than six choices the faces past the end of
       the list belong to nobody and return { noWin: true }.

   GALTON RULE: no picking upfront. Each row is a genuine fair coin
   flip (Math.random() < 0.5) as the ball falls, so the bin (and the
   distribution across many drops) is a real binomial(rows, 0.5)
   random walk, not a scripted shape.

   3D MODELS: the wheel, slot machine and Galton board are three.js models
   (models3d.js) whenever WebGL is available, with the original 2D versions
   as the fallback. Each scene (the die's too) is built the first time its
   mode is shown, so opening the page pays for one scene, not four. The
   models are driven by the same numbers as the 2D
   versions (wheel angle, reel pixel offset, ball path), so they only show
   an outcome that was already decided. On the 3D board a ball's path ends
   on top of its bin's pile instead of at the bin mouth; the coin flips that
   chose the bin are untouched.

   Every winning pick resolves to { index, name } so the winning line can
   be removed from the list afterwards even when names are duplicated; a
   slot pull that does not pay resolves to { noWin: true } instead.
   ============================================================ */

const $ = id => document.getElementById(id);
const SLOT_ITEM_H = 64; // must match .reel-item height in style.css

function cssVar(name) {
  return getComputedStyle(document.body).getPropertyValue(name).trim();
}
function getPalette() {
  return ['--line-a', '--line-b', '--line-c', '--line-d', '--line-e', '--accent', '--accent2', '--accent3', '--gold']
    .map(cssVar)
    .filter(Boolean);
}
function contrastColor(hex) {
  hex = (hex || '').trim();
  let r, g, b;
  if (/^#([0-9a-f]{3})$/i.test(hex)) {
    const m = hex.slice(1);
    r = parseInt(m[0] + m[0], 16); g = parseInt(m[1] + m[1], 16); b = parseInt(m[2] + m[2], 16);
  } else if (/^#([0-9a-f]{6})$/i.test(hex)) {
    r = parseInt(hex.slice(1, 3), 16); g = parseInt(hex.slice(3, 5), 16); b = parseInt(hex.slice(5, 7), 16);
  } else {
    return '#0b1220';
  }
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6 ? '#15202e' : '#ffffff';
}
function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
function sizeCanvasForDPR(canvas) {
  // The layout size, not getBoundingClientRect: a spun wheel is turned by a CSS
  // rotate, and the box around a turned square is up to 1.41 times wider, which
  // drew every label smaller on the next redraw (a theme flip, say).
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.offsetWidth || rect.width || canvas.width;
  const cssH = canvas.offsetHeight || rect.height || canvas.height;
  const w = Math.max(1, Math.round(cssW * dpr));
  const h = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return { w, h, dpr, cssW, cssH };
}

// ── EASING ───────────────────────────────────────────────────────────────
function smoothstep(t) { return t * t * (3 - 2 * t); }
// Overshoots ~1% just before settling, which is what gives the reels their
// mechanical snap-back at the end of a spin.
function easeOutBackSoft(t) { const c1 = 0.55, c3 = c1 + 1, u = t - 1; return 1 + c3 * u * u * u + c1 * u * u; }

// CSS cubic-bezier() as a function of time, so the 3D wheel eases exactly like the 2D one.
function cubicBezier(x1, y1, x2, y2) {
  const bx = t => 3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t;
  const by = t => 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t;
  const dbx = t => 3 * x1 * (1 - t) * (1 - t) + 6 * (x2 - x1) * t * (1 - t) + 3 * (1 - x2) * t * t;
  return x => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const d = dbx(t);
      if (Math.abs(d) < 1e-6) break;
      t = Math.max(0, Math.min(1, t - (bx(t) - x) / d));
    }
    return by(t);
  };
}
const WHEEL_EASE = cubicBezier(0.12, 0.67, 0.14, 1);
const WHEEL_SPIN_MS = 4800;


// ── STATE ────────────────────────────────────────────────────────────────
let currentMode = 'wheel';
let choices = [];
let animating = false;
let persistApi = null;
let lastPick = null; // { index, name } — drives the "remove from list" action
let gl = null;       // {} when the 3D models are in use (each filled in by model() once shown), null for the 2D versions
let celebrateUntil = 0;
const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
function isLight() { return document.body.classList.contains('light'); }

// ── CHOICES PARSING ─────────────────────────────────────────────────────
function parseChoices() {
  return $('choicesInput').value
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);
}

function updateSidebarUI() {
  $('choiceCount').textContent = choices.length + (choices.length === 1 ? ' choice' : ' choices');
  $('choiceCount').classList.toggle('low', choices.length < 2);
  $('minWarning').classList.toggle('visible', choices.length < 2);

  const diceTab = document.querySelector('.mode-tab[data-mode="dice"]');
  const diceTooMany = choices.length > 6;
  diceTab.classList.toggle('mode-tab-disabled', diceTooMany);
  diceTab.title = diceTooMany ? 'Dice mode supports up to 6 choices only.' : '';
  $('diceWarning').classList.toggle('visible', currentMode === 'dice' && diceTooMany);

  if (currentMode === 'dice' && diceTooMany) {
    setMode('wheel');
    return;
  }
  updateActionAvailability();
}

function updateActionAvailability() {
  const btn = $('actionBtn');
  let disabled = animating;
  if (choices.length < 2) disabled = true;
  if (currentMode === 'dice' && choices.length > 6) disabled = true;
  btn.disabled = disabled;
  $('galtonBatchBtn').disabled = animating || choices.length < 2;
}

// ── MODE SWITCHING ──────────────────────────────────────────────────────
const ACTION_LABEL = { wheel: 'Spin the wheel', dice: 'Roll the dice', slot: 'Pull the lever', galton: 'Drop the ball' };

function setMode(mode) {
  currentMode = mode;
  document.querySelectorAll('.mode-tab').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  document.querySelectorAll('.stage').forEach(s => s.classList.toggle('active', s.id === 'stage-' + mode));
  $('actionBtn').textContent = ACTION_LABEL[mode] || 'Go';
  $('diceWarning').classList.toggle('visible', mode === 'dice' && choices.length > 6);
  hideNoWinFlash();
  updateActionAvailability();
  // Canvases sized while hidden read back as 0, so refresh once visible.
  if (mode === 'dice') { ensureDice(); refreshDice(); }
  if (mode === 'galton') { invalidateGaltonBoard(); drawGaltonBoard(null); }
  if (mode === 'wheel') buildWheel();
  if (mode === 'slot') refreshSlot3D();
  markShareStage();
  kickIdle();
  if (persistApi) persistApi.schedule();
}

/* SHARE / EMBED. The Share menu on the stage card (SharedShare in shared.js)
   links to or embeds the picker on screen, on its own: the stage of the
   current mode carries data-share-chart, so its id (stage-wheel, stage-dice,
   stage-slot, stage-galton) is what an embed or a link names, for good.
   data-share-sig says what the stage shows; an embed waits for it to settle. */
function markShareStage() {
  document.querySelectorAll('.stage').forEach(st => {
    const on = st.id === 'stage-' + currentMode;
    st.toggleAttribute('data-share-chart', on);
    if (on) st.setAttribute('data-share-sig', [currentMode, isLight() ? 'light' : 'dark', choices.length, choices.join('\n')].join('|'));
  });
}

document.querySelectorAll('.mode-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    if (animating) return;
    if (btn.classList.contains('mode-tab-disabled')) return;
    setMode(btn.dataset.mode);
  });
});

// ── 3D MODELS (models3d.js) ─────────────────────────────────────────────
/* When three.js and WebGL are available the wheel, slot machine and Galton
   board are drawn as 3D models; otherwise the 2D versions below are used.
   Either way the outcome is picked by the same code before anything moves. */
function initModels() {
  if (typeof M3D === 'undefined' || !M3D.available()) return null;
  return {};
}

/* An embed builds nothing until its own choices and mode are in (the view
   hook below lets go), so it never builds a scene for the default list
   and then again for the reader's. */
const inEmbed = !!SharedShare.embedded;
let holdModels = inEmbed;

const MODEL_BUILD = {
  wheel: () => M3D.Wheel($('wheel3dCanvas')),
  slot: () => M3D.SlotMachine($('slot3dCanvas')),
  galton: () => M3D.GaltonBoard($('galton3dCanvas'))
};
/* A mode's model, built the first time that mode is on screen. null while
   it is not built yet (there is nothing to update until it is shown) and
   whenever the 2D versions are in use. A model that fails to build switches
   every mode back to 2D, so check gl again after a null. */
function model(name) {
  if (!gl || holdModels) return null;
  if (!gl[name] && currentMode === name) {
    try {
      gl[name] = MODEL_BUILD[name]();
    } catch (e) {
      console.warn('3D models unavailable, using 2D', e);
      gl = null;
      document.body.classList.remove('gl3d');
      return null;
    }
  }
  return gl[name] || null;
}

function sizeModel(model, el) {
  const r = el.getBoundingClientRect();
  if (r.width > 0 && r.height > 0) model.resize(r.width, r.height);
}

function bulbMode(now) {
  if (reduceMotion) return 'still';
  if (now < celebrateUntil) return 'party';
  return animating ? 'fast' : 'idle';
}

// Chasing bulbs and the flapper's wobble keep the wheel and the slot machine
// alive between spins. ~30 fps is plenty for that, and it stops whenever the
// tab is hidden or another mode is showing.
let idleRaf = 0, idleLast = 0;
function idleLoop(now) {
  idleRaf = 0;
  if (!gl || document.hidden || (currentMode !== 'wheel' && currentMode !== 'slot')) return;
  const m = gl[currentMode];
  if (!m) return;
  if (!animating && now - idleLast > 32) {
    const dt = Math.min(0.05, (now - idleLast) / 1000);
    idleLast = now;
    if (currentMode === 'wheel') {
      m.settleFlapper(dt);
      m.tick(now / 1000, bulbMode(now));
    } else {
      m.tick(now, bulbMode(now));
    }
    m.render();
  }
  idleRaf = requestAnimationFrame(idleLoop);
}
function kickIdle() {
  if (gl && !idleRaf && !reduceMotion) idleRaf = requestAnimationFrame(idleLoop);
}
document.addEventListener('visibilitychange', kickIdle);

// ── WHEEL ────────────────────────────────────────────────────────────────
let wheelRotation = 0;

function resetWheelRotation() {
  if (gl && gl.wheel) gl.wheel.setRotation(0);
  const c = $('wheelCanvas');
  c.style.transition = 'none';
  c.style.transform = 'rotate(0deg)';
  wheelRotation = 0;
}

function wheelColors(n) {
  const palette = getPalette();
  return Array.from({ length: n }, (_, i) => palette[i % palette.length] || '#8DBBFF');
}

function buildWheel() {
  const m = model('wheel');
  if (m) {
    sizeModel(m, $('wheel3d'));
    m.setTheme(isLight());
    m.setSegments(choices, wheelColors(choices.length));
    m.setRotation(wheelRotation);
    m.tick(performance.now() / 1000, bulbMode(performance.now()));
    m.render();
    return;
  }
  if (gl) return; // 3D, but the wheel is not on screen yet: it is drawn when it is
  const canvas = $('wheelCanvas');
  const { cssW, cssH } = sizeCanvasForDPR(canvas);
  const dpr = window.devicePixelRatio || 1;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const n = choices.length;
  const cx = cssW / 2, cy = cssH / 2, r = Math.min(cssW, cssH) / 2 - 4;

  if (n === 0) {
    ctx.fillStyle = cssVar('--input-bg') || '#eee';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = cssVar('--muted') || '#888';
    ctx.font = '600 14px "DM Sans", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Add choices to build the wheel', cx, cy);
    return;
  }

  const palette = getPalette();
  const seg = (Math.PI * 2) / n;
  const fontSize = Math.max(11, Math.min(18, 230 / n));
  const maxLen = n <= 8 ? 18 : (n <= 14 ? 12 : 8);

  for (let i = 0; i < n; i++) {
    const start = -Math.PI / 2 + i * seg;
    const end = start + seg;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, start, end);
    ctx.closePath();
    const color = palette[i % palette.length] || '#8DBBFF';
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = cssVar('--panel') || '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    const mid = start + seg / 2;
    ctx.rotate(mid);
    // Flip labels on the left half so they never read upside down.
    const flipped = Math.cos(mid) < 0;
    if (flipped) { ctx.rotate(Math.PI); ctx.textAlign = 'left'; } else { ctx.textAlign = 'right'; }
    ctx.textBaseline = 'middle';
    ctx.fillStyle = contrastColor(color);
    ctx.font = `700 ${fontSize}px "DM Sans", sans-serif`;
    let label = choices[i];
    if (label.length > maxLen) label = label.slice(0, maxLen - 1) + '…';
    ctx.fillText(label, flipped ? -(r - 14) : r - 14, 0);
    ctx.restore();
  }
}

function spinWheel() {
  return new Promise(resolve => {
    const n = choices.length;
    const idx = Math.floor(Math.random() * n); // ← winner chosen first, uniformly
    const result = { index: idx, name: choices[idx] };
    const seg = 360 / n;
    const canvas = $('wheelCanvas');

    const current = ((wheelRotation % 360) + 360) % 360;
    const jitter = (Math.random() * 2 - 1) * (seg * 0.32); // stay inside the segment
    let endMod = (360 - (idx + 0.5) * seg + jitter) % 360;
    if (endMod < 0) endMod += 360;
    let delta = ((endMod - current) % 360 + 360) % 360;
    const spins = 5 + Math.floor(Math.random() * 3); // 5–7 extra full turns
    const total = spins * 360 + delta;
    wheelRotation += total;

    const m = model('wheel');
    if (m) {
      // Same ease and duration as the CSS transition, driven frame by frame so
      // the flapper can react to each peg.
      const from = wheelRotation - total, to = wheelRotation;
      const t0 = performance.now();
      let last = t0;
      const frame = now => {
        const t = Math.max(0, Math.min(1, (now - t0) / WHEEL_SPIN_MS));
        const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
        last = now;
        m.setRotation(t < 1 ? from + total * WHEEL_EASE(t) : to, dt);
        m.tick(now / 1000, bulbMode(now));
        m.render();
        if (t < 1) requestAnimationFrame(frame);
        else resolve(result);
      };
      requestAnimationFrame(frame);
      return;
    }

    canvas.style.transition = 'transform 4800ms cubic-bezier(.12,.67,.14,1)';
    canvas.style.transform = `rotate(${wheelRotation}deg)`;
    canvas.addEventListener('transitionend', function onEnd() {
      canvas.removeEventListener('transitionend', onEnd);
      resolve(result);
    }, { once: true });
  });
}

// ── DICE (three.js) ──────────────────────────────────────────────────────
/* BoxGeometry material order is [+X, -X, +Y, -Y, +Z, -Z].
   Faces are laid out so opposite sides sum to 7, like a real die.

   The die is a 2-unit cube with rounded edges resting on a table at y = 0,
   so its centre sits at y = 1. A roll pops it off the table and a small
   rigid-body simulation (gravity, bounces, friction, tray walls) plays it
   out. The simulation only decides how the throw LOOKS: the face was
   already picked, and the cube's symmetry lets the playback relabel the
   faces mid-air so the pre-chosen face is the one that ends up on top. */
const DIE_FACE_ORDER = [1, 6, 2, 5, 3, 4];
const DIE_EDGE_R = 0.25;            // edge and corner rounding radius
const DIE_CORE = 1 - DIE_EDGE_R;    // half-size of the cube the rounding wraps
const DIE_LOOK = { x: 0, y: 1.1, z: 0.4 };
const DIE_SIM = {
  dt: 1 / 240, g: 34, restitution: 0.42, friction: 0.5,
  invMass: 1, invInertia: 1.5,      // solid cube of side 2: I = m·s²/6 = 2/3
  maxTime: 4.5
};
const UP = { x: 0, y: 1, z: 0 };
let FACE_NORMAL = null; // built after THREE loads
let TEXT_UP = null;     // per face: the direction the writing reads "up", in the die's own frame
let DIE_CORNERS = null;
let three = null;

/* Each face carries one choice, painted on, in place of pips. Face f holds
   choice f; faces past the end of the list read "Nobody", the rolls that
   pick no one. */
const DIE_BLANK = 'Nobody';
function dieFaceLabel(face) {
  return face <= Math.min(choices.length, 6) ? choices[face - 1] : null;
}

function themeDieColors() {
  return {
    body: '#f6f2e9',                          // ivory acetate
    ink: '#c8121c',                           // casino red
    blank: '#5d6470',                         // slate, for the faces that pick nobody
    shadow: document.body.classList.contains('light') ? 0.75 : 1
  };
}

// Lays the label out inside the flat part of a face, at canvas size S.
function layoutDieLabel(g, S, label) {
  const text = label == null ? DIE_BLANK : label;
  const fit = M3D.wrapLabel(g, text, S * 0.72, Math.round(S * 0.26), Math.round(S * 0.075), 3, 800, '"DM Sans", sans-serif');
  return { lines: fit.lines, px: fit.px, lh: fit.px * 1.06 };
}
function drawDieLabel(g, S, lay, fill) {
  g.font = `800 ${lay.px}px "DM Sans", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = fill;
  lay.lines.forEach((ln, i) => g.fillText(ln, S / 2, S / 2 + (i - (lay.lines.length - 1) / 2) * lay.lh));
}
function dieCanvas(S) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  return c;
}

// Colour map: an ivory face with the label painted on, a faint dark lip
// round the paint so it reads as printed rather than floating.
function makeFaceTexture(lay, blank, col) {
  const S = 512;
  const c = dieCanvas(S);
  const g = c.getContext('2d');
  g.fillStyle = col.body;
  g.fillRect(0, 0, S, S);
  g.save();
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(90,60,40,0.22)';
  g.lineWidth = S * 0.012;
  g.font = `800 ${lay.px}px "DM Sans", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  lay.lines.forEach((ln, i) => g.strokeText(ln, S / 2, S / 2 + (i - (lay.lines.length - 1) / 2) * lay.lh));
  g.restore();
  drawDieLabel(g, S, lay, blank ? col.blank : col.ink);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
  return tex;
}

function makeShadowTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.45, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(c);
}

let dieFaceKey = '';
function applyDieTextures(force) {
  if (!three) return;
  const col = themeDieColors();
  const labels = DIE_FACE_ORDER.map(dieFaceLabel);
  const key = JSON.stringify([labels, col]);
  if (!force && key === dieFaceKey) return;
  dieFaceKey = key;
  if (Array.isArray(three.die.material)) {
    three.die.material.forEach(m => {
      if (m.map) m.map.dispose();
      m.dispose();
    });
  }
  const measure = dieCanvas(8).getContext('2d');
  three.die.material = labels.map(label => {
    const lay = layoutDieLabel(measure, 512, label);
    return new THREE.MeshStandardMaterial({
      map: makeFaceTexture(lay, label == null, col),
      roughness: 0.3,
      metalness: 0
    });
  });
  three.shadowK = col.shadow;
  updateDieShadow();
}

/* Reads the writing direction of each face off the geometry's UVs: the
   average direction in which v (texture up) increases across the face. */
function faceTextUp(geo) {
  const pos = geo.attributes.position, uv = geo.attributes.uv, index = geo.index;
  const out = {};
  geo.groups.forEach((grp, m) => {
    const face = DIE_FACE_ORDER[m];
    const ids = new Set();
    for (let i = grp.start; i < grp.start + grp.count; i++) ids.add(index.getX(i));
    let vMean = 0;
    const pMean = new THREE.Vector3();
    ids.forEach(i => { vMean += uv.getY(i); pMean.x += pos.getX(i); pMean.y += pos.getY(i); pMean.z += pos.getZ(i); });
    vMean /= ids.size; pMean.divideScalar(ids.size);
    const dir = new THREE.Vector3();
    ids.forEach(i => {
      const w = uv.getY(i) - vMean;
      dir.x += w * (pos.getX(i) - pMean.x); dir.y += w * (pos.getY(i) - pMean.y); dir.z += w * (pos.getZ(i) - pMean.z);
    });
    const n = FACE_NORMAL[face];
    out[face] = dir.addScaledVector(n, -dir.dot(n)).normalize();
  });
  return out;
}

// Built the first time the dice are shown (see setMode).
let diceTried = false;
function ensureDice() {
  if (diceTried || holdModels) return;
  diceTried = true;
  three = initThree();
  applyDieTextures(true);
}

function initThree() {
  if (typeof THREE === 'undefined' || typeof M3D === 'undefined' || !M3D.available()) {
    $('diceFallback').hidden = false;
    $('diceCanvas').style.display = 'none';
    return null;
  }
  FACE_NORMAL = {
    1: new THREE.Vector3(1, 0, 0), 6: new THREE.Vector3(-1, 0, 0),
    2: new THREE.Vector3(0, 1, 0), 5: new THREE.Vector3(0, -1, 0),
    3: new THREE.Vector3(0, 0, 1), 4: new THREE.Vector3(0, 0, -1)
  };
  DIE_CORNERS = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    DIE_CORNERS.push(new THREE.Vector3(sx, sy, sz).multiplyScalar(DIE_CORE));
  }

  const canvas = $('diceCanvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.environment = M3D.studioEnvironment(renderer);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 7.4, 8.6);
  camera.lookAt(DIE_LOOK.x, DIE_LOOK.y, DIE_LOOK.z);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 0.25));
  const key = new THREE.DirectionalLight(0xfff6ea, 1.1);
  key.position.set(4, 10, 5);
  scene.add(key);

  const dieGeo = M3D.roundedBox(2, 2, 2, DIE_EDGE_R, 4);
  TEXT_UP = faceTextUp(dieGeo);
  const die = new THREE.Mesh(dieGeo, []);
  die.position.y = 1;
  // Face 2 on top, its writing turned a little off square so it reads naturally.
  const up2 = TEXT_UP[2];
  if (up2) die.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-0.3, -1) - Math.atan2(up2.x, up2.z));
  scene.add(die);

  // Soft painted shadow under the die (no shadow map: it is the one shadow
  // the table needs, and a shadow map costs a depth pass every frame).
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 3.8),
    new THREE.MeshBasicMaterial({ map: makeShadowTexture(), transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  scene.add(shadow);

  return { renderer, scene, camera, die, shadow, shadowK: 1, rolling: false };
}

/* Tray the die is allowed to roam: the patch of table the camera sees,
   less a margin so a tumbling die never clips the canvas edge. */
function dieTrayBounds() {
  const cam = three.camera;
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1); // die-centre height
  const hit = new THREE.Vector3();
  const at = (x, y) => {
    ray.setFromCamera(new THREE.Vector2(x, y), cam);
    return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null;
  };
  const side = at(1, 0), near = at(0, -1), far = at(0, 0.4);
  const bx = side ? Math.max(0.6, Math.abs(side.x) - 1.7) : 1;
  const zNear = near ? Math.max(0.3, near.z - 1.6) : 0.8;
  const zFar = far ? Math.min(-0.3, far.z + 1.6) : -0.8;
  return { bx, zNear, zFar };
}

function refreshDice() {
  if (!three) return;
  const wrap = $('diceScene');
  const w = wrap.clientWidth || 340;
  const h = wrap.clientHeight || 300;
  three.renderer.setSize(w, h, false);
  three.camera.aspect = w / h;
  three.camera.updateProjectionMatrix();
  if (!three.rolling) {
    // A narrower stage can leave the resting die outside the new tray.
    const b = dieTrayBounds();
    three.die.position.x = Math.max(-b.bx, Math.min(b.bx, three.die.position.x));
    three.die.position.z = Math.max(b.zFar, Math.min(b.zNear, three.die.position.z));
    updateDieShadow();
  }
  three.renderer.render(three.scene, three.camera);
}

/* The legend is the face map, so it always shows all six faces: the ones
   past the end of the list are the rolls that pick nobody. */
function buildDiceLegend() {
  const el = $('diceLegend');
  el.innerHTML = '';
  const n = Math.min(choices.length, 6);
  for (let f = 1; f <= 6; f++) {
    const mapped = f <= n;
    const item = document.createElement('span');
    item.className = 'leg-item' + (mapped ? '' : ' leg-empty');
    item.dataset.face = String(f);
    item.textContent = mapped ? choices[f - 1] : DIE_BLANK;
    el.appendChild(item);
  }
  const odds = $('diceOdds');
  if (odds) {
    odds.textContent = n >= 6
      ? 'All six faces hold a choice, so every roll picks someone.'
      : `${n} of the 6 faces hold a choice, so ${6 - n} in 6 rolls pick nobody.`;
  }
}

// Contact shadow follows the die and fades as it lifts off the table.
function updateDieShadow() {
  if (!three || !three.shadow) return;
  const p = three.die.position;
  const k = Math.max(0, Math.min(1, 1 - (p.y - 1) / 2.2));
  three.shadow.position.x = p.x;
  three.shadow.position.z = p.z;
  three.shadow.scale.setScalar(0.8 + 0.5 * (1 - k));
  three.shadow.material.opacity = (0.15 + 0.85 * k) * three.shadowK;
}

/* Rigid-body throw of a rounded cube. Collision uses the eight corner
   spheres (centre at ±DIE_CORE, radius DIE_EDGE_R), which is exact for a
   rounded cube against flat planes. Contacts are solved with sequential
   impulses: restitution on the normal, Coulomb friction on the tangent. */
function simulateDieThrow(p0, q0, v0, w0, bounds) {
  const S = DIE_SIM, dt = S.dt;
  const p = p0.clone(), q = q0.clone(), v = v0.clone(), w = w0.clone();
  const planes = [
    { n: new THREE.Vector3(0, 1, 0), d: 0 },
    { n: new THREE.Vector3(-1, 0, 0), d: bounds.bx + 1 },
    { n: new THREE.Vector3(1, 0, 0), d: bounds.bx + 1 },
    { n: new THREE.Vector3(0, 0, -1), d: bounds.zNear + 1 },
    { n: new THREE.Vector3(0, 0, 1), d: -bounds.zFar + 1 }
  ];
  const frames = [];
  const wc = new THREE.Vector3(), r = new THREE.Vector3(), vp = new THREE.Vector3();
  const tmp = new THREE.Vector3(), J = new THREE.Vector3(), spin = new THREE.Quaternion();
  const velAt = (rr, out) => out.crossVectors(w, rr).add(v);
  const applyImpulse = (rr, imp) => {
    v.addScaledVector(imp, S.invMass);
    w.addScaledVector(tmp.crossVectors(rr, imp), S.invInertia);
  };
  let still = 0, settled = false;
  const steps = Math.round(S.maxTime / dt);
  for (let step = 0; step < steps; step++) {
    v.y -= S.g * dt;
    p.addScaledVector(v, dt);
    spin.set(w.x, w.y, w.z, 0).multiply(q);
    q.set(q.x + 0.5 * dt * spin.x, q.y + 0.5 * dt * spin.y, q.z + 0.5 * dt * spin.z, q.w + 0.5 * dt * spin.w).normalize();

    const contacts = [];
    let onFloor = false;
    for (const pl of planes) {
      let deepest = 0;
      for (const corner of DIE_CORNERS) {
        wc.copy(corner).applyQuaternion(q).add(p);
        const gap = pl.n.dot(wc) + pl.d - DIE_EDGE_R;
        if (gap >= 0.002) continue;
        deepest = Math.min(deepest, gap);
        const rr = wc.clone().addScaledVector(pl.n, -DIE_EDGE_R).sub(p);
        const vn0 = velAt(rr, vp).dot(pl.n);
        const rn = tmp.crossVectors(rr, pl.n);
        contacts.push({
          r: rr, n: pl.n, jn: 0, jt: new THREE.Vector3(),
          kn: S.invMass + S.invInertia * rn.lengthSq(),
          target: vn0 < -2.2 ? -S.restitution * vn0 : 0
        });
        if (pl.n.y === 1) onFloor = true;
      }
      if (deepest < 0) p.addScaledVector(pl.n, -deepest * 0.6);
    }
    for (let it = 0; it < 10; it++) {
      for (const c of contacts) {
        velAt(c.r, vp);
        const jn = Math.max(0, c.jn + (c.target - vp.dot(c.n)) / c.kn);
        J.copy(c.n).multiplyScalar(jn - c.jn);
        c.jn = jn;
        applyImpulse(c.r, J);

        velAt(c.r, vp);
        const vt = vp.addScaledVector(c.n, -vp.dot(c.n));
        const speed = vt.length();
        if (speed < 1e-6) continue;
        const t = vt.divideScalar(speed);
        const kt = S.invMass + S.invInertia * tmp.crossVectors(c.r, t).lengthSq();
        const jt = c.jt.clone().addScaledVector(t, -speed / kt);
        const maxF = S.friction * c.jn;
        if (jt.length() > maxF) jt.setLength(maxF);
        J.subVectors(jt, c.jt);
        c.jt.copy(jt);
        applyImpulse(c.r, J);
      }
    }
    if (onFloor) {
      // Rolling resistance and felt drag: what finally stops a real die.
      w.multiplyScalar(1 - 2.2 * dt);
      v.x *= 1 - 1.2 * dt; v.z *= 1 - 1.2 * dt;
    }
    frames.push({ p: p.clone(), q: q.clone(), onFloor });
    if (onFloor && v.lengthSq() < 0.02 && w.lengthSq() < 0.03) still++;
    else still = 0;
    if (still > 24) { settled = true; break; }
  }
  // Which body axis ended up pointing at the ceiling.
  const qInv = q.clone().invert();
  const upBody = new THREE.Vector3(0, 1, 0).applyQuaternion(qInv);
  let best = null, bestDot = -2;
  for (const f of [1, 2, 3, 4, 5, 6]) {
    const dot = FACE_NORMAL[f].dot(upBody);
    if (dot > bestDot) { bestDot = dot; best = f; }
  }
  return { frames, settled, topFace: best, tilt: Math.acos(Math.min(1, bestDot)) };
}

// How far (in screen units) the tumbling die's bounding sphere pokes past the canvas.
function dieOffscreen(frames) {
  const cam = three.camera, v = new THREE.Vector3();
  const reach = DIE_CORE * Math.sqrt(3) + DIE_EDGE_R;
  let spill = 0;
  for (let i = 0; i < frames.length; i += 6) {
    const p = frames[i].p;
    for (const [dx, dy] of [[reach, 0], [-reach, 0], [0, reach], [0, -reach]]) {
      v.set(p.x + dx, p.y + dy, p.z).project(cam);
      spill = Math.max(spill, Math.abs(v.x) - 0.97, Math.abs(v.y) - 0.97);
    }
  }
  return spill;
}

/* The body-frame rotation the playback eases in while the die is in the
   air, and the window it has to do it in (no contact, clear of the table). */
function planDieThrow(bounds) {
  const die = three.die;
  const p0 = die.position.clone();
  p0.y = 1;
  let chosen = null;
  for (let attempt = 0; attempt < 24; attempt++) {
    // Aim for a random spot in the middle of the tray, so rolls wander but stay in view.
    const tx = (Math.random() * 2 - 1) * bounds.bx * 0.6;
    const tz = (bounds.zNear + bounds.zFar) / 2 + (Math.random() * 2 - 1) * (bounds.zNear - bounds.zFar) * 0.25;
    const v0 = new THREE.Vector3((tx - p0.x) * 1.1, 8.5 + Math.random() * 1.8, (tz - p0.z) * 1.1);
    const w0 = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1)
      .normalize().multiplyScalar(13 + Math.random() * 9);
    const sim = simulateDieThrow(p0, die.quaternion, v0, w0, bounds);
    // First airborne arc: the frames between leaving the table and landing again.
    let a = -1, b = -1;
    for (let i = 0; i < sim.frames.length; i++) {
      const f = sim.frames[i];
      if (a < 0 && !f.onFloor && f.p.y > 1.65) a = i;
      else if (a >= 0 && (f.onFloor || f.p.y < 1.65)) { b = i; break; }
    }
    sim.window = [a, b];
    const spill = dieOffscreen(sim.frames);
    const ok = sim.settled && sim.tilt < 0.06 && a >= 0 && b - a > 24 && spill === 0;
    const score = (sim.settled ? 0 : 10) + sim.tilt * 20 + (a >= 0 && b - a > 24 ? 0 : 5) + spill * 30;
    if (!chosen || score < chosen.score) chosen = Object.assign(sim, { score });
    if (ok) break;
  }
  return chosen;
}

function rollDice() {
  return new Promise(resolve => {
    const n = Math.min(choices.length, 6);
    const face = 1 + Math.floor(Math.random() * 6); // ← an honest d6, every face 1/6
    const idx = face <= n ? face - 1 : -1;          // faces past the list belong to nobody
    const result = idx >= 0 ? { index: idx, name: choices[idx] } : { noWin: true, face };
    if (!three) { resolve(result); return; }

    document.querySelectorAll('#diceLegend .leg-item').forEach(el => el.classList.remove('hit'));
    const die = three.die;
    const sim = planDieThrow(dieTrayBounds());
    const frames = sim.frames;
    // A cube looks the same after any of its 24 symmetry rotations, so the
    // simulated throw can carry any face to the top. relabel maps the chosen
    // face's normal onto the one the simulation left facing up. Four such
    // rotations exist (a quarter turn apart about that face); take the one
    // that leaves the writing reading upright from where the player sits.
    const last = frames[frames.length - 1];
    const Y = new THREE.Vector3(0, 1, 0);
    const away = new THREE.Vector3(last.p.x - three.camera.position.x, 0, last.p.z - three.camera.position.z).normalize();
    const toTop = new THREE.Quaternion().setFromUnitVectors(FACE_NORMAL[face], FACE_NORMAL[sim.topFace]);
    let relabel = null, bestUp = -2;
    for (let k = 0; k < 4; k++) {
      const cand = toTop.clone().multiply(new THREE.Quaternion().setFromAxisAngle(FACE_NORMAL[face], k * Math.PI / 2));
      const qEnd = last.q.clone().multiply(cand);
      const lv = new THREE.Quaternion().setFromUnitVectors(FACE_NORMAL[face].clone().applyQuaternion(qEnd), Y);
      const up = TEXT_UP[face].clone().applyQuaternion(qEnd).applyQuaternion(lv).dot(away);
      if (up > bestUp) { bestUp = up; relabel = cand; }
    }
    const [wa, wb] = sim.window;
    const qLast = last.q.clone().multiply(relabel);
    // Whatever tilt is left once the simulation stops, levelled over the last frames.
    const level = new THREE.Quaternion().setFromUnitVectors(
      FACE_NORMAL[face].clone().applyQuaternion(qLast), new THREE.Vector3(0, 1, 0));
    const settleFrames = Math.min(frames.length - 1, 60);
    const ident = new THREE.Quaternion(), qRel = new THREE.Quaternion(), qLev = new THREE.Quaternion();
    const dur = frames.length * DIE_SIM.dt * 1000;
    three.rolling = true;
    const t0 = performance.now();

    function frame(now) {
      const i = Math.max(0, Math.min(frames.length - 1, Math.floor((now - t0) / (DIE_SIM.dt * 1000))));
      const f = frames[i];
      const s = wa < 0 ? (i >= frames.length - 1 ? 1 : 0) : smoothstep(Math.max(0, Math.min(1, (i - wa) / Math.max(1, wb - wa))));
      qRel.copy(ident).slerp(relabel, s);
      die.quaternion.copy(f.q).multiply(qRel);
      die.position.copy(f.p);
      const e = Math.max(0, (i - (frames.length - 1 - settleFrames)) / settleFrames);
      if (e > 0) {
        qLev.copy(ident).slerp(level, smoothstep(e));
        die.quaternion.premultiply(qLev);
        die.position.y += (1 - die.position.y) * smoothstep(e);
      }
      updateDieShadow();
      three.renderer.render(three.scene, three.camera);
      if (now - t0 < dur) requestAnimationFrame(frame);
      else {
        die.quaternion.copy(qLast).premultiply(level);
        die.position.set(last.p.x, 1, last.p.z);
        updateDieShadow();
        three.renderer.render(three.scene, three.camera);
        three.rolling = false;
        document.querySelectorAll('#diceLegend .leg-item').forEach(el => {
          el.classList.toggle('hit', el.dataset.face === String(face));
        });
        resolve(result);
      }
    }
    requestAnimationFrame(frame);
  });
}

// ── SLOT MACHINE ─────────────────────────────────────────────────────────
/* Reels are driven by one requestAnimationFrame loop: accelerate, cruise
   with a motion blur, then decelerate onto a position computed from the
   pre-chosen winner. */
const SLOT_V_MAX = 2900;  // px/s
const SLOT_ACCEL = 11000; // px/s²
const slotReels = [];

function shuffledIndices(n) {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* PAYOUT ODDS. 75/25 is the balance point: a quarter of pulls coming up empty
   is often enough that the machine feels like a machine and a win feels earned,
   while still resolving most decisions on the first pull. 80/20 makes losses
   forgettable; 70/30 starts to feel like the tool is stalling you. */
const SLOT_WIN_CHANCE = 0.75;
const SLOT_NEAR_MISS_SHARE = 0.6; // of the no-win pulls, how many show two of a kind
const SLOT_LAST_REEL_ODD = 0.7;   // of those near misses, how many break on reel 3

// Choice indices grouped by the text they display. A losing payline has to look
// wrong on screen, not just differ by index, and duplicate lines are allowed.
function nameGroups() {
  const groups = new Map();
  choices.forEach((c, i) => {
    if (!groups.has(c)) groups.set(c, []);
    groups.get(c).push(i);
  });
  return [...groups.values()];
}

function pickFrom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

/* Decides the pull before the reels move: either a winning choice index, or the
   three indices the reels should land on for a combination that does not pay. */
function planSlotPull() {
  const winner = { win: true, index: Math.floor(Math.random() * choices.length) };
  if (Math.random() < SLOT_WIN_CHANCE) return winner;

  const groups = nameGroups();
  // With fewer than two distinct labels every payline reads as three of a kind,
  // so a "no match" would just look broken. Pay out instead.
  if (groups.length < 2) return winner;

  const pool = shuffledIndices(groups.length).map(g => groups[g]);
  if (groups.length < 3 || Math.random() < SLOT_NEAR_MISS_SHARE) {
    // Near miss: two of a kind, the odd symbol usually on the last reel to stop.
    const pair = pickFrom(pool[0]);
    const odd = pickFrom(pool[1]);
    const combo = [pair, pair, pair];
    combo[Math.random() < SLOT_LAST_REEL_ODD ? 2 : Math.floor(Math.random() * 2)] = odd;
    return { win: false, combo };
  }
  return { win: false, combo: [pickFrom(pool[0]), pickFrom(pool[1]), pickFrom(pool[2])] };
}

function initSlotReels() {
  for (let r = 0; r < 3; r++) {
    slotReels[r] = {
      i: r,
      el: $('reel' + r),
      strip: document.querySelector('#reel' + r + ' .reel-strip'),
      pos: 0, vel: 0, loopLen: 0, state: 'idle', order: [],
      from: 0, to: 0, t0: 0, stopDelay: 0, stopDur: 0
    };
  }
}

function applyReel(R) {
  const off = R.loopLen ? -(((R.pos % R.loopLen) + R.loopLen) % R.loopLen) : 0;
  R.strip.style.transform = `translate3d(0,${off}px,0)`;
  const b = Math.min(7, Math.abs(R.vel) / 420);
  R.strip.style.filter = b > 0.25 ? `blur(${b.toFixed(2)}px)` : 'none';
  if (gl && gl.slot) gl.slot.setReel(R.i, R.pos, SLOT_ITEM_H, Math.abs(R.vel));
}

// Symbol colours follow the name, so duplicate lines print identically.
function slotSymbolColor(name) {
  const palette = getPalette();
  const hex = palette[Math.max(0, choices.indexOf(name)) % palette.length] || '#1b3a7a';
  return M3D.shade(hex, -0.42);
}

/* The 3D reels print each reel's order round a cylinder, repeated until there
   are enough symbols for a proper drum. The repeat count is a whole number,
   so slot k on the drum still shows R.order[k mod n]. */
function buildSlotReels3D() {
  const n = choices.length;
  const lists = slotReels.map(R => {
    if (!n) return Array.from({ length: M3D.REEL_MIN_SYMBOLS }, () => ({ label: '—', color: '#555' }));
    const reps = Math.max(1, Math.ceil(M3D.REEL_MIN_SYMBOLS / n));
    const list = [];
    for (let k = 0; k < n * reps; k++) {
      const name = choices[R.order[k % n]];
      list.push({ label: name, color: slotSymbolColor(name) });
    }
    return list;
  });
  gl.slot.setReels(lists);
  slotReels.forEach(applyReel);
  refreshSlot3D();
}

function refreshSlot3D() {
  if (!gl || currentMode !== 'slot') return;
  const fresh = !gl.slot;
  const m = model('slot');
  if (!m) return;
  if (fresh) { buildSlotReels3D(); return; } // prints the reels, then comes back here
  sizeModel(m, $('slot3d'));
  m.setTheme(isLight());
  m.tick(performance.now(), bulbMode(performance.now()));
  m.render();
}

function buildSlotStrips() {
  const n = choices.length;
  slotReels.forEach((R, i) => {
    R.strip.innerHTML = '';
    R.vel = 0;
    R.state = 'idle';
    if (n === 0) {
      R.loopLen = 0;
      const d = document.createElement('div');
      d.className = 'reel-item'; d.textContent = '—';
      R.strip.appendChild(d);
      applyReel(R);
      return;
    }
    // Each reel gets its own symbol order so the three columns do not read as
    // one duplicated strip. R.order[j] is the choice index shown at strip slot j.
    R.order = shuffledIndices(n);
    const reps = Math.max(2, Math.ceil((n + 6) / n) + 1);
    for (let k = 0; k < reps; k++) {
      for (let j = 0; j < n; j++) {
        const d = document.createElement('div');
        d.className = 'reel-item';
        d.textContent = choices[R.order[j]];
        R.strip.appendChild(d);
      }
    }
    R.loopLen = n * SLOT_ITEM_H;
    R.pos = ((i * 2 + 1) * SLOT_ITEM_H) % R.loopLen; // stagger the idle offsets
    applyReel(R);
  });
  if (gl && gl.slot) buildSlotReels3D();
}

function pullLever() {
  const lever = $('slotLever');
  if (gl && gl.slot) gl.slot.pull(performance.now());
  lever.classList.add('pulled');
  setTimeout(() => lever.classList.remove('pulled'), 210);
}

function spinSlot() {
  return new Promise(resolve => {
    const n = choices.length;
    const plan = planSlotPull(); // ← outcome chosen first, before anything moves
    const combo = plan.win ? [plan.index, plan.index, plan.index] : plan.combo;
    const result = plan.win ? { index: plan.index, name: choices[plan.index] } : { noWin: true };
    // Strip slot j sits on the payline when (pos mod loopLen) === (j - 1) * itemH,
    // so each reel stops at the slot where its own order holds its target symbol.
    slotReels.forEach((R, i) => {
      const j = Math.max(0, R.order.indexOf(combo[i]));
      R.targetMod = (((j - 1) % n) + n) % n * SLOT_ITEM_H;
    });

    pullLever();

    const stopDelays = [1100, 1600, 2100];
    const stopDurs = [780, 840, 920];
    const t0 = performance.now();
    let last = t0, done = 0;

    slotReels.forEach((R, i) => {
      R.state = 'accel';
      R.vel = 0;
      R.stopDelay = stopDelays[i];
      R.stopDur = stopDurs[i];
    });

    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const elapsed = now - t0;

      slotReels.forEach(R => {
        if (R.state === 'accel') {
          R.vel = Math.min(SLOT_V_MAX, R.vel + SLOT_ACCEL * dt);
          R.pos += R.vel * dt;
          if (R.vel >= SLOT_V_MAX) R.state = 'cruise';
        } else if (R.state === 'cruise') {
          R.pos += R.vel * dt;
          if (elapsed >= R.stopDelay) {
            const cur = R.pos;
            let P = Math.ceil(cur / R.loopLen) * R.loopLen + 2 * R.loopLen + R.targetMod;
            const minTravel = R.vel * (R.stopDur / 1000) * 0.55;
            while (P < cur + minTravel) P += R.loopLen;
            R.from = cur; R.to = P; R.t0 = now; R.state = 'stopping';
          }
        } else if (R.state === 'stopping') {
          const t = Math.min(1, (now - R.t0) / R.stopDur);
          const prev = R.pos;
          R.pos = R.from + (R.to - R.from) * easeOutBackSoft(t);
          R.vel = (R.pos - prev) / Math.max(dt, 1e-4);
          if (t >= 1) {
            R.pos = R.to; R.vel = 0; R.state = 'done';
            R.el.classList.add('landed');
            if (gl && gl.slot) gl.slot.flashReel(R.i, now);
            setTimeout(() => R.el.classList.remove('landed'), 300);
            done++;
          }
        }
        applyReel(R);
      });
      if (gl && gl.slot) { gl.slot.tick(now, bulbMode(now)); gl.slot.render(); }

      if (done < 3) requestAnimationFrame(frame);
      else resolve(result);
    }
    requestAnimationFrame(frame);
  });
}

$('slotLever').addEventListener('click', () => { if (currentMode === 'slot') onAction(); });
// On the 3D machine the lever is part of the model: clicking it pulls.
$('slot3dCanvas').addEventListener('click', e => {
  if (gl && gl.slot && currentMode === 'slot' && gl.slot.hitsLever(e.clientX, e.clientY)) onAction();
});
$('slot3dCanvas').addEventListener('mousemove', e => {
  if (!gl || !gl.slot) return;
  $('slot3dCanvas').style.cursor = !animating && gl.slot.hitsLever(e.clientX, e.clientY) ? 'pointer' : '';
});
$('slotLever').addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && currentMode === 'slot') { e.preventDefault(); onAction(); }
});

// ── GALTON BOARD ─────────────────────────────────────────────────────────
let galtonCounts = [];
let lastGaltonKey = '';
let boardCanvas = null;
let boardDirty = true;
let galtonSkip = false; // set by the skip button to fast forward a falling ball

function invalidateGaltonBoard() { boardDirty = true; }

function galtonLayout() {
  if (gl) return galtonLayout3D();
  const canvas = $('galtonCanvas');
  const rect = canvas.getBoundingClientRect();
  const cssW = rect.width || 560;
  const cssH = rect.height || (cssW * 360 / 560);
  const rows = Math.max(1, choices.length - 1);
  const marginTop = 26;
  const marginBottom = 90;
  const boardH = Math.max(40, cssH - marginTop - marginBottom);
  const stepY = boardH / rows;
  const usableW = cssW - 50;
  const slot = usableW / rows;
  const centerX = cssW / 2;
  return {
    cssW, cssH, rows, marginTop, stepY, slot, centerX,
    pegX(r, s) { return centerX + (s - r / 2) * slot; },
    pegRowY(r) { return marginTop + r * stepY; },
    binTopY: marginTop + boardH + 24
  };
}

/* The 3D board keeps the same px coordinate system but leaves room for a
   hopper at the top, deeper bins for the balls to pile up in, and a name
   plate, and sizes the bins so all of them sit inside the frame. */
function galtonLayout3D() {
  const rect = $('galton3dCanvas').getBoundingClientRect();
  const cssW = rect.width || 560;
  const cssH = rect.height || (cssW * 440 / 560);
  const rows = Math.max(1, choices.length - 1);
  const marginTop = 58;
  const plateH = rows + 1 > 8 ? 64 : 48;
  const binBottomY = cssH - 12 - plateH;
  const binTopY = binBottomY - Math.max(46, cssH * 0.27);
  const boardH = Math.max(30, binTopY - 20 - marginTop);
  const stepY = boardH / rows;
  const slot = Math.min((cssW - 40) / (rows + 1), stepY * 2.4);
  const centerX = cssW / 2;
  return {
    cssW, cssH, rows, marginTop, stepY, slot, centerX, binTopY, binBottomY,
    valid: choices.length >= 2,
    pegX(r, s) { return centerX + (s - r / 2) * slot; },
    pegRowY(r) { return marginTop + r * stepY; }
  };
}

let galtonBoardKey = '';
function renderGalton3D(balls) {
  const canvas = $('galton3dCanvas');
  const rect = canvas.getBoundingClientRect();
  if (!rect.width) return;
  const m = model('galton');
  if (!m) return;
  m.resize(rect.width, rect.height);
  if (boardDirty) {
    const layout = galtonLayout3D();
    const key = [Math.round(layout.cssW), Math.round(layout.cssH), layout.rows, layout.valid, isLight()].join(':');
    if (key !== galtonBoardKey) { galtonBoardKey = key; m.build(layout, isLight()); }
    m.setCounts(galtonCounts, choices);
    boardDirty = false;
  }
  const list = !balls ? [] : (Array.isArray(balls) ? balls : [balls]);
  m.setFlying(list);
  m.render();
}

/* In 3D a ball does not vanish into a bar: it drops through the mouth of its
   bin and comes to rest on top of the pile. Only the end of the path changes;
   the coin flips that chose the bin are untouched. */
function landOnPile(path, layout, pending) {
  if (!gl || !gl.galton) return;
  const bin = path.slot;
  const before = (galtonCounts[bin] || 0) + (pending[bin] || 0);
  pending[bin] = (pending[bin] || 0) + 1;
  const projectedMax = Math.max(...galtonCounts.map((c, i) => c + (pending[i] || 0)), pending[bin]);
  const rest = gl.galton.landingPx(bin, before, projectedMax);
  const r = gl.galton.ballRadiusPx();
  path.stops[path.stops.length - 1] = { x: rest.x, y: layout.binTopY + r };
  path.stops.push({ x: rest.x, y: rest.y });
}

// The pegs, bars and labels only change when the data does, so they are
// rendered once into an offscreen canvas and blitted each frame.
function renderGaltonStatic() {
  const canvas = $('galtonCanvas');
  const { cssW, cssH, dpr } = sizeCanvasForDPR(canvas);
  if (!boardCanvas) boardCanvas = document.createElement('canvas');
  boardCanvas.width = canvas.width;
  boardCanvas.height = canvas.height;
  const ctx = boardCanvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const muted = cssVar('--muted'), border = cssVar('--border'), text = cssVar('--text');

  if (choices.length < 2) {
    ctx.fillStyle = muted || '#888';
    ctx.font = '600 14px "DM Sans", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Add at least 2 choices to build the board', cssW / 2, cssH / 2);
    boardDirty = false;
    return;
  }

  const layout = galtonLayout();
  const { rows, slot, binTopY } = layout;

  // Pegs are the structure of the board, so they have to be legible: --border
  // sits almost on top of the board background in both themes, so they are
  // drawn in --muted with a --text rim to lift them off the panel.
  ctx.lineWidth = 1;
  for (let r = 0; r < rows; r++) {
    const y = layout.pegRowY(r);
    for (let j = 0; j <= r; j++) {
      ctx.beginPath(); ctx.arc(layout.pegX(r, j), y, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = muted || '#888';
      ctx.fill();
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = text || '#222';
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  const bins = rows + 1;
  const palette = getPalette();
  const maxCount = Math.max(1, ...galtonCounts);
  const barMaxH = 34;
  const maxLen = bins > 10 ? 6 : 10;

  for (let k = 0; k < bins; k++) {
    const x = layout.pegX(rows, k);
    const bw = Math.max(9, slot * 0.7);
    const count = galtonCounts[k] || 0;
    const bh = Math.round((count / maxCount) * barMaxH);
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = palette[k % palette.length] || '#8DBBFF';
    ctx.fillRect(x - bw / 2, binTopY + (barMaxH - bh), bw, bh);
    ctx.globalAlpha = 1;

    if (count > 0) {
      ctx.fillStyle = text || '#222';
      ctx.font = '700 10px "DM Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText(String(count), x, binTopY + (barMaxH - bh) - 2);
    }

    ctx.save();
    ctx.translate(x, binTopY + barMaxH + 13);
    if (bins > 8) ctx.rotate(-Math.PI / 5);
    ctx.fillStyle = muted || '#888';
    ctx.font = '600 10px "DM Sans", sans-serif'; ctx.textAlign = bins > 8 ? 'right' : 'center'; ctx.textBaseline = 'top';
    let label = choices[k];
    if (label.length > maxLen) label = label.slice(0, maxLen - 1) + '…';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }

  ctx.strokeStyle = border || '#ccc';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(16, binTopY - 1); ctx.lineTo(cssW - 16, binTopY - 1); ctx.stroke();
  boardDirty = false;
}

// Takes a single { x, y } ball, an array of them (batch drops), or null.
function drawGaltonBoard(balls) {
  if (gl) { renderGalton3D(balls); if (gl) return; }
  const canvas = $('galtonCanvas');
  const { dpr } = sizeCanvasForDPR(canvas);
  if (boardDirty || !boardCanvas || boardCanvas.width !== canvas.width || boardCanvas.height !== canvas.height) {
    renderGaltonStatic();
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(boardCanvas, 0, 0);

  const list = !balls ? [] : (Array.isArray(balls) ? balls : [balls]);
  if (list.length) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // --accent3 is a pale pink in the light theme and vanishes on the board,
    // so the ball uses the same red the dice pips do.
    ctx.fillStyle = cssVar('--negative-em') || '#FF8B8B';
    ctx.strokeStyle = 'rgba(0,0,0,.28)';
    ctx.lineWidth = 1;
    for (const p of list) {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r || 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
}

function buildGalton() {
  const key = String(choices.length);
  if (key !== lastGaltonKey) {
    lastGaltonKey = key;
    galtonCounts = new Array(Math.max(1, choices.length)).fill(0);
  }
  invalidateGaltonBoard();
  drawGaltonBoard(null);
}

// One fair coin flip per peg row, walked ahead of time so the animation only
// has to replay a path it cannot influence.
function planGaltonPath(layout) {
  const rows = layout.rows;
  const stops = [];
  let s = 0;
  for (let r = 0; r < rows; r++) {
    stops.push({ x: layout.pegX(r, s), y: layout.pegRowY(r) });
    if (Math.random() < 0.5) s += 1; // ← genuine fair coin flip at this peg row
  }
  stops.push({ x: layout.pegX(rows, s), y: layout.binTopY + 4 });
  return { stops, slot: s };
}

// Linear vertical travel plus a sine arc: the ball keeps its momentum through
// every peg instead of easing to a stop at each one.
function ballPositionAt(stops, start, t, hop, lastHop, arc, radius) {
  let from = start;
  let acc = 0;
  for (let i = 0; i < stops.length; i++) {
    const isLast = i === stops.length - 1;
    const dur = isLast ? lastHop : hop;
    if (t < acc + dur || isLast) {
      const p = Math.max(0, Math.min(1, (t - acc) / dur));
      const to = stops[i];
      return {
        x: from.x + (to.x - from.x) * smoothstep(p),
        y: from.y + (to.y - from.y) * (isLast ? p * (0.35 + 0.65 * p) : p) - Math.sin(Math.PI * p) * (isLast ? 0 : arc),
        r: radius
      };
    }
    acc += dur;
    from = stops[i];
  }
  return { x: stops[stops.length - 1].x, y: stops[stops.length - 1].y, r: radius };
}

// Every ball in flight shares one rAF loop, so twenty of them cost the same
// per frame as one. A ball is only counted once it actually reaches its bin.
function animateGaltonDrops(balls, layout, hop, radius) {
  const start = { x: layout.centerX, y: layout.marginTop - 24 };
  const arc = layout.stepY * 0.3;
  const lastHop = hop * 1.3;
  for (const b of balls) b.duration = (b.stops.length - 1) * hop + lastHop;

  function land(b) {
    if (b.landed) return;
    b.landed = true;
    galtonCounts[b.slot] = (galtonCounts[b.slot] || 0) + 1;
    invalidateGaltonBoard();
  }

  return new Promise(resolve => {
    const t0 = performance.now();
    function frame(now) {
      // Skip credits every ball still in the air, so the tally stays right.
      if (galtonSkip) { balls.forEach(land); drawGaltonBoard(null); resolve(); return; }
      const elapsed = now - t0;
      const inFlight = [];
      let done = true;
      for (const b of balls) {
        const t = elapsed - b.delay;
        if (t < 0) { done = false; continue; }      // not launched yet
        if (t >= b.duration) { land(b); continue; } // arrived
        done = false;
        inFlight.push(ballPositionAt(b.stops, start, t, hop, lastHop, arc, radius));
      }
      drawGaltonBoard(inFlight);
      if (done) resolve();
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

// True per-peg random walk: one fair coin flip per row, no shortcuts.
async function dropGaltonBall() {
  if (choices.length < 2) return null;
  const layout = galtonLayout();

  galtonSkip = false;
  $('galtonSkipBtn').hidden = false;

  const path = planGaltonPath(layout);
  landOnPile(path, layout, {});
  const ball = { stops: path.stops, slot: path.slot, delay: 0, landed: false };
  await animateGaltonDrops([ball], layout, Math.max(90, 200 - layout.rows * 6), gl && gl.galton ? gl.galton.ballRadiusPx() : 6.5);

  $('galtonSkipBtn').hidden = true;
  galtonSkip = false;
  drawGaltonBoard(null);
  return { index: ball.slot, name: choices[ball.slot] };
}

// Removing by index alone would delete the wrong line if the list moved on,
// so confirm the name still matches before touching it.
function resolveRemovalIndex(pick) {
  if (!pick) return -1;
  if (choices[pick.index] === pick.name) return pick.index;
  return choices.indexOf(pick.name);
}

// Batch drop for building up the distribution — same per-row coin flip as a
// single drop, just poured in as a staggered stream instead of one ball.
// Nothing is picked here: a batch fills the histogram, it names no winner.
async function dropGaltonBatch(n) {
  if (choices.length < 2) return;
  const layout = galtonLayout();
  const hop = Math.max(70, 150 - layout.rows * 5);
  const stagger = Math.max(45, hop * 0.55);

  const balls = [];
  const pending = {};
  for (let i = 0; i < n; i++) {
    const path = planGaltonPath(layout);
    landOnPile(path, layout, pending);
    balls.push({ stops: path.stops, slot: path.slot, delay: i * stagger, landed: false });
  }

  galtonSkip = false;
  $('galtonSkipBtn').hidden = false;
  await animateGaltonDrops(balls, layout, hop, gl && gl.galton ? gl.galton.ballRadiusPx() : 5.4);
  $('galtonSkipBtn').hidden = true;
  galtonSkip = false;
  drawGaltonBoard(null);
}

$('galtonSkipBtn').addEventListener('click', () => { galtonSkip = true; });

$('galtonBatchBtn').addEventListener('click', async () => {
  if (animating || choices.length < 2) return;
  const btn = $('galtonBatchBtn');
  const label = btn.textContent;
  animating = true;
  btn.textContent = 'Dropping…';
  // Locked while balls fall: an edit mid-drop would rebuild the board under
  // them and land them in bins that no longer match their path.
  $('choicesInput').readOnly = true;
  updateActionAvailability();
  try {
    await dropGaltonBatch(20);
  } finally {
    animating = false;
    btn.textContent = label;
    $('choicesInput').readOnly = false;
    updateActionAvailability();
  }
});

// ── HISTORY (session only, not persisted) ───────────────────────────────
let historyArr = [];
const MODE_ICON = { wheel: '🎡', dice: '🎲', slot: '🎰', galton: '⚪' };
const MODE_NAME = { wheel: 'Wheel', dice: 'Dice', slot: 'Slot machine', galton: 'Galton board' };

function addHistory(mode, name, noWin) {
  historyArr.unshift({ mode, name, noWin: !!noWin });
  if (historyArr.length > 60) historyArr.length = 60;
  renderHistory();
}
function renderHistory() {
  const el = $('historyList');
  el.innerHTML = '';
  if (historyArr.length === 0) {
    el.innerHTML = '<div class="history-empty">No picks yet.</div>';
    return;
  }
  historyArr.slice(0, 30).forEach((h, i) => {
    const row = document.createElement('div');
    row.className = 'history-item' + (h.noWin ? ' no-win' : '');
    const icon = document.createElement('span'); icon.className = 'h-icon'; icon.textContent = h.noWin ? '➖' : (MODE_ICON[h.mode] || '🎯');
    // The picture names the mode for the eye; a screen reader gets the word.
    const modeName = (h.noWin ? 'No win, ' : '') + (MODE_NAME[h.mode] || 'Pick');
    icon.setAttribute('role', 'img'); icon.setAttribute('aria-label', modeName); icon.title = modeName;
    const name = document.createElement('span'); name.className = 'h-name'; name.textContent = h.name;
    const num = document.createElement('span'); num.className = 'h-n'; num.textContent = '#' + (historyArr.length - i);
    row.appendChild(icon); row.appendChild(name); row.appendChild(num);
    el.appendChild(row);
  });
}

// ── NO-WIN FEEDBACK (slot + dice) ────────────────────────────────────────
// A pull or roll that picks nobody gets a short slump of the machine and a
// message beside it, instead of the winner overlay.
const FLASH_IDS = ['slotFlash', 'diceFlash'];
const flashTimers = {};

function hideNoWinFlash() {
  FLASH_IDS.forEach(id => {
    clearTimeout(flashTimers[id]);
    const flash = $(id);
    if (!flash) return;
    flash.classList.remove('show');
    flash.hidden = true;
  });
}

function flashNoWin(id, message) {
  const flash = $(id);
  if (!flash) return;
  clearTimeout(flashTimers[id]);
  flash.textContent = message;
  flash.hidden = false;
  flash.classList.remove('show');
  void flash.offsetWidth; // restart the fade-in when two misses land in a row
  flash.classList.add('show');
  flashTimers[id] = setTimeout(hideNoWinFlash, 2800);
}

function slump(el, ms) {
  if (!el) return;
  el.classList.add('lose');
  setTimeout(() => el.classList.remove('lose'), ms);
}

function showNoWin(mode, res) {
  if (mode === 'slot') {
    slump(document.querySelector('.slot-cabinet'), 620);
    if (gl && gl.slot && !reduceMotion) gl.slot.shake(performance.now(), 'lose');
    flashNoWin('slotFlash', 'No match — pull again');
  } else if (mode === 'dice') {
    slump($('diceScene'), 620);
    flashNoWin('diceFlash', 'Landed on Nobody. Roll again.');
  }
}

function noWinLabel(mode, res) {
  return mode === 'dice' ? 'No winner (Nobody face)' : 'No match';
}

// ── WINNER OVERLAY + CONFETTI ────────────────────────────────────────────
function showWinner(name) {
  $('winnerName').textContent = name;
  $('winnerOverlay').classList.add('open');
  // A dialog takes the focus, so Enter keeps the pick and Esc closes it.
  setTimeout(() => $('winnerCloseBtn').focus({ preventScroll: true }), 0);
}
function closeWinner() { $('winnerOverlay').classList.remove('open'); }

$('winnerCloseBtn').addEventListener('click', closeWinner);
// An embed only closes the banner (style.css hides Remove and its hint there).
if (inEmbed) $('winnerCloseBtn').textContent = 'Close';
$('winnerOverlay').addEventListener('click', e => { if (e.target === $('winnerOverlay')) closeWinner(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeWinner(); });

// Removes the exact line that won, which matters when names are duplicated.
function removeChoiceAt(i) {
  if (i == null || i < 0 || i >= choices.length) return;
  const next = choices.slice();
  next.splice(i, 1);
  $('choicesInput').value = next.join('\n');
  recomputeAll();
  if (persistApi) persistApi.schedule();
}

$('winnerRemoveBtn').addEventListener('click', () => {
  // An embed's list is the author's: a visitor picks from it and closes, never trims it.
  if (inEmbed || animating || !lastPick) return;
  removeChoiceAt(resolveRemovalIndex(lastPick));
  lastPick = null;
  closeWinner();
});

function burstConfetti() {
  const canvas = $('confettiCanvas');
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  canvas.style.display = 'block';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = getPalette();
  const particles = [];
  for (let i = 0; i < 110; i++) {
    particles.push({
      x: innerWidth / 2 + (Math.random() - 0.5) * 160,
      y: innerHeight * 0.32 + (Math.random() - 0.5) * 40,
      vx: (Math.random() - 0.5) * 9,
      vy: -(Math.random() * 9 + 4),
      g: 0.26 + Math.random() * 0.14,
      size: 5 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)] || '#8DBBFF',
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.34,
      life: 0,
      maxLife: 100 + Math.random() * 44
    });
  }

  function frame() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    let alive = false;
    particles.forEach(p => {
      if (p.life >= p.maxLife) return;
      alive = true;
      p.vy += p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life++;
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    });
    if (alive) requestAnimationFrame(frame);
    else { canvas.style.display = 'none'; ctx.clearRect(0, 0, innerWidth, innerHeight); }
  }
  requestAnimationFrame(frame);
}

// ── MAIN ACTION ──────────────────────────────────────────────────────────
async function onAction() {
  if (animating || choices.length < 2) return;
  if (currentMode === 'dice' && choices.length > 6) return;

  animating = true;
  $('actionBtn').disabled = true;
  hideNoWinFlash();
  // Locked while spinning: a mid-animation edit would rebuild the reels and
  // desync them from the winner already chosen.
  $('choicesInput').readOnly = true;
  let res = null;
  try {
    if (currentMode === 'wheel') res = await spinWheel();
    else if (currentMode === 'dice') res = await rollDice();
    else if (currentMode === 'slot') res = await spinSlot();
    else if (currentMode === 'galton') res = await dropGaltonBall();
  } finally {
    animating = false;
    $('choicesInput').readOnly = false;
    updateActionAvailability();
    kickIdle();
  }

  if (res && res.noWin) {
    // The machine came up empty: no winner to show, nothing to remove.
    lastPick = null;
    addHistory(currentMode, noWinLabel(currentMode, res), true);
    showNoWin(currentMode, res);
  } else if (res) {
    lastPick = res;
    addHistory(currentMode, res.name);
    showWinner(res.name);
    burstConfetti();
    if (gl && (currentMode === 'wheel' || currentMode === 'slot')) celebrateUntil = performance.now() + 2400;
    if (currentMode === 'slot') {
      if (gl && gl.slot && !reduceMotion) gl.slot.shake(performance.now(), 'win');
      const cab = document.querySelector('.slot-cabinet');
      cab.classList.add('win');
      setTimeout(() => cab.classList.remove('win'), 540);
    }
  }
}
$('actionBtn').addEventListener('click', onAction);

// ── THEME TOGGLE ─────────────────────────────────────────────────────────
$('themeToggle').addEventListener('click', () => {
  document.body.classList.toggle('light');
  $('themeToggle').textContent = document.body.classList.contains('light') ? '🌙 Dark' : '☀️ Light';
  buildWheel();
  invalidateGaltonBoard();
  drawGaltonBoard(null);
  applyDieTextures();
  refreshDice();
  if (gl && gl.slot) buildSlotReels3D(); // symbol colours follow the theme palette
  markShareStage();
});

// ── RECOMPUTE ON CHOICE EDITS ────────────────────────────────────────────
function recomputeAll() {
  choices = parseChoices();
  updateSidebarUI();
  if (!animating) {
    resetWheelRotation();
    buildWheel();
  }
  buildDiceLegend();
  applyDieTextures();
  buildSlotStrips();
  buildGalton();
  if (currentMode === 'dice') refreshDice();
  markShareStage();
}
// Rebuild only once the user leaves the textarea; rebuilding on every keystroke
// re-rendered the wheel, dice, slots and Galton board constantly.
$('choicesInput').addEventListener('change', recomputeAll);

window.addEventListener('resize', debounce(() => {
  refreshSlot3D();
  buildWheel();
  invalidateGaltonBoard();
  drawGaltonBoard(null);
  refreshDice();
}, 150));

// ── INIT ─────────────────────────────────────────────────────────────────
let ready = false; // set once the page is built; a load before that is drawn by the init below
persistApi = Persist.init('randompicker', {
  extra: {
    save() { return { mode: currentMode }; },
    // A mode this page no longer has (or a link's garbage) keeps the current one.
    restore(ex) { if (ex && ACTION_LABEL[ex.mode]) currentMode = ex.mode; }
  },
  onRestore() {
    if (!ready) return;
    recomputeAll();
    setMode(currentMode);
  }
});
// An embed opens straight on its own mode, so the frame never builds the wheel's scene first.
{
  const emb = /^stage-(\w+)$/.exec((SharedShare.embedded && SharedShare.embedded.key) || '');
  if (emb && ACTION_LABEL[emb[1]]) currentMode = emb[1];
}
// A link or an embed carries the same blob the mini cache keeps: the choices and the mode.
// Every load and mode switch draws before it returns, so an embed shows on the next frame.
SharedShare.state({
  save: () => persistApi.snapshot(),
  load: blob => persistApi.load(blob),
  sync: true
});
Object.keys(ACTION_LABEL).forEach(mode => SharedShare.view('stage-' + mode, {
  load() {
    // The embed's state is in: build the one scene it shows.
    const held = holdModels;
    holdModels = false;
    if (animating || (mode === 'dice' && choices.length > 6)) { if (held) setMode(currentMode); return; }
    setMode(mode);
  }
}));
gl = initModels();
document.body.classList.toggle('gl3d', !!gl);
initSlotReels();
setMode(currentMode);
recomputeAll();
ready = true;
// Canvas text only uses DM Sans once it has loaded, so repaint anything drawn before that.
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    applyDieTextures(true);
    if (gl && gl.wheel) gl.wheel.invalidate();
    recomputeAll();
    refreshDice();
  });
}
