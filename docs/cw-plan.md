# CW — décision d’implémentation

## Choix retenu

L’application est sous **AGPL-3.0-only**. Après comparaison de WFWEB et de
PiRO, le décodage du **texte** CW repose sur un seul moteur : **DeepCW**
(CNN+CTC ONNX), celui que WFWEB utilise comme décodeur principal.

- **DeepCW** : seul producteur du texte décodé ;
- **Goertzel local** : conservé uniquement comme analyseur de tonalité pour
  la jauge d’accord, l’AFC et l’estimation WPM ;
- **ggmorse** : retiré, pour éviter les replis silencieux et les divergences
  de texte entre moteurs ;
- aucun autre décodeur de texte n’est branché sur le flux RX.

## Pourquoi DeepCW

DeepCW est entraîné sur du vrai CW et résiste mieux au bruit, aux QSB et aux
variations de manipulation qu’un détecteur de seuil. Il utilise une fenêtre
glissante : les caractères récents sont affichés en attente et les mots
stabilisés sont validés par position sur la ligne de temps audio.

## Chaîne audio

1. `cw-worklet.js` prélève l’audio RX à la fréquence du contexte Web Audio.
2. Le flux est rééchantillonné à **3 200 Hz** pour DeepCW.
3. Le worker `cw-deep-worker.js` charge le modèle et le runtime ONNX.
4. Une inférence est lancée toutes les 250 ms environ.
5. Le texte validé et le texte en attente sont affichés dans la fenêtre CW.

Le worker est arrêté à la fermeture de la fenêtre CW.

## Analyseur Goertzel local

`public/cw-decoder.js` reste chargé pour :

- détecter la tonalité CW ;
- alimenter la jauge d’accord ;
- estimer le pitch et la vitesse ;
- guider l’AUTO-centrage du VFO.

Ses callbacks de caractères ne sont plus utilisés : il ne peut pas injecter
de texte concurrent dans la copie DeepCW.

## Multi-signaux — exploration à deux canaux

La fenêtre CW propose une première exploration multi-signaux, activable par
**MULTI** :

- l’analyseur Goertzel expose jusqu’à quatre pics de tonalité dans la bande
  300–1200 Hz ;
- **SCAN** choisit le pic le plus fort situé à au moins 80 Hz du signal
  principal, avec une confiance minimale ; le 2e ton peut aussi être saisi
  entre 400 et 1200 Hz ;
- un second Worker DeepCW décode le signal filtré par un passe-bande centré
  sur ce 2e ton ;
- les deux textes sont affichés séparément.

Version exploratoire : deux canaux, pas de suivi automatique continu, et le
modèle DeepCW attend un ton dans sa bande 400–1200 Hz. Le coût mémoire est
celui d’un second modèle DeepCW.

## Limites

- DeepCW doit être téléchargé au premier usage (environ 27 Mo avec le
  runtime ONNX) ;
- le décodage dépend de la qualité audio RX et du niveau ;
- aucun repli textuel automatique n’est effectué si DeepCW échoue : l’état
  `DEEPCW INDISPONIBLE` est affiché et le décodage est arrêté ;
- l’émission CW utilise le keyer interne du IC-7300 via Hamlib, pas le
  décodeur ;
- la version multi-signaux est limitée à deux canaux et à une sélection du
  second ton par SCAN ou saisie manuelle, sans suivi automatique continu.
