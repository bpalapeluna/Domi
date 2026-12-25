# TODO

[WIP] high: Await owner review of the independent web deployment and private panel. Use web/ as the entire source directory. Set PostgreSQL and panel credentials in the hosting environment. Public editor reachable again. Verify the 50 GB per-browser and shared quotas on redeployment and confirm storage capacity. Verify automatic recovery after transient permission failures without reloading the editor. The client ignores legacy storage values and launches the guide independently. Chromium recovered across two disposable databases with the same browser profile. Review the missing retention disclosure before use by others and check named previews on physical hardware. Verify mandatory backup receipts on physical hardware. Check named uploads from Activity and the gallery after deployment. Verified gallery button resets in Chromium, 82 project tests, 29 web tests, Docker recreation and simulated GATT in Chrome and WebKit. Production deployment remains pending. [web/Dockerfile, web/.env.example, web/server/, web/test/, web/README.md]

[] high: Await owner review of the 90 × 60 mm pixel-art box label with the title removed. Use this single label in place of the printed guide cards. The PNG and five A4 raster tests decoded to the gift homepage. Check the physical print at actual size. [output/imagegen/domi-box-90x60.png, output/pdf/domi-box-a4.pdf]

[] high: Await owner review of cleaner GIFs on the physical clip. Publish `web/` with signed 2.3.1, update over Bluetooth, upload the original cut-out GIF again and check true black, no halo and smooth playback. Rendered locally with the real decoder: 0 green pixels of 194,400, previously 46,656. [src/animation.h, src/images.cpp, web/mask.js, web/animation.js, web/firmware/, test/gif.test.cjs]

[] high: Await owner review of the local gallery. Confirm ten backgrounds remain after reopening the same phone browser and only the two referenced by saved messages occupy the clip. Chrome and WebKit passed the simulated GATT workflow, including an animated GIF, replacement, reuse, local deletion and blocked storage. All 75 tests passed. [web/gallery.js, web/backgrounds.js, web/draw.js, web/animation.js, web/api.js, web/trial.js, test/gallery.test.cjs]

[] high: Await owner review of GIF playback and the editor tour. Signed 2.3.0 for installation by Bluetooth only. Verify a freshly uploaded GIF, text overlay, playback after disconnect and persistence on the physical clip. Local checks include 70 tests, Chrome and WebKit motion, firmware JPEG decoding and simulated BLE and update recovery. [web/gif.js, web/animation.js, web/draw.js, web/tour.js, src/animation.h, src/images.cpp, web/firmware/, test/gif.test.cjs]

[] high: Await owner review of the six first-visit videos without the green protective tab and the four-step editor tour. All 1,200 source frames and six posters matched the original model with only the tab hidden. Checked the new videos in local Chrome at 390 and 1366 px and ran 111 tests. Verify the new media after deployment, clamp orientation and Bluetooth on the clip. The archived Christmas cards retain their previous illustrations. [tools/guide/model.mjs, web/guide/, web/guide.js, web/index.html, web/tour.js, test/guide.test.cjs, output/pdf/]

[] high: Await owner review of 2.2.5 with battery and rainy afternoon as the only initial messages. Confirm the clean USB boot, real percentage and persistence after editing on hardware. Verified 56 tests, Chrome pixels, interrupted initialization and separate USB and OTA images locally [src/config_store.cpp, src/config_defaults.cpp, src/factory_images.cpp, web/trial.js, test/gift.test.cjs, test/factory_images.test.cjs]

[] high: Await owner review of the illustrated album with only the cherry postcard replaced by Rocco's high five. Confirm the full gift, letter, pairing, caption placement and photo display on the physical clip. Browser checks covered 11 viewport sizes, separate trial storage and all postcard transfers via simulated GATT [web/postcards.js, web/postcard-scenes.js, web/preview.js, web/editor.js, web/api.js, test/postcards.test.cjs]

[] high: Rocco 2.2.4 signed locally. All 47 release tests passed, including recovery, accidental wakes and quiet time in Messages. On the T-Display verify the old save, an immediate care restart, a short wake tap and an overnight sleep. Compare the internal clock and sleep current with the prior build. Await owner confirmation [src/rocco_runtime.*, src/rocco_storage.*, src/sleep.cpp, test/rocco_runtime.test.cjs, web/firmware/]

[] high: Photo import now works under the deployed image policy in Chrome with native and fallback decoding. Await owner confirmation in Dia on macOS after reloading the editor [web/draw.js, web/index.html, test/photos.test.cjs]

[] high: Signed 2.2.2 ready after the owner observed 85% at 20 minutes on Chrome for macOS. 36 tests, simulated Chrome transfers and C++ packet replay passed. Pending GitHub publication and physical timing of the next transfer with the 2.2.2 receiver. Record the mode shown by the editor, actual kB/s and elapsed time before user confirmation [web/ble.js, web/updates.js, src/ble.cpp, src/ota.cpp, test/ota*]

[] high: Christmas 2.2.1 prepared. All 21 original file hashes match, the application contains all 29 holiday tiles and no base tiles. 27 tests and a simulated Chrome update from 2.2.0 passed. Await owner review and physical verification of snowball timing and the display on the T-Display [AGENTS.md, src/variants/christmas/, test/rocco_christmas*, assets/rocco_christmas/, web/firmware/]

[] high: Signed 2.2.0 introduced OTA. 23 tests passed, including inactive-slot failure handling. Rehearsed 2.2.1 in an isolated checkout and checked both versions in Chrome with simulated GATT. Verify a real BLE update in both slot directions, interrupted writes, rollback and retained messages, images and Rocco progress before user confirmation [partitions.csv, tools/release.cjs, src/ota*, web/firmware/, web/updates.js, docs/architecture.md]

[] high: Landscape-only firmware, bottom select and top confirm hints, compact fonts and packaged editor ready for user review. Before OTA, clean build used 35.3% app flash. Simulated rendering and old backup checks passed. Verify both horizontal directions and accented messages on hardware [src/landscape.h, src/pet_render.cpp, src/config_json.cpp, web/, tools/latin_fonts.py, platformio.ini]

[blocked] high: Rocco firmware 2.1.0 compiled. Care rules and simulated controls passed. A generic USB serial port appeared, but the board is unconfirmed. Identify the classic T-Display before flashing, verify physical buttons, NVS after power off and BLE, then obtain user confirmation [src/pet*, src/power.cpp, src/main.cpp, test/pet*]

[] high: Rocco redraw from three puppy references awaits user review. All eight states exported, 26 frames checked against the packed RGB565 data. Integrated in the local pet mode [tools/pixelart/, assets/rocco/, src/rocco_sprites.h]

[] high: Rename Rocco assets, replace embedded HTTP with external Web Bluetooth editor, browser simulation and build passed, awaiting real BLE test and user confirmation [web/, src/ble*, platformio.ini]

[] medium: Verify the 240×135 Christmas tree background on hardware. The editor and browser preview use landscape. Points stay in flash, the animation builds for 12 seconds and then rotates continuously [tools/xmas/gen_xmas.py, src/xmas_points.h, src/xmas.cpp, web/editor.js, web/main.js, christmas_tree/index.html]

[] medium: Verify on hardware over time: fps of heavy effects (fire, plasma), battery % calibration, BLE range [src/effects.cpp, src/power.cpp]
[] high: Verify on hardware in default landscape: bottom tap selects care or advances playlist, top tap confirms or returns to Rocco, top hold 2 s = power off (backlight fully dark), hold 1 s to wake, short tap must NOT wake. Measure sleep current [src/power.cpp, src/sleep.cpp]

## Recently completed
- [done] 2026-12-11 high: Hair-clip firmware + phone web UI [platformio.ini, partitions.csv, src/*, web/*; contract in docs/architecture.md]
- [done] 2026-12-11 high: Image backgrounds black → flash-partition mmap images; web slowness from low heap fixed [src/images.cpp, src/web_image.cpp]
