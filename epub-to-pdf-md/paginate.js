/* ──────────────────────────────────────────────────────────────────────────
   Lays an opened book out on pages and hands them over as a PDF.

     EpubPages.write(book, { stage, page, text, newPage, toc, images, step, to,
                             stopped }) → Promise<{ blob, pages, missing } | null>

   What is on a page is decided here: which chapters start a new one, the cover,
   the pictures, the equations. How a page is filled (a heading stays with its
   text, a paragraph is cut between lines, a table repeats its header row) is
   ../page-pdf/flow.js, and the file itself ../page-pdf/page-pdf.js.
   ────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  // The page and its margins in CSS pixels, and the paper in points.
  const SIZES = {
    a4:     { w: 794, h: 1123, x: 72, y: 76, scale: 1,    paper: { w: 595.28, h: 841.89 } },
    letter: { w: 816, h: 1056, x: 76, y: 74, scale: 1,    paper: { w: 612,    h: 792 } },
    a5:     { w: 559, h: 794,  x: 52, y: 58, scale: 0.86, paper: { w: 419.53, h: 595.28 } }
  };
  const MATHJAX = 'https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/mml-svg.js';
  const EX = 0.442 * 1.08;      // MathJax's ex in em, set a little larger to match DM Sans
  const tick = () => new Promise(r => setTimeout(r));

  /* Browsers draw MathML each in its own way and give no way to copy the drawing,
     so for the PDF MathJax draws the equations. Loaded only for a book that has some. */
  let mathjax = null;
  function loadMaths() {
    return mathjax = mathjax || new Promise((ok, no) => {
      window.MathJax = { startup: { typeset: false }, svg: { fontCache: 'none' }, options: { enableMenu: false, enableAssistiveMml: false } };
      const s = document.createElement('script');
      s.src = MATHJAX;
      s.onload = () => window.MathJax.startup.promise.then(ok, no);
      s.onerror = () => { mathjax = null; s.remove(); no(Object.assign(new Error('MathJax did not load'), { net: true })); };
      document.head.appendChild(s);
    });
  }
  function drawMaths(block) {
    block.querySelectorAll('math').forEach(m => {
      const out = document.createElement('span');
      out.className = 'mx';
      try {
        const svg = window.MathJax.mathml2svg(new XMLSerializer().serializeToString(m), { display: m.getAttribute('display') === 'block' }).querySelector('svg');
        const em = v => (parseFloat(v) * EX).toFixed(4) + 'em';
        svg.style.width = em(svg.getAttribute('width')); svg.style.height = em(svg.getAttribute('height'));
        if (svg.style.verticalAlign) svg.style.verticalAlign = em(svg.style.verticalAlign);
        svg.removeAttribute('width'); svg.removeAttribute('height');
        out.appendChild(svg);
      } catch (e) { out.textContent = m.textContent; }
      m.replaceWith(out);
    });
  }

  // The blocks of a chapter as they go on paper: copies, without what is only for the screen.
  function copies(sec, o) {
    const out = [];
    Array.from(sec.children).forEach(el => {
      const node = el.cloneNode(true);
      node.querySelectorAll('.table-scroll').forEach(w => w.replaceWith(...Array.from(w.childNodes)));
      const block = node.classList.contains('table-scroll') ? node.firstElementChild : node;
      const from = Array.from(el.querySelectorAll('img')), imgs = Array.from(block.querySelectorAll('img'));
      if (!o.images) imgs.forEach(im => im.remove());
      else imgs.forEach((im, k) => { if (from[k] && from[k].naturalWidth) { im.width = from[k].naturalWidth; im.height = from[k].naturalHeight; } });
      if (!o.images && !block.textContent.trim() && !block.querySelector('math') && block.tagName !== 'HR') return;
      if (sec.lang) block.lang = block.lang || sec.lang;
      if (sec.dir) block.dir = block.getAttribute('dir') || sec.dir;
      drawMaths(block);
      out.push(block);
    });
    return out;
  }

  async function write(book, o) {
    const stage = o.stage, size = SIZES[o.page] || SIZES.a4;
    const job = PagePDF.open({ title: book.meta.title, author: book.meta.authors.join(', '), lang: book.meta.language, creator: 'tool.adjiebrotots.com/epub-to-pdf-md' });
    stage.textContent = '';
    stage.style.setProperty('--fs', (o.text * size.scale) + 'px');
    try {
      if (book.sections.some(s => s.querySelector('math'))) await loadMaths();
      const flow = new PageFlow.Flow(stage, size), total = book.sections.reduce((n, s) => n + s.children.length, 0) || 1;
      let last = performance.now(), done = 0, covers = 0;
      for (const [i, sec] of book.sections.entries()) {
        const isCover = i === 0 && sec.classList.contains('cover');
        if (isCover && !o.images) continue;
        const list = copies(sec, o);
        // A few at a time: a whole book in one chapter would hold the page up.
        for (let k = 0; k < list.length; k += 120) {
          const ready = await PageFlow.dress(stage, list.slice(k, k + 120), job);
          for (const [n, block] of ready.entries()) {
            if (block.dataset.brk && o.newPage && flow.content.childElementCount) flow.page();
            flow.place(block);
            if (performance.now() - last < 50) continue;
            o.step('Laying out the pages… ' + flow.pages.length.toLocaleString('en')); o.to(0.04 + 0.5 * (done + k + n) / total);
            await tick();
            if (o.stopped()) return null;
            last = performance.now();
          }
        }
        done += sec.children.length;
        if (isCover) { covers = flow.pages.length; flow.page(); }
      }
      const pages = await PageFlow.close(flow, job, { toc: book.toc, contents: o.toc, covers });
      PageFlow.stamp(pages, 'Made using tool.adjiebrotots.com/epub-to-pdf-md');
      o.step('Writing the PDF…');
      const all = await job.add(pages, { w: size.paper.w, h: size.paper.h, cancelled: o.stopped, onProgress: f => o.to(0.55 + 0.4 * f) });
      return all ? await job.finish() : null;
    } finally { stage.textContent = ''; job.close(); }
  }

  window.EpubPages = { write, SIZES };
})();
