/* ──────────────────────────────────────────────────────────────────────────
   The report's pages: a report written down as data (compose.js) set in A4

   Runs as a worker, so the page it was asked from never stops: button.js
   posts the report, this posts back { progress: 0…1 } and at the end
   { pdf, pages }, or { error, net }. Where a browser will not start a worker,
   button.js loads this same file into the page and calls renderHere.

   The PDF is real text in an embedded typeface (fonts/, _ref/report-font.py),
   set by pdfmake, which loads here and nowhere else.
   ────────────────────────────────────────────────────────────────────────── */
(function(self){
  'use strict';
  var LIB = 'https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.2.12/pdfmake.min.js';
  var INK = '#1F2A3D', MUTED = '#5B6780', ACCENT = '#0052CC', RULE = '#D5DBE6', SOFT = '#F4F7FB';
  var W = 595.28, L = 58, RGT = 58, BODY = W - L - RGT;
  var MARK = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="30 30 620 620"><circle cx="340" cy="340" r="300" fill="#0052cc"/><path d="M 242,570 A 250,250 0 0 1 234,113" fill="none" stroke="#ffffff" stroke-width="46"/><path d="M 234,113 A 250,250 0 0 1 446,113" fill="none" stroke="#ffffff" stroke-width="46"/><path d="M 446,113 A 250,250 0 0 1 438,570" fill="none" stroke="#ffffff" stroke-width="46"/><line x1="113" y1="354" x2="567" y2="354" stroke="#ffffff" stroke-width="42" stroke-linecap="round"/></svg>';

  function rule(w, y, colour, lw){ return { canvas: [{ type: 'line', x1: 0, y1: 0, x2: w, y2: 0, lineWidth: lw || 0.7, lineColor: colour || RULE }], margin: [0, y || 0, 0, 0] }; }
  function eqNode(e, size, more){ var n = { svg: e.svg, width: +(e.w * size).toFixed(2) }; for(var k in more) n[k] = more[k]; return n; }

  /* A number column is as wide as what it holds and the name column takes the
     rest, so a long name has room. Three number columns or fewer stand close
     to their names instead of at the far edge of the page. */
  var GUT = 5;
  function wide(t, size){ var w = 0; String(t).split('\n').forEach(function(l){ var s = 0; for(var i = 0; i < l.length; i++) s += /[.,:;|'’!il ()\u00a0]/.test(l[i]) ? 0.29 : /[A-Z%MWmw]/.test(l[i]) ? 0.72 : 0.57; w = Math.max(w, s * size); }); return w; }
  function widths(b, size){
    var cols = b.cols, n = cols.length, fixed = cols.every(function(c){ return c.w; });
    if(fixed) return cols.map(function(c){ return c.w; });
    var need = cols.map(function(c, j){ return Math.ceil(Math.max.apply(null, [wide(c.head, size)].concat(b.rows.map(function(r){ return wide(r[j], size); }))) + 1); });
    var nums = cols.filter(function(c){ return !c.w; }).length, few = nums <= 3 && cols.length === nums + 1;
    if(few) return cols.map(function(c, j){ return j ? Math.max(need[j], 66) : Math.max(170, Math.min(need[0], BODY - 3 * 90)); });
    // Every number column would like 56 pt; where the names need the room, each gives up the same share of what it does not need.
    var min = 0, want = 0, room = BODY - Math.min(need[0], 170) - 2 * GUT * (n - 1);
    cols.forEach(function(c, j){ if(j){ var w = typeof c.w === 'number' ? c.w : 0; min += w || need[j]; want += w || Math.max(need[j], 56); } });
    var f = want > min ? Math.max(0, Math.min(1, (room - min) / (want - min))) : 1;
    return cols.map(function(c, j){ return c.w || need[j] + Math.max(0, 56 - need[j]) * f; });
  }

  /* ── Blocks ── */
  var DRAW = {
    p: function(b){ return { text: b.text, style: 'p' }; },
    h: function(b){ return { text: [{ text: b.n, color: ACCENT }, '   ' + b.text], style: 'h2', headlineLevel: 2, id: 's' + b.n }; },
    ul: function(b){
      return { stack: b.items.map(function(t){
        return { columns: [{ width: 13, canvas: [{ type: 'ellipse', x: 3, y: 6.4, r1: 1.7, r2: 1.7, color: ACCENT }] }, { width: '*', text: t }], style: 'li' };
      }), margin: [0, 1, 0, 8] };
    },
    metrics: function(b){
      return { table: { widths: b.items.map(function(){ return '*'; }), body: [b.items.map(function(m){
        return { stack: [{ text: m.label, fontSize: 8.2, color: MUTED }, { text: m.value, fontSize: 16.5, bold: true, lineHeight: 1.15, margin: [0, 3, 0, 3] }, { text: m.sub || ' ', fontSize: 7.8, color: MUTED, lineHeight: 1.05 }], margin: [11, 10, 9, 10] };
      })] }, layout: { hLineWidth: function(){ return 0; }, vLineWidth: function(i, n){ return i > 0 && i < n.table.widths.length ? 0.7 : 0; }, vLineColor: function(){ return RULE; }, fillColor: function(){ return SOFT; },
        paddingLeft: zero, paddingRight: zero, paddingTop: zero, paddingBottom: zero }, margin: [0, 4, 0, 16] };
    },
    fig: function(b){ return { stack: [{ image: b.pic.src, width: BODY }, caption('Figure ' + b.n, b.text, [0, 5, 0, 13])] }; },
    table: function(b){
      var cols = b.cols, n = cols.length, size = n > 10 ? 7.5 : 8.2, W = widths(b, size);
      var cell = function(t, c, o){ var x = { text: String(t), alignment: c.left ? 'left' : 'right', fontSize: size, lineHeight: 1.05 }; for(var k in o) x[k] = o[k]; return x; };
      var foot = b.rows.length - b.total;
      var body = [cols.map(function(c){ return cell(c.head, c, { bold: true, color: MUTED, fontSize: size - 0.4 }); })].concat(b.rows.map(function(r, i){
        return r.map(function(t, j){ return cell(t, cols[j], i >= foot ? { bold: true } : null); });
      }));
      var node = { table: { headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: true, widths: W, body: body }, layout: {
        hLineWidth: function(i, t){ return i === 0 ? 0 : i === 1 || i === foot + 1 && b.total ? 0.9 : i === t.table.body.length ? 0.9 : 0.4; },
        hLineColor: function(i, t){ return i === 1 || i === t.table.body.length || i === foot + 1 && b.total ? '#8C99B0' : RULE; },
        vLineWidth: zero, paddingLeft: function(i){ return i ? GUT : 0; }, paddingRight: function(i, t){ return i === t.table.widths.length - 1 ? 0 : GUT; }, paddingTop: function(){ return 4; }, paddingBottom: function(){ return 3.2; } } };
      var out = b.text ? [caption('Table ' + b.n, b.text, [0, 6, 0, 5]), node] : [node];
      out.push(b.note ? { text: b.note, fontSize: 7.8, color: MUTED, lineHeight: 1.1, margin: [0, 5, 0, 14] } : { text: '', margin: [0, 0, 0, 13] });
      return { stack: out, unbreakable: b.rows.length <= 22 };
    },
    pairs: function(b){
      return { unbreakable: true, table: { widths: [190, '*'], body: b.rows.map(function(r){ return [{ text: r[0], color: MUTED, fontSize: 8.6, lineHeight: 1.05 }, { text: r[1], fontSize: 8.6, lineHeight: 1.05 }]; }) }, layout: {
        hLineWidth: function(i, t){ return i === 0 || i === t.table.body.length ? 0.9 : 0.4; }, hLineColor: function(i, t){ return i === 0 || i === t.table.body.length ? '#8C99B0' : RULE; },
        vLineWidth: zero, paddingLeft: zero, paddingRight: zero, paddingTop: function(){ return 4; }, paddingBottom: function(){ return 3.2; } }, margin: [0, 2, 0, 14] };
    },
    eq: function(b){
      var size = 10.4, w = Math.min(b.eq.w * size, BODY - 70), k = w / b.eq.w;
      return { columns: [{ width: 28, text: '' }, { width: '*', stack: [eqNode(b.eq, k, { alignment: 'center' })] }, { width: 28, text: '(' + b.n + ')', alignment: 'right', color: MUTED, fontSize: 8.6, margin: [0, Math.max(0, b.eq.up * k - 8.5), 0, 0] }], margin: [0, 3, 0, 9], unbreakable: true };
    },
    // Symbols and what they stand for, two to a row.
    where: function(b){
      var size = 8.8, rows = [], one = b.rows.length < 3, half = one ? b.rows.length : Math.ceil(b.rows.length / 2), sym = 38;
      b.rows.forEach(function(r){ sym = Math.max(sym, Math.ceil(r[0].w * size) + 4); });
      var pair = function(r){ return r ? [eqNode(r[0], size, { margin: [0, Math.max(0, 8.1 - r[0].up * size), 0, 0] }), { text: r[1], fontSize: 8.6, lineHeight: 1.05, color: INK }] : [{ text: '' }, { text: '' }]; };
      for(var i = 0; i < half; i++) rows.push(one ? pair(b.rows[i]) : pair(b.rows[i]).concat([{ text: '' }], pair(b.rows[i + half])));
      return { unbreakable: true, table: { widths: one ? [sym, '*'] : [sym, '*', 6, sym, '*'], body: rows, dontBreakRows: true }, layout: { hLineWidth: zero, vLineWidth: zero, paddingLeft: zero, paddingRight: function(i){ return i % 3 === 2 ? 0 : 4; }, paddingTop: function(){ return 1.6; }, paddingBottom: function(){ return 1.6; } }, margin: [0, 0, 0, 13] };
    }
  };
  function zero(){ return 0; }
  function caption(n, t, m){ return { text: [{ text: n + '.  ', bold: true, color: ACCENT }, { text: t }], fontSize: 8.6, lineHeight: 1.1, color: MUTED, margin: m }; }

  /* A heading stays with what follows it, and a figure with the line that
     introduces it: they are set as one piece that a page never splits. */
  function short(b){ return b.t === 'table' && b.rows.length <= 22; }
  function setBlocks(blocks){
    var out = [], is = function(i, t){ return blocks[i] && blocks[i].t === t; };
    for(var i = 0; i < blocks.length; i++){
      var held = [], b = blocks[i];
      if(b.t === 'h'){ held.push(DRAW.h(b)); b = blocks[++i]; }
      if(b && b.t === 'p' && blocks[i + 1] && (/^(fig|eq|metrics|pairs)$/.test(blocks[i + 1].t) || short(blocks[i + 1]))){ held.push(DRAW.p(b)); b = blocks[++i]; }
      if(b) held.push(DRAW[b.t](b));
      if(b && b.t === 'eq' && is(i + 1, 'where')) held.push(DRAW.where(blocks[++i]));
      // What a figure shows is said right under it. A table that follows may move on its own.
      if(b && b.t === 'fig' && is(i + 1, 'p') && !is(i + 2, 'fig')) held.push(DRAW.p(blocks[++i]));
      out.push(held.length === 1 ? held[0] : { stack: held, unbreakable: !(b && b.t === 'table' && b.rows.length > 22) });
    }
    return out;
  }

  function lay(m){
    var C = m.cover, content = [];
    var row = function(k, v, link){ return [{ text: k, color: MUTED, fontSize: 9 }, { text: v, fontSize: 9, link: link || undefined, color: link ? ACCENT : INK }]; };
    var toc = [];
    // The contents stay on the cover: where every heading would not fit, the sections alone.
    var heads = m.sections.reduce(function(n, s){ return n + 1 + s.blocks.filter(function(b){ return b.t === 'h'; }).length; }, 0);
    var tight = heads > 19;
    m.sections.forEach(function(s, i){
      var line = function(n, t, id, sub){
        var z = sub ? 8.9 : 10.2;
        return [{ text: n, color: sub ? MUTED : ACCENT, bold: !sub, fontSize: z, lineHeight: 1.2, linkToDestination: id }, { text: t, bold: !sub, color: sub ? MUTED : INK, fontSize: z, lineHeight: 1.2, linkToDestination: id },
                { pageReference: id, alignment: 'right', bold: !sub, color: sub ? MUTED : INK, fontSize: z, lineHeight: 1.2 }];
      };
      toc.push(line(String(i + 1), s.title, 'sec' + (i + 1)));
      s.blocks.forEach(function(b){ if(b.t === 'h' && heads <= 28) toc.push(line(b.n, b.text, 's' + b.n, true)); });
    });
    content.push({ columns: [{ width: 30, svg: MARK }, { width: '*', text: 'Adjie Brotools', bold: true, fontSize: 12, margin: [11, 7.5, 0, 0] }] },
      { text: C.title, fontSize: 30, bold: true, lineHeight: 1.12, margin: [0, 46, 40, 10] },
      { text: C.subtitle, fontSize: 13, color: MUTED, lineHeight: 1.35, margin: [0, 0, 60, 24] },
      rule(BODY, 0, ACCENT, 2),
      { table: { widths: [92, '*'], body: [row('Prepared with', m.name)].concat(C.of ? [row(C.of[0], C.of[1])] : [], [row('Generated on', m.when.long), row('Address', m.url, 'https://' + m.url)]) }, layout: { hLineWidth: zero, vLineWidth: zero, paddingLeft: zero, paddingRight: zero, paddingTop: function(){ return 2.6; }, paddingBottom: function(){ return 2.6; } }, margin: [0, 14, 0, 30] },
      { text: 'Contents', fontSize: 13, bold: true, margin: [0, 0, 0, 8] },
      { table: { widths: [30, '*', 40], body: toc, dontBreakRows: true }, layout: { hLineWidth: zero, vLineWidth: zero, paddingLeft: zero, paddingRight: zero, paddingTop: function(i, t){ return i && t.table.body[i][0].bold ? (tight ? 3.4 : 5) : tight ? 0.3 : 1.1; }, paddingBottom: function(){ return tight ? 0.3 : 1.1; } } });
    m.sections.forEach(function(s, i){
      content.push({ stack: [{ text: [{ text: String(i + 1), color: ACCENT }, '   ' + s.title], fontSize: 21, bold: true, lineHeight: 1.15, id: 'sec' + (i + 1) }, rule(BODY, 7)], margin: [0, 0, 0, 15], pageBreak: 'before' });
      Array.prototype.push.apply(content, setBlocks(s.blocks));
    });
    return {
      pageSize: 'A4', pageMargins: [L, 74, RGT, 62], content: content,
      info: { title: C.title + ': ' + C.subtitle, author: 'Adjie Brotools', subject: m.name, creator: m.url, producer: m.url },
      defaultStyle: { font: 'Report', fontSize: 9.7, lineHeight: 1.18, color: INK },
      styles: { p: { margin: [0, 0, 0, 8.5] }, h2: { fontSize: 13, bold: true, lineHeight: 1.1, margin: [0, 10, 0, 7] }, li: { margin: [0, 0, 0, 4.8] } },
      header: function(page){
        if(page === 1) return null;
        return { stack: [{ columns: [{ text: C.title, bold: true, color: INK }, { text: m.when.long, alignment: 'right' }], fontSize: 7.8, color: MUTED }, rule(BODY, 5)], margin: [L, 34, RGT, 0] };
      },
      footer: function(page, pages){ return { columns: [{ text: m.url, link: 'https://' + m.url }, { width: 60, text: page + ' / ' + pages, alignment: 'right' }], fontSize: 7.8, color: MUTED, margin: [L, 22, RGT, 0] }; }
    };
  }

  /* ── Fonts, once a worker ── */
  function base64(buf){ var a = new Uint8Array(buf), s = ''; for(var i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); }
  function net(e){ e = e instanceof Error ? e : new Error(String(e)); e.net = true; return e; }
  function fonts(base){
    return Promise.all(['400', '600'].map(function(w){
      return fetch(base + 'fonts/report-' + w + '.ttf').then(function(r){ if(!r.ok) throw new Error('fonts ' + r.status); return r.arrayBuffer(); }).then(base64);
    })).catch(function(e){ throw net(e); });
  }
  function build(pdfMake, faces, m, onProgress){
    pdfMake.vfs = { 'r400.ttf': faces[0], 'r600.ttf': faces[1] };
    pdfMake.fonts = { Report: { normal: 'r400.ttf', bold: 'r600.ttf', italics: 'r400.ttf', bolditalics: 'r600.ttf' } };
    var dd = lay(m), pages = 0, foot = dd.footer, last = 0;
    dd.footer = function(p, n){ pages = n; return foot(p, n); };
    return new Promise(function(resolve, reject){
      try {
        pdfMake.createPdf(dd).getBuffer(function(buf){ resolve({ pdf: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), pages: pages }); },
          { progressCallback: function(p){ if(p - last > 0.04 || p === 1){ last = p; onProgress(p); } } });
      } catch(e){ reject(e); }
    });
  }

  if(typeof document === 'undefined'){
    // pdfmake is written for a page and looks for these two; it draws with neither.
    self.window = self;
    self.document = { createElement: function(){ return { style: {} }; }, createElementNS: function(){ return {}; }, documentElement: { style: {} } };
    var faces = fonts(self.location.href.replace(/pdf\.js.*$/, '')), lib = null;
    faces.catch(function(){});
    try { self.importScripts(LIB); lib = self.pdfMake; } catch(e){ /* told when a report is asked for */ }
    self.onmessage = function(ev){
      Promise.resolve().then(function(){ if(!lib) throw net('pdfmake did not load'); return faces; }).then(function(f){
        return build(lib, f, ev.data, function(p){ self.postMessage({ progress: p }); });
      }).then(function(out){ self.postMessage(out, [out.pdf]); }, function(e){ self.postMessage({ error: String(e && e.stack || e), net: !!(e && e.net) }); });
    };
  } else {
    self.ToolReport.renderHere = function(base, m, onProgress){
      return new Promise(function(resolve, reject){
        if(self.pdfMake) return resolve();
        var s = document.createElement('script');
        s.src = LIB; s.onload = resolve; s.onerror = function(){ s.remove(); reject(net('pdfmake did not load')); };
        document.head.appendChild(s);
      }).then(function(){ return fonts(base); }).then(function(f){ return build(self.pdfMake, f, m, onProgress); });
    };
  }
})(self);
