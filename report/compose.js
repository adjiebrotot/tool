/* ──────────────────────────────────────────────────────────────────────────
   ToolReport.compose: from a tool's result to a report written down as data

   Loaded on the click, with the tool's own report.js. That file says what to
   write (ToolReport.define); this one gives it the pieces: sections, figures
   and tables that number themselves, the hidden stage its charts are drawn on,
   and the small grammar every report shares. What comes out is plain data, no
   layout: pdf.js sets it on pages.

       ToolReport.define('capacity-expansion-planner', {
         name: 'Capacity Expansion Planner',
         write: function(d, input, R){ d.cover({...}); d.section('Executive Summary'); d.p('…'); … }
       });

   In any text, {fig:cap}, {tab:build} and {sec:Assumptions} become the number
   that figure, table or section ends up with. A name with no figure, table or
   section behind it is an error, so a report never points at nothing. A part
   within a heading's part (d.h3) is {sub:Its title}, which prints as 2.3.1.

   A standard, a law or a dataset the study rests on is given once with
   d.source(key, …) and cited in a sentence as {ref:key}, which prints as [1].
   The sources a run cites make its References, before the Disclaimer, in the
   order they are cited; a run that cites none has no such section.

   A tool with more than one report defines each under its own name,
   define('substation-designer/builder#substation-fact-sheet', {...}), and that
   name is its file's. A report without the six sections says what it rests on
   in basis, the sentence its Disclaimer opens with.

   A tool with an Indonesian page writes its Indonesian report on its own:
   define(tool, {...}, 'id'), with R speaking Indonesian and *a foreign word*
   set in italics. Its sections are {sec:Data Input}, {sec:Metodologi}, ….
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';
  var T = global.ToolReport = global.ToolReport || {};
  var tools = {}, eqs = {};
  T.define = function(tool, def, lang){ tools[tool + (lang === 'id' ? '|id' : '')] = def; };
  // Formulas drawn ahead of time (_ref/report-eq.mjs): each letter's outline once, named ~n~ in a formula.
  T.equations = function(tool, shapes, set){
    Object.keys(set).forEach(function(k){ set[k].svg = set[k].svg.replace(/~(\d+)~/g, function(_, n){ return shapes[+n]; }); });
    eqs[tool] = set;
  };

  /* ── The words every report shares ── */
  var R = T.words = {};
  // "a", "a and b", "a, b and c"; with semicolons where the parts hold commas of their own.
  R.list = function(parts){
    if(parts.length < 2) return parts.join('');
    var sep = parts.some(function(p){ return /, /.test(p); }) && parts.length > 2 ? '; ' : ', ';
    return parts.slice(0, -1).join(sep) + (sep === '; ' ? '; and ' : ' and ') + parts[parts.length - 1];
  };
  R.cap = function(s){ return s.charAt(0).toUpperCase() + s.slice(1); };
  R.count = function(n){ return ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n); };
  R.group = function(x, d){
    var s = Math.abs(x).toFixed(d || 0).split('.');
    return (x < 0 && +Math.abs(x).toFixed(d || 0) ? '−' : '') + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (s[1] ? '.' + s[1] : '');
  };
  /* A figure as a sentence says it, to two or three figures: 4,409 reads
     "about 4,400". near() is the rounded number, about() the words. */
  R.near = function(x){
    var a = Math.abs(x);
    var step = a >= 1e5 ? Math.pow(10, Math.floor(Math.log(a) / Math.LN10) - 2) : a >= 1000 ? 100 : a >= 100 ? 10 : a >= 10 ? 1 : 0.1;
    return Math.round(x / step) * step;
  };
  R.about = function(x){
    var n = R.near(x), d = Math.abs(x) < 10 ? 1 : 0;
    var s = R.group(n, d).replace(/\.0$/, '');
    return (Math.abs(n - x) > 1e-6 * Math.max(1, Math.abs(x)) ? 'about ' : '') + s;
  };
  // A figure with its article: "an 800", "an 18,000", "a 1,800".
  R.an = function(n){ return (/^(8|1[18](?!\d))/.test(n) ? 'an ' : 'a ') + n; };
  // The verb a reader's own name takes: "Solar PV gives", "Diesel engines give". A name in brackets or after a comma is not what the verb follows.
  // A list of names takes the plural.
  R.verb = function(name, one, many){
    if(Array.isArray(name)){ if(name.length !== 1) return many; name = name[0]; }
    var w = String(name).replace(/\(.*?\)/g, '').split(/,| (?:with|for|at|in|of|on|near|from) /)[0].trim().split(/\s+/).pop();
    return /[a-z]{3,}s$/.test(w) && !/(ss|us|is|gas|news)$/i.test(w) ? many : one;
  };
  // Money in words: "$4.8 billion".
  R.money = function(x, cur){
    var a = Math.abs(x), u = a >= 999.5e6 ? [1e9, ' billion'] : a >= 999.5e3 ? [1e6, ' million'] : [1, ''];
    var v = a / u[0];
    return (x < 0 ? '−' : '') + (cur || '') + (u[1] ? (v >= 99.5 ? R.group(v) : v >= 9.95 ? R.group(v) : v.toFixed(1).replace(/\.0$/, '')) + u[1] : R.group(v));
  };
  R.pct = function(share){ var p = 100 * share; return (p > 0 && p < 1 ? p.toFixed(1) : p < 100 && p > 99 ? p.toFixed(1) : String(Math.round(p))) + '%'; };
  // A share as people say it: "nearly half", "about a third"; the figure where no fraction is near.
  R.part = function(share){
    var S = [[0.25, 'a quarter'], [1 / 3, 'a third'], [0.5, 'half'], [2 / 3, 'two thirds'], [0.75, 'three quarters']];
    if(share > 0.995) return share > 0.9999 ? 'all' : 'nearly all';
    for(var i = 0; i < S.length; i++){
      var gap = share - S[i][0];
      if(Math.abs(gap) < 0.012) return 'about ' + S[i][1];
      if(Math.abs(gap) < 0.035) return (gap < 0 ? 'nearly ' : 'just over ') + S[i][1];
    }
    return R.pct(share);
  };
  /* How a figure moves over the years, for the sentence that tells it: up or
     down without a turn, flat, or with a turn (at: the year it turns in). A
     step the other way of less than slack does not count as a turn. */
  R.shape = function(a, slack){
    var n = a.length - 1, hi = R.argmax(a), lo = R.argmin(a), tol = slack || 0.01, back = 0, fore = 0;
    for(var i = 1; i <= n; i++){ if(a[i] < a[i - 1] * (1 - tol)) back++; if(a[i] > a[i - 1] * (1 + tol)) fore++; }
    if(a[hi] <= a[lo] * 1.02) return { is: 'flat' };
    if(!back && a[n] > a[0]) return { is: 'up' };
    if(!fore && a[n] < a[0]) return { is: 'down' };
    if(lo > 0 && lo < n && a[lo] < Math.min(a[0], a[n]) * (1 - tol)) return { is: 'dip', at: lo };
    if(hi > 0 && hi < n && a[hi] > Math.max(a[0], a[n]) * (1 + tol)) return { is: 'hump', at: hi };
    return { is: 'mixed' };
  };
  R.sum = function(a, f){ var s = 0; for(var i = 0; i < a.length; i++) s += f ? f(a[i], i) : a[i]; return s; };
  R.argmax = function(a){ var b = 0; a.forEach(function(v, i){ if(v > a[b]) b = i; }); return b; };
  R.argmin = function(a){ var b = 0; a.forEach(function(v, i){ if(v < a[b]) b = i; }); return b; };
  // Hours of the day (0 to 23) as clock spans, a run through midnight kept whole: "09:00 to 16:00". keep(hours) may drop a span.
  R.hours = function(on, keep){
    var h2 = function(h){ return h % 24 === 0 ? 'midnight' : (h % 24 < 10 ? '0' : '') + (h % 24) + ':00'; };
    if(on.every(Boolean)) return ['every hour'];
    var out = [], start = 0;
    while(on[(start + 23) % 24] && start < 24) start++;
    for(var i = 0; i < 24; i++){
      var h = (start + i) % 24;
      if(!on[h]) continue;
      var n = 1;
      while(n < 24 && on[(h + n) % 24]) n++;
      var hrs = [];
      for(var j = 0; j < n; j++) hrs.push((h + j) % 24);
      if(!keep || keep(hrs)) out.push(h2(h) + ' to ' + h2(h + n));
      i += n - 1;
    }
    return out;
  };

  /* ── The date and time of the report, on the reader's own clock ── */
  var SAYS = {
    en: { days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
          months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
          fig: 'Figure', tab: 'Table', sec: 'Section', more: 'continued', contents: 'Contents', made: 'Prepared with', at: 'Generated on', address: 'Address', file: 'report', refs: 'References' },
    id: { days: ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'],
          months: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
          fig: 'Gambar', tab: 'Tabel', sec: 'Bagian', more: 'lanjutan', contents: 'Daftar Isi', made: 'Dibuat dengan', at: 'Dibuat pada', address: 'Alamat', file: 'laporan', refs: 'Referensi' }
  };
  function two(n){ return (n < 10 ? '0' : '') + n; }
  function stamp(t, S){
    var m = -t.getTimezoneOffset(), a = Math.abs(m), zone = 'GMT' + (m ? (m < 0 ? '−' : '+') + Math.floor(a / 60) + (a % 60 ? ':' + two(a % 60) : '') : '');
    var date = t.getDate() + ' ' + S.months[t.getMonth()] + ' ' + t.getFullYear(), time = two(t.getHours()) + ':' + two(t.getMinutes()) + ':' + two(t.getSeconds());
    return { day: date, long: S.days[t.getDay()] + ', ' + date + ', ' + time + ' (' + zone + ')', short: date + ', ' + time + ' (' + zone + ')', iso: t.toISOString(),
             file: t.getFullYear() + two(t.getMonth() + 1) + two(t.getDate()) + '-' + two(t.getHours()) + two(t.getMinutes()) };
  }

  /* ── The hidden stage ──
     A report's charts are drawn again, off screen: in the light theme, at the
     width they print at, three pixels to one, with every series showing. The
     whole of it happens in one go, so the browser never paints the light page
     behind it, and the reader's own charts, zoom and keys are not touched.

       R.stage(660, { cap: 340 }, function(els){ …draw into els.cap.canvas…; return …; })  */
  var DPR = 3;
  R.stage = function(width, heights, fn){
    var box = document.createElement('div'), els = {}, light = document.body.classList.contains('light');
    var own = Object.getOwnPropertyDescriptor(global, 'devicePixelRatio');
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:absolute;left:-20000px;top:0;width:' + width + 'px;pointer-events:none;';
    Object.keys(heights).forEach(function(k){
      var wrap = document.createElement('div'), canvas = document.createElement('canvas'), legend = document.createElement('div');
      wrap.style.cssText = 'position:relative;width:' + width + 'px;height:' + heights[k] + 'px;';
      legend.className = 'legend';
      wrap.appendChild(canvas); box.appendChild(wrap); box.appendChild(legend);
      els[k] = { wrap: wrap, canvas: canvas, legend: legend };
    });
    document.body.appendChild(box);
    if(!light) document.body.classList.add('light');
    try { Object.defineProperty(global, 'devicePixelRatio', { configurable: true, get: function(){ return DPR; } }); } catch(e){ /* the screen's own then */ }
    try { return fn(els); }
    finally {
      if(own) Object.defineProperty(global, 'devicePixelRatio', own); else delete global.devicePixelRatio;
      if(!light) document.body.classList.remove('light');
      box.remove();
    }
  };
  /* A chart on the stage as a picture: the canvas with its key under it.
     key.rows are { items, head, headW, width } and key.entry(g, item, x, y, k)
     draws one and returns its width, both the tool's own. */
  R.picture = function(canvas, key){
    var k = canvas.width / canvas.clientWidth || DPR, rowH = 19 * k, pad = 9 * k;
    var c = document.createElement('canvas'), n = key ? key.rows.length : 0;
    c.width = canvas.width; c.height = canvas.height + (n ? n * rowH + pad : 0);
    var g = c.getContext('2d');
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(canvas, 0, 0);
    if(n) key.rows.forEach(function(row, i){ key.row(g, row, (c.width - row.width) / 2, canvas.height + pad + rowH * (i + 0.5), k); });
    return { src: c.toDataURL('image/png'), w: c.width / k, h: c.height / k };
  };

  /* A drawing that is already an SVG goes in as one, so its lines and letters stay
     sharp. svg: its text, or the element on the stage or on the page, whose
     colours and letters are read from the style sheet and written on each part
     (the PDF knows no style sheet). A label with an outline in the ground's colour
     is drawn twice, outline first: the PDF paints a stroke over its fill. */
  var DRAWN = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'fill-opacity', 'stroke-opacity', 'font-size', 'font-weight', 'font-style', 'text-anchor'];
  R.vector = function(svg){
    var el;
    if(typeof svg === 'string') el = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    else {
      el = svg.cloneNode(true);
      var from = svg.querySelectorAll('*'), to = el.querySelectorAll('*'), drop = [];
      for(var i = 0; i < from.length; i++){
        if(!/^(g|path|rect|circle|ellipse|line|polyline|polygon|text|tspan|use)$/i.test(from[i].tagName)) continue;
        var cs = getComputedStyle(from[i]);
        if(cs.display === 'none' || cs.visibility === 'hidden'){ drop.push(to[i]); continue; }
        DRAWN.forEach(function(k){ var v = cs.getPropertyValue(k); if(v && v !== 'normal' && v !== 'auto') to[i].setAttribute(k, v.replace(/px$/, '')); });
        if(/stroke/.test(cs.paintOrder)) to[i].setAttribute('paint-order', 'stroke');
      }
      drop.forEach(function(d){ d.remove(); });
    }
    el.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    var box = (el.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
    if(box.length !== 4){ box = [0, 0, parseFloat(el.getAttribute('width')), parseFloat(el.getAttribute('height'))]; el.setAttribute('viewBox', box.join(' ')); }
    el.removeAttribute('width'); el.removeAttribute('height'); el.removeAttribute('style'); el.removeAttribute('class');
    [].forEach.call(el.querySelectorAll('style,script,title,desc,foreignObject'), function(q){ q.remove(); });
    [].forEach.call(el.querySelectorAll('*'), function(q){ q.removeAttribute('class'); q.removeAttribute('style'); q.removeAttribute('font-family'); });
    [].forEach.call(el.querySelectorAll('text[paint-order]'), function(q){
      if(!/^stroke/.test(q.getAttribute('paint-order')) || !(parseFloat(q.getAttribute('stroke-width')) > 0)) return;
      var top = q.cloneNode(true);
      [top].concat([].slice.call(top.querySelectorAll('*'))).forEach(function(n){ n.removeAttribute('stroke'); n.removeAttribute('stroke-width'); });
      q.parentNode.insertBefore(top, q.nextSibling);
    });
    el.removeAttribute('font-family');
    return { svg: new XMLSerializer().serializeToString(el), w: box[2], h: box[3] };
  };

  // A number keeps its unit, and a figure its number, on one line: the space between them does not break.
  function tie(s){
    return s.replace(/(\d) (?=(?:MW|GW|kW|MWh|GWh|MVA|Mvar|kV|A|km|m|bn|t|million|billion|trillion|thousand|tonnes?|hours?|years?|months?|juta|miliar|triliun|ribu|tahun|bulan)\b)/g, '$1\u00a0')
      .replace(/\b(Figures?|Tables?|Section|subsections?|Equations?|Gambar|Tabel|Bagian|Persamaan) (?=\d)/g, '$1\u00a0').replace(/\bRp (?=\d)/g, 'Rp\u00a0');
  }

  /* ── The same helpers in Indonesian: 1.234,5 and "Rp1,2 miliar" ── */
  var I = R.id = Object.create(R);
  var flip = function(s){ return s.replace(/[.,]/g, function(c){ return c === '.' ? ',' : '.'; }); };
  I.list = function(parts){
    if(parts.length < 2) return parts.join('');
    var hard = parts.some(function(p){ return /, /.test(p); }) && parts.length > 2, sep = hard ? '; ' : ', ';
    return parts.slice(0, -1).join(sep) + (hard ? '; dan ' : parts.length > 2 ? ', dan ' : ' dan ') + parts[parts.length - 1];
  };
  I.count = function(n){ return ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh'][n] || String(n); };
  I.group = function(x, d){ return flip(R.group(x, d)); };
  I.about = function(x){ return flip(R.about(x)).replace('about ', 'sekitar '); };
  I.an = function(n){ return String(n); };
  I.verb = function(name, one){ return one; };
  I.money = function(x, cur){
    var a = Math.abs(x), u = a >= 999.5e9 ? [1e12, ' triliun'] : a >= 999.5e6 ? [1e9, ' miliar'] : a >= 999.5e3 ? [1e6, ' juta'] : [1, ''], v = a / u[0];
    return (x < 0 ? '−' : '') + (cur || '') + (u[1] ? (v >= 9.95 ? I.group(v) : flip(v.toFixed(1)).replace(/,0$/, '')) + u[1] : I.group(v));
  };
  I.pct = function(share){ return flip(R.pct(share)); };
  I.part = function(share){
    var S = [[0.25, 'seperempat'], [1 / 3, 'sepertiga'], [0.5, 'separuh'], [2 / 3, 'dua pertiga'], [0.75, 'tiga perempat']];
    if(share > 0.995) return share > 0.9999 ? 'seluruh' : 'hampir seluruh';
    for(var i = 0; i < S.length; i++){
      var gap = share - S[i][0];
      if(Math.abs(gap) < 0.012) return 'sekitar ' + S[i][1];
      if(Math.abs(gap) < 0.035) return (gap < 0 ? 'hampir ' : 'sedikit di atas ') + S[i][1];
    }
    return I.pct(share);
  };

  // The numbers of the sources behind one sentence: 1, 2 or, from three in a row, 4–9.
  function numbers(list){
    var out = [];
    list.sort(function(a, b){ return a - b; }).forEach(function(n){ var q = out[out.length - 1]; if(q && n === q[1] + 1) q[1] = n; else if(!q || n > q[1]) out.push([n, n]); });
    return out.map(function(q){ return q[1] - q[0] > 1 ? q[0] + '–' + q[1] : q[0] === q[1] ? q[0] : q[0] + ', ' + q[1]; }).join(', ');
  }

  /* ── A report as it is written ── */
  function Doc(tool, def, o){
    this.tool = tool; this.report = o.report; this.eq = eqs[tool] || {}; this.sections = []; this.names = {}; this.refs = {}; this.cited = []; this.n = { fig: 0, tab: 0, eq: 0 };
    var S = this.says = SAYS[o.lang] || SAYS.en;
    this.when = stamp(o.when, S);
    this.model = { v: 1, tool: tool, name: def.name, lang: o.lang, url: 'tool.adjiebrotots.com/' + tool + '/' + (o.lang === 'id' ? 'id/' : ''), when: this.when,
                   says: { fig: S.fig, tab: S.tab, contents: S.contents, made: S.made, at: S.at, address: S.address } };
  }
  Doc.prototype = {
    // title, subtitle, of: [what it is of, its name]; pic: a picture under the title, with only the sections in the contents.
    cover: function(c){ this.model.cover = c; },
    section: function(title){ this.sections.push({ title: title, blocks: [] }); this.names['sec:' + title] = this.says.sec + ' ' + this.sections.length; this.sub = 0; },
    put: function(b){ this.sections[this.sections.length - 1].blocks.push(b); return b; },
    h: function(title){ this.sub++; this.deep = 0; this.put({ t: 'h', n: this.sections.length + '.' + this.sub, text: title }); },
    // A part of the part above it: 2.3.1 under 2.3.
    h3: function(title){ var n = this.sections.length + '.' + this.sub + '.' + (++this.deep); this.names['sub:' + title] = n; this.put({ t: 'h3', n: n, text: title }); },
    // Sentences may come with gaps (a false, an empty string) where a plan has nothing to say.
    p: function(){ var s = [].concat.apply([], arguments).filter(Boolean).join(' '); if(s) this.put({ t: 'p', text: s }); },
    bullets: function(items){ items = items.filter(Boolean); if(items.length) this.put({ t: 'ul', items: items }); },
    metrics: function(items){ this.put({ t: 'metrics', items: items }); },
    // pic: from R.picture (a drawn chart) or R.vector (an SVG). It prints as wide as the text, or as tall as pic.maxH (points; 540 if not given).
    fig: function(key, pic, caption){ this.names['fig:' + key] = this.says.fig + ' ' + (++this.n.fig); this.put({ t: 'fig', n: this.n.fig, pic: pic, text: caption }); },
    /* Pictures side by side, n to a row, each with its own words under it: [{ no, pic, title, sub, text }], of which
       only the title has to be there. no is the number it has in a drawing of the same things. */
    cards: function(items, n){ items = items.filter(Boolean); if(items.length) this.put({ t: 'cards', per: n || 2, items: items }); },
    /* cols: [{ head, w, left }], a number's width left out to fit what it holds;
       rows of cells; total: how many rows at the foot are totals. A table with no
       caption has no number either, and stands for the heading above it. more
       carries on the table before, under its number. */
    table: function(key, o){
      var n = !o.caption ? 0 : o.more ? this.n.tab : ++this.n.tab;
      if(n) this.names['tab:' + key] = this.says.tab + ' ' + n;
      this.put({ t: 'table', n: n, text: o.caption ? o.caption + (o.more ? ' (' + this.says.more + ')' : '') : '', more: !!o.more, cols: o.cols, rows: o.rows, total: o.total || 0, note: o.note || '' });
    },
    // Inputs and their values, two columns under the heading that names them.
    pairs: function(rows){ this.put({ t: 'pairs', rows: rows.filter(Boolean) }); },
    math: function(key){ var e = this.eq[key]; if(!e) throw new Error('No formula ' + key); this.put({ t: 'eq', n: ++this.n.eq, eq: e }); },
    where: function(rows){ var eq = this.eq; this.put({ t: 'where', rows: rows.filter(Boolean).map(function(r){ if(!eq['s_' + r[0]]) throw new Error('No symbol ' + r[0]); return [eq['s_' + r[0]], r[1]]; }) }); },
    // text: who, *what*, which edition; url: where it can be read.
    source: function(key, text, url){ this.refs[key] = { text: text, url: url || '' }; },
    // The sources cited so far take their numbers in the order the report cites them, and the list of them is written.
    references: function(){
      var me = this, look = function(v){
        if(typeof v === 'string') v.replace(/\{ref:([^}]+)\}/g, function(_, ks){ ks.split(',').forEach(function(k){ if(!me.refs[k]) throw new Error('No source is called ' + k); if(me.cited.indexOf(k) < 0) me.cited.push(k); }); });
        else if(Array.isArray(v)) v.forEach(look);
        else if(v && typeof v === 'object' && !v.svg && !v.src) Object.keys(v).forEach(function(k){ look(v[k]); });
      };
      look(this.sections);
      if(!this.cited.length) return;
      this.section(this.says.refs);
      this.put({ t: 'refs', items: this.cited.map(function(k, i){ return { n: i + 1, text: me.refs[k].text, url: me.refs[k].url }; }) });
    },
    end: function(){
      var names = this.names, cited = this.cited;
      var cite = function(s){ return s.replace(/ ?\{ref:([^}]+)\}/g, function(m, ks){ return (m[0] === ' ' ? '\u00a0' : '') + '[' + numbers(ks.split(',').map(function(k){ return cited.indexOf(k) + 1; })) + ']'; }); };
      var fill = function(v){
        if(typeof v === 'string') return tie(v.indexOf('{') < 0 ? v : cite(v).replace(/\{((?:fig|tab|sec|sub):[^}]+)\}/g, function(_, k){ if(!names[k]) throw new Error('Nothing is called ' + k); return names[k]; }));
        if(Array.isArray(v)) return v.map(fill);
        if(v && typeof v === 'object' && !v.svg && !v.src){ var o = {}; Object.keys(v).forEach(function(k){ o[k] = fill(v[k]); }); return o; }
        return v;
      };
      this.model.sections = fill(this.sections);
      this.model.file = (this.report || this.tool.replace(/\//g, '-') + '-' + this.says.file) + '-' + this.when.file + '.pdf';
      return this.model;
    }
  };

  /* ── The last page, the same words on every report but for the tool's own ── */
  function disclaimer(d, def){
    if(d.model.lang === 'id') return penafian(d, def);
    d.section('Disclaimer');
    d.p('This report was generated automatically by ' + d.model.url + ' on ' + d.when.long + '. It has not been reviewed by the creator of the tool.');
    d.p((def.basis || 'The results follow from the inputs in {sec:Input Data} and from the simplified model described in {sec:Methodology} and {sec:Assumptions}.') + ' The tool and this report are free and are provided as they are. They are general information and are not ' + def.advice + ' advice.');
    [].concat(def.disclaimer).forEach(function(s){ d.p(s); });
    d.p('To the maximum extent permitted by law, Adjie Brotosukmono, the creator of the tool, takes no responsibility and accepts no liability for the results shown by the tool or in this report, or for any loss that comes from relying on them. The person who generated this report is solely responsible for checking its inputs and results, and for any decision made with it.');
    d.p('Rights that the law does not allow to be excluded, including those under the Australian Consumer Law, are not affected. The full terms are at tool.adjiebrotots.com/disclaimer/.');
  }

  function penafian(d, def){
    d.section('Penafian');
    d.p('Laporan ini dibuat secara otomatis oleh ' + d.model.url + ' pada ' + d.when.long + '. Pembuat *tool* tidak memeriksa laporan ini.');
    d.p('Hasil di dalam laporan ini berasal dari *input* pada {sec:Data Input} dan dari model sederhana yang dijelaskan pada {sec:Metodologi} dan {sec:Asumsi}. *Tool* dan laporan ini gratis dan disediakan sebagaimana adanya. Isinya adalah informasi umum, bukan nasihat ' + def.advice + '.');
    [].concat(def.disclaimer).forEach(function(s){ d.p(s); });
    d.p('Sepanjang diperbolehkan oleh hukum, Adjie Brotosukmono selaku pembuat *tool* tidak bertanggung jawab atas hasil yang ditampilkan oleh *tool* maupun laporan ini, atau atas kerugian apa pun yang timbul karena mengandalkannya. Pengguna yang membuat laporan ini bertanggung jawab sepenuhnya atas pemeriksaan *input* dan hasilnya, serta atas setiap keputusan yang diambil berdasarkan laporan ini.');
    d.p('Ketentuan ini tidak mengurangi hak yang menurut hukum tidak dapat dikesampingkan, termasuk hak berdasarkan Undang-Undang Nomor 8 Tahun 1999 tentang Perlindungan Konsumen. Ketentuan lengkapnya ada di tool.adjiebrotots.com/disclaimer/id/.');
  }

  T.compose = function(tool, input, o){
    var def = tools[tool + (o.report ? '#' + o.report : '') + (o.lang === 'id' ? '|id' : '')];
    if(!def) throw new Error('No report is written for ' + tool);
    var d = new Doc(tool, def, o);
    def.write(d, input, o.lang === 'id' ? R.id : R);
    d.references();
    disclaimer(d, def);
    return d.end();
  };
})(window);
