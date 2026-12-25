# Version de référence

## Version stable actuelle : 1.0.38 — 2026-12-25

La version **1.0.38** est la version stable actuelle de **ShackCore**.

- branche : `main`
- tag : `v1.0.38`
- paquet PC : `dist/ShackCore_Headless_1.0.38.AppImage`
- paquet complet : `dist/ShackCore_Headless_1.0.38.zip`
- AppImages Raspberry Pi :
  - `dist/ShackCore_Headless_1.0.38_arm64.AppImage`
  - `dist/ShackCore_Headless_1.0.38_arm64-pi5.AppImage`
- images SD BASE : inchangées pour cette version, base 1.0.36, mises à jour
  automatiquement vers 1.0.38 au démarrage :
  - `dist/ShackCore_RPi234_ARMv8_BASE.img.xz`
  - `dist/ShackCore_RPi5_ARMv8_BASE.img.xz`
- documentation : cinq manuels PDF (FR, EN, ES, IT, PT) et cinq fiches de
  fonctionnement.

Cette version ajoute notamment :

- les fenêtres CW, RTTY, SSTV, JS8, Mercury et RADE intégrées à l’écran du
  transceiver ;
- les outils LOG, MACROS et AIDE flottants et déplaçables ;
- la grille VFO 100 Hz par défaut, le pas fin 10 Hz avec RIT/XIT ou après
  auto-calage, et les voyants AGC F/M/S ;
- l’AIDE des modes complète, y compris la documentation des boutons, dans les
  cinq langues ;
- la reprise automatique de la liaison CAT après reconnexion de `rigctld` ;
- la session SWL partagée entre les onglets et les filtres SWL débloqués ;
- la correction de l’ordonnancement du redémarrage du service de mise à jour
  Raspberry Pi ;
- les guides de mode et les manuels des cinq langues enrichis, avec des
  captures actualisées.

Les images SD BASE restent basées sur l’application 1.0.36 et installent
automatiquement l’AppImage ARM64 1.0.38 au démarrage. Elles n’ont pas été
reconstruites pour cette version.

## Version stable précédente : 1.0.37 — 2026-12-23

La version **1.0.37** reste la version stable de repli. Son AppImage, son paquet
complet, ses images SD et son archive de sources sont conservés localement dans
`dist/` et dans la release GitHub `v1.0.37`. Elle peut être réinstallée si un
retour arrière est nécessaire.

Les archives historiques antérieures à 1.0.36 ne sont plus publiées dans ce
dépôt.
