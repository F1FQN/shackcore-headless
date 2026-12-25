# Third-party notices

## Hamlib

This project uses **Hamlib** (`rigctl`, `rigctld`) at runtime for CAT control.
Hamlib is distributed under the **GNU Lesser General Public License (LGPL)**.
The Linux AppImage bundles a Hamlib 5 build (`rigctl`, `rigctld`,
`libhamlib.so.5`); the build currently bundled corresponds to commit
`1b3fb4a6a` (2026-11-11). A system installation is not required with the
AppImage.

- Source: <https://github.com/Hamlib/Hamlib>
- Upstream: <https://hamlib.github.io/>

## Fonts

The following fonts are bundled in `public/fonts/` for offline use:

| Font | Author | License |
|---|---|---|
| **DSEG7 Classic** | Keshikan | SIL Open Font License 1.1 |
| **Barlow Condensed** | The Barlow Project Authors | SIL Open Font License 1.1 |
| **Inter** | The Inter Project Authors | SIL Open Font License 1.1 |

The full SIL Open Font License 1.1 text is provided in
[`public/fonts/OFL.txt`](public/fonts/OFL.txt).

Source links:

- DSEG: <https://github.com/keshikan/DSEG>
- Barlow: <https://github.com/jpt/barlow>
- Inter: <https://github.com/rsms/inter>

## Model names

Model names are used only to describe compatibility with Hamlib and remain
the property of their respective owners. This project is an independent,
unofficial interface and is not affiliated with, endorsed by, or sponsored by
any manufacturer.

## SSTV

The SSTV codec (`public/sstv.wasm`) is built from the **sstv** Rust crate
v0.3.1 by Tobias Klockau, distributed under the **MIT** licence.

- Source: <https://github.com/unexcellent/sstv>
- Licence: [`public/sstv-LICENSE`](public/sstv-LICENSE)
- WebAssembly wrapper: independent C ABI written for this project; no
  wfweb/GPL code is included.

## DeepRTTY

`public/models/deeprtty.onnx` and its metadata come from the **MIT**-licensed
DeepRTTY project.

- Source: <https://github.com/e04/DeepRTTY>
- Licence: [`public/models/deeprtty-LICENSE`](public/models/deeprtty-LICENSE)

The browser worker and preprocessing in `public/rtty-wf-worker.js` are
independent code written for this project; no wfweb/GPL worker code is used.

## ONNX Runtime Web

`public/ort/` contains ONNX Runtime Web, **MIT** licensed.

- Source: <https://github.com/microsoft/onnxruntime>


## WFWEB / JS8Call (JS8, DeepCW, DeepRTTY)

The JS8 WebAssembly codec (`public/js8/`), the JS8 bridge
(`public/js8-codec.mjs`), the DeepCW worker and the DeepRTTY worker are
derived from **WFWEB**, which is distributed under **GPL-3.0**, and
from **JS8Call**, also **GPL-3.0**.  They are included in this
AGPL-3.0-only application under the GPLv3/AGPLv3 compatibility. The
DeepCW and DeepRTTY model files themselves are MIT-licensed upstream.

- WFWEB: <https://github.com/adecarolis/wfweb> (commit `6c19b3729d7b0f3c3474348afdc0e0b4e0c3ea26`, v0.9.6)
- JS8Call: <https://github.com/js8call/js8call>
- DeepCW model: MIT, see `public/models/deepcw-LICENSE`
- DeepRTTY model: MIT, see `public/models/deeprtty-LICENSE`
- JS8 wasm licence: `public/js8/LICENSE`

The corresponding source of the WFWEB/JS8Call components must be made
available with any distributed binary, as required by the AGPL.


## codec2 / FreeDV / RADE

The headless application integrates radae_nopy (BSD-2-Clause), rade_c
(BSD-2-Clause), and WFWEB FreeDV components (GPL-3.0). Their notices and
source accompany the distributed application.

## FreeDV RADE V1

`public/rade.wasm`, `public/rade.mjs` and `public/rade-modem.js` integrate
the RADE V1 modem from **radae_nopy** (BSD-2-Clause).

- radae_nopy: <https://github.com/peterbmarks/radae_nopy>
- Licence: `public/rade/LICENSE`
- WebAssembly wrapper: WFWEB, GPL-3.0, <https://github.com/adecarolis/wfweb>

RADE uses LPCNet/FARGAN and codec2-related components. Their notices and
source accompany any distribution. The application is AGPL-3.0-only.

## FreeDV RADE V2 / rade_c

`public/rade-v2.mjs` and `public/rade-v2.wasm` implement the RADE V2
modem from **freedv/rade_c**.

- Source: <https://github.com/freedv/rade_c>
- Licence: BSD-2-Clause, see `public/rade-v2/LICENSE`
- WebAssembly wrapper: `public/rade-v2/wfweb_rade_v2_wasm.c`
- Opus/FARGAN/LPCNet: BSD-style, see `public/rade-v2/OPUS-LICENSE`, source
  <https://github.com/xiph/opus>
- Speex resampler: BSD-3-Clause, see `public/rade-v2/SPEEX-LICENSE`, source
  <https://github.com/xiph/speex>
- RADE V2 model weights are compiled into the wasm binary through
  `rade_enc_v2_data.c` / `rade_dec_v2_data.c`.

## Node.js

The Headless AppImage embeds the Node.js runtime (currently 26.13.1) to run
the server without a desktop window. Node.js is distributed under the MIT
licence; its complete licence text is included as `LICENSES.node.txt`.

## FreeDV Reporter / Open-Meteo

FreeDV Reporter and Open-Meteo are external public services accessed over the
network. Their data and availability are not part of the package. No code from
these services is bundled.

## Mercury 1.9.28 (Rhizomatica / HERMES)

Mercury est un modem HF ARQ open source développé par Rhizomatica dans le
cadre du projet HERMES. Le binaire `vendor/mercury/mercury` est distribué
sous **GPL-3.0-or-later**. Le texte de licence est fourni dans
`vendor/mercury/LICENSE`.

- Projet : <https://github.com/Rhizomatica/mercury>
- Version : 1.9.28, commit c336566a
- Source correspondante : <https://github.com/Rhizomatica/mercury/tree/v1.9.28>
- Site : <https://hermes.radio/>

Mercury embarque des composants FreeDV/codec2 (LGPL-2.1), iniparser (MIT),
ffaudio/ffbase (Unlicense) et, dans certaines versions, Hamlib (LGPL-2.1).
Les sources et licences de ces composants sont disponibles dans le dépôt
Mercury ci-dessus.

## WFWEB SSTV worker

- Source: https://github.com/adecarolis/wfweb
- Fichiers: `lib/wfweb-sstv/`
- Licence: GPL-3.0
- Utilisation: recherche VIS/synchro et décodage SSTV en flux côté serveur.
- Le code source correspondant est inclus dans l'archive source du paquet.

## PiRO JS8 decoder

- Source: https://github.com/VK3TR/piro
- Fichiers: `lib/js8-rx/`, `lib/decimator.js`, `lib/resample.js`
- Licence: GPL-3.0
- Utilisation: décodage JS8 côté serveur, dans un Worker.
- Le code source correspondant est inclus dans l'archive source du paquet.
