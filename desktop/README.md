# ShackCore — lanceur desktop

Ce dossier contient l'enveloppe Electron du livrable AppImage.

- `main.js` démarre le serveur Node existant, ouvre l'interface maximisée et
  arrête complètement le serveur lorsque la fenêtre est fermée.
- Une icône de barre des tâches reste disponible pendant l'exécution.
- Le serveur continue de répondre aux téléphones et autres navigateurs du
  réseau local sur le port 7300.

## Construction

```bash
npm install
npm run build:linux    # AppImage x64
```

La construction Windows sera ajoutée dans une étape ultérieure.
