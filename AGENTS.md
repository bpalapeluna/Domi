# Rocco variants

These rules apply **every time** the owner requests a variation of Rocco, including Christmas and other seasonal editions.

- **Always preserve the original files byte for byte.** Never edit, replace, rename, delete, move or regenerate them for a variant. This includes `tools/pixelart/rocco_art.py`, `tools/pixelart/rocco_sprites.py`, `assets/rocco/**`, `src/rocco_sprites.h`, `src/pet*` and `web/rocco.png`.
- **Create new files for the variation. Change only what the owner requested.** Keep each edition separate from the original and every other edition. Use a dedicated directory under `src/variants/` and a separate preview directory under `assets/`. Never run an exporter that writes to the originals.
- **One edition per firmware.** A variant replaces every edition-specific file sent to the device. Keep the original Rocco files in the repository only. Never ship the original sprite bank, renderer, scenery, a fallback copy, or any other edition alongside a variant. Select the edition at build time. No calendar, runtime selector or extra asset upload. Share unchanged gameplay and device code once.
- Use the original sprites as read-only inputs on the development machine. Bake hand-authored pixel layers into new frames before compilation. Preserve Rocco's face, fur, proportions, expressions and movement wherever the request does not require a change. Introduce new animation only for a requested interaction and base it on the original poses.
- Preserve the controls, care rules, saves, status panel, other modes and unrelated artwork. Limit integration to selecting the variant, its tests, documentation and requested release artifacts.
- Before starting, record the original file hashes, including any existing local edits. Afterward, compare the hashes and file list with that baseline, check all poses and both horizontal directions, and run `pnpm test` and the firmware build. Never restore over user changes.
- Inspect the link map and the actual OTA image before delivery. Verify the selected edition is present, all other editions are excluded and the image fits both OTA slots.
