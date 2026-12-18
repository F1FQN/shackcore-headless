# JS8 : intégration et licences

## Source du codec

Le codec JS8 est le code C++ de **JS8Call**, compilé en WebAssembly par
**WFWEB** (`resources/web-standalone/wasm/js8.wasm` et `js8.mjs`). Le
wrapper navigateur `public/js8-codec.mjs` vient de WFWEB
(`resources/web-shared/js8.mjs`).

- JS8Call : GPL-3.0
- WFWEB : GPL-3.0
- Application : AGPL-3.0-only

Le code source correspondant doit être fourni avec toute distribution,
conformément à l'AGPL. Voir `public/js8/LICENSE`, `THIRD_PARTY_NOTICES.md`
et les dépôts :

- <https://github.com/js8call/js8call>
- <https://github.com/adecarolis/wfweb>, commit `6c19b3729d7b0f3c3474348afdc0e0b4e0c3ea26` (v0.9.6)

## Architecture

- `public/js8-codec.mjs` : chargement du module, `pack`, `encode`,
  `synthesize`, décodeur.
- `public/js8/js8.wasm` et `public/js8/js8.mjs` : codec JS8Call.
- `public/app.js` : fenêtre JS8, réception sur créneaux UTC, file TX,
  PTT et audio.
- `public/index.html` / `public/styles.css` : interface JS8.

## Limites connues

- Pas encore de gestion complète des QSO, relais, ACK automatiques, HB
  automatiques ni de regroupement multi-trames comme JS8Call.
- L'émission démarre sur le créneau UTC suivant ; la préparation audio peut
  ajouter quelques dizaines de millisecondes.
- Validation sur l'IC-7300 réel à effectuer.
