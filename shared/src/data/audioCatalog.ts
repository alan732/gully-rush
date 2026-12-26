import type { AudioEventId } from '../types/game.js';

export interface VoiceClipDef {
  id: string;
  event: AudioEventId;
  file: string;
  caption: string;
  tone: 'clean' | 'unfiltered';
  voice: 'male_energetic' | 'female_sharp' | 'male_deep' | 'female_warm';
  license?: string;
}

export interface AudioEventConfig {
  event: AudioEventId;
  label: string;
  priority: number; // 1 (lowest) - 10 (highest critical)
  cooldownSec: number;
  category: 'reaction' | 'combat' | 'parcel' | 'driving' | 'match' | 'taunt';
  categoryCooldownSec: number;
  interruptsLower: boolean;
}

export const AUDIO_EVENT_CONFIGS: Record<AudioEventId, AudioEventConfig> = {
  match_win: { event: 'match_win', label: 'Match Victory', priority: 10, cooldownSec: 4, category: 'match', categoryCooldownSec: 0, interruptsLower: true },
  match_lose: { event: 'match_lose', label: 'Match Defeat', priority: 10, cooldownSec: 4, category: 'match', categoryCooldownSec: 0, interruptsLower: true },
  parcel_steal: { event: 'parcel_steal', label: 'Parcel Stolen', priority: 9, cooldownSec: 2.2, category: 'parcel', categoryCooldownSec: 1.0, interruptsLower: true },
  delivery_success: { event: 'delivery_success', label: 'Delivery Complete', priority: 9, cooldownSec: 2.2, category: 'parcel', categoryCooldownSec: 1.0, interruptsLower: true },
  explosion: { event: 'explosion', label: 'Rocket Explosion', priority: 8, cooldownSec: 2.4, category: 'combat', categoryCooldownSec: 1.0, interruptsLower: true },
  deathmatch_streak: { event: 'deathmatch_streak', label: 'Knockdown Streak', priority: 8, cooldownSec: 3.0, category: 'match', categoryCooldownSec: 1.5, interruptsLower: true },
  parcel_pickup: { event: 'parcel_pickup', label: 'Parcel Pickup', priority: 7, cooldownSec: 2.5, category: 'parcel', categoryCooldownSec: 1.2, interruptsLower: false },
  launch_rocket: { event: 'launch_rocket', label: 'Launch Rocket', priority: 7, cooldownSec: 2.2, category: 'combat', categoryCooldownSec: 1.2, interruptsLower: false },
  fall_off: { event: 'fall_off', label: 'Fall Off Scooter', priority: 7, cooldownSec: 3.0, category: 'reaction', categoryCooldownSec: 1.4, interruptsLower: false },
  got_punched: { event: 'got_punched', label: 'Getting Punched', priority: 6, cooldownSec: 2.5, category: 'combat', categoryCooldownSec: 1.0, interruptsLower: false },
  punch_hit: { event: 'punch_hit', label: 'Punching Rival', priority: 6, cooldownSec: 2.4, category: 'combat', categoryCooldownSec: 1.0, interruptsLower: false },
  throw_chappal: { event: 'throw_chappal', label: 'Throw Chappal', priority: 6, cooldownSec: 2.0, category: 'combat', categoryCooldownSec: 1.0, interruptsLower: false },
  scooter_crash: { event: 'scooter_crash', label: 'Scooter Crash', priority: 5, cooldownSec: 3.2, category: 'driving', categoryCooldownSec: 1.6, interruptsLower: false },
  speed_boost: { event: 'speed_boost', label: 'Speed Boost', priority: 5, cooldownSec: 3.0, category: 'driving', categoryCooldownSec: 1.4, interruptsLower: false },
  respawn: { event: 'respawn', label: 'Respawn', priority: 5, cooldownSec: 3.0, category: 'reaction', categoryCooldownSec: 1.5, interruptsLower: false },
  unexpected_collision: { event: 'unexpected_collision', label: 'Traffic Bump', priority: 4, cooldownSec: 3.5, category: 'driving', categoryCooldownSec: 1.8, interruptsLower: false },
  overtaken: { event: 'overtaken', label: 'Getting Overtaken', priority: 4, cooldownSec: 5.5, category: 'reaction', categoryCooldownSec: 2.0, interruptsLower: false },
  close_call: { event: 'close_call', label: 'Close Call', priority: 4, cooldownSec: 4.0, category: 'reaction', categoryCooldownSec: 1.8, interruptsLower: false },
  near_miss: { event: 'near_miss', label: 'Near Miss', priority: 3, cooldownSec: 4.5, category: 'driving', categoryCooldownSec: 2.2, interruptsLower: false },
  horn_taunt: { event: 'horn_taunt', label: 'Horn Taunt', priority: 4, cooldownSec: 2.4, category: 'taunt', categoryCooldownSec: 1.5, interruptsLower: false },
};

export const AUDIO_EVENT_LIST: AudioEventConfig[] = Object.values(AUDIO_EVENT_CONFIGS);

/**
 * Verified CC0 1.0 Universal / Public Domain real studio recordings.
 * Complete provenance stored in /audio/AUDIO_LICENSES.json and /docs/AUDIO_LICENSING.md.
 * Zero synthetic TTS clips are shipped in this bank.
 */
export const DEFAULT_VOICE_CLIPS: VoiceClipDef[] = [
  // Parcel pickup
  { id: 'cc0_pp_1', event: 'parcel_pickup', file: '/audio/meme-voices/toon_pop.mp3', caption: '[Comedy Cork Pop]', tone: 'clean', voice: 'male_energetic', license: 'CC0 1.0' },
  { id: 'cc0_pp_2', event: 'parcel_pickup', file: '/audio/meme-voices/bike_bell.mp3', caption: '[Tring Tring!]', tone: 'clean', voice: 'female_sharp', license: 'CC0 1.0' },
  // Parcel steal
  { id: 'cc0_ps_1', event: 'parcel_steal', file: '/audio/meme-voices/fight_growl.mp3', caption: '[Chaotic Fight Growl!]', tone: 'clean', voice: 'male_deep', license: 'CC0 1.0' },
  { id: 'cc0_ps_2', event: 'parcel_steal', file: '/audio/meme-voices/monkey_scream.mp3', caption: '[Wild Panic Scream!]', tone: 'unfiltered', voice: 'female_sharp', license: 'CC0 1.0' },
  { id: 'cc0_ps_3', event: 'parcel_steal', file: '/audio/meme-voices/dismay_scream.mp3', caption: '[Dismay Scream!]', tone: 'clean', voice: 'female_warm', license: 'CC0 1.0' },
  // Getting punched
  { id: 'cc0_gp_1', event: 'got_punched', file: '/audio/meme-voices/dismay_scream.mp3', caption: '[Dismay Scream!]', tone: 'clean', voice: 'female_warm', license: 'CC0 1.0' },
  { id: 'cc0_gp_2', event: 'got_punched', file: '/audio/meme-voices/man_grunts_2.mp3', caption: '[Heavy Impact Grunt!]', tone: 'clean', voice: 'male_deep', license: 'CC0 1.0' },
  // Punching rivals
  { id: 'cc0_ph_1', event: 'punch_hit', file: '/audio/meme-voices/toon_boxing.mp3', caption: '[Cartoon Boxing Punch!]', tone: 'clean', voice: 'male_deep', license: 'CC0 1.0' },
  { id: 'cc0_ph_2', event: 'punch_hit', file: '/audio/meme-voices/man_grunts_1.mp3', caption: '[Angry Punch Grunt!]', tone: 'clean', voice: 'male_energetic', license: 'CC0 1.0' },
  // Throwing chappal
  { id: 'cc0_tc_1', event: 'throw_chappal', file: '/audio/meme-voices/toon_karate.mp3', caption: '[Karate Chappal Slap!]', tone: 'clean', voice: 'female_sharp', license: 'CC0 1.0' },
  { id: 'cc0_tc_2', event: 'throw_chappal', file: '/audio/meme-voices/toon_boing.mp3', caption: '[Spring Twang Launch!]', tone: 'clean', voice: 'male_energetic', license: 'CC0 1.0' },
  // Rocket launch
  { id: 'cc0_lr_1', event: 'launch_rocket', file: '/audio/meme-voices/bomb_whine.mp3', caption: '[Bomb Whine & Boom!]', tone: 'clean', voice: 'male_energetic', license: 'CC0 1.0' },
  { id: 'cc0_lr_2', event: 'launch_rocket', file: '/audio/meme-voices/toon_machine.mp3', caption: '[Crazy Machine Launch!]', tone: 'clean', voice: 'male_deep', license: 'CC0 1.0' },
  // Explosion
  { id: 'cc0_ex_1', event: 'explosion', file: '/audio/meme-voices/muffled_blast.mp3', caption: '[Big Pataka Blast!]', tone: 'clean', voice: 'male_deep', license: 'CC0 1.0' },
  { id: 'cc0_ex_2', event: 'explosion', file: '/audio/meme-voices/bomb_whine.mp3', caption: '[Rocket Explosion!]', tone: 'clean', voice: 'male_energetic', license: 'CC0 1.0' },
  // Scooter crash
  { id: 'cc0_sc_1', event: 'scooter_crash', file: '/audio/meme-voices/traffic_crash_scream.mp3', caption: '[Crash & Screams!]', tone: 'clean', voice: 'male_energetic', license: 'CC0 1.0' },
  { id: 'cc0_sc_2', event: 'scooter_crash', file: '/audio/meme-voices/rude_laugh.mp3', caption: '[Big Crowd Laugh!]', tone: 'unfiltered', voice: 'male_deep', license: 'CC0 1.0' },
  // Fall off scooter
  { id: 'cc0_fo_1', event: 'fall_off', file: '/audio/meme-voices/wilhelm_scream.mp3', caption: '[Wilhelm Scream!]', tone: 'clean', voice: 'male_energetic', license: 'CC0 1.0' },
  { id: 'cc0_fo_2', event: 'fall_off', file: '/audio/meme-voices/cliff_fall_scream.mp3', caption: '[Dramatic Fall Scream!]', tone: 'clean', voice: 'male_deep', license: 'CC0 1.0' },
  // Respawn
  { id: 'cc0_rs_1', event: 'respawn', file: '/audio/meme-voices/doppler_horn.mp3', caption: '[Drive By Horn!]', tone: 'clean', voice: 'male_deep', license: 'CC0 1.0' },
  { id: 'cc0_rs_2', event: 'respawn', file: '/audio/meme-voices/bike_bell.mp3', caption: '[Back on the Road!]', tone: 'clean', voice: 'female_sharp', license: 'CC0 1.0' },
  // Speed boost
  { id: 'cc0_sb_1', event: 'speed_boost', file: '/audio/meme-voices/toon_machine.mp3', caption: '[Crazy Turbo Machine!]', tone: 'clean', voice: 'male_energetic', license: 'CC0 1.0' },
  { id: 'cc0_sb_2', event: 'speed_boost', file: '/audio/meme-voices/doppler_horn.mp3', caption: '[Full Throttle Pass!]', tone: 'clean', voice: 'male_deep', license: 'CC0 1.0' },
  // Overtaken
  { id: 'cc0_ov_1', event: 'overtaken', file: '/audio/meme-voices/goofy_laugh.mp3', caption: '[Goofy Taunt Laugh!]', tone: 'clean', voice: 'male_energetic', license: 'CC0 1.0' },
  { id: 'cc0_ov_2', event: 'overtaken', file: '/audio/meme-voices/traffic_horns_rage.mp3', caption: '[Impatient Horn Rage!]', tone: 'clean', voice: 'male_deep', license: 'CC0 1.0' },
  // Near miss
  { id: 'cc0_nm_1', event: 'near_miss', file: '/audio/meme-voices/toon_boing.mp3', caption: '[Cartoon Spring Boing!]', tone: 'clean', voice: 'male_deep', license: 'CC0 1.0' },
  { id: 'cc0_nm_2', event: 'near_miss', file: '/audio/meme-voices/close_call_skid.mp3', caption: '[Tire Screech Escape!]', tone: 'clean', voice: 'female_warm', license: 'CC0 1.0' },
  // Delivery success
  { id: 'cc0_ds_1', event: 'delivery_success', file: '/audio/meme-voices/crowd_applause.mp3', caption: '[Big Applause!]', tone: 'clean', voice: 'male_energetic', license: 'Public Domain' },
  { id: 'cc0_ds_2', event: 'delivery_success', file: '/audio/meme-voices/ny_party_cheer.mp3', caption: '[Party Celebration!]', tone: 'clean', voice: 'female_warm', license: 'CC0 1.0' },
  // Match win
  { id: 'cc0_mw_1', event: 'match_win', file: '/audio/meme-voices/crowd_yahoo.mp3', caption: '[Crowd Yahoo Cheer!]', tone: 'clean', voice: 'male_deep', license: 'CC0 1.0' },
  { id: 'cc0_mw_2', event: 'match_win', file: '/audio/meme-voices/crowd_applause.mp3', caption: '[Victory Applause!]', tone: 'clean', voice: 'female_warm', license: 'Public Domain' },
  // Match lose
  { id: 'cc0_ml_1', event: 'match_lose', file: '/audio/meme-voices/sad_trombone.mp3', caption: '[Sad Trombone!]', tone: 'clean', voice: 'male_energetic', license: 'CC0 1.0' },
  { id: 'cc0_ml_2', event: 'match_lose', file: '/audio/meme-voices/crowd_boo.mp3', caption: '[Crowd Booing!]', tone: 'clean', voice: 'male_deep', license: 'CC0 1.0' },
  // Deathmatch streak
  { id: 'cc0_st_1', event: 'deathmatch_streak', file: '/audio/meme-voices/tickle_laugh.mp3', caption: '[Silly Victory Laugh!]', tone: 'clean', voice: 'female_sharp', license: 'CC0 1.0' },
  { id: 'cc0_st_2', event: 'deathmatch_streak', file: '/audio/meme-voices/ny_party_cheer.mp3', caption: '[Crowd Goes Wild!]', tone: 'clean', voice: 'male_deep', license: 'CC0 1.0' },
  // Unexpected collision
  { id: 'cc0_uc_1', event: 'unexpected_collision', file: '/audio/meme-voices/male_shock_scream.mp3', caption: '[Shock Scream!]', tone: 'clean', voice: 'male_energetic', license: 'CC0 1.0' },
  { id: 'cc0_uc_2', event: 'unexpected_collision', file: '/audio/meme-voices/traffic_crash_scream.mp3', caption: '[Traffic Crash Chaos!]', tone: 'clean', voice: 'female_warm', license: 'CC0 1.0' },
  // Close call
  { id: 'cc0_cc_1', event: 'close_call', file: '/audio/meme-voices/close_call_skid.mp3', caption: '[Close Call Skid!]', tone: 'clean', voice: 'male_energetic', license: 'CC0 1.0' },
  { id: 'cc0_cc_2', event: 'close_call', file: '/audio/meme-voices/toon_boing.mp3', caption: '[Lucky Dodge Boing!]', tone: 'clean', voice: 'female_sharp', license: 'CC0 1.0' },
  // Horn taunt
  { id: 'cc0_ht_1', event: 'horn_taunt', file: '/audio/meme-voices/traffic_horns_rage.mp3', caption: '[Traffic Jam Horn Rage!]', tone: 'clean', voice: 'male_energetic', license: 'CC0 1.0' },
  { id: 'cc0_ht_2', event: 'horn_taunt', file: '/audio/meme-voices/clown_laugh.mp3', caption: '[Cheeky Taunt Laugh!]', tone: 'clean', voice: 'male_deep', license: 'Public Domain' },
];
