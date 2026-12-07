/* The shapes a swimlane diagram is drawn with, each as SVG path data for its
   box (x, y, w, h). One file for the editor (script.js), the drawing (draw.js)
   and the learn pages' diagrams (_learn/diagrams.mjs), so a shape looks the
   same everywhere it is drawn.

   A shape is
     { id, name, cat, w, h,                default size
       body(x,y,w,h) → [d, ...]            filled and stroked, back to front
       marks(x,y,w,h) → [{ d, fill }]      inner lines (stroked), or filled in the line colour
       tb: [x0, y0, x1, y1]                the text box, as fractions of the box
       ports(x,y,w,h) → { t, r, b, l }     where a connector meets each side
       fill, stroke, sw, dash, tc          its own default look, where it has one
       noFill                              drawn with no fill (text, annotation, group)
       lock                                keeps its proportions while resized }

   The ids are what saved diagrams, files and links are keyed on: never rename one. */
(function (global) {
  'use strict';
  var r2 = function (v) { return Math.round(v * 100) / 100; };
  function P() { var s = ''; for (var i = 0; i < arguments.length; i++) s += (typeof arguments[i] === 'number' ? r2(arguments[i]) : arguments[i]) + ' '; return s.trim(); }
  function poly(x, y, w, h, pts) {
    return pts.map(function (p, i) { return (i ? 'L' : 'M') + r2(x + p[0] * w) + ' ' + r2(y + p[1] * h); }).join(' ') + ' Z';
  }
  function absPoly(pts) {
    return pts.map(function (p, i) { return (i ? 'L' : 'M') + r2(p[0]) + ' ' + r2(p[1]); }).join(' ') + ' Z';
  }
  function rect(x, y, w, h) { return P('M', x, y, 'H', x + w, 'V', y + h, 'H', x, 'Z'); }
  function rrect(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    if (!r) return rect(x, y, w, h);
    return P('M', x + r, y, 'H', x + w - r, 'A', r, r, 0, 0, 1, x + w, y + r, 'V', y + h - r, 'A', r, r, 0, 0, 1, x + w - r, y + h,
      'H', x + r, 'A', r, r, 0, 0, 1, x, y + h - r, 'V', y + r, 'A', r, r, 0, 0, 1, x + r, y, 'Z');
  }
  function ellipse(cx, cy, rx, ry) {
    return P('M', cx - rx, cy, 'A', rx, ry, 0, 1, 0, cx + rx, cy, 'A', rx, ry, 0, 1, 0, cx - rx, cy, 'Z');
  }
  function line(x1, y1, x2, y2) { return P('M', x1, y1, 'L', x2, y2); }
  function mid(x, y, w, h) { return { t: [x + w / 2, y], r: [x + w, y + h / 2], b: [x + w / 2, y + h], l: [x, y + h / 2] }; }
  function wave(x, y, w, h, k) {
    // A document's wavy foot: k is where the wave sits, as a share of the height.
    var b = y + h * k, a = h * 0.12;
    return P('M', x, y, 'H', x + w, 'V', b, 'Q', x + w * 0.75, b - a, x + w * 0.5, b, 'T', x, b, 'Z');
  }
  function star(x, y, w, h, n, inner) {
    var pts = [], cx = x + w / 2, cy = y + h / 2;
    for (var i = 0; i < n * 2; i++) {
      var a = -Math.PI / 2 + i * Math.PI / n, r = i % 2 ? inner : 1;
      pts.push([cx + Math.cos(a) * r * w / 2, cy + Math.sin(a) * r * h / 2 + h * 0.05]);
    }
    return absPoly(pts);
  }
  // A block arrow pointing right, turned to point d (r, l, u, d).
  function blockArrow(x, y, w, h, d, both) {
    var horiz = d === 'r' || d === 'l', L = horiz ? w : h, T = horiz ? h : w;
    var head = Math.min(L * 0.4, T * 0.8), s0 = T * 0.27, s1 = T * 0.73, pts;
    if (both) pts = [[0, T / 2], [head, 0], [head, s0], [L - head, s0], [L - head, 0], [L, T / 2], [L - head, T], [L - head, s1], [head, s1], [head, T]];
    else pts = [[0, s0], [L - head, s0], [L - head, 0], [L, T / 2], [L - head, T], [L - head, s1], [0, s1]];
    return absPoly(pts.map(function (p) {
      if (d === 'r') return [x + p[0], y + p[1]];
      if (d === 'l') return [x + w - p[0], y + p[1]];
      if (d === 'd') return [x + p[1], y + p[0]];
      return [x + p[1], y + h - p[0]];
    }));
  }

  var LIB = [
    /* ── Flowchart (ISO 5807 and the usual template symbols) ── */
    { id: 'process', name: 'Process', cat: 'flow', w: 140, h: 60,
      tip: 'A step or task someone does.',
      body: function (x, y, w, h) { return [rect(x, y, w, h)]; } },
    { id: 'alt-process', name: 'Alternate process', cat: 'flow', w: 140, h: 60,
      tip: 'A rounded rectangle: an alternative or optional step.',
      body: function (x, y, w, h) { return [rrect(x, y, w, h, Math.min(w, h) * 0.22)]; } },
    { id: 'terminator', name: 'Start / end', cat: 'flow', w: 130, h: 52,
      tip: 'Terminator: where the process starts or ends.',
      body: function (x, y, w, h) { return [rrect(x, y, w, h, h / 2)]; }, tb: [0.12, 0.08, 0.88, 0.92] },
    { id: 'decision', name: 'Decision', cat: 'flow', w: 130, h: 86,
      tip: 'A question with two or more answers; label each line out (Yes, No).',
      body: function (x, y, w, h) { return [poly(x, y, w, h, [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]])]; }, tb: [0.2, 0.22, 0.8, 0.78] },
    { id: 'data', name: 'Data (input / output)', cat: 'flow', w: 140, h: 60,
      tip: 'Data going in or out: a form, an order, a report.',
      body: function (x, y, w, h) { var k = Math.min(w * 0.2, h * 0.5); return [absPoly([[x + k, y], [x + w, y], [x + w - k, y + h], [x, y + h]])]; },
      tb: [0.14, 0.08, 0.86, 0.92],
      ports: function (x, y, w, h) { var k = Math.min(w * 0.2, h * 0.5), m = mid(x, y, w, h); m.l = [x + k / 2, y + h / 2]; m.r = [x + w - k / 2, y + h / 2]; return m; } },
    { id: 'document', name: 'Document', cat: 'flow', w: 140, h: 70,
      tip: 'A printed or written document.',
      body: function (x, y, w, h) { return [wave(x, y, w, h, 0.84)]; }, tb: [0.05, 0.06, 0.95, 0.8],
      ports: function (x, y, w, h) { var m = mid(x, y, w, h); m.b = [x + w / 2, y + h * 0.84]; return m; } },
    { id: 'multi-document', name: 'Multiple documents', cat: 'flow', w: 140, h: 76,
      tip: 'Several documents, such as copies of a form.',
      body: function (x, y, w, h) {
        var dx = Math.min(w * 0.06, 8), dy = Math.min(h * 0.08, 7), iw = w - 2 * dx, ih = h - 2 * dy;
        return [wave(x + 2 * dx, y, iw, ih, 0.84), wave(x + dx, y + dy, iw, ih, 0.84), wave(x, y + 2 * dy, iw, ih, 0.84)];
      }, tb: [0.04, 0.24, 0.84, 0.8] },
    { id: 'predefined', name: 'Predefined process', cat: 'flow', w: 140, h: 60,
      tip: 'A subprocess drawn in full on another diagram.',
      body: function (x, y, w, h) { return [rect(x, y, w, h)]; },
      marks: function (x, y, w, h) { var k = Math.min(w * 0.1, 12); return [{ d: line(x + k, y, x + k, y + h) + ' ' + line(x + w - k, y, x + w - k, y + h) }]; },
      tb: [0.12, 0.08, 0.88, 0.92] },
    { id: 'manual-input', name: 'Manual input', cat: 'flow', w: 140, h: 60,
      tip: 'Data typed in by hand.',
      body: function (x, y, w, h) { return [poly(x, y, w, h, [[0, 0.3], [1, 0], [1, 1], [0, 1]])]; }, tb: [0.05, 0.3, 0.95, 0.95] },
    { id: 'manual-op', name: 'Manual operation', cat: 'flow', w: 140, h: 60,
      tip: 'A step done by hand, not by a system.',
      body: function (x, y, w, h) { var k = Math.min(w * 0.15, h * 0.4); return [absPoly([[x, y], [x + w, y], [x + w - k, y + h], [x + k, y + h]])]; },
      tb: [0.14, 0.08, 0.86, 0.92] },
    { id: 'preparation', name: 'Preparation', cat: 'flow', w: 140, h: 60,
      tip: 'A set-up step before the work itself.',
      body: function (x, y, w, h) { var k = Math.min(w * 0.18, h * 0.45); return [absPoly([[x + k, y], [x + w - k, y], [x + w, y + h / 2], [x + w - k, y + h], [x + k, y + h], [x, y + h / 2]])]; },
      tb: [0.14, 0.08, 0.86, 0.92] },
    { id: 'database', name: 'Database', cat: 'flow', w: 110, h: 80,
      tip: 'Stored data: a database or a system of record.',
      body: function (x, y, w, h) {
        var ry = Math.min(h * 0.14, w * 0.25), rx = w / 2;
        return [P('M', x, y + ry, 'A', rx, ry, 0, 0, 1, x + w, y + ry, 'V', y + h - ry, 'A', rx, ry, 0, 0, 1, x, y + h - ry, 'Z')];
      },
      marks: function (x, y, w, h) { var ry = Math.min(h * 0.14, w * 0.25); return [{ d: P('M', x, y + ry, 'A', w / 2, ry, 0, 0, 0, x + w, y + ry) }]; },
      tb: [0.06, 0.32, 0.94, 0.9] },
    { id: 'direct-data', name: 'Direct access storage', cat: 'flow', w: 140, h: 60,
      tip: 'Storage read directly, such as a hard disk.',
      body: function (x, y, w, h) {
        var rx = Math.min(w * 0.12, h * 0.3), ry = h / 2;
        return [P('M', x + rx, y, 'H', x + w - rx, 'A', rx, ry, 0, 0, 1, x + w - rx, y + h, 'H', x + rx, 'A', rx, ry, 0, 0, 1, x + rx, y, 'Z')];
      },
      marks: function (x, y, w, h) { var rx = Math.min(w * 0.12, h * 0.3); return [{ d: P('M', x + w - rx, y, 'A', rx, h / 2, 0, 0, 0, x + w - rx, y + h) }]; },
      tb: [0.12, 0.08, 0.8, 0.92] },
    { id: 'stored-data', name: 'Stored data', cat: 'flow', w: 140, h: 60,
      tip: 'Data kept somewhere, in any form.',
      body: function (x, y, w, h) {
        var rx = Math.min(w * 0.12, h * 0.3), ry = h / 2;
        return [P('M', x + rx, y, 'H', x + w, 'A', rx, ry, 0, 0, 0, x + w, y + h, 'H', x + rx, 'A', rx, ry, 0, 0, 1, x + rx, y, 'Z')];
      }, tb: [0.12, 0.08, 0.86, 0.92] },
    { id: 'internal-storage', name: 'Internal storage', cat: 'flow', w: 140, h: 60,
      tip: 'Data held in memory inside a system.',
      body: function (x, y, w, h) { return [rect(x, y, w, h)]; },
      marks: function (x, y, w, h) { var kx = Math.min(w * 0.12, 14), ky = Math.min(h * 0.22, 14); return [{ d: line(x + kx, y, x + kx, y + h) + ' ' + line(x, y + ky, x + w, y + ky) }]; },
      tb: [0.14, 0.24, 0.96, 0.95] },
    { id: 'delay', name: 'Delay', cat: 'flow', w: 120, h: 60,
      tip: 'A wait: the process pauses here.',
      body: function (x, y, w, h) { var r = Math.min(w / 2, h / 2); return [P('M', x, y, 'H', x + w - r, 'A', r, h / 2, 0, 0, 1, x + w - r, y + h, 'H', x, 'Z')]; },
      tb: [0.05, 0.08, 0.82, 0.92] },
    { id: 'display', name: 'Display', cat: 'flow', w: 140, h: 60,
      tip: 'Information shown on a screen.',
      body: function (x, y, w, h) { var k = Math.min(w * 0.16, h * 0.5), r = Math.min(w * 0.14, h / 2); return [P('M', x, y + h / 2, 'L', x + k, y, 'H', x + w - r, 'A', r, h / 2, 0, 0, 1, x + w - r, y + h, 'H', x + k, 'Z')]; },
      tb: [0.14, 0.08, 0.86, 0.92] },
    { id: 'loop-limit', name: 'Loop limit', cat: 'flow', w: 140, h: 60,
      tip: 'The start or end of a repeated loop.',
      body: function (x, y, w, h) { var k = Math.min(w * 0.14, h * 0.4); return [absPoly([[x + k, y], [x + w - k, y], [x + w, y + k], [x + w, y + h], [x, y + h], [x, y + k]])]; } },
    { id: 'card', name: 'Card', cat: 'flow', w: 120, h: 70,
      tip: 'A punched card or a card-based record.',
      body: function (x, y, w, h) { var k = Math.min(w, h) * 0.24; return [absPoly([[x + k, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y + k]])]; } },
    { id: 'paper-tape', name: 'Paper tape', cat: 'flow', w: 140, h: 60,
      tip: 'Punched tape: a sequential record.',
      body: function (x, y, w, h) {
        var a = h * 0.12;
        return [P('M', x, y + a, 'Q', x + w * 0.25, y + 3 * a, x + w * 0.5, y + a, 'T', x + w, y + a, 'V', y + h - a, 'Q', x + w * 0.75, y + h - 3 * a, x + w * 0.5, y + h - a, 'T', x, y + h - a, 'Z')];
      }, tb: [0.05, 0.22, 0.95, 0.78] },
    { id: 'connector', name: 'On-page connector', cat: 'flow', w: 44, h: 44, lock: true,
      tip: 'Joins two parts of the flow on this page; give both the same letter.',
      body: function (x, y, w, h) { return [ellipse(x + w / 2, y + h / 2, w / 2, h / 2)]; }, tb: [0.15, 0.15, 0.85, 0.85] },
    { id: 'off-page', name: 'Off-page connector', cat: 'flow', w: 56, h: 56,
      tip: 'The flow continues on another page.',
      body: function (x, y, w, h) { return [poly(x, y, w, h, [[0, 0], [1, 0], [1, 0.62], [0.5, 1], [0, 0.62]])]; }, tb: [0.08, 0.06, 0.92, 0.62] },
    { id: 'merge', name: 'Merge', cat: 'flow', w: 80, h: 64,
      tip: 'Several flows or lists combined into one.',
      body: function (x, y, w, h) { return [poly(x, y, w, h, [[0, 0], [1, 0], [0.5, 1]])]; }, tb: [0.2, 0.04, 0.8, 0.5],
      ports: function (x, y, w, h) { var m = mid(x, y, w, h); m.l = [x + w / 4, y + h / 2]; m.r = [x + w * 3 / 4, y + h / 2]; return m; } },
    { id: 'extract', name: 'Extract', cat: 'flow', w: 80, h: 64,
      tip: 'Part of a set taken out, such as one item from a batch.',
      body: function (x, y, w, h) { return [poly(x, y, w, h, [[0.5, 0], [1, 1], [0, 1]])]; }, tb: [0.2, 0.5, 0.8, 0.96],
      ports: function (x, y, w, h) { var m = mid(x, y, w, h); m.l = [x + w / 4, y + h / 2]; m.r = [x + w * 3 / 4, y + h / 2]; return m; } },
    { id: 'sort', name: 'Sort', cat: 'flow', w: 80, h: 80,
      tip: 'Put into order.',
      body: function (x, y, w, h) { return [poly(x, y, w, h, [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]])]; },
      marks: function (x, y, w, h) { return [{ d: line(x, y + h / 2, x + w, y + h / 2) }]; }, tb: [0.22, 0.22, 0.78, 0.5] },
    { id: 'collate', name: 'Collate', cat: 'flow', w: 70, h: 80,
      tip: 'Put into order and combine.',
      body: function (x, y, w, h) { return [absPoly([[x, y], [x + w, y], [x + w / 2, y + h / 2]]), absPoly([[x + w / 2, y + h / 2], [x + w, y + h], [x, y + h]])]; },
      tb: [0.25, 0.02, 0.75, 0.4] },
    { id: 'summing', name: 'Summing junction', cat: 'flow', w: 48, h: 48, lock: true,
      tip: 'Flows that all have to arrive (logical AND).',
      body: function (x, y, w, h) { return [ellipse(x + w / 2, y + h / 2, w / 2, h / 2)]; },
      marks: function (x, y, w, h) { var cx = x + w / 2, cy = y + h / 2, a = 0.3536; return [{ d: line(cx - w * a, cy - h * a, cx + w * a, cy + h * a) + ' ' + line(cx + w * a, cy - h * a, cx - w * a, cy + h * a) }]; },
      tb: [0, 1.05, 1, 1.5] },
    { id: 'or', name: 'Or', cat: 'flow', w: 48, h: 48, lock: true,
      tip: 'Any one of the flows going in (logical OR).',
      body: function (x, y, w, h) { return [ellipse(x + w / 2, y + h / 2, w / 2, h / 2)]; },
      marks: function (x, y, w, h) { return [{ d: line(x + w / 2, y, x + w / 2, y + h) + ' ' + line(x, y + h / 2, x + w, y + h / 2) }]; },
      tb: [0, 1.05, 1, 1.5] },
    { id: 'annotation', name: 'Annotation', cat: 'flow', w: 140, h: 56, noFill: true,
      tip: 'A comment: an open bracket with a note beside it.',
      body: function (x, y, w, h) { return [rect(x, y, w, h)]; },
      marks: function (x, y, w, h) { var k = Math.min(w * 0.12, 14); return [{ d: P('M', x + k, y, 'H', x, 'V', y + h, 'H', x + k) }]; },
      tb: [0.08, 0.06, 1, 0.94], align: 'left' },

    /* ── Basic shapes ── */
    { id: 'rect', name: 'Rectangle', cat: 'basic', w: 140, h: 70,
      body: function (x, y, w, h) { return [rect(x, y, w, h)]; } },
    { id: 'round-rect', name: 'Rounded rectangle', cat: 'basic', w: 140, h: 70,
      body: function (x, y, w, h) { return [rrect(x, y, w, h, Math.min(16, Math.min(w, h) * 0.2))]; } },
    { id: 'square', name: 'Square', cat: 'basic', w: 80, h: 80, lock: true,
      body: function (x, y, w, h) { return [rect(x, y, w, h)]; } },
    { id: 'circle', name: 'Circle', cat: 'basic', w: 80, h: 80, lock: true,
      body: function (x, y, w, h) { return [ellipse(x + w / 2, y + h / 2, w / 2, h / 2)]; }, tb: [0.15, 0.15, 0.85, 0.85] },
    { id: 'ellipse', name: 'Ellipse', cat: 'basic', w: 140, h: 76,
      body: function (x, y, w, h) { return [ellipse(x + w / 2, y + h / 2, w / 2, h / 2)]; }, tb: [0.15, 0.15, 0.85, 0.85] },
    { id: 'diamond', name: 'Diamond', cat: 'basic', w: 110, h: 110,
      body: function (x, y, w, h) { return [poly(x, y, w, h, [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]])]; }, tb: [0.22, 0.22, 0.78, 0.78] },
    { id: 'triangle', name: 'Triangle', cat: 'basic', w: 100, h: 86,
      body: function (x, y, w, h) { return [poly(x, y, w, h, [[0.5, 0], [1, 1], [0, 1]])]; }, tb: [0.22, 0.45, 0.78, 0.95],
      ports: function (x, y, w, h) { var m = mid(x, y, w, h); m.l = [x + w / 4, y + h / 2]; m.r = [x + w * 3 / 4, y + h / 2]; return m; } },
    { id: 'right-triangle', name: 'Right triangle', cat: 'basic', w: 100, h: 86,
      body: function (x, y, w, h) { return [poly(x, y, w, h, [[0, 0], [1, 1], [0, 1]])]; }, tb: [0.04, 0.45, 0.6, 0.95],
      ports: function (x, y, w, h) { var m = mid(x, y, w, h); m.t = [x, y]; m.r = [x + w / 2, y + h / 2]; return m; } },
    { id: 'pentagon', name: 'Pentagon', cat: 'basic', w: 100, h: 96,
      body: function (x, y, w, h) { return [poly(x, y, w, h, [[0.5, 0], [1, 0.38], [0.81, 1], [0.19, 1], [0, 0.38]])]; }, tb: [0.18, 0.3, 0.82, 0.92] },
    { id: 'hexagon', name: 'Hexagon', cat: 'basic', w: 110, h: 96,
      body: function (x, y, w, h) { return [poly(x, y, w, h, [[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]])]; }, tb: [0.2, 0.1, 0.8, 0.9] },
    { id: 'octagon', name: 'Octagon', cat: 'basic', w: 100, h: 100,
      body: function (x, y, w, h) { var k = 0.29; return [poly(x, y, w, h, [[k, 0], [1 - k, 0], [1, k], [1, 1 - k], [1 - k, 1], [k, 1], [0, 1 - k], [0, k]])]; }, tb: [0.12, 0.12, 0.88, 0.88] },
    { id: 'parallelogram', name: 'Parallelogram', cat: 'basic', w: 140, h: 64,
      body: function (x, y, w, h) { var k = Math.min(w * 0.22, h * 0.6); return [absPoly([[x + k, y], [x + w, y], [x + w - k, y + h], [x, y + h]])]; }, tb: [0.16, 0.08, 0.84, 0.92] },
    { id: 'trapezoid', name: 'Trapezoid', cat: 'basic', w: 140, h: 64,
      body: function (x, y, w, h) { var k = Math.min(w * 0.2, h * 0.6); return [absPoly([[x + k, y], [x + w - k, y], [x + w, y + h], [x, y + h]])]; }, tb: [0.14, 0.08, 0.86, 0.92] },
    { id: 'chevron', name: 'Chevron', cat: 'basic', w: 140, h: 60,
      body: function (x, y, w, h) { var k = Math.min(w * 0.22, h * 0.5); return [absPoly([[x, y], [x + w - k, y], [x + w, y + h / 2], [x + w - k, y + h], [x, y + h], [x + k, y + h / 2]])]; }, tb: [0.2, 0.08, 0.8, 0.92] },
    { id: 'star', name: 'Star', cat: 'basic', w: 96, h: 92, lock: true,
      body: function (x, y, w, h) { return [star(x, y, w, h, 5, 0.42)]; }, tb: [0.3, 0.36, 0.7, 0.72] },
    { id: 'cross', name: 'Cross', cat: 'basic', w: 80, h: 80, lock: true,
      body: function (x, y, w, h) { var a = 1 / 3, b = 2 / 3; return [poly(x, y, w, h, [[a, 0], [b, 0], [b, a], [1, a], [1, b], [b, b], [b, 1], [a, 1], [a, b], [0, b], [0, a], [a, a]])]; }, tb: [0.3, 0.3, 0.7, 0.7] },
    { id: 'cloud', name: 'Cloud', cat: 'basic', w: 150, h: 96,
      body: function (x, y, w, h) {
        var X = function (v) { return r2(x + v * w); }, Y = function (v) { return r2(y + v * h); };
        return ['M' + X(0.25) + ' ' + Y(0.9) + ' C' + X(0.04) + ' ' + Y(0.9) + ' ' + X(0) + ' ' + Y(0.62) + ' ' + X(0.14) + ' ' + Y(0.54) +
          ' C' + X(0.04) + ' ' + Y(0.3) + ' ' + X(0.28) + ' ' + Y(0.12) + ' ' + X(0.42) + ' ' + Y(0.24) +
          ' C' + X(0.5) + ' ' + Y(0.02) + ' ' + X(0.82) + ' ' + Y(0.04) + ' ' + X(0.82) + ' ' + Y(0.3) +
          ' C' + X(1) + ' ' + Y(0.3) + ' ' + X(1.02) + ' ' + Y(0.62) + ' ' + X(0.86) + ' ' + Y(0.7) +
          ' C' + X(0.9) + ' ' + Y(0.9) + ' ' + X(0.72) + ' ' + Y(0.98) + ' ' + X(0.6) + ' ' + Y(0.88) +
          ' C' + X(0.5) + ' ' + Y(0.98) + ' ' + X(0.32) + ' ' + Y(0.98) + ' ' + X(0.25) + ' ' + Y(0.9) + ' Z'];
      }, tb: [0.18, 0.28, 0.84, 0.82] },
    { id: 'arrow-right', name: 'Arrow right', cat: 'basic', w: 130, h: 64,
      body: function (x, y, w, h) { return [blockArrow(x, y, w, h, 'r')]; }, tb: [0.04, 0.27, 0.7, 0.73] },
    { id: 'arrow-left', name: 'Arrow left', cat: 'basic', w: 130, h: 64,
      body: function (x, y, w, h) { return [blockArrow(x, y, w, h, 'l')]; }, tb: [0.3, 0.27, 0.96, 0.73] },
    { id: 'arrow-up', name: 'Arrow up', cat: 'basic', w: 64, h: 110,
      body: function (x, y, w, h) { return [blockArrow(x, y, w, h, 'u')]; }, tb: [0.27, 0.4, 0.73, 0.96] },
    { id: 'arrow-down', name: 'Arrow down', cat: 'basic', w: 64, h: 110,
      body: function (x, y, w, h) { return [blockArrow(x, y, w, h, 'd')]; }, tb: [0.27, 0.04, 0.73, 0.6] },
    { id: 'arrow-both', name: 'Double arrow', cat: 'basic', w: 150, h: 64,
      body: function (x, y, w, h) { return [blockArrow(x, y, w, h, 'r', true)]; }, tb: [0.25, 0.27, 0.75, 0.73] },
    { id: 'callout', name: 'Callout', cat: 'basic', w: 150, h: 84,
      body: function (x, y, w, h) {
        var bh = h * 0.76, r = Math.min(10, bh * 0.2);
        return [P('M', x + r, y, 'H', x + w - r, 'A', r, r, 0, 0, 1, x + w, y + r, 'V', y + bh - r, 'A', r, r, 0, 0, 1, x + w - r, y + bh,
          'H', x + w * 0.38, 'L', x + w * 0.2, y + h, 'L', x + w * 0.24, y + bh, 'H', x + r, 'A', r, r, 0, 0, 1, x, y + bh - r, 'V', y + r, 'A', r, r, 0, 0, 1, x + r, y, 'Z')];
      }, tb: [0.05, 0.05, 0.95, 0.72],
      ports: function (x, y, w, h) { var m = mid(x, y, w, h); m.l = [x, y + h * 0.38]; m.r = [x + w, y + h * 0.38]; m.b = [x + w * 0.2, y + h]; return m; } },
    { id: 'note', name: 'Sticky note', cat: 'basic', w: 130, h: 100, fill: '#FFF1A8', stroke: '#C9A227',
      body: function (x, y, w, h) { var k = Math.min(w, h) * 0.18; return [absPoly([[x, y], [x + w, y], [x + w, y + h - k], [x + w - k, y + h], [x, y + h]])]; },
      marks: function (x, y, w, h) { var k = Math.min(w, h) * 0.18; return [{ d: P('M', x + w, y + h - k, 'H', x + w - k, 'V', y + h) }]; },
      tb: [0.07, 0.07, 0.93, 0.8], align: 'left' },

    /* ── BPMN (Business Process Model and Notation) ── */
    { id: 'task', name: 'Task', cat: 'bpmn', w: 130, h: 70,
      tip: 'One piece of work done by one role.',
      body: function (x, y, w, h) { return [rrect(x, y, w, h, 10)]; } },
    { id: 'subprocess', name: 'Subprocess', cat: 'bpmn', w: 140, h: 76,
      tip: 'Collapsed subprocess: a task that has a process of its own.',
      body: function (x, y, w, h) { return [rrect(x, y, w, h, 10)]; },
      marks: function (x, y, w, h) {
        var s = 12, sx = x + w / 2 - s / 2, sy = y + h - s - 4;
        return [{ d: rect(sx, sy, s, s) + ' ' + line(sx + s / 2, sy + 3, sx + s / 2, sy + s - 3) + ' ' + line(sx + 3, sy + s / 2, sx + s - 3, sy + s / 2) }];
      }, tb: [0.05, 0.06, 0.95, 0.74] },
    { id: 'start-event', name: 'Start event', cat: 'bpmn', w: 40, h: 40, lock: true, fill: '#E3F5EC', stroke: '#1F7F63',
      tip: 'Where the process starts: a thin circle.',
      body: function (x, y, w, h) { return [ellipse(x + w / 2, y + h / 2, w / 2, h / 2)]; }, tb: [-0.8, 1.06, 1.8, 1.6] },
    { id: 'intermediate-event', name: 'Intermediate event', cat: 'bpmn', w: 40, h: 40, lock: true, fill: '#FFF6E0', stroke: '#B45309',
      tip: 'Something that happens along the way: a double circle.',
      body: function (x, y, w, h) { return [ellipse(x + w / 2, y + h / 2, w / 2, h / 2)]; },
      marks: function (x, y, w, h) { return [{ d: ellipse(x + w / 2, y + h / 2, w / 2 - 3.5, h / 2 - 3.5) }]; }, tb: [-0.8, 1.06, 1.8, 1.6] },
    { id: 'end-event', name: 'End event', cat: 'bpmn', w: 40, h: 40, lock: true, fill: '#FDECEC', stroke: '#B3261E', sw: 4,
      tip: 'Where the process ends: a thick circle.',
      body: function (x, y, w, h) { return [ellipse(x + w / 2, y + h / 2, w / 2, h / 2)]; }, tb: [-0.8, 1.06, 1.8, 1.6] },
    { id: 'message-event', name: 'Message event', cat: 'bpmn', w: 40, h: 40, lock: true, fill: '#FFF6E0', stroke: '#B45309',
      tip: 'A message sent or received.',
      body: function (x, y, w, h) { return [ellipse(x + w / 2, y + h / 2, w / 2, h / 2)]; },
      marks: function (x, y, w, h) {
        var cx = x + w / 2, cy = y + h / 2, ew = w * 0.5, eh = h * 0.34;
        return [{ d: ellipse(cx, cy, w / 2 - 3.5, h / 2 - 3.5) }, { d: rect(cx - ew / 2, cy - eh / 2, ew, eh) + ' ' + P('M', cx - ew / 2, cy - eh / 2, 'L', cx, cy + eh * 0.1, 'L', cx + ew / 2, cy - eh / 2) }];
      }, tb: [-0.8, 1.06, 1.8, 1.6] },
    { id: 'timer-event', name: 'Timer event', cat: 'bpmn', w: 40, h: 40, lock: true, fill: '#FFF6E0', stroke: '#B45309',
      tip: 'A wait for a time or a date.',
      body: function (x, y, w, h) { return [ellipse(x + w / 2, y + h / 2, w / 2, h / 2)]; },
      marks: function (x, y, w, h) {
        var cx = x + w / 2, cy = y + h / 2;
        return [{ d: ellipse(cx, cy, w / 2 - 3.5, h / 2 - 3.5) }, { d: ellipse(cx, cy, w * 0.28, h * 0.28) + ' ' + line(cx, cy, cx, cy - h * 0.2) + ' ' + line(cx, cy, cx + w * 0.14, cy) }];
      }, tb: [-0.8, 1.06, 1.8, 1.6] },
    { id: 'gateway-x', name: 'Exclusive gateway', cat: 'bpmn', w: 54, h: 54, lock: true, fill: '#FFF6E0', stroke: '#B45309',
      tip: 'Exclusive (XOR): exactly one way out is taken.',
      body: function (x, y, w, h) { return [poly(x, y, w, h, [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]])]; },
      marks: function (x, y, w, h) { var cx = x + w / 2, cy = y + h / 2, a = w * 0.15, b = h * 0.15; return [{ d: line(cx - a, cy - b, cx + a, cy + b) + ' ' + line(cx + a, cy - b, cx - a, cy + b), heavy: true }]; },
      tb: [-0.9, -0.7, 1.9, -0.04] },
    { id: 'gateway-plus', name: 'Parallel gateway', cat: 'bpmn', w: 54, h: 54, lock: true, fill: '#FFF6E0', stroke: '#B45309',
      tip: 'Parallel (AND): every way out is taken at once, or all ways in are awaited.',
      body: function (x, y, w, h) { return [poly(x, y, w, h, [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]])]; },
      marks: function (x, y, w, h) { var cx = x + w / 2, cy = y + h / 2, a = w * 0.2, b = h * 0.2; return [{ d: line(cx, cy - b, cx, cy + b) + ' ' + line(cx - a, cy, cx + a, cy), heavy: true }]; },
      tb: [-0.9, -0.7, 1.9, -0.04] },
    { id: 'gateway-o', name: 'Inclusive gateway', cat: 'bpmn', w: 54, h: 54, lock: true, fill: '#FFF6E0', stroke: '#B45309',
      tip: 'Inclusive (OR): one or more ways out are taken.',
      body: function (x, y, w, h) { return [poly(x, y, w, h, [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]])]; },
      marks: function (x, y, w, h) { return [{ d: ellipse(x + w / 2, y + h / 2, w * 0.19, h * 0.19), heavy: true }]; },
      tb: [-0.9, -0.7, 1.9, -0.04] },
    { id: 'data-object', name: 'Data object', cat: 'bpmn', w: 52, h: 66,
      tip: 'Information a task needs or makes, such as an invoice.',
      body: function (x, y, w, h) { var k = Math.min(w, h) * 0.3; return [absPoly([[x, y], [x + w - k, y], [x + w, y + k], [x + w, y + h], [x, y + h]])]; },
      marks: function (x, y, w, h) { var k = Math.min(w, h) * 0.3; return [{ d: P('M', x + w - k, y, 'V', y + k, 'H', x + w) }]; },
      tb: [-0.8, 1.05, 1.8, 1.5] },
    { id: 'data-store', name: 'Data store', cat: 'bpmn', w: 64, h: 60,
      tip: 'Where data is kept between tasks, such as a database.',
      body: function (x, y, w, h) {
        var ry = Math.min(h * 0.16, w * 0.25), rx = w / 2;
        return [P('M', x, y + ry, 'A', rx, ry, 0, 0, 1, x + w, y + ry, 'V', y + h - ry, 'A', rx, ry, 0, 0, 1, x, y + h - ry, 'Z')];
      },
      marks: function (x, y, w, h) { var ry = Math.min(h * 0.16, w * 0.25); return [{ d: P('M', x, y + ry, 'A', w / 2, ry, 0, 0, 0, x + w, y + ry) + ' ' + P('M', x, y + ry * 1.8, 'A', w / 2, ry, 0, 0, 0, x + w, y + ry * 1.8) }]; },
      tb: [-0.6, 1.05, 1.6, 1.5] },
    { id: 'message', name: 'Message', cat: 'bpmn', w: 56, h: 38,
      tip: 'A message passed between roles.',
      body: function (x, y, w, h) { return [rect(x, y, w, h)]; },
      marks: function (x, y, w, h) { return [{ d: P('M', x, y, 'L', x + w / 2, y + h * 0.55, 'L', x + w, y) }]; }, tb: [-0.6, 1.08, 1.6, 1.7] },
    { id: 'group', name: 'Group', cat: 'bpmn', w: 260, h: 150, noFill: true, dash: 'dashdot',
      tip: 'A dashed frame around related steps; it changes nothing in the flow.',
      body: function (x, y, w, h) { return [rrect(x, y, w, h, 12)]; }, tb: [0.03, 0.03, 0.97, 0.3], align: 'left', valign: 'top' },

    /* ── Text and people ── */
    { id: 'text', name: 'Text', cat: 'text', w: 140, h: 40, noFill: true, noStroke: true,
      tip: 'Free text with no shape around it.',
      body: function (x, y, w, h) { return [rect(x, y, w, h)]; }, tb: [0, 0, 1, 1] },
    { id: 'heading', name: 'Heading', cat: 'text', w: 220, h: 44, noFill: true, noStroke: true, fs: 20, bold: true,
      tip: 'Large bold text for a heading.',
      body: function (x, y, w, h) { return [rect(x, y, w, h)]; }, tb: [0, 0, 1, 1] },
    { id: 'actor', name: 'Person', cat: 'text', w: 40, h: 64,
      tip: 'A person or role, with the name under it.',
      body: function (x, y, w, h) {
        var hr = Math.min(w * 0.22, h * 0.13), cx = x + w / 2;
        return [ellipse(cx, y + hr + 1, hr, hr)];
      },
      marks: function (x, y, w, h) {
        var hr = Math.min(w * 0.22, h * 0.13), cx = x + w / 2, neck = y + 2 * hr + 1, hip = y + h * 0.62;
        return [{ d: line(cx, neck, cx, hip) + ' ' + line(x + w * 0.08, y + h * 0.4, x + w * 0.92, y + h * 0.4) + ' ' + line(cx, hip, x + w * 0.12, y + h) + ' ' + line(cx, hip, x + w * 0.88, y + h) }];
      }, tb: [-1.2, 1.05, 2.2, 1.45] }
  ];

  var BY = {};
  LIB.forEach(function (s) { BY[s.id] = s; });
  var CATS = [
    { id: 'flow', name: 'Flowchart' },
    { id: 'basic', name: 'Basic shapes' },
    { id: 'bpmn', name: 'BPMN' },
    { id: 'text', name: 'Text and people' }
  ];
  // A shape an older file names that this list no longer has draws as a process box.
  function get(id) { return BY[id] || BY.process; }
  function ports(s) {
    var def = get(s.type), x = s.x, y = s.y, w = s.w, h = s.h;
    return def.ports ? def.ports(x, y, w, h) : mid(x, y, w, h);
  }

  global.SLShapes = { LIB: LIB, CATS: CATS, get: get, ports: ports, rect: rect, rrect: rrect, ellipse: ellipse, P: P, r2: r2 };
})(typeof window !== 'undefined' ? window : globalThis);
