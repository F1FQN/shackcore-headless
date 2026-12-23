#!/usr/bin/env python3
"""Synchronise les ancres et numéros de page du sommaire d'un manuel avec le PDF.

Utilisation : python3 tools/update-manual-toc.py <source.md> <fichier.pdf>
Les titres du sommaire sont conservés ; seuls les ancres et les numéros de page
sont alignés sur les titres de chapitre réellement présents dans le PDF.
"""
import re
import sys
from pathlib import Path
try:
    import pymupdf as fitz
except ImportError as exc:
    raise SystemExit("PyMuPDF est requis : pip install PyMuPDF") from exc
md_path, pdf_path = Path(sys.argv[1]), Path(sys.argv[2])
md = md_path.read_text(encoding='utf-8')
entries = list(re.finditer(r'^(\d+)\. \[(.+?)\]\(#([^)]+)\) <span class="toc-page">(\d+)</span>\s*$', md, re.M))
if not entries:
    raise SystemExit('Aucune entrée de sommaire trouvée')
heads = {int(m.group(1)): (m.group(2), m.group(3)) for m in re.finditer(r'^# (\d+)\. (.+?) \{#([^}]+)\}', md, re.M)}
doc = fitz.open(pdf_path)
best = (0, None)
for pi in range(min(6, doc.page_count)):
    page = doc[pi]
    score = sum(1 for m in entries if page.search_for(m.group(2)))
    if score > best[0]:
        best = (score, pi)
if best[1] is None:
    raise SystemExit('Page du sommaire introuvable')
toc_index = best[1]
actual = {}
for num, (title, anchor) in heads.items():
    found = None
    needle = f'{num}. {title}'
    for pi in range(toc_index + 1, doc.page_count):
        if doc[pi].search_for(needle):
            found = pi + 1
            break
    if found is None:
        for pi in range(toc_index + 1, doc.page_count):
            if doc[pi].search_for(f'{num}. {title[:35]}'):
                found = pi + 1
                break
    actual[num] = found
changed = 0
new = md
for m in entries:
    num = int(m.group(1))
    title, anchor, old_page = m.group(2), m.group(3), int(m.group(4))
    if num not in heads or actual.get(num) is None:
        print(f'[toc] rubrique {num} introuvable', file=sys.stderr)
        continue
    head_title, head_anchor = heads[num]
    page = actual[num]
    line_new = f'{num}. [{title}](#{head_anchor}) <span class="toc-page">{page}</span>'
    line_old = m.group(0)
    if line_new != line_old:
        new = new.replace(line_old, line_new, 1)
        changed += 1
        print(f'{num}: ancre {anchor} -> {head_anchor}, page {old_page} -> {page}')
md_path.write_text(new, encoding='utf-8')
print(f'{changed} entrée(s) du sommaire mise(s) à jour.')
