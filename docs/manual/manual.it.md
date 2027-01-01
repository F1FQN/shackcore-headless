# Informazioni su questo manuale

Questo manuale descrive **ShackCore 1.0.49**, software di controllo remoto per ricetrasmettitori compatibili con il protocollo CAT / CI-V di ICOM. Il server funziona su Linux (PC x86_64 o Raspberry Pi); le versioni Windows e macOS sono in sviluppo. La configurazione iniziale avviene nel terminale e l’utilizzo in un browser.

**Design: Patrick F1FQN**  
**Assistenza IA: DeepSeek Flash**  
**Bug e suggerimenti: radio.f1fqn@gmail.com**  
**WEB**  
**Gruppo Telegram:** [https://t.me/shackcore](https://t.me/shackcore)  
**GITHUB:** [https://github.com/F1FQN/shackcore-headless](https://github.com/F1FQN/shackcore-headless)

> **Trasmissione reale.** ShackCore può controllare PTT, CAT e audio di un trasmettitore. Controllare l'antenna, la frequenza, la potenza, la modalità e la presenza di un operatore prima di qualsiasi trasmissione.

> **Garanzia e supporto.** Il software viene fornito senza alcuna garanzia. Il supporto della comunità è disponibile tramite il gruppo Telegram: [https://t.me/shackcore](https://t.me/shackcore). Informazioni e download: **WEB**.

> **Indipendenza e marchi.** ShackCore è un progetto indipendente, non affiliato, approvato o sponsorizzato da alcun produttore. I nomi dei modelli e i marchi citati appartengono ai rispettivi proprietari e sono utilizzati solo per descrivere la compatibilità. Questo software non è in alcun modo affiliato ad alcun produttore.

# Sommario

1. [Presentazione](#presentation) <span class="toc-page">4</span>
2. [Installazione](#installation) <span class="toc-page">8</span>
3. [Configurazione nel terminale](#configuration-terminal) <span class="toc-page">10</span>
4. [Connessione alla stazione](#connexion-poste) <span class="toc-page">14</span>
5. [HTTPS, rete e audio](#https-reseau-audio) <span class="toc-page">16</span>
6. [Interfaccia del browser](#interface-navigateur) <span class="toc-page">19</span>
7. [Modalità di lavoro](#modes) <span class="toc-page">24</span>
8. [Frequenze di chiamata](#frequences) <span class="toc-page">33</span>
9. [Impostazioni, aiuto e scorciatoie](#reglages-aide) <span class="toc-page">36</span>
10. [File, stop e manutenzione](#fichiers-maintenance) <span class="toc-page">38</span>
11. [Risoluzione dei problemi](#depannage) <span class="toc-page">40</span>
12. [Profili d’uso: operatore e SWL](#securite) <span class="toc-page">42</span>
13. [Crediti e licenze](#credits) <span class="toc-page">46</span>
14. [Installazione e configurazione su Raspberry Pi](#raspberry-pi) <span class="toc-page">47</span>
15. [Appendice — Windows e macOS](#annexes) <span class="toc-page">52</span>
# 1. Presentazione {#presentation}

## 1.1 ShackCore

ShackCore è un software client-server per il controllo del ricetrasmettitore. Il server gira su Linux e l’interfaccia si utilizza in un browser web, su computer, tablet o smartphone.

Il software consente il controllo locale, il controllo remoto sulla rete locale e il controllo a distanza via Internet. L’accesso remoto è protetto da password e il profilo SWL permette, in opzione, di condividere la ricezione in sola ascolto.

ShackCore non apre **alcuna finestra dell’applicazione**. Il terminale serve solo a:

- creare il profilo operatore al primo avvio;
- testare e convalidare il collegamento USB/CAT;
- avviare il server in background;
- smettila.


## 1.2 Funzioni disponibili

- controllo locale, controllo remoto sulla rete locale e controllo a distanza via Internet;
- accesso protetto da password e profilo SWL di sola ricezione;
- interfaccia e documentazione in cinque lingue;
- controllo della versione all’avvio, consenso revocabile e statistiche di stazione cifrate;
- server Linux come AppImage unico e client browser multipiattaforma;

- VFO A/B, griglia **100 Hz** per impostazione predefinita (10 Hz con RIT/XIT o dopo la calibrazione automatica), passo predefinito **100 Hz**;
- LSB, USB, AM, FM, CW, RTTY, DATA e modalità DATA associate;
- RTTY, SSTV, JS8 e MERCURY in DATA per impostazione predefinita, con commutazione DATA/SSB memorizzata per modo; RADE bloccato in DATA;
- sincronizzazione NTP del server e regolazione automatica dell’orologio dell’IC-7300;
- filtri FIL1/2/3, PBT, NB, NR, notch, AGC (spie F/M/S);
- S-metro, potenza, SWR, ALC, compressione;
- SCOPE RF reale dell'IC-7300, cascata e calibrazione automatica;
- scope 3D in prospettiva, waterfall 2D, cursore e banda passante sincronizzati, colori allineati al waterfall;
- tasto SCOPE 2D/3D, media dedicata del waterfall OFF/×2/×4/×8 e 60 m protetto dal blocco con passaggio automatico a CENTER;
- AUDIO e MENÙ integrati nello schermo principale, con profili voce e BEEP ROGER; il BIP ROGER è attivo solo in LSB, USB, AM e FM;
- graduazioni degli spettri CW, RTTY, SSTV, JS8 e RADE allineate allo spettro principale;
- modalità CW integrata nello schermo principale con il scope RF originale;
- tutte le modalità CW, RTTY, JS8, SSTV, Mercury e RADE V1/V2 integrate nello schermo principale con lo scope RF originale, layout compatto e rail di azioni LOG/MACROS/AIUTO;
- PTT e microfono Bluetooth (INRICO B01/B02) tramite HFP/SPP o relè sul PC del browser;
- sottofinestre JS8 Inbox e FreeDV Reporter flottanti; la finestra CQ di RADE resta nell’area RADE;
- blocco IMPOSTAZIONI con fader orizzontali di precisione, tra cui GUADAGNO MICRO USB (MICGAIN) e POTENZA TX;
- regolazione GUADAGNO AUDIO USB (USB_AF) in MENU → EMISSIONE;
- 16 memorie persistenti;
- PTT tramite pulsante o barra spaziatrice, sicurezza del server;
- Ricezione audio USB e micro TX al CODEC USB;
- CW, RTTY, SSTV, JS8, Mercury 1.9.28, FreeDV RADE V1/V2 e FreeDV Reporter;
- registro QSO persistente, import/export ADIF e macro per modo;
- RTTY: profili di demodulazione, secondo decodificatore e AFC continuo;
- SSTV: salvataggio automatico sul server e correzione automatica dello slant;
- JS8: ricezione simultanea sul server dei cinque sottomodi; i registri MESSAGES e STATIONS scorrono internamente;
- RADE V2 in USB, registrazione QSO da FreeDV Reporter e filtri/prenamplificatore/attenuatore via CI-V diretto;
- registratore audio mono MP3, inclusa decodifica RADE;
- trasmettere un file WAV o MP3, con STOP;
- guida integrata, console CAT e scheda Expert CAT.

## 1.3 Modelli supportati

| Modello | ID Hamlib | CI-V di fabbrica |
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

L’indirizzo CI-V di fabbrica dipende dal modello: solo l’IC-7300 è a `94h`. Prevale l’indirizzo realmente impostato nel menu CI-V del ricetrasmettitore; la procedura guidata propone l’indirizzo di fabbrica del modello e permette di correggerlo.

## 1.4 Architettura

```text
Browser  ← HTTP/HTTPS →  Server Node.js  ← Hamlib/rigctld →  IC-7300
                                  │
                                  └── audio USB dal PC (browser)
```

CAT e PTT passano attraverso il server. L'audio viene catturato e renderizzato dal browser, con `getUserMedia` e `setSinkId`.

## 1.5 Limiti

- controllo CAT / CI-V via Ethernet: opzione sperimentale in attesa di riscontri dai tester;
- non progettato per il traffico contest o la gestione dei contest;
- nessuna previsione di propagazione, meteo, effemeridi o oroscopo (umorismo);
- nessuna cartografia;
- nessun controllo della commutazione delle antenne;
- non fa il caffè;
- nessun pagamento con carta bancaria né richieste di donazioni PayPal.

# 2. Installazione {#installation}

## 2.1 Prerequisiti

- PC Linux x86_64 o Raspberry Pi (vedere l’appendice);
- Hamlib 5 con supporto multicast, incluso nell’AppImage 1.0.49;
- `ffmpeg` per registratore MP3;
- cavo USB di buona qualità, preferibilmente schermato, con ferriti a clip possibili a ciascuna estremità;
- PulseAudio o PipeWire con `parec` e `pacat` per il ponte audio;
- membro utente del gruppo `dialout`;
- terminale interattivo per la prima configurazione;
-browser recente.

```bash
sudo apt update
sudo apt install ffmpeg
sudo usermod -aG dialout "$USER"
```

Esci e accedi nuovamente dopo l'aggiunta al gruppo.

Verifiche:

```bash
rigctl --version
ls -l /dev/ttyUSB* /dev/ttyACM* 2>/dev/null
arecord -l
```

## 2.2 Installazione

```bash
unzip ShackCore_Headless_1.0.49.zip
cd ShackCore_Headless_1.0.49
chmod +x ShackCore_Headless_1.0.49 ShackCore_Headless_1.0.49.AppImage
./ShackCore_Headless_1.0.49
```

Il lanciatore `ShackCore_Headless_1.0.49` forza il funzionamento senza FUSE. Si avvia su tutte le distribuzioni Linux x86_64, anche se `libfuse2` non è installato. L'AppImage rimane disponibile per il lancio diretto sui sistemi dotati di FUSE.

Lancio diretto di emergenza:

```bash
APPIMAGE_EXTRACT_AND_RUN=1 ./ShackCore_Headless_1.0.49.AppImage
```

Il runtime Node.js è incluso: Node non è richiesto sul sistema.

Facendo doppio clic su AppImage si apre automaticamente una finestra di terminale.
Al primo avvio viene richiesto il profilo dell'operatore; se convalida
USB/CAT fallisce, il terminale rimane aperto con un messaggio di errore e attende
il tasto Invio.



## 2.3 Cosa fa il primo lancio

1. visualizzazione dell'assistente terminale;
2. inserimento di campi obbligatori e, facoltativamente, della password remota;
3. riepilogo e conferma;
4. sblocco della porta seriale;
5. Test di collegamento USB/CAT;
6. salvataggio della configurazione;
7. installazione del runtime in background;
8. avvio del server distaccato;
9. torna al prompt.

Nessun browser si apre automaticamente.

# 3. Configurazione nel Terminale {#configuration-terminal}

## 3.1 Campi obbligatori

Tutti i testi della sceneggiatura sono in inglese, ma la prima scelta **Interface language / Langue de l’interface** è proposta in cinque lingue.

| Domanda | Contenuto |
|---|---|
| **Interface language / Langue de l’interface** | Français, English, Español, Italiano o Português |
| **Modello** | IC-7800, IC-7200, IC-7700, IC-7600, IC-7410, IC-7100, IC-7300, IC-7850/7851, IC-7610, IC-9700, IC-705 e IC-7300 MK2 (CI-V USB + audio USB) |
| **CI-V address (hex)** | indirizzo CI-V del ricetrasmettitore, proposto con il valore di fabbrica del modello scelto (o l’indirizzo già convalidato se si riprende il profilo); modificabile da `01` a `DF` |
| **Nominativo** | cartello della stazione |
| **Nome o Cognome** | nome o cognome dell'operatore |
| **Paese** | paese dell'operatore |
| **Fuso orario** | Zona IANA, elenco filtrabile |
| **QRA localizzatore** | localizzatore Maidenhead, ad esempio `JN25KT` |
| **Porta USB** | porta seriale rilevata, ad esempio `/dev/ttyUSB0` |
| **Password di accesso remoto (facoltativa)** | password di accesso remoto; lasciare vuota per consentire solo il profilo SWL da remoto |

L’indirizzo CI-V di fabbrica dipende dal modello: `94h` per l’IC-7300, `8Eh` per l’IC-7850/7851, `7Ah` per l’IC-7600, ecc. Se il ricetrasmettitore è stato impostato su un altro indirizzo, inserire quel valore.

La velocità seriale è **fissa a 115200 baud**. Non è richiesto: è obbligatorio per la cascata.

Le liste si sfogliano con **↑ / ↓** poi **Invio**. Per il fuso orario, digitando alcune lettere si filtra l'elenco.

![Procedura di primo avvio: lingua, modello, stazione, QRA e porta USB](img/setup-1.png)

## 3.2 Riepilogo e recupero

Dopo aver inserito:

```text
Configuration summary
  Language     : Italiano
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

Poi :

```text
Usare queste impostazioni?
  > Yes, continue
    No, start over
```

Scegliendo **No, ricomincia** si avvia nuovamente l'intera configurazione.

![Password remota, riepilogo, convalida USB/CAT e avvio in background](img/setup-2.png)

## 3.3 Liberare la porta seriale

Prima del test, il launcher:

1. spegnere il vecchio server ShackCore se è in esecuzione;
2. cerca processi che contengono `/dev/ttyUSBx`;
3. arresta l'`rigctld` / `rigctl` associato;
4. ferma altri processi utente a guardia della porta;
5. elimina le serrature `/var/lock/LCK..ttyUSBx` o `/run/lock/LCK..ttyUSBx` scadute;
6. lancia il test CAT.

I processi antenati del terminale e quelli appartenenti ad un altro utente sono protetti. Un processo root che protegge la porta deve essere fermato manualmente.

## 3.4 Convalida USB/CAT

Il test viene eseguito:

```text
rigctl -m <modèle> -r <port> -s 115200 -c <adresse CI-V> f
```

Una frequenza digitale valida conferma il collegamento.

In caso di guasto:

```text
Test USB/CAT non riuscito. Cosa vuoi fare?
  > Ripeti il test USB/CAT
    Cambia la porta USB
    Ricomincia con tutte le impostazioni
    Esci senza avviare
```

La configurazione viene salvata solo dopo il successo.

# 4. Collegamento alla stazione {#connexion-poste}

All'avvio, se il test USB/CAT fallisce, ShackCore scrive il frame CI-V `18 01` direttamente sulla porta seriale, senza passare attraverso l'apertura Hamlib che fallisce quando la workstation è completamente in standby. Attende 4,5 secondi affinché il CI-V sia disponibile, quindi ripete il test. In caso di esito negativo, la sequenza del pulsante POWER viene riprodotta automaticamente.

## 4.1 Impostazioni IC-7300

Nel menu della stazione:

1. **SET → Connettori → CI-V**
   - *Indirizzo CI-V*: `94h` per IC-7300
   - *Porta USB CI-V*: **`Unlink from [REMOTE]`**
   - *Velocità di trasmissione USB CI-V*: **`115200`** (impostazione della porta USB CI-V, distinta da *Velocità di trasmissione CI-V*)
   - *Eco indietro USB CI-V*: **`OFF`**
   - *CI-V Transceive*: **`OFF`** consigliato; lasciarlo su `ON` aggiunge traffico CI-V.
   - *Velocità di trasmissione CI-V*: `115200` solo per la porta `[REMOTE]`; non sostituisce *Velocità di trasmissione USB CI-V*.
2. **SET → Connettori → Ingresso MOD**: `USB`
3. **Livello MOD USB**: circa 50%
4. **INVIO USB**: `OFF` se PTT è controllato da CAT
5. **USB Keying (CW)** e **USB Keying (RTTY)**: `OFF` se il keying è controllato da CAT
6. **Livello di uscita AF ACC/USB**: circa 50%
7. **SQL AF ACC/USB**: `OFF (OPEN)` affinché l'audio USB rimanga disponibile
8. disattivare il monitor e il VOX per evitare feedback.

Dopo aver modificato *Porta USB CI-V* o *Velocità di trasmissione USB CI-V*, riavviare ShackCore. Senza *Unlink from [REMOTE]*, *Velocità di trasmissione USB CI-V* non viene utilizzata.

ShackCore sincronizza l’orologio del server tramite NTP e regola l’orologio dell’IC-7300 all’avvio e poi ogni ora. La regolazione avviene all’inizio di un minuto; i secondi non sono regolabili via CI-V su questa radio. In caso di errore (radio spenta, PTT attivo, NTP non sincronizzato), ShackCore riprova ogni minuto.

> **Cadenza dello scope:** Il flusso SSE di ShackCore è a 10 Hz, ma la cadenza reale dipende dai frame CI-V della radio. Un frame dell'IC-7300 è di circa 475 byte. Circa 4 immagini/s corrispondono a ~19.200 baud: controllare *Velocità di trasmissione USB CI-V* = `115200` e *Porta USB CI-V* = `Unlink from [REMOTE]` prima di cercare altrove.

## 4.2 Impostazioni salvate

| Parametro | Valore |
|---|---|
| Moda | hamlib locale |
| Modello | secondo la procedura guidata |
| Porto | `/dev/ttyUSB0` o rilevato |
| Velocità | **115200 risolto** |
| Indirizzo CI-V | a seconda del modello |
| Riconnessione | attivato |

![Impostazioni connessione](img-it/connection.png)

## 4.3 CAT Consolle

La console, in **MENU → CONSOLE CAT**, visualizza i frame `→` e `←`, consente di filtrare e inviare comandi grezzi:

```text
f
m USB 2400
l AF 0.5
u NB 1
T 1
```

Un comando errato può modificare la posizione: utilizzarlo con cautela.

# 5. HTTPS, rete e audio {#https-reseau-audio}

## 5.1 Porti

| Utilizzo | Indirizzo |
|---|---|
| HTTP locale | `http://127.0.0.1:7300/` |
| Rete HTTP | `http://<IP>:7300/` → reindirizzamento |
| Rete HTTPS | `https://<IP>:7388/` |

Il server è in ascolto su `0.0.0.0`.

## 5.2 Certificato autofirmato

Al primo avvio, il launcher crea un certificato per l'indirizzo di rete:

```text
~/.config/shackcore-headless/tls/shackcore-cert.pem
~/.config/shackcore-headless/tls/shackcore-key.pem
~/.config/shackcore-headless/tls/lan-ip
```

Il certificato contiene `localhost`, `127.0.0.1` e l'indirizzo IP del PC.

L'apertura di `http://<IP>:7300/` reindirizza a `https://<IP>:7388/`. Il browser visualizza un avviso: **Avanzate → Continua**.

Il certificato è autofirmato: non sostituisce l'autenticazione o un certificato pubblico.

## 5.3 Perché è richiesto HTTPS per l'audio

I browser consentono solo `getUserMedia` e `enumerateDevices` in un **contesto sicuro**:

- `https://...` ;
- `http://localhost` o `http://127.0.0.1`.

Un indirizzo `http://192.168.x.x` non è sicuro. Il navigatore:

- non richiede l'autorizzazione al microfono;
- non restituisce alcun dispositivo reale;
- lascia le liste su “default”.

L'accesso HTTPS sulla porta 7388 corregge questo punto.

## 5.4 Scelta dei dispositivi audio

1. aprire `https://<IP>:7388/` sul PC collegato alla stazione;
2. clicca su **ATTIVA AUDIO**;
3. consentire il microfono;
4. fare clic su **AUDIO** in alto a destra (o aprire **MENU → AUDIO**);
5. selezionare il CODEC USB **analogico** per l'ingresso RX;
6. selezionare il CODEC USB **IEC958** per l'uscita TX;
7. selezionare la cuffia del PC come uscita di ascolto;
8. testare con **TEST 1 kHz**.

L'ingresso RX deve essere **Codec audio stereo analogico PCM2901**. Voci
`IEC958`, `S/PDIF`, `Digital` e `Monitor` vengono automaticamente nascosti.
All'avvio, ShackCore corregge il profilo PCM2901 se l'ingresso viene modificato in
digitale: `output:iec958-stereo+input:analog-stereo`.

![Pannello audio](img-it/audio.png)

Il CODEC USB non viene offerto come uscita di ascolto: è riservato alla trasmissione.

### Microfono Bluetooth (INRICO B01, B02PTT)

Un auricolare o microfono Bluetooth abbinato al PC che esegue ShackCore può
esporre solo l’altoparlante nel profilo A2DP; il suo microfono non compare
allora nell’elenco **Microfono (PC)**. Selezionare l’auricolare come uscita di
ascolto (INRICO B01, B02PTT…) o fare clic su **MICROFONO BLUETOOTH** nella
scheda TX: ShackCore porta la scheda Bluetooth sul profilo HFP
`headset-head-unit`, aggiorna l’elenco e preseleziona il microfono dello stesso
dispositivo. La riproduzione passa alla qualità telefonica finché questo
profilo resta attivo. Da un posto remoto, portare l’auricolare Bluetooth di
quel posto sul profilo HFP nelle impostazioni audio del sistema.

### PTT Bluetooth (INRICO B01, B02PTT)

Il pulsante PTT del B01/B02 non è un tasto della tastiera. Viene annunciato dal
comando HFP `AT+XEVENT=TALK,1` alla pressione e `AT+XEVENT=TALK,0` al rilascio;
alcuni dispositivi usano anche il servizio SPP (GAIA) con `+PTT=P` / `+PTT=R`.
ShackCore ascolta questi eventi sul PC server — o sul PC del browser tramite il
relè descritto sotto — e aziona direttamente il PTT del ricetrasmettitore, come la barra spaziatrice, rilasciandolo subito. Con il servizio dell’immagine Raspberry Pi (capability `CAP_NET_RAW`),
ShackCore legge questi comandi HFP in modo passivo tramite il monitor Bluetooth
del kernel. Senza questa capability, abilita temporaneamente il log di debug del
backend Bluetooth di WirePlumber/PipeWire (topic `spa.bluez5.native`) e legge il
journal systemd dell’utente; il livello di log viene ripristinato all’arresto. Il B01/B02 deve essere abbinato, connesso e in profilo HFP (microfono
selezionato) sul PC che lo utilizza: il PC server in modalità locale, o il PC del
browser con il relè descritto sotto. I dispositivi il cui nome contiene `B01`, `B02`, `INRICO`, `PTT` o
`RSM` vengono rilevati automaticamente. `SHACKCORE_BT_PTT_MAC=XX:XX:XX:XX:XX:XX`
punta a un dispositivo specifico e `SHACKCORE_BT_PTT=0` disattiva l’ascolto. Il
percorso SPP usa `python3-dbus` e `python3-gi` quando disponibili.


Se il B01/B02 è abbinato a un PC diverso dal server (browser remoto), il server
non vede quel Bluetooth. Su quel PC, nella sessione grafica e con Node.js e
`xdotool`, avviare: `node tools/bluetooth-ptt-client.js`. Il relè ascolta l’HFP
locale e simula la barra spaziatrice; mantenere la scheda ShackCore in primo
piano, senza un campo di testo attivo. Se il server e il browser sono sullo stesso PC, il relè non ha bisogno di iniettare Spazio: se avviato dall’autostart, si sospende automaticamente. Per avviarlo automaticamente a ogni accesso alla sessione grafica: `tools/install-bt-ptt-client-autostart.sh` (rimuovere con `--remove`). Il relè interroga `/api/health` su `127.0.0.1:7300` e `127.0.0.1:7388`: se rileva un server ShackCore locale, si sospende automaticamente e riprende non appena quel server scompare. La voce di autostart resta installata.

## 5.5 Audio e browser remoti

L'audio della radio viene acquisito lato server. Da un altro PC, il browser utilizza le proprie periferiche (auricolare, microfono e altoparlante interni, Android). Il CODEC radio rimane collegato al PC server: ShackCore trasporta l'audio della radio tramite un server WebSocket ↔ browser bridge, con `parec`/`pacat`. Seleziona le cuffie o gli altoparlanti locali in **AUDIO**; PTT e l'audio funzionano da remoto. Il server deve avere `parec` e `pacat` (PipeWire/PulseAudio) e USB CODEC come sorgente/uscita audio.

Le scelte di microfono e uscita di uno smartphone o di un PC remoto vengono salvate nel browser di quel client. Per il proprietario, una copia di riserva viene conservata anche sul server, per indirizzo IP, e ripristinata se lo spazio locale è vuoto. Una sessione SWL utilizza il proprio spazio locale e non può modificare queste impostazioni. Le etichette del PC server non si applicano a questi dispositivi. In verticale, il microfono **Speakerphone** viene preselezionato se disponibile; una scelta manuale (cuffie, microfono USB, ecc.) ha la priorità. Per sentire l'audio dall'altoparlante del telefono, tenere **Avvia audio e microfono automaticamente** selezionato o attivare il microfono TX; altrimenti selezionare **Speakerphone** in **Microfono (PC)**. Cancellare i dati del sito elimina queste impostazioni locali.

# 6. Interfaccia browser {#interface-navigateur}

## 6.1 Schermata principale

La schermata include:

- banner superiore: modello, nominativo, CAT, ora, meteo, menu;
- colonna di sinistra: alimentazione, filtri, memorie, livelli;
- centro: VFO, frequenza, S-meter, mirino, cascata, tasti;
- colonna destra: RIT/XIT, volante, modalità, bande, TUNE/PTT;
- banner inferiore: stato e scorciatoie; solo per il proprietario, carico CPU, memoria RAM e spazio libero del supporto multimediale (SD, USB o disco).
- sotto lo scope: tasti schermo SCOPE, SPECTRUM, AUTO TUNE, SPAN, HOLD e METER;


## 6.2 Frequenza e VFO

- VFO A/B, scambio e copia;
- griglia **100 Hz** per impostazione predefinita: le frequenze terminano con 0;
- il passo di 10 Hz è disponibile solo con RIT/XIT attivi o temporaneamente dopo una calibrazione automatica;
- una regolazione manuale della frequenza riattiva il blocco dei 100 Hz;
- **passo predefinito: 100 Hz**;
- clic sullo SCOPE per QSY;
- rotella del pannello;
- frecce `↑`/`↓` per accordare, `←`/`→` per il passo.

## 6.3 Modalità e filtri

Pulsanti modalità: LSB, USB, AM, FM, CW, RTTY, SSTV, JS8, RADEv1, RADEv2, MERCURY, DATA.

I filtri FIL1/2/3 sono specifici della modalità. CW e RTTY usano FIL1 per impostazione predefinita.

RTTY, SSTV, JS8 e MERCURY usano la modalità DATA per impostazione predefinita. Quando una di queste finestre è aperta, il tasto DATA commuta DATA ↔ SSB senza chiuderla; la scelta viene memorizzata per modo e conservata al cambio banda. RADE V1/V2 resta bloccato in DATA. Gli indicatori accendono la modalità, DATA e LSB/USB in base alla modalità realmente applicata. In modalità DATA, NR, NB, notch e COMP vengono disattivati e ripristinati all’uscita; COMP resta attivo in voce LSB/USB. Le modalità DATA sono transitorie: al ricaricamento o alla riconnessione, ShackCore ripristina il contesto voce precedente (modo, frequenza, filtro, larghezza). SSTV torna su FIL1 (2400 Hz) all’apertura.

Il pulsante AGC visualizza la modalità corrente:

```text
AGC-F  FAST
AGC-M  MID
AGC-S  SLOW
AGC-O  OFF
```

Tre piccole spie verdi sovrapposte indicano la modalità attiva: FAST in alto,
MID al centro, SLOW in basso. AGC-O non accende alcuna spia.

## 6.4 Ricordi

Le 16 memorie contengono nome, frequenza, modalità, filtro, larghezza e stato del TUNER.

## 6,5 misuratori S e TX

Due VU-metri analogici occupano il lato destro dello schermo. In ricezione mostrano l'S-meter e il livello del PC. In trasmissione passano automaticamente alle coppie POTENZA/ROS e ALC/COMP; il pulsante METER alterna queste due coppie durante la trasmissione.

## 6.6 SCOPE RF

L'SCOPE utilizza i frame CI-V effettivi di IC-7300. Egli suggerisce:

- span totale da 5 kHz a 1 MHz, visualizzato come semiampiezza (±2,5 kHz a ±500 kHz);
- mantenimento e mantenimento del picco;
- pallet;
- fare clic per sintonizzare;
- fare doppio clic per ricentrare;
- **AUTO TUNE** per bloccare un portante stabile, e tasto schermo **SPAN** per cambiare la larghezza.
- gli spettri delle finestre CW, RTTY, SSTV, JS8 e RADE usano le graduazioni dello spettro principale: 7 marcatori di frequenza, 5 livelli in dB ed etichette leggibili.

Il flusso SSE viene inviato a 10 Hz, ma la cadenza reale dei nuovi frame dipende dal CI-V e dalla radio. Un frame dell'IC-7300 è di circa 475 byte: circa 4 immagini/s corrispondono a ~19.200 baud. Controllare *Velocità di trasmissione USB CI-V* = `115200` e *Porta USB CI-V* = `Unlink from [REMOTE]`, poi confrontare SLOW/MID/FAST con lo schermo della radio.

### 6.6.1 Scope 3D

Il tasto **SCOPE** alterna tra la vista 2D e la vista 3D. La vista 3D conserva il waterfall 2D, il cursore e la banda passante del 2D e usa gli stessi colori del waterfall. Le graduazioni, la griglia di base e le linee di fuga restano visibili. Su **60 m**, lo scope passa automaticamente a **CENTER** per ricevere le trame e ripristina il modo memorizzato lasciando la banda.

![Scope 3D con waterfall 2D](img-it/scope3d.png)

## 6.7 PTT

- tieni premuto il pulsante PTT;
- mantieni la barra spaziatrice fuori dal campo di input;
- release to stop;
- in RADE, il PTT principale conserva il frame EOO e la segnalazione FreeDV Reporter;
- interruzione di sicurezza dopo 3 minuti;
- rilasciare se l'interfaccia scompare.

## 6.8 Registratore audio

Il pulsante **RECORDER**, in basso a destra, sostituisce il vecchio pulsante MENU.
Il MENU rimane accessibile in alto a destra.

- **primo clic**: avvia la registrazione dell'audio corrente;
- il punto rosso lampeggia durante la registrazione;
- **secondo clic**: interrompe la registrazione e la scrive sul server in `RECORDER/rx`;
- il file è un **MP3 mono**, 22,05 kHz, 32 kbit/s;
- la registrazione segue il volume di ascolto e cattura anche la voce decodificata
  quando **RADE** è attivo;
- le registrazioni si consultano e si scaricano in **Impostazioni → MEDIA**;
  solo se il salvataggio sul server fallisce, il browser scarica un file di riserva.

La registrazione richiede che l'audio RX sia attivo. La conversione MP3 è
eseguito da `ffmpeg` sul server.

## 6.9 Streaming audio

Il pulsante **BROADCAST** apre la libreria dei file memorizzati in
`DIFFUSION/tx`; **AGGIUNGI DA PC** copia un file **WAV** o **MP3** locale
in quella cartella. Il file viene letto dal server, decodificato da
`ffmpeg` e poi trasmesso al CODEC USB con il PTT CAT.

- il pulsante **STOP** interrompe la trasmissione e rilascia PTT;
- la trasmissione è indipendente dalla modalità di ascolto corrente;
- funziona anche quando la modalità RADE è aperta;
- il file viene riprodotto in mono a 48 kHz al CODEC;
- la PTT esistente e la sicurezza del server rimangono attive.

I pulsanti RECORDER, BROADCAST e STOP occupano tre aree di larghezza
identico in basso a destra.

> **Profili automatici per modo.** All’apertura di CW, RTTY, SSTV, JS8, RADE o Mercury, ShackCore applica AGC rapido, disattiva il compressore, regola la larghezza e limita la potenza TX in base al modo. I valori precedenti vengono ripristinati alla chiusura, senza sovrascrivere un’impostazione modificata manualmente. L’opzione si disattiva in **Ricezione → Profili automatici per modo**. Il guadagno RF resta manuale. In SSTV l’indicativo viene inserito nell’immagine e il watchdog PTT viene esteso alla durata del modo. La correzione dello slant è regolabile manualmente nella finestra SSTV e un ID CW può essere aggiunto dopo l’immagine.

### Archiviazione dei media

I media dinamici sono raggruppati sotto una radice unica, `~/ShackCore` per impostazione predefinita (oppure `SHACKCORE_MEDIA_DIR`, o `mediaRoot` nella configurazione):

- `SSTV/rx`: immagini SSTV ricevute, salvataggio automatico, salvataggio manuale e galleria;
- `SSTV/tx`: immagini preparate per l’emissione;
- `RADE/rx` e `RADE/tx`: riservati ai media RADE;
- `CQ/tx`: libreria CQ MP3/WAV e messaggi CQ vocali registrati;
- `RECORDER/rx`: registrazioni MP3 ricevute;
- `DIFFUSION/tx`: file audio preparati per la diffusione.

Il pulsante **GALLERIA SSTV** legge `SSTV/rx`. La scheda **MEDIA** delle impostazioni mostra questi percorsi e permette di importare vecchi file, in particolare gli MP3 salvati dal browser. Le vecchie cartelle `~/Images/ShackCore-SSTV` (o `~/Pictures/...`) e `public/cq` vengono copiate una sola volta nella nuova radice al primo avvio. Un CQ vocale ancora memorizzato nel browser viene migrato in `CQ/tx` al primo accesso del proprietario.

In un server headless, la radice è memorizzata sul server, per impostazione predefinita nella cartella personale dell’account di servizio; è possibile scegliere un disco esterno con `SHACKCORE_MEDIA_DIR` (ad esempio `/mnt/radio/ShackCore`). In modalità USB, collocare l’AppImage in una cartella denominata `ShackCore` (o un file `ShackCore.portable` accanto all’AppImage): media e configurazione sono allora portatili, con la configurazione precedente copiata al primo avvio.

Le librerie multimedia si aprono all’interno dell’area della modalità che le apre (o dello schermo del transceiver per la diffusione), non come sovrapposizione a schermo intero.

# 7. Modalità di lavoro {#modes}

Le modalità RTTY, SSTV, JS8, Mercury e RADE V1/V2 sono integrate nello schermo principale con CW e lo scope RF originale. La visualizzazione compatta entra in un unico schermo: waterfall ridotto, filtri nell’intestazione tra VFO B e i bargrafi e un rail verticale per LOG, MACROS e AIUTO. Non serve alcuno scorrimento della pagina; scorrono solo i registri di contenuto.

## 7.1 CW

![Modalità CW](img-it/cw.png)

- modalità CW integrata nello schermo principale, senza finestra dedicata né secondo spettro;
- scope RF e waterfall originali ridotti, con graduazioni sottili;
- intestazione VFO A/B, bargrafi S-metro / PO / ALC e stato del decodificatore;
- filtri nell’intestazione tra VFO B e i bargrafi; azioni AUTO, MULTI, 2° tono, SCAN, LOG, MACROS e AIUTO nel rail delle azioni;
- decodifica DeepCW;
- **MULTI**: secondo decodificatore DeepCW, 2° tono regolabile o scelto con **SCAN**; il blocco di ricezione è diviso in due riquadri uguali, ciascuno con il proprio scorrimento;
- velocità stimata, tono e stato dell'audio;
- messaggio, velocità 10–40 WPM, INVIA/STOP e keyer interno dell'IC-7300;
- FIL1 (500 Hz standard, ampliato automaticamente per shift estesi) per impostazione predefinita;
- BIP ROGER disattivato automaticamente in CW; è attivo solo in LSB, USB, AM e FM;
- tasto **✕** dell'intestazione per tornare allo schermo principale e al contesto voce.

## 7.2 RTTY

![Modalità RTTY](img-it/rtty.png)

- AFSK 45,45 baud standard, velocità estese da 45,45 a 300 Bd;
- shift 170 Hz standard, regolabile da 170 a 850 Hz;
- toni mark/space calcolati attorno al centro audio;
- Baudot/ITA2 5 bit;
- decodificatore classico, DeepRTTY opzionale limitato a 45,45 Bd / 170 Hz;
- profili **FLAT**, **FLUTTER**, **SELECTIVE**, **SPREAD** e **AUTO**;
- secondo decodificatore mostrato sotto quello principale;
- **AFC** continuo e centratura automatica puntuale **AUTO**;
- indicativo rilevato e allarme **CALL** opzionale;
- FIL1 (500 Hz) predefinito;
- selettore USB/LSB e inversione;
- **DATA per impostazione predefinita**: LSB-D sotto 10 MHz, USB-D sopra, **USB-D su 60 m**; il tasto DATA consente di tornare a LSB/USB;
- NR, NB, notch e COMP disattivati in DATA e ripristinati all’uscita;
- larghezza RTTY conservata al cambio banda e tra DATA/SSB;
- rail delle azioni **LOG / MACROS / AIUTO**.

## 7.3 SSTV

![Modalità SSTV](img-it/sstv.png)

![Anteprima ingrandita dell’immagine SSTV](img-it/sstv-preview.png)

- 18 modalità: Scottie, Martin, Robot, Wraase, Pasokon, PD;
- ricezione e demodulazione VIS 1200/1500/2300 Hz;
- trasmissione di immagini;
- **MODELLI E RITOCCO**: modelli di sovrapposizione (nominativo, nominativo + QRA, barra info, cornice, CQ), testo libero, rotazione, zoom e inquadratura prima della trasmissione;
- **SCEGLI IMMAGINE** apre la libreria `SSTV/tx`; **AGGIUNGI DA PC** copia un’immagine PNG, JPEG o WebP locale in quella cartella;
- il selettore di importazione si apre nell’ultima cartella e non può puntare a una cartella del server; la libreria `SSTV/tx` e il trascinamento sono i metodi normali di selezione;
- pulsante SALVA in PNG;
- **SALVATAGGIO AUTOMATICO** delle immagini ricevute, sul server;
- **GALLERIA SSTV**: miniature, anteprima, navigazione, download e cancellazione del proprietario; il SWL vede solo la propria sessione;
- correzione automatica dello slant;
- facendo clic sull’immagine ricevuta (in corso o completa) si apre una grande finestra libera, aggiornata durante la ricezione, con croce di chiusura;
- **DATA per impostazione predefinita**: LSB-D sotto 10 MHz (USB-D su 60 m), USB-D sopra; commutazione DATA/SSB;
- FIL1 (2400 Hz) per impostazione predefinita;
- NR, NB, notch e COMP disattivati in DATA;
- rail delle azioni **LOG / AIUTO**.

### Salvataggio automatico SSTV

Il pulsante **AUTO-SAVE: OFF/ON** attiva la scrittura automatica di ogni
immagine ricevuta dal server.

- cartella predefinita: `~/ShackCore/SSTV/rx`;
- creazione automatica della cartella;
- file PNG con data e ora, nominato con la modalità SSTV;
- nessuna finestra di dialogo: il server decodifica e scrive direttamente l’immagine;
- il pulsante salva il proprio stato nella configurazione del server;
- la preferenza viene ripristinata al riavvio del server;
- al browser viene richiesto uno screensaver quando il salvataggio è attivo.

La ricezione sul server e il salvataggio continuano dopo la chiusura della
finestra o del browser finché il server resta in esecuzione. Se il salvataggio
automatico è attivo, il server riavvia la ricezione SSTV all’avvio. La
regolazione manuale dello slant resta disponibile; il valore automatico viene
mostrato nella finestra.

### Galleria SSTV

Il pulsante **GALLERIA SSTV** apre le immagini PNG salvate nella cartella SSTV del server. Le miniature vengono caricate su richiesta; un clic apre l’anteprima con navigazione precedente/successiva, download e, per il proprietario, eliminazione. Il SWL vede solo le immagini ricevute dall’apertura della propria sessione e non può eliminarle.

## 7.4 JS8

![Modalità JS8](img-it/js8.png)

- codec JS8Call in WebAssembly;
- sottomodi Normal, Fast, JS8 40, Slow, JS8 60;
- ricezione simultanea sul server dei cinque sottomodi, indipendentemente dal sottomodo di trasmissione;
- ricezione su intervalli UTC;
- stazioni, SNR e frequenza audio;
- messaggi, CQ, coda di trame;
- trasmissione allo slot successivo;
- **USB-D su tutte le bande**; tasto DATA: USB-D/USB;
- NR, NB, notch e COMP disattivati in DATA;
- finestra integrata con scorrimento unico; il registro riempie il blocco MESSAGES e l’intestazione resta fissa;
- rail delle azioni **LOG / MACROS / AIUTO**.

## 7.5 Mercury 1.9.28

![Modalità Mercury](img-it/mercury.png)

Mercury è il modem ARQ HF open source di **Rhizomatica / HERMES**. Lo è
integrato nel server sotto forma di motore nativo pilotato dal suo TNC TCP.

- Mercury **1.9.28** (commit `c336566a`);
- **Affidabile** Connessione punto-punto ARQ;
- Forme d'onda **OFDM e MFSK**;
- larghezze **500 Hz**, **2300 Hz** e **2750 Hz**;
- Audio PulseAudio dal CODEC USB;
- **PTT tramite rigctld**, condiviso con ShackCore CAT;
- ARQ, PTT, buffer, flusso e SNR log;
- CQ, ascolto, connessione e messaggi;
- **USB-D per impostazione predefinita**, commutazione DATA/SSB;
- NR, NB, notch e COMP disattivati in DATA;
- rail delle azioni **LOG / MACROS / AIUTO**.

Il motore viene avviato dalla modalità Mercury, quindi fermato quando lo è
chiuso. Non utilizza Qt o Xvfb: il binario Mercury è headless.

Mercury non è compatibile con JS8Call: è un trasporto ARQ, non un
rete di messaggistica con segnale debole. Entrambe le stazioni devono utilizzare a
versione compatibile Mercury.

## 7.6 FreeDV RADE V1/V2

![Modalità RADE](img-it/rade.png)

- RADE V1: 30 portanti OFDM, circa 2,1 kHz;
- RADE V2: 14 portanti, circa 820 Hz;
- codifica/decodifica LPCNet/FARGAN;
- PTT con trama EOO contenente l’indicativo in RADE V1;
- frequenze di chiamata e QSY ±3, ±6, ±9 kHz;
- ascolto analogico;
- spettri micro TX e banda ricevuta RX;
- messaggio FreeDV vuoto per impostazione predefinita;
- keyer CQ vocale registrabile (45 s max), importazione MP3/WAV e libreria `CQ/tx`;
- **RX ONLY** blocca PTT, spazio, CQ e messaggi;
- rail delle azioni **LOG / AIUTO**.

RADE V1 utilizza **DATA LSB-D** sotto 10 MHz (USB-D su 60 m e oltre);
RADE V2 utilizza **DATA USB-D** su tutte le bande.

Selezionando RADEv1 o RADEv2, il VFO si porta sulla frequenza di chiamata predefinita della banda corrente; anche il passaggio V1↔V2 e i tasti di banda applicano questo valore. La griglia dei modi accende RADEx, DATA e LSB o USB. I filtri RADE sono 3000, 1800 e 600 Hz e la larghezza scelta viene mantenuta nei cambi di banda e nei QSY.

## 7.7 FreeDV Reporter

![FreeDV Reporter](img-it/reporter.png)

- stazioni, indicativo, QRA, frequenza, modalità e stato;
- SNR, stazione ascoltata, messaggio e freschezza;
- filtro per continente;
- priorità TX poi QSO;
- clic su un indicativo per tornare a RADE e regolare la frequenza;
- pulsante **LOG** per aprire il registro QSO con i campi precompilati.

Quando il modem è attivo, la stazione si registra con:

```text
ShackCore 1.0.49 by <indicatif>
```

## 7.8 Registro QSO e macro

### Registro QSO

- registro locale persistente, accessibile dal pulsante **LOG** del rail delle azioni delle modalità;
- precompilazione di indicativo, banda, frequenza, modalità e RST;
- ricerca, modifica ed eliminazione;
- esportazione e importazione **ADIF**;
- archivio in `qso-log.json`, accanto alla configurazione.

### Macro

- macro configurabili per CW, RTTY, JS8 e Mercury;
- variabili `{CALL}`, `{TO}`, `{QRA}`, `{GRID}`, `{FREQ}`, `{MODE}`, `{UTC}`, `{DATE}`, `{NAME}` e `{SERIAL}`;
- barra di macro nelle modalità CW, RTTY, JS8 e Mercury; il pulsante **MACROS** del rail delle azioni apre l’editor in una finestra flottante.
- memorizzate sul server in `config.json`, chiave `macros`; condivise da tutti i browser. SSTV e RADE non hanno macro di testo; il messaggio RADE resta in `config.json`.

## 7.9 Modalità integrate e strumenti

Tutte le modalità condividono lo stesso schermo compatto. L’intestazione riunisce VFO A/B, filtri e bargrafi; il rail verticale a destra raggruppa LOG, MACROS, AIUTO e le azioni proprie della modalità. La croce dell’intestazione chiude la modalità e ripristina il contesto vocale. Le finestre LOG, MACROS, AIUTO e le librerie multimediali si aprono come finestre flottanti non bloccanti, contenute nell’area della modalità quando ne dipendono.

 apre il registro QSO senza lasciare la modalità;
- **MACROS** apre l'editor di macro della modalità (CW, RTTY, JS8 e Mercury);
- **AIUTO** apre la guida della modalità; la guida RADE è dedicata;
- **Sottofinestre**: JS8 Inbox e FreeDV Reporter si aprono in finestre flottanti, spostabili e non bloccanti; la finestra CQ di RADE si apre nell’area RADE. Esc o la loro croce le chiude.
- **Chiudi** (✕) chiude la finestra della modalità e ripristina il contesto precedente.
- **CANCELLA** cancella i dati ricevuti e riavvia il decodificatore in CW, RTTY e Mercury.

In JS8, i registri MESSAGES e STATIONS scorrono all’interno del proprio riquadro; il layout della modalità resta fisso.

Le guide integrate sono disponibili in cinque lingue; documentano le impostazioni, il funzionamento e i pulsanti di ciascuna modalità.

# 8. Frequenze di chiamata {#frequences}

La selezione di un modo con frequenza di chiamata (RTTY, SSTV, JS8, RADE), o i tasti di banda, applica la frequenza predefinita della banda. RTTY, SSTV e JS8 seguono il profilo EU/US. RADE non ha frequenze predefinite su 30 m e 6 m; SSTV non ne ha su 60 m e 30 m.

## 8.1 FreeDV / RADE

| Banda | MHz | Modo V1 |
|---|---|---|
| 160m| 1.870| LSB |
| 80m| 3.625 / 3.643 / 3.693 / 3.697 / 3.803 | LSB |
| 60m| 5.3685 / 5.4035 | USB |
| 40m| 7.177 / 7.197 | LSB |
| 20m| 14.236 / 14.240 | USB |
| 17m | 18.118 | USB |
| 15m| 21.313 | USB |
| 12m| 24.933 | USB |
| 10m| 28.330 / 28.720 | USB |

Nessuna frequenza FreeDV per impostazione predefinita su 30m o 6m. RADE V2 utilizza USB su tutte le bande, comprese quelle indicate come LSB per RADE V1.

## 8.2 SSTV

| Banda | MHz | Moda |
|---|---|---|
| 160m| 1.890| LSB |
| 80m| 3.845| LSB |
| 40m| 7.171| LSB |
| 20m| 14.230| USB |
| 17m | 18.160| USB |
| 15m| 21.340| USB |
| 12m| 24.940| USB |
| 10m| 28.680| USB |
| 6m| 50.950| USB |

## 8.3 JS8

| Banda | MHz | Moda |
|---|---|---|
| 160m| 1.842 | USB-D |
| 80m| 3.578| USB-D |
| 60m| 5.357| USB-D |
| 40m| 7.078 | USB-D |
| 30m| 10.130| USB-D |
| 20m| 14.078 | USB-D |
| 17m | 18.078 | USB-D |
| 15m| 21.078| USB-D |
| 12m| 24.915| USB-D |
| 10m| 28.078| USB-D |
| 6m| 50.318| USB-D |

## 8.4 RTTY

| Banda | MHz | Banda | MHz |
|---|---:|---|---:|
| 160m| 1.807 | 80m| 3.590|
| 60m| 5.3545 | 40m| 7.040 |
| 30m| 10.140| 20m| 14.080|
| 17m | 18.100| 15m| 21.080|
| 12m| 24.920| 10m| 28.080|
| 6m| 50.300| | |

# 9. Impostazioni, guida e scorciatoie {#reglages-aide}

## 9.1 Menù

- **CONNECTION**: modello, porto, CI-V, nominativo, lingua, fuso orario, QRA;
- **LINGUA INTERFACCIA**: francese, inglese, spagnolo, italiano o portoghese, al primo avvio e in Impostazioni;
- **RICEZIONE**: AF, RF, squelch, AGC, preamplificatore, attenuatore;
- **EMISSIONE**: alimentazione, GUADAGNO AUDIO USB (USB_AF), microfono, compressore, VOX, TUNE;
- **SCOPE**: span, velocità, media, palette, hold, picco;
- **AUDIO**: dispositivi e livelli;
- **MEMORIE**: 16 canali;
- **ESPERTO CAT**: funzioni Hamlib;
- **CONSOLE CAT**: scambi e ordini grezzi;
- **SICUREZZA**: password remota e registro connessioni, solo proprietario LAN;
- **INFORMAZIONI**: versione e crediti.

I pulsanti **AUDIO** e **MENÙ** della barra superiore aprono il contenuto nello schermo del ricetrasmettitore, senza finestra.

## 9.2 Aiuti delle modalità

I pulsanti **AIUTO** di CW, RTTY, SSTV, JS8, Mercury e RADE aprono una guida flottante non modale, spostabile. La guida RADE è dedicata; le altre cinque condividono lo stesso pannello. Le guide sono disponibili in cinque lingue e documentano le impostazioni, il funzionamento e i pulsanti di ciascuna modalità.

## 9.3 Scorciatoie

| Chiave | Azione |
|---|---|
| `Espace` | PTT mantenuto |
| `↑` / `↓` | Accordo |
| `←` / `→` | Non |
| `F` | Immissione diretta della frequenza |
| `M` | Modalità successiva |
| `B` | Banda successiva |
| `+` / `−` | AF |
| `Échap` | Chiudi/disattiva PTT |

Le scorciatoie vengono ignorate nei campi di input.

# 10. File, spegnimento e manutenzione {#fichiers-maintenance}

## 10.1 Struttura ad albero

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
├── .versione
├── nodo
└── app/

~/ShackCore/              media (radice predefinita)
├── SSTV/rx
├── SSTV/tx
├── RADE/rx
├── RADE/tx
├── CQ/tx
├── RECORDER/rx
└── DIFFUSION/tx
```

## 10.2 Configurazione

`config.json` contiene:

- profilo dell'operatore;
- modello, porta, CI-V e velocità fissa;
- ricordi;
- filtri;
- SCOPE;
- dispositivi audio memorizzati;
- Messaggio FreeDV;
- radice dei media (`mediaRoot`, vuota per impostazione predefinita).

Nessun file personale è incluso nell'AppImage.

## 10.3 Spegnimento

```bash
./ShackCore_Headless_1.0.49.AppImage --stop
```

## Aggiornamento 10.4

Sostituisci AppImage e riavvia. Il lanciatore:

- rilasciare le vecchie porte HTTPS 7343, 7373 e 7443;
- rileva un vecchio server senza HTTPS e lo riavvia;
- reinstalla il runtime se la sua impronta digitale è cambiata.

All’avvio, ShackCore controlla la versione pubblicata su https://shackcore.eu. Una versione più recente apre una finestra che propone di aprire la pagina di download, senza download automatico.

# 11. Risoluzione dei problemi {#depannage}

## 11.1 Nessun accesso HTTPS

```bash
ss -ltnp | grep -E ':7300|:7343|:7373|:7388|:7443'
tail -50 ~/.config/shackcore-headless/server.log
```

Verificare che solo il nuovo server sia in ascolto su 7300 e 7388.

## 11.2 Nessun certificato visualizzato

Il certificato viene creato all'avvio effettivo. Controlla `~/.config/shackcore-headless/tls/` e registrati.

## 11.3 Audio mancante

- utilizzare HTTPS 7388 o `http://127.0.0.1:7300/`;
- accettare il certificato;
- clicca su **ATTIVA AUDIO**;
- autorizzare il microfono;
- seleziona il CODEC USB e l'auricolare.
- su smartphone, se l'audio rimane nell'auricolare, selezionare **Speakerphone** in **Microfono (PC)**; in verticale viene preselezionato se disponibile;
- mantenere il microfono TX attivo (**Avvia audio e microfono automaticamente**) affinché venga applicato il routing mobile;
- le scelte audio di uno smartphone o di un PC remoto vengono salvate nel browser di quel client, non sul server; cancellare i dati del sito le elimina.

## 11.4 Porta seriale occupata

Il launcher interrompe i processi utente che sorvegliano la porta. Un processo root deve essere interrotto manualmente.

## 11.5 CAT assente

```bash
rigctl -m 3073 -r /dev/ttyUSB0 -s 115200 f
```

Controllare cavo, diritti, CI-V e `Unlink from [REMOTE]`.

## 11.6 PTT bloccato

Rilascia il pulsante o la barra spaziatrice, premi `Échap`, quindi disattiva l'PTT sulla stazione. La sicurezza del server si spegne dopo 3 minuti.

## 11.7 Il server non si avvia

Se il lanciatore mostra `FAILED: the server did not start` mentre `server.log` contiene il banner, `[CAT] Données CAT lues` e poi `[SIGTERM] arrêt…`, il server è partito ed è stato poi fermato dal lanciatore.

Controllare la riga `Interface` del registro:

- `http://127.0.0.1:7300`: il server ascolta correttamente in locale;
- `http://<nome-macchina>:7300`: il server è stato associato al nome host tramite una variabile `HOST` ereditata dalla shell (zsh la esporta per impostazione predefinita).

Dalla versione 1.0.49, il lanciatore ignora quel `HOST` e ascolta su `0.0.0.0`. Su una versione precedente:

```bash
env -u HOST ./ShackCore_Headless_1.0.48.AppImage
```

`SHACKCORE_HOST` permette di scegliere intenzionalmente un indirizzo di ascolto. `SHACKCORE_DEBUG=1` mostra i dettagli delle sonde di avvio.

# 12. Profili d’uso: operatore e SWL {#securite}

ShackCore distingue due profili di accesso. La parola **SWL** è usata in tutte le lingue; non viene tradotta.

## 12.1 I due profili

| Profilo | Uso | Accesso |
|---|---|---|
| Operatore | proprietario legittimo | completo: ricezione, trasmissione, impostazioni, sicurezza |
| SWL | dimostrazione | sola ricezione, durata limitata |

Il profilo SWL è una modalità dimostrativa. Non blocca mai il proprietario legittimo.

## 12.2 LAN affidabile e accesso locale

Il LAN affidabile è la sottorete IPv4 dell’interfaccia LAN principale del server. Il rilevamento è automatico. Il loopback `127.0.0.0/8` è anch’esso locale. Gli altri indirizzi, compresi gli indirizzi IPv6, sono remoti. ShackCore si usa direttamente, senza reverse proxy; le intestazioni di proxy non vengono considerate.

- un browser del LAN affidabile apre il profilo operatore senza password;
- una sessione proprietario = un browser, una scheda;
- per il proprietario, una seconda scheda, un secondo browser o un altro dispositivo vengono rifiutati;
- l’unica sessione SWL può essere condivisa tra le schede dello stesso browser;
- una scheda attiva o in secondo piano resta connessa, senza timeout di inattività;
- l’aggiornamento della stessa scheda conserva la sessione;
- la chiusura dell’ultima scheda libera la sessione dopo un breve periodo di tolleranza.

Il proprietario locale e il proprietario remoto non possono essere connessi contemporaneamente. Se un proprietario remoto è connesso e la stazione viene aperta sul LAN, la ripresa locale è immediata e la sessione remota viene revocata. Se il proprietario locale è connesso, qualsiasi tentativo remoto viene rifiutato.

## 12.3 Accesso remoto e password

- senza password configurata, l’accesso remoto è limitato al profilo SWL quando è attivo; se è disattivato, non è possibile alcun accesso remoto;
- la password è facoltativa durante la prima configurazione nel terminale: inserire la password e premere Invio, oppure lasciarla vuota e premere Invio per un accesso remoto limitato a SWL; l’inserimento è nascosto e non compare mai nel riepilogo;
- può poi essere inizializzata, cambiata o reimpostata da **MENU → SICUREZZA**, solo dal LAN;
- regole: almeno 8 caratteri, maiuscola, minuscola, numero e carattere speciale; nessuna lista di password vietate;
- memorizzazione con `scrypt` e sale casuale; la password non viene mai scritta nei registri;
- l’accesso remoto con password richiede HTTPS; la sessione usa un cookie `HttpOnly`, `SameSite=Strict`, `Secure` in HTTPS;
- non esiste alcun comando locale per reimpostare la password.

Mentre un proprietario è connesso, lo schermo remoto mostra un avviso con il suo indicativo e la connessione SWL non è disponibile.

## 12.4 Profilo SWL

Il profilo SWL è disponibile solo quando non è connesso alcun proprietario e l’interruttore SWL è attivo. Può essere attiva una sola sessione SWL. Può essere condivisa tra le schede dello stesso browser (per esempio l’iframe della dimostrazione e una nuova scheda), ma resta rifiutata da un altro browser o dispositivo.

### Interruttore del profilo SWL

In **MENU → SICUREZZA**, il proprietario del LAN può attivare o disattivare il profilo SWL con un interruttore a scorrimento: **arancione = attivo**, **grigio = disattivato**. È **attivo per impostazione predefinita**.

Quando è disattivato, non è possibile aprire alcuna sessione SWL; il pulsante **Connessione SWL** resta visibile ma in grigio nella schermata di accesso. Qualsiasi sessione SWL attiva viene chiusa immediatamente con un messaggio cordiale e il blocco di 5 minuti viene conservato. I proprietari locale e remoto non sono interessati. La modifica viene registrata nel registro. Senza password remota, non è più possibile alcun accesso remoto.

- durata rigorosa: **15 minuti** dall’apertura;
- consentito: accordare la frequenza, cambiare o scambiare VFO A/B, modo, filtro o larghezza, richiamare una memoria, regolare RF e SQL, nonché filtri, PBT, NB, NR, notch, AGC, preamplificatore e attenuatore;
- il primo potenziometro **AF del ricetrasmettitore** viene forzato a **0** e disattivato per SWL;
- RADE V1/V2: **RX ONLY** viene forzato, attivo e bloccato; il pulsante **REPORTER** apre il pannello pubblico in **sola lettura** (SWL non viene registrato come stazione, poiché FreeDV Reporter non accetta il nominativo «SWL»); la trasmissione resta bloccata;
- **EXPERT CAT** è completamente disattivato; i comandi **METER** e **passo di sintonia** restano attivi;
- un conto alla rovescia di 15 minuti è mostrato nell’intestazione, tra QRA e data, nel formato «XX min : XX s prima della disconnessione»: **verde** fino all’ultimo minuto, poi **rosso lampeggiante** nell’ultimo minuto.
- vietato: RIT, XIT, split, potenza TX, sintonizzatore/ATU, guadagno microfono, modifica della configurazione, CAT grezzo, scrittura di memorie, TUNE e qualsiasi trasmissione (PTT, CW, RTTY, SSTV, JS8, Mercury, RADE, audio TX, trasmissione automatica);
- pulsanti e controlli vietati restano visibili ma in grigio, anche in formato verticale e quadrato;
- l’indicativo visualizzato viene sostituito da **SWL**;
- l’arrivo del proprietario durante una sessione SWL mostra un messaggio cordiale con un conto alla rovescia di 10 secondi, poi disconnette la sessione;
- la fine di una sessione SWL, per qualsiasi causa, avvia un blocco SWL di 5 minuti;
- il blocco è globale e completato da una restrizione IP/cookie; inizia alla disconnessione effettiva;
- la schermata di accesso mostra il conto alla rovescia;
- il proprietario non viene mai bloccato da questo ritardo.

## 12.5 Priorità del proprietario e ritorno SWL predefinito

Alla disconnessione dell’ultima scheda del proprietario, ShackCore memorizza il suo contesto completo: frequenze VFO A e B, VFO attivo, modo, filtro, larghezza, AF, RF, SQL, potenza TX, guadagno microfono, preamplificatore, attenuatore, AGC, PBT, NB/NR/notch, RIT/XIT, split, passo di sintonia e modalità del bargrafo.

All’apertura di ogni sessione SWL, ShackCore riapplica il seguente stato di ascolto predefinito; il SWL non inizia quindi mai con le impostazioni lasciate dal proprietario o dalla sessione precedente. Lo stesso stato viene applicato al termine di ogni sessione SWL — scadenza dei 15 minuti, chiusura volontaria, disconnessione o espulsione da parte del proprietario:

- frequenza: **7.100 MHz** sul VFO A;
- modo: **LSB** (voce), larghezza **2400 Hz**;
- filtro: **FIL1**;
- **P.AMP OFF** e **ATT OFF**;
- **NB, NR e notch OFF**, PBT ricentrato.

Finché il proprietario non riprende il controllo, queste impostazioni restano nello stato predefinito indicato sopra. Quando il proprietario si riconnette dopo una sessione SWL, ShackCore ripristina tutte le impostazioni lasciate al termine della sua sessione, comprese quelle modificate dal SWL. Se non esiste uno stato del proprietario salvato, si usa come ripiego lo stato presente all’avvio del server.

Un riavvio durante una sessione SWL applica il ritorno predefinito e conserva il contesto del proprietario per la prossima connessione. Un riavvio dopo la sessione SWL conserva lo stesso stato predefinito e il ripristino differito. Il blocco di 5 minuti viene applicato in entrambi i casi. Il profilo SWL non può quindi mai lasciare la stazione in uno stato incoerente né impedire al proprietario di riprendere il controllo. Il limite di una sola scheda vale per il profilo proprietario; la sessione SWL può essere condivisa tra le schede dello stesso browser.

I dispositivi audio del proprietario (ingresso RX, uscita di ascolto, microfono TX e uscita TX) sono memorizzati separatamente: nel suo browser e, come copia di riserva, sul server per indirizzo IP del proprietario. Non vengono modificati da una sessione SWL e sono ripristinati alla riconnessione.

## 12.6 Registro connessioni

Il registro viene conservato 30 giorni in `connections.log`. Ogni riga è un oggetto JSON Lines con:

- data e ora UTC;
- indirizzo IP di origine;
- profilo (`operator`, `SWL` o `anonymous`);
- evento e dettaglio facoltativo.

Vengono registrate aperture, rifiuti, disconnessioni, espulsioni, blocchi e operazioni sulla password. Non compaiono password né token di sessione. Il registro si consulta da **MENU → SICUREZZA**, solo dal LAN del proprietario.

## 12.7 Sicurezza e privacy

- i file di configurazione, stato di accesso e registro vengono creati con permessi restrittivi;
- i pacchetti non contengono profili personali;
- il certificato autofirmato cifra il collegamento ma non sostituisce la password remota;
- le richieste sono protette contro chiamate cross-origin; i tentativi di password sono limitati;
- autenticazione, registri di connessione e configurazione restano locali; gli unici dati inviati a un servizio remoto sono quelli attivati esplicitamente nelle impostazioni delle statistiche.

## 12.8 Aggiornamenti, statistiche e privacy

- All’avvio, ShackCore confronta la propria versione con quella pubblicata su https://shackcore.eu. Una versione più recente apre una finestra, nella lingua dell’interfaccia, che propone di aprire la pagina di download; non viene eseguito alcun download automatico. Il controllo può essere disattivato in **MENU → SICUREZZA**.
- La condivisione delle statistiche di versione e delle informazioni sulla stazione è disattivata per impostazione predefinita. Il primo avvio propone una scelta esplicita, reversibile in qualsiasi momento in **MENU → SICUREZZA**.
- Se la condivisione della stazione è attiva, nominativo, nome, QRA e modello vengono cifrati in ShackCore prima dell’invio. Il server conserva solo il testo cifrato; la chiave privata di decifratura resta nel browser dell’amministratore.
- La presenza viene segnalata solo quando server, collegamento CAT, audio e accesso HTTPS sono operativi. La disattivazione della condivisione interrompe gli invii ed elimina i dati interessati. Il pulsante **Elimina i miei dati** cancella le informazioni sulla stazione.
- Informativa sulla privacy: https://shackcore.eu/it/privacy

# 13. Crediti e licenze {#credits}

## 13.1 Progettazione

**Patrick F1FQN**  
Assistenza IA: **DeepSeek Flash**  
Bug e suggerimenti: **radio.f1fqn@gmail.com**

## 13.2 Componenti di terze parti

| Componente | Ruolo | Licenza |
|---|---|---|
| Hamlib | CAT/rigctld | LGPL |
| Node.js | Runtime headless | MIT |
| radae_nopy | RADE V1 | BSD-2 |
| rade_c | RADE V2 | BSD-2 |
| Opus / FARGAN / LPCNet | Codec vocale | BSD/MIT |
| Discorso | Ricampionamento | BSD-3 |
| sstv (Ruggine) | SSTV codec | MIT |
| ProfondoCW | CW decodifica | AGPL-3.0 |
| ProfondoRTTY | RTTY decodifica | MIT |
| JS8Call /WFWEB | JS8 codec | GPL-3.0 |
| Mercury 1.9.28 / HERMES | Modem HF ARQ | GPL-3.0 o successiva |
| Web di runtime ONNX | Inferenza | MIT |
| DSEG/Barlow/Inter | Caratteri | OFL-1.1 |
| FreeDV Reporter | Dati pubblici | servizio |
| Tempo aperto | Tempo | servizio |

I testi completi appaiono in `THIRD_PARTY_NOTICES.md` e nel file `licenses/`.

## 13.3 Licenza del progetto

ShackCore è distribuito solo con **AGPL-3.0**. Il codice sorgente corrispondente viene fornito con ogni pacchetto.

---

# 14. Installazione e configurazione su Raspberry Pi {#raspberry-pi}

ShackCore è disponibile per PC Linux x86_64 e per Raspberry Pi. Questa sezione descrive l’installazione, il primo avvio e la configurazione su Raspberry Pi. Le versioni Windows e macOS sono in sviluppo (vedere l’appendice 15).

## 14.1 Immagine SD BASE pronta all’uso

| Destinazione | Immagine SD BASE da masterizzare | AppImage ARM64 |
| --- | --- | --- |
| Raspberry Pi 2 v1.2, 3, 4, Zero 2 W, CM compatibili | `ShackCore_RPi234_ARMv8_BASE.img.xz` | `ShackCore_Headless_1.0.49_arm64.AppImage` |
| Raspberry Pi 5 | `ShackCore_RPi5_ARMv8_BASE.img.xz` | `ShackCore_Headless_1.0.49_arm64-pi5.AppImage` |

L’immagine SD BASE è già operativa: contiene una base ShackCore 1.0.36, il runtime Node.js, Hamlib 5, il servizio di avvio e l’aggiornamento automatico. Non c’è nessun sistema operativo da installare né AppImage da copiare manualmente. Dopo la masterizzazione, la stazione si avvia e l’assistente di primo accesso configura ShackCore.

Le immagini SD BASE sono immagini di base, senza numero di versione: non vengono ricostruite a ogni aggiornamento e si aggiornano automaticamente all’avvio.

Non estrarre le immagini `.img.xz`: masterizzarle direttamente su una scheda SD con [Balena Etcher](https://etcher.balena.io/). Si consiglia una scheda da almeno 8 GB. L’immagine RPi5 è specifica per Raspberry Pi 5; l’immagine RPi234 copre Raspberry Pi 2 v1.2, 3, 4, Zero 2 W e le schede CM compatibili.

L’AppImage ARM64 da sola è pensata per chi vuole installare ShackCore sul proprio sistema Raspberry Pi OS o DietPi ARM64 già installato; non contiene l’immagine SD. È la stessa per le due varianti; i nomi file `arm64` e `arm64-pi5` sono distinti per le statistiche di download. Hamlib 5 e Node.js sono inclusi.

## 14.2 Masterizzazione e avvio

1. Masterizzare l’immagine corrispondente alla scheda con Balena Etcher.
2. Collegare la Raspberry Pi alla rete Ethernet e avviarla. Il primo avvio espande la partizione e può richiedere un minuto.
3. Lasciare che la Pi completi l’avvio. Sarà poi accessibile via SSH e, dopo la configurazione, tramite l’interfaccia web.

## 14.3 Primo accesso: SSH consigliato, console di riserva

Il primo accesso consigliato avviene via SSH da un computer della stessa rete:

       ssh shackcore@shackcore.local

La password iniziale è **shackcore**; si raccomanda vivamente di cambiarla al primo accesso. La tastiera della sessione SSH è quella del proprio computer: la disposizione configurata sulla Raspberry Pi non la modifica.

Se alla Pi è collegata una tastiera fisica, prima del prompt di login compare un menu di scelta della disposizione. Si naviga solo con le frecce e Invio. L’immagine usa AZERTY per impostazione predefinita; per una tastiera QWERTY scegliere **US** o **GB**. Il menu non compare senza tastiera e non riguarda la sessione SSH.

![Menu di scelta della disposizione della tastiera della console prima del login](img/rpi-keyboard-menu.png)

SSH resta il metodo consigliato perché evita qualsiasi ambiguità di tastiera. La console rimane disponibile come soluzione di riserva.

## 14.4 Assistente di primo accesso

Il primo accesso avvia l’assistente di configurazione. Propone:

- la scelta della lingua (francese, inglese, spagnolo, italiano, portoghese);
- la disposizione della tastiera della console (non viene richiesta di nuovo se è già stata scelta nel menu pre-login);
- il cambio della password predefinita;
- l’avvio dell’installazione interattiva di ShackCore.

![Assistente di primo accesso: scelta della lingua](img/rpi-language-menu.png)

## 14.5 Configurazione di ShackCore su Raspberry Pi

L’installazione interattiva richiede il modello della radio, l’indicativo, il nome o cognome, il paese, il fuso orario, il QRA, la porta USB/CAT e, facoltativamente, una password di accesso remoto. Poi convalida il collegamento USB/CAT, salva la configurazione e avvia il servizio in background.

![Assistente di configurazione di ShackCore: lingua, modello, stazione, QRA e porta USB](img/setup-1.png)

![Password remota, riepilogo, convalida USB/CAT e avvio in background](img/setup-2.png)

Una volta configurato, il servizio si avvia automaticamente a ogni avvio del sistema. Per rilanciare l’assistente:

       shackcore-setup

## 14.6 Aggiornamenti automatici

L’immagine BASE è già operativa e gestisce i propri aggiornamenti: normalmente non è necessario collegarsi alla Raspberry Pi per depositare un’AppImage.

All’avvio, `shackcore-update.service` controlla il manifesto pubblicato su `https://shackcore.eu/api/version`. Se è disponibile una versione ARM64 più recente, viene scaricata, ne vengono controllati architettura, versione e somma SHA-256, la versione corrente viene salvata in `/var/backups/shackcore/`, quindi la nuova AppImage e il relativo runtime vengono installati prima dell’avvio di ShackCore. Un’AppImage x86_64 viene sempre rifiutata.

Il menu finale dell’assistente permette anche di verificare e installare un aggiornamento. Un aggiornamento manuale resta possibile per un sistema offline: copiare un’AppImage ARM64 in `/home/shackcore/updates/` (SFTP/SCP) e riavviare la Pi; `shackcore-update.service` la controlla e la installa.

## 14.7 Accesso, rete e sicurezza

Dopo la configurazione, aprire:

       https://shackcore.local:7388/

Il certificato HTTPS è auto-firmato: accettare l’avviso una volta. Il login root via SSH è disattivato; l’amministrazione si effettua con `sudo` (o `sudo -i`). Ogni scheda genera le proprie chiavi SSH e il proprio certificato.

Per più Raspberry Pi sulla stessa rete, modificare `shackcore-hostname` sulla partizione di avvio prima del primo avvio.

# 15. Appendice — Windows e macOS {#annexes}

Le versioni Windows e macOS sono in sviluppo; le loro sezioni di download saranno attivate quando disponibili.

Questo manuale è comune alle versioni PC Linux x86_64 e Raspberry Pi. Le cinque lingue (francese, inglese, spagnolo, italiano, portoghese) sono disponibili nella sezione Download del sito.

La scheda di funzionamento di ShackCore-Headless è allegata alla fine di questo manuale.
