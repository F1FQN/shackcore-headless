# ShackCore

**Remote-control software for transceivers compatible with ICOM’s CAT / CI-V protocol.**

Designed by **Patrick (F1FQN)** with assistance from **DeepSeek Flash** AI.

**Documented version: 1.0.43** · **License: AGPL-3.0-only** · **Server: Linux x86_64 and Raspberry Pi (single AppImage)** · **Clients: web browsers**

## Overview

ShackCore is client-server transceiver-control software. The server runs on Linux and the interface is used in a web browser on a computer, tablet or smartphone.

The software supports local control, remote control on the local network and remote control over the Internet. Remote access is password-protected, and the optional SWL profile allows reception-only sharing.

## What's new in 1.0.43

- **3D scope**: perspective surface, 2D waterfall kept, cursor and passband identical to 2D, colours and graduations consistent with the waterfall;
- **SCOPE button** toggles 2D/3D, with readable base grid and perspective lines and orange graduations;
- **60 m**: scope automatically switches to CENTER to avoid freezing and restores the memorised mode when leaving the band;
- **Waterfall**: screen-resolution rendering, bilinear smoothing, dedicated averaging OFF/×2/×4/×8, 1–8 speed and reworked contrast/palette;
- **Fluidity**: faster Fluid interpolation, stabilised VFO marker and pinch-to-zoom in portrait;
- **AUDIO and MENU** embedded in the main screen; duplicate AUDIO softkey removed and six buttons distributed across the row; MÉMOIRES typography harmonised;
- **Audio**: server-side preference persistence, monitor inputs hidden and PC playback gain ×3;
- **Voice and end-of-transmission**: NORMAL / STUDIO / DX profiles and BEEP ROGER OFF / BEEP / K;
- **RADE**: waterfall removed, RX/mic panels enlarged;
- **RTTY**: out-of-band frequency preserved and AUTO/AFC fixed in DATA.

![3D scope with 2D waterfall](docs/manual/img-en/scope3d.png)

## Features

- local, local-network remote and Internet remote control;
- password-protected access;
- optional remote SWL mode: reception only, transmission disabled;
- audio management (microphone, speaker or headset) for LSB, USB, AM and FM modes;
- decoding of CW, RTTY, SSTV, JS8, RADE V1, RADE V2 and MERCURY, plus access to FreeDV Reporter (more modes will be added);
- local QSO log with prefill, ADIF import/export and per-mode macros;
- RTTY: decoder profiles, secondary decoder, continuous AFC, baud rates from 45.45 to 300 Bd and shifts from 170 to 850 Hz;
- SSTV: server-side auto-save, gallery of received images, automatic slant correction and persistent preference;
- central media storage in `~/ShackCore` (SSTV, CQ, MP3 recordings, broadcast files), with migration of old folders and portable USB mode;
- JS8: simultaneous server reception of all five submodes;
- RADE V2 on USB on all bands, QSO logging from FreeDV Reporter, and filters/preamp/attenuator driven by direct CI-V;
- real RF scope from the IC-7300, waterfall and auto-calibration;
- 3D perspective scope, 2D waterfall, synchronised cursor and passband, colours aligned with the waterfall;
- 2D/3D SCOPE button, dedicated waterfall averaging OFF/×2/×4/×8 and 60 m protected from freezing by automatic CENTER mode;
- AUDIO and MENU embedded in the main screen, with voice and BEEP ROGER profiles;
- CW, RTTY, SSTV, JS8, Mercury and RADE mode windows embedded in the transceiver screen, with floating LOG, MACROS and HELP tools;
- 100 Hz VFO grid by default, 10 Hz fine step with RIT/XIT or after auto-calibration, and AGC F/M/S LEDs;
- complete mode HELP translated into five languages, documenting the buttons;
- floating, non-blocking JS8 Inbox, RADE CQ and FreeDV Reporter subwindows;
- precision horizontal faders and **USB AUDIO GAIN** (USB_AF) control;
- voice context restoration on reconnect after a DATA mode;
- two analog VU meters: S/PC in receive and POWER/SWR or ALC/COMP in transmit, with automatic switching and a **METER** button;
- **AUTO TUNE** and **SPAN** screen softkeys, full-screen decoding modes in portrait, and a **CLEAR** button that also clears received CW, RTTY and Mercury data;
- automatic CAT recovery after rigctld reconnects, SWL session shared across tabs and unlocked SWL filters;
- SWL defaults applied when each session opens and ends: 7.100 MHz, LSB, FIL1, preamp and attenuator off, NB/NR/notch off; the owner gets their settings back on reconnection;
- clear, intuitive, essentials-first interface with presets for selected modes;
- MP3 audio recording;
- WAV and MP3 audio-message player/launcher;
- full transceiver control;
- interface and documentation in five languages: FR, EN, ES, IT and PT;
- startup version check, revocable consent and end-to-end encrypted station statistics;
- Linux server distributed as a single AppImage file;
- browser clients on Linux, Windows, macOS, Android, iOS and other compatible systems;
- 100% free and open-source software under the AGPL-3.0-only license.

## Limitations

- CAT / CI-V control over Ethernet is an experimental option awaiting tester feedback;
- not designed for contest traffic or contest management;
- no propagation forecasts, weather, ephemerides or horoscopes (humor);
- no mapping;
- no antenna-switching control;
- does not make coffee;
- no credit-card payments and no PayPal donation requests.

## Prerequisites

### Server side

- Linux x86_64;
- an interactive terminal for first-time setup;
- a recent web browser;
- Hamlib 5 is bundled in the AppImage: no separate Hamlib installation is required;
- PulseAudio or PipeWire with `parec` and `pacat` for the server audio bridge;
- your user must belong to the `dialout` group to access the USB serial port.

```bash
sudo usermod -aG dialout "$USER"
```

Log out and back in after adding the group.

For remote access over the Internet, the server must be reachable on HTTPS port **7388**: configure port forwarding on your router or use a VPN.

### Transceiver side

Connect a good-quality USB cable, preferably shielded, between the computer and the transceiver. Clip-on ferrite chokes may be added at each end.

Configure the transceiver first. Example for the ICOM IC-7300; the CI-V address may vary by model:

```text
MENU → SET → CONNECTORS → CI-V

CI-V Baud Rate       : Auto
CI-V Address         : 94h
CI-V Transceive      : OFF
CI-V USB Port        : Unlink from [REMOTE]
CI-V USB Baud Rate   : 115200
CI-V USB Echo Back   : OFF
```

## First launch

### 1. Prepare the transceiver

Power on the transceiver. Leave it in standby or switched off according to your usual procedure: ShackCore will try to wake it during USB/CAT validation.

### 2. Make the AppImage executable and launch it

From a terminal:

```bash
cd /path/to/ShackCore_Headless_1.0.43
chmod +x ShackCore_Headless_1.0.43.AppImage
./ShackCore_Headless_1.0.43.AppImage
```

The AppImage can also be launched from the graphical desktop. Double-clicking it automatically opens a terminal window.

The package also includes the portable launcher `ShackCore_Headless_1.0.43`, useful when FUSE is unavailable.

### 3. Follow the interactive setup

The first-launch assistant appears in the terminal. It is in English; the web interface will then use the selected language.

The assistant asks for:

1. interface language;
2. compatible transceiver model;
3. callsign;
4. first name or surname;
5. country;
6. time-zone confirmation;
7. QRA (Maidenhead) locator;
8. USB serial-port confirmation;
9. an optional remote-access password.

![First-launch assistant: language, model, station, QRA and USB port](docs/manual/img/setup-1.png)

> **Optional password.** Leave the field empty and press Enter to restrict remote access to the SWL profile. The password can be set or changed later in **MENU → SECURITY**, from the local network only. If provided, it must contain at least 8 characters, including uppercase, lowercase, digit and special character.

The configuration is saved in:

```text
~/.config/shackcore-headless/config.json
```

To reset the installation completely, delete the `~/.config/shackcore-headless` folder and run the assistant again.

### 4. Confirm and validate

Confirm with **Yes, continue**, or start over with **No, start over**.

![Remote password, summary, USB/CAT validation and background startup](docs/manual/img/setup-2.png)

ShackCore then validates the USB/CAT link. If it fails, the assistant offers to retry, change the USB port, restart the whole setup or quit.

After successful validation, the server starts in the background and displays the connection URL, for example:

```text
https://192.168.xxx.xxx:7388
```

The server also listens on `http://<IP>:7300/`, which redirects to HTTPS.

### 5. Open the browser

Open a recent web browser and enter the displayed HTTPS address.

A security warning is normal: the TLS certificate is self-signed. Accept the exception to continue.

Allow audio and microphone access if the browser requests it, then open the **AUDIO** menu to select your devices. A headset is recommended.

The connection also works over Wi-Fi from a smartphone or tablet using the same address.

## Getting started

- open **MENU** to browse available settings, adjust parameters and manage memories;
- use the interface controls for VFO A/B, frequency, mode, filter, PTT and audio;
- modes and their presets are available from the main interface.

## Operation

Operation is designed to remain simple and direct, with automation that reduces repetitive actions.

- automatic per-mode profiles adjust AGC, compressor, bandwidth, power and SSTV watch;
- the **MENU** groups station, audio, memory and security settings;
- decoded modes have their own panels and settings;
- transmission can be controlled by PTT, voice or WAV/MP3 audio messages.

## Local, remote and SWL access

| Access | Authentication | Profile |
|---|---|---|
| Local network | automatic for a browser on the trusted LAN | operator |
| Internet | remote password, HTTPS only | operator |
| Internet, when enabled | anonymous, reception only | SWL |

The password defined during setup, or later, controls remote access.

- **Local network:** no password is requested for a browser on the trusted LAN.
- **Internet:** the password is required for access to all functions.
- **No password configured:** remote access is limited to the SWL profile when enabled. If the SWL profile is disabled, no remote access is possible.
- **SWL mode:** anonymous reception-only access, transmission and transmit commands disabled, filters and receive settings allowed, limited to 15 minutes; the session can be shared between tabs of the same browser, followed by a 5-minute lockout.
- **Operator priority:** if you take control again, locally or remotely, the SWL session is informed by a friendly message with a 10-second countdown, then disconnected. Locally, takeover is immediate. While your browser remains connected as the owner, no anonymous connection is accepted.
- **Sessions:** one owner session and one SWL session can be active at a time; the owner session is bound to a single tab, while the SWL session can be shared between tabs of the same browser. The local owner and the remote owner cannot be connected simultaneously.
- **Password management:** initialization, change and reset only in **MENU → SECURITY**, from the local network.
- **Disabling SWL:** the SWL mode can be disabled at any time in **MENU → SECURITY**; remote access then remains reserved to the owner with the password.

## Updates and privacy

- **Version check**: at startup, ShackCore compares its version with the one published at https://shackcore.eu. If a newer version exists, a localized window offers to open the download page; no download starts automatically. The setting is in **MENU → SECURITY**.
- **Consent**: sharing version statistics and station information is disabled by default. The first launch asks for an explicit choice, which can be changed at any time. Disabling sharing deletes the relevant data; the **Delete my data** button erases station information.
- **Presence**: sent only when the server, CAT link, audio and HTTPS access are operational.
- **Encryption**: station information (callsign, first name, QRA, rig model) is encrypted before sending with the administration public key. The server stores only ciphertext and never holds the private key.
- **Privacy policy**: https://shackcore.eu/en/privacy

## Downloads, documentation, support and contact

| Resource | Link |
|---|---|
| **WEB** | [https://shackcore.eu](https://shackcore.eu) |
| Remote station | [https://shackcore.eu/en/remote-station](https://shackcore.eu/en/remote-station) |
| Remote IC-7300 | [https://shackcore.eu/en/remote-ic-7300](https://shackcore.eu/en/remote-ic-7300) |
| Telegram group | [https://t.me/shackcore](https://t.me/shackcore) |
| **GITHUB** | [https://github.com/F1FQN/shackcore-headless](https://github.com/F1FQN/shackcore-headless) |
| Contact | [radio.f1fqn@gmail.com](mailto:radio.f1fqn@gmail.com) |

The complete documentation is supplied with every release in French, English, Spanish, Italian and Portuguese.

## License and credits

- **Design:** Patrick (F1FQN);
- **AI assistance:** DeepSeek Flash;
- **License:** AGPL-3.0-only;
- **Independent project:** ShackCore is not affiliated with, endorsed by or sponsored by any manufacturer. Model names and trademarks mentioned belong to their respective owners and are used only to describe compatibility;
- third-party components and their licenses are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
