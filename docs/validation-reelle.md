# Validation réelle sur IC-7300 via le Raspberry Pi

Date : 30 décembre 2026, vers 20:20–20:36 UTC.
Station : IC-7300 connectée au Raspberry Pi, audio PCM2901, flux `ws/audio`.

## Méthode

- Session propriétaire sur l’interface du Pi.
- Audio RX capturé depuis le pont WebSocket du serveur (PCM 48 kHz mono).
- Analyse des tons avec `cw-decoder.js` et décodage avec le Worker
  `cw-deep-worker.js`.
- Aucune émission n’a été effectuée ; PTT resté coupé.
- Le poste a été restauré en 7,177 MHz, PKTLSB, FIL1, AF 1 % après les essais.

## DeepCW

Fréquences balayées : 14,100, 18,110 et 21,150 MHz en CW.

- 14,100 MHz : tons réels à 615, 745, 480 et 500 Hz ; décodage réel partiel
  `EU` sur le signal fort à ~745 Hz.
- 18,110 MHz : ton fort à 615 Hz (filtre 50 Hz, confiance > 19) ; décodage
  réel partiel `Y` pendant le créneau NCDXF de YV5B.
- 18,110 MHz, créneau OH2B : tonalités 480, 615 et 695 Hz décodées
  séparément, aucun texte ; le ton le plus fort de la fenêtre était à
  1 080 Hz.
- Contre-épreuve synthétique : DeepCW décode `OH2B` à 22 WPM et 615 Hz, donc
  la vitesse des beacons NCDXF n’est pas la cause du décodage partiel.

Conclusion : le chemin audio réel et l’inférence DeepCW fonctionnent, mais un
indicatif complet de beacon NCDXF n’a pas encore été obtenu. Les causes
probables sont la propagation, le QRM et le choix du ton ; il faut refaire la
capture avec un créneau de beacon connu et un signal plus propre.

## DeepRTTY

Un spot réel a été testé : **W1AW/0NE, 14,090 MHz, « ARRL 250 RTTY »**,
relevé sur DX Summit à 20:30 UTC. L’audio a été capté en USB et en LSB :

- le décodeur RTTY serveur n’a pas trouvé la paire mark/space (auto-centre
  en échec, texte incohérent) ;
- DeepRTTY n’a produit aucun texte, en inversion normale comme inversée.

Le spot était probablement terminé ou le signal n’était pas un RTTY exploitable.
La validation synthétique en 45,45 Bd / 170 Hz avec QSB reste acquise.

Le RBN a ensuite confirmé des spots RTTY actifs : W4SSF/W4SS à 7,0815 MHz
(45 baud, SNR jusqu’à 32), KC9ELU à 14,0901 MHz et W1AW/0NE à 14,090 MHz.
Tous les skimmers spotteurs étaient nord-américains ; aucun skimmer européen
ne recevait ces RTTY. La capture de W4SSF à 7,0815 MHz en LSB n’a pas été
décodée par le décodeur classique ni par DeepRTTY, en inversion normale ou
inversée : le signal n’est pas exploitable depuis la France à cette heure.

Prochaine opportunité connue : les bulletins numériques W1AW à 23:00 et
02:00 UTC, à vérifier pour le mode RTTY et la bande. Il faut soit un créneau
RTTY actif reçu en Europe, soit un essai assisté par l’opérateur.


## Suite

- Capturer un créneau NCDXF complet sur un ton et une bande où le beacon est
  clairement reçu.
- Trouver un signal RTTY réel ou organiser un essai local autorisé.
- Compléter la campagne transversale (CAT, PTT, audio, JS8, RADE, SSTV,
  Mercury) avec l’opérateur.
