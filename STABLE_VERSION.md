# Version de référence

## Version stable actuelle : 1.0.37 — 2026-12-23

La version **1.0.37** est la version stable actuelle de **ShackCore**.

- branche : `main`
- tag : `v1.0.37`
- paquet PC : `dist/ShackCore_Headless_1.0.37.AppImage`
- paquet complet : `dist/ShackCore_Headless_1.0.37.zip`
- AppImages Raspberry Pi :
  - `dist/ShackCore_Headless_1.0.37_arm64.AppImage`
  - `dist/ShackCore_Headless_1.0.37_arm64-pi5.AppImage`
- images SD BASE : révisées le 23/12/2026, base 1.0.36, mises à jour automatiquement vers 1.0.37 au démarrage :
  - `dist/ShackCore_RPi234_ARMv8_BASE.img.xz`
  - `dist/ShackCore_RPi5_ARMv8_BASE.img.xz`
- documentation : cinq manuels PDF (FR, EN, ES, IT, PT) et cinq fiches de
  fonctionnement.

Cette version ajoute notamment :

- le journal QSO local, l’export/import ADIF et les macros par mode ;
- la réception JS8 serveur simultanée des cinq sous-modes ;
- l’auto-sauvegarde SSTV côté serveur, la correction automatique du slant et
  la persistance du réglage ;
- les profils RTTY, le second décodeur, l’AFC continu et l’alerte d’indicatif ;
- RADE V2 en USB sur toutes les bandes et le bouton LOG du FreeDV Reporter ;
- le pilotage direct par CI-V des filtres, du préampli et de l’atténuateur ;
- le PTT fixé en bas de l’écran en portrait mobile.

Les images SD BASE restent des images de base sans numéro de version : elles
installent automatiquement l’AppImage ARM64 1.0.37 au démarrage. Elles ont été
révisées le 23 décembre 2026 pour corriger le redémarrage du service après la
mise à jour automatique.

## Version stable précédente : 1.0.36 — 2026-12-20

La version **1.0.36** reste la version stable de repli. Son AppImage, son paquet
complet, ses images SD et son archive de sources sont conservés localement dans
`dist/` et dans la release GitHub `v1.0.36`. Elle peut être réinstallée si un
retour arrière est nécessaire.

Les archives historiques antérieures à 1.0.36 ne sont plus publiées dans ce
dépôt.
