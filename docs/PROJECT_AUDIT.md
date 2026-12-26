# GULLY RUSH — Complete Project Audit

Date: 2026-12-27
Scope: Full audit of existing `GULLY-RUSH` monorepo prior to realism, real audio, physics, multiplayer, and bug-fix overhaul.

## 1. Existing Architecture Summary
- **Frontend**: `client/` (Vite `8.4.6`, TypeScript `5.9`, Three.js `0.188.0`, `@dimforge/rapier3d-compat` `0.21.0`, `@colyseus/sdk` `0.18.10`)
- **Backend**: `server/` (Node.js `26.12`, Express `5.1`, Colyseus `0.18.30`, `@colyseus/ws-transport` `0.18.5`)
- **Shared**: `shared/` (`@colyseus/schema` `5.0.53` builder API, `districtMap.ts`, `catalog.ts`, `audioCatalog.ts`, `math.ts`)
- **Assets**: 7 Blender 5.2 GLB models in `assets/models/` and `client/public/models/`
- **Baseline Verification**: `npm run typecheck` passed across all 3 workspaces; `vitest run` passed 3 files / 12 tests.

## 2. Audit Findings by Severity

### Critical / High
1. **Fake Synthetic Speech in Active Meme Bank (`audio/meme-voices/`)**:
   - Root cause: All 41 files were generated via `edge-tts`, not genuine human recordings, and several files truncated to ~1.7 KB after aggressive `silenceremove` filtering.
   - Zero license provenance registry (`AUDIO_LICENSES.json` missing).
   - **Remediation**: Replace active meme/reaction/SFX library with verified **CC0 / Public Domain** real recordings sourced directly from Wikimedia Commons / OpenAudio with complete license metadata; remove TTS clips from active playback; report copyrighted viral Indian meme sounds transparently as missing assets rather than ripping or substituting TTS.
2. **Alley-Road Z-Overlap Visual Bug (`DistrictBuilder.ts`)**:
   - Visually reproduced in `final_step_36.png`: the `56m` concrete alley overlay plane (`y=0.01`) protrudes across the main asphalt lane (`y=0.005`) creating a hard grey rectangle patch on top of the road markings.
   - **Remediation**: Shorten alley planes cleanly to terminate flush at road edges (`|x|, |z| ∈ [7, 45]`) with proper curb strips.
3. **Simplistic Blocky Graphics & Lack of Environment Variation**:
   - Buildings lack PBR roughness/bump maps, recessed ground-floor shutters, AC units, balconies with railings, rooftop laundry/dishes, and varied heights/silhouettes.
   - Road asphalt lacks normal/roughness maps, oil stains, drains, crosswalk wear, and wet rain reflections.
   - Street trees are single low-detail spheres.
   - Missing time-of-day/weather lighting presets (`day`, `evening`, `night`, `rain`), headlights, pedestrians, motorcycles, parked vehicles, and construction zone.
   - **Remediation**: Upgrade Blender 5.2 GLBs, add PBR procedural diffuse/normal/roughness maps (`1024×1024`), `EnvironmentController` (day/evening/night/rain + traffic density), `InstancedMesh` street props/trees/rain, articulated pedestrians, city motorcycles, parked scooters, and construction area.

### Medium
4. **Scooter Physics Realism & Decoupling (`GameEngine.ts`)**:
   - Driving physics lived inline in `GameEngine.ts` with flat linear acceleration, no suspension spring-damper, no brake nose-dive/throttle squat weight transfer, no surface friction differences (`asphalt`, `cobble`, `wet_rain`, `oil_slick`), no jump/hop action, and no solid rider-to-rider collision impulse.
   - **Remediation**: Extract `client/src/physics/ScooterPhysics.ts` with unit tests, torque curve, weight transfer, spring-damper suspension, hop airtime, speed-dependent steering, surface friction, oil slick spinout, and scooter-scooter collision pushback.
5. **Character Animation Stiffness (`ScooterRiderEntity.ts`)**:
   - Rider uses rectangular boxes with minimal joint articulation; lacks steering handlebar/arm coupling, braking lean-forward, jump pose, parcel pickup reach, hit recoil, and wheel spin/front fork steering.
   - **Remediation**: Rebuild articulated rounded-limb rider & smooth blended animation controller.
6. **Multiplayer Validation Gaps (`GullyRushRoom.ts`)**:
   - `update_profile` allowed swapping scooter/maxHp mid-match!
   - Missing per-client input rate limiting (flood guard).
   - Missing `environment` & `trafficDensity` state synchronization across rooms.
   - Missing automated tests for: simultaneous parcel contest, `punch` steal, `use_powerup` cooldown enforcement, mid-match profile block, `survival_run` safe-zone elimination, and disconnect/reconnect recovery.
   - **Remediation**: Harden `GullyRushRoom.ts`, sync room weather/traffic, add comprehensive regression test suite.
7. **Memory & Performance Hygiene**:
   - No `dispose()` for textures/geometries/particles; draw-call & FPS telemetry absent; particle system allocated new `MeshBasicMaterial` per burst.
   - **Remediation**: Pool particle materials, instance repeated geometry (trees, poles, rain, crates), add live FPS/draw-call diagnostic overlay (`F3` / settings), and implement clean resource disposal.
8. **Missing UI Features**:
   - Missing Environment/Weather preset picker, Traffic Density toggle, Audio Credits/License inspector, and explicit Missing Licensed Asset guide inside Dialogue Studio.
   - Notice `client/src/core/GameEngine.ts` was clean of TypeScript errors, while Colyseus test logged `@colyseus/sdk: onMessage() not registered for type 'event'`.
