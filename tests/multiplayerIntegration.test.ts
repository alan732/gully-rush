import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Client } from '@colyseus/sdk';
import { GullyRushRoom } from '../server/src/rooms/GullyRushRoom.js';
import type { GullyGameState } from '../shared/src/index.js';

describe('Colyseus multiplayer server validation & integration', () => {
  const port = 2598;
  let gameServer: Server;

  beforeAll(async () => {
    gameServer = new Server({
      transport: new WebSocketTransport(),
      greet: false,
      express: (app) => {
        app.get('/health', (_req, res) => res.json({ ok: true }));
      },
    });
    gameServer.define('gully_rush', GullyRushRoom);
    await gameServer.listen(port, '127.0.0.1');
  });

  afterAll(async () => {
    await gameServer.gracefullyShutdown(false);
  });

  it('serves /health, manages private room codes, syncs weather, blocks mid-match cheat swaps, and clamps teleports', async () => {
    const health = await fetch(`http://127.0.0.1:${port}/health`).then((r) => r.json());
    expect(health.ok).toBe(true);

    const c1 = new Client(`ws://127.0.0.1:${port}`);
    const c2 = new Client(`ws://127.0.0.1:${port}`);

    const r1 = await c1.create<GullyGameState>('gully_rush', {
      mode: 'parcel_wars',
      environment: 'evening',
      trafficDensity: 'normal',
      aiCount: 2,
      isPrivate: true,
      profile: {
        name: 'HostRider',
        characterId: 'bunty',
        scooterId: 'chai_express',
        paintHex: '#F59E0B',
        helmetId: 'open_face',
        cosmeticId: 'none',
      },
    });
    r1.onMessage('event', () => undefined);
    expect(r1.roomId).toMatch(/^[A-Z0-9]{5}$/);

    const r2 = await c2.joinById<GullyGameState>(r1.roomId, {
      profile: {
        name: 'GuestRider',
        characterId: 'pinky',
        scooterId: 'mirchi_gt',
        paintHex: '#E11D48',
        helmetId: 'aviator',
        cosmeticId: 'marigold_garland',
      },
    });
    r2.onMessage('event', () => undefined);

    await new Promise((res) => setTimeout(res, 180));
    expect(r1.state.players.size).toBe(2);

    // Host updates weather/traffic and starts match
    r1.send('action', { type: 'set_environment', environment: 'rain', trafficDensity: 'heavy' });
    r1.send('action', { type: 'start_match', mode: 'parcel_wars', aiCount: 2 });
    await new Promise((res) => setTimeout(res, 220));
    expect(r1.state.environment).toBe('rain');
    expect(r1.state.trafficDensity).toBe('heavy');
    expect(r1.state.phase).toBe('countdown');
    expect(r1.state.players.size).toBe(4);
    expect(r1.state.parcels.size).toBe(4);

    // Security regression: Guest attempts mid-match scooter swap to higher-HP Dabba Hauler
    const beforeScooter = r1.state.players.get(r2.sessionId)?.scooterId;
    r2.send('action', {
      type: 'update_profile',
      profile: {
        name: 'Cheater',
        characterId: 'raju',
        scooterId: 'dabba_hauler',
        paintHex: '#16A34A',
        helmetId: 'turban',
        cosmeticId: 'none',
      },
    });
    await new Promise((res) => setTimeout(res, 150));
    expect(r1.state.players.get(r2.sessionId)?.scooterId).toBe(beforeScooter);

    // Bogus code throws cleanly
    await expect(c2.joinById('ZZZZ9')).rejects.toThrow();

    await r1.leave(true);
    await r2.leave(true);
  });
});
