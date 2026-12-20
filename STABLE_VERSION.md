# Version de référence

## Version stable actuelle : 1.0.36 — 2026-12-20

La version **1.0.36** est la version stable actuelle de **ShackCore**.

- branche : `main`
- tag : `v1.0.36`
- paquet : `dist/ShackCore_Headless_1.0.36.AppImage`
- paquet complet : `dist/ShackCore_Headless_1.0.36.zip`
- AppImages Raspberry Pi :
  - `dist/ShackCore_Headless_1.0.36_arm64.AppImage`
  - `dist/ShackCore_Headless_1.0.36_arm64-pi5.AppImage`
- images SD :
  - `dist/ShackCore_RPi234_ARMv8_1.0.36.img.xz`
  - `dist/ShackCore_RPi5_ARMv8_1.0.36.img.xz`
- documentation : cinq manuels PDF (FR, EN, ES, IT, PT) et cinq fiches de
  fonctionnement.

Cette version est une version de maintenance de **1.0.35**. Elle reprend
l’ensemble de ses fonctions et apporte les corrections suivantes :

- correction du classement du navigateur distant lorsque ShackCore tourne
  derrière FRP avec une adresse locale non-LAN : le menu Audio affiche de
  nouveau les entrées **Flux audio serveur** et **CODEC USB du serveur**, et
  l’audio distant fonctionne ;
- reconstruction des AppImages x86_64, ARM64 et des images SD Raspberry Pi avec
  ce correctif ;
- mise à jour des manuels, des fiches de fonctionnement et de la distribution.

Fonctions reprises de 1.0.35 :

- le contrôle local, sur réseau local et distant ;
- les profils opérateur et SWL ;
- le mot de passe distant facultatif, géré depuis le LAN ;
- le profil SWL en réception seule, limité à 15 minutes, avec blocage de 5 minutes ;
- la restauration des réglages du propriétaire après chaque session SWL ;
- le journal des connexions sur 30 jours ;
- la vérification de version au lancement et la fenêtre de nouvelle version localisée ;
- le consentement réversible pour les statistiques de version et les informations de station ;
- le chiffrement des informations de station avant envoi, la clé privée restant chez l’administrateur ;
- la présence signalée uniquement lorsque serveur, CAT, audio et HTTPS sont opérationnels ;
- le serveur Linux x86_64 et la distribution Raspberry Pi en AppImage et en
  images SD ;
- l’interface et la documentation en cinq langues.

## Version stable précédente : 1.0.35 — 2026-12-19

La version **1.0.35** reste la version stable de repli. Son AppImage, son paquet
complet, ses images SD et son archive de sources sont conservés localement dans
`dist/` et dans la release GitHub `v1.0.35`. Elle peut être réinstallée si un
retour arrière est nécessaire.

Les archives historiques antérieures à 1.0.35 ne sont plus publiées dans ce
dépôt.
