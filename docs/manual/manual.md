# À propos de ce manuel

Ce manuel décrit **ShackCore 1.0.49**, logiciel de contrôle à distance pour émetteurs-récepteurs compatibles avec le protocole CAT / CI-V d’ICOM. Le serveur fonctionne sous Linux (PC x86_64 ou Raspberry Pi) ; les versions Windows et macOS sont en cours de développement. La configuration initiale se fait dans le terminal et l’exploitation dans un navigateur.

**Conception : Patrick F1FQN**  
**Assistance IA : DeepSeek Flash**  
**Bugs et suggestions : radio.f1fqn@gmail.com**  
**WEB**  
**Groupe Telegram :** [https://t.me/shackcore](https://t.me/shackcore)  
**GITHUB :** [https://github.com/F1FQN/shackcore-headless](https://github.com/F1FQN/shackcore-headless)

> **Émission réelle.** ShackCore peut commander le PTT, le CAT et l’audio d’un émetteur. Vérifier l’antenne, la fréquence, la puissance, le mode et la présence d’un opérateur avant toute émission.

> **Garantie et support.** Le logiciel est fourni sans aucune garantie. Le support communautaire est assuré via le groupe Telegram : [https://t.me/shackcore](https://t.me/shackcore). Informations et téléchargements : **WEB**.

> **Indépendance et marques.** ShackCore est un projet indépendant, sans affiliation, approbation ou parrainage d’un fabricant. Les noms de modèles et marques éventuellement cités appartiennent à leurs propriétaires respectifs et servent uniquement à décrire la compatibilité. Ce logiciel n’est en rien affilié à aucun constructeur.

# Table des matières

1. [Présentation](#presentation) <span class="toc-page">4</span>
2. [Installation](#installation) <span class="toc-page">8</span>
3. [Configuration dans le terminal](#configuration-terminal) <span class="toc-page">10</span>
4. [Connexion au poste](#connexion-poste) <span class="toc-page">14</span>
5. [HTTPS, réseau et audio](#https-reseau-audio) <span class="toc-page">16</span>
6. [Interface navigateur](#interface-navigateur) <span class="toc-page">19</span>
7. [Modes de travail](#modes) <span class="toc-page">24</span>
8. [Fréquences d'appel](#frequences) <span class="toc-page">33</span>
9. [Réglages, aide et raccourcis](#reglages-aide) <span class="toc-page">36</span>
10. [Fichiers, arrêt et maintenance](#fichiers-maintenance) <span class="toc-page">38</span>
11. [Dépannage](#depannage) <span class="toc-page">40</span>
12. [Profils d’utilisation : opérateur et SWL](#securite) <span class="toc-page">42</span>
13. [Crédits et licences](#credits) <span class="toc-page">46</span>
14. [Installation et configuration sur Raspberry Pi](#raspberry-pi) <span class="toc-page">47</span>
15. [Annexe — Windows et macOS](#annexes) <span class="toc-page">52</span>
# 1. Présentation {#presentation}

## 1.1 ShackCore

ShackCore est un logiciel client-serveur de contrôle d’émetteur-récepteur. Le serveur fonctionne sous Linux et l’interface est utilisée dans un navigateur web, sur ordinateur, tablette ou smartphone.

Il permet le contrôle local, le contrôle déporté sur le réseau local et le contrôle distant via Internet. L’accès distant est protégé par mot de passe et le profil SWL permet, en option, de partager la réception seule.

ShackCore n’ouvre **aucune fenêtre d’application**. Le terminal sert uniquement à :

- créer le profil opérateur au premier lancement ;
- tester et valider la liaison USB/CAT ;
- démarrer le serveur en arrière-plan ;
- l’arrêter.


## 1.2 Fonctions disponibles

- contrôle local, contrôle déporté sur le réseau local et contrôle distant via Internet ;
- accès protégé par mot de passe et profil SWL en réception seule ;
- interface et documentation en cinq langues ;
- vérification de version au lancement, consentement réversible et statistiques de station chiffrées ;
- serveur Linux en AppImage unique et clients navigateur multi-plateformes ;

- VFO A/B, grille **100 Hz** par défaut (10 Hz avec RIT/XIT ou après auto-calage), pas par défaut **100 Hz** ;
- LSB, USB, AM, FM, CW, RTTY, DATA et modes DATA associés ;
- RTTY, SSTV, JS8 et MERCURY en DATA par défaut, avec bascule DATA/SSB mémorisée par mode ; RADE verrouillé en DATA ;
- synchronisation NTP du serveur et réglage automatique de l’horloge de l’IC-7300 ;
- filtres FIL1/2/3, PBT, NB, NR, notch, AGC (voyants F/M/S) ;
- S-mètre, puissance, TOS, ALC, compression ;
- scope RF réel de l’IC-7300, waterfall et auto-calage ;
- scope 3D à surface perspective, waterfall 2D, curseur et bande passante synchronisés, couleurs alignées sur le waterfall ;
- bouton SCOPE 2D/3D, moyenne waterfall dédiée OFF/×2/×4/×8 et 60 m protégé du gel par passage automatique en CENTER ;
- AUDIO et MENU intégrés dans l’écran principal, avec profils de voix et BEEP ROGER réservé aux modes LSB, USB, AM et FM ;
- graduations des spectres CW, RTTY, SSTV, JS8 et RADE alignées sur le spectre principal ;
- mode CW intégré à l’écran principal avec le scope RF d’origine ;
- tous les modes CW, RTTY, JS8, SSTV, Mercury et RADE V1/V2 intégrés à l’écran principal avec le scope RF d’origine, affichage compact et rail d’actions LOG/MACROS/AIDE ;
- PTT et micro Bluetooth (INRICO B01/B02) via HFP/SPP ou relais sur le PC du navigateur ;
- sous-fenêtres JS8 Inbox et FreeDV Reporter flottantes ; la fenêtre CQ de RADE reste contenue dans la zone RADE ;
- bloc RÉGLAGES à faders horizontaux de précision, dont GAIN MICRO USB (MICGAIN) et PUISSANCE TX ;
- réglage GAIN AUDIO USB (USB_AF) dans MENU → ÉMISSION ;
- 16 mémoires persistantes ;
- PTT par bouton ou barre d’espace, sécurité serveur ;
- audio USB reçu et micro TX vers le CODEC USB ;
- CW, RTTY, SSTV, JS8, Mercury 1.9.28, FreeDV RADE V1/V2 et FreeDV Reporter ;
- journal QSO persistant, export/import ADIF et macros par mode ;
- RTTY : profils de démodulation, double décodeur et AFC continu ;
- SSTV : auto-sauvegarde côté serveur et correction automatique du slant ;
- JS8 : réception serveur simultanée des cinq sous-modes ; journaux MESSAGES et STATIONS à défilement interne ;
- RADE V2 en USB, journal depuis FreeDV Reporter et filtres/préampli/atténuateur pilotés par CI-V direct ;
- enregistreur audio MP3 mono, y compris le décodage RADE ;
- diffusion d’un fichier WAV ou MP3 en émission, avec STOP ;
- aides intégrées, console CAT et onglet Expert CAT.

## 1.3 Postes pris en charge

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

L’adresse CI-V usine diffère selon le modèle : seul l’IC-7300 est à `94h`. L’adresse réellement réglée dans le menu CI-V du poste prime ; l’assistant propose l’adresse usine du modèle et permet de la corriger.

## 1.4 Architecture

```text
Navigateur  ← HTTP/HTTPS →  Serveur Node.js  ← Hamlib/rigctld →  IC-7300
                                  │
                                  └── audio USB du PC (navigateur)
```

Le CAT et le PTT passent par le serveur. L’audio est capturé et restitué par le navigateur, avec `getUserMedia` et `setSinkId`.

## 1.5 Limites

- contrôle CAT / CI-V via Ethernet : option expérimentale, en attente de retours de testeurs ;
- non conçu pour le trafic de contest ni la gestion de concours ;
- pas de prévisions de propagation, de météo, d’éphémérides ni d’horoscope (humour) ;
- pas de cartographie ;
- pas de pilotage de commutation d’antennes ;
- ne fait pas le café ;
- aucun paiement par carte bancaire ni appel aux dons PayPal.

# 2. Installation {#installation}

## 2.1 Prérequis

- PC Linux x86_64 ou Raspberry Pi (voir annexe) ;
- Hamlib 5 avec support multicast, inclus dans l’AppImage 1.0.49 ;
- `ffmpeg` pour l’enregistreur MP3 ;
- câble USB de bonne qualité, blindé de préférence, avec ferrites clipsables possibles à chaque extrémité ;
- PulseAudio ou PipeWire avec `parec` et `pacat` pour le pont audio ;
- utilisateur membre du groupe `dialout` ;
- terminal interactif pour la première configuration ;
- navigateur récent.

```bash
sudo apt update
sudo apt install ffmpeg
sudo usermod -aG dialout "$USER"
```

Se déconnecter puis se reconnecter après l’ajout au groupe.

Vérifications :

```bash
rigctl --version
ls -l /dev/ttyUSB* /dev/ttyACM* 2>/dev/null
arecord -l
```

## 2.2 Installation

```bash
unzip ShackCore_Headless_1.0.49.zip
cd ShackCore_Headless_1.0.49
chmod +x ShackCore_Headless_1.0.49 ShackCore_Headless_1.0.49.AppImage
./ShackCore_Headless_1.0.49
```

Le lanceur `ShackCore_Headless_1.0.49` force le fonctionnement sans FUSE. Il démarre sur toutes les distributions Linux x86_64, même si `libfuse2` n’est pas installé. L’AppImage reste disponible pour un lancement direct sur les systèmes équipés de FUSE.

Lancement direct de secours :

```bash
APPIMAGE_EXTRACT_AND_RUN=1 ./ShackCore_Headless_1.0.49.AppImage
```

Le runtime Node.js est inclus : Node n’est pas requis sur le système.

Un double-clic sur l’AppImage ouvre automatiquement une fenêtre de terminal.
Le premier lancement y demande le profil de l’opérateur ; si la validation
USB/CAT échoue, le terminal reste ouvert avec le message d’erreur et attend
la touche Entrée.



## 2.3 Ce que fait le premier lancement

1. affichage de l’assistant terminal ;
2. saisie des champs obligatoires et, en option, du mot de passe distant ;
3. récapitulatif et confirmation ;
4. libération du port série ;
5. test de la liaison USB/CAT ;
6. enregistrement de la configuration ;
7. installation du runtime en arrière-plan ;
8. démarrage du serveur détaché ;
9. retour au prompt.

Aucun navigateur ne s’ouvre automatiquement.

# 3. Configuration dans le terminal {#configuration-terminal}

## 3.1 Champs demandés

Tous les textes du script sont en anglais, mais le premier choix **Interface language / Langue de l’interface** est proposé en cinq langues.

| Question | Contenu |
|---|---|
| **Interface language / Langue de l’interface** | Français, English, Español, Italiano ou Português |
| **Modèle** | IC-7800, IC-7200, IC-7700, IC-7600, IC-7410, IC-7100, IC-7300, IC-7850/7851, IC-7610, IC-9700, IC-705 et IC-7300 MK2 (CI-V USB + audio USB) |
| **CI-V address (hex)** | adresse CI-V du poste, proposée avec la valeur usine du modèle choisi (ou l’adresse déjà validée si le profil est repris) ; modifiable de `01` à `DF` |
| **Callsign** | indicatif de station |
| **Name or Surname** | prénom ou nom de l’opérateur |
| **Country** | pays de l’opérateur |
| **Timezone** | fuseau IANA, liste filtrable |
| **QRA locator** | locator Maidenhead, par exemple `JN25KT` |
| **USB port** | port série détecté, par exemple `/dev/ttyUSB0` |
| **Remote access password (facultatif)** | mot de passe d’accès distant ; laisser vide pour n’autoriser que le profil SWL à distance |

L’adresse CI-V usine dépend du modèle : `94h` pour l’IC-7300, `8Eh` pour l’IC-7850/7851, `7Ah` pour l’IC-7600, etc. Si le poste a été réglé sur une autre adresse, saisir cette valeur.

La vitesse série est **fixée à 115200 bauds**. Elle n’est pas demandée : elle est obligatoire pour le waterfall.

Les listes se parcourent avec **↑ / ↓** puis **Entrée**. Pour le fuseau horaire, taper quelques lettres filtre la liste.

![Assistant de premier démarrage : langue, modèle, station, QRA et port USB](img/setup-1.png)

## 3.2 Récapitulatif et reprise

Après la saisie :

```text
Configuration summary
  Language     : Français
  Model        : IC-7300 (Hamlib 3073)
  Callsign     : F1FQN
  Name/Surname : Patrick
  Country      : France
  Timezone     : Europe/Paris
  QRA locator  : JN25KT
  USB port     : /dev/ttyUSB0
  Remote pass  : not configured (SWL only)
  Baud rate    : 115200 (fixed)
  CI-V address : 148 (94h)
```

Puis :

```text
Utiliser ces réglages ?
  > Yes, continue
    No, start over
```

Choisir **No, start over** recommence toute la configuration.

![Mot de passe distant, résumé, validation USB/CAT et démarrage en arrière-plan](img/setup-2.png)

## 3.3 Libération du port série

Avant le test, le lanceur :

1. arrête l’ancien serveur ShackCore s’il tourne ;
2. recherche les processus qui détiennent `/dev/ttyUSBx` ;
3. arrête les `rigctld` / `rigctl` associés ;
4. arrête les autres processus utilisateur qui gardent le port ;
5. supprime les verrous `/var/lock/LCK..ttyUSBx` ou `/run/lock/LCK..ttyUSBx` périmés ;
6. lance le test CAT.

Les processus ancêtres du terminal et ceux appartenant à un autre utilisateur sont protégés. Un processus root qui garde le port doit être arrêté manuellement.

## 3.4 Validation USB/CAT

Le test exécute :

```text
rigctl -m <modèle> -r <port> -s 115200 -c <adresse CI-V> f
```

Une fréquence numérique valide confirme la liaison.

En cas d’échec :

```text
Échec du test USB/CAT. Que voulez-vous faire ?
  > Relancer le test USB/CAT
    Changer le port USB
    Recommencer avec tous les réglages
    Quitter sans démarrer
```

La configuration n’est enregistrée qu’après réussite.

# 4. Connexion au poste {#connexion-poste}

Au lancement, si le test USB/CAT échoue, ShackCore écrit directement la trame CI-V `18 01` sur le port série, sans passer par l’ouverture Hamlib qui échoue quand le poste est complètement en veille. Il attend 4,5 secondes la disponibilité du CI-V, puis refait le test. En cas d’échec, la séquence du bouton POWER est rejouée automatiquement.

## 4.1 Réglages de l’IC-7300

Dans le menu du poste :

1. **SET → Connectors → CI-V**
   - *CI-V Address* : `94h` pour l’IC-7300
   - *CI-V USB Port* : **`Unlink from [REMOTE]`**
   - *CI-V USB Baud Rate* : **`115200`** (réglage du port USB CI-V, distinct de *CI-V Baud Rate*)
   - *CI-V USB Echo Back* : **`OFF`**
   - *CI-V Transceive* : **`OFF`** recommandé ; le laisser à `ON` ajoute du trafic CI-V.
   - *CI-V Baud Rate* : `115200` pour le port `[REMOTE]` uniquement ; ce réglage ne remplace pas *CI-V USB Baud Rate*.
2. **SET → Connectors → MOD Input** : `USB`
3. **USB MOD Level** : environ 50 %
4. **USB SEND** : `OFF` si le PTT est commandé par CAT
5. **USB Keying (CW)** et **USB Keying (RTTY)** : `OFF` si le keyage est commandé par CAT
6. **ACC/USB AF Output Level** : environ 50 %
7. **ACC/USB AF SQL** : `OFF (OPEN)` pour que l’audio USB reste présent
8. désactiver le moniteur et le VOX pour éviter le Larsen.

Après modification de *CI-V USB Port* ou de *CI-V USB Baud Rate*, redémarrer ShackCore. Sans *Unlink from [REMOTE]*, le réglage *CI-V USB Baud Rate* n’est pas utilisé.

ShackCore synchronise l’horloge du serveur par NTP et règle l’horloge de l’IC-7300 au démarrage, puis toutes les heures. Le réglage est calé sur le début de minute ; les secondes ne sont pas réglables par CI-V sur ce poste. En cas d’échec (poste éteint, PTT actif, NTP non synchronisé), ShackCore réessaie chaque minute.

> **Cadence du scope :** le flux SSE de ShackCore est à 10 Hz, mais la cadence réelle dépend des trames CI-V du poste. Une trame IC-7300 fait environ 475 octets. Une cadence de ~4 images/s correspond à ~19 200 bauds : vérifier *CI-V USB Baud Rate* = `115200` et *CI-V USB Port* = `Unlink from [REMOTE]` avant de chercher ailleurs.

## 4.2 Paramètres enregistrés

| Paramètre | Valeur |
|---|---|
| Mode | Hamlib local |
| Modèle | selon l’assistant |
| Port | `/dev/ttyUSB0` ou détecté |
| Vitesse | **115200 fixe** |
| Adresse CI-V | selon le modèle |
| Reconnexion | activée |

![Réglages de connexion](img/connection.png)

## 4.3 Console CAT

La console, dans **MENU → CONSOLE CAT**, affiche les trames `→` et `←`, permet de filtrer et d’envoyer des commandes brutes :

```text
f
m USB 2400
l AF 0.5
u NB 1
T 1
```

Une commande incorrecte peut modifier le poste : l’utiliser avec précaution.

# 5. HTTPS, réseau et audio {#https-reseau-audio}

## 5.1 Ports

| Usage | Adresse |
|---|---|
| HTTP local | `http://127.0.0.1:7300/` |
| HTTP réseau | `http://<IP>:7300/` → redirection |
| HTTPS réseau | `https://<IP>:7388/` |

Le serveur écoute sur `0.0.0.0`.

## 5.2 Certificat auto-signé

Au premier démarrage, le lanceur crée un certificat pour l’adresse réseau :

```text
~/.config/shackcore-headless/tls/shackcore-cert.pem
~/.config/shackcore-headless/tls/shackcore-key.pem
~/.config/shackcore-headless/tls/lan-ip
```

Le certificat contient `localhost`, `127.0.0.1` et l’adresse IP du PC.

Ouvrir `http://<IP>:7300/` redirige vers `https://<IP>:7388/`. Le navigateur affiche un avertissement : **Avancé → Continuer**.

Le certificat est auto-signé : il ne remplace ni une authentification ni un certificat public.

## 5.3 Pourquoi HTTPS est obligatoire pour l’audio

Les navigateurs n’autorisent `getUserMedia` et `enumerateDevices` que dans un **contexte sécurisé** :

- `https://...` ;
- `http://localhost` ou `http://127.0.0.1`.

Une adresse `http://192.168.x.x` n’est pas sécurisée. Le navigateur :

- ne demande pas l’autorisation du microphone ;
- ne retourne aucun périphérique réel ;
- laisse les listes sur « par défaut ».

L’accès HTTPS sur le port 7388 corrige ce point.

## 5.4 Choix des périphériques audio

1. ouvrir `https://<IP>:7388/` sur le PC relié au poste ;
2. cliquer **ACTIVER L’AUDIO** ;
3. autoriser le microphone ;
4. cliquer **AUDIO** en haut à droite (ou ouvrir **MENU → AUDIO**) ;
5. sélectionner le CODEC USB **analogique** en entrée RX ;
6. sélectionner le CODEC USB **IEC958** en sortie TX ;
7. sélectionner le casque du PC en sortie d’écoute ;
8. tester avec **TEST 1 kHz**.

L’entrée RX doit être **PCM2901 Audio Codec Stéréo analogique**. Les entrées
`IEC958`, `S/PDIF`, `Digital` et `Monitor` sont automatiquement masquées.
Au démarrage, ShackCore corrige le profil PCM2901 si l’entrée est passée en
numérique : `output:iec958-stereo+input:analog-stereo`.

![Panneau audio](img/audio.png)

Le CODEC USB n’est pas proposé en sortie d’écoute : il est réservé à l’émission.

### Microphone Bluetooth (INRICO B01, B02PTT)

Un casque ou micro Bluetooth appairé au PC qui porte ShackCore peut n’exposer
que le haut-parleur en profil A2DP ; son microphone n’apparaît alors pas dans
la liste **Microphone (PC)**. Sélectionnez le casque en sortie d’écoute
(INRICO B01, B02PTT…) ou cliquez sur **MICRO BLUETOOTH** dans la carte TX :
ShackCore bascule la carte Bluetooth sur le profil HFP `headset-head-unit`,
rafraîchit la liste et présélectionne le microphone du même appareil. La sortie
passe en qualité téléphonie tant que ce profil est actif. Depuis un poste
distant, basculez le casque Bluetooth de ce poste en profil HFP dans les
réglages audio du système.

### PTT Bluetooth (INRICO B01, B02PTT)

Le bouton PTT des B01/B02 n’est pas une touche clavier. Il est annoncé par une
commande HFP `AT+XEVENT=TALK,1` à l’appui et `AT+XEVENT=TALK,0` au relâchement ;
certains appareils utilisent aussi le service SPP (GAIA) avec `+PTT=P` /
`+PTT=R`. ShackCore écoute ces événements sur le PC serveur — ou sur le PC du navigateur
via le relais décrit ci-dessous — et actionne directement le PTT du poste, comme la barre d’espace, avec relâchement immédiat.
Avec le service de l’image Raspberry Pi (capabilité `CAP_NET_RAW`), ShackCore
lit ces commandes HFP passivement via le moniteur Bluetooth du noyau. Sans
cette capabilité, il active temporairement le journal debug du backend
Bluetooth de WirePlumber/PipeWire (topic `spa.bluez5.native`) et lit le journal
systemd de l’utilisateur ; le niveau de journalisation est restauré à l’arrêt. Le B01/B02 doit être appairé, connecté et en profil HFP (microphone
sélectionné) sur le PC qui l’utilise : le PC serveur en mode local, ou le PC du
navigateur avec le relais ci-dessous. Les appareils dont le nom contient `B01`, `B02`, `INRICO`, `PTT` ou
`RSM` sont détectés automatiquement. `SHACKCORE_BT_PTT_MAC=XX:XX:XX:XX:XX:XX`
cible un appareil précis et `SHACKCORE_BT_PTT=0` désactive l’écoute. Le chemin
SPP utilise `python3-dbus` et `python3-gi` lorsqu’ils sont présents.


Si le B01/B02 est appairé à un autre PC que le serveur (navigateur distant), le
serveur ne peut pas voir ce Bluetooth. Sur ce PC, dans la session graphique et
avec Node.js et `xdotool`, lancer : `node tools/bluetooth-ptt-client.js`. Le
relais lit le HFP local et simule la barre d’espace ; garder l’onglet ShackCore
au premier plan, sans champ de saisie actif. Si le serveur et le navigateur sont sur le même PC, le relais n’a pas besoin d’injecter Espace : s’il est lancé par l’autostart, il se suspend automatiquement. Pour le démarrer automatiquement à chaque ouverture de session graphique : `tools/install-bt-ptt-client-autostart.sh` (retrait : `--remove`). Le relais interroge `/api/health` sur `127.0.0.1:7300` et `127.0.0.1:7388` : s’il détecte un serveur ShackCore local, il se suspend automatiquement, puis reprend dès que ce serveur disparaît. L’entrée d’autostart reste installée.

## 5.5 Audio et navigateur distant

L’audio radio est capturé côté serveur. Depuis un autre PC, le navigateur utilise ses propres périphériques (micro-casque, micro et haut-parleur internes, Android). Le CODEC radio reste branché sur le PC serveur : ShackCore transporte l’audio radio par un pont WebSocket serveur ↔ navigateur, avec `parec`/`pacat`. Sélectionnez le casque ou les haut-parleurs locaux dans **AUDIO** ; le PTT et l’audio fonctionnent à distance. Le serveur doit avoir `parec` et `pacat` (PipeWire/PulseAudio) et le CODEC USB comme source/sortie audio.

Les choix de micro et de sortie d’un smartphone ou d’un PC distant sont enregistrés dans le navigateur de ce client. Pour le propriétaire, une copie de secours est aussi conservée sur le serveur, par adresse IP, et restaurée si le stockage local est vide. Une session SWL utilise son propre stockage local et ne peut pas modifier ces réglages. Les libellés du PC serveur ne s’appliquent pas à ces périphériques. En portrait, le micro **Speakerphone** est présélectionné s’il existe ; un choix manuel (casque, micro USB, etc.) reste prioritaire. Pour entendre le son par le haut-parleur du téléphone, garder **Démarrer l’audio et le micro automatiquement** coché ou activer le micro TX ; sinon sélectionner **Speakerphone** dans **Microphone (PC)**. Effacer les données du site supprime ces réglages locaux.

# 6. Interface navigateur {#interface-navigateur}

## 6.1 Écran principal

L’écran comporte :

- bandeau supérieur : modèle, indicatif, CAT, heure, météo, menu ;
- colonne gauche : alimentation, filtres, mémoires, niveaux ;
- centre : VFO, fréquence, S-mètre, scope, waterfall, touches ;
- colonne droite : RIT/XIT, volant, modes, bandes, TUNE/PTT ;
- bandeau inférieur : état et raccourcis ; pour le propriétaire uniquement, charge CPU, mémoire RAM et espace libre du support média (SD, USB ou disque).
- sous le scope : touches écran SCOPE, SPECTRUM, AUTO TUNE, SPAN, HOLD et METER ;


## 6.2 Fréquence et VFO

- VFO A/B, échange et copie ;
- grille **100 Hz** par défaut : les fréquences se terminent par 0 ;
- le pas de 10 Hz n’est disponible qu’avec RIT/XIT actif ou temporairement après un auto-calage ;
- un réglage manuel de fréquence réactive le verrou 100 Hz ;
- **pas par défaut : 100 Hz** ;
- clic sur le scope pour QSY ;
- molette du panneau ;
- flèches `↑`/`↓` pour accorder, `←`/`→` pour le pas.

## 6.3 Modes et filtres

Les boutons de mode : LSB, USB, AM, FM, CW, RTTY, SSTV, JS8, RADEv1, RADEv2, MERCURY, DATA.

Les filtres FIL1/2/3 sont propres au mode. CW et RTTY utilisent FIL1 par défaut.

RTTY, SSTV, JS8 et MERCURY utilisent le mode DATA par défaut. Lorsqu’une de ces fenêtres est ouverte, le bouton DATA bascule DATA ↔ SSB sans la fermer ; le choix est mémorisé par mode et conservé aux changements de bande. RADE V1/V2 reste verrouillé en DATA. Les voyants allument le mode, DATA et LSB/USB selon le mode réellement appliqué. En mode DATA, NR, NB, notch et COMP sont coupés puis restaurés à la sortie ; COMP reste actif en phonie LSB/USB. Les modes DATA sont transitoires : au rechargement ou à la reconnexion, ShackCore restaure le contexte de voix précédent (mode, fréquence, filtre, largeur). SSTV revient sur FIL1 (2400 Hz) à l’ouverture.

Le bouton AGC affiche le mode courant :

```text
AGC-F  FAST
AGC-M  MID
AGC-S  SLOW
AGC-O  OFF
```

Trois petits voyants verts empilés indiquent le mode actif : FAST en haut,
MID au milieu, SLOW en bas. AGC-O n’allume aucun voyant.

## 6.4 Mémoires

Les 16 mémoires contiennent nom, fréquence, mode, filtre, largeur et état TUNER.

## 6.5 S-mètre et mètres TX

Deux VU-mètres analogiques occupent la partie droite de l’écran. En réception, ils affichent le S-mètre et le niveau PC. En émission, ils passent automatiquement aux couples PUISSANCE/ROS puis ALC/COMP ; le bouton METER permute ces deux couples pendant l’émission.

## 6.6 Scope RF

Le scope utilise les trames CI-V réelles de l’IC-7300. Il propose :

- span total de 5 kHz à 1 MHz, affiché en demi-largeur (±2,5 kHz à ±500 kHz) ;
- hold et peak hold ;
- palettes ;
- clic pour accorder ;
- double-clic pour recentrer ;
- **AUTO TUNE** pour caler une porteuse stable, et touche écran **SPAN** pour changer de largeur.
- les spectres des fenêtres CW, RTTY, SSTV, JS8 et RADE reprennent les graduations du spectre principal : 7 repères de fréquence, 5 niveaux en dB et libellés lisibles.

Le flux SSE est diffusé à 10 Hz, mais la cadence réelle des nouvelles trames dépend du CI-V et du poste. Une trame IC-7300 fait environ 475 octets : une cadence de ~4 images/s correspond à ~19 200 bauds. Vérifier *CI-V USB Baud Rate* = `115200` et *CI-V USB Port* = `Unlink from [REMOTE]`, puis comparer SLOW/MID/FAST et l’écran du poste.

### 6.6.1 Scope 3D

Le bouton **SCOPE** alterne entre la vue 2D et la vue 3D. La vue 3D conserve le waterfall 2D, le curseur et la bande passante du 2D et utilise les mêmes couleurs que le waterfall. Les graduations, la grille de base et les lignes fuyantes restent visibles. Sur **60 m**, le scope passe automatiquement en **CENTER** pour recevoir les trames, puis retrouve le mode mémorisé en quittant la bande.

![Scope 3D avec waterfall 2D](img/scope3d.png)

## 6.7 PTT

- maintenir le bouton PTT ;
- maintenir la barre d’espace hors champ de saisie ;
- relâcher pour arrêter ;
- en RADE, le PTT principal conserve la trame EOO et la signalisation FreeDV Reporter ;
- coupure de sécurité après 3 minutes ;
- relâchement si l’interface disparaît.

## 6.8 Enregistreur audio

Le bouton **ENREGISTREUR**, en bas à droite, remplace l’ancien bouton MENU.
Le MENU reste accessible en haut à droite.

- **premier clic** : démarre l’enregistrement de l’audio en cours ;
- le point rouge clignote pendant l’enregistrement ;
- **second clic** : arrête l’enregistrement et l’écrit sur le serveur dans `RECORDER/rx` ;
- le fichier est un **MP3 mono**, 22,05 kHz, 32 kbit/s ;
- l’enregistrement suit le volume d’écoute et capture aussi la voix décodée
  lorsque **RADE** est actif ;
- les enregistrements se consultent et se téléchargent dans **Réglages → MÉDIAS** ;
  en cas d’échec serveur seulement, le navigateur télécharge un fichier de secours.

L’enregistrement nécessite que l’audio RX soit actif. La conversion MP3 est
effectuée par `ffmpeg` sur le serveur.

## 6.9 Diffusion audio

Le bouton **DIFFUSION** ouvre la bibliothèque des fichiers stockés dans
`DIFFUSION/tx` ; **AJOUTER DEPUIS LE PC** copie un fichier **WAV** ou **MP3**
local dans ce dossier. Le fichier est lu depuis le serveur, décodé par
`ffmpeg`, puis diffusé en émission vers le CODEC USB avec le PTT CAT.

- le bouton **STOP** arrête la diffusion et relâche le PTT ;
- la diffusion est indépendante du mode d’écoute courant ;
- elle fonctionne aussi lorsque la mode RADE est ouverte ;
- le fichier est reproduit en mono 48 kHz vers le CODEC ;
- le PTT existant et les sécurités du serveur restent actifs.

Le bouton ENREGISTREUR, DIFFUSION et STOP occupent trois zones de largeur
identique en bas à droite.

> **Profils automatiques de mode.** À l’ouverture de CW, RTTY, SSTV, JS8, RADE ou Mercury, ShackCore applique l’AGC rapide, coupe le compresseur, ajuste la largeur et limite la puissance TX selon le mode. Les valeurs précédentes sont restaurées à la fermeture, sans écraser un réglage modifié manuellement. L’option se désactive dans **Réception → Profils automatiques par mode**. Le RF gain reste manuel. En SSTV, l’indicatif est incrusté dans l’image et le watchdog PTT est étendu à la durée du mode. La correction de slant est ajustable manuellement dans la fenêtre SSTV et un ID CW peut être ajouté après l’image.

### Stockage des médias

Les médias dynamiques sont regroupés sous une racine unique, par défaut `~/ShackCore` (ou `SHACKCORE_MEDIA_DIR`, ou `mediaRoot` dans la configuration) :

- `SSTV/rx` : images SSTV reçues, auto-save, enregistrement manuel et galerie ;
- `SSTV/tx` : images préparées pour l’émission ;
- `RADE/rx` et `RADE/tx` : réservés aux médias RADE ;
- `CQ/tx` : bibliothèque CQ MP3/WAV et messages CQ vocaux ;
- `RECORDER/rx` : enregistrements MP3 de réception ;
- `DIFFUSION/tx` : fichiers audio préparés pour la diffusion.

Le bouton GALERIE SSTV lit `SSTV/rx`. L’onglet MÉDIAS des réglages affiche ces chemins et permet d’importer d’anciens fichiers, notamment les MP3 enregistrés par le navigateur. Les anciens dossiers `~/Images/ShackCore-SSTV` (ou `~/Pictures/...`) et `public/cq` sont recopiés une seule fois dans la nouvelle racine au premier démarrage. Un CQ vocal encore stocké par le navigateur est migré vers `CQ/tx` à la première reconnexion du propriétaire.

Pour un serveur headless, la racine est stockée côté serveur, par défaut dans le dossier personnel du compte de service ; un disque externe peut être choisi avec `SHACKCORE_MEDIA_DIR` (par exemple `/mnt/radio/ShackCore`). En mode clé USB, placer l’AppImage dans un dossier nommé `ShackCore` (ou un fichier `ShackCore.portable` à côté de l’AppImage) : médias et configuration sont alors portables, la configuration précédente étant recopiée au premier lancement.

Les bibliothèques média s’ouvrent à l’intérieur de la zone du mode qui les lance (ou de l’écran du poste pour la diffusion), et non en surimpression plein écran.

# 7. Modes de travail {#modes}

Les modes RTTY, SSTV, JS8, Mercury et RADE V1/V2 sont intégrés à l’écran principal avec la CW et le scope RF d’origine. L’affichage compact tient sur un seul écran : waterfall réduit, filtres dans l’en-tête entre VFO B et les bargraphes, et rail vertical pour LOG, MACROS et AIDE. Aucun défilement de mise en page n’est nécessaire ; seuls les journaux de contenu défilent.

## 7.1 CW

![Mode CW](img/cw.png)

- mode CW intégré à l’écran principal, sans fenêtre dédiée ni second spectrographe ;
- scope RF et waterfall d’origine réduits, avec graduations fines ;
- en-tête VFO A/B, bargraphes S-mètre / PO / ALC et état du décodeur ;
- filtres dans l’en-tête entre VFO B et les bargraphes ; actions AUTO, MULTI, 2e ton, SCAN, LOG, MACROS et AIDE dans le rail d’actions ;
- décodage DeepCW ;
- **MULTI** : second décodeur DeepCW, 2e ton réglable ou choisi par **SCAN** ; le bloc de réception est partagé en deux volets égaux, chacun avec son propre défilement ;
- vitesse estimée, pitch et état audio ;
- message, vitesse 10–40 WPM, ENVOYER/STOP et keyer interne de l’IC-7300 ;
- FIL1 (500 Hz en standard, élargi automatiquement pour les shifts étendus) par défaut ;
- BEEP ROGER automatiquement désactivé en CW ; il n’est actif qu’en LSB, USB, AM et FM ;
- bouton **✕** de l’en-tête pour revenir à l’écran principal et au contexte de voix.

## 7.2 RTTY

![Mode RTTY](img/rtty.png)

- AFSK 45,45 bauds en standard, vitesses étendues de 45,45 à 300 Bd ;
- shift 170 Hz en standard, réglable de 170 à 850 Hz ;
- tons mark/space calculés autour du centre audio ;
- Baudot/ITA2 5 bits ;
- décodeur classique, DeepRTTY optionnel limité à 45,45 Bd / 170 Hz ;
- profils **FLAT**, **FLUTTER**, **SELECTIVE**, **SPREAD** et **AUTO** ;
- second décodeur de secours affiché sous le décodeur principal ;
- **AFC** continu et auto-centrage ponctuel **AUTO** ;
- indicatif détecté et alerte **CALL** optionnelle ;
- FIL1 (500 Hz) par défaut ;
- sélecteur USB/LSB et inversion ;
- **DATA par défaut** : LSB-D sous 10 MHz, USB-D au-dessus, **USB-D sur 60 m** ; le bouton DATA permet de revenir en LSB/USB ;
- NR, NB, notch et COMP coupés en DATA et restaurés à la sortie ;
- largeur RTTY conservée lors des changements de bande et de DATA/SSB ;
- rail d’actions **LOG / MACROS / AIDE**.

## 7.3 SSTV

![Mode SSTV](img/sstv.png)

![Aperçu agrandi de l’image SSTV](img/sstv-preview.png)

- 18 modes : Scottie, Martin, Robot, Wraase, Pasokon, PD ;
- réception VIS et démodulation 1200/1500/2300 Hz ;
- émission d’images ;
- **GABARITS ET RETOUCHE** : modèles d’incrustation (indicatif, indicatif + QRA, bandeau info, cadre, CQ), texte libre, rotation, zoom et cadrage avant émission ;
- **CHOISIR IMAGE** ouvre la bibliothèque `SSTV/tx` ; **AJOUTER DEPUIS LE PC** copie une image PNG, JPEG ou WebP locale dans ce dossier ;
- le sélecteur d’import s’ouvre dans son dernier dossier et ne peut pas viser un dossier serveur ; la bibliothèque `SSTV/tx` et le glisser-déposer sont les moyens de choix normaux ;
- bouton ENREGISTRER en PNG ;
- **AUTO-SAUVEGARDE** des images reçues, côté serveur ;
- **GALERIE SSTV** : vignettes, aperçu, navigation, téléchargement et suppression propriétaire ; le SWL ne voit que sa session ;
- correction automatique du slant ;
- clic sur l’image reçue (en cours ou terminée) : ouverture d’une grande fenêtre libre, mise à jour pendant la réception, avec croix de fermeture ;
- **DATA par défaut** : LSB-D sous 10 MHz (USB-D sur 60 m), USB-D au-dessus ; bascule DATA/SSB ;
- FIL1 (2400 Hz) par défaut ;
- NR, NB, notch et COMP coupés en DATA ;
- rail d’actions **LOG / AIDE**.

### Sauvegarde automatique SSTV

Le bouton **AUTO-SAUVEGARDE : OFF/ON** active l’écriture automatique de
chaque image reçue par le serveur.

- dossier par défaut : `~/ShackCore/SSTV/rx` ;
- création automatique du dossier ;
- fichier PNG horodaté, nommé avec le mode SSTV ;
- aucune boîte de dialogue : l’image est décodée et écrite directement par le serveur ;
- le bouton mémorise son état dans la configuration du serveur ;
- la préférence est reprise au redémarrage du serveur ;
- un écran de veille est demandé au navigateur lorsque la sauvegarde est active.

La réception serveur et la sauvegarde continuent après fermeture de la fenêtre
ou du navigateur tant que le serveur tourne. Si l’auto-sauvegarde est active,
le serveur redémarre la réception SSTV au démarrage. Le réglage manuel du slant
reste disponible ; la valeur automatique est reportée dans la fenêtre.

### Galerie SSTV

Le bouton **GALERIE SSTV** ouvre les images PNG enregistrées dans le dossier SSTV du serveur. Les vignettes sont chargées à la demande ; un clic ouvre l’aperçu avec navigation précédent/suivant, téléchargement et, pour le propriétaire, suppression. Le SWL ne voit que les images reçues depuis l’ouverture de sa session et ne peut pas les supprimer.

## 7.4 JS8

![Mode JS8](img/js8.png)

- codec JS8Call en WebAssembly ;
- sous-modes Normal, Fast, JS8 40, Slow, JS8 60 ;
- réception serveur simultanée des cinq sous-modes, indépendamment du sous-mode d’émission ;
- réception sur créneaux UTC ;
- stations, SNR et fréquence audio ;
- messages, CQ, file de trames ;
- émission au créneau suivant ;
- **USB-D sur toutes les bandes** ; bouton DATA : USB-D/USB ;
- NR, NB, notch et COMP coupés en DATA ;
- fenêtre incrustée à défilement unique ; le journal remplit le bloc MESSAGES et l’en-tête reste collant ;
- rail d’actions **LOG / MACROS / AIDE**.

## 7.5 Mercury 1.9.28

![Mode Mercury](img/mercury.png)

Mercury est le modem HF ARQ open source de **Rhizomatica / HERMES**. Il est
intégré au serveur sous forme de moteur natif piloté par son TNC TCP.

- Mercury **1.9.28** (commit `c336566a`) ;
- liaison **ARQ fiable** point-à-point ;
- formes d’onde **OFDM et MFSK** ;
- largeurs **500 Hz**, **2300 Hz** et **2750 Hz** ;
- audio PulseAudio du CODEC USB ;
- **PTT via rigctld**, partagé avec le CAT de ShackCore ;
- journal ARQ, PTT, buffer, débit et SNR ;
- CQ, écoute, connexion et messages ;
- **USB-D par défaut**, bascule DATA/SSB ;
- NR, NB, notch et COMP coupés en DATA ;
- rail d’actions **LOG / MACROS / AIDE**.

Le moteur est lancé depuis la mode Mercury, puis arrêté lorsqu’elle est
fermée. Il n’utilise ni Qt ni Xvfb : le binaire Mercury est headless.

Mercury n’est pas compatible avec JS8Call : c’est un transport ARQ, pas un
réseau de messagerie faible signal. Les deux stations doivent utiliser une
version Mercury compatible.

## 7.6 FreeDV RADE V1/V2

![Mode RADE](img/rade.png)

- RADE V1 : 30 porteuses OFDM, environ 2,1 kHz ;
- RADE V2 : 14 porteuses, environ 820 Hz ;
- encodage/décodage LPCNet/FARGAN ;
- PTT avec trame EOO contenant l’indicatif en RADE V1 ;
- fréquences d’appel et QSY ±3, ±6, ±9 kHz ;
- écoute analogique ;
- spectres micro TX et bande reçue RX ;
- message FreeDV vide par défaut ;
- keyer CQ vocal enregistrable (45 s max), import MP3/WAV et bibliothèque `CQ/tx` ;
- **RX ONLY** bloque PTT, espace, CQ et messages ;
- rail d’actions **LOG / AIDE**.

RADE V1 utilise **DATA LSB-D** sous 10 MHz (USB-D sur 60 m et au-dessus) ;
RADE V2 utilise **DATA USB-D** sur toutes les bandes.

La sélection de RADEv1 ou RADEv2 place le VFO sur la fréquence d’appel par défaut de la bande courante ; la bascule V1↔V2 et les touches de bande appliquent aussi ce défaut. La grille des modes allume RADEx, DATA et LSB ou USB. Les filtres RADE valent 3000, 1800 et 600 Hz et la largeur retenue est conservée lors des changements de bande et QSY.

## 7.7 FreeDV Reporter

![FreeDV Reporter](img/reporter.png)

- stations, indicatif, QRA, fréquence, mode et état ;
- SNR, station écoutée, message et fraîcheur ;
- filtre par continent ;
- priorité TX puis QSO ;
- clic sur un indicatif pour revenir à RADE et régler la fréquence ;
- bouton **LOG** pour ouvrir le journal QSO avec les champs préremplis.

Quand le modem est actif, la station s’enregistre avec :

```text
ShackCore 1.0.49 by <indicatif>
```

## 7.8 Journal QSO et macros

### Journal QSO

- journal local persistant, accessible par le bouton **LOG** des rails d’actions des modes ;
- préremplissage de l’indicatif, de la bande, de la fréquence, du mode et des RST ;
- recherche, modification et suppression ;
- export et import **ADIF** ;
- stockage dans `qso-log.json`, à côté de la configuration.

### Macros

- macros configurables pour CW, RTTY, JS8 et Mercury ;
- variables `{CALL}`, `{TO}`, `{QRA}`, `{GRID}`, `{FREQ}`, `{MODE}`, `{UTC}`, `{DATE}`, `{NAME}` et `{SERIAL}` ;
- barre de macros dans les modes CW, RTTY, JS8 et Mercury ; le bouton **MACROS** du rail d’actions ouvre l’éditeur dans une fenêtre flottante.
- stockage dans `config.json`, clé `macros`, côté serveur ; commun à tous les navigateurs. Les modes SSTV et RADE n’ont pas de macros texte ; le message RADE reste dans `config.json`.

## 7.9 Modes intégrés et outils

Tous les modes partagent le même écran compact. L’en-tête concentre le VFO A/B, les filtres et les bargraphes ; le rail vertical à droite regroupe LOG, MACROS, AIDE et les actions propres au mode. La croix de l’en-tête referme le mode et restaure le contexte de voix. Les fenêtres LOG, MACROS, AIDE et les bibliothèques média s’ouvrent en fenêtres flottantes non bloquantes, contenues dans la zone du mode lorsqu’elles en dépendent.

 ouvre le journal QSO sans quitter le mode ;
- **MACROS** ouvre l’éditeur de macros du mode (CW, RTTY, JS8 et Mercury) ;
- **AIDE** ouvre le guide du mode ; le guide RADE est dédié ;
- **Sous-fenêtres** : JS8 Inbox et FreeDV Reporter s’ouvrent en fenêtres flottantes, déplaçables et non bloquantes ; la fenêtre CQ de RADE s’ouvre dans la zone RADE. Échap ou leur croix les referme.
- **Fermer** (✕) referme le mode et restaure le contexte précédent.
- **EFFACER** vide les données reçues et réinitialise le décodeur en CW, RTTY et Mercury.

En JS8, les journaux MESSAGES et STATIONS défilent dans leur cadre ; la mise en page du mode reste fixe.

Les guides intégrés sont disponibles en cinq langues ; ils documentent les réglages, l’exploitation et les boutons de chaque mode.

# 8. Fréquences d'appel {#frequences}

La sélection d’un mode disposant d’une fréquence d’appel (RTTY, SSTV, JS8, RADE), ainsi que les touches de bande, applique la fréquence par défaut de la bande. RTTY, SSTV et JS8 suivent le profil EU/US. RADE n’a pas de fréquence par défaut sur 30 m et 6 m ; SSTV n’en a pas sur 60 m et 30 m.

## 8.1 FreeDV / RADE

| Bande | MHz | Mode V1 |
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

Pas de fréquence FreeDV par défaut sur 30 m ou 6 m. RADE V2 utilise l’USB sur toutes les bandes, y compris celles indiquées en LSB pour RADE V1.

## 8.2 SSTV

| Bande | MHz | Mode |
|---|---|---|
| 160 m | 1,890 | LSB |
| 80 m | 3,730 Europe / 3,845 US | LSB |
| 40 m | 7,043 Europe / 7,171 US | LSB |
| 20 m | 14,230 | USB |
| 17 m | 18,160 | USB |
| 15 m | 21,340 | USB |
| 12 m | 24,940 | USB |
| 10 m | 28,680 | USB |
| 6 m | 50,950 | USB |

## 8.3 JS8

| Bande | MHz | Mode |
|---|---|---|
| 160 m | 1,842 | USB-D |
| 80 m | 3,578 | USB-D |
| 60 m | 5,357 | USB-D |
| 40 m | 7,078 | USB-D |
| 30 m | 10,130 Europe / 10,136 US | USB-D |
| 20 m | 14,078 | USB-D |
| 17 m | 18,104 | USB-D |
| 15 m | 21,078 | USB-D |
| 12 m | 24,922 | USB-D |
| 10 m | 28,078 | USB-D |
| 6 m | 50,318 | USB-D |

## 8.4 RTTY

| Bande | MHz | Bande | MHz |
|---|---:|---|---:|
| 160 m | 1,807 | 80 m | 3,590 |
| 60 m | 5,3545 | 40 m | 7,040 |
| 30 m | 10,140 | 20 m | 14,080 |
| 17 m | 18,100 | 15 m | 21,080 |
| 12 m | 24,920 | 10 m | 28,080 |
| 6 m | 50,300 | | |

# 9. Réglages, aide et raccourcis {#reglages-aide}

## 9.1 Menu

- **CONNEXION** : modèle, port, CI-V, indicatif, langue, fuseau, QRA ;
- **LANGUE DE L’INTERFACE** : français, anglais, espagnol, italien ou portugais, au premier lancement et dans les réglages ;
- **RÉCEPTION** : AF, RF, squelch, AGC, préampli, atténuateur ;
- **ÉMISSION** : puissance, GAIN AUDIO USB (USB_AF), micro, compresseur, VOX, TUNE ;
- **SCOPE** : span, vitesse, moyenne, palette, hold, peak ;
- **AUDIO** : périphériques et niveaux ;
- **MÉMOIRES** : 16 canaux ;
- **EXPERT CAT** : fonctions Hamlib ;
- **CONSOLE CAT** : échanges et commandes brutes ;
- **SÉCURITÉ** : mot de passe distant et journal des connexions, propriétaire LAN uniquement ;
- **À PROPOS** : version et crédits.

Les boutons **AUDIO** et **MENU** de la barre supérieure ouvrent leur contenu dans l’écran du poste, sans fenêtre.

## 9.2 Aides de mode

Les boutons **AIDE** de CW, RTTY, SSTV, JS8, Mercury et RADE ouvrent un guide flottant non modal, déplaçable. Le guide RADE est dédié ; les cinq autres partagent le même panneau. Les guides sont disponibles en cinq langues et documentent les réglages, l’exploitation et les boutons de chaque mode.

## 9.3 Raccourcis

| Touche | Action |
|---|---|
| `Espace` | PTT maintenu |
| `↑` / `↓` | Accord |
| `←` / `→` | Pas |
| `F` | Saisie directe de fréquence |
| `M` | Mode suivant |
| `B` | Bande suivante |
| `+` / `−` | AF |
| `Échap` | Fermer / couper le PTT |

Les raccourcis sont ignorés dans les champs de saisie.

# 10. Fichiers, arrêt et maintenance {#fichiers-maintenance}

## 10.1 Arborescence

```text
~/.config/shackcore-headless/
├── config.json
├── server.pid
├── server.log
├── auth-state.json
├── connections.log
├── privacy-state.json
└── tls/
    ├── shackcore-cert.pem
    ├── shackcore-key.pem
    └── lan-ip

~/.local/share/shackcore-headless/runtime/
├── .version
├── node
└── app/

~/ShackCore/              médias (racine par défaut)
├── SSTV/rx
├── SSTV/tx
├── RADE/rx
├── RADE/tx
├── CQ/tx
├── RECORDER/rx
└── DIFFUSION/tx
```

## 10.2 Configuration

`config.json` contient :

- profil opérateur ;
- modèle, port, CI-V et vitesse fixe ;
- mémoires ;
- filtres ;
- scope ;
- périphériques audio mémorisés ;
- message FreeDV ;
- racine des médias (`mediaRoot`, vide par défaut).

Aucun fichier personnel n’est inclus dans l’AppImage.

## 10.3 Arrêt

```bash
./ShackCore_Headless_1.0.49.AppImage --stop
```

## 10.4 Mise à jour

Remplacer l’AppImage et relancer. Le lanceur :

- libère les anciens ports HTTPS 7343, 7373 et 7443 ;
- détecte un ancien serveur sans HTTPS et le redémarre ;
- réinstalle le runtime si son empreinte a changé.

Au lancement, ShackCore vérifie la version publiée sur https://shackcore.eu. Une version plus récente déclenche une fenêtre proposant d’ouvrir la page de téléchargement, sans téléchargement automatique.

# 11. Dépannage {#depannage}

## 11.1 Aucun accès HTTPS

```bash
ss -ltnp | grep -E ':7300|:7343|:7373|:7388|:7443'
tail -50 ~/.config/shackcore-headless/server.log
```

Vérifier que seul le nouveau serveur écoute sur 7300 et 7388.

## 11.2 Aucun certificat affiché

Le certificat est créé au démarrage effectif. Vérifier `~/.config/shackcore-headless/tls/` et le journal.

## 11.3 Audio absent

- utiliser HTTPS 7388 ou `http://127.0.0.1:7300/` ;
- accepter le certificat ;
- cliquer **ACTIVER L’AUDIO** ;
- autoriser le microphone ;
- sélectionner le CODEC USB et le casque.
- sur smartphone, si le son reste dans l’écouteur, sélectionner **Speakerphone** dans **Microphone (PC)** ; en portrait il est présélectionné s’il existe ;
- garder le micro TX actif (**Démarrer l’audio et le micro automatiquement**) pour que le routage mobile s’applique ;
- les choix audio d’un smartphone ou d’un PC distant sont stockés dans le navigateur de ce client, pas sur le serveur ; effacer les données du site les supprime.

## 11.4 Port série occupé

Le lanceur arrête les processus utilisateur qui gardent le port. Un processus root doit être arrêté manuellement.

## 11.5 CAT absent

```bash
rigctl -m 3073 -r /dev/ttyUSB0 -s 115200 f
```

Vérifier câble, droits, CI-V et `Unlink from [REMOTE]`.

## 11.6 PTT bloqué

Relâcher le bouton ou la barre d’espace, appuyer sur `Échap`, puis couper le PTT sur le poste. La sécurité serveur coupe après 3 minutes.

## 11.7 Le serveur ne démarre pas

Si le lanceur affiche `FAILED: the server did not start` alors que `server.log` contient le bandeau, `[CAT] Données CAT lues` puis `[SIGTERM] arrêt…`, le serveur a démarré puis a été arrêté par le lanceur.

Vérifier la ligne `Interface` du journal :

- `http://127.0.0.1:7300` : le serveur écoute correctement en local ;
- `http://<nom-de-machine>:7300` : le serveur a été lié au nom d’hôte par une variable `HOST` héritée du shell (zsh l’exporte par défaut).

Depuis la version 1.0.49, le lanceur ignore ce `HOST` et écoute sur `0.0.0.0`. Sur une version antérieure :

```bash
env -u HOST ./ShackCore_Headless_1.0.48.AppImage
```

`SHACKCORE_HOST` permet de choisir volontairement une adresse d’écoute. `SHACKCORE_DEBUG=1` affiche le détail des sondes de démarrage.

# 12. Profils d’utilisation : opérateur et SWL {#securite}

ShackCore distingue deux profils d’accès. Le mot **SWL** est utilisé dans toutes les langues ; il n’est pas traduit.

## 12.1 Les deux profils

| Profil | Usage | Accès |
|---|---|---|
| Opérateur | propriétaire légitime | complet : réception, émission, réglages, sécurité |
| SWL | démonstration | réception seule, durée limitée |

Le profil SWL est un mode de démonstration. Il ne bloque jamais le propriétaire légitime.

## 12.2 LAN fiable et accès local

Le LAN fiable est le sous-réseau IPv4 de l’interface LAN principale du serveur. La détection est automatique. La boucle locale `127.0.0.0/8` est également locale. Les autres adresses, y compris les adresses IPv6, sont distantes. ShackCore est utilisé directement, sans reverse proxy ; les en-têtes de proxy ne sont pas pris en compte.

- un navigateur du LAN fiable ouvre le profil opérateur sans mot de passe ;
- une session propriétaire = un navigateur, un onglet ;
- pour le propriétaire, un second onglet, un second navigateur ou un autre appareil est refusé ;
- la session SWL, unique, peut être partagée entre les onglets d’un même navigateur ;
- un onglet actif ou en arrière-plan reste connecté, sans délai d’inactivité ;
- le rafraîchissement du même onglet conserve la session ;
- la fermeture du dernier onglet libère la session, après un court délai de grâce.

Le propriétaire local et le propriétaire distant ne peuvent pas être connectés simultanément. Si un propriétaire distant est connecté et que la station est ouverte sur le LAN, la reprise locale est immédiate et la session distante est révoquée. Si le propriétaire local est connecté, toute tentative distante est refusée.

## 12.3 Accès distant et mot de passe

- sans mot de passe configuré, l’accès distant est limité au profil SWL lorsqu’il est activé ; s’il est désactivé, aucun accès distant n’est possible ;
- le mot de passe est facultatif lors de la première configuration dans le terminal : saisir le mot de passe puis valider par Entrée, ou laisser vide et valider par Entrée pour un accès distant limité à SWL ; la saisie est masquée et n’est jamais affichée dans le résumé ;
- il peut ensuite être initialisé, changé ou réinitialisé depuis **MENU → SÉCURITÉ**, uniquement depuis le LAN ;
- règles : 8 caractères minimum, majuscule, minuscule, chiffre et caractère spécial ; aucune liste de mots de passe interdits ;
- stockage haché avec `scrypt` et sel aléatoire ; le mot de passe n’est jamais écrit dans les journaux ;
- la connexion distante avec mot de passe nécessite HTTPS ; la session utilise un cookie `HttpOnly`, `SameSite=Strict`, `Secure` en HTTPS ;
- il n’existe aucune commande locale de réinitialisation du mot de passe.

Quand un propriétaire est connecté, l’écran distant affiche un bandeau avec son indicatif et la connexion SWL est indisponible.

## 12.4 Profil SWL

Le profil SWL n’est disponible que si aucun propriétaire n’est connecté et si l’interrupteur SWL est activé. Une seule session SWL peut être active. Elle peut être partagée entre les onglets d’un même navigateur (par exemple l’iframe de démonstration et un nouvel onglet), mais reste refusée depuis un autre navigateur ou appareil.

### Interrupteur du profil SWL

Dans **MENU → SÉCURITÉ**, le propriétaire LAN peut activer ou désactiver le profil SWL avec un interrupteur coulissant : **orange = activé**, **gris = désactivé**. Il est **activé par défaut**.

Lorsqu’il est désactivé, aucune session SWL ne peut être ouverte ; le bouton **Connexion SWL** reste visible mais grisé sur l’écran de connexion. Une session SWL éventuellement active est terminée immédiatement avec un message cordial, et le blocage de 5 minutes est conservé. Le propriétaire local et le propriétaire distant ne sont pas affectés. Le changement est enregistré dans le journal. Sans mot de passe distant, plus aucun accès distant n’est alors possible.

- durée stricte : **15 minutes** à compter de l’ouverture ;
- autorisé : accorder la fréquence, changer de VFO A/B, permuter VFO A/B, de mode, de filtre ou de largeur, rappeler une mémoire, ajuster RF et SQL, ainsi que les filtres, la largeur, PBT, NB, NR, notch, AGC, préampli et atténuateur ;
- le premier potentiomètre **AF du transceiver** est forcé à **0** et désactivé pour SWL ;
- RADE V1/V2 : **RX ONLY** est forcé, actif et verrouillé ; le bouton **REPORTER** ouvre le tableau public en **lecture seule** (SWL n’est pas enregistré comme station, l’indicatif « SWL » n’étant pas accepté par FreeDV Reporter) ; les transmissions restent bloquées ;
- **EXPERT CAT** est entièrement désactivé ; les commandes **METER** et **pas d’accord** restent actives ;
- un compte à rebours des 15 minutes est affiché dans le bandeau, entre le QRA et la date, au format « XX mn : XX s avant déconnexion » : **vert** jusqu’à la dernière minute, puis **rouge clignotant** la dernière minute.
- interdit : RIT, XIT, split, puissance TX, syntoniseur/ATU, gain microphone, modification de la configuration, CAT brut, écriture de mémoires, TUNE et toute émission (PTT, CW, RTTY, SSTV, JS8, Mercury, RADE, audio TX, transmission automatique) ;
- les boutons et commandes interdits restent visibles mais grisés, y compris en portrait et en écran carré ;
- l’indicatif affiché est remplacé par **SWL** ;
- une arrivée du propriétaire pendant une session SWL affiche un message cordial avec un compte à rebours de 10 secondes, puis déconnecte la session ;
- la fin d’une session SWL, quelle qu’en soit la cause, déclenche un blocage SWL de 5 minutes ;
- le blocage est global et complété par une restriction IP/cookie ; il commence à la déconnexion effective ;
- l’écran de connexion affiche le compte à rebours ;
- le propriétaire n’est jamais bloqué par ce délai.

## 12.5 Priorité du propriétaire et retour SWL par défaut

Au moment de la déconnexion du dernier onglet propriétaire, ShackCore mémorise son contexte complet : fréquences VFO A et B, VFO actif, mode, filtre, largeur, AF, RF, SQL, puissance TX, gain microphone, préampli, atténuateur, AGC, PBT, NB/NR/notch, RIT/XIT, split, pas d’accord et mode du bargraphe.

À l’ouverture de chaque session SWL, ShackCore réapplique l’état d’écoute par défaut suivant ; le SWL ne démarre donc jamais avec les réglages laissés par le propriétaire ou par la session précédente. Le même état est appliqué à la fin de chaque session SWL — expiration des 15 minutes, fermeture volontaire, déconnexion ou expulsion par le propriétaire :

- fréquence : **7.100 MHz** sur le VFO A ;
- mode : **LSB** (voix), largeur **2400 Hz** ;
- filtre : **FIL1** ;
- **P.AMP OFF** et **ATT OFF** ;
- **NB, NR et notch OFF**, PBT recentré.

Tant que le propriétaire n’a pas repris la main, ces réglages restent dans l’état par défaut ci-dessus. Lorsque le propriétaire se reconnecte après une session SWL, ShackCore lui restitue l’ensemble des réglages qu’il avait laissés à la fin de sa session, y compris ceux qui avaient été modifiés par le SWL. En l’absence d’état propriétaire enregistré, l’état présent au démarrage du serveur sert de repli.

Un redémarrage pendant une session SWL applique le retour par défaut et conserve la restauration du contexte propriétaire pour sa prochaine connexion. Un redémarrage après la fin de la session SWL conserve ce même état par défaut et cette restauration différée. Le blocage de 5 minutes est appliqué dans les deux cas. Le profil SWL ne peut donc jamais laisser la station dans un état incohérent ni empêcher le propriétaire de reprendre la main. La limitation à un seul onglet s’applique au profil propriétaire ; la session SWL peut être partagée entre les onglets d’un même navigateur.

Les périphériques audio du propriétaire (entrée RX, sortie d’écoute, micro TX et sortie TX) sont mémorisés séparément : dans son navigateur et, en secours, côté serveur par adresse IP propriétaire. Ils ne sont pas modifiés par une session SWL et sont restaurés à sa reconnexion.

## 12.6 Journal des connexions

Le journal est conservé 30 jours dans `connections.log`. Chaque ligne est un objet JSON Lines avec :

- horodatage UTC ;
- adresse IP d’origine ;
- profil (`operator`, `SWL` ou `anonymous`) ;
- événement et détail éventuel.

Les ouvertures de session, refus, déconnexions, expulsions, blocages et opérations sur le mot de passe sont enregistrés. Aucun mot de passe ni jeton de session n’y figure. Le journal est consultable depuis **MENU → SÉCURITÉ**, uniquement par le propriétaire LAN.

## 12.7 Sécurité et vie privée

- les fichiers de configuration, d’état d’accès et de journal sont créés avec des permissions restrictives ;
- les paquets ne contiennent aucun profil personnel ;
- le certificat auto-signé chiffre la liaison mais ne remplace pas le mot de passe distant ;
- les échanges sont protégés contre les requêtes cross-origin ; les tentatives de mot de passe sont limitées ;
- l’authentification, les journaux de connexion et la configuration restent locaux ; les seules données envoyées à un service distant sont celles explicitement activées dans les réglages de statistiques.

## 12.8 Mises à jour, statistiques et confidentialité

- Au lancement, ShackCore compare sa version à celle publiée sur https://shackcore.eu. Une version plus récente déclenche une fenêtre, dans la langue de l’interface, proposant d’ouvrir la page de téléchargement ; aucun téléchargement automatique n’est effectué. La vérification peut être désactivée dans **MENU → SÉCURITÉ**.
- Le partage des statistiques de version et des informations de station est désactivé par défaut. Le premier lancement propose un choix explicite, réversible à tout moment dans **MENU → SÉCURITÉ**.
- Si le partage de station est activé, l’indicatif, le prénom, le QRA et le modèle du poste sont chiffrés dans ShackCore avant l’envoi. Le serveur ne conserve que le texte chiffré ; la clé privée de déchiffrement reste dans le navigateur de l’administrateur.
- La présence n’est signalée que lorsque le serveur, la liaison CAT, l’audio et l’accès HTTPS sont opérationnels. La désactivation du partage entraîne l’arrêt des envois et la suppression des données concernées. Le bouton **Supprimer mes données** efface les informations de station.
- Politique de confidentialité : https://shackcore.eu/fr/confidentialite

# 13. Crédits et licences {#credits}

## 13.1 Conception

**Patrick F1FQN**  
Assistance IA : **DeepSeek Flash**  
Bugs et suggestions : **radio.f1fqn@gmail.com**

## 13.2 Composants tiers

| Composant | Rôle | Licence |
|---|---|---|
| Hamlib | CAT / rigctld | LGPL |
| Node.js | Runtime Headless | MIT |
| radae_nopy | RADE V1 | BSD-2 |
| rade_c | RADE V2 | BSD-2 |
| Opus / FARGAN / LPCNet | Codec vocal | BSD / MIT |
| Speex | Rééchantillonnage | BSD-3 |
| sstv (Rust) | Codec SSTV | MIT |
| DeepCW | Décodage CW | MIT |
| DeepRTTY | Décodage RTTY | MIT |
| JS8Call / WFWEB | Codec JS8 | GPL-3.0 |
| Mercury 1.9.28 / HERMES | Modem HF ARQ | GPL-3.0-or-later |
| ONNX Runtime Web | Inférence | MIT |
| DSEG / Barlow / Inter | Polices | OFL-1.1 |
| FreeDV Reporter | Données publiques | service |
| Open-Meteo | Météo | service |

Les textes complets figurent dans `THIRD_PARTY_NOTICES.md` et le dossier `licenses/`.

## 13.3 Licence du projet

ShackCore est distribué sous **AGPL-3.0-only**. Le code source correspondant est fourni avec chaque paquet.

---

# 14. Installation et configuration sur Raspberry Pi {#raspberry-pi}

ShackCore est disponible pour PC Linux x86_64 et pour Raspberry Pi. Cette section décrit l’installation, le premier démarrage et la configuration sur Raspberry Pi. Les versions Windows et macOS sont en cours de développement (voir l’annexe 15).

## 14.1 Image SD BASE prête à l’emploi

| Cible | Image SD BASE à graver | AppImage ARM64 |
| --- | --- | --- |
| Raspberry Pi 2 v1.2, 3, 4, Zero 2 W, CM compatibles | `ShackCore_RPi234_ARMv8_BASE.img.xz` | `ShackCore_Headless_1.0.49_arm64.AppImage` |
| Raspberry Pi 5 | `ShackCore_RPi5_ARMv8_BASE.img.xz` | `ShackCore_Headless_1.0.49_arm64-pi5.AppImage` |

L’image SD BASE est déjà fonctionnelle : elle contient une base ShackCore 1.0.36, le runtime Node.js, Hamlib 5, le service de démarrage et la mise à jour automatique. Il n’y a ni système d’exploitation à installer ni AppImage à copier manuellement. Après la gravure, la station démarre et l’assistant de premier login configure ShackCore.

Les images SD BASE sont des images de base, sans numéro de version : elles ne sont pas reconstruites à chaque mise à jour et se mettent à jour automatiquement au démarrage.

Les images `.img.xz` ne doivent pas être décompressées : gravez-les directement sur une carte SD avec [Balena Etcher](https://etcher.balena.io/). Une carte de 8 Go minimum est recommandée. L’image RPi5 est spécifique au Raspberry Pi 5 ; l’image RPi234 couvre les Raspberry Pi 2 v1.2, 3, 4, Zero 2 W et les cartes CM compatibles.

L’AppImage ARM64 seule s’adresse à ceux qui veulent installer ShackCore sur leur propre système Raspberry Pi OS ou DietPi ARM64 déjà installé ; elle ne contient pas l’image SD. Elle est la même pour les deux variantes ; les noms de fichiers `arm64` et `arm64-pi5` sont distincts pour les statistiques de téléchargement. Hamlib 5 et Node.js sont inclus.

## 14.2 Graver et démarrer

1. Graver l’image correspondant à la carte avec Balena Etcher.
2. Connecter la Raspberry Pi en Ethernet et la démarrer. Le premier démarrage agrandit la partition et peut prendre une minute.
3. Laisser la Pi terminer son démarrage. Elle est ensuite accessible en SSH et, après configuration, via son interface web.

## 14.3 Premier démarrage : SSH recommandé, console de secours

Le premier login recommandé se fait en SSH depuis un poste du même réseau :

       ssh shackcore@shackcore.local

Le mot de passe initial est **shackcore** ; il est fortement recommandé de le changer au premier login. Le clavier de la session SSH est celui de votre ordinateur : la disposition configurée sur la Raspberry Pi ne le modifie pas.

Si un clavier physique est branché sur la Pi, un menu de choix de la disposition s’affiche **avant** le prompt de login. Il se navigue uniquement avec les flèches et Entrée. L’image est livrée en AZERTY ; pour un clavier QWERTY, choisir **US** ou **GB**. Le menu n’apparaît pas sans clavier et ne concerne pas la session SSH.

![Menu de choix de la disposition du clavier sur la console, avant le login](img/rpi-keyboard-menu.png)

Le SSH reste la méthode recommandée, car il évite toute ambiguïté de clavier. La console reste disponible comme solution de secours.

## 14.4 Assistant de premier login

Le premier login lance l’assistant de configuration. Il propose :

- le choix de la langue (français, anglais, espagnol, italien, portugais) ;
- la disposition du clavier de la console (elle n’est pas redemandée si elle a déjà été choisie dans le menu pré-login) ;
- le changement du mot de passe par défaut ;
- le lancement de l’installation interactive de ShackCore.

![Assistant de premier login : choix de la langue](img/rpi-language-menu.png)

## 14.5 Configuration de ShackCore sur Raspberry Pi

L’installation interactive demande le modèle de poste, l’indicatif, le prénom ou le nom, le pays, le fuseau horaire, le QRA, le port USB/CAT et, en option, un mot de passe d’accès distant. Elle valide ensuite la liaison USB/CAT, enregistre la configuration et démarre le service en arrière-plan.

![Assistant de configuration ShackCore : langue, modèle, station, QRA et port USB](img/setup-1.png)

![Mot de passe distant, résumé, validation USB/CAT et démarrage en arrière-plan](img/setup-2.png)

Une fois configuré, le service démarre automatiquement à chaque boot. Pour relancer l’assistant :

       shackcore-setup

## 14.6 Mises à jour automatiques

L’image BASE est déjà fonctionnelle et gère ses mises à jour : il est inutile de se connecter à la Raspberry Pi pour déposer une AppImage dans le cas normal.

Au démarrage, `shackcore-update.service` vérifie le manifeste publié sur `https://shackcore.eu/api/version`. Si une version ARM64 plus récente est disponible, elle est téléchargée, son architecture, sa version et sa somme SHA-256 sont contrôlées, la version en cours est sauvegardée dans `/var/backups/shackcore/`, puis la nouvelle AppImage et son runtime sont installés avant le démarrage de ShackCore. Une AppImage x86_64 est toujours refusée.

Le menu de fin de l’assistant propose également de vérifier et d’installer une mise à jour. Une mise à jour manuelle reste possible pour un système hors ligne : copier une AppImage ARM64 dans `/home/shackcore/updates/` (SFTP/SCP), puis redémarrer la Pi ; `shackcore-update.service` la contrôle et l’installe.

## 14.7 Accès, réseau et sécurité

Une fois configuré, ouvrir :

       https://shackcore.local:7388/

Le certificat HTTPS est auto-signé : accepter l’avertissement une fois. Le login root SSH est désactivé ; l’administration se fait avec `sudo` (ou `sudo -i`). Chaque carte génère ses propres clés SSH et son propre certificat.

Pour plusieurs Raspberry Pi sur le même réseau, modifier `shackcore-hostname` sur la partition de démarrage avant le premier démarrage.

# 15. Annexe — Windows et macOS {#annexes}

Les versions Windows et macOS sont en cours de développement ; leurs sections de téléchargement seront activées lorsqu’elles seront disponibles.

Ce manuel est commun aux versions PC Linux x86_64 et Raspberry Pi. Les cinq langues (français, anglais, espagnol, italien, portugais) sont disponibles dans la section Téléchargements du site.

La fiche de fonctionnement de ShackCore-Headless est jointe à la fin de ce manuel.
