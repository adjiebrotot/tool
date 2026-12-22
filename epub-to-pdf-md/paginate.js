/* ──────────────────────────────────────────────────────────────────────────
   Lays an opened book out on paper-sized pages, ready for the browser's print.

     EpubPages.build(book, { stage, page, scale, newPage, toc, images,
                             onProgress, cancelled }) → Promise<page count>

   The pages are composed here, not left to the printer, so that a heading
   stays with its text, a paragraph is cut between lines (never leaving one
   alone), a table repeats its header row, and the contents page can say which
   page each chapter starts on.
   ────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  const SIZES = {
    a4:     { w: 794, h: 1123, x: 72, y: 76, scale: 1 },
    letter: { w: 816, h: 1056, x: 76, y: 74, scale: 1 },
    a5:     { w: 559, h: 794,  x: 52, y: 58, scale: 0.86 }
  };
  const HEAD = /^H[1-6]$/;
  const CONTAINER = /^(BLOCKQUOTE|ASIDE|LI|UL|OL|DL|DD|FIGURE|DIV|TD|TH)$/;
  const BLOCKS = 'p,ul,ol,dl,pre,blockquote,aside,figure,table,h1,h2,h3,h4,h5,h6,hr,li,dt,dd,figcaption';
  const PFX = 'p-';
  const tick = () => new Promise(r => setTimeout(r));

  class Flow {
    constructor(stage, size) { this.stage = stage; this.size = size; this.stack = []; this.pages = []; this.H = size.h - 2 * size.y; this.W = size.w - 2 * size.x; this.page(); }

    page() {
      const page = document.createElement('div');
      page.className = 'pdf-page';
      page.style.cssText = `width:${this.size.w}px;height:${this.size.h}px;padding:${this.size.y}px ${this.size.x}px`;
      const content = document.createElement('div');
      content.className = 'pdf-page-content md-body';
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
      const olds = this.stack, bare = s => !s.outer.textContent.trim() && !s.outer.querySelector('img,hr');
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
      const maths = tag !== 'TABLE' && node.querySelector('math') && !node.querySelector(BLOCKS) ? Array.from(node.querySelectorAll('math')) : [];
      maths.forEach(m => this.squeeze(m));
      if (!this.over(node)) { if (!HEAD.test(tag)) this.fresh = false; return; }
      if (HEAD.test(tag)) {
        if (this.fresh && !this.content.querySelector('p,li,pre,img')) return;
        node.remove(); this.turn(); this.cur.appendChild(node); return;
      }
      const boxed = node.querySelector(BLOCKS);
      if (tag === 'TABLE') { node.remove(); return this.table(node); }
      if (CONTAINER.test(tag) && boxed) {
        const picture = tag === 'FIGURE' && node.querySelector('img');
        if (picture || (tag === 'LI' && !this.room(node))) return picture ? this.whole(node) : this.move(node);
        node.remove();
        this.push(node);
        Array.from(node.children).forEach(c => this.place(c));
        this.pop();
        return;
      }
      if (tag === 'HR' || tag === 'FIGURE' || (node.querySelector('img') && node.textContent.trim().length < 200) || maths.some(m => m.getBoundingClientRect().height > 70)) return this.whole(node);
      this.lines(node);
    }
    // At least one line of it fits on this page.
    room(node) { return this.fresh || node.getBoundingClientRect().top + 24 < this.limit(); }
    move(node) { node.remove(); this.turn(); this.place(node); }

    /* A picture is never cut: it moves to the next page, and shrinks only if
       a page to itself is still too small, or by up to a quarter when that
       saves the rest of this page from being left empty. */
    whole(node) {
      const imgs = this.fresh ? [] : node.querySelectorAll('img');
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
        const pics = Array.from(node.querySelectorAll('img')).sort((a, b) => b.offsetHeight - a.offsetHeight);
        const too = node.getBoundingClientRect().bottom - this.limit();
        if (!pics.length) {
          const h = node.getBoundingClientRect().height;
          if (!node.querySelector('math')) break;
          node.style.fontSize = Math.max(0.3, (h - too) / h * 0.96 * (parseFloat(node.style.fontSize) || 1)) + 'em';
          continue;
        }
        const h = Math.max(60, pics[0].getBoundingClientRect().height - too - 2);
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
      if (node.textContent.trim() || node.querySelector('img')) this.place(node);
    }
    // The first character below `limit`, moved back to where its word starts.
    breakAt(node, limit) {
      const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentNode.closest('rt,math') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
      const texts = []; let n, len = 0;
      while ((n = w.nextNode())) { if (n.length) { texts.push({ n, from: len }); len += n.length; } }
      if (!len) return null;
      const find = i => { let a = 0, b = texts.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (texts[m].from <= i) a = m; else b = m - 1; } return texts[a]; };
      const r = document.createRange();
      const below = i => {
        for (let j = i; j < Math.min(len, i + 40); j++) {
          const t = find(j); r.setStart(t.n, j - t.from); r.setEnd(t.n, j - t.from + 1);
          const q = r.getClientRects();
          for (let k = q.length - 1; k >= 0; k--) if (q[k].height) return q[k].bottom > limit + 0.5;
        }
        return false;
      };
      let a = 0, b = len;                   // the first i with below(i)
      while (a < b) { const m = (a + b) >> 1; if (below(m)) b = m; else a = m + 1; }
      if (a >= len) return null;
      const at = i => { const t = find(i); return t.n.data[i - t.from]; };
      let k = a;
      for (let s = 0; k > 0 && s < 40; s++, k--) if (/[\s\-\u2010-\u2015\u00AD\u3000-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF]/.test(at(k - 1))) break;
      if (k === 0 || a - k >= 40) k = a;
      if (k <= 0) return null;
      const t = find(k);
      return { node: t.n, at: k - t.from };
    }

    /* A wide table gets smaller type until it fits; an equation too. */
    narrow(t) {
      let fs = 0.92, pad = 12;
      while (t.scrollWidth > this.W + 1 && fs > 0.5) {
        fs -= 0.06; pad = Math.max(3, pad - 1.5);
        t.style.fontSize = fs + 'em';
        t.querySelectorAll('th,td').forEach(c => { c.style.padding = Math.round(pad * 0.6) + 'px ' + pad + 'px'; });
      }
      if (t.scrollWidth > this.W + 1) t.classList.add('crammed');
    }
    squeeze(m) {
      const room = this.cur.getBoundingClientRect().width, w = m.getBoundingClientRect().width;
      if (w > room) m.style.fontSize = Math.max(0.4, room / w * 0.97) + 'em';
    }

    table(node) {
      const head = node.tHead;
      const rows = Array.from(node.rows).filter(r => !head || !head.contains(r));
      // Measured whole, so its columns keep their widths on every page.
      this.cur.appendChild(node);
      const tall = Math.max(0, ...rows.map(r => r.offsetHeight)) > this.H - (head ? head.offsetHeight : 0) - 40;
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
      let t = null;
      const start = () => { t = make(); this.cur.appendChild(t.outer); };
      start();
      groups.forEach((g, i) => {
        g.forEach(r => t.inner.appendChild(r));
        if (!this.over(t.outer) || (this.fresh && t.inner.children.length === g.length)) { this.fresh = false; return; }
        g.forEach(r => r.remove());
        if (!t.inner.children.length) t.outer.remove();
        this.turn();
        start();
        if (i) t.outer.removeAttribute('id');
        g.forEach(r => t.inner.appendChild(r));
        this.fresh = false;
      });
    }
  }

  async function build(book, o) {
    const stage = o.stage, size = SIZES[o.page] || SIZES.a4;
    stage.textContent = '';
    stage.style.width = size.w + 'px';
    stage.style.setProperty('--fs', (o.text * size.scale) + 'px');
    const flow = new Flow(stage, size);
    let last = performance.now(), done = 0;
    const total = book.sections.reduce((n, s) => n + s.children.length, 0);
    let coverPages = 0;

    for (const [i, sec] of book.sections.entries()) {
      const isCover = i === 0 && sec.classList.contains('cover');
      if (isCover && !o.images) continue;
      for (const el of Array.from(sec.children)) {
        const node = el.cloneNode(true);
        node.querySelectorAll('.table-scroll').forEach(w => w.replaceWith(...Array.from(w.childNodes)));
        const block = node.classList.contains('table-scroll') ? node.firstElementChild : node;
        const src = Array.from(el.querySelectorAll('img')), out = Array.from(block.querySelectorAll('img'));
        if (!o.images) out.forEach(im => im.remove());
        else out.forEach((im, k) => { im.removeAttribute('loading'); im.decoding = 'sync'; if (src[k] && src[k].naturalWidth) { im.width = src[k].naturalWidth; im.height = src[k].naturalHeight; } });
        done++;
        if (!o.images && !block.textContent.trim() && !block.querySelector('math') && block.tagName !== 'HR') continue;
        const brk = el.dataset.brk || (el.firstElementChild && el.classList.contains('table-scroll') && el.firstElementChild.dataset.brk);
        if (brk && o.newPage && flow.content.childElementCount) flow.page();
        if (sec.lang) block.lang = block.lang || sec.lang;
        if (sec.dir) block.dir = block.getAttribute('dir') || sec.dir;
        flow.place(block);
        if (performance.now() - last > 50) {
          if (o.onProgress) o.onProgress(done / total, flow.pages.length);
          await tick();
          if (o.cancelled && o.cancelled()) { stage.textContent = ''; return 0; }
          last = performance.now();
        }
      }
      if (isCover) { coverPages = flow.pages.length; flow.page(); }
    }
    const pages = flow.finish();

    // Ids are doubled by the copy on screen: name the printed ones apart, so a
    // link in the PDF lands on its page.
    const where = new Map();
    pages.forEach((p, i) => p.querySelectorAll('[id]').forEach(e => { if (where.has(e.id)) { e.removeAttribute('id'); return; } where.set(e.id, i); e.id = PFX + e.id; }));
    pages.forEach(p => p.querySelectorAll('a[href^="#"]').forEach(a => a.setAttribute('href', '#' + PFX + a.getAttribute('href').slice(1))));

    if (o.toc && book.toc.length > 1) contents(book, flow, where, coverPages).forEach(p => stage.insertBefore(p, pages[coverPages] || null));
    Array.from(stage.children).forEach((p, i) => {
      if (i < coverPages) { p.classList.add('is-cover'); return; }
      const n = document.createElement('div');
      n.className = 'pdf-pagenum'; n.textContent = String(i + 1);
      p.appendChild(n);
    });
    await Promise.all(Array.from(stage.querySelectorAll('img')).map(im => im.complete ? null : new Promise(r => { im.onload = im.onerror = r; setTimeout(r, 8000); })));
    return stage.childElementCount;
  }

  function contents(book, flow, where, coverPages) {
    flow.stack = [];
    flow.page();
    const title = document.createElement('div');
    title.className = 'pdf-toc-title'; title.textContent = 'Table of Contents';
    flow.content.appendChild(title);
    const list = () => { const u = document.createElement('ul'); u.className = 'pdf-toc-list'; flow.content.appendChild(u); return u; };
    let ul = list();
    // A manual can list a thousand subsections: past 150 lines, only the upper
    // levels are printed.
    let deep = Math.max(...book.toc.map(t => t.depth));
    const upTo = d => book.toc.filter(t => t.depth <= d);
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
    const toc = flow.finish();
    toc.forEach(p => p.querySelectorAll('.pdf-toc-pageno').forEach(n => { const i = +n.dataset.at; n.textContent = String(i + 1 + (i >= coverPages ? toc.length : 0)); }));
    return toc;
  }

  window.EpubPages = { build, SIZES };
})();
