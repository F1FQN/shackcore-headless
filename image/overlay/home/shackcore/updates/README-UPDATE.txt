SHACKCORE - MISE A JOUR MANUELLE DE L'APPIMAGE
==============================================

Deposez dans ce dossier une AppImage ARM64 de ShackCore, puis redemarrez la
Raspberry Pi. Le service shackcore-update verifie le fichier au demarrage,
avant de lancer ShackCore.

Fichier attendu
---------------
Une AppImage pour ARM64/aarch64 (Raspberry Pi 3, 4, Zero 2 W, CM). Elle doit
etre nommee par exemple :

    ShackCore_Headless_1.0.36_arm64.AppImage

Le nom de version peut aussi etre suivi d'autres informations, mais doit
commencer par ShackCore_Headless_<version>. Le systeme refuse toute AppImage
x86_64. Sur la Raspberry Pi, utilisez l'AppImage ARM64/aarch64.

Copie par SFTP/SCP
------------------
Depuis un poste du reseau, avec l'utilisateur shackcore :

    scp ShackCore_Headless_1.0.36_arm64.AppImage \
        shackcore@shackcore.local:/home/shackcore/updates/

Ce dossier est directement accessible en SFTP avec le compte shackcore.
Vous pouvez aussi copier l'AppImage dans /opt/shackcore/ avec sudo, mais le
dossier /home/shackcore/updates/ est la methode recommandee.

Ce qui se passe au demarrage
----------------------------
1. L'architecture ARM64, le nom/version et l'eventuelle somme SHA-256 sont
   verifies.
2. La version en cours (AppImage et runtime) est sauvegardee dans
   /var/backups/shackcore/.
3. La nouvelle AppImage est copiee dans /opt/shackcore/, avec les droits
   d'execution (chmod 755).
4. Le runtime Node/Hamlib/ShackCore est remplace a partir de la nouvelle
   AppImage.
5. ShackCore demarre avec la nouvelle version.

Si le fichier est invalide ou plus ancien que la version installee, il est
refuse et la version actuelle continue de fonctionner. Le resultat est
enregistre dans LAST-RESULT.txt et dans /var/log/shackcore-update.log.

Mise a jour automatique depuis le site
--------------------------------------
L'assistant de configuration propose de verifier et d'installer une mise a
jour depuis shackcore.eu. Cette option n'installe que les AppImages ARM64.
La version actuelle est sauvegardee avant l'installation.

Le site shackcore.eu doit publier une AppImage ARM64 (aarch64) pour que la
mise a jour automatique s'applique. Une AppImage x86_64 est ignoree.

Restauration
------------
Les versions precedentes sont conservees dans /var/backups/shackcore/. Pour
revenir a une version, copiez l'AppImage sauvegardee dans /opt/shackcore/
avec le nom ShackCore_Headless_<version>_arm64.AppImage, retirez la version
plus recente (ou renommez-la) et redemarrez. Le runtime sera reconstruit a
partir de l'AppImage au demarrage.

Commande de controle
--------------------
    sudo shackcore-update --status
    sudo shackcore-update --check
    sudo shackcore-update --boot

Le journal detaille est dans /var/log/shackcore-update.log.
