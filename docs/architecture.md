# Domi — LED hair-clip display (LilyGO T-Display ESP32)

## Overview

Gift for the user's friend **Domi** (hence the project name). The Tamagotchi-style pet is **Rocco**, the black curly poodle the two of them share.

The classic LilyGO T-Display always boots into Rocco, a local virtual pet. The alternate mode plays a local message playlist. The browser processes photos, drawings, text and settings. The clip stores game progress separately from selected backgrounds and the playlist.

```mermaid
flowchart LR
  Host[HTTPS static host] --> Browser[web editor + canvas]
  Browser <-->|Web Bluetooth| BLE[NimBLE GATT]
  BLE --> Queue[bounded packet queue]
  Queue --> Loop[main loop commands]
  Loop --> Mode{Display mode}
  Mode -->|Rocco| Game[Pet needs and actions]
  Game <--> NVS[(NVS rocco/state)]
  Game --> PetDraw[Pet renderer]
  Tiles[Flash animation tiles] --> PetDraw
  PetDraw --> Sprite
  Mode -->|Messages| Config[playlist]
  Config <--> FS[(LittleFS config.json)]
  Loop --> Slots[(RGB565 slots)]
  Slots -->|mmap| Renderer
  Config --> Renderer[renderer + effects]
  Renderer --> Sprite[LGFX sprite] --> LCD[ST7789]
  Buttons[GPIO0 / GPIO35] --> Power[power + sleep]
  Power --> BLE
  Power -->|Short presses| Mode
```

## Deployment

- Publish the contents of `web/` directly on HTTPS, with index.html and all siblings together. No build, backend, account or media upload to the host. Web Bluetooth requires a compatible browser such as Chrome on Android. Safari on iOS lacks this API. Local development can use localhost.
- Build with `pio run` and flash the classic T-Display with `pio run -t upload`. Preserve existing partitions. No filesystem upload. The old Wi-Fi fields are ignored and disappear on the next config save.
- Hold left for one second after boot, click “Conectar por Bluetooth” and select Domi-Clip within 60 seconds. One central at a time. The window limits discovery but there is no pairing PIN or authenticated client identity. Use in a trusted location. Disconnect and hold again to reopen.
- Run `pnpm test` for protocol, sprite and game tests. The game tests use a host C++17 compiler (`CXX` or `c++`). On hardware verify a full photo, interrupted transfer, restart, cleanup, rotation and deep sleep. Keep originals separately. Browser drafts only last for the tab and JSON backups omit pixels.

## Hardware (classic T-Display, ESP32-D0WDQ6, 4 MB flash)

| Function | GPIO |
|---|---|
| TFT MOSI / SCLK / CS / DC / RST | 19 / 18 / 5 / 16 / 23 |
| Backlight (PWM) | 4 |
| Button left / right | 0 / 35 (active low; 35 has no pull-up internally but board has one) |
| Battery ADC (divider x2) | 34 (ADC enable on GPIO14 = HIGH) |

Panel: ST7789, 135x240, offset_x 52, offset_y 40, invert = true, SPI3_HOST, 40 MHz.

## Firmware layout

| File | Responsibility |
|---|---|
| `src/main.cpp` | setup/loop wiring only (~35 fps frame tick) |
| `src/display.*` | LovyanGFX panel config, sprite, backlight |
| `src/config.h`, `config_json.cpp`, `config_store.cpp` | structs, JSON parse/normalize, LittleFS persistence, defaults |
| `src/fonts.*` | font table (id, label, latin1) |
| `src/pet.*` | local mode, care menu, clock and NVS checkpoints |
| `src/pet_model.*` | portable game rules and versioned save codec |
| `src/pet_render.cpp`, `src/rocco_sprites.h` | meadow, status display and 4x animation playback |
| `src/player.*` | current message, cycling, preview override, goto/next/prev |
| `src/renderer.*`, `text_render.*`, `tokens.*` | frame composition, text + text animations, {hora}/{fecha}/{bat}/{dia} |
| `src/effects.*` | animated backgrounds |
| `src/xmas*.cpp`, `xmas.h`, `xmas_internal.h`, `xmas_points.h` | `bg: "xmas"` 3D Christmas tree (1 px point cloud) |
| `src/images.*` | slot validation, flash mapping and streamed writes |
| `src/ble.*`, `ble_commands.*` | GATT framing, queue, JSON commands and streamed uploads |
| `src/power.*` | battery ADC, buttons, deep sleep |
| `fix_c_std.py` | PIO pre-script: compiles LovyanGFX `lgfx_qrcode.c` as gnu17 (toolchain defaults to gnu23) |
| `web/*` | phone UI (static vanilla JS, Web Bluetooth) |

Libraries: LovyanGFX 1.3.1 (1.2.7 fails on core 3.x), ArduinoJson 7.2.0. NimBLE-Arduino 2.6.0. Firmware 2.1.0 uses 15.4 % static RAM and 79.8 % of the 2.75 MB app partition (IPA fonts ~800 KB, xmas points ~46 KB).

Fonts with real Spanish accents: `ipa_sans`, `ipa_serif`, `efont`. Others are ASCII-only (transliterated).

Images: stored in the `images` flash partition, one 64 KB slot each (32-byte header {magic 'DOMI', w, h, name[24]} + RGB565 BE pixels). Drawn straight from `esp_partition_mmap` of the active slot: zero RAM. Upload streams into the slot; header written last so a partial upload stays free.

Empty text is valid. Status polling does not reset the sleep timer. Saves write a temporary JSON file and rename it before replacing the live playlist and deleting unreferenced images. Staged photos use free slots with new names. Disconnect discards unsaved staged images. Power loss after an image header was committed can leave an orphan until the next save. With 15 slots occupied, save a shorter list before adding another photo.

Partitions (`partitions.csv`): nvs (includes pet progress), otadata, app0 0x2B0000 (2.75 MB, app at ~80 %), `images` raw data subtype 0x40 at 0x2C0000 size 0xF0000 (15 slots x 64 KB), `spiffs` (LittleFS, config only) 0x40000, coredump.

## Data model (`/config.json`)

```jsonc
{
  "v": 1,
  "brightness": 255,          // fixed
  "rotation": 1,              // 0-3 (1,3 landscape 240x135; 0,2 portrait 135x240)
  "cycle": true,              // auto-advance messages
  "order": "seq",             // "seq" | "random"
  "sleepMin": 0,              // deep sleep after N min, 0 = never
  "tz": -180,                 // minutes offset from UTC (set by phone)
  "current": 0,
  "messages": [ /* 1..20 Message */ ]
}
```

Message:

```jsonc
{
  "name": "Hola",             // label in the UI, <= 24 chars
  "text": "Hola {hora}",      // <= 200 bytes UTF-8, "\n" = new line
                              // tokens: {hora} HH:MM, {fecha} DD/MM, {bat} battery %, {dia} weekday (es)
  "font": "sans_b",           // id from state fonts[]
  "size": 2,                  // 1-8 scale multiplier; ignored if autoSize
  "autoSize": true,           // largest size that fits (non-scrolling anims)
  "textMode": "solid",        // "solid" | "gradient" | "rainbow"
  "color": "#FFFFFF", "color2": "#FF00AA",
  "outline": 0,               // 0-3 px
  "outlineColor": "#000000",
  "shadow": false,
  "align": "center",          // left | center | right
  "valign": "middle",         // top | middle | bottom
  "anim": "none",             // none | scroll_left | scroll_right | scroll_up | scroll_down |
                              // blink | pulse | typewriter | bounce | shake | wave | zoom | slide_in
  "speed": 5,                 // 1-10
  "bg": "solid",              // solid | gradient_h | gradient_v | image | stars | hearts |
                              // confetti | matrix | plasma | rainbow | fire | snow | bubbles | xmas
  "bgColor": "#000000", "bgColor2": "#3300FF",
  "image": "",                // image name when bg == "image"
  "duration": 10              // seconds shown when cycling, 1-3600
}
```

Unknown/invalid values are clamped or replaced by defaults (never rejected silently: the
response of `config` returns the normalized config).

## BLE API

UUIDs use `fc6d000N-1480-47bc-a9ad-be69c301bc62` with N=1 service, 2 acknowledged write, 3 read. Serialize transactions. All 16-bit lengths and offsets are little-endian.

- Write byte 0 then read the packet budget (ATT MTU minus 3, capped at 180). A single byte 2 means busy, retry the read.
- Write 1 + uint16 byte length for UTF-8 JSON (max 20 KiB), or 4 for binary pixels after a successful image command. Write one or more packets prefixed by 2, then write 3 to finish.
- Read response pages. Byte 0 is a flag (0 final, 1 more, 2 busy), remaining bytes are JSON. Write 5 + uint16 cumulative payload offset for each next page. Decode when complete. Errors carry `{ok:false,error}`. An idle transfer expires after 30 seconds.
- JSON envelope is `{op,body}`. State and status need no body.

| op | body | response |
|---|---|---|
| state | — | config, status, fonts |
| status | — | status |
| config | full playlist and settings | normalized config, images, w, h, optional warning |
| preview | one message | ok, enter Messages for a 60 s preview, then resume playlist |
| time | epoch seconds and tz offset minutes | ok |
| action | cmd = next, prev, goto (with i), sleep or reboot | ok, navigation enters Messages |
| image | name, w, h | ok, then stream exactly 2 × w × h bytes of big-endian RGB565 |

Images use names matching `[a-z0-9_-]{1,24}`, dimensions 1–240 and at most 32,400 pixels. The four-byte canvas dimension header stays in the browser.

`status`: `{"version","batV","batPct","usb","fsFree","fsTotal","images":[names],"w","h","uptime","clients"}`.
`fonts`: `[{"id","label","latin1"}]` — `latin1:false` fonts are ASCII only; firmware
transliterates accents (á→a, ñ→n, ¿¡ dropped) for those.

## Buttons

| Button | Action |
|---|---|
| GPIO0 (left) | tap to select the next pet action or advance the current message. Hold 1 s for BLE discovery |
| GPIO35 (right) | tap under 0.5 s to confirm or return from Messages to Rocco. Hold 2 s to power off. Releasing after the 0.5 s hint cancels shutdown without activating a care action |

Power off (`src/sleep.cpp`): NimBLE shutdown, ST7789 sleep-in, GPIO4 (backlight) and GPIO14 (battery divider) driven low and latched with `rtc_gpio_hold_en`, GPIO12/15 isolated, wait for button release, ext1 wake on GPIO35 ALL_LOW, RTC_PERIPH/SLOW/FAST/XTAL powered down. Wake (ext1) requires GPIO35 held ~1 s ("Encendiendo..." after 0.4 s) else back to sleep; every wake is a full boot (BLE stays idle). Brightness is always 255 (`brightness` JSON field kept, normalized to 255).

## Rocco game

- Boot and wake always show Rocco. A held wake button must be released before input is accepted. Choose “Mensajes” to resume the current playlist entry from its beginning. Explicit BLE navigation or preview also opens Messages. Saving a playlist alone preserves the active mode.
- The main loop advances the game only in Rocco mode, using unsigned elapsed milliseconds. The game and playlist share one RGB565 canvas. The 128x128 puppy fits both orientations with the status panel to the right or below. Walking reverses every two seconds. Healthy idle puppies trot for four seconds every fourteen seconds.
- Food, joy, energy and health start at 80, 70, 85 and 100 and stay within 0–100. Each active minute costs 2 food, 1 joy and 1 energy (unless napping). Empty food or joy costs 3 health per minute. Food and joy above 25 restore 1 health per minute. There is no permanent loss.
- “Comer” adds 35 food. “Jugar” adds 35 joy for 8 energy and 4 food. “Pasear” adds 25 joy for 12 energy and 6 food. Both exercise actions require health and food above 25 and at least 12 energy. “Dormir” restores 5 energy every 3 seconds until full. “Despertar” or another care action ends the nap. “Curar” adds 55 health.
- Short reactions take priority over illness, hunger, sadness and idle movement. A nap displays the night scene. The device sleep timer still applies during play.

### Local save schema

Arduino Preferences stores one unsigned 64-bit value in NVS namespace `rocco`, key `state`. Bits 0–27 hold four 7-bit levels (food, joy, energy, health). Bit 28 is reserved, bit 29 marks a nap, bits 30–45 and 46–57 preserve elapsed minute and nap-step milliseconds, and bits 58–63 hold version 1. Invalid data falls back to defaults. The mode is never persisted.

Write after 1.5 s without another care action, every five minutes during play, when leaving Rocco and before shutdown or remote reboot. Unchanged records skip the write. A sudden power loss can discard progress since the last save. A storage failure displays “Sin grabar” and permits play in RAM.

### Pet sprites
- Edit the pixel grids and layer offsets in `tools/pixelart/rocco_art.py`. Each character sets one pixel, dots preserve the layer below, and index 0 is transparent. No photo files or image generation service are needed.
- Run `pnpm exec python3 -B tools/pixelart/rocco_sprites.py` with Pillow installed (tested with 12.2.0). The exporter writes all eight animations from the same 32x32 tiles.
- Outputs: `assets/rocco/` (`rocco.png` for the first idle frame, `rocco_sheet.png`, `rocco_sheet_x8.png`, `gif/<state>.gif`, `preview.html`) and `src/rocco_sprites.h`.
- Header: `ROCCO_PALETTE[16]` RGB565, frames 4bpp packed (high nibble first, 512 B each), `enum RoccoState`, `ROCCO_ANIMS[]` {frames, count, fps}. 26 frames ≈ 13.3 KB flash. Walk faces right; mirror for left.

## Christmas tree background (`bg: "xmas"`)
- Source of truth: `tools/xmas/gen_xmas.py` (seed 42, deterministic). Run `python3 tools/xmas/gen_xmas.py` to regenerate `src/xmas_points.h` (5,044 points x 8 B `{int16 x,y,z; uint8 mat; uint8 t0}`, world units x 256, t0 in 50 ms ticks, sorted by t0; plus 30 ornaments, 6 presents, palette) and `christmas_tree/xmas_points.js`.
- Points are const flash data: zero RAM except a 1 KB shade LUT + 256 B sine table. No z-buffer: 3 depth-bucket passes (back/mid/front) with depth shading.
- Timeline plays once per message start (0-2 snow, 2-6 tree grows top-down, 6-7 trunk, 7-9 ornaments + garland, 9-11 lights + star, 11-12 presents); after 12 s the finished tree stays forever (build time clamped to BUILD_MS). Rotation 1 rev / 20 s, twinkle and light snow use total message time. Re-showing the message (playlist cycling) replays the build.
- Designed for portrait 135x240 (rotation 0/2); scale is width-limited (~10.3 px/unit).
- Browser preview: `christmas_tree/index.html` (port of the same algorithm) — needs http (`python3 -m http.server` in `christmas_tree/`), `?t=9.5` start second, Space pause, R restart.
