# Image ShackCore pour Raspberry Pi

## Base révisée — correctifs clavier et mise à jour automatique

Les images SD BASE ont été révisées le **23 décembre 2026** pour corriger
l'accès à la console avec un clavier QWERTY ou une autre disposition.

- Un menu de choix de la disposition s'affiche sur la console **avant le
  prompt de login**, uniquement quand un clavier physique est détecté.
- Le menu se navigue aux flèches et à Entrée : aucune saisie de lettres n'est
  nécessaire.
- Le SSH reste la méthode recommandée ; il utilise le clavier du poste client
  et n'est pas affecté par la disposition de la console.
- Le mot de passe par défaut reste `shackcore` ; il doit être changé au
  premier login.
- Le service de mise à jour redémarre ShackCore en mode non bloquant afin
  d’éviter un interblocage avec son propre ordonnancement de démarrage.

Les images sont destinées à être gravées sur une carte SD avec Raspberry Pi
Imager ou Balena Etcher. Elles sont construites à partir des images DietPi
ARM64 Trixie pour RPi234 et RPi5 et intègrent l’AppImage
`ShackCore_Headless_1.0.36_arm64.AppImage` (ou la variante
`ShackCore_Headless_1.0.36_arm64-pi5.AppImage` pour l’image RPi5).

## Mise à jour applicative 1.0.48

Les images SD BASE n’ont pas été reconstruites pour 1.0.48. Elles restent
basées sur l’AppImage 1.0.36 et installeront l’AppImage ARM64 1.0.48 au
démarrage via `shackcore-update` après publication. Leurs dernières révisions
(clavier pré-login et ordonnancement du redémarrage après mise à jour) datent
du 23 décembre 2026. Pour une installation neuve, il suffit de graver l’image
BASE actuelle puis de laisser la mise à jour s’effectuer.

## Livraison de cette version

- image RPi234 : `ShackCore_RPi234_ARMv8_BASE.img.xz` (623 Mio) ;
- SHA-256 RPi234 : `7dfcaef332dc12a324b9874937f10354a674d35aa14c90f40636e4732b0cfb1f` ;
- image RPi5 : `ShackCore_RPi5_ARMv8_BASE.img.xz` (626 Mio) ;
- SHA-256 RPi5 : `099ee20e1b9afba4aa4feae676ea91c9bf3ffc21cc501697817cfcacf52688f6` ;
- contrôle : comparer les sommes avec `SHA256SUMS` de la release ;
- taille décompressée : 4 Gio.

## Nouveautés de la version 2

- l’assistant de premier login propose le choix entre les **5 langues** de
  ShackCore (français, anglais, espagnol, italien, portugais) et toutes ses
  fenêtres sont alors traduites ; la langue choisie est préremplie dans
  l’installation interactive de l’AppImage ;
- la fin de l’assistant ne demande plus le mot de passe sudo : le service est
  démarré par une autorisation sudo limitée. Le dernier écran indique
  **« Appuyez sur Entrée pour fermer cette fenêtre »** ; la session SSH de
  configuration se termine ensuite (reconnexion possible avec le mot de passe
  choisi) ;
- ajout d’un menu de **mise à jour** à la fin de l’assistant : vérification et
  installation automatique depuis shackcore.eu, avec sauvegarde préalable,
  ou affichage de la procédure manuelle ;
- ajout du service `shackcore-update.service`, exécuté au démarrage avant
  ShackCore : il vérifie les AppImage ARM64 déposées, contrôle l’architecture
  et la version, sauvegarde la version courante, donne les droits
  d’exécution et remplace le runtime avant de lancer le service ;
- le site shackcore.eu publie les images SD et les AppImages ARM64 ; la mise à
  jour automatique ARM64 est active.

## Premier démarrage

1. Graver l’image.
2. Démarrer la Pi sur le réseau Ethernet. Le premier démarrage agrandit la
   partition à la taille de la carte et peut prendre une minute.
3. Depuis un poste du même réseau :

   ```text
   ssh shackcore@shackcore.local
   ```

   Mot de passe initial : `shackcore`.

Le premier login lance `shackcore-setup` :

- **choix de la langue** de l’assistant ;
- choix de la disposition du clavier de la console (le clavier de la session
  SSH reste celui du poste) ;
- proposition de changer le mot de passe par défaut ;
- lancement de l’installation interactive de ShackCore : modèle de poste,
  indicatif, port USB/CAT, mot de passe d’accès web.

Si un clavier physique est branché sur la Pi, le menu de disposition s’affiche
**avant** le prompt de login. L’image démarre en AZERTY ; pour un clavier
QWERTY, choisissez `English (US)` ou `English (UK)` dans ce menu. Le SSH reste
la méthode recommandée.

Le menu de fin de configuration propose de vérifier les mises à jour. Le
dernier écran demande d’appuyer sur Entrée ; le shell de configuration est
remplacé par l’assistant, donc la session SSH se ferme à ce moment-là. Il
suffit de se reconnecter avec le mot de passe choisi.

Le service ShackCore est activé pour démarrer automatiquement au boot. Le
login SSH root est désactivé ; l’administration se fait avec `sudo` (ou
`sudo -i`).

L’interface web est disponible après configuration sur :

```text
https://shackcore.local:7388/
```

Le certificat est auto-signé : accepter l’avertissement une fois dans le
navigateur. Le certificat est généré pour le nom d’hôte courant et n’est plus
lié à l’adresse DHCP.

## Mises à jour

### Automatique depuis shackcore.eu

Au démarrage, `shackcore-update.service` vérifie la dernière version publiée
sur shackcore.eu et installe automatiquement l’AppImage **ARM64** si elle est
plus récente. Le menu de fin d’installation et la commande `sudo
shackcore-update --install-latest` permettent aussi de déclencher cette
vérification. L’architecture, la version et la somme SHA-256 sont contrôlées,
la version en cours (AppImage et runtime) est sauvegardée dans
`/var/backups/shackcore/`, puis la nouvelle version est installée et ShackCore
redémarre. Aucune AppImage n’est à déposer manuellement dans le cas normal.

Le site publiant désormais les AppImages ARM64, la mise à jour automatique
ARM64 est active. L’automatisme refuse toujours une AppImage x86_64 : il
n’installe jamais une version x86_64 sur la Raspberry Pi.

### Manuelle par dépôt sur la carte

Déposez une AppImage ARM64 dans :

```text
/home/shackcore/updates/
```

Depuis un poste du réseau, avec l’utilisateur `shackcore` :

```bash
scp ShackCore_Headless_1.0.36_arm64.AppImage \
    shackcore@shackcore.local:/home/shackcore/updates/
```

Le dossier est directement accessible en SFTP. On peut aussi copier
l’AppImage dans `/opt/shackcore/` avec `sudo` (ou sur la partition Linux de la
carte SD depuis un poste Linux). Le nom doit suivre
`ShackCore_Headless_<version>_arm64.AppImage` ; une AppImage x86_64 est
refusée.

Au redémarrage, `shackcore-update.service` s’exécute avant ShackCore :
architecture ARM64, version, éventuelle somme SHA-256, sauvegarde de la version
courante, copie dans `/opt/shackcore/`, `chmod 755` et remplacement du runtime.
Le service ShackCore démarre ensuite avec la nouvelle version. Le résultat est
consigné dans :

- `/home/shackcore/updates/LAST-RESULT.txt` ;
- `/var/log/shackcore-update.log`.

Commandes utiles :

```bash
sudo shackcore-update --status
sudo shackcore-update --check
sudo shackcore-update --install-latest
sudo shackcore-update --boot
```

La sauvegarde de la version précédente se trouve dans
`/var/backups/shackcore/`. Pour revenir en arrière, replacer l’AppImage
sauvegardée dans `/opt/shackcore/` et redémarrer ; le runtime est reconstruit
à partir de cette AppImage.

## Comptes

| Compte | Mot de passe | Usage |
| --- | --- | --- |
| `shackcore` | `shackcore` (à changer) | Login SSH, administration via `sudo`, exécution de ShackCore |
| `root` | verrouillé | Pas de login SSH direct ; `sudo` uniquement |
| `dietpi` | verrouillé | Compte historique DietPi désactivé |

## Plusieurs Raspberry Pi sur le même réseau

Le nom par défaut est `shackcore.local`. Avant le premier démarrage, éditer
le fichier `shackcore-hostname` à la racine de la partition de démarrage et
mettre par exemple `shackcore-1`, `shackcore-2`, etc. Le nom mDNS, le
certificat et l’adresse web suivront ce nom.

Le fichier `README-SHACKCORE.txt` est également copié à la racine de la
partition de démarrage.

## Paquets et services ajoutés

- Avahi (`avahi-daemon`, `avahi-utils`, `libnss-mdns`) avec IPv4 uniquement ;
- IPv6 désactivé au niveau du noyau et dans Avahi ;
- PulseAudio en mode système, accessible par le groupe `pulse-access` ;
- Python 3 (stdlib) pour les relais PTT Bluetooth (moniteur HCI et SPP) ;
- AppImage ShackCore dans `/opt/shackcore/` ;
- service `shackcore-headless.service` exécuté avec l’utilisateur
  `shackcore`, utilisant le runtime extrait par l’AppImage et un certificat
  TLS stable, avec `CAP_NET_RAW` pour lire passivement le moniteur Bluetooth
  du noyau (bouton PTT HFP des micros INRICO) ;
- service `shackcore-update.service`, exécuté avant ShackCore pour vérifier
  l’AppImage et appliquer les mises à jour ARM64 ;
- service `shackcore-hostname.service` qui applique le nom de la partition
  de démarrage ;
- service `shackcore-pulseaudio-system.service` ;
- zram-Swap DietPi et RAMlog conservés.

La capabilité `CAP_NET_RAW` du service ShackCore est nécessaire au bouton PTT
Bluetooth HFP (moniteur Bluetooth du noyau). Une image antérieure doit être
régénérée ou son unité `shackcore-headless.service` complétée manuellement.

## Construire l’image

Sur la Raspberry Pi (ARM64, root), avec l’image de base DietPi et les
éléments suivants disponibles :

- `/root/shackcore-image/dietpi-base.img` (image décompressée) ;
- `/root/shackcore-image/image/` (ce dossier) ;
- `/opt/shackcore/ShackCore_Headless_*_arm64.AppImage` ;

Commande :

```bash
bash /root/shackcore-image/image/build-image.sh \
  /root/shackcore-image/dietpi-base.img \
  /root/shackcore-image/ShackCore_RPi234_ARMv8_Trixie.img
```

Le script agrandit l’image à 4 Gio, installe les paquets, applique les
fichiers de `overlay/` et `boot-overlay/`, configure les comptes et services,
nettoie l’image puis produit `ShackCore_RPi234_ARMv8_Trixie.img.xz` et son
SHA-256.

## Validations effectuées pour la version 2

- image décompressée, montée et contrôlée : comptes verrouillés, utilisateur
  `shackcore` UID 1001 et groupes, sudoers, absence de secrets d’hôte, absence
  de configuration/station, AppImage et SHA-256 ;
- assistant exécuté dans un conteneur avec simulation des menus pour les 5
  langues : parcours complet, langue préremplie dans la configuration de
  l’AppImage, absence de sudo général, appui sur Entrée final et libellé
  « fermer la fenêtre » ;
- règle sudoers : redémarrages de service et mise à jour automatique autorisés
  sans mot de passe, autres commandes sudo refusées sans mot de passe ;
- mise à jour automatique testée avec un site ARM64 simulé : téléchargement,
  contrôle SHA-256, sauvegarde, installation ; refus d’un site x86_64 sans
  téléchargement ;
- mise à jour manuelle au boot testée : vérification, sauvegarde, `chmod 755`,
  remplacement du dépôt ; logique de remplacement du runtime testée avec un
  AppImage factice et l’arborescence réelle de l’AppImage ARM64 ;
- le boot complet de cette image v2 sur une carte SD vierge et une Raspberry
  Pi n’a pas été rejoué après la préparation hors ligne. Le boot de l’image
  précédente avait été validé sur la Pi de test.

## Limites et points d’attention

- Le login initial utilise `shackcore`, pas `root`. Le login root SSH est
  volontairement désactivé.
- Le mot de passe initial `shackcore` est connu : le changer au premier login
  et ne pas exposer SSH avant. L’assistant de premier login propose le
  changement.
- mDNS doit être disponible sur le poste client. Windows nécessite souvent
  Bonjour ; Linux avec Avahi/`nss-mdns` ou `systemd-resolved` avec
  `MulticastDNS=yes` ; Firefox Flatpak nécessite que le `systemd-resolved` de
  l’hôte réponde en mDNS.
- Ces images sont des images DietPi pour Raspberry Pi 2 v1.2, 3, 4, Zero 2 W
  et cartes CM compatibles (ARMv8 64 bits), ainsi que pour Raspberry Pi 5.
- Le certificat `.local` ne peut pas être signé par une autorité publique :
  l’avertissement de certificat auto-signé est normal.
- La mise à jour automatique ARM64 utilise l’AppImage ARM64 publiée sur
  shackcore.eu ; le site publie désormais les deux architectures.
- La partition de démarrage FAT ne peut pas contenir l’AppImage de 121 Mo ;
  la mise à jour manuelle passe par `/home/shackcore/updates/` (SFTP/SCP) ou
  `/opt/shackcore/`.
