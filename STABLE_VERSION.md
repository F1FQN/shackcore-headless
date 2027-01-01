# Version de référence

## Version publiée : 1.0.49 — 2027-01-01

La version **1.0.49** est publiée sur le site `shackcore.eu` et sur GitHub
(release `v1.0.49`). Le site et le service ont été vérifiés après déploiement.

- branche : `main`
- tag : `v1.0.49`
- paquet PC : `dist/ShackCore_Headless_1.0.49.AppImage`
- paquet complet : `dist/ShackCore_Headless_1.0.49.zip`
- AppImages Raspberry Pi :
  - `dist/ShackCore_Headless_1.0.49_arm64.AppImage`
  - `dist/ShackCore_Headless_1.0.49_arm64-pi5.AppImage`
- images SD BASE : inchangées pour cette version, base 1.0.36 ; elles
  installeront l’AppImage ARM64 1.0.49 au démarrage après publication :
  - `dist/ShackCore_RPi234_ARMv8_BASE.img.xz`
  - `dist/ShackCore_RPi5_ARMv8_BASE.img.xz`
- déploiement : site `shackcore.eu` en 1.0.49, 13 nouveaux téléchargements
  1.0.49 (3 AppImages, 5 manuels, 5 fiches) et 2 images SD BASE conservées,
  soit 15 téléchargements au total ; sauvegarde préalable dans
  `/var/backups/shackcore-site-1.0.49-before-20270101-200643/` ;
- documentation : cinq manuels PDF (FR, EN, ES, IT, PT) et cinq fiches de
  fonctionnement 1.0.49 ; affiches 1.0.49 avec les captures d’interface 1.0.48
  reprises, l’interface étant inchangée, et le bandeau de version mis à jour ;
- archive de sources : `dist/shackcore-1.0.49-source.tar.gz`.

Cette version corrige notamment :

- le démarrage headless quand le shell exporte `HOST` avec le nom de la machine
  (`zsh` par exemple) : le lanceur ignore désormais cette valeur, écoute sur
  `0.0.0.0` sauf si `SHACKCORE_HOST` est défini, et sa sonde de santé interroge
  l’adresse réellement liée au serveur ;
- les adresses CI-V usine par modèle, alignées sur Hamlib (IC-7850/7851 `8Eh`,
  IC-7600 `7Ah`, IC-7410 `80h`, IC-7100 `88h`, IC-7800 `6Ah`, IC-7200 `76h`,
  IC-7700 `74h`, IC-7300 `94h`, IC-7610 `98h`, IC-9700 `A2h`, IC-705 `A4h`,
  IC-7300 MK2 `B6h`) ; l’assistant headless demande l’adresse CI-V et permet de
  saisir l’adresse réellement réglée sur le poste ;
- le message d’échec du lanceur, qui indique maintenant la sonde interrogée, sa
  dernière réponse et l’adresse d’écoute demandée ; `SHACKCORE_DEBUG=1` ajoute
  le détail des sondes ;
- la documentation (README, manuels, fiches, mode opératoire headless) et les
  affiches de version.

Validation : **417 tests application réussis** ; `npm run check` réussi ;
AppImages x86_64, ARM64 et ARM64 Pi 5 construites ; manuels et fiches 1.0.49
générés ; **17 tests du site réussis** ; API du site répondant 1.0.49, 15
téléchargements, cinq fiches 1.0.49 en HTTP 200, ancienne fiche 1.0.48 en 404 ;
service `shackcore-site` actif. Le correctif de démarrage headless a été
reproduit avant correction puis vérifié après correction. Aucune validation sur
un émetteur-récepteur réel n’a été effectuée dans ce lot.

## Version publiée : 1.0.48 — 2026-12-31

La version **1.0.48** est publiée sur le site `shackcore.eu` et sur GitHub
(release `v1.0.48`). Le site et le service ont été vérifiés après déploiement.

- branche : `main`
- tag : `v1.0.48`
- paquet PC : `dist/ShackCore_Headless_1.0.48.AppImage`
- paquet complet : `dist/ShackCore_Headless_1.0.48.zip`
- AppImages Raspberry Pi :
  - `dist/ShackCore_Headless_1.0.48_arm64.AppImage`
  - `dist/ShackCore_Headless_1.0.48_arm64-pi5.AppImage`
- images SD BASE : inchangées pour cette version, base 1.0.36 ; elles
  installeront l’AppImage ARM64 1.0.48 au démarrage après publication :
  - `dist/ShackCore_RPi234_ARMv8_BASE.img.xz`
  - `dist/ShackCore_RPi5_ARMv8_BASE.img.xz`
- déploiement : site `shackcore.eu` en 1.0.48, 13 nouveaux téléchargements
  1.0.48 (3 AppImages, 5 manuels, 5 fiches) et 2 images SD BASE conservées ;
- documentation : cinq manuels PDF (FR, EN, ES, IT, PT) et cinq fiches de
  fonctionnement 1.0.48 ;
- archive de sources : `dist/shackcore-1.0.48-source.tar.gz`.

Cette version ajoute notamment :

- tous les modes CW, RTTY, SSTV, JS8, Mercury et RADE V1/V2 sur un seul écran
  compact, avec le scope RF d’origine, les filtres entre VFO B et les
  bargraphes et un rail vertical LOG / MACROS / AIDE ;
- le second décodeur CW en deux volets égaux, chacun avec son défilement ;
- l’aperçu SSTV agrandi et libre au clic, mis à jour pendant la réception ;
- les croix de fermeture blanches sur fond rouge ;
- la reprise des fonctions 1.0.45 à 1.0.47 : stockage média centralisé et
  bibliothèques, keyer CQ vocal RADE, bauds RTTY étendus, galerie SSTV, CW
  intégré, PTT/micro Bluetooth et BEEP ROGER limité aux modes voix ;
- cinq README avec de nouvelles captures, cinq manuels reconstruits et cinq
  fiches de fonctionnement 1.0.48.

Validation : **409 tests réussis** ; `npm run check` réussi ; AppImages
x86_64, ARM64 et ARM64 Pi 5 construites ; manuels et fiches 1.0.48 générés ;
tests du site **17 réussis** ; API du site répondant 1.0.48, 15
téléchargements, cinq fiches en HTTP 200 et service `shackcore-site` actif.
Aucune validation radio réelle n’a été effectuée dans ce lot.

## Version publiée : 1.0.44 — 2026-12-30

La version **1.0.44** est publiée sur le site `shackcore.eu` et sur GitHub
(release `v1.0.44`).

- branche : `main`
- tag : `v1.0.44`
- paquet PC : `dist/ShackCore_Headless_1.0.44.AppImage`
- paquet complet : `dist/ShackCore_Headless_1.0.44.zip`
- AppImages Raspberry Pi :
  - `dist/ShackCore_Headless_1.0.44_arm64.AppImage`
  - `dist/ShackCore_Headless_1.0.44_arm64-pi5.AppImage`
- images SD BASE : inchangées pour cette version, base 1.0.36, mises à jour
  automatiquement vers la version ARM64 publiée au démarrage :
  - `dist/ShackCore_RPi234_ARMv8_BASE.img.xz`
  - `dist/ShackCore_RPi5_ARMv8_BASE.img.xz`
- documentation : cinq manuels PDF (FR, EN, ES, IT, PT) et cinq fiches de
  fonctionnement en version 1.0.44.
- archive de sources : `dist/shackcore-1.0.44-source.tar.gz`.

Cette version ajoute notamment :

- le stockage central des médias dans `~/ShackCore`, la migration des anciens
  dossiers et le mode USB portable ;
- les bibliothèques média SSTV, CQ, diffusion et enregistreur, avec import par
  glisser-déposer et fenêtres contenues dans la zone du mode ;
- le keyer CQ vocal RADE et la bibliothèque CQ côté serveur ;
- les bauds RTTY étendus de 45,45 à 300 Bd et les shifts de 170 à 850 Hz ;
- la galerie des images SSTV reçues ;
- l’état d’écoute SWL par défaut et la restauration des réglages/périphériques
  audio du propriétaire.

Validation : **356 tests réussis**.

## Version publiée : 1.0.43 — 2026-12-29

La version **1.0.43** est publiée sur le site `shackcore.eu` et sur GitHub
(release `v1.0.43`).

- branche : `main`
- tag : `v1.0.43`
- paquet PC : `dist/ShackCore_Headless_1.0.43.AppImage`
- paquet complet : `dist/ShackCore_Headless_1.0.43.zip`
- AppImages Raspberry Pi :
  - `dist/ShackCore_Headless_1.0.43_arm64.AppImage`
  - `dist/ShackCore_Headless_1.0.43_arm64-pi5.AppImage`
- images SD BASE : inchangées pour cette version, base 1.0.36, mises à jour
  automatiquement vers la version ARM64 publiée au démarrage :
  - `dist/ShackCore_RPi234_ARMv8_BASE.img.xz`
  - `dist/ShackCore_RPi5_ARMv8_BASE.img.xz`
- documentation : cinq manuels PDF (FR, EN, ES, IT, PT) et cinq fiches de
  fonctionnement en version 1.0.43.
- archive de sources : `dist/shackcore-1.0.43-source.tar.gz`.

Cette version ajoute notamment :

- le scope **3D** avec waterfall 2D, curseur et bande passante synchronisés,
  et un bouton **SCOPE** 2D/3D ;
- un waterfall à la résolution de l’écran, lissé, avec moyenne dédiée et
  vitesse 1×–8× ;
- le passage automatique du scope en **CENTER** sur 60 m et le retour au mode
  mémorisé en quittant la bande ;
- **AUDIO** et **MENU** intégrés dans l’écran principal ;
- le traitement de la voix et **BEEP ROGER** à profils ;
- la fenêtre **RADE** sans waterfall et les fonctions audio persistantes ;
- les corrections RTTY hors bande, AUTO/AFC en DATA et la typographie de
  MÉMOIRES.

Validation : **320 tests réussis**.

## Version publiée précédente : 1.0.42 — 2026-12-28

La version **1.0.42** est publiée sur le site `shackcore.eu` et sur GitHub
(release `v1.0.42`).

- branche : `main`
- tag : `v1.0.42`
- paquet PC : `dist/ShackCore_Headless_1.0.42.AppImage`
- paquet complet : `dist/ShackCore_Headless_1.0.42.zip`
- AppImages Raspberry Pi :
  - `dist/ShackCore_Headless_1.0.42_arm64.AppImage`
  - `dist/ShackCore_Headless_1.0.42_arm64-pi5.AppImage`
- images SD BASE : inchangées pour cette version, base 1.0.36, mises à jour
  automatiquement vers la version ARM64 publiée au démarrage :
  - `dist/ShackCore_RPi234_ARMv8_BASE.img.xz`
  - `dist/ShackCore_RPi5_ARMv8_BASE.img.xz`
- documentation : cinq manuels PDF (FR, EN, ES, IT, PT) et cinq fiches de
  fonctionnement en version 1.0.42.
- archive de sources : `dist/shackcore-1.0.42-source.tar.gz`.

Cette version ajoute notamment :

- RTTY, SSTV, JS8 et MERCURY en mode DATA par défaut, avec bascule DATA/SSB
  mémorisée par mode ; RADE V1/V2 reste verrouillé en DATA ;
- RTTY 60 m en USB-D, largeur conservée et voyants de mode cohérents ;
- SSTV sur FIL1 (2400 Hz) par défaut ;
- NR, NB, notch et COMP coupés dans les modes DATA et restaurés à la sortie ;
  COMP reste actif en phonie LSB/USB ;
- synchronisation NTP du serveur et réglage automatique de l’horloge de
  l’IC-7300 au démarrage puis toutes les heures ;
- graduations des spectres CW, RTTY, SSTV, JS8 et RADE alignées sur le spectre
  principal ;
- fenêtre JS8 incrustée à défilement unique et journal MESSAGES étiré ;
- fenêtre de consentement audio agrandie et plus lisible.

Validation : **237 tests réussis**.

## Version publiée précédente : 1.0.41 — 2026-12-27

La version **1.0.41** est publiée sur le site `shackcore.eu` et sur GitHub
(release `v1.0.41`).

- branche : `main`
- tag : `v1.0.41`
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

### AUTO TUNE et accord CW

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

### RADE V1/V2 et fréquences d’appel

- RADE V1 en DATA LSB-D sous 10 MHz, USB-D sur 60 m et au-dessus ; RADE V2 en
  DATA USB-D sur toutes les bandes, avec voyants RADEx, DATA et LSB/USB ;
- sélection RADEv1/RADEv2 et touches de bande positionnées sur la fréquence
  d’appel par défaut de la bande courante ;
- largeur RADE conservée (FIL1 3000 Hz, FIL2 1800 Hz, FIL3 600 Hz) à travers
  les bandes, QSY et bascules V1/V2 ;
- émission RADE distante fiabilisée par suppression du double flux audio brut ;
- RTTY, SSTV et JS8 positionnés sur leur fréquence d’appel par défaut selon
  la bande et le profil EU/US ; profil UTC avec indicatif américain classé US.

Validation : **207 tests réussis**. Aucune mise à jour de composant amont de
mode n’est intégrée ; Mercury 1.9.29 reste différé.

## Version publiée précédente : 1.0.40 — 2026-12-26

La version **1.0.40** reste disponible pour une réinstallation.
Son AppImage, son paquet complet, ses images SD et son archive de sources sont
conservés localement dans `dist/` et dans la release GitHub `v1.0.40`.

Les archives historiques antérieures à 1.0.36 ne sont plus publiées dans ce
dépôt.
