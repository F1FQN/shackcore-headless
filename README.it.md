# ShackCore

**Software di controllo remoto per ricetrasmettitori compatibili con il protocollo CAT / CI-V di ICOM.**

Progettato da **Patrick (F1FQN)** con l’assistenza dell’IA **DeepSeek Flash**.

**Versione documentata: 1.0.48** · **Licenza: AGPL-3.0-only** · **Server: Linux x86_64 e Raspberry Pi (AppImage unico)** · **Client: browser web**

## Presentazione

ShackCore è un software client-server per il controllo del ricetrasmettitore. Il server gira su Linux e l’interfaccia si utilizza da un browser web, su computer, tablet o smartphone.

Il software consente il controllo locale, il controllo remoto sulla rete locale e il controllo a distanza via Internet. L’accesso remoto è protetto da password e il profilo SWL permette, in opzione, di condividere la ricezione in sola ascolto.

## Novità della 1.0.48

- **Tutte le modalità su un unico schermo**: CW, RTTY, JS8, SSTV, Mercury e RADE V1/V2 usano lo scope RF originale, un’intestazione compatta, filtri tra VFO B e i bargrafi e un rail verticale per LOG, MACROS e AIUTO;
- **Layout compatto senza scorrimento della pagina**: waterfall ridotto, colonne SSTV di pari larghezza, griglia delle frequenze RADE a quattro colonne;
- **CW MULTI**: il secondo decodificatore divide l’area di ricezione in due riquadri uguali, ciascuno con il proprio scorrimento;
- **SSTV**: un clic sull’immagine ricevuta, in corso o completa, apre una grande finestra libera aggiornata durante la ricezione, con croce di chiusura;
- croci di chiusura bianche su sfondo rosso per tutte le finestre;
- include le novità della 1.0.45: archiviazione centrale dei media, librerie SSTV/CQ/diffusione/registratore, keyer CQ vocale RADE, velocità RTTY estese e galleria SSTV.

## Sguardo rapido

![Modalità CW con il secondo decodificatore diviso in due riquadri uguali](docs/manual/img-it/cw.png)

![Anteprima ingrandita di un’immagine SSTV ricevuta](docs/manual/img-it/sstv-preview.png)

## Funzionalità

- controllo locale, controllo remoto sulla rete locale e controllo a distanza via Internet;
- accesso protetto da password;
- modalità SWL remota opzionale: sola ricezione, trasmissione disattivata;
- gestione audio (microfono, altoparlante o cuffie) per i modi LSB, USB, AM e FM;
- decodifica dei modi CW, RTTY, SSTV, JS8, RADE V1, RADE V2 e MERCURY, oltre alla consultazione di FreeDV Reporter (altri modi saranno aggiunti);
- registro QSO locale con precompilazione, import/export ADIF e macro per modo;
- RTTY: profili di demodulazione, secondo decodificatore, AFC continuo, velocità da 45,45 a 300 Bd e shift da 170 a 850 Hz;
- SSTV: salvataggio automatico sul server, galleria delle immagini ricevute, correzione automatica dello slant e preferenza persistente;
- archiviazione centrale dei media in `~/ShackCore` e librerie integrate (SSTV RX/TX, CQ, diffusione, registrazioni), con migrazione delle vecchie cartelle, import per trascinamento e modalità USB portatile;
- RADE: keyer CQ vocale registrabile (45 s max), libreria CQ e stato di ascolto SWL predefinito;
- JS8: ricezione simultanea sul server dei cinque sottomodi;
- RADE V2 in USB su tutte le bande, registrazione QSO da FreeDV Reporter e filtri/preamplificatore/attenuatore via CI-V diretto;
- scope RF reale dell’IC-7300, waterfall e auto-calibrazione;
- scope 3D in prospettiva, waterfall 2D, cursore e banda passante sincronizzati, colori allineati al waterfall;
- tasto SCOPE 2D/3D, media dedicata del waterfall OFF/×2/×4/×8 e 60 m protetto dal blocco con passaggio automatico a CENTER;
- AUDIO e MENÙ integrati nello schermo principale, con profili voce e BEEP ROGER; il BIP ROGER è attivo solo in LSB, USB, AM e FM;
- modalità CW integrata nello schermo principale con il scope RF originale, decodifica e trasmissione nella stessa vista;
- tutte le modalità CW, RTTY, JS8, SSTV, Mercury e RADE V1/V2 integrate nello schermo principale con lo scope RF originale, layout compatto e rail di azioni LOG/MACROS/AIUTO;
- PTT e microfono Bluetooth (INRICO B01/B02) tramite HFP/SPP o relè sul PC del browser;
- griglia VFO da 100 Hz per impostazione predefinita, passo fine da 10 Hz con RIT/XIT o dopo la calibrazione automatica, e indicatori AGC F/M/S;
- AIUTO delle modalità completo e tradotto in cinque lingue, con la documentazione dei pulsanti;
- sottofinestre JS8 Inbox e FreeDV Reporter flottanti; le librerie multimediali restano nell’area della modalità;
- fader orizzontali di precisione e regolazione **GUADAGNO AUDIO USB** (USB_AF);
- ripristino del contesto voce alla riconnessione dopo una modalità DATA;
- due VU-metri analogici S/PC in ricezione e POTENZA/ROS o ALC/COMP in trasmissione, con commutazione automatica e tasto **METER**;
- tasti schermo **AUTO TUNE** e **SPAN**, modalità di decodifica a schermo intero in verticale e pulsante **CANCELLA** che cancella anche i dati ricevuti CW, RTTY e Mercury;
- ripristino automatico del collegamento CAT dopo la riconnessione di rigctld, sessione SWL condivisa tra le schede e filtri SWL sbloccati;
- valori SWL predefiniti applicati all’apertura e alla fine di ogni sessione: 7.100 MHz, LSB, FIL1, preamplificatore e attenuatore disattivati, NB/NR/notch disattivati; il proprietario ritrova le proprie impostazioni alla riconnessione;
- interfaccia chiara, intuitiva e concentrata sull’essenziale, con impostazioni predefinite per alcuni modi;
- registrazione audio in formato MP3;
- lettore e lanciatore di messaggi audio WAV e MP3;
- controllo completo del ricetrasmettitore;
- interfaccia e documentazione in cinque lingue: FR, EN, ES, IT e PT;
- controllo della versione all’avvio, consenso revocabile e statistiche di stazione cifrate end-to-end;
- server Linux distribuito come singolo file AppImage;
- client browser su Linux, Windows, macOS, Android, iOS e altri sistemi compatibili;
- software 100% gratuito e open source, con licenza AGPL-3.0-only.

## Limiti

- controllo CAT / CI-V via Ethernet: opzione sperimentale in attesa di riscontri dai tester;
- non progettato per il traffico contest o la gestione dei contest;
- nessuna previsione di propagazione, meteo, effemeridi o oroscopo (umorismo);
- nessuna cartografia;
- nessun controllo della commutazione delle antenne;
- non fa il caffè;
- nessun pagamento con carta bancaria né richieste di donazioni PayPal.

## Requisiti

### Lato server

- Linux x86_64;
- terminale interattivo per la prima configurazione;
- browser web recente;
- Hamlib 5 è incluso nell’AppImage: nessuna installazione separata di Hamlib è necessaria;
- PulseAudio o PipeWire con `parec` e `pacat` per il ponte audio del server;
- per il pulsante PTT Bluetooth (INRICO B01/B02): `bluez`, `python3`; l’immagine Raspberry Pi concede `CAP_NET_RAW` al servizio per il monitor Bluetooth del kernel; in mancanza, WirePlumber/PipeWire con journal systemd (`wpctl`, `journalctl`); il percorso SPP usa anche `python3-dbus` e `python3-gi`;
- utente appartenente al gruppo `dialout` per accedere alla porta seriale USB.

```bash
sudo usermod -aG dialout "$USER"
```

Uscire e riconnettersi dopo l’aggiunta al gruppo `dialout`.

Per l’accesso remoto via Internet, il server deve essere raggiungibile sulla porta HTTPS **7388**: inoltro delle porte sul router o accesso tramite VPN.

### Lato browser remoto

Quando il B01/B02 è abbinato al PC del browser e ShackCore gira su un’altra
macchina, il server non vede quel Bluetooth. Sul PC del browser, nella sessione
grafica, con Node.js e `xdotool`, avviare
`node tools/bluetooth-ptt-client.js`. Il relè ascolta l’HFP locale e simula la
barra spaziatrice; mantenere la scheda ShackCore in primo piano, senza un campo
di testo attivo. Se il server e il browser sono sullo stesso PC, il relè si sospende automaticamente (se avviato dall’autostart). Per avviarlo automaticamente a ogni accesso:
`tools/install-bt-ptt-client-autostart.sh` (rimuovere con `--remove`).

Il relè interroga `/api/health` su `127.0.0.1:7300` e `127.0.0.1:7388`: se rileva un server ShackCore locale, si sospende automaticamente e riprende non appena quel server scompare. La voce di autostart resta installata.

### Lato ricetrasmettitore

Collegare un cavo USB di buona qualità, preferibilmente schermato, tra il computer e il ricetrasmettitore. È possibile aggiungere ferriti a clip a entrambe le estremità.

Configurare prima il ricetrasmettitore. Esempio per l’ICOM IC-7300; l’indirizzo CI-V può variare in base al modello:

```text
MENU → SET → CONNECTORS → CI-V

CI-V Baud Rate       : Auto
CI-V Address         : 94h
CI-V Transceive      : OFF
CI-V USB Port        : Unlink from [REMOTE]
CI-V USB Baud Rate   : 115200
CI-V USB Echo Back   : OFF
```

## Primo avvio

### 1. Preparare il ricetrasmettitore

Accendere il ricetrasmettitore. Lasciarlo in standby o spento secondo la procedura abituale: ShackCore proverà a risvegliarlo durante la convalida USB/CAT.

### 2. Rendere eseguibile l’AppImage e avviarla

Da un terminale:

```bash
cd /percorso/ShackCore_Headless_1.0.48
chmod +x ShackCore_Headless_1.0.48.AppImage
./ShackCore_Headless_1.0.48.AppImage
```

L’AppImage può essere avviata anche dall’interfaccia grafica. Un doppio clic apre automaticamente una finestra di terminale.

Il pacchetto include anche il launcher portatile `ShackCore_Headless_1.0.48`, utile quando FUSE non è disponibile.

### 3. Seguire la procedura guidata

La procedura di primo avvio appare nel terminale. È in inglese; l’interfaccia web utilizzerà poi la lingua scelta.

La procedura richiede:

1. la lingua dell’interfaccia;
2. il modello di ricetrasmettitore compatibile;
3. il nominativo;
4. il nome o cognome;
5. il paese;
6. la conferma del fuso orario;
7. il locator QRA (Maidenhead);
8. la conferma della porta seriale USB;
9. una password remota facoltativa.

![Procedura di primo avvio: lingua, modello, stazione, QRA e porta USB](docs/manual/img/setup-1.png)

> **Password facoltativa.** Lasciare il campo vuoto e premere Invio per limitare l’accesso remoto al profilo SWL. La password potrà essere impostata o modificata in seguito in **MENU → SICUREZZA**, solo dalla rete locale. Se inserita, deve contenere almeno 8 caratteri, con maiuscola, minuscola, cifra e carattere speciale.

La configurazione viene salvata in:

```text
~/.config/shackcore-headless/config.json
```

Per ripristinare completamente l’installazione, eliminare la cartella `~/.config/shackcore-headless` e riavviare la procedura.

### 4. Confermare e convalidare

Confermare con **Yes, continue**, oppure ricominciare con **No, start over**.

![Password remota, riepilogo, convalida USB/CAT e avvio in background](docs/manual/img/setup-2.png)

ShackCore convalida quindi il collegamento USB/CAT. In caso di errore, la procedura propone di riprovare, cambiare la porta USB, ricominciare da capo o uscire.

Dopo la convalida, il server si avvia in background e mostra l’URL di connessione, ad esempio:

```text
https://192.168.xxx.xxx:7388
```

Il server ascolta anche su `http://<IP>:7300/`, che reindirizza a HTTPS.

### 5. Aprire il browser

Aprire un browser web recente e inserire l’indirizzo HTTPS visualizzato.

L’avviso di sicurezza è normale: il certificato TLS è autofirmato. Accettare l’eccezione per continuare.

Autorizzare l’accesso audio e microfono se richiesto dal browser, quindi aprire il menu **AUDIO** per scegliere i dispositivi. Si consiglia un auricolare con microfono.

La connessione funziona anche in Wi-Fi da smartphone o tablet con lo stesso indirizzo.

## Primi passi

- aprire **MENU** per consultare le impostazioni disponibili, modificare i parametri e gestire le memorie;
- usare i controlli dell’interfaccia per VFO A/B, frequenza, modo, filtro, PTT e audio;
- modi e impostazioni predefinite sono disponibili dall’interfaccia principale.

## Utilizzo

L’uso è pensato per restare semplice e diretto, con automatismi che riducono le operazioni ripetitive.

- i profili automatici per modo regolano AGC, compressore, larghezza, potenza e controllo SSTV;
- il menu **MENU** raccoglie le impostazioni di stazione, audio, memorie e sicurezza;
- i modi decodificati hanno pannelli e impostazioni dedicati;
- la trasmissione può essere controllata tramite PTT, voce o messaggi audio WAV/MP3.

## Accesso locale, remoto e SWL

| Accesso | Autenticazione | Profilo |
|---|---|---|
| Rete locale | automatica per un browser sulla LAN affidabile | operatore |
| Internet | password remota, obbligatoriamente su HTTPS | operatore |
| Internet, se attivo | anonimo, sola ricezione | SWL |

La password definita durante la configurazione, o in seguito, regola l’accesso remoto.

- **Rete locale:** nessuna password richiesta a un browser sulla LAN affidabile.
- **Internet:** la password è necessaria per accedere a tutte le funzioni.
- **Nessuna password configurata:** l’accesso remoto è limitato al profilo SWL quando attivo. Se il profilo SWL è disattivato, non è possibile alcun accesso remoto.
- **Modalità SWL:** accesso anonimo in sola ricezione, trasmissione e comandi di trasmissione disattivati, filtri e regolazioni di ricezione consentiti, limitato a 15 minuti; la sessione può essere condivisa tra le schede dello stesso browser, seguito da un blocco di 5 minuti.
- **Priorità dell’operatore:** se riprende il controllo, localmente o da remoto, la sessione SWL viene informata con un messaggio cordiale e un conto alla rovescia di 10 secondi, poi disconnessa. In locale la ripresa è immediata. Finché il browser resta connesso come proprietario, non viene accettata alcuna connessione anonima.
- **Sessioni:** possono essere attive una sola sessione proprietario e una sola sessione SWL; la sessione proprietario è vincolata a una sola scheda, mentre la sessione SWL può essere condivisa tra le schede dello stesso browser. Il proprietario locale e quello remoto non possono essere connessi contemporaneamente.
- **Gestione password:** inizializzazione, modifica e ripristino solo in **MENU → SICUREZZA**, dalla rete locale.
- **Disattivazione:** la modalità SWL può essere disattivata in qualsiasi momento in **MENU → SICUREZZA**; l’accesso remoto resta allora riservato al proprietario con password.

## Aggiornamenti e privacy

- **Controllo versione**: all’avvio ShackCore confronta la propria versione con quella pubblicata su https://shackcore.eu. Se esiste una versione più recente, una finestra localizzata propone di aprire la pagina di download; non viene avviato alcun download automatico. L’impostazione si trova in **MENU → SICUREZZA**.
- **Consenso**: la condivisione delle statistiche di versione e delle informazioni sulla stazione è disattivata per impostazione predefinita. Il primo avvio richiede una scelta esplicita, modificabile in qualsiasi momento. La disattivazione elimina i dati interessati; il pulsante **Elimina i miei dati** cancella le informazioni sulla stazione.
- **Presenza**: viene inviata solo quando server, collegamento CAT, audio e accesso HTTPS sono operativi.
- **Cifratura**: le informazioni sulla stazione (nominativo, nome, QRA, modello) vengono cifrate prima dell’invio con la chiave pubblica dell’amministrazione. Il server conserva solo il testo cifrato e non detiene mai la chiave privata.
- **Informativa sulla privacy**: https://shackcore.eu/it/privacy

## Download, documentazione, supporto e contatti

| Risorsa | Collegamento |
|---|---|
| **WEB** | [https://shackcore.eu](https://shackcore.eu) |
| Stazione remota | [https://shackcore.eu/it/stazione-remota](https://shackcore.eu/it/stazione-remota) |
| IC-7300 in remoto | [https://shackcore.eu/it/ic-7300-remoto](https://shackcore.eu/it/ic-7300-remoto) |
| Gruppo Telegram | [https://t.me/shackcore](https://t.me/shackcore) |
| **GITHUB** | [https://github.com/F1FQN/shackcore-headless](https://github.com/F1FQN/shackcore-headless) |
| Contatto | [radio.f1fqn@gmail.com](mailto:radio.f1fqn@gmail.com) |

La documentazione completa è fornita con ogni versione in francese, inglese, spagnolo, italiano e portoghese.

## Licenza e crediti

- **Progettazione:** Patrick (F1FQN);
- **Assistenza IA:** DeepSeek Flash;
- **Licenza:** AGPL-3.0-only;
- **Progetto indipendente:** ShackCore non è affiliato, approvato né sponsorizzato da alcun produttore. I nomi dei modelli e i marchi citati appartengono ai rispettivi proprietari e sono usati solo per descrivere la compatibilità;
- i componenti di terze parti e le relative licenze sono elencati in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
