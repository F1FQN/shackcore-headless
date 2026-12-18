# Veille des sources amont

État au **16 décembre 2026**, après préparation de la version **1.0.33**.
La version **1.0.33** est la référence stable actuelle sur la branche
`stable/1.0.33`, le tag `v1.0.33` et le tag de sauvegarde `stable-1.0.33`.
La version **1.0.32** reste conservée comme référence stable précédente
sur `stable/1.0.32`, `v1.0.32` et `stable-1.0.32`.

## Procédure

```bash
npm run upstream
```

Le script interroge GitHub et affiche le dernier commit ou la dernière
release de chaque composant suivi. Aucune mise à jour n’est appliquée
automatiquement.

## Composants appliqués dans 1.0.33

| Composant | Source locale | Amont vérifié | Décision 1.0.33 |
|---|---|---|---|
| Hamlib | master `1dcc91f` (2026-12-16) | release `4.7.2`, master `1dcc91f` | master intégré et testé |
| Mercury | `v1.9.28`, commit `c336566a` | `v1.9.28` | mis à jour |
| DeepRTTY | modèle `9cc243b` | `9cc243b` (2026-12-11) | nouveau modèle + worker adapté |
| DeepCW | modèle `a0ec852` | `a0ec852` (2026-12-13) | nouveau modèle + worker adapté |
| ONNX Runtime Web | `1.31.1` | npm web stable `1.31.1` ; release GitHub `1.32.0` | mis à jour vers 1.31.1 |
| PiRO | `f08c380` | `f08c380` (2026-12-11) | à jour, ajouté à la veille |
| WFWEB | `6c19b37` (v0.9.6) | `c16fa883` (v0.9.7) | non intégré globalement : aucun changement des codecs utilisés |
| RADE V1 | `9332f3c` (snapshot WFWEB) | `9332f3c` | inchangé |
| RADE V2 | `79e3374` | `28d4483` (2026-12-14) | différé : packaging/API, pas de changement de waveform |
| JS8Call | `v2.3.1` | `v2.3.1` | inchangé |
| SSTV | crate `v0.3.1` | `v0.3.1` | inchangé |
| NBeeTV | non intégré | `v0.8.3` | hors périmètre, licence des modèles non clarifiée |

## Notes par composant

### Hamlib

- Le build 1.0.33 utilise le master `1dcc91f` du 16 décembre 2026.
- La version 1.0.32 utilisait un build du 11 novembre, commit `1b3fb4a6a`.
- Les correctifs ICOM USB/CI-V, scope et rigctld justifient la mise à jour.
- Ne pas utiliser la release 4.7.2 comme référence : elle est plus ancienne.

### Mercury

- Passage de `1.9.27` à `1.9.28`.
- Le binaire est reconstruit dans `vendor/mercury/mercury`.
- Les notes v1.9.28 ne signalent pas de rupture comparable à celle de 1.9.27
  avec 1.9.26, mais une campagne de tests croisés reste nécessaire.
- Ne pas utiliser la branche `mercuryv2` à la place de la release.

### DeepRTTY

- Nouveau modèle 14 Mo, fenêtre 6 s, FFT 256, 25 bins.
- Le worker `public/rtty-wf-worker.js` lit maintenant `window_seconds` depuis
  les métadonnées et utilise le nouveau modèle.
- L’ancien modèle 5,7 Mo est remplacé.
- Le cache navigateur a été versionné (`wfweb-rtty-model-v2`).

### DeepCW

- Nouveau modèle 15 Mo avec normalisation `noise_q90_log1p` et
  `output_time_stride: 2`.
- Le worker `public/cw-deep-worker.js` applique la nouvelle normalisation et
  projette les labels sur la bonne base temporelle.
- Licence du modèle amont : MIT.
- Le worker reste un code dérivé de WFWEB (GPL-3.0).
- Le cache navigateur a été versionné (`wfweb-cw-model-v2`).

### ONNX Runtime Web

- Passage de `1.24.3` à `1.31.1`, qui est la dernière version stable
  publiée sur npm pour `onnxruntime-web`.
- La release GitHub `1.32.0` n’a pas encore de paquet web stable
  correspondant sur npm.
- Testé dans le navigateur avec les deux modèles CW et RTTY.

### WFWEB

WFWEB v0.9.7 contient surtout des changements d’interface (concours,
keyer CW, panneaux JS8/RTTY, corrections rigctld/Yaesu). Il ne modifie pas
les codecs utilisés par ShackCore : JS8, SSTV, RADE, ni les poids DeepCW et
DeepRTTY. Le remplacement global n’est donc pas appliqué.

### RADE V2

Le diff `79e3374 → 28d4483` est principalement du packaging, des en-têtes
publics et l’API vocale `rade_speech`. Aucun changement de waveform ou de
poids V2 n’est identifié. La mise à jour est différée ; elle deviendra
pertinente si l’intégration NBeeTV avec voix RADE V2 est engagée.

## Points de vigilance

1. Les deux nouveaux modèles DeepCW/DeepRTTY doivent être validés sur
   enregistrements réels, pas seulement sur chargement du graphe ONNX.
2. Hamlib master doit être retesté sur IC-7300 réel : fréquence, PTT, scope,
   reconnexion USB, arrêt/redémarrage de rigctld.
3. Mercury 1.9.28 doit être testé en ARQ et en broadcast avec un correspondant
   1.9.27 et un correspondant 1.9.28.
4. ONNX Runtime 1.31.1 doit être mesuré sur les navigateurs cibles et sur
   mobile.
5. Les références stables 1.0.32 et 1.0.33 ne doivent plus être modifiées.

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
