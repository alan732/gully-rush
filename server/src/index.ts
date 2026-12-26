import cors from 'cors';
import express from 'express';
import { Server, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { sanitizeRoomCode } from '@gully-rush/shared';
import { GullyRushRoom } from './rooms/GullyRushRoom.js';
import { logError, logInfo } from './utils/logger.js';

const PORT = Number(process.env.PORT || 2567);
const HOST = process.env.HOST || '0.0.0.0';
const CORS_ORIGINS = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim())
  : true;

const gameServer = new Server({
  transport: new WebSocketTransport(),
  express: (app) => {
    app.use(cors({ origin: CORS_ORIGINS, credentials: true }));
    app.use(express.json());

    app.get('/health', (_req, res) => {
      res.json({
        ok: true,
        service: 'gully-rush-server',
        uptimeSec: Math.round(process.uptime()),
      });
    });

    app.get('/api/rooms/check/:code', async (req, res) => {
      try {
        const code = sanitizeRoomCode(req.params.code);
        if (!code) {
          res.status(400).json({ exists: false, error: 'Enter a valid room code.' });
          return;
        }
        const room = await matchMaker.getRoomById(code);
        if (!room) {
          res.status(404).json({ exists: false, error: `No room found with code ${code}.` });
          return;
        }
        res.json({
          exists: true,
          roomId: room.roomId,
          clients: room.clients,
          maxClients: room.maxClients,
          locked: room.locked,
        });
      } catch (err) {
        logError('API', 'Room check failed', err);
        res.status(500).json({ exists: false, error: 'Unable to check room right now.' });
      }
    });
  },
});

gameServer.define('gully_rush', GullyRushRoom);

await gameServer.listen(PORT, HOST);
logInfo('Server', `GULLY RUSH multiplayer server ready on http://${HOST}:${PORT}`);
