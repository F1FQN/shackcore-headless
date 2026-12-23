SHACKCORE - IMAGE RASPBIAN / DIETPI ARM64
=========================================

Premier démarrage
-----------------
1. Écrivez l'image sur la carte SD (Pi Imager, Balena Etcher, etc.).
2. Insérez la carte et démarrez la Raspberry Pi reliée au réseau Ethernet.
   Le premier démarrage agrandit la partition et prend environ une minute.
3. Connectez-vous en SSH depuis un poste du même réseau :

       ssh shackcore@shackcore.local

   Mot de passe initial : shackcore

   Le premier login par SSH démarre l'assistant. Il propose d'abord le choix
   de la langue (français, anglais, espagnol, italien, portugais), puis permet
   de :
     - choisir la disposition du clavier de la console ;
     - remplacer le mot de passe par défaut ;
     - lancer l'installation interactive de ShackCore.

   Le clavier de la session SSH reste celui de votre ordinateur. Le réglage
   du clavier s'applique au clavier branché directement sur la Raspberry Pi.

   Console physique : si un clavier est branché sur la Pi, un menu de choix
   de la disposition s'affiche AVANT le prompt de login. L'image démarre en
   AZERTY ; choisissez « English (US) » ou « English (UK) » pour un clavier
   QWERTY. Le menu se navigue aux flèches et à Entrée, sans saisir de lettres.
   Le SSH reste la méthode recommandée : il utilise le clavier de votre poste
   et évite toute ambiguïté de disposition.
   À la fin de l'assistant, appuyez sur Entrée pour fermer la fenêtre : la
   session SSH de configuration se termine. Vous pouvez ensuite vous
   reconnecter avec le mot de passe choisi.

4. Interface web, une fois ShackCore configuré :

       https://shackcore.local:7388/

   Le certificat HTTPS est auto-signé : acceptez l'avertissement une fois
   dans le navigateur.

Le poste client doit savoir résoudre les noms mDNS (.local) : sous Linux,
Avahi/nss-mdns ou systemd-resolved avec MulticastDNS=yes ; sous Windows,
Bonjour est souvent nécessaire. Le premier démarrage peut redémarrer une
fois pour agrandir la partition de la carte SD.

Comptes et administration
--------------------------
- Utilisateur principal : shackcore
- Mot de passe initial   : shackcore (à changer au premier login)
- Administration         : sudo, ou sudo -i pour un shell root
- SSH root direct        : désactivé
- Chaque carte génère ses propres clés SSH et son propre certificat TLS.

Le service ShackCore démarre automatiquement au démarrage. Pour relancer
l'assistant de configuration :

       shackcore-setup

Mises à jour
------------
Au démarrage, l'image vérifie shackcore.eu et installe automatiquement une
AppImage ARM64 plus récente si elle existe. La version en cours est
sauvegardée dans /var/backups/shackcore/. L'assistant propose aussi cette
vérification à la fin de la configuration. Aucune AppImage n'est à déposer
manuellement dans le cas normal.

Mise à jour manuelle : déposez une AppImage ARM64 dans

       /home/shackcore/updates/

(accessible en SFTP/SCP avec l'utilisateur shackcore), puis redémarrez.
Au boot, le système vérifie l'architecture et la version, sauvegarde la
version en cours, installe la nouvelle AppImage, lui donne les droits
d'exécution et remplace le runtime avant de lancer ShackCore.

Le site shackcore.eu propose l'AppImage x86_64 pour PC Linux et les
AppImage ARM64/aarch64 pour les Raspberry Pi. Sur la Pi, utilisez uniquement
une AppImage ARM64 ; une AppImage x86_64 est refusée par le système.

Plus d'informations : /home/shackcore/updates/README-UPDATE.txt

Plusieurs Raspberry Pi sur le même réseau
-----------------------------------------
Le nom par défaut est shackcore.local. Si plusieurs ShackCore doivent
cohabiter sur le même réseau, modifiez le fichier

       shackcore-hostname

à la racine de la partition de démarrage (visible sur la carte SD) AVANT le
premier démarrage. Mettez par exemple shackcore-1, shackcore-2, etc.
Le nom mDNS, le certificat HTTPS et l'adresse d'accès suivront ce nom.

FRP
---
Le client frpc 0.72.1 est installé dans /usr/local/bin/frpc. Son service est
désactivé et /etc/frp/frpc.toml ne contient qu'un modèle à compléter.
Configurez vos tunnels vous-même, puis activez le service frpc.

Matériel
--------
Deux variantes d'image DietPi ARMv8 64 bits sont proposées :
- RPi234 : Raspberry Pi 2 v1.2, 3, 4, Zero 2 W et modèles CM compatibles ;
- RPi5 : Raspberry Pi 5.

Utilisez la variante correspondant à votre carte. L'AppImage ARM64 est la
même pour les deux variantes ; les fichiers portent des noms distincts
(arm64 et arm64-pi5) pour les statistiques de téléchargement.

Sécurité
--------
Après le premier login, remplacez le mot de passe par défaut. Si vous
exposez la machine via FRP, protégez aussi l'accès SSH et l'interface web.

Aide
----
Les messages d'état sont disponibles avec :

       sudo systemctl status shackcore-headless.service
       sudo journalctl -u shackcore-headless.service
       cat ~/.config/shackcore-headless/server.log
       sudo shackcore-update --status
