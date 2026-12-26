import { Client, Callbacks, type Room } from '@colyseus/sdk';
import {
  sanitizeRoomCode,
  type ActionMessage,
  type GameEventBroadcast,
  type GameModeId,
  type GullyGameState,
  type MatchResultRow,
  type PlayerInputMessage,
  type PlayerProfile,
} from '@gully-rush/shared';
import { getServerUrls } from '../config/env';
import { logger } from '../core/Logger';

export interface NetworkHandlers {
  onStateChange: (state: GullyGameState) => void;
  onEvent: (evt: GameEventBroadcast) => void;
  onResults: (rows: MatchResultRow[]) => void;
  onDisconnect: (reason: string) => void;
}

export class NetworkClient {
  private client: Client;
  private httpUrl: string;
  public room: Room<GullyGameState> | null = null;
  public sessionId = '';
  private lastInputSentAt = 0;
  private inputSeq = 0;

  constructor() {
    const urls = getServerUrls();
    this.httpUrl = urls.httpUrl;
    this.client = new Client(urls.wsUrl);
  }

  get serverUrl(): string {
    return this.httpUrl;
  }

  async checkServerHealth(): Promise<boolean> {
    try {
      const res = await fetch(`${this.httpUrl}/health`, { signal: AbortSignal.timeout(2500) });
      return res.ok;
    } catch {
      return false;
    }
  }

  async checkRoomCode(rawCode: string): Promise<{ exists: boolean; error?: string; clients?: number; maxClients?: number }> {
    const code = sanitizeRoomCode(rawCode);
    if (!code) return { exists: false, error: 'Enter a valid room code.' };
    try {
      const res = await fetch(`${this.httpUrl}/api/rooms/check/${code}`);
      const data = await res.json();
      return data;
    } catch {
      return { exists: false, error: 'Multiplayer server is unreachable. Start the server first.' };
    }
  }

  async createPrivateRoom(
    mode: GameModeId,
    aiCount: number,
    profile: PlayerProfile,
    handlers: NetworkHandlers
  ): Promise<{ roomCode: string; sessionId: string }> {
    await this.leave();
    const room = await this.client.create<GullyGameState>('gully_rush', {
      mode,
      aiCount,
      isPrivate: true,
      profile,
    });
    this.attachRoom(room, handlers);
    logger.info('Net', `Created private room ${room.roomId}`);
    return { roomCode: room.roomId, sessionId: room.sessionId };
  }

  async joinRoomByCode(
    rawCode: string,
    profile: PlayerProfile,
    handlers: NetworkHandlers
  ): Promise<{ roomCode: string; sessionId: string }> {
    const code = sanitizeRoomCode(rawCode);
    if (!code) throw new Error('Enter a valid 5 character room code.');
    await this.leave();
    const room = await this.client.joinById<GullyGameState>(code, { profile });
    this.attachRoom(room, handlers);
    logger.info('Net', `Joined room ${room.roomId}`);
    return { roomCode: room.roomId, sessionId: room.sessionId };
  }

  private attachRoom(room: Room<GullyGameState>, handlers: NetworkHandlers) {
    this.room = room;
    this.sessionId = room.sessionId;

    // Register Colyseus 0.18 Callbacks hook to stay cleanly subscribed
    Callbacks.get(room);

    room.onStateChange((state) => {
      handlers.onStateChange(state);
    });
    room.onMessage('event', (evt: GameEventBroadcast) => {
      handlers.onEvent(evt);
    });
    room.onMessage('results', (rows: MatchResultRow[]) => {
      handlers.onResults(rows);
    });
    room.onLeave((code) => {
      logger.warn('Net', `Left room with code ${code}`);
      this.room = null;
      this.sessionId = '';
      handlers.onDisconnect(`Connection closed (code ${code}).`);
    });
  }

  sendInput(input: Omit<PlayerInputMessage, 'seq'>) {
    if (!this.room) return;
    const now = performance.now();
    if (now - this.lastInputSentAt < 48) return; // ~20 Hz
    this.lastInputSentAt = now;
    this.room.send('input', {
      ...input,
      seq: ++this.inputSeq,
    } satisfies PlayerInputMessage);
  }

  sendAction(msg: ActionMessage) {
    if (!this.room) return;
    this.room.send('action', msg);
  }

  async leave() {
    if (this.room) {
      const r = this.room;
      this.room = null;
      this.sessionId = '';
      try {
        await r.leave(true);
      } catch {
        // ignore close race
      }
    }
  }
}
