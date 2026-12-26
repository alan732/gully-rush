import type {
  CharacterId,
  CosmeticId,
  GameModeId,
  HelmetId,
  PowerUpId,
  ScooterId,
} from '../types/game.js';

export interface GameModeDef {
  id: GameModeId;
  name: string;
  shortDesc: string;
  rules: string;
  durationSec: number;
  targetScore: number;
  respawnAllowed: boolean;
  accentHex: string;
  hasParcels: boolean;
  shrinkHazard: boolean;
}

export const GAME_MODES: Record<GameModeId, GameModeDef> = {
  parcel_wars: {
    id: 'parcel_wars',
    name: 'Parcel Wars',
    shortDesc: 'Grab, steal, and rush parcels to glowing delivery bays.',
    rules: 'Carry parcels to drop zones for 100 pts. Punch carriers to steal their box. Highest score when time ends wins.',
    durationSec: 150,
    targetScore: 800,
    respawnAllowed: true,
    accentHex: '#F59E0B',
    hasParcels: true,
    shrinkHazard: false,
  },
  street_deathmatch: {
    id: 'street_deathmatch',
    name: 'Street Deathmatch',
    shortDesc: 'Melee brawls, chappals, and rockets across Masala Chowk.',
    rules: 'Earn 100 pts per knockdown and streak bonuses. First to 800 pts or highest score wins.',
    durationSec: 135,
    targetScore: 800,
    respawnAllowed: true,
    accentHex: '#E11D48',
    hasParcels: false,
    shrinkHazard: false,
  },
  survival_run: {
    id: 'survival_run',
    name: 'Survival Run',
    shortDesc: 'One tough life in a closing dust storm around the chowk.',
    rules: 'Last rider standing wins. Stay inside the safe zone and avoid heavy crashes and rival traps.',
    durationSec: 120,
    targetScore: 1,
    respawnAllowed: false,
    accentHex: '#16A34A',
    hasParcels: false,
    shrinkHazard: true,
  },
  chaos_arena: {
    id: 'chaos_arena',
    name: 'Chaos Arena',
    shortDesc: 'Rapid power up spawns, turbo pads, and nonstop parcel mayhem.',
    rules: 'Everything scores. Deliveries grant 120 pts, steals 60 pts, knockdowns 80 pts, power up hits 25 pts.',
    durationSec: 120,
    targetScore: 1000,
    respawnAllowed: true,
    accentHex: '#0EA5E9',
    hasParcels: true,
    shrinkHazard: false,
  },
};

export const GAME_MODE_LIST: GameModeDef[] = Object.values(GAME_MODES);

export interface ScooterDef {
  id: ScooterId;
  name: string;
  tagline: string;
  maxSpeed: number; // m/s
  accel: number; // m/s^2
  reverseSpeed: number;
  brakePower: number;
  turnRate: number; // rad/s
  driftGrip: number;
  maxHp: number;
  defaultColor: string;
  accentColor: string;
  modelFile: string;
  bodyStyle: 'classic' | 'utility' | 'sport' | 'cargo';
}

export const SCOOTERS: Record<ScooterId, ScooterDef> = {
  vayu_classic: {
    id: 'vayu_classic',
    name: 'Vayu Classic',
    tagline: 'Rounded retro metal frame with fearless corner drift.',
    maxSpeed: 28,
    accel: 19,
    reverseSpeed: 9,
    brakePower: 28,
    turnRate: 2.55,
    driftGrip: 0.72,
    maxHp: 110,
    defaultColor: '#0EA5E9',
    accentColor: '#FEF3C7',
    modelFile: '/models/scooter_classic.glb',
    bodyStyle: 'classic',
  },
  chai_express: {
    id: 'chai_express',
    name: 'Chai Express',
    tagline: 'Balanced daily commuter built for weaving through traffic.',
    maxSpeed: 30,
    accel: 22,
    reverseSpeed: 10,
    brakePower: 30,
    turnRate: 2.8,
    driftGrip: 0.78,
    maxHp: 100,
    defaultColor: '#F59E0B',
    accentColor: '#181818',
    modelFile: '/models/scooter_classic.glb',
    bodyStyle: 'utility',
  },
  mirchi_gt: {
    id: 'mirchi_gt',
    name: 'Mirchi GT',
    tagline: 'Razor nose sporty scooter made for quick parcel escapes.',
    maxSpeed: 33.5,
    accel: 25,
    reverseSpeed: 11,
    brakePower: 32,
    turnRate: 3.0,
    driftGrip: 0.68,
    maxHp: 85,
    defaultColor: '#E11D48',
    accentColor: '#FDE68A',
    modelFile: '/models/scooter_sport.glb',
    bodyStyle: 'sport',
  },
  dabba_hauler: {
    id: 'dabba_hauler',
    name: 'Dabba Hauler',
    tagline: 'Heavy brass trimmed carrier that shrugs off rival bumps.',
    maxSpeed: 26.5,
    accel: 17.5,
    reverseSpeed: 8.5,
    brakePower: 26,
    turnRate: 2.35,
    driftGrip: 0.84,
    maxHp: 135,
    defaultColor: '#16A34A',
    accentColor: '#FACC15',
    modelFile: '/models/scooter_classic.glb',
    bodyStyle: 'cargo',
  },
};

export const SCOOTER_LIST: ScooterDef[] = Object.values(SCOOTERS);

export interface CharacterDef {
  id: CharacterId;
  name: string;
  nickname: string;
  bio: string;
  skinHex: string;
  shirtHex: string;
  pantsHex: string;
  helmetDefault: HelmetId;
  voicePitch: number;
  voiceId: 'male_energetic' | 'female_sharp' | 'male_deep' | 'female_warm';
  signatureLine: string;
}

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  bunty: {
    id: 'bunty',
    name: 'Bunty Sharma',
    nickname: 'Corner King',
    bio: 'Always late with chai and always proud of his drift mark.',
    skinHex: '#C68642',
    shirtHex: '#F97316',
    pantsHex: '#1E3A8A',
    helmetDefault: 'open_face',
    voicePitch: 1.04,
    voiceId: 'male_energetic',
    signatureLine: 'Arey bhai, side de na!',
  },
  pinky: {
    id: 'pinky',
    name: 'Pinky Verma',
    nickname: 'Chappal Sniper',
    bio: 'Never misses a moving mirror from thirty meters away.',
    skinHex: '#D59863',
    shirtHex: '#EC4899',
    pantsHex: '#312E81',
    helmetDefault: 'aviator',
    voicePitch: 1.06,
    voiceId: 'female_sharp',
    signatureLine: 'Yeh mera parcel hai, samjha?',
  },
  raju: {
    id: 'raju',
    name: 'Raju Nair',
    nickname: 'Turbo Dada',
    bio: 'Runs the shortcut alleys purely by memory and horn rhythm.',
    skinHex: '#8D5524',
    shirtHex: '#14B8A6',
    pantsHex: '#27272A',
    helmetDefault: 'turban',
    voicePitch: 0.9,
    voiceId: 'male_deep',
    signatureLine: 'Shortcut se aaya hoon boss!',
  },
  meera: {
    id: 'meera',
    name: 'Meera Patil',
    nickname: 'Spice Runner',
    bio: 'Zero scratches on her scooter, maximum chaos behind her.',
    skinHex: '#BA7E4E',
    shirtHex: '#EAB308',
    pantsHex: '#0F172A',
    helmetDefault: 'bandana',
    voicePitch: 0.98,
    voiceId: 'female_warm',
    signatureLine: 'Full speed ahead, bhag!',
  },
};

export const CHARACTER_LIST: CharacterDef[] = Object.values(CHARACTERS);

export const PAINT_SWATCHES: { name: string; hex: string }[] = [
  { name: 'Marigold Taxi', hex: '#F59E0B' },
  { name: 'Auto Green', hex: '#16A34A' },
  { name: 'Chilli Red', hex: '#E11D48' },
  { name: 'Peacock Blue', hex: '#0EA5E9' },
  { name: 'Masala Orange', hex: '#EA580C' },
  { name: 'Jamun Violet', hex: '#7C3AED' },
  { name: 'Chai Cream', hex: '#FDE68A' },
  { name: 'Asphalt Black', hex: '#27272A' },
];

export const HELMET_OPTIONS: { id: HelmetId; name: string }[] = [
  { id: 'open_face', name: 'Open Face' },
  { id: 'aviator', name: 'Aviator' },
  { id: 'bandana', name: 'Bandana' },
  { id: 'turban', name: 'Turban' },
];

export const COSMETIC_OPTIONS: { id: CosmeticId; name: string; desc: string }[] = [
  { id: 'none', name: 'Stock Look', desc: 'Clean street finish.' },
  { id: 'marigold_garland', name: 'Marigold Garland', desc: 'Fresh genda phool on the front apron.' },
  { id: 'delivery_flag', name: 'Bazaar Flag', desc: 'Bright pennant streaming behind the rack.' },
  { id: 'street_umbrella', name: 'Sun Umbrella', desc: 'Mini shade strapped to the rear carrier.' },
  { id: 'chrome_mirrors', name: 'Chrome Horns', desc: 'Twin polished mirrors and retro horns.' },
];

export interface PowerUpDef {
  id: PowerUpId;
  name: string;
  shortDesc: string;
  cooldownSec: number;
  durationSec: number;
  damage: number;
  radius: number;
  speed: number;
  knockback: number;
  colorHex: string;
  category: 'projectile' | 'buff' | 'hazard';
}

export const POWER_UPS: Record<PowerUpId, PowerUpDef> = {
  chappal: {
    id: 'chappal',
    name: 'Flying Chappal',
    shortDesc: 'Spinning homing sandal that knocks riders off course.',
    cooldownSec: 1.5,
    durationSec: 2.2,
    damage: 24,
    radius: 1.6,
    speed: 44,
    knockback: 11,
    colorHex: '#F97316',
    category: 'projectile',
  },
  coconut: {
    id: 'coconut',
    name: 'Nariyal Bomb',
    shortDesc: 'Heavy bouncing coconut that shatters shields.',
    cooldownSec: 2.0,
    durationSec: 3.0,
    damage: 32,
    radius: 2.4,
    speed: 34,
    knockback: 14,
    colorHex: '#A16207',
    category: 'projectile',
  },
  rocket: {
    id: 'rocket',
    name: 'Diwali Rocket',
    shortDesc: 'High speed whistling rocket with explosive blast.',
    cooldownSec: 3.0,
    durationSec: 2.8,
    damage: 48,
    radius: 6.5,
    speed: 54,
    knockback: 22,
    colorHex: '#E11D48',
    category: 'projectile',
  },
  smoke_bomb: {
    id: 'smoke_bomb',
    name: 'Dhua Bomb',
    shortDesc: 'Drops a thick masala smoke screen behind you.',
    cooldownSec: 3.5,
    durationSec: 6.0,
    damage: 0,
    radius: 7.5,
    speed: 0,
    knockback: 0,
    colorHex: '#94A3B8',
    category: 'hazard',
  },
  oil_spill: {
    id: 'oil_spill',
    name: 'Ghee Slick',
    shortDesc: 'Spills a slippery patch that spins chasing scooters.',
    cooldownSec: 2.8,
    durationSec: 11.0,
    damage: 12,
    radius: 4.2,
    speed: 0,
    knockback: 8,
    colorHex: '#422006',
    category: 'hazard',
  },
  speed_boost: {
    id: 'speed_boost',
    name: 'Cutting Chai Nitro',
    shortDesc: 'Blazing turbo surge with marigold sparks.',
    cooldownSec: 4.0,
    durationSec: 3.2,
    damage: 0,
    radius: 0,
    speed: 14,
    knockback: 0,
    colorHex: '#FACC15',
    category: 'buff',
  },
  shield: {
    id: 'shield',
    name: 'Brass Kavach',
    shortDesc: 'Golden barrier that absorbs punches, chappals, and blasts.',
    cooldownSec: 4.5,
    durationSec: 6.0,
    damage: 0,
    radius: 2.0,
    speed: 0,
    knockback: 6,
    colorHex: '#38BDF8',
    category: 'buff',
  },
  shock_trap: {
    id: 'shock_trap',
    name: 'Bazaar Trap',
    shortDesc: 'Armed road barricade cone that trips rival riders.',
    cooldownSec: 3.2,
    durationSec: 18.0,
    damage: 34,
    radius: 2.6,
    speed: 0,
    knockback: 16,
    colorHex: '#A855F7',
    category: 'hazard',
  },
};

export const POWER_UP_LIST: PowerUpDef[] = Object.values(POWER_UPS);
export const POWER_UP_IDS: PowerUpId[] = Object.keys(POWER_UPS) as PowerUpId[];

export const BOT_PROFILES = [
  { name: 'Chintu_Drift', characterId: 'bunty' as CharacterId, scooterId: 'chai_express' as ScooterId, paintHex: '#EA580C', helmetId: 'open_face' as HelmetId, cosmeticId: 'delivery_flag' as CosmeticId },
  { name: 'Dolly_Rocket', characterId: 'pinky' as CharacterId, scooterId: 'mirchi_gt' as ScooterId, paintHex: '#E11D48', helmetId: 'aviator' as HelmetId, cosmeticId: 'marigold_garland' as CosmeticId },
  { name: 'Golu_Gulli', characterId: 'raju' as CharacterId, scooterId: 'dabba_hauler' as ScooterId, paintHex: '#16A34A', helmetId: 'turban' as HelmetId, cosmeticId: 'street_umbrella' as CosmeticId },
  { name: 'Kavi_Express', characterId: 'meera' as CharacterId, scooterId: 'vayu_classic' as ScooterId, paintHex: '#0EA5E9', helmetId: 'bandana' as HelmetId, cosmeticId: 'chrome_mirrors' as CosmeticId },
  { name: 'Pappu_Turbo', characterId: 'bunty' as CharacterId, scooterId: 'mirchi_gt' as ScooterId, paintHex: '#F59E0B', helmetId: 'aviator' as HelmetId, cosmeticId: 'marigold_garland' as CosmeticId },
];

export const COMBAT_CONSTANTS = {
  PUNCH_RANGE: 3.9,
  PUNCH_ARC_COS: 0.25,
  PUNCH_DAMAGE: 22,
  PUNCH_COOLDOWN_SEC: 0.85,
  PUNCH_KNOCKBACK: 13,
  STEAL_RANGE: 4.1,
  PARCEL_PICKUP_RANGE: 3.2,
  DELIVERY_RANGE: 6.2,
  POWERUP_PICKUP_RANGE: 3.1,
  FALL_DURATION_SEC: 1.65,
  RECOVER_DURATION_SEC: 0.85,
  RESPAWN_DELAY_SEC: 2.6,
  INVULN_AFTER_RECOVER_SEC: 1.4,
  MAX_ROOM_PLAYERS: 6,
};
