/* Swimlane Diagram Maker: the editor.

   One model is the whole diagram (presets.js gives its shape): the lanes,
   lane groups, phases, shapes and connectors, and the look of the sheet.
   Every edit changes the model, then the model is drawn again (draw.js) and
   kept: in the mini cache (Persist, as its extra), in a scenario file and in
   a Share link, all three the same object. Its keys, the shape type ids
   (shapes.js) and the Quick Start names (presets.js) are what saved diagrams
   are read by: never rename one. A key the editor does not know is skipped,
   a value it cannot use takes its default (normalize).

   Coordinates. The model's x and y are measured from the lane body's corner
   (draw.js). The page shows the scene at `zoom` screen pixels to a unit; the
   overlay (#slOv, outside the shared drawing) carries the handles, ports and
   guides, in the scene's own units. */
(function () {
  'use strict';
  var S = window.SLShapes, D = window.SLDraw, PR = window.SLPresets, C = PR.C;
  if (!S || !D || !PR) return;
  var $ = function (id) { return document.getElementById(id); };
  var EMBED = document.documentElement.classList.contains('abt-embed');
  var TOOL = 'swimlane-diagram-maker';
  var MARK = 'Made using tool.adjiebrotots.com/swimlane-diagram-maker';
  var SNAP = 10, DOTS = 20, MAX_LANES = 30, MIN_LANE = 40, MIN_SHAPE = 14;
  var ROUTES = ['ortho', 'straight', 'curve'];
  var DASHES = ['solid', 'dashed', 'dotted', 'dashdot', 'long'];
  var HEADS = ['arrow', 'open', 'diamond', 'odiamond', 'circle', 'ocircle', 'bar', 'none'];
  var SIDES = ['t', 'r', 'b', 'l'], ALIGNS = ['left', 'center', 'right'], VALIGNS = ['top', 'middle', 'bottom'];
  var ROUTE_N = { ortho: 'Elbow', straight: 'Straight', curve: 'Curved' };
  var DASH_N = { solid: 'Solid', dashed: 'Dashed', dotted: 'Dotted', dashdot: 'Dash-dot', long: 'Long dash' };
  var HEAD_N = { arrow: 'Arrow', open: 'Open arrow', diamond: 'Diamond', odiamond: 'Open diamond', circle: 'Dot', ocircle: 'Open dot', bar: 'Bar', none: 'None' };
  var SIDE_N = { '': 'Automatic', t: 'Top', r: 'Right', b: 'Bottom', l: 'Left' };
  var LANE_COLS = [C.blue, C.teal, C.gold, C.purple, C.rose, C.cyan, C.green, C.slate];
  var GROUP_COLS = [C.slate, C.gold, C.blue, C.teal, C.purple];
  var FONT_IDS = ['dm', 'arial', 'segoe', 'georgia', 'times', 'mono', 'inter', 'opensans', 'poppins'];
  /* Lane colours: a palette colours the lanes and the lane groups in order.
     The first is the colours lanes always had, so a diagram saved before
     palettes existed (no palette key) reads as it. */
  var PALETTES = {
    brotools: { lanes: LANE_COLS, groups: GROUP_COLS },
    tableau: { lanes: ['#4E79A7', '#F28E2B', '#59A14F', '#B07AA1', '#E15759', '#76B7B2', '#EDC948', '#9C755F'], groups: ['#79706E', '#F28E2B', '#4E79A7', '#59A14F', '#B07AA1'] },
    okabe: { lanes: ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00', '#F0E442', '#000000'], groups: ['#000000', '#E69F00', '#0072B2', '#009E73', '#CC79A7'] },
    vivid: { lanes: ['#2563EB', '#DC2626', '#16A34A', '#9333EA', '#EA580C', '#0891B2', '#DB2777', '#CA8A04'], groups: ['#334155', '#EA580C', '#2563EB', '#16A34A', '#9333EA'] },
    grey: { lanes: ['#64748B', '#94A3B8'], groups: ['#334155', '#64748B'] }
  };
  /* The firm styles (firm-styles.js): lanes take the subject, the peers and
     then the equal series; lane groups the peers, the context and the subject. */
  var FS = window.FirmStyles;
  if (FS) FS.ids.forEach(function (id) {
    var f = FS.get(id);
    PALETTES[id] = { lanes: FS.palette(id, 8), groups: [f.a, f.base, f.hl, f.series[2], f.gold] };
  });
  var PAL_IDS = Object.keys(PALETTES);
  function lanePal() { return PALETTES[m && m.palette] || PALETTES.brotools; }
  /* Style templates, as the Sankey Creator's and the Graph Visualiser's: each
     sets every style key at once, and a key it leaves out takes the first
     one's value. The picker is derived, never saved: it shows the template
     the keys add up to, else Custom. */
  var STYLE_DEFAULT = { sheet: 'light', palette: 'brotools', tint: 'plain', font: 'dm', laneFs: 14 };
  var STYLE_KEYS = Object.keys(STYLE_DEFAULT);
  var TEMPLATES = [
    { id: 'brotools', desc: 'The site\u2019s own look: white steps on softly coloured lanes, in DM Sans.', s: {} },
    { id: 'brotools-night', desc: 'The site at night: a dark sheet, for dark slides.', s: { sheet: 'dark' } },
    { id: 'tinted', desc: 'Each step takes a pale tint of its lane\u2019s colour, so who does what shows at a glance.', s: { tint: 'lane' } },
    { id: 'minimal', desc: 'Grey lanes and white steps in Arial, for a quiet page.', s: { palette: 'grey', font: 'arial', laneFs: 13 } },
    { id: 'report', desc: 'For a printed report: Times text and colour-blind safe lanes on white.', s: { palette: 'okabe', font: 'times', laneFs: 13 } },
    { id: 'slides', desc: 'Large lane names, vivid lanes and tinted steps, to read from the back of the room.', s: { palette: 'vivid', tint: 'lane', font: 'segoe', laneFs: 18 } }
  ];
  if (FS) FS.ids.forEach(function (id) {
    var f = FS.get(id);
    TEMPLATES.push({ id: id, desc: f.desc, s: { palette: id, font: f.fontId, tint: id === 'utilities' ? 'lane' : 'plain', laneFs: id === 'consulting' ? 13 : 14 } });
  });
  function templateStyle(t) { var o = clone(STYLE_DEFAULT); Object.keys(t.s).forEach(function (k) { o[k] = t.s[k]; }); return o; }
  function matchTemplate() {
    for (var i = 0; i < TEMPLATES.length; i++) {
      var ts = templateStyle(TEMPLATES[i]);
      if (STYLE_KEYS.every(function (k) { return ts[k] === m[k]; })) return TEMPLATES[i];
    }
    return null;
  }
  var SWATCHES = [
    '#3A71C8', '#1F7F63', '#B45309', '#7B5EA7', '#C46A7E', '#0E7490', '#5E8C31', '#B91C1C',
    '#DCE8FB', '#D5F0E6', '#FDEBD0', '#E8E0F5', '#F8DDE4', '#CFF0F5', '#E3F1D4', '#FFF1A8',
    '#FFFFFF', '#F1F4F8', '#D5DCE6', '#A8B6CF', '#64748B', '#3A4A66', '#14203A', '#000000'
  ];
  var BPMN_FLOW = /^(task|subprocess|start-event|intermediate-event|end-event|message-event|timer-event|gateway-x|gateway-plus|gateway-o)$/;

  /* ── Small helpers ── */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function num(v, d, lo, hi) {
    v = (typeof v === 'string' && !v.trim()) || v == null || typeof v === 'boolean' ? NaN : +v;
    if (!isFinite(v)) v = d;
    return Math.min(hi, Math.max(lo, v));
  }
  function str(v, max) { return v == null || typeof v === 'object' ? '' : String(v).slice(0, max || 4000); }
  function one(v, list, d) { return list.indexOf(v) >= 0 ? v : d; }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function r2(v) { return Math.round(v * 100) / 100; }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function plural(n, a, b) { return n + ' ' + (n === 1 ? a : (b || a + 's')); }
  function words(a) { return a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function find(arr, id) { for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i]; return null; }
  function snapTo(v) { return Math.round(v / SNAP) * SNAP; }

  /* ── The model: read whatever a cache, file or link holds ── */
  function colour(v, none) { if (none && v === 'none') return 'none'; return D.hex(v) || undefined; }
  function normalize(o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.lanes)) return null;
    var m = PR.blankModel(), seen = {}, top = 0;
    ['lanes', 'groups', 'phases', 'shapes', 'links'].forEach(function (k) {
      (Array.isArray(o[k]) ? o[k] : []).forEach(function (x) { var n = /(\d+)$/.exec(x && typeof x.id === 'string' ? x.id : ''); if (n) top = Math.max(top, +n[1]); });
    });
    m.nid = Math.max(Math.round(num(o.nid, 1, 1, 1e9)), top + 1);
    function uid(id, p) {
      id = str(id, 40);
      if (!id || seen[id]) { do { id = p + (m.nid++); } while (seen[id]); }
      seen[id] = 1;
      return id;
    }
    m.title = str(o.title, 120);
    m.showTitle = o.showTitle !== false;
    m.orient = one(o.orient, ['h', 'v'], 'h');
    m.len = num(o.len, 1100, 200, 20000);
    m.hdr = num(o.hdr, 140, 60, 400);
    m.rot = o.rot === true;
    m.sheet = one(o.sheet, ['light', 'dark'], 'light');
    m.font = one(o.font, FONT_IDS, 'dm');
    m.palette = one(o.palette, PAL_IDS, 'brotools');
    m.tint = one(o.tint, ['plain', 'lane'], 'plain');
    m.laneFs = num(o.laneFs, 14, 8, 32);
    m.grid = o.grid !== false;
    m.snap = o.snap !== false;
    var d = o.defaults && typeof o.defaults === 'object' ? o.defaults : {};
    m.defaults = { route: one(d.route, ROUTES, 'ortho'), dash: one(d.dash, DASHES, 'solid'), end: one(d.end, HEADS, 'arrow'), sw: num(d.sw, 1.6, 0.5, 10) };
    o.lanes.slice(0, MAX_LANES).forEach(function (l, i) {
      if (!l || typeof l !== 'object') return;
      m.lanes.push({ id: uid(l.id, 'L'), name: str(l.name, 200), color: colour(l.color) || LANE_COLS[i % LANE_COLS.length], size: num(l.size, 130, MIN_LANE, 2000) });
    });
    if (!m.lanes.length) m.lanes.push({ id: uid('', 'L'), name: 'Lane 1', color: LANE_COLS[0], size: 140 });
    var lanes = {};
    m.lanes.forEach(function (l) { lanes[l.id] = 1; });
    (Array.isArray(o.groups) ? o.groups : []).forEach(function (g, i) {
      if (!g || typeof g !== 'object' || (!lanes[g.from] && !lanes[g.to])) return;
      m.groups.push({ id: uid(g.id, 'G'), name: str(g.name, 200), from: lanes[g.from] ? g.from : g.to, to: lanes[g.to] ? g.to : g.from, color: colour(g.color) || GROUP_COLS[i % GROUP_COLS.length] });
    });
    (Array.isArray(o.phases) ? o.phases : []).forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      m.phases.push({ id: uid(p.id, 'P'), name: str(p.name, 200), size: num(p.size, 300, 40, 20000) });
    });
    var shapes = {};
    (Array.isArray(o.shapes) ? o.shapes : []).forEach(function (s) {
      if (!s || typeof s !== 'object') return;
      var def = S.get(s.type);
      var n = { id: uid(s.id, 's'), type: def.id, x: num(s.x, 0, -5000, 50000), y: num(s.y, 0, -5000, 50000),
        w: num(s.w, def.w, 8, 4000), h: num(s.h, def.h, 8, 4000), text: str(s.text, 4000) };
      var f = colour(s.fill, true), st = colour(s.stroke, true), tc = colour(s.tc);
      if (f) n.fill = f;
      if (st) n.stroke = st;
      if (tc) n.tc = tc;
      if (s.fs != null) n.fs = num(s.fs, 13, 6, 96);
      if (typeof s.bold === 'boolean') n.bold = s.bold;
      if (s.italic === true) n.italic = true;
      if (DASHES.indexOf(s.dash) >= 0) n.dash = s.dash;
      if (s.sw != null) n.sw = num(s.sw, 1.5, 0, 12);
      if (ALIGNS.indexOf(s.align) >= 0) n.align = s.align;
      if (VALIGNS.indexOf(s.valign) >= 0) n.valign = s.valign;
      shapes[n.id] = 1;
      m.shapes.push(n);
    });
    (Array.isArray(o.links) ? o.links : []).forEach(function (k) {
      if (!k || typeof k !== 'object' || !shapes[k.from] || !shapes[k.to] || k.from === k.to) return;
      var n = { id: uid(k.id, 'k'), from: k.from, to: k.to, route: one(k.route, ROUTES, 'ortho'), dash: one(k.dash, DASHES, 'solid'),
        sw: num(k.sw, 1.6, 0.5, 10), start: one(k.start, HEADS, 'none'), end: one(k.end, HEADS, 'arrow'), label: str(k.label, 300) };
      var c = colour(k.color);
      if (c) n.color = c;
      if (SIDES.indexOf(k.fs) >= 0) n.fs = k.fs;
      if (SIDES.indexOf(k.ts) >= 0) n.ts = k.ts;
      // Where on its side each end meets the shape (from the middle, a share of the side), and an elbow's bend.
      if (n.fs && k.fa != null && isFinite(+k.fa) && +k.fa) n.fa = num(k.fa, 0, -0.5, 0.5);
      if (n.ts && k.ta != null && isFinite(+k.ta) && +k.ta) n.ta = num(k.ta, 0, -0.5, 0.5);
      if (k.mo != null && isFinite(+k.mo) && +k.mo) n.mo = num(k.mo, 0, -20000, 20000);
      if (k.lp != null && isFinite(+k.lp)) n.lp = num(k.lp, 0.5, 0, 1);
      if (k.lfs != null) n.lfs = num(k.lfs, 12, 8, 32);
      m.links.push(n);
    });
    return m;
  }

  /* ── State ── */
  var m = normalize(PR.PRESETS['order-to-cash']());
  var persist = null, sc = null, L = null, zoom = 1, userView = false;
  var sel = { kind: '', ids: [] };
  var undoStack = [], redoStack = [], last = JSON.stringify(m);
  var ptrs = new Map(), wheelOn = false, wheelHintT = 0, drag = null, dragOv = '', hoverId = null, spaceDown = false, active = false, lastTap = null, editing = null, clip = null;

  var stage = $('slStage'), ov = $('slOv'), sizer = $('slSizer'), scroll = $('slScroll'), wrap = $('slWrap'), card = $('slCard');
  var edit = $('slEdit'), tb = $('tbFormat'), hint = $('slHint'), HINT0 = hint.innerHTML;

  function nid(p) {
    var id;
    do { id = p + (m.nid++); } while (find(m.lanes, id) || find(m.groups, id) || find(m.phases, id) || find(m.shapes, id) || find(m.links, id));
    return id;
  }
  function shape(id) { return find(m.shapes, id); }
  function link(id) { return find(m.links, id); }
  function index() { var o = {}; m.shapes.forEach(function (s) { o[s.id] = s; }); return o; }
  function selShapes() { return sel.kind === 'shape' ? sel.ids.map(shape).filter(Boolean) : []; }

  /* ── History: every finished edit is one step ── */
  function commit(rebar) {
    var now = JSON.stringify(m);
    if (now !== last) {
      undoStack.push(last);
      if (undoStack.length > 300) undoStack.shift();
      redoStack = [];
      last = now;
    }
    refresh(rebar);
    if (persist) persist.schedule();
  }
  function resetHistory() { undoStack = []; redoStack = []; last = JSON.stringify(m); }
  function step(from, to) {
    if (!from.length) return;
    finishEdit(true);
    to.push(last);
    last = from.pop();
    m = JSON.parse(last);
    pruneSel();
    refresh(true);
    if (persist) persist.schedule();
  }
  function undo() { step(undoStack, redoStack); }
  function redo() { step(redoStack, undoStack); }
  function pruneSel() {
    var arr = { shape: m.shapes, link: m.links, lane: m.lanes, group: m.groups, phase: m.phases }[sel.kind];
    if (sel.kind === 'title') return;
    var ids = arr ? sel.ids.filter(function (id) { return find(arr, id); }) : [];
    sel = { kind: ids.length ? sel.kind : '', ids: ids };
  }

  /* ── Drawing ── */
  var drawQueued = false;
  function schedDraw() {
    if (drawQueued) return;
    drawQueued = true;
    requestAnimationFrame(function () { drawQueued = false; draw(); });
  }
  function describe() {
    var names = m.lanes.map(function (l) { return l.name.trim() || 'unnamed'; });
    return (m.title.trim() ? m.title.trim() + ': s' : 'S') + 'wimlane diagram with ' + plural(m.lanes.length, m.orient === 'v' ? 'vertical lane' : 'horizontal lane') +
      ' (' + words(names) + '), ' + plural(m.shapes.length, 'shape') + ' and ' + plural(m.links.length, 'connector') + '.';
  }
  function draw() {
    sc = D.scene(m, { screen: true, grid: !EMBED && m.grid ? DOTS : 0 });
    L = sc.L;
    stage.innerHTML = D.toSvg(sc, { screen: true, size: zoom, attrs: ' role="img" aria-label="' + esc(describe()) + '"' });
    sizer.style.width = r2(sc.W * zoom) + 'px';
    sizer.style.height = r2(sc.H * zoom) + 'px';
    // Room round the sheet, so it can be dragged past its edges like a canvas.
    if (!EMBED) scroll.style.padding = Math.round(scroll.clientHeight * 0.4) + 'px ' + Math.round(scroll.clientWidth * 0.4) + 'px';
    ov.setAttribute('viewBox', '0 0 ' + r2(sc.W) + ' ' + r2(sc.H));
    ov.setAttribute('width', r2(sc.W * zoom));
    ov.setAttribute('height', r2(sc.H * zoom));
    drawOverlay();
    // What the drawing shows, for embeds and the checks (SharedShare).
    stage.setAttribute('data-share-sig', hash(JSON.stringify([m.title, m.showTitle, m.orient, m.len, m.hdr, m.rot, m.sheet, m.font, m.laneFs, m.tint, m.lanes, m.groups, m.phases, m.shapes, m.links])));
    $('slName').textContent = m.title.trim() || 'Swimlane diagram';
    $('lenVal').textContent = Math.round(L.Lg) + ' px';
    if (editing) placeEdit();
  }
  function refresh(rebar) {
    draw();
    syncSettings();
    buildSide();
    if (rebar || !tb.contains(document.activeElement)) buildToolbar();
    $('undoBtn').disabled = !undoStack.length;
    $('redoBtn').disabled = !redoStack.length;
  }

  /* ── Geometry on the page ── */
  function pt(e) { var r = sizer.getBoundingClientRect(); return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom]; }
  function boxOf(s) { return { x: L.ox + s.x, y: L.oy + s.y, w: s.w, h: s.h }; }
  function bodyW() { return L.V ? L.A : L.Lg; }
  function bodyH() { return L.V ? L.Lg : L.A; }
  function shapeAt(p, pad, skip) {
    for (var i = m.shapes.length - 1; i >= 0; i--) {
      var s = m.shapes[i];
      if (s.id === skip) continue;
      var b = boxOf(s);
      if (p[0] >= b.x - pad && p[0] <= b.x + b.w + pad && p[1] >= b.y - pad && p[1] <= b.y + b.h + pad) return s;
    }
    return null;
  }
  function portsOf(s) {
    var P = S.ports(s), o = {};
    SIDES.forEach(function (sd) { o[sd] = [L.ox + P[sd][0], L.oy + P[sd][1]]; });
    return o;
  }
  function nearPort(s, p, rad) {
    var P = portsOf(s), best = null, bd = rad;
    SIDES.forEach(function (sd) { var d = Math.hypot(P[sd][0] - p[0], P[sd][1] - p[1]); if (d < bd) { bd = d; best = sd; } });
    return best;
  }
  /* The side of a shape's box nearest a point, and the place on it, as a
     link keeps them (an offset from the middle, a share of the side): null
     when the point is further than rad from every side, which leaves the
     sides automatic. Near the side's own port it takes the port; with Snap
     on, the place lines up with the grid. */
  function anchorAt(s, p, rad, free) {
    var b = boxOf(s), best = null, bd = rad;
    [['t', b.x, b.y, b.x + b.w, b.y], ['b', b.x, b.y + b.h, b.x + b.w, b.y + b.h], ['l', b.x, b.y, b.x, b.y + b.h], ['r', b.x + b.w, b.y, b.x + b.w, b.y + b.h]].forEach(function (e) {
      var d = Math.hypot(p[0] - clamp(p[0], e[1], e[3]), p[1] - clamp(p[1], e[2], e[4]));
      if (d < bd) { bd = d; best = e[0]; }
    });
    if (!best) return null;
    var H = best === 't' || best === 'b', len = H ? s.w : s.h, along = H ? clamp(p[0], b.x, b.x + b.w) : clamp(p[1], b.y, b.y + b.h);
    if (m.snap && !free) along = snapTo(along - (H ? L.ox : L.oy)) + (H ? L.ox : L.oy);
    along -= H ? b.x : b.y;
    var P = S.ports(s)[best], port = H ? P[0] - s.x : P[1] - s.y;
    if (Math.abs(along - port) < Math.max(6, 8 / zoom) || len < 1) return { side: best, off: 0 };
    return { side: best, off: Math.round(clamp(along / len - 0.5, -0.5, 0.5) * 1000) / 1000 };
  }
  function anchorPage(s, side, off) { var q = D.anchor(s, side, off); return [L.ox + q[0], L.oy + q[1]]; }
  function cellOf(kind, id) {
    var V = L.V, i, x = null;
    if (kind === 'lane') {
      L.lanes.forEach(function (q) { if (q.id === id) x = q; });
      if (!x) return null;
      return V ? { x: L.ox + x.a0, y: L.oy - L.hB, w: x.size, h: L.hB } : { x: L.ox - L.hB, y: L.oy + x.a0, w: L.hB, h: x.size };
    }
    if (kind === 'group') {
      L.G.list.forEach(function (q) { if (q.g.id === id) x = q; });
      if (!x) return null;
      var a0 = L.lanes[x.a].a0, a1 = L.lanes[x.b].a1;
      return V ? { x: L.ox + a0, y: L.oy - L.hB - L.gB + x.lv * D.BAND, w: a1 - a0, h: D.BAND }
        : { x: L.ox - L.hB - L.gB + x.lv * D.BAND, y: L.oy + a0, w: D.BAND, h: a1 - a0 };
    }
    if (kind === 'phase') {
      var at = 0, n = m.phases.length;
      for (i = 0; i < n; i++) {
        var p = m.phases[i], size = i === n - 1 ? Math.max(p.size, L.Lg - at) : p.size;
        if (p.id === id) return V ? { x: L.ox - L.pB, y: L.oy + at, w: L.pB, h: size } : { x: L.ox + at, y: L.oy - L.pB, w: size, h: L.pB };
        at += size;
      }
      return null;
    }
    if (kind === 'title') return L.tH ? { x: L.poolX + L.poolW / 2 - 220, y: D.MARGIN + 4, w: 440, h: 32 } : null;
    return null;
  }

  /* ── Lanes: shapes move with the lane they are in ── */
  function lanePos() { var at = 0, o = {}; m.lanes.forEach(function (l) { o[l.id] = { a0: at, size: l.size }; at += l.size; }); return o; }
  function laneIndexOf(s) {
    var c = D.across(m, s), at = 0;
    for (var i = 0; i < m.lanes.length; i++) { if (c < at + m.lanes[i].size) return i; at += m.lanes[i].size; }
    return m.lanes.length - 1;
  }
  // Where each shape sits in its lane, as a share of the lane's size.
  function laneSnap() {
    var pos = lanePos();
    return m.shapes.map(function (s) {
      var l = m.lanes[laneIndexOf(s)], p = pos[l.id];
      return { s: s, id: l.id, f: (D.across(m, s) - p.a0) / p.size };
    });
  }
  // Puts each shape back at its share of its lane; a shape whose lane is gone goes with it.
  function laneApply(snap) {
    var pos = lanePos(), gone = [];
    snap.forEach(function (o) {
      var p = pos[o.id];
      if (!p) { gone.push(o.s.id); return; }
      var c = p.a0 + o.f * p.size;
      if (m.orient === 'v') o.s.x = Math.round(c - o.s.w / 2); else o.s.y = Math.round(c - o.s.h / 2);
    });
    if (gone.length) dropShapes(gone);
    return gone.length;
  }
  function dropShapes(ids) {
    var set = {};
    ids.forEach(function (id) { set[id] = 1; });
    m.shapes = m.shapes.filter(function (s) { return !set[s.id]; });
    m.links = m.links.filter(function (k) { return !set[k.from] && !set[k.to]; });
  }
  function avgLane() {
    var t = 0;
    m.lanes.forEach(function (l) { t += l.size; });
    return m.lanes.length ? snapTo(t / m.lanes.length) : 140;
  }
  function addLane(after) {
    if (m.lanes.length >= MAX_LANES) return null;
    var i = m.lanes.length, P = lanePal().lanes, l = { id: nid('L'), name: 'Lane ' + (i + 1), color: P[i % P.length], size: avgLane() };
    var at = after ? m.lanes.indexOf(find(m.lanes, after)) : -1;
    if (at >= 0) {
      var snap = laneSnap();
      m.lanes.splice(at + 1, 0, l);
      laneApply(snap);
    } else m.lanes.push(l);
    return l;
  }
  function removeLanes(ids) {
    if (m.lanes.length - ids.length < 1) return -1;
    var snap = laneSnap(), set = {}, order = m.lanes.map(function (l) { return l.id; });
    ids.forEach(function (id) { set[id] = 1; });
    var ranges = m.groups.map(function (g) { var a = order.indexOf(g.from), b = order.indexOf(g.to); return [Math.min(a, b), Math.max(a, b)]; });
    m.lanes = m.lanes.filter(function (l) { return !set[l.id]; });
    var gone = laneApply(snap);
    m.groups = m.groups.filter(function (g, i) {
      var keep = order.slice(ranges[i][0], ranges[i][1] + 1).filter(function (id) { return !set[id]; });
      if (!keep.length) return false;
      g.from = keep[0]; g.to = keep[keep.length - 1];
      return true;
    });
    return gone;
  }
  function setLaneCount(n) {
    n = clamp(Math.round(n) || 1, 1, MAX_LANES);
    while (m.lanes.length < n) addLane();
    var gone = 0;
    if (m.lanes.length > n) gone = removeLanes(m.lanes.slice(n).map(function (l) { return l.id; }));
    pruneSel();
    commit();
    if (gone > 0) flash('Removed ' + plural(gone, 'shape') + ' with the lanes. Undo (Ctrl+Z) puts them back.');
  }
  function setLaneSize(l, v) {
    var snap = laneSnap();
    l.size = clamp(Math.round(v), MIN_LANE, 2000);
    laneApply(snap);
  }
  function reorderLanes(ids) {
    var snap = laneSnap();
    m.lanes = ids.map(function (id) { return find(m.lanes, id); }).filter(Boolean);
    laneApply(snap);
  }
  function setOrient(o) {
    if (m.orient === o) return;
    var T = { t: 'l', l: 't', b: 'r', r: 'b' };
    m.shapes.forEach(function (s) {
      var cx = s.x + s.w / 2, cy = s.y + s.h / 2;
      s.x = Math.round(cy - s.w / 2); s.y = Math.round(cx - s.h / 2);
    });
    m.links.forEach(function (k) { if (k.fs) k.fs = T[k.fs]; if (k.ts) k.ts = T[k.ts]; });
    m.orient = o;
    // A lane is made wide enough for the widest shape across it.
    var snap = laneSnap(), need = {};
    snap.forEach(function (q) { need[q.id] = Math.max(need[q.id] || 0, (o === 'v' ? q.s.w : q.s.h) + 30); });
    m.lanes.forEach(function (l) { if (need[l.id] > l.size) l.size = snapTo(need[l.id] + 5); });
    laneApply(snap);
    commit();
  }

  /* ── Shapes ── */
  // Centres s on (cx, cy) in the lane body, inside the lanes, on the grid,
  // and on the middle of its lane unless it lands well off it.
  function place(s, cx, cy) {
    var x = cx - s.w / 2, y = cy - s.h / 2;
    if (m.snap) { x = snapTo(x); y = snapTo(y); }
    if (L.V) { x = clamp(x, 0, Math.max(0, L.A - s.w)); y = Math.max(0, y); }
    else { y = clamp(y, 0, Math.max(0, L.A - s.h)); x = Math.max(0, x); }
    s.x = Math.round(x); s.y = Math.round(y);
    var c = D.across(m, s), pos = lanePos(), l = m.lanes[laneIndexOf(s)], mid = pos[l.id].a0 + l.size / 2;
    if (Math.abs(c - mid) < Math.max(16, l.size * 0.3)) { if (L.V) s.x = Math.round(mid - s.w / 2); else s.y = Math.round(mid - s.h / 2); }
  }
  function addShape(type, p) {
    var def = S.get(type), s = { id: nid('s'), type: def.id, x: 0, y: 0, w: def.w, h: def.h, text: '' };
    place(s, p[0] - L.ox, p[1] - L.oy);
    m.shapes.push(s);
    return s;
  }
  // A shape added with a click: after the selected shape, in its lane, or at
  // the end of the selected lane (the first lane when none is).
  function addShapeAuto(type) {
    var def = S.get(type), V = L.V, pos = lanePos(), gap = 50;
    var after = sel.kind === 'shape' && sel.ids.length === 1 ? shape(sel.ids[0]) : null;
    var lane = after ? m.lanes[laneIndexOf(after)] : sel.kind === 'lane' ? find(m.lanes, sel.ids[0]) : m.lanes[0];
    if (!lane) lane = m.lanes[0];
    var alongSize = V ? def.h : def.w, along;
    if (after) along = (V ? after.y + after.h : after.x + after.w) + gap + alongSize / 2;
    else {
      var end = 0;
      m.shapes.forEach(function (s) { if (m.lanes[laneIndexOf(s)] === lane) end = Math.max(end, V ? s.y + s.h : s.x + s.w); });
      along = (end ? end + gap : 40) + alongSize / 2;
    }
    var across = pos[lane.id].a0 + lane.size / 2;
    var s = addShape(type, V ? [L.ox + across, L.oy + along] : [L.ox + along, L.oy + across]);
    setSel('shape', [s.id]);
    commit();
    reveal(boxOf(s));
    return s;
  }
  function addLink(a, b, fs, ts, quiet, ta) {
    var dup = null;
    m.links.forEach(function (k) { if (k.from === a.id && k.to === b.id) dup = k; });
    if (dup) { setSel('link', [dup.id]); return dup; }
    var d = m.defaults, k = { id: nid('k'), from: a.id, to: b.id, route: d.route, dash: d.dash, sw: d.sw, start: 'none', end: d.end, label: '' };
    // A side is kept only where it differs from the one the line would take.
    var g = D.linkGeom(m, L, k, index());
    if (fs && g && fs !== g.fs) k.fs = fs;
    if (ts && g && (ts !== g.ts || ta)) k.ts = ts;
    if (k.ts && ta) k.ta = ta;
    m.links.push(k);
    if (!quiet) { setSel('link', [k.id]); commit(); }
    return k;
  }
  function delSel() {
    var k = sel.kind, ids = sel.ids, gone = 0;
    if (!k) return;
    if (k === 'shape') dropShapes(ids);
    else if (k === 'link') m.links = m.links.filter(function (x) { return ids.indexOf(x.id) < 0; });
    else if (k === 'lane') { gone = removeLanes(ids); if (gone < 0) { flash('A diagram keeps at least one lane.'); return; } }
    else if (k === 'group') m.groups = m.groups.filter(function (x) { return ids.indexOf(x.id) < 0; });
    else if (k === 'phase') m.phases = m.phases.filter(function (x) { return ids.indexOf(x.id) < 0; });
    else if (k === 'title') m.showTitle = false;
    setSel('', []);
    commit(true);
    if (gone > 0) flash('Removed the lane and its ' + plural(gone, 'shape') + '. Undo (Ctrl+Z) puts them back.');
  }
  function copySel() {
    var list = selShapes();
    if (!list.length) return false;
    var set = {};
    list.forEach(function (s) { set[s.id] = 1; });
    clip = { n: 0, shapes: clone(list), links: clone(m.links.filter(function (k) { return set[k.from] && set[k.to]; })) };
    return true;
  }
  function paste(src, off) {
    if (!src) return;
    var map = {}, ids = [];
    src.shapes.forEach(function (s) {
      var c = clone(s);
      c.id = nid('s'); map[s.id] = c.id;
      c.x += off; c.y += off;
      if (L.V) c.x = clamp(c.x, 0, Math.max(0, L.A - c.w)); else c.y = clamp(c.y, 0, Math.max(0, L.A - c.h));
      m.shapes.push(c); ids.push(c.id);
    });
    src.links.forEach(function (k) { var c = clone(k); c.id = nid('k'); c.from = map[k.from]; c.to = map[k.to]; m.links.push(c); });
    setSel('shape', ids);
    commit();
  }
  function duplicate() {
    var keep = clip;
    if (copySel()) paste(clip, 20);
    clip = keep;
  }
  function changeType(s, type) {
    var d = S.get(type), cx = s.x + s.w / 2, cy = s.y + s.h / 2;
    s.type = d.id;
    if (d.lock) { var z = Math.min(s.w, s.h); s.w = z; s.h = z; }
    s.x = Math.round(cx - s.w / 2); s.y = Math.round(cy - s.h / 2);
  }
  function alignSel(how) {
    var list = selShapes();
    if (list.length < 2) return;
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    list.forEach(function (s) { x0 = Math.min(x0, s.x); y0 = Math.min(y0, s.y); x1 = Math.max(x1, s.x + s.w); y1 = Math.max(y1, s.y + s.h); });
    list.forEach(function (s) {
      if (how === 'left') s.x = x0; else if (how === 'right') s.x = x1 - s.w; else if (how === 'center') s.x = Math.round((x0 + x1) / 2 - s.w / 2);
      else if (how === 'top') s.y = y0; else if (how === 'bottom') s.y = y1 - s.h; else if (how === 'middle') s.y = Math.round((y0 + y1) / 2 - s.h / 2);
    });
    commit();
  }
  function distribute(axis) {
    var list = selShapes();
    if (list.length < 3) return;
    var c = function (s) { return axis === 'x' ? s.x + s.w / 2 : s.y + s.h / 2; };
    list.sort(function (a, b) { return c(a) - c(b); });
    var a = c(list[0]), b = c(list[list.length - 1]), stepV = (b - a) / (list.length - 1);
    list.forEach(function (s, i) { var v = a + stepV * i; if (axis === 'x') s.x = Math.round(v - s.w / 2); else s.y = Math.round(v - s.h / 2); });
    commit();
  }
  function reorder(front) {
    var set = {};
    sel.ids.forEach(function (id) { set[id] = 1; });
    var inSel = m.shapes.filter(function (s) { return set[s.id]; }), rest = m.shapes.filter(function (s) { return !set[s.id]; });
    m.shapes = front ? rest.concat(inSel) : inSel.concat(rest);
    commit();
  }
  var nudgeTimer = null;
  function nudge(key, big) {
    var d = (m.snap ? SNAP : 1) * (big ? 5 : 1), dx = key === 'ArrowLeft' ? -d : key === 'ArrowRight' ? d : 0, dy = key === 'ArrowUp' ? -d : key === 'ArrowDown' ? d : 0;
    selShapes().forEach(function (s) { s.x = Math.max(0, s.x + dx); s.y = Math.max(0, s.y + dy); });
    draw();
    clearTimeout(nudgeTimer);
    nudgeTimer = setTimeout(function () { commit(); }, 450);
  }

  /* ── The overlay: handles, ports, guides ── */
  var ACC = 'stroke:var(--accent)';
  function rectSvg(b, attrs) { return '<rect x="' + r2(b.x) + '" y="' + r2(b.y) + '" width="' + r2(b.w) + '" height="' + r2(b.h) + '" ' + attrs + '/>'; }
  function portSvg(s, k, hot) {
    var P = portsOf(s), out = '';
    SIDES.forEach(function (sd) {
      var q = P[sd], on = hot === sd;
      out += '<circle cx="' + r2(q[0]) + '" cy="' + r2(q[1]) + '" r="' + r2((on ? 6 : 4.5) * k) + '" style="fill:' + (on ? 'var(--accent)' : '#fff') + ';' + ACC + '" stroke-width="' + r2(1.6 * k) + '"/>' +
        '<circle class="ov-port" data-port="' + sd + '" data-s="' + s.id + '" cx="' + r2(q[0]) + '" cy="' + r2(q[1]) + '" r="' + r2(10 * k) + '" fill="transparent"/>';
    });
    return out;
  }
  function drawOverlay() {
    if (EMBED || !L) { ov.innerHTML = ''; return; }
    // o: drawn first; top: the selection's own handles, drawn over everything so a
    // neighbour's connection dot never takes a press meant for them.
    var k = 1 / zoom, o = [], top = [], V = L.V, busy = drag && drag.mode !== 'tap' && drag.mode !== 'pan' && drag.mode !== 'pinch';
    var line = function (x1, y1, x2, y2, attr, cur) {
      o.push('<path class="ov-hit" d="M' + r2(x1) + ' ' + r2(y1) + 'L' + r2(x2) + ' ' + r2(y2) + '" stroke-width="' + r2(10 * k) + '" ' + attr + ' style="cursor:' + cur + '"/>');
    };
    // The edges that resize a lane, a phase and the lanes' length
    if (!busy) {
      L.lanes.forEach(function (ln, i) {
        if (V) line(L.ox + ln.a1, L.oy - L.hB, L.ox + ln.a1, L.oy, 'data-lsep="' + i + '"', 'ew-resize');
        else line(L.ox - L.hB, L.oy + ln.a1, L.ox, L.oy + ln.a1, 'data-lsep="' + i + '"', 'ns-resize');
      });
      var at = 0;
      m.phases.forEach(function (p, i) {
        if (i === m.phases.length - 1) return;
        at += p.size;
        if (V) line(L.ox - L.pB, L.oy + at, L.ox, L.oy + at, 'data-psep="' + i + '"', 'ns-resize');
        else line(L.ox + at, L.oy - L.pB, L.ox + at, L.oy, 'data-psep="' + i + '"', 'ew-resize');
      });
      if (V) line(L.ox, L.oy + L.Lg, L.ox + L.A, L.oy + L.Lg, 'data-lend="1"', 'ns-resize');
      else line(L.ox + L.Lg, L.oy, L.ox + L.Lg, L.oy + L.A, 'data-lend="1"', 'ew-resize');
    }
    var dash = 'stroke-dasharray="' + r2(4 * k) + ' ' + r2(3 * k) + '"';
    // The selection
    if (sel.kind === 'shape') {
      var list = selShapes();
      list.forEach(function (s) {
        var b = boxOf(s);
        o.push(rectSvg({ x: b.x - 3 * k, y: b.y - 3 * k, w: b.w + 6 * k, h: b.h + 6 * k }, 'fill="none" style="' + ACC + '" stroke-width="' + r2(1.5 * k) + '" ' + dash));
      });
      if (list.length === 1 && (!drag || drag.mode === 'resize' || drag.mode === 'tap' || drag.mode === 'pan' || drag.mode === 'pinch')) {
        var b = boxOf(list[0]), hs = 9 * k;
        [['nw', 0, 0, 'nwse'], ['ne', 1, 0, 'nesw'], ['se', 1, 1, 'nwse'], ['sw', 0, 1, 'nesw']].forEach(function (h) {
          top.push(rectSvg({ x: b.x + h[1] * b.w - hs / 2, y: b.y + h[2] * b.h - hs / 2, w: hs, h: hs },
            'class="ov-handle" data-h="' + h[0] + '" rx="' + r2(1.5 * k) + '" style="fill:#fff;' + ACC + ';cursor:' + h[3] + '-resize" stroke-width="' + r2(1.5 * k) + '"'));
        });
      }
    } else if (sel.kind === 'link' && !busy) {
      var kk = link(sel.ids[0]), g = kk && D.linkGeom(m, L, kk, index());
      if (g) {
        var d = g.route === 'curve' ? 'M' + g.curve[0].join(' ') + ' C' + g.curve[1].join(' ') + ' ' + g.curve[2].join(' ') + ' ' + g.curve[3].join(' ')
          : g.pts.map(function (p, i) { return (i ? 'L' : 'M') + r2(p[0]) + ' ' + r2(p[1]); }).join(' ');
        o.push('<path d="' + d + '" fill="none" style="' + ACC + '" stroke-width="' + r2(5 * k) + '" stroke-opacity=".3" stroke-linecap="round" stroke-linejoin="round"/>');
        if (g.seg && g.route === 'ortho') {
          var sa = g.pts[g.seg[0]], sb = g.pts[g.seg[0] + 1], bx = (sa[0] + sb[0]) / 2, by = (sa[1] + sb[1]) / 2, bw = (g.seg[1] ? 16 : 7) * k, bh = (g.seg[1] ? 7 : 16) * k;
          top.push(rectSvg({ x: bx - bw / 2, y: by - bh / 2, w: bw, h: bh }, 'class="ov-bend" data-bend="1" rx="' + r2(2.5 * k) + '" style="fill:#fff;' + ACC + ';cursor:' + (g.seg[1] ? 'ns' : 'ew') + '-resize" stroke-width="' + r2(1.6 * k) + '"'));
        }
        [['from', g.p1], ['to', g.p2]].forEach(function (e) {
          top.push('<circle class="ov-end" data-end="' + e[0] + '" cx="' + r2(e[1][0]) + '" cy="' + r2(e[1][1]) + '" r="' + r2(6 * k) + '" style="fill:#fff;' + ACC + '" stroke-width="' + r2(2 * k) + '"/>');
        });
        if (String(kk.label || '').trim()) {
          var lb = labelBox(kk, g);
          top.push(rectSvg({ x: lb.x - 2 * k, y: lb.y - 2 * k, w: lb.w + 4 * k, h: lb.h + 4 * k }, 'class="ov-label" data-lbl="1" fill="transparent" style="' + ACC + '" stroke-width="' + r2(1.2 * k) + '" ' + dash));
        }
      }
    } else if (sel.kind === 'lane' || sel.kind === 'group' || sel.kind === 'phase' || sel.kind === 'title') {
      sel.ids.forEach(function (id) {
        var c = cellOf(sel.kind, id);
        if (c) o.push(rectSvg({ x: c.x + 1.5 * k, y: c.y + 1.5 * k, w: c.w - 3 * k, h: c.h - 3 * k }, 'fill="none" style="' + ACC + '" stroke-width="' + r2(2.5 * k) + '"'));
        if (sel.kind === 'lane') {
          var q = null;
          L.lanes.forEach(function (x) { if (x.id === id) q = x; });
          if (q) o.push(rectSvg(V ? { x: L.ox + q.a0, y: L.oy, w: q.size, h: L.Lg } : { x: L.ox, y: L.oy + q.a0, w: L.Lg, h: q.size }, 'fill="none" style="' + ACC + '" stroke-width="' + r2(1.5 * k) + '" ' + dash));
        }
      });
    }
    // Ports: on the shape under the pointer and on a lone selected shape
    if (!busy) {
      var shown = {};
      if (hoverId && shape(hoverId)) shown[hoverId] = 1;
      if (sel.kind === 'shape' && sel.ids.length === 1 && shape(sel.ids[0])) shown[sel.ids[0]] = 1;
      Object.keys(shown).forEach(function (id) { o.push(portSvg(shape(id), k)); });
    }
    if (dragOv) o.push(dragOv);
    ov.innerHTML = o.join('') + top.join('');
  }
  function labelBox(k, g) {
    var fs = k.lfs || 12, lines = D.wrap(k.label, 160, fs, 600, false, m.font), w = 0;
    lines.forEach(function (ln) { w = Math.max(w, D.measure(ln, fs, 600, false, m.font)); });
    var h = lines.length * fs * 1.25;
    return { x: g.mid[0] - w / 2 - 4, y: g.mid[1] - h / 2 - 2, w: w + 8, h: h + 4 };
  }

  /* ── Pointer: select, move, resize, connect, lanes ── */
  function isDouble(e, key) {
    var now = Date.now(), d = !!lastTap && lastTap.key === key && now - lastTap.t < 400 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 10;
    lastTap = d ? null : { key: key, t: now, x: e.clientX, y: e.clientY };
    return d;
  }
  function pinchOf() {
    var a = [];
    ptrs.forEach(function (v) { a.push(v); });
    return { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 };
  }
  function capture(e) { try { scroll.setPointerCapture(e.pointerId); } catch (x) { /* a pointer the page lost */ } }
  function edgeScroll(e) {
    var r = scroll.getBoundingClientRect(), mg = 26, dx = 0, dy = 0;
    if (e.clientX < r.left + mg) dx = -14; else if (e.clientX > r.right - mg) dx = 14;
    if (e.clientY < r.top + mg) dy = -14; else if (e.clientY > r.bottom - mg) dy = 14;
    if (dx) scroll.scrollLeft += dx;
    if (dy) scroll.scrollTop += dy;
  }
  function onDown(e) {
    if (EMBED || !L) return;
    var t = e.target;
    if (t === edit) return;
    if (editing) finishEdit();
    closePop();
    if (e.pointerType === 'touch') {
      if (e.isPrimary) ptrs.clear();
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) {
        // Two fingers: pinch to zoom and pan, whatever the first one started.
        var first = null;
        ptrs.forEach(function (v, k) { if (k !== e.pointerId) first = { id: k, x: v.x, y: v.y }; });
        if (drag && first) onUp({ type: 'pointercancel', pointerId: first.id, clientX: first.x, clientY: first.y, target: scroll });
        var two = pinchOf();
        drag = { mode: 'pinch', d0: two.d, mx: two.x, my: two.y };
        capture(e);
        e.preventDefault();
        return;
      }
      if (ptrs.size > 2) return;
    }
    if (e.button === 1 || (e.button === 0 && spaceDown)) {
      e.preventDefault();
      drag = { mode: 'pan', x: e.clientX, y: e.clientY, sl: scroll.scrollLeft, st: scroll.scrollTop };
      scroll.classList.add('is-panning');
      capture(e);
      return;
    }
    if (e.button !== 0) return;
    try { scroll.focus({ preventScroll: true }); } catch (x) { scroll.focus(); }
    var p = pt(e), touch = e.pointerType === 'touch';
    var oh = t.closest ? t.closest('[data-h],[data-port],[data-end],[data-bend],[data-lbl],[data-lsep],[data-psep],[data-lend]') : null;
    var gk = !oh && t.closest ? t.closest('[data-k]') : null;
    var key = oh ? 'ov:' + (oh.getAttribute('data-lbl') ? 'lbl' : oh.hasAttribute('data-bend') ? 'bend' : '') : gk ? gk.getAttribute('data-k') : 'sheet';
    var dbl = isDouble(e, key);
    if (oh) {
      e.preventDefault();
      capture(e);
      if (oh.hasAttribute('data-h')) {
        var s = shape(sel.ids[0]);
        if (s) drag = { mode: 'resize', h: oh.getAttribute('data-h'), s: s, o: { x: s.x, y: s.y, w: s.w, h: s.h }, p: p };
      } else if (oh.hasAttribute('data-port')) drag = { mode: 'connect', from: oh.getAttribute('data-s'), side: oh.getAttribute('data-port'), p: p, cur: p };
      else if (oh.hasAttribute('data-end')) drag = { mode: 'end', link: sel.ids[0], which: oh.getAttribute('data-end'), p: p };
      else if (oh.hasAttribute('data-bend')) {
        var kb = link(sel.ids[0]);
        if (!kb) return;
        if (dbl) { delete kb.mo; commit(true); return; }
        // The bend is measured from where the elbow runs on its own.
        var k0 = clone(kb);
        delete k0.mo;
        var g0 = D.linkGeom(m, L, k0, index());
        if (g0 && g0.seg) drag = { mode: 'bend', link: kb.id, p: p, axis: g0.seg[1], c0: g0.pts[g0.seg[0]][g0.seg[1]] };
      }
      else if (oh.hasAttribute('data-lbl')) {
        if (dbl) { startEdit('link', sel.ids[0]); return; }
        drag = { mode: 'label', link: sel.ids[0], p: p };
      } else if (oh.hasAttribute('data-lsep')) {
        var ln = m.lanes[+oh.getAttribute('data-lsep')];
        if (ln) drag = { mode: 'lane', lane: ln, o: ln.size, p: p, snap: laneSnap() };
      } else if (oh.hasAttribute('data-psep')) {
        var ph = m.phases[+oh.getAttribute('data-psep')];
        if (ph) drag = { mode: 'phase', ph: ph, o: ph.size, p: p };
      } else drag = { mode: 'len', o: L.Lg, p: p };
      return;
    }
    var kind = key.split(':')[0], id = key.slice(kind.length + 1);
    if (kind === 'shape' && shape(id)) {
      e.preventDefault();
      capture(e);
      if (dbl) { setSel('shape', [id]); startEdit('shape', id); return; }
      var was = sel.kind === 'shape' && sel.ids.indexOf(id) >= 0, add = e.shiftKey || e.ctrlKey || e.metaKey;
      if (add) { if (!was) setSel('shape', (sel.kind === 'shape' ? sel.ids : []).concat(id)); }
      else if (!was) setSel('shape', [id]);
      drag = { mode: 'move', id: id, p: p, was: was, add: add, o: {}, moved: false, cx: [], cy: [] };
      sel.ids.forEach(function (sid) { var q = shape(sid); if (q) drag.o[sid] = [q.x, q.y]; });
      // What a moved shape lines up with: the middles of the others and of the lanes
      m.shapes.forEach(function (q) { if (!drag.o[q.id]) { drag.cx.push(q.x + q.w / 2); drag.cy.push(q.y + q.h / 2); } });
      var pos = lanePos();
      m.lanes.forEach(function (l) { (L.V ? drag.cx : drag.cy).push(pos[l.id].a0 + l.size / 2); });
      return;
    }
    if (kind === 'link' && link(id)) {
      e.preventDefault();
      setSel('link', [id]);
      if (dbl) startEdit('link', id);
      return;
    }
    if (kind === 'lanehead' || kind === 'group' || kind === 'phase' || kind === 'title') {
      e.preventDefault();
      var sk = kind === 'lanehead' ? 'lane' : kind, sid2 = kind === 'title' ? 'title' : id;
      setSel(sk, [sid2]);
      if (dbl) startEdit(sk, sid2);
      return;
    }
    // A lane's body or the sheet around it
    if (dbl) { e.preventDefault(); addTextAt(p); return; }
    // A plain drag on the empty sheet moves the view; Shift or Ctrl draws a box to
    // select. On a touch screen a vertical swipe there still scrolls the page.
    if (touch || !(e.shiftKey || e.ctrlKey || e.metaKey)) {
      if (!touch) e.preventDefault();
      capture(e);
      drag = { mode: 'pan', sheet: true, moved: false, x: e.clientX, y: e.clientY, sl: scroll.scrollLeft, st: scroll.scrollTop };
      return;
    }
    e.preventDefault();
    capture(e);
    drag = { mode: 'marquee', p: p, add: e.shiftKey || e.ctrlKey || e.metaKey, base: sel.kind === 'shape' ? sel.ids.slice() : [], moved: false };
  }
  function guideOv(axis, v) {
    var k = 1 / zoom;
    var d = axis === 'x' ? 'M' + r2(L.ox + v) + ' ' + r2(L.oy) + ' V' + r2(L.oy + bodyH()) : 'M' + r2(L.ox) + ' ' + r2(L.oy + v) + ' H' + r2(L.ox + bodyW());
    return '<path d="' + d + '" fill="none" style="stroke:var(--accent-2,#C46A7E)" stroke-width="' + r2(1.2 * k) + '" stroke-dasharray="' + r2(5 * k) + ' ' + r2(3 * k) + '"/>';
  }
  function nearest(v, list, tol) { var best = null, bd = tol; list.forEach(function (c) { var d = Math.abs(c - v); if (d < bd) { bd = d; best = c; } }); return best; }
  function onMove(e) {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!drag) { hoverAt(e); return; }
    var d = drag, p, dx, dy, k = 1 / zoom;
    if (d.mode === 'pinch') {
      if (ptrs.size < 2) return;
      var two = pinchOf();
      scroll.scrollLeft -= two.x - d.mx; scroll.scrollTop -= two.y - d.my;
      userView = true;
      if (d.d0 > 0) zoomTo(zoom * two.d / d.d0, two.x, two.y);
      d.d0 = two.d; d.mx = two.x; d.my = two.y;
      return;
    }
    if (d.mode === 'pan') {
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) <= 3) return;
      if (!d.moved) { d.moved = true; scroll.classList.add('is-panning'); }
      scroll.scrollLeft = d.sl - (e.clientX - d.x); scroll.scrollTop = d.st - (e.clientY - d.y);
      return;
    }
    if (d.mode === 'tap') { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) drag = null; return; }
    if (d.mode === 'pal') { palMove(e); return; }
    p = pt(e);
    dx = p[0] - d.p[0]; dy = p[1] - d.p[1];
    if (d.mode === 'move') {
      if (!d.moved && Math.hypot(dx, dy) * zoom < 4) return;
      d.moved = true;
      edgeScroll(e);
      var s0 = shape(d.id), o0 = d.o[d.id];
      if (!s0 || !o0) return;
      var nx = o0[0] + dx, ny = o0[1] + dy, ov2 = '';
      if (m.snap && !e.altKey) {
        nx = snapTo(nx); ny = snapTo(ny);
        var gx = nearest(o0[0] + dx + s0.w / 2, d.cx, 7 * k), gy = nearest(o0[1] + dy + s0.h / 2, d.cy, 7 * k);
        if (gx != null) { nx = gx - s0.w / 2; ov2 += guideOv('x', gx); }
        if (gy != null) { ny = gy - s0.h / 2; ov2 += guideOv('y', gy); }
      }
      var ddx = nx - o0[0], ddy = ny - o0[1], x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      Object.keys(d.o).forEach(function (id) { var q = shape(id); if (!q) return; x0 = Math.min(x0, d.o[id][0]); y0 = Math.min(y0, d.o[id][1]); x1 = Math.max(x1, d.o[id][0] + q.w); y1 = Math.max(y1, d.o[id][1] + q.h); });
      // The selection stays inside the lanes, and never left of or above their start
      if (L.V) { ddx = clamp(ddx, -x0, Math.max(-x0, L.A - x1)); ddy = Math.max(ddy, -y0); }
      else { ddy = clamp(ddy, -y0, Math.max(-y0, L.A - y1)); ddx = Math.max(ddx, -x0); }
      Object.keys(d.o).forEach(function (id) { var q = shape(id); if (q) { q.x = Math.round(d.o[id][0] + ddx); q.y = Math.round(d.o[id][1] + ddy); } });
      dragOv = ov2;
      schedDraw();
      return;
    }
    if (d.mode === 'resize') {
      edgeScroll(e);
      var o = d.o, h = d.h, s = d.s, X0 = o.x, Y0 = o.y, X1 = o.x + o.w, Y1 = o.y + o.h, free = e.altKey || !m.snap;
      if (h.indexOf('w') >= 0) X0 = free ? X0 + dx : snapTo(X0 + dx);
      if (h.indexOf('e') >= 0) X1 = free ? X1 + dx : snapTo(X1 + dx);
      if (h.indexOf('n') >= 0) Y0 = free ? Y0 + dy : snapTo(Y0 + dy);
      if (h.indexOf('s') >= 0) Y1 = free ? Y1 + dy : snapTo(Y1 + dy);
      if (X1 - X0 < MIN_SHAPE) { if (h.indexOf('w') >= 0) X0 = X1 - MIN_SHAPE; else X1 = X0 + MIN_SHAPE; }
      if (Y1 - Y0 < MIN_SHAPE) { if (h.indexOf('n') >= 0) Y0 = Y1 - MIN_SHAPE; else Y1 = Y0 + MIN_SHAPE; }
      if (S.get(s.type).lock || e.shiftKey) {
        var ratio = o.w / o.h, w = X1 - X0, hh = Y1 - Y0;
        if (w / hh > ratio) w = hh * ratio; else hh = w / ratio;
        if (h.indexOf('w') >= 0) X0 = X1 - w; else X1 = X0 + w;
        if (h.indexOf('n') >= 0) Y0 = Y1 - hh; else Y1 = Y0 + hh;
      }
      s.x = Math.round(X0); s.y = Math.round(Y0); s.w = Math.round(X1 - X0); s.h = Math.round(Y1 - Y0);
      schedDraw();
      return;
    }
    if (d.mode === 'connect' || d.mode === 'end') {
      edgeScroll(e);
      var kl = d.mode === 'end' ? link(d.link) : null, from, start;
      if (d.mode === 'connect') { from = shape(d.from); start = from ? portsOf(from)[d.side] : d.p; }
      else {
        if (!kl) return;
        var g = D.linkGeom(m, L, kl, index());
        start = d.which === 'from' ? g.p2 : g.p1;
        from = shape(d.which === 'from' ? kl.to : kl.from);
      }
      var tgt = shapeAt(p, 12 * k, from ? from.id : null), an = tgt ? anchorAt(tgt, p, 12 * k, e.altKey) : null;
      var end = an ? anchorPage(tgt, an.side, an.off) : p;
      var ov3 = '<path d="M' + r2(start[0]) + ' ' + r2(start[1]) + ' L' + r2(end[0]) + ' ' + r2(end[1]) + '" fill="none" style="' + ACC + '" stroke-width="' + r2(2 * k) + '" stroke-dasharray="' + r2(6 * k) + ' ' + r2(4 * k) + '"/>';
      if (tgt) {
        ov3 += rectSvg((function (b) { return { x: b.x - 4 * k, y: b.y - 4 * k, w: b.w + 8 * k, h: b.h + 8 * k }; })(boxOf(tgt)), 'fill="none" style="' + ACC + '" stroke-width="' + r2(2 * k) + '" rx="' + r2(4 * k) + '"') + portSvg(tgt, k, an && !an.off ? an.side : null);
        if (an && an.off) ov3 += '<circle cx="' + r2(end[0]) + '" cy="' + r2(end[1]) + '" r="' + r2(5 * k) + '" style="' + ACC + ';fill:var(--accent)" stroke-width="' + r2(1.5 * k) + '"/>';
      }
      dragOv = ov3;
      drawOverlay();
      return;
    }
    if (d.mode === 'bend') {
      var kn = link(d.link);
      if (!kn) return;
      edgeScroll(e);
      var bv = p[d.axis], bo = d.axis ? L.oy : L.ox;
      if (m.snap && !e.altKey) bv = snapTo(bv - bo) + bo;
      kn.mo = Math.round(bv - d.c0);
      if (!kn.mo) delete kn.mo;
      schedDraw();
      return;
    }
    if (d.mode === 'label') {
      var kk = link(d.link);
      if (!kk) return;
      var gg = D.linkGeom(m, L, kk, index());
      if (gg) { kk.lp = Math.round(D.nearestT(gg.pts, p) * 1000) / 1000; schedDraw(); }
      return;
    }
    if (d.mode === 'lane') {
      var nv = d.o + (L.V ? dx : dy);
      if (m.snap && !e.altKey) nv = snapTo(nv);
      d.lane.size = clamp(Math.round(nv), MIN_LANE, 2000);
      laneApply(d.snap);
      schedDraw();
      return;
    }
    if (d.mode === 'phase') {
      var pv = d.o + (L.V ? dy : dx);
      if (m.snap && !e.altKey) pv = snapTo(pv);
      d.ph.size = clamp(Math.round(pv), 40, 20000);
      schedDraw();
      return;
    }
    if (d.mode === 'len') {
      var lv = d.o + (L.V ? dy : dx);
      if (m.snap && !e.altKey) lv = snapTo(lv);
      m.len = clamp(Math.round(lv), 200, 20000);
      schedDraw();
      return;
    }
    if (d.mode === 'marquee') {
      if (!d.moved && Math.hypot(dx, dy) * zoom < 4) return;
      d.moved = true;
      edgeScroll(e);
      var bx = { x: Math.min(d.p[0], p[0]), y: Math.min(d.p[1], p[1]), w: Math.abs(dx), h: Math.abs(dy) };
      var hits = d.base.slice();
      m.shapes.forEach(function (s) {
        var b = boxOf(s);
        if (b.x < bx.x + bx.w && b.x + b.w > bx.x && b.y < bx.y + bx.h && b.y + b.h > bx.y && hits.indexOf(s.id) < 0) hits.push(s.id);
      });
      sel = { kind: hits.length ? 'shape' : '', ids: hits };
      dragOv = rectSvg(bx, 'fill="var(--accent)" fill-opacity=".08" style="' + ACC + '" stroke-width="' + r2(k) + '" stroke-dasharray="' + r2(4 * k) + ' ' + r2(3 * k) + '"');
      drawOverlay();
    }
  }
  function hoverAt(e) {
    if (EMBED || !L || editing) return;
    var inside = e.target && e.target.closest && e.target.closest('#slScroll');
    var s = inside ? shapeAt(pt(e), 10 / zoom) : null, id = s ? s.id : null;
    if (id !== hoverId) { hoverId = id; drawOverlay(); }
  }
  function onUp(e) {
    ptrs.delete(e.pointerId);
    if (!drag) return;
    if (drag.mode === 'pinch') { if (ptrs.size < 2) { drag = null; scroll.classList.remove('is-panning'); } return; }
    var d = drag, cancel = e.type === 'pointercancel';
    drag = null; dragOv = '';
    scroll.classList.remove('is-panning');
    try { scroll.releasePointerCapture(e.pointerId); } catch (x) { /* never captured */ }
    switch (d.mode) {
      case 'move':
        if (d.moved) commit();
        else if (d.add && d.was) setSel('shape', sel.ids.filter(function (x) { return x !== d.id; }));
        else if (!d.add && d.was && sel.ids.length > 1) setSel('shape', [d.id]);
        else drawOverlay();
        break;
      case 'resize': case 'label': case 'lane': case 'phase': case 'len': case 'bend':
        commit(true);
        break;
      case 'connect':
        if (!cancel) finishConnect(d, pt(e));
        drawOverlay();
        break;
      case 'end':
        if (!cancel) finishEnd(d, pt(e), e.altKey);
        drawOverlay();
        break;
      case 'marquee':
        if (!d.moved && !d.add) setSel('', []); else setSel('shape', sel.ids);
        break;
      case 'pan':
        if (d.sheet && !d.moved && !cancel) setSel('', []);
        break;
      case 'tap':
        if (!cancel) setSel('', []);
        break;
      case 'pal':
        palUp(d, e, cancel);
        break;
      default:
        drawOverlay();
    }
  }
  function finishConnect(d, p) {
    var from = shape(d.from), k = 1 / zoom;
    if (!from) return;
    var to = shapeAt(p, 12 * k, d.from);
    if (to) { var an = anchorAt(to, p, 12 * k); addLink(from, to, d.side, an && an.side, false, an && an.off); return; }
    if (Math.hypot(p[0] - d.p[0], p[1] - d.p[1]) * zoom < 30) return;
    // Dropped on the empty sheet: a new step there, joined to this one.
    var s = addShape(BPMN_FLOW.test(from.type) ? 'task' : 'process', p);
    addLink(from, s, d.side, null, true);
    setSel('shape', [s.id]);
    commit();
    startEdit('shape', s.id);
  }
  /* An end dropped on a shape meets it where it was dropped: by the side it
     was dropped on, that far along it. Dropped well inside, the sides are
     automatic again. A press that did not move leaves it as it was. */
  function finishEnd(d, p, free) {
    var kl = link(d.link), k = 1 / zoom;
    if (!kl || Math.hypot(p[0] - d.p[0], p[1] - d.p[1]) * zoom < 3) return;
    var other = d.which === 'from' ? kl.to : kl.from, t = shapeAt(p, 12 * k, other);
    if (!t) return;
    var an = anchorAt(t, p, 12 * k, free), sk = d.which === 'from' ? 'fs' : 'ts', ak = d.which === 'from' ? 'fa' : 'ta';
    kl[d.which] = t.id;
    if (an) kl[sk] = an.side; else delete kl[sk];
    if (an && an.off) kl[ak] = an.off; else delete kl[ak];
    commit(true);
  }
  function addTextAt(p) {
    if (p[0] < L.ox || p[1] < L.oy || p[0] > L.ox + bodyW() || p[1] > L.oy + bodyH()) return;
    var s = addShape('text', p);
    setSel('shape', [s.id]);
    commit();
    startEdit('shape', s.id);
  }

  /* ── Writing in place ── */
  function editInfo(kind, id) {
    var c, s, lk, b;
    if (kind === 'shape') {
      s = shape(id);
      if (!s) return null;
      lk = D.shapeLook(m, s);
      var tb0 = lk.def.tb || [0.04, 0.06, 0.96, 0.94], x = L.ox + s.x, y = L.oy + s.y;
      b = { x: x + tb0[0] * s.w + 4, y: y + tb0[1] * s.h + 2, w: (tb0[2] - tb0[0]) * s.w - 8, h: (tb0[3] - tb0[1]) * s.h - 4 };
      return { box: b, fs: lk.fs, bold: lk.bold, italic: lk.italic, align: lk.align, value: s.text || '' };
    }
    if (kind === 'link') {
      var kl = link(id), g = kl && D.linkGeom(m, L, kl, index());
      if (!g) return null;
      var fs = kl.lfs || 12;
      return { box: { x: g.mid[0] - 80, y: g.mid[1] - fs, w: 160, h: fs * 2 }, fs: fs, bold: true, align: 'center', value: kl.label || '' };
    }
    c = cellOf(kind, id);
    if (!c) return null;
    var item = kind === 'lane' ? find(m.lanes, id) : kind === 'group' ? find(m.groups, id) : kind === 'phase' ? find(m.phases, id) : null;
    var turned = (kind === 'lane' && !L.V && m.rot) || (kind === 'group' && !L.V) || (kind === 'phase' && L.V);
    if (turned || c.w < 150) c = { x: c.x + c.w / 2 - Math.max(75, Math.min(c.w, 200)), y: c.y + c.h / 2 - 18, w: Math.max(150, Math.min(2 * c.w, 400)), h: 36 };
    return { box: c, fs: kind === 'title' ? 20 : kind === 'lane' ? m.laneFs : 13, bold: true, align: 'center', value: kind === 'title' ? m.title : item ? item.name : '' };
  }
  function startEdit(kind, id, initial) {
    if (EMBED) return;
    finishEdit(true);
    var info = editInfo(kind, id);
    if (!info) return;
    editing = { kind: kind, id: id, info: info };
    reveal(info.box);
    edit.hidden = false;
    edit.value = initial != null ? initial : info.value;
    edit.style.fontSize = Math.max(11, info.fs * zoom) + 'px';
    edit.style.fontFamily = D.FONTS[m.font] || D.FONTS.dm;
    edit.style.fontWeight = info.bold ? '700' : '500';
    edit.style.fontStyle = info.italic ? 'italic' : 'normal';
    edit.style.textAlign = info.align || 'center';
    placeEdit();
    try { edit.focus({ preventScroll: true }); } catch (x) { edit.focus(); }
    if (initial == null) edit.select(); else edit.setSelectionRange(edit.value.length, edit.value.length);
    hint.innerHTML = '<kbd>Enter</kbd> finishes, <kbd>Shift</kbd>+<kbd>Enter</kbd> starts a new line.';
  }
  function placeEdit() {
    if (!editing) return;
    var b = editing.info.box, sr = sizer.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
    var w = Math.max(96, b.w * zoom + 14);
    edit.style.width = w + 'px';
    edit.style.height = 'auto';
    var h = Math.max(edit.scrollHeight + 4, 30);
    edit.style.height = h + 'px';
    edit.style.left = Math.round(sr.left - wr.left + (b.x + b.w / 2) * zoom - w / 2) + 'px';
    edit.style.top = Math.round(sr.top - wr.top + (b.y + b.h / 2) * zoom - h / 2) + 'px';
  }
  function finishEdit(quiet) {
    if (!editing) return;
    var e = editing, v = edit.value.replace(/\s+$/, '');
    editing = null;
    edit.hidden = true;
    if (e.kind === 'shape') { var s = shape(e.id); if (s) s.text = v; }
    else if (e.kind === 'link') { var k = link(e.id); if (k) k.label = v; }
    else if (e.kind === 'title') { m.title = v.replace(/\s*\n\s*/g, ' ').slice(0, 120); if (m.title) m.showTitle = true; }
    else {
      var it = find(e.kind === 'lane' ? m.lanes : e.kind === 'group' ? m.groups : m.phases, e.id);
      if (it) it.name = v.slice(0, 200);
    }
    commit(true);
    var a = document.activeElement;
    if (!quiet && (!a || a === document.body || a === edit)) { try { scroll.focus({ preventScroll: true }); } catch (x) { scroll.focus(); } }
  }
  edit.addEventListener('keydown', function (e) {
    e.stopPropagation();
    if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape') { e.preventDefault(); finishEdit(); }
  });
  edit.addEventListener('input', placeEdit);
  edit.addEventListener('blur', function () { finishEdit(true); });
  scroll.addEventListener('scroll', function () { if (editing) placeEdit(); });

  /* ── View: zoom, fit, full screen ── */
  function reveal(b) {
    var pad = 30, left = sizer.offsetLeft + b.x * zoom, top = sizer.offsetTop + b.y * zoom, w = b.w * zoom, h = b.h * zoom;
    if (left - pad < scroll.scrollLeft) scroll.scrollLeft = left - pad;
    else if (left + w + pad > scroll.scrollLeft + scroll.clientWidth) scroll.scrollLeft = left + w + pad - scroll.clientWidth;
    if (top - pad < scroll.scrollTop) scroll.scrollTop = top - pad;
    else if (top + h + pad > scroll.scrollTop + scroll.clientHeight) scroll.scrollTop = top + h + pad - scroll.clientHeight;
  }
  function zoomTo(z, ax, ay) {
    z = clamp(z, 0.2, 3);
    if (Math.abs(z - zoom) < 1e-4) return;
    finishEdit(true);
    var r = scroll.getBoundingClientRect();
    if (ax == null) { ax = r.left + scroll.clientWidth / 2; ay = r.top + scroll.clientHeight / 2; }
    var sr = sizer.getBoundingClientRect(), px = (ax - sr.left) / zoom, py = (ay - sr.top) / zoom;
    zoom = z;
    draw();
    var s2 = sizer.getBoundingClientRect();
    scroll.scrollLeft += s2.left + px * zoom - ax;
    scroll.scrollTop += s2.top + py * zoom - ay;
    $('zoomPct').textContent = Math.round(zoom * 100) + '%';
  }
  function fitView() {
    if (!sc) draw();
    var w = scroll.clientWidth - 20, h = scroll.clientHeight - 20;
    if (w <= 0) return;
    var zw = w / sc.W, zh = h / sc.H;
    // The whole diagram where it can be read; on a narrow screen, its height
    // instead, and the reader scrolls along the lanes.
    var z = Math.min(1, zw, Math.max(zh, 0.55));
    if (z < 0.4) z = Math.min(1, Math.max(z, Math.min(zh, 0.6)));
    zoom = clamp(EMBED ? zw : z, 0.2, 3);
    draw();
    var gw = scroll.clientWidth - sc.W * zoom, gh = scroll.clientHeight - sc.H * zoom;
    scroll.scrollLeft = EMBED ? 0 : sizer.offsetLeft - Math.max(10, gw / 2);
    scroll.scrollTop = EMBED ? 0 : sizer.offsetTop - Math.max(10, gh / 2);
    $('zoomPct').textContent = Math.round(zoom * 100) + '%';
  }
  function toggleFull(on) {
    if (on == null) on = !card.classList.contains('is-full');
    card.classList.toggle('is-full', on);
    document.documentElement.classList.toggle('sl-full-open', on);
    var b = $('slFull'), t = on ? 'Back to the page' : 'Enlarge the diagram to fill the screen';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.title = t; b.setAttribute('aria-label', t);
    requestAnimationFrame(function () { if (!userView) fitView(); else draw(); });
  }

  /* ── The palette: every shape, to drag into a lane or click to add ── */
  function icon(d) {
    var W = 34, H = 26;
    if (d.id === 'text' || d.id === 'heading') {
      return '<svg viewBox="0 0 34 26" aria-hidden="true" focusable="false"><text x="17" y="18.5" text-anchor="middle" font-family="DM Sans, Arial, sans-serif" font-size="' + (d.id === 'heading' ? 16 : 13) +
        '" font-weight="' + (d.id === 'heading' ? 800 : 600) + '" fill="currentColor">' + (d.id === 'heading' ? 'H' : 'T') + '</text></svg>';
    }
    var k = Math.min((W - 6) / d.w, (H - 6) / d.h), w = d.w * k, h = d.h * k, x = (W - w) / 2, y = (H - h) / 2, out = '';
    d.body(x, y, w, h).forEach(function (p) {
      out += '<path d="' + p + '" fill="' + (d.noFill ? 'none' : 'currentColor') + '" fill-opacity="' + (d.noFill ? 0 : 0.13) + '" stroke="' + (d.id === 'annotation' ? 'none' : 'currentColor') +
        '" stroke-width="1.3" stroke-linejoin="round"' + (d.dash ? ' stroke-dasharray="3 2"' : '') + '/>';
    });
    if (d.marks) d.marks(x, y, w, h).forEach(function (mk) {
      out += '<path d="' + mk.d + '" fill="' + (mk.fill ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="' + (mk.heavy ? 2 : 1.1) + '" stroke-linecap="round" stroke-linejoin="round"/>';
    });
    return '<svg viewBox="0 0 34 26" aria-hidden="true" focusable="false">' + out + '</svg>';
  }
  var pal = $('slPalette'), ghost = null, palTouch = false;
  function buildPalette() {
    var html = '';
    S.CATS.forEach(function (c) {
      html += '<button type="button" class="pal-cat" aria-expanded="true" data-cat="' + c.id + '"><svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' + esc(c.name) + '</button>' +
        '<div class="pal-grid" data-cat="' + c.id + '">';
      S.LIB.forEach(function (d) {
        if (d.cat !== c.id) return;
        html += '<button type="button" class="pal-btn" data-type="' + d.id + '" title="' + esc(d.name + (d.tip ? '. ' + d.tip : '')) + '" aria-label="Add ' + esc(d.name) + '">' + icon(d) + '</button>';
      });
      html += '</div>';
    });
    pal.innerHTML = html;
  }
  pal.addEventListener('click', function (e) {
    var cat = e.target.closest('.pal-cat');
    if (cat) {
      var shut = !cat.classList.contains('is-shut'), grid = pal.querySelector('.pal-grid[data-cat="' + cat.getAttribute('data-cat') + '"]');
      cat.classList.toggle('is-shut', shut);
      cat.setAttribute('aria-expanded', shut ? 'false' : 'true');
      if (grid) grid.hidden = shut;
      return;
    }
    var b = e.target.closest('.pal-btn');
    // A mouse adds on release (palUp); a key or a tap adds here.
    if (b && (e.detail === 0 || palTouch)) addShapeAuto(b.getAttribute('data-type'));
  });
  pal.addEventListener('pointerdown', function (e) {
    var b = e.target.closest('.pal-btn');
    palTouch = e.pointerType === 'touch';
    if (!b || e.button !== 0 || palTouch || EMBED) return;
    e.preventDefault();
    if (editing) finishEdit(true);
    drag = { mode: 'pal', type: b.getAttribute('data-type'), x: e.clientX, y: e.clientY, moved: false };
    try { b.setPointerCapture(e.pointerId); } catch (x) { /* fine without */ }
  });
  function palMove(e) {
    var d = drag;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    d.moved = true;
    if (!ghost) { ghost = document.createElement('div'); ghost.className = 'pal-ghost'; ghost.setAttribute('aria-hidden', 'true'); document.body.appendChild(ghost); }
    if (ghost.getAttribute('data-type') !== d.type) { ghost.innerHTML = icon(S.get(d.type)); ghost.setAttribute('data-type', d.type); }
    ghost.hidden = false;
    ghost.style.left = e.clientX + 'px';
    ghost.style.top = e.clientY + 'px';
    var r = scroll.getBoundingClientRect(), k = 1 / zoom;
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      edgeScroll(e);
      var p = pt(e), def = S.get(d.type);
      dragOv = rectSvg({ x: p[0] - def.w / 2, y: p[1] - def.h / 2, w: def.w, h: def.h }, 'fill="var(--accent)" fill-opacity=".1" style="' + ACC + '" stroke-width="' + r2(1.5 * k) + '" stroke-dasharray="' + r2(5 * k) + ' ' + r2(3 * k) + '" rx="' + r2(4 * k) + '"');
    } else dragOv = '';
    drawOverlay();
  }
  function palUp(d, e, cancel) {
    if (ghost) ghost.hidden = true;
    drawOverlay();
    if (cancel) return;
    if (!d.moved) { addShapeAuto(d.type); return; }
    var r = scroll.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    var s = addShape(d.type, pt(e));
    setSel('shape', [s.id]);
    commit();
    try { scroll.focus({ preventScroll: true }); } catch (x) { scroll.focus(); }
  }

  /* ── Colour picker ── */
  var pop = null, popCb = null, popBtn = null;
  function swatchHtml(v) {
    var cls = v === 'none' ? ' is-none' : v === 'auto' || !v ? ' is-auto' : '';
    return '<span class="sw' + cls + '"' + (cls ? '' : ' style="background:' + esc(v) + '"') + '></span>';
  }
  function closePop() { if (pop && !pop.hidden) { pop.hidden = true; popBtn = null; popCb = null; } }
  function openPop(btn, cur, opt, cb) {
    if (pop && !pop.hidden && popBtn === btn) { closePop(); return; }
    if (!pop) {
      pop = document.createElement('div');
      pop.className = 'swatch-pop';
      pop.hidden = true;
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', 'Pick a colour');
      document.body.appendChild(pop);
      pop.addEventListener('click', function (e) {
        var b = e.target.closest('[data-c]');
        if (!b || !popCb) return;
        var cb2 = popCb;
        closePop();
        cb2(b.getAttribute('data-c'), true);
      });
      pop.addEventListener('input', function (e) { if (e.target.type === 'color' && popCb) popCb(D.hex(e.target.value), false); });
      pop.addEventListener('change', function (e) { if (e.target.type === 'color' && popCb) popCb(D.hex(e.target.value), true); });
      pop.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); var b = popBtn; closePop(); if (b) b.focus(); } });
      document.addEventListener('pointerdown', function (e) {
        if (pop.hidden || pop.contains(e.target) || (popBtn && popBtn.contains(e.target))) return;
        closePop();
      }, true);
    }
    popBtn = btn; popCb = cb;
    var hx = D.hex(cur), h = '<p class="pop-title">' + esc(opt.title || 'Colour') + '</p><div class="swatch-grid">';
    SWATCHES.forEach(function (c) {
      h += '<button type="button" data-c="' + c + '" style="background:' + c + '" title="' + c + '" aria-label="' + c + '"' + (c === hx ? ' class="is-on"' : '') + '></button>';
    });
    h += '</div><div class="swatch-row">';
    if (opt.auto) h += '<button type="button" class="btn-secondary btn-sm" data-c="auto" title="' + esc(opt.autoTip || 'Follow the sheet and the shape') + '">Automatic</button>';
    if (opt.none) h += '<button type="button" class="btn-secondary btn-sm" data-c="none">None</button>';
    h += '<label>Custom <input type="color" value="' + (hx || '#3A71C8').toLowerCase() + '" aria-label="Custom colour"></label></div>';
    pop.innerHTML = h;
    pop.hidden = false;
    var r = btn.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    var left = clamp(r.left, 8, Math.max(8, window.innerWidth - pw - 8)), top = r.bottom + 6;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 6);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    var on = pop.querySelector('.is-on') || pop.querySelector('[data-c]');
    if (on) on.focus();
  }
  window.addEventListener('resize', closePop);

  /* ── The toolbar: the selection's own look ── */
  var IC = {
    left: '<path d="M4 3v18"/><rect x="7" y="6" width="10" height="4" rx="1"/><rect x="7" y="14" width="14" height="4" rx="1"/>',
    center: '<path d="M12 3v18"/><rect x="6" y="6" width="12" height="4" rx="1"/><rect x="4" y="14" width="16" height="4" rx="1"/>',
    right: '<path d="M20 3v18"/><rect x="7" y="6" width="10" height="4" rx="1"/><rect x="3" y="14" width="14" height="4" rx="1"/>',
    top: '<path d="M3 4h18"/><rect x="6" y="7" width="4" height="10" rx="1"/><rect x="14" y="7" width="4" height="14" rx="1"/>',
    middle: '<path d="M3 12h18"/><rect x="6" y="6" width="4" height="12" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    bottom: '<path d="M3 20h18"/><rect x="6" y="7" width="4" height="10" rx="1"/><rect x="14" y="3" width="4" height="14" rx="1"/>',
    distx: '<path d="M3 4v16M21 4v16"/><rect x="9.5" y="7" width="5" height="10" rx="1"/>',
    disty: '<path d="M4 3h16M4 21h16"/><rect x="7" y="9.5" width="10" height="5" rx="1"/>',
    tleft: '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>',
    tcenter: '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>',
    tright: '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',
    front: '<rect x="3.5" y="3.5" width="11" height="11" rx="1.5"/><rect x="9.5" y="9.5" width="11" height="11" rx="1.5" fill="currentColor"/>',
    back: '<rect x="9.5" y="9.5" width="11" height="11" rx="1.5" fill="currentColor" fill-opacity=".4"/><rect x="3.5" y="3.5" width="11" height="11" rx="1.5" style="fill:var(--bg-subtle)"/>',
    swap: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>',
    lane: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 12h18M12 15v4M10 17h4"/>'
  };
  function ico(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + IC[n] + '</svg>'; }
  function tbGroup(label, tip) {
    var g = document.createElement('span');
    g.className = 'tb-group';
    if (label) g.innerHTML = '<span class="tb-lbl"' + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + esc(label) + '</span>';
    tb.appendChild(g);
    return g;
  }
  function mkSelect(aria, opts, val, cb) {
    var s = document.createElement('select');
    s.className = 'sel-input';
    s.setAttribute('aria-label', aria);
    s.innerHTML = opts;
    s.value = val;
    s.addEventListener('change', function () { cb(s.value); });
    return s;
  }
  function opts(list, names) { return list.map(function (v) { return '<option value="' + esc(v) + '">' + esc(names[v]) + '</option>'; }).join(''); }
  function mkNum(aria, val, min, max, stepV, cb) {
    var i = document.createElement('input');
    i.type = 'number'; i.className = 'num-input'; i.min = min; i.max = max; i.step = stepV; i.value = r2(val);
    i.setAttribute('aria-label', aria);
    i.setAttribute('inputmode', 'decimal');
    i.addEventListener('input', function () { var v = parseFloat(i.value); if (isFinite(v) && v >= min && v <= max) cb(v, false); });
    i.addEventListener('change', function () { var v = num(i.value, val, min, max); i.value = r2(v); cb(v, true); });
    return i;
  }
  function mkText(aria, val, ph, max, cb) {
    var i = document.createElement('input');
    i.type = 'text'; i.className = 'txt-input'; i.value = val || ''; i.placeholder = ph || ''; i.maxLength = max || 300;
    i.setAttribute('aria-label', aria);
    i.setAttribute('autocomplete', 'off');
    i.setAttribute('data-no-abbr', '');
    i.addEventListener('input', function () { cb(i.value, false); });
    i.addEventListener('change', function () { cb(i.value, true); });
    return i;
  }
  function mkBtn(html, title, cb, on) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn-bare' + (on ? ' is-on' : '');
    b.title = title;
    b.setAttribute('aria-label', title);
    if (on != null) b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.innerHTML = html;
    b.addEventListener('click', cb);
    return b;
  }
  function mkIconBtn(name, title, cb, disabled) {
    var w = document.createElement('span');
    w.innerHTML = SharedIcon.button(name, title, '', disabled ? 'disabled' : '');
    var b = w.firstChild;
    b.addEventListener('click', cb);
    return b;
  }
  function mkSwatch(label, val, opt, cb) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch-btn with-label';
    b.title = (opt.title || label) + ': ' + (val === 'auto' || !val ? 'automatic' : val === 'none' ? 'none' : val);
    b.innerHTML = swatchHtml(val || 'auto') + esc(label);
    b.addEventListener('click', function () { openPop(b, val, opt, cb); });
    return b;
  }
  function setShapes(fn, done) {
    selShapes().forEach(fn);
    if (done) commit(); else schedDraw();
  }
  function shapeBar() {
    var list = selShapes();
    if (!list.length) return;
    var s0 = list[0], lk = D.shapeLook(m, s0), many = list.length > 1;
    var same = list.every(function (s) { return s.type === s0.type; });
    var types = S.CATS.map(function (c) {
      return '<optgroup label="' + esc(c.name) + '">' + S.LIB.filter(function (d) { return d.cat === c.id; }).map(function (d) { return '<option value="' + d.id + '">' + esc(d.name) + '</option>'; }).join('') + '</optgroup>';
    }).join('');
    if (!same) types = '<option value="" disabled>Mixed shapes</option>' + types;
    tbGroup('Shape').appendChild(mkSelect('Shape', types, same ? s0.type : '', function (v) { if (v) setShapes(function (s) { changeType(s, v); }, true); }));
    var gc = tbGroup('');
    gc.appendChild(mkSwatch('Fill', s0.fill || 'auto', { title: 'Fill', auto: true, none: true }, function (v, done) {
      setShapes(function (s) { if (v === 'auto') delete s.fill; else s.fill = v; }, done);
    }));
    gc.appendChild(mkSwatch('Line', s0.stroke || 'auto', { title: 'Line colour', auto: true, none: true }, function (v, done) {
      setShapes(function (s) { if (v === 'auto') delete s.stroke; else s.stroke = v; }, done);
    }));
    gc.appendChild(mkSwatch('Text', s0.tc || 'auto', { title: 'Text colour', auto: true, autoTip: 'Dark text on a pale fill, light text on a dark one' }, function (v, done) {
      setShapes(function (s) { if (v === 'auto') delete s.tc; else s.tc = v; }, done);
    }));
    var gb = tbGroup('Border');
    gb.appendChild(mkSelect('Border line', opts(DASHES, DASH_N), lk.dash, function (v) { setShapes(function (s) { s.dash = v; }, true); }));
    gb.appendChild(mkNum('Border width in px', lk.sw, 0, 12, 0.5, function (v, done) { setShapes(function (s) { s.sw = v; }, done); }));
    var gt = tbGroup('Text');
    gt.appendChild(mkNum('Text size in px', lk.fs, 6, 96, 1, function (v, done) { setShapes(function (s) { s.fs = v; }, done); }));
    gt.appendChild(mkBtn('B', 'Bold', function () { var on = !lk.bold; setShapes(function (s) { s.bold = on; }, true); buildToolbar(); }, lk.bold));
    gt.appendChild(mkBtn('<i>I</i>', 'Italic', function () { var on = !lk.italic; setShapes(function (s) { s.italic = on; }, true); buildToolbar(); }, lk.italic));
    [['left', 'tleft', 'Align text left'], ['center', 'tcenter', 'Centre the text'], ['right', 'tright', 'Align text right']].forEach(function (a) {
      gt.appendChild(mkBtn(ico(a[1]), a[2], function () { setShapes(function (s) { s.align = a[0]; }, true); buildToolbar(); }, lk.align === a[0]));
    });
    if (!many) {
      var gs = tbGroup('Size');
      gs.appendChild(mkNum('Width in px', s0.w, MIN_SHAPE, 4000, 1, function (v, done) { s0.w = Math.round(v); if (done) commit(); else schedDraw(); }));
      gs.appendChild(mkNum('Height in px', s0.h, MIN_SHAPE, 4000, 1, function (v, done) { s0.h = Math.round(v); if (done) commit(); else schedDraw(); }));
    }
    var ga = tbGroup('');
    ga.appendChild(mkBtn(ico('front'), 'Bring to front', function () { reorder(true); }));
    ga.appendChild(mkBtn(ico('back'), 'Send to back', function () { reorder(false); }));
    if (many) {
      var gl = tbGroup('Line up');
      [['left', 'Align left edges'], ['center', 'Align centres across'], ['right', 'Align right edges'], ['top', 'Align top edges'], ['middle', 'Align middles'], ['bottom', 'Align bottom edges']].forEach(function (a) {
        gl.appendChild(mkBtn(ico(a[0]), a[1], function () { alignSel(a[0]); }));
      });
      if (list.length > 2) {
        gl.appendChild(mkBtn(ico('distx'), 'Space evenly left to right', function () { distribute('x'); }));
        gl.appendChild(mkBtn(ico('disty'), 'Space evenly top to bottom', function () { distribute('y'); }));
      }
    }
    var gd = tbGroup('');
    gd.appendChild(mkIconBtn('duplicate', many ? 'Duplicate these shapes' : 'Duplicate this shape', duplicate));
    gd.appendChild(mkIconBtn('trash', many ? 'Delete these shapes' : 'Delete this shape', delSel));
  }
  function linkBar() {
    var k = link(sel.ids[0]);
    if (!k) return;
    // rebar: the change adds or takes away a control of this bar, so it is built again.
    var set = function (fn, done, rebar) { fn(k); if (done) commit(rebar); else schedDraw(); };
    tbGroup('Route').appendChild(mkSelect('Route', opts(ROUTES, ROUTE_N), k.route, function (v) { set(function (x) { x.route = v; delete x.lp; delete x.mo; }, true, true); }));
    var gl = tbGroup('Line');
    gl.appendChild(mkSelect('Line style', opts(DASHES, DASH_N), k.dash, function (v) { set(function (x) { x.dash = v; }, true); }));
    gl.appendChild(mkNum('Line width in px', k.sw, 0.5, 10, 0.5, function (v, done) { set(function (x) { x.sw = v; }, done); }));
    gl.appendChild(mkSwatch('Colour', k.color || 'auto', { title: 'Line colour', auto: true, autoTip: 'The sheet\'s ink colour' }, function (v, done) {
      set(function (x) { if (v === 'auto') delete x.color; else x.color = v; }, done);
    }));
    var gh = tbGroup('Ends');
    gh.appendChild(mkSelect('Start', opts(HEADS, HEAD_N), k.start || 'none', function (v) { set(function (x) { x.start = v; }, true); }));
    gh.appendChild(mkSelect('End', opts(HEADS, HEAD_N), k.end || 'arrow', function (v) { set(function (x) { x.end = v; }, true); }));
    var gs = tbGroup('Sides', 'The side of each shape the line leaves and enters by, and where on it in % (0 is the top or left end, 50 the middle, 100 the bottom or right end). Automatic takes the middles of the sides that face each other. You can also drag an end along a shape\'s edge.');
    var so = opts(['', 't', 'r', 'b', 'l'], SIDE_N);
    var atNum = function (sk, ak, label) {
      var n = mkNum(label + ', in % along the side', Math.round((0.5 + (k[ak] || 0)) * 100), 0, 100, 5, function (v, done) {
        set(function (x) { var f = Math.round((v / 100 - 0.5) * 1000) / 1000; if (f) x[ak] = f; else delete x[ak]; }, done);
      });
      n.title = label + ': % along the side, 50 is the middle';
      n.classList.add('tb-pct');
      return n;
    };
    gs.appendChild(mkSelect('Leaves by', so, k.fs || '', function (v) { set(function (x) { if (v) x.fs = v; else delete x.fs; delete x.fa; }, true, true); }));
    if (k.fs) gs.appendChild(atNum('fs', 'fa', 'Leaves at'));
    gs.appendChild(mkSelect('Enters by', so, k.ts || '', function (v) { set(function (x) { if (v) x.ts = v; else delete x.ts; delete x.ta; }, true, true); }));
    if (k.ts) gs.appendChild(atNum('ts', 'ta', 'Enters at'));
    if (k.fa || k.ta || k.mo) {
      var rb = mkBtn('Reset', 'Put both ends back at the middle of their sides, and the elbow back where it runs on its own', function () { set(function (x) { delete x.fa; delete x.ta; delete x.mo; }, true, true); });
      rb.classList.add('tb-text');
      gs.appendChild(rb);
    }
    tbGroup('Label').appendChild(mkText('Label', k.label, 'e.g. Yes', 300, function (v, done) { set(function (x) { x.label = v; }, done); }));
    var gd = tbGroup('');
    gd.appendChild(mkBtn(ico('swap'), 'Reverse the direction', function () {
      set(function (x) {
        var f = x.from, fs = x.fs, fa = x.fa;
        x.from = x.to; x.to = f;
        if (x.ts) x.fs = x.ts; else delete x.fs;
        if (fs) x.ts = fs; else delete x.ts;
        if (x.ta) x.fa = x.ta; else delete x.fa;
        if (fa) x.ta = fa; else delete x.ta;
        if (x.lp != null) x.lp = 1 - x.lp;
      }, true, true);
    }));
    gd.appendChild(mkIconBtn('trash', 'Delete this connector', delSel));
  }
  function nameBar(item, label) {
    tbGroup('Name').appendChild(mkText(label + ' name', item.name, label, 200, function (v, done) { item.name = v; if (done) commit(); else schedDraw(); }));
  }
  function laneBar() {
    var l = find(m.lanes, sel.ids[0]);
    if (!l) return;
    nameBar(l, 'Lane');
    tbGroup('').appendChild(mkSwatch('Colour', l.color, { title: 'Lane colour' }, function (v, done) { l.color = v; if (done) commit(); else schedDraw(); }));
    tbGroup(L.V ? 'Width' : 'Height').appendChild(mkNum((L.V ? 'Lane width' : 'Lane height') + ' in px', l.size, MIN_LANE, 2000, 10, function (v, done) { setLaneSize(l, v); if (done) commit(); else schedDraw(); }));
    var gd = tbGroup('');
    var add = mkBtn('+ Lane', 'Add a lane after this one', function () { var n = addLane(l.id); if (n) { setSel('lane', [n.id]); commit(); } });
    add.className = 'btn-secondary btn-sm';
    add.disabled = m.lanes.length >= MAX_LANES;
    gd.appendChild(add);
    gd.appendChild(mkIconBtn('trash', 'Delete this lane and its shapes', delSel, m.lanes.length < 2));
  }
  function laneOpts() { return m.lanes.map(function (l, i) { return '<option value="' + esc(l.id) + '">' + esc(l.name.trim() || 'Lane ' + (i + 1)) + '</option>'; }).join(''); }
  function groupBar() {
    var g = find(m.groups, sel.ids[0]);
    if (!g) return;
    nameBar(g, 'Group');
    tbGroup('').appendChild(mkSwatch('Colour', g.color, { title: 'Group colour' }, function (v, done) { g.color = v; if (done) commit(); else schedDraw(); }));
    var gl = tbGroup('Lanes');
    gl.appendChild(mkSelect('First lane', laneOpts(), g.from, function (v) { g.from = v; commit(); }));
    gl.appendChild(mkSelect('Last lane', laneOpts(), g.to, function (v) { g.to = v; commit(); }));
    tbGroup('').appendChild(mkIconBtn('trash', 'Delete this lane group', delSel));
  }
  function phaseBar() {
    var p = find(m.phases, sel.ids[0]);
    if (!p) return;
    nameBar(p, 'Phase');
    var lastP = m.phases[m.phases.length - 1] === p;
    tbGroup('Length', lastP ? 'The last phase runs to the end of the lanes, and is at least this long.' : '').appendChild(mkNum('Phase length in px', p.size, 40, 20000, 10, function (v, done) { p.size = Math.round(v); if (done) commit(); else schedDraw(); }));
    tbGroup('').appendChild(mkIconBtn('trash', 'Delete this phase', delSel));
  }
  function titleBar() {
    tbGroup('Title').appendChild(mkText('Diagram title', m.title, 'e.g. Order to cash', 120, function (v, done) { m.title = v; if (done) commit(); else schedDraw(); }));
    tbGroup('').appendChild(mkIconBtn('trash', 'Hide the title', delSel));
  }
  function buildToolbar() {
    closePop();
    tb.innerHTML = '';
    var k = sel.kind;
    if (EMBED) return;
    if (k === 'shape') shapeBar();
    else if (k === 'link') linkBar();
    else if (k === 'lane') laneBar();
    else if (k === 'group') groupBar();
    else if (k === 'phase') phaseBar();
    else if (k === 'title') titleBar();
    else tb.innerHTML = '<span class="tb-note">Select anything to edit it. Shift-click or Shift and drag a box to select several. Drag the sheet to move around.</span>';
  }
  function setSel(kind, ids) {
    sel = { kind: ids && ids.length ? kind : '', ids: ids && ids.length ? ids.slice() : [] };
    drawOverlay();
    buildToolbar();
    markRows();
    hintFor();
  }

  /* ── Hints ── */
  function kbd(s) { return '<kbd>' + s + '</kbd>'; }
  function hintFor() {
    var k = sel.kind, n = sel.ids.length;
    if (k === 'shape' && n > 1) hint.innerHTML = n + ' shapes selected. Drag one to move them all, or line them up from the toolbar. ' + kbd('Ctrl') + '+' + kbd('D') + ' duplicates them, ' + kbd('Delete') + ' removes them.';
    else if (k === 'shape') hint.innerHTML = 'Drag to move, or a corner to resize (' + kbd('Shift') + ' keeps its shape). Drag a dot on its edge to another shape to connect them, or to an empty spot for a new step. Double-click or start typing to write in it.';
    else if (k === 'link') hint.innerHTML = 'Drag an end along a shape\'s edge to move where it meets it, or onto another shape (drop it in the middle for automatic sides). Drag the small bar on an elbow to move that stretch aside, so lines stop running over each other; double-click the bar to put it back. ' + kbd('Alt') + ' places either freely. Double-click the line to write a label.';
    else if (k === 'lane') hint.innerHTML = 'Drag the edge between two lane names to resize a lane. Double-click a name to rename it. Reorder lanes in the Lanes list beside the diagram.';
    else if (k === 'group') hint.innerHTML = 'Pick the group\'s first and last lane in the toolbar. Double-click it to rename it.';
    else if (k === 'phase') hint.innerHTML = 'Drag the edge between two phases to resize one. Double-click a phase to rename it.';
    else if (k === 'title') hint.innerHTML = 'Double-click the title to rewrite it.';
    else hint.innerHTML = HINT0;
  }
  var flashTimer = null;
  function flash(msg) {
    hint.textContent = msg;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(hintFor, 6000);
  }

  /* ── The sidebar: lanes, groups, phases ── */
  var laneList = $('laneList'), groupList = $('groupList'), phaseList = $('phaseList');
  var HANDLE = function (label) { return '<button type="button" class="btn-bare drag-handle" title="Drag to reorder" aria-label="Reorder ' + esc(label) + ': drag, or press the up and down arrow keys">⠿</button>'; };
  function swatchBtn(c, label) { return '<button type="button" class="swatch-btn" data-f="color" title="' + esc(label) + '" aria-label="' + esc(label) + '">' + swatchHtml(c) + '</button>'; }
  function shapesIn(id) { var n = 0; m.shapes.forEach(function (s) { if (m.lanes[laneIndexOf(s)].id === id) n++; }); return n; }
  // A list is drawn again when its rows change, and only has its values put back while the reader is typing in it.
  function syncList(el, key, build, update) {
    if (el.__key === key && el.contains(document.activeElement)) { update(); return; }
    el.__key = key;
    el.innerHTML = build();
  }
  function setVal(input, v) { if (input && input !== document.activeElement && String(input.value) !== String(v)) input.value = v; }
  function buildSide() {
    var V = m.orient === 'v';
    syncList(laneList, m.lanes.map(function (l) { return l.id; }).join('|') + V + m.lanes.length, function () {
      return m.lanes.map(function (l, i) {
        var n = shapesIn(l.id);
        return '<div class="item-row lane-row" data-id="' + esc(l.id) + '">' + HANDLE(l.name || 'lane ' + (i + 1)) +
          '<input class="txt-input" type="text" data-f="name" maxlength="200" value="' + esc(l.name) + '" placeholder="Lane ' + (i + 1) + '" aria-label="Lane ' + (i + 1) + ' name" autocomplete="off">' +
          swatchBtn(l.color, 'Lane ' + (i + 1) + ' colour') +
          '<span class="row-tools">' + SharedIcon.button('trash', 'Delete this lane and its shapes', 'row-del', m.lanes.length < 2 ? 'disabled' : '') + '</span>' +
          '<div class="row-sub"><label>' + (V ? 'Width' : 'Height') + ' <input class="num-input" type="number" data-f="size" min="' + MIN_LANE + '" max="2000" step="10" value="' + l.size + '" inputmode="numeric" aria-label="Lane ' + (i + 1) + (V ? ' width' : ' height') + ' in px"><span class="unit">px</span></label>' +
          '<span class="row-count">' + plural(n, 'shape') + '</span></div></div>';
      }).join('');
    }, function () {
      m.lanes.forEach(function (l) {
        var row = laneList.querySelector('[data-id="' + l.id + '"]');
        if (!row) return;
        setVal(row.querySelector('[data-f="name"]'), l.name);
        setVal(row.querySelector('[data-f="size"]'), l.size);
        row.querySelector('[data-f="color"]').innerHTML = swatchHtml(l.color);
        row.querySelector('.row-count').textContent = plural(shapesIn(l.id), 'shape');
      });
    });
    syncList(groupList, m.groups.map(function (g) { return g.id; }).join('|') + '#' + m.lanes.map(function (l) { return l.id + l.name; }).join('|'), function () {
      if (!m.groups.length) return '<p class="empty-note">No lane groups yet. A group is a band that spans several lanes, such as a department over its teams.</p>';
      return m.groups.map(function (g, i) {
        return '<div class="item-row cols3" data-id="' + esc(g.id) + '">' + swatchBtn(g.color, 'Group ' + (i + 1) + ' colour') +
          '<input class="txt-input" type="text" data-f="name" maxlength="200" value="' + esc(g.name) + '" placeholder="Group ' + (i + 1) + '" aria-label="Group ' + (i + 1) + ' name" autocomplete="off">' +
          '<span class="row-tools">' + SharedIcon.button('trash', 'Delete this lane group', 'row-del') + '</span>' +
          '<div class="row-sub"><span>Lanes</span><select class="sel-input" data-f="from" aria-label="Group ' + (i + 1) + ' first lane">' + laneOpts() + '</select><span>to</span>' +
          '<select class="sel-input" data-f="to" aria-label="Group ' + (i + 1) + ' last lane">' + laneOpts() + '</select></div></div>';
      }).join('');
    }, function () {
      m.groups.forEach(function (g) {
        var row = groupList.querySelector('[data-id="' + g.id + '"]');
        if (!row) return;
        setVal(row.querySelector('[data-f="name"]'), g.name);
        row.querySelector('[data-f="color"]').innerHTML = swatchHtml(g.color);
      });
    });
    m.groups.forEach(function (g) {
      var row = groupList.querySelector('[data-id="' + g.id + '"]');
      if (!row) return;
      setVal(row.querySelector('[data-f="from"]'), g.from);
      setVal(row.querySelector('[data-f="to"]'), g.to);
    });
    syncList(phaseList, m.phases.map(function (p) { return p.id; }).join('|'), function () {
      if (!m.phases.length) return '<p class="empty-note">No phases: the lanes run as one stretch.</p>';
      return m.phases.map(function (p, i) {
        var lastP = i === m.phases.length - 1;
        return '<div class="item-row cols3" data-id="' + esc(p.id) + '">' + HANDLE(p.name || 'phase ' + (i + 1)) +
          '<input class="txt-input" type="text" data-f="name" maxlength="200" value="' + esc(p.name) + '" placeholder="Phase ' + (i + 1) + '" aria-label="Phase ' + (i + 1) + ' name" autocomplete="off">' +
          '<span class="row-tools">' + SharedIcon.button('trash', 'Delete this phase', 'row-del') + '</span>' +
          '<div class="row-sub"><label>' + (lastP ? 'At least' : 'Length') + ' <input class="num-input" type="number" data-f="size" min="40" max="20000" step="10" value="' + p.size + '" inputmode="numeric" aria-label="Phase ' + (i + 1) + ' length in px"><span class="unit">px</span></label>' +
          (lastP ? '<span>runs to the end</span>' : '') + '</div></div>';
      }).join('');
    }, function () {
      m.phases.forEach(function (p) {
        var row = phaseList.querySelector('[data-id="' + p.id + '"]');
        if (!row) return;
        setVal(row.querySelector('[data-f="name"]'), p.name);
        setVal(row.querySelector('[data-f="size"]'), p.size);
      });
    });
    markRows();
  }
  function markRows() {
    [[laneList, 'lane'], [groupList, 'group'], [phaseList, 'phase']].forEach(function (x) {
      Array.prototype.forEach.call(x[0].querySelectorAll('.item-row'), function (r) {
        r.classList.toggle('is-sel', sel.kind === x[1] && sel.ids.indexOf(r.getAttribute('data-id')) >= 0);
      });
    });
  }
  function listWire(el, kind, arr) {
    var item = function (e) { var r = e.target.closest('.item-row'); return r ? find(arr(), r.getAttribute('data-id')) : null; };
    el.addEventListener('input', function (e) {
      var it = item(e), f = e.target.getAttribute('data-f');
      if (!it) return;
      if (f === 'name') { it.name = e.target.value.slice(0, 200); schedDraw(); }
      else if (f === 'size') {
        var v = parseFloat(e.target.value), lo = kind === 'lane' ? MIN_LANE : 40;
        if (!isFinite(v) || v < lo || v > (kind === 'lane' ? 2000 : 20000)) return;
        if (kind === 'lane') setLaneSize(it, v); else it.size = Math.round(v);
        schedDraw();
      }
    });
    el.addEventListener('change', function (e) {
      var it = item(e), f = e.target.getAttribute('data-f');
      if (!it) return;
      if (f === 'size') {
        var v = num(e.target.value, it.size, kind === 'lane' ? MIN_LANE : 40, kind === 'lane' ? 2000 : 20000);
        e.target.value = Math.round(v);
        if (kind === 'lane') setLaneSize(it, v); else it.size = Math.round(v);
      } else if (f === 'from' || f === 'to') it[f] = e.target.value;
      commit();
    });
    el.addEventListener('click', function (e) {
      var it = item(e);
      if (!it) return;
      var sw = e.target.closest('[data-f="color"]');
      if (sw) {
        openPop(sw, it.color, { title: kind === 'lane' ? 'Lane colour' : 'Group colour' }, function (v, done) { it.color = v; sw.innerHTML = swatchHtml(v); if (done) commit(); else schedDraw(); });
        return;
      }
      if (e.target.closest('.row-del')) {
        sel = { kind: kind, ids: [it.id] };
        delSel();
      }
    });
    el.addEventListener('focusin', function (e) {
      var r = e.target.closest('.item-row');
      if (r && !(sel.kind === kind && sel.ids.length === 1 && sel.ids[0] === r.getAttribute('data-id'))) setSel(kind, [r.getAttribute('data-id')]);
    });
  }
  // Rows dragged by their ⠿, or moved with the arrow keys on it.
  function sortable(el, onDone) {
    el.addEventListener('pointerdown', function (e) {
      var h = e.target.closest('.drag-handle');
      if (!h || e.button !== 0) return;
      e.preventDefault();
      var row = h.closest('.item-row'), start = Array.prototype.map.call(el.querySelectorAll('.item-row'), function (r) { return r.getAttribute('data-id'); }).join('|');
      row.classList.add('is-dragging');
      var mv = function (ev) {
        var over = document.elementFromPoint(ev.clientX, ev.clientY), r = over && over.closest('.item-row');
        if (!r || r === row || r.parentNode !== el) return;
        var b = r.getBoundingClientRect();
        el.insertBefore(row, ev.clientY < b.top + b.height / 2 ? r : r.nextSibling);
      };
      var up = function () {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        row.classList.remove('is-dragging');
        var ids = Array.prototype.map.call(el.querySelectorAll('.item-row'), function (r) { return r.getAttribute('data-id'); });
        if (ids.join('|') !== start) onDone(ids);
      };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
    el.addEventListener('keydown', function (e) {
      var h = e.target.closest('.drag-handle');
      if (!h || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      var ids = Array.prototype.map.call(el.querySelectorAll('.item-row'), function (r) { return r.getAttribute('data-id'); });
      var id = h.closest('.item-row').getAttribute('data-id'), i = ids.indexOf(id), j = i + (e.key === 'ArrowUp' ? -1 : 1);
      if (j < 0 || j >= ids.length) return;
      ids.splice(i, 1); ids.splice(j, 0, id);
      onDone(ids);
      var nh = el.querySelector('.item-row[data-id="' + id + '"] .drag-handle');
      if (nh) nh.focus();
    });
  }
  listWire(laneList, 'lane', function () { return m.lanes; });
  listWire(groupList, 'group', function () { return m.groups; });
  listWire(phaseList, 'phase', function () { return m.phases; });
  sortable(laneList, function (ids) { reorderLanes(ids); commit(); });
  sortable(phaseList, function (ids) { m.phases = ids.map(function (id) { return find(m.phases, id); }).filter(Boolean); commit(); });

  /* ── Settings ── */
  function setSeg(id, v) {
    Array.prototype.forEach.call($(id).querySelectorAll('.seg-btn'), function (b) {
      var on = b.getAttribute('data-val') === v;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  var ORIENT_TIP = {
    h: '<strong>Horizontal:</strong> lanes are rows, named on the left, and the process runs left to right. The usual layout for a wide page or a slide.',
    v: '<strong>Vertical:</strong> lanes are columns, named along the top, and the process runs down the page, the way a deployment flowchart is drawn.'
  };
  function syncSettings() {
    var V = m.orient === 'v';
    setSeg('orientSeg', m.orient);
    $('orientTip').setAttribute('data-tip', ORIENT_TIP[m.orient]);
    setVal($('laneCount'), m.lanes.length);
    $('laneMinus').disabled = m.lanes.length <= 1;
    $('lanePlus').disabled = $('addLane').disabled = m.lanes.length >= MAX_LANES;
    setVal($('laneLen'), m.len);
    setVal($('titleInput'), m.title);
    $('showTitle').checked = m.showTitle;
    setSeg('sheetSeg', m.sheet);
    setVal($('fontSel'), m.font);
    setVal($('paletteSel'), m.palette);
    setVal($('tintSel'), m.tint);
    syncTemplateBox();
    setVal($('laneFs'), m.laneFs);
    $('laneFsVal').textContent = m.laneFs + ' px';
    $('rotNames').checked = m.rot;
    $('rotRow').hidden = V;
    setVal($('hdrW'), m.hdr);
    $('hdrVal').textContent = m.hdr + ' px';
    $('hdrRow').hidden = V || m.rot;
    $('gridOn').checked = m.grid;
    $('snapOn').checked = m.snap;
    setVal($('defRoute'), m.defaults.route);
    setVal($('defDash'), m.defaults.dash);
    setVal($('defEnd'), HEADS.indexOf(m.defaults.end) >= 0 && $('defEnd').querySelector('option[value="' + m.defaults.end + '"]') ? m.defaults.end : 'arrow');
  }
  // The template box shows the template the style adds up to, else Custom.
  function syncTemplateBox() {
    var t = matchTemplate(), box = $('styleTemplate');
    if (box !== document.activeElement || box.value !== (t ? t.id : 'custom')) box.value = t ? t.id : 'custom';
    $('styleTemplateTip').setAttribute('data-tip', t ? t.desc : 'Your own mix of settings. Pick a template to set them all at once.');
  }
  // Every lane and lane group coloured from the palette, in order.
  function applyPalette(id) {
    m.palette = one(id, PAL_IDS, 'brotools');
    var P = lanePal();
    m.lanes.forEach(function (l, i) { l.color = P.lanes[i % P.lanes.length]; });
    m.groups.forEach(function (g, i) { g.color = P.groups[i % P.groups.length]; });
  }
  $('styleTemplate').addEventListener('change', function () {
    var t = null;
    TEMPLATES.forEach(function (x) { if (x.id === $('styleTemplate').value) t = x; });
    if (!t) { syncTemplateBox(); return; }
    var st = templateStyle(t);
    STYLE_KEYS.forEach(function (k) { m[k] = st[k]; });
    applyPalette(st.palette);
    commit();
  });
  $('paletteSel').addEventListener('change', function () { applyPalette(this.value); commit(); });
  $('tintSel').addEventListener('change', function () { m.tint = one(this.value, ['plain', 'lane'], 'plain'); commit(); });
  function bindSeg(id, fn) {
    $(id).addEventListener('click', function (e) { var b = e.target.closest('.seg-btn'); if (b) fn(b.getAttribute('data-val')); });
  }
  bindSeg('orientSeg', function (v) { setOrient(v); fitIfAuto(); });
  bindSeg('sheetSeg', function (v) { m.sheet = v; commit(); });
  $('laneMinus').addEventListener('click', function () { setLaneCount(m.lanes.length - 1); });
  $('lanePlus').addEventListener('click', function () { setLaneCount(m.lanes.length + 1); });
  $('laneCount').addEventListener('change', function () { setLaneCount(num(this.value, m.lanes.length, 1, MAX_LANES)); });
  $('addLane').addEventListener('click', function () { var l = addLane(); if (l) { setSel('lane', [l.id]); commit(); } });
  $('addGroup').addEventListener('click', function () {
    var i0 = sel.kind === 'lane' ? Math.max(0, m.lanes.indexOf(find(m.lanes, sel.ids[0]))) : 0, i1 = Math.min(m.lanes.length - 1, i0 + 1);
    var GP = lanePal().groups, g = { id: nid('G'), name: 'Group ' + (m.groups.length + 1), from: m.lanes[i0].id, to: m.lanes[i1].id, color: GP[m.groups.length % GP.length] };
    m.groups.push(g);
    setSel('group', [g.id]);
    commit();
  });
  $('addPhase').addEventListener('click', function () {
    var n = m.phases.length, size;
    if (!n) size = Math.round(L.Lg);
    else {
      // The last phase is split in two: it keeps the first half.
      var at = 0;
      m.phases.forEach(function (p, i) { if (i < n - 1) at += p.size; });
      var lastP = m.phases[n - 1], shown = Math.max(lastP.size, L.Lg - at);
      lastP.size = Math.max(40, snapTo(shown / 2));
      size = Math.max(40, Math.round(shown - lastP.size));
    }
    var p = { id: nid('P'), name: 'Phase ' + (n + 1), size: size };
    m.phases.push(p);
    setSel('phase', [p.id]);
    commit();
  });
  $('laneLen').addEventListener('input', function () { m.len = num(this.value, m.len, 200, 20000); schedDraw(); });
  $('laneLen').addEventListener('change', function () { commit(); });
  $('titleInput').addEventListener('input', function () { m.title = this.value.slice(0, 120); schedDraw(); });
  $('titleInput').addEventListener('change', function () { commit(); });
  $('showTitle').addEventListener('change', function () { m.showTitle = this.checked; commit(); });
  $('fontSel').addEventListener('change', function () { m.font = one(this.value, FONT_IDS, 'dm'); commit(); });
  $('laneFs').addEventListener('input', function () { m.laneFs = num(this.value, 14, 8, 32); $('laneFsVal').textContent = m.laneFs + ' px'; schedDraw(); });
  $('laneFs').addEventListener('change', function () { commit(); });
  $('rotNames').addEventListener('change', function () { m.rot = this.checked; commit(); });
  $('hdrW').addEventListener('input', function () { m.hdr = num(this.value, 140, 60, 400); $('hdrVal').textContent = m.hdr + ' px'; schedDraw(); });
  $('hdrW').addEventListener('change', function () { commit(); });
  $('gridOn').addEventListener('change', function () { m.grid = this.checked; commit(); });
  $('snapOn').addEventListener('change', function () { m.snap = this.checked; commit(); });
  $('defRoute').addEventListener('change', function () { m.defaults.route = one(this.value, ROUTES, 'ortho'); commit(); });
  $('defDash').addEventListener('change', function () { m.defaults.dash = one(this.value, DASHES, 'solid'); commit(); });
  $('defEnd').addEventListener('change', function () { m.defaults.end = one(this.value, HEADS, 'arrow'); commit(); });
  $('clearBtn').addEventListener('click', function () {
    if (!m.shapes.length && !m.links.length) return;
    if (!window.confirm('Remove every shape and connector? The lanes, lane groups and phases stay, and Undo (Ctrl+Z) brings them back.')) return;
    m.shapes = []; m.links = [];
    setSel('', []);
    commit();
  });
  Array.prototype.forEach.call(document.querySelectorAll('.ctrl-tab'), function (b) {
    b.addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('.ctrl-tab'), function (x) { x.classList.toggle('active', x === b); });
      Array.prototype.forEach.call(document.querySelectorAll('.ctrl-panel'), function (p) { p.classList.toggle('active', p.id === 'tab-' + b.getAttribute('data-tab')); });
    });
  });

  /* ── Quick Starts ── */
  function markPreset(key) {
    Array.prototype.forEach.call(document.querySelectorAll('.quick-start-btn[data-preset]'), function (b) { b.classList.toggle('active', b.getAttribute('data-preset') === key); });
  }
  function loadPreset(key, fresh) {
    var f = PR.PRESETS[key];
    if (!f) return false;
    finishEdit(true);
    var n = normalize(f());
    if (!n) return false;
    m = n;
    sel = { kind: '', ids: [] };
    markPreset(key);
    if (fresh) resetHistory();
    commit(true);
    userView = false;
    fitView();
    hintFor();
    return true;
  }
  Array.prototype.forEach.call(document.querySelectorAll('.quick-start-btn[data-preset]'), function (b) {
    b.addEventListener('click', function () { loadPreset(b.getAttribute('data-preset')); });
  });
  function fitIfAuto() { if (!userView) fitView(); }

  /* ── Exports ── */
  function fileBase() { return (m.title.trim() || 'swimlane-diagram').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'swimlane-diagram'; }
  function exportScene() { return D.scene(m, { pad: 0, mark: MARK }); }
  function download(blob, ext) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fileBase() + '.' + ext;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function fontsReady() { return document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(); }
  $('svgBtn').addEventListener('click', function () {
    finishEdit(true);
    var svg = '<?xml version="1.0" encoding="UTF-8"?>\n' + D.toSvg(exportScene(), { title: m.title.trim() || 'Swimlane diagram' });
    download(new Blob([svg], { type: 'image/svg+xml' }), 'svg');
  });
  $('pngBtn').addEventListener('click', function () {
    finishEdit(true);
    fontsReady().then(function () {
      D.toCanvas(exportScene(), 2).toBlob(function (b) { if (b) download(b, 'png'); }, 'image/png');
    });
  });
  $('copyBtn').addEventListener('click', function () {
    finishEdit(true);
    if (window.SharedShare && SharedShare.copyImage) SharedShare.copyImage(function () { return D.toCanvas(exportScene(), 2); }, this);
  });
  $('fitBtn').addEventListener('click', function () { userView = false; fitView(); });
  $('zoomIn').addEventListener('click', function () { userView = true; zoomTo(zoom * 1.2); });
  $('zoomOut').addEventListener('click', function () { userView = true; zoomTo(zoom / 1.2); });
  $('undoBtn').addEventListener('click', undo);
  $('redoBtn').addEventListener('click', redo);
  $('slFull').addEventListener('click', function () { toggleFull(); });
  // An embed's frame is as tall as the diagram drawn at its width (SharedShare).
  if (window.SharedShare && SharedShare.fit) SharedShare.fit('slStage', function (width) {
    if (!sc) draw();
    return (sc.H + 56) * Math.min(width / (sc.W + 56), 1.5);
  });

  /* ── Pointer and keys ── */
  scroll.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  scroll.addEventListener('pointerleave', function () { if (!drag && hoverId) { hoverId = null; drawOverlay(); } });
  scroll.addEventListener('dragstart', function (e) { e.preventDefault(); });
  // The wheel zooms where the pointer is; a trackpad pinch arrives as a ctrl-wheel.
  // A plain wheel scrolls the page past the diagram until the diagram is clicked
  // (or focused), so reading down the page never gets caught in it; from then
  // until the pointer leaves, the wheel is the diagram's and a soft blue ring
  // round it says so. Filling the screen, there is no page, so the wheel zooms.
  function setWheel(on) { wheelOn = on; wrap.classList.toggle('is-active', on && !EMBED); }
  wrap.addEventListener('pointerdown', function () { setWheel(true); });
  wrap.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') setWheel(false); });
  scroll.addEventListener('focus', function () { setWheel(true); });
  scroll.addEventListener('blur', function () { if (!wrap.matches(':hover')) setWheel(false); });
  scroll.addEventListener('wheel', function (e) {
    if (EMBED) return;
    if (!wheelOn && !e.ctrlKey && !e.metaKey && !card.classList.contains('is-full')) {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        var wh = $('slWheelHint');
        wh.textContent = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '') ? 'Click the diagram, or hold ⌘, to zoom with the wheel' : 'Click the diagram, or hold Ctrl, to zoom with the wheel';
        wh.classList.add('visible');
        clearTimeout(wheelHintT);
        wheelHintT = setTimeout(function () { wh.classList.remove('visible'); }, 1600);
      }
      return;
    }
    e.preventDefault();
    userView = true;
    var dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    zoomTo(zoom * Math.exp(-clamp(dy, -300, 300) * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY);
  }, { passive: false });
  document.addEventListener('pointerdown', function (e) {
    var t = e.target;
    active = !!(t.closest && t.closest('#slCard') && !t.closest('input, select, textarea'));
  }, true);
  document.addEventListener('keydown', function (e) {
    if (EMBED || editing) return;
    var a = document.activeElement, tag = a && a.tagName;
    if (a && (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || a.isContentEditable)) return;
    if (!active && a !== scroll) return;
    var mod = e.ctrlKey || e.metaKey, key = e.key, lower = key.length === 1 ? key.toLowerCase() : key;
    if (key === ' ' && !mod) { spaceDown = true; if (a === scroll || a === document.body) e.preventDefault(); return; }
    if (mod && lower === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && lower === 'y') { e.preventDefault(); redo(); return; }
    if (mod && lower === 'a') { e.preventDefault(); setSel('shape', m.shapes.map(function (s) { return s.id; })); return; }
    if (mod && lower === 'c') { if (copySel()) e.preventDefault(); return; }
    if (mod && lower === 'x') { if (copySel()) { e.preventDefault(); delSel(); } return; }
    if (mod && lower === 'v') { if (clip) { e.preventDefault(); clip.n++; paste(clip, 20 * clip.n); } return; }
    if (mod && lower === 'd') { if (sel.kind === 'shape') { e.preventDefault(); duplicate(); } return; }
    if (key === 'Delete' || key === 'Backspace') { if (sel.kind) { e.preventDefault(); delSel(); } return; }
    if (key === 'Escape') { if (card.classList.contains('is-full')) toggleFull(false); else setSel('', []); return; }
    if (key.indexOf('Arrow') === 0 && sel.kind === 'shape' && !mod) { e.preventDefault(); nudge(key, e.shiftKey); return; }
    if ((key === 'Enter' || key === 'F2') && sel.ids.length === 1 && sel.kind) { e.preventDefault(); startEdit(sel.kind, sel.ids[0]); return; }
    if (!mod && !e.altKey && key.length === 1 && key !== ' ' && sel.kind === 'shape' && sel.ids.length === 1) { e.preventDefault(); startEdit('shape', sel.ids[0], key); }
  });
  document.addEventListener('keyup', function (e) { if (e.key === ' ') spaceDown = false; });
  window.addEventListener('blur', function () { spaceDown = false; });
  var resizeQ = false;
  window.addEventListener('resize', function () {
    if (resizeQ) return;
    resizeQ = true;
    requestAnimationFrame(function () { resizeQ = false; if (EMBED || !userView) fitView(); else if (editing) placeEdit(); });
  });

  /* ── Start: the reader's last diagram, a #preset link, or the first Quick Start ── */
  buildPalette();
  var restored = false;
  function afterLoad() {
    sel = { kind: '', ids: [] };
    if (inited) commit(true); else { resetHistory(); refresh(true); }
    userView = false;
    fitView();
    hintFor();
  }
  var inited = false;
  if (window.Persist) {
    persist = Persist.init(TOOL, {
      extra: {
        save: function () { return m; },
        restore: function (o) { var n = normalize(o); if (n) { m = n; restored = true; } }
      },
      onRestore: afterLoad
    });
    if (window.SharedScenario) SharedScenario.mount('.quick-start-row', { tool: TOOL, persist: persist });
  }
  inited = true;
  // A learn page's link opens a Quick Start (#preset=<key>); the address then
  // drops it, so a reload keeps the reader's own changes.
  function dropPresetHash() {
    try { history.replaceState(null, '', location.pathname + location.search + location.hash.replace(/([#&])preset=[\w-]+&?/, '$1').replace(/[#&]$/, '')); } catch (x) { /* the address stays */ }
  }
  var hm = /(?:^#|&)preset=([\w-]+)/.exec(location.hash);
  if (hm && PR.PRESETS[hm[1]] && !EMBED) {
    loadPreset(hm[1], !restored);
    dropPresetHash();
  } else if (!restored) {
    markPreset('order-to-cash');
    resetHistory();
    refresh(true);
    requestAnimationFrame(fitView);
  } else requestAnimationFrame(fitView);
  // What the tour (tour.js) reads and sets: the diagram as it is, a Quick Start, and the
  // reader's own diagram given back when the tour ends.
  window.SLApp = {
    model: function () { return clone(m); },
    preset: function (key) { return loadPreset(key); },
    load: function (o) { var n = normalize(o); if (!n) return false; finishEdit(true); m = n; markPreset(''); afterLoad(); return true; }
  };
  window.addEventListener('hashchange', function () {
    var h = /(?:^#|&)preset=([\w-]+)/.exec(location.hash);
    if (h && PR.PRESETS[h[1]] && !EMBED) { loadPreset(h[1]); dropPresetHash(); }
  });
  // Text is measured again once the page's fonts have arrived.
  fontsReady().then(function () { D.clearMeasure(); draw(); });
})();
