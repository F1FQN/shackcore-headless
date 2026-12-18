# Conformité AGPL-3.0-only

L'application est distribuée sous **AGPL-3.0-only**. Toute distribution
d'un binaire (`.deb`, AppImage, archive) doit être accompagnée du code
source correspondant et des scripts de construction.

## Code du projet

- dépôt de l'application : ce dépôt ;
- licence : `LICENSE` (AGPL-3.0-only) ;
- version : voir `package.json` ;
- les modifications et ajouts doivent être publiés sous AGPL.

## Composants tiers

| Composant | Utilisation | Licence | Source |
|---|---|---|---|
| WFWEB | wrapper JS8, worker DeepCW/RTTY | GPL-3.0 | https://github.com/adecarolis/wfweb, commit `6c19b3729d7b0f3c3474348afdc0e0b4e0c3ea26` |
| JS8Call | codec JS8 compilé en WebAssembly | GPL-3.0 | https://github.com/js8call/js8call |
| DeepCW | modèle CW | MIT | https://github.com/e04/deepcw-engine |
| DeepRTTY | modèle RTTY | MIT | https://github.com/e04/DeepRTTY |
| ONNX Runtime Web | inférence CW/RTTY | MIT | https://github.com/microsoft/onnxruntime |
| crate sstv | codec SSTV | MIT | https://github.com/unexcellent/sstv |
| Xara (futur VARA) | modem VARA-compatible | MIT | https://github.com/x0rro/xara |
| codec2 (futur FreeDV) | codec voix | LGPL-2.1 | https://github.com/drowe67/codec2 |
| radae_nopy (RADE V1) | codec voix | BSD-2-Clause | https://github.com/peterbmarks/radae_nopy |
| rade_c (RADE V2) | codec voix | BSD-2-Clause | https://github.com/freedv/rade_c |
| Opus / FARGAN / LPCNet | vocoder | BSD | https://github.com/xiph/opus |
| Speex resampler | rééchantillonnage | BSD | https://github.com/xiph/speex |

Les composants GPL-3.0 sont intégrés dans l'application AGPL-3.0 ; les
composants MIT/BSD restent sous leur licence avec leurs notices. Les
composants LGPL conservent leurs obligations de source et de
remplacement/reliaison.

## Binaires à accompagner du source

- `public/js8/js8.wasm` et `public/js8/js8.mjs` ;
- `public/js8-codec.mjs` ;
- `public/cw-deep-worker.js` et `public/models/deepcw.onnx` ;
- `public/rtty-wf.js`, `public/rtty-wf-worker.js` et
  `public/models/deeprtty.onnx` ;
- `public/sstv.wasm` ;
- `public/rade-v2.mjs` et `public/rade-v2.wasm` ;
- `public/ort/` ;
- tous les fichiers de `public/`, `lib/`, `server.js` et `test/`.

Les sources amont exactes de JS8Call/WFWEB et DeepCW doivent être rendues
accessibles au commit/tag utilisé, avec les scripts de compilation
Emscripten/ONNX correspondants. Pour une distribution hors dépôt, joindre
une offre écrite de source valable trois ans.

## Archive de sources

```bash
tools/make-source-archive.sh
```

produit `dist/shackcore-<version>-source.tar.gz` et son SHA-256.

## Vérifications

- `npm test` ;
- `npm run check` ;
- contrôle de la présence des licences et des notices ;
- validation du contenu de l'archive de source avant publication.
