#!/usr/bin/env node
// What a search engine meets when it crawls the site, checked before it ships, so Search Console's
// "Not found (404)", "Page with redirect" and "Alternative page with proper canonical tag" stay
// empty of anything this site causes.
//
//   node _ref/crawl-check.mjs           check, then add each new sitemap URL to known-urls.txt
//   node _ref/crawl-check.mjs --check   write nothing; also fail when known-urls.txt is behind
//
// It answers every address the way GitHub Pages does: a file is 200, a folder with an
// index.html is 200 with its trailing slash and a 301 to it without, anything else is 404. With
// .nojekyll every committed file is served as it is (without it, Jekyll turns a .md with front
// matter, such as every ai/skill/SKILL.md, into .html and the .md address 404s).
//
// K1  .nojekyll is there.
// K2  Every address a search engine was ever told about (_ref/known-urls.txt) still answers: a
//     page, a stub that sends it on (_ref/moved-pages.json, written by moved-pages.mjs), a folder
//     404.html forwards, or listed there as gone on purpose. A page that moves leaves a stub.
// K3  Every sitemap URL is a page that is indexable and canonical to itself, ends in /, and is
//     in known-urls.txt.
// K4  Every same-site address a shipped page, script or text file links to answers 200 as
//     written: no missing file, no folder without its trailing slash (a redirect), no stub (a
//     redirect), no .../index.html (a second address for the same page).
// K5  No crawlable link carries a query to a page (?qs=..., ?tab=...): each query is a new
//     address to a search engine, and the page's canonical or a script tidying the address turns
//     it into "Alternative page" or "Page with redirect". Put what the page should open on in
//     the hash (#qs=...), which never reaches a search engine. A guide's demo frame (?demo) and
//     links in the hash are fine.
// K6  No string in a page's inline script reads as a path to a folder that has no page
//     ('../logos/'): search engines try such strings as addresses.

import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join, relative, sep, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOST = 'tool.adjiebrotots.com';
const SITE = 'https://' + HOST;
const CHECK = process.argv.includes('--check');
let pass = 0, fail = 0;
function check(name, ok, detail){
  if(ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `\n      ${detail.split('\n').join('\n      ')}` : ''}`);
}
const list = (a, n = 25) => a.slice(0, n).join('\n') + (a.length > n ? `\n... and ${a.length - n} more` : '');
const read = p => readFileSync(join(ROOT, p), 'utf8');

/* ---- How GitHub Pages answers a path ------------------------------------------------------ */
function isFile(p){ try { return statSync(p).isFile(); } catch(e){ return false; } }
function isDir(p){ try { return statSync(p).isDirectory(); } catch(e){ return false; } }
function decode(p){ try { return decodeURIComponent(p); } catch(e){ return p; } }
// The file a path is served from, or null; and whether it is answered with a redirect first.
function serve(path){
  const p = decode(path), fs = join(ROOT, p);
  if(p.endsWith('/')) return isFile(join(fs, 'index.html')) ? { status: 200, file: join(fs, 'index.html') } : { status: 404 };
  if(isFile(fs)) return { status: 200, file: fs };
  if(isDir(fs)) return isFile(join(fs, 'index.html')) ? { status: 301, to: p + '/' } : { status: 404 };
  if(isFile(fs + '.html')) return { status: 200, file: fs + '.html' };
  return { status: 404 };
}
const STUB = /<script>\s*location\.replace\(|http-equiv=["']refresh["']/i;
const isStub = file => STUB.test(readFileSync(file, 'utf8').slice(0, 4000));

/* ---- What ships ---------------------------------------------------------------------------- */
// Every committed file is served, but only these are linked from what readers and crawlers see:
// folders starting with _ or . hold sources, audits and harnesses nobody links to.
function shipped(dir = ROOT, out = []){
  for(const e of readdirSync(dir, { withFileTypes: true })){
    if(e.name.startsWith('.') || e.name.startsWith('_') || e.name === 'node_modules' || e.name === 'vendor') continue;
    const p = join(dir, e.name);
    if(e.isDirectory()) shipped(p, out);
    else if(/\.(html|js|txt|md|xml|json|webmanifest)$/.test(e.name)) out.push(p);
  }
  return out;
}
const urlPath = file => '/' + relative(ROOT, file).split(sep).join('/');

/* ---- K1 ------------------------------------------------------------------------------------- */
check('K1 .nojekyll is there, so every file is served as committed (ai/skill/SKILL.md stays .md)',
  existsSync(join(ROOT, '.nojekyll')));

/* ---- K2 ------------------------------------------------------------------------------------- */
const moved = JSON.parse(read('_ref/moved-pages.json'));
const fwd = (() => {
  const m = /var moved = \{([\s\S]*?)\};/.exec(read('404.html'));
  return m ? [...m[1].matchAll(/'([^']+)'\s*:\s*'([^']+)'/g)].map(x => x[1]) : [];
})();
const knownRaw = read('_ref/known-urls.txt');
const known = knownRaw.split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
const dead = [];
for(const p of known){
  const r = serve(p);
  if(r.status === 200 || r.status === 301) continue;
  if(moved.gone[p] || fwd.some(f => p.startsWith(f))) continue;
  dead.push(`${p} answers 404: give it a stub in _ref/moved-pages.json (then node _ref/moved-pages.mjs), or list it there as gone`);
}
check(`K2 every address search engines were told about still answers (${known.length} in known-urls.txt)`, !dead.length, list(dead));

/* ---- K3 ------------------------------------------------------------------------------------- */
const sitemap = read('sitemap.xml');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
const mapBad = [];
for(const u of locs){
  if(!u.startsWith(SITE + '/')){ mapBad.push(`${u}: not on ${HOST}`); continue; }
  const p = u.slice(SITE.length);
  if(!p.endsWith('/')){ mapBad.push(`${u}: list the folder with its trailing slash`); continue; }
  const r = serve(p);
  if(r.status !== 200){ mapBad.push(`${u}: answers ${r.status}`); continue; }
  const html = readFileSync(r.file, 'utf8');
  if(isStub(r.file)) mapBad.push(`${u}: a stub that sends readers on, not a page`);
  if(/<meta[^>]+name=["']robots["'][^>]*noindex/i.test(html)) mapBad.push(`${u}: noindex`);
  const c = /<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i.exec(html) || /<link[^>]+href=["']([^"']+)["'][^>]*rel=["']canonical["']/i.exec(html);
  if(!c) mapBad.push(`${u}: no canonical`);
  else if(c[1] !== u) mapBad.push(`${u}: canonical is ${c[1]}`);
}
check(`K3 every sitemap URL is an indexable page, canonical to itself (${locs.length})`, !mapBad.length, list(mapBad));
const knownSet = new Set(known);
const fresh = locs.map(u => u.slice(SITE.length)).filter(p => !knownSet.has(p));
if(fresh.length && !CHECK){
  writeFileSync(join(ROOT, '_ref/known-urls.txt'), knownRaw.replace(/\n*$/, '\n') + fresh.join('\n') + '\n');
  console.log(`      known-urls.txt: ${fresh.length} new sitemap URL${fresh.length > 1 ? 's' : ''} added`);
}
check('K3 known-urls.txt lists every sitemap URL', !CHECK || !fresh.length,
  fresh.length ? list(fresh) + '\n(run node _ref/crawl-check.mjs without --check, and commit known-urls.txt)' : '');

/* ---- K4, K5, K6: links in what ships -------------------------------------------------------- */
const ATTR = /\b(href|src|action|poster|data-src)\s*=\s*(["'`])([^"'`<>\s]+)\2/gi;
const ABS = /https?:\/\/(?:www\.)?tool\.adjiebrotots\.com(\/[^\s"'<>)\]\\`,*]*)?/g;
const broken = [], redirects = [], queries = [], folders = [];
const seen = new Set();
function note(arr, s){ if(!seen.has(s)){ seen.add(s); arr.push(s); } }
function resolve(ref, base){
  if(/^(#|mailto:|tel:|javascript:|data:|blob:|about:)/i.test(ref)) return null;
  if(/^[a-z][a-z0-9+.-]*:/i.test(ref) && !/^https?:/i.test(ref)) return null;
  if(/^\/\//.test(ref)) ref = 'https:' + ref;
  let u;
  try { u = new URL(ref, SITE + base); } catch(e){ return null; }
  if(u.host !== HOST && u.host !== 'www.' + HOST) return null;
  return u;
}
function judge(u, where){
  const p = u.pathname.replace(/[.,;:]+$/, '');
  const r = serve(p);
  if(r.status === 404) note(broken, `${where}: ${p} is not there`);
  else if(r.status === 301) note(redirects, `${where}: ${p} redirects to ${r.to} (write the trailing slash)`);
  else {
    if(/\/index\.html$/.test(p)) note(redirects, `${where}: ${p} (link the folder, ${p.replace(/index\.html$/, '')})`);
    else if(/\.html$/.test(r.file) && isStub(r.file)) note(redirects, `${where}: ${p} is a stub that redirects (link where it sends)`);
  }
  if(u.search && /\.html$|\/$/.test(p) && !/^\?demo(&|$)/.test(u.search)) note(queries, `${where}: ${p}${u.search}`);
}
for(const file of shipped()){
  const text = readFileSync(file, 'utf8');
  const at = urlPath(file);
  const base = at.endsWith('/index.html') ? at.slice(0, -'index.html'.length) : at;
  const where = at.slice(1);
  if(/\.html$/.test(file) && isStub(file)) continue;
  if(/\.html$/.test(file)){
    for(const m of text.matchAll(ATTR)){
      let ref = m[3].replace(/&amp;/g, '&');
      if(ref.includes('${')){
        // A template: judge the fixed part, and a query written after the template's value.
        if(/\}\?[A-Za-z_][\w-]*=/.test(ref) && !/^https?:\/\/(?!(www\.)?tool\.adjiebrotots)/.test(ref)) note(queries, `${where}: ${ref}`);
        continue;
      }
      if(ref.includes('{{') || ref.includes("'+") || ref.includes('"+')) continue;
      const u = resolve(ref, base);
      if(u) judge(u, where);
    }
    // K6: path-like strings in inline scripts.
    for(const s of text.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)){
      for(const q of s[1].matchAll(/(["'])((?:\.\.\/)+|\.\/|\/)([\w-]+\/)+\1/g)){
        const lit = q[0].slice(1, -1);
        const u = resolve(lit, base);
        if(u && serve(u.pathname).status === 404 && !fwd.includes(u.pathname)) note(folders, `${where}: '${lit}' is ${u.pathname}, a folder with no page`);
      }
    }
  } else {
    // Scripts write links as templates: a query after a template's value in an href.
    if(/\.js$/.test(file)){
      for(const m of text.matchAll(/href=\\?["']\$\{[^}]+\}([^"'`\\]*)/g)){
        if(/^\?[A-Za-z_][\w-]*=/.test(m[1]) || /^[^?#]*\?[A-Za-z_][\w-]*=/.test(m[1])) note(queries, `${where}: href="\${...}${m[1]}"`);
      }
    }
  }
  for(const m of text.matchAll(ABS)){
    const u = resolve(m[0], base);
    if(u) judge(u, where);
  }
}
check('K4 every same-site link answers as written (no 404)', !broken.length, list(broken));
check('K4 no link goes through a redirect or a second address of a page', !redirects.length, list(redirects));
check('K5 no crawlable link puts a query on a page (use the hash: #qs=...)', !queries.length, list(queries));
check('K6 no inline script names a folder that has no page', !folders.length, list(folders));

console.log(`\ncrawl check: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
