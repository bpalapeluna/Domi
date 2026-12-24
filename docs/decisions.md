# Decisions

## 2026-12-24 — Identified deletion history
- Disclose the retained copy in the existing confirmation. Use the gallery-authorized send route for deletion details. Require a committed backup before deletion, then confirm completion separately. Keep unconfirmed backups distinguishable from completed deletions. Bind receipts to the original browser and make confirmation idempotent. Keep the event-only API free of names and payloads. No schema migration or lookup by approximate timestamps.

## 2026-12-24 — Single support mode for the owner’s browser
- Keep startup in `web/support.js` and remove the separate first-visit wrapper. The editor always requests library access, including on recovery. Remove the local mode selector and use the server-verified cookie as the only source of session authorization. Keep server checks for older clients and limited grants. Launch the guide independently of the support network requests.

## 2026-12-23 — Drop the consent screen; self-monitoring, indefinite history
- The owner confirmed they are both the visitor (Domi) and the panel owner (Palape): no other person uses the clip or is monitored. The separate first-visit consent dialog, the "share with Palape" wording on buttons and the decline option served no purpose for a single self-administered device.
- Enable diagnostics and the gallery automatically on first visit, with no dialog. Drop the "Añadir y compartir con Palape" / "Guardar y compartir" button labels and the post-upload "se compartió" notices; buttons read the same as before support existed. Removed the unused `decline` action and the button-text intent guard it required.
- Removed the on-page "Privacidad" control too (`web/support-consent.js` is now a silent auto-enable with no DOM, `web/support.css` deleted): the owner withdraws or deletes by editing the PostgreSQL rows directly instead. `support-consent.js` keeps only the mount/display interface `web/support.js` calls.
- Made event and share history indefinite instead of a 30-day cutoff (`web/server/store.cjs`); only the 180-day browser grant cookie still expires. If this is ever shared with someone else, reintroduce consent, a visible control and a retention limit first.

## 2026-12-23 — Deploy the web directory independently
- The hosting service discovers the build recipe inside the configured web directory. A project-root build would require changing that deployment. Keep the editor and console side by side and put the Node backend, dependency lock, tests and Dockerfile in the same self-contained directory.
- Use `web/` as the entire Docker build context. Copy only the public assets and server modules into the runtime. Restrict HTTP delivery to explicit public routes. Keep database credentials in runtime environment variables. The repository-level test command delegates to the independent web suite.

## 2026-12-23 — Optional support for the gift
- The gift is already in use and its public URL does not identify the visitor. Keep support optional and name Palape in a separate first-visit decision. Declining preserves the whole editor. Make sharing visible and reversible, with server-side deletion.
- Use two different contracts. A remembered choice enables only enumerated technical events and device metrics. A separate opt-in enables explicitly labeled shared saves for new screens and prepared backgrounds. Previously saved screens require the user to send a snapshot. Ignore draft edits and file selection. Retain history for up to 30 days. The clip exposes playlist settings but cannot return custom pixel data over BLE.
- Serve the existing site and a private panel from one Node service. The owner will provision PostgreSQL separately and set server environment variables. Use a private schema, transactional quota checks and the pinned Postgres.js client. Keep secrets outside the web root. Static hosting and an unconfigured service continue to serve the editor without support. Never expose database credentials to the browser.

## 2026-12-22 — Exact GIF backgrounds beside JPEG frames (DGA2)
- Context: on the clip, black backgrounds showed green dots and cut-out characters had a JPEG halo. The LovyanGFX decoder adds a Bayer offset of up to 5 to luma, which RGB565 turns into pure green on a quarter of black pixels.
- Options: patch the pinned library, switch to a lossless palette codec, or keep JPEG and store the flat background separately. A palette codec would not hold photographic loops in 64 KiB, and patching the library alone leaves the halo.
- Decision: keep the decoder and slot layout. Share the repeated JPEG headers, spend the recovered bytes on quality and add a full-resolution lossless mask painted after decoding. No new RAM buffer.
- Consequence: new GIFs require firmware 2.3.1. Stored DGA1 loops still play and gain true black, but the halo is baked into them until the original GIF is uploaded again.

## 2026-12-22 — Persistent browser gallery
- Domi wants to keep every background she adds and send only the ones used by saved messages. Use IndexedDB for binary data under the gift origin. The examples and the connected editor share explicit gallery additions. Keep example messages and settings isolated, and reset the unsaved canvas when switching modes.
- Store the prepared bytes once so a background can return to the clip without the original file. Rebuild the GIF preview from the stored sequence. Give new backgrounds a stable unique identifier separate from the display name to avoid matching unrelated images on another phone.
- Leave the firmware and transfer protocol unchanged. Pruning unused clip slots never removes a browser record. Local removal requires an explicit action, and storage errors must be visible.

## 2026-12-22 — Animated GIFs as offline message backgrounds
- Keep one image slot per animation, the existing playlist, power behavior and flash layout. The browser composites GIF frames locally, preserves frame timing and adapts baseline JPEG size and sampling to the slot. The screen loops with message elapsed time, independent of text motion or the phone. Reuse LovyanGFX and avoid a second full-size framebuffer.
- Advertise support explicitly. Use a distinct upload command and slot tag so older receivers cannot accept animation bytes as pixels. Check the mapped payload before committing the slot and again on load. Keep old photos and factory images byte-compatible.
- Publish a signed update through the usual GitHub deployment. Installation stays an explicit Bluetooth action. Do not flash via USB.

## 2026-12-22 — Guided connection and editing
- Show the button travel, contact time and release with an articulated fingertip in the offline render. Use a profile on each side of the head to explain why the clamp moves independently of the display. Remove the separate fastening lesson.
- Share one explicit [device request](https://developer.chrome.com/docs/capabilities/bluetooth) between the final step and ordinary pairing. Keep errors in the initiating dialog for retry. Offer a link to resume on a compatible browser if discovery is unavailable. Keep the local examples independent.
- Start an inline walkthrough only after the session has loaded successfully. Reuse the real tab navigation and track completion separately from the film guide. Never send changes or open a draft on behalf of the viewer.

## 2026-12-22 — First visit and physical clip instructions
- Keep the current gift, letter and editor. Show the existing help dialog automatically until dismissed in this browser. Store one local flag and make every chapter available again from the question mark. No identity, Bluetooth or account is needed to watch.
- Render the 3D scenes offline from an editable model using the owner's photos as visual references. Ship only a poster and a short silent H.264 file per step. Load the selected step on demand. Keep the written directions available when motion is disabled or media fails. This avoids WebGL requirements on the recipient's phone and keeps the photos private.
- Keep the circuit board and battery rigidly joined. Only the metal clip rotates by half a turn, around the detachable fastener. Use the same URL for the QR and printed fallback. Keep print assets outside the hosted web directory and leave the firmware and game artwork untouched.


## 2026-12-21 — First-boot postcard images
- A clean clip has no browser or stored artwork. Generate compressed RGB565 runs from the two web drawings and expand them in 960-byte blocks at initialization. This keeps the usual renderer, backup format, BLE upload path and image cleanup rules. The two initial drawings occupy two of 15 slots and can be removed normally.
- Keep typed C++ message defaults and test all fields against the actual web trial. Install missing images before committing a new configuration. A valid existing playlist always wins. OTA trial boots are read-only for factory initialization.

## 2026-12-21 — Illustrated messages in Ideas
- Use the clip's supported image background with an independent, editable text layer. A web-only illustration would disappear when saved. Flattening captions into the drawing would prevent changes and stop the time, date and battery fields from updating.
- Render art locally on a pixel grid, using the original Rocco sheet read-only. Keep built-in backgrounds separate from the user's photo map. Use stable, versioned names to reuse an existing slot and reconstruct the preview after reconnect or backup import. Change the version if the drawing changes.
- Browsing, opening and discarding a new illustration should not transfer pixels. Save via the existing photo encoder and slot checks. The rotating holiday tree remains a native effect.

## 2026-12-21 — A gift that can open without a clip
- Keep the static editor, real GATT transport, firmware and original pixel art. Draw a responsive landscape in browser coordinates and reuse the idle and happy frames directly from a copy of the original sprite sheet. A fixed illustration would lose the edges or crowd the controls on a phone.
- Make the letter and local trial available without Bluetooth. Keep trial edits and photos in a separate, temporary workspace. Only an explicit connection can initiate device discovery. A local draft must never replace a real playlist on connection or trigger an update check.
- Keep typography and art on the same host. Use native modal dialogs for help and confirmations and keep the editor, tabs and keyboard focus in sync with the active view.

## 2026-12-21 — Rest during Messages and deep sleep
- The owner wants slower hunger, rest and stable health during both absences. The original game paused in both modes. Applying active decay overnight would empty the initial food bar in 40 minutes. Count half-hour intervals separately from the active minute and keep explicit naps at their usual pace.
- Reuse the original game model, version 1 save, controls and renderers. The original controller is part of the protected file set, so select one shared controller through PlatformIO and exclude the archived `src/pet.cpp` in every edition. Keep the model and controller on the main loop.
- Use unsigned uptime in Messages. The phone can set the system clock over BLE at any point while awake. Take the RTC time only at shutdown and the next accepted deep-sleep wake. Retain a checked 24-byte snapshot in RTC slow memory, including the partial interval. This costs retention current but avoids periodic CPU wakeups, extra flash writes during sleep and dependence on a synchronized calendar. Measure board current and clock drift on hardware.
- Commit changed needs and nap progress straight to the existing NVS key. A cold boot loads that key without estimating time without power. The incomplete half hour is volatile across cold boots and software restarts. Retry write failures, protect unreadable records and keep the existing on-screen warning.

## 2026-12-21 — Reduce BLE round trips during updates
- Chrome on macOS took about 20 minutes to reach 85% for the owner. The previous uploader latched the first ATT budget and awaited a response per packet. Only two of 261 aligned blocks matched across 2.2.0 and 2.2.1, so skipping identical blocks at fixed offsets would have saved little.
- Recheck the payload budget before the transfer. Use bounded writes without response only if the platform, GATT characteristic and authenticated update session support them. Serialize browser operations, keep acknowledged checkpoints and commit each block only after offset, length and CRC checks. Retry only an uncommitted block, reduce burst size and fall back to the existing path. Keep signature, final image readback and rollback checks unchanged.
- The currently running receiver determines capability. Old clips need one compatible transfer or USB installation before they can receive bursts. Measure actual confirmed bytes and elapsed time in the editor. Simulated operation counts do not predict the radio's throughput.

## 2026-12-21 — Isolate Rocco editions
- The owner requires every variant to preserve all of the original Rocco files. Keep the base model, controls, palette, frames and artwork exporters intact. Use a separate renderer selected by the PlatformIO source filter. Editing the original renderer or rewriting generated sprites could mix seasons and break the baseline.
- The owner distributes editions as firmware releases. Precompose each holiday tile on the development machine, crop transparent row margins and compile exactly one sprite bank. Exclude all other renderers and banks. A date switch would retain extra assets in flash and require a reliable clock.
- Put the small, unchanged status panel in the variant copy. Test its output against the original so future editions do not silently change controls or meter behavior. Use the existing canvas.
- Only Play should trigger the snowman. Both Heal and Play report Happy, and the user can move the menu while the reaction is running. Identify the original Play interval using elapsed plus remaining reaction time and protect that coupling with a test against the unmodified game model.

## 2026-12-20 — Signed updates from the existing static deployment
- The owner publishes the web directory through a GitHub push. Generate a signed manifest and application image locally in that directory. Keep the private key outside the checkout, pin the public key on the clip and retain the static HTTPS deployment. No upload service, hosted signing key or second radio is needed.
- Split the old app range into two aligned OTA slots. Keep all data offsets and cap both directions at the smaller slot. Install the new partition table and receiver over USB once. Write only the inactive slot, verify its digest and application image before boot selection, then defer rollback confirmation until startup checks pass.
- Reuse acknowledged BLE writes. Frame firmware in bounded blocks with absolute offsets and require acknowledgments between blocks. The main loop owns the OTA handle. Avoid queuing editor commands inside an update and verify the installed version on reconnect.
- The distributed binary now includes the compact font subsets. Publish their editable header and original notices alongside it. The build still generates its own header from LovyanGFX. This supersedes the earlier exclusion of generated font files from Git for the public release directory.

## 2026-12-20 — Landscape output and compact fonts
- The clip is always worn horizontally. Keep rotations 1 and 3 for the two horizontal directions, normalize all other inputs to 1, and reuse the 240×135 frame buffer across flips. Resolve old settings at the JSON boundary so boot, wake, BLE and restored backups agree. Preserve image slots and keep photo editing independent of panel rotation.
- Three large LovyanGFX fonts occupy 1,271,705 bytes. Dropping styles would change saved playlists. Generate Latin-1 subsets from the pinned library during the build, keep the existing font IDs and use the same compact pixel font for Rocco and messages. Omit the other scripts and warn about unsupported text in the editor. Keep generated data out of Git and leave the library untouched.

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

## 2026-12-16 — Local pet mode
- The two buttons already handle playlist navigation, BLE discovery and shutdown. Route taps by mode and keep both holds available. Explicit remote playback takes the display back to the playlist. The user requested Rocco on every boot, so the save record excludes display mode.
- Use a portable game model and the existing display canvas. Read the indexed tiles directly from flash to avoid another frame buffer.
- Store a small versioned record in NVS separately from playlist JSON. Editor saves cannot overwrite game progress. Advance needs only during play, since the device has no guaranteed wall clock after shutdown.
