# FreeDV Reporter (tableau de bord)

## Principe

`lib/freedv-reporter.js` ouvre une connexion Socket.IO/Engine.IO en **lecture
seule** vers `ws://qso.freedv.org/socket.io/` et reconstruit la liste des
stations connectées. Le navigateur interroge ensuite
`/api/reporter/stations` toutes les 1,5 s.

En mode tableau seul, le serveur ne publie pas la station locale :
l'authentification est `{"role":"view","protocol_version":2}`. Aucun
`freq_change`, `tx_report` ou `rx_report` n'est envoyé.

Quand le modem RADEv1 est activé, le serveur bascule en rôle `report` avec
l'indicatif et le QRA de la station ; il envoie alors `freq_change`,
`tx_report` (RADEV1) et, à réception d'un EOO, `rx_report`. À la
désactivation, il envoie `freq 0` puis repasse en lecture seule ou s'arrête.

## Données

- `new_connection` : indicatif, QRA, version, RX only ;
- `freq_change` : fréquence, mode ;
- `tx_report` : mode et état TX/RX ;
- `rx_report` : SNR, station reçue, station réceptrice ;
- `message_update` : message libre saisi dans RADEv1 ;
- `remove_connection`.

Le champ `heardSnr` est le meilleur SNR avec lequel la station a été reçue
par une autre station ; à défaut, le dernier SNR local de la station est
affiché. Le continent est déduit du QRA Maidenhead (`continentFromGrid`).

## Filtrage

Le tableau propose un filtre par **continent**, calculé à partir du QRA
Maidenhead. Sans filtre, toutes les stations sont affichées mais les stations
en cours de communication passent en premier :

1. stations en TX ;
2. stations en QSO (indicatif reçu connu) ;
3. autres stations, triées par SNR puis indicatif.

Le SNR reste affiché comme information, mais n'est plus un critère de
filtrage.

## Limites

- dépend de la disponibilité de qso.freedv.org ;
- nécessite Node.js 22+ pour le WebSocket global du serveur ;
- les SNR sont ceux rapportés par les stations, pas une mesure locale ;
- le tableau est rafraîchi par polling de 1,5 s, pas par SSE.
