/* ──────────────────────────────────────────────────────────────────────────
   Writes an opened book (epub.js) as Markdown.

     EpubMarkdown.write(book, { images: 'folder/' | null, toc: bool }) → string

   GitHub-flavoured Markdown: front matter with the book's details, # headings,
   pipe tables, fenced code, [^1] footnotes and $LaTeX$ maths. A picture is a
   link into the images folder, or, with images: null, its description in
   square brackets.
   ────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  // Emphasis is written with stand-ins first. Whether *…* will be read as
  // emphasis depends on the characters either side, known only once the whole
  // line is there; where it would not be, the tag is written instead.
  const EM = '\uE000', EM_ = '\uE001', B = '\uE002', B_ = '\uE003', BR = '\uE004';

  function escapeText(s) {
    return s.replace(/\u00AD/g, '').replace(/[\\`*]/g, '\\$&')
      .replace(/(^|[^\p{L}\p{N}])_|_(?=[^\p{L}\p{N}]|$)/gu, (m, p) => p === undefined ? '\\_' : p + '\\_')
      .replace(/<(?=[a-zA-Z/!?])/g, '\\<').replace(/&(?=#?\w+;)/g, '\\&').replace(/~~/g, '\\~\\~')
      .replace(/\[(?=\^)/g, '\\[').replace(/\](?=[([:])/g, '\\]').replace(/\$(?=\S)/g, '\\$');
  }
  const escapeStart = s => s.replace(/^(\s*)(#{1,6}(?=\s|$)|[-+](?=\s|$)|>|={3,}|-{3,})/, '$1\\$2').replace(/^(\s*\d{1,9})([.)])(?=\s|$)/, '$1\\$2').replace(/^ {4,}/, m => '\u00A0'.repeat(m.length));

  function settle(s) {
    // Space belongs outside the marks, and a mark that closes and opens again is one.
    for (let i = 0; i < 3; i++) {
      s = s.replace(/([\uE000\uE002])([ \n\uE004]+)/g, '$2$1').replace(/([ \n\uE004]+)([\uE001\uE003])/g, '$2$1')
        .replace(/\uE001( ?)\uE000/g, '$1').replace(/\uE003( ?)\uE002/g, '$1').replace(/\uE000\uE001|\uE002\uE003/g, '');
    }
    const chars = Array.from(s), out = chars.slice();
    const mark = c => c === EM || c === EM_ || c === B || c === B_;
    const near = (i, d) => { let j = i + d; while (mark(chars[j])) j += d; return chars[j]; };
    const space = c => c === undefined || c === BR || /[\s\u00A0]/.test(c);
    const punct = c => /[\p{P}\p{S}]/u.test(c);
    const opens = { em: [], b: [] };
    chars.forEach((c, i) => {
      if (!mark(c)) return;
      const kind = c === EM || c === EM_ ? 'em' : 'b';
      if (c === EM || c === B) { opens[kind].push(i); return; }
      const o = opens[kind].pop();
      if (o === undefined) { out[i] = ''; return; }
      const ok = (outside, inside) => !space(inside) && (!punct(inside) || space(outside) || punct(outside));
      const good = ok(near(o, -1), near(o, 1)) && ok(near(i, 1), near(i, -1)) && !/[*]/.test((near(o, -1) || '') + (near(i, 1) || ''));
      const md = kind === 'em' ? '*' : '**', tag = kind === 'em' ? 'em' : 'strong';
      out[o] = good ? md : '<' + tag + '>';
      out[i] = good ? md : '</' + tag + '>';
    });
    return out.join('').replace(/[\uE000-\uE003]/g, '');
  }

  /* ── MathML as LaTeX ── */
  const OPS = {
    '\u2211': '\\sum', '\u220F': '\\prod', '\u222B': '\\int', '\u221E': '\\infty', '\u2264': '\\le', '\u2265': '\\ge', '\u2260': '\\ne', '\u00D7': '\\times',
    '\u00B7': '\\cdot', '\u22C5': '\\cdot', '\u2192': '\\to', '\u21D2': '\\Rightarrow', '\u21D4': '\\Leftrightarrow', '\u2194': '\\leftrightarrow', '\u2190': '\\leftarrow', '\u21A6': '\\mapsto', '\u22A5': '\\perp', '\u2227': '\\wedge', '\u2228': '\\vee', '\u00AC': '\\neg', '\u2208': '\\in', '\u2209': '\\notin',
    '\u2282': '\\subset', '\u2286': '\\subseteq', '\u222A': '\\cup', '\u2229': '\\cap', '\u2205': '\\emptyset', '\u00B1': '\\pm', '\u2212': '-', '\u2026': '\\ldots',
    '\u22EF': '\\cdots', '\u22EE': '\\vdots', '\u22F1': '\\ddots', '\u2202': '\\partial', '\u2207': '\\nabla', '\u2200': '\\forall', '\u2203': '\\exists', '\u2248': '\\approx',
    '\u2261': '\\equiv', '\u27E8': '\\langle', '\u27E9': '\\rangle', '\u2329': '\\langle', '\u232A': '\\rangle', '\u2225': '\\|', '\u2016': '\\|', '\u2032': "'", '\u2061': '', '\u2062': '', '\u2063': '', '\u2064': '',
    '{': '\\{', '}': '\\}', '%': '\\%', '#': '\\#', '&': '\\&', '$': '\\$', '_': '\\_', '~': '\\sim', '\u223C': '\\sim', '\u2223': '\\mid', '\u00F7': '\\div', '\u2218': '\\circ', '\u2295': '\\oplus', '\u2297': '\\otimes',
    '\u2115': '\\mathbb{N}', '\u2124': '\\mathbb{Z}', '\u211A': '\\mathbb{Q}', '\u211D': '\\mathbb{R}', '\u2102': '\\mathbb{C}'
  };
  'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho  sigma tau upsilon phi chi psi omega'.split(' ')
    .forEach((n, i) => { if (!n) return; OPS[String.fromCharCode(0x3B1 + i)] = n === 'omicron' ? 'o' : '\\' + n; if (/^(gamma|delta|theta|lambda|xi|pi|sigma|upsilon|phi|psi|omega)$/.test(n)) OPS[String.fromCharCode(0x391 + i)] = '\\' + n[0].toUpperCase() + n.slice(1); });
  const FUN = /^(sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|arcsin|arccos|arctan|log|ln|exp|lim|max|min|sup|inf|det|dim|ker|gcd|arg|deg)$/;
  const ACCENT = { '^': '\\hat', '\u02C6': '\\hat', '\u0302': '\\hat', '\u0304': '\\overline', '\u00AF': '\\overline', '\u203E': '\\overline', '\u0305': '\\overline', '_': '\\overline', '~': '\\tilde', '\u02DC': '\\tilde', '\u20D7': '\\vec', '\u2192': '\\vec', '.': '\\dot', '\u02D9': '\\dot', '\u00A8': '\\ddot', '\u23DE': '\\overbrace', '\u23DF': '\\underbrace' };

  // Letters drawn as symbols of their own (an italic x, a script L) are plain letters.
  const plain = s => s.replace(/[\u210B\u2110-\u2112\u211B\u212C\u2130\u2131\u2133]|[\u{1D400}-\u{1D7FF}]/gu, c => c.normalize('NFKC'));

  function tex(node) {
    const word = s => Array.from(plain(s)).map(c => { const o = OPS[c]; return o === undefined ? c : /[a-zA-Z]$/.test(o) ? o + ' ' : o; }).join('');
    const kids = n => Array.from(n.children);
    const fence = s => { const t = word(s).trim() || '.'; return /[a-zA-Z]$/.test(t) ? t + ' ' : t; };
    const run = n => kids(n).map(tex).join('');
    const arg = n => '{' + (n ? tex(n) : '').trim() + '}';
    const base = n => { const t = n ? tex(n).trim() : ''; return /^(\\?[a-zA-Z]+|.)$/.test(t) ? t : '{' + t + '}'; };
    const k = kids(node), text = node.textContent.trim();
    switch (node.localName) {
      case 'mi': {
        if (FUN.test(text)) return '\\' + text + ' ';
        const script = /^[\u2110-\u2112\u211B\u212C\u2130\u2131\u2133\u210B]$/.test(text);
        const v = script ? 'script' : node.getAttribute('mathvariant');
        const t = word(text);
        if (/bold/.test(v || '')) return '\\mathbf{' + t.trim() + '}';
        if (v === 'double-struck') return '\\mathbb{' + t.trim() + '}';
        if (v === 'script') return '\\mathcal{' + t.trim() + '}';
        return text.length > 1 && !/\\/.test(t) ? '\\mathrm{' + t + '}' : t;
      }
      case 'mn': return word(text);
      case 'mo': return word(text) || '';
      case 'mtext': case 'ms': return text ? '\\text{' + node.textContent.replace(/\s+/g, ' ').replace(/[{}$%&#_\\]/g, '') + '}' : ' ';
      case 'mspace': return '\\ ';
      case 'mfrac': return node.getAttribute('linethickness') === '0' ? '\\binom' + arg(k[0]) + arg(k[1]) : '\\frac' + arg(k[0]) + arg(k[1]);
      case 'msqrt': return '\\sqrt{' + run(node).trim() + '}';
      case 'mroot': return '\\sqrt[' + tex(k[1]).trim() + ']' + arg(k[0]);
      case 'msup': return base(k[0]) + '^' + arg(k[1]);
      case 'msub': return base(k[0]) + '_' + arg(k[1]);
      case 'msubsup': case 'munderover': return base(k[0]) + '_' + arg(k[1]) + '^' + arg(k[2]);
      case 'mover': { const a = ACCENT[k[1] && k[1].textContent.trim()]; return a ? a + arg(k[0]) : /^(\\(sum|prod|int|lim|max|min))/.test(tex(k[0])) ? base(k[0]) + '^' + arg(k[1]) : '\\overset' + arg(k[1]) + arg(k[0]); }
      case 'munder': { const t = tex(k[0]).trim(); const a = ACCENT[k[1] && k[1].textContent.trim()]; return a ? '\\underline' + arg(k[0]) : /^\\(sum|prod|lim|max|min|sup|inf|bigcup|bigcap)/.test(t) ? t + '_' + arg(k[1]) : '\\underset' + arg(k[1]) + arg(k[0]); }
      case 'mfenced': {
        const o = node.getAttribute('open'), c = node.getAttribute('close'), sep = (node.getAttribute('separators') || ',').trim();
        return '\\left' + fence(o == null ? '(' : o) + k.map(tex).join(sep[0] || '') + '\\right' + fence(c == null ? ')' : c);
      }
      case 'mtable': return '\\begin{matrix}' + k.map(r => kids(r).map(c => run(c).trim()).join(' & ')).join(' \\\\ ') + '\\end{matrix}';
      case 'mphantom': case 'mprescripts': case 'none': return '';
      case 'semantics': return k[0] ? tex(k[0]) : '';
      default: return k.length ? run(node) : word(text);
    }
  }

  const slugOf = t => t.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');

  function write(book, opts) {
    const dir = opts.images;
    const slugs = new Map(), used = new Map();   // heading element → #address
    const notes = new Map(); let noteNo = 0;     // note element → its number
    const flat = el => EpubBook.squash(textOf(el));
    function textOf(el) {
      let s = '';
      el.childNodes.forEach(n => {
        if (n.nodeType === 3) s += n.data;
        else if (n.localName === 'br') s += ' ';
        else if (n.localName === 'img') s += n.alt ? ' ' + n.alt + ' ' : '';
        else if (n.localName === 'rt' || n.classList && n.classList.contains('noteref')) return;
        else s += textOf(n);
      });
      return s;
    }

    book.sections.forEach(sec => {
      sec.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach(h => {
        const t = flat(h);
        const base = slugOf(t), n = used.get(base) || 0;
        used.set(base, n + 1);
        slugs.set(h, n ? base + '-' + n : base);
      });
      sec.querySelectorAll('a.noteref').forEach(a => { if (a._note && !notes.has(a._note)) notes.set(a._note, ++noteNo); });
    });
    const byId = new Map();
    slugs.forEach((slug, h) => { if (h.id) byId.set(h.id, slug); });

    function inline(node, st) {
      let s = '';
      node.childNodes.forEach(n => {
        if (n.nodeType === 3) { s += escapeText(n.data.replace(/\n/g, ' ')); return; }
        if (n.nodeType !== 1) return;
        const t = n.localName;
        switch (t) {
          case 'br': s += st.cell ? '<br>' : st.line ? ' ' : BR; return;
          case 'img': s += image(n); return;
          case 'em': s += EM + inline(n, st) + EM_; return;
          case 'strong': s += st.head ? inline(n, st) : B + inline(n, st) + B_; return;
          case 's': s += '~~' + inline(n, st) + '~~'; return;
          case 'sup': case 'sub': {
            const a = n.querySelector('a.noteref');
            if (a && a._note && EpubBook.squash(n.textContent) === EpubBook.squash(a.textContent)) { s += inline(n, st); return; }
            s += '<' + t + '>' + inline(n, st) + '</' + t + '>'; return;
          }
          case 'code': {
            const c = n.textContent; if (!c.trim()) return;
            const run = Math.max(0, ...(c.match(/`+/g) || []).map(x => x.length)), f = '`'.repeat(run + 1), pad = /^`|`$/.test(c) ? ' ' : '';
            s += f + pad + c + pad + f; return;
          }
          case 'math': { const x = (n.dataset.tex || tex(n)).replace(/\s+/g, ' ').trim(); if (x) s += '$' + (st.cell ? x.replace(/\|/g, '\\vert ') : x) + '$'; return; }
          case 'q': s += '\u201C' + inline(n, st) + '\u201D'; return;
          case 'rt': s += '(' + inline(n, st) + ')'; return;
          case 'mark': s += '<mark>' + inline(n, st) + '</mark>'; return;
          case 'a': {
            if (st.skip && st.skip.has(n)) return;
            if (n._note) { s += '[^' + notes.get(n._note) + ']'; return; }
            const label = inline(n, st), href = n.getAttribute('href') || '';
            if (!label.trim()) return;
            if (href[0] === '#') { const slug = byId.get(href.slice(1)); s += slug && !st.head ? '[' + label + '](#' + slug + ')' : label; }
            else if (href) s += '[' + label + '](' + href.replace(/[()\s<>]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase()) + ')';
            else s += label;
            return;
          }
          default: s += inline(n, st);
        }
      });
      return s;
    }
    function image(img) {
      const alt = EpubBook.squash(img.alt).replace(/[[\]]/g, '');
      const cap = !dir && img.closest('figure') && img.closest('figure').querySelector('figcaption');
      if (cap && EpubBook.squash(cap.textContent) === EpubBook.squash(img.alt)) return '';     // the caption says it already
      return dir ? '![' + alt + '](' + dir + img.dataset.name + ')' : alt ? '[Picture: ' + escapeText(alt) + ']' : '';
    }
    function lines(node, st) {
      const s = settle(inline(node, st || {})).replace(/ {2,}/g, ' ');
      return s.split(BR).map(l => escapeStart(l.replace(/^ +| +$/g, ''))).join('  \n').replace(/(  \n)+$/, '').replace(/^(  \n)+/, '');
    }
    const indent = (s, pad) => s.replace(/\n(?=[^\n])/g, '\n' + pad);

    function table(t) {
      const rows = Array.from(t.rows), grid = rows.map(() => []);
      rows.forEach((r, y) => {
        let x = 0;
        Array.from(r.cells).forEach(c => {
          while (grid[y][x] !== undefined) x++;
          const kids = Array.from(c.children).some(e => /^(p|ul|ol|pre|blockquote|dl|figure|table|h\d|aside)$/.test(e.localName));
          const text = (kids ? Array.from(c.children).map(e => e.localName === 'pre' ? '`' + e.textContent.replace(/\s+/g, ' ') + '`' : /^(ul|ol)$/.test(e.localName) ? Array.from(e.children).map(li => '\u2022 ' + settle(inline(li, { cell: true }))).join('<br>') : settle(inline(e, { cell: true }))).join('<br>') : settle(inline(c, { cell: true, head: c.localName === 'th' })))
            .replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim();
          for (let dy = 0; dy < (c.rowSpan || 1) && y + dy < rows.length; dy++) for (let dx = 0; dx < (c.colSpan || 1); dx++) grid[y + dy][x + dx] = dx || dy ? '' : text;
          x += c.colSpan || 1;
        });
      });
      const w = Math.max(...grid.map(r => r.length));
      const line = r => '| ' + Array.from({ length: w }, (_, i) => r[i] || '').join(' | ') + ' |';
      const head = t.tHead && rows[0].parentNode === t.tHead ? grid.shift() : [];
      return [line(head), '|' + ' --- |'.repeat(w), ...grid.map(line)].join('\n');
    }

    function item(li, marker, st) {
      const pad = ' '.repeat(marker.length);
      const kids = Array.from(li.children);
      const isBlock = kids.some(e => /^(p|ul|ol|pre|blockquote|dl|figure|table|h\d|aside|hr)$/.test(e.localName));
      if (!isBlock) return marker + indent(lines(li, st), pad);
      const parts = blocks(li, st);
      const tight = kids.filter(e => e.localName === 'p').length <= 1 && !kids.some(e => /^(pre|table|blockquote|figure)$/.test(e.localName));
      return marker + indent(parts.join(tight ? '\n' : '\n\n'), pad);
    }

    function note(el, st) {
      const num = notes.get(el);
      const skip = new Set(el._note ? el._note.back : []);
      const kids = Array.from(el.children).some(e => /^(p|ul|ol|pre|blockquote|table|h\d)$/.test(e.localName));
      const mine = Object.assign({}, st, { skip });
      let parts = kids && el.localName !== 'p' ? blocks(el, mine) : [lines(el, mine)];
      parts = parts.map(p => p.trim()).filter(Boolean);
      // The note's own number goes: [^1] says it.
      if (parts.length) parts[0] = parts[0].replace(/^(\\?\[?\s*(\d{1,4}|[*\u2020\u2021\u00A7]|\\\*)\s*\\?\]?[.):]?|\\?\[\s*\\?\]|[.):])\s+(?=\S)/, '');
      return '[^' + num + ']: ' + parts.map(p => indent(p, '    ')).join('\n\n    ');
    }

    function blocks(root, st) {
      st = st || {};
      const out = [];
      let prev = null;
      Array.from(root.children).forEach(el => {
        const t = el.localName;
        let s = '';
        if (notes.has(el)) s = note(el, st);
        else if (/^h[1-6]$/.test(t)) { const h = lines(el, Object.assign({}, st, { line: true, head: true })).replace(/^\\(?=[-+>])/, ''); s = h ? '#'.repeat(+t[1]) + ' ' + h : ''; }
        else if (t === 'p' || t === 'figcaption') {
          const m = el.classList.contains('eq') && el.querySelector('math');
          if (m) { const x = (m.dataset.tex || tex(m)).replace(/\s+/g, ' ').trim(); s = x ? '$$\n' + x + '\n$$' : ''; }
          else s = lines(el, st);
          // Short lines set one under the other (verse, an address) stay lines.
          if (s && prev && prev.localName === 'p' && t === 'p' && prev.classList.contains('tight') && !prev.classList.contains('loose') && !el.matches('.gap,.ind') && !prev.matches('.ind') &&
            prev.textContent.length < 80 && el.textContent.length < 80 && !m && !prev.querySelector('img') && !el.querySelector('img') && out.length) {
            out[out.length - 1] += '  \n' + s; prev = el; return;
          }
        }
        else if (t === 'hr') s = '* * *';
        else if (t === 'pre') { const c = el.textContent, run = Math.max(2, ...(c.match(/`+/g) || []).map(x => x.length)); const f = '`'.repeat(run + 1); s = f + (el.dataset.lang || '') + '\n' + c + '\n' + f; }
        else if (t === 'blockquote' || (t === 'aside' && !el.classList.contains('note'))) s = blocks(el, st).join('\n\n').split('\n').map(l => l ? '> ' + l : '>').join('\n');
        else if (t === 'aside' || t === 'figure' || t === 'div') s = blocks(el, st).join('\n\n');
        else if (t === 'ul' || t === 'ol') {
          const items = Array.from(el.children);
          if (items.some(li => notes.has(li))) s = items.map(li => notes.has(li) ? note(li, st) : item(li, t === 'ol' ? li.value + '. ' : '- ', st)).join('\n\n');
          else s = items.map(li => item(li, t === 'ol' ? li.value + '. ' : '- ', st)).join('\n');
          // Two lists in a row would be read as one.
          if (prev && prev.localName === t && out.length) out.push('<!-- -->');
        }
        else if (t === 'dl') s = Array.from(el.children).map(d => d.localName === 'dt' ? '**' + lines(d, Object.assign({}, st, { line: true })).replace(/\*\*/g, '') + '**' : (d.querySelector('p,ul,ol,pre') ? blocks(d, st).join('\n\n') : lines(d, st))).filter(Boolean).join('\n\n');
        else if (t === 'table') s = el.rows.length ? table(el) : '';
        else s = lines(el, st);
        if (s) { out.push(s); prev = el; }
      });
      // Text or a picture straight inside a figure or a cell.
      if (!root.children.length || Array.from(root.childNodes).some(n => n.nodeType === 3 && n.data.trim())) { if (!out.length) { const s = lines(root, st); if (s) out.push(s); } }
      return out;
    }

    /* ── The document ── */
    const m = book.meta, q = s => JSON.stringify(s), parts = [];
    const fm = [];
    if (m.title) fm.push('title: ' + q(m.title));
    if (m.authors.length === 1) fm.push('author: ' + q(m.authors[0]));
    else if (m.authors.length) fm.push('author:', ...m.authors.map(a => '  - ' + q(a)));
    if (m.language) fm.push('language: ' + q(m.language));
    if (m.publisher) fm.push('publisher: ' + q(m.publisher));
    if (m.date) fm.push('date: ' + q(m.date));
    if (fm.length) parts.push('---\n' + fm.join('\n') + '\n---');

    const text = book.sections.map(s => blocks(s));
    if (book.sections[0].classList.contains('cover') && text[0].length) parts.push(text.shift().join('\n\n')); // the cover comes before the contents
    if (opts.toc && book.toc.length > 1) {
      parts.push('**Contents**\n\n' + book.toc.map(t => {
        const slug = t.el && slugs.get(t.el), label = escapeText(t.label);
        return '    '.repeat(t.depth - 1) + '- ' + (slug ? '[' + label + '](#' + slug + ')' : label);
      }).join('\n'));
    }
    text.forEach(t => parts.push(...t));
    return parts.join('\n\n') + '\n';
  }

  window.EpubMarkdown = { write, tex };
})();
