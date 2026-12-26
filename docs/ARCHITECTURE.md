# GULLY RUSH Architecture

Original 3D multiplayer Indian scooter combat racing game.

## Repository Layout

```
GULLY-RUSH/
├── client/          # Vite 8 + TypeScript + Three.js 0.188 + Rapier 3D + Colyseus SDK 0.18
├── server/          # Node.js + Express 5 + Colyseus 0.18 authoritative game server
├── shared/          # Single source of truth: types, district map, catalog, Schema v5, math
├── assets/          # Blender 5.2 generator script & exported GLB models
├── audio/           # Original meme voices, vehicle SFX, combat SFX, ambience, music, UI
├── docs/            # Architecture, design, multiplayer protocol, audio, milestones
├── scripts/         # Dev orchestration & asset/audio generation scripts
└── tests/           # Vitest unit & live multiplayer integration tests
```

## Key Architectural Decisions

1. **Shared Schema & Constants (`@gully-rush/shared`)**: Colyseus Schema v5 builder API (`schema()` and `t.*`) eliminates decorator build issues across Vite 8, Oxc, and Node ESM.
2. **Client-Side Physics + Authoritative Server Validation**: Players drive with Rapier 3D (`@dimforge/rapier3d-compat`) and responsive arcade drift tuning at 60Hz for crisp feel, while the Colyseus server validates positions, speed bounds, melee range, power-up ownership/cooldowns, parcel pickup/steal/delivery, scoring, and match phase transitions.
3. **Blender-to-Three.js GLB Pipeline**: `assets/blender/generate_assets.py` exports clean Y-up `.glb` files mirrored to `client/public/models/`, loaded with procedural mesh fallbacks so gameplay never blocks if an asset fails to load.
4. **Context-Aware Meme Audio Engine**: All 20 gameplay events route through `SoundVariationEngine` (non-repeating random pick, priority 1–10, per-event & per-category cooldowns, max 2 simultaneous voices, critical interruption). Custom player clips live strictly in local IndexedDB (never auto-uploaded).
