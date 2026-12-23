#!/usr/bin/env python3
"""Ajoute des liens internes cliquables et des signets au sommaire d'un manuel PDF.

Utilisation : python3 tools/add-pdf-links.py <fichier.pdf> <fr|en|es|it|pt> <source.md>
Le script repère les entrées du sommaire dans le PDF, relie chaque entrée à la page
de la rubrique correspondante et ajoute un plan PDF (signets).
"""
import html
import re
import sys
from pathlib import Path

try:
    import pymupdf as fitz
except ImportError as exc:  # pragma: no cover - dépendance de build
    raise SystemExit("PyMuPDF est requis : pip install PyMuPDF") from exc

PDF, LANG, SOURCE = sys.argv[1], sys.argv[2], sys.argv[3]
md = Path(SOURCE).read_text(encoding='utf-8')
entries = []
headings = {}
for m in re.finditer(r'^(\d+)\. \[(.+?)\]\(#([^)]+)\) <span class="toc-page">(\d+)</span>\s*$', md, re.M):
    entries.append({
        'number': int(m.group(1)),
        'title': html.unescape(m.group(2)),
        'anchor': m.group(3),
        'page': int(m.group(4)),
    })
for m in re.finditer(r'^# (\d+)\. (.+?) \{#([^}]+)\}', md, re.M):
    headings[int(m.group(1))] = {'title': m.group(2), 'anchor': m.group(3)}
if not entries:
    raise SystemExit(f"Aucune entrée de sommaire trouvée dans {SOURCE}")

doc = fitz.open(PDF)
# Repère la page du sommaire : c'est celle qui contient le plus de titres d'entrées.
best = (0, None)
for page_index in range(min(6, doc.page_count)):
    page = doc[page_index]
    score = sum(1 for e in entries if page.search_for(e['title']))
    if score > best[0]:
        best = (score, page_index)
if best[1] is None or best[0] < 3:
    raise SystemExit("Page du sommaire introuvable")
toc_page = doc[best[1]]
outline = []
# Chrome produit des liens de sommaire de type « destination nommée » sans
# destinations correspondantes dans le PDF : ils ne sautent pas dans les
# visionneuses. On les remplace par des liens GoTo directs.
for link in list(toc_page.get_links()):
    if link.get('kind') in (fitz.LINK_NAMED, fitz.LINK_GOTO, fitz.LINK_GOTOR):
        try:
            toc_page.delete_link(link)
        except Exception:
            pass

for entry in entries:
    title = entry['title']
    rects = toc_page.search_for(title)
    if not rects:
        # Titre sur plusieurs lignes ou apostrophe différente : recherche par début.
        prefix = re.split(r'[;:]', title, maxsplit=1)[0][:30].strip()
        rects = toc_page.search_for(prefix) if prefix else []
    if not rects:
        print(f"[toc] entrée non localisée dans le sommaire : {title}", file=sys.stderr)
        continue
    target_index = entry['page'] - 1
    if target_index < 0 or target_index >= doc.page_count:
        print(f"[toc] page cible invalide pour {title}: {entry['page']}", file=sys.stderr)
        continue
    target_page = doc[target_index]
    target_title = headings.get(entry['number'], {}).get('title', title)
    heading_rects = target_page.search_for(f"{entry['number']}. {target_title}")
    if not heading_rects:
        heading_rects = target_page.search_for(target_title)
    target_y = heading_rects[0].y0 - 4 if heading_rects else 0
    target_y = max(0, min(target_y, target_page.rect.height - 1))
    toc_page.insert_link({
        'kind': fitz.LINK_GOTO,
        'from': rects[0],
        'page': target_index,
        'to': fitz.Point(0, target_y),
        'zoom': 0,
    })
    outline.append([1, title, target_index + 1])

# Plan PDF (signets) pour la navigation dans les visionneuses.
if outline:
    doc.set_toc(outline)
tmp = Path(PDF + '.links.tmp')
doc.save(tmp, garbage=3, deflate=True)
doc.close()
tmp.replace(PDF)
print(f"[toc] {len(outline)} liens internes et signets ajoutés à {PDF}")
