#!/usr/bin/env python3
"""Check the words on a tool page against adjie-writing-style (tool site).

  check-copy.py <file.html> [...]      a page (guide, learning page, AI page, tool page)
  check-copy.py --js <file.js> [...]   strings in a script (an assumptions renderer, a tour)
  check-copy.py --summary <files>      one line per file: errors, reviews, bold and italic counts

ERROR: breaks a rule in SKILL.md. REVIEW: read it and decide.
"""
import re
import sys
from html.parser import HTMLParser

BLOCKS = {'p', 'li', 'td', 'th', 'figcaption', 'dd', 'dt', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'summary', 'caption'}
SKIP = {'footer', 'script', 'style', 'svg', 'code', 'pre', 'kbd', 'template', 'textarea', 'noscript'}
VOID = {'br', 'img', 'input', 'meta', 'link', 'hr', 'source', 'wbr', 'col', 'area', 'base', 'embed', 'param', 'track'}

# Always cut.
# Privacy and not-advice lines: allowed once a page where they are the point (a privacy
# question, a data-source note, the privacy and disclaimer pages), so each is a REVIEW and a
# second visible one on the same page is an ERROR. JSON-LD repeats the page, so it never counts.
BOILER = [
    r'nothing (is uploaded|leaves your (browser|device|computer))', r'never leaves? your (browser|device)',
    r'everything (runs|stays) (locally|in your browser)', r'your data stays (private|on your)',
    r'not (financial|tax|legal|investment) advice',
]
SLOP_ERR = [
    r'\bseamless(ly)?\b', r'\beffortless(ly)?\b', r'\bpowerful\b', r'\brobust\b', r'\bintuitive\b',
    r'\bcutting-edge\b', r'\bunlock(s|ing)?\b', r'\bleverag(e|es|ing) (the|your|our|this|these|its|it)\b', r'\bgame[- ]changer\b',
    r'at your fingertips', r'\bdive (in|into)\b', r"\blet'?s dive\b", r"\bit'?s worth noting\b",
    r'\bimportantly,', r"\bhere'?s the thing\b", r"\bthat'?s it!", r'\bin today\'?s (world|fast|digital|age|market|landscape|economy)\b',
]
# Read and decide.
SLOP_REV = [
    r'\bsimply\b', r'\bjust\b', r'\bat a glance\b', r'\bone click\b', r'\bin one click\b', r'\bin seconds\b',
    r'\bwhether you\b', r'\bnote that\b', r'\bno more\b', r'\bcomprehensive\b', r'\bhandy\b',
    r'\bin your browser\b', r'\bon your (device|computer)\b', r'\bnot a (pre-approval|substitute)\b',
]
# Controls nobody misses: never bold.
OBVIOUS = re.compile(r'^\s*(▶\s*)?(run( dispatch| load flow)?|simulate|calculate|solve|compute|go|inputs?|full ?screen|tour|guide|share|reset|save|open|download|upload|next|back|done|ok|close|copy|clear( all)?|refresh|add|remove|delete|play|pause|stop|start)\s*\.?$', re.I)
EMDASH = '—'


class Page(HTMLParser):
    def __init__(self, lang):
        super().__init__(convert_charrefs=True)
        self.lang = lang
        self.stack = []          # (tag, classes)
        self.skip = 0
        self.ld = False
        self.block = None        # dict for the open block
        self.blocks = []
        self.inline = []         # open strong/em
        self.found = []          # (kind, line, msg)
        self.strong_total = 0
        self.em_total = 0

    def classes(self):
        return ' '.join(c for _, c in self.stack)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in SKIP:
            if tag == 'script' and a.get('type') == 'application/ld+json':
                self.ld = True
            if tag not in VOID:
                self.skip += 1
            return
        if self.skip:
            return
        if tag == 'u' or (tag == 'ins' and 'data-ad-slot' not in a and 'adsbygoogle' not in (a.get('class') or '')):
            self.found.append(('ERROR', self.getpos()[0], '<%s>: underline is never used' % tag))
        if tag not in VOID:
            self.stack.append((tag, a.get('class', '') or ''))
        if tag in BLOCKS and self.block is None:
            self.block = {'tag': tag, 'line': self.getpos()[0], 'text': '', 'strong': [], 'em': [],
                          'cls': self.classes(), 'first': None, 'depth': len(self.stack)}
        if tag in ('strong', 'b', 'em', 'i'):
            self.inline.append([tag, '', self.getpos()[0], self.block['text'] if self.block else None])
        if self.block is not None and self.block['first'] is None and tag not in ('a', 'span', 'abbr', 'var', 'sub', 'sup'):
            self.block['first'] = tag

    def handle_endtag(self, tag):
        if tag in SKIP:
            if self.skip:
                self.skip -= 1
            self.ld = False
            return
        if self.skip or tag in VOID:
            return
        if tag in ('strong', 'b', 'em', 'i') and self.inline:
            t, txt, line, before = self.inline.pop()
            txt = txt.strip()
            if self.block is not None and txt:
                (self.block['strong'] if t in ('strong', 'b') else self.block['em']).append((t, txt, line, (before or '').strip() == ''))
            if t == 'strong':
                self.strong_total += 1
            if t == 'em':
                self.em_total += 1
        # pop to the matching tag
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break
        if self.block is not None and len(self.stack) < self.block['depth']:
            self.blocks.append(self.block)
            self.block = None

    def handle_data(self, data):
        if self.ld:
            self.blocks.append({'tag': 'ld', 'line': self.getpos()[0], 'text': data, 'strong': [], 'em': [], 'cls': 'jsonld', 'first': None})
            return
        if self.skip:
            return
        if self.block is not None:
            self.block['text'] += data
        for il in self.inline:
            il[1] += data


def scan_text(text, line, out, where=''):
    low = text.lower()
    for pat in BOILER:
        m = re.search(pat, low)
        if m:
            seen = where == '' and any(o[2].startswith('boilerplate') and '(JSON-LD)' not in o[2] for o in out)
            out.append(('ERROR' if seen else 'REVIEW', line, 'boilerplate "%s"%s%s: %s' % (
                m.group(0), where, ', second on the page' if seen else ', once and only where it is the point', short(text))))
            break
    for pat in SLOP_ERR:
        m = re.search(pat, low)
        if m:
            out.append(('ERROR', line, 'slop "%s"%s: %s' % (m.group(0), where, short(text))))
    for pat in SLOP_REV:
        m = re.search(pat, low)
        if m:
            out.append(('REVIEW', line, 'word "%s"%s: %s' % (m.group(0), where, short(text))))
    if EMDASH in text:
        out.append(('ERROR', line, 'em-dash%s: %s' % (where, short(text))))


def short(s, n=110):
    s = re.sub(r'\s+', ' ', s).strip()
    return s if len(s) <= n else s[:n - 1] + '…'


def check_html(path):
    src = open(path, encoding='utf-8').read()
    m = re.search(r'<html[^>]*\blang="([a-z]+)', src)
    lang = m.group(1) if m else 'en'
    p = Page(lang)
    p.feed(src)
    out = p.found
    for b in p.blocks:
        text, line, cls = b['text'], b['line'], b['cls']
        if b['tag'] == 'ld':
            scan_text(text, line, out, ' (JSON-LD)')
            continue
        scan_text(text, line, out)
        strongs = [s for s in b['strong'] if s[0] == 'strong']
        bs = [s for s in b['strong'] if s[0] == 'b']
        structural = b['tag'].startswith('h') or b['tag'] in ('th', 'dt', 'summary', 'caption')
        if structural and strongs:
            out.append(('ERROR', line, 'bold inside a heading or header cell: %s' % short(text)))
            continue
        if len(strongs) > 1:
            out.append(('ERROR', line, '%d bold in one %s (at most one): %s' % (len(strongs), b['tag'], ', '.join(s[1] for s in strongs))))
        for t, txt, l, lead in strongs:
            if b['tag'] in ('td', 'figcaption'):
                out.append(('ERROR', l, 'bold in a %s: "%s"' % (b['tag'], short(txt, 60))))
            elif 'gd-note' in cls or 'note' in cls.split():
                out.append(('REVIEW', l, 'bold in a note box: only a term defined right here: "%s"' % short(txt, 60)))
            elif lead and b['tag'] == 'li' and len(txt.split()) > 1 and 'assum' not in cls:
                out.append(('ERROR', l, 'bold-lead bullet: "%s"' % short(txt, 60)))
            elif OBVIOUS.match(txt):
                out.append(('ERROR', l, 'bold on a control nobody misses: "%s"' % txt))
            elif len(txt.split()) > 5:
                out.append(('ERROR', l, 'bold clause (bold a term, if anything): "%s"' % short(txt, 70)))
            elif re.fullmatch(r'[\d.,%$€£¥\s+−-]+', txt):
                out.append(('ERROR', l, 'bold number in prose: "%s"' % txt))
            else:
                out.append(('REVIEW', l, 'bold "%s": a focus object (non-obvious control, defined term)?' % short(txt, 60)))
        for t, txt, l, lead in bs:
            if lead and len(b['text'].strip()) > len(txt) + 40 and b['tag'] in ('p', 'li'):
                out.append(('REVIEW', l, '<b> lead in prose "%s": a component title, or a bold-lead bullet?' % short(txt, 50)))
        if lang == 'en':
            for t, txt, l, lead in b['em']:
                if t == 'em':
                    out.append(('REVIEW', l, 'italic "%s": a title, or a stress that changes the meaning?' % short(txt, 50)))
    if lang == 'en' and p.em_total > 3:
        out.append(('REVIEW', 0, '%d italics on an English page' % p.em_total))
    return out, p.strong_total, p.em_total


STR = re.compile(r"'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"|`((?:[^`\\]|\\.)*)`")


def check_js(path):
    out, strong = [], 0
    for n, line in enumerate(open(encoding='utf-8', file=path), 1):
        if line.strip().startswith('//') or line.strip().startswith('*'):
            continue
        lits = [next(g for g in m.groups() if g is not None) for m in STR.finditer(line)]
        text = ' '.join(lits)
        if not re.search(r'[A-Za-z]{3,} [A-Za-z]{2,}', text):
            continue
        prose = ' '.join(l for l in lits if l.strip() not in (EMDASH, '–'))  # a lone dash marks an empty cell
        scan_text(re.sub(r'<[^>]+>', '', prose), n, out)
        c = line.count('<strong>')
        strong += c
        if '<u>' in line or '<ins>' in line:
            out.append(('ERROR', n, 'underline is never used'))
        if c > 1 and 'items.push' not in line and 'L.push' not in line:
            out.append(('REVIEW', n, '%d bold in one line: %s' % (c, short(re.sub(r'<[^>]+>', '', text)))))
    return out, strong, 0


def main(argv):
    js = '--js' in argv
    summary = '--summary' in argv
    files = [a for a in argv if not a.startswith('--')]
    if not files:
        print(__doc__)
        return 2
    errors = 0
    for f in files:
        out, s, e = (check_js if js or f.endswith('.js') else check_html)(f)
        ne = sum(1 for k in out if k[0] == 'ERROR')
        nr = sum(1 for k in out if k[0] == 'REVIEW')
        errors += ne
        if summary:
            print('%4d ERROR %4d REVIEW %4d bold %3d italic  %s' % (ne, nr, s, e, f))
            continue
        for kind, line, msg in sorted(out, key=lambda k: (k[1], k[0])):
            print('%s:%d: %s: %s' % (f, line, kind, msg))
        print('%s: %d ERROR, %d REVIEW, %d bold, %d italic' % (f, ne, nr, s, e))
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
