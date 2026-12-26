import * as THREE from 'three';
import {
  AI_WAYPOINTS,
  BOOST_PADS,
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
  ROADSIDE_STALLS,
  SCOOTERS,
  SPEED_BREAKERS,
  clamp,
  distXZ,
  isWithinPunchArc,
  lerp,
  lerpAngle,
  rankResults,
  resolveCircleBuildingPush,
  wrapAngle,
  type CharacterId,
  type CosmeticId,
  type EnvironmentPreset,
  type GameEventBroadcast,
  type GameModeId,
  type GullyGameState,
  type HelmetId,
  type MatchPhase,
  type MatchResultRow,
  type PlayerProfile,
  type PowerUpId,
  type RiderAnimState,
  type ScooterId,
  type TrafficDensity,
} from '@gully-rush/shared';
import { AudioManager } from '../audio/AudioManager';
import { ScooterRiderEntity } from '../entities/ScooterRiderEntity';
import { TrafficSystem } from '../entities/TrafficSystem';
import { CameraRig } from '../gameplay/CameraRig';
import { InputManager } from '../gameplay/InputManager';
import { ParticleSystem } from '../gameplay/ParticleSystem';
import { NetworkClient } from '../net/NetworkClient';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import {
  createScooterPhysicsState,
  stepScooterPhysics,
  type ScooterPhysicsState,
} from '../physics/ScooterPhysics';
import { DistrictBuilder } from '../world/DistrictBuilder';
import { AssetLoader } from './AssetLoader';
import { logger } from './Logger';

export interface HudPlayerEntry {
  id: string;
  name: string;
  isBot: boolean;
  isLocal: boolean;
  x: number;
  z: number;
  yaw: number;
  score: number;
  hp: number;
  maxHp: number;
  hasParcel: boolean;
  color: string;
  eliminated: boolean;
}

export interface HudSnapshot {
  isPlaying: boolean;
  isMultiplayer: boolean;
  phase: MatchPhase;
  mode: GameModeId;
  timeRemaining: number;
  countdownText: string;
  speedKmh: number;
  hp: number;
  maxHp: number;
  score: number;
  boostCharge: number; // 0..1
  isDrifting: boolean;
  hasParcelId: string;
  parcelLabel: string;
  targetZoneLabel: string;
  targetZoneDirRad: number;
  targetZoneDistM: number;
  powerUp: PowerUpId | '';
  powerUpCooldown: number;
  hasShield: boolean;
  announcement: string;
  leaderboard: HudPlayerEntry[];
  parcels: { x: number; z: number; held: boolean }[];
  powerUpNodes: { x: number; z: number; active: boolean }[];
  zones: { id: string; x: number; z: number; color: string; active: boolean }[];
  localX: number;
  localZ: number;
  localYaw: number;
  safeZoneRadius: number;
  traffic: { x: number; z: number }[];
  roomCode: string;
  environment: EnvironmentPreset;
  trafficDensity: TrafficDensity;
  surface: string;
  fps: number;
  drawCalls: number;
}

interface SimRider {
  id: string;
  isLocal: boolean;
  isBot: boolean;
  profile: PlayerProfile;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  roll: number;
  speed: number;
  animState: RiderAnimState;
  hp: number;
  maxHp: number;
  score: number;
  deliveries: number;
  steals: number;
  kos: number;
  streak: number;
  bestStreak: number;
  eliminated: boolean;
  survivalTime: number;
  hasParcelId: string;
  powerUp: PowerUpId | '';
  powerUpCooldown: number;
  punchCooldown: number;
  shieldUntil: number;
  boostUntil: number;
  invulnUntil: number;
  stunUntil: number;
  recoverAt: number;
  respawnAt: number;
  boostCharge: number;
  nearMissCooldown: number;
  // Remote interpolation targets
  netX: number;
  netY: number;
  netZ: number;
  netYaw: number;
  netRoll: number;
  netSpeed: number;
  // AI brain
  waypointId: string;
  nextActionAt: number;
  entity: ScooterRiderEntity;
}

interface SimParcel {
  id: string;
  x: number;
  y: number;
  z: number;
  holderId: string;
  targetZoneId: string;
  label: string;
  bonus: number;
  droppedAt: number;
  mesh: THREE.Object3D;
}

interface SimPowerUpNode {
  id: string;
  kind: PowerUpId;
  x: number;
  y: number;
  z: number;
  active: boolean;
  respawnAt: number;
  mesh: THREE.Group;
}

interface SimProjectile {
  id: string;
  ownerId: string;
  kind: PowerUpId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ttl: number;
  mesh: THREE.Object3D;
}

interface SimHazard {
  id: string;
  ownerId: string;
  kind: PowerUpId;
  x: number;
  y: number;
  z: number;
  radius: number;
  expiresAt: number;
  mesh: THREE.Object3D;
}

const PARCEL_LABELS = ['Hot Tiffin', 'Masala Chai Box', 'Samosa Crate', 'Mithai Pack', 'Express Dabba', 'Secret Biryani'];

export class GameEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private timer = new THREE.Timer();
  private assets = new AssetLoader();
  public physics = new PhysicsWorld();
  private district!: DistrictBuilder;
  private traffic!: TrafficSystem;
  private cameraRig: CameraRig;
  private particles: ParticleSystem;
  public input = new InputManager();
  public audio = new AudioManager();
  public network = new NetworkClient();

  private showcaseRider: ScooterRiderEntity | null = null;
  private riders = new Map<string, SimRider>();
  private parcels = new Map<string, SimParcel>();
  private powerUpNodes = new Map<string, SimPowerUpNode>();
  private projectiles = new Map<string, SimProjectile>();
  private hazards = new Map<string, SimHazard>();
  private dynamicGroup = new THREE.Group();

  private showcasesGarageMode = false;
  private localProfile: PlayerProfile;
  private activeMode: GameModeId = 'parcel_wars';
  private activeEnvironment: EnvironmentPreset = 'evening';
  private activeTrafficDensity: TrafficDensity = 'normal';
  private localPhysics: ScooterPhysicsState = createScooterPhysicsState(0, 0, 0);
  private perfOverlayEnabled = false;
  private fpsSmooth = 60;
  private phase: MatchPhase = 'lobby';
  private isMatchActive = false;
  private isMultiplayer = false;
  private isPaused = false;
  private elapsed = 0;
  private simTime = 0;
  private countdownSec = 0;
  private lastCountdownInt = -1;
  private timeRemaining = 150;
  private safeZoneRadius = DISTRICT.safeZoneMaxRadius;
  private announcement = '';
  private announcementUntil = 0;
  private lastHudPush = 0;
  private seqCounter = 0;
  private lastCrashVoiceAt = -10;
  private lastHornAt = -10;

  private onHudUpdate?: (snap: HudSnapshot) => void;
  private onMatchResults?: (rows: MatchResultRow[], mode: GameModeId) => void;
  private onLobbyState?: (state: GullyGameState) => void;
  private onPauseToggle?: (paused: boolean) => void;
  private onDisconnect?: (msg: string) => void;

  constructor(canvas: HTMLCanvasElement, initialProfile: PlayerProfile) {
    this.localProfile = { ...initialProfile };
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;

    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.2, 260);
    this.cameraRig = new CameraRig(this.camera);
    this.particles = new ParticleSystem(this.scene);
    this.scene.add(this.dynamicGroup);
    this.timer.connect(document);

    this.input.setCallbacks({
      onPunch: () => this.triggerLocalPunch(),
      onUsePowerUp: () => this.triggerLocalPowerUp(),
      onHorn: () => this.triggerLocalHorn(),
      onPause: () => this.togglePause(),
      onTogglePerf: () => {
        this.perfOverlayEnabled = !this.perfOverlayEnabled;
        this.pushHudSnapshot();
      },
    });

    window.addEventListener('resize', this.handleResize);
  }

  bindCallbacks(cbs: {
    onHudUpdate: (snap: HudSnapshot) => void;
    onMatchResults: (rows: MatchResultRow[], mode: GameModeId) => void;
    onLobbyState: (state: GullyGameState) => void;
    onPauseToggle: (paused: boolean) => void;
    onDisconnect: (msg: string) => void;
  }) {
    this.onHudUpdate = cbs.onHudUpdate;
    this.onMatchResults = cbs.onMatchResults;
    this.onLobbyState = cbs.onLobbyState;
    this.onPauseToggle = cbs.onPauseToggle;
    this.onDisconnect = cbs.onDisconnect;
  }

  async init(): Promise<void> {
    await Promise.all([this.assets.preloadAll(), this.physics.init()]);
    this.district = new DistrictBuilder(this.scene, this.assets);
    this.district.build(this.physics.propBodies.map((p) => p.def));
    this.traffic = new TrafficSystem(this.scene, this.assets, this.physics);

    // Showcase scooter orbiting at the north roundabout entrance
    this.showcaseRider = new ScooterRiderEntity(this.assets, {
      ...this.localProfile,
      isLocal: true,
    });
    this.showcaseRider.root.position.set(0, 0, 14);
    this.scene.add(this.showcaseRider.root);

    this.renderer.setAnimationLoop(this.loop);
    logger.info('Engine', 'GULLY RUSH engine ready');
  }

  setGarageCamera(active: boolean) {
    this.showcasesGarageMode = active;
  }

  setEnvironment(preset: EnvironmentPreset, broadcast = true) {
    this.activeEnvironment = preset;
    if (this.district) {
      this.district.applyEnvironmentPreset(preset);
    }
    const lightsOn = preset === 'night' || preset === 'rain';
    this.traffic?.setHeadlightsOn(lightsOn);
    this.showcaseRider?.setHeadlightsOn(lightsOn);
    this.riders.forEach((r) => r.entity.setHeadlightsOn(lightsOn));
    if (broadcast && this.isMultiplayer && this.network.room) {
      this.network.sendAction({ type: 'set_environment', environment: preset, trafficDensity: this.activeTrafficDensity });
    }
  }

  setTrafficDensity(density: TrafficDensity, broadcast = true) {
    this.activeTrafficDensity = density;
    this.traffic?.setDensity(density);
    if (broadcast && this.isMultiplayer && this.network.room) {
      this.network.sendAction({ type: 'set_environment', environment: this.activeEnvironment, trafficDensity: density });
    }
  }

  get environment(): EnvironmentPreset {
    return this.activeEnvironment;
  }

  get trafficDensity(): TrafficDensity {
    return this.activeTrafficDensity;
  }

  get showPerf(): boolean {
    return this.perfOverlayEnabled;
  }

  updateLocalProfile(profile: PlayerProfile) {
    this.localProfile = { ...profile };
    if (this.showcaseRider) {
      this.showcaseRider.rebuild({ ...profile, isLocal: true });
    }
    if (this.isMultiplayer && this.network.room) {
      this.network.sendAction({ type: 'update_profile', profile });
    }
  }

  private clearMatchEntities() {
    this.riders.forEach((r) => this.dynamicGroup.remove(r.entity.root));
    this.riders.clear();
    this.parcels.forEach((p) => this.dynamicGroup.remove(p.mesh));
    this.parcels.clear();
    this.powerUpNodes.forEach((n) => this.dynamicGroup.remove(n.mesh));
    this.powerUpNodes.clear();
    this.projectiles.forEach((p) => this.dynamicGroup.remove(p.mesh));
    this.projectiles.clear();
    this.hazards.forEach((h) => this.dynamicGroup.remove(h.mesh));
    this.hazards.clear();
    this.physics.resetProps();
  }

  startSoloMatch(mode: GameModeId, aiCount = 3) {
    void this.audio.ensureUnlocked();
    this.audio.resetVariation();
    this.clearMatchEntities();
    this.isMultiplayer = false;
    this.isMatchActive = true;
    this.isPaused = false;
    this.activeMode = mode;
    this.phase = 'countdown';
    this.countdownSec = 3.2;
    this.lastCountdownInt = 4;
    this.timeRemaining = GAME_MODES[mode].durationSec;
    this.simTime = 0;
    this.safeZoneRadius = DISTRICT.safeZoneMaxRadius;
    this.setAnnouncement(`${GAME_MODES[mode].name} — Ready to roll`);

    if (this.showcaseRider) this.showcaseRider.root.visible = false;
    this.input.setEnabled(true);

    // Local rider
    this.createSimRider('local', true, false, this.localProfile, PLAYER_SPAWNS[0]);
    this.localPhysics = createScooterPhysicsState(PLAYER_SPAWNS[0].x, PLAYER_SPAWNS[0].z, PLAYER_SPAWNS[0].yaw);
    this.setEnvironment(this.activeEnvironment, false);

    // AI bots
    const bots = Math.min(5, Math.max(0, aiCount));
    for (let i = 0; i < bots; i++) {
      const bp = BOT_PROFILES[i % BOT_PROFILES.length];
      this.createSimRider(
        `bot_${i + 1}`,
        false,
        true,
        {
          name: bp.name,
          characterId: bp.characterId,
          scooterId: bp.scooterId,
          paintHex: bp.paintHex,
          helmetId: bp.helmetId,
          cosmeticId: bp.cosmeticId,
        },
        PLAYER_SPAWNS[(i + 1) % PLAYER_SPAWNS.length],
        i
      );
    }

    // Power-up nodes
    POWERUP_SPAWNS.forEach((pos, idx) => {
      this.spawnPowerUpNode(`pu_${idx}`, POWER_UP_IDS[idx % POWER_UP_IDS.length], pos.x, pos.y, pos.z);
    });

    // Parcels
    if (GAME_MODES[mode].hasParcels) {
      const count = mode === 'chaos_arena' ? 5 : 4;
      for (let i = 0; i < count; i++) {
        this.spawnSoloParcel(`parcel_${i + 1}`, i);
      }
    }
    this.pushHudSnapshot();
  }

  async createMultiplayerRoom(mode: GameModeId, aiCount: number): Promise<string> {
    await this.audio.ensureUnlocked();
    this.isMultiplayer = true;
    const { roomCode } = await this.network.createPrivateRoom(
      mode,
      aiCount,
      this.localProfile,
      this.makeNetworkHandlers()
    );
    return roomCode;
  }

  async joinMultiplayerRoom(code: string): Promise<string> {
    await this.audio.ensureUnlocked();
    this.isMultiplayer = true;
    const { roomCode } = await this.network.joinRoomByCode(
      code,
      this.localProfile,
      this.makeNetworkHandlers()
    );
    return roomCode;
  }

  private makeNetworkHandlers() {
    return {
      onStateChange: (state: GullyGameState) => {
        this.activeMode = state.mode as GameModeId;
        if (state.environment && state.environment !== this.activeEnvironment) {
          this.setEnvironment(state.environment as EnvironmentPreset, false);
        }
        if (state.trafficDensity && state.trafficDensity !== this.activeTrafficDensity) {
          this.setTrafficDensity(state.trafficDensity as TrafficDensity, false);
        }
        this.timeRemaining = state.timeRemaining;
        this.safeZoneRadius = state.safeZoneRadius;
        if (state.announcement) this.setAnnouncement(state.announcement);
        const prevPhase = this.phase;
        this.phase = state.phase as MatchPhase;

        if (this.phase === 'lobby') {
          this.onLobbyState?.(state);
        }
        if ((this.phase === 'countdown' || this.phase === 'playing') && prevPhase === 'lobby') {
          this.beginMultiplayerVisuals(state);
        }
        if (this.isMatchActive && this.isMultiplayer) {
          this.syncFromServerState(state);
        }
      },
      onEvent: (evt: GameEventBroadcast) => this.handleServerEvent(evt),
      onResults: (rows: MatchResultRow[]) => {
        this.phase = 'results';
        this.isMatchActive = false;
        this.input.setEnabled(false);
        const won = rows[0]?.id === this.network.sessionId;
        void this.audio.playSfx('ui', '/audio/ui/win_fanfare.mp3', 0.9);
        void this.audio.playVoiceEvent(won ? 'match_win' : 'match_lose', { speaker: this.localProfile.name });
        this.onMatchResults?.(rows, this.activeMode);
      },
      onDisconnect: (msg: string) => {
        if (this.isMultiplayer) {
          this.returnToMenu();
          this.onDisconnect?.(msg);
        }
      },
    };
  }

  private beginMultiplayerVisuals(state: GullyGameState) {
    this.audio.resetVariation();
    this.clearMatchEntities();
    this.isMatchActive = true;
    this.isPaused = false;
    if (this.showcaseRider) this.showcaseRider.root.visible = false;
    this.input.setEnabled(true);
    this.syncFromServerState(state);
  }

  private syncFromServerState(state: GullyGameState) {
    const seenPlayers = new Set<string>();
    state.players.forEach((p, id) => {
      seenPlayers.add(id);
      let r = this.riders.get(id);
      if (!r) {
        const isLocal = id === this.network.sessionId;
        r = this.createSimRider(
          id,
          isLocal,
          p.isBot,
          {
            name: p.name,
            characterId: p.characterId as CharacterId,
            scooterId: p.scooterId as ScooterId,
            paintHex: p.paintHex,
            helmetId: p.helmetId as HelmetId,
            cosmeticId: p.cosmeticId as CosmeticId,
          },
          { x: p.x, y: p.y, z: p.z, yaw: p.yaw }
        );
        if (isLocal) {
          this.localPhysics = createScooterPhysicsState(p.x, p.z, p.yaw);
        }
        r.entity.setHeadlightsOn(this.activeEnvironment === 'night' || this.activeEnvironment === 'rain');
      }
      r.hp = p.hp;
      r.maxHp = p.maxHp;
      r.score = p.score;
      r.deliveries = p.deliveries;
      r.steals = p.steals;
      r.kos = p.kos;
      r.eliminated = p.eliminated;
      r.hasParcelId = p.hasParcelId;
      r.powerUp = p.powerUp as PowerUpId | '';
      r.powerUpCooldown = p.powerUpCooldown;
      r.shieldUntil = p.shieldUntil > state.matchTime ? this.simTime + (p.shieldUntil - state.matchTime) : 0;
      r.boostUntil = p.boostUntil > state.matchTime ? this.simTime + (p.boostUntil - state.matchTime) : 0;

      if (!r.isLocal) {
        r.netX = p.x;
        r.netY = p.y;
        r.netZ = p.z;
        r.netYaw = p.yaw;
        r.netRoll = p.roll;
        r.netSpeed = p.speed;
        r.animState = p.animState as RiderAnimState;
      } else {
        // Reconcile stun / respawn snaps
        if (p.animState === 'fallen' || p.animState === 'eliminated') {
          r.animState = p.animState as RiderAnimState;
          r.speed = 0;
        } else if (distXZ(r.x, r.z, p.x, p.z) > 8.5) {
          r.x = p.x;
          r.z = p.z;
          r.yaw = p.yaw;
        }
      }
    });
    for (const [id, r] of Array.from(this.riders.entries())) {
      if (!seenPlayers.has(id)) {
        this.dynamicGroup.remove(r.entity.root);
        this.riders.delete(id);
      }
    }

    // Sync parcels
    const seenParcels = new Set<string>();
    state.parcels.forEach((p, id) => {
      seenParcels.add(id);
      let sp = this.parcels.get(id);
      if (!sp) {
        const mesh = this.createParcelMesh();
        this.dynamicGroup.add(mesh);
        sp = {
          id,
          x: p.x,
          y: p.y,
          z: p.z,
          holderId: p.holderId,
          targetZoneId: p.targetZoneId,
          label: p.label,
          bonus: p.bonus,
          droppedAt: p.droppedAt,
          mesh,
        };
        this.parcels.set(id, sp);
      }
      sp.x = p.x;
      sp.y = p.y;
      sp.z = p.z;
      sp.holderId = p.holderId;
      sp.targetZoneId = p.targetZoneId;
      sp.label = p.label;
      sp.mesh.visible = !p.holderId;
      sp.mesh.position.set(p.x, p.y, p.z);
    });
    for (const [id, sp] of Array.from(this.parcels.entries())) {
      if (!seenParcels.has(id)) {
        this.dynamicGroup.remove(sp.mesh);
        this.parcels.delete(id);
      }
    }

    // Sync power-up nodes
    state.powerUps.forEach((node, id) => {
      let local = this.powerUpNodes.get(id);
      if (!local) {
        local = this.spawnPowerUpNode(id, node.kind as PowerUpId, node.x, node.y, node.z);
      }
      local.active = node.active;
      local.kind = node.kind as PowerUpId;
      local.mesh.visible = node.active;
    });

    // Sync projectiles
    const seenProj = new Set<string>();
    state.projectiles.forEach((pr, id) => {
      seenProj.add(id);
      let local = this.projectiles.get(id);
      if (!local) {
        const mesh = this.createProjectileMesh(pr.kind as PowerUpId);
        this.dynamicGroup.add(mesh);
        local = {
          id,
          ownerId: pr.ownerId,
          kind: pr.kind as PowerUpId,
          x: pr.x,
          y: pr.y,
          z: pr.z,
          vx: pr.vx,
          vy: pr.vy,
          vz: pr.vz,
          ttl: pr.ttl,
          mesh,
        };
        this.projectiles.set(id, local);
      }
      local.mesh.position.set(pr.x, pr.y, pr.z);
      local.mesh.rotation.y += 0.35;
    });
    for (const [id, local] of Array.from(this.projectiles.entries())) {
      if (!seenProj.has(id)) {
        this.dynamicGroup.remove(local.mesh);
        this.projectiles.delete(id);
      }
    }

    // Sync hazards
    const seenHz = new Set<string>();
    state.hazards.forEach((hz, id) => {
      seenHz.add(id);
      let local = this.hazards.get(id);
      if (!local) {
        const mesh = this.createHazardMesh(hz.kind as PowerUpId, hz.radius);
        mesh.position.set(hz.x, hz.y, hz.z);
        this.dynamicGroup.add(mesh);
        local = {
          id,
          ownerId: hz.ownerId,
          kind: hz.kind as PowerUpId,
          x: hz.x,
          y: hz.y,
          z: hz.z,
          radius: hz.radius,
          expiresAt: hz.expiresAt,
          mesh,
        };
        this.hazards.set(id, local);
      }
    });
    for (const [id, local] of Array.from(this.hazards.entries())) {
      if (!seenHz.has(id)) {
        this.dynamicGroup.remove(local.mesh);
        this.hazards.delete(id);
      }
    }
  }

  private handleServerEvent(evt: GameEventBroadcast) {
    const pos = evt.x !== undefined && evt.z !== undefined ? { x: evt.x, y: evt.y ?? 1, z: evt.z } : undefined;
    const isRemote = Boolean(evt.actorId && evt.actorId !== this.network.sessionId);

    if (evt.kind === 'countdown') {
      const val = evt.value ?? 0;
      this.countdownSec = val;
      if (val > 0) {
        void this.audio.playSfx('ui', '/audio/ui/countdown_tick.mp3', 0.8);
      } else {
        void this.audio.playSfx('ui', '/audio/ui/countdown_go.mp3', 0.9);
      }
      return;
    }

    if (evt.kind === 'explosion' && pos) {
      this.particles.burst(pos.x, pos.y + 0.8, pos.z, 0xf97316, 22, 14, 1.5, 0.75);
      this.particles.burst(pos.x, pos.y + 1.0, pos.z, 0xfacc15, 14, 10, 1.2, 0.6);
      this.cameraRig.addShake(0.95);
      void this.audio.playSfx('combat', '/audio/combat/explosion.mp3', 1.0, 1.0, pos);
    } else if (evt.kind === 'hit' && pos) {
      if ((evt.value ?? 0) > 0) {
        this.particles.burst(pos.x, pos.y + 1.0, pos.z, 0xfef08a, 10, 8, 0.9, 0.45);
        void this.audio.playSfx('combat', '/audio/combat/punch_hit.mp3', 0.9, 1.0, pos);
        if (evt.targetId === this.network.sessionId) this.cameraRig.addShake(0.5);
      }
      if (evt.actorId) this.riders.get(evt.actorId)?.entity.triggerPunchAnim();
      if (evt.targetId) this.riders.get(evt.targetId)?.entity.triggerHitRecoil();
    } else if (evt.kind === 'parcel_pickup' && pos) {
      void this.audio.playSfx('ui', '/audio/ui/parcel_pickup.mp3', 0.8);
      this.particles.burst(pos.x, pos.y + 1.2, pos.z, 0xf59e0b, 10, 6, 0.8);
    } else if (evt.kind === 'delivery' && pos) {
      void this.audio.playSfx('ui', '/audio/ui/delivery_fanfare.mp3', 0.95);
      this.particles.burst(pos.x, 1.5, pos.z, 0x22c55e, 18, 10, 1.1);
      this.particles.burst(pos.x, 1.8, pos.z, 0xfacc15, 14, 9, 0.9);
    } else if (evt.kind === 'horn' && pos) {
      void this.audio.playSfx('vehicle', '/audio/vehicle/horn_double.mp3', 0.85, 1.0, pos);
    } else if (evt.kind === 'powerup_used' && pos) {
      if (evt.powerUp === 'rocket') void this.audio.playSfx('combat', '/audio/combat/rocket_launch.mp3', 0.9, 1.0, pos);
      else if (evt.powerUp === 'chappal' || evt.powerUp === 'coconut') void this.audio.playSfx('combat', '/audio/combat/chappal_throw.mp3', 0.85, 1.0, pos);
      else if (evt.powerUp === 'shield') void this.audio.playSfx('combat', '/audio/combat/shield_on.mp3', 0.85, 1.0, pos);
      else if (evt.powerUp === 'speed_boost') void this.audio.playSfx('vehicle', '/audio/vehicle/boost_whoosh.mp3', 0.9, 1.0, pos);
      else if (evt.powerUp === 'oil_spill') void this.audio.playSfx('combat', '/audio/combat/oil_spill.mp3', 0.8, 1.0, pos);
      else if (evt.powerUp === 'smoke_bomb') void this.audio.playSfx('combat', '/audio/combat/smoke_bomb.mp3', 0.8, 1.0, pos);
      else if (evt.powerUp === 'shock_trap') void this.audio.playSfx('combat', '/audio/combat/trap_arm.mp3', 0.8, 1.0, pos);
    }

    if (evt.event) {
      const speaker = evt.actorId ? this.riders.get(evt.actorId)?.profile.name : undefined;
      void this.audio.playVoiceEvent(evt.event, {
        speaker,
        worldPos: pos,
        isRemote,
      });
    }
    if (evt.text) {
      this.setAnnouncement(evt.text);
    }
  }

  returnToMenu() {
    void this.network.leave();
    this.isMultiplayer = false;
    this.isMatchActive = false;
    this.isPaused = false;
    this.phase = 'lobby';
    this.input.setEnabled(false);
    this.audio.updateEngineAudio(0, false, false);
    this.clearMatchEntities();
    if (this.showcaseRider) this.showcaseRider.root.visible = true;
  }

  togglePause() {
    if (!this.isMatchActive) return;
    this.isPaused = !this.isPaused;
    this.onPauseToggle?.(this.isPaused);
  }

  private createSimRider(
    id: string,
    isLocal: boolean,
    isBot: boolean,
    profile: PlayerProfile,
    spawn: { x: number; y: number; z: number; yaw: number },
    botIndex = 0
  ): SimRider {
    const entity = new ScooterRiderEntity(this.assets, { ...profile, isLocal });
    entity.root.position.set(spawn.x, spawn.y, spawn.z);
    entity.root.rotation.y = spawn.yaw;
    this.dynamicGroup.add(entity.root);

    const maxHp = (SCOOTERS[profile.scooterId] ?? SCOOTERS.chai_express).maxHp;
    const rider: SimRider = {
      id,
      isLocal,
      isBot,
      profile,
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
      vx: 0,
      vz: 0,
      yaw: spawn.yaw,
      roll: 0,
      speed: 0,
      animState: 'riding',
      hp: maxHp,
      maxHp,
      score: 0,
      deliveries: 0,
      steals: 0,
      kos: 0,
      streak: 0,
      bestStreak: 0,
      eliminated: false,
      survivalTime: 0,
      hasParcelId: '',
      powerUp: '',
      powerUpCooldown: 0,
      punchCooldown: 0,
      shieldUntil: 0,
      boostUntil: 0,
      invulnUntil: this.simTime + 1.8,
      stunUntil: 0,
      recoverAt: 0,
      respawnAt: 0,
      boostCharge: 1.0,
      nearMissCooldown: 0,
      netX: spawn.x,
      netY: spawn.y,
      netZ: spawn.z,
      netYaw: spawn.yaw,
      netRoll: 0,
      netSpeed: 0,
      waypointId: AI_WAYPOINTS[(botIndex * 4) % AI_WAYPOINTS.length].id,
      nextActionAt: this.simTime + 1.2,
      entity,
    };
    this.riders.set(id, rider);
    return rider;
  }

  private createParcelMesh(): THREE.Object3D {
    const g = new THREE.Group();
    const box =
      this.assets.instantiate('/models/parcel_box.glb') ??
      new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 0.72, 0.68),
        new THREE.MeshStandardMaterial({ color: 0xd99b52, roughness: 0.75 })
      );
    box.scale.setScalar(1.15);
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.25, 24),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.62;
    g.add(box, halo);
    return g;
  }

  private spawnSoloParcel(id: string, spawnIndex?: number) {
    const sp = PARCEL_SPAWNS[
      spawnIndex !== undefined ? spawnIndex % PARCEL_SPAWNS.length : Math.floor(Math.random() * PARCEL_SPAWNS.length)
    ];
    const zone = DELIVERY_ZONES[Math.floor(Math.random() * DELIVERY_ZONES.length)];
    const existing = this.parcels.get(id);
    if (existing) this.dynamicGroup.remove(existing.mesh);
    const mesh = this.createParcelMesh();
    mesh.position.set(sp.x, sp.y, sp.z);
    this.dynamicGroup.add(mesh);
    this.parcels.set(id, {
      id,
      x: sp.x,
      y: sp.y,
      z: sp.z,
      holderId: '',
      targetZoneId: zone.id,
      label: PARCEL_LABELS[Math.floor(Math.random() * PARCEL_LABELS.length)],
      bonus: this.activeMode === 'chaos_arena' ? 120 : 100,
      droppedAt: 0,
      mesh,
    });
  }

  private spawnPowerUpNode(id: string, kind: PowerUpId, x: number, y: number, z: number): SimPowerUpNode {
    const g = new THREE.Group();
    const def = POWER_UPS[kind] ?? POWER_UPS.chappal;
    const cube = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.68, 0),
      new THREE.MeshStandardMaterial({
        color: def.colorHex,
        emissive: def.colorHex,
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.35,
      })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.08, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
    );
    ring.rotation.x = Math.PI / 2;
    g.add(cube, ring);
    g.position.set(x, y, z);
    this.dynamicGroup.add(g);
    const node: SimPowerUpNode = { id, kind, x, y, z, active: true, respawnAt: 0, mesh: g };
    this.powerUpNodes.set(id, node);
    return node;
  }

  private createProjectileMesh(kind: PowerUpId): THREE.Object3D {
    if (kind === 'chappal') {
      const m =
        this.assets.instantiate('/models/chappal.glb') ??
        new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.72), new THREE.MeshStandardMaterial({ color: 0x0ea5e9 }));
      m.scale.setScalar(1.65);
      return m;
    }
    if (kind === 'rocket') {
      const m =
        this.assets.instantiate('/models/rocket.glb') ??
        new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.85, 10), new THREE.MeshStandardMaterial({ color: 0xe11d48 }));
      m.scale.setScalar(1.6);
      return m;
    }
    return new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 })
    );
  }

  private createHazardMesh(kind: PowerUpId, radius: number): THREE.Object3D {
    if (kind === 'oil_spill') {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(radius * 0.75, 24),
        new THREE.MeshStandardMaterial({ color: 0x291709, roughness: 0.12, metalness: 0.7 })
      );
      m.rotation.x = -Math.PI / 2;
      return m;
    }
    if (kind === 'smoke_bomb') {
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: 0xd6d3d1, transparent: true, opacity: 0.68, depthWrite: false });
      for (let i = 0; i < 6; i++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(2.2 + (i % 2) * 0.9, 12, 10), mat);
        s.position.set(Math.cos(i * 1.1) * 1.9, 1.5 + (i % 3) * 0.7, Math.sin(i * 1.1) * 1.9);
        g.add(s);
      }
      return g;
    }
    // shock_trap
    const g = new THREE.Group();
    const cone =
      this.assets.instantiate('/models/traffic_cone.glb') ??
      new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.0, 10), new THREE.MeshStandardMaterial({ color: 0xa855f7 }));
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.55, radius * 0.68, 24),
      new THREE.MeshBasicMaterial({ color: 0xa855f7, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    g.add(cone, ring);
    return g;
  }

  public triggerLocalPunch() {
    if (!this.isMatchActive || this.phase !== 'playing' || this.isPaused) return;
    const local = this.getLocalRider();
    if (!local || local.eliminated) return;
    local.entity.triggerPunchAnim();
    if (this.isMultiplayer) {
      this.network.sendAction({ type: 'punch', aimYaw: local.yaw });
      return;
    }
    this.performSoloPunch(local);
  }

  public triggerLocalPowerUp() {
    if (!this.isMatchActive || this.phase !== 'playing' || this.isPaused) return;
    const local = this.getLocalRider();
    if (!local || !local.powerUp || local.eliminated) return;
    if (this.isMultiplayer) {
      this.network.sendAction({ type: 'use_powerup', aimYaw: local.yaw });
      return;
    }
    this.performSoloPowerUp(local);
  }

  public triggerLocalHorn() {
    if (!this.isMatchActive || this.isPaused) return;
    if (this.simTime - this.lastHornAt < 1.0) return;
    this.lastHornAt = this.simTime;
    const local = this.getLocalRider();
    if (!local) return;
    void this.audio.playSfx('vehicle', '/audio/vehicle/horn_double.mp3', 0.85);
    void this.audio.playVoiceEvent('horn_taunt', { speaker: local.profile.name });
    this.particles.burst(local.x, local.y + 1.5, local.z, 0xfacc15, 6, 4, 0.5, 0.35, 0);
    if (this.isMultiplayer) {
      this.network.sendAction({ type: 'horn' });
    }
  }

  private getLocalRider(): SimRider | undefined {
    for (const r of this.riders.values()) {
      if (r.isLocal) return r;
    }
    return undefined;
  }

  private performSoloPunch(attacker: SimRider) {
    if (attacker.punchCooldown > 0 || this.simTime < attacker.stunUntil || attacker.respawnAt > 0) return;
    attacker.punchCooldown = COMBAT_CONSTANTS.PUNCH_COOLDOWN_SEC;
    attacker.entity.triggerPunchAnim();

    let hitAny = false;
    this.riders.forEach((other) => {
      if (other.id === attacker.id || other.eliminated) return;
      if (isWithinPunchArc(attacker.x, attacker.z, attacker.yaw, other.x, other.z, COMBAT_CONSTANTS.PUNCH_RANGE, COMBAT_CONSTANTS.PUNCH_ARC_COS)) {
        hitAny = true;
        this.applySoloHit(attacker, other, COMBAT_CONSTANTS.PUNCH_DAMAGE, 'punch_hit', 'got_punched', true);
      }
    });
    if (!hitAny && attacker.isLocal) {
      void this.audio.playSfx('combat', '/audio/combat/chappal_throw.mp3', 0.35, 1.3);
    }
  }

  private performSoloPowerUp(rider: SimRider) {
    if (!rider.powerUp || rider.powerUpCooldown > 0 || this.simTime < rider.stunUntil) return;
    const puId = rider.powerUp;
    const def = POWER_UPS[puId];
    rider.powerUp = '';
    rider.powerUpCooldown = 0.5;
    const fwdX = Math.sin(rider.yaw);
    const fwdZ = Math.cos(rider.yaw);

    if (puId === 'speed_boost') {
      rider.boostUntil = this.simTime + def.durationSec;
      void this.audio.playSfx('vehicle', '/audio/vehicle/boost_whoosh.mp3', 0.9);
      if (rider.isLocal) void this.audio.playVoiceEvent('speed_boost', { speaker: rider.profile.name });
      return;
    }
    if (puId === 'shield') {
      rider.shieldUntil = this.simTime + def.durationSec;
      void this.audio.playSfx('combat', '/audio/combat/shield_on.mp3', 0.85);
      return;
    }
    if (puId === 'chappal' || puId === 'coconut' || puId === 'rocket') {
      rider.entity.triggerThrowAnim();
      const id = `pr_${++this.seqCounter}`;
      const mesh = this.createProjectileMesh(puId);
      const x = rider.x + fwdX * 1.9;
      const z = rider.z + fwdZ * 1.9;
      mesh.position.set(x, 1.1, z);
      this.dynamicGroup.add(mesh);
      this.projectiles.set(id, {
        id,
        ownerId: rider.id,
        kind: puId,
        x,
        y: 1.1,
        z,
        vx: fwdX * def.speed,
        vy: puId === 'coconut' ? 3.5 : 0,
        vz: fwdZ * def.speed,
        ttl: def.durationSec,
        mesh,
      });
      void this.audio.playSfx(
        'combat',
        puId === 'rocket' ? '/audio/combat/rocket_launch.mp3' : '/audio/combat/chappal_throw.mp3',
        0.9
      );
      if (rider.isLocal) {
        void this.audio.playVoiceEvent(puId === 'rocket' ? 'launch_rocket' : 'throw_chappal', {
          speaker: rider.profile.name,
        });
      }
      return;
    }

    // Hazards
    const id = `hz_${++this.seqCounter}`;
    const hx = clamp(rider.x - fwdX * 2.5, -DISTRICT.boundsHalf + 3, DISTRICT.boundsHalf - 3);
    const hz = clamp(rider.z - fwdZ * 2.5, -DISTRICT.boundsHalf + 3, DISTRICT.boundsHalf - 3);
    const mesh = this.createHazardMesh(puId, def.radius);
    mesh.position.set(hx, 0.1, hz);
    this.dynamicGroup.add(mesh);
    this.hazards.set(id, {
      id,
      ownerId: rider.id,
      kind: puId,
      x: hx,
      y: 0.1,
      z: hz,
      radius: def.radius,
      expiresAt: this.simTime + def.durationSec,
      mesh,
    });
    const sfxMap: Record<string, string> = {
      oil_spill: '/audio/combat/oil_spill.mp3',
      smoke_bomb: '/audio/combat/smoke_bomb.mp3',
      shock_trap: '/audio/combat/trap_arm.mp3',
    };
    if (sfxMap[puId]) void this.audio.playSfx('combat', sfxMap[puId], 0.85);
  }

  private applySoloHit(
    attacker: SimRider | null,
    target: SimRider,
    damage: number,
    atkVoice?: 'punch_hit',
    vicVoice?: 'got_punched' | 'fall_off',
    allowSteal = false
  ) {
    if (target.eliminated || this.simTime < target.invulnUntil) return;
    if (this.simTime < target.shieldUntil) {
      target.shieldUntil = 0;
      this.particles.burst(target.x, target.y + 1.1, target.z, 0x38bdf8, 14, 7, 0.9);
      this.setAnnouncement(`${target.profile.name} blocked with shield`);
      return;
    }
    target.hp = Math.max(0, target.hp - damage);
    this.particles.burst(target.x, target.y + 1.1, target.z, 0xfef08a, 10, 8, 0.8);
    void this.audio.playSfx('combat', '/audio/combat/punch_hit.mp3', 0.95);
    if (target.isLocal) this.cameraRig.addShake(0.55);

    if (attacker && attacker.id !== target.id && this.activeMode === 'chaos_arena') {
      attacker.score += 25;
    }

    if (allowSteal && attacker && target.hasParcelId && !attacker.hasParcelId) {
      const p = this.parcels.get(target.hasParcelId);
      target.hasParcelId = '';
      if (p) {
        p.holderId = attacker.id;
        attacker.hasParcelId = p.id;
        attacker.steals += 1;
        attacker.score += this.activeMode === 'chaos_arena' ? 60 : 40;
        this.setAnnouncement(`${attacker.profile.name} stole ${target.profile.name}'s parcel`);
        if (attacker.isLocal || target.isLocal) {
          void this.audio.playVoiceEvent('parcel_steal', { speaker: attacker.profile.name });
        }
      }
    } else if (target.hasParcelId && (damage >= 30 || target.hp <= 0)) {
      this.dropSoloParcel(target);
    }

    if (attacker?.isLocal && atkVoice) {
      void this.audio.playVoiceEvent(atkVoice, { speaker: attacker.profile.name });
    } else if (target.isLocal && vicVoice) {
      void this.audio.playVoiceEvent(vicVoice, { speaker: target.profile.name });
    }

    if (target.hp <= 0) {
      this.dropSoloParcel(target);
      target.animState = 'fallen';
      target.speed = 0;
      target.streak = 0;
      if (attacker && attacker.id !== target.id) {
        attacker.kos += 1;
        attacker.streak += 1;
        if (attacker.streak > attacker.bestStreak) attacker.bestStreak = attacker.streak;
        attacker.score += this.activeMode === 'street_deathmatch'
          ? 100 + Math.min(attacker.streak - 1, 4) * 25
          : this.activeMode === 'chaos_arena' ? 80 : 35;
        this.setAnnouncement(`${attacker.profile.name} knocked out ${target.profile.name}`);
        if (attacker.isLocal && attacker.streak >= 2) {
          void this.audio.playVoiceEvent('deathmatch_streak', { speaker: attacker.profile.name });
        }
      }
      if (!GAME_MODES[this.activeMode].respawnAllowed) {
        target.eliminated = true;
        target.animState = 'eliminated';
      } else {
        target.respawnAt = this.simTime + COMBAT_CONSTANTS.RESPAWN_DELAY_SEC;
      }
      if (target.isLocal) {
        void this.audio.playVoiceEvent('fall_off', { speaker: target.profile.name });
      }
    } else if (damage >= 28) {
      target.stunUntil = this.simTime + COMBAT_CONSTANTS.FALL_DURATION_SEC;
      target.recoverAt = target.stunUntil + COMBAT_CONSTANTS.RECOVER_DURATION_SEC;
      target.animState = 'fallen';
      target.speed = 0;
    }
  }

  private dropSoloParcel(rider: SimRider) {
    if (!rider.hasParcelId) return;
    const p = this.parcels.get(rider.hasParcelId);
    rider.hasParcelId = '';
    if (p) {
      p.holderId = '';
      p.x = clamp(rider.x + (Math.random() - 0.5) * 2, -DISTRICT.boundsHalf + 4, DISTRICT.boundsHalf - 4);
      p.z = clamp(rider.z + (Math.random() - 0.5) * 2, -DISTRICT.boundsHalf + 4, DISTRICT.boundsHalf - 4);
      p.y = 0.7;
      p.droppedAt = this.simTime;
      p.mesh.visible = true;
      p.mesh.position.set(p.x, p.y, p.z);
    }
  }

  private setAnnouncement(text: string) {
    this.announcement = text;
    this.announcementUntil = this.simTime + 3.0;
  }

  private loop = () => {
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);
    if (this.isPaused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.elapsed += dt;
    this.traffic.update(dt);
    this.physics.step(dt);
    this.district.syncDynamicProps(this.physics.propBodies);
    this.particles.update(dt);

    if (!this.isMatchActive) {
      // Live animated Masala Chowk behind Main Menu & Garage!
      if (this.showcaseRider) {
        this.showcaseRider.updateVisual({
          x: 0,
          y: 0,
          z: 14,
          yaw: this.elapsed * 0.35,
          roll: 0,
          speed: 0,
          animState: 'riding',
          hasParcel: true,
          hasShield: false,
          hasBoost: false,
          hpRatio: 1,
          dt,
          elapsed: this.elapsed,
        });
      }
      if (this.showcasesGarageMode) {
        this.cameraRig.updateOrbit(this.elapsed * 0.85, 2.2, 14, 5.4, 2.15);
      } else {
        this.cameraRig.updateOrbit(this.elapsed, 0, 0, 32, 12.5);
      }
      this.district.update(this.elapsed, dt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.simTime += dt;

    // Solo countdown
    if (!this.isMultiplayer && this.phase === 'countdown') {
      this.countdownSec = Math.max(0, this.countdownSec - dt);
      const c = Math.ceil(this.countdownSec);
      if (c !== this.lastCountdownInt && c >= 0) {
        this.lastCountdownInt = c;
        void this.audio.playSfx(
          'ui',
          c > 0 ? '/audio/ui/countdown_tick.mp3' : '/audio/ui/countdown_go.mp3',
          0.85
        );
      }
      if (this.countdownSec <= 0) {
        this.phase = 'playing';
        this.setAnnouncement('CHALO! Race and steal parcels');
      }
    }

    // Drive local rider
    const local = this.getLocalRider();
    if (local && this.phase === 'playing') {
      this.updateLocalDriving(local, dt);
    }

    if (this.isMultiplayer) {
      // Interpolate remote players
      this.riders.forEach((r) => {
        if (r.isLocal) return;
        r.x = lerp(r.x, r.netX, 1 - Math.exp(-14 * dt));
        r.y = lerp(r.y, r.netY, 1 - Math.exp(-14 * dt));
        r.z = lerp(r.z, r.netZ, 1 - Math.exp(-14 * dt));
        r.yaw = lerpAngle(r.yaw, r.netYaw, 1 - Math.exp(-14 * dt));
        r.roll = lerp(r.roll, r.netRoll, 1 - Math.exp(-12 * dt));
        r.speed = r.netSpeed;
      });
      if (local && this.phase === 'playing') {
        const di = this.input.getDriveInput();
        this.network.sendInput({
          throttle: di.throttle,
          steer: di.steer,
          drift: di.drift,
          boost: di.boost,
          x: local.x,
          y: local.y,
          z: local.z,
          yaw: local.yaw,
          pitch: 0,
          roll: local.roll,
          speed: local.speed,
          animState: local.animState,
        });
      }
    } else if (this.phase === 'playing') {
      this.updateSoloSimulation(dt);
    }

    // Rotate pickups & unheld parcels
    this.powerUpNodes.forEach((n) => {
      if (n.active) {
        n.mesh.rotation.y += dt * 2.4;
        n.mesh.position.y = n.y + Math.sin(this.elapsed * 3.5 + n.x) * 0.22;
      }
    });
    this.parcels.forEach((p) => {
      if (!p.holderId) {
        p.mesh.rotation.y += dt * 1.4;
        p.mesh.position.y = p.y + Math.sin(this.elapsed * 3 + p.x) * 0.14;
      }
    });

    // Update rider 3D visuals
    this.riders.forEach((r) => {
      r.entity.updateVisual({
        x: r.x,
        y: r.y,
        z: r.z,
        yaw: r.yaw,
        pitch: r.isLocal ? this.localPhysics.pitch : 0,
        roll: r.roll,
        steerAngle: r.isLocal ? this.localPhysics.steerAngle : -r.roll * 1.4,
        suspOffset: r.isLocal ? this.localPhysics.suspOffset : 0,
        braking: r.isLocal ? this.localPhysics.braking : false,
        grounded: r.isLocal ? this.localPhysics.grounded : true,
        speed: r.speed,
        animState: r.animState,
        hasParcel: Boolean(r.hasParcelId),
        hasShield: this.simTime < r.shieldUntil,
        hasBoost: this.simTime < r.boostUntil,
        hpRatio: r.hp / r.maxHp,
        dt,
        elapsed: this.elapsed,
        cameraPos: this.camera.position,
      });
    });

    // Update camera & listener
    let activeTargetZone: string | undefined;
    if (local) {
      const p = local.hasParcelId ? this.parcels.get(local.hasParcelId) : undefined;
      activeTargetZone = p?.targetZoneId;
      this.cameraRig.updateChase(
        local.x,
        local.y,
        local.z,
        local.yaw,
        local.speed,
        local.animState === 'drifting',
        this.simTime < local.boostUntil,
        dt
      );
      this.audio.updateListener(local.x, local.y, local.z, local.yaw);
      this.audio.updateEngineAudio(
        local.speed,
        local.animState === 'drifting',
        this.phase === 'playing' && !local.eliminated
      );
    }

    if (dt > 0.001) {
      this.fpsSmooth = lerp(this.fpsSmooth, Math.min(144, 1 / dt), 0.12);
    }

    this.district.update(
      this.elapsed,
      dt,
      activeTargetZone,
      GAME_MODES[this.activeMode].shrinkHazard,
      this.safeZoneRadius,
      local?.x ?? 0,
      local?.z ?? 0
    );
    this.renderer.render(this.scene, this.camera);

    if (this.elapsed - this.lastHudPush > 0.065) {
      this.lastHudPush = this.elapsed;
      this.pushHudSnapshot();
    }
  };

  private updateLocalDriving(rider: SimRider, dt: number) {
    if (rider.eliminated || rider.respawnAt > 0 || this.simTime < rider.stunUntil) {
      rider.speed = 0;
      this.localPhysics.speed = 0;
      return;
    }

    const di = this.input.getDriveInput();
    if (di.boost && this.localPhysics.boostCharge > 0.1 && di.throttle > 0) {
      rider.boostUntil = Math.max(rider.boostUntil, this.simTime + 0.18);
    }

    // Check if local scooter is currently rolling over an oil slick hazard
    let onOil = false;
    this.hazards.forEach((hz) => {
      if (hz.kind === 'oil_spill' && distXZ(rider.x, rider.z, hz.x, hz.z) <= hz.radius * 0.78) {
        onOil = true;
      }
    });

    // Sync physics state from any server reconciliation snap
    this.localPhysics.x = rider.x;
    this.localPhysics.z = rider.z;
    this.localPhysics.yaw = rider.yaw;

    const result = stepScooterPhysics(this.localPhysics, di, rider.profile.scooterId, dt, {
      isBoosting: this.simTime < rider.boostUntil,
      isRain: this.activeEnvironment === 'rain',
      onOilSlick: onOil,
    });

    rider.x = this.localPhysics.x;
    rider.y = this.localPhysics.y;
    rider.z = this.localPhysics.z;
    rider.vx = this.localPhysics.vx;
    rider.vz = this.localPhysics.vz;
    rider.yaw = this.localPhysics.yaw;
    rider.roll = this.localPhysics.roll;
    rider.speed = this.localPhysics.speed;
    rider.boostCharge = this.localPhysics.boostCharge;
    rider.animState = this.localPhysics.animState;

    if (di.boost && this.simTime < rider.boostUntil && Math.random() < 0.35) {
      this.particles.emitOne(
        rider.x - Math.sin(rider.yaw) * 1.1,
        rider.y + 0.35,
        rider.z - Math.cos(rider.yaw) * 1.1,
        0xfacc15,
        0.7
      );
    }
    if (this.localPhysics.drifting && Math.random() < 0.48) {
      this.particles.emitOne(
        rider.x - Math.sin(rider.yaw) * 0.85,
        0.18,
        rider.z - Math.cos(rider.yaw) * 0.85,
        this.activeEnvironment === 'rain' ? 0xbae6fd : 0xfde047,
        0.55,
        0.25
      );
    }
    if (result.jumped) {
      this.particles.burst(rider.x, 0.2, rider.z, 0xd6d3d1, 6, 3.5, 0.5, 0.3);
    }
    if (result.landed) {
      this.cameraRig.addShake(0.22);
      this.particles.burst(rider.x, 0.15, rider.z, 0xa8a29e, 7, 4.5, 0.6, 0.32);
    }
    if (result.hitBoostPad && this.simTime > rider.boostUntil - 0.5) {
      rider.boostUntil = this.simTime + 1.6;
      void this.audio.playSfx('vehicle', '/audio/vehicle/boost_whoosh.mp3', 0.85);
      void this.audio.playVoiceEvent('speed_boost', { speaker: rider.profile.name });
    }
    if (result.crashedHard) {
      this.cameraRig.addShake(0.5);
      this.particles.burst(rider.x, 0.8, rider.z, 0xfde047, 8, 6, 0.65);
      void this.audio.playSfx('vehicle', '/audio/vehicle/crash_impact.mp3', 0.8);
      if (this.simTime - this.lastCrashVoiceAt > 3.8) {
        this.lastCrashVoiceAt = this.simTime;
        void this.audio.playVoiceEvent('scooter_crash', { speaker: rider.profile.name });
      }
    }

    // Solid scooter-to-scooter bump separation
    this.riders.forEach((other) => {
      if (other.id === rider.id || other.eliminated) return;
      const d = distXZ(rider.x, rider.z, other.x, other.z);
      if (d < 1.65 && d > 0.01) {
        const push = (1.65 - d) * 0.55;
        const nx = (rider.x - other.x) / d;
        const nz = (rider.z - other.z) / d;
        rider.x += nx * push;
        rider.z += nz * push;
        this.localPhysics.vx += nx * 4.2;
        this.localPhysics.vz += nz * 4.2;
        this.cameraRig.addShake(0.18);
      }
    });

    // Traffic collisions + near miss reaction
    if (rider.nearMissCooldown > 0) rider.nearMissCooldown -= dt;
    const tHit = this.traffic.checkScooterCollision(rider.x, rider.z, 0.92);
    if (tHit.hit) {
      rider.x += tHit.nx * 0.85;
      rider.z += tHit.nz * 0.85;
      this.localPhysics.vx = tHit.nx * 6.5;
      this.localPhysics.vz = tHit.nz * 6.5;
      this.localPhysics.speed *= -0.25;
      this.cameraRig.addShake(0.6);
      this.particles.burst(rider.x, 0.9, rider.z, 0xf97316, 10, 7, 0.8);
      void this.audio.playSfx('vehicle', '/audio/vehicle/crash_impact.mp3', 0.9);
      if (this.simTime - this.lastCrashVoiceAt > 3.5) {
        this.lastCrashVoiceAt = this.simTime;
        void this.audio.playVoiceEvent('unexpected_collision', { speaker: rider.profile.name });
      }
    } else if (tHit.nearMiss && Math.abs(rider.speed) > 18 && rider.nearMissCooldown <= 0) {
      rider.nearMissCooldown = 5.0;
      void this.audio.playVoiceEvent('near_miss', { speaker: rider.profile.name });
    }

    if (Math.abs(rider.speed) > 3) {
      this.physics.impulsePropsNear(rider.x, rider.z, rider.vx, rider.vz, 2.1);
    }
  }

  private updateSoloSimulation(dt: number) {
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    if (this.announcementUntil > 0 && this.simTime > this.announcementUntil) {
      this.announcement = '';
    }

    const modeDef = GAME_MODES[this.activeMode];
    if (modeDef.shrinkHazard) {
      const p = clamp(this.simTime / modeDef.durationSec, 0, 1);
      this.safeZoneRadius = DISTRICT.safeZoneMaxRadius + (DISTRICT.safeZoneMinRadius - DISTRICT.safeZoneMaxRadius) * p;
    }

    let alive = 0;
    this.riders.forEach((r) => {
      if (r.punchCooldown > 0) r.punchCooldown = Math.max(0, r.punchCooldown - dt);
      if (r.powerUpCooldown > 0) r.powerUpCooldown = Math.max(0, r.powerUpCooldown - dt);
      if (r.eliminated) return;
      alive++;
      r.survivalTime += dt;

      if (r.respawnAt > 0 && this.simTime >= r.respawnAt) {
        const sp = PLAYER_SPAWNS[Math.floor(Math.random() * PLAYER_SPAWNS.length)];
        r.respawnAt = 0;
        r.x = sp.x;
        r.z = sp.z;
        r.yaw = sp.yaw;
        r.hp = r.maxHp;
        r.animState = 'riding';
        r.invulnUntil = this.simTime + COMBAT_CONSTANTS.INVULN_AFTER_RECOVER_SEC;
        if (r.isLocal) void this.audio.playVoiceEvent('respawn', { speaker: r.profile.name });
      } else if (r.recoverAt > 0 && this.simTime >= r.recoverAt) {
        r.recoverAt = 0;
        r.animState = 'riding';
        r.invulnUntil = this.simTime + COMBAT_CONSTANTS.INVULN_AFTER_RECOVER_SEC;
      } else if (r.animState === 'fallen' && this.simTime >= r.stunUntil) {
        r.animState = 'recovering';
      }

      if (modeDef.shrinkHazard && distXZ(r.x, r.z, 0, 0) > this.safeZoneRadius) {
        this.applySoloHit(null, r, 9 * dt);
      }

      if (r.isBot) {
        this.updateSoloBot(r, dt);
      }
    });

    // Power-ups
    this.powerUpNodes.forEach((node) => {
      if (!node.active) {
        if (this.simTime >= node.respawnAt) {
          node.active = true;
          node.kind = POWER_UP_IDS[Math.floor(Math.random() * POWER_UP_IDS.length)];
          node.mesh.visible = true;
        }
        return;
      }
      this.riders.forEach((r) => {
        if (!node.active || r.eliminated || r.powerUp) return;
        if (distXZ(r.x, r.z, node.x, node.z) <= COMBAT_CONSTANTS.POWERUP_PICKUP_RANGE) {
          r.powerUp = node.kind;
          node.active = false;
          node.mesh.visible = false;
          node.respawnAt = this.simTime + (this.activeMode === 'chaos_arena' ? 4.5 : 8.5);
          if (r.isLocal) {
            void this.audio.playSfx('ui', '/audio/ui/click.mp3', 0.9, 1.3);
            this.particles.burst(node.x, node.y, node.z, 0xfacc15, 8, 5, 0.7);
          }
        }
      });
    });

    // Parcels
    this.parcels.forEach((p) => {
      if (p.holderId) {
        const holder = this.riders.get(p.holderId);
        if (!holder || holder.eliminated) {
          p.holderId = '';
          p.mesh.visible = true;
          return;
        }
        p.x = holder.x;
        p.z = holder.z;
        p.mesh.visible = false;
        const zone = DELIVERY_ZONES.find((z) => z.id === p.targetZoneId);
        if (zone && distXZ(holder.x, holder.z, zone.x, zone.z) <= COMBAT_CONSTANTS.DELIVERY_RANGE) {
          holder.score += p.bonus;
          holder.deliveries += 1;
          holder.hasParcelId = '';
          this.setAnnouncement(`${holder.profile.name} delivered ${p.label} (+${p.bonus})`);
          this.particles.burst(zone.x, 1.5, zone.z, 0x22c55e, 18, 10, 1.0);
          if (holder.isLocal) {
            void this.audio.playSfx('ui', '/audio/ui/delivery_fanfare.mp3', 0.95);
            void this.audio.playVoiceEvent('delivery_success', { speaker: holder.profile.name });
          }
          this.spawnSoloParcel(p.id);
        }
        return;
      }

      if (this.simTime - p.droppedAt < 0.7) return;
      this.riders.forEach((r) => {
        if (p.holderId || r.eliminated || r.hasParcelId || this.simTime < r.stunUntil) return;
        if (distXZ(r.x, r.z, p.x, p.z) <= COMBAT_CONSTANTS.PARCEL_PICKUP_RANGE) {
          p.holderId = r.id;
          p.mesh.visible = false;
          r.hasParcelId = p.id;
          r.entity.triggerPickupAnim();
          if (r.isLocal) {
            void this.audio.playSfx('ui', '/audio/ui/parcel_pickup.mp3', 0.85);
            void this.audio.playVoiceEvent('parcel_pickup', { speaker: r.profile.name });
          }
        }
      });
    });

    // Projectiles
    this.projectiles.forEach((pr, id) => {
      pr.ttl -= dt;
      pr.x += pr.vx * dt;
      pr.z += pr.vz * dt;
      if (pr.kind === 'coconut') {
        pr.vy -= 14 * dt;
        pr.y += pr.vy * dt;
        if (pr.y < 0.45) {
          pr.y = 0.45;
          pr.vy = Math.abs(pr.vy) * 0.55;
        }
      }
      pr.mesh.position.set(pr.x, pr.y, pr.z);
      pr.mesh.rotation.y += dt * 16;
      const def = POWER_UPS[pr.kind];
      let remove = pr.ttl <= 0 || Math.abs(pr.x) > DISTRICT.boundsHalf || Math.abs(pr.z) > DISTRICT.boundsHalf;
      if (!remove) {
        for (const b of DISTRICT_BUILDINGS) {
          if (resolveCircleBuildingPush(pr.x, pr.z, 0.5, b).hit) {
            remove = true;
            if (pr.kind === 'rocket') this.detonateSoloRocket(pr);
            break;
          }
        }
      }
      if (!remove) {
        this.riders.forEach((target) => {
          if (remove || target.id === pr.ownerId || target.eliminated) return;
          if (distXZ(target.x, target.z, pr.x, pr.z) <= Math.max(1.8, def.radius * 0.7)) {
            remove = true;
            if (pr.kind === 'rocket') {
              this.detonateSoloRocket(pr);
            } else {
              this.applySoloHit(this.riders.get(pr.ownerId) ?? null, target, def.damage, undefined, 'got_punched', true);
            }
          }
        });
      }
      if (remove) {
        this.dynamicGroup.remove(pr.mesh);
        this.projectiles.delete(id);
      }
    });

    // Hazards
    this.hazards.forEach((hz, id) => {
      if (this.simTime >= hz.expiresAt) {
        this.dynamicGroup.remove(hz.mesh);
        this.hazards.delete(id);
        return;
      }
      if (hz.kind === 'smoke_bomb') return;
      const def = POWER_UPS[hz.kind];
      this.riders.forEach((target) => {
        if (target.eliminated || target.id === hz.ownerId || this.simTime < target.stunUntil || this.simTime < target.invulnUntil) return;
        if (distXZ(target.x, target.z, hz.x, hz.z) <= hz.radius * 0.72) {
          this.applySoloHit(this.riders.get(hz.ownerId) ?? null, target, def.damage, undefined, 'fall_off', true);
          if (hz.kind === 'shock_trap') {
            this.dynamicGroup.remove(hz.mesh);
            this.hazards.delete(id);
          }
        }
      });
    });

    // Win check
    const maxScore = Array.from(this.riders.values()).reduce((m, r) => Math.max(m, r.score), 0);
    if (
      this.timeRemaining <= 0 ||
      (modeDef.shrinkHazard && this.riders.size > 1 && alive <= 1) ||
      (!modeDef.shrinkHazard && maxScore >= modeDef.targetScore)
    ) {
      this.finishSoloMatch();
    }
  }

  private detonateSoloRocket(pr: SimProjectile) {
    this.particles.burst(pr.x, pr.y + 0.8, pr.z, 0xf97316, 22, 14, 1.4, 0.75);
    this.particles.burst(pr.x, pr.y + 1.0, pr.z, 0xfacc15, 14, 10, 1.1, 0.55);
    this.cameraRig.addShake(0.95);
    void this.audio.playSfx('combat', '/audio/combat/explosion.mp3', 1.0);
    void this.audio.playVoiceEvent('explosion');
    const owner = this.riders.get(pr.ownerId) ?? null;
    this.riders.forEach((target) => {
      if (target.eliminated || target.id === pr.ownerId) return;
      if (distXZ(target.x, target.z, pr.x, pr.z) <= POWER_UPS.rocket.radius) {
        this.applySoloHit(owner, target, POWER_UPS.rocket.damage, undefined, 'fall_off', true);
      }
    });
  }

  private updateSoloBot(bot: SimRider, dt: number) {
    if (bot.eliminated || bot.respawnAt > 0 || this.simTime < bot.stunUntil) return;
    let tx = 0;
    let tz = 0;
    let hasGoal = false;

    if (bot.hasParcelId) {
      const p = this.parcels.get(bot.hasParcelId);
      const z = DELIVERY_ZONES.find((dz) => dz.id === p?.targetZoneId) ?? DELIVERY_ZONES[0];
      tx = z.x;
      tz = z.z;
      hasGoal = true;
    } else if (this.activeMode === 'parcel_wars' || this.activeMode === 'chaos_arena') {
      let best = Infinity;
      this.parcels.forEach((p) => {
        if (!p.holderId) {
          const d = distXZ(bot.x, bot.z, p.x, p.z);
          if (d < best) {
            best = d;
            tx = p.x;
            tz = p.z;
            hasGoal = true;
          }
        }
      });
    }

    if (!hasGoal) {
      if (GAME_MODES[this.activeMode].shrinkHazard && distXZ(bot.x, bot.z, 0, 0) > this.safeZoneRadius * 0.7) {
        tx = 0;
        tz = 0;
      } else {
        const wp = AI_WAYPOINTS.find((w) => w.id === bot.waypointId) ?? AI_WAYPOINTS[0];
        if (distXZ(bot.x, bot.z, wp.x, wp.z) < 7.5) {
          bot.waypointId = wp.neighbors[Math.floor(Math.random() * wp.neighbors.length)];
        }
        const nextWp = AI_WAYPOINTS.find((w) => w.id === bot.waypointId) ?? wp;
        tx = nextWp.x;
        tz = nextWp.z;
      }
    }

    const desiredYaw = Math.atan2(tx - bot.x, tz - bot.z);
    const diff = wrapAngle(desiredYaw - bot.yaw);
    const scooter = SCOOTERS[bot.profile.scooterId] ?? SCOOTERS.chai_express;
    bot.yaw = wrapAngle(bot.yaw + clamp(diff, -scooter.turnRate * dt, scooter.turnRate * dt));
    bot.speed = Math.min(scooter.maxSpeed * (this.simTime < bot.boostUntil ? 1.15 : 0.56), bot.speed + scooter.accel * 0.72 * dt);
    bot.roll = clamp(-diff * 0.32, -0.35, 0.35);
    bot.animState = Math.abs(diff) > 0.45 ? 'drifting' : 'riding';

    let nx = clamp(bot.x + Math.sin(bot.yaw) * bot.speed * dt, -DISTRICT.boundsHalf + 2, DISTRICT.boundsHalf - 2);
    let nz = clamp(bot.z + Math.cos(bot.yaw) * bot.speed * dt, -DISTRICT.boundsHalf + 2, DISTRICT.boundsHalf - 2);
    for (const b of DISTRICT_BUILDINGS) {
      const hit = resolveCircleBuildingPush(nx, nz, 1.0, b);
      if (hit.hit) {
        nx = hit.x;
        nz = hit.z;
        bot.yaw = wrapAngle(bot.yaw + 2.5 * dt);
      }
    }
    const rDist = distXZ(nx, nz, 0, 0);
    if (rDist < DISTRICT.roundaboutInnerRadius + 1.0 && rDist > 0.01) {
      nx = (nx / rDist) * (DISTRICT.roundaboutInnerRadius + 1.0);
      nz = (nz / rDist) * (DISTRICT.roundaboutInnerRadius + 1.0);
      bot.yaw = wrapAngle(bot.yaw + 2.2 * dt);
    }
    bot.x = nx;
    bot.z = nz;

    if (this.simTime >= bot.nextActionAt) {
      bot.nextActionAt = this.simTime + 2.0 + Math.random() * 1.4;
      this.riders.forEach((other) => {
        if (other.id === bot.id || other.eliminated) return;
        const d = distXZ(bot.x, bot.z, other.x, other.z);
        if (d < COMBAT_CONSTANTS.PUNCH_RANGE) {
          this.performSoloPunch(bot);
        } else if (bot.powerUp && d < 20) {
          bot.yaw = Math.atan2(other.x - bot.x, other.z - bot.z);
          this.performSoloPowerUp(bot);
        }
      });
    }
  }

  private finishSoloMatch() {
    this.phase = 'results';
    this.isMatchActive = false;
    this.input.setEnabled(false);
    this.audio.updateEngineAudio(0, false, false);
    const rows = rankResults(
      Array.from(this.riders.values()).map((r) => ({
        id: r.id,
        name: r.profile.name,
        isBot: r.isBot,
        characterId: r.profile.characterId,
        scooterId: r.profile.scooterId,
        paintHex: r.profile.paintHex,
        score: r.score,
        deliveries: r.deliveries,
        steals: r.steals,
        kos: r.kos,
        survivalTime: r.survivalTime,
        bestStreak: r.bestStreak,
      }))
    );
    const won = rows[0]?.id === 'local';
    void this.audio.playSfx('ui', '/audio/ui/win_fanfare.mp3', 0.9);
    void this.audio.playVoiceEvent(won ? 'match_win' : 'match_lose', { speaker: this.localProfile.name });
    this.onMatchResults?.(rows, this.activeMode);
  }

  private pushHudSnapshot() {
    const local = this.getLocalRider();
    const leaderboard: HudPlayerEntry[] = Array.from(this.riders.values())
      .map((r) => ({
        id: r.id,
        name: r.profile.name,
        isBot: r.isBot,
        isLocal: r.isLocal,
        x: r.x,
        z: r.z,
        yaw: r.yaw,
        score: r.score,
        hp: Math.round(r.hp),
        maxHp: r.maxHp,
        hasParcel: Boolean(r.hasParcelId),
        color: r.profile.paintHex,
        eliminated: r.eliminated,
      }))
      .sort((a, b) => b.score - a.score);

    const activeParcel = local?.hasParcelId ? this.parcels.get(local.hasParcelId) : undefined;
    const zone = activeParcel ? DELIVERY_ZONES.find((z) => z.id === activeParcel.targetZoneId) : undefined;
    let targetDir = 0;
    let targetDist = 0;
    if (local && zone) {
      targetDir = wrapAngle(Math.atan2(zone.x - local.x, zone.z - local.z) - local.yaw);
      targetDist = Math.round(distXZ(local.x, local.z, zone.x, zone.z));
    }

    this.onHudUpdate?.({
      isPlaying: this.isMatchActive,
      isMultiplayer: this.isMultiplayer,
      phase: this.phase,
      mode: this.activeMode,
      timeRemaining: this.timeRemaining,
      countdownText: this.phase === 'countdown' ? (this.countdownSec > 0.5 ? String(Math.ceil(this.countdownSec)) : 'CHALO!') : '',
      speedKmh: local ? Math.round(Math.abs(local.speed) * 3.6) : 0,
      hp: local ? Math.round(local.hp) : 100,
      maxHp: local ? local.maxHp : 100,
      score: local ? local.score : 0,
      boostCharge: local ? local.boostCharge : 1,
      isDrifting: local?.animState === 'drifting',
      hasParcelId: local?.hasParcelId ?? '',
      parcelLabel: activeParcel?.label ?? '',
      targetZoneLabel: zone?.label ?? '',
      targetZoneDirRad: targetDir,
      targetZoneDistM: targetDist,
      powerUp: local?.powerUp ?? '',
      powerUpCooldown: local?.powerUpCooldown ?? 0,
      hasShield: Boolean(local && this.simTime < local.shieldUntil),
      announcement: this.announcement,
      leaderboard,
      parcels: Array.from(this.parcels.values()).map((p) => ({ x: p.x, z: p.z, held: Boolean(p.holderId) })),
      powerUpNodes: Array.from(this.powerUpNodes.values()).map((n) => ({ x: n.x, z: n.z, active: n.active })),
      zones: DELIVERY_ZONES.map((z) => ({ id: z.id, x: z.x, z: z.z, color: z.colorHex, active: z.id === activeParcel?.targetZoneId })),
      localX: local?.x ?? 0,
      localZ: local?.z ?? 0,
      localYaw: local?.yaw ?? 0,
      safeZoneRadius: this.safeZoneRadius,
      traffic: this.traffic.vehicles.filter((v) => v.active).map((v) => ({ x: v.x, z: v.z })),
      roomCode: this.network.room?.roomId ?? '',
      environment: this.activeEnvironment,
      trafficDensity: this.activeTrafficDensity,
      surface: this.localPhysics.surface,
      fps: Math.round(this.fpsSmooth),
      drawCalls: this.renderer.info.render.calls,
    });
  }

  private handleResize = () => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  dispose() {
    window.removeEventListener('resize', this.handleResize);
    this.renderer.setAnimationLoop(null);
    this.input.dispose();
    this.district?.dispose();
    this.particles.dispose();
    this.physics.dispose();
    this.renderer.dispose();
  }
}
