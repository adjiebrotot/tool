#!/usr/bin/env node
// Old addresses that send a reader on: the "stubs" in _ref/moved-pages.json.
//
//   node _ref/moved-pages.mjs           write a stub page at every old address in the table
//   node _ref/moved-pages.mjs --check   write nothing; fail when a stub is missing or stale
//
// GitHub Pages cannot answer with a server redirect, and an address that 404s loses whatever a
// search engine and a reader's bookmark knew about it ("Not found (404)" in Search Console). So
// a page that moves leaves this behind: a tiny page, kept out of the index (noindex) and naming
// its new address as canonical, that replaces itself with the new address at once, query and
// hash kept, so old Share, AI and embed links still open. Search engines read it as a redirect.
//
// Moving or renaming a page: add "old address": "new address" to stubs (never edit or remove a
// line) and run this. An address under a folder that is gone entirely can instead be forwarded by
// 404.html's `moved` table, but that answers 404 first, so prefer a stub for any page that was in
// the sitemap. crawl-check.mjs fails while an address the sitemap ever listed answers nothing.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://tool.adjiebrotots.com';
const CHECK = process.argv.includes('--check');
const table = JSON.parse(readFileSync(join(ROOT, '_ref/moved-pages.json'), 'utf8'));

// Where an address is served from on GitHub Pages.
export function fileFor(path){
  return join(ROOT, path.endsWith('/') ? path + 'index.html' : path);
}

export function stubHtml(from, to){
  const id = /\/id\/([^/]*)$/.test(from) || /\/id\/$/.test(to);
  const t = id
    ? { lang: 'id', title: 'Halaman ini sudah pindah', body: 'Halaman ini sudah pindah ke' }
    : { lang: 'en', title: 'This page has moved', body: 'This page has moved to' };
  const shown = SITE.replace('https://', '') + to.replace(/\/$/, '');
  return `<!DOCTYPE html>
<html lang="${t.lang}">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>${t.title} | Adjie Brotools</title>
<meta name="robots" content="noindex, follow">
<link rel="canonical" href="${SITE}${to}">
<!-- Written by _ref/moved-pages.mjs from _ref/moved-pages.json: ${from} moved to ${to}.
     The query and the hash go along, so a link made here still opens. -->
<script>location.replace('${to}' + location.search + location.hash);</script>
<noscript><meta http-equiv="refresh" content="0; url=${to}"></noscript>
<link rel="icon" type="image/svg+xml" href="/logos/logo.svg">
</head>
<body>
<p>${t.body} <a href="${to}">${shown}</a>.</p>
</body>
</html>
`;
}

const bad = [];
let wrote = 0;
for(const [from, to] of Object.entries(table.stubs)){
  if(!existsSync(fileFor(to))) { bad.push(`${from}: its new address ${to} is not a page`); continue; }
  const file = fileFor(from), want = stubHtml(from, to);
  const have = existsSync(file) ? readFileSync(file, 'utf8') : null;
  if(have === want) continue;
  if(have !== null && !have.includes('Written by _ref/moved-pages.mjs')){
    bad.push(`${from}: a real page lives there; take the line out of stubs or move the page`);
    continue;
  }
  if(CHECK){ bad.push(`${from}: stub ${have === null ? 'missing' : 'stale'} (run node _ref/moved-pages.mjs)`); continue; }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, want);
  wrote++;
}
for(const p of Object.keys(table.gone)){
  if(existsSync(fileFor(p))) bad.push(`${p}: listed as gone but a page is there; take it out of gone`);
}
if(bad.length){ console.error('moved-pages:\n  ' + bad.join('\n  ')); process.exit(1); }
console.log(`moved-pages: ${Object.keys(table.stubs).length} stubs ok${wrote ? `, ${wrote} written` : ''}, ${Object.keys(table.gone).length} gone on purpose`);
