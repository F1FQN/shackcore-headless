# Veille des sources amont

État au **27 décembre 2026**, après la publication de la version **1.0.41**.
La version **1.0.41** est publiée (tag `v1.0.41`, branche `main`) sur le site et
GitHub. La version **1.0.42** est publiée (tag `v1.0.42`, branche `main`) ;
aucune mise à jour de composant amont n’y est intégrée.

## Procédure

```bash
npm run upstream
```

Le script interroge GitHub et affiche le dernier commit ou la dernière release
de chaque composant suivi. Aucune mise à jour n’est appliquée automatiquement.

## État des composants au 26 décembre 2026

| Composant | Intégré | Amont vérifié | Décision pour 1.0.41 |
|---|---|---|---|
| Mercury | `v1.9.28`, commit `c336566a` | `v1.9.29` | différé : changements importants du codec LDPC et de l’ARQ, tests croisés nécessaires |
| JS8Call | `v2.3.1` | `v2.3.1` | inchangé |
| WFWEB | `6c19b37` (v0.9.6) | `c16fa883` (v0.9.7) | non intégré : changements Yaesu/rigctld, aucun changement des codecs utilisés |
| DeepCW | modèle `a0ec852` | `a0ec852` | inchangé |
| DeepRTTY | modèle `9cc243b` | `9cc243b` | inchangé |
| RADE V1 | `9332f3c` | `9332f3c` | inchangé |
| RADE V2 | `79e3374` | `9d7a950d` | différé : waveform inchangée en amont |
| SSTV | crate `v0.3.1` | `v0.3.1` | inchangé |
| Hamlib | `1b3fb4a6a` (binaire embarqué constaté) | master `3337334` | non intégré dans ce lot : mise à jour à planifier et à tester sur IC-7300 réel |
| ONNX Runtime Web | `1.31.1` | `1.32.0` | différé : pas de paquet web stable correspondant à la date de la veille |
| PiRO | `f08c380` | `71ac22df` | codec JS8 local identique, pas d’action |
| NBeeTV | non intégré | `v0.8.3` | hors périmètre, licence des modèles non clarifiée |

**Aucune mise à jour de composant amont n’est intégrée à la version
1.0.41.** Le lot porte sur AUTO TUNE, le calage CW/RTTY, la compensation
SSB/CW Synchronous Tuning, la cohérence des libellés Mercury et la finition
des modes RADE V1/V2 (modes DATA, fréquences d’appel, voyants, largeur et
émission distante).

## Notes par composant

### Mercury

- L’amont est passé à `v1.9.29` le 23 décembre 2026.
- Les notes de version annoncent de nombreux changements : décodeur LDPC
  unifié, CAROUSEL, station ID, ARQ, compression PPMd7, interfaces audio et
  sortie CLI.
- Ces changements touchent le cœur du modem utilisé par ShackCore. La mise à
  jour est différée jusqu’à une campagne de tests croisés avec un correspondant
  en 1.9.28 et un correspondant en 1.9.29.

### WFWEB

WFWEB `v0.9.7` contient des changements Yaesu (FT-710/FTX-1) et rigctld. Il ne
modifie pas les codecs utilisés par ShackCore : JS8, SSTV, RADE, ni les poids
DeepCW et DeepRTTY. Le remplacement global n’est donc pas appliqué.

### Hamlib

Le master amont est plus récent que le master intégré dans 1.0.41. Aucun
correctif n’est identifié comme bloquant pour les fonctions IC-7300 actuelles.
La mise à jour reste à évaluer avec les essais réels : CAT, scope, PTT,
reconnexion USB et redémarrage de `rigctld`.

### ONNX Runtime Web

La dernière version stable publiée sur npm reste `1.31.1`. La release GitHub
`1.32.0` n’a pas encore de paquet web stable pour le navigateur. Aucun
changement n’est appliqué.

### RADE V2

Le diff `79e3374 → 9d7a950d` ne change pas la waveform. La mise à jour reste
différée tant que l’intégration vocale RADE V2 n’est pas engagée.

### Modèles DeepCW et DeepRTTY

Les modèles et les workers ne changent pas dans ce lot. Les deux modèles
restent à valider sur des enregistrements réels, en particulier en QSB et avec
un signal décentré.

## Points de vigilance

1. La validation matérielle IC-7300 redevient accessible via le Raspberry Pi
   (`/dev/ttyUSB0` et `rigctld` actifs) : CAT, PTT, audio RX/TX, timing JS8,
   RADE V1/V2, Mercury, CW/RTTY/SSTV et modèles DeepCW/DeepRTTY.
2. Les essais d’émission réelle doivent être encadrés par un opérateur présent
   et respecter les plans de bandes et la puissance autorisée.
3. Mercury 1.9.29 devra être testé en ARQ et en broadcast avec les deux
   versions avant toute intégration.
4. Hamlib devra être retesté sur IC-7300 réel avant de remplacer le master
   intégré.
5. Les références publiées 1.0.38, 1.0.39, 1.0.40 et 1.0.41 ne doivent plus être modifiées.

## Sources

- https://github.com/Hamlib/Hamlib
- https://github.com/Rhizomatica/mercury
- https://github.com/adecarolis/wfweb
- https://github.com/e04/deepcw-engine
- https://github.com/e04/DeepRTTY
- https://github.com/peterbmarks/radae_nopy
- https://github.com/freedv/rade_c
- https://github.com/unexcellent/sstv
- https://github.com/js8call/js8call
- https://github.com/VK3TR/piro
- https://github.com/microsoft/onnxruntime
