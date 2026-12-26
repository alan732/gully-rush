# GULLY RUSH — Multiplayer Protocol

## Transport & Framework
- **Server**: Node.js + Express 5 + Colyseus `0.18.30` + `@colyseus/ws-transport`
- **Client**: `@colyseus/sdk` `0.18.10` (`Callbacks.get(room)`)
- **State**: `@colyseus/schema` `5.0.53` builder API

## Room Lifecycle & Codes
- Room name: `gully_rush`
- Max players: `6` (unfilled slots optionally padded with server-driven AI bots)
- Private rooms generate a unique 5-character uppercase alphanumeric code stored in Colyseus `presence` set `$gully_rush_codes`, set `this.roomId = code`, and call `this.setPrivate(true)`.
- Players join via `client.joinById(code)` after optional pre-flight check `GET /api/rooms/check/:code`.
- Reconnections use Colyseus 0.18 `onDrop(client, code)` + `allowReconnection(client, 20)` + `onReconnect(client)` and intentional leaves check `code === CloseCode.CONSENTED`.

## Client → Server Messages
- `input`: throttled (~20 Hz) movement snapshot (`seq, throttle, steer, drift, boost, x, y, z, yaw, pitch, roll, speed, animState`). Server validates bounds, clamps max delta speed, and snaps illegal teleports back.
- `action`: validated gameplay intents (`punch`, `use_powerup`, `horn`, `steal`, `set_ready`, `start_match`, `select_mode`, `update_profile`, `rematch`).

## Server → Client Events (`event`)
Broadcasts `GameEventBroadcast` for voice triggers, hits, knockdowns, parcel pickups/steals/deliveries, explosions, power-up activations, horns, countdowns, and announcements.

## Cross-Computer Hosting
- Configure `PORT` (default `2567`), `HOST` (`0.0.0.0`), and `CORS_ORIGINS` on server.
- Configure `VITE_SERVER_URL` on client (auto-defaults to `ws(s)://<current-host>:2567` when empty so LAN computers work immediately).
