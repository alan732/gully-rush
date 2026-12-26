# GULLY RUSH

Original 3D multiplayer Indian scooter combat racing game set in **Masala Chowk**.

## Features
- **3D Indian Urban District (Masala Chowk)**: Golden-hour bazaar with colorful shophouses, hand-painted signboards, central clock tower roundabout, roadside chai/samosa/fruit/flower stalls, working traffic lights, moving auto-rickshaws/sedans/city bus, festival buntings, speed breakers, boost pads, and 4 shortcut alleys.
- **Responsive Scooter Combat Racing**: Arcade drift physics backed by Rapier 3D (`@dimforge/rapier3d-compat`), knockable dynamic props, melee punches, flying chappals, coconuts, Diwali rockets, smoke bombs, ghee slick oil spills, cutting chai nitro boosts, brass kavach shields, and shock traps.
- **4 Game Modes + AI**: Parcel Wars, Street Deathmatch, Survival Run (closing safe zone), and Chaos Arena — playable solo against smart shortcut-using AI or online with up to 6 players.
- **Authoritative Colyseus 0.18 Multiplayer**: Private 5-character room codes, server-side input clamping & collision checks, parcel ownership/stealing/delivery, match timers, reconnection (`onDrop`/`onReconnect`), and cross-computer hosting support.
- **Viral Meme Audio Engine & Dialogue Studio**: 41 original Hindi/Hinglish comedic voice lines across 20 reactive gameplay events, 7 independent gain buses, non-repeating random selection, cooldowns, priority interruption, spatial remote audio, Clean/Unfiltered toggle, live captions, and IndexedDB-persisted custom WAV/MP3 uploads (≤ 6.0 s, ≤ 5 MB, local-only).
- **Blender 5.2 GLB Asset Pipeline**: Stylized Y-up `.glb` models in `assets/models/` and `client/public/models/` loaded dynamically via Three.js `GLTFLoader`.

## Project Structure
```
GULLY-RUSH/
├── client/          # Vite 8 + TypeScript + Three.js 0.188 + Rapier 3D + Colyseus SDK 0.18
├── server/          # Node.js + Express 5 + Colyseus 0.18 authoritative multiplayer server
├── shared/          # District map, catalogs, Schema v5 state, math & validation helpers
├── assets/          # Blender generator script & exported GLB models
├── audio/           # Original meme voices, vehicle, combat, ambience, music, UI audio
├── docs/            # Architecture, design, protocol, audio, and milestone docs
├── scripts/         # Dev launcher & audio generation script
└── tests/           # Vitest unit & live Colyseus integration tests
```

## Quick Start
```bash
npm install
npm run build
npm run dev
```
- Frontend: `http://localhost:5173`
- Multiplayer Server: `http://localhost:2567` (health check: `GET /health`)

## Cross-Computer / LAN & Public Hosting
- The client automatically targets `ws(s)://<current-host>:2567` when `VITE_SERVER_URL` is unset, so other computers on the same LAN can join immediately via your host IP (e.g. `http://<your-ip>:5173`).
- For public deployment, set `VITE_SERVER_URL` to your deployed `wss://` Colyseus server URL and set `CORS_ORIGINS` + `PORT` on the server.

## Controls
- **Desktop**: `WASD` / Arrow Keys Drive · `Space` Drift · `Shift` Boost · `F` / `J` Punch · `E` / `K` Use Power Up · `Q` / `H` Horn Taunt · `Esc` / `P` Pause
- **Mobile**: Virtual joystick + Punch, Item, Drift, and Boost touch buttons.

## Commands
- `npm run typecheck` — Typecheck `shared`, `server`, and `client`
- `npm run build` — Production build across all workspaces
- `npm test` — Run all Vitest unit and live multiplayer integration tests
- `npm run assets:generate` — Regenerate Blender `.glb` assets
- `npm run audio:generate` — Regenerate original voice lines, SFX, ambience, and music
