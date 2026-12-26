# GULLY RUSH — Audio System & Dialogue Studio

## Asset Folder Structure
- `/audio/meme-voices/` — 41 original Hindi/Hinglish comedic voice lines across 20 events
- `/audio/vehicle/` — Engine loop, double-tone horn, drift screech, boost whoosh, crash impact
- `/audio/combat/` — Punch hit, chappal throw, rocket launch, explosion, shield chime, oil spill, smoke bomb, shock trap
- `/audio/ambience/` — Warm Indian street bazaar bed
- `/audio/music/` — 128 BPM original dhol-funk groove loop
- `/audio/ui/` — Click, countdown tick/go, parcel pickup, delivery fanfare, victory fanfare

## Sound Variation Engine
- Tracks recently played clip per event to prevent consecutive repeats.
- Enforces per-event and per-category cooldown windows.
- Limits simultaneous voice playback to 2 overlapping voices (1 if lower priority).
- Critical events (victory, defeat, parcel steal, delivery, explosion, streak) interrupt lower-priority chatter cleanly with smooth fade-out.
- Remote player voice lines and combat sounds attenuate via Web Audio `PannerNode`.

## Dialogue Studio (IndexedDB Local-Only)
- Accepts WAV and MP3 uploads (≤ 5 MB, decoded duration ≤ 6.0 s).
- Validates file header/MIME type and decoded duration before persisting to IndexedDB.
- Supports preview, rename, event mapping, enable/disable, removal, and reset to defaults.
- Strictly local to the player's browser; never auto-uploaded to the server.
