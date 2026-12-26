import { describe, expect, it, vi } from 'vitest';
import { SoundVariationEngine } from '../client/src/audio/SoundVariationEngine.js';
import { DEFAULT_VOICE_CLIPS } from '../shared/src/index.js';

describe('SoundVariationEngine', () => {
  it('avoids repeating the exact same voice clip consecutively for an event', () => {
    const engine = new SoundVariationEngine(() => 0);
    const first = engine.decide({ event: 'parcel_pickup', nowSec: 1, unfilteredMode: false, muteVoices: false });
    const second = engine.decide({ event: 'parcel_pickup', nowSec: 6, unfilteredMode: false, muteVoices: false });
    expect(first.play).toBe(true);
    expect(second.play).toBe(true);
    expect(second.clip?.id).not.toBe(first.clip?.id);
  });

  it('enforces per-event cooldowns and mute setting', () => {
    const engine = new SoundVariationEngine(() => 0.2);
    expect(engine.decide({ event: 'horn_taunt', nowSec: 0, unfilteredMode: false, muteVoices: false }).play).toBe(true);
    const blocked = engine.decide({ event: 'horn_taunt', nowSec: 0.8, unfilteredMode: false, muteVoices: false });
    expect(blocked.play).toBe(false);
    expect(blocked.reason).toBe('event_cooldown');

    const muted = engine.decide({ event: 'match_win', nowSec: 10, unfilteredMode: false, muteVoices: true });
    expect(muted.play).toBe(false);
    expect(muted.reason).toBe('muted');
  });

  it('filters unfiltered clips when Clean Mode is active', () => {
    const unfilteredClipIds = new Set(DEFAULT_VOICE_CLIPS.filter((c) => c.tone === 'unfiltered').map((c) => c.id));
    const engine = new SoundVariationEngine(() => 0.99);
    for (let i = 0; i < 6; i++) {
      const d = engine.decide({ event: 'parcel_steal', nowSec: i * 5, unfilteredMode: false, muteVoices: false });
      expect(d.play).toBe(true);
      expect(unfilteredClipIds.has(d.clip!.id)).toBe(false);
    }
  });

  it('limits simultaneous voices and lets high-priority events interrupt lower-priority ones', () => {
    const engine = new SoundVariationEngine(() => 0);
    const stopLow = vi.fn();
    const stopMid = vi.fn();

    engine.registerActive({ id: 'low', event: 'near_miss', priority: 3, startedAtSec: 0, endsAtSec: 5, stop: stopLow }, []);
    engine.registerActive({ id: 'mid', event: 'scooter_crash', priority: 5, startedAtSec: 0, endsAtSec: 5, stop: stopMid }, []);

    const blocked = engine.decide({ event: 'horn_taunt', nowSec: 1, unfilteredMode: false, muteVoices: false });
    expect(blocked.play).toBe(false);
    expect(blocked.reason).toBe('voice_limit');

    const crit = engine.decide({ event: 'parcel_steal', nowSec: 1, unfilteredMode: false, muteVoices: false });
    expect(crit.play).toBe(true);
    expect(crit.interruptIds).toContain('low');

    engine.registerActive(
      { id: 'steal', event: 'parcel_steal', priority: 9, startedAtSec: 1, endsAtSec: 4, stop: vi.fn() },
      crit.interruptIds
    );
    expect(stopLow).toHaveBeenCalledTimes(1);
    expect(engine.getActiveCount(1.5)).toBe(2);
  });

  it('prioritizes enabled custom Dialogue Studio clips cleanly', () => {
    const engine = new SoundVariationEngine(() => 0);
    const decision = engine.decide({
      event: 'parcel_pickup',
      nowSec: 1,
      unfilteredMode: false,
      muteVoices: false,
      customClips: [
        { id: 'custom_1', event: 'parcel_pickup', caption: 'My Line', tone: 'clean', isCustom: true, enabled: true },
      ],
    });
    expect(decision.play).toBe(true);
    expect(decision.clip?.id).toBe('custom_1');
  });
});
