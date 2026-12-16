# Decisions

## 2026-12-11 — Wi-Fi AP + captive portal for phone control
- Options: BLE + Web Bluetooth, BLE + native app, Wi-Fi AP + web UI.
- Chosen: Wi-Fi AP. Works on iOS (no Web Bluetooth in Safari) and Android, no app install. Cost: higher power draw → AP auto-off timeout + button to re-enable.

## 2026-12-11 — LovyanGFX over TFT_eSPI
- TFT_eSPI needs header/build-flag setup and has friction with Arduino core 3.x; LovyanGFX configures in code, ships many fonts, fast sprites.

## 2026-12-11 — UI embedded in firmware (embed_txtfiles), not LittleFS
- One `pio run -t upload` flashes everything; LittleFS stays free for config and images.

## 2026-12-11 — Live preview on the real device
- Editor posts `/api/preview` (debounced). No JS simulation of the display (would duplicate renderer logic). See backlog.

## 2026-12-13 — Static editor and BLE (supersedes embedded HTTP and AP)
- Keep the renderer and normalized playlist on the clip for autonomous playback. Serve web/ independently over HTTPS. Safari on iOS loses direct control. A native app and a second radio stack were rejected to keep deployment and memory use small.
- Pin NimBLE-Arduino, advertise on physical request, serialize GATT writes through the main loop so flash mappings and player state have one owner. Keep the existing partition layout to protect installed playlists. Stage new photos under unique names and reclaim unused slots after successful saves. Browser drafts stay in the tab.
