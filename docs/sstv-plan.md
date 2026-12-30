# SSTV — implémentation

## Standards

Modes principaux : Scottie, Martin, Robot, Wraase, Pasokon et PD. Le codec
WASM couvre 18 modes ; l'ancien codec JavaScript reste un secours à 7 modes.

- VIS automatique (codes standards).
- 1200 Hz sync, 1500 Hz noir, 2300 Hz blanc.
- Encodage des lignes et canaux GBR/YUV selon le mode.
- Démodulation FM par transformée de Hilbert et détection VIS.
- Correction automatique du slant, réglage manuel disponible.
- Émission AFSK via le CODEC USB, PTT serveur.
- Fréquences d'appel SSTV usuelles par bande, côté LSB < 10 MHz / USB >= 10 MHz.
- Incrustation de l'indicatif avant émission et ID CW après l'image.

## Portée

Le projet PiRO fournit 25 modes et un portage de slowrx. Notre code est
indépendant ; il ne copie ni le code PiRO (AGPL) ni le portage slowrx. Les
paramètres de modes sont les constantes publiques des spécifications SSTV.

## Codec 18 modes (v2.56)

Le codec principal est la crate MIT `unexcellent/sstv` v0.3.1, compilée en
WebAssembly (43 Ko) avec un wrapper C ABI indépendant.

- 18 modes encodage/décodage.
- VIS, synchronisation et reprise de timing gérées par la crate.
- Le wrapper est entièrement bufferisé : décodage d'une image après silence
  ou fin de réception, encodage de l'image préparée.
- `public/sstv-LICENSE` conserve la licence MIT.
- L'ancien codec JavaScript reste un secours à 7 modes si le WASM ne charge
  pas.

## Sauvegarde automatique

- Dossier serveur : `~/ShackCore/SSTV/rx` (racine modifiable par `SHACKCORE_MEDIA_DIR` ou `mediaRoot`). L’ancien dossier `~/Images/ShackCore-SSTV` est migré une fois au démarrage.
- Fichier PNG horodaté, nommé avec le mode SSTV.
- État ON/OFF mémorisé dans la configuration et repris au redémarrage.
- La réception et la sauvegarde continue lorsque la fenêtre ou le navigateur
  est fermé, tant que le serveur tourne.
- Le slant automatique est appliqué à l'image écrite.

## Galerie des images reçues

- Bouton **GALERIE SSTV** dans la fenêtre SSTV.
- Liste les PNG du dossier SSTV, triés du plus récent au plus ancien, avec
  dimensions, taille et date ; chargement des vignettes à la demande.
- Aperçu plein cadre avec navigation précédent/suivant, téléchargement et
  suppression.
- Le propriétaire voit tout le dossier et peut supprimer une image.
- Le SWL ne voit que les images dont la date est postérieure à l'ouverture de
  sa session et ne peut pas supprimer.
- `/api/sstv/gallery`, `/api/sstv/gallery/file` (lecture propriétaire ou SWL
  de sa session) et `/api/sstv/gallery/delete` (propriétaire uniquement).
- Noms de fichiers contrôlés : pas de chemin, pas de dossier caché, pas de
  lien symbolique ; seuls les fichiers PNG réguliers sont servis.

## Gabarits TX et retouche d’image

Le panneau **GABARITS ET RETOUCHE** de la fenêtre SSTV prépare l’image avant
l’encodage :

- modèles : **INDICATIF**, **INDICATIF + QRA**, **BANDEAU INFO**, **CADRE**,
  **CQ** et **AUCUN** ;
- texte libre placé en haut, au centre ou en bas ;
- rotation par pas de 90°, zoom de 100 à 200 % et cadrage horizontal/vertical ;
- l’aperçu et l’image réellement émise utilisent la même composition ;
- le modèle, le texte et sa position sont mémorisés localement ; la géométrie
  est réinitialisée lors du changement d’image ;
- l’ID CW après image reste indépendant de ces gabarits.

## Limites restantes

- Gabarits TX plus riches au-delà de l'incrustation d'indicatif.
- Retouche d'image avant émission (recadrage, rotation, texte).
- Validation transverse sur l'IC-7300 réel encore à faire.
