#!/usr/bin/env node
/* Checks the words of a user interface where they are written: every tooltip, title, description,
   help line, hint and message in the JavaScript and HTML of a folder. Needs Node 18 or later and
   nothing else, so the skill's folder can be copied into any repository.

     node check-ui-copy.mjs <folder or file> [...]     every finding, and a summary
       --longest [n]     the audit report: the n longest texts, longest first (default 30)
       --changed [ref]   only findings on lines changed since ref (default HEAD, so uncommitted work)
       --json            the findings as JSON

   A text put together from pieces is read as the reader would see it: 'A ' + n + ' m wall' is one
   text, each side of a ?: is a text of its own, and a value takes four characters. Prose has other
   rules, so a page of it is left out: a folder named guides, docs, ai or id (a page's copy in
   another language) inside the one given, a footer, and a block with "faq" in its class.

   What it reports (all are errors, and the exit code is 1 when there is one):
     long       over the hard limit (200 characters)
     decide     over the aim (150): cut it, or record why it stays, under "keep" in ui-copy.json
     control    says how to use the mouse (drag, click, scroll). A key is fine: "Alt+drag", "Esc"
     term       spells out an abbreviation the readers use ("terms" in ui-copy.json)
     standards  one text that cites several standards. It should follow the one chosen
     repeats    a tooltip that says no more than its label, or a title equal to its text
     dash       an em dash
     stale      an entry of "keep" that no text matches any more

   ui-copy.json, beside the interface or in an _audit/ folder there or above it:
     { "aim": 150, "hard": 200,
       "terms": { "high voltage": "HV" },
       "skip":  [{ "path": "js/sheet.js", "why": "notes printed on the drawings" }],
       "keep":  [{ "text": "the start of the text", "why": "what the reader would get wrong without it" }] }
   A "keep" entry answers decide, control, term and standards. It never excuses a text over the
   hard limit. A "path" is relative to the folder that holds the file (or its _audit/). */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/* ---- What it was asked ---------------------------------------------------------------------- */
const argv = process.argv.slice(2), targets = [], opt = { longest: 0, changed: null, json: false };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i], next = argv[i + 1];
  if (a === '--longest') { opt.longest = /^\d+$/.test(next || '') ? +argv[++i] : 30; }
  else if (a === '--changed') { opt.changed = next && !next.startsWith('--') && !fs.existsSync(next) ? argv[++i] : 'HEAD'; }
  else if (a === '--json') opt.json = true;
  else if (a.startsWith('--')) { console.error('Unknown option ' + a); process.exit(2); }
  else targets.push(path.resolve(a));
}
if (!targets.length) { console.error('Give it a folder or a file: node check-ui-copy.mjs <folder>'); process.exit(2); }
for (const t of targets) if (!fs.existsSync(t)) { console.error('Not found: ' + t); process.exit(2); }

/* ---- Its settings: the nearest ui-copy.json, here or above ----------------------------------- */
function settings(from) {
  for (let d = fs.statSync(from).isDirectory() ? from : path.dirname(from); ; d = path.dirname(d)) {
    for (const f of [path.join(d, 'ui-copy.json'), path.join(d, '_audit', 'ui-copy.json')]) {
      if (fs.existsSync(f)) return Object.assign({ base: d, file: f }, JSON.parse(fs.readFileSync(f, 'utf8')));
    }
    if (d === path.dirname(d) || fs.existsSync(path.join(d, '.git'))) return { base: d };
  }
}

/* ---- JavaScript, read as tokens in nested groups --------------------------------------------- */
const PAIR = { '(': ')', '[': ']', '{': '}' };
const BEFORE_RE = new Set(['return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do']);
function lex(src, line = 1) {
  let i = 0;
  const err = m => { throw new Error(m + ' at line ' + line); };
  const esc = () => {               // src[i] is the backslash
    const c = src[++i]; i++;
    if (c === 'n' || c === 't' || c === 'r') return ' ';
    if (c === 'u') {
      const m = src[i] === '{' ? /^\{([0-9a-fA-F]+)\}/.exec(src.slice(i, i + 12)) : /^([0-9a-fA-F]{4})/.exec(src.slice(i, i + 4));
      if (m) { i += m[0].length; return String.fromCodePoint(parseInt(m[1], 16)); }
    }
    if (c === 'x') { const h = src.slice(i, i + 2); i += 2; return String.fromCharCode(parseInt(h, 16)); }
    if (c === '\n') { line++; return ''; }
    return c;
  };
  function group(close) {
    const out = [];
    for (;;) {
      if (i >= src.length) { if (close) err('No closing ' + close); return out; }
      const c = src[i], last = out[out.length - 1];
      if (c === '\n') { line++; i++; if (last) last.nl = true; continue; }
      if (/\s/.test(c)) { i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2), z = e < 0 ? src.length : e + 2; line += src.slice(i, z).split('\n').length - 1; i = z; continue; }
      if (c === close) { i++; return out; }
      const at = line;
      if (c === '"' || c === "'") {
        let v = ''; i++;
        while (i < src.length && src[i] !== c) { if (src[i] === '\\') v += esc(); else { if (src[i] === '\n') err('A string runs over the line'); v += src[i++]; } }
        i++; out.push({ t: 'str', v, line: at }); continue;
      }
      if (c === '`') {
        const parts = []; let v = ''; i++;
        while (i < src.length && src[i] !== '`') {
          if (src[i] === '\\') v += esc();
          else if (src[i] === '$' && src[i + 1] === '{') { i += 2; parts.push(v); v = ''; parts.push(group('}')); }
          else { if (src[i] === '\n') line++; v += src[i++]; }
        }
        i++; parts.push(v); out.push({ t: 'tpl', parts, line: at }); continue;
      }
      if (PAIR[c]) { i++; const kids = group(PAIR[c]); out.push({ t: 'grp', v: c, kids, line: at }); continue; }
      if (c === '/' && (!last || last.t === 'op' && last.v !== '++' && last.v !== '--' || last.t === 'id' && BEFORE_RE.has(last.v) && !(out[out.length - 2]?.t === 'op' && /^\??\.$/.test(out[out.length - 2].v)))) {
        let cls = false; i++;
        while (i < src.length && (cls || src[i] !== '/')) { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; else if (src[i] === '\n') break; i++; }
        i++; while (/[a-z]/.test(src[i] || '')) i++;
        out.push({ t: 're', line: at }); continue;
      }
      const w = /^[\p{L}\p{N}_$#@]+(?:\.\d+)?/u.exec(src.slice(i, i + 200));
      if (w) { i += w[0].length; out.push({ t: 'id', v: w[0], line: at }); continue; }
      const o = /^(?:=>|\.\.\.|[=!]==?|\?\?=?|\?\.(?!\d)|\|\|=?|&&=?|\+\+|--|[-+*/%]=|[<>]=|.)/s.exec(src.slice(i, i + 4))[0];
      i += o.length; out.push({ t: 'op', v: o, line: at });
    }
  }
  return group('');
}

/* Every text an expression can come out as (a value is '{}'), the longest kept when there are many */
const CAP = 40, VALUE = '{}';
const best = l => { const u = [...new Set(l)]; return u.length > CAP ? u.sort((a, b) => b.length - a.length).slice(0, CAP) : u; };
const isOp = (k, ...v) => k && k.t === 'op' && v.includes(k.v);
function split(l, ...ops) { const out = [[]]; for (const k of l) { if (isOp(k, ...ops)) out.push([]); else out[out.length - 1].push(k); } return out; }
function texts(l) {
  if (!l.length) return [''];
  const arrow = l.findIndex(k => isOp(k, '=>'));
  if (arrow >= 0) return l[arrow + 1] && l[arrow + 1].t === 'grp' && l[arrow + 1].v === '{' ? [VALUE] : texts(l.slice(arrow + 1));
  const q = l.findIndex(k => isOp(k, '?'));
  if (q >= 0) {
    let deep = 1, c = q + 1;
    for (; c < l.length; c++) { if (isOp(l[c], '?')) deep++; else if (isOp(l[c], ':') && !--deep) break; }
    return best([...texts(l.slice(q + 1, c)), ...texts(l.slice(c + 1))]);
  }
  const or = split(l, '||', '&&', '??');
  if (or.length > 1) return best(or.flatMap(texts));
  const sum = split(l, '+');
  if (sum.length > 1 && !l.some(k => k.t !== 'id' && k.t !== 'op' && k.t !== 're')) return [VALUE];   // a sum of numbers
  if (sum.length > 1) return sum.map(texts).reduce((a, b) => best(a.flatMap(x => b.map(y => x + y))));
  const k = l[0];
  if (l.length === 1) {
    if (k.t === 'str') return [k.v];
    if (k.t === 'tpl') return k.parts.map(p => typeof p === 'string' ? [p] : texts(p)).reduce((a, b) => best(a.flatMap(x => b.map(y => x + y))));
    if (k.t === 'grp' && k.v === '(') { k.used = true; return texts(k.kids); }
  }
  return [VALUE];
}

/* Walks the groups: each value of an object, each argument, each statement is a place for a text */
function* places(kids, role, kind) {
  const segs = [[]];
  for (const k of kids) {
    if (isOp(k, ',', ';')) segs.push([]);
    else { segs[segs.length - 1].push(k); if (kind === 'code' && k.t === 'grp' && k.v === '{' && k.nl) segs.push([]); }
  }
  const mine = {};
  for (const s of segs) {
    if (!s.length) continue;
    let l = s, r = role;
    if (l[0].t === 'id' && l[0].v === 'case') l = l.slice(l.findIndex(k => isOp(k, ':')) + 1 || 1);
    else if (l.length > 2 && isOp(l[1], ':') && (l[0].t === 'id' || l[0].t === 'str')) { r = l[0].v; l = l.slice(2); }
    const eq = l.findLastIndex(k => isOp(k, '=', '+='));
    if (eq > 0 && !l.slice(0, eq).some(k => isOp(k, '=>', '?'))) { const n = l.slice(0, eq).findLast(k => k.t === 'id'); if (n) r = n.v; yield* inside(l.slice(0, eq), role); l = l.slice(eq + 1); }
    while (l.length && l[0].t === 'id' && ['return', 'throw', 'await', 'export', 'default'].includes(l[0].v)) l = l.slice(1);
    const line = (l.find(k => k.t === 'str' || k.t === 'tpl') || l.find(k => k.t === 'grp') || l[0] || s[0]).line;
    const got = texts(l).filter(t => /\p{L}/u.test(t.replaceAll(VALUE, '')));
    if (got.length) { mine[r] = got; yield { role: r, line, texts: got, to: s[s.length - 1].line }; }
    yield* inside(l, r);
  }
  if (mine.label && mine.tip) yield { pair: ['label', 'tip'], a: mine.label, b: mine.tip, line: kids[0].line };
  if (mine.title && mine.text) yield { pair: ['title', 'text'], a: mine.title, b: mine.text, line: kids[0].line };
}
function* inside(l, role) {
  for (let i = 0; i < l.length; i++) {
    const k = l[i], prev = l[i - 1];
    if (k.t === 'tpl') { for (const p of k.parts) if (typeof p !== 'string') yield* inside(p, role); continue; }
    if (k.t !== 'grp') continue;
    // (a bracket after a name or another bracket is a call; one read as part of a text is not read twice)
    const call = k.v === '(' && prev && prev.t === 'id' ? prev.v : null;
    if (k.used) { yield* inside(k.kids, role); continue; }
    const object = k.v === '{' && !(prev && (isOp(prev, '=>') || prev.t === 'grp' && prev.v === '(' || prev.t === 'id' && ['else', 'try', 'finally', 'do'].includes(prev.v)));
    yield* places(k.kids, call ? 'call:' + call : role, object ? 'object' : k.v === '{' ? 'code' : 'list');
  }
}

/* ---- HTML: the words of the page and of the attributes a reader meets ------------------------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', times: '×', rarr: '→', hellip: '…', deg: '°' };
const decode = t => t.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] || m);
function* html(src) {
  let clean = src.replace(/<!--[\s\S]*?-->|<(script|style|head|footer|svg|noscript|template)\b[\s\S]*?<\/\1>/gi, m => m.replace(/[^\n]/g, ' '));
  // Questions and answers are read as prose, not on the way to something else; a part hidden from
  // every reader (hidden aria-hidden="true", such as a pointer for AI assistants) is not the interface
  for (const m of [...clean.matchAll(/<(\w+)[^>]*(?:\bclass="(?:[^"]*[\s-])?faq\b[^"]*"|\shidden aria-hidden="true")[^>]*>/gi)]) {
    let deep = 0, end = clean.length;
    for (const t of clean.slice(m.index).matchAll(new RegExp('<(/?)' + m[1] + '\\b', 'gi'))) if (!(deep += t[1] ? -1 : 1)) { end = m.index + t.index; break; }
    clean = clean.slice(0, m.index) + clean.slice(m.index, end).replace(/[^\n]/g, ' ') + clean.slice(end);
  }
  const at = i => src.slice(0, i).split('\n').length;
  for (const m of clean.matchAll(/\s(data-tip|title|aria-label|placeholder|alt)="([^"]*)"/gi)) yield { role: m[1].toLowerCase(), line: at(m.index), texts: [decode(m[2])] };
  // (a paragraph with links or bold in it is one text)
  const flat = clean.replace(/<\/?(a|b|strong|em|i|span|kbd|code|abbr|sup|sub|br|time)\b[^>]*>/gi, m => m.replace(/[^\n]/g, '\u0001'));
  for (const m of flat.matchAll(/>([^<]+)</g)) { const t = decode(m[1].replace(/\u0001+/g, ' ')).trim(); if (t) yield { role: 'words', line: at(m.index + m[1].search(/\S/)), texts: [t] }; }
}

/* ---- The rules ------------------------------------------------------------------------------ */
const CODE_ROLE = /^(class|className|style|cssText|href|src|d|id|key|k|type|viewBox|transform|points|fill|stroke|call:(querySelector|querySelectorAll|closest|matches|getElementById|setAttribute|log|error|warn|info|Error|RegExp|import|fetch|addEventListener|startsWith|endsWith|includes|split|join|replace|test))$/;
// Tags out, a value as four characters
const plain = t => decode(t.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]*>?/g, ' ')).replaceAll(VALUE, '12.5').replace(/\s+/g, ' ').trim();
// Words a person reads, not a selector, a path or a line of code
function prose(t) {
  if (/^[.#[][\w-]|[{}]|;\s*\S+:|\w\(\)|=>|var\(--|\b\d+px\b|^https?:/.test(t)) return false;
  if (!/\s/.test(t) && !/^\p{Lu}[\p{L}’']*[.!?…]?$/u.test(t)) return false;   // one word: a key or a class, unless it reads as a label
  const w = t.match(/\p{L}[\p{L}’'-]+/gu) || [];
  return w.length > 0 && w.join('').length >= t.replace(/\s/g, '').length * 0.5;
}
const MOUSE = /(?<!\b(?:Ctrl|Alt|Shift|Cmd|Option)\s?\+\s?)\b(?:double[- ]click|right[- ]click|right[- ]drag|click(?:ing)?|drag(?:ging)?|scroll(?:ing)?|hover(?:ing)?|tap(?= (?:the|a|an|to|on|it|here)\b))\b/i;
const BODIES = [['IEC', /\bIEC(?: TS| TR)? ?\d/], ['IEEE', /\bIEEE ?\w*\d/], ['ANSI', /\b(?:ANSI|ASME|NEMA)\b/], ['AS', /\bAS(?:\/NZS)? ?\d/], ['EN', /\bEN ?\d/], ['BS', /\bBS ?\d/], ['NFPA', /\bNFPA\b/], ['ACI', /\bACI ?\d/], ['SNI', /\bSNI\b/], ['DIN', /\bDIN ?\d/], ['GB', /\bGB(?:\/T)? ?\d/]];
const SMALL = new Set('a an and are as at be by for from in is it its of on or that the their this to with your you'.split(' '));
const wordsOf = t => (t.toLowerCase().match(/\p{L}+/gu) || []).filter(w => !SMALL.has(w)).map(w => w.replace(/(?:ies|es|s)$/, ''));

function check(file, cfg, say, all) {
  const src = fs.readFileSync(file, 'utf8'), js = /\.(m?js)$/.test(file), terms = Object.entries(cfg.terms || {});
  let found;
  try { found = js ? [...places(lex(src), '', 'code')] : [...html(src)]; }
  catch (e) { say('unread', file, 1, 'The file could not be read: ' + e.message, ''); return; }
  for (const P of found) {
    if (P.pair) {
      const a = P.a.map(plain), b = P.b.map(plain).filter(Boolean);
      if (P.pair[0] === 'label') {
        const la = new Set(a.flatMap(wordsOf)), t = b.find(t => { const w = wordsOf(t); return w.length && w.every(x => la.has(x)); });
        if (t) say('repeats', file, P.line, 'The tooltip says no more than its label', t);
      } else if (a.some(t => t && b.includes(t) && !b.some(x => x !== t))) say('repeats', file, P.line, 'The title is the same as the text', a[0]);
      continue;
    }
    if (js && CODE_ROLE.test(P.role)) continue;
    // (markup written in a string: the words of its attributes are texts too)
    const marked = P.texts.flatMap(t => [...t.matchAll(/\s(?:data-tip|title|aria-label|placeholder)="([^"]*)"|<title>([^<]*)/g)].map(m => m[1] || m[2] || ''));
    const list = [...new Set([...P.texts, ...marked].map(plain))].filter(prose).sort((a, b) => b.length - a.length);
    if (!list.length) continue;
    all.push({ file, line: P.line, role: P.role, text: list[0], n: list[0].length });
    const once = (rule, test, msg) => { const t = list.find(test); if (t) say(rule, file, P.line, typeof msg === 'function' ? msg(t) : msg, t, P.role); };
    const n = list[0].length;
    if (n > cfg.hard) say('long', file, P.line, n + ' characters, over ' + cfg.hard, list[0], P.role);
    else if (n > cfg.aim) say('decide', file, P.line, n + ' characters, over ' + cfg.aim, list[0], P.role);
    once('control', t => MOUSE.test(t), t => 'Explains the mouse: "' + MOUSE.exec(t)[0] + '"');
    once('dash', t => t.includes('\u2014'), 'An em dash');
    for (const [long, short] of terms) once('term', t => new RegExp('\\b' + long.replace(/\s+/g, '[\\s-]+') + '\\b', 'i').test(t), 'Write ' + short + ', not "' + long + '"');
    // (a list of references is not a sentence about them)
    const bodies = t => /[.!?]$/.test(t) ? BODIES.filter(([, r]) => r.test(t)).map(b => b[0]) : [];
    once('standards', t => bodies(t).length > 1, t => 'Cites ' + bodies(t).join(' and ') + ' at once: say the chosen one only');
  }
}

/* ---- Run ------------------------------------------------------------------------------------ */
const PAGES = new Set(['guides', 'docs', 'ai', 'id', 'node_modules', 'vendor', 'test', 'tests']);
function* walk(p) {
  if (fs.statSync(p).isFile()) { yield p; return; }
  for (const n of fs.readdirSync(p).sort()) {
    if (/^[._]|\.min\.js$/.test(n) || PAGES.has(n)) continue;
    const q = path.join(p, n);
    if (fs.statSync(q).isDirectory()) yield* walk(q); else if (/\.(m?js|html)$/.test(n)) yield q;
  }
}
const here = f => path.relative(process.cwd(), f) || f;
function changedLines(file) {
  const dir = path.dirname(file);
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  if (!git('ls-files', '--', path.basename(file)).trim()) return null;   // a new file: every line
  const out = new Set();
  for (const m of git('diff', '-U0', opt.changed, '--', path.basename(file)).matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) for (let i = 0; i < (m[2] == null ? 1 : +m[2]); i++) out.add(+m[1] + i);
  return out;
}

const findings = [], all = [];
let files = 0;
for (const target of targets) {
  const cfg = Object.assign({ aim: 150, hard: 200 }, settings(target)), used = new Set(), keep = cfg.keep || [], skip = (cfg.skip || []).map(s => path.resolve(cfg.base, s.path));
  for (const x of [...keep, ...(cfg.skip || [])]) if (!x.why) { console.error(cfg.file + ': give a reason ("why") for ' + (x.text || x.path)); process.exit(2); }
  const say = (rule, file, line, what, text, role) => {
    if (rule !== 'long' && rule !== 'repeats' && rule !== 'dash') { const k = keep.findIndex(e => plain(text).startsWith(e.text)); if (k >= 0) { used.add(k); return; } }
    findings.push({ rule, file: here(file), at: file, line, role: role || '', what, text });
  };
  for (const f of walk(target)) {
    if (skip.some(s => f === s || f.startsWith(s + path.sep))) continue;
    files++; check(f, cfg, say, all);
  }
  if (!opt.changed && fs.statSync(target).isDirectory()) keep.forEach((e, i) => { if (!used.has(i)) findings.push({ rule: 'stale', file: here(cfg.file), at: cfg.file, line: 1, role: '', what: 'Nothing needs this entry any more: take it out', text: e.text }); });
}
let out = findings;
if (opt.changed) { const by = new Map(); out = findings.filter(f => { if (!by.has(f.at)) by.set(f.at, changedLines(f.at)); const s = by.get(f.at); return !s || s.has(f.line); }); }
if (opt.json) console.log(JSON.stringify(out.map(({ at, ...f }) => f), null, 1));
else if (opt.longest) {
  console.log('The longest texts. For each: what would the reader get wrong without it? Cut the rest.\n');
  for (const t of all.sort((a, b) => b.n - a.n).slice(0, opt.longest)) console.log(String(t.n).padStart(4) + '  ' + here(t.file) + ':' + t.line + (t.role ? '  [' + t.role + ']' : '') + '\n      ' + t.text);
} else {
  for (const f of out) console.log('ERROR ' + f.rule.padEnd(9) + ' ' + f.file + ':' + f.line + (f.role ? ' [' + f.role + ']' : '') + '  ' + f.what + (f.text ? '\n      ' + f.text : ''));
  const med = all.map(t => t.n).sort((a, b) => a - b)[all.length >> 1] || 0;
  console.log((out.length ? '\n' : '') + files + ' files, ' + all.length + ' texts, median ' + med + ' characters, ' + out.length + (out.length === 1 ? ' error' : ' errors') + '.');
}
process.exitCode = out.length ? 1 : 0;
