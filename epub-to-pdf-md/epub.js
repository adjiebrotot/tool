/* ──────────────────────────────────────────────────────────────────────────
   Opens an EPUB (2 or 3) and turns it into plain, clean page content.

     EpubBook.open(arrayBuffer) → {
       meta:     { title, authors, language, publisher, date },
       sections: [<section class="ch">, …]   one per file in reading order, each
                                             holding a flat list of blocks
       toc:      [{ label, depth, el }]      the book's own contents (or its headings)
       images:   Map(name → { name, bytes, type, url })
       words, fixedLayout }

   An EPUB is a zip of XHTML with the publisher's own stylesheets. The words
   are rebuilt element by element from a short list of allowed tags, so nothing
   from the book (a script, a form, a remote picture) reaches the page. What a
   stylesheet says about meaning is kept: italic, bold, centred, small caps,
   verse lines and hidden parts are read from the book's CSS, computed in a
   frame that can run no script and fetch nothing.
   ────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  class EpubError extends Error {}

  // Nodes copied into a page load what they point at; into this document, nothing.
  const INERT = document.implementation.createHTMLDocument('');
  const MATHML = 'http://www.w3.org/1998/Math/MathML';
  const XLINK = 'http://www.w3.org/1999/xlink';
  const TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp' };
  const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/webp': 'webp', 'image/avif': 'avif', 'image/bmp': 'bmp' };

  /* ── Zip and paths ── */
  function unzip(bytes) {
    return new Promise((resolve, reject) => {
      fflate.unzip(bytes, {
        // Sound, film and fonts are never shown, so they are never unpacked.
        filter: f => !/\.(mp3|m4a|aac|ogg|oga|opus|wav|mp4|m4v|mov|webm|ogv|otf|ttf|woff2?)$/i.test(f.name) && !/\/$/.test(f.name)
      }, (err, files) => err ? reject(new EpubError('This file could not be unpacked. An EPUB is a zip file inside, and this one is damaged or is something else.')) : resolve(files));
    });
  }
  function decodePath(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
  function resolvePath(base, rel) {
    const out = /^\//.test(rel) ? [] : base.split('/').slice(0, -1);
    rel.replace(/^\//, '').split('/').forEach(p => {
      if (p === '..') out.pop(); else if (p && p !== '.') out.push(p);
    });
    return out.join('/');
  }

  class Files {
    constructor(files) {
      this.map = new Map(); this.lower = new Map();
      Object.keys(files).forEach(k => {
        const name = k.replace(/\\/g, '/').replace(/^\.?\//, '');
        this.map.set(name, files[k]);
        this.lower.set(name.toLowerCase(), name);
      });
    }
    find(path) { return this.map.has(path) ? path : this.lower.get(path.toLowerCase()); }
    get(path) { const p = this.find(path); return p === undefined ? undefined : this.map.get(p); }
  }

  /* ── Text and XML ── */
  function decodeText(bytes) {
    let enc = 'utf-8';
    if (bytes[0] === 0xFF && bytes[1] === 0xFE) enc = 'utf-16le';
    else if (bytes[0] === 0xFE && bytes[1] === 0xFF) enc = 'utf-16be';
    else {
      const head = String.fromCharCode.apply(null, bytes.subarray(0, 200));
      const m = /^[^>]*encoding=["']([\w.:-]+)["']/.exec(head);
      if (m && !/^utf-?16/i.test(m[1])) enc = m[1];
    }
    try { return new TextDecoder(enc).decode(bytes); } catch (e) { return new TextDecoder().decode(bytes); }
  }
  const entityCache = {};
  // XML knows five named entities; books use &nbsp; and &mdash; all the same.
  function plainEntities(s) {
    return s.replace(/&([a-zA-Z][a-zA-Z0-9]*);/g, (m, n) => {
      if (/^(amp|lt|gt|quot|apos)$/.test(n)) return m;
      if (!(n in entityCache)) {
        const t = new DOMParser().parseFromString('<!doctype html><body>' + m, 'text/html').body.textContent;
        entityCache[n] = t === m ? '&amp;' + n + ';' : t;
      }
      return entityCache[n];
    });
  }
  function parseXml(bytes, isPage) {
    const text = plainEntities(decodeText(bytes).replace(/^\uFEFF/, '').replace(/^\s+/, ''));
    let doc = new DOMParser().parseFromString(text, 'application/xml');
    if (!doc.getElementsByTagName('parsererror').length) return doc;
    if (!isPage) return doc.documentElement.nodeName === 'parsererror' ? null : doc;
    // Not well formed: read it as a browser reads a web page. There a self-closed
    // <a id="x"/> or <title/> would stay open and swallow what follows.
    const html = text.replace(/<\?xml[^>]*\?>/, '')
      .replace(/<((?!(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr|image|path|rect|circle|use)\b)[a-zA-Z][\w:-]*)((?:\s+[^<>]*?)?)\/>/g, '<$1$2></$1>');
    doc = new DOMParser().parseFromString(html, 'text/html');
    return doc;
  }
  const byName = (root, name) => root ? Array.from(root.getElementsByTagNameNS('*', name)) : [];
  const squash = s => (s || '').replace(/[\s\u00AD]+/g, ' ').trim();
  const typeOf = el => ((el.getAttribute('epub:type') || '') + ' ' + (el.getAttribute('role') || '')).trim();

  /* ── The package: container, metadata, manifest, spine, contents ── */
  function readPackage(files) {
    let opfPath;
    const container = files.get('META-INF/container.xml');
    if (container) {
      const root = byName(parseXml(container), 'rootfile')[0];
      if (root) opfPath = decodePath(root.getAttribute('full-path') || '');
    }
    if (!opfPath || !files.get(opfPath)) opfPath = Array.from(files.map.keys()).find(k => /\.opf$/i.test(k));
    const opf = opfPath && parseXml(files.get(opfPath));
    if (!opf) throw new EpubError('This is not an EPUB: it has no package file listing its chapters.');

    const metaEl = byName(opf, 'metadata')[0];
    const dc = n => byName(metaEl, n).map(e => squash(e.textContent)).filter(Boolean);
    const props = byName(metaEl, 'meta');
    const prop = n => { const m = props.find(e => e.getAttribute('property') === n); return m ? squash(m.textContent) : ''; };
    const meta = {
      title: dc('title')[0] || '', authors: dc('creator'), language: dc('language')[0] || '',
      publisher: dc('publisher')[0] || '', date: (dc('date')[0] || '').slice(0, 10)
    };

    const items = new Map();
    byName(byName(opf, 'manifest')[0], 'item').forEach(it => {
      const href = decodePath((it.getAttribute('href') || '').split('#')[0]);
      items.set(it.getAttribute('id'), {
        id: it.getAttribute('id'), path: files.find(resolvePath(opfPath, href)), type: (it.getAttribute('media-type') || '').toLowerCase(),
        props: (it.getAttribute('properties') || '').split(/\s+/), fallback: it.getAttribute('fallback')
      });
    });
    const spineEl = byName(opf, 'spine')[0];
    const spine = [];
    byName(spineEl, 'itemref').forEach(ref => {
      let it = items.get(ref.getAttribute('idref'));
      // A chapter in a format readers need not know names another to use instead.
      for (let i = 0; it && i < 5 && !/html|svg|image\//.test(it.type) && it.fallback; i++) it = items.get(it.fallback);
      if (it && it.path && !spine.some(s => s.path === it.path)) spine.push(it);
    });
    if (!spine.length) throw new EpubError('This EPUB lists no chapters to read.');

    const list = Array.from(items.values());
    const coverMeta = props.find(e => e.getAttribute('name') === 'cover');
    const cover = list.find(i => i.props.includes('cover-image')) || (coverMeta && items.get(coverMeta.getAttribute('content')));
    const nav = list.find(i => i.props.includes('nav'));
    const ncx = items.get(spineEl.getAttribute('toc')) || list.find(i => i.type === 'application/x-dtbncx+xml');
    const layout = prop('rendition:layout') === 'pre-paginated' ||
      props.some(e => e.getAttribute('name') === 'fixed-layout' && e.getAttribute('content') === 'true');
    return { meta, spine, cover: cover && /^image\//.test(cover.type) ? cover : null, nav, ncx, fixedLayout: layout, types: new Map(list.map(i => [i.path, i.type])) };
  }

  // A book locked with DRM lists its own chapters as encrypted. Fonts alone may
  // be scrambled in a free book, and the page never uses them.
  function checkLocked(files, spine) {
    const enc = files.get('META-INF/encryption.xml');
    if (!enc) return;
    const doc = parseXml(enc);
    const paths = new Set(spine.map(s => s.path));
    if (byName(doc, 'CipherReference').some(r => paths.has(files.find(decodePath(r.getAttribute('URI') || '')))))
      throw new EpubError('This book is locked with DRM (copy protection), so its text is encrypted. Only the shop’s own reading app can open it.');
  }

  function readToc(files, pkg) {
    const out = [];
    const link = (base, href) => {
      if (!href) return null;
      const [p, frag] = href.split('#');
      return { path: p ? files.find(resolvePath(base, decodePath(p))) : base, frag: frag ? decodePath(frag) : '' };
    };
    if (pkg.nav && pkg.nav.path) {
      const doc = parseXml(files.get(pkg.nav.path), true);
      const navs = byName(doc, 'nav');
      const nav = navs.find(n => /\b(doc-)?toc\b/.test(typeOf(n))) || navs[0];
      const walk = (ol, depth) => Array.from(ol.children).filter(e => e.localName === 'li').forEach(li => {
        const head = Array.from(li.children).find(e => e.localName !== 'ol');
        const a = head && (head.localName === 'a' ? head : byName(head, 'a')[0] || head);
        const label = a && squash(a.textContent);
        if (label) out.push({ label, depth, to: link(pkg.nav.path, a.getAttribute('href')) });
        Array.from(li.children).filter(e => e.localName === 'ol').forEach(o => walk(o, depth + (label ? 1 : 0)));
      });
      const ol = nav && byName(nav, 'ol')[0];
      if (ol) walk(ol, 1);
      if (out.length) { pkg.navUsed = true; return out; }
    }
    if (pkg.ncx && pkg.ncx.path) {
      const walk = (el, depth) => Array.from(el.children).filter(e => e.localName === 'navPoint').forEach(np => {
        const kid = n => Array.from(np.children).find(e => e.localName === n);
        const label = squash(kid('navLabel') && kid('navLabel').textContent);
        const src = kid('content') && kid('content').getAttribute('src');
        if (label) out.push({ label, depth, to: link(pkg.ncx.path, src) });
        walk(np, depth + 1);
      });
      const map = byName(parseXml(files.get(pkg.ncx.path)), 'navMap')[0];
      if (map) walk(map, 1);
    }
    return out;
  }

  /* ── The frame that works out the book's CSS ── */
  function makeFrame() {
    return new Promise(resolve => {
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-same-origin'); // no scripts
      f.setAttribute('aria-hidden', 'true');
      f.tabIndex = -1;
      f.title = '';
      f.style.cssText = 'position:absolute;left:-99999px;top:0;width:680px;height:900px;border:0;visibility:hidden';
      f.onload = () => resolve(f);
      f.srcdoc = '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><style id="book"></style></head><body></body></html>';
      document.body.appendChild(f);
    });
  }

  // A picture's width and height, read from its first bytes (null when unsure).
  function pixels(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), ok = (w, h) => w > 0 && h > 0 ? [w, h] : null;
    try {
      if (b[0] === 0x89 && b[1] === 0x50) return ok(v.getUint32(16), v.getUint32(20));
      if (b[0] === 0x47 && b[1] === 0x49) return ok(v.getUint16(6, true), v.getUint16(8, true));
      if (b[0] === 0xFF && b[1] === 0xD8) {
        for (let i = 2; i < b.length - 9;) {
          if (b[i] !== 0xFF) return null;
          const m = b[i + 1];
          if (m === 0xFF) { i++; continue; }
          if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return ok(v.getUint16(i + 7), v.getUint16(i + 5));
          i += 2 + v.getUint16(i + 2);
        }
      }
    } catch (e) {}
    return null;
  }

  const INLINE_TAGS = new Set('a abbr acronym b bdi bdo big cite code data del dfn em font i ins kbd label mark q s samp small span strike strong sub sup time tt u var'.split(' '));
  const SKIP = new Set('script style head title meta link template noscript input button select textarea option datalist col colgroup rp param source track map area'.split(' '));
  const BLOCK_SEL = 'p,div,section,article,h1,h2,h3,h4,h5,h6,ul,ol,dl,table,pre,blockquote,figure,hr,address,aside,header,footer,main,nav';
  const MATH_TAGS = new Set('math semantics mrow mi mn mo ms mtext mspace mfrac msqrt mroot mstyle merror mpadded mphantom mfenced menclose msub msup msubsup munder mover munderover mmultiscripts mprescripts none mtable mtr mlabeledtr mtd'.split(' '));
  const MATH_ATTRS = 'display mathvariant stretchy fence separator form accent accentunder linethickness columnalign rowalign columnspan rowspan columnspacing rowspacing lspace rspace width height depth minsize maxsize largeop movablelimits displaystyle scriptlevel open close separators notation columnlines rowlines frame'.split(' ');
  const NOTE_RE = /\b(doc-)?(footnote|endnote|rearnote)\b/;

  /* ── One file of the book, rebuilt ── */
  class Builder {
    constructor(book, frame) {
      this.book = book; this.frame = frame; this.win = frame.contentWindow; this.doc = frame.contentDocument;
      this.cssText = null; this.cssCache = new Map();
      this.targets = new Map();  // "path#id" → the block it is in
      this.links = [];
    }

    css(path, depth) {
      const key = path;
      if (this.cssCache.has(key)) return this.cssCache.get(key);
      const bytes = this.book.files.get(path);
      const text = bytes ? this.cleanCss(decodeText(bytes), path, depth) : '';
      this.cssCache.set(key, text);
      return text;
    }
    cleanCss(text, path, depth) {
      let imports = '';
      text = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)["']?\s*\)?[^;]*;/gi, (m, href) => {
        if (depth < 3 && !/^[a-z]+:/i.test(href)) imports += this.css(resolvePath(path, decodePath(href)), depth + 1) + '\n';
        return '';
      });
      return imports + text.replace(/@(font-face|charset|namespace)[^{;]*(\{[^}]*\}|;)/gi, '').replace(/url\([^)]*\)/gi, 'none');
    }
    loadCss(src, path) {
      let css = '';
      byName(src.documentElement, 'link').concat(byName(src.documentElement, 'style'))
        .sort((a, b) => a.compareDocumentPosition(b) & 4 ? -1 : 1)
        .forEach(el => {
          if (el.closest && el.closest('svg')) return;
          const media = el.getAttribute('media');
          if (media && !/all|screen/i.test(media)) return;
          if (el.localName === 'style') css += this.cleanCss(el.textContent, path, 0) + '\n';
          else if (/^\s*stylesheet\s*$/i.test(el.getAttribute('rel') || '')) css += this.css(resolvePath(path, decodePath(el.getAttribute('href') || '')), 0) + '\n';
        });
      if (css !== this.cssText) { this.doc.getElementById('book').textContent = css; this.cssText = css; }
    }

    build(path) {
      this.path = path;
      this.pend = []; this.gap = false; this.brk = false;
      const section = document.createElement('section');
      section.className = 'ch';
      const type = this.book.types.get(path) || '';
      if (/^image\//.test(type) && !/svg/.test(type)) {
        const img = this.image(path, '');
        if (img) section.appendChild(this.wrapP(img));
        return section;
      }
      const src = parseXml(this.book.files.get(path), true);
      if (!src) return section;
      if (src.documentElement.localName === 'svg') {
        const img = this.svg(INERT.importNode(src.documentElement, true), null);
        if (img) section.appendChild(this.wrapP(img));
        return section;
      }
      const body = byName(src, 'body')[0];
      if (!body) return section;
      this.loadCss(src, path);

      // EPUB 3's switch: MathML when offered, else what the book falls back on.
      byName(body, 'switch').forEach(sw => {
        const kids = Array.from(sw.children);
        const pick = kids.find(k => k.localName === 'case' && k.getAttribute('required-namespace') === MATHML) || kids.find(k => k.localName === 'default');
        if (pick) sw.replaceWith(...Array.from(pick.childNodes)); else sw.remove();
      });
      // Addresses are set aside so that the frame has nothing to ask for.
      const all = body.getElementsByTagName('*');
      for (const el of all) for (const a of ['src', 'href', 'srcset', 'poster', 'data', 'background', 'type', 'classid']) {
        if (el.hasAttribute(a)) { el.setAttribute('data-x-' + a, el.getAttribute(a)); el.removeAttribute(a); }
      }
      for (const el of all) { const h = el.getAttributeNS(XLINK, 'href'); if (h != null) { el.setAttribute('data-x-href', h); el.removeAttributeNS(XLINK, 'href'); } }
      // The frame runs no scripts; without them the console has nothing to report.
      Array.from(all).forEach(e => { if (e.localName === 'script') e.remove(); });
      [body, ...all].forEach(e => { for (const a of Array.from(e.attributes)) if (/^on/i.test(a.name)) e.removeAttribute(a.name); });
      const html = src.documentElement;
      this.doc.documentElement.className = html.getAttribute('class') || '';
      const live = this.doc.importNode(body, true);
      this.doc.body.replaceWith(live);

      const lang = body.getAttribute('lang') || html.getAttribute('lang') || html.getAttribute('xml:lang') || this.book.meta.language;
      if (lang && /^[\w-]+$/.test(lang)) section.lang = lang;
      const dir = this.win.getComputedStyle(live).direction;
      if (dir === 'rtl') section.dir = 'rtl';

      if (live.id) this.pend.push(live.id);
      this.blocks(live, section);
      this.flushIds(section.lastElementChild || section);
      this.doc.body.replaceChildren();
      return section;
    }

    wrapP(node) { const p = document.createElement('p'); p.className = 'ta-c'; p.appendChild(node); return p; }

    /* ids: a link's target is remembered by the block that holds it. */
    flushIds(block) { this.pend.forEach(id => { const k = this.path + '#' + id; if (!this.targets.has(k)) this.targets.set(k, block); }); this.pend = []; }

    // A finished block goes in, with the space and page break waiting for it.
    emit(out, el, cs) {
      this.flushIds(el);
      if (cs) {
        const mt = parseFloat(cs.marginTop) || 0, mb = parseFloat(cs.marginBottom) || 0, ti = parseFloat(cs.textIndent) || 0;
        if (el.localName === 'p') {
          if (mb < 4) el.classList.add('tight');
          if (ti > 4 && !el.classList.contains('ta-c')) el.classList.add('ind');
          if (mt > 8) this.gap = true;
        }
        if (/^(page|always|left|right|recto|verso)$/.test(cs.breakBefore)) this.brk = true;
      }
      if (this.gap && out.lastElementChild) el.classList.add('gap');
      if (this.brk) { el.dataset.brk = '1'; this.brk = false; }
      this.gap = false;
      out.appendChild(el);
      return el;
    }

    isBlock(el, cs) {
      const d = cs.display;
      // A floated word (a drop capital, a line number) counts as a block in CSS, not here.
      if (INLINE_TAGS.has(el.localName) && (cs.float !== 'none' || /absolute|fixed/.test(cs.position))) return false;
      return !/^(inline|ruby|contents|none)/.test(d) || (d === 'contents' && !INLINE_TAGS.has(el.localName));
    }
    hidden(el, cs) { return cs.display === 'none' && !NOTE_RE.test(typeOf(el)); }

    /* The children of a container, as a flat run of blocks in `out`. */
    blocks(el, out) {
      let para = null;                       // loose text between blocks
      const paraCs = this.win.getComputedStyle(el);
      const close = () => {
        if (!para) return;
        while (para.lastChild && para.lastChild.localName === 'br') para.lastChild.remove();
        this.trim(para);
        if (this.filled(para)) { this.align(para, paraCs); para.classList.add('loose'); this.emit(out, para, null); }
        para = null;
      };
      const open = () => para || (para = document.createElement('p'));
      for (const n of Array.from(el.childNodes)) {
        if (n.nodeType === 3 || n.nodeType === 4) {
          if (para || /[^ \t\r\n\f]/.test(n.data)) this.text(n, open(), paraCs);
          continue;
        }
        if (n.nodeType !== 1) continue;
        const tag = n.localName;
        if (SKIP.has(tag)) continue;
        const cs = this.win.getComputedStyle(n);
        if (this.hidden(n, cs)) { if (n.id) this.pend.push(n.id); continue; }
        if (tag === 'br') { if (para) para.appendChild(document.createElement('br')); continue; }
        const inlineTag = INLINE_TAGS.has(tag);
        if (inlineTag && n.querySelector(BLOCK_SEL)) { close(); this.enter(n, cs, out); continue; }
        if (inlineTag && this.isBlock(n, cs)) {
          // A <span> shown as a block is a line: how most books set verse.
          const p = open();
          if (p.childNodes.length && p.lastChild.localName !== 'br') p.appendChild(document.createElement('br'));
          const dent = Math.round(((parseFloat(cs.marginLeft) || 0) + (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.textIndent) || 0)) / 16);
          if (dent > 0) p.appendChild(document.createTextNode('\u2003'.repeat(Math.min(dent, 12))));
          this.inline(n, cs, p, this.leafState(paraCs));
          p.appendChild(document.createElement('br'));
          continue;
        }
        if (n.namespaceURI === MATHML && tag === 'math') {
          if (n.getAttribute('display') === 'block') { close(); this.mathBlock(n, out); } else this.math(n, open());
          continue;
        }
        if (!this.isBlock(n, cs) && !n.matches(BLOCK_SEL) || /^(svg|img|audio|video|object|iframe|canvas|embed)$/.test(tag)) {
          this.inline(n, cs, open(), this.leafState(paraCs));
          continue;
        }
        close();
        this.block(n, cs, out);
      }
      close();
    }

    // Unwrap a container; the space around it goes to its first and last child.
    enter(n, cs, out) {
      if (n.id) this.pend.push(n.id);
      if (parseFloat(cs.marginTop) > 8) this.gap = true;
      if (/^(page|always|left|right|recto|verso)$/.test(cs.breakBefore)) this.brk = true;
      const before = out.lastElementChild;
      this.blocks(n, out);
      const last = out.lastElementChild;
      if (last && last !== before && parseFloat(cs.marginBottom) > 4) this.gap = true;
      if (/^(page|always|left|right|recto|verso)$/.test(cs.breakAfter)) this.brk = true;
    }

    block(n, cs, out) {
      const tag = n.localName;
      const type = typeOf(n);
      const cls = n.getAttribute('class') || '';
      if (NOTE_RE.test(type) || (/^(div|aside|p|li)$/.test(tag) && /(^|\s)(footnote|endnote)(\s|$)/i.test(cls) && tag !== 'li')) {
        const note = document.createElement('aside');
        note.className = 'note';
        if (n.id) this.pend.push(n.id);
        this.flushIds(note);
        if (n.querySelector(BLOCK_SEL)) this.blocks(n, note);
        else { const p = document.createElement('p'); this.leaf(n, cs, p); note.appendChild(p); }
        if (note.childNodes.length) this.emit(out, note, null);
        return;
      }
      if (/^h[1-6]$/.test(tag)) {
        if (n.id) this.pend.push(n.id);
        const h = document.createElement(tag);
        if (n.querySelector(BLOCK_SEL)) { this.enter(n, cs, out); return; }
        this.leaf(n, cs, h);
        if (this.filled(h)) this.emit(out, h, null), this.applyBreak(h, cs);
        return;
      }
      switch (tag) {
        case 'hr': { if (n.id) this.pend.push(n.id); this.emit(out, document.createElement('hr'), null); return; }
        case 'pre': {
          if (n.id) this.pend.push(n.id);
          n.querySelectorAll('br').forEach(b => b.replaceWith('\n'));
          const pre = document.createElement('pre');
          pre.textContent = n.textContent.replace(/^\r?\n/, '').replace(/\s+$/, '');
          const code = n.querySelector('code');
          const lang = /\b(?:lang(?:uage)?|brush:?)[-\s]([\w+#-]+)/.exec(cls + ' ' + (code ? code.getAttribute('class') || '' : ''));
          const named = lang ? lang[1] : (code && code.getAttribute('data-lang')) || n.getAttribute('data-lang');
          if (named) pre.dataset.lang = named;
          n.querySelectorAll('[id]').forEach(e => this.pend.push(e.id));
          if (pre.textContent) this.emit(out, pre, null);
          return;
        }
        case 'ul': case 'ol': case 'menu': return this.list(n, cs, out);
        case 'dl': return this.dl(n, out);
        case 'table': return this.table(n, cs, out);
        case 'blockquote': case 'figure': case 'aside': {
          const box = document.createElement(tag);
          if (n.id) this.pend.push(n.id);
          if (n.querySelector(BLOCK_SEL) || tag === 'figure') this.blocks(n, box);
          else { const p = document.createElement('p'); this.leaf(n, cs, p); if (this.filled(p)) box.appendChild(p); }
          if (box.childNodes.length) this.emit(out, box, null);
          return;
        }
        case 'figcaption': case 'caption': {
          const c = document.createElement(tag === 'caption' ? 'p' : 'figcaption');
          if (n.id) this.pend.push(n.id);
          if (n.querySelector(BLOCK_SEL)) this.blocks(n, c); else this.leaf(n, cs, c);
          if (this.filled(c)) this.emit(out, c, null);
          return;
        }
      }
      // A generic box: a paragraph when it holds only text, else its contents.
      const hasBlock = n.querySelector(BLOCK_SEL) || Array.from(n.children).some(c => !SKIP.has(c.localName) && c.namespaceURI !== MATHML &&
        !/^(svg|img|br)$/.test(c.localName) && this.isBlock(c, this.win.getComputedStyle(c))) || n.querySelector('math[display="block"]');
      if (hasBlock) { this.enter(n, cs, out); return; }
      if (n.id) this.pend.push(n.id);
      const p = document.createElement('p');
      this.leaf(n, cs, p);
      if (p.children.length === 1 && p.firstElementChild.localName === 'math' && !/[^\s.,;]/.test(Array.from(p.childNodes).filter(c => c.nodeType === 3).map(c => c.data).join(''))) p.classList.add('eq');
      if (this.filled(p)) this.emit(out, p, cs);
      else this.gap = true;                  // an empty paragraph is a space
      if (/^(page|always|left|right|recto|verso)$/.test(cs.breakAfter)) this.brk = true;
    }
    applyBreak(el, cs) { if (/^(page|always|left|right|recto|verso)$/.test(cs.breakBefore)) el.dataset.brk = '1'; }

    leafState(cs) { return { i: false, b: false, sc: false, mono: false, cs }; }
    align(el, cs) {
      const a = cs.textAlign;
      if (/center/.test(a)) el.classList.add('ta-c');
      else if ((a === 'right' || a === 'end') && cs.direction === 'ltr') el.classList.add('ta-r');
    }
    /* A text block's contents. Italic or bold set on the block itself is kept. */
    leaf(n, cs, el) {
      this.align(el, cs);
      const head = /^h/.test(el.localName);
      const st = { i: false, b: head, sc: false, mono: false };
      this.kids(n, el, st, cs, cs);
      this.trim(el);
      this.flushIds(el);
    }
    // Wrap `out` in what this element adds to its parent's style.
    dress(n, cs, out, st) {
      const next = Object.assign({}, st);
      const add = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; out.appendChild(e); out = e; };
      if (cs.fontStyle !== 'normal' && !st.i) { add('em'); next.i = true; }
      if (parseInt(cs.fontWeight, 10) >= 600 && !st.b) { add('strong'); next.b = true; }
      if (/small-caps/.test(cs.fontVariantCaps || '') && !st.sc) { add('span', 'sc'); next.sc = true; }
      if (cs.textTransform === 'uppercase' && !st.uc) { add('span', 'uc'); next.uc = true; }
      return { out, st: next };
    }
    kids(n, out, st, cs) {
      const d = this.dress(n, cs, out, st);
      for (const c of Array.from(n.childNodes)) {
        if (c.nodeType === 3 || c.nodeType === 4) this.text(c, d.out, cs);
        else if (c.nodeType === 1 && !SKIP.has(c.localName)) this.inline(c, this.win.getComputedStyle(c), d.out, d.st);
      }
      if (d.out !== out && !d.out.childNodes.length) { let e = d.out; while (e !== out) { const p = e.parentNode; e.remove(); e = p; if (e.childNodes.length) break; } }
    }
    text(n, out, cs) {
      if (/^(pre|break-spaces)/.test(cs.whiteSpace || cs.whiteSpaceCollapse || '')) {
        n.data.split(/\r?\n/).forEach((line, i) => {
          if (i) out.appendChild(document.createElement('br'));
          if (line) out.appendChild(document.createTextNode(line.replace(/\t/g, '    ').replace(/  /g, '\u00A0 ').replace(/^ /, '\u00A0')));
        });
        return;
      }
      const t = n.data.replace(/[ \t\r\n\f]+/g, ' ');
      if (t) out.appendChild(document.createTextNode(t));
    }

    inline(n, cs, out, st) {
      const tag = n.localName;
      if (this.hidden(n, cs) || cs.visibility === 'hidden' && !n.children.length) { if (n.id) this.pend.push(n.id); return; }
      if (n.id) this.pend.push(n.id);
      if (n.namespaceURI === MATHML) { this.math(n, out); return; }
      // A number in the margin of a poem stays apart from the line it counts.
      if ((cs.float === 'right' || cs.position === 'absolute') && INLINE_TAGS.has(tag) && out.childNodes.length) out.appendChild(document.createTextNode('\u2003'));
      const wrap = (name, setup) => {
        const e = document.createElement(name);
        if (setup) setup(e);
        this.kids(n, e, st, cs);
        if (e.childNodes.length) out.appendChild(e);
      };
      switch (tag) {
        case 'br': out.appendChild(document.createElement('br')); return;
        case 'wbr': out.appendChild(document.createElement('wbr')); return;
        case 'img': case 'image': {
          const img = this.image(n.getAttribute('data-x-src') || n.getAttribute('data-x-href'), n.getAttribute('alt') || '', n);
          if (img) out.appendChild(img);
          else if (squash(n.getAttribute('alt'))) out.appendChild(document.createTextNode('[' + squash(n.getAttribute('alt')) + ']'));
          return;
        }
        case 'svg': { const img = this.svg(n, n); if (img) out.appendChild(img); return; }
        case 'audio': case 'video': {
          const e = document.createElement('span'); e.className = 'gone';
          e.textContent = tag === 'audio' ? '[Sound recording]' : '[Video]'; out.appendChild(e); return;
        }
        case 'object': case 'iframe': case 'embed': case 'canvas': {
          const src = n.getAttribute('data-x-data') || n.getAttribute('data-x-src');
          if (src && /^image\//.test(n.getAttribute('data-x-type') || TYPES[(src.split('.').pop() || '').toLowerCase()] || '')) {
            const img = this.image(src, squash(n.textContent), n);
            if (img) { out.appendChild(img); return; }
          }
          this.kids(n, out, st, cs); return;
        }
        case 'a': {
          const href = n.getAttribute('data-x-href');
          if (!href) { this.kids(n, out, st, cs); return; }
          wrap('a', a => {
            if (/^(https?:|mailto:|tel:)/i.test(href)) { a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return; }
            if (/^[a-z][\w+.-]*:/i.test(href)) return;
            const [p, frag] = href.split('#');
            const path = p ? this.book.files.find(resolvePath(this.path, decodePath(p))) : this.path;
            // The ids a note can point back to: the link's own, or its wrapper's.
            const own = [];
            for (let e = n; e && own.length < 4 && e.localName !== 'body'; e = e.parentElement) { if (e.id) own.push(this.path + '#' + e.id); if (e.matches(BLOCK_SEL)) break; }
            n.querySelectorAll('[id]').forEach(e => own.push(this.path + '#' + e.id));
            this.links.push({ a, path, frag: frag ? decodePath(frag) : '', own, noteref: /\b(doc-)?noteref\b/.test(typeOf(n)) || /\b(noteref|fnanchor)\b/.test(n.className || '') });
          });
          return;
        }
        case 'sup': case 'sub': wrap(tag); return;
        case 'code': case 'kbd': case 'samp': case 'tt': if (st.mono) this.kids(n, out, st, cs); else { st = Object.assign({}, st, { mono: true }); wrap('code'); } return;
        case 'del': case 's': case 'strike': wrap('s'); return;
        case 'u': wrap('u'); return;
        case 'small': wrap('small'); return;
        case 'mark': wrap('mark'); return;
        case 'q': if (/^\s*["'\u2018\u201C\u00AB\u201E]/.test(n.textContent)) this.kids(n, out, st, cs); else wrap('q'); return;
        case 'bdo': wrap('bdo', e => { e.dir = n.getAttribute('dir') === 'rtl' ? 'rtl' : 'ltr'; }); return;
        case 'ruby': wrap('ruby'); return;
        case 'rt': wrap('rt'); return;
      }
      if (this.isBlock(n, cs)) {
        // Set as a block inside a line of text: a line of its own.
        if (out.childNodes.length && out.lastChild.localName !== 'br') out.appendChild(document.createElement('br'));
        this.kids(n, out, st, cs);
        if (n.nextSibling) out.appendChild(document.createElement('br'));
        return;
      }
      if (cs.verticalAlign === 'super' && n.textContent.length < 12) { wrap('sup'); return; }
      if (cs.verticalAlign === 'sub' && n.textContent.length < 12) { wrap('sub'); return; }
      this.kids(n, out, st, cs);
    }

    /* ── Lists, tables, maths ── */
    list(n, cs, out) {
      const list = document.createElement(n.localName === 'ol' ? 'ol' : 'ul');
      if (n.id) this.pend.push(n.id);
      if (/none/.test(cs.listStyleType)) list.className = 'plain';
      else if (list.localName === 'ol' && /^(lower|upper)-(alpha|latin|roman)$/.test(cs.listStyleType)) list.style.listStyleType = cs.listStyleType;
      let num = parseInt(n.getAttribute('start'), 10); if (isNaN(num)) num = 1;
      for (const c of Array.from(n.children)) {
        if (SKIP.has(c.localName)) continue;
        const ccs = this.win.getComputedStyle(c);
        if (this.hidden(c, ccs)) continue;
        if (c.localName !== 'li') {          // a list straight inside a list
          const last = list.lastElementChild;
          if (last) this.block(c, ccs, last); else this.block(c, ccs, out);
          continue;
        }
        const li = document.createElement('li');
        if (list.localName === 'ol') {
          const v = parseInt(c.getAttribute('value'), 10);
          if (!isNaN(v)) num = v;
          li.value = num++;
        }
        if (/none/.test(ccs.listStyleType) && list.className !== 'plain') li.className = 'plain';
        if (NOTE_RE.test(typeOf(c))) li.classList.add('note');
        if (c.id) this.pend.push(c.id);
        this.flushIds(li);
        if (c.querySelector(BLOCK_SEL)) this.blocks(c, li); else this.leaf(c, ccs, li);
        this.flushIds(li);
        if (li.childNodes.length) { this.gap = false; this.brk = false; list.appendChild(li); }
      }
      if (list.children.length) this.emit(out, list, null);
    }
    dl(n, out) {
      const dl = document.createElement('dl');
      if (n.id) this.pend.push(n.id);
      const walk = el => { for (const c of Array.from(el.children)) {
        const cs = this.win.getComputedStyle(c);
        if (c.localName === 'div') { walk(c); continue; }
        if (!/^d[td]$/.test(c.localName)) continue;
        const e = document.createElement(c.localName);
        if (c.id) this.pend.push(c.id);
        this.flushIds(e);
        if (c.querySelector(BLOCK_SEL)) this.blocks(c, e); else this.leaf(c, cs, e);
        this.flushIds(e);
        if (this.filled(e)) dl.appendChild(e);
      } };
      walk(n);
      if (dl.children.length) this.emit(out, dl, null);
    }
    table(n, cs, out) {
      if (n.id) this.pend.push(n.id);
      const rows = Array.from(n.rows || []);
      const cells = rows.reduce((s, r) => s + r.cells.length, 0);
      const caption = Array.from(n.children).find(c => c.localName === 'caption');
      if (caption) this.block(caption, this.win.getComputedStyle(caption), out);
      if (!cells) return;
      // A table of one column is a box on the page, not data.
      if (rows.every(r => r.cells.length <= 1) || /presentation|none/.test(n.getAttribute('role') || '')) {
        rows.forEach(r => Array.from(r.cells).forEach(c => this.enter(c, this.win.getComputedStyle(c), out)));
        return;
      }
      const table = document.createElement('table');
      this.flushIds(table);
      const inHead = r => r.parentNode.localName === 'thead' || (r === rows[0] && !n.tHead && rows.length > 1 && Array.from(r.cells).every(c => c.localName === 'th'));
      let part = null;
      rows.forEach(r => {
        const name = inHead(r) ? 'thead' : 'tbody';
        if (!part || part.localName !== name) { part = document.createElement(name); table.appendChild(part); }
        const tr = document.createElement('tr');
        if (r.id) this.pend.push(r.id);
        Array.from(r.cells).forEach(c => {
          const cell = document.createElement(c.localName === 'th' ? 'th' : 'td');
          const ccs = this.win.getComputedStyle(c);
          if (c.colSpan > 1) cell.colSpan = Math.min(c.colSpan, 100);
          if (c.rowSpan > 1) cell.rowSpan = Math.min(c.rowSpan, 1000);
          if (c.id) this.pend.push(c.id);
          this.align(cell, ccs);
          if (c.querySelector(BLOCK_SEL)) this.blocks(c, cell);
          else { this.kids(c, cell, { i: false, b: cell.localName === 'th', sc: false, mono: false }, ccs); this.trim(cell); }
          this.flushIds(cell);
          this.gap = false; this.brk = false;
          tr.appendChild(cell);
        });
        if (tr.children.length) part.appendChild(tr);
      });
      this.emit(out, table, null);
    }

    mathCopy(n) {
      if (n.nodeType === 3) return document.createTextNode(n.data);
      if (n.nodeType !== 1 || !MATH_TAGS.has(n.localName)) return null;
      const e = document.createElementNS(MATHML, n.localName);
      MATH_ATTRS.forEach(a => { const v = n.getAttribute(a); if (v != null) e.setAttribute(a, v); });
      n.childNodes.forEach(c => { const k = this.mathCopy(c); if (k) e.appendChild(k); });
      return e;
    }
    math(n, out) {
      const m = this.mathCopy(n);
      if (!m) return;
      const tex = byName(n, 'annotation').find(a => /tex/i.test(a.getAttribute('encoding') || ''));
      if (tex) m.dataset.tex = squash(tex.textContent);
      out.appendChild(m);
      return m;
    }
    mathBlock(n, out) {
      const p = document.createElement('p');
      p.className = 'eq';
      if (n.id) this.pend.push(n.id);
      this.math(n, p);
      if (p.childNodes.length) this.emit(out, p, null);
    }

    /* ── Pictures ── */
    image(href, alt, el) {
      if (!href) return null;
      let asset;
      if (/^data:image\//i.test(href)) {
        const m = /^data:(image\/[\w.+-]+)(;[^,]*)?,([\s\S]*)$/i.exec(href);
        if (!m) return null;
        try {
          const raw = /base64/i.test(m[2] || '') ? atob(m[3].replace(/\s+/g, '')) : decodeURIComponent(m[3]);
          asset = this.asset(href.slice(0, 200) + href.length, Uint8Array.from(raw, c => c.charCodeAt(0)), m[1].toLowerCase(), 'image');
        } catch (e) { return null; }
      } else {
        if (/^[a-z][\w+.-]*:/i.test(href)) return null;   // a picture on the web is not fetched
        const path = el ? this.book.files.find(resolvePath(this.path, decodePath(href.split('#')[0]))) : href;
        const bytes = path && this.book.files.get(path);
        if (!bytes || !bytes.length) return null;
        const type = this.book.types.get(path) || TYPES[(path.split('.').pop() || '').toLowerCase()];
        if (!/^image\//.test(type || '')) return null;
        if (/svg/.test(type) && !this.book.assets.has(path)) {
          const doc = parseXml(bytes);
          const root = doc && doc.documentElement;
          if (!root || root.localName !== 'svg') return null;
          const was = this.path; this.path = path;
          const img = this.svg(INERT.importNode(root, true), null, path);
          this.path = was;
          if (img) { img.alt = squash(alt) || img.alt; this.size(img, el); }
          return img;
        }
        asset = this.asset(path, bytes, type, path.split('/').pop().replace(/\.[^.]*$/, ''));
      }
      const img = this.img(asset, squash(alt));
      this.size(img, el);
      return img;
    }
    img(asset, alt) {
      const img = document.createElement('img');
      if (asset.size) { img.width = asset.size[0]; img.height = asset.size[1]; }     // its place is kept while it loads
      img.src = asset.url; img.alt = alt || ''; img.dataset.name = asset.name; img.decoding = 'async';
      asset.used = true;
      return img;
    }
    asset(key, bytes, type, base) {
      const have = this.book.assets.get(key);
      if (have) return have;
      base = (base || 'image').normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'image';
      const ext = EXT[type] || 'img';
      let name = base + '.' + ext;
      for (let i = 2; this.book.images.has(name); i++) name = base + '-' + i + '.' + ext;
      const a = { name, bytes, type, size: pixels(bytes), url: URL.createObjectURL(new Blob([bytes], { type })) };
      this.book.images.set(name, a); this.book.assets.set(key, a);
      return a;
    }
    // Keep a size the book gave the picture (30%, or 2em beside a word).
    size(img, el) {
      if (!el || !el.computedStyleMap) return;
      let w; try { w = el.computedStyleMap().get('width'); } catch (e) { return; }
      if (!w || typeof w.value !== 'number' || !(w.value > 0)) return;
      if (w.unit === 'percent' && w.value < 100) img.style.width = w.value + '%';
      else if (w.unit === 'px' && w.value < 660) img.style.width = w.value + 'px';
    }
    /* A drawing is shown as a picture of itself, so its styles stay its own. */
    svg(node, live, key) {
      const href = e => e.getAttribute('data-x-href') || e.getAttributeNS(XLINK, 'href') || e.getAttribute('xlink:href') || e.getAttribute('href');
      const label = node.getAttribute('aria-label') || squash((byName(node, 'title')[0] || {}).textContent);
      const pics = byName(node, 'image');
      const drawn = byName(node, '*').filter(e => !/^(svg|g|image|title|desc|defs|metadata|a)$/.test(e.localName));
      if (pics.length === 1 && !drawn.length) return this.image(href(pics[0]), label, pics[0].ownerDocument === this.doc ? pics[0] : node);
      if (!pics.length && !drawn.length) return null;
      const copy = INERT.importNode(node, true);
      if (live) {
        // The chapter's stylesheet may colour the drawing: write that into it.
        const from = [live, ...byName(live, '*')], to = [copy, ...byName(copy, '*')];
        if (from.length < 4000) from.forEach((e, i) => {
          if (e.localName === 'svg' && i === 0) return;
          const cs = this.win.getComputedStyle(e);
          let s = '';
          ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'font-size', 'font-family', 'font-weight', 'font-style', 'text-anchor', 'display'].forEach(p => { const v = cs.getPropertyValue(p); if (v && !/url\(/.test(v)) s += p + ':' + v + ';'; });
          to[i].setAttribute('style', (to[i].getAttribute('style') || '') + ';' + s);
        });
      }
      byName(copy, 'script').concat(byName(copy, 'foreignObject')).forEach(e => e.remove());
      byName(copy, 'image').concat(byName(copy, 'use')).forEach(e => {
        const h = href(e);
        ['data-x-href', 'xlink:href', 'href'].forEach(a => e.removeAttribute(a));
        e.removeAttributeNS(XLINK, 'href');
        if (!h) return;
        if (h[0] === '#') { e.setAttribute('href', h); return; }
        const path = this.book.files.find(resolvePath(this.path, decodePath(h.split('#')[0])));
        const bytes = path && this.book.files.get(path);
        const type = path && (this.book.types.get(path) || TYPES[(path.split('.').pop() || '').toLowerCase()]);
        if (bytes && /^image\//.test(type || '')) e.setAttribute('href', 'data:' + type + ';base64,' + base64(bytes));
      });
      const vb = (copy.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
      const px = a => { const v = copy.getAttribute(a) || ''; return /^\s*[\d.]+(px)?\s*$/.test(v) ? parseFloat(v) : 0; };
      let w = px('width'), h = px('height');
      if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) { if (!w && h) w = h * vb[2] / vb[3]; if (!w) w = vb[2]; if (!h) h = w * vb[3] / vb[2]; }
      if (w && h) { copy.setAttribute('width', w); copy.setAttribute('height', h); }
      copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const text = new XMLSerializer().serializeToString(copy);
      const asset = this.asset(key || this.path + '!' + text.length + '!' + this.book.images.size, new TextEncoder().encode(text), 'image/svg+xml', key ? key.split('/').pop().replace(/\.[^.]*$/, '') : 'drawing');
      return this.img(asset, label);
    }

    filled(el) { return /[^\s\u00A0]/.test(el.textContent) || !!el.querySelector('img,math,hr,table'); }
    trim(el) {
      const edge = (get, re) => { let n = el[get]; while (n && n.nodeType === 1 && n.localName !== 'br' && n[get]) n = n[get]; if (n && n.nodeType === 3) n.data = n.data.replace(re, ''); };
      while (el.firstChild && el.firstChild.localName === 'br') el.firstChild.remove();
      while (el.lastChild && (el.lastChild.localName === 'br' || (el.lastChild.nodeType === 3 && !/[^ ]/.test(el.lastChild.data)))) el.lastChild.remove();
      edge('firstChild', /^ +/); edge('lastChild', / +$/);
    }
  }

  function base64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  /* ── After every chapter: contents, links, notes ── */
  const key = s => squash(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

  function finishToc(book, builder, raw) {
    const starts = new Map(book.sections.map(s => [s._path, s]));
    const toc = [];
    raw.forEach(e => {
      let el = null;
      if (e.to && e.to.path) {
        el = e.to.frag ? builder.targets.get(e.to.path + '#' + e.to.frag) : null;
        const sec = starts.get(e.to.path);
        if ((!el || el.localName === 'section') && sec) el = sec.firstElementChild;
      }
      if (el && !el.closest('section')) el = null;
      // Many books style a chapter title without marking it as a heading.
      if (el && !el.querySelector('h1,h2,h3,h4,h5,h6') && !/^H\d$/.test(el.tagName)) {
        const want = key(e.label);
        let probe = el;
        for (let i = 0; probe && i < 4; i++, probe = probe.nextElementSibling) {
          if (/^H\d$/.test(probe.tagName)) { el = probe; break; }
          const got = probe.tagName === 'P' && probe.textContent.length < 160 ? key(probe.textContent) : '';
          if (want && got && (got === want || (got.length > 3 && want.endsWith(got)))) {
            const h = document.createElement('h' + Math.min(e.depth, 6));
            h.className = probe.className.replace(/\b(tight|ind|loose)\b/g, '').trim();
            if (probe.dataset.brk) h.dataset.brk = '1';
            h.append(...Array.from(probe.childNodes));
            h.querySelectorAll('strong').forEach(s => s.replaceWith(...Array.from(s.childNodes)));
            probe.replaceWith(h);
            builder.targets.forEach((v, k) => { if (v === probe) builder.targets.set(k, h); });
            toc.forEach(t => { if (t.el === probe) t.el = h; });
            if (el === probe) el = h;
            break;
          }
        }
      }
      toc.push({ label: e.label, depth: e.depth, el });
    });
    if (toc.some(t => t.el)) return toc;
    // No contents of its own: its headings are the contents.
    const heads = [];
    book.sections.forEach(s => s.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach(h => heads.push(h)));
    const top = Math.min(...heads.map(h => +h.tagName[1]));
    return heads.map(h => ({ label: squash(h.textContent), depth: +h.tagName[1] - top + 1, el: h })).filter(t => t.label);
  }

  function finishLinks(book, builder) {
    const index = new Map(builder.links.map(l => [l.a, l]));
    const starts = new Map(book.sections.map(s => [s._path, s]));
    const MARK = /^[\s[({]*(\d{1,4}|[*\u2020\u2021\u00A7\u00B6#]{1,4}|[a-z]{1,2}|[ivxl]{1,6})[\s\])}.]*$/i;
    const live = builder.links.filter(l => l.a.closest('section'));
    live.forEach(l => {
      let el = l.frag ? builder.targets.get(l.path + '#' + l.frag) : null;
      if ((!el || el.localName === 'section') && starts.get(l.path)) el = starts.get(l.path).firstElementChild;
      l.el = el && el.closest('section') ? el : null;
      if (!l.el) { l.a.replaceWith(...Array.from(l.a.childNodes)); return; }
    });
    const good = live.filter(l => l.el);
    const byBlock = new Map();
    const holder = el => el.closest('aside.note, li, p, dd, tr, h1, h2, h3, h4, h5, h6') || el;
    good.forEach(l => { l.at = holder(l.a); if (!byBlock.has(l.at)) byBlock.set(l.at, []); byBlock.get(l.at).push(l); });
    const first = l => { const r = document.createRange(); r.setStart(l.at, 0); r.setEndBefore(l.a); return !squash(r.toString()); };
    good.forEach(l => {
      const note = l.el.closest('aside.note, li.note') || holder(l.el);
      if (note === l.at || !note) return;
      const typed = note.matches('.note');
      const back = Array.from(note.querySelectorAll('a')).map(a => index.get(a)).filter(b => b && b.frag && l.own.includes(b.path + '#' + b.frag));
      const isRef = (l.noteref && !first(l)) || (MARK.test(l.a.textContent) && !l.at.closest('.note') && (typed || back.length) && !first(l));
      if (!isRef) return;
      if (!note._note) { note._note = { back: [] }; }
      back.forEach(b => note._note.back.push(b.a));
      l.a._note = note;
      l.a.classList.add('noteref');
    });
  }

  /* ── Open ── */
  const tick = () => new Promise(r => setTimeout(r));

  async function open(buffer, onProgress) {
    const bytes = new Uint8Array(buffer);
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4B) {
      const head = String.fromCharCode.apply(null, bytes.subarray(0, 80));
      if (/^%PDF/.test(head)) throw new EpubError('This is a PDF, not an EPUB.');
      if (/BOOKMOBI|TPZ/.test(head)) throw new EpubError('This is a Kindle book (MOBI or AZW), not an EPUB. Save it as EPUB first, with Calibre for example.');
      throw new EpubError('This is not an EPUB file.');
    }
    const files = new Files(await unzip(bytes));
    const pkg = readPackage(files);
    checkLocked(files, pkg.spine);
    const rawToc = readToc(files, pkg);
    const book = { files, types: pkg.types, meta: pkg.meta, fixedLayout: pkg.fixedLayout, images: new Map(), assets: new Map(), sections: [] };
    const frame = await makeFrame();
    try {
      const builder = new Builder(book, frame);
      // The contents page the book carries for reading apps is drawn by the tool.
      const spine = pkg.spine.filter(it => !(pkg.navUsed && it === pkg.nav && pkg.spine.length > 1));
      let last = performance.now();
      for (let i = 0; i < spine.length; i++) {
        const sec = builder.build(spine[i].path);
        sec._path = spine[i].path;
        if (sec.childNodes.length) book.sections.push(sec);
        if (performance.now() - last > 60) { if (onProgress) onProgress((i + 1) / spine.length); await tick(); last = performance.now(); }
      }
      if (!book.sections.length) throw new EpubError('This EPUB has no text or pictures to show.');

      // The cover, when the book keeps it out of its pages.
      const pictures = book.sections.slice(0, 3).flatMap(s => Array.from(s.querySelectorAll('img')).map(i => i.dataset.name));
      if (pkg.cover && pkg.cover.path) {
        builder.path = pkg.cover.path;
        const had = book.assets.get(pkg.cover.path);
        if (!had || !pictures.includes(had.name)) {
          const img = builder.image(pkg.cover.path, 'Cover');
          if (img) { const s = document.createElement('section'); s.className = 'ch'; s._path = '!cover'; s.appendChild(builder.wrapP(img)); book.sections.unshift(s); }
        }
      }
      const s0 = book.sections[0];
      if (s0.querySelectorAll('img').length === 1 && squash(s0.textContent).length < 40) s0.classList.add('cover');

      book.toc = finishToc(book, builder, rawToc);
      finishLinks(book, builder);

      // A file that starts mid-chapter (a long chapter cut in two) joins the last.
      const tops = new Set(book.toc.map(t => t.el));
      book.sections.forEach((s, i) => {
        const f = s.firstElementChild;
        if (i && !book.sections[i - 1].classList.contains('cover') && !tops.has(f) && !/^H\d$/.test(f.tagName) && !f.querySelector('img') && !f.dataset.brk) s.classList.add('joined');
        else f.dataset.brk = '1';
      });
      book.toc.forEach(t => { if (t.el && t.depth === 1 && t.el.parentNode.localName === 'section') t.el.dataset.brk = '1'; });

      // Only what something points at needs an id.
      let n = 0;
      const mark = el => el.id || (el.id = 'x' + (++n));
      book.toc.forEach(t => { if (t.el) t.id = mark(t.el); });
      builder.links.forEach(l => { if (l.el) l.a.setAttribute('href', '#' + mark(l.el)); });

      const text = book.sections.map(s => s.textContent).join(' ');
      const cjk = (text.match(/[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/g) || []).length;
      book.words = cjk > text.length / 4 ? 0 : (text.match(/[\p{L}\p{N}][\p{L}\p{N}'\u2019-]*/gu) || []).length;
      Array.from(book.images.values()).forEach(a => { if (!a.used) { URL.revokeObjectURL(a.url); book.images.delete(a.name); } });
      return book;
    } finally {
      frame.remove();
      book.files = book.assets = null;
    }
  }

  function close(book) { if (book) book.images.forEach(a => URL.revokeObjectURL(a.url)); }

  window.EpubBook = { open, close, EpubError, squash };
})();
