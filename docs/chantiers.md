# Liste des chantiers — ShackCore

Dernière mise à jour : 30 décembre 2026. Version stable de référence : 1.0.44 ; prochains chantiers ci-dessous.

Cette liste regroupe les projets fonctionnels reportés ou à planifier. Elle ne
constitue pas un engagement de version. Les plans de mode (`docs/js8-plan.md`,
`docs/sstv-plan.md`, etc.) conservent les détails techniques, mais certaines de
leurs sections « Limites » sont antérieures à l’implémentation : ce document
fait foi pour l’état du backlog.

## 1. Ordre de marche

- **Prochain nouveau mode : FT8.**
- **Proposition pour l’avant-FT8** : la galerie SSTV, le voice keyer RADE et les
  bauds/shifts RTTY sont livrés. Poursuivre par la validation transverse et la
  mise à jour des plans ; la validation réelle de DeepRTTY reste à faire.
- Les chantiers lourds — Mercury 1.9.29 + broadcast/fichiers, JS8
  groupes/relais/APRS, SSTV gabarits/éditeur d’image, CW multi-signaux (première
  version 2 canaux livrée) — ne sont pas des prérequis techniques de FT8. Ils
  peuvent être planifiés comme des versions séparées.
- PSK31/63, FT4, WSPR et FT2 sont des nouveaux modes ou des candidats, pas des
  chantiers de finition des modes existants.

## 2. Modes existants — chantiers restants

### Mercury

Poids indicatif : lourd.

- [ ] Intégrer **Mercury 1.9.29** : changements importants du codec LDPC et de
      l’ARQ, avec tests croisés entre 1.9.28 et 1.9.29 en ARQ et en broadcast
      avant toute mise à jour.
- [ ] Exposer le **broadcast** du moteur (port 8100).
- [ ] Exposer le **transfert de fichiers** (ARQ et/ou broadcast).
- [ ] Mettre à jour l’aide et la documentation Mercury après intégration.

L’interface actuelle ne couvre que l’ARQ texte, le CQ et les largeurs de lien.
Le moteur amont dispose d’un plan broadcast et d’un mode de diffusion de
fichiers ; ShackCore ne les expose pas encore. Voir `docs/upstream-watch.md`
pour l’état de la veille.

### JS8

Poids indicatif : lourd.

- [ ] Groupes (`@GROUP`) et sélection de groupe.
- [ ] Relais et **store-and-forward**.
- [ ] **APRS / APRS-IS**.
- [ ] Heartbeats automatiques et balises.
- [ ] Validation du timing sur IC-7300 réel.

Déjà en place : ACK automatique, Inbox, découpage multi-trames et préremplissage
du journal QSO. Le plan `docs/js8-plan.md` cite encore l’ACK automatique et le
regroupement multi-trames comme manquants : à mettre à jour.

### SSTV

Poids indicatif : moyen.

- [x] **Galerie** des images reçues (navigation et gestion des images
      auto-sauvegardées).
- [x] **Gabarits TX** plus riches, au-delà de l’incrustation d’indicatif déjà
      présente.
- [x] **Retouche d’image** avant émission (recadrage, rotation, texte, etc.).

Déjà en place : correction du slant, ID CW après image, incrustation de
l’indicatif, auto-sauvegarde et galerie. Le plan `docs/sstv-plan.md` est à jour
sur ces points.

### CW

Poids indicatif : recherche.

- [x] **Décodeur multi-signaux** (exploration 2 canaux ; 2e ton par SCAN ou
      saisie manuelle).
- [ ] Validation de DeepCW sur signaux réels en QSB et décalés.
      Validation synthétique QSB réussie (texte validé et en attente).

Le reste du mode est en place. La version multi-signaux est une exploration
à deux canaux ; son extension automatique à plus de signaux reste ouverte.

### RTTY

Poids indicatif : léger à moyen.

- [x] **Bauds et shifts étendus** : 45,45, 50, 75, 100, 110, 150, 200 et
      300 Bd ; shifts 170, 200, 425 et 850 Hz. DeepRTTY reste limité au
      standard 45,45 Bd / 170 Hz.
- [ ] Validation de DeepRTTY sur signaux réels en QSB et décalés.
      Validation synthétique QSB réussie ; inversion USB/LSB corrigée.

Le mode RTTY standard est complet par ailleurs.

### RADE

Poids indicatif : moyen pour la dette de thread.

- [x] Déplacer le traitement du modem hors du thread principal
      (Worker/AudioWorklet).
- [ ] Validation réelle RADE V1 et V2.

RADE V1/V2 est fonctionnel. La veille amont ne signale pas de changement de
waveform V2 ; la mise à jour du composant reste différée.

## 3. Validation transverse, documentation et dettes

- [ ] Campagne de validation sur IC-7300 via le Raspberry Pi : CAT, PTT, audio
      RX/TX, timing JS8, RADE V1/V2, Mercury, CW/RTTY/SSTV et modèles
      DeepCW/DeepRTTY, notamment en QSB et avec un signal décentré.
      Premiers essais réels : voir `docs/validation-reelle.md` (DeepCW partiel,
      DeepRTTY encore sans signal réel).
- [ ] Mettre à jour `docs/js8-plan.md`, `docs/sstv-plan.md` et, si nécessaire,
      `docs/rade-plan.md` pour retirer les limites obsolètes.
- [ ] Réévaluer la mise à jour Hamlib avant intégration : CAT, PTT, audio,
      reconnexion USB et redémarrage de `rigctld` sur IC-7300 réel.

## 4. Nouveaux modes

- **FT8** — prochain nouveau mode décidé. Portée : décodeur, séquenceur
  d’échange (CQ, report, RR73, 73) et préremplissage du journal. La mécanique
  JS8 (créneaux UTC, modulation 8-FSK, codage LDPC) fournit une base.
- **FT4** — candidat naturel après FT8, pour les échanges rapides et les
  concours ; même famille de protocole.
- **PSK31/63** — nouveau mode, pas une finition de l’existant. Volume d’usage
  faible aujourd’hui, mais demande de complétude.
- **WSPR** — candidat non planifié, à évaluer : deuxième mode le plus rapporté
  à PSK Reporter en 2026, décodage seul, très utile à la veille de propagation.
- **FT2** — veille : apparu en 2026, plus rapide que FT8/FT4, encore surtout
  supporté par WSJT-X Improved et absent du tronc WSJT-X. Pas prioritaire.
- **Hors feuille de route actuelle** : Olivia, MFSK16/32, Q65, MSK144,
  FST4/FST4W et les écosystèmes de voix numérique DMR, D-STAR, C4FM et M17.

## 5. Traitement de la voix — « studio broadcast » / « Special DX »

**Statut : v1 livrée en 1.0.43 ; suite non planifiée.**

La v1 fournit les profils **NORMAL / STUDIO / DX** et une chaîne Web Audio
(passe-haut, égalisation, compresseur, soft clip, limiteur). Le cahier des
charges ci-dessous décrit la version complète initialement envisagée ; il n’est
pas engagé.

### Objectif initial (version complète)

Ajouter un traitement du microphone avant l’émission, avec deux profils
principaux :

- **Studio Broadcast** : voix chaude, naturelle, stable et plus dense, avec
  passe-haut, égalisation de présence, compresseur, de-esser et limiteur ;
- **Special DX** : profil orienté contest/pile-up, avec coupe-basse plus
  marquée, présence renforcée vers 2,5–2,7 kHz et compression plus agressive.

### Contraintes connues

- L’IC-7300 limite l’émission SSB à environ **100–2900 Hz** en WIDE ; un vrai
  ESSB broadcast 4–6 kHz n’est pas possible en configuration stock.
- Le **COMP** du poste et un éventuel compresseur logiciel ne doivent pas se
  cumuler sans contrôle.
- Le traitement doit être **bypassé** pour RADE V1/V2, JS8, SSTV, RTTY, Mercury
  et CW ; il ne concerne que la phonie analogique LSB/USB.
- La chaîne actuelle permet une insertion après `inputAnalyser`, avant
  `outputGainNode` en local et avant le pont distant en TX distante.

### Reste éventuel

- de-esser ;
- comparaison A/B ;
- réglages manuels avancés ;
- portage dans un **AudioWorklet** (la v1 utilise les nœuds Web Audio).

### Points à trancher si la suite est engagée

1. Référence exacte du profil **« Special DX »** (FlexRadio DX/DX+, courbe
   Heil DX, SunSDR2 Pileup Special ou autre).
2. Le processeur logiciel **remplace le COMP radio** ou s’y ajoute.
3. Périmètre limité à LSB/USB ou étendu à AM/FM.
4. Deux presets prêts à l’emploi ou réglages manuels avancés.

### Références d’étude

- Chaîne broadcast de référence : `BroadcastVoiceDSP` (haut-parleur, expander,
  EQ, leveler, compresseur, de-esser, saturation, limiteur).
- Processeurs professionnels : Wheatstone MG-1/M-2 (EQ 4 bandes, compresseur,
  de-esser, expander).
- Courbe de référence DX : Heil DX (+6 dB vers 2,5–2,7 kHz).
- Manuel IC-7300 : bande passante TX SSB WIDE 100–2900 Hz, COMP, ALC.

## 6. Points déjà clos — ne pas replanifier

### Livré en 1.0.44

- **Stockage unifié des médias** : racine `~/ShackCore` (ou `SHACKCORE_MEDIA_DIR` / `mediaRoot`), migration des anciens dossiers SSTV/CQ et des CQ vocaux, mode portable USB, import par glisser-déposer.
- **Bibliothèques média** : galerie SSTV, images SSTV TX, CQ, diffusion et enregistreur ; fenêtres contenues dans la zone du mode.
- **RADE** : keyer CQ vocal enregistrable (45 s max), bibliothèque CQ côté serveur.
- **SWL** : état d’écoute par défaut à chaque session, VFO A, restauration des réglages et périphériques audio du propriétaire.
- **SSTV** : galerie des images reçues et bibliothèque TX.
- **RTTY** : bauds de 45,45 à 300 Bd et shifts de 170 à 850 Hz.


- **Cohérence des modes** : RTTY 60 m en USB, Mercury en DATA au changement de
  bande, voyants LSB/USB/DATA et filtres RTTY en DATA. Couvert par
  `test/mode-data.test.js`.
- **JS8** : ACK automatique, Inbox, découpage multi-trames et préremplissage du
  journal QSO.
- **SSTV** : correction du slant, ID CW, incrustation de l’indicatif et
  auto-sauvegarde.
- **Traitement de la voix** : v1 NORMAL / STUDIO / DX.
- **RADE** : voice keyer enregistrable (enregistrement micro de 45 s maximum,
  stockage avec le CQ courant et diffusion différée).
