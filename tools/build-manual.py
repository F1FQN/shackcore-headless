#!/usr/bin/env python3
"""Construit le manuel HTML puis le PDF A4 avec Chrome/Chromium (FR/EN/ES/IT/PT).

Dépendances Python : markdown et PyMuPDF (voir tools/requirements-manual.txt).
"""
import pathlib
import subprocess
import sys
import json

ROOT = pathlib.Path(__file__).resolve().parent.parent
MANUAL = ROOT / "docs" / "manual"
VERSION = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
args = sys.argv[1:]
if "--es" in args or "--lang=es" in args:
    LANG = "es"
elif "--it" in args or "--lang=it" in args:
    LANG = "it"
elif "--en" in args or "--lang=en" in args:
    LANG = "en"
elif "--pt" in args or "--lang=pt" in args:
    LANG = "pt"
else:
    LANG = "fr"
L = {
    "fr": dict(file="manual.md", out=f"ShackCore_Headless_Manuel_{VERSION}_FR.pdf", html="manual.html",
        title=f"ShackCore — Manuel d’utilisation {VERSION}", footer=f"ShackCore {VERSION} — PC Linux / Raspberry Pi — Manuel d’utilisation",
        model="HAMLIB · CAT / AUDIO / MODES NUMÉRIQUES", kicker="Manuel d’utilisation",
        h1="Piloter la station<br>avec ShackCore",
        lead="Installation, configuration terminale, liaison CAT/USB, HTTPS et audio sécurisé, interface navigateur, CW, RTTY, SSTV, JS8, Mercury, FreeDV RADE V1/V2, FreeDV Reporter, fréquences d’appel et dépannage.",
        warn="<b>Émission réelle.</b> ShackCore commande un émetteur. Vérifiez l’antenne, la fréquence, la puissance et la présence d’un opérateur avant toute émission.",
        edition="Édition <b>décembre 2026</b>", version="Version"),
    "en": dict(file="manual.en.md", out=f"ShackCore_Headless_Manual_{VERSION}_EN.pdf", html="manual.en.html",
        title=f"ShackCore — User Manual {VERSION}", footer=f"ShackCore {VERSION} — PC Linux / Raspberry Pi — User Manual",
        model="HAMLIB · CAT / AUDIO / DIGITAL MODES", kicker="User manual",
        h1="Operating the station<br>with ShackCore",
        lead="Installation, terminal setup, CAT/USB link, HTTPS and secure audio, browser interface, CW, RTTY, SSTV, JS8, Mercury, FreeDV RADE V1/V2, FreeDV Reporter, calling frequencies and troubleshooting.",
        warn="<b>Real transmission.</b> ShackCore controls a transmitter. Check the antenna, frequency, power and the presence of an operator before transmitting.",
        edition="Edition <b>December 2026</b>", version="Version"),
    "es": dict(file="manual.es.md", out=f"ShackCore_Headless_Manual_{VERSION}_ES.pdf", html="manual.es.html",
        title=f"ShackCore — Manual de usuario {VERSION}", footer=f"ShackCore {VERSION} — PC Linux / Raspberry Pi — Manual de usuario",
        model="HAMLIB · CAT / AUDIO / MODOS DIGITALES", kicker="Manual de usuario",
        h1="Pilotar la estación<br>con ShackCore",
        lead="Instalación, configuración por terminal, enlace CAT/USB, HTTPS y audio seguro, interfaz web, CW, RTTY, SSTV, JS8, Mercury, FreeDV RADE V1/V2, FreeDV Reporter, frecuencias de llamada y resolución de problemas.",
        warn="<b>Transmisión real.</b> ShackCore controla un transmisor. Verifique la antena, la frecuencia, la potencia y la presencia de un operador antes de transmitir.",
        edition="Edición <b>diciembre de 2026</b>", version="Versión"),
    "it": dict(file="manual.it.md", out=f"ShackCore_Headless_Manual_{VERSION}_IT.pdf", html="manual.it.html",
        title=f"ShackCore — Manuale d’uso {VERSION}", footer=f"ShackCore {VERSION} — PC Linux / Raspberry Pi — Manuale d’uso",
        model="HAMLIB · CAT / AUDIO / MODALITÀ DIGITALI", kicker="Manuale d’uso",
        h1="Pilotare la stazione<br>con ShackCore",
        lead="Installazione, configurazione da terminale, collegamento CAT/USB, HTTPS e audio sicuro, interfaccia browser, CW, RTTY, SSTV, JS8, Mercury, FreeDV RADE V1/V2, FreeDV Reporter, frequenze di chiamata e risoluzione dei problemi.",
        warn="<b>Trasmissione reale.</b> ShackCore controlla un trasmettitore. Verificare antenna, frequenza, potenza e presenza di un operatore prima di trasmettere.",
        edition="Edizione <b>dicembre 2026</b>", version="Versione"),
    "pt": dict(file="manual.pt.md", out=f"ShackCore_Headless_Manual_{VERSION}_PT.pdf", html="manual.pt.html",
        title=f"ShackCore — Manual do utilizador {VERSION}", footer=f"ShackCore {VERSION} — PC Linux / Raspberry Pi — Manual do utilizador",
        model="HAMLIB · CAT / ÁUDIO / MODOS DIGITAIS", kicker="Manual do utilizador",
        h1="Pilotar a estação<br>com ShackCore",
        lead="Instalação, configuração no terminal, ligação CAT/USB, HTTPS e áudio seguro, interface web, CW, RTTY, SSTV, JS8, Mercury, FreeDV RADE V1/V2, FreeDV Reporter, frequências de chamada e resolução de problemas.",
        warn="<b>Transmissão real.</b> ShackCore controla um transmissor. Verifique a antena, a frequência, a potência e a presença de um operador antes de transmitir.",
        edition="Edição <b>dezembro de 2026</b>", version="Versão"),
}[LANG]
SOURCE = MANUAL / L["file"]
OUT = ROOT / "dist" / L["out"]
HTML = MANUAL / L["html"]
COVER = f'''<div class="cover">
  <div class="brand">
    <img src="img/icon.png" alt="ShackCore">
    <div><div class="word">ShackCore</div><div class="model">{L["model"]}</div></div>
  </div>
  <div class="kicker">{L["kicker"]}</div>
  <h1>{L["h1"]}</h1>
  <p class="lead">{L["lead"]}</p>
  <div class="warning">{L["warn"]}</div>
  <div class="edition"><span><b>PC Linux · Raspberry Pi</b></span><span>{L["version"]} <b>{VERSION}</b></span><span>{L["edition"]}</span><span><b>F1FQN</b></span></div>
</div>'''
try:
    import markdown
except ImportError:
    sys.exit("Le module Python 'markdown' est requis.")
body = markdown.markdown(
    SOURCE.read_text(encoding="utf-8"),
    extensions=["tables", "fenced_code", "attr_list", "toc", "sane_lists"],
)
EXTRA_STYLE = f'''<style>@page {{ @bottom-left {{ content: "{L["footer"]}"; }} }}</style>'''
html = f'''<!DOCTYPE html>
<html lang="{LANG}">
<head>
<meta charset="utf-8">
<title>{L["title"]}</title>
<meta name="author" content="F1FQN">
<meta name="description" content="ShackCore {VERSION} complete manual">
<link rel="stylesheet" href="manual.css">
{EXTRA_STYLE}
</head>
<body>
{COVER}
<main class="manual">
{body}
</main>
</body>
</html>'''
HTML.write_text(html, encoding="utf-8")
chrome = "google-chrome"
cmd = [
    chrome, "--headless=new", "--no-sandbox", "--disable-gpu",
    "--allow-file-access-from-files",
    f"--user-data-dir={ROOT / ('.chrome-manual-' + LANG)}",
    "--no-pdf-header-footer",
    f"--print-to-pdf={OUT}",
    HTML.as_uri(),
]
subprocess.run(cmd, check=True)
# Joindre la fiche de fonctionnement correspondant à la langue et à la version.
SHEET = ROOT / "docs" / "schemas" / f"ShackCore_Headless_Schema_Fonctionnement_{VERSION}_{LANG.upper()}.pdf"
if SHEET.exists():
    merged = OUT.with_name(OUT.name + ".with-sheet.pdf")
    subprocess.run(["pdfunite", str(OUT), str(SHEET), str(merged)], check=True)
    merged.replace(OUT)
else:
    print(f"Attention : fiche absente : {SHEET}", file=sys.stderr)
# Ajoute les liens internes cliquables du sommaire et les signets PDF.
post = ROOT / "tools" / "add-pdf-links.py"
subprocess.run([sys.executable, str(post), str(OUT), LANG, str(SOURCE)], check=True)
print(OUT)
