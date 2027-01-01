# About this manual

This manual describes **ShackCore 1.0.49**, remote-control software for transceivers compatible with ICOM’s CAT / CI-V protocol. The server runs on Linux (x86_64 PC or Raspberry Pi); Windows and macOS versions are in development. Initial setup is done in the terminal and operation is performed in a browser.

**Design: Patrick F1FQN**  
**AI assistance: DeepSeek Flash**  
**Bugs and suggestions: radio.f1fqn@gmail.com**  
**WEB**  
**Telegram group:** [https://t.me/shackcore](https://t.me/shackcore)  
**GITHUB:** [https://github.com/F1FQN/shackcore-headless](https://github.com/F1FQN/shackcore-headless)

> **Real transmission.** ShackCore can control a transmitter's PTT, CAT, and audio. Check the antenna, frequency, power, mode and presence of an operator before any transmission.

> **Warranty and support.** This software is provided without any warranty. Community support is available through the Telegram group: [https://t.me/shackcore](https://t.me/shackcore). Information and downloads: **WEB**.

> **Independence and trademarks.** ShackCore is an independent project, not affiliated with, endorsed by, or sponsored by any manufacturer. Model names and trademarks mentioned belong to their respective owners and are used only to describe compatibility. This software is not affiliated in any way with any manufacturer.

# Table of contents

1. [Presentation](#presentation) <span class="toc-page">4</span>
2. [Installation](#installation) <span class="toc-page">8</span>
3. [Configuration in terminal](#configuration-terminal) <span class="toc-page">10</span>
4. [Connection to station](#connexion-poste) <span class="toc-page">14</span>
5. [HTTPS, network and audio](#https-reseau-audio) <span class="toc-page">16</span>
6. [Browser interface](#interface-navigateur) <span class="toc-page">19</span>
7. [Working modes](#modes) <span class="toc-page">23</span>
8. [Call frequencies](#frequences) <span class="toc-page">32</span>
9. [Settings, help and shortcuts](#reglages-aide) <span class="toc-page">35</span>
10. [Files, shutdown and maintenance](#fichiers-maintenance) <span class="toc-page">37</span>
11. [Troubleshooting](#depannage) <span class="toc-page">39</span>
12. [User profiles: operator and SWL](#securite) <span class="toc-page">41</span>
13. [Credits and licenses](#credits) <span class="toc-page">45</span>
14. [Installing and configuring on Raspberry Pi](#raspberry-pi) <span class="toc-page">46</span>
15. [Annex — Windows and macOS](#annexes) <span class="toc-page">51</span>
# 1. Presentation {#presentation}

## 1.1 ShackCore

ShackCore is client-server transceiver-control software. The server runs on Linux and the interface is used in a web browser on a computer, tablet or smartphone.

The software supports local control, remote control on the local network and remote control over the Internet. Remote access is password-protected and the optional SWL profile allows reception-only sharing.

ShackCore does not open **any application window**. The terminal is only used to:

- create the operator profile on first launch;
- test and validate the USB/CAT link;
- start the server in the background;
- stop it.


## 1.2 Available functions

- local, local-network remote and Internet remote control;
- password-protected access and reception-only SWL profile;
- interface and documentation in five languages;
- startup version check, revocable consent and encrypted station statistics;
- Linux server as a single AppImage and multi-platform browser clients;

- VFO A/B, **100 Hz** grid by default (10 Hz with RIT/XIT or after auto-calibration), default step **100 Hz**;
- LSB, USB, AM, FM, CW, RTTY, DATA and associated DATA modes;
- RTTY, SSTV, JS8 and MERCURY in DATA by default, with a per-mode DATA/SSB toggle; RADE locked to DATA;
- NTP synchronisation of the server and automatic IC-7300 clock setting;
- FIL1/2/3, PBT, NB, NR, notch, AGC filters (F/M/S LEDs);
- S-meter, power, SWR, ALC, compression;
- real RF scope of the IC-7300, waterfall and auto-calibration;
- 3D perspective scope, 2D waterfall, synchronised cursor and passband, colours aligned with the waterfall;
- 2D/3D SCOPE button, dedicated waterfall averaging OFF/×2/×4/×8 and 60 m protected from freezing by automatic CENTER mode;
- AUDIO and MENU embedded in the main screen, with voice and BEEP ROGER profiles; ROGER BEEP is enabled only in LSB, USB, AM and FM;
- CW, RTTY, SSTV, JS8 and RADE spectrum graduations aligned with the main scope;
- CW mode integrated into the main screen with the original RF scope;
- all modes CW, RTTY, JS8, SSTV, Mercury and RADE V1/V2 integrated into the main screen with the original RF scope, compact layout and a LOG/MACROS/HELP action rail;
- Bluetooth PTT and microphone (INRICO B01/B02) via HFP/SPP or a relay on the browser PC;
- floating JS8 Inbox and FreeDV Reporter subwindows; the RADE CQ window stays inside the RADE area;
- SETTINGS block with horizontal precision faders, including USB MIC GAIN (MICGAIN) and TX POWER;
- USB AUDIO GAIN (USB_AF) control in MENU → EMISSION;
- 16 persistent memories;
- PTT by button or space bar, server security;
- USB audio received and micro TX to USB CODEC;
- CW, RTTY, SSTV, JS8, Mercury 1.9.28, FreeDV RADE V1/V2 and FreeDV Reporter;
- persistent QSO log, ADIF import/export and per-mode macros;
- RTTY: decoder profiles, secondary decoder and continuous AFC;
- SSTV: server-side auto-save and automatic slant correction;
- JS8: simultaneous server reception of all five submodes; MESSAGES and STATIONS logs scroll internally;
- RADE V2 on USB, QSO logging from FreeDV Reporter, and filters/preamp/attenuator driven by direct CI-V;
- mono MP3 audio recorder, including RADE decoding;
- transmitting a WAV or MP3 file, with STOP;
- integrated help, CAT console and Expert CAT tab.

## 1.3 Supported models

| Model | ID Hamlib | Factory CI-V |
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

The factory CI-V address differs by model: only the IC-7300 is at `94h`. The address actually set in the radio's CI-V menu takes precedence; the assistant proposes the model's factory address and lets you correct it.

## 1.4 Architecture

```text
Browser  ← HTTP/HTTPS →  Node.js server  ← Hamlib/rigctld →  IC-7300
                                  │
                                  └── USB audio from the PC (browser)
```

CAT and PTT go through the server. The audio is captured and rendered by the browser, with `getUserMedia` and `setSinkId`.

## 1.5 Limitations

- CAT / CI-V control over Ethernet: experimental option awaiting tester feedback;
- not designed for contest traffic or contest management;
- no propagation forecasts, weather, ephemerides or horoscopes (humor);
- no mapping;
- no antenna-switching control;
- does not make coffee;
- no credit-card payments and no PayPal donation requests.

# 2. Installation {#installation}

## 2.1 Prerequisites

- Linux PC x86_64 or Raspberry Pi (see annex);
- Hamlib 5 with multicast support, included in the 1.0.49 AppImage;
- `ffmpeg` for MP3 recorder;
- good-quality USB cable, preferably shielded, with clip-on ferrite chokes possible at each end;
- PulseAudio or PipeWire with `parec` and `pacat` for the audio bridge;
- user member of group `dialout`;
- interactive terminal for the first configuration;
- recent browser.

```bash
sudo apt update
sudo apt install ffmpeg
sudo usermod -aG dialout "$USER"
```

Log out and log back in after adding to the group.

Verifications:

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

The `ShackCore_Headless_1.0.49` launcher forces operation without FUSE. It boots on all x86_64 Linux distributions, even if `libfuse2` is not installed. The AppImage remains available for direct launch on FUSE-equipped systems.

Direct emergency launch:

```bash
APPIMAGE_EXTRACT_AND_RUN=1 ./ShackCore_Headless_1.0.49.AppImage
```

The Node.js runtime is included: Node is not required on the system.

Double-clicking the AppImage automatically opens a terminal window.
The first launch asks for the operator profile; if validation
USB/CAT fails, terminal stays open with error message and waits
the Enter key.



## 2.3 What the first launch does

1. display of the terminal assistant;
2. entry of mandatory fields and, optionally, the remote password;
3. summary and confirmation;
4. release of the serial port;
5. USB/CAT link test;
6. saving the configuration;
7. installation of the runtime in the background;
8. starting the detached server;
9. return to prompt.

No browser opens automatically.

# 3. Configuration in Terminal {#configuration-terminal}

## 3.1 Requested fields

All script texts are in English, but the first choice **Interface language / Langue de l’interface** is offered in five languages.

| Question | Content |
|---|---|
| **Interface language / Langue de l’interface** | Français, English, Español, Italiano or Português |
| **Model** | IC-7800, IC-7200, IC-7700, IC-7600, IC-7410, IC-7100, IC-7300, IC-7850/7851, IC-7610, IC-9700, IC-705 and IC-7300 MK2 (CI-V USB + USB audio) |
| **CI-V address (hex)** | radio CI-V address, prefilled with the chosen model’s factory value (or the already validated address when the profile is resumed); editable from `01` to `DF` |
| **Callsign** | station sign |
| **Name or Surname** | first or last name of the operator |
| **Country** | operator country |
| **Timezone** | IANA zone, filterable list |
| **QRA locator** | locator Maidenhead, for example `JN25KT` |
| **USB port** | serial port detected, for example `/dev/ttyUSB0` |
| **Remote access password (optional)** | remote access password; leave empty to allow only the SWL profile remotely |

The factory CI-V address depends on the model: `94h` for the IC-7300, `8Eh` for the IC-7850/7851, `7Ah` for the IC-7600, etc. If the radio has been set to another address, enter that value.

The serial speed is **fixed at 115200 baud**. It is not requested: it is obligatory for the waterfall.

The lists are browsed with **↑ / ↓** then **Enter**. For the time zone, typing a few letters filters the list.

![First-launch assistant: language, model, station, QRA and USB port](img/setup-1.png)

## 3.2 Summary and recovery

After entering:

```text
Configuration summary
  Language     : English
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

Then :

```text
Use these settings?
  > Yes, continue
    No, start over
```

Choosing **No, start over** starts the entire configuration again.

![Remote password, summary, USB/CAT validation and background startup](img/setup-2.png)

## 3.3 Freeing the serial port

Before the test, the launcher:

1. shut down the old ShackCore server if it is running;
2. searches for processes that hold `/dev/ttyUSBx`;
3. stops the associated `rigctld` / `rigctl`;
4. stops other user processes guarding the port;
5. deletes expired `/var/lock/LCK..ttyUSBx` or `/run/lock/LCK..ttyUSBx` locks;
6. launches the CAT test.

The terminal's ancestor processes and those belonging to another user are protected. A root process that guards the port must be stopped manually.

## 3.4 USB/CAT validation

The test runs:

```text
rigctl -m <modèle> -r <port> -s 115200 -c <adresse CI-V> f
```

A valid digital frequency confirms the link.

In case of failure:

```text
USB/CAT test failed. What do you want to do?
  > Retry the USB/CAT test
    Change the USB port
    Start over with all settings
    Quit without starting
```

The configuration is only saved after success.

# 4. Connection to the station {#connexion-poste}

At launch, if the USB/CAT test fails, ShackCore writes the CI-V frame `18 01` directly to the serial port, without going through the Hamlib opening which fails when the workstation is completely in standby. It waits 4.5 seconds for the CI-V to be available, then repeats the test. If unsuccessful, the POWER button sequence is automatically replayed.

## 4.1 IC-7300 settings

In the station menu:

1. **SET → Connectors → CI-V**
   - *CI-V Address*: `94h` for the IC-7300
   - *CI-V USB Port*: **`Unlink from [REMOTE]`**
   - *CI-V USB Baud Rate*: **`115200`** (USB CI-V port setting, distinct from *CI-V Baud Rate*)
   - *CI-V USB Echo Back*: **`OFF`**
   - *CI-V Transceive*: **`OFF`** recommended; leaving it `ON` adds CI-V traffic.
   - *CI-V Baud Rate*: `115200` for the `[REMOTE]` port only; it does not replace *CI-V USB Baud Rate*.
2. **SET → Connectors → MOD Input**: `USB`
3. **USB MOD Level**: approximately 50%
4. **USB SEND**: `OFF` if PTT is controlled by CAT
5. **USB Keying (CW)** and **USB Keying (RTTY)**: `OFF` if keying is controlled by CAT
6. **ACC/USB AF Output Level**: approximately 50%
7. **ACC/USB AF SQL**: `OFF (OPEN)` so USB audio remains available
8. deactivate the monitor and VOX to avoid feedback.

After changing *CI-V USB Port* or *CI-V USB Baud Rate*, restart ShackCore. Without *Unlink from [REMOTE]*, *CI-V USB Baud Rate* is not used.

ShackCore synchronises the server clock via NTP and sets the IC-7300 clock at startup and then every hour. The clock is set at the start of a minute; seconds cannot be set via CI-V on this radio. If setting fails (radio off, PTT active, NTP not synchronised), ShackCore retries every minute.

> **Scope rate:** ShackCore's SSE stream runs at 10 Hz, but the actual rate depends on the rig's CI-V frames. An IC-7300 frame is about 475 bytes. Around 4 frames/s corresponds to ~19,200 baud: check *CI-V USB Baud Rate* = `115200` and *CI-V USB Port* = `Unlink from [REMOTE]` before looking elsewhere.

## 4.2 Saved settings

| Parameter | Value |
|---|---|
| Fashion | local hamlib |
| Model | according to the wizard |
| Port | `/dev/ttyUSB0` or detected |
| Speed ​​| **115200 fixed** |
| CI-V address | depending on the model |
| Reconnection | activated |

![Connection Settings](img-en/connection.png)

## 4.3 CAT Console

The console, in **MENU → CONSOLE CAT**, displays the frames `→` and `←`, allows you to filter and send raw commands:

```text
f
m USB 2400
l AF 0.5
u NB 1
T 1
```

An incorrect command can modify the position: use it with caution.

# 5. HTTPS, Network & Audio {#https-reseau-audio}

## 5.1 Ports

| Usage | Address |
|---|---|
| Local HTTP | `http://127.0.0.1:7300/` |
| Network HTTP | `http://<IP>:7300/` → redirect |
| Network HTTPS | `https://<IP>:7388/` |

The server listens on `0.0.0.0`.

## 5.2 Self-signed certificate

On first startup, the launcher creates a certificate for the network address:

```text
~/.config/shackcore-headless/tls/shackcore-cert.pem
~/.config/shackcore-headless/tls/shackcore-key.pem
~/.config/shackcore-headless/tls/lan-ip
```

The certificate contains `localhost`, `127.0.0.1` and the IP address of the PC.

Opening `http://<IP>:7300/` redirects to `https://<IP>:7388/`. The browser displays a warning: **Advanced → Continue**.

The certificate is self-signed: it does not replace authentication or a public certificate.

## 5.3 Why HTTPS is required for audio

Browsers only allow `getUserMedia` and `enumerateDevices` in a **secure context**:

- `https://...` ;
- `http://localhost` or `http://127.0.0.1`.

An `http://192.168.x.x` address is not secure. The browser:

- does not ask for microphone authorization;
- does not return any real device;
- leaves the lists on “default”.

HTTPS access on port 7388 corrects this point.

## 5.4 Choosing audio devices

1. open `https://<IP>:7388/` on the PC connected to the station;
2. click **ACTIVATE AUDIO**;
3. allow microphone;
4. click **AUDIO** at the top right (or open **MENU → AUDIO**);
5. select the USB CODEC **analog** for RX input;
6. select the USB CODEC **IEC958** for TX output;
7. select the PC headset as listening output;
8. test with **TEST 1 kHz**.

The RX input must be **PCM2901 Analog Stereo Audio Codec**. Entries
`IEC958`, `S/PDIF`, `Digital` and `Monitor` are automatically hidden.
At startup, ShackCore corrects the PCM2901 profile if the input is changed to
digital: `output:iec958-stereo+input:analog-stereo`.

![Audio panel](img-en/audio.png)

The USB CODEC is not offered as a listening output: it is reserved for transmission.

### Bluetooth microphone (INRICO B01, B02PTT)

A Bluetooth headset or microphone paired with the PC running ShackCore may
expose only its speaker in the A2DP profile; its microphone then does not
appear in the **Microphone (PC)** list. Select the headset as the listening
output (INRICO B01, B02PTT...) or click **BLUETOOTH MIC** in the TX panel:
ShackCore switches the Bluetooth card to the HFP `headset-head-unit` profile,
refreshes the list and preselects the microphone of the same device. Playback
uses telephony quality while this profile is active. From a remote client,
switch that client's Bluetooth headset to the HFP profile in the system audio
settings.

### Bluetooth PTT (INRICO B01, B02PTT)

The B01/B02 PTT button is not a keyboard key. It is announced by the HFP command
`AT+XEVENT=TALK,1` on press and `AT+XEVENT=TALK,0` on release; some devices also
use the SPP (GAIA) service with `+PTT=P` / `+PTT=R`. ShackCore listens to these events on the server PC — or on the browser PC
through the relay described below — and directly operates the transceiver PTT, like the
space bar, with immediate release. With the Raspberry Pi image service (capability `CAP_NET_RAW`), ShackCore
reads these HFP commands passively through the kernel Bluetooth monitor.
Without this capability, it temporarily enables the debug log of the
WirePlumber/PipeWire Bluetooth backend (topic `spa.bluez5.native`) and reads
the user systemd journal; the log level is restored on shutdown. The B01/B02 must be paired, connected and in HFP profile (microphone selected)
on the PC using it: the server PC in local mode, or the browser PC with the
relay described below. Devices whose name contains `B01`, `B02`, `INRICO`, `PTT` or
`RSM` are detected automatically. `SHACKCORE_BT_PTT_MAC=XX:XX:XX:XX:XX:XX`
targets a specific device and `SHACKCORE_BT_PTT=0` disables listening. The SPP
path uses `python3-dbus` and `python3-gi` when available.


If the B01/B02 is paired to a PC other than the server (remote browser), the
server cannot see that Bluetooth. On that PC, in the graphical session and with
Node.js and `xdotool`, run: `node tools/bluetooth-ptt-client.js`. The relay
listens to the local HFP and emulates the space bar; keep the ShackCore tab
focused, with no text field active. If the server and browser are on the same PC, the relay does not need to inject Space: if started by autostart, it suspends automatically. To start it automatically at every graphical session login: `tools/install-bt-ptt-client-autostart.sh` (remove with `--remove`). The relay queries `/api/health` on `127.0.0.1:7300` and `127.0.0.1:7388`: if it detects a local ShackCore server, it suspends automatically and resumes as soon as that server disappears. The autostart entry remains installed.

## 5.5 Remote audio and browser

Radio audio is captured server-side. From another PC, the browser uses its own peripherals (headset, internal microphone and speaker, Android). The radio CODEC remains connected to the server PC: ShackCore transports the radio audio via a WebSocket server ↔ browser bridge, with `parec`/`pacat`. Select headphones or local speakers in **AUDIO**; PTT and audio work remotely. The server must have `parec` and `pacat` (PipeWire/PulseAudio) and USB CODEC as audio source/output.

A smartphone's or remote PC's microphone and output choices are stored in that client's browser. For the owner, a backup copy is also kept on the server, per IP address, and restored when local storage is empty. An SWL session uses its own local storage and cannot change these settings. The server PC labels do not apply to those devices. In portrait, the **Speakerphone** microphone is preselected when available; a manual choice (headset, USB microphone, etc.) takes precedence. To hear sound from the phone's speaker, keep **Start audio and microphone automatically** checked or activate the TX microphone; otherwise select **Speakerphone** in **Microphone (PC)**. Clearing site data deletes these local settings.

# 6. Browser Interface {#interface-navigateur}

## 6.1 Main screen

The screen includes:

- upper banner: model, callsign, CAT, time, weather, menu;
- left column: power supply, filters, memories, levels;
- center: VFO, frequency, S-meter, scope, waterfall, keys;
- right column: RIT/XIT, steering wheel, modes, bands, TUNE/PTT;
- lower banner: status and shortcuts; for the owner only, CPU load, RAM usage and free space on the media volume (SD, USB or disk).
- under the scope: screen softkeys SCOPE, SPECTRUM, AUTO TUNE, SPAN, HOLD and METER;


## 6.2 Frequency and VFO

- VFO A/B, exchange and copy;
- **100 Hz** grid by default: frequencies end in 0;
- the 10 Hz step is only available with RIT/XIT active or temporarily after auto-calibration;
- a manual frequency adjustment re-enables the 100 Hz lock;
- **default step: 100 Hz**;
- click on the scope for QSY;
- panel dial;
- arrows `↑`/`↓` to tune, `←`/`→` for step.

## 6.3 Modes and filters

Mode buttons: LSB, USB, AM, FM, CW, RTTY, SSTV, JS8, RADEv1, RADEv2, MERCURY, DATA.

FIL1/2/3 filters are mode specific. CW and RTTY use FIL1 by default.

RTTY, SSTV, JS8 and MERCURY use DATA mode by default. When one of these windows is open, the DATA button toggles DATA ↔ SSB without closing it; the choice is remembered per mode and kept across band changes. RADE V1/V2 remains locked to DATA. The indicators show the mode, DATA and LSB/USB according to the mode actually applied. In DATA modes, NR, NB, notch and COMP are disabled and restored on exit; COMP remains active in LSB/USB voice. DATA modes are transient: on reload or reconnect, ShackCore restores the previous voice context (mode, frequency, filter, width). SSTV returns to FIL1 (2400 Hz) when opened.

The AGC button displays the current mode:

```text
AGC-F  FAST
AGC-M  MID
AGC-S  SLOW
AGC-O  OFF
```

Three small stacked green LEDs indicate the active mode: FAST at the top,
MID in the middle, SLOW at the bottom. AGC-O lights none of them.

## 6.4 Memories

The 16 memories contain name, frequency, mode, filter, width and TUNER status.

## 6.5 S-meter and TX meters

Two analog VU meters occupy the right side of the screen. In receive they show the S-meter and PC level. In transmit they automatically switch to the POWER/SWR then ALC/COMP pairs; the METER button toggles those two pairs while transmitting.

## 6.6 RF Scope

The scope uses the actual CI-V frames from the IC-7300. He suggests:

- total span from 5 kHz to 1 MHz, displayed as half-span (±2.5 kHz to ±500 kHz);
- hold and peak hold;
- pallets;
- click to tune;
- double-click to recenter;
- **AUTO TUNE** to lock a stable carrier, and **SPAN** screen softkey to change the span.
- the CW, RTTY, SSTV, JS8 and RADE mode spectra use the main scope graduations: 7 frequency markers, 5 dB levels and readable labels.

The SSE stream is sent at 10 Hz, but the actual rate of new frames depends on the CI-V link and the rig. An IC-7300 frame is about 475 bytes: about 4 frames/s corresponds to ~19,200 baud. Check *CI-V USB Baud Rate* = `115200` and *CI-V USB Port* = `Unlink from [REMOTE]`, then compare SLOW/MID/FAST with the rig display.

### 6.6.1 3D Scope

The **SCOPE** button toggles between 2D and 3D. The 3D view keeps the 2D waterfall, cursor and passband, and uses the same colours as the waterfall. Graduations, the base grid and the perspective lines remain visible. On **60 m**, the scope automatically switches to **CENTER** to receive frames, then restores the memorised mode when leaving the band.

![3D scope with 2D waterfall](img-en/scope3d.png)

## 6.7 PTT

- hold the PTT button;
- keep the space bar outside the input field;
- release to stop;
- in RADE, the main PTT retains the EOO frame and FreeDV Reporter signalling;
- safety cut-off after 3 minutes;
- release if the interface disappears.

## 6.8 Audio recorder

The **RECORDER** button, at the bottom right, replaces the old MENU button.
The MENU remains accessible at the top right.

- **first click**: starts recording the current audio;
- the red dot flashes during recording;
- **second click**: stops recording and writes it on the server to `RECORDER/rx`;
- the file is a **mono MP3**, 22.05 kHz, 32 kbit/s;
- recording follows the listening volume and also captures the decoded voice
  when **RADE** is active;
- recordings can be viewed and downloaded from **Settings → MEDIA**;
  only if the server save fails does the browser download a fallback file.

Recording requires RX audio to be active. MP3 conversion is
performed by `ffmpeg` on the server.

## 6.9 Audio streaming

The **BROADCAST** button opens the library of files stored in
`DIFFUSION/tx`; **ADD FROM PC** copies a local **WAV** or **MP3** file
into that folder. The file is read from the server, decoded by
`ffmpeg`, then transmitted to the USB CODEC with the PTT CAT.

- the **STOP** button stops transmitting and releases the PTT;
- transmitting is independent of the current listening mode;
- it also works when the RADE mode is open;
- the file is reproduced in 48 kHz mono to the CODEC;
- the existing PTT and server security remain active.

The RECORDER, BROADCAST and STOP button occupy three areas of width
identical at the bottom right.

> **Automatic mode profiles.** When CW, RTTY, SSTV, JS8, RADE or Mercury opens, ShackCore applies fast AGC, switches the compressor off, adjusts the filter width and limits TX power for that mode. The previous values are restored on close, without overwriting a setting changed manually. The option can be disabled in **Reception → Automatic mode profiles**. RF gain remains manual. In SSTV, the callsign is embedded in the picture and the PTT watchdog is extended to the mode duration. Slant correction is adjustable manually in the SSTV window and a CW ID can be appended after the picture.

### Media storage

Dynamic media are grouped under a single root, `~/ShackCore` by default (or `SHACKCORE_MEDIA_DIR`, or `mediaRoot` in the configuration):

- `SSTV/rx`: received SSTV images, auto-save, manual save and gallery;
- `SSTV/tx`: images prepared for transmission;
- `RADE/rx` and `RADE/tx`: reserved for RADE media;
- `CQ/tx`: CQ MP3/WAV library and recorded voice CQ messages;
- `RECORDER/rx`: received MP3 recordings;
- `DIFFUSION/tx`: audio files prepared for broadcast.

The **SSTV GALLERY** button reads `SSTV/rx`. The **MEDIA** settings tab displays these paths and can import old files, especially MP3s saved by the browser. The old `~/Images/ShackCore-SSTV` (or `~/Pictures/...`) and `public/cq` folders are copied once into the new root on first start. A voice CQ still stored in the browser is migrated to `CQ/tx` the first time the owner logs in.

For a headless server, the root is stored on the server, by default in the service account's home directory; an external disk can be selected with `SHACKCORE_MEDIA_DIR` (for example `/mnt/radio/ShackCore`). In USB mode, place the AppImage in a folder named `ShackCore` (or a `ShackCore.portable` file next to the AppImage): media and configuration are then portable, with the previous configuration copied on first start.

Media libraries open inside the area of the mode that launches them (or inside the transceiver screen for broadcast), rather than as a full-screen overlay.

# 7. Working Modes {#modes}

The RTTY, SSTV, JS8, Mercury and RADE V1/V2 modes are integrated into the main screen with CW and the original RF scope. The compact layout fits on a single screen: reduced waterfall, filters in the header between VFO B and the bar graphs, and a vertical rail for LOG, MACROS and HELP. No page scrolling is needed; only content logs scroll.

## 7.1 CW

![CW Mode](img-en/cw.png)

- CW mode integrated into the main screen, with no dedicated window or second spectrum;
- reduced original RF scope and waterfall, with thin graduations;
- VFO A/B header, S-meter / PO / ALC bar graphs and decoder status;
- filters in the header between VFO B and the bar graphs; AUTO, MULTI, 2nd tone, SCAN, LOG, MACROS and HELP actions in the action rail;
- DeepCW decoding;
- **MULTI**: second DeepCW decoder, 2nd tone adjustable or selected by **SCAN**; the receive block is split into two equal panes, each with its own scrollbar;
- estimated speed, pitch and audio status;
- message, speed 10–40 WPM, SEND/STOP and internal keyer of the IC-7300;
- FIL1 (500 Hz as standard, automatically widened for extended shifts) by default;
- ROGER BEEP automatically disabled in CW; it is enabled only in LSB, USB, AM and FM;
- **✕** header button to return to the main screen and the voice context.

## 7.2 RTTY

![RTTY mode](img-en/rtty.png)

- AFSK 45.45 baud as standard, extended rates from 45.45 to 300 Bd;
- 170 Hz shift as standard, adjustable from 170 to 850 Hz;
- mark/space tones computed around the audio center;
- Baudot/ITA2 5 bits;
- classic decoder, optional DeepRTTY limited to 45.45 Bd / 170 Hz;
- **FLAT**, **FLUTTER**, **SELECTIVE**, **SPREAD** and **AUTO** profiles;
- secondary decoder displayed below the main decoder;
- continuous **AFC** and one-shot **AUTO** centering;
- detected callsign and optional **CALL** alert;
- FIL1 (500 Hz) by default;
- USB/LSB and inversion selector;
- **DATA by default**: LSB-D below 10 MHz, USB-D above, **USB-D on 60 m**; the DATA button switches back to LSB/USB;
- NR, NB, notch and COMP disabled in DATA and restored on exit;
- RTTY width preserved across band and DATA/SSB changes;
- **LOG / MACROS / HELP** action rail.

## 7.3 SSTV

![SSTV Mode](img-en/sstv.png)

![Enlarged SSTV image preview](img-en/sstv-preview.png)

- 18 modes: Scottie, Martin, Robot, Wraase, Pasokon, PD;
- VIS reception and demodulation 1200/1500/2300 Hz;
- transmission of images;
- **PRESETS AND EDITING**: overlay templates (callsign, callsign + grid, info bar, frame, CQ), free text, rotation, zoom and framing before transmission;
- **CHOOSE IMAGE** opens the `SSTV/tx` library; **ADD FROM PC** copies a local PNG, JPEG or WebP image into this folder;
- the import picker opens in its last folder and cannot target a server folder; the `SSTV/tx` library and drag-and-drop are the normal selection methods;
- SAVE button in PNG;
- **AUTO-SAVE** of received images, server-side;
- **SSTV GALLERY**: thumbnails, preview, navigation, download and owner deletion; the SWL only sees their session;
- automatic slant correction;
- clicking the received image (partial or complete) opens a large free window, updated during reception, with a close cross;
- **DATA by default**: LSB-D below 10 MHz (USB-D on 60 m), USB-D above; DATA/SSB toggle;
- FIL1 (2400 Hz) by default;
- NR, NB, notch and COMP disabled in DATA;
- **LOG / HELP** action rail.

### SSTV auto-save

The **AUTO-SAVE: OFF/ON** button activates automatic writing of each image
received by the server.

- default folder: `~/ShackCore/SSTV/rx`;
- automatic folder creation;
- timestamped PNG file named with the SSTV mode;
- no dialog box: the image is decoded and written directly by the server;
- the button stores its state in the server configuration;
- the preference is restored after a server restart;
- a screensaver is requested from the browser when saving is active.

Server reception and saving continue after the window or browser is closed as
long as the server runs. When auto-save is enabled, the server restarts SSTV
reception at boot. Manual slant adjustment remains available; the automatic
value is shown in the window.

### SSTV gallery

The **SSTV GALLERY** button opens the PNG images stored in the server’s SSTV folder. Thumbnails are loaded on demand; clicking one opens the preview with previous/next navigation, download and, for the owner, deletion. The SWL only sees images received since their session opened and cannot delete them.

## 7.4 JS8

![JS8 Mode](img-en/js8.png)

- JS8Call codec in WebAssembly;
- Normal, Fast, JS8 40, Slow, JS8 60 sub-modes;
- simultaneous server reception of all five sub-modes, independently of the transmit sub-mode;
- reception on UTC slots;
- stations, SNR and audio frequency;
- messages, CQ, frame queue;
- transmission at the next slot;
- **USB-D on all bands**; DATA button: USB-D/USB;
- NR, NB, notch and COMP disabled in DATA;
- embedded single-scroll window; log fills the MESSAGES block and the header stays sticky;
- **LOG / MACROS / HELP** action rail.

## 7.5 Mercury 1.9.28

![Mercury mode](img-en/mercury.png)

Mercury is the open source HF ARQ modem from **Rhizomatica / HERMES**. He is
integrated into the server in the form of a native engine driven by its TNC TCP.

- Mercury **1.9.28** (commit `c336566a`);
- **Reliable** ARQ point-to-point connection;
- **OFDM and MFSK** waveforms;
- widths **500 Hz**, **2300 Hz** and **2750 Hz**;
- PulseAudio audio from the USB CODEC;
- **PTT via rigctld**, shared with ShackCore CAT;
- ARQ, PTT, buffer, flow and SNR log;
- QC, listening, connection and messages;
- **USB-D by default**, DATA/SSB toggle;
- NR, NB, notch and COMP disabled in DATA;
- **LOG / MACROS / HELP** action rail.

The engine is started from the Mercury mode, then stopped when it is
closed. It does not use Qt or Xvfb: the Mercury binary is headless.

Mercury is not compatible with JS8Call: it is an ARQ transport, not an
weak signal messaging network. Both stations must use a
compatible Mercury version.

## 7.6 FreeDV RADE V1/V2

![RADE mode](img-en/rade.png)

- RADE V1: 30 OFDM carriers, approximately 2.1 kHz;
- RADE V2: 14 carriers, approximately 820 Hz;
- LPCNet/FARGAN encoding/decoding;
- PTT with EOO frame containing the callsign in RADE V1;
- calling and QSY frequencies ±3, ±6, ±9 kHz;
- SWITCH TO ANALOG;
- micro TX spectra and received RX band;
- FreeDV message empty by default;
- recordable voice CQ keyer (45 s max), MP3/WAV import and `CQ/tx` library;
- **RX ONLY** blocks PTT, space, CQ and messages;
- **LOG / HELP** action rail.

RADE V1 uses **DATA LSB-D** below 10 MHz (USB-D on 60 m and above);
RADE V2 uses **DATA USB-D** on all bands.

Selecting RADEv1 or RADEv2 places the VFO on the default calling frequency of the current band; the V1↔V2 switch and band keys also apply this default. The mode grid lights RADEx, DATA and LSB or USB. RADE filters are 3000, 1800 and 600 Hz and the selected width is preserved across band changes and QSY.

## 7.7 FreeDV Reporter

![FreeDV Reporter](img-en/reporter.png)

- stations, callsign, QRA, frequency, mode and status;
- SNR, station listened to, message and freshness;
- filter by continent;
- TX priority then QSO;
- click on a callsign to return to RADE and adjust the frequency;
- **LOG** button to open the QSO log pre-filled.

When the modem is active, the station registers with:

```text
ShackCore 1.0.49 by <indicatif>
```

## 7.8 QSO Log and Macros

### QSO Log

- persistent local log, accessible from the **LOG** button in the mode action rails;
- callsign, band, frequency, mode and RST pre-fill;
- search, edit and delete;
- **ADIF** export and import;
- stored in `qso-log.json`, next to the configuration.

### Macros

- configurable macros for CW, RTTY, JS8 and Mercury;
- variables `{CALL}`, `{TO}`, `{QRA}`, `{GRID}`, `{FREQ}`, `{MODE}`, `{UTC}`, `{DATE}`, `{NAME}` and `{SERIAL}`;
- macro bar in the CW, RTTY, JS8 and Mercury modes; the **MACROS** button in the action rail opens the editor in a floating window.
- stored on the server in `config.json` under `macros`; shared by all browsers. SSTV and RADE have no text macros; the RADE message remains in `config.json`.

## 7.9 Integrated Modes and Tools

All modes share the same compact screen. The header holds VFO A/B, filters and bar graphs; the vertical rail on the right groups LOG, MACROS, HELP and mode-specific actions. The header cross closes the mode and restores the voice context. LOG, MACROS, HELP and media library windows open as non-blocking floating windows, contained in the mode area when they belong to it.

 opens the QSO log without leaving the mode;
- **MACROS** opens the mode's macro editor (CW, RTTY, JS8 and Mercury);
- **HELP** opens the mode guide; the RADE guide is dedicated;
- **Subwindows**: JS8 Inbox and FreeDV Reporter open in floating, movable and non-blocking windows; the RADE CQ window opens inside the RADE area. Escape or their cross closes them.
- **Close** (✕) closes the mode and restores the previous context.
- **CLEAR** clears received data and resets the decoder in CW, RTTY and Mercury.

In JS8, the MESSAGES and STATIONS logs scroll within their frames; the mode layout remains fixed.

The integrated guides are available in five languages; they document the settings, operation and buttons of each mode.

# 8. Calling Frequencies {#frequences}

Selecting a mode with a calling frequency (RTTY, SSTV, JS8, RADE), or using the band keys, applies the band’s default frequency. RTTY, SSTV and JS8 follow the EU/US profile. RADE has no default frequency on 30 m and 6 m; SSTV has none on 60 m and 30 m.

## 8.1 FreeDV / RADE

| Band | MHz | V1 mode |
|---|---|---|
| 160m | 1,870 | LSB |
| 80m | 3.625 / 3.643 / 3.693 / 3.697 / 3.803 | LSB |
| 60m | 5.3685 / 5.4035 | USB |
| 40m | 7,177 / 7,197 | LSB |
| 20m | 14,236 / 14,240 | USB |
| 17m | 18,118 | USB |
| 15m | 21,313 | USB |
| 12m | 24,933 | USB |
| 10m | 28,330 / 28,720 | USB |

No FreeDV frequency by default on 30m or 6m. RADE V2 uses USB on all bands, including those shown as LSB for RADE V1.

## 8.2 SSTV

| Band | MHz | Fashion |
|---|---|---|
| 160m | 1,890 | LSB |
| 80m | 3,730 Europe / 3,845 US | LSB |
| 40m | 7,043 Europe / 7,171 US | LSB |
| 20m | 14,230 | USB |
| 17m | 18,160 | USB |
| 15m | 21,340 | USB |
| 12m | 24,940 | USB |
| 10m | 28,680 | USB |
| 6m | 50,950 | USB |

## 8.3 JS8

| Band | MHz | Fashion |
|---|---|---|
| 160m | 1,842 | USB-D |
| 80m | 3,578 | USB-D |
| 60m | 5,357 | USB-D |
| 40m | 7,078 | USB-D |
| 30m | 10,130 Europe / 10,136 US | USB-D |
| 20m | 14,078 | USB-D |
| 17m | 18,104 | USB-D |
| 15m | 21,078 | USB-D |
| 12m | 24,922 | USB-D |
| 10m | 28,078 | USB-D |
| 6m | 50,318 | USB-D |

## 8.4 RTTY

| Band | MHz | Band | MHz |
|---|---:|---|---:|
| 160m | 1,807 | 80m | 3,590 |
| 60m | 5.3545 | 40m | 7,040 |
| 30m | 10,140 | 20m | 14,080 |
| 17m | 18,100 | 15m | 21,080 |
| 12m | 24,920 | 10m | 28,080 |
| 6m | 50,300 | | |

# 9. Settings, help and shortcuts {#reglages-aide}

## 9.1 Menu

- **CONNECTION**: model, port, CI-V, callsign, language, time zone, QRA;
- **INTERFACE LANGUAGE**: French, English, Spanish, Italian or Portuguese, at first launch and in Settings;
- **RECEPTION**: AF, RF, squelch, AGC, preamp, attenuator;
- **EMISSION**: power, USB AUDIO GAIN (USB_AF), microphone, compressor, VOX, TUNE;
- **SCOPE**: span, speed, average, palette, hold, peak;
- **AUDIO**: devices and levels;
- **MEMORIES**: 16 channels;
- **EXPERT CAT**: Hamlib functions;
- **CONSOLE CAT**: exchanges and raw orders;
- **SECURITY**: remote password and connection log, LAN owner only;
- **ABOUT**: version and credits.

The **AUDIO** and **MENU** buttons in the top bar open their content inside the transceiver screen, without a window.

## 9.2 Mode Help

The **HELP** buttons of CW, RTTY, SSTV, JS8, Mercury and RADE open a floating, non-modal, movable guide. The RADE guide is dedicated; the other five share the same panel. The guides are available in five languages and document the settings, operation and buttons of each mode.

## 9.3 Shortcuts

| Key | Action |
|---|---|
| `Espace` | PTT maintained |
| `↑` / `↓` | Agreement |
| `←` / `→` | Not |
| `F` | Direct frequency entry |
| `M` | Next mode |
| `B` | Next band |
| `+` / `−` | AF |
| `Échap` | Close / mute PTT |

Shortcuts are ignored in input fields.

# 10. Files, Shutdown and Maintenance {#fichiers-maintenance}

## 10.1 Tree structure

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

~/ShackCore/              media (default root)
├── SSTV/rx
├── SSTV/tx
├── RADE/rx
├── RADE/tx
├── CQ/tx
├── RECORDER/rx
└── DIFFUSION/tx
```

## 10.2 Configuration

`config.json` contains:

- operator profile;
- model, port, CI-V and fixed speed;
- memories;
- filters;
- scope;
- stored audio devices;
- FreeDV message;
- media root (`mediaRoot`, empty by default).

No personal files are included in the AppImage.

## 10.3 Shutdown

```bash
./ShackCore_Headless_1.0.49.AppImage --stop
```

## 10.4 Update

Replace the AppImage and restart. The launcher:

- release the old HTTPS ports 7343, 7373 and 7443;
- detects an old server without HTTPS and restarts it;
- reinstalls the runtime if its fingerprint has changed.

At startup, ShackCore checks the version published at https://shackcore.eu. A newer version opens a window offering to open the download page, with no automatic download.

# 11. Troubleshooting {#depannage}

## 11.1 No HTTPS access

```bash
ss -ltnp | grep -E ':7300|:7343|:7373|:7388|:7443'
tail -50 ~/.config/shackcore-headless/server.log
```

Verify that only the new server is listening on 7300 and 7388.

## 11.2 No certificate displayed

The certificate is created at actual startup. Check `~/.config/shackcore-headless/tls/` and log.

## 11.3 Audio missing

- use HTTPS 7388 or `http://127.0.0.1:7300/`;
- accept the certificate;
- click **ACTIVATE AUDIO**;
- authorize the microphone;
- select the USB CODEC and the headset.
- on a smartphone, if the sound stays in the earpiece, select **Speakerphone** in **Microphone (PC)**; in portrait it is preselected when available;
- keep the TX microphone active (**Start audio and microphone automatically**) so the mobile routing applies;
- a smartphone's or remote PC's audio choices are stored in that client's browser, not on the server; clearing site data deletes them.

## 11.4 Serial port busy

The launcher stops user processes guarding the port. A root process must be stopped manually.

## 11.5 CAT absent

```bash
rigctl -m 3073 -r /dev/ttyUSB0 -s 115200 f
```

Check cable, rights, CI-V and `Unlink from [REMOTE]`.

## 11.6 PTT blocked

Release the button or space bar, press `Échap`, then mute the PTT on the station. Server security shuts down after 3 minutes.

## 11.7 The server does not start

If the launcher displays `FAILED: the server did not start` while `server.log` contains the banner, `[CAT] Données CAT lues` then `[SIGTERM] arrêt…`, the server started and was then stopped by the launcher.

Check the `Interface` line in the log:

- `http://127.0.0.1:7300`: the server is listening locally;
- `http://<machine-name>:7300`: the server was bound to the host name through a `HOST` variable inherited from the shell (zsh exports it by default).

Since version 1.0.49, the launcher ignores that `HOST` and listens on `0.0.0.0`. On an earlier version:

```bash
env -u HOST ./ShackCore_Headless_1.0.48.AppImage
```

`SHACKCORE_HOST` deliberately selects a listening address. `SHACKCORE_DEBUG=1` shows the detail of the startup probes.

# 12. User profiles: operator and SWL {#securite}

ShackCore distinguishes two access profiles. The word **SWL** is used in every language; it is not translated.

## 12.1 The two profiles

| Profile | Purpose | Access |
|---|---|---|
| Operator | legitimate owner | full access: reception, transmission, settings, security |
| SWL | demonstration | receive only, time limited |

The SWL profile is a demonstration mode. It never blocks the legitimate owner.

## 12.2 Trusted LAN and local access

The trusted LAN is the IPv4 subnet of the server's primary LAN interface. Detection is automatic. Loopback `127.0.0.0/8` is also local. Other addresses, including IPv6 addresses, are remote. ShackCore is used directly, without a reverse proxy; proxy headers are not trusted.

- a browser on the trusted LAN opens the operator profile without a password;
- one owner session = one browser tab;
- for the owner, a second tab, a second browser or another device is refused;
- the single SWL session can be shared between tabs of the same browser;
- an active or background tab remains connected; there is no inactivity timeout;
- refreshing the same tab preserves the session;
- closing the last tab releases the session after a short grace period.

The local owner and the remote owner cannot be connected at the same time. If a remote owner is connected and the station is opened on the LAN, local takeover is immediate and the remote session is revoked. If the local owner is connected, any remote attempt is refused.

## 12.3 Remote access and password

- without a configured password, remote access is limited to the SWL profile when it is enabled; if it is disabled, no remote access is possible;
- the password is optional during the first terminal setup: enter the password and press Enter, or leave it empty and press Enter for SWL-only remote access; input is masked and never shown in the summary;
- it can then be initialized, changed or reset from **MENU → SECURITY**, only from the LAN;
- rules: at least 8 characters, uppercase, lowercase, digit and special character; no banned password list;
- hashed storage with `scrypt` and a random salt; the password is never written to logs;
- remote password login requires HTTPS; the session uses an `HttpOnly`, `SameSite=Strict` cookie, `Secure` under HTTPS;
- there is no local command to reset the password.

While an owner is connected, the remote screen shows a banner with their callsign and the SWL connection is unavailable.

## 12.4 SWL profile

The SWL profile is available only when no owner is connected and the SWL switch is enabled. Only one SWL session can be active. It can be shared between tabs of the same browser (for example the demonstration iframe and a new tab), but is still refused from another browser or device.

### SWL profile switch

In **MENU → SECURITY**, the LAN owner can enable or disable the SWL profile with a sliding switch: **orange = enabled**, **grey = disabled**. It is **enabled by default**.

When disabled, no SWL session can be opened; the **SWL connection** button remains visible but greyed out on the login screen. Any active SWL session is ended immediately with a friendly message, and the 5-minute block is preserved. Local and remote owners are unaffected. The change is recorded in the log. Without a remote password, no remote access is then possible.

- strict duration: **15 minutes** from opening;
- allowed: tune the frequency, change or swap VFO A/B, change mode, filter or width, recall a memory, adjust RF and SQL, and set filters, PBT, NB, NR, notch, AGC, preamp and attenuator;
- the first **transceiver AF** potentiometer is forced to **0** and disabled for SWL;
- RADE V1/V2: **RX ONLY** is forced, active and locked; the **REPORTER** button opens the public dashboard in **read-only mode** (SWL is not registered as a station, as the “SWL” callsign is not accepted by FreeDV Reporter); transmission stays blocked;
- **EXPERT CAT** is completely disabled; **METER** and tuning **step** remain active;
- a 15-minute countdown is displayed in the header, between QRA and date, in the format “XX min : XX s before disconnection”: **green** until the last minute, then **blinking red** for the last minute.
- forbidden: RIT, XIT, split, TX power, tuner/ATU, microphone gain, configuration changes, raw CAT, memory writes, TUNE and any transmission (PTT, CW, RTTY, SSTV, JS8, Mercury, RADE, TX audio, automatic transmission);
- forbidden buttons and controls remain visible but greyed out, including in portrait and square layouts;
- the displayed callsign is replaced by **SWL**;
- an owner arriving during an SWL session gets a friendly message with a 10-second countdown, then the session is disconnected;
- the end of an SWL session, for any reason, starts a 5-minute SWL block;
- the block is global and supplemented by an IP/cookie restriction; it starts at effective disconnection;
- the login screen displays the countdown;
- the owner is never blocked by this delay.

## 12.5 Owner priority and default SWL return

When the last owner tab disconnects, ShackCore records the owner's complete context: VFO A and VFO B frequencies, active VFO, mode, filter, width, AF, RF, SQL, TX power, microphone gain, preamp, attenuator, AGC, PBT, NB/NR/notch, RIT/XIT, split, tuning step and meter mode.

At the start of every SWL session, ShackCore reapplies the following default listening state; the SWL therefore never starts with the settings left by the owner or by the previous session. The same state is applied at the end of every SWL session — 15-minute expiry, voluntary close, logout or owner eviction:

- frequency: **7.100 MHz** on VFO A;
- mode: **LSB** (voice), width **2400 Hz**;
- filter: **FIL1**;
- **P.AMP OFF** and **ATT OFF**;
- **NB, NR and notch OFF**, PBT recentred.

Until the owner takes over again, these settings remain in the default state above. When the owner reconnects after an SWL session, ShackCore restores all the settings left at the end of their session, including those that were changed by the SWL. If no owner state has been saved, the state at server startup is used as a fallback.

A restart during an SWL session applies the default return and keeps the owner context for the next connection. A restart after the SWL session keeps the same default state and deferred restoration. The 5-minute block is applied in both cases. The SWL profile can therefore never leave the station in an inconsistent state or prevent the owner from taking over. The one-tab limit applies to the owner profile; the SWL session can be shared between tabs of the same browser.

The owner's audio devices (RX input, monitoring output, TX microphone and TX output) are stored separately: in their browser and, as a server-side fallback, per owner IP address. They are not changed by an SWL session and are restored when the owner reconnects.

## 12.6 Connection log

The log is kept for 30 days in `connections.log`. Each line is a JSON Lines object containing:

- UTC timestamp;
- source IP address;
- profile (`operator`, `SWL` or `anonymous`);
- event and optional detail.

Session openings, refusals, disconnections, evictions, blocks and password operations are recorded. No password or session token appears in the log. The log can be viewed from **MENU → SECURITY**, by the LAN owner only.

## 12.7 Security and privacy

- configuration, access-state and log files are created with restrictive permissions;
- packages contain no personal profile;
- the self-signed certificate encrypts the link but does not replace the remote password;
- requests are protected against cross-origin calls; password attempts are rate-limited;
- authentication, connection logs and configuration remain local; the only data sent to a remote service is what is explicitly enabled in the statistics settings.

## 12.8 Updates, statistics and privacy

- At startup, ShackCore compares its version with the one published at https://shackcore.eu. A newer version opens a window, in the interface language, offering to open the download page; no automatic download takes place. The check can be disabled in **MENU → SECURITY**.
- Sharing version statistics and station information is disabled by default. The first launch offers an explicit choice, revocable at any time in **MENU → SECURITY**.
- If station sharing is enabled, the callsign, first name, QRA and rig model are encrypted in ShackCore before sending. The server stores only ciphertext; the decryption private key remains in the administrator’s browser.
- Presence is reported only when the server, CAT link, audio and HTTPS access are operational. Disabling sharing stops transmissions and deletes the relevant data. The **Delete my data** button erases station information.
- Privacy policy: https://shackcore.eu/en/privacy

# 13. Credits and Licenses {#credits}

## 13.1 Design

**Patrick F1FQN**  
AI assistance: **DeepSeek Flash**  
Bugs and suggestions: **radio.f1fqn@gmail.com**

## 13.2 Third-party components

| Component | Role | License |
|---|---|---|
| Hamlib | CAT/rigctld | LGPL |
| Node.js | Headless Runtime | MIT |
| radae_nopy | RADE V1 | BSD-2 |
| rade_c | RADE V2 | BSD-2 |
| Opus / FARGAN / LPCNet | Voice codec | BSD/MIT |
| Speex | Resampling | BSD-3 |
| sstv (Rust) | SSTV codec | MIT |
| DeepCW | CW decoding | MIT |
| DeepRTTY | RTTY decoding | MIT |
| JS8Call / WFWEB | JS8 codec | GPL-3.0 |
| Mercury 1.9.28 / HERMES | ARQ HF modem | GPL-3.0-or-later |
| ONNX Runtime Web | Inference | MIT |
| DSEG / Barlow / Inter | Fonts | OFL-1.1 |
| FreeDV Reporter | Public data | service |
| Open-Weather | Weather | service |

The complete texts appear in `THIRD_PARTY_NOTICES.md` and file `licenses/`.

## 13.3 Project License

ShackCore is distributed under **AGPL-3.0-only**. The corresponding source code is provided with each package.

---

# 14. Installing and configuring on Raspberry Pi {#raspberry-pi}

ShackCore is available for Linux PCs (x86_64) and Raspberry Pi. This section describes installation, first boot and configuration on Raspberry Pi. Windows and macOS versions are under development (see annex 15).

## 14.1 Ready-to-use BASE SD image

| Target | BASE SD image to flash | ARM64 AppImage |
| --- | --- | --- |
| Raspberry Pi 2 v1.2, 3, 4, Zero 2 W, compatible CM | `ShackCore_RPi234_ARMv8_BASE.img.xz` | `ShackCore_Headless_1.0.49_arm64.AppImage` |
| Raspberry Pi 5 | `ShackCore_RPi5_ARMv8_BASE.img.xz` | `ShackCore_Headless_1.0.49_arm64-pi5.AppImage` |

The BASE SD image is already operational: it contains a ShackCore 1.0.36 base, the Node.js runtime, Hamlib 5, the boot service and automatic updates. There is no operating system to install and no AppImage to copy manually. After flashing, the station boots and the first-login assistant configures ShackCore.

The BASE SD images are base images, without a version number: they are not rebuilt for each update and update themselves automatically at boot.

Do not extract the `.img.xz` images: flash them directly to an SD card with [Balena Etcher](https://etcher.balena.io/). An SD card of at least 8 GB is recommended. The RPi5 image is specific to the Raspberry Pi 5; the RPi234 image covers Raspberry Pi 2 v1.2, 3, 4, Zero 2 W and compatible CM boards.

The standalone ARM64 AppImage is for those who want to install ShackCore on their own already-installed Raspberry Pi OS or DietPi ARM64 system; it does not contain the SD image. It is the same for both variants; the file names `arm64` and `arm64-pi5` are distinct for download statistics. Hamlib 5 and Node.js are included.

## 14.2 Flashing and booting

1. Flash the image matching the board with Balena Etcher.
2. Connect the Raspberry Pi to Ethernet and boot it. The first boot expands the partition and may take a minute.
3. Let the Pi finish booting. It is then reachable over SSH and, after configuration, through its web interface.

## 14.3 First boot: SSH recommended, console fallback

The recommended first login uses SSH from a computer on the same network:

       ssh shackcore@shackcore.local

The initial password is **shackcore**; replacing it at first login is strongly recommended. The SSH session uses your computer’s keyboard: the layout configured on the Raspberry Pi does not change it.

If a physical keyboard is connected to the Pi, a keyboard-layout menu appears **before** the login prompt. It is navigated only with the arrow keys and Enter. The image defaults to AZERTY; for a QWERTY keyboard, choose **US** or **GB**. The menu does not appear without a keyboard and does not affect the SSH session.

![Console keyboard-layout menu before login](img/rpi-keyboard-menu.png)

SSH remains the recommended method because it avoids any keyboard ambiguity. The console remains available as a fallback.

## 14.4 First-login assistant

The first login launches the configuration assistant. It offers:

- the language choice (French, English, Spanish, Italian, Portuguese);
- the console keyboard layout (not requested again if it was already chosen in the pre-login menu);
- changing the default password;
- launching the interactive ShackCore installation.

![First-login assistant: language selection](img/rpi-language-menu.png)

## 14.5 Configuring ShackCore on Raspberry Pi

The interactive installation asks for the radio model, callsign, first name or surname, country, time zone, QRA locator, USB/CAT port and, optionally, a remote-access password. It then validates the USB/CAT link, saves the configuration and starts the service in the background.

![ShackCore configuration assistant: language, model, station, QRA and USB port](img/setup-1.png)

![Remote password, summary, USB/CAT validation and background startup](img/setup-2.png)

Once configured, the service starts automatically at every boot. To relaunch the assistant:

       shackcore-setup

## 14.6 Automatic updates

The BASE image is already operational and manages its own updates: in the normal case there is no need to connect to the Raspberry Pi to drop an AppImage.

At boot, `shackcore-update.service` checks the manifest published at `https://shackcore.eu/api/version`. If a newer ARM64 version is available, it is downloaded, its architecture, version and SHA-256 checksum are verified, the current version is backed up in `/var/backups/shackcore/`, then the new AppImage and its runtime are installed before ShackCore starts. An x86_64 AppImage is always refused.

The end-of-assistant menu also offers to check for and install an update. A manual update remains possible for an offline system: copy an ARM64 AppImage to `/home/shackcore/updates/` (SFTP/SCP), then reboot the Pi; `shackcore-update.service` verifies and installs it.

## 14.7 Access, network and security

Once configured, open:

       https://shackcore.local:7388/

The HTTPS certificate is self-signed: accept the warning once. Direct root SSH is disabled; administration uses `sudo` (or `sudo -i`). Each board generates its own SSH keys and certificate.

For several Raspberry Pi units on the same network, edit `shackcore-hostname` on the boot partition before first boot.

# 15. Annex — Windows and macOS {#annexes}

Windows and macOS versions are under development; their download sections will be enabled when available.

This manual is common to the Linux PC x86_64 and Raspberry Pi versions. All five languages (French, English, Spanish, Italian, Portuguese) are available in the site’s Downloads section.

The ShackCore-Headless operation guide is attached at the end of this manual.
