/* The drawing on the page, brought up to date. A sheet is thousands of elements, and an edit
   changes a few of them; taking the page's drawing down and reading the whole of it in again is
   most of what an edit used to cost. So the new drawing is compared with the one on the page,
   element by element, and only what differs is put in, moved or taken out.

   A drawing is the SVG text sheet.js writes: groups (g), which are gone into, and everything else
   (a path, a line of text, the defs), which is the same or is not. What the page added to it since
   (handles, ports, a drag's preview) is no part of it and goes, as it did when the sheet was drawn
   again. */

// The text as a tree: { open, kids } for the drawing and its groups, { html } for the rest. Null
// where it is not written as expected, and the drawing is then read in whole.
export function treeOf(t) {
  let i = 0;
  const one = () => {
    if (t[i] !== '<') return null;
    const s = i, e = t.indexOf('>', s);
    if (e < 0) return null;
    i = e + 1;
    if (t[e - 1] === '/') return { html: t.slice(s, i) };
    let n = s + 1;
    while (n < e && t[n] !== ' ') n++;
    const name = t.slice(s + 1, n);
    if (name !== 'g' && name !== 'svg') {
      const c = t.indexOf('</' + name + '>', i);
      if (c < 0) return null;
      i = c + name.length + 3;
      return { html: t.slice(s, i) };
    }
    const kids = [], end = '</' + name + '>';
    while (!t.startsWith(end, i)) { const k = one(); if (!k) return null; kids.push(k); }
    i += end.length;
    return { open: t.slice(s, e + 1), kids };
  };
  const r = one();
  return r && r.kids && i === t.length ? r : null;
}
// Each part of the tree with its node on the page: false where the two do not match
export function joinTree(tree, node) {
  tree.node = node;
  if (!tree.kids) return true;
  const c = node.childNodes;
  if (c.length !== tree.kids.length) return false;
  let n = node.firstChild;
  for (const k of tree.kids) { if (!joinTree(k, n)) return false; n = n.nextSibling; }
  return true;
}
/* The page's drawing (was, joined to its nodes) made ready to become now, with the page left alone:
   what is new is read in beside it, and each part of now knows its node; settle(now) then puts it
   on the page. soiled: nodes a drag has moved or faded, put back from the text. False where it
   cannot be done, and the drawing is read in whole. */
export function readyPatch(was, now, soiled) {
  if (!was || !now || was.open !== now.open) return false;
  const make = [];
  plan(was, now, soiled, make);
  if (make.length) {
    const box = document.createElement('div');
    box.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg">' + make.map(textOf).join('') + '</svg>';
    const nodes = [...box.firstChild.childNodes];
    if (nodes.length !== make.length || !make.every((k, i) => joinTree(k, nodes[i]))) return false;
  }
  return true;
}
const textOf = k => k.kids ? k.open + k.kids.map(textOf).join('') + '</g>' : k.html;
function plan(was, now, soiled, make) {
  now.node = was.node;
  const a = was.kids, b = now.kids, fits = (p, q) => p.kids ? !!q.kids && p.open === q.open : p.html === q.html && !soiled.has(p.node);
  const take = (p, q) => { if (p.kids) plan(p, q, soiled, make); else q.node = p.node; };
  let i = 0, n = a.length, m = b.length;
  while (i < n && i < m && fits(a[i], b[i])) { take(a[i], b[i]); i++; }
  while (n > i && m > i && fits(a[n - 1], b[m - 1])) take(a[--n], b[--m]);
  if (i >= m) return;
  const left = new Map();
  for (let j = i; j < n; j++) { const p = a[j], k = p.kids ? p.open : p.html; if (p.kids || !soiled.has(p.node)) { const l = left.get(k); if (l) l.push(p); else left.set(k, [p]); } }
  for (let j = i; j < m; j++) {
    const q = b[j], l = left.get(q.kids ? q.open : q.html), p = l && l.length && !!l[0].kids === !!q.kids ? l.shift() : null;
    if (p) take(p, q); else make.push(q);
  }
}
// The page's nodes under a group, as the tree has them: the ones it has no place for go first
export function settle(t) {
  const at = t.node, keep = new Set();
  for (const k of t.kids) keep.add(k.node);
  for (let n = at.firstChild; n;) { const next = n.nextSibling; if (!keep.has(n)) n.remove(); n = next; }
  let ref = null;
  for (let i = t.kids.length - 1; i >= 0; i--) {
    const k = t.kids[i];
    if (k.node.nextSibling !== ref || k.node.parentNode !== at) at.insertBefore(k.node, ref);
    ref = k.node;
    if (k.kids) settle(k);
  }
}
