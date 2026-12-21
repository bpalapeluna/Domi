# TODO

[blocked] high: Rocco firmware 2.1.0 compiled. Care rules, both layouts and simulated controls passed. No USB serial board detected. Upload to the classic T-Display, verify physical buttons, NVS after power off and BLE, then obtain user confirmation [src/pet*, src/power.cpp, src/main.cpp, test/pet*]

[] high: Rocco redraw from three puppy references awaits user review. All eight states exported, 26 frames checked against the packed RGB565 data. Integrated in the local pet mode [tools/pixelart/, assets/rocco/, src/rocco_sprites.h]

[] high: Rename Rocco assets, replace embedded HTTP with external Web Bluetooth editor, browser simulation and build passed, awaiting real BLE test and user confirmation [web/, src/ble*, platformio.ini]

[] medium: 3D Christmas tree background `bg: "xmas"` (1 px point cloud, portrait 135x240, 12 s build, continuous rotation: snow → tree → trunk → ornaments/garland → lights → presents). Points precomputed in flash (no RAM buffers: heap largest ~47 KB). [tools/xmas/gen_xmas.py → src/xmas_points.h + christmas_tree/xmas_points.js; src/xmas.cpp; src/effects.cpp; src/config.h Bg::Xmas; src/config_json.cpp BGS; web/editor.js; web/main.js preset; browser preview christmas_tree/index.html]

[] medium: Verify on hardware over time: fps of heavy effects (fire, plasma), battery % calibration, BLE range [src/effects.cpp, src/power.cpp]
[] high: Verify on hardware: left tap selects care or advances playlist, right tap confirms or returns to Rocco, right hold 2 s = power off (backlight fully dark), hold 1 s to wake, short tap must NOT wake; measure sleep current [src/power.cpp, src/sleep.cpp]

## Recently completed
- [done] 2026-12-11 high: Hair-clip firmware + phone web UI [platformio.ini, partitions.csv, src/*, web/*; contract in docs/architecture.md]
- [done] 2026-12-11 high: Image backgrounds black → flash-partition mmap images; web slowness from low heap fixed [src/images.cpp, src/web_image.cpp]
