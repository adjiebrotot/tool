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
  function gut(n){ return n > 10 ? 3.5 : 5; }
  function wide(t, size){ var w = 0; String(t).split('\n').forEach(function(l){ var s = 0; for(var i = 0; i < l.length; i++) s += /[.,:;|'’!il ()\u00a0]/.test(l[i]) ? 0.29 : /[A-Z%MWmw]/.test(l[i]) ? 0.72 : /\d/.test(l[i]) ? 0.64 : 0.57; w = Math.max(w, s * size); }); return w; }
  function widths(b, size){
    var cols = b.cols, n = cols.length, fixed = cols.every(function(c){ return c.w; });
    if(fixed) return cols.map(function(c){ return c.w; });
    var need = cols.map(function(c, j){ return Math.ceil(Math.max.apply(null, [wide(c.head, size)].concat(b.rows.map(function(r){ return wide(r[j], size); }))) + 1); });
    if(cols.some(function(c){ return c.wrap; })) return shared(b, size, need);
    var nums = cols.filter(function(c, j){ return j && !c.w; }).length, few = nums <= 3 && n === nums + 1;
    if(few) return cols.map(function(c, j){ return j ? Math.max(need[j], 66) : Math.max(170, Math.min(need[0], BODY - 3 * 90)); });
    // Every number column would like 56 pt; where the names need the room, each gives up the same share of what it does not need.
    var min = 0, want = 0, edge = 2 * gut(n) * (n - 1), room = BODY - Math.min(need[0], 170) - edge;
    cols.forEach(function(c, j){ if(j){ var w = typeof c.w === 'number' ? c.w : 0; min += w || need[j]; want += w || Math.max(need[j], 56); } });
    var f = want > min ? Math.max(0, Math.min(1, (room - min) / (want - min))) : 1;
    // The name column takes what is left, so no table is ever wider than the page's text.
    var used = 0, out = cols.map(function(c, j){ var w = j ? c.w || need[j] + Math.max(0, 56 - need[j]) * f : 0; used += +w || 0; return w; });
    out[0] = cols[0].w || Math.min(Math.max(need[0], 150), BODY - edge - used);
    return out;
  }

  /* A table with words in more than one column (wrap: true on each that may break): the others keep what they
     hold, and those share the rest of the page by how much they have to say, none narrower than its longest word. */
  function shared(b, size, need){
    var cols = b.cols, n = cols.length, on = cols.map(function(c){ return !!c.wrap; }), W = need.slice(), room = BODY - 2 * gut(n) * (n - 1);
    var low = cols.map(function(c, j){ return on[j] ? Math.ceil(Math.max.apply(null, [wide(c.head, size)].concat(b.rows.map(function(r){ return Math.max.apply(null, String(r[j]).split(/\s+/).map(function(w){ return wide(w, size); })); }))) + 1) : 0; });
    cols.forEach(function(c, j){ if(!on[j]){ W[j] = Math.ceil(W[j] * 1.08); room -= W[j]; } });
    var open = cols.map(function(c, j){ return j; }).filter(function(j){ return on[j]; }), last = open[open.length - 1], sum = function(){ return open.reduce(function(s, j){ return s + need[j]; }, 0); };
    if(sum() <= room){ W[last] += room - sum(); return W; }
    // Whichever would get less than its longest word takes that word's width, and the rest share again.
    for(;;){
      var all = sum(), j = open.filter(function(k){ return room * need[k] / all < low[k]; })[0];
      if(j == null || open.length === 1) break;
      W[j] = low[j]; room -= low[j]; open.splice(open.indexOf(j), 1);
    }
    var tot = sum(); open.forEach(function(k){ W[k] = Math.max(20, room * need[k] / tot); });
    return W;
  }

  /* ── Blocks ── */
  // The air between blocks: 1, or less in a section set closer (build).
  var air = 1;
  // A short last word keeps the one before it, so no paragraph ends on a line of its own.
  function close(t){ return t.replace(/ (\S{1,8})$/, '\u00a0$1'); }
  // In an Indonesian report *a foreign word* is set in italics, as the title of a source is in any report.
  var slant = false;
  function rich(t){
    if(!slant || String(t).indexOf('*') < 0) return t;
    return String(t).split(/\*([^*\s](?:[^*]*[^*\s])?)\*/).map(function(q, i){ return i % 2 ? { text: q, italics: true } : { text: q }; }).filter(function(q){ return q.text; });
  }
  // Running text. "25 m/s" would be split at its slash and "−$2,518" after its sign, so such a word is set whole.
  var WHOLE = /\w\/\w|−[^\d\s]/, WORD = /([^ ]*(?:\w\/\w|−[^\d\s])[^ ]*)/;
  function run(t){
    var parts = rich(close(t));
    if(!WHOLE.test(t)) return parts;
    return [].concat.apply([], [].concat(parts).map(function(b){
      var q = b.text || b;
      return q.split(WORD).filter(Boolean).map(function(w){ var n = { text: w }; if(WHOLE.test(w)) n.noWrap = true; if(b.italics === true) n.italics = true; return n; });
    }));
  }
  // The words of a cell that may break: "=B05-Q9" and "1250-625/1" are set whole, and break at their spaces alone.
  function pieces(t){
    if(!/\S[-\/]\S/.test(t) || slant) return rich(t);
    return t.split(/(\s+)/).filter(Boolean).map(function(w){ return /\S[-\/]\S/.test(w) && w.length < 22 ? { text: w, noWrap: true } : { text: w }; });
  }
  var DRAW = {
    p: function(b){ return { text: run(b.text), margin: [0, 0, 0, 8.5 * air] }; },
    h: function(b){ return { text: [{ text: b.n, color: ACCENT }, '   '].concat(rich(b.text)), style: 'h2', margin: [0, 8 * air, 0, 6 * air], id: 's' + b.n }; },
    h3: function(b){ return { text: [{ text: b.n, color: ACCENT }, '   '].concat(rich(b.text)), style: 'h3', margin: [0, 5 * air, 0, 5 * air], id: 's' + b.n }; },
    ul: function(b){
      return { stack: b.items.map(function(t){
        return { columns: [{ width: 13, canvas: [{ type: 'ellipse', x: 3, y: 6.4, r1: 1.7, r2: 1.7, color: ACCENT }] }, { width: '*', text: run(t) }], margin: [0, 0, 0, 2.6 * air], unbreakable: true };
      }), margin: [0, 0, 0, 5 * air] };
    },
    metrics: function(b){
      // The figures of one row share a size, smaller where the longest would not fit its cell.
      var room = BODY / b.items.length - 21, big = Math.min.apply(null, b.items.map(function(m){ return Math.max(11, Math.min(16.5, room / wide(String(m.value).replace(/ /g, '\n'), 1.04))); }));
      return { table: { widths: b.items.map(function(){ return '*'; }), body: [b.items.map(function(m){
        return { stack: [{ text: rich(m.label), fontSize: 8.2, color: MUTED }, { text: m.value, fontSize: big, bold: true, lineHeight: 1.15, margin: [0, 3, 0, 3] }, { text: rich(m.sub || ' '), fontSize: 7.8, color: MUTED, lineHeight: 1.05 }], margin: [11, 10, 9, 10] };
      })] }, layout: { hLineWidth: function(){ return 0; }, vLineWidth: function(i, n){ return i > 0 && i < n.table.widths.length ? 0.7 : 0; }, vLineColor: function(){ return RULE; }, fillColor: function(){ return SOFT; },
        paddingLeft: zero, paddingRight: zero, paddingTop: zero, paddingBottom: zero }, margin: [0, 4, 0, 16] };
    },
    // As wide as the text, or less where that would make it too tall for a page.
    fig: function(b){
      var p = b.pic, w = Math.min(BODY, (p.maxH || 540) * p.w / p.h), node = p.svg ? { svg: p.svg, width: w, font: 'Report' } : { image: p.src, width: w };
      if(w < BODY - 1) node.margin = [(BODY - w) / 2, 0, 0, 0];
      return { stack: [node, caption(says.fig + ' ' + b.n, b.text, [0, 5, 0, 13])] };
    },
    // A row of them is one piece. The number is set as the drawings' badges are.
    cards: function(b){
      var gap = b.per > 2 ? 13 : 17, w = (BODY - gap * (b.per - 1)) / b.per, small = b.per > 2, rows = [];
      var one = function(c){
        var size = small ? 9 : 10, head = { text: rich(c.title), bold: true, fontSize: size, lineHeight: 1.1 };
        if(c.no) head = { columnGap: 0, columns: [{ width: 17, stack: [{ svg: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 13 13"><circle cx="6.5" cy="6.5" r="6.5" fill="' + ACCENT + '"/><text x="6.5" y="9.1" font-size="' + (String(c.no).length > 1 ? 7 : 7.6) + '" font-weight="bold" fill="#ffffff" text-anchor="middle">' + c.no + '</text></svg>', width: 13, font: 'Report' }] }, { width: '*', text: head.text, bold: true, fontSize: size, lineHeight: 1.1, margin: [0, 0.4, 0, 0] }] };
        head.margin = [0, c.pic ? 5 : 0, 0, 1];
        return { width: w, stack: [c.pic ? { image: c.pic.src, width: w } : '', head, c.sub ? { text: rich(c.sub), fontSize: small ? 7.8 : 8, color: MUTED, lineHeight: 1.1, margin: [0, 0, 0, 2] } : '', c.text ? { text: run(c.text), fontSize: small ? 8.2 : 8.8, lineHeight: 1.1 } : ''].filter(Boolean) };
      };
      for(var i = 0; i < b.items.length; i += b.per) rows.push({ columns: b.items.slice(i, i + b.per).map(one), columnGap: gap, unbreakable: true, margin: [0, 1, 0, 11 * air] });
      return { stack: rows };
    },
    table: function(b){
      var cols = b.cols, n = cols.length, size = n > 10 ? 7.5 : 8.2, W = widths(b, size), GUT = gut(n);
      var cell = function(t, c, o){ var x = { text: c.wrap ? pieces(String(t)) : c.left ? rich(String(t)) : String(t), alignment: c.left ? 'left' : 'right', fontSize: size, lineHeight: 1.05 }; if(!c.left){ x.fontFeatures = ['tnum']; x.noWrap = String(t).indexOf('\n') < 0; } for(var k in o) x[k] = o[k]; return x; };
      var foot = b.rows.length - b.total;
      var body = [cols.map(function(c){ return cell(c.head, c, { bold: true, color: MUTED, fontSize: size - 0.4 }); })].concat(b.rows.map(function(r, i){
        return r.map(function(t, j){ return cell(t, cols[j], i >= foot ? { bold: true } : null); });
      }));
      var node = { table: { headerRows: 1, keepWithHeaderRows: short(b) ? 1 : 3, dontBreakRows: true, widths: W, body: body }, layout: {
        hLineWidth: function(i, t){ return i === 0 ? 0 : i === 1 || i === foot + 1 && b.total ? 0.9 : i === t.table.body.length ? 0.9 : 0.4; },
        hLineColor: function(i, t){ return i === 1 || i === t.table.body.length || i === foot + 1 && b.total ? '#8C99B0' : RULE; },
        vLineWidth: zero, paddingLeft: function(i){ return i ? GUT : 0; }, paddingRight: function(i, t){ return i === t.table.widths.length - 1 ? 0 : GUT; }, paddingTop: function(){ return 4; }, paddingBottom: function(){ return 3.2; } } };
      var out = b.text ? [caption(says.tab + ' ' + b.n, b.text, [0, 6, 0, 5]), node] : [node];
      out.push(b.note ? { text: rich(b.note), fontSize: 7.8, color: MUTED, lineHeight: 1.1, margin: [0, 5, 0, 14] } : { text: '', margin: [0, 0, 0, 13] });
      return { stack: out, unbreakable: short(b) };
    },
    pairs: function(b){
      return { unbreakable: true, table: { widths: [190, '*'], body: b.rows.map(function(r){ return [{ text: rich(r[0]), color: MUTED, fontSize: 8.6, lineHeight: 1.05 }, { text: rich(r[1]), fontSize: 8.6, lineHeight: 1.05 }]; }) }, layout: {
        hLineWidth: function(i, t){ return i === 0 || i === t.table.body.length ? 0.9 : 0.4; }, hLineColor: function(i, t){ return i === 0 || i === t.table.body.length ? '#8C99B0' : RULE; },
        vLineWidth: zero, paddingLeft: zero, paddingRight: zero, paddingTop: function(){ return 4; }, paddingBottom: function(){ return 3.2; } }, margin: [0, 2, 0, 14] };
    },
    // The sources, each with its number and, on a line of its own, where it can be read.
    refs: function(b){
      return { table: { widths: [22, '*'], dontBreakRows: true, body: b.items.map(function(r){
        var parts = String(r.text).split(/\*([^*]+)\*/).map(function(q, i){ return i % 2 ? { text: q, italics: true } : { text: q }; }).filter(function(q){ return q.text; });
        return [{ text: '[' + r.n + ']', fontSize: 9, color: MUTED }, { stack: [{ text: parts, fontSize: 9, lineHeight: 1.15 }].concat(r.url ? [{ text: r.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), link: r.url, fontSize: 8.2, lineHeight: 1.1, color: ACCENT, margin: [0, 1.5, 0, 0] }] : []) }];
      }) }, layout: { hLineWidth: zero, vLineWidth: zero, paddingLeft: zero, paddingRight: zero, paddingTop: function(){ return 4; }, paddingBottom: function(){ return 5; } }, margin: [0, 2, 0, 12] };
    },
    eq: function(b){
      var size = 10.4, w = Math.min(b.eq.w * size, BODY - 70), k = w / b.eq.w;
      return { columns: [{ width: 28, text: '' }, { width: '*', stack: [eqNode(b.eq, k, { alignment: 'center' })] }, { width: 28, text: '(' + b.n + ')', alignment: 'right', color: MUTED, fontSize: 8.6, margin: [0, Math.max(0, b.eq.up * k - 8.5), 0, 0] }], margin: [0, 3 * air, 0, 9 * air], unbreakable: true };
    },
    // Symbols and what they stand for, two to a row.
    where: function(b){
      var size = 8.8, rows = [], one = b.rows.length < 3, half = one ? b.rows.length : Math.ceil(b.rows.length / 2), sym = 38;
      b.rows.forEach(function(r){ sym = Math.max(sym, Math.ceil(r[0].w * size) + 4); });
      var pair = function(r){ return r ? [eqNode(r[0], size, { margin: [0, Math.max(0, 8.1 - r[0].up * size), 0, 0] }), { text: rich(r[1]), fontSize: 8.6, lineHeight: 1.05, color: INK }] : [{ text: '' }, { text: '' }]; };
      for(var i = 0; i < half; i++) rows.push(one ? pair(b.rows[i]) : pair(b.rows[i]).concat([{ text: '' }], pair(b.rows[i + half])));
      return { unbreakable: true, table: { widths: one ? [sym, '*'] : [sym, '*', 6, sym, '*'], body: rows, dontBreakRows: true }, layout: { hLineWidth: zero, vLineWidth: zero, paddingLeft: zero, paddingRight: function(i){ return i % 3 === 2 ? 0 : 4; }, paddingTop: function(){ return 1.6; }, paddingBottom: function(){ return 1.6; } }, margin: [0, 0, 0, 13 * air] };
    }
  };
  var says = { fig: 'Figure', tab: 'Table', contents: 'Contents', made: 'Prepared with', at: 'Generated on', address: 'Address' };
  function zero(){ return 0; }
  function caption(n, t, m){ return { text: [{ text: n + '.  ', bold: true, color: ACCENT }, { text: rich(t) }], fontSize: 8.6, lineHeight: 1.1, color: MUTED, margin: m }; }

  /* A heading stays with what follows it, and a figure with the line that
     introduces it: they are set as one piece that a page never splits. */
  function short(b){ return b.t === 'table' && b.rows.length <= 22 && (!b.cols.some(function(c){ return c.wrap; }) || tall(b) < 520); }
  // About how high a table stands whose cells break over several lines (one higher than a page cannot be kept whole)
  function tall(b){
    var size = b.cols.length > 10 ? 7.5 : 8.2, W = widths(b, size);
    return b.rows.reduce(function(h, r){ return h + 7.6 + size * 1.37 * Math.max.apply(null, r.map(function(t, j){ return b.cols[j].wrap ? Math.ceil(1.1 * wide(t, size) / W[j]) : 1; })); }, 50);
  }
  function setBlocks(blocks){
    var out = [], is = function(i, t){ return blocks[i] && blocks[i].t === t; };
    for(var i = 0; i < blocks.length; i++){
      var held = [], b = blocks[i];
      while(b && (b.t === 'h' || b.t === 'h3')){ held.push(DRAW[b.t](b)); b = blocks[++i]; }
      if(b && b.t === 'p' && blocks[i + 1] && (/^(fig|eq|metrics|pairs)$/.test(blocks[i + 1].t) || short(blocks[i + 1]))){ held.push(DRAW.p(b)); b = blocks[++i]; }
      // What stands over a long table goes to the next page with it when only the table's first rows would not fit:
      // room for them is kept under the caption, and the table then starts inside that room.
      if(b && b.t === 'table' && !short(b)){
        var long = DRAW.table(b).stack;
        if(b.text) held.push(long.shift());
        held.push({ text: '', margin: [0, 0, 0, 84] });
        long[0].margin = [0, -84, 0, 0];
        out.push({ stack: held, unbreakable: true }, { stack: long });
        continue;
      }
      // The same for pictures side by side: the first row stays with what stands over it, and the rest follow.
      if(b && b.t === 'p' && is(i + 1, 'cards')){ held.push(DRAW.p(b)); b = blocks[++i]; }
      if(b && b.t === 'cards'){ var set = DRAW.cards(b).stack; out.push({ stack: held.concat(set.shift()), unbreakable: true }); out.push.apply(out, set); continue; }
      if(b) held.push(DRAW[b.t](b));
      // A paragraph of ordinary length moves to the next page whole, never leaving a line of itself behind.
      if(b && b.t === 'p' && held.length === 1 && b.text.length < 900) held[0] = { stack: [held[0]], unbreakable: true };
      if(b && b.t === 'eq' && is(i + 1, 'where')) held.push(DRAW.where(blocks[++i]));
      out.push(held.length === 1 ? held[0] : { stack: held, unbreakable: true });
      // What a figure shows is said right after it, whole: under it, or at the top of the next page where it does not fit.
      if(b && b.t === 'fig' && is(i + 1, 'p') && !is(i + 2, 'fig')) out.push({ stack: [DRAW.p(blocks[++i])], unbreakable: true });
    }
    return out;
  }

  // The height a cover's picture may have, so that the contents under it stay on the page
  function coverRoom(C, lines){
    var rows = function(t, size, w){ return Math.ceil(wide(t, size) / w); };
    return Math.max(120, 706 - 30 - (30 + 44 * rows(C.title, 30, BODY - 40)) - (14 + 23 * rows(C.subtitle, 13, BODY - 60)) - 16 - (32 + 57 + 19 * (C.of ? rows(C.of[1], 9, BODY - 92) : 0)) - 30 - 22.2 * lines);
  }
  // closer: the sections to set closer, by index. A mark of no size ends each section, to be asked afterwards where it came to stand.
  function lay(m, closer){
    slant = m.lang === 'id'; says = m.says || says;
    var C = m.cover, content = [], ends = [];
    var row = function(k, v, link){ return [{ text: k, color: MUTED, fontSize: 9 }, { text: v, fontSize: 9, link: link || undefined, color: link ? ACCENT : INK }]; };
    var toc = [];
    // The contents stay on the cover: where every heading would not fit, those of the third level go first, then all but the sections.
    var many = function(t){ return m.sections.reduce(function(n, s){ return n + s.blocks.filter(function(b){ return b.t === t; }).length; }, 0); };
    var heads = m.sections.length + (C.pic ? 0 : many('h')), deep = !C.pic && heads + many('h3') <= 26;
    if(deep) heads += many('h3');
    var tight = heads > 19 && !C.pic, lh = heads > 21 && !C.pic ? 1.06 : 1.2;
    m.sections.forEach(function(s, i){
      var line = function(n, t, id, sub){
        var z = sub ? 8.9 : 10.2;
        return [{ text: n, color: sub ? MUTED : ACCENT, bold: !sub, fontSize: z, lineHeight: lh, linkToDestination: id }, { text: rich(t), bold: !sub, color: sub ? MUTED : INK, fontSize: z, lineHeight: lh, linkToDestination: id, margin: [sub === 'h3' ? 10 : 0, 0, 0, 0] },
                { pageReference: id, alignment: 'right', bold: !sub, color: sub ? MUTED : INK, fontSize: z, lineHeight: lh }];
      };
      toc.push(line(String(i + 1), s.title, 'sec' + (i + 1)));
      s.blocks.forEach(function(b){ if(!C.pic && heads <= 26 && (b.t === 'h' || b.t === 'h3' && deep)) toc.push(line(b.n, b.text, 's' + b.n, b.t)); });
    });
    content.push({ columns: [{ width: 30, svg: MARK }, { width: '*', text: 'Adjie Brotools', bold: true, fontSize: 12, margin: [11, 7.5, 0, 0] }] },
      { text: C.title, fontSize: 30, bold: true, lineHeight: 1.12, margin: [0, C.pic ? 24 : 46, 40, C.pic ? 6 : 10] },
      { text: rich(C.subtitle), fontSize: 13, color: MUTED, lineHeight: 1.35, margin: [0, 0, 60, C.pic ? 14 : 24] },
      rule(BODY, 0, ACCENT, 2),
      C.pic ? { image: C.pic.src, fit: [BODY, coverRoom(C, heads)], alignment: 'center', margin: [0, 14, 0, 0] } : '',
      { table: { widths: [92, '*'], body: [row(says.made, m.name)].concat(C.of ? [row(C.of[0], C.of[1])] : [], [row(says.at, m.when.long), row(says.address, m.url, 'https://' + m.url)]) }, layout: { hLineWidth: zero, vLineWidth: zero, paddingLeft: zero, paddingRight: zero, paddingTop: function(){ return 2.6; }, paddingBottom: function(){ return 2.6; } }, margin: [0, 14, 0, C.pic ? 18 : 30] },
      { text: says.contents, fontSize: 13, bold: true, margin: [0, 0, 0, 8] },
      { table: { widths: [30, '*', 40], body: toc, dontBreakRows: true }, layout: { hLineWidth: zero, vLineWidth: zero, paddingLeft: zero, paddingRight: zero, paddingTop: function(i, t){ return i && t.table.body[i][0].bold ? (tight ? 3.4 : 5) : tight ? 0.3 : 1.1; }, paddingBottom: function(){ return tight ? 0.3 : 1.1; } } });
    content = content.filter(Boolean);
    m.sections.forEach(function(s, i){
      content.push({ stack: [{ text: [{ text: String(i + 1), color: ACCENT }, '   ' + s.title], fontSize: 21, bold: true, lineHeight: 1.15, id: 'sec' + (i + 1) }, rule(BODY, 7)], margin: [0, 0, 0, 15], pageBreak: 'before' });
      var near = closer && closer.indexOf(i) >= 0, end = { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 0, y2: 0, lineWidth: 0, lineColor: '#ffffff' }] }, set;
      air = near ? 0.7 : 1;
      set = { stack: setBlocks(s.blocks).concat([end]) };
      air = 1;
      if(near){ set.lineHeight = 1.08; set.fontSize = 9.7; }
      content.push(set); ends.push(end);
    });
    return { ends: ends, dd: {
      pageSize: 'A4', pageMargins: [L, 74, RGT, 62], content: content,
      info: { title: C.title + ': ' + (slant ? C.subtitle.replace(/\*/g, '') : C.subtitle), author: 'Adjie Brotools', subject: m.name, creator: m.url, producer: m.url },
      defaultStyle: { font: 'Report', fontSize: 9.9, lineHeight: 1.15, color: INK },
      styles: { h2: { fontSize: 13, bold: true, lineHeight: 1.1 }, h3: { fontSize: 10.8, bold: true, lineHeight: 1.1 } },
      header: function(page){
        if(page === 1) return null;
        return { stack: [{ columns: [{ text: C.title, bold: true, color: INK }, { text: m.when.long, alignment: 'right' }], fontSize: 7.8, color: MUTED }, rule(BODY, 5)], margin: [L, 34, RGT, 0] };
      },
      footer: function(page, pages){ return { columns: [{ text: m.url, link: 'https://' + m.url }, { width: 60, text: page + ' / ' + pages, alignment: 'right' }], fontSize: 7.8, color: MUTED, margin: [L, 22, RGT, 0] }; }
    } };
  }

  /* ── Fonts, once a worker ── */
  function base64(buf){ var a = new Uint8Array(buf), s = ''; for(var i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); }
  function net(e){ e = e instanceof Error ? e : new Error(String(e)); e.net = true; return e; }
  function fonts(base, faces){
    return Promise.all((faces || ['400', '600']).map(function(w){
      return fetch(base + 'fonts/report-' + w + '.ttf').then(function(r){ if(!r.ok) throw new Error('fonts ' + r.status); return r.arrayBuffer(); }).then(base64);
    })).catch(function(e){ throw net(e); });
  }
  // The slanted face is for the foreign words of an Indonesian report, so only that one fetches it.
  function allFaces(base, two, m){ return m.lang !== 'id' && !m.sections.some(function(s){ return s.blocks.some(function(b){ return b.t === 'refs'; }); }) ? two : fonts(base, ['400i']).then(function(it){ return two.concat(it); }); }
  // The sections whose last page holds only a line or two, told by the mark set after each.
  function thin(ends){
    var at = ends.map(function(e){ return e.positions && e.positions[0] || { pageNumber: 0, verticalRatio: 1 }; });
    return at.map(function(q, i){ return i && q.pageNumber > at[i - 1].pageNumber + 1 && q.verticalRatio < 0.25 ? i : -1; }).filter(function(i){ return i >= 0; });
  }
  function draw(pdfMake, m, closer, onProgress){
    var set = lay(m, closer), pages = 0, foot = set.dd.footer, last = 0;
    set.dd.footer = function(p, n){ pages = n; return foot(p, n); };
    return new Promise(function(resolve, reject){
      try {
        pdfMake.createPdf(set.dd).getBuffer(function(buf){ resolve({ pdf: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), pages: pages, thin: thin(set.ends) }); },
          { progressCallback: function(p){ if(p - last > 0.04 || p === 1){ last = p; onProgress(p); } } });
      } catch(e){ reject(e); }
    });
  }
  /* A section that ends on a page of a line or two is set once more, a little
     closer, and the report that comes out shorter is the one that is kept. */
  function build(pdfMake, faces, m, onProgress){
    pdfMake.vfs = { 'r400.ttf': faces[0], 'r600.ttf': faces[1], 'i400.ttf': faces[2] || faces[0] };
    pdfMake.fonts = { Report: { normal: 'r400.ttf', bold: 'r600.ttf', italics: 'i400.ttf', bolditalics: 'r600.ttf' } };
    return draw(pdfMake, m, null, function(p){ onProgress(p * 0.6); }).then(function(a){
      if(!a.thin.length) return a;
      return draw(pdfMake, m, a.thin, function(p){ onProgress(0.6 + p * 0.4); }).then(function(b){ return b.pages < a.pages ? b : a; });
    }).then(function(out){ onProgress(1); return { pdf: out.pdf, pages: out.pages }; });
  }

  if(typeof document === 'undefined'){
    // pdfmake is written for a page and looks for these two; it draws with neither.
    self.window = self;
    self.document = { createElement: function(){ return { style: {} }; }, createElementNS: function(){ return {}; }, documentElement: { style: {} } };
    var base = self.location.href.replace(/pdf\.js.*$/, ''), faces = fonts(base), lib = null;
    faces.catch(function(){});
    try { self.importScripts(LIB); lib = self.pdfMake; } catch(e){ /* told when a report is asked for */ }
    self.onmessage = function(ev){
      Promise.resolve().then(function(){ if(!lib) throw net('pdfmake did not load'); return faces; }).then(function(f){ return allFaces(base, f, ev.data); }).then(function(f){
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
      }).then(function(){ return fonts(base); }).then(function(f){ return allFaces(base, f, m); }).then(function(f){ return build(self.pdfMake, f, m, onProgress); });
    };
  }
})(self);
