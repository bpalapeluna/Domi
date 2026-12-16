# TODO

[WIP] high: Rename Rocco assets, replace embedded HTTP with external Web Bluetooth editor, browser simulation and build passed, awaiting real BLE test and user confirmation [web/, src/ble*, platformio.ini]

[] medium: 3D Christmas tree background `bg: "xmas"` (1 px point cloud, portrait 135x240, 12 s build, continuous rotation: snow → tree → trunk → ornaments/garland → lights → presents). Points precomputed in flash (no RAM buffers: heap largest ~47 KB). [tools/xmas/gen_xmas.py → src/xmas_points.h + christmas_tree/xmas_points.js; src/xmas.cpp; src/effects.cpp; src/config.h Bg::Xmas; src/config_json.cpp BGS; web/editor.js; web/main.js preset; browser preview christmas_tree/index.html]

[] medium: Dog pet sprites — awaiting user review of the art (sleep pose weakest) [tools/pixelart/rocco_sprites.py, assets/rocco/, src/rocco_sprites.h]
[] medium: Tamagotchi pet mode in firmware (stats, state machine, draw ROCCO_ANIMS at 4x) — not started, needs user go-ahead

[] medium: Verify on hardware over time: fps of heavy effects (fire, plasma), battery % calibration, BLE range [src/effects.cpp, src/power.cpp]
[] high: Verify on hardware: left short = next; right hold 2 s = power off (backlight fully dark), hold 1 s to wake, short tap must NOT wake; measure sleep current [src/power.cpp, src/sleep.cpp]

## Recently completed
- [done] 2026-12-11 high: Hair-clip firmware + phone web UI [platformio.ini, partitions.csv, src/*, web/*; contract in docs/architecture.md]
- [done] 2026-12-11 high: Image backgrounds black → flash-partition mmap images; web slowness from low heap fixed [src/images.cpp, src/web_image.cpp]
