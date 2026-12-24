# Domi — LED hair-clip display (LilyGO T-Display ESP32)

## Overview

Gift for the user's friend **Domi** (hence the project name). The Tamagotchi-style pet is **Rocco**, the black curly poodle the two of them share.

The classic LilyGO T-Display always boots into Rocco, a local virtual pet. The alternate mode plays a local message playlist. The browser processes photos, drawings, text and settings. The clip stores game progress separately from selected backgrounds and the playlist.

```mermaid
flowchart LR
  Owner[pnpm release on owner Mac] -->|Signed metadata and application| Git[GitHub push]
  Git -->|Automatic deployment| Host
  Host[HTTPS site] -->|Standalone editor| Welcome[Gift scene and letter]
  Host -->|Configured Node service| Decision[Support session setup]
  Decision --> Welcome
  Welcome -->|First visit or help| Guide[Six clip tutorials]
  Model[Offline 3D studio] -->|MP4 and JPEG| Host
  Model -->|Illustrations| CardsPDF[A4 gift cards and QR]
  CardsPDF -->|Scan| Host
  Guide -->|Dismiss| Seen[(Browser storage)]
  Guide -->|Connect and choose Domi-Clip| Browser
  Guide -->|No Web Bluetooth| Link[Copy link to connection step]
  Link -->|Open in another browser| Guide
  Browser -->|Guided or first connection| Tips[Walkthrough on live tabs]
  Tips -->|Finish| Browser
  Tips -->|Dismiss or finish| Seen
  Welcome -->|Gallery and examples| Playground[Editor with tab-only example messages]
  Playground <-->|Add and reuse backgrounds| Gallery[(IndexedDB on this browser)]
  Gallery <-->|Add and reuse backgrounds| Browser
  Welcome -->|Connect and choose Domi-Clip| Browser[Connected editor + canvas]
  Cards[Local postcard collection] -->|Editable draft| Playground
  Cards -->|Editable draft| Browser
  Cards -->|Generate battery and reading scenes| Factory[Compressed RGB565 runs in firmware]
  Factory -->|Initialize missing factory backgrounds| Slots
  Browser -->|Save connected playlist| Used[Missing referenced RGB565 or DGA1 images only]
  Used -->|Upload once before committing the playlist| BLE
  Browser <-->|Web Bluetooth| BLE[NimBLE GATT]
  BLE --> Queue[bounded packet queue]
  Queue --> Loop[main loop commands]
  Loop -->|Authorized update| Block[4 KiB staging buffer]
  Block -->|Burst offset or CRC mismatch| Browser
  Block -->|Complete block| Inactive[(Inactive OTA slot)]
  Inactive -->|Image and digest valid| Trial[Trial boot]
  Trial -->|Startup passes| Accept[Confirm new version]
  Trial -->|Failure| Fallback[Roll back]
  Loop --> Mode{Display mode}
  Mode -->|Rocco| Game[Pet needs and actions]
  Mode -->|Messages| Rest[Slower hunger and energy recovery]
  Rest --> Game
  Library[LovyanGFX 1.3.1] -->|Build time| Latin[Compact Latin-1 fonts]
  Latin --> PetDraw
  Latin --> Renderer
  Game <--> NVS[(NVS rocco/state)]
  Power -->|Before deep sleep| Snapshot[(RTC slow memory)]
  Game -->|State and partial rest interval| Snapshot
  Snapshot -->|Accepted wake and valid checksum| Rest
  Game --> PetDraw[Christmas renderer]
  Source[Read-only Rocco grids] -->|Development machine| Bake[Christmas sprite generator]
  Bake --> Tiles[Christmas tiles only]
  Tiles --> PetDraw
  PetDraw --> Sprite
  Mode -->|Messages| Config[playlist]
  Config <--> FS[(LittleFS config.json)]
  Loop --> Slots[(Image slots with RGB565 or DGA1)]
  Slots -->|Mapped pixels or timed JPEG frame| Renderer
  Config --> Renderer[renderer + effects]
  Renderer --> Sprite[240×135 LGFX sprite] --> LCD[ST7789]
  Buttons[GPIO0 / GPIO35] --> Power[power + sleep]
  Power --> BLE
  Power -->|Short presses| Mode
```

### Web editor

- `web/meadow.js` draws the landscape at viewport size. `web/gift.js` draws the title and opens the letter and Bluetooth instructions. CSS animates two rows of `web/rocco-sheet.png`, a byte-for-byte copy of the original atlas. The web animation is independent of the installed edition and the pet save. The reduced-motion preference disables motion.
- `web/main.js`, `editor.js`, `draw.js` and `settings.js` share the active workspace managed by `api.js`. `preview.js` approximates text and motion locally. Only the connected editor requests the real display preview. The canvas is a draft. Adding a background writes to this browser. Saving a connected playlist uploads only missing referenced assets, once per ID.
- `web/gif.js` reads [GIF89a](https://giflib.sourceforge.net/gifstandard/GIF89a.html) frame rectangles and timing, decodes each patch locally and composites transparency and disposal. `web/animation.js` fits the adjusted frames to one slot. The gallery, editor and playlist loop the fitted frames, including those decoded from saved DGA1 or DGA2 bytes after reload. The guided editor highlights the upload in its second step. Previously flattened images require the original GIF again.
- `web/postcards.js` supplies 16 editable Ideas. `postcard-art.js` and `postcard-scenes.js` draw 15 backgrounds and a thumbnail for the native rotating tree. Captions use the clip's text renderer, including live tokens. The editor checks fixed pixel text against the 240 × 135 display with the longest Spanish day name.
- Built-in image names use `domi-p1-<scene>`. The gallery can reconstruct thumbnails from these identifiers after a reconnect. A connected save encodes each missing drawing once with the same RGB565 encoder as photos. Each distinct saved drawing uses one of 15 shared slots. Browsing and canceling new drawings use none. The tree uses `bg: "xmas"` and requires no image slot.
- `web/trial.js` keeps example messages and settings in this page's memory. It opens on the drawing tab with the same saved backgrounds as the connected editor. Closing the workspace keeps saved examples until reload. Switching between trial and device clears the drawing surface. Trial mode has no Bluetooth operations, update polling, device status, power actions or backup import. A connection always reads the clip's configuration. The user can explicitly export a JSON backup, which excludes pixels.
- A new trial and a fresh clip use the battery and rainy afternoon postcards in that order, each for 12 seconds. The battery percentage is a live token. The trial shows an offline label when no device reading is available. The Ideas catalog remains independent.
- Serve `web/fonts/` with its licenses. The Latin variable WOFF2 files come from `@fontsource-variable/nunito` and `@fontsource-variable/pixelify-sans` 5.3.1 (SIL OFL 1.1). No external font requests or runtime packages are needed.

### Browser gallery schema and lifecycle

- `web/gallery.js` opens IndexedDB `domi-gallery` version 1. The `backgrounds` store uses `id` as its key and a unique index on `slug` for normalized names. Each record holds a label, creation time in milliseconds, a prepared binary buffer and an optional PNG data URL for static previews. The buffer is a 240 × 135 RGB565 upload with its four-byte header or a complete DGA1 or DGA2 sequence. The original file stays with its owner.
- An ID combines up to 12 permitted name characters with two hyphens and ten random hexadecimal digits. The clip stores that ID in the existing image field. The local display name is independent of the ID. Two phones can each name a different image the same way. The gallery works without an account. The optional support album holds separate copies of explicit shared saves.
- `web/backgrounds.js` merges local records with the connected slot list by ID. An unknown custom slot has an identifier and a placeholder because the protocol cannot retrieve pixels. Saving the last message change that drops a reference frees the clip slot after confirmation. Only explicit gallery deletion removes a local record.
- Add and delete operations wait for transaction completion. An unavailable store or failed insert leaves a visibly temporary item. Invalid records are skipped with a warning. The gallery belongs to this origin and browser profile. Clearing site data, private browsing and [browser storage limits](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) can remove local copies.

### Optional support API and PostgreSQL schema

The web directory is an independent Node package. `web/server/server.cjs` serves `web/index.html` and maps `/soporte` to `web/soporte.html`. `web/server/static.cjs` restricts HTTP access to browser assets, approved public folders and these page routes. The Node service adds `data-support="1"` to the root HTML only when initialized. `web/guide.js` launches the guide independently of `web/support.js`. Support has no local storage mode. The editor ignores legacy browser preferences. It requests diagnostics and gallery access and checks the HttpOnly cookie through `permission` before sending events or new saves. A 401 triggers one registration attempt. A 409 requires checking the existing cookie. A 401 or 403 invalidates pending work for that session, including on backup or deletion confirmation. The client never repeats a rejected completion automatically. After a 403 the next diagnostic event checks permission before sending. Failed permission checks and rejected retries defer further checks until an event arrives at least 30 seconds later. A diagnostics-only grant cannot authorize media. Only the rejected diagnostic event can be retried once. No saved content is replayed. There is no withdrawal or deletion route; delete rows directly in PostgreSQL. With support disabled the editor has no marker and makes no support calls.

```mermaid
flowchart LR
  First[Editor startup] --> Grant[Verify gallery permission]
  Grant --> Events[Allowlisted events]
  Grant --> Save[Labeled saves]
  Events -->|POST event| Service[Same-origin Node service]
  Save -->|POST send with named upload or screen| Service
  Confirmation[Deletion confirmation] -->|POST send with deletion metadata| Service
  Service -->|Committed backup ID| Remove[Local or device removal]
  Remove -->|POST deleted after success| Service
  Service --> DB[(Private PostgreSQL schema)]
  Panel[Authenticated owner at /soporte] -->|Read feed and individual sends| Service
  Service -->|401 on active session| Recover[Request library once]
  Recover -->|Verify cookie and scope| Grant
  Admin[Direct SQL delete] -.-> DB
```

`GET /soporte` serves a login shell. Each action uses same-origin `POST /ayuda/<action>` with JSON. Visitor and owner cookies are separate, SameSite=Strict, HttpOnly and Secure under HTTPS. Rate limits are per service. Responses are private and uncached. Body limits are 4096 bytes, except `send` at 1,900,000 bytes.

| Action | Scope | Request and effect |
| --- | --- | --- |
| `enable`, `permission` | Automatic on first visit, then visitor | Version 1, diagnostics true and a gallery boolean create a 180-day grant. Permission checks the chosen scope. |
| `event` | Either grant | Visits, editor sections, saves, background additions, local gallery deletions (`gif-deleted` or `background-deleted`), error categories, connections, battery, firmware and counts. A committed clip save can carry an allowlisted `action` for message creation, editing, deletion, duplication, movement, settings changes or backup import, plus `removed` (1–15) for unused backgrounds confirmed absent from the device response. Connection and save events also accept playback, sleep, rotation, power, free space and screen layout. No names, text, original URLs or image data. |
| `send` | Gallery grant | One to twenty approved items for saves or confirmed deletions. Optional `upload` links a single photo or GIF to its editable gallery name, ID and matching activity. The server writes both records in one transaction. Optional `deletion` contains validated activity, names and asset IDs in item order. Unavailable clip assets use a reference. The quota-checked transaction returns a backup ID only after commit. Browser gallery removal, device message deletion and pruning unused clip backgrounds require this receipt even when support is unavailable. Trial messages stay local. Only the authenticated feed shows upload and deletion labels and the linked share IDs. Full content requires owner `view`. Custom art available only on the device has no retrievable pixels. There is no `clear` or `stop` route; delete `domi_support.grants` rows directly in PostgreSQL to remove a grant and its cascaded events/shares. |
| `deleted` | Gallery grant | Confirm a backup by snapshot ID and actual removed background IDs after successful removal. Check browser ownership, mark the backup as a deletion and insert its linked event atomically. Duplicate receipts do not create duplicate events. |
| `login`, `logout` | Owner | Check the environment password, issue or expire an eight-hour in-memory session. |
| `feed`, `view` | Authenticated owner | Latest visit and pages of 100 events and 40 share summaries with optional `before` and `older` ID cursors. Fetch one unexpired shared payload by ID. |

The private `domi_support` schema uses integer identity keys and server timestamps in epoch milliseconds. Named gallery uploads use the existing share JSONB and record the share ID and name in the event JSON. Legacy shares remain readable without a name. Deletion copies reuse shares with kind backup until confirmed, then deletion. The associated event JSON stores names and a server-assigned snapshot ID, without embedding the media itself. `grants(id, digest, consented, version, library, expires)` stores a SHA-256 digest of a random token. `events(id, browser, at, metrics)` holds validated JSONB metrics. `shares(id, browser, at, count, kind, bytes, payload)` stores the item summary and JSONB payload with base64 media. Both browser keys reference grants with cascading deletes. Indexes cover timestamps and browser references. Transactional limits cap grants and serialized shares. PostgreSQL compares 64-bit sums against the remaining allowance under a table lock. Each browser and the entire gallery have the same 50 GB limit (50,000,000,000 bytes). History (events and shares) is kept indefinitely; only the 180-day browser grant itself expires. Startup and minute cleanup remove expired grants. No server copy syncs back into the editor or ESP32.

### First visit and printed cards

- `web/guide.js` opens the native guide on the first visit to [the gift](https://domi.aguasiquique.cl/) and from the question mark. Closing, skipping or finishing sets `domi.guide.seen` to `1` in local storage on that browser and origin. If storage is blocked or cleared, the next visit can show it again. No clip data or account is involved.
- Each chapter loads its own still and silent [inline video](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/video) on demand. Reduced motion starts paused. Text, chapter selection, playback, seeking and replay work independently of Bluetooth. The final click calls the same `D.connect` as ordinary pairing and immediately triggers [device selection](https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/requestDevice). Cancellation leaves the last step ready for another attempt. Without Web Bluetooth the user can copy a link ending in `#conectar` to open just that step on another device. The separate examples remain available on the home screen.
- After a valid state read and clock sync, `web/tour.js` walks through the four live tabs. It follows the tab event from `web/main.js` and can be skipped, replayed or completed back on Messages. The tour never sends edits. Completion or dismissal sets `domi.editor.seen` in local storage. The tour runs on guided connections and on ordinary connections until dismissed. It stays hidden when disconnected or browsing examples.
- Six scenes cover waking, care, Messages, switching sides, power off and USB-C, and Bluetooth discovery. A fingertip depresses the actual switch meshes. The caption tracks long presses. A profile on each side of the head and a magnified display illustrate the effect of rotating the clamp. The factory position has the buttons on the right. The board and battery stay together, even when the clamp turns. The screen scenes and level readings are illustrative.
- `tools/guide/` is an isolated authoring project. The hand-built Three.js model approximates the photographed assembly. The studio reads the existing Christmas artwork and postcard scenes. The example photos, authoring packages and print files stay outside the site.
- Install with `pnpm --dir tools/guide install --frozen-lockfile`. With Chrome, FFmpeg, Python 3 and Poppler installed, run `pnpm --dir tools/guide render` to rebuild all videos or append one chapter name such as `velcro`. Run `pnpm --dir tools/guide cards` to rebuild [the four A4 cutouts](../output/pdf/domi-christmas.pdf) and decode the printed QR from a PDF raster. Print single-sided at actual size. Each card measures 90 × 116 mm.

## Deployment

- The hosting service uses `web/` as its complete build context and discovers `web/Dockerfile` there. The image installs its own locked dependencies and serves the existing domain on internal port 8080. Provide `PUBLIC_ORIGIN`, `PANEL_PASSWORD` and `DATABASE_URL` at runtime. Both pnpm and Docker use the same entry point. HOST overrides the default binding of 0.0.0.0 in production or Docker (/.dockerenv) and 127.0.0.1 in local development. The startup log reports the bound address and port. Local .env defaults are optional and never override runtime values. The server strips one trailing slash from PUBLIC_ORIGIN before exact origin checks. See the [web deployment guide](../web/README.md). The optional `web/support.compose.yaml` uses the same build context.

- Bump `mediaVersion` in `web/guide.js` when replacing a film or poster. Run `pnpm exec node tools/web-assets.cjs` after changing scripts or stylesheets. It updates the `?v=` keys in `web/index.html` with the first 12 hex digits of the file hashes. `pnpm test` checks them. For a local preview run `pnpm --dir web install --frozen-lockfile` and `pnpm --dir web start` on loopback. Never expose the source directory with an unrestricted static server.
- Photo import in `web/draw.js` decodes local files with `createImageBitmap`. The image element fallback and gallery thumbnails use `data:` URLs, which the host allows in `img-src`. Opening or adjusting a photo stays local. Shared gallery saves use only the prepared representation.
- The existing production deployment tracks GitHub. A static host alone cannot run the support API. The Node service serves the editor with support disabled when credentials are absent. It serves MP4 as `video/mp4` with byte ranges for seeking. Web Bluetooth requires a compatible browser such as [Chrome on Android](https://developer.chrome.com/docs/capabilities/bluetooth). Safari on iOS lacks this API. Local development can use localhost.
- One-time USB migration for 2.1.0 and earlier: export settings first, retain original pictures and use `pnpm exec "$HOME/.platformio/penv/bin/pio" run -e lilygo-t-display -t upload` on the identified classic T-Display. This installs the bootloader, two-slot table and update receiver. Do not erase flash or upload a filesystem. The application file served by the editor alone cannot migrate the table. The pre-build hook creates compact fonts from the installed LovyanGFX dependency.
- Hold the select button (bottom in default landscape) for one second after boot. Click “Conectar mi clip” in the last chapter or “Conectar por Bluetooth” in the ordinary pairing dialog. Select Domi-Clip within 60 seconds. One central at a time. The window limits discovery but there is no pairing PIN or authenticated client identity. Use in a trusted location. Disconnect and hold again to reopen.
- Run `pnpm test` for protocol, layout, font, sprite and game tests. Host tests use Python 3 and a C++17 compiler (`CXX` or `c++`). On hardware verify a full photo, interrupted transfer, restart, cleanup, 180° flip and deep sleep. Keep originals separately. Example drafts expire with the tab. JSON backups omit gallery pixels.

### Factory initialization

- Run `pnpm exec node tools/factory-art.cjs` after changing either factory drawing. Commit the generated `src/factory_art.h`. The tests compare the decompressed bytes with the web encoder and check each message field against the trial.
- Boot locates the image partition before loading settings. A missing or invalid configuration outside an OTA trial installs two ordinary, removable images in free slots, then saves the new playlist. A partial write can be retried on reboot. A valid configuration bypasses this path even if the owner has removed one or both postcards.
- For an explicitly requested destructive reset only, rebuild with `pnpm exec "$HOME/.platformio/penv/bin/pio" run -e lilygo-t-display` and use the combined `.pio/build/lilygo-t-display/firmware.factory.bin` at address zero with [esptool write-flash --erase-all](https://docs.espressif.com/projects/esptool/en/latest/esp32/esptool/basic-commands.html) on the identified USB port. This erases all settings, photos, game progress and rollback data. The web OTA file contains only the application.

### Publishing a firmware update

1. On the signing Mac, run `pnpm release` from the project root after firmware edits. It increments the patch version, builds with PlatformIO, signs the release, copies the font files and runs the tests. To set a specific higher version and Spanish release notes use `pnpm release 2.3.0 "Mejoras en las animaciones de Rocco."`. Each component ranges from 0 to 999. Notes use at most 240 UTF-8 bytes on one line. Tested with Node.js 22.
2. Commit the source edits, generated `src/release.h` and `web/firmware/` together, then push to GitHub normally. Include the new editor scripts and assets in the initial push. A website-only change needs no new firmware. The release command never publishes or flashes a device. The legacy archive is outside this workflow.
3. Back up `~/.config/domi/ota-signing.pem` securely outside Git and the website. Only the public key ships on the clip. Missing or mismatched keys stop the release. Restore the same key on a new publishing machine. Replacing a lost key requires USB installation of a new verifier.

On connection the editor fetches `firmware/latest.json` without browser caching. It checks again every five minutes while visible, connected and without an active notice. A manual check in Settings reopens a dismissed offer. A connected device lacking OTA support gets USB instructions. No background push notification is sent when the page is closed.

After confirmation the editor downloads `firmware/firmware.bin?v=<sha256>`, verifies the ESP32 header, size and SHA-256, and serializes the transfer with other GATT operations. Keep the tab open and the clip powered. A disconnect or 30 seconds of inactivity aborts an unfinished write. Reconnect to restart from byte zero or confirm the installed version after reboot. A transfer acknowledgment alone does not confirm a successful boot.

The running receiver determines transfer speed. Versions 2.2.0 and 2.2.1 use acknowledged writes to install 2.2.2. A USB upload can also install the new receiver. Subsequent transfers support bursts when the browser and characteristic support [writes without response](https://developer.mozilla.org/en-US/docs/Web/API/BluetoothRemoteGATTCharacteristic/writeValueWithoutResponse). The editor shows the active mode and estimates speed and time remaining from committed bytes and elapsed transfer time, including retries. A radio connection can be slower than the transport simulation.

### Rocco edition selection

The firmware determines the edition, independent of the clock. The active edition remains installed until another release replaces it. Follow [the standing preservation rules](../AGENTS.md). The [PlatformIO source filter](https://docs.platformio.org/en/latest/projectconf/sections/env/options/build/build_src_filter.html) in `platformio.ini` excludes the base renderer and all variant directories, then includes only `variants/christmas/`. The shared pet model, controller, display, fonts and storage remain single copies. No other sprite bank or meadow renderer is linked. The previous application slot remains available for OTA recovery.

For another edition, create its own renderer, sprite data and previews, select just its directory, verify the image contents and publish a higher signed version. For the original edition use `build_src_filter = +<*> -<pet.cpp> -<variants/>`. Always exclude the archived controller `pet.cpp` so only `rocco_runtime.cpp` provides the shared game loop. The editor icon stays on the static host. Previews in `assets/` stay out of the application.

## Hardware (classic T-Display, ESP32-D0WDQ6, 4 MB flash)

| Function | GPIO |
|---|---|
| TFT MOSI / SCLK / CS / DC / RST | 19 / 18 / 5 / 16 / 23 |
| Backlight (PWM) | 4 |
| Select / confirm (bottom / top in default landscape) | 0 / 35 (active low, board provides GPIO35 pull-up) |
| Battery ADC (divider x2) | 34 (ADC enable on GPIO14 = HIGH) |

Panel: ST7789 with native controller dimensions 135×240, offset_x 52, offset_y 40, invert = true, SPI3_HOST, 40 MHz. The display always runs at 240×135. Flipping by 180° reuses the same 64,800-byte canvas.

## Firmware layout

| File | Responsibility |
|---|---|
| `src/main.cpp` | setup/loop wiring only (~35 fps frame tick) |
| `src/display.*`, `src/landscape.h` | LovyanGFX panel config, horizontal rotation policy, sprite, backlight and button positions |
| `src/config.h`, `config_json.cpp`, `config_store.cpp` | structs, JSON parse/normalize, LittleFS persistence |
| `src/config_defaults.cpp`, `factory_images.cpp`, `factory_art.h` | First-boot messages and streamed RGB565 backgrounds |
| `src/fonts.*` | font table (id, label, latin1) |
| `src/pet.h`, `src/rocco_runtime.*` | shared local controller, care menu, active and background clocks, save triggers |
| `src/rocco_storage.*` | NVS record, sleep snapshot and time validation |
| `src/pet.cpp` | archived original controller, excluded from the build |
| `src/pet_model.*` | portable game rules and versioned save codec |
| `src/pet_render.cpp`, `src/rocco_sprites.h` | preserved original meadow and sprite bank, excluded from the Christmas build |
| `src/variants/christmas/render.cpp`, `winter.h`, `play.h` | Christmas renderer, snowy landscape, original panel layout and snowball interaction |
| `src/variants/christmas/tiles.h`, `sprites.h` | row decoding and precomposed Christmas tiles in flash |
| `src/player.*` | current message, cycling, preview override, goto/next/prev |
| `src/renderer.*`, `text_render.*`, `tokens.*` | frame composition, text + text animations, {hora}/{fecha}/{bat}/{dia} |
| `src/effects.*` | animated backgrounds |
| `src/xmas*.cpp`, `xmas.h`, `xmas_internal.h`, `xmas_points.h` | `bg: "xmas"` 3D Christmas tree (1 px point cloud) |
| `src/images.*`, `src/animation.h` | slot validation, flash mapping, streamed writes and time-based frame selection |
| `src/ble.*`, `ble_commands.*` | GATT framing, queue, JSON commands and streamed uploads |
| `src/ota.*`, `ota_policy.h`, `ota_verify.*` | Update state, bounds, PSA verification, inactive-slot writes and first-boot checks |
| `tools/release.cjs`, `src/release.h` | Local signing, version and device verification key |
| `web/firmware.js`, `web/updates.js` | Shared manifest format, polling, user consent, download, progress and reconnect |
| `src/power.*`, `src/sleep.cpp` | battery ADC, buttons, deep sleep and wake validation |
| `fix_c_std.py` | PIO pre-script: compiles LovyanGFX `lgfx_qrcode.c` as gnu17 (toolchain defaults to gnu23) |
| `tools/prepare_fonts.py`, `tools/latin_fonts.py` | Generate the shared font header and copy the font notices to the build directory |
| `web/*` | phone UI (static vanilla JS, Web Bluetooth) |

Libraries: LovyanGFX 1.3.1 (1.2.7 fails on core 3.x), ArduinoJson 7.2.0 and NimBLE-Arduino 2.6.0.

Font IDs `ipa_sans`, `ipa_serif` and `efont` retain their original Latin-1 glyphs, including Spanish accents, ñ, ü, ¡ and ¿. The editor warns about characters outside this range. Other fonts are ASCII-only (transliterated).

Each background occupies one 64 KiB slot in the `images` flash partition. A 32-byte header holds the magic, width, height and name[24]. Static `DOMI` slots contain big-endian RGB565 pixels. Animated slots carry the `DGA1` slot magic and contain a timed JPEG sequence, whose payload is `DGA2` or the older `DGA1`. Both use [flash mapping](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/storage/partition.html). Upload writes the magic last so a partial transfer stays free.

The DGA2 payload (firmware 2.3.1, `status.gif == 2`) is little-endian:

| Part | Fields |
|---|---|
| Header, 16 bytes | `DGA2`, uint16 total bytes, frame count, encoded width, encoded height, RGB565 fill colour, prefix length |
| Prefix | JPEG bytes common to all frames (headers and tables) |
| Each frame | uint32 delay in ms, uint16 tail length, uint16 mask length, JPEG tail, mask |

The mask holds alternating keep and fill run lengths over the 32,400 canvas pixels in raster order, starting with keep. Bytes of 255 continue a run and a smaller byte ends it. An empty mask keeps everything. After decoding, `animation::finish` repaints fill runs with the exact colour and turns RGB565 `0x0020` and `0x0040` elsewhere into black, because the LovyanGFX JPEG decoder dithers black into green. This cleanup also applies to DGA1.

`web/mask.js` finds one flat background colour covering at least 8% of the loop, flags pixels within 12 levels of it and extends the character's colours under the mask so JPEG has no edge to ring on. Only one colour is masked: a letterboxed GIF on white masks the black bars.

The DGA1 payload starts with the four ASCII magic bytes and four little-endian uint16 fields for total payload bytes, frame count, encoded width and encoded height. Each frame has a uint32 delay in milliseconds, uint16 byte count and one baseline JPEG. Firmware checks the length, timing, dimensions and marker boundaries before committing and when mapping the slot. Message elapsed time modulo the loop duration selects one frame. LovyanGFX draws it scaled to 240 × 135 on the existing sprite before text composition.

GIF input limits are 16 MiB, 4096 px per axis, 4,194,304 canvas pixels, 600 frames and 180 million patch pixels. Browser sampling keeps up to 96 frames, interpreting delays under 20 ms as 100 ms. The encoder selects a 16:9 size from 240 × 135 down to 80 × 45 and combines adjacent frame times when necessary to fit 65,504 bytes. A single-frame GIF uses the still path. Animated uploads require at least two distinct rendered frames.

Empty text is valid. Status polling does not reset the sleep timer. Saves write a temporary JSON file and rename it before replacing the live playlist and deleting unreferenced images. Staged photos use free slots with new names. Disconnect discards unsaved staged images. Power loss after an image header was committed can leave an orphan until the next save. With 15 slots occupied, save a shorter list before adding another photo.

### Flash usage

The 4 MiB flash layout in `partitions.csv` splits the former 2,752 KiB app range into app0 (0x10000, 1,344 KiB) and app1 (0x160000, 1,408 KiB). Updates must fit the smaller 1,376,256-byte slot in both directions. The offsets of NVS (pet progress), otadata, `images` (raw subtype 0x40 at 0x2C0000, 15 × 64 KiB), `spiffs` (LittleFS at 0x3B0000, 256 KiB) and coredump are unchanged.

The Christmas 2.2.4 build reports 47,504 bytes of static RAM (14.5%) and 1,046,511 bytes of program sections (76.0% of app0) in PlatformIO. The signed release contains a 1,066,672-byte application, leaving 309,584 bytes free in the smaller slot. The editor is served separately. Local playback still needs fonts, text layout, effects and the pet renderer. The 3×3 fire cells need an 80×45 heat buffer.

The three compact font arrays total 17,485 bytes. Rocco and the message table share the pixel font. Check `firmware.map` with `python -m esp_idf_size --files` in the PlatformIO environment, excluding uninitialized BSS from flash totals.

### Font generation

The generator reads the [U8g2 table header](https://github.com/olikraus/u8g2/wiki/u8g2fontformat), validates letter offsets, glyph boundaries and Spanish coverage, and replaces the extended Unicode section with a terminating index. It writes `domi_fonts.h` and the original license notices under `.pio/build/lilygo-t-display/fonts/`. The release command copies them to `web/firmware/fonts/` alongside the restoration instructions. The installed library stays unchanged.

The Domi sans and serif subsets derive from IPAex fonts and use the IPA Font License Agreement v1.0. The pixel subset retains the /efont/ copyright terms. Keep the generated header, notices and generation instructions with distributed builds. To restore the original tables, replace `domi_fonts::sans`, `domi_fonts::serif` and `domi_fonts::pixel` in `src/fonts.cpp` and `src/pet_render.cpp` with `lgfx::fonts::lgfxJapanGothicP_32`, `lgfx::fonts::lgfxJapanMinchoP_32` and `lgfx::fonts::efontJA_16_b` respectively, then rebuild.

## Data model (`/config.json`)

```jsonc
{
  "v": 1,
  "brightness": 255,          // fixed
  "rotation": 1,              // 1 normal, 3 flipped 180 degrees, all other inputs normalize to 1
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

UUIDs use `fc6d000N-1480-47bc-a9ad-be69c301bc62` with N=1 service, 2 write (with response by default, without response for negotiated bursts), 3 read. Serialize transactions. All integer fields in binary headers are little-endian.

- Write byte 0 then read the packet budget (ATT MTU minus 3, capped at 180). Recheck a submaximum budget before OTA in case negotiation finished after the first exchange. A single byte 2 means busy, retry the read.
- Write 1 + uint16 byte length for UTF-8 JSON (max 20 KiB), or 4 for binary data after a successful `image` or `animation` command. Write one or more packets prefixed by 2, then write 3 to finish.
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
| animation | name, bytes | `status.gif` 1 (2.3.0) accepts DGA1, 2 (2.3.1 or later) accepts DGA1 and DGA2. Then stream exactly `bytes` |
| otaBegin | full signed manifest | ok after metadata verification and inactive slot preparation, optional fast=1 for burst support |
| otaAbort | — | ok, discard transfer state and keep the current boot selection |
| otaEnd | — | ok, reboot=true after all bytes and image checks pass |

Status and config responses always report w=240 and h=135. Firmware loads and saves and browser imports normalize unsupported rotations to 1. Existing config files are updated on the next save. New drawings, previews and photo uploads use a 240×135 canvas. Stored images retain their original dimensions and tall backgrounds scale down to fit without rewriting the slot.

Images use names matching `[a-z0-9_-]{1,24}`, dimensions 1–240 and at most 32,400 pixels. For static images the four-byte canvas dimension header stays in the browser. For animation the complete DGA1 payload is sent. Both retain the ordinary image name in the playlist.

`status`: `{"version","ota":1,"gif":2,"batV","batPct","usb","fsFree","fsTotal","images":[names],"w","h","uptime","clients"}`.
`fonts`: `[{"id","label","latin1"}]` — `latin1:false` fonts are ASCII only; firmware
transliterates accents (á→a, ñ→n, ¿¡ dropped) for those.

### Update protocol

- Manifest fields are `target` (`domi-t-display-v1`), `version`, `size` in bytes, lowercase hex `sha256`, `notes` and lowercase hex `signature`. Sign the first five values in order as UTF-8 joined by LF using ECDSA P-256 with SHA-256 and a 64-byte IEEE P1363 signature. The clip requires a strictly higher numeric version, a matching target and a valid signature before opening the inactive slot.
- Both paths use contiguous 4,096-byte blocks except for the final short block. Other editor operations are blocked during transfer. On OTA start the ESP32 can request a 15 ms connection interval with zero latency via [NimBLE](https://h2zero.github.io/NimBLE-Arduino/class_nim_b_l_e_server.html). The central decides whether to accept it. The display redraw interval increases to 150 ms during OTA so the main loop spends more time draining the packet queue.
- Compatible path: write 6 + uint32 absolute offset + uint16 block length. Send the bytes with prefix 2 and finish with 3. Require `{ok:true,received:<next offset>}` before continuing.
- Burst path: require `fast:1` and the characteristic's write-without-response capability. Each data packet carries 7 + uint32 absolute offset + payload. Await each local Web Bluetooth call. After up to 24 unacknowledged writes require a write with response. End each block with acknowledged opcode 8 + uint32 block start + uint32 CRC-32/ISO-HDLC. The ESP32 checks consecutive offsets, length and CRC before writing. Read `{end:<next offset>}` after the flash write.
- A missing fragment or CRC mismatch discards only the current staged bytes. An explicit `{retry:<block start>}` allows retransmission with a smaller window (12, then 6, then the compatible path). A browser write rejection also requires the checkpoint before falling back. Unexpected offsets, flash errors and missing confirmations abort. The CRC controls retries only. Image authentication and final readback still apply.
- The main loop validates the application with `esp_ota_end`, reads the written bytes back into the same 4 KiB buffer, checks the signed digest and only then selects the new boot partition. It saves Rocco before restart. The [ESP-IDF rollback path](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/ota.html) defers confirmation until configuration, display and image storage initialization pass. Trial boots disable automatic LittleFS formatting and replacement of unreadable settings.

## Buttons

| Button | Action |
|---|---|
| GPIO0 (select) | tap to select the next pet action or advance the current message. Hold 1 s for BLE discovery |
| GPIO35 (confirm) | tap under 0.5 s to confirm or return from Messages to Rocco. Hold 2 s to power off. Releasing after the 0.5 s hint cancels shutdown without activating a care action |

The Rocco footer shows ↓ Elegir and ↑ OK in default landscape. The arrows reverse when the display is flipped 180°. GPIO roles stay fixed. The editor uses the saved rotation for the wake hint.

Power off (`src/sleep.cpp`) saves Rocco and a sleep snapshot, stops NimBLE, puts the ST7789 to sleep, latches GPIO4 (backlight) and GPIO14 (battery divider) low, isolates GPIO12/15 and waits for button release. The only configured wake source is ext1 on GPIO35 ALL_LOW. Keep RTC slow memory powered for progress and timer data. Request power down for RTC peripherals, fast memory and XTAL. [ESP-IDF sleep modes](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/sleep_modes.html) describe the retention cost. Wake requires GPIO35 held for about one second ("Encendiendo..." after 0.4 s). A short tap returns to sleep before loading or replacing the snapshot. BLE stays idle and brightness remains 255.

## Rocco game

- Boot and wake always show Rocco. A held wake button must be released before input is accepted. Choose “Mensajes” to resume the current playlist entry from its beginning. Explicit BLE navigation or preview also opens Messages. Saving a playlist alone preserves the active mode.
- Both awake modes use unsigned elapsed milliseconds, independent of BLE clock synchronization. The game and playlist share one RGB565 canvas. The 132×132 play area sits beside the status panel. Walking reverses every two seconds. Healthy idle puppies trot for four seconds every fourteen seconds.
- Food, joy, energy and health start at 80, 70, 85 and 100 and stay within 0–100. Each active minute costs 2 food, 1 joy and 1 energy (unless napping). Empty food or joy costs 3 health per minute. Food and joy above 25 restore 1 health per minute. There is no permanent loss.
- “Comer” adds 35 food. “Jugar” adds 35 joy for 8 energy and 4 food. “Pasear” adds 25 joy for 12 energy and 6 food. Both exercise actions require health and food above 25 and at least 12 energy. “Dormir” restores 5 energy every 3 seconds until full. “Despertar” or another care action ends the nap. “Curar” adds 55 health.
- Short reactions take priority over illness, hunger, sadness and idle movement. A nap displays the night scene. The device sleep timer still applies during play.
- Messages and deep sleep share a separate rest interval. Every 30 accumulated minutes cost 2 food and 1 joy and restore 5 energy. Health and the incomplete active minute stay unchanged. A requested nap still restores 5 energy per 3 seconds until full. Eight hours starting at the default levels produce 48 food, 54 joy, 100 energy and 100 health.
- The CPU and flash stay idle during deep sleep. On an accepted wake, apply elapsed time once using the difference between two [RTC-backed system time](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/system_time.html) readings. The internal oscillator can drift. A synchronized date is unnecessary. A failed or backwards reading adds no time. A cold start or reboot restores flash without guessing the duration of an outage.

### Local save schema

The [ESP-IDF NVS API](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/storage/nvs_flash.html) reads and commits the same unsigned 64-bit value written by earlier Arduino Preferences builds in namespace `rocco`, key `state`. Bits 0–27 hold four 7-bit levels (food, joy, energy, health). Bit 28 is reserved, bit 29 marks a nap, bits 30–45 and 46–57 preserve elapsed minute and nap-step milliseconds, and bits 58–63 hold version 1. The mode is never persisted.

Commit immediately after care changes the record, on level or nap changes, after waking, when opening Messages and before deep sleep, OTA start or remote reboot. Skip unchanged records. Animation and menu movement alone do not write flash. A write failure shows “Sin grabar” and retries after five seconds or at the next explicit save. A read error or unknown record blocks writes for the session to protect the existing save. An absent key starts a new pet.

A 24-byte `RTC_DATA_ATTR` snapshot holds the packed state, shutdown time in milliseconds, partial rest interval and CRC-32. Consume only on a validated deep-sleep wake, even if the last flash write failed. Discard invalid snapshots. A complete power loss or software reboot loses the partial rest interval and any changes since the last successful flash commit. No extra NVS keys or partition changes are needed.

### Christmas sprites and play

- Edit only the new grids and anchors in `tools/pixelart/rocco_christmas.py`. Run `pnpm exec python3 -B tools/pixelart/rocco_christmas.py` before releasing changes to the artwork. The tool imports original pixel grids read-only, bakes a cap into each pose and generates only `src/variants/christmas/sprites.h`. Running with `--check` verifies the committed data without writing. Normal PlatformIO builds use the checked-in header.
- The bank holds 26 seasonal poses, two new jump frames and one snowman. Each 32×42 tile uses 4-bit palette indices. Every row starts with the transparent left and right margins in two nibbles, or 0xFF for an empty row. The resulting pixels and shared palettes occupy 13,862 bytes. Draw at 3× to fit the hat and at 2× during Play to fit both characters. The original eight animation timings and care rules remain unchanged.
- A successful Play action lasts 2.8 seconds. The snowman throws a snowball, Rocco jumps to return it with his nose and a heart rises above the snowman's hat. Heal uses the ordinary happy animation. See the [simulated play sequence](../assets/rocco_christmas/play.gif) and [eight states](../assets/rocco_christmas/states.png).

### Original pet sprites

These files are read-only for variants. The original grids and layer offsets live in `tools/pixelart/rocco_art.py`. Each character sets one pixel, dots preserve the layer below, and index 0 is transparent. The original exporter `tools/pixelart/rocco_sprites.py` uses Pillow. Running it overwrites the original assets, so leave it untouched for all editions.

- Outputs: `assets/rocco/` (`rocco.png` for the first idle frame, `rocco_sheet.png`, `rocco_sheet_x8.png`, `gif/<state>.gif`, `preview.html`) and `src/rocco_sprites.h`.
- Header: `ROCCO_PALETTE[16]` RGB565, frames 4bpp packed (high nibble first, 512 B each), `enum RoccoState`, `ROCCO_ANIMS[]` {frames, count, fps}. 26 frames ≈ 13.3 KB flash. Walk faces right; mirror for left.

## Christmas tree background (`bg: "xmas"`)
- Source of truth: `tools/xmas/gen_xmas.py` (seed 42, deterministic). Run `python3 tools/xmas/gen_xmas.py` to regenerate `src/xmas_points.h` (5,044 points x 8 B `{int16 x,y,z; uint8 mat; uint8 t0}`, world units x 256, t0 in 50 ms ticks, sorted by t0; plus 30 ornaments, 6 presents, palette) and `christmas_tree/xmas_points.js`.
- Points are const flash data: zero RAM except a 1 KB shade LUT + 256 B sine table. No z-buffer: 3 depth-bucket passes (back/mid/front) with depth shading.
- Timeline plays once per message start (0-2 snow, 2-6 tree grows top-down, 6-7 trunk, 7-9 ornaments + garland, 9-11 lights + star, 11-12 presents); after 12 s the finished tree stays forever (build time clamped to BUILD_MS). Rotation 1 rev / 20 s, twinkle and light snow use total message time. Re-showing the message (playlist cycling) replays the build.
- Firmware and preview use 240×135 with a height-limited scale of about 6.7 pixels per unit.
- Browser preview: `christmas_tree/index.html` (port of the same algorithm) — needs http (`python3 -m http.server` in `christmas_tree/`), `?t=9.5` start second, Space pause, R restart.
