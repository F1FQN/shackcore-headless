# Version de référence

## Version locale prête : 1.0.41 — 2026-12-26

La version **1.0.41** est construite localement. Elle n’est **pas publiée** sur
le site `shackcore.eu` ni sur GitHub.

- branche : `main`
- tag local : `v1.0.41`
- paquet PC : `dist/ShackCore_Headless_1.0.41.AppImage`
- paquet complet : `dist/ShackCore_Headless_1.0.41.zip`
- AppImages Raspberry Pi :
  - `dist/ShackCore_Headless_1.0.41_arm64.AppImage`
  - `dist/ShackCore_Headless_1.0.41_arm64-pi5.AppImage`
- images SD BASE : inchangées pour cette version, base 1.0.36, mises à jour
  automatiquement vers la version ARM64 publiée au démarrage :
  - `dist/ShackCore_RPi234_ARMv8_BASE.img.xz`
  - `dist/ShackCore_RPi5_ARMv8_BASE.img.xz`
- documentation : cinq manuels PDF (FR, EN, ES, IT, PT) et cinq fiches de
  fonctionnement en version 1.0.41.
- archive de sources : `dist/shackcore-1.0.41-source.tar.gz`.

Cette version ajoute notamment :

- **AUTO TUNE** choisit la porteuse significative la plus proche du VFO, avec
  un seuil de détection à 6 dB, et ne change plus la bande latérale ;
- **calage one-shot à l’ouverture CW/RTTY** : nouvelle préférence
  **Réception → Calage auto à l’ouverture CW/RTTY**, activée par défaut ;
  le bouton AUTO TUNE continu n’est pas activé ;
- en CW, la porteuse repérée avant la bascule de mode est mémorisée ; en RTTY,
  la recherche se fait autour de la fréquence d’appel, avec quatre trames
  stables et un seuil de 8 dB ;
- compensation du décalage de l’IC-7300 lorsque **SSB/CW Synchronous Tuning**
  est actif et que le VFO était déjà sur la porteuse ;
- libellés Mercury alignés sur le binaire embarqué **1.9.28** ;
- traductions du nouveau réglage dans les cinq langues.

Validation locale : **193 tests réussis**. Aucune mise à jour de composant
amont de mode n’est intégrée ; Mercury 1.9.29 reste différé.

## Version publiée précédente : 1.0.40 — 2026-12-26

La version **1.0.40** reste la dernière version publiée sur le site et GitHub.
Son AppImage, son paquet complet, ses images SD et son archive de sources sont
conservés localement dans `dist/` et dans la release GitHub `v1.0.40`.

Les archives historiques antérieures à 1.0.36 ne sont plus publiées dans ce
dépôt.
