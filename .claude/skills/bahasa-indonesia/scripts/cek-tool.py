#!/usr/bin/env python3
"""cek.py for the tool site: Indonesian in HTML pages, scripts and loose strings.

    python3 .claude/skills/bahasa-indonesia/scripts/cek-tool.py id/index.html [...]
    python3 .claude/skills/bahasa-indonesia/scripts/cek-tool.py --text "Teks satu." "Teks dua."

cek.py reads Markdown posts. A tool page is HTML, and its Indonesian also sits in string
literals (`_ref/bake-home-id.mjs`, `guide-id.js`, a tool's own `id` strings). This turns
each into plain paragraphs (an `<em>` becomes *italics*, every block element, attribute
text such as alt, title, aria-label and placeholder, and every string literal of three
or more words its own paragraph), then runs cek.py's own checks on them. Findings name
the source file; the text itself is printed, so search for it there.

Scripts and loose strings carry English too. Only a string that looks Indonesian (it has
one of the common Indonesian function words) is checked. Exit code 1 if any ERROR.
"""
import html
import importlib.util
import os
import re
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("cek", os.path.join(HERE, "cek.py"))
cek = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cek)

ID_WORDS = re.compile(
    r"\b(yang|dan|untuk|dengan|dari|kamu|saya|tidak|di|ke|ini|itu|atau|setiap|apa|"
    r"bisa|sudah|akan|per|tahun|kapan|sampai)\b", re.I)
BLOCK = r"(?:p|li|h[1-6]|td|th|dt|dd|button|label|option|figcaption|summary|caption|div|section|article|header|footer|nav|br|tr|ul|ol|blockquote)"


def looks_indonesian(s):
    return len(ID_WORDS.findall(s)) >= 2


def html_paragraphs(src):
    src = re.sub(r"<!--.*?-->", " ", src, flags=re.S)
    src = re.sub(r"<(script|style|svg|template)\b.*?</\1>", " ", src, flags=re.S | re.I)
    out = []
    for attr in re.findall(r'\b(?:alt|title|aria-label|placeholder|content)="([^"]{12,})"', src):
        out.append(html.unescape(attr))
    body = re.sub(r"<(em|i)\b[^>]*>(.*?)</\1>", r"*\2*", src, flags=re.S | re.I)
    body = re.sub(rf"</?{BLOCK}\b[^>]*>", "\n\n", body, flags=re.I)
    body = re.sub(r"<[^>]+>", " ", body)
    for para in re.split(r"\n\s*\n", html.unescape(body)):
        para = " ".join(para.split())
        if para:
            out.append(para)
    return out


def string_paragraphs(src):
    out = []
    for m in re.finditer(r"'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"|`((?:[^`\\]|\\.)*)`", src):
        s = next(g for g in m.groups() if g is not None)
        if len(s.split()) >= 3 and not re.search(r"[{};=]\s*$", s):
            out.extend(html_paragraphs(s) if "<" in s else [" ".join(s.split())])
    return out


def run(label, paragraphs):
    paras = [p for p in paragraphs if looks_indonesian(p)]
    if not paras:
        return
    with tempfile.NamedTemporaryFile("w", suffix=".md", delete=False, encoding="utf-8") as f:
        f.write("\n\n".join(p.replace("\n", " ") for p in paras) + "\n")
        tmp = f.name
    before = len(cek.findings)
    try:
        cek.check(tmp)
    finally:
        os.unlink(tmp)
    for i in range(before, len(cek.findings)):
        level, _, _, cat, text, hint = cek.findings[i]
        cek.findings[i] = (level, label, 0, cat, text, hint)


def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        return 2
    if args[0] == "--text":
        run("--text", args[1:])
    else:
        for path in args:
            src = open(path, encoding="utf-8").read()
            if path.endswith((".html", ".htm")):
                run(path, html_paragraphs(src))
            else:
                run(path, string_paragraphs(src))
    order = {"ERROR": 0, "REVIEW": 1, "INFO": 2}
    for level, path, _, cat, text, hint in sorted(cek.findings, key=lambda f: (f[1], order[f[0]])):
        if level == "INFO":
            continue
        print(f"{level:6} {path}  [{cat}] {text[:160]}")
        if hint:
            print(f"       -> {hint}")
    errors = sum(1 for f in cek.findings if f[0] == "ERROR")
    reviews = sum(1 for f in cek.findings if f[0] == "REVIEW")
    print(f"\n{errors} error(s), {reviews} to review.")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
