# Version de référence

## Version locale préparée : 1.0.40 — 2026-12-26

La version **1.0.40** est préparée localement pour le PC et le Raspberry Pi ;
elle n’est **pas publiée** sur le site ni GitHub. La version stable
publiquement disponible reste **1.0.39**.

- branche locale : `main`
- AppImage PC locale : `dist/ShackCore_Headless_1.0.40.AppImage`
- paquet complet local : `dist/ShackCore_Headless_1.0.40.zip`
- archive source locale : `dist/shackcore-1.0.40-source.tar.gz`
- AppImages Raspberry Pi locales :
  - `dist/ShackCore_Headless_1.0.40_arm64.AppImage`
  - `dist/ShackCore_Headless_1.0.40_arm64-pi5.AppImage`
- documentation préparée : cinq manuels PDF (FR, EN, ES, IT, PT) et cinq fiches
  de fonctionnement 1.0.40, avec les captures 1.0.40.
- images SD BASE : inchangées (base 1.0.36) ; le site public restant en 1.0.39,
  leur mise à jour automatique vers 1.0.40 interviendra après publication.

Cette version locale apporte notamment :

- les deux VU-mètres analogiques S/PC et PO/ROS ou ALC/COMP, avec commutation
  automatique et bouton METER ;
- les touches écran SCOPE, AUDIO, MÉMOIRES, AUTO TUNE, SPAN, HOLD et METER ;
- les paliers de scope 20 kHz et 200 kHz et le cycle SPAN ;
- les modes de décodage plein écran en portrait avec en-tête collant ;
- l’effacement complet des données reçues CW, RTTY et Mercury ;
- les corrections de cycle de vie JS8 et d’état DeepCW, et le nettoyage des
  résidus RADE et du code mort.

## Version stable actuelle : 1.0.39 — 2026-12-26

La version **1.0.39** est la version stable actuelle de **ShackCore**.

- branche : `main`
- tag : `v1.0.39`
- paquet PC : `dist/ShackCore_Headless_1.0.39.AppImage`
- paquet complet : `dist/ShackCore_Headless_1.0.39.zip`
- AppImages Raspberry Pi :
  - `dist/ShackCore_Headless_1.0.39_arm64.AppImage`
  - `dist/ShackCore_Headless_1.0.39_arm64-pi5.AppImage`
- images SD BASE : inchangées pour cette version, base 1.0.36, mises à jour
  automatiquement vers 1.0.39 au démarrage :
  - `dist/ShackCore_RPi234_ARMv8_BASE.img.xz`
  - `dist/ShackCore_RPi5_ARMv8_BASE.img.xz`
- documentation : cinq manuels PDF (FR, EN, ES, IT, PT) et cinq fiches de
  fonctionnement, avec les captures 1.0.39.

Cette version ajoute notamment :

- les sous-fenêtres JS8 Inbox, RADE CQ et FreeDV Reporter flottantes, déplaçables
  et non bloquantes ;
- le bloc RÉGLAGES à faders horizontaux de précision, dont GAIN MICRO USB et
  PUISSANCE TX, avec un dégagement du liseré bas ;
- le réglage GAIN AUDIO USB (USB_AF) dans le menu ÉMISSION ;
- la fenêtre JS8 agrandie et la fenêtre RADE compacte, sans doublons de gains,
  avec le waterfall RX réduit et les actions sur une ligne ;
- le PTT principal qui pilote aussi l’émission RADE (trame EOO et suivi FreeDV
  Reporter), sans bouton PTT redondant dans la fenêtre RADE ;
- la restauration du contexte de voix à la reconnexion lorsqu’un mode DATA avait
  été activé ;
- les manuels et fiches de fonctionnement mis à jour dans les cinq langues, avec
  de nouvelles captures de l’interface 1.0.39.

Les images SD BASE restent basées sur l’application 1.0.36 et installent
automatiquement l’AppImage ARM64 1.0.39 au démarrage. Elles n’ont pas été
reconstruites pour cette version.

## Version stable précédente : 1.0.38 — 2026-12-25

La version **1.0.38** reste la version stable de repli. Son AppImage, son
paquet complet, ses images SD et son archive de sources sont conservés
localement dans `dist/` et dans la release GitHub `v1.0.38`. Elle peut être
réinstallée si un retour arrière est nécessaire.

Les archives historiques antérieures à 1.0.36 ne sont plus publiées dans ce
dépôt.
