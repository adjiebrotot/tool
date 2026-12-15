/* FORMULAS on the guides and learning pages, written in LaTeX and drawn by KaTeX (loaded just
   before this file, from the same CDN as the tools that use it). A formula box, .gd-eq, holds an
   optional name (.gd-eq-l), the formula between \[ and \], and an optional note (<small>); inline
   maths, in a note, a name or the .gd-where list that names every symbol under a formula, goes
   between \( and \). This draws each one where it stands: \[ \] in display style (a sum with its
   limits above and below), \( \) in text style. Without KaTeX the LaTeX stays as written, which
   still reads. Check: node _ref/eq-check.mjs <tool>. */
(function () {
  'use strict';
  var K = window.katex;
  if (!K) return;
  var MATH = /\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g;

  function draw(root) {
    var walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), nodes = [], n;
    while ((n = walk.nextNode())) if (n.nodeValue.indexOf('\\') !== -1) nodes.push(n);
    nodes.forEach(function (t) {
      var s = t.nodeValue, frag = document.createDocumentFragment(), at = 0, m;
      MATH.lastIndex = 0;
      while ((m = MATH.exec(s))) {
        if (m.index > at) frag.appendChild(document.createTextNode(s.slice(at, m.index)));
        var span = document.createElement('span'), display = m[1] != null;
        span.className = display ? 'gd-eq-m' : 'gd-m';
        K.render((display ? '\\displaystyle ' : '') + (display ? m[1] : m[2]).trim(), span, { throwOnError: false, strict: 'ignore' });
        frag.appendChild(span);
        at = MATH.lastIndex;
      }
      if (!at) return;
      if (at < s.length) frag.appendChild(document.createTextNode(s.slice(at)));
      t.parentNode.replaceChild(frag, t);
    });
  }

  document.querySelectorAll('.gd-eq, .gd-where').forEach(draw);
  // The symbol that opens a line of a .gd-where list stands a little apart from its meaning.
  document.querySelectorAll('.gd-where > li').forEach(function (li) {
    var f = li.firstChild;
    while (f && f.nodeType === 3 && !f.nodeValue.trim()) f = f.nextSibling;
    if (f && f.nodeType === 1 && f.classList.contains('gd-m')) f.classList.add('gd-sym');
  });
})();
