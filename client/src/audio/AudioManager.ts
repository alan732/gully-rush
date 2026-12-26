import { DEFAULT_VOICE_CLIPS, type AudioEventId } from '@gully-rush/shared';
import { logger } from '../core/Logger';
import { DialogueStudioStore, type CustomVoiceClipRecord } from './DialogueStudioStore';
import { SoundVariationEngine, type SelectableClip } from './SoundVariationEngine';

export interface AudioSettings {
  master: number;
  music: number;
  vehicle: number;
  combat: number;
  voices: number;
  ui: number;
  ambience: number;
  unfilteredMode: boolean;
  muteVoices: boolean;
  captionsEnabled: boolean;
  disabledDefaultIds: string[];
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  master: 0.85,
  music: 0.34,
  vehicle: 0.55,
  combat: 0.82,
  voices: 0.92,
  ui: 0.72,
  ambience: 0.36,
  unfilteredMode: false,
  muteVoices: false,
  captionsEnabled: true,
  disabledDefaultIds: [],
};

const SETTINGS_KEY = 'gully_rush_audio_settings_v1';

export type CaptionCallback = (caption: string, speaker?: string, priority?: number) => void;

export class AudioManager {
  public ctx: AudioContext | null = null;
  public settings: AudioSettings;
  public store = new DialogueStudioStore();
  public customClips: CustomVoiceClipRecord[] = [];

  private variation = new SoundVariationEngine();
  private buffers = new Map<string, AudioBuffer>();
  private loadingBuffers = new Map<string, Promise<AudioBuffer | null>>();

  private masterGain!: GainNode;
  private buses: Record<'music' | 'vehicle' | 'combat' | 'voices' | 'ui' | 'ambience', GainNode> = {} as any;
  private musicSource: AudioBufferSourceNode | null = null;
  private ambienceSource: AudioBufferSourceNode | null = null;
  private engineSource: AudioBufferSourceNode | null = null;
  private engineGain: GainNode | null = null;
  private driftSource: AudioBufferSourceNode | null = null;
  private driftGain: GainNode | null = null;

  private unlocked = false;
  private onCaption?: CaptionCallback;
  private listenerPos = { x: 0, y: 0, z: 0 };

  constructor() {
    this.settings = this.loadSettings();
  }

  setCaptionCallback(cb: CaptionCallback) {
    this.onCaption = cb;
  }

  private loadSettings(): AudioSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        return { ...DEFAULT_AUDIO_SETTINGS, ...JSON.parse(raw) };
      }
    } catch {
      // ignore storage errors
    }
    return { ...DEFAULT_AUDIO_SETTINGS };
  }

  saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
    this.applyGains();
  }

  resetSettings() {
    this.settings = { ...DEFAULT_AUDIO_SETTINGS };
    this.saveSettings();
  }

  async ensureUnlocked(): Promise<AudioContext> {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.ctx.destination);

      for (const busName of ['music', 'vehicle', 'combat', 'voices', 'ui', 'ambience'] as const) {
        const g = this.ctx.createGain();
        g.connect(this.masterGain);
        this.buses[busName] = g;
      }
      this.applyGains();
      await this.loadCustomClips();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => undefined);
    }
    if (!this.unlocked) {
      this.unlocked = true;
      void this.preloadCoreSfx();
      void this.startBeds();
    }
    return this.ctx;
  }

  async loadCustomClips() {
    this.customClips = await this.store.listAll();
    logger.info('Audio', `Loaded ${this.customClips.length} custom Dialogue Studio clips`);
  }

  applyGains() {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.settings.master, t, 0.04);
    this.buses.music.gain.setTargetAtTime(this.settings.music, t, 0.05);
    this.buses.vehicle.gain.setTargetAtTime(this.settings.vehicle, t, 0.05);
    this.buses.combat.gain.setTargetAtTime(this.settings.combat, t, 0.04);
    this.buses.voices.gain.setTargetAtTime(this.settings.muteVoices ? 0 : this.settings.voices, t, 0.04);
    this.buses.ui.gain.setTargetAtTime(this.settings.ui, t, 0.04);
    this.buses.ambience.gain.setTargetAtTime(this.settings.ambience, t, 0.06);
  }

  private async fetchBuffer(url: string): Promise<AudioBuffer | null> {
    if (this.buffers.has(url)) return this.buffers.get(url)!;
    if (this.loadingBuffers.has(url)) return this.loadingBuffers.get(url)!;
    const p = (async () => {
      try {
        const ctx = await this.ensureUnlocked();
        const res = await fetch(url);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.buffers.set(url, decoded);
        return decoded;
      } catch {
        return null;
      }
    })();
    this.loadingBuffers.set(url, p);
    return p;
  }

  private async preloadCoreSfx() {
    const core = [
      '/audio/ui/click.mp3',
      '/audio/ui/countdown_tick.mp3',
      '/audio/ui/countdown_go.mp3',
      '/audio/ui/parcel_pickup.mp3',
      '/audio/ui/delivery_fanfare.mp3',
      '/audio/ui/win_fanfare.mp3',
      '/audio/vehicle/horn_double.mp3',
      '/audio/vehicle/boost_whoosh.mp3',
      '/audio/vehicle/crash_impact.mp3',
      '/audio/combat/punch_hit.mp3',
      '/audio/combat/chappal_throw.mp3',
      '/audio/combat/rocket_launch.mp3',
      '/audio/combat/explosion.mp3',
      '/audio/combat/shield_on.mp3',
      '/audio/combat/oil_spill.mp3',
      '/audio/combat/smoke_bomb.mp3',
      '/audio/combat/trap_arm.mp3',
    ];
    await Promise.allSettled(core.map((u) => this.fetchBuffer(u)));
  }

  private async startBeds() {
    if (!this.ctx) return;
    // Background music loop
    const musicBuf = await this.fetchBuffer('/audio/music/masala_groove.mp3');
    if (musicBuf && !this.musicSource) {
      const src = this.ctx.createBufferSource();
      src.buffer = musicBuf;
      src.loop = true;
      src.connect(this.buses.music);
      src.start();
      this.musicSource = src;
    }

    // Bazaar ambience loop
    const ambBuf = await this.fetchBuffer('/audio/ambience/city_bazaar.mp3');
    if (ambBuf && !this.ambienceSource) {
      const src = this.ctx.createBufferSource();
      src.buffer = ambBuf;
      src.loop = true;
      src.connect(this.buses.ambience);
      src.start();
      this.ambienceSource = src;
    }

    // Continuous scooter engine & drift loops
    const engBuf = await this.fetchBuffer('/audio/vehicle/engine_loop.mp3');
    if (engBuf && !this.engineSource) {
      const src = this.ctx.createBufferSource();
      src.buffer = engBuf;
      src.loop = true;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;
      src.connect(this.engineGain).connect(this.buses.vehicle);
      src.start();
      this.engineSource = src;
    }

    const drBuf = await this.fetchBuffer('/audio/vehicle/drift_screech.mp3');
    if (drBuf && !this.driftSource) {
      const src = this.ctx.createBufferSource();
      src.buffer = drBuf;
      src.loop = true;
      this.driftGain = this.ctx.createGain();
      this.driftGain.gain.value = 0.0;
      src.connect(this.driftGain).connect(this.buses.vehicle);
      src.start();
      this.driftSource = src;
    }
  }

  updateListener(x: number, y: number, z: number, yaw: number) {
    this.listenerPos = { x, y, z };
    if (!this.ctx || !this.ctx.listener) return;
    const l = this.ctx.listener;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    if (l.positionX) {
      l.positionX.value = x;
      l.positionY.value = y + 1.5;
      l.positionZ.value = z;
      l.forwardX.value = fx;
      l.forwardY.value = 0;
      l.forwardZ.value = fz;
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    }
  }

  updateEngineAudio(speed: number, isDrifting: boolean, isPlaying: boolean) {
    if (!this.ctx || !this.engineSource || !this.engineGain) return;
    const t = this.ctx.currentTime;
    if (!isPlaying) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.1);
      if (this.driftGain) this.driftGain.gain.setTargetAtTime(0, t, 0.08);
      return;
    }
    const norm = Math.min(Math.abs(speed) / 34, 1.3);
    this.engineSource.playbackRate.setTargetAtTime(0.75 + norm * 1.15, t, 0.05);
    this.engineGain.gain.setTargetAtTime(0.14 + norm * 0.28, t, 0.06);
    if (this.driftGain) {
      this.driftGain.gain.setTargetAtTime(isDrifting && Math.abs(speed) > 8 ? 0.24 : 0, t, 0.05);
    }
  }

  async playSfx(
    bus: 'vehicle' | 'combat' | 'ui',
    url: string,
    volume = 1.0,
    rate = 1.0,
    worldPos?: { x: number; y: number; z: number }
  ) {
    if (!this.unlocked) return;
    const ctx = await this.ensureUnlocked();
    const buf = await this.fetchBuffer(url);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = volume;

    if (worldPos && ctx.createPanner) {
      const dist = Math.hypot(worldPos.x - this.listenerPos.x, worldPos.z - this.listenerPos.z);
      if (dist > 75) return;
      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 5;
      panner.maxDistance = 75;
      panner.rolloffFactor = 1.2;
      panner.positionX.value = worldPos.x;
      panner.positionY.value = worldPos.y + 1;
      panner.positionZ.value = worldPos.z;
      src.connect(g).connect(panner).connect(this.buses[bus]);
    } else {
      src.connect(g).connect(this.buses[bus]);
    }
    src.start();
  }

  async playVoiceEvent(
    event: AudioEventId,
    options?: {
      speaker?: string;
      worldPos?: { x: number; y: number; z: number };
      isRemote?: boolean;
      pitchMul?: number;
    }
  ) {
    if (!this.unlocked && !options?.speaker) return;
    const ctx = await this.ensureUnlocked();

    // Custom clips apply strictly locally (unless marked sharedApproved in future)
    const customSelectable: SelectableClip[] = options?.isRemote
      ? []
      : this.customClips.map((c) => ({
          id: c.id,
          event: c.event,
          caption: c.name,
          tone: 'clean',
          isCustom: true,
          enabled: c.enabled,
          arrayBuffer: c.audioData,
        }));

    const decision = this.variation.decide({
      event,
      nowSec: ctx.currentTime,
      unfilteredMode: this.settings.unfilteredMode,
      muteVoices: this.settings.muteVoices,
      customClips: customSelectable,
      disabledDefaultIds: new Set(this.settings.disabledDefaultIds),
    });

    if (!decision.play || !decision.clip) return;
    const clip = decision.clip;

    let buf: AudioBuffer | null = null;
    if (clip.isCustom && clip.arrayBuffer) {
      try {
        buf = await ctx.decodeAudioData(clip.arrayBuffer.slice(0));
      } catch {
        buf = null;
      }
    } else if (clip.url) {
      buf = await this.fetchBuffer(clip.url);
    }
    if (!buf) return;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (options?.pitchMul) {
      src.playbackRate.value = options.pitchMul;
    }
    const g = ctx.createGain();
    const now = ctx.currentTime;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(options?.isRemote ? 0.72 : 1.0, now + 0.03);
    const dur = buf.duration / (options?.pitchMul ?? 1);
    if (dur > 0.12) {
      g.gain.setValueAtTime(options?.isRemote ? 0.72 : 1.0, now + dur - 0.08);
      g.gain.linearRampToValueAtTime(0.001, now + dur);
    }

    if (options?.worldPos && options?.isRemote && ctx.createPanner) {
      const panner = ctx.createPanner();
      panner.refDistance = 6;
      panner.maxDistance = 65;
      panner.positionX.value = options.worldPos.x;
      panner.positionY.value = options.worldPos.y + 1.2;
      panner.positionZ.value = options.worldPos.z;
      src.connect(g).connect(panner).connect(this.buses.voices);
    } else {
      src.connect(g).connect(this.buses.voices);
    }

    const slotId = `${clip.id}_${now.toFixed(3)}`;
    this.variation.registerActive(
      {
        id: slotId,
        event,
        priority: decision.priority,
        startedAtSec: now,
        endsAtSec: now + dur,
        stop: () => {
          try {
            const t = ctx.currentTime;
            g.gain.cancelScheduledValues(t);
            g.gain.setTargetAtTime(0.0001, t, 0.04);
            src.stop(t + 0.12);
          } catch {
            // already ended
          }
        },
      },
      decision.interruptIds
    );

    src.onended = () => this.variation.removeActive(slotId);
    src.start();

    if (this.settings.captionsEnabled && this.onCaption) {
      this.onCaption(clip.caption, options?.speaker, decision.priority);
    }
  }

  async previewClipUrl(url: string) {
    const ctx = await this.ensureUnlocked();
    const buf = await this.fetchBuffer(url);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.buses.voices);
    src.start();
  }

  async previewArrayBuffer(data: ArrayBuffer) {
    const ctx = await this.ensureUnlocked();
    const buf = await ctx.decodeAudioData(data.slice(0));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.buses.voices);
    src.start();
  }

  getDefaultClipsForEvent(event?: AudioEventId) {
    return event ? DEFAULT_VOICE_CLIPS.filter((c) => c.event === event) : DEFAULT_VOICE_CLIPS;
  }

  resetVariation() {
    this.variation.reset();
  }
}
