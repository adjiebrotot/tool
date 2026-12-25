/* ──────────────────────────────────────────────────────────────────────────
   PageFlow: a document of any length, laid out on pages

   Takes rendered blocks (headings, paragraphs, lists, tables, code, pictures,
   diagrams, equations) one after another and sets them on pages of a given
   size, the way a careful typesetter would: a heading stays with its text, a
   paragraph is cut between two lines and never leaves one alone, a table
   repeats its header row, code goes on over the page, a picture moves to the
   next page or shrinks to it. Used by mdtopdf and epub-to-pdf-md; page-pdf.js
   then writes the pages down as a PDF.

       var flow = new PageFlow.Flow(stage, { w, h, x, y });   // px; x, y: the margins
       var ready = await PageFlow.dress(stage, blocks, job);  // copies, in the typefaces of the PDF
       ready.forEach(function (b) { flow.place(b); });
       var marks = await PageFlow.close(flow, job, { toc, covers });  // links, contents, page numbers
       PageFlow.stamp(pages, words);                          // the site's name on a few of them

   The styles of a page are in page-pdf.css; those of the text (.md-body) are
   the tool's own.
   ────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  const SRC = document.currentScript && document.currentScript.src || '';
  const LOGO = SRC.replace(/page-pdf\/flow\.js(\?.*)?$/, 'logos/logo.svg');
  const FACE = '"PP-DM-Sans", "DM Sans", sans-serif';
  const HEAD = /^H[1-6]$/;
  const CONTAINER = /^(BLOCKQUOTE|ASIDE|LI|UL|OL|DL|DD|FIGURE|DIV|TD|TH|SECTION|ARTICLE|MAIN|HEADER|FOOTER|NAV|CENTER|DETAILS|FIELDSET|FORM)$/;
  const BLOCKS = 'p,ul,ol,dl,pre,blockquote,aside,figure,table,h1,h2,h3,h4,h5,h6,hr,li,dt,dd,figcaption,div.mermaid';
  const BLOCK = /^(P|UL|OL|DL|PRE|BLOCKQUOTE|ASIDE|FIGURE|TABLE|H[1-6]|HR|LI|DT|DD|FIGCAPTION|DIV|SECTION|ARTICLE|MAIN|HEADER|FOOTER|NAV|CENTER|DETAILS|SUMMARY|FIELDSET|FORM|ADDRESS)$/;
  const MATHS = '.katex,.mx,math';
  const ATOMS = '.katex,.mx,math,svg,img,input';
  const PFX = 'p-';

  // The blocks inside a block, not counting those inside a drawing or an equation.
  const blocks = node => Array.from(node.querySelectorAll(BLOCKS)).some(b => !b.closest('svg,.katex'));
  const pictures = node => Array.from(node.querySelectorAll('img,svg')).filter(e => !e.closest('.katex,.mx') && !e.parentElement.closest('svg'));
  const words = node => node.textContent.trim().length - pictures(node).reduce((n, p) => n + p.textContent.length, 0);
  // Each item keeps its number, whichever page it lands on.
  function number(ol) {
    const items = Array.from(ol.children).filter(c => c.tagName === 'LI'), step = ol.reversed ? -1 : 1;
    let n = ol.hasAttribute('start') ? ol.start : ol.reversed ? items.length : 1;
    items.forEach(li => { if (li.hasAttribute('value')) n = li.value; li.value = n; n += step; });
  }
  // Words that stand loose between blocks become a paragraph, so every child is a block.
  function paragraphs(node) {
    let run = null;
    Array.from(node.childNodes).forEach(c => {
      if (c.nodeType === 1 && (BLOCK.test(c.tagName) || c.classList.contains('katex-display'))) { run = null; return; }
      if (c.nodeType === 8 || (!run && c.nodeType === 3 && !c.data.trim())) { c.remove(); return; }
      if (!run) { run = document.createElement('p'); run.className = 'run'; run.style.fontFamily = node.style.fontFamily; node.insertBefore(run, c); }
      run.appendChild(c);
    });
  }

  class Flow {
    constructor(stage, size) { this.stage = stage; this.size = size; stage.style.width = size.w + 'px'; this.stack = []; this.pages = []; this.H = size.h - 2 * size.y; this.W = size.w - 2 * size.x; this.page(); }

    page() {
      const page = document.createElement('div');
      page.className = 'pdf-page';
      page.style.cssText = `width:${this.size.w}px;height:${this.size.h}px;padding:${this.size.y}px ${this.size.x}px;font-family:${FACE}`;
      const content = document.createElement('div');
      content.className = 'pdf-page-content md-body';
      content.style.fontFamily = FACE;
      page.appendChild(content);
      this.pages.push(page);
      this.stage.appendChild(page);
      this.content = content;
      this.fresh = true;       // nothing but headings on it yet
      return page;
    }
    finish() {
      if (!this.content.childElementCount) this.pages.pop().remove();
      const all = this.pages;
      this.pages = [];
      return all;
    }
    get cur() { return this.stack.length ? this.stack[this.stack.length - 1].inner : this.content; }
    // The foot of the text area, less the padding of the boxes still open.
    limit() { return this.content.getBoundingClientRect().top + this.H - this.stack.reduce((n, s) => n + s.pad, 0); }
    over(el) { return el.getBoundingClientRect().bottom > this.limit() + 0.5; }

    // On to a new page, inside the same lists and quotes; headings left at the
    // foot of the old one come along.
    turn() {
      const olds = this.stack, bare = s => !s.outer.textContent.trim() && !s.outer.querySelector('img,svg,hr,input');
      // Boxes that hold nothing yet move over whole.
      let k = olds.length;
      while (k > 0 && bare(olds[k - 1])) k--;
      if (k < olds.length) olds[k].outer.remove();
      const from = k ? olds[k - 1].inner : this.content, carried = [];
      while (from.lastElementChild && HEAD.test(from.lastElementChild.tagName) && !this.fresh) carried.unshift(from.removeChild(from.lastElementChild));
      this.page();
      this.stack = [];
      olds.forEach((s, i) => {
        if (i === k) carried.splice(0).forEach(h => this.cur.appendChild(h));
        const next = s.make(i < k);
        this.cur.appendChild(next.outer);
        this.stack.push({ outer: next.outer, inner: next.inner, make: s.make, pad: s.pad });
      });
      carried.forEach(h => this.cur.appendChild(h));
    }
    push(node) {
      const make = cont => {
        const e = node.cloneNode(false);
        if (cont) { e.removeAttribute('id'); e.classList.add('cont'); }
        return { outer: e, inner: e };
      };
      const first = make(false);
      this.cur.appendChild(first.outer);
      const cs = getComputedStyle(first.outer);
      this.stack.push({ outer: first.outer, inner: first.inner, make, pad: (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0) });
    }
    pop() { this.stack.pop(); }

    place(node) {
      const tag = node.tagName;
      const parent = this.cur;
      parent.appendChild(node);
      if (tag === 'TABLE') this.narrow(node);
      if (tag === 'OL') number(node);
      if (tag === 'DETAILS') node.open = true;
      const inner = blocks(node), maths = tag !== 'TABLE' && !inner ? Array.from(node.querySelectorAll(MATHS)).concat(node.matches(MATHS) ? [node] : []) : [];
      maths.forEach(m => this.squeeze(m));
      if (!this.over(node)) { if (!HEAD.test(tag)) this.fresh = false; return; }
      if (HEAD.test(tag)) {
        if (this.fresh && !this.content.querySelector('p,li,pre,img,svg')) return;
        node.remove(); this.turn(); this.cur.appendChild(node); return;
      }
      if (tag === 'TABLE') { node.remove(); return this.table(node); }
      if (CONTAINER.test(tag) && inner) {
        const picture = tag === 'FIGURE' && pictures(node).length;
        if (picture || (tag === 'LI' && !this.room(node))) return picture ? this.whole(node) : this.move(node);
        node.remove();
        paragraphs(node);
        this.push(node);
        Array.from(node.children).forEach(c => this.place(c));
        this.pop();
        return;
      }
      if (tag === 'HR' || tag === 'FIGURE' || (pictures(node).length && words(node) < 200) || maths.some(m => m.getBoundingClientRect().height > 70)) return this.whole(node);
      this.lines(node);
    }
    // At least one line of it fits on this page.
    room(node) { return this.fresh || node.getBoundingClientRect().top + 24 < this.limit(); }
    move(node) { node.remove(); this.turn(); this.place(node); }

    /* A picture is never cut: it moves to the next page, and shrinks only if
       a page to itself is still too small, or by up to a quarter when that
       saves the rest of this page from being left empty. */
    whole(node) {
      const imgs = this.fresh ? [] : pictures(node);
      if (imgs.length === 1) {
        const im = imgs[0], h = im.getBoundingClientRect().height, to = h - (node.getBoundingClientRect().bottom - this.limit()) - 2;
        if (h > 200 && to > h * 0.75) {
          const was = im.style.cssText;
          im.style.height = to + 'px'; im.style.width = 'auto'; im.style.maxHeight = 'none';
          if (!this.over(node)) return;
          im.style.cssText = was;
        }
      }
      if (!this.fresh) { node.remove(); this.turn(); this.cur.appendChild(node); }
      for (let i = 0; i < 3 && this.over(node); i++) {
        const tall = e => e.getBoundingClientRect().height, pics = pictures(node).sort((a, b) => tall(b) - tall(a));
        const too = node.getBoundingClientRect().bottom - this.limit();
        if (!pics.length) {
          const h = node.getBoundingClientRect().height;
          if (!node.querySelector(MATHS)) break;
          node.style.fontSize = Math.max(0.3, (h - too) / h * 0.96 * (parseFloat(node.style.fontSize) || 1)) + 'em';
          continue;
        }
        const h = Math.max(60, tall(pics[0]) - too - 2);
        pics[0].style.height = h + 'px'; pics[0].style.width = 'auto'; pics[0].style.maxHeight = 'none';
      }
      this.fresh = false;
    }

    /* A paragraph, cut between two lines. */
    lines(node) {
      const box = node.getBoundingClientRect(), cs = getComputedStyle(node);
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5;
      const padT = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.borderTopWidth) || 0), padB = (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
      const total = Math.max(1, Math.round((box.height - padT - padB) / lh));
      let limit = this.limit() - padB;
      let fit = Math.floor((limit - box.top - padT + 1) / lh);
      if (!this.fresh && (fit < 2 || total <= 3)) return this.move(node);
      if (total - fit < 2 && fit > 2) limit -= lh;
      const cut = this.breakAt(node, limit);
      if (!cut) {
        if (!this.fresh) return this.move(node);
        this.fresh = false; return;        // one unbreakable thing: it stays
      }
      const head = node.cloneNode(false);
      const r = document.createRange();
      r.setStart(node, 0); r.setEnd(cut.node, cut.at);
      head.appendChild(r.extractContents());
      node.parentNode.insertBefore(head, node);
      node.remove();
      node.removeAttribute('id'); node.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
      node.classList.add('cont');
      const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const t = w.nextNode();
      if (t) t.data = node.tagName === 'PRE' ? t.data.replace(/^\n/, '') : t.data.replace(/^[ \n]+/, '');
      this.fresh = false;
      this.turn();
      if (node.textContent.trim() || node.querySelector('img,svg')) this.place(node);
    }
    // The first character below `limit`, moved back to where its word starts. An equation or a
    // picture in the line counts as one character: it is never cut.
    breakAt(node, limit) {
      const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: n => n.nodeType === 3 || n.matches(ATOMS) ? NodeFilter.FILTER_ACCEPT : n.tagName === 'RT' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP });
      const texts = []; let n = w.nextNode(), len = 0;
      while (n) {
        if (n.nodeType === 3) { if (n.length) { texts.push({ n, from: len }); len += n.length; } n = w.nextNode(); continue; }
        texts.push({ n, from: len, whole: true }); len++;
        const last = n;                      // on, past everything inside it
        do n = w.nextNode(); while (n && last.contains(n));
      }
      if (!len) return null;
      const find = i => { let a = 0, b = texts.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (texts[m].from <= i) a = m; else b = m - 1; } return texts[a]; };
      const r = document.createRange();
      const below = i => {
        for (let j = i; j < Math.min(len, i + 40); j++) {
          const t = find(j);
          if (t.whole) { const parts = t.n.querySelectorAll('.base'), foot = Math.max(...(parts.length ? Array.from(parts) : [t.n]).map(e => e.getBoundingClientRect().bottom)); return foot > limit + 0.5; }
          r.setStart(t.n, j - t.from); r.setEnd(t.n, j - t.from + 1);
          const q = r.getClientRects();
          for (let k = q.length - 1; k >= 0; k--) if (q[k].height) return q[k].bottom > limit + 0.5;
        }
        return false;
      };
      let a = 0, b = len;                   // the first i with below(i)
      while (a < b) { const m = (a + b) >> 1; if (below(m)) b = m; else a = m + 1; }
      if (a >= len) return null;
      const at = i => { const t = find(i); return t.whole ? '\u3000' : t.n.data[i - t.from]; };
      let k = a;
      for (let s = 0; k > 0 && s < 40; s++, k--) if (/[\s\-\u2010-\u2015\u00AD\u3000-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF]/.test(at(k - 1))) break;
      if (k === 0 || a - k >= 40) k = a;
      if (k <= 0) return null;
      const t = find(k);
      if (t.whole) return { node: t.n.parentNode, at: Array.from(t.n.parentNode.childNodes).indexOf(t.n) };
      return { node: t.n, at: k - t.from };
    }

    /* A wide table gets smaller type until it fits; an equation too. */
    narrow(t) {
      const room = this.cur.clientWidth || this.W; let fs = 0.92, pad = 12;
      while (t.scrollWidth > room + 1 && fs > 0.5) {
        fs -= 0.06; pad = Math.max(3, pad - 1.5);
        t.style.fontSize = fs + 'em';
        t.querySelectorAll('th,td').forEach(c => { c.style.padding = Math.round(pad * 0.6) + 'px ' + pad + 'px'; });
      }
      if (t.scrollWidth > room + 1) t.classList.add('crammed');
    }
    squeeze(m) {
      const room = this.cur.getBoundingClientRect().width, k = m.classList.contains('katex') ? 1.21 : 1;       // KaTeX sets its own a little larger
      const parts = Array.from(m.querySelectorAll('.katex-html > .base, .katex-html .newline ~ .base')).map(e => e.getBoundingClientRect());
      // One line of an equation stands from its first part to its last; in a paragraph it may turn between two.
      const w = !parts.length ? m.getBoundingClientRect().width : m.closest('.katex-display') ? Math.max(...parts.map(q => q.right)) - Math.min(...parts.map(q => q.left)) : Math.max(...parts.map(q => q.width));
      const tag = m.querySelector('.katex-html > .tag'), side = tag ? 2 * tag.getBoundingClientRect().width + 16 : 0;
      if (w + side <= room) return;
      const fit = (room - side) / w * 0.97;
      // Far too long for one line: it turns at its plus and equals signs, as a printed one would.
      if (fit < 0.62 && parts.length > 2 && m.closest('.katex-display')) { m.style.whiteSpace = 'normal'; m.querySelector('.katex-html').style.padding = '0 ' + side / 2 + 'px'; m.style.lineHeight = '1.9'; return; }
      m.style.fontSize = k * Math.max(0.4, fit) + 'em';
    }

    table(node) {
      const head = node.tHead;
      const rows = Array.from(node.rows).filter(r => !head || !head.contains(r));
      // Measured whole, so its columns keep their widths on every page.
      this.cur.appendChild(node);
      const tall = Math.max(0, ...rows.map(r => r.offsetHeight)) > this.H - (head ? head.offsetHeight : 0) - 40 && (!!node.querySelector('img,svg,table') || rows.every(r => r.cells.length < 2));
      const plain = !node.querySelector('[colspan],[rowspan]') && rows.length;
      const widths = plain ? Array.from(rows[0].cells).map(c => c.getBoundingClientRect().width) : null;
      node.remove();
      if (tall) {                            // a page laid out with a table
        node.querySelectorAll('th,td').forEach(c => {
          const d = document.createElement('div');
          d.append(...Array.from(c.childNodes));
          if (!d.querySelector(BLOCKS)) { const p = document.createElement('p'); p.append(...Array.from(d.childNodes)); d.appendChild(p); }
          Array.from(d.children).forEach(k => this.place(k));
        });
        return;
      }
      const make = () => {
        const outer = node.cloneNode(false);
        if (widths) {
          outer.style.tableLayout = 'fixed';
          const cg = document.createElement('colgroup');
          widths.forEach(x => { const c = document.createElement('col'); c.style.width = x + 'px'; cg.appendChild(c); });
          outer.appendChild(cg);
        }
        if (head) outer.appendChild(head.cloneNode(true));
        const inner = document.createElement('tbody');
        outer.appendChild(inner);
        return { outer, inner };
      };
      // Rows tied by a cell that spans them stay together.
      const groups = []; let hold = 0;
      rows.forEach(r => {
        if (hold > 0) groups[groups.length - 1].push(r); else groups.push([r]);
        hold = Math.max(hold - 1, ...Array.from(r.cells).map(c => (c.rowSpan || 1) - 1));
      });
      let t = null, first = true;
      const start = () => { t = make(); this.cur.appendChild(t.outer); if (!first) t.outer.removeAttribute('id'); first = false; };
      start();
      for (const queue = groups; queue.length;) {
        const g = queue.shift();
        g.forEach(r => t.inner.appendChild(r));
        if (!this.over(t.outer)) { this.fresh = false; continue; }
        if (this.fresh && t.inner.children.length === g.length) {      // taller than a page by itself
          const rest = g.length === 1 && this.cutRow(g[0]);
          this.fresh = false;
          if (rest) { queue.unshift([rest]); this.turn(); start(); }
          continue;
        }
        g.forEach(r => r.remove());
        if (!t.inner.children.length) { t.outer.remove(); first = true; }
        this.turn();
        start();
        queue.unshift(g);
      }
    }
    // What does not fit of a row goes on in a row of its own on the next page, cell by cell.
    cutRow(row) {
      const rest = row.cloneNode(false), limit = this.limit(); let more = false;
      Array.from(row.cells).forEach(c => {
        c.style.verticalAlign = 'top';
        const d = c.cloneNode(false), cut = this.breakAt(c, limit - (parseFloat(getComputedStyle(c).paddingBottom) || 0) - 1);
        d.removeAttribute('id'); rest.appendChild(d);
        if (!cut) return;
        const r = document.createRange();
        r.setStart(cut.node, cut.at); r.setEnd(c, c.childNodes.length);
        d.appendChild(r.extractContents());
        d.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
        more = true;
      });
      return more ? rest : null;
    }
  }

  /* Copies of blocks, in the typefaces that will be embedded. They stand on the stage
     while that is worked out: a style counts only where it applies. */
  async function dress(stage, list, job) {
    const hold = document.createElement('div');
    hold.className = 'md-body';
    hold.style.width = stage.style.width;
    list.forEach(b => hold.appendChild(b));
    stage.appendChild(hold);
    paragraphs(hold);
    hold.querySelectorAll('img').forEach(im => { im.removeAttribute('loading'); im.decoding = 'sync'; });
    await job.dress(hold, { each: true });
    await settled(hold);
    hold.remove();
    return Array.from(hold.children);
  }

  /* The end of the job: links that lead to their page, contents, page numbers.
     toc: [{ id, label, depth }], covers: pages at the front that carry no number. */
  async function close(flow, job, o) {
    const stage = flow.stage, pages = flow.finish(), where = new Map(), covers = o.covers || 0;
    // Ids are doubled by the copy on screen: name these apart, so a link in the PDF lands on its page.
    pages.forEach((p, i) => p.querySelectorAll('[id]').forEach(e => { if (e.closest('svg')) return; if (where.has(e.id)) { e.removeAttribute('id'); return; } where.set(e.id, i); e.id = PFX + e.id; }));
    pages.forEach(p => p.querySelectorAll('a[href^="#"]').forEach(a => { let id = a.getAttribute('href').slice(1); try { id = decodeURIComponent(id); } catch (e) { /* kept as written */ } a.setAttribute('href', '#' + PFX + id); }));
    if (o.contents && o.toc.length > 1) (await contents(flow, o.toc, where, covers, job)).forEach(p => stage.insertBefore(p, pages[covers] || null));
    const all = Array.from(stage.children);
    all.forEach((p, i) => {
      if (i < covers) { p.classList.add('is-cover'); return; }
      const n = document.createElement('div');
      n.className = 'pdf-pagenum'; n.textContent = String(i + 1);
      p.appendChild(n);
    });
    job.outline(o.toc.filter(t => t.id !== undefined).map(t => ({ title: t.label, level: t.depth, id: PFX + t.id })));
    return all;
  }

  /* The contents page(s): one line a section, with the page it starts on. */
  async function contents(flow, toc, where, covers, job) {
    const levels = Math.max(...toc.map(t => t.depth)), sample = document.createElement('div');
    sample.className = 'md-body';
    sample.innerHTML = '<div class="pdf-toc-title">Table of Contents</div><ul class="pdf-toc-list"></ul>';
    toc.forEach(t => { const li = document.createElement('li'); li.className = 'lvl-' + Math.min(t.depth, 4); li.textContent = t.label + ' 0123456789'; sample.lastChild.appendChild(li); });
    flow.stage.appendChild(sample);
    await job.dress(sample);
    const face = sample.style.fontFamily;
    sample.remove();
    flow.stack = [];
    flow.page();
    const title = document.createElement('div');
    title.className = 'pdf-toc-title'; title.textContent = 'Table of Contents'; title.style.fontFamily = face;
    flow.content.appendChild(title);
    const list = () => { const u = document.createElement('ul'); u.className = 'pdf-toc-list'; u.style.fontFamily = face; flow.content.appendChild(u); return u; };
    let ul = list();
    // A manual can list a thousand subsections: past 150 lines, only the upper
    // levels are printed.
    let deep = levels;
    const upTo = d => toc.filter(t => t.depth <= d);
    while (deep > 1 && upTo(deep).length > 150 && upTo(deep - 1).length > 5) deep--;
    upTo(deep).forEach(t => {
      const li = document.createElement('li');
      li.className = 'lvl-' + Math.min(t.depth, 4);
      const at = t.id !== undefined ? where.get(t.id) : undefined;
      const a = document.createElement(at === undefined ? 'span' : 'a');
      a.className = 'pdf-toc-label'; a.textContent = t.label;
      li.appendChild(a);
      if (at !== undefined) {
        a.href = '#' + PFX + t.id;
        const dots = document.createElement('span'); dots.className = 'pdf-toc-dots';
        const num = document.createElement('span'); num.className = 'pdf-toc-pageno'; num.dataset.at = at; num.textContent = '000';
        li.append(dots, num);
      }
      ul.appendChild(li);
      if (flow.over(li)) { li.remove(); flow.page(); ul = list(); ul.appendChild(li); }
    });
    const made = flow.finish();
    made.forEach(p => p.querySelectorAll('.pdf-toc-pageno').forEach(n => { const i = +n.dataset.at; n.textContent = String(i + 1 + (i >= covers ? made.length : 0)); }));
    return made;
  }


  /* The site's name, on some pages chosen at random: never on all of them, nor on a cover. */
  function stamp(pages, text) {
    const list = pages.filter(p => !p.classList.contains('is-cover')), n = list.length;
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    list.slice(0, Math.min(12, n < 2 ? n : Math.min(n - 1, Math.max(1, Math.round(n * 0.4))))).forEach(p => {
      const w = document.createElement('div'), im = document.createElement('img'), t = document.createElement('span');
      w.className = 'pdf-watermark' + (p.offsetWidth < 700 ? ' is-low' : ''); im.src = LOGO; im.alt = ''; t.textContent = text;
      w.append(im, t); p.appendChild(w);
    });
  }

  // Until the pictures on the stage have their size.
  const settled = root => Promise.all(Array.from(root.querySelectorAll('img')).map(im => im.complete ? null : new Promise(r => { im.onload = im.onerror = r; setTimeout(r, 8000); })));

  window.PageFlow = { Flow, dress, close, stamp };
})();
