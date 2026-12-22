/* A component page: the reader picks a type and a size, and the three files are made here from
   the Substation Designer's own code (cad.js); the outline drawing under them is redrawn for the
   pick. "Turn in 3D" swaps the picture for the model, lit as the page's picture is, to orbit
   with the pointer, and goes (the view is 3D from then on); a size with no picture of its own
   turns it to 3D too, so the model shown is always the one picked. More models shows one row
   of the others, picked at random. A switch in it (a disconnector, an earthing switch) opens and shuts over and over, at a
   motor drive's pace, and its fans (a transformer's, an air conditioner's) turn, unless the reader's
   system asks for less motion. three.js comes from its
   CDN (the page's importmap) only when the 3D view or a GLB is asked for. */

import { outline, model, rig, dxf2d, dxf3d, sheetSvg } from './cad.js';

const cfg = JSON.parse(document.getElementById('cmpData').textContent);
const $ = id => document.getElementById(id);
const sizeSel = $('cmpSize'), msg = $('cmpMsg'), dims = $('cmpDims'), view = $('cmpView');
let variant = cfg.variants[0];
const sizeOf = () => cfg.sizes.find(z => z.id === sizeSel.value) || cfg.sizes[0];
const P = () => Object.assign({}, sizeOf().P || {}, variant.P);
const kv = () => sizeOf().kv || 132;
const base = () => [cfg.slug, variant.id, sizeSel.value].filter(Boolean).join('-');
const title = () => [cfg.name, variant.label, sizeOf().label].filter(Boolean).join(', ');
const fmt = v => (Math.round(v * 100) / 100).toLocaleString('en-AU', { maximumFractionDigits: 2 });

function say(text, err) { msg.textContent = text; msg.classList.toggle('is-err', !!err); }
function save(data, name, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

// The overall size, measured from the outline (every voltage class, not only the table's)
async function showDims() {
  const known = cfg.dims[base()];
  if (known) { dims.textContent = `${fmt(known.L)} × ${fmt(known.W)} × ${fmt(known.H)} m (L × W × H)`; return; }
  try {
    const { views } = await outline(cfg.type, kv(), P());
    const [pl, fr, sd] = views.map(v => v.bb);
    dims.textContent = `${fmt(pl.x1 - pl.x0)} × ${fmt(pl.y1 - pl.y0)} × ${fmt(Math.max(fr.y1, sd.y1))} m (L × W × H)`;
  } catch (_) { dims.textContent = ''; }
}

async function get(kind, btn) {
  btn.setAttribute('aria-busy', 'true');
  try {
    if (kind === 'dxf') {
      const { views } = await outline(cfg.type, kv(), P());
      save(dxf2d(views, title()), base() + '.dxf', 'application/dxf');
      say(`${base()}.dxf: plan, front and side elevation in metres.`);
    } else {
      say('Building the 3D model…');
      const glb = await model(cfg.type, kv(), P(), title());
      if (kind === 'glb') save(glb, base() + '.glb', 'model/gltf-binary');
      else save(dxf3d(glb, title()), base() + '-3d.dxf', 'application/dxf');
      say(kind === 'glb' ? `${base()}.glb: the 3D model, y up, in metres.` : `${base()}-3d.dxf: the 3D model as faces, z up, in metres.`);
    }
    if (window.gtag) window.gtag('event', 'file_download', { file_name: base() + (kind === 'dxf3d' ? '-3d.dxf' : '.' + kind), file_extension: kind === 'glb' ? 'glb' : 'dxf' });
  } catch (e) {
    say(kind === 'dxf' ? 'The drawing could not be made: ' + (e && e.message || e) : 'The 3D model needs three.js from the jsDelivr CDN, and it did not load.', true);
  } finally { btn.removeAttribute('aria-busy'); }
}

/* ---- The 3D view -------------------------------------------------------------------------- */
let three = null;
async function show3d() {
  const btn = $('cmpTurn');
  btn.setAttribute('aria-busy', 'true');
  try {
    if (!three) {
      const [T, { GLTFLoader }, { OrbitControls }, { RoomEnvironment }] = await Promise.all([
        import('three'), import('three/addons/loaders/GLTFLoader.js'), import('three/addons/controls/OrbitControls.js'), import('three/addons/environments/RoomEnvironment.js')]);
      const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setClearColor(0x000000, 0);
      renderer.toneMapping = T.ACESFilmicToneMapping;
      const scene = new T.Scene();
      scene.environment = new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.55;
      const sun = new T.DirectionalLight(0xffffff, 2.2);
      scene.add(sun, new T.HemisphereLight(0xffffff, 0x8a8f96, 0.7));
      const camera = new T.PerspectiveCamera(26, 1, 0.05, 2000);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      view.appendChild(renderer.domElement);
      const size = () => { const w = view.clientWidth, h = view.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
      new ResizeObserver(size).observe(view);
      size();
      (function loop(now) { controls.update(); swing(now || 0); spin(now || 0); renderer.render(scene, camera); requestAnimationFrame(loop); })();
      three = { T, GLTFLoader, scene, camera, controls, sun, obj: null, rig: null, posed: null, f: -1, fans: null };
    }
    await load3d();
    view.classList.add('is-3d');
    btn.hidden = true;
  } catch (e) {
    say('The 3D view needs three.js from the jsDelivr CDN, and it did not load.', true);
  } finally { btn.removeAttribute('aria-busy'); }
}
async function load3d() {
  const { T, GLTFLoader, scene, camera, controls, sun } = three;
  const r = await rig(cfg.type, kv(), P(), title());
  const g = await new GLTFLoader().parseAsync(r.still, '');
  if (three.obj) { scene.remove(three.obj); three.obj.traverse(o => o.geometry && o.geometry.dispose()); }
  dropPose();
  if (three.fans) { scene.remove(three.fans.group); three.fans.dispose(); }
  three.fans = r.fans;
  if (r.fans) scene.add(r.fans.group);
  three.obj = g.scene;
  scene.add(g.scene);
  three.rig = r.moving.length ? r : null;
  three.t0 = performance.now();
  // Framed to hold the moving parts in both poses (a vertical break's blade stands up to open)
  const box = new T.Box3().setFromObject(g.scene);
  if (three.rig) for (const f of [0, 1]) { const q = r.pose(f); box.expandByObject(q); q.traverse(o => o.geometry && o.geometry.dispose()); }
  if (three.rig) swing(three.t0);
  const c = box.getCenter(new T.Vector3()), R = box.getSize(new T.Vector3()).length() / 2;
  const dist = R / Math.sin(T.MathUtils.degToRad(camera.fov / 2)) * 0.95;
  camera.position.copy(c).addScaledVector(new T.Vector3(-0.95, 0.5, 1.15).normalize(), dist);
  camera.near = dist / 50; camera.far = dist * 10; camera.updateProjectionMatrix();
  controls.target.copy(c); controls.update();
  sun.position.copy(c).add(new T.Vector3(-R * 1.5, R * 3, R * 2));
}

/* The moving parts, swung between closed (0) and open (1): they stand a while in the switch's
   normal state, swing to the other in SWING ms, eased as the builder's 3D view swings them,
   stand, and swing back. A new pose is built only while they move. */
const SWING = 2800, HOLD = 1400, CYCLE = 2 * (SWING + HOLD);
const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
const ease = u => 0.5 - 0.5 * Math.cos(Math.PI * u);
function dropPose() {
  if (!three.posed) return;
  three.scene.remove(three.posed);
  three.posed.traverse(o => o.geometry && o.geometry.dispose());
  three.posed = null; three.f = -1;
}
function swing(now) {
  const r = three && three.rig;
  if (!r) return;
  const t = still && still.matches ? 0 : (now - three.t0) % CYCLE, a = r.at, b = 1 - a;
  const f = t < HOLD ? a : t < HOLD + SWING ? a + (b - a) * ease((t - HOLD) / SWING)
    : t < 2 * HOLD + SWING ? b : b + (a - b) * ease((t - 2 * HOLD - SWING) / SWING);
  if (f === three.f) return;
  dropPose();
  three.posed = r.pose(f); three.f = f;
  three.scene.add(three.posed);
}

function spin(now) { if (three && three.fans && !(still && still.matches)) three.fans.turn(now - three.t0); }

/* ---- The outline drawing, for the type and size picked ------------------------------------ */
let drawn = 0;
async function showSheet() {
  const box = $('cmpSheet'), fig = box && box.closest('.cmp-sheet'), my = ++drawn;
  if (!box) return;
  fig.classList.add('is-busy');
  try {
    const { views } = await outline(cfg.type, kv(), P());
    if (my !== drawn) return;
    box.innerHTML = sheetSvg(views).replace('<svg ', `<svg role="img" aria-label="Plan, front elevation and side elevation of the ${title().replace(/[<&"]/g, '')}" `);
    $('cmpSheetCap').textContent = `${[variant.label, sizeOf().label].filter(Boolean).join(', ')}. Plan dimensions include any footings and swing arcs shown. Heights are measured above finished ground. Dimensions in mm, CAD model in metres.`;
  } catch (_) { /* the drawing as the page came, for the main size */ }
  finally { if (my === drawn) fig.classList.remove('is-busy'); }
}

/* ---- Wiring ------------------------------------------------------------------------------- */
function changed() {
  showDims();
  showSheet();
  // The picture shows the main size of each type; another size, or a 3D view already up,
  // shows the model itself
  if (three && view.classList.contains('is-3d')) load3d().catch(() => {});
  else if (sizeSel.value !== cfg.main) show3d();
  else {
    const img = $('cmpImg'), main = cfg.sizes.find(z => z.id === cfg.main) || cfg.sizes[0];
    img.src = `img/${[cfg.slug, variant.id, main.id].filter(Boolean).join('-')}.webp`;
  }
}

// More models: the cards in a random order, so the row on show differs each visit
const more = $('cmpMore');
if (more) {
  const cards = [...more.children];
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  for (const c of cards) more.appendChild(c);
}
for (const b of document.querySelectorAll('[data-variant]')) {
  b.addEventListener('click', () => {
    variant = cfg.variants.find(v => v.id === b.dataset.variant) || variant;
    for (const o of document.querySelectorAll('[data-variant]')) { o.classList.toggle('active', o === b); o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); }
    changed();
  });
}
sizeSel.addEventListener('change', changed);
for (const b of document.querySelectorAll('[data-get]')) b.addEventListener('click', () => get(b.dataset.get, b));
$('cmpTurn').addEventListener('click', show3d);
