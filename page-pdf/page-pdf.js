/* ──────────────────────────────────────────────────────────────────────────
   PagePDF: pages laid out in the browser, written down as a real PDF

   The browser has already set the page: every word, rule, picture and formula
   has its place. This file reads those places off the laid-out elements and
   writes the same page as PDF objects, so the file is made here and handed to
   the reader, with no print dialog in between:

     text      real text in the typeface it was measured in, embedded with only
               the characters used, so it can be selected, searched and copied
     drawings  SVG (Mermaid, KaTeX, MathJax, Verovio, the drawing sheets) as
               vector paths, never a picture of them
     pictures  a JPEG as it is, anything else without loss, once per file
     links     web links and links inside the document, and bookmarks

       var pdf = PagePDF.open({ title, author, lang });
       await pdf.dress(root);             // the typefaces, before the pages are measured
       await pdf.add(pages, { w, h });    // elements, one a page; the paper in points
       pdf.outline([{ title, level, id }]);
       var out = await pdf.finish();      // { blob, pages, missing }

       PagePDF.sheets([{ svg, w, h, pad }], { title })   // SVG text, the paper in mm: the whole job

   DM Sans and DM Mono come from fonts/ here. A character they do not have is
   looked for in the Noto family (Fontsource on jsDelivr), only the slices the
   document needs; scripts whose letters change shape (Arabic, Hindi, Khmer…)
   go through HarfBuzz. An emoji, or a character no typeface here has, is drawn
   as the browser draws it, with its text kept underneath for copy and search.
   ────────────────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';
  const HERE = (document.currentScript && document.currentScript.src || '').replace(/page-pdf\.js(\?.*)?$/, '');
  const CDN = 'https://cdn.jsdelivr.net/npm/';
  const HARFBUZZ = CDN + 'harfbuzzjs@1.6.4/dist/index.mjs';
  const KATEX = CDN + 'katex@0.16.9/dist/fonts/';
  const PT = 0.75;                                   // a CSS pixel in points

  const netError = what => { const e = new Error(what + ' did not load.'); e.net = true; return e; };
  const tick = () => new Promise(r => setTimeout(r));
  async function bytes(url, opts) {
    let r;
    try { r = await fetch(url, opts); } catch (e) { throw netError(url); }
    if (!r.ok) throw netError(url);
    return new Uint8Array(await r.arrayBuffer());
  }
  const through = async (u8, stream) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer());
  const latin = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  const hex4 = n => (n + 0x10000).toString(16).slice(1);
  const utf16 = s => { let h = ''; for (let i = 0; i < s.length; i++) h += hex4(s.charCodeAt(i)); return h; };
  const say = s => '<feff' + utf16(String(s)) + '>';
  const name = s => '/' + String(s).replace(/[^A-Za-z0-9+_.-]/g, '');
  const num = (n, d = 3) => { const s = n.toFixed(d); return d ? s.replace(/\.?0+$/, '').replace(/^-0$/, '0') : s; };
  const nums = (a, d) => a.map(n => num(n, d)).join(' ');

  /* ── Matrices: [a b c d e f], as SVG and PDF write them ── */
  const I = [1, 0, 0, 1, 0, 0];
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const size = m => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
  const mat = d => [d.a, d.b, d.c, d.d, d.e, d.f];

  /* ══ Typefaces ══════════════════════════════════════════════════════════ */

  /* A TrueType file: which glyph a character is, how wide it stands, and a
     copy of the file with only the glyphs asked for. */
  class Sfnt {
    constructor(u8) {
      this.u8 = u8; this.v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      this.t = {};
      for (let i = 0, n = this.v.getUint16(4); i < n; i++) {
        const o = 12 + i * 16;
        this.t[String.fromCharCode(...u8.subarray(o, o + 4))] = { at: this.v.getUint32(o + 8), len: this.v.getUint32(o + 12) };
      }
      const v = this.v, t = this.t;
      if (!t.glyf || !t.loca || !t.cmap) throw new Error('not a TrueType file');
      this.em = v.getUint16(t.head.at + 18);
      this.box = [36, 38, 40, 42].map(o => v.getInt16(t.head.at + o));
      this.long = v.getInt16(t.head.at + 50);
      this.asc = v.getInt16(t.hhea.at + 4); this.desc = v.getInt16(t.hhea.at + 6);
      this.nh = v.getUint16(t.hhea.at + 34);
      this.n = v.getUint16(t.maxp.at + 4);
      this.under = t.post ? [v.getInt16(t.post.at + 8) / this.em, v.getInt16(t.post.at + 10) / this.em] : [-0.1, 0.05];
      this.ps = this.nameOf(6) || 'Font';
      this.map = new Map(); this.cmap();
    }
    nameOf(id) {
      const v = this.v, a = this.t.name && this.t.name.at;
      if (!a) return '';
      for (let i = 0, n = v.getUint16(a + 2), s = a + v.getUint16(a + 4); i < n; i++) {
        const o = a + 6 + i * 12;
        if (v.getUint16(o + 6) !== id) continue;
        const wide = v.getUint16(o) !== 1, raw = this.u8.subarray(s + v.getUint16(o + 10), s + v.getUint16(o + 10) + v.getUint16(o + 8));
        return String.fromCharCode(...(wide ? raw.filter((x, k) => k % 2) : raw));
      }
      return '';
    }
    cmap() {
      const v = this.v, a = this.t.cmap.at; let best = 0, score = -1;
      for (let i = 0, n = v.getUint16(a + 2); i < n; i++) {
        const p = v.getUint16(a + 4 + i * 8), e = v.getUint16(a + 6 + i * 8), o = a + v.getUint32(a + 8 + i * 8), f = v.getUint16(o);
        const s = f === 12 ? 4 : f === 4 ? (p === 3 && e === 0 ? 1 : 3) : f === 6 ? 0 : -1;
        if (s > score) { score = s; best = o; }
      }
      if (score < 0) return;
      const f = v.getUint16(best), put = (c, g) => { if (g) this.map.set(c, g); };
      if (f === 12) {
        for (let i = 0, n = v.getUint32(best + 12); i < n; i++) {
          const o = best + 16 + i * 12, s = v.getUint32(o), e = v.getUint32(o + 4), g = v.getUint32(o + 8);
          for (let c = s; c <= e; c++) put(c, g + c - s);
        }
      } else if (f === 4) {
        const n = v.getUint16(best + 6) / 2, E = best + 14, S = E + n * 2 + 2, D = S + n * 2, R = D + n * 2;
        for (let i = 0; i < n; i++) {
          const s = v.getUint16(S + i * 2), e = v.getUint16(E + i * 2), d = v.getUint16(D + i * 2), r = v.getUint16(R + i * 2);
          for (let c = s; c <= e && c < 0xFFFF; c++) {
            if (!r) { put(c, (c + d) & 0xFFFF); continue; }
            const g = v.getUint16(R + i * 2 + r + (c - s) * 2);
            if (g) put(c, (g + d) & 0xFFFF);
          }
        }
      } else for (let i = 0, s = v.getUint16(best + 6), n = v.getUint16(best + 8); i < n; i++) put(s + i, v.getUint16(best + 10 + i * 2));
    }
    adv(g) { return this.v.getUint16(this.t.hmtx.at + Math.min(g, this.nh - 1) * 4) / this.em; }
    lsb(g) { const h = this.t.hmtx.at; return g < this.nh ? this.v.getInt16(h + g * 4 + 2) : this.v.getInt16(h + this.nh * 4 + (g - this.nh) * 2); }
    glyph(g) {
      const l = this.t.loca.at, o = i => this.long ? this.v.getUint32(l + i * 4) : this.v.getUint16(l + i * 2) * 2;
      return g < this.n ? this.u8.subarray(this.t.glyf.at + o(g), this.t.glyf.at + o(g + 1)) : new Uint8Array(0);
    }
    // gids: the glyphs to keep, in their new order (0 first). Parts of composite glyphs are added after them.
    subset(gids) {
      const order = gids.slice(), to = new Map(order.map((g, i) => [g, i])), out = [];
      for (let i = 0; i < order.length; i++) {
        let g = this.glyph(order[i]).slice();
        if (g.length > 10) {
          const v = new DataView(g.buffer);
          if (v.getInt16(0) < 0) {
            for (let o = 10, more = true; more;) {
              const f = v.getUint16(o), c = v.getUint16(o + 2);
              if (!to.has(c)) { to.set(c, order.length); order.push(c); }
              v.setUint16(o + 2, to.get(c));
              o += 4 + (f & 1 ? 4 : 2) + (f & 8 ? 2 : f & 0x40 ? 4 : f & 0x80 ? 8 : 0);
              more = !!(f & 0x20);
            }
          }
        }
        out.push(g);
      }
      const n = order.length, loca = new DataView(new ArrayBuffer((n + 1) * 4)), hmtx = new DataView(new ArrayBuffer(n * 4));
      let len = 0;
      out.forEach((g, i) => {
        loca.setUint32(i * 4, len); len += g.length + 3 & ~3;
        hmtx.setUint16(i * 4, Math.round(this.adv(order[i]) * this.em)); hmtx.setInt16(i * 4 + 2, this.lsb(order[i]));
      });
      loca.setUint32(n * 4, len);
      const glyf = new Uint8Array(len);
      out.forEach((g, i) => glyf.set(g, loca.getUint32(i * 4)));
      const cut = k => this.u8.slice(this.t[k].at, this.t[k].at + this.t[k].len), set16 = (u, o, x) => new DataView(u.buffer).setUint16(o, x);
      const T = { glyf, head: cut('head'), hhea: cut('hhea'), hmtx: new Uint8Array(hmtx.buffer), loca: new Uint8Array(loca.buffer), maxp: cut('maxp') };
      set16(T.head, 50, 1); set16(T.hhea, 34, n); set16(T.maxp, 4, n);
      ['cvt ', 'fpgm', 'prep'].forEach(k => { if (this.t[k]) T[k] = cut(k); });
      return Sfnt.pack(T);
    }
    static pack(T) {
      const tags = Object.keys(T).sort(), n = tags.length, p = Math.floor(Math.log2(n));
      const u = new Uint8Array(12 + n * 16 + tags.reduce((s, k) => s + (T[k].length + 3 & ~3), 0)), v = new DataView(u.buffer);
      v.setUint32(0, 0x10000); v.setUint16(4, n); v.setUint16(6, 16 << p); v.setUint16(8, p); v.setUint16(10, n * 16 - (16 << p));
      let o = 12 + n * 16;
      tags.forEach((k, i) => {
        u.set(T[k], o);
        let sum = 0;
        for (let j = o; j < o + T[k].length; j += 4) sum = sum + v.getUint32(j) >>> 0;
        for (let j = 0; j < 4; j++) u[12 + i * 16 + j] = k.charCodeAt(j);
        v.setUint32(16 + i * 16, sum); v.setUint32(20 + i * 16, o); v.setUint32(24 + i * 16, T[k].length);
        o += T[k].length + 3 & ~3;
      });
      return u;
    }
    // A WOFF file (each table deflated on its own) back to the plain one.
    static async read(u8) {
      const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      if (v.getUint32(0) !== 0x774F4646) return new Sfnt(u8);
      const T = {};
      for (let i = 0, n = v.getUint16(12); i < n; i++) {
        const o = 44 + i * 20, a = v.getUint32(o + 4), c = v.getUint32(o + 8), full = v.getUint32(o + 12), raw = u8.subarray(a, a + c);
        T[String.fromCharCode(...u8.subarray(o, o + 4))] = c < full ? await through(raw, new DecompressionStream('deflate')) : raw.slice();
      }
      return new Sfnt(Sfnt.pack(T));
    }
  }

  /* A family under the name the laid-out page asks for it by (PP-…, so it never
     mixes with the reader's own copy), its faces, and what each one covers. */
  const families = new Map();
  const files = new Map();                          // url → promise of its Sfnt, kept between two PDFs
  const file = url => {
    if (!files.has(url)) { const p = bytes(url).then(Sfnt.read); files.set(url, p); p.catch(() => files.delete(url)); }
    return files.get(url);
  };
  function family(id) {
    if (!families.has(id)) families.set(id, { id, css: /^KaTeX_/.test(id) ? id : 'PP-' + id.replace(/ /g, '-'), faces: [] });
    return families.get(id);
  }
  const byCss = css => { for (const f of families.values()) if (f.css.toLowerCase() === css.toLowerCase()) return f; return null; };
  const urange = r => r ? r.split(',').map(x => { const [a, b] = x.trim().slice(2).split('-'); return [parseInt(a, 16), parseInt(b || a, 16)]; }) : null;
  const inRange = (r, c) => !r || r.some(p => c >= p[0] && c <= p[1]);

  async function face(fam, url, o) {
    const had = fam.faces.find(f => f.url === url);
    if (had) return had;
    const f = Object.assign({ url, family: fam, lo: 1, hi: 1000, italic: false, range: null }, o, { font: await file(url) });
    if (fam.faces.some(x => x.url === url)) return fam.faces.find(x => x.url === url);
    if (!o.page) {                                  // KaTeX's own are on the page already
      f.data = { family: fam.css, buffer: f.font.u8, desc: { weight: f.lo + ' ' + f.hi, style: f.italic ? 'italic' : 'normal', unicodeRange: o.uni || 'U+0-10FFFF' } };
      await wear(document, f);
    }
    fam.faces.push(f);
    return f;
  }
  async function wear(doc, f) {
    const F = doc.defaultView.FontFace, ff = new F(f.data.family, f.data.buffer, f.data.desc);
    await ff.load();
    doc.fonts.add(ff);
  }

  const DM = {
    'DM Sans': [['dm-sans-400', 1, 500], ['dm-sans-600', 501, 650], ['dm-sans-700', 651, 750], ['dm-sans-800', 751, 1000], ['dm-sans-400i', 1, 550, 1], ['dm-sans-700i', 551, 1000, 1]],
    'DM Mono': [['dm-mono-400', 1, 450], ['dm-mono-500', 451, 1000], ['dm-mono-400i', 1, 1000, 1]]
  };
  const KATEX_FACES = { AMS: 'R', Caligraphic: 'RB', Fraktur: 'RB', Main: 'RBIJ', Math: 'IJ', SansSerif: 'RBI', Script: 'R', Size1: 'R', Size2: 'R', Size3: 'R', Size4: 'R', Typewriter: 'R' };
  /* A typeface of the reader's computer cannot be read from a page, so the free one
     cut to the same widths stands in, and the page is measured in it from the start. */
  const TWIN = { arial: 'arimo', helvetica: 'arimo', 'helvetica neue': 'arimo', 'liberation sans': 'arimo', 'sans-serif': 'arimo', 'times new roman': 'tinos', times: 'tinos', serif: 'tinos',
    'courier new': 'cousine', courier: 'cousine', monospace: 'cousine', calibri: 'carlito', carlito: 'carlito', verdana: 'dejavu-sans', geneva: 'dejavu-sans', 'dejavu sans': 'dejavu-sans',
    inter: 'inter', 'open sans': 'open-sans', poppins: 'poppins', caveat: 'caveat' };
  const ALWAYS = /^(arial|helvetica|sans-serif|times|times new roman|serif|courier|courier new|monospace|inter|open sans|poppins|caveat)$/;

  const SCRIPTS = [['Arabic', 'noto-sans-arabic'], ['Hebrew', 'noto-sans-hebrew'], ['Devanagari', 'noto-sans-devanagari'], ['Bengali', 'noto-sans-bengali'], ['Gurmukhi', 'noto-sans-gurmukhi'], ['Gujarati', 'noto-sans-gujarati'],
    ['Oriya', 'noto-sans-oriya'], ['Tamil', 'noto-sans-tamil'], ['Telugu', 'noto-sans-telugu'], ['Kannada', 'noto-sans-kannada'], ['Malayalam', 'noto-sans-malayalam'], ['Sinhala', 'noto-sans-sinhala'], ['Thai', 'noto-sans-thai'],
    ['Lao', 'noto-sans-lao'], ['Khmer', 'noto-sans-khmer'], ['Myanmar', 'noto-sans-myanmar'], ['Tibetan', 'noto-serif-tibetan'], ['Georgian', 'noto-sans-georgian'], ['Armenian', 'noto-sans-armenian'], ['Ethiopic', 'noto-sans-ethiopic'],
    ['Thaana', 'noto-sans-thaana'], ['Syriac', 'noto-sans-syriac'], ['Mongolian', 'noto-sans-mongolian'], ['Cherokee', 'noto-sans-cherokee'], ['Canadian_Aboriginal', 'noto-sans-canadian-aboriginal'],
    ['Hangul', 'noto-sans-kr'], ['Hiragana', 'noto-sans-jp'], ['Katakana', 'noto-sans-jp'], ['Bopomofo', 'noto-sans-tc']].map(([s, p]) => [new RegExp('\\p{Script=' + s + '}', 'u'), p]);
  const HAN = /\p{Script=Han}|[\u3000-\u303F\uFF00-\uFFEF]/u;
  const SYMBOLS = ['noto-sans', 'noto-sans-math', 'noto-sans-symbols', 'noto-sans-symbols-2'];
  const SHAPED = /[\p{M}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}\p{Script=Mongolian}]/u;
  const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u;
  const EMOJI = /(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F)\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)/gu;
  const UNSEEN = /[\u00AD\u200B-\u200F\u2028-\u202E\u2060-\u2064\uFE00-\uFE0F\uFEFF]/;
  const CJK = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}\\p{Script=Bopomofo}\\u3000-\\u303F\\uFF00-\\uFFEF';
  // Words, the spaces between them, and each Chinese or Japanese character on its own (a line can break after any of them).
  const TOKEN = new RegExp('\\s+|[' + CJK + ']|[^\\s' + CJK + ']+', 'gu');

  const sheets = new Map();                         // a Fontsource style sheet, read once
  function slices(pkg, w, italic) {
    const url = CDN + '@fontsource/' + pkg + '@5/' + w + (italic ? '-italic' : '') + '.css';
    if (!sheets.has(url)) {
      const p = fetch(url).then(r => r.ok ? r.text() : r.status === 404 ? '' : Promise.reject(netError(url)), () => Promise.reject(netError(url))).then(css =>
        (css.match(/@font-face\s*\{[^}]*\}/g) || []).map(b => ({ url: new URL((/url\(([^)]+\.woff)\)/.exec(b) || [])[1], url).href, uni: (/unicode-range:\s*([^;}]+)/.exec(b) || [])[1] || '' })).map(s => Object.assign(s, { range: urange(s.uni) })));
      sheets.set(url, p); p.catch(() => sheets.delete(url));
    }
    return sheets.get(url);
  }
  // The slices of a family that hold these characters; what it does not have is left in the set.
  async function borrow(pkg, bold, italic, want) {
    const fam = family(pkg);
    let list = await slices(pkg, bold ? 700 : 400, italic), lo = bold ? 551 : 1, hi = bold ? 1000 : 550;
    if (bold && !list.length) { list = await slices(pkg, 400, italic); lo = 1; hi = 1000; }
    if (bold && lo > 1 && !(await slices(pkg, 400, italic)).length) lo = 1;
    if (!bold && !(await slices(pkg, 700, italic)).length) hi = 1000;
    await Promise.all(list.filter(s => [...want].some(c => inRange(s.range, c))).map(async s => {
      const f = await face(fam, s.url, { lo, hi, italic, range: s.range, uni: s.uni });
      for (const c of [...want]) if (inRange(s.range, c) && f.font.map.has(c)) want.delete(c);
    }));
    return fam;
  }
  let harfbuzz = null;
  const shaper = () => harfbuzz || (harfbuzz = import(HARFBUZZ).catch(() => { harfbuzz = null; return null; }));

  let ruler = null;
  function installed(f) {
    ruler = ruler || document.createElement('canvas').getContext('2d');
    return ['monospace', 'serif'].some(g => { ruler.font = '72px ' + g; const a = ruler.measureText('mWli10@').width; ruler.font = '72px "' + f + '", ' + g; return ruler.measureText('mWli10@').width !== a; });
  }
  const listed = css => (css.match(/"[^"]*"|'[^']*'|[^,]+/g) || []).map(s => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);

  /* ══ The file ═══════════════════════════════════════════════════════════ */

  class Out {
    constructor() { this.objs = [null]; this.wait = []; }
    ref() { this.objs.push(null); return this.objs.length - 1; }
    set(id, body, data) { this.objs[id] = { body, data }; return id; }
    add(body, data) { return this.set(this.ref(), body, data); }
    stream(body, data, id) {
      id = id || this.ref();
      const u8 = typeof data === 'string' ? latin(data) : data;
      const done = typeof CompressionStream === 'undefined' || u8.length < 60
        ? Promise.resolve(this.set(id, '<<' + body + '/Length ' + u8.length + '>>', u8))
        : through(u8, new CompressionStream('deflate')).then(z => this.set(id, '<<' + body + '/Filter/FlateDecode/Length ' + z.length + '>>', z));
      this.wait.push(done);
      return id;
    }
    async blob(root, info) {
      await Promise.all(this.wait);
      const parts = [], off = [0]; let n = 0;
      const put = x => { const u = typeof x === 'string' ? latin(x) : x; parts.push(u); n += u.length; };
      put('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n');
      for (let i = 1; i < this.objs.length; i++) {
        off.push(n);
        const o = this.objs[i] || { body: 'null' };
        put(i + ' 0 obj\n' + o.body);
        if (o.data) { put('\nstream\n'); put(o.data); put('\nendstream'); }
        put('\nendobj\n');
      }
      const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => (b + 256).toString(16).slice(1)).join(''), x = n;
      put('xref\n0 ' + this.objs.length + '\n0000000000 65535 f \n' + off.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join(''));
      put('trailer\n<</Size ' + this.objs.length + '/Root ' + root + ' 0 R/Info ' + info + ' 0 R/ID[<' + id + '><' + id + '>]>>\nstartxref\n' + x + '\n%%EOF\n');
      return new Blob(parts, { type: 'application/pdf' });
    }
  }

  /* A face as the file uses it. A code stands for a glyph and the text it is read
     as, so a ligature copies as its letters and one glyph can read two ways. */
  class Used {
    constructor(f, i) { this.f = f; this.name = 'F' + i; this.codes = new Map(); this.list = []; }
    code(gid, text) {
      text = text || '\u200B';                       // part of a letter that another glyph already spells
      const k = gid + ' ' + text; let c = this.codes.get(k);
      if (!c) { this.list.push([gid, text]); c = this.list.length; this.codes.set(k, c); }
      return c;
    }
    write(out, id) {
      const s = this.f.font, gids = [0], to = new Map([[0, 0]]);
      this.list.forEach(([g]) => { if (!to.has(g)) { to.set(g, gids.length); gids.push(g); } });
      const map = new Uint8Array(2 + this.list.length * 2);
      this.list.forEach(([g], i) => { const n = to.get(g); map[2 + i * 2] = n >> 8; map[3 + i * 2] = n & 255; });
      const tag = Array.from({ length: 6 }, (_, i) => String.fromCharCode(65 + (gids.length * (i + 7) + gids[gids.length - 1] * (i + 3)) % 26)).join('');
      const base = name(tag + '+' + s.ps), k = 1000 / s.em, data = s.subset(gids);
      const fileId = out.stream('/Length1 ' + data.length, data);
      const desc = out.add('<</Type/FontDescriptor/FontName' + base + '/Flags 4/FontBBox[' + s.box.map(x => Math.round(x * k)).join(' ') + ']/ItalicAngle ' + (this.f.italic ? -10 : 0) + '/Ascent ' + Math.round(s.asc * k) + '/Descent ' + Math.round(s.desc * k) + '/CapHeight ' + Math.round(s.asc * k * 0.72) + '/StemV 80/FontFile2 ' + fileId + ' 0 R>>');
      const sub = out.add('<</Type/Font/Subtype/CIDFontType2/BaseFont' + base + '/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor ' + desc + ' 0 R/W[1[' + this.list.map(([g]) => num(s.adv(g) * 1000, 1)).join(' ') + ']]/CIDToGIDMap ' + out.stream('', map) + ' 0 R>>');
      let uni = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo <</Registry (Adobe) /Ordering (UCS) /Supplement 0>> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n';
      const rows = this.list.map(([, t], i) => t ? '<' + hex4(i + 1) + '> <' + utf16(t) + '>' : '').filter(Boolean);
      for (let i = 0; i < rows.length; i += 100) uni += Math.min(100, rows.length - i) + ' beginbfchar\n' + rows.slice(i, i + 100).join('\n') + '\nendbfchar\n';
      uni += 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';
      out.set(id, '<</Type/Font/Subtype/Type0/BaseFont' + base + '/Encoding/Identity-H/DescendantFonts[' + sub + ' 0 R]/ToUnicode ' + out.stream('', uni) + ' 0 R>>');
    }
  }

  /* ── Colours ── */
  const seen = new Map();
  let dot = null;
  function rgba(s) {
    let c = seen.get(s);
    if (c) return c;
    const m = /^rgba?\(([^)]+)\)$/.exec(s);
    if (m) { const p = m[1].split(/[\s,/]+/).map(parseFloat); c = [p[0] / 255, p[1] / 255, p[2] / 255, p.length > 3 ? p[3] : 1]; }
    else if (!s || s === 'none' || s === 'transparent') c = [0, 0, 0, 0];
    else {
      if (!dot) { const k = document.createElement('canvas'); k.width = k.height = 1; dot = k.getContext('2d', { willReadFrequently: true }); }
      dot.clearRect(0, 0, 1, 1); dot.fillStyle = '#000'; dot.fillStyle = s; dot.fillRect(0, 0, 1, 1);
      const d = dot.getImageData(0, 0, 1, 1).data; c = [d[0] / 255, d[1] / 255, d[2] / 255, d[3] / 255];
    }
    seen.set(s, c);
    return c;
  }
  const px = s => parseFloat(s) || 0;

  /* ── Shapes: a path as absolute moves, lines and curves ── */
  const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
  function path(d) {
    const out = [], re = /([MLHVCSQTAZ])|([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/gi;
    let m, cmd = '', x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, last = '', args = [];
    const quad = (x1, y1, x2, y2) => { out.push(['C', x + (x1 - x) * 2 / 3, y + (y1 - y) * 2 / 3, x2 + (x1 - x2) * 2 / 3, y2 + (y1 - y2) * 2 / 3, x2, y2]); cx = x1; cy = y1; x = x2; y = y2; };
    const run = () => {
      const C = cmd.toUpperCase(), r = cmd !== C, a = args, X = r ? x : 0, Y = r ? y : 0;
      args = [];
      if (C === 'M') { x = X + a[0]; y = Y + a[1]; sx = x; sy = y; out.push(['M', x, y]); cmd = r ? 'l' : 'L'; }
      else if (C === 'L') { x = X + a[0]; y = Y + a[1]; out.push(['L', x, y]); }
      else if (C === 'H') { x = X + a[0]; out.push(['L', x, y]); }
      else if (C === 'V') { y = Y + a[0]; out.push(['L', x, y]); }
      else if (C === 'C') { out.push(['C', X + a[0], Y + a[1], X + a[2], Y + a[3], X + a[4], Y + a[5]]); cx = X + a[2]; cy = Y + a[3]; x = X + a[4]; y = Y + a[5]; }
      else if (C === 'S') { const q = /[CS]/.test(last); out.push(['C', q ? 2 * x - cx : x, q ? 2 * y - cy : y, X + a[0], Y + a[1], X + a[2], Y + a[3]]); cx = X + a[0]; cy = Y + a[1]; x = X + a[2]; y = Y + a[3]; }
      else if (C === 'Q') quad(X + a[0], Y + a[1], X + a[2], Y + a[3]);
      else if (C === 'T') { const q = /[QT]/.test(last); quad(q ? 2 * x - cx : x, q ? 2 * y - cy : y, X + a[0], Y + a[1]); }
      else if (C === 'A') { arc(out, x, y, a, X + a[5], Y + a[6]); x = X + a[5]; y = Y + a[6]; }
      last = C;
    };
    // An arc's two flags may stand against the number after them ("a5 5 0 01 10 10").
    if (/a/i.test(d)) d = d.replace(/([aA])([^a-zA-Z]*)/g, (_, c, rest) => { const n = /\s*,?\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/giy, f = /\s*,?\s*([01])/y, o = []; let i = 0, k = 0; for (;;) { const t = k % 7 === 3 || k % 7 === 4 ? f : n; t.lastIndex = i; const q = t.exec(rest); if (!q) break; o.push(q[1]); i = t.lastIndex; k++; } return c + o.join(' ') + ' '; });
    while ((m = re.exec(d))) {
      if (m[1]) { cmd = m[1]; args = []; if (/z/i.test(cmd)) { out.push(['Z']); x = sx; y = sy; last = 'Z'; } continue; }
      if (!cmd || /z/i.test(cmd)) break;
      args.push(+m[2]);
      if (args.length === ARGS[cmd.toUpperCase()]) run();
    }
    return out;
  }
  function arc(out, x1, y1, a, x2, y2) {
    let rx = Math.abs(a[0]), ry = Math.abs(a[1]);
    if (!rx || !ry || (x1 === x2 && y1 === y2)) { out.push(['L', x2, y2]); return; }
    const f = a[2] * Math.PI / 180, c = Math.cos(f), s = Math.sin(f), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, X = c * dx + s * dy, Y = c * dy - s * dx;
    const k = X * X / (rx * rx) + Y * Y / (ry * ry);
    if (k > 1) { rx *= Math.sqrt(k); ry *= Math.sqrt(k); }
    const q = (a[3] === a[4] ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * Y * Y - ry * ry * X * X) / (rx * rx * Y * Y + ry * ry * X * X)));
    const ux = q * rx * Y / ry, uy = -q * ry * X / rx, cx = c * ux - s * uy + (x1 + x2) / 2, cy = s * ux + c * uy + (y1 + y2) / 2;
    const t1 = Math.atan2((Y - uy) / ry, (X - ux) / rx); let dt = Math.atan2((-Y - uy) / ry, (-X - ux) / rx) - t1;
    if (!a[4] && dt > 0) dt -= 2 * Math.PI; else if (a[4] && dt < 0) dt += 2 * Math.PI;
    const n = Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9), h = dt / n, L = 4 / 3 * Math.tan(h / 4);
    const p = (u, v) => [cx + rx * u * c - ry * v * s, cy + rx * u * s + ry * v * c];
    for (let i = 0; i < n; i++) {
      const A = t1 + i * h, B = A + h, ca = Math.cos(A), sa = Math.sin(A), cb = Math.cos(B), sb = Math.sin(B);
      out.push(['C', ...p(ca - L * sa, sa + L * ca), ...p(cb + L * sb, sb - L * cb), ...p(cb, sb)]);
    }
  }
  const rect = (x, y, w, h) => [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']];
  function round(x, y, w, h, r) {                    // r: [tl, tr, br, bl], each [rx, ry]
    if (r.every(q => q[0] < 0.01 || q[1] < 0.01)) return rect(x, y, w, h);
    const k = 0.4477, [a, b, c, d] = r, s = [['M', x + a[0], y], ['L', x + w - b[0], y]];
    if (b[0]) s.push(['C', x + w - b[0] * k, y, x + w, y + b[1] * k, x + w, y + b[1]]);
    s.push(['L', x + w, y + h - c[1]]);
    if (c[0]) s.push(['C', x + w, y + h - c[1] * k, x + w - c[0] * k, y + h, x + w - c[0], y + h]);
    s.push(['L', x + d[0], y + h]);
    if (d[0]) s.push(['C', x + d[0] * k, y + h, x, y + h - d[1] * k, x, y + h - d[1]]);
    s.push(['L', x, y + a[1]]);
    if (a[0]) s.push(['C', x, y + a[1] * k, x + a[0] * k, y, x + a[0], y]);
    s.push(['Z']);
    return s;
  }
  const ellipse = (x, y, rx, ry) => round(x - rx, y - ry, 2 * rx, 2 * ry, [[rx, ry], [rx, ry], [rx, ry], [rx, ry]]);
  const OP = { M: ' m', L: ' l', C: ' c' };
  function ops(segs, m, d) {
    let s = '';
    for (const g of segs) {
      if (g[0] === 'Z') { s += 'h\n'; continue; }
      for (let i = 1; i < g.length; i += 2) { const p = m ? at(m, g[i], g[i + 1]) : [g[i], g[i + 1]]; s += (i > 1 ? ' ' : '') + num(p[0], d) + ' ' + num(p[1], d); }
      s += OP[g[0]] + '\n';
    }
    return s;
  }
  const digits = m => { const s = size(m); return s > 20 ? 5 : s > 2 ? 4 : s > 0.2 ? 3 : s > 0.02 ? 2 : 1; };

  /* ══ A page ═════════════════════════════════════════════════════════════ */

  const SKIP = /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|TITLE|HEAD|LINK|META|IFRAME|OBJECT|VIDEO|AUDIO|CANVAS|TEXTAREA|SELECT|BUTTON)$/i;
  const NOPAINT = /^(defs|symbol|marker|pattern|clippath|mask|lineargradient|radialgradient|filter|title|desc|metadata|style|script)$/i;
  const KAPPA = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'color', 'visibility', 'marker-start', 'marker-mid', 'marker-end'];

  class Painter {
    constructor(job, origin) { this.job = job; this.o = origin || { left: 0, top: 0 }; this.s = []; this.gs = [{}]; }
    put(s) { this.s.push(s); }
    get g() { return this.gs[this.gs.length - 1]; }
    save() { this.put('q'); this.gs.push(Object.assign({}, this.g)); }
    back() { this.put('Q'); this.gs.pop(); }
    fillWith(c) { const k = nums(c.slice(0, 3)) + ' rg'; if (this.g.f !== k) { this.g.f = k; this.put(k); } }
    strokeWith(c) { const k = nums(c.slice(0, 3)) + ' RG'; if (this.g.s !== k) { this.g.s = k; this.put(k); } }
    alpha(f, s) { const k = this.job.alpha(f, s === undefined ? f : s); if ((this.g.a || 'A0') !== k) { this.g.a = k; this.put('/' + k + ' gs'); } }
    fillShape(segs, c, op, m) { if (!(c[3] * op > 0.002)) return; this.alpha(c[3] * op); this.fillWith(c); this.put(ops(segs, m, 3) + 'f'); }

    /* ── What a page is made of, in the order it is painted ── */
    walk(el, x) {
      if (el.nodeType === 3) { this.text(el, x); return; }
      if (el.nodeType !== 1 || SKIP.test(el.tagName)) return;
      const cs = x.win.getComputedStyle(el);
      if (cs.display === 'none') return;
      if (cs.position === 'absolute' && cs.clip !== 'auto') return;      // said to a screen reader only
      if (el.tagName.toLowerCase() === 'svg') { this.svg(el, cs, x); return; }
      const op = x.op * parseFloat(cs.opacity), seenIt = cs.visibility === 'visible', inline = cs.display === 'inline' || cs.display === 'ruby';
      if (op < 0.004) return;
      const rs = cs.display === 'contents' ? [] : inline ? Array.from(el.getClientRects()) : [el.getBoundingClientRect()];
      const box = rs.map(r => ({ x: r.left - this.o.left, y: r.top - this.o.top, w: r.width, h: r.height }));
      if (el.id) this.job.mark(el.id, box[0]);
      if (el.tagName === 'A' && el.hasAttribute('href')) box.forEach(b => this.job.link(el, b));
      if (seenIt) box.forEach((b, i) => this.box(b, cs, op, x.k, inline && box.length > 1 ? [i === 0, i === box.length - 1] : [true, true]));
      if (el.tagName === 'IMG') { if (seenIt && box[0]) this.image(el, box[0], cs, op); return; }
      if (el.tagName === 'INPUT') { if (seenIt && box[0] && /checkbox|radio/.test(el.type)) this.tick(el, box[0], op); return; }
      if (cs.display === 'list-item' && seenIt) this.marker(el, cs, x, box[0], op);
      const line = cs.textDecorationLine;
      const y = { win: x.win, k: x.k, op, cs, el, lines: cs.display === 'inline-block' || cs.position === 'absolute' ? [] : x.lines };
      if (line && line !== 'none') y.lines = y.lines.concat([{ line, color: rgba(cs.textDecorationColor), thick: cs.textDecorationThickness, off: cs.textUnderlineOffset, fs: px(cs.fontSize), cs, dash: cs.textDecorationStyle }]);
      const clip = !inline && /hidden|clip|auto|scroll/.test(cs.overflowX + cs.overflowY) && box[0];
      if (clip) {
        const b = box[0], l = px(cs.borderLeftWidth) * x.k, t = px(cs.borderTopWidth) * x.k;
        if (b.w < 0.5 || b.h < 0.5) return;
        this.save(); this.put(ops(round(b.x + l, b.y + t, b.w - l - px(cs.borderRightWidth) * x.k, b.h - t - px(cs.borderBottomWidth) * x.k, this.corners(cs, b, x.k)), null, 2) + 'W n');
      }
      for (let n = el.firstChild; n; n = n.nextSibling) this.walk(n, y);
      if (clip) this.back();
    }

    corners(cs, b, k) {
      const r = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'].map(p => {
        const q = cs[p].split(' '), one = (s, of) => /%/.test(s) ? parseFloat(s) / 100 * of : px(s) * k;
        return [one(q[0], b.w), one(q[1] || q[0], b.h)];
      });
      const f = Math.min(1, b.w / (r[0][0] + r[1][0] || 1), b.w / (r[2][0] + r[3][0] || 1), b.h / (r[0][1] + r[3][1] || 1), b.h / (r[1][1] + r[2][1] || 1));
      return r.map(q => [q[0] * f, q[1] * f]);
    }
    box(b, cs, op, k, ends) {
      if (b.w <= 0 || b.h <= 0) return;
      const bg = rgba(cs.backgroundColor), r = this.corners(cs, b, k);
      if (!ends[0]) r[0] = r[3] = [0, 0];
      if (!ends[1]) r[1] = r[2] = [0, 0];
      this.fillShape(round(b.x, b.y, b.w, b.h, r), bg, op);
      const S = ['Top', 'Right', 'Bottom', 'Left'].map((n, i) => {
        const style = cs['border' + n + 'Style'], w = style === 'none' || style === 'hidden' || (i === 3 && !ends[0]) || (i === 1 && !ends[1]) ? 0 : px(cs['border' + n + 'Width']) * k;
        return { w, c: rgba(cs['border' + n + 'Color']), style };
      });
      if (!S.some(s => s.w && s.c[3])) return;
      // Cells that share their borders: each line is drawn on the edge the two cells meet at.
      const shared = cs.borderCollapse === 'collapse' && /table/.test(cs.display), in_ = shared ? 0 : 0.5;
      const same = S.every(s => s.w === S[0].w && s.style === S[0].style && String(s.c) === String(S[0].c));
      const pen = s => { this.alpha(s.c[3] * op); this.strokeWith(s.c); this.put(num(s.w) + ' w ' + (s.style === 'dotted' ? '1 J [0 ' + num(s.w * 2) + '] 0 d' : s.style === 'dashed' ? '0 J [' + num(s.w * 3) + ' ' + num(s.w * 2) + '] 0 d' : '0 J [] 0 d')); };
      if (same && (!shared || cs.display === 'table')) {
        if (shared) return;
        const w = S[0].w / 2;
        pen(S[0]); this.put(ops(round(b.x + w, b.y + w, b.w - 2 * w, b.h - 2 * w, r.map(q => [Math.max(0, q[0] - w), Math.max(0, q[1] - w)])), null, 3) + 'S');
        return;
      }
      const x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h;
      const L = [[x0, y0 + S[0].w * in_, x1, y0 + S[0].w * in_], [x1 - S[1].w * in_, y0, x1 - S[1].w * in_, y1], [x0, y1 - S[2].w * in_, x1, y1 - S[2].w * in_], [x0 + S[3].w * in_, y0, x0 + S[3].w * in_, y1]];
      const bent = r.some(q => q[0] > 0.5);
      if (bent) { this.save(); this.put(ops(round(b.x, b.y, b.w, b.h, r), null, 3) + 'W n'); }
      S.forEach((s, i) => { if (s.w && s.c[3]) { pen(s); this.put(ops([['M', L[i][0], L[i][1]], ['L', L[i][2], L[i][3]]], null, 3) + 'S'); } });
      if (bent) this.back();
    }
    tick(el, b, op) {
      const on = el.checked || el.hasAttribute('checked'), w = Math.min(b.w, b.h), c = on ? [0, 0.322, 0.8, 1] : [0.5, 0.54, 0.62, 1], q = [w * 0.18, w * 0.18];
      this.alpha(op); this.strokeWith(c); this.fillWith(on ? c : [1, 1, 1]);
      this.put('[] 0 d 1 w ' + ops(round(b.x + 0.5, b.y + 0.5, w - 1, w - 1, [q, q, q, q]), null, 3) + 'B');
      if (on) { this.strokeWith([1, 1, 1]); this.put('1 J 1 j ' + num(w * 0.13) + ' w ' + ops([['M', b.x + w * 0.25, b.y + w * 0.52], ['L', b.x + w * 0.43, b.y + w * 0.7], ['L', b.x + w * 0.76, b.y + w * 0.32]], null, 3) + 'S'); }
    }

    /* The mark of a list item, which no element holds: it is worked out again. */
    marker(el, cs, x, b, op) {
      const type = cs.listStyleType;
      if (type === 'none' || !b) return;
      const doc = el.ownerDocument, w = doc.createTreeWalker(el, 4), r = doc.createRange(); let n, line = null;
      while ((n = w.nextNode())) {
        if (!n.data.trim() || (n.parentElement.closest('li') !== el && !el.contains(n.parentElement))) continue;
        r.selectNodeContents(n); const q = Array.from(r.getClientRects()).find(z => z.width && z.height);
        if (q) { const ps = x.win.getComputedStyle(n.parentElement); line = q.top - this.o.top + this.job.rise(ps) * x.k; break; }
      }
      const fs = px(cs.fontSize) * x.k, rtl = cs.direction === 'rtl';
      if (line === null) line = b.y + fs * 1.25;
      const edge = rtl ? b.x + b.w - px(cs.paddingRight) * x.k : b.x + px(cs.paddingLeft) * x.k, c = rgba(cs.color), side = rtl ? 1 : -1;
      if (/^disclosure/.test(type)) { const h = fs * 0.26, X = edge + (rtl ? -fs * 0.35 : fs * 0.35), Y = line - fs * 0.36; this.fillShape([['M', X - h, Y - h * 0.6], ['L', X + h, Y - h * 0.6], ['L', X, Y + h * 0.8], ['Z']], c, op); return; }
      if (/^(disc|circle|square)$/.test(type)) {
        const d = fs * 0.165, cx = edge + side * fs * 0.87, cy = line - fs * 0.33;
        if (type === 'disc') this.fillShape(ellipse(cx, cy, d, d), c, op);
        else if (type === 'square') this.fillShape(rect(cx - d, cy - d, 2 * d, 2 * d), c, op);
        else { this.alpha(op); this.strokeWith(c); this.put('[] 0 d ' + num(fs * 0.06) + ' w ' + ops(ellipse(cx, cy, d, d), null, 3) + 'S'); }
        return;
      }
      const t = count(ordinal(el), type) + '.', f = this.job.pick(t, cs)[0];
      if (!f) return;
      const sp = fs * 0.27; let wide = 0;
      const items = Array.from(t).map(ch => { const g = f.font.map.get(ch.codePointAt(0)) || 0, it = { x: wide, code: this.job.use(f).code(g, ch), adv: f.font.adv(g) }; wide += it.adv * fs; return it; });
      const x0 = rtl ? edge + sp : edge - sp - wide;
      items.forEach(it => { it.x += x0; });
      this.run({ f, fs, c, op, m: null, y: line, items });
    }

    /* ── Text ── */
    text(node, x) {
      const s = node.data;
      if (!x.cs || !s.trim()) return;
      const cs = x.cs;
      if (cs.visibility !== 'visible') return;
      const c = rgba(cs.webkitTextFillColor || cs.color);
      if (!(c[3] * x.op > 0.002)) return;
      const doc = node.ownerDocument, r = doc.createRange(), fs = px(cs.fontSize) * x.k, keep = /pre|break-spaces/.test(cs.whiteSpace);
      if (fs < 0.05) return;
      const rise = this.job.rise(cs) * x.k, st = this.job.style(cs, x.k), lines = [];
      let cur = null, spaces = 0, m;
      const read = (a, b) => { r.setStart(node, a); r.setEnd(node, b); return Array.from(r.getClientRects()).filter(q => q.width > 0 && q.height > 0); };
      const lay = (a, b, q, dash) => {
        const x0 = q.left - this.o.left, y = q.top - this.o.top + rise;
        // Hebrew and Arabic: the next word stands to the left of the last one.
        const back = cur && Math.abs(cur.y - y) <= 0.6 && x0 + q.width < cur.from + fs * 0.1 && RTL.test(s.slice(a, b));
        if (!cur || Math.abs(cur.y - y) > 0.6 || (x0 < cur.end - fs * 0.5 && !back)) { cur = { y, items: [], from: x0, end: x0 }; lines.push(cur); if (!keep) spaces = 0; }
        if (spaces) {
          // The spaces themselves are written too: that is what keeps words apart when the text is copied.
          const w = keep ? fs * st.space : 0, x1 = back ? x0 + q.width : cur.items.length ? cur.end : x0 - spaces * w;
          for (let i = 0; i < spaces; i++) cur.items.push({ x: x1 + i * w, space: true, at: x1 });
          spaces = 0;
        }
        this.job.glyphs(st, node, s.slice(a, b), a, b, q, r, read).forEach(g => cur.items.push(Object.assign({}, g, { x: x0 + g.x, at: x0 })));
        if (back) cur.back = true;
        cur.end = back ? cur.end : x0 + q.width; cur.from = Math.min(cur.from, x0);
        if (dash) cur.items.push({ dash: true, x: cur.end, at: cur.end });
      };
      TOKEN.lastIndex = 0;
      while ((m = TOKEN.exec(s))) {
        const a = m.index, b = a + m[0].length;
        if (/^\s/.test(m[0])) { spaces = keep ? (/\n/.test(m[0]) ? m[0].length - 1 - m[0].lastIndexOf('\n') : m[0].length) : 1; if (keep) spaces = m[0].slice(-spaces || m[0].length).replace(/\t/g, '    ').length * (spaces ? 1 : 0); continue; }
        for (const [i, j] of pieces(m[0])) {
          const q = read(a + i, a + j);
          if (!q.length) continue;
          if (q.length === 1 || q.every(z => Math.abs(z.top - q[0].top) < 1)) { lay(a + i, a + j, { left: Math.min(...q.map(z => z.left)), top: q[0].top, width: Math.max(...q.map(z => z.right)) - Math.min(...q.map(z => z.left)) }); continue; }
          // Broken over lines: each part stands on its own, with a hyphen where the browser set one.
          let from = a + i, was = null;
          for (let p = a + i; p < a + j;) {
            const n = p + (s.codePointAt(p) > 0xFFFF ? 2 : 1), all = read(p, n), z = s[p] === '\u00AD' ? null : spot(all);
            if (z) {
              if (was && Math.abs(z.top - was.top) > 2) { lay(from, p, was, s[p - 1] === '\u00AD' || all.length > 1 || (!this.job.hyphens() && cs.hyphens === 'auto' && /\p{L}/u.test(s[p - 1]) && /\p{L}/u.test(s[p]))); from = p; was = null; }
              was = was ? { left: Math.min(was.left, z.left), top: was.top, right: Math.max(was.right, z.right) } : { left: z.left, top: z.top, right: z.right };
              was.width = was.right - was.left;
            }
            p = n;
          }
          if (was) lay(from, a + j, was);
        }
      }
      for (const l of lines) {
        const from = l.from, to = l.end;
        if (l.back) l.items.sort((p, q) => p.at - q.at);          // written from left to right, as a reader of PDFs expects
        x.lines.forEach(d => this.line(d, from, to, l.y, x, true));
        this.show(l.items, { fs, c, op: x.op, y: l.y, st });
        x.lines.forEach(d => this.line(d, from, to, l.y, x, false));
      }
    }
    line(d, from, to, y, x, under) {
      if (/line-through/.test(d.line) === under && !/underline|overline/.test(d.line)) return;
      const f = this.job.pick('x', d.cs)[0], u = f ? f.font.under : [-0.1, 0.05], fs = d.fs * x.k, w = /px/.test(d.thick) ? px(d.thick) * x.k : Math.max(0.5, u[1] * fs), off = /px/.test(d.off) ? px(d.off) * x.k + w / 2 : -u[0] * fs + w / 2;
      const at_ = [];
      if (under && /underline/.test(d.line)) at_.push(y + off);
      if (under && /overline/.test(d.line)) at_.push(y - fs * 0.95);
      if (!under && /line-through/.test(d.line)) at_.push(y - fs * 0.3);
      if (!at_.length) return;
      this.alpha(d.color[3] * x.op); this.strokeWith(d.color);
      this.put(num(w) + ' w 0 J ' + (d.dash === 'dotted' ? '[' + num(w) + ' ' + num(w) + '] 0 d' : d.dash === 'dashed' ? '[' + num(w * 3) + ' ' + num(w * 2) + '] 0 d' : '[] 0 d'));
      at_.forEach(v => this.put(num(from) + ' ' + num(v) + ' m ' + num(to) + ' ' + num(v) + ' l S'));
    }
    // Glyphs of one line: those of one typeface go out together.
    show(items, o) {
      let batch = null;
      const marks = [], drawn = () => { if (marks.length && !o.stroke) { this.alpha(o.c[3] * o.op); this.fillWith(o.c); this.put(marks.map(g => ops(g.path, mul(o.m || I, [g.z, 0, 0, -g.z, g.x, o.y - g.dy]), 3)).join('') + 'f'); } };
      const flush = () => { if (batch && batch.items.length) this.run(batch); batch = null; };
      let word = null;
      for (const g of items) {
        // Glyphs that stand for a whole word between them carry the word as it is written.
        if (word && (!g.text || g.first)) { flush(); this.put('EMC'); word = null; }
        if (g.text && !word) { flush(); word = g.text; this.put('/Span<</ActualText' + say(word) + '>>BDC'); }
        if (g.pic) { flush(); this.stamp(g, o); continue; }
        if (g.path) { marks.push(g); continue; }
        let f = g.f, code = g.code, adv = g.adv, fs = o.fs * (g.k || 1);
        if (g.space || g.dash) {
          f = batch ? batch.f : (items.find(i => i.f) || {}).f;
          if (!f) continue;
          fs = batch ? batch.fs : o.fs;
          const ch = g.dash ? '-' : ' ', gid = f.font.map.get(ch.charCodeAt(0));
          if (gid === undefined) continue;
          code = this.job.use(f).code(gid, g.dash ? '\u00AD' : ' '); adv = f.font.adv(gid);
        }
        if (batch && (batch.f !== f || batch.fs !== fs)) flush();
        if (!batch) batch = { f, fs, c: o.c, op: o.op, y: o.y, m: o.m, skew: o.st && o.st.italic && !f.italic, bold: o.st && o.st.weight > 600 && f.hi < 600, stroke: o.stroke, items: [] };
        batch.items.push({ x: g.x, dy: g.dy || 0, code, adv });
      }
      flush();
      if (word) this.put('EMC');
      drawn();
    }
    /* One show of text. m: from the text's own line (x along it, y down) to the page. */
    run(o) {
      const u = this.job.use(o.f), F = u.name, k = 1000 / o.fs, m = o.m || I;
      let y = o.y, s = '', hex = '', pen = 0, x0 = null, tail = '';
      const T = (x, dy) => { const p = at(m, x, y + dy), a = [m[0], m[1], -m[2], -m[3]]; if (o.skew) { a[2] += 0.21 * a[0]; a[3] += 0.21 * a[1]; } return nums(a, 4) + ' ' + num(p[0]) + ' ' + num(p[1]) + ' Tm '; };
      const close_ = () => { if (hex) { s += '<' + hex + '>'; hex = ''; } if (s) { tail += '[' + s + ']TJ '; s = ''; } };
      let dy = 0;
      for (const it of o.items) {
        const up = it.dy || 0;
        if (x0 === null || up !== dy) { close_(); dy = up; x0 = pen = it.x; tail += T(it.x, -dy); }
        const off = it.x - pen;
        if (Math.abs(off) * k > 2) { if (hex) { s += '<' + hex + '>'; hex = ''; } s += num(-off * k, 0); pen = it.x; }
        hex += hex4(it.code); pen += it.adv * o.fs;
      }
      close_();
      this.alpha(o.c[3] * o.op); this.fillWith(o.c);
      let mode = '';
      if (o.stroke) { this.strokeWith(o.stroke.c); mode = '1 Tr 1 j ' + num(o.stroke.w) + ' w '; }
      else if (o.bold) { this.strokeWith(o.c); mode = '2 Tr ' + num(o.fs * 0.03) + ' w '; }
      this.put('BT /' + F + ' ' + num(o.fs) + ' Tf ' + mode + tail + (mode ? '0 Tr ' : '') + 'ET');
    }
    // A character drawn as the browser draws it, and its text, unseen, over it.
    stamp(g, o) {
      const m = o.m || I, p = g.pic, h = p.h, X = g.x - p.pad, Y = o.y - p.up, q = mul(m, [p.w, 0, 0, -h, X, Y + h]);
      this.save(); this.alpha(o.op); this.put(nums(q, 4) + ' cm /' + p.name + ' Do'); this.back();
      const f = this.job.plain(), sp = f && f.font.map.get(32);
      if (sp === undefined) return;
      const a = f.font.adv(sp) * o.fs, z = at(m, g.x, o.y);
      this.put('BT /' + this.job.use(f).name + ' ' + num(o.fs) + ' Tf 3 Tr ' + num(Math.max(1, g.w / a * 100), 1) + ' Tz ' + nums([m[0], m[1], -m[2], -m[3]], 4) + ' ' + num(z[0]) + ' ' + num(z[1]) + ' Tm <' + hex4(this.job.use(f).code(sp, g.say)) + '> Tj 100 Tz 0 Tr ET');
    }

    /* ── Pictures ── */
    image(el, b, cs, op) {
      const pic = this.job.pics.get(el.currentSrc || el.src);
      const l = px(cs.paddingLeft) + px(cs.borderLeftWidth), t = px(cs.paddingTop) + px(cs.borderTopWidth);
      const c = { x: b.x + l, y: b.y + t, w: b.w - l - px(cs.paddingRight) - px(cs.borderRightWidth), h: b.h - t - px(cs.paddingBottom) - px(cs.borderBottomWidth) };
      if (c.w < 0.5 || c.h < 0.5) return;
      if (!pic) { this.gap(el, c, op); return; }
      const r = this.corners(cs, b, 1);
      this.save();
      if (r.some(q => q[0] > 0.1)) this.put(ops(round(b.x, b.y, b.w, b.h, r), null, 3) + 'W n');
      if (pic.svg) {
        const vb = pic.svg.getBoundingClientRect(), k = [c.w / vb.width, c.h / vb.height], sub = new Painter(this.job, vb);
        sub.svg(pic.svg, pic.win.getComputedStyle(pic.svg), { win: pic.win, op: 1, k: 1, lines: [] });
        this.alpha(op); this.put(nums([k[0], 0, 0, k[1], c.x, c.y], 5) + ' cm'); this.gs[this.gs.length - 1] = { a: this.g.a };
        this.put(sub.s.join('\n'));
      } else { this.alpha(op); this.put(nums([c.w, 0, 0, -c.h, c.x, c.y + c.h]) + ' cm /' + pic.name + ' Do'); }
      this.back();
    }
    // A picture its site does not let a page read: its words, in a frame, linked to it.
    gap(el, b, op) {
      this.alpha(op); this.strokeWith([0.75, 0.79, 0.85]); this.put('[4 3] 0 d 1 w 0 J ' + ops(rect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1), null, 2) + 'S');
      const f = this.job.plain(), fs = Math.min(13, b.h * 0.6), t = (el.alt || 'Picture').trim();
      if (fs > 5 && f) {
        let w = 0; const items = [];
        for (const ch of t) { const g = f.font.map.get(ch.codePointAt(0)); if (!g) continue; const a = f.font.adv(g); if (w + a * fs > b.w - 16) break; items.push({ x: b.x + 8 + w, dy: 0, code: this.job.use(f).code(g, ch), adv: a }); w += a * fs; }
        if (items.length) this.run({ f, fs, c: [0.36, 0.4, 0.47, 1], op, y: b.y + b.h / 2 + fs * 0.35, items });
      }
      if (/^https?:/.test(el.src)) this.job.web(el.src, b);
    }

    /* ── SVG ── */
    svg(el, cs, x) {
      const r = el.getBoundingClientRect(), m = el.getScreenCTM();
      if (!m || r.width <= 0 || r.height <= 0 || cs.visibility === 'hidden') return;
      const op = x.op * parseFloat(cs.opacity), b = { x: r.left - this.o.left, y: r.top - this.o.top, w: r.width, h: r.height };
      this.save();
      if (x.html !== false) this.box(b, cs, op, x.k, [true, true]);
      // A drawing inside a drawing is cut at the frame it was given, not at its own extent.
      if (cs.overflowX !== 'visible') { const v = k => el[k].baseVal.value; this.put((x.up ? ops(rect(v('x'), v('y'), v('width'), v('height')), x.up, 3) : ops(rect(b.x, b.y, b.w, b.h), null, 2)) + 'W n'); }
      const M = mat(m); M[4] -= this.o.left; M[5] -= this.o.top;
      const st = this.look(el, null, false, x.win);
      this.kids(el, M, { win: x.win, op, st, use: false });
      this.back();
    }
    kids(el, m, x) { for (let n = el.firstElementChild; n; n = n.nextElementSibling) this.node(n, m, x); }
    // What an element is painted with. Inside a <use> it inherits from the <use>, not from where it is written.
    look(el, up, use, win) {
      const st = {};
      if (!use) { const cs = win.getComputedStyle(el); KAPPA.forEach(k => { st[k] = cs.getPropertyValue(k); }); st.op = parseFloat(cs.opacity); st.none = cs.display === 'none'; st.clip = cs.clipPath || cs.getPropertyValue('clip-path'); st.cs = cs; return st; }
      KAPPA.forEach(k => { const v = el.style.getPropertyValue(k) || el.getAttribute(k); st[k] = v && v !== 'inherit' ? v : up[k]; });
      const o = el.style.opacity || el.getAttribute('opacity');
      st.op = o ? parseFloat(o) : 1; st.none = el.getAttribute('display') === 'none' || el.style.display === 'none'; st.clip = el.getAttribute('clip-path'); st.cs = null;
      return st;
    }
    node(el, m, x) {
      const tag = el.tagName.toLowerCase();
      if (NOPAINT.test(tag)) return;
      const st = this.look(el, x.st, x.use, x.win);
      if (st.none) return;
      const op = x.op * st.op;
      if (op < 0.004) return;
      if (tag === 'svg' && !x.use) { this.svg(el, st.cs, { win: x.win, op: x.op, k: 1, lines: [], html: false, up: m }); return; }
      const T = turned(el, st.cs);
      if (T) m = mul(m, T);
      const y = { win: x.win, op, st, use: x.use }, held = st.clip && /url\(/.test(st.clip) && this.clip(el, st.clip, m, x);
      if (tag === 'g' || tag === 'a' || tag === 'switch' || tag === 'svg') {
        if (tag === 'a') { const h = el.getAttribute('href') || el.getAttribute('xlink:href'), r = el.getBoundingClientRect(); if (h && r.width) this.job.link(el, { x: r.left - this.o.left, y: r.top - this.o.top, w: r.width, h: r.height }, h); }
        this.kids(el, m, y);
      } else if (tag === 'use') this.used(el, m, y);
      else if (tag === 'text') { if (!x.use && st.visibility !== 'hidden') this.svgText(el, m, y); }
      else if (tag === 'image') this.svgImage(el, m, op);
      else if (tag === 'foreignobject') { if (!x.use) for (let n = el.firstElementChild; n; n = n.nextElementSibling) this.walk(n, { win: x.win, op, k: size(m), lines: [], cs: st.cs }); }
      else if (st.visibility !== 'hidden') { const g = shape(el, st.cs); if (g && g.length) this.draw(el, g, m, st, op, x); }
      if (held) this.back();
    }
    draw(el, segs, m, st, op, x) {
      const f = this.paint(st.fill, st, el, segs, m), s = this.paint(st.stroke, st, el, segs, m), w = st['stroke-width'] ? parseFloat(st['stroke-width']) : 1;
      const fa = f && !/^(line|polyline)$/.test('') ? (f.c ? f.c[3] : 1) * op * parseFloat(st['fill-opacity'] || 1) : 0, sa = s && w > 0 ? (s.c ? s.c[3] : 1) * op * parseFloat(st['stroke-opacity'] || 1) : 0;
      if (fa > 0.002 || sa > 0.002) {
        const same = m === I || (m[0] === 1 && !m[1] && !m[2] && m[3] === 1 && !m[4] && !m[5]);
        this.save();
        this.alpha(fa || sa, sa || fa);
        if (fa > 0.002) f.c ? this.fillWith(f.c) : this.put('/Pattern cs /' + f.name + ' scn');
        if (sa > 0.002) {
          s.c ? this.strokeWith(s.c) : this.put('/Pattern CS /' + s.name + ' SCN');
          const dash = st['stroke-dasharray'], k = digits(m) + 1;
          this.put(num(w, k) + ' w ' + ({ round: 1, square: 2 }[st['stroke-linecap']] || 0) + ' J ' + ({ round: 1, bevel: 2 }[st['stroke-linejoin']] || 0) + ' j ' + num(Math.max(1, parseFloat(st['stroke-miterlimit']) || 4)) + ' M ' +
            (dash && dash !== 'none' && /[1-9]/.test(dash) ? '[' + dash.split(/[\s,]+/).map(d => num(parseFloat(d) || 0, k)).join(' ') + '] ' + num(parseFloat(st['stroke-dashoffset']) || 0, k) + ' d' : '[] 0 d'));
        }
        if (!same) this.put(nums(m, 5) + ' cm');
        const eo = st['fill-rule'] === 'evenodd' ? '*' : '';
        this.put(ops(segs, null, digits(m)) + (fa > 0.002 ? sa > 0.002 ? 'B' + eo : 'f' + eo : 'S'));
        this.back();
      }
      if (/^(path|line|polyline|polygon)$/i.test(el.tagName)) this.markers(el, segs, m, st, op, w, x);
    }
    // A colour, or the pattern or gradient a url() names.
    paint(v, st, el, segs, m) {
      if (!v || v === 'none') return null;
      if (/^(context|currentcolor)/i.test(v)) v = st.color || '#000';
      const u = /url\(["']?#([^"')]+)["']?\)\s*(.*)/.exec(v.replace(/url\((["']?)[^#"')]*#/, 'url($1#'));
      if (!u) return { c: rgba(v) };
      const n = el.getRootNode().getElementById(u[1]);
      if (!n) return u[2] && u[2] !== 'none' ? { c: rgba(u[2]) } : null;
      return this.job.server(n, segs, m, this) || null;
    }
    clip(el, v, m, x) {
      const id = (/#([^"')]+)/.exec(v) || [])[1], n = id && el.getRootNode().getElementById(id);
      if (!n) return false;
      let q = m, s = '';
      if (n.getAttribute('clipPathUnits') === 'objectBoundingBox') { const b = el.getBBox(); q = mul(m, [b.width, 0, 0, b.height, b.x, b.y]); }
      const T = turned(n, null); if (T) q = mul(q, T);
      for (const k of n.children) { const g = shape(k, x.win.getComputedStyle(k)), t = turned(k, null); if (g) s += ops(g, t ? mul(q, t) : q, 3); }
      this.save(); this.put((s || '0 0 m ') + 'W n');
      return true;
    }
    used(el, m, x) {
      const h = el.getAttribute('href') || el.getAttribute('xlink:href') || el.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
      const n = h && h[0] === '#' && el.getRootNode().getElementById(h.slice(1));
      if (!n) return;
      let q = mul(m, [1, 0, 0, 1, px(el.getAttribute('x')), px(el.getAttribute('y'))]);
      if (n.tagName.toLowerCase() === 'symbol') {
        const vb = (n.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number), w = px(el.getAttribute('width')), h_ = px(el.getAttribute('height'));
        if (vb.length === 4 && w && h_) { const k = Math.min(w / vb[2], h_ / vb[3]); q = mul(q, [k, 0, 0, k, (w - vb[2] * k) / 2 - vb[0] * k, (h_ - vb[3] * k) / 2 - vb[1] * k]); }
      }
      // A drawing used again and again (a notehead) is kept once, and takes its ink from each place it is used.
      const kept = this.job.form(n), f = kept && this.paint(x.st.fill, x.st, el, null, m);
      if (kept && f && f.c && !(x.st.stroke && x.st.stroke !== 'none' && rgba(x.st.stroke === 'currentColor' ? x.st.color : x.st.stroke)[3] && !kept.quiet)) {
        this.save(); this.alpha(f.c[3] * x.op * parseFloat(x.st['fill-opacity'] || 1)); this.fillWith(f.c); this.put(nums(q, 5) + ' cm /' + kept.name + ' Do'); this.back();
        return;
      }
      const y = Object.assign({}, x, { use: true });
      if (/^(symbol|g)$/i.test(n.tagName)) { const T = turned(n, null); this.kids(n, T ? mul(q, T) : q, Object.assign(y, { st: this.look(n, x.st, true) })); } else this.node(n, q, y);
    }
    markers(el, segs, m, st, op, w, x) {
      const [a, b, c] = ['marker-start', 'marker-mid', 'marker-end'].map(k => (/#([^"')]+)/.exec(st[k] || '') || [])[1]);
      if (!a && !b && !c) return;
      const P = []; let sx = 0, sy = 0;           // each corner: where it is, and the way in and out of it
      segs.forEach(g => {
        const last = P[P.length - 1];
        if (g[0] === 'M') { P.push({ x: g[1], y: g[2] }); sx = g[1]; sy = g[2]; return; }
        const e = g[0] === 'Z' ? [sx, sy] : g.slice(-2), pts = g[0] === 'C' ? [[g[1], g[2]], [g[3], g[4]], e] : [e];
        const far = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-6, o = pts.find(p => far([last.x, last.y], p)), i = [[last.x, last.y]].concat(pts.slice(0, -1)).reverse().find(p => far(p, e));
        if (o) last.out = Math.atan2(o[1] - last.y, o[0] - last.x);
        P.push({ x: e[0], y: e[1], in: i ? Math.atan2(e[1] - i[1], e[0] - i[0]) : last.out });
      });
      P.forEach((p, i) => {
        const id = i === 0 ? a : i === P.length - 1 ? c : b, k = id && el.getRootNode().getElementById(id);
        if (!k) return;
        const g = n => k.getAttribute(n), vb = (g('viewBox') || '').split(/[\s,]+/).map(Number), mw = px(g('markerWidth') || 3), mh = px(g('markerHeight') || 3), or = g('orient') || '0';
        let t = /auto/.test(or) ? p.in === undefined ? p.out || 0 : p.out === undefined || i === P.length - 1 ? p.in : (p.in + p.out) / 2 : parseFloat(or) * Math.PI / 180 || 0;
        if (or === 'auto-start-reverse' && i === 0) t += Math.PI;
        const s = g('markerUnits') === 'userSpaceOnUse' ? 1 : w, z = vb.length === 4 && vb[2] ? Math.min(mw / vb[2], mh / vb[3]) : 1, K = s * z;
        const q = mul(mul(m, [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), p.x, p.y]), [K, 0, 0, K, -px(g('refX')) * K, -px(g('refY')) * K]);
        const cs = x.win.getComputedStyle(k);
        this.save();
        if (cs.overflowX !== 'visible') { const v = vb.length === 4 ? vb : [0, 0, mw, mh]; this.put(ops(rect(v[0], v[1], v[2], v[3]), q, 3) + 'W n'); }
        for (const n of k.children) this.node(n, q, { win: x.win, op, st, use: false });
        this.back();
      });
    }
    svgImage(el, m, op) {
      const h = el.getAttribute('href') || el.getAttributeNS('http://www.w3.org/1999/xlink', 'href'), pic = h && this.job.pics.get(new URL(h, document.baseURI).href);
      if (!pic || !pic.name) return;
      const x = px(el.getAttribute('x')), y = px(el.getAttribute('y')); let w = px(el.getAttribute('width')) || pic.w, h_ = px(el.getAttribute('height')) || pic.h, X = x, Y = y;
      if (el.getAttribute('preserveAspectRatio') !== 'none') { const k = Math.min(w / pic.w, h_ / pic.h); X += (w - pic.w * k) / 2; Y += (h_ - pic.h * k) / 2; w = pic.w * k; h_ = pic.h * k; }
      this.save(); this.alpha(op); this.put(nums(mul(m, [w, 0, 0, -h_, X, Y + h_]), 4) + ' cm /' + pic.name + ' Do'); this.back();
    }
    /* SVG says where each character starts and which way it leans. */
    svgText(el, m, x) {
      const chars = [], w = el.ownerDocument.createTreeWalker(el, 4), keep = el.getAttribute('xml:space') === 'preserve'; let n, gap = true;
      while ((n = w.nextNode())) {
        const p = n.parentElement;
        if (NOPAINT.test(p.tagName) || p.closest('title,desc')) continue;
        const pre = keep || /pre/.test(x.win.getComputedStyle(p).whiteSpace);
        for (let i = 0; i < n.data.length; i++) {
          const c = n.data[i], sp = /[ \t\n\r]/.test(c);
          if (!pre && sp && (gap || (c === '\n' && false))) continue;
          chars.push({ p, c: sp ? ' ' : c }); gap = sp;
        }
      }
      if (!keep) while (chars.length && chars[chars.length - 1].c === ' ' && chars.length > el.getNumberOfChars()) chars.pop();
      const N = Math.min(chars.length, el.getNumberOfChars()), look = new Map();
      const of = p => { if (!look.has(p)) { const st = this.look(p, null, false, x.win); let op = 1; for (let q = p; q && q !== el; q = q.parentElement) op *= parseFloat(x.win.getComputedStyle(q).opacity); look.set(p, { st, op, s: this.job.style(st.cs, 1), fs: px(st.cs.fontSize), order: st.cs.paintOrder || '' }); } return look.get(p); };
      for (let i = 0; i < N;) {
        const L = of(chars[i].p), p0 = el.getStartPositionOfChar(i), rot = el.getRotationOfChar(i) || 0;
        const t = rot * Math.PI / 180, cos = Math.cos(t), sin = Math.sin(t), R = [cos, sin, -sin, cos, p0.x, p0.y], items = []; let j = i;
        // On along the same line, in the same style.
        while (j < N && chars[j].p === chars[i].p) {
          let e = j + 1;
          while (e < N && chars[e].p === chars[i].p && chars[e].c !== ' ' && chars[j].c !== ' ') e++;
          const word = chars.slice(j, e).map(c => c.c).join('');
          const loc = k => { const p = el.getStartPositionOfChar(k), dx = p.x - p0.x, dy = p.y - p0.y; return [cos * dx + sin * dy, cos * dy - sin * dx]; };
          const a = loc(j);
          if (j > i && (Math.abs(a[1]) > L.fs * 0.02 || (el.getRotationOfChar(j) || 0) !== rot)) break;
          if (word === ' ') { items.push({ x: a[0], space: true }); j = e; continue; }
          let stop = e;
          for (let k = j + 1; k < e; k++) if (Math.abs(loc(k)[1] - a[1]) > L.fs * 0.02 || (el.getRotationOfChar(k) || 0) !== rot) { stop = k; break; }
          const part = word.slice(0, stop - j);
          for (const [u, v, shaped] of pieces(part)) {
            const start = loc(j + u)[0];
            if (!shaped) { this.job.spell(L.s, part.slice(u, v), k => loc(j + u + k)[0] - start, L.fs, k => (el.getEndPositionOfChar(Math.min(j + u + k, N - 1)).x, el.getSubStringLength(j + u + k, 1))).forEach(g => items.push(Object.assign(g, { x: g.x + start }))); continue; }
            const w_ = el.getSubStringLength(j + u, v - u), left = RTL.test(part) ? Math.min(start, ...Array.from({ length: v - u }, (_, k) => loc(j + u + k)[0])) - (el.getSubStringLength(j + v - 1, 1) || 0) : start;
            this.job.shape(L.s, part.slice(u, v), w_, L.fs).forEach(g => items.push(Object.assign(g, { x: g.x + (RTL.test(part) ? Math.max(left, start - w_) : start) })));
          }
          j = stop;
        }
        const M = mul(m, R), f = this.paint(L.st.fill, L.st, el, null, m), s = this.paint(L.st.stroke, L.st, el, null, m), sw = parseFloat(L.st['stroke-width']) || 0;
        const base = { fs: L.fs, y: 0, m: M, st: L.s, op: x.op * L.op };
        const halo = () => { if (s && s.c && s.c[3] && sw) this.show(items, Object.assign({}, base, { c: s.c, op: base.op * parseFloat(L.st['stroke-opacity'] || 1), stroke: { c: s.c, w: sw * size(M) } })); };
        if (/^stroke/.test(L.order)) halo();
        if (f && f.c && f.c[3]) this.show(items, Object.assign({}, base, { c: f.c, op: base.op * parseFloat(L.st['fill-opacity'] || 1) }));
        if (!/^stroke/.test(L.order)) halo();
        i = Math.max(j, i + 1);
      }
    }
  }

  // The text of a letter goes to the first of its glyphs that takes up room.
  const base = (cl, run, i, letter) => cl.findIndex((c, n) => c === cl[i] && run.p[n].xAdvance) === i ? letter : '';
  // Where one character stands. At a hyphenated line's end the browser also names the hyphen's own box.
  const spot = q => q.length > 1 && Math.abs(q[q.length - 1].top - q[0].top) > 2 ? q[q.length - 1] : q[0];

  // A word cut where the way of drawing it changes: emoji, letters that need shaping, plain letters. [from, to, shaped]
  function pieces(w) {
    if (/^[\x20-\u02FF\u2010-\u2027]*$/.test(w)) return [[0, w.length, false]];
    const out = []; let i = 0;
    const plain = (a, b) => {
      let k = a;
      while (k < b) {
        const sh = SHAPED.test(w.slice(k, b)); if (!sh) { out.push([k, b, false]); return; }
        // A mark belongs to the letter before it; a shaped script runs on until a plain letter.
        const m = /^([\p{L}\p{N}]\p{M}+|[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}\p{Script=Mongolian}\p{M}\u200C\u200D]+)+/u.exec(w.slice(k, b));
        if (m) { out.push([k, k + m[0].length, true]); k += m[0].length; continue; }
        let e = k + (w.codePointAt(k) > 0xFFFF ? 2 : 1);
        while (e < b && !SHAPED.test(w[e]) && !(e + 1 < b && /\p{M}/u.test(w[e + 1]))) e++;
        out.push([k, e, false]); k = e;
      }
    };
    EMOJI.lastIndex = 0;
    for (const m of w.matchAll(EMOJI)) { if (m.index > i) plain(i, m.index); out.push([m.index, m.index + m[0].length, 'emoji']); i = m.index + m[0].length; }
    if (i < w.length) plain(i, w.length);
    return out;
  }
  function ordinal(li) {
    const ol = li.parentElement, back = ol && ol.reversed; let n = null;
    if (!ol) return 1;
    const all = Array.from(ol.children).filter(c => c.tagName === 'LI');
    n = ol.hasAttribute('start') ? ol.start : back ? all.length : 1;
    for (const c of all) { if (c.hasAttribute('value')) n = c.value; if (c === li) return n; n += back ? -1 : 1; }
    return n;
  }
  function count(n, type) {
    if (n > 0 && /alpha|latin/.test(type)) { let s = ''; for (let k = n; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(97 + (k - 1) % 26) + s; return /upper/.test(type) ? s.toUpperCase() : s; }
    if (n > 0 && n < 4000 && /roman/.test(type)) { let s = '', k = n; [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']].forEach(([v, r]) => { while (k >= v) { s += r; k -= v; } }); return /upper/.test(type) ? s.toUpperCase() : s; }
    return type === 'decimal-leading-zero' && n < 10 ? '0' + n : String(n);
  }
  function turned(el, cs) {
    const l = el.transform && el.transform.baseVal, t = l && l.numberOfItems ? l.consolidate() : null;
    if (t) return mat(t.matrix);
    const v = cs ? cs.transform : el.style && el.style.transform;
    if (!v || v === 'none') return null;
    const m = new DOMMatrix(v), o = cs ? cs.transformOrigin.split(' ').map(px) : [0, 0];
    return mul(mul([1, 0, 0, 1, o[0], o[1]], mat(m)), [1, 0, 0, 1, -o[0], -o[1]]);
  }
  const paths = new Map();
  function shape(el, cs) {
    const tag = el.tagName.toLowerCase(), v = k => { const b = el[k] && el[k].baseVal; return b && b.value !== undefined ? b.value : px(el.getAttribute(k)); };
    if (tag === 'path') {
      const d = el.getAttribute('d') || '';
      if (!paths.has(d)) { if (paths.size > 4000) paths.clear(); paths.set(d, path(d)); }
      return paths.get(d);
    }
    if (tag === 'rect') { const w = v('width'), h = v('height'); if (!w || !h) return null; let rx = cs ? cs.rx : '', ry = cs ? cs.ry : ''; rx = !rx || rx === 'auto' ? v('rx') : px(rx); ry = !ry || ry === 'auto' ? v('ry') : px(ry); if (!ry) ry = rx; if (!rx) rx = ry; const q = [Math.min(rx, w / 2), Math.min(ry, h / 2)]; return round(v('x'), v('y'), w, h, [q, q, q, q]); }
    if (tag === 'circle') return v('r') ? ellipse(v('cx'), v('cy'), v('r'), v('r')) : null;
    if (tag === 'ellipse') return ellipse(v('cx'), v('cy'), v('rx'), v('ry'));
    if (tag === 'line') return [['M', v('x1'), v('y1')], ['L', v('x2'), v('y2')]];
    if (tag === 'polyline' || tag === 'polygon') {
      const p = (el.getAttribute('points') || '').match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || [], s = [];
      for (let i = 0; i + 1 < p.length; i += 2) s.push([i ? 'L' : 'M', +p[i], +p[i + 1]]);
      if (tag === 'polygon' && s.length) s.push(['Z']);
      return s;
    }
    return null;
  }

  /* ══ The job: one PDF from start to file ════════════════════════════════ */

  class Job {
    constructor(o) {
      this.meta = o || {}; this.out = new Out(); this.usedFaces = new Map(); this.res = { Font: {}, XObject: {}, ExtGState: {}, Pattern: {} };
      this.pages = []; this.spots = new Map(); this.pending = []; this.marks = []; this.pics = new Map(); this.missing = 0;
      this.alphas = new Map(); this.rises = new Map(); this.styles = new Map(); this.stamps = new Map(); this.forms = new Map(); this.servers = new Map(); this.hosts = []; this.hb = null; this.shapers = new Map(); this.docs = new Set([document]);
      this.resId = this.out.ref(); this.rootPages = this.out.ref();
    }

    /* ── Typefaces for what is about to be set ──
       Every element is given the name of an embedded typeface in place of the one
       it asked for, so the page is measured in the very letters the file will hold. */
    async dress(root, o) {
      o = o || {};
      const doc = root.ownerDocument || document, win = doc.defaultView, changes = [], need = new Map(), w = doc.createTreeWalker(root, 5);
      let el = root.nodeType === 1 ? root : null, n, lang = (root.lang || doc.documentElement.lang || '') + ' ', shaped = false;
      const want = (fam, bold, italic, text) => { const k = fam + '|' + bold + '|' + italic; let s = need.get(k); if (!s) need.set(k, s = { fam, bold, italic, set: new Set() }); for (const c of text) s.set.add(c.codePointAt(0)); if (!shaped && SHAPED.test(text)) shaped = true; };
      const sees = e => {
        const cs = win.getComputedStyle(e), up = e.parentElement && e !== root ? e.parentElement.__pp : null, ff = cs.fontFamily;
        const g = { ff, id: up && up.ff === ff ? up.id : choose(ff), bold: +cs.fontWeight > 550, italic: /italic|oblique/.test(cs.fontStyle), caps: /upper|capital/.test(cs.textTransform) || /small/.test(cs.fontVariantCaps) };
        e.__pp = g;
        if (e.lang) lang += e.lang + ' ';
        if (!up || up.ff !== ff || (o.each && e.parentElement === root)) changes.push([e, g.id]);
      };
      if (el) sees(el);
      while ((n = w.nextNode())) {
        if (n.nodeType === 1) { sees(n); continue; }
        const p = n.parentElement;
        if (!p || !p.__pp || !n.data.trim()) continue;
        want(p.__pp.id, p.__pp.bold, p.__pp.italic, p.__pp.caps ? n.data + n.data.toUpperCase() : n.data);
      }
      const all = root.querySelectorAll ? [root].concat(Array.from(root.querySelectorAll('*'))) : []; const ids = new Map(all.map(e => [e, e.__pp && e.__pp.id])); all.forEach(e => { delete e.__pp; });
      if (o.plain !== false) want('DM Sans', false, false, ' 0123456789.-'); 
      (o.faces || []).forEach(f => want(f[0], f[1] > 550, !!f[2], ' 0123456789'));

      const extra = new Map();                      // the borrowed families, in the order they are asked
      await Promise.all(Array.from(need.values()).map(async k => {
        const left = new Set([...k.set].filter(c => c > 32 && !(c >= 127 && c < 160) && !UNSEEN.test(String.fromCodePoint(c))));
        await this.base(k, left);
      }));
      const more = Array.from(need.values()).filter(k => k.left && k.left.size), han = /\bja\b/.test(lang) ? 'noto-sans-jp' : /\bko\b/.test(lang) ? 'noto-sans-kr' : /zh-(tw|hk|hant)/i.test(lang) ? 'noto-sans-tc' : null;
      const everything = more.map(k => String.fromCodePoint(...k.left)).join('');
      const cn = han || (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(everything) ? 'noto-sans-jp' : /\p{Script=Hangul}/u.test(everything) ? 'noto-sans-kr' : 'noto-sans-sc');
      for (const k of more) {
        const mono = k.fam === 'DM Mono' || k.fam === 'cousine', plan = [];
        const go = async (pkg, set) => { if (!set.size) return; try { extra.set(pkg, await borrow(pkg, k.bold, false, set)); } catch (e) { /* drawn as the browser draws it instead */ } };
        if (mono) await go('noto-sans-mono', k.left);
        const groups = new Map();
        for (const c of k.left) { const s = String.fromCodePoint(c), hit = SCRIPTS.find(q => q[0].test(s)), pkg = hit ? hit[1] : HAN.test(s) ? cn : null; if (pkg) { if (!groups.has(pkg)) groups.set(pkg, new Set()); groups.get(pkg).add(c); } }
        for (const [pkg, set] of groups) plan.push(go(pkg, set).then(async () => { if (set.size && pkg === cn && cn !== 'noto-sans-sc') await go('noto-sans-sc', set); if (set.size && /-(sc|kr)$/.test(pkg)) await go('noto-sans-jp', set); groups.get(pkg).forEach(() => 0); }));
        await Promise.all(plan);
        const rest = new Set(); for (const c of k.left) { const s = String.fromCodePoint(c); let has = false; for (const f of extra.values()) if (f.faces.some(z => inRange(z.range, c) && z.font.map.has(c))) has = true; if (!has && !s.match(EMOJI)) rest.add(c); }
        for (const pkg of SYMBOLS) await go(pkg, rest);
      }
      this.extra = new Map([...(this.extra || []), ...extra]);
      if (shaped && !this.hb) { this.hb = await shaper(); }
      if (doc !== document) { this.docs.add(doc); for (const f of families.values()) for (const z of f.faces) if (z.data && !(z.worn || (z.worn = new Set())).has(doc)) { z.worn.add(doc); await wear(doc, z); } }
      const tail = Array.from(this.extra.values()).map(f => '"' + f.css + '"').join(', ');
      const put = (e, id) => { const fam = families.get(id); e.style.setProperty('font-family', '"' + (fam ? fam.css : id) + '"' + (tail ? ', ' + tail : '') + ', sans-serif', 'important'); };
      changes.forEach(([e, id]) => put(e, id));
      // A rule of the page may name again the typeface its parent has: that one is set by hand too.
      const done = new Set(changes.map(c => c[0]));
      all.forEach(e => { const id = ids.get(e); if (id && !done.has(e) && !/^["']?(PP-|KaTeX)/.test(win.getComputedStyle(e).fontFamily)) put(e, id); });
      this.styles.clear(); this.rises.clear();
      return this;
    }
    // The document's own typefaces: only the weights it uses.
    async base(k, left) {
      const fam = family(k.fam);
      if (DM[k.fam]) {
        const rows = DM[k.fam].filter(r => !!r[3] === k.italic), pick = k.bold ? rows.filter(r => r[2] > 550) : rows.filter(r => r[1] < 551);
        await Promise.all((pick.length ? pick : rows).map(r => face(fam, HERE + 'fonts/' + r[0] + '.ttf', { lo: r[1], hi: r[2], italic: !!r[3] })));
      } else if (/^KaTeX_/.test(k.fam)) {
        const n = k.fam.slice(6), has = KATEX_FACES[n] || 'R', names = { R: 'Regular', B: 'Bold', I: 'Italic', J: 'BoldItalic' };
        await Promise.all(Array.from(has).map(c => face(fam, KATEX + 'KaTeX_' + n + '-' + names[c] + '.ttf', { lo: /[BJ]/.test(c) ? 551 : 1, hi: /[RI]/.test(c) && /B|J/.test(has) ? 550 : 1000, italic: /[IJ]/.test(c), page: true })));
      } else {
        const set = new Set(left);
        await borrow(k.fam, k.bold, k.italic, set);
        if (k.italic && !fam.faces.some(f => f.italic)) await borrow(k.fam, k.bold, false, new Set(left));
      }
      for (const c of [...left]) if (fam.faces.some(f => inRange(f.range, c) && f.font.map.has(c))) left.delete(c);
      k.left = left;
    }
    /* Which face draws a character: the first family of the list that has it. */
    style(cs, k) {
      const key = cs.fontFamily + '|' + cs.fontWeight + '|' + cs.fontStyle + '|' + cs.fontSize + '|' + cs.letterSpacing + '|' + cs.textTransform + '|' + cs.fontVariantCaps + '|' + cs.color + '|' + cs.fontKerning + '|' + k;
      let s = this.styles.get(key);
      if (!s) {
        const w = +cs.fontWeight, it = /italic|oblique/.test(cs.fontStyle);
        const faces = [].concat(...listed(cs.fontFamily).map(byCss).filter(Boolean).map(f => { const a = f.faces.filter(z => w >= z.lo && w <= z.hi), b = a.length ? a : f.faces, c = b.filter(z => z.italic === it); return c.length ? c : b; }));
        s = { key, faces, italic: it, weight: w, upper: cs.textTransform, small: /small-caps/.test(cs.fontVariantCaps), color: cs.color, css: cs.fontFamily, words: new Map(), fs: px(cs.fontSize) * k, chars: new Map() };
        const sp = faces.find(f => f.font.map.has(32)); s.space = sp ? sp.font.adv(sp.font.map.get(32)) : 0.27;
        this.styles.set(key, s);
      }
      return s;
    }
    faceOf(s, c) {
      let f = s.chars.get(c);
      if (f === undefined) { f = s.faces.find(z => inRange(z.range, c) && z.font.map.has(c)) || null; s.chars.set(c, f); }
      return f;
    }
    pick(t, cs) { const s = this.style(cs, 1); return Array.from(t).map(c => this.faceOf(s, c.codePointAt(0))); }
    plain() { const f = families.get('DM Sans'); return f && (f.faces.find(z => z.lo === 1 && !z.italic) || f.faces[0]) || (families.size ? Array.from(families.values()).map(x => x.faces[0]).find(Boolean) : null); }
    use(f) {
      let u = this.usedFaces.get(f);
      if (!u) { u = new Used(f, this.usedFaces.size + 1); u.id = this.out.ref(); this.usedFaces.set(f, u); this.res.Font[u.name] = u.id; }
      return u;
    }
    /* From the top of a line's box down to the line the letters stand on. */
    rise(cs) {
      const key = cs.fontFamily + '|' + cs.fontWeight + '|' + cs.fontStyle + '|' + cs.fontSize;
      let v = this.rises.get(key);
      if (v === undefined) {
        const d = document.createElement('div'), t = document.createElement('span'), i = document.createElement('i');
        d.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;white-space:pre;line-height:normal;text-rendering:geometricPrecision';
        d.style.setProperty('font-family', cs.fontFamily); d.style.fontSize = cs.fontSize; d.style.fontWeight = cs.fontWeight; d.style.fontStyle = cs.fontStyle;
        t.textContent = 'x'; i.style.cssText = 'display:inline-block;width:0;height:0';
        d.append(t, i); document.body.appendChild(d);
        const r = document.createRange(); r.selectNodeContents(t.firstChild);
        v = i.getBoundingClientRect().bottom - r.getBoundingClientRect().top;
        d.remove(); this.rises.set(key, v);
      }
      return v;
    }

    // Whether this browser gives the hyphen it sets at a line's end a box of its own.
    hyphens() {
      if (this.hy === undefined) {
        const d = document.createElement('div'), r = document.createRange();
        d.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;width:3em;hyphens:manual'; d.textContent = 'mmmm\u00ADmmmm';
        document.body.appendChild(d); r.setStart(d.firstChild, 5); r.setEnd(d.firstChild, 6);
        this.hy = r.getClientRects().length > 1; d.remove();
      }
      return this.hy;
    }

    /* ── A word as glyphs, each with its distance from the word's left edge ──
       Measured once for each word and style, then used again. */
    glyphs(st, node, word, a, b, q, r, read) {
      let g = st.words.get(word);
      if (g) return g;
      const p = pieces(word)[0], w = q.width;
      if (p && p[2] === true) g = this.shape(st, word, w, st.fs);
      else if (p && p[2] === 'emoji') g = [this.stampOf(st, word, w)];
      else {
        const one = i => spot(read(a + i, a + i + (word.codePointAt(i) > 0xFFFF ? 2 : 1)));
        g = this.spell(st, word, i => { const z = one(i); return z ? z.left - q.left : 0; }, st.fs, i => { const z = one(i); return z ? z.width : 0; });
      }
      st.words.set(word, g);
      return g;
    }
    spell(st, word, left, fs, wide) {
      const out = [];
      for (let i = 0; i < word.length;) {
        const c = word.codePointAt(i), ch = String.fromCodePoint(c), at_ = i; i += ch.length;
        if (UNSEEN.test(ch)) continue;
        let shown = ch, k = 1;
        if (st.upper === 'uppercase' || (st.upper === 'capitalize' && at_ === 0)) shown = ch.toUpperCase(); else if (st.upper === 'lowercase') shown = ch.toLowerCase();
        if (st.small && shown === ch && ch.toUpperCase() !== ch) { shown = ch.toUpperCase(); k = 0.7; }
        let x = left(at_);
        const faces = Array.from(shown).map(s => this.faceOf(st, s.codePointAt(0)));
        if (faces.some(f => !f)) { out.push(Object.assign(this.stampOf(st, shown, wide(at_)), { x })); continue; }
        Array.from(shown).forEach((s, n) => { const f = faces[n], gid = f.font.map.get(s.codePointAt(0)), adv = f.font.adv(gid); out.push({ f, x, k, adv, code: this.use(f).code(gid, n ? '' : ch) }); x += adv * fs * k; });
      }
      return out;
    }
    // Letters that join, stack or move: HarfBuzz, the shaper the browser itself uses, says which glyphs and where.
    shape(st, word, w, fs) {
      const hb = this.hb, runs = []; let ok = !!hb;
      for (const ch of word) {
        const c = ch.codePointAt(0), last = runs[runs.length - 1]; let f = this.faceOf(st, c);
        if (UNSEEN.test(ch) || /\p{M}/u.test(ch)) f = last && (last.f.font.map.has(c) || UNSEEN.test(ch)) ? last.f : f;
        if (!f) { ok = false; break; }
        if (last && last.f === f) last.t += ch; else runs.push({ f, t: ch });
      }
      if (!ok) return [this.stampOf(st, word, w)];
      const out = []; let total = 0, rtl = false;
      for (const run of runs) {
        let F = this.shapers.get(run.f);
        if (!F) { const u = run.f.font.u8; F = new hb.Font(new hb.Face(new hb.Blob(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)))); this.shapers.set(run.f, F); }
        const B = new hb.Buffer(); B.addText(run.t); B.guessSegmentProperties(); hb.shape(F, B);
        run.F = F; run.g = B.getGlyphInfos(); run.p = B.getGlyphPositions(); run.w = run.p.reduce((s, p) => s + p.xAdvance, 0) / run.f.font.em; total += run.w;
        if (RTL.test(run.t)) rtl = true;
      }
      if (rtl) runs.reverse();
      const fit = Math.abs(w - total * fs) > fs * 0.02 && total ? w / (total * fs) : 1;
      let pen = 0, first = true;
      for (const run of runs) {
        const em = run.f.font.em, cl = run.g.map(g => g.cluster), starts = [...new Set(cl)].sort((x, y) => x - y);
        run.g.forEach((g, i) => {
          const P = run.p[i], c = g.cluster, end = starts[starts.indexOf(c) + 1], letter = run.t.slice(c, end === undefined ? run.t.length : end), own = cl.indexOf(c) === i ? letter : '';
          const x = pen + P.xOffset / em * fs * fit, dy = P.yOffset / em * fs;
          // Right to left, a reader of PDFs turns the letters round itself, so each stands as one glyph: its dots and vowel marks are drawn.
          if (rtl && !P.xAdvance) { const o = this.outline_(run, g.codepoint); if (o.length) out.push({ path: o, x, dy, z: fs / em }); }
          else out.push({ f: run.f, x, dy: rtl ? 0 : dy, adv: run.f.font.adv(g.codepoint), code: this.use(run.f).code(g.codepoint, rtl ? base(cl, run, i, letter) : own), text: rtl ? undefined : word, first });
          pen += P.xAdvance / em * fs * fit; first = false;
        });
      }
      return out;
    }
    outline_(run, gid) {
      const hb = this.hb, k = run.f.url + gid;
      if (!this.outlines) {
        const d = this.outlines = new Map(), F = d.draw = new hb.DrawFuncs(), put = t => (...a) => { const n = { M: 2, L: 2, C: 6, Z: 0 }[t]; d.to.push([t].concat(a.slice(0, n))); };
        F.setMoveToFunc(put('M')); F.setLineToFunc(put('L')); F.setCubicToFunc(put('C')); F.setClosePathFunc(put('Z'));
      }
      if (!this.outlines.has(k)) { this.outlines.to = []; run.F.drawGlyph(gid, this.outlines.draw); this.outlines.set(k, this.outlines.to); }
      return this.outlines.get(k);
    }
    // A character no embedded typeface has, as a picture sharp enough to print.
    stampOf(st, t, w) {
      const fs = st.fs, key = t + '|' + st.color + '|' + st.weight + '|' + st.italic + '|' + Math.round(fs * 2);
      let p = this.stamps.get(key);
      if (!p) {
        const k = Math.max(3, Math.min(8, 96 / fs)), pad = fs * 0.15, c = document.createElement('canvas'), g = c.getContext('2d'), f = (st.italic ? 'italic ' : '') + st.weight + ' ' + fs + 'px ' + st.css;
        g.font = f;
        const W = Math.max(w || 0, g.measureText(t).width) + 2 * pad, up = fs * 1.25, H = fs * 1.75;
        c.width = Math.ceil(W * k); c.height = Math.ceil(H * k);
        g.scale(k, k); g.font = f; g.fillStyle = st.color; g.textBaseline = 'alphabetic'; g.fillText(t, pad, up);
        p = { name: this.pixels(g.getImageData(0, 0, c.width, c.height)), w: c.width / k, h: c.height / k, up, pad };
        this.stamps.set(key, p);
      }
      return { pic: p, x: 0, w: w || p.w - 2 * p.pad, say: t };
    }

    /* ── Pictures ── */
    x(id) { const n = 'X' + id; this.res.XObject[n] = id; return n; }
    // Pixels without loss: each row written as its difference from the one above, which deflates well.
    pixels(d) {
      const W = d.width, H = d.height, s = d.data, rgb = new Uint8Array(H * (1 + W * 3)), a = new Uint8Array(H * (1 + W)); let clear = false, o = 0, p = 0;
      for (let y = 0; y < H; y++) {
        rgb[o++] = 2; a[p++] = 2;
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4, u = i - W * 4;
          for (let k = 0; k < 3; k++) rgb[o++] = s[i + k] - (y ? s[u + k] : 0);
          a[p++] = s[i + 3] - (y ? s[u + 3] : 0);
          if (s[i + 3] !== 255) clear = true;
        }
      }
      const head = (c, n) => '/Type/XObject/Subtype/Image/Width ' + W + '/Height ' + H + '/ColorSpace/' + c + '/BitsPerComponent 8/DecodeParms<</Predictor 15/Colors ' + n + '/Columns ' + W + '>>';
      const plain = typeof CompressionStream === 'undefined';
      if (plain) throw new Error('This browser is too old to make the file.');
      const mask = clear ? '/SMask ' + this.out.stream(head('DeviceGray', 1), a) + ' 0 R' : '';
      return this.x(this.out.stream(head('DeviceRGB', 3) + mask, rgb));
    }
    /* Every picture on the pages, read before the first page is written. */
    async pictures(root) {
      const want = new Map();
      root.querySelectorAll('img').forEach(im => { const u = im.currentSrc || im.src; if (u) want.set(u, Math.max(want.get(u) || 0, im.getBoundingClientRect().width)); });
      root.querySelectorAll('image').forEach(im => { const h = im.getAttribute('href') || im.getAttributeNS('http://www.w3.org/1999/xlink', 'href'); if (h) { const u = new URL(h, document.baseURI).href; want.set(u, Math.max(want.get(u) || 0, im.getBoundingClientRect().width)); } });
      const jobs = Array.from(want).filter(([u]) => !this.pics.has(u));
      for (let i = 0; i < jobs.length; i += 6) await Promise.all(jobs.slice(i, i + 6).map(async ([u, w]) => {
        let p = null;
        try { p = await this.picture(u, w); } catch (e) { /* its site does not allow it to be read */ }
        if (!p) this.missing++;
        this.pics.set(u, p);
      }));
    }
    async picture(url, wide) {
      let r = null;
      const inside = /^(data|blob):/.test(url);
      for (const o of inside ? [{}] : [{ mode: 'cors', credentials: 'same-origin' }, { mode: 'cors', credentials: 'same-origin', cache: 'reload' }]) { try { r = await fetch(url, o); if (r.ok) break; } catch (e) { r = null; } }
      if (!r || !r.ok) return null;
      const blob = await r.blob(), u8 = new Uint8Array(await blob.arrayBuffer()), head = String.fromCharCode(...u8.subarray(0, 300));
      if (/svg/.test(blob.type) || /<svg[\s>]/.test(head) || /^\s*<\?xml/.test(head)) { const p = await this.vector(new TextDecoder().decode(u8)); if (p) return p; }
      const need = Math.max(1, Math.ceil(wide * 300 / 96));         // 300 dots an inch at the size it is shown
      if (u8[0] === 0xFF && u8[1] === 0xD8) {
        const j = jpeg(u8);
        if (j && j.turn <= 1 && j.n !== 4 && j.w <= need * 1.6) return { name: this.x(this.asis(u8, j)), w: j.w, h: j.h };
      }
      const im = await decode(blob.type ? blob : new Blob([u8], { type: 'image/png' })), W = im.width || im.naturalWidth, H = im.height || im.naturalHeight;
      if (!W || !H) return null;
      const k = Math.min(1, need / W, Math.sqrt(16e6 / (W * H))), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
      const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height);
      let solid = true, few = new Set();
      for (let i = 3; i < d.data.length; i += 4) if (d.data[i] !== 255) { solid = false; break; }
      for (let i = 0, step = 4 * Math.max(1, Math.floor(d.data.length / 4 / 4000)); i < d.data.length; i += step) few.add(d.data[i] << 16 | d.data[i + 1] << 8 | d.data[i + 2]);
      // A photograph goes in as a JPEG; a drawing or a screenshot keeps every pixel.
      if (solid && few.size > 1200) { const b = await new Promise(q => c.toBlob(q, 'image/jpeg', 0.92)); if (b) { const z = new Uint8Array(await b.arrayBuffer()), j = jpeg(z); if (j) return { name: this.x(this.asis(z, j)), w: j.w, h: j.h }; } }
      return { name: this.pixels(d), w: c.width, h: c.height };
    }
    asis(u8, j) { return this.out.add('<</Type/XObject/Subtype/Image/Width ' + j.w + '/Height ' + j.h + '/ColorSpace/' + (j.n === 1 ? 'DeviceGray' : 'DeviceRGB') + '/BitsPerComponent 8/Filter/DCTDecode/Length ' + u8.length + '>>', u8); }
    /* A picture that is itself a drawing stays one. It is opened in a frame that can run nothing and fetch nothing. */
    async vector(text) {
      if (/<(filter|mask|foreignObject|animate|set)\b|mix-blend|<image[^>]+href=["']http/i.test(text)) return null;
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-same-origin'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
      f.style.cssText = 'position:fixed;left:-20000px;top:0;width:2000px;height:2000px;border:0';
      const svg = text.slice(text.search(/<svg[\s>]/i)).replace(/<script[\s\S]*?<\/script>/gi, '');
      f.srcdoc = '<!DOCTYPE html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; font-src data: blob:"><style>html,body{margin:0}svg{display:block}</style>' + svg;
      const ready = new Promise((ok, no) => { f.onload = ok; setTimeout(no, 8000); });
      this.hosts.push(f); document.body.appendChild(f);
      try { await ready; } catch (e) { return null; }
      const doc = f.contentDocument, el = doc && doc.querySelector('svg');
      if (!el) return null;
      const vb = el.viewBox && el.viewBox.baseVal, r = el.getBoundingClientRect();
      if (!el.getAttribute('viewBox') && !el.getAttribute('width')) return null;
      if (vb && vb.width && !/^[\d.]+(px)?$/.test(el.getAttribute('width') || '')) { el.style.width = vb.width + 'px'; el.style.height = vb.height + 'px'; }
      else if (!r.width || !r.height) return null;
      await this.dress(el, { plain: false });
      return { svg: el, win: f.contentWindow };
    }

    /* ── Things a page names ── */
    alpha(f, s) {
      if (f > 0.998 && s > 0.998) { if (!this.alphas.has('A0')) { this.alphas.set('A0', 1); this.res.ExtGState.A0 = this.out.add('<</Type/ExtGState/ca 1/CA 1>>'); } return 'A0'; }
      const k = num(f) + ' ' + num(s);
      if (!this.alphas.has(k)) { const n = 'A' + (this.alphas.size + 1); this.alphas.set(k, n); this.res.ExtGState[n] = this.out.add('<</Type/ExtGState/ca ' + num(f) + '/CA ' + num(s) + '>>'); }
      return this.alphas.get(k);
    }
    // A group that is only filled paths, kept once for every place that uses it.
    form(n) {
      if (this.forms.has(n)) return this.forms.get(n);
      let s = '', ok = true, box = [1e9, 1e9, -1e9, -1e9], one = null;
      const go = (el, m) => {
        const tag = el.tagName.toLowerCase(), T = turned(el, null), q = T ? mul(m, T) : m;
        if (['fill', 'stroke', 'opacity', 'style', 'clip-path', 'class'].some(a => el.hasAttribute(a) && el !== n)) ok = false;
        if (/^(g|symbol)$/.test(tag)) { for (const k of el.children) go(k, q); return; }
        const g = tag === 'path' ? shape(el, null) : null;
        if (!g) { ok = false; return; }
        g.forEach(z => { for (let i = 1; i < z.length; i += 2) { const p = at(q, z[i], z[i + 1]); box = [Math.min(box[0], p[0]), Math.min(box[1], p[1]), Math.max(box[2], p[0]), Math.max(box[3], p[1])]; } });
        s += ops(g, q === I ? null : q, box[2] - box[0] > 300 ? 1 : 3) + 'f\n';
      };
      go(n, I);
      if (ok && s) { const id = this.out.stream('/Type/XObject/Subtype/Form/BBox[' + nums([box[0] - 1, box[1] - 1, box[2] + 1, box[3] + 1], 1) + ']/Resources<<>>', s); one = { name: this.x(id), quiet: true }; }
      this.forms.set(n, one);
      return one;
    }
    server(n, segs, m, painter) {
      const tag = n.tagName.toLowerCase(), base = mul(this.base_ || I, m), g = k => { for (let e = n, i = 0; e && i < 5; i++) { if (e.hasAttribute(k)) return e.getAttribute(k); const h = e.getAttribute('href') || e.getAttributeNS('http://www.w3.org/1999/xlink', 'href'); e = h && n.getRootNode().getElementById(h.slice(1)); } return null; };
      let b = [1e9, 1e9, -1e9, -1e9];
      (segs || []).forEach(s => { for (let i = 1; i < s.length; i += 2) b = [Math.min(b[0], s[i]), Math.min(b[1], s[i + 1]), Math.max(b[2], s[i]), Math.max(b[3], s[i + 1])]; });
      const T = n.patternTransform || n.gradientTransform, t = T && T.baseVal.numberOfItems ? mat(T.baseVal.consolidate().matrix) : I;
      const units = tag === 'pattern' ? g('patternUnits') : g('gradientUnits'), own = units === 'userSpaceOnUse', bb = [b[2] - b[0], 0, 0, b[3] - b[1], b[0], b[1]];
      if (!own && !(b[2] > b[0] && b[3] > b[1])) return null;
      const add = body => { const id = typeof body === 'string' ? this.out.add(body) : body, k = 'P' + id; this.res.Pattern[k] = id; return { name: k }; };
      if (tag === 'pattern') {
        const v = k => { const s = g(k) || '0', f = parseFloat(s) / (/%/.test(s) ? 100 : 1) || 0; return own ? f : f * (/y|height/.test(k) ? bb[3] : bb[0]); };
        const w = v('width'), h = v('height'), key = n.id + nums(mul(base, t), 3);
        if (!w || !h) return null;
        if (this.servers.has(key)) return this.servers.get(key);
        const sub = new Painter(this, { left: 0, top: 0 }), win = n.ownerDocument.defaultView, st = sub.look(n, null, false, win), kept = this.base_; this.base_ = I;
        for (const k of n.children) sub.node(k, I, { win, op: 1, st, use: false });
        this.base_ = kept;
        const id = this.out.stream('/Type/Pattern/PatternType 1/PaintType 1/TilingType 1/BBox[0 0 ' + num(w) + ' ' + num(h) + ']/XStep ' + num(w) + '/YStep ' + num(h) + '/Resources ' + this.resId + ' 0 R/Matrix[' + nums(mul(mul(base, t), [1, 0, 0, 1, v('x') + (own ? 0 : b[0]), v('y') + (own ? 0 : b[1])]), 5) + ']', sub.s.join('\n')), p = add(id);
        this.servers.set(key, p);
        return p;
      }
      if (!/gradient$/.test(tag)) return null;
      let from = n; for (let i = 0; i < 5 && from && !from.querySelector('stop'); i++) { const h = from.getAttribute('href') || from.getAttributeNS('http://www.w3.org/1999/xlink', 'href'); from = h && n.getRootNode().getElementById(h.slice(1)); }
      const stops = from ? Array.from(from.querySelectorAll('stop')).map(s => { const cs = s.ownerDocument.defaultView.getComputedStyle(s), o = s.getAttribute('offset') || '0', c = rgba(cs.stopColor); return { o: Math.min(1, Math.max(0, parseFloat(o) / (/%/.test(o) ? 100 : 1) || 0)), c, a: c[3] * parseFloat(cs.stopOpacity) }; }) : [];
      if (!stops.length) return null;
      const mean = stops.reduce((s, q) => s + q.a, 0) / stops.length;
      if (stops.length === 1 || mean < 0.5) return { c: stops[0].c.slice(0, 3).concat(mean) };       // a faint sheen over a colour
      const fn = (a, z) => '<</FunctionType 2/Domain[0 1]/C0[' + nums(a.c.slice(0, 3)) + ']/C1[' + nums(z.c.slice(0, 3)) + ']/N 1>>', S = [{ o: 0, c: stops[0].c }].concat(stops, [{ o: 1, c: stops[stops.length - 1].c }]);
      const F = '<</FunctionType 3/Domain[0 1]/Functions[' + S.slice(1).map((s, i) => fn(S[i], s)).join('') + ']/Bounds[' + S.slice(1, -1).map((s, i) => num(Math.min(1, s.o + i * 1e-5), 6)).join(' ') + ']/Encode[' + S.slice(1).map(() => '0 1').join(' ') + ']>>';
      const v = (k, d) => { const s = g(k) === null ? d : g(k), f = parseFloat(s); return /%/.test(s) ? f / 100 * (own ? (n.ownerSVGElement ? n.ownerSVGElement.viewBox.baseVal.width : 1) : 1) : f; };
      const co = tag === 'lineargradient' ? [v('x1', '0'), v('y1', '0'), v('x2', '1'), v('y2', '0')] : [v('fx', g('cx') || '.5'), v('fy', g('cy') || '.5'), 0, v('cx', '.5'), v('cy', '.5'), v('r', '.5')];
      const M = mul(own ? base : mul(base, bb), t);
      return add('<</Type/Pattern/PatternType 2/Matrix[' + nums(M, 5) + ']/Shading<</ShadingType ' + (tag === 'lineargradient' ? 2 : 3) + '/ColorSpace/DeviceRGB/Coords[' + nums(co, 5) + ']/Extend[true true]/Function ' + F + '>>>>');
    }

    /* ── Places and links ── */
    mark(id, b) { if (b && !this.spots.has(id)) this.spots.set(id, { page: this.pages.length, y: b.y }); }
    link(a, b, h) {
      h = h || a.getAttribute('href');
      if (!h || b.w < 0.5 || b.h < 0.5) return;
      if (h[0] === '#') { if (h.length > 1) { let id = h.slice(1); try { id = decodeURIComponent(id); } catch (e) { /* kept as written */ } this.now.links.push({ b, id }); } return; }
      let u; try { u = new URL(h, document.baseURI).href; } catch (e) { return; }
      if (/^(https?|mailto|tel|ftp):/i.test(u)) this.web(u, b);
    }
    web(u, b) { this.now.links.push({ b, u }); }

    /* ── Pages in, file out ── */
    async add(list, o) {
      o = o || {};
      const all = Array.from(list), go = o.onProgress || (() => {}); let last = performance.now();
      if (all[0]) for (const p of all) await this.pictures(p);
      for (const [i, el] of all.entries()) {
        if (o.cancelled && o.cancelled()) return false;
        this.write(el, o);
        if (performance.now() - last > 40) { go((i + 1) / all.length, this.pages.length); await tick(); last = performance.now(); }
      }
      go(1, this.pages.length);
      return true;
    }
    write(el, o) {
      const r = el.getBoundingClientRect(), W = o.w || r.width * PT, H = o.h || r.height * PT, sx = W / r.width, sy = H / r.height, base = [sx, 0, 0, -sy, 0, H];
      const p = new Painter(this, r), page = this.now = { id: this.out.ref(), links: [], base, W, H };
      this.base_ = base;
      p.put(nums(base, 5) + ' cm');
      const win = el.ownerDocument.defaultView;
      if (el.tagName.toLowerCase() === 'svg') p.svg(el, win.getComputedStyle(el), { win, op: 1, k: 1, lines: [], html: false }); else p.walk(el, { win, op: 1, k: 1, lines: [], cs: null });
      page.body = this.out.stream('', p.s.join('\n'));
      this.pages.push(page);
      return page;
    }
    outline(list) { this.marks = list; }
    async finish() {
      const out = this.out, dest = s => { const p = this.pages[s.page], q = at(p.base, 0, s.y); return '[' + p.id + ' 0 R/XYZ 0 ' + num(Math.min(p.H, q[1] + 6), 1) + ' null]'; };
      for (const p of this.pages) {
        const notes = p.links.map(l => {
          const a = at(p.base, l.b.x, l.b.y), z = at(p.base, l.b.x + l.b.w, l.b.y + l.b.h), s = l.id !== undefined && this.spots.get(l.id);
          if (l.id !== undefined && !s) return '';
          return out.add('<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[' + nums([a[0], z[1], z[0], a[1]], 2) + ']' + (s ? '/Dest' + dest(s) : '/A<</S/URI/URI(' + encodeURI(decodeSafe(l.u)).replace(/[\\()]/g, '\\$&') + ')>>') + '>>') + ' 0 R';
        }).filter(Boolean);
        out.set(p.id, '<</Type/Page/Parent ' + this.rootPages + ' 0 R/MediaBox[0 0 ' + num(p.W) + ' ' + num(p.H) + ']/Resources ' + this.resId + ' 0 R/Contents ' + p.body + ' 0 R' + (notes.length ? '/Annots[' + notes.join(' ') + ']' : '') + '>>');
      }
      for (const u of this.usedFaces.values()) { u.write(out, u.id); await tick(); }
      const group = o => '<<' + Object.keys(o).map(k => '/' + k + ' ' + o[k] + ' 0 R').join('') + '>>';
      out.set(this.resId, '<<' + Object.keys(this.res).map(k => '/' + k + group(this.res[k])).join('') + '>>');
      out.set(this.rootPages, '<</Type/Pages/Kids[' + this.pages.map(p => p.id + ' 0 R').join(' ') + ']/Count ' + this.pages.length + '>>');
      const marks = this.bookmarks(dest), m = this.meta, d = new Date(), two = n => String(n).padStart(2, '0'), z = -d.getTimezoneOffset();
      const when = '(D:' + d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + two(d.getHours()) + two(d.getMinutes()) + two(d.getSeconds()) + (z < 0 ? '-' : '+') + two(Math.floor(Math.abs(z) / 60)) + "'" + two(Math.abs(z) % 60) + "')";
      const root = out.add('<</Type/Catalog/Pages ' + this.rootPages + ' 0 R' + (marks ? '/Outlines ' + marks + ' 0 R/PageMode/UseOutlines' : '') + (m.lang ? '/Lang ' + say(m.lang) : '') + '/ViewerPreferences<</DisplayDocTitle true>>>>');
      const info = out.add('<<' + [['Title', m.title], ['Author', m.author], ['Subject', m.subject], ['Creator', m.creator], ['Producer', m.creator]].filter(p => p[1]).map(p => '/' + p[0] + ' ' + say(p[1])).join('') + '/CreationDate' + when + '/ModDate' + when + '>>');
      const blob = await out.blob(root, info);
      this.close();
      return { blob, pages: this.pages.length, missing: this.missing };
    }
    close() { this.hosts.forEach(h => h.remove()); this.hosts = []; }
    bookmarks(dest) {
      const list = this.marks.filter(k => k.title && this.spots.has(k.id));
      if (!list.length) return 0;
      const out = this.out, top = { id: out.ref(), kids: [], level: -1 }, way = [top];
      list.forEach(k => { const n = { id: out.ref(), k, kids: [], level: k.level }; while (way.length > 1 && way[way.length - 1].level >= k.level) way.pop(); const up = way[way.length - 1]; n.up = up; up.kids.push(n); way.push(n); });
      const total = n => n.kids.reduce((s, c) => s + 1 + total(c), 0);
      const put = n => n.kids.forEach((c, i) => {
        put(c);
        out.set(c.id, '<</Title ' + say(c.k.title) + '/Parent ' + n.id + ' 0 R' + (i ? '/Prev ' + n.kids[i - 1].id + ' 0 R' : '') + (n.kids[i + 1] ? '/Next ' + n.kids[i + 1].id + ' 0 R' : '') + (c.kids.length ? '/First ' + c.kids[0].id + ' 0 R/Last ' + c.kids[c.kids.length - 1].id + ' 0 R/Count ' + (n === top ? total(c) : -c.kids.length) : '') + '/Dest' + dest(this.spots.get(c.k.id)) + '>>');
      });
      put(top);
      out.set(top.id, '<</Type/Outlines/First ' + top.kids[0].id + ' 0 R/Last ' + top.kids[top.kids.length - 1].id + ' 0 R/Count ' + total(top) + '>>');
      return top.id;
    }
  }
  const decodeSafe = u => { try { return decodeURI(u); } catch (e) { return u; } };

  // The embedded typeface that stands for a CSS font list.
  function choose(ff) {
    for (const f of listed(ff)) {
      const k = f.toLowerCase();
      if (/^katex_/.test(k)) return f;
      if (k === 'dm sans' || k === 'dm mono') return k === 'dm sans' ? 'DM Sans' : 'DM Mono';
      if (/^pp-/.test(k)) return (byCss(f) || { id: 'DM Sans' }).id;
      if (TWIN[k] && (ALWAYS.test(k) || installed(f))) return TWIN[k];
    }
    return 'DM Sans';
  }
  async function decode(blob) {
    if (global.createImageBitmap) { try { return await createImageBitmap(blob); } catch (e) { /* tried as an element below */ } }
    const u = URL.createObjectURL(blob), im = new Image();
    try { im.src = u; await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
  }
  // What a JPEG says of itself: its size, its colours, and the way round it was taken.
  function jpeg(u) {
    const v = new DataView(u.buffer, u.byteOffset, u.byteLength); let turn = 1;
    for (let o = 2; o + 9 < u.length;) {
      if (u[o] !== 0xFF) return null;
      const m = u[o + 1], len = v.getUint16(o + 2);
      if (m === 0xE1 && v.getUint32(o + 4) === 0x45786966) {
        const t = o + 10, le = v.getUint16(t) === 0x4949, d = t + v.getUint32(t + 4, le);
        for (let i = 0, n = v.getUint16(d, le); i < n && d + 14 + i * 12 < u.length; i++) if (v.getUint16(d + 2 + i * 12, le) === 0x112) turn = v.getUint16(d + 10 + i * 12, le);
      }
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { h: v.getUint16(o + 5), w: v.getUint16(o + 7), n: u[o + 9], turn };
      o += 2 + len;
    }
    return null;
  }

  /* SVG sheets, each on paper of its own size (mm; pad: the margin round it). They stand in a shadow tree while they are
     measured, so the page's style sheet does not reach them, nor theirs the page. */
  async function sheetsPdf(list, o) {
    o = o || {};
    const job = new Job(o), host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:absolute;left:-20000px;top:0;width:0;height:0;overflow:visible;color:#000;text-rendering:geometricPrecision;font-variant-ligatures:none';
    document.body.appendChild(host);
    const tree = host.attachShadow({ mode: 'open' }), n = list.length;
    try {
      for (let i = 0; i < n; i++) {
        if (o.cancelled && o.cancelled()) return null;
        const s = typeof list[i] === 'function' ? list[i]() : list[i], W = s.w * 72 / 25.4, H = s.h * 72 / 25.4, page = document.createElement('div');
        page.style.cssText = 'position:relative;overflow:hidden;box-sizing:border-box;padding:' + (s.pad || 0) / 25.4 * 96 + 'px;background:#fff;color:#000;width:' + W / PT + 'px;height:' + H / PT + 'px';
        page.innerHTML = s.html || s.svg.replace(/^\s*<\?xml[^>]*>\s*/, '');
        const own = !s.html && page.querySelector('svg');
        if (own) own.style.cssText += ';display:block;width:100%;height:100%';
        tree.replaceChildren(page);
        await job.dress(page);
        await job.add([page], { w: W, h: H });
        if (o.onProgress) o.onProgress((i + 1) / n * 0.95, i + 1);
        await tick();
      }
      return await job.finish();
    } finally { host.remove(); job.close(); }
  }

  global.PagePDF = { open: o => new Job(o), sheets: sheetsPdf };
})(window);
