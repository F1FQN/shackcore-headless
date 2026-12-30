# RTTY — implémentation et vérifications

## Standard retenu

- AFSK, 45,45 bauds, shift 170 Hz.
- Mark/space normalisés 2125/2295 Hz.
- Baudot/ITA2 5 bits, LSB-first, 1 start, 5 data, 1,5 stop.
- Décodeur à fenêtre glissante de 10 ms, pas de 2 ms, pour séparer les deux
  tons alors qu'un bloc de 4 ms ne le permettrait pas.
- Émission audio AFSK générée dans le navigateur, PTT serveur, sortie TX codec USB.
- Filtre par défaut : **FIL1 (500 Hz)**, adapté au shift de 170 Hz. FIL2 (250 Hz) peut aider sur un signal fort ; FIL3 (50 Hz) est trop étroit pour le RTTY AFSK. Pour les shifts étendus, FIL1 est élargi automatiquement à `shift + max(200, 2 × baud)` Hz (par exemple 1 450 Hz en 300 Bd / 850 Hz).

## USB et LSB

La demande initiale « RTTY en USB sur toutes les bandes » n'est pas une règle
universelle. L'USB AFSK est utilisable sur toutes les bandes, mais la
convention classique est LSB sous 10 MHz et USB au-dessus (IARU Région 1), et
les États-Unis utilisent couramment LSB. L'application propose donc USB par
défaut et un sélecteur LSB.

## Fréquences d'appel

| Bande | kHz | Remarque |
|---|---:|---|
| 160 m | 1807 | segment numérique |
| 80 m | 3590 | RTTY/Data DX (ARRL) |
| 60 m | 5354,5 | canal médian, pas d'appel RTTY dédié |
| 40 m | 7040 | RTTY/Data DX (ARRL) |
| 30 m | 10140 | segment RTTY 10,130–10,140 |
| 20 m | 14080 | segment RTTY 14,070–14,095 |
| 17 m | 18100 | segment RTTY 18,100–18,105 |
| 15 m | 21080 | segment RTTY/Data 21,070–21,110 |
| 12 m | 24920 | segment RTTY 24,920–24,925 |
| 10 m | 28080 | segment RTTY 28,070–28,150 |
| 6 m | 50300 | segment tous modes 50,3–50,6 |

Sources : plan de bandes ARRL, plan IARU Région 1, listes de fréquences
RTTY/PSK usuelles. Les fréquences sont appliquées comme fréquence d'accord
(dial) AFSK, sans compensation de ton.

## Extension 1.0.44 — bauds et shifts

- Débits sélectionnables : 45,45, 50, 75, 100, 110, 150, 200 et 300 Bd.
- Shifts sélectionnables : 170, 200, 425 et 850 Hz.
- Le centre audio reste réglable séparément (800, 1085, 1585, 2085 ou 2210 Hz) ;
  mark et space sont calculés à `centre ± shift/2`.
- Le décodeur classique, le second décodeur, le serveur et l'émetteur AFSK
  utilisent le débit et le shift choisis.
- DeepRTTY reste réservé au standard 45,45 Bd / 170 Hz ; hors standard, le
  décodeur classique et le second décodeur restent actifs.
- Les facteurs de fenêtre du décodeur classique ont été ajustés par débit
  (`45,45: 0,34`, `50: 0,44`, `75: 0,48`, `100: 0,34`, `110: 0,32`,
  `150: 0,44`, `200: 0,36`, `300: 0,48`). Le Goertzel utilise la fréquence
  exacte au lieu d'un bin arrondi, ce qui rend le décodage stable sur les
  cinq centres.
- Le choix VITESSE/SHIFT, comme le centre et le profil RTTY, est mémorisé
  séparément pour le propriétaire et le SWL.
- Tests : combinaisons étendues sur les cinq centres, les deux polarités et
  les cinq profils, plus contrôle du décodeur serveur et du changement à chaud.

## Finition DeepRTTY — inversion USB/LSB

Le modèle DeepRTTY attend une chronologie mark-bas après translation du
signal. Le mark audio est haut en USB et bas en LSB : l’inversion du worker
doit donc être active en **USB** et inactive en **LSB**. Une validation
synthétique en 45,45 Bd / 170 Hz, avec QSB lent et bruit, décode
`CQ TEST DE F1FQN` avec cette configuration ; l’essai sur l’IC-7300 réel
reste à faire. La correction est couverte par un test de non-régression.

## Inspiration PiRO

PiRO fournit un décodeur RTTY serveur (Goertzel, fenêtre glissante, UART
Baudot) mais pas d'émission. Notre décodeur et notre encodeur sont écrits
indépendamment, en conservant les principes : séparation mark/space par
Goertzel, échantillonnage UART, table ITA2 et inversion de polarité.

## Auto-centrage RTTY

Le bouton AUTO de la jauge applique le même principe que le CW : corrections
par pas de 10 Hz, controle du sens sur la premiere correction, arret au
centrage (ecart <= 25 Hz), perte de signal, emission, changement de bande ou
de cote, et limite de 20 corrections. Le decodeur reste cale sur la paire
normalisee (centre ± shift/2) ; l'auto-centrage agit sur le VFO.

## Corrections v2.53

- Le changement de mode utilise désormais une largeur valide pour le mode
  cible (CW 500 Hz, USB 2400 Hz) au lieu de réutiliser la largeur du mode
  précédent, qui pouvait faire échouer silencieusement la commande CAT.
- Le basculement automatique USB→LSB sous 10 MHz est désactivé pour le RTTY
  et pour ses QSY (bande, jauge, AUTO) : l'USB reste actif sur toutes les
  bandes. Le LSB reste sélectionnable manuellement.

## Cote par defaut (v2.54)

Le cote suit desormais la frequence d'appel de la bande :

- LSB pour les frequences inferieures a 10 MHz ;
- USB a partir de 10 MHz.

Le selecteur USB/LSB reste manuel. Les QSY de bande et l'ouverture de la
fenetre appliquent cette regle ; le basculement automatique serveur USB->LSB
reste desactive pour le RTTY afin que le choix de la fenetre soit respecte.
