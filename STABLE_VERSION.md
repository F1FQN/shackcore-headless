# Version de référence

## Version stable actuelle : 1.0.40 — 2026-12-26

La version **1.0.40** est la version stable actuelle de **ShackCore**.

- branche : `main`
- tag : `v1.0.40`
- paquet PC : `dist/ShackCore_Headless_1.0.40.AppImage`
- paquet complet : `dist/ShackCore_Headless_1.0.40.zip`
- AppImages Raspberry Pi :
  - `dist/ShackCore_Headless_1.0.40_arm64.AppImage`
  - `dist/ShackCore_Headless_1.0.40_arm64-pi5.AppImage`
- images SD BASE : inchangées pour cette version, base 1.0.36, mises à jour
  automatiquement vers 1.0.40 au démarrage :
  - `dist/ShackCore_RPi234_ARMv8_BASE.img.xz`
  - `dist/ShackCore_RPi5_ARMv8_BASE.img.xz`
- documentation : cinq manuels PDF (FR, EN, ES, IT, PT) et cinq fiches de
  fonctionnement, avec les captures 1.0.40.

Cette version ajoute notamment :

- deux VU-mètres analogiques S/PC en réception et PO/ROS ou ALC/COMP en
  émission, avec commutation automatique et bouton METER ;
- les touches écran SCOPE, AUDIO, MÉMOIRES, AUTO TUNE, SPAN, HOLD et METER ;
- le cycle SPAN et les paliers de scope 20 kHz et 200 kHz ;
- les modes de décodage plein écran en portrait avec en-tête collant ;
- l’effacement complet des données reçues CW, RTTY et Mercury ;
- les corrections de cycle de vie JS8 et d’état DeepCW, ainsi que le nettoyage
  des résidus RADE et du code mort.

Les images SD BASE restent basées sur l’application 1.0.36 et installent
automatiquement l’AppImage ARM64 1.0.40 au démarrage. Elles n’ont pas été
reconstruites pour cette version.

## Version stable précédente : 1.0.39 — 2026-12-26

La version **1.0.39** reste la version stable de repli. Son AppImage, son
paquet complet, ses images SD et son archive de sources sont conservés
localement dans `dist/` et dans la release GitHub `v1.0.39`. Elle peut être
réinstallée si un retour arrière est nécessaire.

Les archives historiques antérieures à 1.0.36 ne sont plus publiées dans ce
dépôt.
