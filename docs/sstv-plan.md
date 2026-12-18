# SSTV — implémentation

## Standards

Modes implémentés : Martin M1/M2, Robot 36/R72, PD-90/120/180.

- VIS automatique (codes standards).
- 1200 Hz sync, 1500 Hz noir, 2300 Hz blanc.
- Encodage des lignes et canaux GBR/YUV selon le mode.
- Démodulation FM par transformée de Hilbert et détection VIS.
- Décodage de l'image après réception ; pas de correction de slant.
- Émission AFSK via le CODEC USB, PTT serveur.
- Fréquences d'appel SSTV usuelles par bande, côté LSB < 10 MHz / USB >= 10 MHz.

## Portée

Le projet PiRO fournit 25 modes et un portage de slowrx. Notre code est
indépendant et se limite aux modes ci-dessus ; il ne copie ni le code PiRO
(AGPL) ni le portage slowrx. Les paramètres de modes sont les constantes
publiques des spécifications SSTV.

## Limites

- Pas de correction de slant ni de poursuite de synchronisation avancée.
- Pas d'identifiant FSK/CW après l'image.
- Pas d'incrustation automatique de l'indicatif.
- PD-180 est décodable mais refusé à l'émission au-delà de la limite PTT.
- Validation sur l'IC-7300 réel encore à faire.

## Codec 18 modes (v2.56)

Le codec principal est désormais la crate MIT `unexcellent/sstv` v0.3.1,
compilée en WebAssembly (43 Ko) avec un wrapper C ABI indépendant.

- 18 modes encodage/décodage.
- VIS, synchronisation et reprise de timing gérées par la crate.
- Le wrapper est entièrement bufferisé : décodage d'une image après silence
  ou fin de réception, encodage de l'image préparée.
- `public/sstv-LICENSE` conserve la licence MIT.
- L'ancien codec JavaScript reste un secours à 7 modes si le WASM ne charge
  pas.
