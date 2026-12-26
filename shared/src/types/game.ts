export type GameModeId =
  | 'parcel_wars'
  | 'street_deathmatch'
  | 'survival_run'
  | 'chaos_arena';

export type MatchPhase = 'lobby' | 'countdown' | 'playing' | 'results';

export type PowerUpId =
  | 'chappal'
  | 'coconut'
  | 'rocket'
  | 'smoke_bomb'
  | 'oil_spill'
  | 'speed_boost'
  | 'shield'
  | 'shock_trap';

export type ScooterId =
  | 'vayu_classic'
  | 'chai_express'
  | 'mirchi_gt'
  | 'dabba_hauler';

export type CharacterId = 'bunty' | 'pinky' | 'raju' | 'meera';

export type HelmetId = 'open_face' | 'bandana' | 'turban' | 'aviator';

export type CosmeticId =
  | 'none'
  | 'marigold_garland'
  | 'delivery_flag'
  | 'street_umbrella'
  | 'chrome_mirrors';

export type RiderAnimState =
  | 'riding'
  | 'drifting'
  | 'fallen'
  | 'recovering'
  | 'eliminated';

export type AudioEventId =
  | 'parcel_pickup'
  | 'parcel_steal'
  | 'got_punched'
  | 'punch_hit'
  | 'throw_chappal'
  | 'launch_rocket'
  | 'explosion'
  | 'scooter_crash'
  | 'fall_off'
  | 'respawn'
  | 'speed_boost'
  | 'overtaken'
  | 'near_miss'
  | 'delivery_success'
  | 'match_win'
  | 'match_lose'
  | 'deathmatch_streak'
  | 'unexpected_collision'
  | 'close_call'
  | 'horn_taunt';

export interface PlayerProfile {
  name: string;
  characterId: CharacterId;
  scooterId: ScooterId;
  paintHex: string;
  helmetId: HelmetId;
  cosmeticId: CosmeticId;
}

export interface PlayerInputMessage {
  seq: number;
  throttle: number; // -1..1
  steer: number; // -1..1
  drift: boolean;
  boost: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  animState: RiderAnimState;
}

export type EnvironmentPreset = 'day' | 'evening' | 'night' | 'rain';
export type TrafficDensity = 'low' | 'normal' | 'heavy';

export interface ActionMessage {
  type: 'punch' | 'use_powerup' | 'horn' | 'steal' | 'set_ready' | 'start_match' | 'select_mode' | 'set_environment' | 'update_profile' | 'rematch';
  powerUp?: PowerUpId;
  mode?: GameModeId;
  environment?: EnvironmentPreset;
  trafficDensity?: TrafficDensity;
  ready?: boolean;
  aiCount?: number;
  profile?: PlayerProfile;
  aimYaw?: number;
}

export interface GameEventBroadcast {
  kind:
    | 'voice'
    | 'hit'
    | 'ko'
    | 'parcel_pickup'
    | 'parcel_steal'
    | 'delivery'
    | 'explosion'
    | 'powerup_used'
    | 'countdown'
    | 'horn'
    | 'announcement'
    | 'eliminate';
  actorId?: string;
  targetId?: string;
  event?: AudioEventId;
  powerUp?: PowerUpId;
  x?: number;
  y?: number;
  z?: number;
  text?: string;
  value?: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface MatchResultRow {
  id: string;
  name: string;
  isBot: boolean;
  characterId: CharacterId;
  scooterId: ScooterId;
  paintHex: string;
  score: number;
  deliveries: number;
  steals: number;
  kos: number;
  survivalTime: number;
  bestStreak: number;
  rank: number;
}
