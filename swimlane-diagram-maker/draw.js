/* Draws a swimlane diagram: the model (lanes, lane groups, phases, shapes and
   connectors) becomes a scene of paths and text, which is written as SVG for
   the page and the SVG download, or painted on a canvas for the PNG. The
   editor (script.js) and the learn pages' diagrams use the same drawing.

   Coordinates. A shape's x and y are measured from the top-left corner of the
   lane body (the area right of or under the lane names), so adding a lane
   group, a phase or a title never moves a shape against its lane. Lanes run
   left to right as rows (orient 'h') or top to bottom as columns ('v'); the
   flow runs along them. */
(function (global) {
  'use strict';
  var S = global.SLShapes;
  var r2 = S.r2;

  /* ── Colours ── */
  var SHEET = {
    light: { bg: '#FFFFFF', ink: '#14203A', fill: '#FFFFFF', muted: '#4C5B76' },
    dark: { bg: '#141C2B', ink: '#EAF1FF', fill: '#1E2A40', muted: '#A8B6CF' }
  };
  var FONTS = {
    dm: "'DM Sans', Arial, Helvetica, sans-serif",
    arial: 'Arial, Helvetica, sans-serif',
    georgia: "Georgia, 'Times New Roman', serif",
    mono: "'DM Mono', 'Courier New', monospace",
    segoe: "'Segoe UI', system-ui, Arial, sans-serif",
    times: "'Times New Roman', Times, serif",
    inter: "Inter, 'Helvetica Neue', Arial, sans-serif",
    opensans: "'Open Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif",
    poppins: 'Poppins, Inter, Arial, sans-serif'
  };
  function hex(c) {
    c = String(c || '').trim();
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    if (!m) return null;
    var h = m[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return '#' + h.toUpperCase();
  }
  function rgb(c) { c = hex(c) || '#000000'; return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function toHex(a) { return '#' + a.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join('').toUpperCase(); }
  // c over bg at opacity a, as one solid colour.
  function mix(c, bg, a) { var x = rgb(c), y = rgb(bg); return toHex([0, 1, 2].map(function (i) { return y[i] + (x[i] - y[i]) * a; })); }
  function lum(c) {
    var a = rgb(c).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  }
  // Dark text on a pale fill, light text on a dark one.
  function contrast(fill) { return lum(fill) > 0.28 ? '#14203A' : '#F4F7FF'; }

  /* ── Text ── */
  var mctx = null, mcache = {};
  function fontStr(size, weight, italic, font) { return (italic ? 'italic ' : '') + (weight || 400) + ' ' + size + 'px ' + (FONTS[font] || FONTS.dm); }
  function measure(s, size, weight, italic, font) {
    var key = size + '|' + (weight || 400) + '|' + (italic ? 1 : 0) + '|' + font + '|' + s;
    if (mcache[key] != null) return mcache[key];
    if (!mctx) { try { mctx = document.createElement('canvas').getContext('2d'); } catch (e) { mctx = null; } }
    var w;
    if (mctx) { mctx.font = fontStr(size, weight, italic, font); w = mctx.measureText(String(s)).width; }
    else w = String(s).length * size * (font === 'mono' ? 0.6 : 0.53) * (weight >= 600 ? 1.05 : 1);
    if (Object.keys(mcache).length > 6000) mcache = {};
    return (mcache[key] = w);
  }
  /* Text over lines no wider than max: the reader's own line breaks kept,
     whole words to a line, a word too long for a line broken where it must. */
  function wrap(s, max, size, weight, italic, font) {
    var out = [];
    String(s == null ? '' : s).split(/\r?\n/).forEach(function (para) {
      var words = para.replace(/[ \t]+/g, ' ').trim().split(' ');
      if (!words[0]) { out.push(''); return; }
      var cur = '';
      words.forEach(function (w) {
        var next = cur ? cur + ' ' + w : w;
        if (!cur || measure(next, size, weight, italic, font) <= max) {
          if (!cur && measure(w, size, weight, italic, font) > max && max > size) {
            // A word wider than the line is broken across lines.
            var piece = '';
            for (var i = 0; i < w.length; i++) {
              if (piece && measure(piece + w[i], size, weight, italic, font) > max) { out.push(piece); piece = ''; }
              piece += w[i];
            }
            cur = piece;
          } else cur = next;
        } else { out.push(cur); cur = w; }
      });
      out.push(cur);
    });
    return out;
  }

  /* ── Lanes, groups and phases ── */
  var M = 30, TITLE_H = 48, BAND = 30, PHASE_H = 34;
  // Lane groups that overlap go in bands of their own, the widest outermost.
  function groupLevels(m) {
    var idx = {};
    m.lanes.forEach(function (l, i) { idx[l.id] = i; });
    var gs = (m.groups || []).map(function (g, k) {
      var a = idx[g.from], b = idx[g.to];
      if (a == null && b == null) return null;
      if (a == null) a = b; if (b == null) b = a;
      return { g: g, k: k, a: Math.min(a, b), b: Math.max(a, b) };
    }).filter(Boolean);
    gs.sort(function (p, q) { return p.a - q.a || (q.b - q.a) - (p.b - p.a) || p.k - q.k; });
    var levels = [];
    gs.forEach(function (x) {
      for (var lv = 0; ; lv++) {
        var row = levels[lv] || (levels[lv] = []);
        if (row.every(function (y) { return x.b < y.a || x.a > y.b; })) { row.push(x); x.lv = lv; break; }
      }
    });
    return { list: gs, n: levels.length };
  }
  function headerThick(m) {
    var h = m.orient === 'v' || m.rot;
    return h ? Math.max(38, Math.round((m.laneFs || 14) * 2.8)) : Math.max(60, m.hdr || 140);
  }
  function shapeLong(m, s) { return m.orient === 'v' ? s.y + s.h : s.x + s.w; }
  function layout(m) {
    var V = m.orient === 'v';
    var tH = m.showTitle && String(m.title || '').trim() ? TITLE_H : 0;
    var G = groupLevels(m), gB = G.n * BAND, hB = headerThick(m), pB = (m.phases || []).length ? PHASE_H : 0;
    var lanes = [], at = 0;
    m.lanes.forEach(function (l, i) { lanes.push({ id: l.id, i: i, a0: at, a1: at + l.size, size: l.size }); at += l.size; });
    var A = at;
    var phSum = (m.phases || []).reduce(function (s, p) { return s + p.size; }, 0);
    var far = 0;
    m.shapes.forEach(function (s) { far = Math.max(far, shapeLong(m, s) + 40); });
    var Lg = Math.max(m.len || 800, phSum, far, 200);
    var ox, oy, W, H;
    if (!V) { ox = M + gB + hB; oy = M + tH + pB; W = ox + Lg + M; H = oy + A + M; }
    else { ox = M + pB; oy = M + tH + gB + hB; W = ox + A + M; H = oy + Lg + M; }
    return { V: V, tH: tH, gB: gB, hB: hB, pB: pB, G: G, lanes: lanes, A: A, Lg: Lg, ox: ox, oy: oy, W: W, H: H,
      poolX: M, poolY: M + tH, poolW: W - 2 * M, poolH: H - 2 * M - tH };
  }
  // The lane a point across the lanes falls in (body frame), or -1.
  function laneAt(L, across) {
    for (var i = 0; i < L.lanes.length; i++) if (across >= L.lanes[i].a0 && across < L.lanes[i].a1) return i;
    return across < 0 ? -1 : L.lanes.length ? L.lanes.length - 1 : -1;
  }
  function across(m, s) { return m.orient === 'v' ? s.x + s.w / 2 : s.y + s.h / 2; }

  /* ── The look of one shape ── */
  // The colour of the lane a shape's centre is in.
  function laneColour(m, s) {
    var c = across(m, s), at = 0, ls = m.lanes || [];
    for (var i = 0; i < ls.length; i++) { at += ls[i].size; if (c < at || i === ls.length - 1) return hex(ls[i].color); }
    return null;
  }
  /* Shapes left on automatic colours are white with an ink outline, or with
     m.tint 'lane' a pale tint of their lane's colour outlined in it. A BPMN
     shape keeps its own colours either way. */
  function shapeLook(m, s) {
    var def = S.get(s.type), sh = SHEET[m.sheet] || SHEET.light, dark = m.sheet === 'dark';
    var lc = m.tint === 'lane' && !def.fill ? laneColour(m, s) : null;
    var autoFill = def.fill ? (dark ? mix(def.fill, sh.bg, 0.28) : def.fill) : lc ? mix(lc, sh.bg, dark ? 0.3 : 0.16) : sh.fill;
    var autoStroke = def.stroke ? (dark ? mix(def.stroke, '#FFFFFF', 0.55) : def.stroke) : lc ? (dark ? mix(lc, '#FFFFFF', 0.45) : lc) : sh.ink;
    var fill = def.noFill ? 'none' : (hex(s.fill) || (s.fill === 'none' ? 'none' : autoFill));
    var stroke = def.noStroke && !s.stroke ? 'none' : (s.stroke === 'none' ? 'none' : (hex(s.stroke) || autoStroke));
    var under = fill === 'none' ? sh.bg : fill;
    var outside = def.tb && (def.tb[1] >= 1 || def.tb[3] > 1.2 || def.tb[3] <= 0);
    var tc = hex(s.tc) || (outside ? sh.ink : contrast(under));
    return { def: def, fill: fill, stroke: stroke, sw: s.sw != null ? s.sw : (def.sw || 1.5), dash: s.dash || def.dash || 'solid', tc: tc,
      fs: s.fs || def.fs || 13, bold: s.bold != null ? s.bold : !!def.bold, italic: !!s.italic, align: s.align || def.align || 'center', valign: s.valign || def.valign || 'middle' };
  }
  function dashArray(kind, sw) {
    var k = Math.max(1, sw * 0.75);
    switch (kind) {
      case 'dashed': return [6 * k, 4 * k];
      case 'dotted': return [0.01, 3 * k + 1];
      case 'dashdot': return [8 * k, 4 * k, 0.01, 4 * k];
      case 'long': return [14 * k, 6 * k];
      default: return null;
    }
  }

  /* ── Connectors ── */
  var DIRS = { t: [0, -1], r: [1, 0], b: [0, 1], l: [-1, 0] };
  function boxOf(s, L) { return { x: L.ox + s.x, y: L.oy + s.y, w: s.w, h: s.h }; }
  function portPt(s, side, L, off) { var p = anchor(s, side, off); return [L.ox + p[0], L.oy + p[1]]; }
  /* Where a connector meets a shape's side (body frame). With no offset, the
     side's own port; with an offset (a share of the side's length, -0.5 at
     its top or left end to 0.5 at its bottom or right), the point that far
     along the side on the shape's outline, found by walking in from the edge
     of its box until the walk is inside the shape. */
  var ecache = {};
  function anchor(s, side, off) {
    var P = S.ports(s)[side];
    if (!off) return P;
    var H = side === 't' || side === 'b', len = H ? s.w : s.h;
    var along = Math.max(1, Math.min(len - 1, (0.5 + off) * len));
    return H ? [s.x + along, s.y + edgeIn(s, side, along)] : [s.x + edgeIn(s, side, along), s.y + along];
  }
  // How far in from its box's edge the outline is, at a point along a side (local units).
  function edgeIn(s, side, along) {
    var H = side === 't' || side === 'b', depth = H ? s.h : s.w, out = side === 't' || side === 'l' ? 0 : depth;
    var key = s.type + '|' + r2(s.w) + '|' + r2(s.h) + '|' + side + '|' + r2(along);
    if (ecache[key] != null) return ecache[key];
    var def = S.get(s.type), ctx = null;
    if (!mctx) { try { mctx = document.createElement('canvas').getContext('2d'); } catch (e) { mctx = null; } }
    ctx = mctx;
    if (ctx && typeof Path2D !== 'undefined' && !def.noFill) {
      var paths = def.body(0, 0, s.w, s.h).map(function (d) { return new Path2D(d); });
      for (var t = 0; t <= depth; t += 0.5) {
        var v = side === 't' || side === 'l' ? t : depth - t, x = H ? along : v, y = H ? v : along;
        if (paths.some(function (p) { return ctx.isPointInPath(p, x, y); })) { out = v; break; }
      }
    }
    if (Object.keys(ecache).length > 4000) ecache = {};
    return (ecache[key] = out);
  }
  /* The sides a connector leaves and enters by when the reader picked none:
     along the flow when the target is ahead of or behind the source (out of
     the right side into the left in rows of lanes, out of the bottom into the
     top in columns), across the lanes when one sits over the other. */
  function autoSides(a, b, V) {
    var ac = [a.x + a.w / 2, a.y + a.h / 2], bc = [b.x + b.w / 2, b.y + b.h / 2];
    var gx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)), gy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
    var horiz = V ? !(gy > 0) && (gx > 0 || Math.abs(bc[0] - ac[0]) >= Math.abs(bc[1] - ac[1])) : gx > 0 || (gy <= 0 && Math.abs(bc[0] - ac[0]) >= Math.abs(bc[1] - ac[1]));
    if (horiz) return bc[0] >= ac[0] ? ['r', 'l'] : ['l', 'r'];
    return bc[1] >= ac[1] ? ['b', 't'] : ['t', 'b'];
  }
  function segHitsBox(p, q, b) {
    var x0 = Math.min(p[0], q[0]), x1 = Math.max(p[0], q[0]), y0 = Math.min(p[1], q[1]), y1 = Math.max(p[1], q[1]);
    return x1 > b.x + 1 && x0 < b.x + b.w - 1 && y1 > b.y + 1 && y0 < b.y + b.h - 1;
  }
  function simplify(pts) {
    var out = [];
    pts.forEach(function (p) {
      var q = out[out.length - 1];
      if (q && Math.abs(q[0] - p[0]) < 0.01 && Math.abs(q[1] - p[1]) < 0.01) return;
      out.push(p);
      while (out.length >= 3) {
        var a = out[out.length - 3], b = out[out.length - 2], c = out[out.length - 1];
        if ((Math.abs(a[0] - b[0]) < 0.01 && Math.abs(b[0] - c[0]) < 0.01) || (Math.abs(a[1] - b[1]) < 0.01 && Math.abs(b[1] - c[1]) < 0.01)) out.splice(out.length - 2, 1);
        else break;
      }
    });
    return out;
  }
  /* An elbow route from p1 leaving along d1 to p2 entered against d2: a stub
     out of each side, then the cheapest of a few right-angled ways between the
     stubs, avoiding both boxes and going back on itself as little as it can. */
  /* The lines a connector should not run along, where it would hide: those
     between lanes and those between phases (x and y, page coordinates). */
  function guideLines(m, L) {
    if (L._lines) return L._lines;
    var V = L.V, along = [], across = [], at = 0, ph = m.phases || [];
    ph.forEach(function (p, i) { if (i < ph.length - 1) { at += p.size; along.push((V ? L.oy : L.ox) + at); } });
    L.lanes.forEach(function (ln, i) { if (i) across.push((V ? L.ox : L.oy) + ln.a0); });
    return (L._lines = V ? { x: across, y: along } : { x: along, y: across });
  }
  // v moved 12 off any of the lines it sits on, back towards the source where it can, so the
  // stretch into the arrowhead stays long, while it stays inside r0..r1.
  function offLine(v, lines, r0, r1, dir) {
    var lo = Math.min(r0, r1) + 4, hi = Math.max(r0, r1) - 4;
    (lines || []).forEach(function (c) {
      if (Math.abs(v - c) >= 5) return;
      var n = c - 12 * (dir < 0 ? -1 : 1), o = c + 12 * (dir < 0 ? -1 : 1);
      if (n >= lo && n <= hi) v = n; else if (o >= lo && o <= hi) v = o;
    });
    return v;
  }
  /* A segment inside a route that runs along one of those lines moves off it,
     if it still lies between the segments either side of it. */
  function offLines(pts, lines) {
    if (!lines || pts.length < 4) return pts;
    var dir = [pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]];
    for (var i = 1; i < pts.length - 2; i++) {
      var p = pts[i], q = pts[i + 1], ax = Math.abs(p[0] - q[0]) < 0.01 ? 0 : Math.abs(p[1] - q[1]) < 0.01 ? 1 : -1;
      if (ax < 0) continue;
      var v = offLine(p[ax], ax ? lines.y : lines.x, pts[i - 1][ax], pts[i + 2][ax], dir[ax]);
      if (v !== p[ax]) { pts[i] = p.slice(); pts[i + 1] = q.slice(); pts[i][ax] = v; pts[i + 1][ax] = v; }
    }
    return pts;
  }
  /* The stretch of an elbow a reader can drag sideways: the middle one of
     those that touch neither end, as [index, axis] (axis 0 runs up and down,
     so it moves in x; 1 runs across, so it moves in y), or null. */
  function bendSeg(pts) {
    var inner = [];
    for (var i = 1; i < pts.length - 2; i++) {
      var p = pts[i], q = pts[i + 1];
      if (Math.abs(p[0] - q[0]) < 0.01) inner.push([i, 0]); else if (Math.abs(p[1] - q[1]) < 0.01) inner.push([i, 1]);
    }
    return inner.length ? inner[Math.floor((inner.length - 1) / 2)] : null;
  }
  // That stretch moved by mo across its own direction; the stretches either side stretch with it.
  function bend(pts, mo) {
    var b = bendSeg(pts);
    if (!b || !mo) return { pts: pts, seg: b };
    var out = pts.map(function (p) { return p.slice(); });
    out[b[0]][b[1]] += mo; out[b[0] + 1][b[1]] += mo;
    return { pts: out, seg: b };
  }
  function ortho(p1, d1, p2, d2, A, B, lines) {
    var st = 18, s1 = st, s2 = st, v1 = DIRS[d1], v2 = DIRS[d2];
    // Two sides facing each other across a gap too narrow for two stubs: the stubs meet
    // halfway, so the line crosses in one step instead of a jog where they overlap.
    if (v1[0] === -v2[0] && v1[1] === -v2[1]) {
      var gap = (p2[0] - p1[0]) * v1[0] + (p2[1] - p1[1]) * v1[1];
      if (gap > 0 && gap < 2 * st) s1 = s2 = gap / 2;
    }
    var a = [p1[0] + v1[0] * s1, p1[1] + v1[1] * s1], b = [p2[0] + v2[0] * s2, p2[1] + v2[1] * s2];
    var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    // Between the two boxes where there is a gap, else past them both.
    if (A && B) {
      if (A.x + A.w < B.x) mx = (A.x + A.w + B.x) / 2; else if (B.x + B.w < A.x) mx = (B.x + B.w + A.x) / 2;
      if (A.y + A.h < B.y) my = (A.y + A.h + B.y) / 2; else if (B.y + B.h < A.y) my = (B.y + B.h + A.y) / 2;
    }
    var lo = Math.min(A.y, B.y) - st, hi = Math.max(A.y + A.h, B.y + B.h) + st, le = Math.min(A.x, B.x) - st, ri = Math.max(A.x + A.w, B.x + B.w) + st;
    var cands = [
      [a, [mx, a[1]], [mx, b[1]], b], [a, [a[0], my], [b[0], my], b],
      [a, [a[0], b[1]], b], [a, [b[0], a[1]], b],
      [a, [a[0], lo], [b[0], lo], b], [a, [a[0], hi], [b[0], hi], b],
      [a, [le, a[1]], [le, b[1]], b], [a, [ri, a[1]], [ri, b[1]], b]
    ];
    var best = null, bestCost = Infinity;
    cands.forEach(function (c) {
      var pts = [p1].concat(c, [p2]), cost = 0, len = 0;
      for (var i = 0; i < pts.length - 1; i++) {
        var p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dy = q[1] - p[1];
        len += Math.abs(dx) + Math.abs(dy);
        if (Math.abs(dx) > 0.01 && Math.abs(dy) > 0.01) cost += 1e6;
        if (i >= 1 && i < pts.length - 2) { if (segHitsBox(p, q, A)) cost += 5000; if (segHitsBox(p, q, B)) cost += 5000; }
      }
      // The first step out of a stub must not turn straight back.
      var f = [c[1][0] - a[0], c[1][1] - a[1]];
      if (f[0] * DIRS[d1][0] + f[1] * DIRS[d1][1] < -0.01) cost += 3000;
      var g = [c[c.length - 2][0] - b[0], c[c.length - 2][1] - b[1]];
      if (g[0] * DIRS[d2][0] + g[1] * DIRS[d2][1] < -0.01) cost += 3000;
      var sp = simplify(pts);
      cost += len + (sp.length - 2) * 30;
      if (cost < bestCost) { bestCost = cost; best = sp; }
    });
    return offLines(best, lines);
  }
  function roundedPath(pts, r) {
    if (pts.length < 3 || !r) return pts.map(function (p, i) { return (i ? 'L' : 'M') + r2(p[0]) + ' ' + r2(p[1]); }).join(' ');
    var d = 'M' + r2(pts[0][0]) + ' ' + r2(pts[0][1]);
    for (var i = 1; i < pts.length - 1; i++) {
      var p = pts[i - 1], q = pts[i], n = pts[i + 1];
      var l1 = Math.hypot(q[0] - p[0], q[1] - p[1]), l2 = Math.hypot(n[0] - q[0], n[1] - q[1]);
      var k = Math.min(r, l1 / 2, l2 / 2);
      var a = [q[0] - (q[0] - p[0]) / l1 * k, q[1] - (q[1] - p[1]) / l1 * k], b = [q[0] + (n[0] - q[0]) / l2 * k, q[1] + (n[1] - q[1]) / l2 * k];
      d += ' L' + r2(a[0]) + ' ' + r2(a[1]) + ' Q' + r2(q[0]) + ' ' + r2(q[1]) + ' ' + r2(b[0]) + ' ' + r2(b[1]);
    }
    var e = pts[pts.length - 1];
    return d + ' L' + r2(e[0]) + ' ' + r2(e[1]);
  }
  var HEAD_CUT = { arrow: 0.85, diamond: 1.5, odiamond: 1.5, circle: 0.8, ocircle: 0.8, open: 0.05, bar: 0, none: 0 };
  function headLen(sw) { return 8 + 2.2 * sw; }
  /* Where a connector runs: its points (elbow and straight) or its curve, the
     two ends after the heads are cut off, and the point its label sits on. */
  function linkGeom(m, L, k, byId) {
    var a = byId[k.from], b = byId[k.to];
    if (!a || !b) return null;
    var A = boxOf(a, L), B = boxOf(b, L), sides = autoSides(A, B, L.V);
    var fs = k.fs || sides[0], ts = k.ts || sides[1];
    var p1 = portPt(a, fs, L, k.fs ? k.fa : 0), p2 = portPt(b, ts, L, k.ts ? k.ta : 0), route = k.route || 'ortho';
    var sw = k.sw || 1.6, hl = headLen(sw);
    var g = { p1: p1, p2: p2, fs: fs, ts: ts, route: route };
    if (route === 'curve') {
      var dist = Math.max(40, Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) * 0.4);
      var c1 = [p1[0] + DIRS[fs][0] * dist, p1[1] + DIRS[fs][1] * dist], c2 = [p2[0] + DIRS[ts][0] * dist, p2[1] + DIRS[ts][1] * dist];
      g.curve = [p1, c1, c2, p2];
      g.endDir = unit([p2[0] - c2[0], p2[1] - c2[1]]); g.startDir = unit([p1[0] - c1[0], p1[1] - c1[1]]);
      var cutS = (HEAD_CUT[k.start || 'none'] || 0) * hl, cutE = (HEAD_CUT[k.end || 'arrow'] || 0) * hl;
      var q1 = [p1[0] - g.startDir[0] * cutS, p1[1] - g.startDir[1] * cutS], q2 = [p2[0] - g.endDir[0] * cutE, p2[1] - g.endDir[1] * cutE];
      g.d = 'M' + r2(q1[0]) + ' ' + r2(q1[1]) + ' C' + r2(c1[0]) + ' ' + r2(c1[1]) + ' ' + r2(c2[0]) + ' ' + r2(c2[1]) + ' ' + r2(q2[0]) + ' ' + r2(q2[1]);
      g.mid = bez(g.curve, 0.5);
      g.pts = sampleBez(g.curve, 24);
    } else {
      var pts = route === 'straight' ? [p1, p2] : ortho(p1, fs, p2, ts, A, B, guideLines(m, L));
      if (route === 'ortho') { var bt = bend(pts, k.mo || 0); pts = bt.pts; g.seg = bt.seg; }
      g.pts = pts;
      var n = pts.length;
      g.endDir = unit([pts[n - 1][0] - pts[n - 2][0], pts[n - 1][1] - pts[n - 2][1]]);
      g.startDir = unit([pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]]);
      var cs = pts.map(function (p) { return p.slice(); });
      var cS = (HEAD_CUT[k.start || 'none'] || 0) * hl, cE = (HEAD_CUT[k.end || 'arrow'] || 0) * hl;
      cs[0] = [cs[0][0] - g.startDir[0] * cS, cs[0][1] - g.startDir[1] * cS];
      cs[n - 1] = [cs[n - 1][0] - g.endDir[0] * cE, cs[n - 1][1] - g.endDir[1] * cE];
      g.d = roundedPath(cs, route === 'ortho' ? 6 : 0);
      g.mid = alongAt(pts, k.lp != null ? k.lp : 0.5);
    }
    if (route === 'curve' && k.lp != null) g.mid = bez(g.curve, k.lp);
    return g;
  }
  function unit(v) { var l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; }
  function bez(c, t) {
    var u = 1 - t;
    return [u * u * u * c[0][0] + 3 * u * u * t * c[1][0] + 3 * u * t * t * c[2][0] + t * t * t * c[3][0],
      u * u * u * c[0][1] + 3 * u * u * t * c[1][1] + 3 * u * t * t * c[2][1] + t * t * t * c[3][1]];
  }
  function sampleBez(c, n) { var out = []; for (var i = 0; i <= n; i++) out.push(bez(c, i / n)); return out; }
  function alongAt(pts, t) {
    var tot = 0, i;
    for (i = 0; i < pts.length - 1; i++) tot += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    var want = tot * t;
    for (i = 0; i < pts.length - 1; i++) {
      var l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      if (want <= l || i === pts.length - 2) { var f = l ? Math.min(1, want / l) : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]; }
      want -= l;
    }
    return pts[0];
  }
  // The share of a connector's length nearest a point, for dragging its label.
  function nearestT(pts, p) {
    var tot = 0, segs = [], i, best = { d: Infinity, at: 0 };
    for (i = 0; i < pts.length - 1; i++) { var l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); segs.push(l); tot += l; }
    var run = 0;
    for (i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], l2 = segs[i] * segs[i], f = l2 ? ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2 : 0;
      f = Math.max(0, Math.min(1, f));
      var q = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < best.d) best = { d: d, at: run + segs[i] * f };
      run += segs[i];
    }
    return tot ? best.at / tot : 0.5;
  }
  function headItems(kind, tip, dir, sw, col, bg) {
    if (!kind || kind === 'none') return [];
    var hl = headLen(sw), hw = hl * 0.42, px = -dir[1], py = dir[0];
    var P = function (f, s) { return [tip[0] - dir[0] * hl * f + px * hw * s, tip[1] - dir[1] * hl * f + py * hw * s]; };
    var pt = function (p) { return r2(p[0]) + ' ' + r2(p[1]); };
    switch (kind) {
      case 'arrow': return [{ t: 'path', d: 'M' + pt(tip) + ' L' + pt(P(1, 1)) + ' L' + pt(P(0.82, 0)) + ' L' + pt(P(1, -1)) + ' Z', fill: col, stroke: col, sw: 1, join: 'round' }];
      case 'open': return [{ t: 'path', d: 'M' + pt(P(1, 1)) + ' L' + pt(tip) + ' L' + pt(P(1, -1)), fill: 'none', stroke: col, sw: sw, join: 'round', cap: 'round' }];
      case 'diamond': case 'odiamond': {
        var L2 = 1.5;
        var q = function (f, s) { return [tip[0] - dir[0] * hl * f + px * hw * 0.85 * s, tip[1] - dir[1] * hl * f + py * hw * 0.85 * s]; };
        return [{ t: 'path', d: 'M' + pt(tip) + ' L' + pt(q(L2 / 2, 1)) + ' L' + pt(q(L2, 0)) + ' L' + pt(q(L2 / 2, -1)) + ' Z', fill: kind === 'diamond' ? col : bg, stroke: col, sw: Math.max(1, sw * 0.8), join: 'round' }];
      }
      case 'circle': case 'ocircle': {
        var r = hl * 0.4, c = [tip[0] - dir[0] * r, tip[1] - dir[1] * r];
        return [{ t: 'path', d: S.ellipse(c[0], c[1], r, r), fill: kind === 'circle' ? col : bg, stroke: col, sw: Math.max(1, sw * 0.8) }];
      }
      case 'bar': return [{ t: 'path', d: 'M' + pt(P(0.15, 1.1)) + ' L' + pt(P(0.15, -1.1)), fill: 'none', stroke: col, sw: sw, cap: 'round' }];
    }
    return [];
  }

  /* ── The scene ── */
  function textBlock(items, lines, box, o) {
    var lh = o.size * 1.25, tot = lines.length * lh;
    var y0 = o.valign === 'top' ? box.y : o.valign === 'bottom' ? box.y + box.h - tot : box.y + (box.h - tot) / 2;
    var x = o.align === 'left' ? box.x : o.align === 'right' ? box.x + box.w : box.x + box.w / 2;
    var anchor = o.align === 'left' ? 'start' : o.align === 'right' ? 'end' : 'middle';
    lines.forEach(function (ln, i) {
      if (!ln) return;
      items.push({ t: 'text', x: x, y: y0 + i * lh + (lh - o.size) / 2 + o.size * 0.8, s: ln, size: o.size, weight: o.weight, italic: o.italic,
        fill: o.fill, anchor: anchor, font: o.font, grp: o.grp, rot: o.rot, rx: o.rx, ry: o.ry });
    });
  }
  /* A cell's name, upright or turned a quarter to read along a vertical cell. */
  function cellText(items, s, cell, o) {
    if (!String(s || '').trim()) return;
    if (o.turn) {
      var cx = cell.x + cell.w / 2, cy = cell.y + cell.h / 2;
      var lines = wrap(s, Math.max(20, cell.h - 14), o.size, o.weight, false, o.font);
      textBlock(items, lines, { x: cx - (cell.h - 14) / 2, y: cy - (cell.w - 6) / 2, w: cell.h - 14, h: cell.w - 6 },
        { size: o.size, weight: o.weight, fill: o.fill, font: o.font, align: 'center', valign: 'middle', rot: -90, rx: cx, ry: cy, grp: o.grp });
    } else {
      var ln = wrap(s, Math.max(20, cell.w - 14), o.size, o.weight, false, o.font);
      textBlock(items, ln, { x: cell.x + 7, y: cell.y + 4, w: cell.w - 14, h: cell.h - 8 }, { size: o.size, weight: o.weight, fill: o.fill, font: o.font, align: 'center', valign: 'middle', grp: o.grp });
    }
  }
  function rectD(x, y, w, h) { return S.rect(x, y, w, h); }

  /* opts.screen: the page's drawing, with each shape and connector in a group
     the editor can find and wide invisible strokes to grab connectors by.
     opts.pad / opts.mark: an export's margin and watermark line. */
  function scene(m, opts) {
    opts = opts || {};
    var L = layout(m), sh = SHEET[m.sheet] || SHEET.light, font = m.font || 'dm', V = L.V;
    var items = [], bg = sh.bg, ink = sh.ink;
    var line = mix(ink, bg, 0.55), soft = mix(ink, bg, 0.28);
    items.push({ t: 'path', d: rectD(0, 0, L.W, L.H), fill: bg, stroke: 'none', role: 'sheet' });

    // Title
    if (L.tH) items.push({ t: 'text', x: L.poolX + L.poolW / 2, y: M + 28, s: String(m.title).trim(), size: 20, weight: 700, fill: ink, anchor: 'middle', font: font, grp: 'title' });

    var laneFs = m.laneFs || 14;
    var body = V ? { x: L.ox, y: L.oy, w: L.A, h: L.Lg } : { x: L.ox, y: L.oy, w: L.Lg, h: L.A };
    // Lane bodies and names
    L.lanes.forEach(function (ln) {
      var lane = m.lanes[ln.i], col = hex(lane.color) || '#3A71C8';
      var tint = mix(col, bg, m.sheet === 'dark' ? 0.13 : 0.07), head = mix(col, bg, m.sheet === 'dark' ? 0.38 : 0.24);
      var b = V ? { x: L.ox + ln.a0, y: L.oy, w: ln.size, h: L.Lg } : { x: L.ox, y: L.oy + ln.a0, w: L.Lg, h: ln.size };
      var c = V ? { x: L.ox + ln.a0, y: L.oy - L.hB, w: ln.size, h: L.hB } : { x: L.ox - L.hB, y: L.oy + ln.a0, w: L.hB, h: ln.size };
      items.push({ t: 'path', d: rectD(b.x, b.y, b.w, b.h), fill: tint, stroke: 'none', grp: 'lane:' + lane.id, role: 'lane' });
      items.push({ t: 'path', d: rectD(c.x, c.y, c.w, c.h), fill: head, stroke: 'none', grp: 'lanehead:' + lane.id, role: 'lanehead' });
      cellText(items, lane.name, c, { size: laneFs, weight: 700, fill: contrast(head), font: font, turn: !V && m.rot, grp: 'lanehead:' + lane.id });
    });
    // Phases: a band along the lanes and a dashed line across them at each boundary
    var phases = m.phases || [];
    if (phases.length) {
      var at = 0, phFill = mix(ink, bg, m.sheet === 'dark' ? 0.12 : 0.06);
      phases.forEach(function (p, i) {
        var size = i === phases.length - 1 ? Math.max(p.size, L.Lg - at) : p.size;
        var c = V ? { x: L.ox - L.pB, y: L.oy + at, w: L.pB, h: size } : { x: L.ox + at, y: L.oy - L.pB, w: size, h: L.pB };
        items.push({ t: 'path', d: rectD(c.x, c.y, c.w, c.h), fill: phFill, stroke: soft, sw: 1, grp: 'phase:' + p.id, role: 'phase' });
        cellText(items, p.name, c, { size: 13, weight: 700, fill: ink, font: font, turn: V, grp: 'phase:' + p.id });
        at += size;
        if (i < phases.length - 1) {
          var d = V ? 'M' + r2(L.ox - L.pB) + ' ' + r2(L.oy + at) + ' H' + r2(L.ox + L.A) : 'M' + r2(L.ox + at) + ' ' + r2(L.oy - L.pB) + ' V' + r2(L.oy + L.A);
          items.push({ t: 'path', d: d, fill: 'none', stroke: line, sw: 1.2, dash: [7, 5], role: 'phaseline' });
        }
      });
      // The corner where the phase band meets the lane names
      var corner = V ? { x: L.ox - L.pB, y: L.oy - L.hB, w: L.pB, h: L.hB } : { x: L.ox - L.hB, y: L.oy - L.pB, w: L.hB, h: L.pB };
      items.push({ t: 'path', d: rectD(corner.x, corner.y, corner.w, corner.h), fill: phFill, stroke: soft, sw: 1 });
    }
    // Lane groups
    L.G.list.forEach(function (x) {
      var g = x.g, col = hex(g.color) || '#B45309', head = mix(col, bg, m.sheet === 'dark' ? 0.45 : 0.32);
      var a0 = L.lanes[x.a].a0, a1 = L.lanes[x.b].a1;
      var c = V ? { x: L.ox + a0, y: L.oy - L.hB - L.gB + x.lv * BAND, w: a1 - a0, h: BAND }
        : { x: L.ox - L.hB - L.gB + x.lv * BAND, y: L.oy + a0, w: BAND, h: a1 - a0 };
      items.push({ t: 'path', d: rectD(c.x, c.y, c.w, c.h), fill: head, stroke: line, sw: 1, grp: 'group:' + g.id, role: 'group' });
      cellText(items, g.name, c, { size: 13, weight: 700, fill: contrast(head), font: font, turn: !V, grp: 'group:' + g.id });
    });
    // Lines between lanes, under the names and across the body
    L.lanes.forEach(function (ln, i) {
      if (i === 0) return;
      var d = V ? 'M' + r2(L.ox + ln.a0) + ' ' + r2(L.oy - L.hB) + ' V' + r2(L.oy + L.Lg) : 'M' + r2(L.ox - L.hB) + ' ' + r2(L.oy + ln.a0) + ' H' + r2(L.ox + L.Lg);
      items.push({ t: 'path', d: d, fill: 'none', stroke: line, sw: 1.2, role: 'laneline' });
    });
    // The names' edge and the pool's border
    var edge = V ? 'M' + r2(L.ox) + ' ' + r2(L.oy) + ' H' + r2(L.ox + L.A) : 'M' + r2(L.ox) + ' ' + r2(L.oy) + ' V' + r2(L.oy + L.A);
    items.push({ t: 'path', d: edge, fill: 'none', stroke: line, sw: 1.2 });
    if (L.gB) {
      var ge = V ? 'M' + r2(L.ox) + ' ' + r2(L.oy - L.hB) + ' H' + r2(L.ox + L.A) : 'M' + r2(L.ox - L.hB) + ' ' + r2(L.oy) + ' V' + r2(L.oy + L.A);
      items.push({ t: 'path', d: ge, fill: 'none', stroke: line, sw: 1.2 });
    }
    var poolOuter = V ? { x: L.ox - L.pB, y: L.oy - L.hB - L.gB, w: L.A + L.pB, h: L.Lg + L.hB + L.gB }
      : { x: L.ox - L.hB - L.gB, y: L.oy - L.pB, w: L.Lg + L.hB + L.gB, h: L.A + L.pB };
    items.push({ t: 'path', d: rectD(poolOuter.x, poolOuter.y, poolOuter.w, poolOuter.h), fill: 'none', stroke: mix(ink, bg, 0.8), sw: 1.6, role: 'pool' });

    // The editing grid (on screen only): dots every opts.grid units over the
    // lane bodies, under the connectors and shapes. A foreignObject, which an
    // export and an embed's snapshot leave out, as they leave out the hit areas.
    if (opts.screen && opts.grid) items.push({ t: 'grid', hit: true, x: body.x, y: body.y, w: body.w, h: body.h, step: opts.grid,
      col: m.sheet === 'dark' ? 'rgba(234,241,255,.2)' : 'rgba(20,32,58,.2)' });

    // Connectors, under the shapes; their labels go on top of everything
    var byId = {};
    m.shapes.forEach(function (s) { byId[s.id] = s; });
    var labels = [];
    (m.links || []).forEach(function (k) {
      var g = linkGeom(m, L, k, byId);
      if (!g) return;
      var col = hex(k.color) || ink, sw = k.sw || 1.6, grp = 'link:' + k.id;
      if (opts.screen) items.push({ t: 'path', d: g.route === 'curve' ? g.d : roundedPath(g.pts, 0), fill: 'none', stroke: 'transparent', sw: 14, grp: grp, hit: true, cap: 'round' });
      items.push({ t: 'path', d: g.d, fill: 'none', stroke: col, sw: sw, dash: dashArray(k.dash, sw), cap: k.dash === 'dotted' ? 'round' : 'butt', join: 'round', grp: grp });
      headItems(k.end || 'arrow', g.p2, g.endDir, sw, col, bg).forEach(function (h) { h.grp = grp; items.push(h); });
      headItems(k.start || 'none', g.p1, g.startDir, sw, col, bg).forEach(function (h) { h.grp = grp; items.push(h); });
      if (String(k.label || '').trim()) labels.push({ k: k, g: g, col: col, grp: grp });
    });

    // Shapes, in their order (later on top)
    m.shapes.forEach(function (s) {
      var lk = shapeLook(m, s), def = lk.def, x = L.ox + s.x, y = L.oy + s.y, grp = 'shape:' + s.id;
      var dash = dashArray(lk.dash, lk.sw);
      var bodies = def.body(x, y, s.w, s.h);
      if (opts.screen && (lk.fill === 'none' || def.noFill)) items.push({ t: 'path', d: rectD(x, y, s.w, s.h), fill: 'transparent', stroke: 'none', grp: grp, hit: true });
      bodies.forEach(function (d) {
        items.push({ t: 'path', d: d, fill: lk.fill, stroke: def.id === 'annotation' ? 'none' : lk.stroke, sw: lk.sw, dash: dash, join: 'round', grp: grp });
      });
      if (def.marks) def.marks(x, y, s.w, s.h).forEach(function (mk) {
        items.push({ t: 'path', d: mk.d, fill: mk.fill ? lk.stroke : 'none', stroke: lk.stroke, sw: mk.heavy ? Math.max(2.5, lk.sw * 1.8) : Math.max(1, lk.sw * 0.85), join: 'round', cap: 'round', grp: grp });
      });
      if (String(s.text || '').trim()) {
        var tb = def.tb || [0.04, 0.06, 0.96, 0.94];
        var box = { x: x + tb[0] * s.w + 4, y: y + tb[1] * s.h + 2, w: (tb[2] - tb[0]) * s.w - 8, h: (tb[3] - tb[1]) * s.h - 4 };
        var lines = wrap(s.text, Math.max(10, box.w), lk.fs, lk.bold ? 700 : 500, lk.italic, font);
        var va = tb[1] >= 1 ? 'top' : tb[3] <= 0 ? 'bottom' : lk.valign;
        textBlock(items, lines, box, { size: lk.fs, weight: lk.bold ? 700 : 500, italic: lk.italic, fill: lk.tc, font: font, align: lk.align, valign: va, grp: grp });
      }
    });

    labels.forEach(function (x) {
      var k = x.k, fs = k.lfs || 12, lines = wrap(k.label, 160, fs, 600, false, font);
      var w = 0;
      lines.forEach(function (ln) { w = Math.max(w, measure(ln, fs, 600, false, font)); });
      var lh = fs * 1.25, h = lines.length * lh, c = x.g.mid;
      var box = { x: c[0] - w / 2 - 4, y: c[1] - h / 2 - 2, w: w + 8, h: h + 4 };
      items.push({ t: 'path', d: S.rrect(box.x, box.y, box.w, box.h, 4), fill: bg, stroke: 'none', grp: x.grp, op: 0.92, role: 'label' });
      textBlock(items, lines, { x: box.x + 4, y: box.y + 2, w: w, h: h }, { size: fs, weight: 600, fill: x.col === ink ? ink : x.col, font: font, align: 'center', valign: 'middle', grp: x.grp });
    });

    var out = { W: L.W, H: L.H, items: items, L: L, bg: bg, ink: ink };
    if (opts.pad != null || opts.mark) out = framed(out, opts);
    return out;
  }
  // An export: the drawing with its own margin and the watermark line under it.
  function framed(sc, opts) {
    var pad = opts.pad || 0, wmH = opts.mark ? 22 : 0;
    var W = sc.W + pad * 2, H = sc.H + pad * 2 + wmH, items = [];
    items.push({ t: 'path', d: rectD(0, 0, W, H), fill: sc.bg, stroke: 'none' });
    sc.items.forEach(function (o) {
      if (o.hit || o.role === 'sheet') return;
      var c = {};
      Object.keys(o).forEach(function (k) { c[k] = o[k]; });
      c.tx = (o.tx || 0) + pad; c.ty = (o.ty || 0) + pad;
      items.push(c);
    });
    if (opts.mark) items.push({ t: 'text', x: W - 14, y: H - 12, s: opts.mark, size: 10.5, weight: 500, fill: sc.ink, op: 0.45, anchor: 'end', font: 'dm' });
    return { W: W, H: H, items: items, L: sc.L, bg: sc.bg, ink: sc.ink };
  }

  /* ── Writing it down ── */
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function itemSvg(o) {
    var tr = (o.tx || o.ty) ? ' transform="translate(' + r2(o.tx || 0) + ' ' + r2(o.ty || 0) + ')"' : '';
    if (o.t === 'path') {
      var a = '<path d="' + o.d + '" fill="' + (o.fill || 'none') + '"';
      if (o.stroke && o.stroke !== 'none') {
        a += ' stroke="' + o.stroke + '" stroke-width="' + r2(o.sw || 1) + '"';
        if (o.dash) a += ' stroke-dasharray="' + o.dash.map(r2).join(' ') + '"';
        if (o.cap) a += ' stroke-linecap="' + o.cap + '"';
        if (o.join) a += ' stroke-linejoin="' + o.join + '"';
      }
      if (o.op != null) a += ' opacity="' + o.op + '"';
      return a + tr + '/>';
    }
    if (o.t === 'grid') {
      var st = o.step, h = st / 2;
      return '<foreignObject x="' + r2(o.x) + '" y="' + r2(o.y) + '" width="' + r2(o.w) + '" height="' + r2(o.h) + '" style="pointer-events:none">' +
        '<div xmlns="http://www.w3.org/1999/xhtml" style="width:100%;height:100%;pointer-events:none;background-image:radial-gradient(circle,' + o.col +
        ' 0.9px,transparent 1.2px);background-size:' + st + 'px ' + st + 'px;background-position:-' + h + 'px -' + h + 'px"></div></foreignObject>';
    }
    if (o.t === 'text') {
      var rot = o.rot ? ' transform="' + (tr ? 'translate(' + r2(o.tx || 0) + ' ' + r2(o.ty || 0) + ') ' : '') + 'rotate(' + o.rot + ' ' + r2(o.rx) + ' ' + r2(o.ry) + ')"' : tr;
      return '<text x="' + r2(o.x) + '" y="' + r2(o.y) + '" font-family="' + esc(FONTS[o.font] || FONTS.dm) + '" font-size="' + o.size + '" font-weight="' + (o.weight || 400) + '"' +
        (o.italic ? ' font-style="italic"' : '') + ' fill="' + o.fill + '"' + (o.anchor && o.anchor !== 'start' ? ' text-anchor="' + o.anchor + '"' : '') +
        (o.op != null ? ' opacity="' + o.op + '"' : '') + rot + '>' + esc(o.s) + '</text>';
    }
    return '';
  }
  /* The scene as SVG markup. With opts.screen, each shape's and connector's
     items sit in a <g> the editor finds them by (data-k). */
  function toSvg(sc, opts) {
    opts = opts || {};
    var out = [], open = null;
    sc.items.forEach(function (o) {
      if (!opts.screen && o.hit) return;
      var g = opts.screen ? o.grp || null : null;
      if (g !== open) {
        if (open) out.push('</g>');
        if (g) out.push('<g data-k="' + esc(g) + '">');
        open = g;
      }
      out.push(itemSvg(o));
    });
    if (open) out.push('</g>');
    var size = opts.size ? ' width="' + r2(sc.W * opts.size) + '" height="' + r2(sc.H * opts.size) + '"' : ' width="' + r2(sc.W) + '" height="' + r2(sc.H) + '"';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r2(sc.W) + ' ' + r2(sc.H) + '"' + size + (opts.attrs || '') + '>' +
      (opts.title ? '<title>' + esc(opts.title) + '</title>' : '') + out.join('') + '</svg>';
  }
  /* The scene painted on a canvas, k pixels to a unit (2 for a sharp PNG). */
  function toCanvas(sc, k) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sc.W * k)); c.height = Math.max(1, Math.round(sc.H * k));
    var x = c.getContext('2d');
    x.scale(k, k);
    sc.items.forEach(function (o) {
      if (o.hit) return;
      x.save();
      if (o.tx || o.ty) x.translate(o.tx || 0, o.ty || 0);
      if (o.op != null) x.globalAlpha = o.op;
      if (o.t === 'path') {
        var p = new Path2D(o.d);
        if (o.fill && o.fill !== 'none' && o.fill !== 'transparent') { x.fillStyle = o.fill; x.fill(p); }
        if (o.stroke && o.stroke !== 'none' && o.stroke !== 'transparent') {
          x.strokeStyle = o.stroke; x.lineWidth = o.sw || 1;
          x.setLineDash(o.dash || []);
          x.lineCap = o.cap || 'butt'; x.lineJoin = o.join || 'miter';
          x.stroke(p);
        }
      } else if (o.t === 'text') {
        if (o.rot) { x.translate(o.rx, o.ry); x.rotate(o.rot * Math.PI / 180); x.translate(-o.rx, -o.ry); }
        x.font = fontStr(o.size, o.weight, o.italic, o.font);
        x.fillStyle = o.fill;
        x.textAlign = o.anchor === 'middle' ? 'center' : o.anchor === 'end' ? 'right' : 'left';
        x.textBaseline = 'alphabetic';
        x.fillText(o.s, o.x, o.y);
      }
      x.restore();
    });
    return c;
  }

  global.SLDraw = {
    SHEET: SHEET, FONTS: FONTS, layout: layout, laneAt: laneAt, across: across, scene: scene, toSvg: toSvg, toCanvas: toCanvas,
    linkGeom: linkGeom, anchor: anchor, nearestT: nearestT, shapeLook: shapeLook, measure: measure, wrap: wrap, hex: hex, mix: mix, contrast: contrast,
    headerThick: headerThick, BAND: BAND, PHASE_H: PHASE_H, MARGIN: M,
    // Text measured before a web font arrived is measured again after it.
    clearMeasure: function () { mcache = {}; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
