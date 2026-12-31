# ShackCore

**Logiciel de contrôle à distance pour émetteurs-récepteurs compatibles avec le protocole CAT / CI-V d’ICOM.**

Conçu par **Patrick (F1FQN)** avec l’assistance de l’IA **DeepSeek Flash**.

**Version documentée : 1.0.48** · **Licence : AGPL-3.0-only** · **Serveur : Linux x86_64 et Raspberry Pi (AppImage unique)** · **Clients : navigateurs web**

## Présentation

ShackCore est un logiciel client-serveur de contrôle d’émetteur-récepteur. Le serveur tourne sous Linux et l’interface est utilisée dans un navigateur web, sur ordinateur, tablette ou smartphone.

Le logiciel permet le contrôle local, le contrôle déporté sur le réseau local et le contrôle distant via Internet. L’accès distant est protégé par mot de passe et le profil SWL permet, en option, de partager la réception seule.

## Nouveautés 1.0.48

- **Tous les modes sur un seul écran** : CW, RTTY, JS8, SSTV, Mercury et RADE V1/V2 utilisent le scope RF d’origine, un en-tête compact, les filtres entre VFO B et les bargraphes et un rail vertical pour LOG, MACROS et AIDE ;
- **Affichage compact sans défilement de mise en page** : waterfall réduit, colonnes SSTV de largeur égale, grille de fréquences RADE en quatre colonnes ;
- **CW MULTI** : le second décodeur partage le bloc de réception en deux volets égaux, chacun avec son propre défilement ;
- **SSTV** : un clic sur l’image reçue, en cours ou terminée, ouvre une grande fenêtre libre mise à jour pendant la réception, avec croix de fermeture ;
- croix de fermeture blanches sur fond rouge pour toutes les fenêtres ;
- reprise des nouveautés 1.0.45 : stockage média centralisé, bibliothèques SSTV/CQ/diffusion/enregistreur, keyer CQ vocal RADE, bauds RTTY étendus et galerie SSTV.

## Aperçu rapide

![Mode CW avec le second décodeur en deux volets égaux](docs/manual/img/cw.png)

![Aperçu agrandi d’une image SSTV reçue](docs/manual/img/sstv-preview.png)

## Fonctionnalités

- contrôle local, contrôle déporté sur le réseau local et contrôle distant via Internet ;
- accès protégé par mot de passe ;
- mode SWL distant optionnel : réception seule, émission désactivée ;
- gestion audio (microphone, haut-parleur ou micro-casque) pour les modes LSB, USB, AM et FM ;
- décodage des modes CW, RTTY, SSTV, JS8, RADE V1, RADE V2 et MERCURY, ainsi que consultation de FreeDV Reporter (d’autres modes seront ajoutés) ;
- journal QSO local avec préremplissage, export/import ADIF et macros par mode ;
- RTTY : profils de démodulation, double décodeur, AFC continu, bauds de 45,45 à 300 Bd et shifts de 170 à 850 Hz ;
- SSTV : auto-sauvegarde côté serveur, galerie des images reçues, correction automatique du slant et préférence persistante ;
- stockage central des médias dans `~/ShackCore` et bibliothèques intégrées (SSTV RX/TX, CQ, diffusion, enregistrements), avec migration des anciens dossiers, import par glisser-déposer et mode USB portable ;
- RADE : keyer CQ vocal enregistrable (45 s max), bibliothèque CQ et état d’écoute SWL par défaut ;
- JS8 : réception serveur simultanée des cinq sous-modes ;
- RADE V2 en USB sur toutes les bandes, journal QSO depuis FreeDV Reporter et filtres/préampli/atténuateur pilotés par CI-V direct ;
- scope RF réel de l’IC-7300, waterfall et auto-calage ;
- scope 3D à surface perspective, waterfall 2D, curseur et bande passante synchronisés, couleurs alignées sur le waterfall ;
- bouton SCOPE 2D/3D, moyenne waterfall dédiée OFF/×2/×4/×8 et 60 m protégé du gel par passage automatique en CENTER ;
- AUDIO et MENU intégrés dans l’écran principal, avec profils de voix et BEEP ROGER réservé aux modes LSB, USB, AM et FM ;
- mode CW intégré à l’écran principal avec le scope RF d’origine, le décodage et l’émission sur la même vue ;
- tous les modes CW, RTTY, JS8, SSTV, Mercury et RADE V1/V2 intégrés à l’écran principal avec le scope RF d’origine, affichage compact et rail d’actions LOG/MACROS/AIDE ;
- PTT et micro Bluetooth (INRICO B01/B02) via HFP/SPP ou relais sur le PC du navigateur ;
- grille VFO 100 Hz par défaut, pas fin 10 Hz avec RIT/XIT ou après auto-calage, et voyants AGC F/M/S ;
- AIDE des modes complète et traduite en cinq langues, avec la documentation des boutons ;
- sous-fenêtres JS8 Inbox et FreeDV Reporter flottantes ; les bibliothèques média restent contenues dans la zone du mode ;
- faders horizontaux de précision et réglage **GAIN AUDIO USB** (USB_AF) ;
- restauration du contexte de voix à la reconnexion après un mode DATA ;
- deux VU-mètres analogiques S/PC en réception et PO/ROS ou ALC/COMP en émission, avec commutation automatique et touche **METER** ;
- touches écran **AUTO TUNE** et **SPAN**, modes de décodage plein écran en portrait, et bouton **EFFACER** qui efface aussi les données reçues CW, RTTY et Mercury ;
- reprise automatique de la liaison CAT après reconnexion de rigctld, session SWL partagée entre les onglets et filtres SWL débloqués ;
- profil SWL par défaut appliqué à l’ouverture et à la fin de chaque session : 7.100 MHz, LSB, FIL1, préampli et atténuateur coupés, NB/NR/notch coupés ; le propriétaire retrouve ses réglages à sa reconnexion ;
- interface claire, intuitive et centrée sur l’essentiel, avec des préréglages pour certains modes ;
- enregistrement audio au format MP3 ;
- lecteur et lanceur de messages audio WAV et MP3 ;
- pilotage complet de l’émetteur-récepteur ;
- interface et documentation en cinq langues : FR, EN, ES, IT et PT ;
- version check au lancement, consentement réversible et statistiques de station chiffrées de bout en bout ;
- serveur Linux distribué sous forme d’un fichier AppImage unique ;
- clients navigateur sur Linux, Windows, macOS, Android, iOS et autres systèmes compatibles ;
- logiciel 100 % gratuit et open source, sous licence AGPL-3.0-only.

## Limites

- contrôle CAT / CI-V via Ethernet : option implémentée à titre expérimental, en attente de retours de testeurs ;
- non conçu pour le trafic de contest ni la gestion de concours ;
- pas de prévisions de propagation, de météo, d’éphémérides ni d’horoscope (humour) ;
- pas de cartographie ;
- pas de pilotage de commutation d’antennes ;
- ne fait pas le café ;
- aucun paiement par carte bancaire ni appel aux dons PayPal.

## Prérequis

### Côté serveur

- Linux x86_64 ;
- terminal interactif pour la première configuration ;
- navigateur web récent ;
- Hamlib 5 est inclus dans l’AppImage : aucune installation de Hamlib n’est nécessaire ;
- PulseAudio ou PipeWire avec `parec` et `pacat` pour le pont audio serveur ;
- pour le bouton PTT Bluetooth (INRICO B01/B02) : `bluez`, `python3` ; l’image Raspberry Pi accorde `CAP_NET_RAW` au service pour lire le moniteur Bluetooth du noyau ; sans cette capabilité, WirePlumber/PipeWire avec journal systemd (`wpctl`, `journalctl`) ; le chemin SPP utilise aussi `python3-dbus` et `python3-gi` ;
- utilisateur membre du groupe `dialout` pour accéder au port série USB.

```bash
sudo usermod -aG dialout "$USER"
```

Déconnectez puis reconnectez la session après l’ajout au groupe `dialout`.

Pour l’accès distant depuis Internet, le serveur doit être joignable sur le port HTTPS **7388** : redirection de port sur le routeur ou accès par VPN.

### Côté navigateur distant

Lorsque le B01/B02 est appairé au PC du navigateur et que ShackCore tourne sur
une autre machine, le serveur ne voit pas ce Bluetooth. Sur le PC du navigateur,
dans la session graphique, avec Node.js et `xdotool`, lancer
`node tools/bluetooth-ptt-client.js`. Le relais écoute le HFP local et simule
la barre d’espace ; garder l’onglet ShackCore au premier plan, sans champ de
saisie actif. Si le serveur et le navigateur sont sur le même PC, le relais se suspend automatiquement (s’il est lancé par l’autostart). Pour le démarrer automatiquement à chaque ouverture de session :
`tools/install-bt-ptt-client-autostart.sh` (retrait : `--remove`).

Le relais interroge `/api/health` sur `127.0.0.1:7300` et `127.0.0.1:7388` : s’il détecte un serveur ShackCore local, il se suspend automatiquement et reprend dès que ce serveur disparaît. L’entrée d’autostart reste installée.

### Côté émetteur-récepteur

Reliez un câble USB de bonne qualité, blindé de préférence, entre l’ordinateur et l’émetteur-récepteur. Des ferrites clipsables peuvent être ajoutées à chaque extrémité.

Programmez au préalable l’émetteur-récepteur. Exemple pour l’ICOM IC-7300 ; l’adresse CI-V peut varier selon le modèle :

```text
MENU → SET → CONNECTORS → CI-V

CI-V Baud Rate       : Auto
CI-V Address         : 94h
CI-V Transceive      : OFF
CI-V USB Port        : Unlink from [REMOTE]
CI-V USB Baud Rate   : 115200
CI-V USB Echo Back   : OFF
```

## Premier démarrage

### 1. Préparer l’émetteur-récepteur

Mettez l’émetteur-récepteur sous tension. Laissez-le en veille ou éteint selon la procédure habituelle : ShackCore tentera de le réveiller lors de la validation USB/CAT.

### 2. Rendre l’AppImage exécutable et la lancer

Depuis un terminal :

```bash
cd /chemin/vers/ShackCore_Headless_1.0.48
chmod +x ShackCore_Headless_1.0.48.AppImage
./ShackCore_Headless_1.0.48.AppImage
```

L’AppImage peut également être lancée depuis l’interface graphique. Un double-clic ouvre automatiquement une fenêtre de terminal.

Le paquet fournit aussi le lanceur portable `ShackCore_Headless_1.0.48`, utile lorsque FUSE n’est pas disponible.

### 3. Suivre l’assistant interactif

L’assistant de premier démarrage est affiché dans le terminal. Il est en anglais ; l’interface web utilisera ensuite la langue choisie.

L’assistant demande :

1. la langue parlée ;
2. le modèle d’émetteur-récepteur compatible ;
3. l’indicatif ;
4. le prénom ou le nom ;
5. le pays ;
6. la validation du fuseau horaire ;
7. le locator QRA (Maidenhead) ;
8. la validation du port série USB ;
9. un mot de passe distant facultatif.

![Assistant de premier démarrage : langue, modèle, station, QRA et port USB](docs/manual/img/setup-1.png)

> **Mot de passe facultatif.** Laissez le champ vide et appuyez sur Entrée pour limiter l’accès distant au profil SWL. Le mot de passe pourra être défini ou modifié plus tard dans **MENU → SÉCURITÉ**, uniquement depuis le réseau local. S’il est renseigné, il doit contenir au moins 8 caractères, avec majuscule, minuscule, chiffre et caractère spécial.

La configuration est enregistrée dans :

```text
~/.config/shackcore-headless/config.json
```

Pour réinitialiser entièrement l’installation, supprimez le dossier `~/.config/shackcore-headless` puis relancez l’assistant.

### 4. Confirmer et valider

Confirmez avec **Yes, continue**, ou recommencez avec **No, start over**.

![Mot de passe distant, résumé, validation USB/CAT et démarrage en arrière-plan](docs/manual/img/setup-2.png)

ShackCore valide ensuite la liaison USB/CAT. En cas d’échec, l’assistant propose de réessayer, de changer de port USB, de recommencer entièrement ou de quitter.

Une fois la validation réussie, le serveur démarre en arrière-plan et affiche l’URL de connexion, par exemple :

```text
https://192.168.xxx.xxx:7388
```

Le serveur démarre également sur `http://<IP>:7300/`, qui redirige vers HTTPS.

### 5. Ouvrir le navigateur

Ouvrez un navigateur web récent et saisissez l’adresse HTTPS affichée.

Un avertissement de sécurité est normal : le certificat TLS est auto-signé. Acceptez l’exception pour continuer.

Autorisez l’accès audio et au microphone si le navigateur le demande, puis ouvrez le menu **AUDIO** pour choisir vos périphériques. Un micro-casque est recommandé.

La connexion fonctionne également en Wi-Fi depuis un smartphone ou une tablette avec la même adresse.

## Prise en main

- ouvrez **MENU** pour parcourir les réglages disponibles, ajuster les paramètres et gérer les mémoires ;
- utilisez les commandes de l’interface pour le VFO A/B, la fréquence, le mode, le filtre, le PTT et l’audio ;
- les modes et leurs préréglages sont accessibles depuis l’interface principale.

## Utilisation

L’exploitation est pensée pour rester simple et directe, avec des automatismes qui réduisent les manipulations répétitives.

- les profils automatiques par mode ajustent AGC, compresseur, largeur, puissance et surveillance SSTV ;
- le menu **MENU** regroupe les réglages de la station, de l’audio, des mémoires et de la sécurité ;
- les modes décodés disposent de leurs propres panneaux et réglages ;
- l’émission peut être contrôlée par PTT, parole ou messages audio WAV/MP3.

## Accès local, distant et SWL

| Accès | Authentification | Profil |
|---|---|---|
| Réseau local | automatique pour un navigateur du LAN fiable | opérateur |
| Internet | mot de passe distant, obligatoirement en HTTPS | opérateur |
| Internet, si activé | anonyme, réception seule | SWL |

Le mot de passe défini lors de l’initialisation, ou plus tard, régit l’accès distant.

- **Réseau local** : aucun mot de passe n’est demandé pour un navigateur du LAN fiable.
- **Internet** : le mot de passe est requis pour accéder à l’ensemble des fonctions.
- **Sans mot de passe configuré** : l’accès distant est limité au profil SWL lorsqu’il est activé. Si le profil SWL est désactivé, aucun accès distant n’est possible.
- **Mode SWL** : accès anonyme en réception seule, émission et commandes d’émission interdites, filtres et réglages de réception autorisés, limité à 15 minutes ; la session peut être partagée entre les onglets d’un même navigateur, suivi d’un blocage de 5 minutes.
- **Priorité de l’opérateur** : si vous reprenez le contrôle, localement ou à distance, la session SWL est informée par un message cordial avec compte à rebours de 10 secondes, puis coupée. En local, la reprise est immédiate. Tant que votre navigateur reste connecté en session propriétaire, aucune connexion anonyme n’est acceptée.
- **Sessions** : une seule session propriétaire et une seule session SWL peuvent être actives à la fois ; la session propriétaire est liée à un seul onglet, tandis que la session SWL peut être partagée entre les onglets d’un même navigateur. Le propriétaire local et le propriétaire distant ne peuvent pas être connectés simultanément.
- **Gestion du mot de passe** : initialisation, changement et réinitialisation uniquement dans **MENU → SÉCURITÉ**, depuis le réseau local.
- **Désactivation** : le mode SWL peut être désactivé à tout moment dans **MENU → SÉCURITÉ** ; l’accès distant reste alors réservé au propriétaire muni du mot de passe.

## Mises à jour et confidentialité

- **Vérification de version** : au lancement, ShackCore compare sa version à celle publiée sur https://shackcore.eu. Si une version plus récente existe, une fenêtre localisée propose d’ouvrir la page de téléchargement ; aucun téléchargement n’est lancé automatiquement. Le réglage se trouve dans **MENU → SÉCURITÉ**.
- **Consentement** : le partage des statistiques de version et des informations de station est désactivé par défaut. Le premier lancement demande un choix explicite, modifiable à tout moment. La désactivation supprime les données concernées ; le bouton **Supprimer mes données** efface les informations de station.
- **Présence** : elle n’est envoyée que lorsque le serveur, la liaison CAT, l’audio et l’accès HTTPS sont opérationnels.
- **Chiffrement** : les informations de station (indicatif, prénom, QRA, modèle) sont chiffrées avant l’envoi avec la clé publique de l’administration. Le serveur ne conserve que le texte chiffré et ne détient jamais la clé privée.
- **Politique de confidentialité** : https://shackcore.eu/fr/confidentialite

## Téléchargements, documentation, support et contact

| Ressource | Lien |
|---|---|
| **WEB** | [https://shackcore.eu](https://shackcore.eu) |
| Station distante | [https://shackcore.eu/fr/station-distante](https://shackcore.eu/fr/station-distante) |
| IC-7300 à distance | [https://shackcore.eu/fr/ic-7300-a-distance](https://shackcore.eu/fr/ic-7300-a-distance) |
| Groupe Telegram | [https://t.me/shackcore](https://t.me/shackcore) |
| **GITHUB** | [https://github.com/F1FQN/shackcore-headless](https://github.com/F1FQN/shackcore-headless) |
| Contact | [radio.f1fqn@gmail.com](mailto:radio.f1fqn@gmail.com) |

La documentation complète est fournie avec chaque version, en français, anglais, espagnol, italien et portugais.

## Licence et crédits

- **Conception** : Patrick (F1FQN) ;
- **Assistance IA** : DeepSeek Flash ;
- **Licence** : AGPL-3.0-only ;
- **Projet indépendant** : ShackCore n’est affilié, approuvé ni sponsorisé par aucun fabricant. Les noms de modèles et les marques cités appartiennent à leurs propriétaires respectifs et servent uniquement à décrire la compatibilité ;
- les composants tiers et leurs licences sont détaillés dans [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
