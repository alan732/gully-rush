import {
  AUDIO_EVENT_CONFIGS,
  DEFAULT_VOICE_CLIPS,
  type AudioEventId,
  type VoiceClipDef,
} from '@gully-rush/shared';

export interface SelectableClip {
  id: string;
  event: AudioEventId;
  caption: string;
  tone: 'clean' | 'unfiltered';
  url?: string;
  isCustom?: boolean;
  enabled?: boolean;
  arrayBuffer?: ArrayBuffer;
}

export interface ActiveVoiceSlot {
  id: string;
  event: AudioEventId;
  priority: number;
  startedAtSec: number;
  endsAtSec: number;
  stop: () => void;
}

export interface SelectionDecision {
  play: boolean;
  reason?: string;
  clip?: SelectableClip;
  priority: number;
  interruptIds: string[];
}

export class SoundVariationEngine {
  private lastPlayedByEvent = new Map<string, string>();
  private lastEventTime = new Map<AudioEventId, number>();
  private lastCategoryTime = new Map<string, number>();
  private activeVoices: ActiveVoiceSlot[] = [];
  private maxSimultaneous = 2;

  constructor(private rng: () => number = Math.random) {}

  setMaxSimultaneous(limit: number) {
    this.maxSimultaneous = Math.max(1, Math.min(4, limit));
  }

  private pruneExpired(nowSec: number) {
    this.activeVoices = this.activeVoices.filter((v) => v.endsAtSec > nowSec);
  }

  decide(params: {
    event: AudioEventId;
    nowSec: number;
    unfilteredMode: boolean;
    muteVoices: boolean;
    customClips?: SelectableClip[];
    disabledDefaultIds?: Set<string>;
    defaultClips?: VoiceClipDef[];
  }): SelectionDecision {
    const cfg = AUDIO_EVENT_CONFIGS[params.event];
    if (!cfg) {
      return { play: false, reason: 'unknown_event', priority: 0, interruptIds: [] };
    }
    if (params.muteVoices) {
      return { play: false, reason: 'muted', priority: cfg.priority, interruptIds: [] };
    }

    this.pruneExpired(params.nowSec);

    const lastEvt = this.lastEventTime.get(params.event) ?? -999;
    if (params.nowSec - lastEvt < cfg.cooldownSec && cfg.priority < 10) {
      return { play: false, reason: 'event_cooldown', priority: cfg.priority, interruptIds: [] };
    }

    const lastCat = this.lastCategoryTime.get(cfg.category) ?? -999;
    if (params.nowSec - lastCat < cfg.categoryCooldownSec && cfg.priority < 9) {
      return { play: false, reason: 'category_cooldown', priority: cfg.priority, interruptIds: [] };
    }

    const interruptIds: string[] = [];
    if (this.activeVoices.length >= this.maxSimultaneous) {
      if (!cfg.interruptsLower) {
        return { play: false, reason: 'voice_limit', priority: cfg.priority, interruptIds: [] };
      }
      const lower = [...this.activeVoices]
        .filter((v) => v.priority < cfg.priority)
        .sort((a, b) => a.priority - b.priority);
      if (lower.length === 0) {
        return { play: false, reason: 'higher_priority_active', priority: cfg.priority, interruptIds: [] };
      }
      interruptIds.push(lower[0].id);
    } else if (cfg.interruptsLower && cfg.priority >= 9) {
      for (const v of this.activeVoices) {
        if (v.priority <= 5) interruptIds.push(v.id);
      }
    }

    // Gather eligible custom clips first, then defaults
    const customPool = (params.customClips ?? []).filter(
      (c) => c.event === params.event && c.enabled !== false
    );
    const defaultsSrc = params.defaultClips ?? DEFAULT_VOICE_CLIPS;
    const defaultPool: SelectableClip[] = defaultsSrc
      .filter((c) => c.event === params.event)
      .filter((c) => params.unfilteredMode || c.tone === 'clean')
      .filter((c) => !(params.disabledDefaultIds?.has(c.id)))
      .map((c) => ({
        id: c.id,
        event: c.event,
        caption: c.caption,
        tone: c.tone,
        url: c.file,
        isCustom: false,
        enabled: true,
      }));

    const pool = [...customPool, ...defaultPool];
    if (pool.length === 0) {
      return { play: false, reason: 'empty_pool', priority: cfg.priority, interruptIds: [] };
    }

    const prevId = this.lastPlayedByEvent.get(params.event);
    const candidates = pool.length > 1 ? pool.filter((c) => c.id !== prevId) : pool;
    const pick = candidates[Math.floor(this.rng() * candidates.length)] ?? candidates[0];

    this.lastPlayedByEvent.set(params.event, pick.id);
    this.lastEventTime.set(params.event, params.nowSec);
    this.lastCategoryTime.set(cfg.category, params.nowSec);

    return { play: true, clip: pick, priority: cfg.priority, interruptIds };
  }

  registerActive(slot: ActiveVoiceSlot, interruptIds: string[]) {
    if (interruptIds.length > 0) {
      const set = new Set(interruptIds);
      for (const v of this.activeVoices) {
        if (set.has(v.id)) {
          try {
            v.stop();
          } catch {
            // safe cleanup
          }
        }
      }
      this.activeVoices = this.activeVoices.filter((v) => !set.has(v.id));
    }
    this.activeVoices.push(slot);
  }

  removeActive(id: string) {
    this.activeVoices = this.activeVoices.filter((v) => v.id !== id);
  }

  getActiveCount(nowSec: number): number {
    this.pruneExpired(nowSec);
    return this.activeVoices.length;
  }

  reset() {
    for (const v of this.activeVoices) {
      try {
        v.stop();
      } catch {
        // safe
      }
    }
    this.activeVoices = [];
    this.lastPlayedByEvent.clear();
    this.lastEventTime.clear();
    this.lastCategoryTime.clear();
  }
}
