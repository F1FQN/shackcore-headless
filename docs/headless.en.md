# ShackCore

CAT control, USB audio and digital modes for Hamlib-compatible transceivers, without a desktop application.

- **Design**: Patrick F1FQN
- **Contact**: radio.f1fqn@gmail.com
- **Version**: 1.0.48
- **License**: AGPL-3.0-only


**Version LINUX** — application for Linux x86_64.

## Install

```bash
unzip ShackCore_Headless_1.0.48.zip
cd ShackCore_Headless_1.0.48
chmod +x ShackCore_Headless_1.0.48 ShackCore_Headless_1.0.48.AppImage
./ShackCore_Headless_1.0.48
```

A double-click on the AppImage opens a terminal automatically. On first launch, choose **French** or **English** and enter the station profile. The USB/CAT link is validated before the server starts.

The portable launcher forces the no-FUSE mode. The AppImage can also be started directly on systems with FUSE.

## Features

- Hamlib / `rigctld` CAT and CI-V USB;
- browser interface: VFO, filters, memories, PTT, RF scope;
- CW, RTTY, SSTV, JS8, Mercury 1.9.28, FreeDV RADE V1/V2, FreeDV Reporter;
- all modes integrated into the main screen with the original RF scope, compact layout, 100 Hz VFO grid (10 Hz with RIT/XIT), AGC F/M/S LEDs and complete HELP in five languages;
- MP3 audio recorder, WAV/MP3 broadcast, automatic SSTV image saving;
- interface in five languages (FR, EN, ES, IT, PT), selected at first installation or in Settings;
- self-signed HTTPS audio for LAN use;
- terminal setup and terminal diagnostics.
- startup version check, revocable consent and encrypted station information;

## Documentation

```text
ShackCore_Headless_Manuel_1.0.48_FR.pdf
ShackCore_Headless_Manual_1.0.48_EN.pdf
```

## Updates and privacy

- version check at startup, opening the download page if a newer version exists;
- sharing of version statistics and station information disabled by default, revocable in **MENU → SECURITY**; station information is encrypted before sending;
- presence reported only when the server, CAT, audio and HTTPS are operational.

Privacy policy: https://shackcore.eu/en/privacy

## Stop

```bash
./ShackCore_Headless_1.0.48.AppImage --stop
```

## Warranty and support / Garantía y soporte / Garanzia e supporto

> **Warranty and support.** This software is provided without any warranty. Support is available only through the Telegram group: [https://t.me/shackcore](https://t.me/shackcore)

## Independência / Indépendance / Independence / Independenza / Marcas

> **Independence and trademarks.** ShackCore is an independent project, not affiliated with, endorsed by, or sponsored by any manufacturer. Model names and trademarks mentioned belong to their respective owners and are used only to describe compatibility.
