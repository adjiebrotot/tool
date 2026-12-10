/* ──────────────────────────────────────────────────────────────────────────
   Firm style templates: four corporate looks for charts, diagrams and
   single-line diagrams, shared by every tool with a Style template picker.

   A figure paints with roles, never with hex:
     hl    the subject (the series or item the title is about)
     a     its peers (the comparison group)
     base  the context (everything else)
   with *Ink the text colour for a label set in that colour (4.5:1 or more
   on the panel), s1..s5 for equal series in order, seq low to high and div
   negative to positive. Shapes: barR (free end of a bar), boxR and
   boxCorners (TL TR BR BL: r round, s square, c chamfer), cardR.

   Each tool maps these roles onto its own style keys; the ids below
   (engineering, consulting, accounting, utilities) are what a saved file,
   a Share link and an AI link name, so never rename them.
   ────────────────────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';
  var F = {
    engineering: {
      label: 'Engineering firm',
      desc: 'Purple for the subject, turquoise for its peers, grey for the rest, with thin black keylines and boxes cut at one corner. Set in Arial.',
      font: "'Proxima Nova', Arial, sans-serif", fontId: 'arial',
      page: '#EBEBEB', panel: '#FFFFFF', text: '#000000', muted: '#4D4D4D', label: '#4D4D4D',
      grid: '#D9D9D9', axis: '#000000', border: '#000000', borderStrong: '#000000', accent: '#8254FD',
      hl: '#8254FD', a: '#03BFBF', base: '#CCCCCC', hlSoft: '#E6DDFF', aSoft: '#CDF2F2', baseSoft: '#EBEBEB',
      gold: '#FFD41C', teal: '#03BFBF', pos: '#41AC4C', neg: '#E42925',
      hlInk: '#7F52F8', aInk: '#000000', baseInk: '#4D4D4D',
      series: ['#03BFBF', '#0097FF', '#9AD248', '#FF6707', '#FFD41C'],
      seriesInk: ['#000000', '#000000', '#000000', '#000000', '#000000'],
      seq: ['#EBEBEB', '#ABC9DE', '#66A3C2', '#0097FF', '#8254FD'],
      div: ['#E42925', '#F8A200', '#EBEBEB', '#03BFBF', '#0097FF'],
      land: '#CCCCCC', landCtx: '#EBEBEB', node: '#FFFFFF', nodeLine: '#000000',
      barR: 0, boxR: 12, boxCorners: 'rssc', cardR: 0, cardBorder: '#000000',
      titleSize: 18, titleWeight: 700, textOnColour: '#000000'
    },
    consulting: {
      label: 'Consulting firm',
      desc: 'Electric blue for the subject, deep navy for its peers and cool grey for the rest, square everywhere, with light titles in Inter.',
      font: "Inter, 'Helvetica Neue', Arial, sans-serif", fontId: 'inter',
      page: '#F7F7F7', panel: '#FFFFFF', text: '#000000', muted: '#666666', label: '#666666',
      grid: '#E6E6E6', axis: '#000000', border: '#E6E6E6', borderStrong: '#D0D0D0', accent: '#2251FF',
      hl: '#2251FF', a: '#051C2C', base: '#B3B3B3', hlSoft: '#D9E8FC', aSoft: '#E3E6FC', baseSoft: '#F1F1F1',
      gold: '#E6A0C8', teal: '#00A9F4', pos: '#2251FF', neg: '#D51F31',
      hlInk: '#2251FF', aInk: '#051C2C', baseInk: '#666666',
      series: ['#051C2C', '#2251FF', '#00A9F4', '#AAE6F0', '#E6A0C8'],
      seriesInk: ['#051C2C', '#2251FF', '#007AB0', '#58787D', '#936680'],
      seq: ['#E3E6FC', '#AAE6F0', '#00A9F4', '#2251FF', '#051C2C'],
      div: ['#D51F31', '#E6A0C8', '#E6E6E6', '#00A9F4', '#2251FF'],
      land: '#D0D0D0', landCtx: '#F1F1F1', node: '#F7F7F7', nodeLine: '#D0D0D0',
      barR: 0, boxR: 0, boxCorners: 'ssss', cardR: 0, cardBorder: '#E6E6E6',
      titleSize: 23, titleWeight: 300, textOnColour: '#FFFFFF'
    },
    accounting: {
      label: 'Accounting firm',
      desc: 'One teal-blue accent for the subject, charcoal for its peers and warm grey for the rest, with a pastel green third colour and softly rounded boxes. Set in Open Sans.',
      font: "'Open Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif", fontId: 'opensans',
      page: '#FFFFFF', panel: '#FFFFFF', text: '#000000', muted: '#53565A', label: '#53565A',
      grid: '#EDEDED', axis: '#707070', border: '#D0D0CE', borderStrong: '#707070', accent: '#007CB0',
      hl: '#007CB0', a: '#53565A', base: '#D0D0CE', hlSoft: '#D6EAF3', aSoft: '#E4E4E3', baseSoft: '#EDEDED',
      gold: '#C4E9AD', teal: '#0076A8', pos: '#007CB0', neg: '#D23939',
      hlInk: '#007CB0', aInk: '#53565A', baseInk: '#53565A',
      series: ['#53565A', '#7FBED8', '#C4E9AD', '#000000', '#D0D0CE'],
      seriesInk: ['#53565A', '#517A8A', '#66795A', '#000000', '#747473'],
      seq: ['#EDEDED', '#C4E9AD', '#7FBED8', '#007CB0', '#004E6F'],
      div: ['#D23939', '#EDB0B0', '#EDEDED', '#7FBED8', '#007CB0'],
      land: '#D0D0CE', landCtx: '#EDEDED', node: '#FFFFFF', nodeLine: '#D0D0CE',
      barR: 0, boxR: 8, boxCorners: 'rrrr', cardR: 0, cardBorder: '#D0D0CE', cardTopRule: '#007CB0',
      titleSize: 19, titleWeight: 700, textOnColour: '#FFFFFF'
    },
    utilities: {
      label: 'Utilities firm',
      desc: 'One orange hero against deep purple and neutrals, orange tints for steps, and generous rounding. Set in Poppins.',
      font: 'Poppins, Inter, Arial, sans-serif', fontId: 'poppins',
      page: '#F7F5F0', panel: '#FFFFFF', text: '#414042', muted: '#58595B', label: '#58595B',
      grid: '#E2DFDB', axis: '#58595B', border: '#E2DFDB', borderStrong: '#D1D3D4', accent: '#D76B00',
      hl: '#D76B00', a: '#2B0D55', base: '#D1D3D4', hlSoft: '#FDE4D3', aSoft: '#E4DEEE', baseSoft: '#F7F5F0',
      gold: '#F2CB89', teal: '#005E66', pos: '#005E66', neg: '#D76B00',
      hlInk: '#B55A00', aInk: '#2B0D55', baseInk: '#58595B',
      series: ['#2B0D55', '#7C9AA1', '#005E66', '#F2CB89', '#D1D3D4'],
      seriesInk: ['#2B0D55', '#61787E', '#005E66', '#88724D', '#717272'],
      seq: ['#FDE4D3', '#FBC9A6', '#F8AD7A', '#F47721', '#D76B00'],
      div: ['#2B0D55', '#9C8BB5', '#E2DFDB', '#F8AD7A', '#D76B00'],
      land: '#E2DFDB', landCtx: '#F7F5F0', node: '#FEF8F4', nodeLine: '#FBC9A6',
      barR: 4, boxR: 16, boxCorners: 'rrrr', cardR: 24, cardBorder: '',
      titleSize: 20, titleWeight: 600, textOnColour: '#FFFFFF'
    }
  };
  var IDS = ['engineering', 'consulting', 'accounting', 'utilities'];
  /* A firm's colours for N things in a row, subject first: hl, a, then the
     equal series that are neither, so the first two read as subject and peers. */
  function palette(id, n) {
    var f = F[id]; if (!f) return [];
    var out = [f.hl, f.a];
    f.series.forEach(function (c) { if (out.indexOf(c) < 0) out.push(c); });
    if (out.indexOf(f.gold) < 0) out.push(f.gold);
    if (out.indexOf(f.teal) < 0) out.push(f.teal);
    out.push(f.base);
    return n ? out.slice(0, n) : out;
  }
  /* An SVG path for a w×h box at x,y with corners c (TL TR BR BL: r round,
     s square, c chamfer) of size r. */
  function cornerPath(c, x, y, w, h, r) {
    c = String(c || 'rrrr').split('');
    r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    function k(i) { return r ? c[i] || 'r' : 's'; }
    var p = 'M' + (x + (k(0) !== 's' ? r : 0)) + ',' + y;
    p += 'L' + (x + w - (k(1) !== 's' ? r : 0)) + ',' + y;
    if (k(1) === 'r') p += 'A' + r + ',' + r + ' 0 0 1 ' + (x + w) + ',' + (y + r); else if (k(1) === 'c') p += 'L' + (x + w) + ',' + (y + r);
    p += 'L' + (x + w) + ',' + (y + h - (k(2) !== 's' ? r : 0));
    if (k(2) === 'r') p += 'A' + r + ',' + r + ' 0 0 1 ' + (x + w - r) + ',' + (y + h); else if (k(2) === 'c') p += 'L' + (x + w - r) + ',' + (y + h);
    p += 'L' + (x + (k(3) !== 's' ? r : 0)) + ',' + (y + h);
    if (k(3) === 'r') p += 'A' + r + ',' + r + ' 0 0 1 ' + x + ',' + (y + h - r); else if (k(3) === 'c') p += 'L' + x + ',' + (y + h - r);
    p += 'L' + x + ',' + (y + (k(0) !== 's' ? r : 0));
    if (k(0) === 'r') p += 'A' + r + ',' + r + ' 0 0 1 ' + (x + r) + ',' + y; else if (k(0) === 'c') p += 'L' + (x + r) + ',' + y;
    return p + 'Z';
  }
  /* The same with a firm's own corners and, unless r is given, its box radius. */
  function boxPath(id, x, y, w, h, r) {
    var f = F[id] || {};
    return cornerPath(f.boxCorners, x, y, w, h, r == null ? f.boxR : r);
  }

  /* ── On a page: the site's colour tokens in a firm's values ──
     A tool whose charts and diagrams read the site's tokens (--text, --line-a,
     --chart-grid ...) binds its Style select once:
         FirmStyles.bind(select)
     and reads its colours through FirmStyles.cs(kind) instead of the body,
     and its series through SharedPalette.neutral(FirmStyles.scope(kind)).
     The select's value 'brotools' (or any value not a firm) leaves every
     token as the page has it, day or night, so nothing changes until a firm
     is picked. kind 'chart' makes the peers' colour the second series;
     'sld' keeps an amber for warnings and reactive power, and a red for an
     overload where the firm's loss colour is its subject colour. */
  var POS_INK = { engineering: '#2E7D35' };
  var SLD_WARN = { engineering: '#F8A200' };
  function siteTokens(id, kind) {
    var f = F[id]; if (!f) return null;
    var rest = f.series.filter(function (c) { return c !== f.hl && c !== f.a; });
    var neg = kind === 'sld' && f.neg === f.hl ? '#C62828' : f.neg;
    return {
      '--text': f.text, '--muted': f.muted, '--panel': f.panel, '--panel-raised': f.panel, '--bg': f.page,
      '--card-bg': f.panel, '--input-bg': f.baseSoft, '--bg-subtle': f.baseSoft,
      '--border': f.border === '#000000' ? f.grid : f.border, '--ink-line': f.axis,
      '--chart-grid': f.grid, '--chart-text': f.label, '--accent': f.accent, '--accent-strong': f.hlInk,
      '--accent2': f.a, '--accent3': rest[0], '--text-inv': '#FFFFFF',
      '--line-a': f.hl, '--gold': kind === 'sld' ? (SLD_WARN[id] || f.gold) : f.a,
      '--line-b': f.a, '--line-c': rest[0], '--line-d': rest[1], '--line-e': rest[2],
      '--negative': neg, '--negative-em': neg === f.hl ? f.hlInk : neg,
      '--positive': f.pos, '--positive-em': POS_INK[id] || f.pos
    };
  }
  var bound = null, applied = null, scopes = {}, origFont = null;
  function current() {
    var v = bound && bound.value;
    return v && F[v] ? v : 'brotools';
  }
  function paintScope(el, kind, id) {
    var t = siteTokens(id, kind), old = el._firmKeys || [];
    old.forEach(function (k) { el.style.removeProperty(k); });
    el._firmKeys = t ? Object.keys(t) : [];
    if (t) el._firmKeys.forEach(function (k) { el.style.setProperty(k, t[k]); });
  }
  function sync() {
    var id = current();
    if (id === applied) return id;
    applied = id;
    Object.keys(scopes).forEach(function (k) { paintScope(scopes[k], k, id); });
    if (typeof document !== 'undefined') {
      var h = document.documentElement;
      if (F[id]) h.setAttribute('data-firm', id); else h.removeAttribute('data-firm');
    }
    return id;
  }
  function scope(kind) {
    kind = kind || 'chart';
    if (typeof document === 'undefined' || !document.body) return null;
    var el = scopes[kind];
    if (!el || !el.isConnected) {
      el = scopes[kind] = document.createElement('span');
      el.hidden = true; el.setAttribute('data-firm-scope', kind); el.setAttribute('aria-hidden', 'true');
      document.body.appendChild(el);
      paintScope(el, kind, sync());
    } else sync();
    return el;
  }
  function cs(kind) { var el = scope(kind); return getComputedStyle(el || document.body); }
  function font() { var id = sync(); return F[id] ? F[id].font : null; }
  // Chart.js draws in its default family; a firm sets its own and brotools puts the default back.
  function chartFont(Chart) {
    if (!Chart || !Chart.defaults || !Chart.defaults.font) return;
    if (origFont == null) origFont = Chart.defaults.font.family;
    Chart.defaults.font.family = font() || origFont;
  }
  // The fonts a firm draws in, loaded before a canvas is painted (a PNG, a GIF frame).
  function fontsReady() {
    var f = font();
    if (!f || typeof document === 'undefined' || !document.fonts || !document.fonts.load) return Promise.resolve();
    var fam = f.split(',')[0].trim();
    return Promise.all(['400', '500', '600', '700'].map(function (w) { return document.fonts.load(w + ' 12px ' + fam); })).catch(function () {});
  }
  function bind(el) { bound = el || null; applied = null; sync(); return current(); }
  root.FirmStyles = { ids: IDS, get: function (id) { return F[id] || null; }, all: F, palette: palette, boxPath: boxPath, cornerPath: cornerPath,
    siteTokens: siteTokens, bind: bind, current: current, sync: sync, scope: scope, cs: cs, font: font, chartFont: chartFont, fontsReady: fontsReady };
})(typeof window !== 'undefined' ? window : globalThis);
