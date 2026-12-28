# Corezzle CAN

**English** | [Türkçe](README.tr.md)

<p align="center">
  <img src="docs/vehicle-tab.jpg" alt="Corezzle CAN's Vehicle tab reading live data in a car" width="720">
</p>

> 📖 A desktop application (macOS, Windows, Linux) that **listens live to a vehicle's CAN bus, records it, sends frames
> and runs OBD-II queries** through a NAR board. The board side is the open-source
> [NarRTOS Wear](https://github.com/corezzle/NarRTOS-Wear) firmware (`nar_esp32s3` build).

Corezzle CAN is a desktop tool (Electron) that turns a NAR board with a CAN transceiver into a live CAN bus
monitor: per-ID live table, raw stream, CSV recording, automatic bitrate detection, raw frame transmit and OBD-II
queries with decoded values. The board stays in listen-only mode until you explicitly enable transmission.

## Where to buy

Boards and kits are available at the **[Corezzle Shop](https://shop.corezzle.com)**.

## Safety and responsibility

When connected to a vehicle, the board is designed to run in listen-only mode by default; in this mode it is
intended not to send any signal onto the bus. Even so, any device attached to a vehicle's electronics carries a risk.
Only experiment in a vehicle that is **parked with the handbrake on**; never connect the board, change the wiring or
handle the computer while the vehicle is moving. The app and the board are used at the user's own responsibility;
Corezzle Electronics cannot be held liable for any fault, damage, data loss or loss of warranty on the vehicle.
If you are unsure about a vehicle, work with the Demo first. The app shows this text on first launch and always
keeps it in the Settings tab.

## What it does

| Tab | Function |
|---|---|
| **Live** | Last frame per ID; changed bytes highlighted; count, frames per second, last seen; ID filter |
| **Stream** | Raw line stream (last 2000 lines), pause, filter |
| **Send** | Enable/disable transmission (safety lock), ready-made OBD-II queries (rpm, speed, temperature, fuel…) with decoded answers, raw frame transmit, repeated transmit |
| **Record** | Keep the session in memory, save as CSV (`zaman_ms,kimlik,ext,dlc,b0..b7`) |
| **Settings** | Find the bus speed automatically (500/250/125/1000, without appearing on the bus), manual speed, board status and error counters |
| **Console** | Free commands to the board (`help`, `can dump 20` …) |

## Safety model

- The board always starts in **listen-only** mode: it does not ACK and does not produce error frames; the vehicle bus does not notice the board. Listening and speed detection happen in this mode.
- Transmission is enabled only from the app, for that session, and is accepted only if the bus speed has been verified (frames were seen while listening passively).
- If a transmitted frame is not acknowledged (TEC 128), the board turns transmission off by itself and returns to listen-only.
- Transmitting at the wrong speed or with CANH/CANL swapped can disrupt the vehicle bus (gauges may go dark). In a vehicle, only transmit at a verified speed and with standard OBD-II queries.

## Hardware

- NAR board (ESP32-S3) + 3.3 V CAN transceiver (SN65HVD230, TJA1051T/3, etc.). 5 V chips (TJA1050, MCP2551) are not suitable.
- Board ↔ transceiver: 3.3 V, GND, **TXD → GPIO4**, and RXD depending on the board firmware. If the transceiver has an RS/STBY pin, tie it to GND.

  | Board firmware | TXD | RXD |
  |---|---|---|
  | NarRTOS Wear, `nar_esp32s3` build | GPIO4 | **GPIO6** |
  | NarRTOS Drive, `esp32s3_drive_nar` build | GPIO4 | **GPIO5** |

- Transceiver ↔ vehicle (OBD-II socket): **CANH → pin 6**, **CANL → pin 14**, **GND → pin 4/5**. The 120 Ω termination on the transceiver module must be disabled.
- If no frames arrive, the most common causes are CANH/CANL swapped or GND not connected. Passenger cars mostly use 500 kbit/s, trucks/J1939 use 250.

## Installation and running

**Ready-made package:** download from the [Releases](https://github.com/corezzle/corezzle-can/releases/latest) page. Windows `Corezzle-CAN-Setup.exe`
(at the SmartScreen warning: *More info → Run anyway*), macOS `Corezzle-CAN-AppleSilicon.dmg` or `Corezzle-CAN-Intel.dmg` (drag to Applications; on first launch right-click → *Open*),
Linux zip (extract and run the `corezzle-can` file; your user must be in the `dialout` group). Step-by-step guide: `docs/panel-icerik/en/04-quick-start.md`.

**From source:** Node.js 18+ and Git are required. Board side: a board with the NarRTOS `nar_esp32s3` build (a version that knows the `can stream` command).

```bash
git clone https://github.com/corezzle/corezzle-can.git
cd corezzle-can
npm install
npm start
```

To try it without hardware, use the **Demo (fake board)** button at the top: a simulated bus that imitates the board opens inside the app
(it broadcasts 208-like IDs at 500 kbit/s and answers OBD queries; it is not real vehicle data). The whole flow, including speed detection,
the transmit lock, OBD decoding and recording, works the same in the demo.

For a real board, click **Connect to board** → select the ESP32-S3 port from the list. The board can take 30 seconds to boot; when it is ready
the speed and mode appear at the top and frames flow in the Live tab. If there are no frames: **Settings → Find speed**.

To build installers: `npm run make` (macOS dmg/zip, Windows Setup.exe, Linux zip; written under `out/`; a package is built for the
operating system it is built on). To publish a release, increase `version` in `package.json`, commit, and push a tag with the same
number (`git tag v0.1.0 && git push github v0.1.0`); `.github/workflows/release.yml` builds the packages for the three platforms on
GitHub and attaches them to that tag's Release.

Tests (no hardware, protocol decoding): `npm test`.

## Board commands (used by the app)

```
get can                      status, speed, mode, counters
can stream on|off            stream every frame as a line: CAN,<ms>,<0xID>,<ext>,<dlc>,<B0 B1 …>
can scan [s]                 speed scan (listen-only); the speed found is stored permanently
set can bitrate <kbps>       125|250|500|1000 (permanent, reboot)
set can bitrate auto         the board finds the speed by itself (NarRTOS Drive)
get phone                    name, password and address of the phone Wi-Fi (NarRTOS Drive)
can dtc                      read stored fault codes: sends a single question, returns to listening (NarRTOS Drive)
set can tx on|off|force      enable transmission (NORMAL) / disable it (LISTEN-ONLY)
can send 0xID,b0,..,b7       single frame
can obd <pid> [mode]         OBD-II request 0x7DF → answers 0x7E8-0x7EF
can dump | can stats | can clear
```

## Directory layout

```
src/main.js       Electron main process: window, Web Serial permission, file saving
src/preload.js    bridge between the page and the main process
src/board.js      talking to the board: line parsing, commands, stream
src/fake-board.js demo mode: a fake port that imitates the board
src/obd.js        OBD-II PID table and answer decoding
src/arac.js       Vehicle tab: signal definitions of known vehicles
src/ariza.js      fault code descriptions
src/kalkis.js     hill-start helper: clutch engagement, slope and roll-back rules
src/app.js        UI logic
src/index.html    UI
src/style.css     styling
test/test.js      protocol tests (node)
```

## Documentation

There are two documents, both in TR and EN, entered section by section into the corezzle.com Wiki:
- **User guide** (`docs/panel-kilavuz/`, 9 sections): for someone who has never seen it: download, installation, Demo, connecting the board, speed detection, OBD-II, recording, troubleshooting. "Corezzle CAN" in the Wiki.
- **Technical document** (`docs/panel-icerik/`, 14 sections): concepts, wiring diagram, safety model, board commands, source code. "NarRTOS - CAN" in the Wiki.

Images of the technical document are in `docs/panel-icerik/gorseller/`,
generator scripts in `docs/wiki-html/` (screenshots: `ekran_al.mjs`, wiring diagram: `sema_uret.py`, section texts: `bolumler_tr.py` / `bolumler_en.py`, single-file merge: `birlestir.mjs`).
To read it all in one file: [`docs/panel-icerik/Corezzle-CAN-Wiki.md`](docs/panel-icerik/Corezzle-CAN-Wiki.md) (also `.html` and `.pdf` with the same name).

## Third-party components

- [PSA-RE](https://github.com/prototux/PSA-RE) (Apache-2.0): used to cross-check the Peugeot signal definitions
- [Electron](https://www.electronjs.org/) (MIT), Electron Forge (MIT)

## License

Apache License 2.0. See the `LICENSE` and `NOTICE` files for details.

---

Corezzle Electronics
