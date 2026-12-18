# Spectromètres de la fenêtre RADEv1

La fenêtre **FreeDV RADEv1** comporte deux spectromètres placés dans l'espace
libre entre les gains audio et les boutons d'action :

![Spectromètres de la fenêtre RADEv1](rade-spectra.png)

*Banc de test : échantillon RADE V1 officiel injecté dans la voie RX. Le même
signal alimente le micro factice, d'où le niveau « FORT » côté TX ; en
exploitation, le panneau micro reflète la parole et non le signal reçu.*

| Panneau | Source | Bande affichée | Rôle |
|---|---|---|---|
| **SPECTRE MICRO · TX** | micro du PC, après le gain d'entrée | 0–8 kHz | vérifier le niveau et la bande de la voix avant l'encodeur LPCNet/FARGAN |
| **BANDE REÇUE · RX** | audio SSB démodulé du CODEC USB, après le gain d'entrée | 0–4 kHz | vérifier l'occupation de la bande RADE et la qualité de réception |

Les deux panneaux restent visibles quand RADE est inactif : le spectre RX sert
alors à régler le poste et à repérer un signal RADE avant de cliquer sur
**ACTIVER RADE**. Les analyseurs sont branchés sur les nœuds d'entrée audio
(`inputGainNode`), donc ils continuent de fonctionner lorsque la chaîne RADE
déconnecte le chemin audio brut.

## Références techniques

- **FreeDV-036**, *Radio Autoencoder (RADE) — Introduction and Operator
  Guide*, David Rowe VK5DGR, 29/11/2026 :
  <https://github.com/drowe67/radae/blob/main/doc/rade_intro_waveform.pdf>
- Page officielle RADE : <https://freedv.org/radio-autoencoder/>
- Implémentation C `rade_c`, `src/rade_dsp.h` :
  <https://github.com/freedv/rade_c>
- FreeDV GUI, `src/config/FilterConfiguration.cpp` : cible du leveler micro
  **-26 LUFS** (et non -23 LUFS, pour garder de la marge avant le limiteur).

### Forme d'onde RADE V1

| Grandeur | Valeur | Source |
|---|---|---|
| Porteuses OFDM | 30, dont les pilotes | FreeDV-036, rade_dsp.h |
| Espacement des porteuses | 50 Hz | rade_dsp.h (`RADE_FS` 8000, `RADE_M` 160) |
| Bande des porteuses | **750 à 2200 Hz** | première porteuse 750 Hz, 30 × 50 Hz |
| Centre nominal | **1475 Hz** | milieu de la bande |
| Largeur entre porteuses extrêmes | 1450 Hz | 2200 − 750 |
| Bande à 99 % de puissance | **2000 Hz** (typique, filtre SSB du poste) | FreeDV-036, tableau 1 |
| PAPR | 4,5 dB | FreeDV-036 |
| Latence algorithmique | 120 ms | FreeDV-036 |
| Décalage de fréquence | **±50 Hz** | FreeDV-036 |
| SNR minimal utile | **-3 dB** AWGN / **0 dB** en fading | FreeDV-036 |
| Parole | 8 kHz de bande, 16 kHz d'échantillonnage ; modem 8 kHz | rade_dsp.h |

Le spectre RX affiché est un spectre **audio basse fréquence** (0–4 kHz), pas
un spectre RF : le poste a déjà transposé le signal en audio SSB. La bande
RADE y apparaît donc à sa position dans le canal SSB, entre 750 et 2200 Hz.
La largeur à 99 % de puissance (2000 Hz) inclut les flancs du filtre SSB du
poste ; elle n'est pas dessinée comme une limite stricte.

### Micro et codage

FreeDV règle le leveler du micro sur **-26 LUFS**, ce qui laisse de la marge
avant le limiteur (-1,5 dBFS dans FreeDV GUI). Pour une parole, -26 LUFS
correspond à environ **-23 dBFS RMS**. Le spectromètre micro affiche :

- le **RMS** et la **crête** en dBFS (0 dBFS = sinusoïde pleine échelle) ;
- une bande voix utile **300–3400 Hz** ombrée ;
- un verdict : `NIVEAU OPTIMAL` entre -28 et -18 dBFS RMS, `NIVEAU FORT`
  au-dessus de -18, `NIVEAU TRÈS FORT` au-dessus de -10, `NIVEAU FAIBLE`
  entre -38 et -28, `NIVEAU TRÈS FAIBLE` en dessous, `SURCHARGE` si la crête
  atteint -0,5 dBFS.

La bande complète 0–8 kHz est affichée parce que l'encodeur RADE travaille en
16 kHz (8 kHz de bande) ; la zone 300–3400 Hz reste la bande d'intelligibilité
à surveiller en priorité.

## Étalonnage

Le calcul est fait en JavaScript (`public/rade-spectrum.js`) à partir des
échantillons temporels des analyseurs, avec une FFT radix-2 et une fenêtre de
Hann :

| Panneau | Taille FFT | Résolution | Échelle |
|---|---|---|---|
| Micro | 2048 points à la fréquence du contexte (48 kHz) | 23,4 Hz/bin | 0–8 kHz, 0 à -100 dBFS |
| Réception | 4096 points | 11,7 Hz/bin | 0–4 kHz, 0 à -100 dBFS |

Conventions :

- **0 dBFS = sinusoïde pleine échelle** centrée sur un bin. La normalisation
  par la somme de la fenêtre donne 0 dBFS au sommet d'une sinusoïde pleine
  échelle et -3,01 dBFS pour son RMS.
- La puissance intégrée sur une bande est normalisée par la puissance de la
  fenêtre (`2·Σ|X|² / (N·Σw²)`), de sorte que l'intégrale du spectre reproduit
  le niveau RMS du signal.
- La courbe est lissée (attaque rapide, retombée lente) ; la crête maintenue
  décroît de 0,9 dB par trame. Rafraîchissement : 10 images/s.
- Le **S/B** affiché quand le modem n'est pas synchronisé est une estimation
  spectrale : énergie de 750–2200 Hz comparée au plancher de bruit mesuré
  hors bande (100–700 Hz et 2300–3900 Hz). Ce n'est **pas** le SNR 3 kHz du
  modem ; il ne remplace pas la valeur `SNR` de l'état RADE.

## Verdicts de réception

| Condition | Verdict | Couleur |
|---|---|---|
| RADE actif, sync, SNR ≥ +6 dB | `SNR CONFORTABLE` | vert |
| RADE actif, sync, -3 dB ≤ SNR < +6 dB | `SNR LIMITE` | ambre |
| RADE actif, sync, SNR < -3 dB | `SOUS LE SEUIL SNR` | rouge |
| RADE actif, sync, \|offset\| > 50 Hz | `DÉCALAGE HORS ±50 Hz` | rouge |
| RADE actif, pas de sync, signal dans la bande | `SIGNAL RADE · SYNC…` | ambre |
| RADE actif, pas de sync, pas de signal | `AUCUN SIGNAL RADE` | gris |
| RADE inactif | `RADE INACTIF` | gris |

Le décalage affiché dans le pied du panneau (`Δ … Hz`) est celui estimé par
le modem (`rade_freq_offset`). La plage d'acquisition RADE V1 est de ±50 Hz.

## Vérifications effectuées

### Banc de calibration (Node)

`node --test test/rade-spectrum.test.js` vérifie :

- les constantes de la forme d'onde (30 × 50 Hz, 750–2200 Hz, ±50 Hz,
  -3 dB, PAPR 4,5 dB, 120 ms, -26 LUFS) ;
- qu'une sinusoïde pleine échelle centrée sur un bin lit **0,00 dBFS** au
  sommet et **-3,01 dBFS** en RMS, avec toute son énergie dans 750–2200 Hz ;
- qu'une sinusoïde à -20 dB de crête lit **-23,01 dBFS** RMS ;
- la réjection hors bande (ton à 3 kHz : < -80 dBFS dans 750–2200 Hz) ;
- les seuils des verdicts micro et réception.

### Banc de bout en bout (navigateur)

Avec un fichier de capture factice Chrome (`--use-file-for-fake-audio-capture`)
contenant une sinusoïde 1 kHz à **-23,0 dBFS RMS**, la fenêtre affiche
`-23.0 dBFS` et `NIVEAU OPTIMAL` : l'étalonnage absolu est conservé de
l'entrée audio jusqu'au panneau.

Avec l'échantillon RADE V1 officiel `wav/all_radev1.wav` (rééchantillonné à
48 kHz) injecté dans la voie RX :

| Mesure | Décodeur C de référence | Fenêtre RADEv1 |
|---|---|---|
| Sync | OUI | OUI |
| SNR | 34,8 dB | +35,0 dB |
| Décalage | +0,09 Hz | +0,0 Hz |
| Spectre RX | bande plate 750–2200 Hz | bande plate 750–2200 Hz, verdict `SNR CONFORTABLE` |

Le spectre RX montre bien la forme attendue : plateau entre 750 et 2200 Hz,
retombée hors bande, sans dépasser le filtre SSB du poste.

## Utilisation

1. Ouvrir **RADEv1** depuis la grille des modes.
2. Régler le micro : parler normalement, viser `NIVEAU OPTIMAL` (vert) et une
   crête sous -6 dBFS. Le potentiomètre **GAIN MIC** et le gain d'entrée audio
   agissent sur le spectre.
3. Régler le poste : le signal RADE doit remplir la zone ombrée
   `RADE V1 750–2200 Hz`. Un signal décalé ou tronqué se voit immédiatement.
4. Cliquer sur **ACTIVER RADE** : le modem affiche `SYNC`, le SNR et l'offset ;
   le panneau RX reprend ces valeurs et les confronte aux seuils.
5. Si le verdict est `DÉCALAGE HORS ±50 Hz`, affiner la fréquence du VFO ; si
   c'est `SNR LIMITE`, le décodage reste possible jusqu'à -3 dB mais se dégrade.

## Limites

- Le spectre RX est un spectre audio après le filtre SSB du poste ; il ne
  remplace pas un analyseur RF pour vérifier les émissions hors bande.
- Le S/B spectral est indicatif et dépend du plancher de bruit ; seul le SNR
  du modem est la mesure de référence (bande de bruit 3 kHz).
- La cible -26 LUFS est une approximation en dBFS RMS : la mesure LUFS
  officielle utilise une pondération K et un gating que le navigateur ne
  calcule pas ici.
- Le spectre micro montre le signal **après** le gain d'entrée du navigateur,
  pas après le gain micro CAT du poste.
