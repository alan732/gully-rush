import { schema, t, type SchemaType } from '@colyseus/schema';

export const PlayerState = schema(
  {
    id: t.string().default(''),
    name: t.string().default('Rider'),
    isBot: t.boolean().default(false),
    connected: t.boolean().default(true),
    ready: t.boolean().default(false),
    characterId: t.string().default('bunty'),
    scooterId: t.string().default('chai_express'),
    paintHex: t.string().default('#F59E0B'),
    helmetId: t.string().default('open_face'),
    cosmeticId: t.string().default('none'),

    x: t.float32().default(0),
    y: t.float32().default(0),
    z: t.float32().default(0),
    yaw: t.float32().default(0),
    pitch: t.float32().default(0),
    roll: t.float32().default(0),
    speed: t.float32().default(0),
    animState: t.string().default('riding'),

    hp: t.uint16().default(100),
    maxHp: t.uint16().default(100),
    score: t.int32().default(0),
    deliveries: t.uint16().default(0),
    steals: t.uint16().default(0),
    kos: t.uint16().default(0),
    streak: t.uint8().default(0),
    bestStreak: t.uint8().default(0),
    eliminated: t.boolean().default(false),
    survivalTime: t.float32().default(0),

    hasParcelId: t.string().default(''),
    powerUp: t.string().default(''),
    powerUpCooldown: t.float32().default(0),
    shieldUntil: t.float32().default(0),
    boostUntil: t.float32().default(0),
    invulnUntil: t.float32().default(0),
    stunUntil: t.float32().default(0),
    lastAttackerId: t.string().default(''),
  },
  'PlayerState'
);
export type PlayerState = SchemaType<typeof PlayerState>;

export const ParcelState = schema(
  {
    id: t.string().default(''),
    x: t.float32().default(0),
    y: t.float32().default(0.7),
    z: t.float32().default(0),
    holderId: t.string().default(''),
    targetZoneId: t.string().default('dz_north'),
    label: t.string().default('Hot Dabba'),
    bonus: t.uint16().default(100),
    droppedAt: t.float32().default(0),
  },
  'ParcelState'
);
export type ParcelState = SchemaType<typeof ParcelState>;

export const PowerUpNodeState = schema(
  {
    id: t.string().default(''),
    kind: t.string().default('chappal'),
    x: t.float32().default(0),
    y: t.float32().default(0.9),
    z: t.float32().default(0),
    active: t.boolean().default(true),
    respawnAt: t.float32().default(0),
  },
  'PowerUpNodeState'
);
export type PowerUpNodeState = SchemaType<typeof PowerUpNodeState>;

export const ProjectileState = schema(
  {
    id: t.string().default(''),
    ownerId: t.string().default(''),
    kind: t.string().default('chappal'),
    x: t.float32().default(0),
    y: t.float32().default(1),
    z: t.float32().default(0),
    vx: t.float32().default(0),
    vy: t.float32().default(0),
    vz: t.float32().default(0),
    ttl: t.float32().default(2.0),
  },
  'ProjectileState'
);
export type ProjectileState = SchemaType<typeof ProjectileState>;

export const HazardState = schema(
  {
    id: t.string().default(''),
    ownerId: t.string().default(''),
    kind: t.string().default('oil_spill'),
    x: t.float32().default(0),
    y: t.float32().default(0.1),
    z: t.float32().default(0),
    radius: t.float32().default(4.0),
    expiresAt: t.float32().default(0),
  },
  'HazardState'
);
export type HazardState = SchemaType<typeof HazardState>;

export const GullyGameState = schema(
  {
    roomCode: t.string().default(''),
    mode: t.string().default('parcel_wars'),
    environment: t.string().default('evening'),
    trafficDensity: t.string().default('normal'),
    phase: t.string().default('lobby'),
    hostSessionId: t.string().default(''),
    aiCount: t.uint8().default(3),
    maxPlayers: t.uint8().default(6),
    countdownSec: t.float32().default(0),
    timeRemaining: t.float32().default(150),
    matchTime: t.float32().default(0),
    safeZoneRadius: t.float32().default(78),
    winnerSessionId: t.string().default(''),
    winnerName: t.string().default(''),
    announcement: t.string().default(''),
    players: t.map(PlayerState),
    parcels: t.map(ParcelState),
    powerUps: t.map(PowerUpNodeState),
    projectiles: t.map(ProjectileState),
    hazards: t.map(HazardState),
  },
  'GullyGameState'
);
export type GullyGameState = SchemaType<typeof GullyGameState>;
