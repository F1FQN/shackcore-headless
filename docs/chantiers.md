# Liste des chantiers — ShackCore

Dernière mise à jour : 28 décembre 2026.

Cette liste regroupe les projets fonctionnels reportés ou à planifier. Elle ne
constitue pas un engagement de version.

## 1. Traitement de la voix — « studio broadcast » / « Special DX »

**Statut : étude terminée, implémentation reportée.**

### Objectif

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

### Piste d’implémentation retenue

- traitement dans un **AudioWorklet** côté navigateur ;
- égaliseur, compresseur, de-esser, saturation douce facultative et limiteur
  avec lookahead ;
- interface dans **AUDIO → Microphone TX** : activation, presets, réglages
  principaux, vu-mètres et comparaison A/B ;
- traitement actif uniquement en phonie LSB/USB.

### Points à trancher avant de coder

1. Référence exacte du preset **« Special DX »** (FlexRadio DX/DX+, courbe
   Heil DX, SunSDR2 Pileup Special ou autre).
2. Le processeur logiciel **remplace le COMP radio** ou s’y ajoute.
3. Périmètre limité à LSB/USB ou étendu à AM/FM.
4. Interface avec deux presets prêts à l’emploi ou réglages manuels avancés.

### Références d’étude

- Chaîne broadcast de référence : `BroadcastVoiceDSP` (haut-parleur, expander,
  EQ, leveler, compresseur, de-esser, saturation, limiteur).
- Processeurs professionnels : Wheatstone MG-1/M-2 (EQ 4 bandes, compresseur,
  de-esser, expander).
- Courbe de référence DX : Heil DX (+6 dB vers 2,5–2,7 kHz).
- Manuel IC-7300 : bande passante TX SSB WIDE 100–2900 Hz, COMP, ALC.

## Autres chantiers déjà évoqués

Section à actualiser avant de les planifier :

- **Mercury** : transfert de fichiers et mode broadcast.
- **JS8** : groupes, relais, store-and-forward et APRS.
- **SSTV** : galerie, templates TX et retouche d’image.
- **CW** : décodeur multi-signaux.
- **PSK31/63, FT8/FT4** : nouveaux modes.
- **RTTY** : bauds et shifts étendus.
- **RADE** : voice keyer enregistrable.
- **Cohérence des modes** : exception RTTY 60 m en USB, MERCURY USB sur
  changement de bande et voyants LSB/USB/DATA.
