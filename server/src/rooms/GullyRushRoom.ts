import { Room, CloseCode, type Client } from '@colyseus/core';
import {
  AI_WAYPOINTS,
  BOT_PROFILES,
  COMBAT_CONSTANTS,
  DELIVERY_ZONES,
  DISTRICT,
  DISTRICT_BUILDINGS,
  GAME_MODES,
  PARCEL_SPAWNS,
  PLAYER_SPAWNS,
  POWER_UPS,
  POWER_UP_IDS,
  POWERUP_SPAWNS,
  SCOOTERS,
  clamp,
  distXZ,
  generateRoomCode,
  isWithinPunchArc,
  rankResults,
  resolveCircleBuildingPush,
  sanitizePlayerName,
  wrapAngle,
  type ActionMessage,
  type CharacterId,
  type CosmeticId,
  type GameEventBroadcast,
  type GameModeId,
  type HelmetId,
  type MatchResultRow,
  type PlayerInputMessage,
  type PlayerProfile,
  type PowerUpId,
  type RiderAnimState,
  type ScooterId,
  GullyGameState,
  HazardState,
  ParcelState,
  PlayerState,
  PowerUpNodeState,
  ProjectileState,
} from '@gully-rush/shared';
import { logInfo, logWarn } from '../utils/logger.js';

const ROOM_CODES_SET = '$gully_rush_codes';
const VALID_MODES = new Set<string>(Object.keys(GAME_MODES));
const VALID_ENVS = new Set<string>(['day', 'evening', 'night', 'rain']);
const VALID_DENSITIES = new Set<string>(['low', 'normal', 'heavy']);
const VALID_SCOOTERS = new Set<string>(Object.keys(SCOOTERS));
const VALID_CHARS = new Set<string>(['bunty', 'pinky', 'raju', 'meera']);
const VALID_HELMETS = new Set<string>(['open_face', 'bandana', 'turban', 'aviator']);
const VALID_COSMETICS = new Set<string>([
  'none',
  'marigold_garland',
  'delivery_flag',
  'street_umbrella',
  'chrome_mirrors',
]);

const PARCEL_LABELS = [
  'Hot Tiffin',
  'Masala Chai Box',
  'Samosa Crate',
  'Mithai Pack',
  'Express Dabba',
  'Secret Biryani',
];

interface BotBrain {
  waypointId: string;
  nextActionAt: number;
  steerJitter: number;
  decisionAt: number;
}

interface PlayerMeta {
  lastInputAt: number;
  lastSeq: number;
  lastPunchAt: number;
  lastHornAt: number;
  respawnAt: number;
  recoverAt: number;
  inputViolationCount: number;
}

export class GullyRushRoom extends Room<{ state: GullyGameState }> {
  maxClients = COMBAT_CONSTANTS.MAX_ROOM_PLAYERS;
  private isPrivateRoom = true;
  private codeRegistered = false;
  private botBrains = new Map<string, BotBrain>();
  private playerMeta = new Map<string, PlayerMeta>();
  private seqCounter = 0;
  private simTime = 0;
  private lastAnnouncementAt = 0;
  private lastCountdownInt = -1;

  private async allocateRoomCode(): Promise<string> {
    const existing = await this.presence.smembers(ROOM_CODES_SET);
    let code = generateRoomCode(5);
    let guard = 0;
    while (existing.includes(code) && guard < 40) {
      code = generateRoomCode(5);
      guard++;
    }
    await this.presence.sadd(ROOM_CODES_SET, code);
    this.codeRegistered = true;
    return code;
  }

  async onCreate(options: Record<string, unknown> = {}) {
    this.setState(new GullyGameState());

    const roomCode = await this.allocateRoomCode();
    this.roomId = roomCode;
    this.state.roomCode = roomCode;

    this.isPrivateRoom = options.isPrivate !== false;
    await this.setPrivate(this.isPrivateRoom);

    const requestedMode = typeof options.mode === 'string' && VALID_MODES.has(options.mode)
      ? (options.mode as GameModeId)
      : 'parcel_wars';
    this.state.mode = requestedMode;
    this.state.environment = typeof options.environment === 'string' && VALID_ENVS.has(options.environment) ? options.environment : 'evening';
    this.state.trafficDensity = typeof options.trafficDensity === 'string' && VALID_DENSITIES.has(options.trafficDensity) ? options.trafficDensity : 'normal';
    this.state.timeRemaining = GAME_MODES[requestedMode].durationSec;
    this.state.aiCount = clamp(Number(options.aiCount ?? 3) || 0, 0, 5);
    this.state.phase = 'lobby';
    this.state.maxPlayers = COMBAT_CONSTANTS.MAX_ROOM_PLAYERS;

    this.onMessage('input', (client, payload: PlayerInputMessage) => this.handleInput(client, payload));
    this.onMessage('action', (client, payload: ActionMessage) => this.handleAction(client, payload));

    this.setSimulationInterval((dtMs) => this.tick(Math.min(dtMs / 1000, 0.08)), 50);

    logInfo('Room', `Created room ${roomCode}`, {
      mode: requestedMode,
      private: this.isPrivateRoom,
      aiCount: this.state.aiCount,
    });
  }

  onJoin(client: Client, options: Record<string, unknown> = {}) {
    const spawn = PLAYER_SPAWNS[this.state.players.size % PLAYER_SPAWNS.length];
    const profile = this.sanitizeProfile(options.profile);

    const player = new PlayerState();
    player.id = client.sessionId;
    player.name = profile.name;
    player.isBot = false;
    player.connected = true;
    player.ready = true;
    player.characterId = profile.characterId;
    player.scooterId = profile.scooterId;
    player.paintHex = profile.paintHex;
    player.helmetId = profile.helmetId;
    player.cosmeticId = profile.cosmeticId;
    player.maxHp = SCOOTERS[profile.scooterId].maxHp;
    player.hp = player.maxHp;
    player.x = spawn.x;
    player.y = 0;
    player.z = spawn.z;
    player.yaw = spawn.yaw;
    player.animState = 'riding';

    this.state.players.set(client.sessionId, player);
    this.playerMeta.set(client.sessionId, {
      lastInputAt: this.simTime,
      lastSeq: -1,
      lastPunchAt: -10,
      lastHornAt: -10,
      respawnAt: 0,
      recoverAt: 0,
      inputViolationCount: 0,
    });

    if (!this.state.hostSessionId) {
      this.state.hostSessionId = client.sessionId;
    }

    // Drop a bot if a human joins mid-lobby over capacity
    this.trimExcessBots();

    this.broadcast('event', {
      kind: 'announcement',
      text: `${player.name} joined Masala Chowk`,
    } satisfies GameEventBroadcast);

    logInfo('Room', `Player joined ${this.roomId}`, { id: client.sessionId, name: player.name });
  }

  async onDrop(client: Client, code: number) {
    const player = this.state.players.get(client.sessionId);
    if (player) {
      player.connected = false;
      this.dropHeldParcel(player);
    }
    logWarn('Room', `Client dropped ${client.sessionId} from ${this.roomId}`, { code });
    try {
      await this.allowReconnection(client, 20);
    } catch {
      this.removePlayer(client.sessionId);
    }
  }

  onReconnect(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (player) {
      player.connected = true;
      this.broadcast('event', {
        kind: 'announcement',
        text: `${player.name} reconnected`,
      } satisfies GameEventBroadcast);
    }
    logInfo('Room', `Client reconnected ${client.sessionId} in ${this.roomId}`);
  }

  onLeave(client: Client, code: number) {
    const consented = code === CloseCode.CONSENTED;
    logInfo('Room', `Client left ${client.sessionId} (${consented ? 'consented' : `code ${code}`})`);
    this.removePlayer(client.sessionId);
  }

  async onDispose() {
    if (this.codeRegistered) {
      await this.presence.srem(ROOM_CODES_SET, this.roomId);
      this.codeRegistered = false;
    }
    logInfo('Room', `Disposed room ${this.roomId}`);
  }

  private removePlayer(sessionId: string) {
    const player = this.state.players.get(sessionId);
    if (player) {
      this.dropHeldParcel(player);
      this.state.players.delete(sessionId);
    }
    this.playerMeta.delete(sessionId);
    if (this.state.hostSessionId === sessionId) {
      const nextHuman = Array.from(this.state.players.values()).find((p) => !p.isBot && p.connected);
      this.state.hostSessionId = nextHuman ? nextHuman.id : '';
    }
  }

  private sanitizeProfile(raw: unknown): PlayerProfile {
    const src = (raw && typeof raw === 'object') ? (raw as Partial<PlayerProfile>) : {};
    const scooterId = typeof src.scooterId === 'string' && VALID_SCOOTERS.has(src.scooterId)
      ? (src.scooterId as ScooterId)
      : 'chai_express';
    const characterId = typeof src.characterId === 'string' && VALID_CHARS.has(src.characterId)
      ? (src.characterId as CharacterId)
      : 'bunty';
    const helmetId = typeof src.helmetId === 'string' && VALID_HELMETS.has(src.helmetId)
      ? (src.helmetId as HelmetId)
      : 'open_face';
    const cosmeticId = typeof src.cosmeticId === 'string' && VALID_COSMETICS.has(src.cosmeticId)
      ? (src.cosmeticId as CosmeticId)
      : 'none';
    const paintHex = typeof src.paintHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(src.paintHex)
      ? src.paintHex.toUpperCase()
      : SCOOTERS[scooterId].defaultColor;

    return {
      name: sanitizePlayerName(src.name),
      characterId,
      scooterId,
      paintHex,
      helmetId,
      cosmeticId,
    };
  }

  private trimExcessBots() {
    while (this.state.players.size > this.maxClients) {
      const bot = Array.from(this.state.players.values()).find((p) => p.isBot);
      if (!bot) break;
      this.state.players.delete(bot.id);
      this.botBrains.delete(bot.id);
    }
  }

  private populateBotsForMatch() {
    // Remove previous bots
    for (const [id, p] of Array.from(this.state.players.entries())) {
      if (p.isBot) {
        this.state.players.delete(id);
        this.botBrains.delete(id);
      }
    }
    const humanCount = Array.from(this.state.players.values()).filter((p) => !p.isBot).length;
    const desiredBots = Math.min(this.state.aiCount, Math.max(0, this.maxClients - humanCount));
    for (let i = 0; i < desiredBots; i++) {
      const bp = BOT_PROFILES[i % BOT_PROFILES.length];
      const id = `bot_${i + 1}`;
      const bot = new PlayerState();
      bot.id = id;
      bot.name = bp.name;
      bot.isBot = true;
      bot.connected = true;
      bot.ready = true;
      bot.characterId = bp.characterId;
      bot.scooterId = bp.scooterId;
      bot.paintHex = bp.paintHex;
      bot.helmetId = bp.helmetId;
      bot.cosmeticId = bp.cosmeticId;
      bot.maxHp = SCOOTERS[bp.scooterId].maxHp;
      bot.hp = bot.maxHp;
      this.state.players.set(id, bot);
      this.playerMeta.set(id, {
        lastInputAt: this.simTime,
        lastSeq: 0,
        lastPunchAt: -10,
        lastHornAt: -10,
        respawnAt: 0,
        recoverAt: 0,
        inputViolationCount: 0,
      });
      this.botBrains.set(id, {
        waypointId: AI_WAYPOINTS[(i * 4) % AI_WAYPOINTS.length].id,
        nextActionAt: this.simTime + 1.2 + i * 0.4,
        steerJitter: (Math.random() - 0.5) * 0.15,
        decisionAt: 0,
      });
    }
  }

  private startMatch() {
    this.populateBotsForMatch();
    const modeDef = GAME_MODES[this.state.mode as GameModeId] ?? GAME_MODES.parcel_wars;
    this.state.phase = 'countdown';
    this.state.countdownSec = 3.2;
    this.state.timeRemaining = modeDef.durationSec;
    this.state.matchTime = 0;
    this.state.safeZoneRadius = DISTRICT.safeZoneMaxRadius;
    this.state.winnerSessionId = '';
    this.state.winnerName = '';
    this.state.announcement = `${modeDef.name} starting`;
    this.lastCountdownInt = 4;

    this.state.parcels.clear();
    this.state.projectiles.clear();
    this.state.hazards.clear();
    this.state.powerUps.clear();

    let spawnIdx = 0;
    this.state.players.forEach((p) => {
      const sp = PLAYER_SPAWNS[spawnIdx % PLAYER_SPAWNS.length];
      spawnIdx++;
      p.x = sp.x;
      p.y = 0;
      p.z = sp.z;
      p.yaw = sp.yaw;
      p.pitch = 0;
      p.roll = 0;
      p.speed = 0;
      p.animState = 'riding';
      p.hp = p.maxHp;
      p.score = 0;
      p.deliveries = 0;
      p.steals = 0;
      p.kos = 0;
      p.streak = 0;
      p.bestStreak = 0;
      p.eliminated = false;
      p.survivalTime = 0;
      p.hasParcelId = '';
      p.powerUp = '';
      p.powerUpCooldown = 0;
      p.shieldUntil = 0;
      p.boostUntil = 0;
      p.invulnUntil = this.simTime + 2.0;
      p.stunUntil = 0;
      p.lastAttackerId = '';
      const meta = this.playerMeta.get(p.id);
      if (meta) {
        meta.respawnAt = 0;
        meta.recoverAt = 0;
      }
    });

    // Spawn power-ups across the district
    POWERUP_SPAWNS.forEach((pos, idx) => {
      const node = new PowerUpNodeState();
      node.id = `pu_${idx}`;
      node.kind = POWER_UP_IDS[idx % POWER_UP_IDS.length];
      node.x = pos.x;
      node.y = pos.y;
      node.z = pos.z;
      node.active = true;
      node.respawnAt = 0;
      this.state.powerUps.set(node.id, node);
    });

    // Spawn parcels for parcel modes
    if (modeDef.hasParcels) {
      const parcelCount = this.state.mode === 'chaos_arena' ? 5 : 4;
      for (let i = 0; i < parcelCount; i++) {
        this.spawnParcel(`parcel_${i + 1}`, i);
      }
    }

    logInfo('Room', `Match started in ${this.roomId}`, { mode: this.state.mode, players: this.state.players.size });
  }

  private spawnParcel(id: string, spawnIndex?: number) {
    const idx = spawnIndex !== undefined
      ? spawnIndex % PARCEL_SPAWNS.length
      : Math.floor(Math.random() * PARCEL_SPAWNS.length);
    const sp = PARCEL_SPAWNS[idx];
    const zone = DELIVERY_ZONES[Math.floor(Math.random() * DELIVERY_ZONES.length)];
    const parcel = new ParcelState();
    parcel.id = id;
    parcel.x = sp.x;
    parcel.y = sp.y;
    parcel.z = sp.z;
    parcel.holderId = '';
    parcel.targetZoneId = zone.id;
    parcel.label = PARCEL_LABELS[Math.floor(Math.random() * PARCEL_LABELS.length)];
    parcel.bonus = this.state.mode === 'chaos_arena' ? 120 : 100;
    parcel.droppedAt = 0;
    this.state.parcels.set(id, parcel);
  }

  private handleInput(client: Client, payload: PlayerInputMessage) {
    if (this.state.phase !== 'playing') return;
    const player = this.state.players.get(client.sessionId);
    const meta = this.playerMeta.get(client.sessionId);
    if (!player || !meta || player.eliminated || !player.connected) return;
    if (this.simTime < player.stunUntil || meta.respawnAt > 0) return;

    if (!payload || typeof payload !== 'object') return;
    const vals = [payload.x, payload.y, payload.z, payload.yaw, payload.speed];
    if (vals.some((v) => typeof v !== 'number' || !Number.isFinite(v))) return;
    if (typeof payload.seq === 'number' && payload.seq <= meta.lastSeq) return;
    // Rate-limit flooding clients (>35 packets/sec)
    if (this.simTime - meta.lastInputAt < 0.025) return;
    meta.lastSeq = payload.seq ?? meta.lastSeq + 1;

    const dt = clamp(this.simTime - meta.lastInputAt, 0.016, 0.35);
    meta.lastInputAt = this.simTime;

    const scooter = SCOOTERS[player.scooterId as ScooterId] ?? SCOOTERS.chai_express;
    const boostBonus = this.simTime < player.boostUntil ? 16 : 0;
    const maxAllowedSpeed = scooter.maxSpeed + boostBonus + 8;
    const maxAllowedDist = maxAllowedSpeed * dt * 1.45 + 3.2;

    let nx = clamp(payload.x, -DISTRICT.boundsHalf, DISTRICT.boundsHalf);
    let nz = clamp(payload.z, -DISTRICT.boundsHalf, DISTRICT.boundsHalf);
    const movedDist = distXZ(player.x, player.z, nx, nz);
    if (movedDist > maxAllowedDist) {
      // Soft clamp suspicious jump back to legal envelope
      const ratio = maxAllowedDist / movedDist;
      nx = player.x + (nx - player.x) * ratio;
      nz = player.z + (nz - player.z) * ratio;
      meta.inputViolationCount++;
    }

    // Resolve building collisions server-side
    for (const b of DISTRICT_BUILDINGS) {
      const pushed = resolveCircleBuildingPush(nx, nz, 1.0, b);
      nx = pushed.x;
      nz = pushed.z;
    }

    player.x = nx;
    player.y = clamp(payload.y, 0, 4);
    player.z = nz;
    player.yaw = wrapAngle(payload.yaw);
    player.pitch = clamp(Number(payload.pitch) || 0, -0.5, 0.5);
    player.roll = clamp(Number(payload.roll) || 0, -0.75, 0.75);
    player.speed = clamp(payload.speed, -scooter.reverseSpeed - 2, maxAllowedSpeed);
    const anim: RiderAnimState = payload.animState === 'drifting' ? 'drifting' : 'riding';
    player.animState = anim;
  }

  private handleAction(client: Client, payload: ActionMessage) {
    if (!payload || typeof payload !== 'object') return;
    const player = this.state.players.get(client.sessionId);
    if (!player) return;

    switch (payload.type) {
      case 'update_profile': {
        // Security fix: disallow mid-match scooter/maxHp swaps
        if (this.state.phase !== 'lobby') return;
        const clean = this.sanitizeProfile(payload.profile);
        player.name = clean.name;
        player.characterId = clean.characterId;
        player.scooterId = clean.scooterId;
        player.paintHex = clean.paintHex;
        player.helmetId = clean.helmetId;
        player.cosmeticId = clean.cosmeticId;
        player.maxHp = SCOOTERS[clean.scooterId].maxHp;
        player.hp = player.maxHp;
        break;
      }
      case 'set_environment': {
        if (client.sessionId !== this.state.hostSessionId) return;
        if (typeof payload.environment === 'string' && VALID_ENVS.has(payload.environment)) {
          this.state.environment = payload.environment;
        }
        if (typeof payload.trafficDensity === 'string' && VALID_DENSITIES.has(payload.trafficDensity)) {
          this.state.trafficDensity = payload.trafficDensity;
        }
        break;
      }
      case 'set_ready': {
        player.ready = Boolean(payload.ready);
        break;
      }
      case 'select_mode': {
        if (client.sessionId !== this.state.hostSessionId || this.state.phase !== 'lobby') return;
        if (typeof payload.mode === 'string' && VALID_MODES.has(payload.mode)) {
          this.state.mode = payload.mode;
          this.state.timeRemaining = GAME_MODES[payload.mode as GameModeId].durationSec;
        }
        if (typeof payload.aiCount === 'number') {
          this.state.aiCount = clamp(Math.floor(payload.aiCount), 0, 5);
        }
        break;
      }
      case 'start_match': {
        if (client.sessionId !== this.state.hostSessionId || this.state.phase !== 'lobby') return;
        if (typeof payload.mode === 'string' && VALID_MODES.has(payload.mode)) {
          this.state.mode = payload.mode;
        }
        if (typeof payload.aiCount === 'number') {
          this.state.aiCount = clamp(Math.floor(payload.aiCount), 0, 5);
        }
        this.startMatch();
        break;
      }
      case 'rematch': {
        if (client.sessionId !== this.state.hostSessionId) return;
        this.startMatch();
        break;
      }
      case 'punch': {
        if (this.state.phase !== 'playing') return;
        this.performPunch(player, payload.aimYaw);
        break;
      }
      case 'steal': {
        if (this.state.phase !== 'playing') return;
        this.tryStealParcel(player);
        break;
      }
      case 'use_powerup': {
        if (this.state.phase !== 'playing') return;
        this.performPowerUp(player, payload.aimYaw);
        break;
      }
      case 'horn': {
        const meta = this.playerMeta.get(player.id);
        if (!meta || this.simTime - meta.lastHornAt < 1.2) return;
        meta.lastHornAt = this.simTime;
        this.broadcast('event', {
          kind: 'horn',
          actorId: player.id,
          event: 'horn_taunt',
          x: player.x,
          y: player.y,
          z: player.z,
        } satisfies GameEventBroadcast);
        break;
      }
    }
  }

  private performPunch(attacker: PlayerState, aimYaw?: number) {
    const meta = this.playerMeta.get(attacker.id);
    if (!meta || attacker.eliminated || this.simTime < attacker.stunUntil || meta.respawnAt > 0) return;
    if (this.simTime - meta.lastPunchAt < COMBAT_CONSTANTS.PUNCH_COOLDOWN_SEC) return;
    meta.lastPunchAt = this.simTime;

    const yaw = typeof aimYaw === 'number' && Number.isFinite(aimYaw) ? aimYaw : attacker.yaw;
    let bestTarget: PlayerState | null = null;
    let bestDist = Infinity;
    this.state.players.forEach((other) => {
      if (other.id === attacker.id || other.eliminated) return;
      if (this.simTime < other.invulnUntil) return;
      const d = distXZ(attacker.x, attacker.z, other.x, other.z);
      if (
        d < bestDist &&
        isWithinPunchArc(
          attacker.x,
          attacker.z,
          yaw,
          other.x,
          other.z,
          COMBAT_CONSTANTS.PUNCH_RANGE,
          COMBAT_CONSTANTS.PUNCH_ARC_COS
        )
      ) {
        bestDist = d;
        bestTarget = other;
      }
    });

    if (bestTarget) {
      const target = bestTarget as PlayerState;
      this.applyHit(attacker, target, COMBAT_CONSTANTS.PUNCH_DAMAGE, 'punch_hit', 'got_punched', true);
    } else {
      this.broadcast('event', {
        kind: 'hit',
        actorId: attacker.id,
        x: attacker.x,
        y: attacker.y,
        z: attacker.z,
        value: 0,
      } satisfies GameEventBroadcast);
    }
  }

  private tryStealParcel(thief: PlayerState) {
    if (thief.hasParcelId || thief.eliminated || this.simTime < thief.stunUntil) return;
    this.state.players.forEach((target) => {
      if (thief.hasParcelId || target.id === thief.id || !target.hasParcelId) return;
      if (this.simTime < target.shieldUntil) return;
      if (distXZ(thief.x, thief.z, target.x, target.z) <= COMBAT_CONSTANTS.STEAL_RANGE) {
        this.transferParcel(target, thief);
      }
    });
  }

  private transferParcel(from: PlayerState, to: PlayerState) {
    const parcel = this.state.parcels.get(from.hasParcelId);
    if (!parcel) {
      from.hasParcelId = '';
      return;
    }
    from.hasParcelId = '';
    to.hasParcelId = parcel.id;
    parcel.holderId = to.id;
    to.steals += 1;
    to.score += this.state.mode === 'chaos_arena' ? 60 : 40;
    this.setAnnouncement(`${to.name} stole ${from.name}'s parcel`);
    this.broadcast('event', {
      kind: 'parcel_steal',
      actorId: to.id,
      targetId: from.id,
      event: 'parcel_steal',
      x: to.x,
      y: to.y,
      z: to.z,
      text: parcel.label,
    } satisfies GameEventBroadcast);
  }

  private dropHeldParcel(player: PlayerState) {
    if (!player.hasParcelId) return;
    const parcel = this.state.parcels.get(player.hasParcelId);
    player.hasParcelId = '';
    if (parcel) {
      parcel.holderId = '';
      parcel.x = clamp(player.x + (Math.random() - 0.5) * 2.2, -DISTRICT.boundsHalf + 4, DISTRICT.boundsHalf - 4);
      parcel.y = 0.7;
      parcel.z = clamp(player.z + (Math.random() - 0.5) * 2.2, -DISTRICT.boundsHalf + 4, DISTRICT.boundsHalf - 4);
      parcel.droppedAt = this.simTime;
    }
  }

  private performPowerUp(player: PlayerState, aimYaw?: number) {
    if (player.eliminated || !player.powerUp || this.simTime < player.stunUntil || player.powerUpCooldown > 0) return;
    const puId = player.powerUp as PowerUpId;
    const def = POWER_UPS[puId];
    if (!def) return;

    player.powerUp = '';
    player.powerUpCooldown = 0.5;
    const yaw = typeof aimYaw === 'number' && Number.isFinite(aimYaw) ? aimYaw : player.yaw;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);

    if (puId === 'speed_boost') {
      player.boostUntil = this.simTime + def.durationSec;
      this.broadcast('event', {
        kind: 'powerup_used',
        actorId: player.id,
        powerUp: puId,
        event: 'speed_boost',
        x: player.x,
        y: player.y,
        z: player.z,
      } satisfies GameEventBroadcast);
      return;
    }

    if (puId === 'shield') {
      player.shieldUntil = this.simTime + def.durationSec;
      this.broadcast('event', {
        kind: 'powerup_used',
        actorId: player.id,
        powerUp: puId,
        x: player.x,
        y: player.y,
        z: player.z,
      } satisfies GameEventBroadcast);
      return;
    }

    if (puId === 'chappal' || puId === 'coconut' || puId === 'rocket') {
      const proj = new ProjectileState();
      proj.id = `pr_${++this.seqCounter}`;
      proj.ownerId = player.id;
      proj.kind = puId;
      proj.x = player.x + fwdX * 1.9;
      proj.y = 1.1;
      proj.z = player.z + fwdZ * 1.9;
      proj.vx = fwdX * def.speed;
      proj.vy = puId === 'coconut' ? 3.5 : 0;
      proj.vz = fwdZ * def.speed;
      proj.ttl = def.durationSec;
      this.state.projectiles.set(proj.id, proj);

      this.broadcast('event', {
        kind: 'powerup_used',
        actorId: player.id,
        powerUp: puId,
        event: puId === 'rocket' ? 'launch_rocket' : 'throw_chappal',
        x: player.x,
        y: player.y,
        z: player.z,
      } satisfies GameEventBroadcast);
      return;
    }

    // Hazards: smoke_bomb, oil_spill, shock_trap
    const hz = new HazardState();
    hz.id = `hz_${++this.seqCounter}`;
    hz.ownerId = player.id;
    hz.kind = puId;
    hz.x = clamp(player.x - fwdX * 2.5, -DISTRICT.boundsHalf + 3, DISTRICT.boundsHalf - 3);
    hz.y = 0.1;
    hz.z = clamp(player.z - fwdZ * 2.5, -DISTRICT.boundsHalf + 3, DISTRICT.boundsHalf - 3);
    hz.radius = def.radius;
    hz.expiresAt = this.simTime + def.durationSec;
    this.state.hazards.set(hz.id, hz);

    this.broadcast('event', {
      kind: 'powerup_used',
      actorId: player.id,
      powerUp: puId,
      x: hz.x,
      y: hz.y,
      z: hz.z,
    } satisfies GameEventBroadcast);
  }

  private applyHit(
    attacker: PlayerState | null,
    target: PlayerState,
    damage: number,
    attackerEvent?: 'punch_hit' | 'launch_rocket',
    victimEvent?: 'got_punched' | 'fall_off',
    allowSteal = false
  ) {
    if (target.eliminated || this.simTime < target.invulnUntil) return;

    if (this.simTime < target.shieldUntil) {
      target.shieldUntil = 0; // shield breaks cleanly
      this.broadcast('event', {
        kind: 'hit',
        actorId: attacker?.id,
        targetId: target.id,
        x: target.x,
        y: target.y,
        z: target.z,
        value: 0,
        text: 'Shield blocked',
      } satisfies GameEventBroadcast);
      return;
    }

    target.hp = Math.max(0, target.hp - damage);
    target.lastAttackerId = attacker?.id ?? '';

    if (attacker && attacker.id !== target.id && this.state.mode === 'chaos_arena') {
      attacker.score += 25;
    }

    if (allowSteal && attacker && target.hasParcelId && !attacker.hasParcelId) {
      this.transferParcel(target, attacker);
    } else if (target.hasParcelId && (damage >= 30 || target.hp <= 0)) {
      this.dropHeldParcel(target);
    }

    this.broadcast('event', {
      kind: 'hit',
      actorId: attacker?.id,
      targetId: target.id,
      event: victimEvent ?? 'got_punched',
      x: target.x,
      y: target.y,
      z: target.z,
      value: damage,
    } satisfies GameEventBroadcast);

    if (attacker && attackerEvent) {
      this.broadcast('event', {
        kind: 'voice',
        actorId: attacker.id,
        event: attackerEvent,
        x: attacker.x,
        y: attacker.y,
        z: attacker.z,
      } satisfies GameEventBroadcast);
    }

    if (target.hp <= 0) {
      this.handleKnockdown(attacker, target);
    } else if (damage >= 28) {
      // Brief tumble on heavy hits
      target.stunUntil = this.simTime + COMBAT_CONSTANTS.FALL_DURATION_SEC;
      target.animState = 'fallen';
      target.speed = 0;
      const meta = this.playerMeta.get(target.id);
      if (meta) meta.recoverAt = target.stunUntil + COMBAT_CONSTANTS.RECOVER_DURATION_SEC;
    }
  }

  private handleKnockdown(attacker: PlayerState | null, victim: PlayerState) {
    this.dropHeldParcel(victim);
    victim.animState = 'fallen';
    victim.speed = 0;
    victim.streak = 0;
    const modeDef = GAME_MODES[this.state.mode as GameModeId] ?? GAME_MODES.parcel_wars;

    if (attacker && attacker.id !== victim.id) {
      attacker.kos += 1;
      attacker.streak += 1;
      if (attacker.streak > attacker.bestStreak) attacker.bestStreak = attacker.streak;
      const pts = this.state.mode === 'street_deathmatch'
        ? 100 + Math.min(attacker.streak - 1, 4) * 25
        : this.state.mode === 'chaos_arena' ? 80 : 35;
      attacker.score += pts;
      this.setAnnouncement(`${attacker.name} knocked out ${victim.name}`);
      if (attacker.streak >= 2) {
        this.broadcast('event', {
          kind: 'voice',
          actorId: attacker.id,
          event: 'deathmatch_streak',
          x: attacker.x,
          y: attacker.y,
          z: attacker.z,
        } satisfies GameEventBroadcast);
      }
    }

    if (!modeDef.respawnAllowed) {
      victim.eliminated = true;
      victim.animState = 'eliminated';
      this.broadcast('event', {
        kind: 'eliminate',
        actorId: attacker?.id,
        targetId: victim.id,
        event: 'fall_off',
        text: `${victim.name} eliminated`,
        x: victim.x,
        y: victim.y,
        z: victim.z,
      } satisfies GameEventBroadcast);
    } else {
      const meta = this.playerMeta.get(victim.id);
      if (meta) meta.respawnAt = this.simTime + COMBAT_CONSTANTS.RESPAWN_DELAY_SEC;
      this.broadcast('event', {
        kind: 'ko',
        actorId: attacker?.id,
        targetId: victim.id,
        event: 'fall_off',
        x: victim.x,
        y: victim.y,
        z: victim.z,
      } satisfies GameEventBroadcast);
    }
  }

  private setAnnouncement(text: string) {
    this.state.announcement = text;
    this.lastAnnouncementAt = this.simTime;
  }

  private tick(dt: number) {
    this.simTime += dt;

    if (this.state.phase === 'countdown') {
      this.state.countdownSec = Math.max(0, this.state.countdownSec - dt);
      const ceilVal = Math.ceil(this.state.countdownSec);
      if (ceilVal !== this.lastCountdownInt && ceilVal >= 0) {
        this.lastCountdownInt = ceilVal;
        this.broadcast('event', {
          kind: 'countdown',
          value: ceilVal,
          text: ceilVal > 0 ? String(ceilVal) : 'CHALO!',
        } satisfies GameEventBroadcast);
      }
      if (this.state.countdownSec <= 0) {
        this.state.phase = 'playing';
        this.state.announcement = 'CHALO! Masala Chowk is live';
      }
      return;
    }

    if (this.state.phase !== 'playing') return;

    this.state.matchTime += dt;
    this.state.timeRemaining = Math.max(0, this.state.timeRemaining - dt);
    if (this.simTime - this.lastAnnouncementAt > 3.2 && this.state.announcement) {
      this.state.announcement = '';
    }

    const modeDef = GAME_MODES[this.state.mode as GameModeId] ?? GAME_MODES.parcel_wars;

    // Safe zone shrink for Survival Run
    if (modeDef.shrinkHazard) {
      const progress = clamp(this.state.matchTime / modeDef.durationSec, 0, 1);
      this.state.safeZoneRadius =
        DISTRICT.safeZoneMaxRadius + (DISTRICT.safeZoneMinRadius - DISTRICT.safeZoneMaxRadius) * progress;
    }

    // Update players (respawns, survival time, cooldowns, safe zone)
    let aliveCount = 0;
    this.state.players.forEach((p) => {
      const meta = this.playerMeta.get(p.id);
      if (p.powerUpCooldown > 0) p.powerUpCooldown = Math.max(0, p.powerUpCooldown - dt);
      if (p.eliminated) return;
      aliveCount++;
      p.survivalTime += dt;

      if (meta && meta.respawnAt > 0 && this.simTime >= meta.respawnAt) {
        const sp = PLAYER_SPAWNS[Math.floor(Math.random() * PLAYER_SPAWNS.length)];
        meta.respawnAt = 0;
        p.x = sp.x;
        p.y = 0;
        p.z = sp.z;
        p.yaw = sp.yaw;
        p.hp = p.maxHp;
        p.animState = 'riding';
        p.stunUntil = 0;
        p.invulnUntil = this.simTime + COMBAT_CONSTANTS.INVULN_AFTER_RECOVER_SEC;
        this.broadcast('event', {
          kind: 'voice',
          actorId: p.id,
          event: 'respawn',
          x: p.x,
          y: p.y,
          z: p.z,
        } satisfies GameEventBroadcast);
      } else if (meta && meta.recoverAt > 0 && this.simTime >= meta.recoverAt && p.animState !== 'riding') {
        meta.recoverAt = 0;
        p.animState = 'riding';
        p.invulnUntil = this.simTime + COMBAT_CONSTANTS.INVULN_AFTER_RECOVER_SEC;
      } else if (p.animState === 'fallen' && this.simTime >= p.stunUntil) {
        p.animState = 'recovering';
      }

      if (modeDef.shrinkHazard && distXZ(p.x, p.z, 0, 0) > this.state.safeZoneRadius) {
        this.applyHit(null, p, 9 * dt);
      }

      if (p.isBot) {
        this.updateBot(p, dt);
      }
    });

    this.updatePowerUpNodes();
    this.updateParcels();
    this.updateProjectiles(dt);
    this.updateHazards();

    // Check match end conditions
    const highestScore = Array.from(this.state.players.values()).reduce(
      (max, p) => Math.max(max, p.score),
      0
    );
    const shouldEnd =
      this.state.timeRemaining <= 0 ||
      (modeDef.shrinkHazard && this.state.players.size > 1 && aliveCount <= 1) ||
      (!modeDef.shrinkHazard && highestScore >= modeDef.targetScore);

    if (shouldEnd) {
      this.finishMatch();
    }
  }

  private updateBot(bot: PlayerState, dt: number) {
    const brain = this.botBrains.get(bot.id);
    const meta = this.playerMeta.get(bot.id);
    if (!brain || !meta || bot.eliminated || this.simTime < bot.stunUntil || meta.respawnAt > 0) return;

    // Pick navigation target: parcel zone > parcel > rival > waypoint
    let tx = 0;
    let tz = 0;
    let hasGoal = false;

    if (bot.hasParcelId) {
      const parcel = this.state.parcels.get(bot.hasParcelId);
      const zone = DELIVERY_ZONES.find((z) => z.id === parcel?.targetZoneId) ?? DELIVERY_ZONES[0];
      tx = zone.x;
      tz = zone.z;
      hasGoal = true;
    } else if (this.state.mode === 'parcel_wars' || this.state.mode === 'chaos_arena') {
      let closestD = Infinity;
      this.state.parcels.forEach((parcel) => {
        if (!parcel.holderId) {
          const d = distXZ(bot.x, bot.z, parcel.x, parcel.z);
          if (d < closestD) {
            closestD = d;
            tx = parcel.x;
            tz = parcel.z;
            hasGoal = true;
          }
        }
      });
    }

    if (!hasGoal) {
      const modeDef = GAME_MODES[this.state.mode as GameModeId] ?? GAME_MODES.parcel_wars;
      if (modeDef.shrinkHazard && distXZ(bot.x, bot.z, 0, 0) > this.state.safeZoneRadius * 0.72) {
        tx = 0;
        tz = 0;
      } else {
        const wp = AI_WAYPOINTS.find((w) => w.id === brain.waypointId) ?? AI_WAYPOINTS[0];
        if (distXZ(bot.x, bot.z, wp.x, wp.z) < 7.5) {
          const nextId = wp.neighbors[Math.floor(Math.random() * wp.neighbors.length)];
          brain.waypointId = nextId;
          brain.steerJitter = (Math.random() - 0.5) * 0.25;
        }
        const nextWp = AI_WAYPOINTS.find((w) => w.id === brain.waypointId) ?? wp;
        tx = nextWp.x;
        tz = nextWp.z;
      }
    }

    const desiredYaw = Math.atan2(tx - bot.x, tz - bot.z);
    const diff = wrapAngle(desiredYaw - bot.yaw);
    const scooter = SCOOTERS[bot.scooterId as ScooterId] ?? SCOOTERS.chai_express;
    const speedFactor = this.simTime < bot.boostUntil ? 1.15 : 0.56;
    const targetSpeed = scooter.maxSpeed * speedFactor;

    bot.yaw = wrapAngle(bot.yaw + clamp(diff + brain.steerJitter * 0.15, -scooter.turnRate * dt, scooter.turnRate * dt));
    bot.speed = Math.min(targetSpeed, bot.speed + scooter.accel * 0.85 * dt);
    bot.animState = Math.abs(diff) > 0.45 ? 'drifting' : 'riding';
    bot.roll = clamp(-diff * 0.35, -0.35, 0.35);

    let nx = clamp(bot.x + Math.sin(bot.yaw) * bot.speed * dt, -DISTRICT.boundsHalf + 2, DISTRICT.boundsHalf - 2);
    let nz = clamp(bot.z + Math.cos(bot.yaw) * bot.speed * dt, -DISTRICT.boundsHalf + 2, DISTRICT.boundsHalf - 2);
    for (const b of DISTRICT_BUILDINGS) {
      const pushed = resolveCircleBuildingPush(nx, nz, 1.0, b);
      if (pushed.hit) {
        nx = pushed.x;
        nz = pushed.z;
        bot.yaw = wrapAngle(bot.yaw + 0.85 * dt * 4);
      }
    }
    bot.x = nx;
    bot.z = nz;

    // Bot combat & power-up usage
    if (this.simTime >= brain.nextActionAt) {
      brain.nextActionAt = this.simTime + 1.8 + Math.random() * 1.4;
      this.state.players.forEach((other) => {
        if (other.id === bot.id || other.eliminated) return;
        const d = distXZ(bot.x, bot.z, other.x, other.z);
        if (d < COMBAT_CONSTANTS.PUNCH_RANGE) {
          this.performPunch(bot, Math.atan2(other.x - bot.x, other.z - bot.z));
        } else if (bot.powerUp && d < 22) {
          this.performPowerUp(bot, Math.atan2(other.x - bot.x, other.z - bot.z));
        }
      });
    }
  }

  private updatePowerUpNodes() {
    const respawnSec = this.state.mode === 'chaos_arena' ? 4.5 : 8.5;
    this.state.powerUps.forEach((node) => {
      if (!node.active) {
        if (this.simTime >= node.respawnAt) {
          node.active = true;
          node.kind = POWER_UP_IDS[Math.floor(Math.random() * POWER_UP_IDS.length)];
        }
        return;
      }
      this.state.players.forEach((p) => {
        if (!node.active || p.eliminated || p.powerUp) return;
        if (distXZ(p.x, p.z, node.x, node.z) <= COMBAT_CONSTANTS.POWERUP_PICKUP_RANGE) {
          p.powerUp = node.kind;
          node.active = false;
          node.respawnAt = this.simTime + respawnSec;
        }
      });
    });
  }

  private updateParcels() {
    this.state.parcels.forEach((parcel) => {
      if (parcel.holderId) {
        const holder = this.state.players.get(parcel.holderId);
        if (!holder || holder.eliminated) {
          parcel.holderId = '';
          return;
        }
        parcel.x = holder.x;
        parcel.y = holder.y + 1.85;
        parcel.z = holder.z;

        const zone = DELIVERY_ZONES.find((z) => z.id === parcel.targetZoneId);
        if (zone && distXZ(holder.x, holder.z, zone.x, zone.z) <= COMBAT_CONSTANTS.DELIVERY_RANGE) {
          holder.score += parcel.bonus;
          holder.deliveries += 1;
          holder.hasParcelId = '';
          this.setAnnouncement(`${holder.name} delivered ${parcel.label}`);
          this.broadcast('event', {
            kind: 'delivery',
            actorId: holder.id,
            event: 'delivery_success',
            x: zone.x,
            y: 1.0,
            z: zone.z,
            text: `+${parcel.bonus} ${parcel.label}`,
          } satisfies GameEventBroadcast);
          this.spawnParcel(parcel.id);
        }
        return;
      }

      // Free parcel pickup
      if (this.simTime - parcel.droppedAt < 0.7) return;
      this.state.players.forEach((p) => {
        if (parcel.holderId || p.eliminated || p.hasParcelId || this.simTime < p.stunUntil) return;
        if (distXZ(p.x, p.z, parcel.x, parcel.z) <= COMBAT_CONSTANTS.PARCEL_PICKUP_RANGE) {
          parcel.holderId = p.id;
          p.hasParcelId = parcel.id;
          this.broadcast('event', {
            kind: 'parcel_pickup',
            actorId: p.id,
            event: 'parcel_pickup',
            x: p.x,
            y: p.y,
            z: p.z,
            text: parcel.label,
          } satisfies GameEventBroadcast);
        }
      });
    });
  }

  private updateProjectiles(dt: number) {
    this.state.projectiles.forEach((proj, id) => {
      proj.ttl -= dt;
      proj.x += proj.vx * dt;
      proj.z += proj.vz * dt;
      if (proj.kind === 'coconut') {
        proj.vy -= 14 * dt;
        proj.y += proj.vy * dt;
        if (proj.y < 0.45) {
          proj.y = 0.45;
          proj.vy = Math.abs(proj.vy) * 0.55;
        }
      }

      const def = POWER_UPS[proj.kind as PowerUpId];
      let remove = proj.ttl <= 0 || Math.abs(proj.x) > DISTRICT.boundsHalf || Math.abs(proj.z) > DISTRICT.boundsHalf;

      // Building hit
      if (!remove) {
        for (const b of DISTRICT_BUILDINGS) {
          const hit = resolveCircleBuildingPush(proj.x, proj.z, 0.5, b);
          if (hit.hit) {
            remove = true;
            if (proj.kind === 'rocket') this.detonateRocket(proj);
            break;
          }
        }
      }

      // Player hit
      if (!remove) {
        this.state.players.forEach((p) => {
          if (remove || p.id === proj.ownerId || p.eliminated) return;
          if (distXZ(p.x, p.z, proj.x, proj.z) <= Math.max(1.8, def.radius * 0.7)) {
            remove = true;
            if (proj.kind === 'rocket') {
              this.detonateRocket(proj);
            } else {
              const owner = this.state.players.get(proj.ownerId) ?? null;
              this.applyHit(owner, p, def.damage, undefined, 'got_punched', true);
            }
          }
        });
      }

      if (remove) {
        this.state.projectiles.delete(id);
      }
    });
  }

  private detonateRocket(proj: ProjectileState) {
    const owner = this.state.players.get(proj.ownerId) ?? null;
    const def = POWER_UPS.rocket;
    this.broadcast('event', {
      kind: 'explosion',
      actorId: proj.ownerId,
      event: 'explosion',
      x: proj.x,
      y: proj.y,
      z: proj.z,
      value: def.radius,
    } satisfies GameEventBroadcast);
    this.state.players.forEach((p) => {
      if (p.eliminated || p.id === proj.ownerId) return;
      if (distXZ(p.x, p.z, proj.x, proj.z) <= def.radius) {
        this.applyHit(owner, p, def.damage, undefined, 'fall_off', true);
      }
    });
  }

  private updateHazards() {
    this.state.hazards.forEach((hz, id) => {
      if (this.simTime >= hz.expiresAt) {
        this.state.hazards.delete(id);
        return;
      }
      if (hz.kind === 'smoke_bomb') return; // visual concealment hazard
      const def = POWER_UPS[hz.kind as PowerUpId];
      if (!def) return;
      this.state.players.forEach((p) => {
        if (p.eliminated || p.id === hz.ownerId) return;
        if (this.simTime < p.stunUntil || this.simTime < p.invulnUntil) return;
        if (distXZ(p.x, p.z, hz.x, hz.z) <= hz.radius * 0.72) {
          const owner = this.state.players.get(hz.ownerId) ?? null;
          this.applyHit(owner, p, def.damage, undefined, 'fall_off', true);
          if (hz.kind === 'shock_trap') {
            this.state.hazards.delete(id);
          }
        }
      });
    });
  }

  private finishMatch() {
    this.state.phase = 'results';
    const rows = rankResults(
      Array.from(this.state.players.values()).map((p) => ({
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        characterId: p.characterId as CharacterId,
        scooterId: p.scooterId as ScooterId,
        paintHex: p.paintHex,
        score: p.score,
        deliveries: p.deliveries,
        steals: p.steals,
        kos: p.kos,
        survivalTime: p.survivalTime,
        bestStreak: p.bestStreak,
      })) as Omit<MatchResultRow, 'rank'>[]
    );
    const winner = rows[0];
    this.state.winnerSessionId = winner?.id ?? '';
    this.state.winnerName = winner?.name ?? 'Draw';
    this.state.announcement = `${this.state.winnerName} wins Masala Chowk`;
    this.broadcast('results', rows);
    logInfo('Room', `Match ended in ${this.roomId}`, { winner: this.state.winnerName });
  }
}
