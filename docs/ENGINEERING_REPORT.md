# GULLY RUSH — Final Engineering Report

Date: 2026-12-27

## 1. Features Improved
- **Verified CC0 / Public Domain Real Recorded Audio**: Replaced all 41 synthetic `edge-tts` files in `meme-voices/` with **38 verified CC0 1.0 Universal / Public Domain real studio recordings** (29 reaction/meme clips + 9 real vehicle, combat, and street-market ambience recordings) including the **Wilhelm Scream**, real **Vespa scooter engine**, classic **cartoon boxing punches**, **karate slap impacts**, **sad trombone**, **traffic jam angry horns**, **crash with screams**, **crowd booing / applause / yahoo cheers**, and **Marrakesh street market ambience**. Full provenance saved in `audio/AUDIO_LICENSES.json` and `docs/AUDIO_LICENSING.md`.
- **Upgraded Semi-Realistic Blender 5.2 GLB Models (`8` assets)**: Upgraded `scooter_classic.glb`, `scooter_sport.glb`, `auto_rickshaw.glb`, `parcel_box.glb`, `chappal.glb`, `rocket.glb`, `traffic_cone.glb` with smooth beveled bodywork, torus tires, 5-spoke alloys, brake rotors, telescopic forks, exhaust heat shields, interior auto seats/wiper/spare tire, kraft parcel twine, contoured chappal toe post, plus new **`motorcycle.glb`** traffic model.
- **PBR Material Textures & Lighting/Weather Presets**: Added `1024×1024` asphalt PBR set (diffuse + roughnessMap + bumpMap, soft radial oil/dust wear, hairline cracks, tire-wear polish lines), `512×512` cobblestone alley PBR set, `512×512` weathered Indian plaster/shutter/recessed-window facades, and live **Day / Evening / Night / Monsoon Rain** presets with wet reflective asphalt, streetlamp point lights, volumetric headlamp cones, falling instanced rain streaks, and **Low / Normal / Heavy** traffic density.
- **Lived-In Masala Chowk District**: Added articulated walking sidewalk pedestrians, NW construction site with blinking amber beacon, NE/SW parked scooters & motorcycles, multi-cluster neem/banyan trees, sagging overhead utility cables, rooftop water tanks & satellite dishes, AC units, balcony railings, lower-profile concrete guardrails, and instanced distant city skyline.
- **Believable Decoupled Scooter Physics (`client/src/physics/ScooterPhysics.ts`)**: Added non-linear torque curve, engine braking, nose-dive/squat weight transfer, spring-damper vertical suspension, speed-breaker launches, manual Hop/Jump (`C`), speed-dependent steering, surface-specific friction (`asphalt`, `cobble`, `wet_rain`, `oil_slick`), oil-slick wobble, and solid scooter-to-scooter bump separation.
- **Articulated Character & Combat Animations (`ScooterRiderEntity.ts`)**: Upgraded to rounded-capsule articulated limbs (shoulders, upper/forearms, hands, neck, head, thighs, shins, sneakers), handlebar-coupled arm/head steer, braking lean, boost crouch, drift foot-out, punch anticipation/follow-through, throw arc, parcel pickup reach, hit recoil stagger, tumble fall, and recovery scramble.
- **Hardened Colyseus Multiplayer & Telemetry**: Added room-synced `environment` and `trafficDensity` (`set_environment`), input flood rate limiting, mid-match `update_profile` anti-cheat block, `F3` live FPS/draw-call/surface telemetry overlay, and clean `dispose()` hooks for textures, geometries, and pooled particle materials.

## 2. Bugs Discovered & Fixed
1. **Synthetic TTS in Meme Audio Bank (HIGH)**: Root cause: prototype relied on `edge-tts` synthetic speech and truncated clips. Fixed by removing TTS clips and installing 38 verified CC0/PD real studio recordings with full license tracking.
2. **Alley-Road Z-Overlap Rectangle (HIGH)**: Visually caught in `final_step_36.png`. Root cause: alley planes extended `56m` across main asphalt lanes. Fixed by constraining alley geometry to `[7, 45]` (`38m` flush fit).
3. **Perimeter Barrier Speed Stick (`103 KM/H` against wall) (HIGH)**: Visually caught in `final_step_22.png`. Root cause: hard coordinate clamp did not zero/damp velocity or `speed`. Fixed in `ScooterPhysics.ts` with solid bounce & damping plus regression test.
4. **Repeating Circular Oil Spots on Asphalt (MEDIUM)**: Visually caught in `final_step_67.png`. Root cause: flat-alpha `ctx.arc()` circles tiled 6×6. Fixed by replacing with soft radial gradients.
5. **Mid-Match Profile/HP Cheat Vector (HIGH)**: `GullyRushRoom.ts` allowed `update_profile` during `'playing'`. Blocked outside `'lobby'` with automated regression test.
6. **Input Flood Vulnerability (MEDIUM)**: Added server-side 25ms minimum inter-input throttle in `GullyRushRoom.ts`.
7. **Particle Material Leak (MEDIUM)**: `ParticleSystem.ts` allocated a new `MeshBasicMaterial` per burst. Replaced with cached color material pool + `dispose()`.
8. **Missing `'motorcycle'` in `TrafficRoute` Union (LOW/BUILD)**: Caught by `tsc --noEmit` and fixed in `shared/src/data/districtMap.ts`.
9. **Paused HUD Placeholder Timer (`02:30`) (LOW)**: Fixed by caching `lastHudSnap` in `UIManager.ts`.
10. **Parcel Wars Bot Pacing (MEDIUM)**: Bots finished 5 deliveries too quickly (~20s). Raised `targetScore` to `800` and tuned bot speed factor from `0.78` to `0.56`.
11. **Pluralization & Test Warning (LOW)**: Fixed `"1 Bots"` → `"1 Bot"`, registered `onMessage('event')` in integration test.

## 3. Tests Performed & Results
- **Builds & Typecheck**: `shared`, `server`, `client` built cleanly (`vite v8.4.6` ~270–340ms) with **0 TypeScript errors**.
- **Automated Vitest Suite (`4 files, 18 tests — 18/18 PASSED`)**:
  - `tests/scooterPhysics.test.ts` (6/6): torque/squat/brake dive, surface detection, dry vs rain vs oil grip, hop/landing suspension, barrier speed-damping regression, building collision pushback.
  - `tests/audioVariation.test.ts` (5/5): non-repeating picks, cooldowns, mute, Clean Mode filtering, simultaneous cap & critical interruption, custom Dialogue Studio priority.
  - `tests/districtAndMath.test.ts` (6/6): spawn/parcel/power-up/waypoint clearances, circle-box push, punch arc, leaderboard ranking, name/code sanitization.
  - `tests/multiplayerIntegration.test.ts` (1/1 comprehensive): `/health`, private 5-char room creation, join-by-code, `set_environment` weather/traffic sync, match start with AI fill, mid-match cheat block, bad code rejection, clean teardown.
- **Live Browser Acceptance Testing (0 console/WebGL errors)**:
  - Tested Monsoon Rain (`WET RAIN`), Night Streetlamps (`ASPHALT`), barrier damping (`0 KM/H`), real CC0 captions (`[Traffic Jam Horn Rage!]`, `[Crazy Turbo Machine!]`), Audio Settings, Dialogue Studio, and **2-tab live Colyseus room sync (`TBKKA`)**.
  - Verified server logs for create, dual join, abnormal drop `code 1001` entering 20s reconnection window, consented leave, timeout removal, and clean room disposal.

## 4. Audio Assets & Licensing Summary
- **38 verified CC0 1.0 Universal / Public Domain real recordings** documented individually with exact source URL, creator, license, commercial permission, and acquisition date in `audio/AUDIO_LICENSES.json` and `docs/AUDIO_LICENSING.md`.
- **Intentionally omitted**: Copyrighted Bollywood film dialogues, Indian TV/OTT catchphrases, Instagram/TikTok creator voice notes, and commercial songs. Players with authorized WAV/MP3 files can import them locally via Dialogue Studio (IndexedDB, ≤ 6.0 s, ≤ 5 MB, never auto-uploaded).

## 5. Performance Observations
- Live browser `F3` telemetry during active gameplay:
  - **Monsoon Rain (Heavy traffic)**: `53–66 FPS`, `881–972 draw calls`
  - **Night Streetlamps**: `70 FPS`, `891 draw calls`
- **Next Optimization Target**: Merging static beveled sub-meshes per building/vehicle GLB (`BufferGeometryUtils.mergeGeometries`) will cut draw calls from ~900 down to ~180–250 for even higher headroom on integrated laptop GPUs.

## 6. Remaining Limitations
- Because copyrighted Hindi/Bollywood viral dialogues cannot be legally redistributed, the built-in real audio bank relies on internationally recognizable CC0/Public Domain comedic recordings (Wilhelm Scream, cartoon punches/slaps, boings, crowd reactions, horns, screams, crashes, Vespa engine, market ambience) while Dialogue Studio supports local user-authorized Hindi/Hinglish WAV/MP3 imports.
- Cross-computer public deployment still requires hosting the Node/Colyseus server publicly with `VITE_SERVER_URL=wss://<domain>` and `CORS_ORIGINS` configured (LAN works out of the box on the same Wi-Fi/Ethernet).
