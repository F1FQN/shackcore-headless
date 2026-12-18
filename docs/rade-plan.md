# FreeDV RADE V1

## Source

Le modem RADE V1 est `radae_nopy`, compilé en WebAssembly par WFWEB :

- `public/rade.wasm` ;
- `public/rade.mjs` ;
- `public/rade-modem.js` (wrapper WFWEB, GPL-3.0) ;
- `public/rade/LICENSE` (radae_nopy BSD-2-Clause).

L’application est AGPL-3.0-only. Le code source amont et les scripts de
compilation doivent accompagner toute distribution.

- radae_nopy : https://github.com/peterbmarks/radae_nopy
- WFWEB : https://github.com/adecarolis/wfweb (commit
  `6c19b3729d7b0f3c3474348afdc0e0b4e0c3ea26`)

## Chaîne audio

- RX : CODEC USB → AudioWorklet → `RadeModem.processRx()` → `rxSpeech`
  → casque/sortie PC ;
- TX : micro PC → `RadeModem.processTx()` → `txReady` → sortie TX codec USB ;
- PTT : `setPtt()` ; l’EOO est généré à la relâche du PTT ;
- le chemin audio brut est déconnecté pendant RADE.

## Limites

- le modem est encore traité sur le thread principal ;
- validation sur l’IC-7300 réel à faire ;
- le taux d’échantillonnage RX/TX doit être cohérent ;
- l’EOO est émis après le dernier bloc vocal, avec une attente adaptée.

## Spectromètres

La fenêtre RADEv1 affiche deux spectromètres étalonnés (micro TX 0–8 kHz et
bande reçue RX 0–4 kHz, repères RADE V1 750–2200 Hz). Voir
[`rade-spectrum.md`](rade-spectrum.md) pour l'étalonnage, les seuils
d'acceptation et les vérifications.
