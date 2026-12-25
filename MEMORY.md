# MEMORY

## Context
- Project "Domi" = hair clip gift for the user's friend Domi. The Tamagotchi pet character is Rocco, the black curly poodle they share (assets and symbols use Rocco).

## 2026-12-11 — Project start: T-Display hair clip
- Work: contract written in docs/architecture.md; firmware (src/) and web UI (web/) built by two parallel subagents against it.
- Challenge: phone control on iOS without an app → Wi-Fi AP + captive portal (docs/decisions.md).
- Challenge: Spanish accents on built-in fonts → font table flags `latin1`; firmware transliterates for ASCII-only fonts.
- Result: `pio run` OK (flash 84 %, RAM 19 %); `node --check` OK on web/*.js; UI tested in browser mock mode. Not yet tested on hardware.
- Challenge: LovyanGFX 1.2.7 fails on Arduino core 3.x (VSPI_HOST, i2s_port_t) → pinned 1.3.1. Toolchain gnu23 breaks `typedef bool` in lgfx_qrcode.c → fix_c_std.py pre-script.
- Challenge: accents → only IPA Gothic/Mincho and efont have Latin-1 glyphs; IPA fonts cost ~800 KB flash.

## 2026-12-11 — Bug: image backgrounds rendered black
- Cause: runtime malloc(64.8 KB) for the image cache failed (heap largest block ~47 KB after Wi-Fi + 64.8 KB sprite); renderer never retried.
- Fix: image cache = 5 row bands of 12,960 B allocated at boot right after the sprite (src/images.cpp, imageDraw()); renderer retries load once/s. Static .bss buffer was tried: overflows dram0.bss by ~3 KB.
- Boot heap now free=72744 largest=21492 → any single allocation > ~21 KB will fail (keep JSON bodies/docs small).

## 2026-12-11 — Bug: web UI extremely slow after the RAM-band fix
- Cause: 64.8 KB image bands left heap free ~72 KB / largest ~21 KB → NetworkClient write() errno 11, pages crawl.
- Fix: images moved to a raw flash partition (`images`, 15 x 64 KB slots), drawn via esp_partition_mmap → zero RAM. Heap back to free ~139 KB. Partition table change wiped LittleFS once (expected).
- Lesson: on classic ESP32 with Wi-Fi AP + 64.8 KB sprite there is NO room for another full-frame RAM buffer. Use flash mmap for large read-only assets.
- App partition at ~94 % (2.75 MB) → little headroom; dropping a big IPA font (~400 KB) is the escape hatch.

## 2026-12-11 - Buttons simplified, sleep = true power off
- Left short = next; right hold 2 s = power off with "Apagando..." feedback. Brightness cycling, Wi-Fi toggle removed; brightness fixed 255.
- New src/sleep.cpp: radios off, panel sleep, GPIO4/14 held low (rtc_gpio_hold_en), ext1 ALL_LOW wake, RTC domains off, 1 s hold check on wake. Not yet measured on hardware (no button press / current measurement possible in session).

## 2026-12-11 - Pet sprites (Tamagotchi-style) for the user's dog
- Work: hand-authored 32x32 indexed pixel art (16-colour palette) of the black curly poodle puppy; 8 states / 26 frames (idle, happy, eat, sleep, sad, sick, walk, hungry). Source of truth = character grids in tools/pixelart/domi_sprites.py; it generates assets/domi/ (sheets, GIFs, preview.html) and src/domi_sprites.h (4bpp frames + RGB565 palette, ~13.3 KB flash). Not wired into firmware yet.
- Challenge: black dog on dark screens → 1px outline + top-left rim light + highlight curl clusters. First pass read as a "gravel block"; fixed with round scalloped head silhouette, separate ear lobes, no dark face mask.
- Weak spots: sleep pose low contrast, walk muzzle blocky.

## 2026-12-12 - Christmas tree background (bg "xmas")
- Work: ASCII HTML Reel animation ported to firmware as a 1 px point-cloud background (user choice: pixels, new bg, portrait). Web: "🎄 Árbol navideño" bg + "🎄 Árbol" preset. Browser preview in christmas_tree/.
- Challenge: no RAM for point arrays or a z-buffer (heap largest ~47 KB) → points precomputed by tools/xmas/gen_xmas.py into const flash (+46 KB flash, +1.3 KB RAM); depth via 3 bucket passes.
- Result: `pio run` OK, flash 95.6 % (was 94.0 %) → ~120 KB app headroom left. Not tested on hardware (frame time estimated 5-8 ms).
- 2026-12-12 follow-up: user wanted no rebuild loop → build plays once (tl = min(t, 12 s)), then tree only rotates. Playlist cycling back to the message replays the build.

## 2026-12-13 — Rocco and external BLE editor
- Regenerated 26 Rocco frames across eight states. Domi remains the project name and existing image magic. The unused pet header stays out of the firmware.
- Replaced the embedded UI, AP, DNS and HTTP with static HTTPS files and NimBLE-Arduino 2.6.0. Hold left for 1 s to advertise for 60 s. Safari on iOS is unsupported.
- Challenge: avoid frame-sized buffers and broken playlists on failed uploads → send RGB565 chunks through a bounded queue, write free slots header-last, validate references, rename temporary config and then prune. Photos stay in the tab until selected. Physical discovery is not authentication.
- Verified PlatformIO build (79.1% app flash, 15.3% static RAM), pnpm tests and Chromium with simulated GATT. No identified classic T-Display available for flashing. Runtime heap, range and real transfers remain unverified.

## 2026-12-15 — Rocco pixel art
- Replaced the previous artwork with 26 hand-coded tiles across eight states. The user wants a scruffy, hyperactive male black poodle puppy without blush. Use the three photo references and editable pixel grids for future work. The rejected generated sketch is excluded.
- Challenge: small dark features merged at 32x32 → offset the eyes and muzzle, separate the raised paw and tail, and draw a dedicated running profile with a trailing ear. Edit `tools/pixelart/rocco_art.py`, then export with `tools/pixelart/rocco_sprites.py`.
- Checked PNG/GIF frames, embedded preview sheet and RGB565 data, compiled the header with Clang and ran pnpm tests. Visual review is pending. The firmware still does not load these sprites.

## 2026-12-16 — Rocco on the ESP32
- Restored the project history accidentally replaced by TODO text during the previous documentation update. Kept the artwork entry.
- Added the local game, eight animations at 4x in both orientations, five care actions and a Messages option. User requested that every boot start with Rocco. Restored progress is independent of the editor and playlist.
- Challenge: two buttons already handle BLE and shutdown → route short presses by mode, ignore wake holds and cancelled shutdowns. Pause game time in Messages and while off. Save the four levels and nap progress in a versioned NVS value.
- Challenge: the simulated sky appeared yellow → use unsigned 32-bit RGB colors for scenery and retain the tiles' 16-bit palette.
- Verified pnpm tests, host LovyanGFX rendering, simulated controls with clock wrap and shutdown, and PlatformIO 2.1.0 firmware build (79.8% flash, 15.4% static RAM). No USB serial board detected for installation or physical checks.

## 2026-12-20 — Landscape-only Rocco and compact fonts
- Challenge: fixed left/right labels misidentified the buttons. Use ↓ Elegir (GPIO0) and ↑ OK (GPIO35) in default landscape. The user wants 240×135 everywhere. Keep only the 180° flip, reverse the arrows on flip, normalize old rotations to 1, reuse one canvas, and fit tall saved images without modifying flash. Updated the editor, Christmas preview and `domi-web.zip`.
- Challenge: the external editor was already absent from the firmware, yet three full LovyanGFX font arrays occupied 1,271,705 of 2,268,176 bytes in the first button build. The local pet objects including sprites used about 17 KiB excluding libraries.
- The user requested the tested optimization. Generate three compact U8g2 tables during the build (17,485 bytes combined), preserve font IDs, metrics and Spanish characters, terminate unsupported Unicode lookups and warn in the editor. PlatformIO flash fell from 79.8% to 35.3% (995,883 bytes), the binary is 1,015,424 bytes and sizing fire for landscape reduced static RAM to 47,472 bytes.
- Verified 13 pnpm tests and a clean PlatformIO build. Compared 191 Latin-1 code points per font and both horizontal Rocco views against original pixel output. Tested old image sizes, all six action hints, simulated buttons and the packaged editor in Chrome with simulated BLE and old backups. A generic USB serial adapter appeared. Board identity, flashing, physical testing and user confirmation remain pending.

## 2026-12-20 — Signed updates from the GitHub deployment
- The owner uses a GitHub push to deploy the static web directory. Added `pnpm release` to increment the version, compile, sign the manifest locally, prepare the application and font files under `web/firmware/` and run tests. The original private key belongs outside Git at `~/.config/domi/ota-signing.pem`. Back it up separately. No server or archive upload step.
- Challenge: the old application occupied a single partition and lacked a receiver. Split its range into two slots without moving data. One USB upload is required. The clip authenticates the version, target, length, digest and notes before accepting 4 KiB blocks. It checks the inactive slot before changing boot selection. Disable automatic settings repair during trial boots and defer confirmation until startup checks pass.
- The editor checks on connection, offers an update only for a newer release, verifies the download, shows progress, permits retry and checks the installed version on reconnect. Legacy firmware gets USB guidance. The 2.2.0 binary is 1,062,528 bytes. PlatformIO reports 1,042,671 bytes of program sections (75.8% of the smaller slot) and 47,560 bytes static RAM.
- Verified 23 pnpm tests, esptool image and checksum, host ArduinoJson and PSA signature and readback checks, and Chrome with simulated GATT at 320–1440 px. Rehearsed the default bump to 2.2.1 with a disposable key in an isolated copy. Checked cancel, damaged download, disconnect, retry, version confirmation and legacy handling. No GitHub push, deployment, device flash or physical rollback test performed.

## 2026-12-21 — Christmas Rocco 2.2.1
- The owner selects variants through firmware releases. Added the standing preservation and single-edition rules to `AGENTS.md`. All 21 original Rocco files match the hashes captured before this work. Only the Christmas renderer and its own sprite bank are linked alongside shared gameplay and device code.
- Challenge: a hat must follow every pose without shipping the original atlas. Bake hand-drawn cap and pompom pixels into 26 separate seasonal frames on the development machine. Pack only the nonempty row spans, keep the original UI and use the same display canvas. Add a snowy twilight scene with a decorated fir, cabin and moving flakes. Two new jump poses and a snowman complete the 2.8 s Play reaction. Heal retains its usual happy sequence.
- The signed 1,066,352-byte application grew by 3,824 bytes with unchanged 47,560-byte static RAM. Checked all 29 Christmas tiles and the absence of all 26 base frames in the binary, the linker map, 27 tests, esptool validation and host PSA verification. Rendered LovyanGFX previews under `assets/rocco_christmas/`. Chrome with simulated GATT passed the update from 2.2.0. No push, device flash or physical test performed.

## 2026-12-21 — Faster Bluetooth OTA receiver 2.2.2
- The owner observed 85% after 20 minutes using Chrome on a Mac. The exact negotiated MTU and radio interval were unavailable. The web uploader cached the first MTU budget and waited for a response on every small packet. Refresh the budget before OTA, negotiate bounded bursts, use absolute offsets and retry an uncommitted block after CRC or length failure. Keep the original path for older receivers and unsupported clients. Only a clip already running 2.2.2 or later can receive bursts.
- The web UI shows the active mode, confirmed transfer rate and estimated remaining time. Keep the signed manifest, final image check and rollback policy. The Christmas renderer and all original Rocco files remain unchanged.
- Built and signed 1,067,712 bytes. 36 tests passed. The simulated data phase needed 522 response operations instead of 6,779 at a packet budget of 180. With 20 bytes it needed 3,129 instead of 57,610. Chrome with simulated GATT covered both paths and recovery. Real JS packets replayed through the C++ receiver with RAM-backed flash reproduced the exact image after injected loss and corruption at both budgets. No push or physical speed measurement.

## 2026-12-21 — Photo import under the deployed image policy
- Dia reported a blocked `blob:` image for every selection. Reproduced with PNG, JPEG and WebP in Chrome using the deployed policy. Decode the file directly with `createImageBitmap` and fall back to a `data:` URL via FileReader. Release replaced bitmaps and ignore late results. Version the script URL because the host caches JavaScript for four hours.
- All 39 tests passed. Chrome at 1280 and 390 px loaded PNG, JPEG, WebP and GIF, preserved the canvas after an invalid file and sent 64,800 RGB565 bytes for a saved message over simulated GATT. Dia and the physical clip remain unverified.

## 2026-12-21 — Rocco rest and immediate saves, 2.2.4
- The original game paused in Messages and deep sleep. The owner chose slower progress in both modes. Every half hour removes 2 food and 1 joy, restores 5 energy and preserves health. The active game and existing 64-bit saves remain compatible.
- Challenge: the CPU stops during sleep and a brief wake can occur before game initialization. Retain a checked 24-byte snapshot and the shutdown time in RTC slow memory. Apply elapsed time once on a confirmed wake. Keep partial intervals between Messages and sleep. Never infer time after complete power loss.
- Challenge: a sudden cut could lose recent care or up to five minutes of level changes. Commit changed care, levels and nap steps immediately, skip cosmetic writes, retry failed saves and protect unreadable records. Exclude the archived controller from the build to preserve all 21 original files.
- Signed 1,066,672 bytes. Verified both OTA slot sizes, the Christmas-only link map and tiles, esptool validation, 47 tests in the release and an isolated copy, and host address and undefined behavior sanitizers. Tests simulated the clock, flash, power loss and button wake. No push, device flash, physical clock check or sleep current measurement.

## 2026-12-21 — A pixel-art gift for Domi
- Rebuilt the static welcome screen and all four editor views around Rocco. The landscape adapts to the viewport. The hand-drawn title, letter from Rocco, help and tap reaction work before pairing. The original sprite atlas is copied without changes. Message editing keeps a preview beside or above four groups of controls.
- Challenge: requiring Bluetooth before showing the gift left unsupported browsers at a dead end. Add a tab-only trial with separate photos and configuration. Re-read the clip on connection and leave actual updates, uploads, power actions and previews on the connected path. Browser motion and fonts are approximations.
- Challenge: stale scripts, crowded small screens and Escape closing a discard prompt immediately. Version local scripts and styles with tools/web-assets.cjs, wrap drawing controls, use native dialogs and prevent the editor's Escape event from dismissing the new dialog.
- Verified 50 tests, 11 Chrome viewport sizes from 320 to 1440 px, keyboard and reduced motion, trial isolation, backup import/export, four image formats and a 64,800-byte upload under the deployed image policy. Simulated both OTA paths through retry and version confirmation with the independently prepared 2.2.4 release. No deployment, clip flash or physical Bluetooth verification.

## 2026-12-21 — Postcards for Domi
- Replaced all 16 Ideas with an illustrated album. The owner requested a change to the cherry postcard only. Kept Rocco's high five in that slot and restored the other artwork, section title, caption and trial message to their prior versions. Existing clip messages stay untouched.
- Challenge: keep the drawings on the real display and leave captions editable. Compose a fixed-size pixel font over 15 local backgrounds, keep the rotating tree native and warn about text overflow. Reuse the photo encoder and stable image names across saves, backups and reconnects.
- Challenge: browsing must preserve the clip's limited image slots and current mode. Defer encoding until a connected save and skip playback commands after canceling an unsent preview.
- Verified 54 tests, 11 Chrome viewport sizes, trial isolation and native and fallback photo import. Simulated GATT verified all 15 distinct 64,800-byte payloads against gallery pixels, the native tree, full storage, cancellation, edits and reuse after reconnect. All 28 original art, game source and release file hashes matched. No deployment or physical clip test.

## 2026-12-21 — Factory postcards, 2.2.5
- The owner selected only the battery and rainy afternoon Ideas for both a new trial and fresh firmware. Keep their original editable captions, 12-second timing and order. Existing saved messages and the Rocco boot mode are unchanged.
- Challenge: the browser normally uploads artwork on save. Generate 6,186 bytes of compressed runs from the same drawing code and install the two backgrounds on first boot before saving JSON. Reuse a committed slot after interrupted writes and leave OTA trial boots untouched.
- Challenge: the earlier USB command failed with a missing factory binary after the build directory disappeared. Rebuilt the combined image and kept a versioned local copy outside the build directory. Verified bootloader, partitions, OTA initialization, application and both compressed drawings against Chrome.
- Signed 2.2.5 locally. The application is 1,073,088 bytes and fits both slots. The combined USB image is 1,138,624 bytes. All 56 tests and Chrome checks at 11 viewport sizes passed. No publication, erase, upload or physical display test.

## 2026-12-22 — Domi's first visit and Christmas cards
- Added seven silent 3D demonstrations, Spanish instructions, chapter navigation and playback controls to the existing help dialog. Dismissal is local to the browser. The last button uses the existing pairing dialog or trial. The owner authorized publication to main.
- Challenge: the clamp reverses independently of the display. Built an editable model from 20 photo references with separate hook-and-loop pads, a spring hinge and a USB-C plug. Turn only the metal part and retain the real Christmas game and postcard images on screen. Ship pre-rendered MP4 and JPEG assets so the phone needs no 3D engine. Keep the references private.
- Challenge: Chromium could play but could not seek on the Python preview server. Verified playback, scrubbing, replay and reopening in Chrome and mobile WebKit emulation with byte ranges and the site's content policy. Also checked 11 Chrome sizes from 320 to 1440 px and simulated editor and GATT flows.
- Printed a virtual A4 sheet of four 90 × 116 mm cards. Fixed a clipped charging hint and decoded the final PDF's QR at 144 dpi. The target is https://domi.aguasiquique.cl/. All 61 tests and the PlatformIO build passed. The OTA image matches the build and all 84 tracked firmware, art and release input hashes are unchanged. No physical print, radio test or flashing.
- Deployment check: a request to the new versioned script while the previous instance was still serving traffic returned HTTP 404. The CDN cached it for four hours, although the unversioned script already matched the new build. Refresh the script version after adjusting the guide. For future checks, wait for the new index before requesting any new asset URL.

## 2026-12-22 — Finger gestures, switching sides and guided editing
- Revised the first visit to six films and updated the A4 cards. Replaced button overlays with a 3D index finger, switch travel and timed holds. Removed the hair fastening lesson. Messages now explains that the same page can personalize the clip.
- Challenge: the isolated clamp did not explain why the fastener turns. Show both profiles and an enlarged name upright and inverted, then lift the clamp, rotate it 180 degrees and reattach it with the display upright. Keep the battery attached. Version the films and posters together.
- Challenge: the guide ended before pairing. The last action now opens the device chooser directly, handles cancellation in place and starts a four-tab walkthrough after state and clock sync. Unsupported browsers can copy a link to the same step. Example drafts stay separate on the home screen.
- All 65 tests and PlatformIO passed. Verified Chrome and mobile WebKit playback, simulated GATT cancellation and retry, tour navigation and replay, draft isolation and 11 layouts between 320 and 1440 px. Decoded the printed PDF QR. The OTA image matches the build and 84 tracked firmware, release and artwork hashes match the starting inventory. No physical Bluetooth, printing or flashing.

## 2026-12-22 — Animated GIFs, 2.3.0
- Added local GIF compositing, adjustable animated previews and looping backgrounds on the clip. Highlighted GIFs in the pairing chapter and the second step of the live editor tour. The owner authorized a push to main and chose Bluetooth installation from the website. No USB flash.
- Challenge: the old pipeline flattened every upload to 64,800 RGB565 bytes. Keep the static format and the 15-slot layout. Fit independently decodable JPEG frames and delays into one slot, advertise GIF support and accept a separate animation command. Validate the sequence before publishing its flash header. Select by message time and reuse the existing sprite for text overlays. Old flattened images must be uploaded again from the original GIF.
- Verified 70 tests, including mapped flash playback after cache reset, malformed and truncated sequences, compatibility gating and serialized transfer. Chrome and WebKit animated two real GIFs in the canvas, gallery, editor and playlist. The LovyanGFX JPEG decoder read the captured payloads on the host, with four distinct frames at full resolution and a larger loop adapted to fit. Checked the guided editor at 11 sizes and simulated the 2.2.5 to 2.3.0 update including interruption and retry.
- Signed OTA size is 1,080,288 bytes, within both slots. The link map and release tests select only the Christmas edition. All 30 original, seasonal and artwork file hashes match the baseline. Physical display, Bluetooth transfer and reboot remain unverified.

## 2026-12-22 — Browser gallery across visits
- Added a shared local gallery for photos, drawings and animated GIFs. The home page opens the gallery and examples without Bluetooth. The connected editor shows where each background is saved and how to replace it. Only the connected playlist chooses which assets reach the clip.
- Challenge: reloading lost every custom background and switching workspaces isolated saved art → commit prepared bytes to IndexedDB, reconstruct the animation from its timed JPEG frames, and keep only the example playlist and unsaved canvas separate. Report temporary storage when a write fails. Local deletion requires confirmation.
- Challenge: matching filenames on two phones could silently select the wrong photo → separate the label from a stable random-suffixed slot ID and warn about clip-only images before cleanup. A different browser gets the playlist and slot names without custom pixels.
- All 75 tests passed. Verified ten local items, two transmitted, one changed, restored GIF motion, reuse, removal, blocked storage, and layouts at 320, 390 and 1440 px in Chrome and WebKit with simulated GATT. Web change only. No firmware or physical device writes.

## 2026-12-22 — Cleaner GIFs on the clip, 2.3.1
- The owner saw a halo around cut-out characters and green dots on black. Reproduced both on the host by rendering the editor's output with the firmware's TJpgDec into RGB565: 24% of background pixels were green.
- Challenge: the browser preview looked fine because the dots come from the decoder's Bayer dither (`JD_BAYER`), not from the file → repaint after decoding. Challenge: 823 of about 2,950 bytes per frame were repeated JPEG headers → store them once (DGA2) and spend the space on resolution and a lossless background mask. See `docs/decisions.md`.
- Result with the same decoder: 0 green pixels of 194,400 in 24 frames. The cut-out test loop rose from 192×108 to 240×135 within the same slot. A gradient showed no banding. A busy full-frame video stays at 128×72, limited by the 64 KiB slot. No physical clip test.
- Lesson: check GIF quality with the device decoder and RGB565, never only in the browser.

## 2026-12-23 — Christmas gift box label
- Made a standalone 90 × 60 mm landscape PNG at 508 dpi and one A4 cutout. The owner chose this label in place of the earlier printed cards. Keep the original cards and website unchanged.
- Challenge: the outside of the box should keep the character a surprise → draw a winter village with a tree and gifts and leave out the character, paw prints and hearts. At the owner's request, omit the title layer so the original night sky fills that space. All pixels outside the title area are unchanged. Corrected dimensions are 9 cm wide and 6 cm tall.
- Verified the PNG print density, PDF placement and QR target https://domi.aguasiquique.cl/ in the PNG and PDF renders from 96 to 600 dpi. Physical printing remains unverified.

## 2026-12-23 — Optional support panel for Palape
- Added a separate first-visit choice, visible sharing state and same-origin owner console at `/soporte`. Diagnostics and the optional shared album use separate payloads. Once enabled, labeled saves share new fitted backgrounds or saved screens without a second prompt. A separate preview sends existing screens. Stop deletes the browser's records and leaves local saves untouched.
- Challenge: a static site cannot safely hold database credentials → serve the same web files and API from one Node service, configured with an external PostgreSQL URL and a separate panel password. Standalone hosting and incomplete configuration preserve the normal editor. See `web/README.md`.
- Challenge: the ESP32 returns settings and slot identifiers without custom pixels → show the layout on connection and use only locally available art for shared previews. WebKit rejected the initial origin check with a no-referrer policy → keep same-origin referrers and test both browsers.
- Verified 90 tests with PostgreSQL 18, Chrome and WebKit against simulated Bluetooth, cookie isolation, withdrawal, photo previews, animated loops, guide and firmware file delivery, and persistence after recreating the web container. No production migration or device writes.

## 2026-12-23 — Self-contained web deployment
- Challenge: the host detects the build at the configured source directory and cannot use files above it → moved the Dockerfile, Node service, owner page, environment example, package lock, tests and deployment guide inside `web/`. The root package only delegates to the web test suite.
- Keep `index.html` and `soporte.html` together and serve the latter at `/soporte`. The Node file handler restricts public paths. Docker excludes tests, local environment files and development metadata. The previous domain and firmware paths are unchanged.
- Verified all 78 project tests and 13 web tests, a web-only Docker build, PostgreSQL persistence across container recreation, and the consent, sharing and deletion flows in Chrome and WebKit with simulated Bluetooth. No production deployment.

## 2026-12-23 — Drop consent UI, self-monitoring only
- The owner stated the clip has one user (himself, also the panel owner) and asked to remove the support panel's consent dialog, the "Privacidad" on-page control, the "share with Palape" wording on save/upload buttons, and the 30-day history retention. The note above calling this "a gift for the user's friend Domi" is confirmed stale; left as is per the owner.
- Challenge: the previous share-intent check gated on the button's own text containing "compartir" → removing that wording would have silently broken sharing. Dropped the text check; `library()` mode alone now gates it.
- `web/support-consent.js` auto-enables diagnostics+gallery on first visit and renders no DOM. Deleted `web/support.css` (its banner/dialog rules had nothing left to style). Withdrawal/deletion now go through `POST /ayuda/stop`/`clear` or directly in PostgreSQL, not an on-page button. `web/server/store.cjs` keeps events/shares indefinitely; only the 180-day browser grant cookie still expires.
- Verified all 78 project tests and 13 web tests (PostgreSQL via Docker) pass after updating the affected assertions.

## 2026-12-23 — Remove /ayuda/stop and /ayuda/clear
- Follow-up to the entry above: owner asked to delete the withdrawal (`stop`) and gallery-deletion (`clear`) routes entirely, confirming he'll delete rows in PostgreSQL directly instead.
- Removed `store.cjs`'s `stop`/`clear`, `server.cjs`'s matching branches, and the now-dead client machinery that only existed to call them: `support.js`'s `stop`, `clear`, `snapshot` (unused once the consent UI's preview screen was gone) and the `pending` mode (a retry state for a `stop` that no longer exists). A 409 "already granted" conflict now just surfaces an error instead of attempting self-repair via `stop`.
- Current state of the support panel: no consent dialog, no on-page control, no API withdrawal route, indefinite history. The only way to stop or delete a browser's data is a direct `DELETE` on `domi_support.grants` (cascades to `events`/`shares`).
- Also reworded the three remaining error-path toasts that still said "Palape"/"compartir" (`support-data.js`'s `screen()` guard, `support.js`'s network-failure and sync-failure toasts) to generic text. No file loaded by `index.html` mentions Palape or sharing anymore; only `panel.js` (served solely at `/soporte`) does.
- Verified all 78 project tests and 13 web tests pass after rewriting the affected assertions.

## 2026-12-23 — Environment-only web startup
- The optional file warning obscured an independent setup failure. Reproduced the generic error with a trailing slash in PUBLIC_ORIGIN. Normalize the root slash, load local defaults only when available and report specific validation failures without exposing values. Keep the existing password bounds and origin checks.
- Verified pnpm start without .env against disposable PostgreSQL and all 93 tests. The deployed configuration and exact production failure remain unverified.

## 2026-12-23 — Proxy connectivity
- Traefik routed the public request to the expected HTTP port 8080 but returned 502. Reproduced a refused connection from a second Docker container when starting Node without HOST. Default to all IPv4 interfaces in Docker or production, honor explicit HOST and log the actual socket.
- The same isolated container probe returned HTTP 200 after the change. Production binding remains unverified pending redeployment.

## 2026-12-24 — Support session recovery
- Rejected visits previously displayed a permission expiry warning for both 401 and 403 and permanently stored off. Pause the affected session, distinguish invalid cookies from forbidden requests and allow manual reconnection through Settings. Confirm server scope before resuming and never replay missed saves.
- Verified 96 tests and a local Chromium session with disposable PostgreSQL, stale local state and no cookie. The deployed site served the earlier client. No production writes.

## 2026-12-24 — Automatic recovery after database replacement
- Supersedes manual reconnection. A stale cookie after a database reset caused 401. Cancel concurrent requests, register once using the saved scope, verify the new cookie and retry only the rejected diagnostic event. Never replay media, escalate scope or renew on 403. Existing off states remain off. Deleting a grant removes its rows but an active browser can register again.
- All 97 tests passed. Chromium retained the old cookie while a local server switched to a fresh disposable PostgreSQL database. Observed event 401, enable 200, permission 200, event 200, then a single successful event on reload. No production writes.

## 2026-12-24 — First-visit support preference
- An interrupted first registration persisted the temporary off value. Store library immediately for a new browser and preserve existing off and tech preferences. Activation still requires server authorization.
- All 98 tests passed. Local Chromium with disposable PostgreSQL retained library through a simulated 503, kept uploads inactive and recovered on reload. Replacing the database also renewed the cookie successfully.

## 2026-12-24 — Library-only support client
- Supersedes the first-visit default. Removed withLibrary and the separate support-consent.js wrapper. Startup normalizes legacy local values to library, verifies server scope before use and runs independently of the guide. Restricted server grants remain restricted.
- All 97 tests passed. Local Chromium opened the guide during a stalled registration, normalized off, tech and expired-tech, and recovered against a new disposable PostgreSQL database. No production deployment.

## 2026-12-24 — Cookie-only support startup
- Removed the redundant local mode, storage listeners and public library getter. The server verifies the cookie on every startup. Only a missing or stale grant triggers registration for diagnostics and gallery access. Old local values are ignored.
- All 97 tests passed. Chromium opened the guide during pending registration, left legacy storage untouched and recovered automatically after switching to a fresh PostgreSQL database. No production changes.

## 2026-12-24 — Recover after transient support rejection
- Removed disable() and its calls. Session identity invalidates pending saves. After a forbidden request, the next metric rechecks permission. A failed check or rejected retry applies a 30-second cooldown. Registration still requires a 401. Never replay media.
- All 98 tests passed. Local Chromium recovered after an intercepted 403 without reloading or registering, then renewed its stale cookie after a disposable PostgreSQL database swap. No production changes.

## 2026-12-24 — Support gallery quota
- Raised both serialized gallery quotas to 50 GB (50,000,000,000 bytes). The old integer casts caused PostgreSQL 22003 and HTTP 500 above 2 GiB. Compare bigint sums inside the existing locked transaction. No schema migration.
- All 99 tests passed. Disposable PostgreSQL with synthetic byte counts accepted the exact cap, rejected a one-byte excess and serialized competing uploads across browsers. No production deployment or disk allocation.

## 2026-12-24 — Gallery deletions and clip action history
- The generic save event hid the reason for a save. Add an allowlisted action and the count of unused backgrounds absent from the confirmed device response. Distinguish browser GIF and static background deletions after successful removal. Reuse the existing JSONB event store and owner activity feed without names, content or duplicate save events.
- All 103 tests passed. Chromium and disposable PostgreSQL verified cancellation, a real browser gallery deletion and a simulated clip event in the panel. Simulated BLE tests covered confirmed and cancelled removal. No physical clip or production changes.

## 2026-12-24 — Named deletion snapshots
- The owner requested identifiable deletion records with a short disclosure in the existing dialog. Gallery deletion, message removal and device pruning now send named clip-format snapshots after completion, or references for inaccessible content. The gallery-authorized send transaction creates the snapshot and its linked owner activity atomically. Generic telemetry remains content-free. Existing records cannot be backfilled.
- All 105 tests passed. Chromium against disposable PostgreSQL verified the notice, cancellation, a single named gallery deletion and opening the matching preview in the owner panel. Device removal and message payloads were tested with simulated data. No physical clip or deployment.

## 2026-12-24 — Mandatory backup before deletion
- Removed both deletion backup error toasts. Keep a single retention line in the existing confirmation, without an opt-out. Await a committed backup ID before modifying IndexedDB or the clip. Confirm the actual removal separately using a browser-bound idempotent receipt. Unconfirmed copies remain labeled as preliminary backups.
- All 106 tests passed. Chromium against disposable PostgreSQL verified cancellation, rejected upload (simulated HTTP 503, original intact, no toast), successful retry, linked activity and preview. No physical clip or deployment.

## 2026-12-24 — Restore message deletion confirmation
- Replaced the removed confirmDeletion helper with D.ask in main.js. Keep the retention sentence for persistent message deletions. Updated index.html hashes for api.js, backgrounds.js and main.js without changing the owner's gallery handler.
- All 106 tests passed. Chromium verified cancelling gallery deletion and cancelling and completing trial message deletion. Physical clip not tested.

## 2026-12-24 — Support error-path review
- Removed obsolete warning state and refreshed main.js and support.js asset hashes. Denials during either backup or completion could leave the session valid. Invalidate pending work consistently without replaying content. The current deletion prompt lacks the previous retention disclosure.
- All 108 tests passed. Local Chromium with a simulated 403 preserved the gallery original. Verified cancellation for a gallery item and trial message. No device writes or deployment.

## 2026-12-24 — Named gallery uploads
- The upload path sent only fitted bytes and an unrelated metric. Use the saved editable gallery name and ID, explain sharing beside the button, and insert the named share and linked activity atomically. Open its exact preview from either panel list. Old records lack names and use their original fallback labels.
- All 110 tests passed. Local Chromium and disposable PostgreSQL verified a renamed PNG and a four-frame GIF, one activity per upload, matching gallery names, preview IDs, size and timing. No production changes.

## 2026-12-24 — Restore gallery button label
- Missing idle text left the gallery button empty on mount and stuck on progress after decoding or saving. Set the idle label in resetUpload, retain the inline sharing description and refresh the draw.js cache hash.
- All 111 tests passed. Local Chromium and disposable PostgreSQL verified the button before and after PNG and GIF saves and both owner previews. No production deployment.

## 2026-12-24 — Gallery copy
- Removed the technical clip transfer hint below the gallery button and refreshed the draw.js hash. The button label and transfer behavior remain unchanged. All 111 tests passed locally.

## 2026-12-24 — Remove the display protector from the clip guide
- The green tab in the reference photos belonged to the disposable screen film. Removed its single mesh from `tools/guide/model.mjs`, regenerated all six videos and posters with the existing exporter and refreshed the web cache keys. The printed cards and firmware were left unchanged.
- Challenge: H.264 compression can change pixels away from a small edit. Reproduced the previous twelve files byte for byte, then compared the new encoder inputs against the original model with only the tab hidden. All 1,200 frames and six posters matched exactly. A separate render with the tab shadow disabled explained the longer shadow in eleven frames of the clamp rotation.
- Verified identical frame timestamps, durations, 1120 × 672 resolution and 24 fps. All 111 tests passed. Local Chrome loaded each poster, played and sought through all six videos at 390 and 1366 px. No deployment.
