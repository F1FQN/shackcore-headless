# ShackCore

**Pilotage CAT, audio USB et modes numériques pour les émetteurs compatibles Hamlib, sans fenêtre d’application.**

ShackCore est un serveur autonome : l’AppImage démarre le serveur, la configuration initiale se fait dans le terminal, puis l’interface est utilisée depuis un navigateur. Aucune fenêtre d’application n’est ouverte.

- **Conception** : Patrick F1FQN
- **Bugs et suggestions** : radio.f1fqn@gmail.com
- **Version documentée** : 1.0.49
- **Licence** : AGPL-3.0-only


**Version LINUX** — application prévue pour Linux x86_64.

## Fonctionnalités

- pilotage CAT par Hamlib / `rigctld` et port USB CI-V ;
- interface navigateur complète : VFO A/B, fréquence, pas, filtres, mémoires, PTT ;
- S-mètre, puissance, TOS, ALC, compression et scope RF réel de l’IC-7300 ;
- audio USB reçu et émission par le CODEC USB, avec sélection des périphériques ;
- CW, RTTY, SSTV, JS8, Mercury 1.9.28, FreeDV RADE V1/V2 et FreeDV Reporter ;
- RADE V1/V2 : fréquence d’appel de la bande à la sélection, voyants LSB/USB/DATA/RADEx, largeur de filtre conservée ;
- tous les modes intégrés à l’écran principal avec le scope RF d’origine, affichage compact, grille VFO 100 Hz (10 Hz avec RIT/XIT), voyants AGC F/M/S et AIDE complète en cinq langues ;
- enregistreur audio MP3 mono, y compris le décodage RADE ;
- diffusion d’un fichier WAV ou MP3 en émission, avec bouton STOP ;
- sauvegarde automatique et galerie des images SSTV reçues dans un dossier serveur ;
- configuration terminal entièrement en anglais ;
- interface en cinq langues (FR, EN, ES, IT, PT), choisie à la première installation ou dans les réglages ;
- validation USB/CAT avant démarrage, avec libération forcée du port série ;
- serveur lancé en arrière-plan et retour immédiat au prompt ;
- HTTPS auto-signé pour l’audio depuis une adresse réseau ;
- aucune configuration personnelle embarquée dans l’AppImage.
- version check au lancement, consentement réversible et informations de station chiffrées ;

## Postes pris en charge

| Modèle | ID Hamlib | CI-V usine |
|---|---:|---:|
| IC-7800 | 3056 | `6Ah` |
| IC-7200 | 3061 | `76h` |
| IC-7700 | 3062 | `74h` |
| IC-7600 | 3063 | `7Ah` |
| IC-7410 | 3067 | `80h` |
| IC-7100 | 3070 | `88h` |
| IC-7300 | 3073 | `94h` |
| IC-7850/7851 | 3075 | `8Eh` |
| IC-7610 | 3078 | `98h` |
| IC-9700 | 3081 | `A2h` |
| IC-705 | 3085 | `A4h` |
| IC-7300 MK2 | 3094 | `B6h` |

L’adresse CI-V usine diffère donc selon le modèle : seul l’IC-7300 est à
`94h`. L’adresse réellement programmable dans le menu CI-V du poste prime ;
si elle a été changée (par exemple un IC-7851 réglé sur `94h`), utilisez
cette valeur lors de la configuration.

## Prérequis

- Linux x86_64 ;
- Hamlib installé (`rigctl`, `rigctld`) ;
- PulseAudio/PipeWire avec `parec` et `pacat` pour l’audio distant ;
- câble USB vers le poste ;
- utilisateur membre du groupe `dialout` ;
- terminal interactif pour la première configuration.

```bash
sudo apt update
sudo apt install libhamlib-utils
sudo usermod -aG dialout "$USER"
```

Déconnecter puis reconnecter la session après l’ajout au groupe `dialout`.

## Installation

```bash
unzip ShackCore_Headless_1.0.49.zip
cd ShackCore_Headless_1.0.49
chmod +x ShackCore_Headless_1.0.49 ShackCore_Headless_1.0.49.AppImage
./ShackCore_Headless_1.0.49
```

Un double-clic sur l’AppImage ouvre automatiquement une fenêtre de terminal.
Le premier lancement y demande le profil de l’opérateur ; si la validation
USB/CAT échoue, le terminal reste ouvert avec le message d’erreur.

Le lanceur `ShackCore_Headless_1.0.49` force le mode sans FUSE : il fonctionne sur toutes les distributions Linux x86_64, même si `libfuse2` est absent. L’AppImage reste utilisable directement sur les systèmes où FUSE est présent.

Si un lancement direct de l’AppImage est préféré :

```bash
APPIMAGE_EXTRACT_AND_RUN=1 ./ShackCore_Headless_1.0.49.AppImage
```

Le runtime Node.js est inclus dans l’AppImage : aucune installation Node n’est nécessaire.

## Première configuration

Le script demande en anglais :

```text
Model
CI-V address (hex)
Callsign
Name or Surname
Country
Timezone
QRA locator
USB port
```

L’adresse CI-V est proposée avec la valeur usine du modèle choisi (et avec la
valeur déjà validée si le profil est repris) ; elle reste modifiable en
hexadécimal, de `01` à `DF`.

La vitesse série est **fixée à 115200 bauds** pour le waterfall et n’est pas demandée.

Les listes se parcourent avec **↑ / ↓** puis **Entrée**. Le fuseau horaire peut être filtré en tapant quelques lettres.

Après la saisie :

1. un récapitulatif complet est affiché ;
2. le script propose **Yes, continue** ou **No, start over** ;
3. le port série est libéré (ancien serveur, `rigctld` ou processus qui garde `/dev/ttyUSBx`) ;
4. la liaison USB/CAT est testée avec `rigctl` ;
5. la configuration n’est enregistrée qu’après validation.

En cas d’échec, le menu propose de réessayer, changer de port, reprendre toute la configuration ou quitter.

## Réveil du transceiver au lancement

Si l’IC-7300 est alimenté mais en veille, le test USB/CAT du lanceur commence par écrire directement la trame CI-V `18 01` sur le port série, sans passer par l’ouverture Hamlib qui échoue quand le poste est complètement en veille. Il attend 4,5 secondes la disponibilité du CI-V, puis refait le test. En cas d’échec, la séquence du bouton POWER est rejouée automatiquement.

## Démarrage en arrière-plan

Après validation, ShackCore installe son runtime dans le dossier de données, démarre le serveur détaché et rend le prompt :

```text
OK: ShackCore started in the background.
    PID       : 12345
    Interface : http://127.0.0.1:7300/
    Network   : http://192.168.69.10:7300/
    Audio LAN : https://192.168.69.10:7388/
    Stop      : ShackCore_Headless_1.0.49.AppImage --stop

You can close this window. The server continues in the background.
```

La fenêtre du terminal peut être fermée : le serveur continue.

## Dépannage : « the server did not start »

Si le lanceur affiche `FAILED: the server did not start` alors que
`server.log` contient le bandeau, `[CAT] Données CAT lues` puis
`[SIGTERM] arrêt…`, le serveur a bien démarré : il a été arrêté par le lanceur
parce que sa sonde locale (`http://127.0.0.1:7300/api/health`) n’a pas reçu de
réponse.

Le message d’échec indique désormais la dernière réponse de la sonde
(par exemple `ECONNREFUSED`, `HTTP 200, version 1.0.47` ou `timeout`) ainsi que
l’adresse d’écoute demandée. `SHACKCORE_DEBUG=1` ajoute le détail de chaque
changement de réponse et les adresses réellement sondées.

Regardez aussi la ligne `Interface` du journal :

- `http://127.0.0.1:7300` : le serveur écoute correctement en local ;
- `http://<nom-de-machine>:7300` (par exemple `http://ms-7c56:7300`) : le
  serveur a été lié au nom d’hôte. C’est le cas lorsque le shell exporte la
  variable générique `HOST` avec le nom de la machine, ce que fait `zsh` par
  défaut. Le lanceur ignore désormais cette valeur et écoute sur `0.0.0.0`.

Sur une version antérieure à la 1.0.49, contournez le problème avec :

```bash
env -u HOST ./ShackCore_Headless_1.0.48.AppImage
# ou, si vous avez volontairement choisi une adresse d’écoute :
HOST=0.0.0.0 ./ShackCore_Headless_1.0.48.AppImage
```

## Accès navigateur et HTTPS

En local :

```text
http://127.0.0.1:7300/
```

Depuis le réseau :

```text
http://192.168.69.10:7300/
```

Cette adresse est redirigée vers :

```text
https://192.168.69.10:7388/
```

Le certificat est auto-signé. Accepter une fois l’avertissement du navigateur — **Avancé → Continuer**.

Le HTTPS est indispensable pour que le navigateur autorise :

- la demande d’autorisation du microphone ;
- la liste des périphériques d’entrée et de sortie ;
- la sélection d’un casque ou d’un CODEC USB.

Un accès en `http://` sur une adresse IP non locale ne permet ni l’audio ni la liste des périphériques.

## Audio USB

1. Ouvrir `https://<IP>:7388/` sur le PC relié au poste (ou `http://127.0.0.1:7300/`).
2. Cliquer **ACTIVER L’AUDIO** et autoriser le microphone.
3. Ouvrir **MENU → AUDIO**.
4. Sélectionner le CODEC USB en **entrée RX** et en **sortie TX**.
5. Sélectionner le casque du PC en **sortie d’écoute**.
6. Tester avec **TEST 1 kHz**.

L’audio radio est capturé côté serveur et restitué par le navigateur. Depuis un autre PC, le navigateur utilise ses propres périphériques (micro-casque, micro et haut-parleur internes, Android). Le CODEC radio reste branché sur le PC serveur : ShackCore transporte l’audio radio par un pont WebSocket serveur ↔ navigateur, avec `parec`/`pacat`. Sélectionnez le casque ou les haut-parleurs locaux dans **AUDIO** ; le PTT et l’audio fonctionnent à distance. Le serveur doit avoir `parec` et `pacat` (PipeWire/PulseAudio) et le CODEC USB comme source/sortie audio.

## Fichiers et arborescence

```text
~/.config/shackcore-headless/
├── config.json          profil et réglages
├── server.pid           PID du serveur en arrière-plan
├── server.log           journal du serveur
└── tls/
    ├── shackcore-cert.pem
    ├── shackcore-key.pem
    └── lan-ip

~/.local/share/shackcore-headless/runtime/
├── .version             version + empreinte du runtime
├── node                 runtime Node.js copié
└── app/                 serveur, bibliothèques et interface web

~/ShackCore/              médias (racine par défaut)
├── SSTV/rx              images SSTV reçues et galerie
├── SSTV/tx              images SSTV préparées pour l’émission
├── RADE/rx, RADE/tx     réservés aux médias RADE
├── CQ/tx                bibliothèque CQ et CQ vocaux
├── RECORDER/rx          enregistrements MP3
└── DIFFUSION/tx         fichiers audio de diffusion
```

Ces chemins suivent `XDG_CONFIG_HOME` et `XDG_DATA_HOME` lorsqu’ils sont définis.
La racine des médias vaut `~/ShackCore` par défaut ; elle peut être changée par
`SHACKCORE_MEDIA_DIR` ou par `mediaRoot` dans `config.json`.

Au démarrage, les anciens `~/Images/ShackCore-SSTV` (ou `~/Pictures/...`) et
`public/cq` sont recopiés une fois dans la nouvelle racine. Un CQ vocal encore
présent dans l’IndexedDB du navigateur est envoyé vers `CQ/tx` à la première
reconnexion du propriétaire. Les enregistrements MP3 déjà sauvegardés par le
navigateur peuvent être importés depuis **Réglages → MÉDIAS**.

Mode clé USB : placer l’AppImage dans un dossier nommé `ShackCore`, ou créer un
fichier `ShackCore.portable` à côté de l’AppImage. La configuration, les médias et
le runtime sont alors stockés dans ce dossier, ce qui rend l’installation
portable ; la configuration de l’installation précédente est recopiée au premier
lancement.

Variables utiles :

| Variable | Rôle |
|---|---|
| `SHACKCORE_PORT` | port HTTP, 7300 par défaut |
| `SHACKCORE_HTTPS_PORT` | port HTTPS, 7388 par défaut |
| `SHACKCORE_DATA_DIR` | dossier de configuration |
| `SHACKCORE_CONFIG` | chemin exact de `config.json` |
| `SHACKCORE_MEDIA_DIR` | racine des médias, `~/ShackCore` par défaut |
| `SHACKCORE_SSTV_DIR` | ancien dossier SSTV, utilisé uniquement comme source de migration |
| `SHACKCORE_PORTABLE_DIR` | force le dossier de profil portable |
| `SHACKCORE_PORTABLE` | `1` force le mode portable |
| `SHACKCORE_RUNTIME_DIR` | dossier du runtime extrait |
| `SHACKCORE_DEBUG` | `1` : détaille dans le lanceur l’adresse d’écoute, la sonde de santé et ses réponses |
| `SHACKCORE_HOST` | adresse d’écoute, `0.0.0.0` par défaut (une adresse IP, `localhost` ou un nom d’hôte) |
| `HOST` | ancien nom conservé : accepté seulement s’il s’agit d’une adresse IP ou de `localhost` ; le `HOST` hérité du shell (zsh) est ignoré |

## Mises à jour et confidentialité

- vérification de version au lancement, avec ouverture de la page de téléchargement si une version plus récente existe ;
- partage des statistiques et des informations de station désactivé par défaut, réversible dans **MENU → SÉCURITÉ** ; les informations de station sont chiffrées avant envoi ;
- présence signalée uniquement lorsque le serveur, le CAT, l’audio et HTTPS sont opérationnels.

Politique de confidentialité : https://shackcore.eu/fr/confidentialite

## Arrêt et mise à jour

```bash
./ShackCore_Headless_1.0.49.AppImage --stop
```

Au redémarrage suivant, le lanceur :

- libère les anciens ports HTTPS 7343, 7373 et 7443 ;
- détecte un ancien serveur ShackCore sans HTTPS et le redémarre ;
- réinstalle le runtime si le code a changé.

## Modes

| Mode | Description |
|---|---|
| **CW** | Décodage DeepCW, jauge d’accord, AUTO, keyer IC-7300. |
| **RTTY** | AFSK 45,45 à 300 Bd, shifts 170 à 850 Hz, Baudot/ITA2, DeepRTTY standard 45,45 Bd / 170 Hz. |
| **SSTV** | 18 modes, VIS, réception et émission d’images, auto-sauvegarde et galerie. |
| **JS8** | Codec JS8Call, sous-modes Normal/Fast/JS8 40/Slow/JS8 60. |
| **FreeDV RADE V1** | 30 porteuses OFDM, environ 2,1 kHz. |
| **FreeDV RADE V2** | 14 porteuses, environ 820 Hz. |
| **Reporter** | Tableau FreeDV Reporter, filtre par continent. |

### Fréquences FreeDV / RADE

| Bande | MHz | Mode |
|---|---|---|
| 160 m | 1,870 | LSB |
| 80 m | 3,625 / 3,643 / 3,693 / 3,697 / 3,803 | LSB |
| 60 m | 5,3685 / 5,4035 | USB |
| 40 m | 7,177 / 7,197 | LSB |
| 20 m | 14,236 / 14,240 | USB |
| 17 m | 18,118 | USB |
| 15 m | 21,313 | USB |
| 12 m | 24,933 | USB |
| 10 m | 28,330 / 28,720 | USB |

### Fréquences SSTV

| Bande | MHz | Mode |
|---|---|---|
| 160 m | 1,890 | LSB |
| 80 m | 3,845 | LSB |
| 40 m | 7,171 | LSB |
| 20 m | 14,230 | USB |
| 17 m | 18,160 | USB |
| 15 m | 21,340 | USB |
| 12 m | 24,940 | USB |
| 10 m | 28,680 | USB |
| 6 m | 50,950 | USB |

### Fréquences JS8

`1,842 · 3,578 · 5,357 · 7,078 · 10,130 · 14,078 · 18,078 · 21,078 · 24,915 · 28,078 · 50,318 MHz`

JS8 utilise **USB-D** sur toutes les bandes.

## Dépannage

### Aucun accès à `https://<IP>:7388`

```bash
ss -ltnp | grep -E ':7300|:7343|:7373|:7388|:7443'
tail -50 ~/.config/shackcore-headless/server.log
```

Vérifier que le serveur a bien été redémarré avec la nouvelle version et que le port 7388 n’est pas bloqué.

### Le certificat n’est pas proposé

Le certificat n’est créé qu’au démarrage effectif du serveur. Vérifier `~/.config/shackcore-headless/tls/` et le journal.

### Audio absent

- utiliser `https://<IP>:7388/` ou `http://127.0.0.1:7300/` ;
- accepter le certificat ;
- cliquer **ACTIVER L’AUDIO** ;
- autoriser le microphone dans le navigateur ;
- sélectionner les périphériques dans **AUDIO**.

### Le port série reste occupé

Le lanceur libère automatiquement les processus utilisateur qui gardent le port. Un processus root (par exemple un service de modem) doit être arrêté manuellement ou avec `sudo`.

## Sécurité

Le serveur n’a pas d’authentification et écoute sur toutes les interfaces. Toute personne ayant accès au port peut consulter l’état, changer la fréquence ou commander le PTT.

- ne pas exposer directement sur Internet ;
- utiliser un réseau local de confiance ;
- le certificat HTTPS est auto-signé et ne remplace pas une authentification ;
- ne pas laisser une émission sans surveillance.

## Crédits et composants

Conception : **Patrick F1FQN** — `radio.f1fqn@gmail.com`.

| Composant | Rôle | Licence |
|---|---|---|
| Hamlib | CAT / `rigctld` | LGPL |
| Node.js | Runtime Headless | MIT |
| radae_nopy | RADE V1 | BSD-2 |
| rade_c | RADE V2 | BSD-2 |
| Opus / FARGAN / LPCNet | Codec vocal | BSD / MIT |
| Speex | Rééchantillonnage | BSD-3 |
| sstv (Rust) | Codec SSTV | MIT |
| DeepCW | Décodage CW | MIT |
| DeepRTTY | Décodage RTTY | MIT |
| JS8Call / WFWEB | Codec JS8 | GPL-3.0 |
| ONNX Runtime Web | Inférence | MIT |
| FreeDV Reporter | Données publiques | service |
| Open-Meteo | Météo | service |

Les textes de licence sont fournis dans `licenses/` et `THIRD_PARTY_NOTICES.md`.

## Licence

ShackCore est distribué sous **AGPL-3.0-only**. Le code source correspondant est inclus dans chaque paquet.

## Garantie et support / Warranty and support

> **Garantie et support.** Le logiciel est fourni sans aucune garantie. Aucun support n’est assuré en dehors du groupe Telegram : [https://t.me/shackcore](https://t.me/shackcore)

## Independência / Indépendance / Independence / Independenza / Marcas

> **Indépendance et marques.** ShackCore est un projet indépendant, sans affiliation, approbation ou parrainage d’un fabricant. Les noms de modèles et marques éventuellement cités appartiennent à leurs propriétaires respectifs et servent uniquement à décrire la compatibilité.
