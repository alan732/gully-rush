"""
GULLY RUSH — Original Audio Asset Generator
Generates:
  1. Original Hindi/Hinglish comedic meme voice lines via edge-tts + ffmpeg mastering
  2. Original scooter vehicle SFX, horn, boost, crash via numpy/scipy + ffmpeg
  3. Original combat SFX (punch, chappal, rocket, explosion, shield, oil, smoke, trap)
  4. Original UI chimes & countdown cues
  5. Original loopable Indian bazaar ambience bed
  6. Original loopable 128 BPM dhol-funk groove music loop
All outputs are written into /audio/<category>/ and mirrored into /client/public/audio/<category>/.
"""
import asyncio
import json
import os
import shutil
import subprocess
import tempfile
import numpy as np
import soundfile as sf
import edge_tts

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
AUDIO_ROOT = os.path.join(PROJECT_ROOT, "audio")
PUBLIC_AUDIO_ROOT = os.path.join(PROJECT_ROOT, "client", "public", "audio")

SR = 44100

VOICES = {
    "male_energetic": ("hi-IN-MadhurNeural", "+14%", "+6Hz"),
    "male_deep": ("en-IN-PrabhatNeural", "+8%", "-8Hz"),
    "female_sharp": ("hi-IN-SwaraNeural", "+16%", "+8Hz"),
    "female_warm": ("en-IN-NeerjaNeural", "+10%", "+2Hz"),
}

VOICE_CLIPS = [
    ("parcel_pickup_1", "parcel_pickup", "male_energetic", "Parcel mil gaya! Bhaag bhai bhaag!"),
    ("parcel_pickup_2", "parcel_pickup", "female_sharp", "Yeh dabba ab mera hai!"),
    ("parcel_steal_1", "parcel_steal", "male_energetic", "Oye! Mera parcel chhod!"),
    ("parcel_steal_2", "parcel_steal", "female_sharp", "Parcel chori? Pakad usko!"),
    ("parcel_steal_3", "parcel_steal", "male_deep", "Arey dadaji ka tiffin le gaya!"),
    ("got_punched_1", "got_punched", "male_energetic", "Arey bhai! Dekh ke maaro na!"),
    ("got_punched_2", "got_punched", "female_warm", "Kya kar raha hai yaar!"),
    ("punch_hit_1", "punch_hit", "male_deep", "Le bhai! Side hat!"),
    ("punch_hit_2", "punch_hit", "female_sharp", "Dhishoom! Chai pee ke aao!"),
    ("throw_chappal_1", "throw_chappal", "female_sharp", "Hawai chappal aa rahi hai!"),
    ("throw_chappal_2", "throw_chappal", "male_energetic", "Target locked! Chappal Express!"),
    ("launch_rocket_1", "launch_rocket", "male_energetic", "Diwali rocket seedha launch!"),
    ("launch_rocket_2", "launch_rocket", "male_deep", "Udd ja bhai! Tata bye bye!"),
    ("explosion_1", "explosion", "male_deep", "Bap re! Full pataka ho gaya!"),
    ("explosion_2", "explosion", "female_warm", "Yeh kya ho gaya bhai!"),
    ("scooter_crash_1", "scooter_crash", "male_energetic", "Arey! Indicator kahan tha?"),
    ("scooter_crash_2", "scooter_crash", "female_sharp", "Scooter gaya, izzat gayi!"),
    ("fall_off_1", "fall_off", "male_energetic", "Main toh gir gaya re baba!"),
    ("fall_off_2", "fall_off", "female_warm", "Uth ja uth ja, log dekh rahe hain!"),
    ("respawn_1", "respawn", "male_deep", "Picture abhi baaki hai mere dost!"),
    ("respawn_2", "respawn", "female_sharp", "Wapas aa gaye full swag se!"),
    ("speed_boost_1", "speed_boost", "male_energetic", "Bhag bhai bhag! Full speed!"),
    ("speed_boost_2", "speed_boost", "female_warm", "Cutting chai power activated!"),
    ("overtaken_1", "overtaken", "male_energetic", "Abe ruk! Aage kaise nikal gaya?"),
    ("overtaken_2", "overtaken", "female_sharp", "Abhi dikhati hoon speed kya hai!"),
    ("near_miss_1", "near_miss", "male_deep", "Baal baal bache bhai!"),
    ("near_miss_2", "near_miss", "female_warm", "Oho! Mirror bacha liya!"),
    ("delivery_success_1", "delivery_success", "male_energetic", "Delivery done! Five star rating do!"),
    ("delivery_success_2", "delivery_success", "female_sharp", "Time pe pahuncha, tips kahan hai?"),
    ("match_win_1", "match_win", "male_deep", "Gully ka asli champion jeet gaya!"),
    ("match_win_2", "match_win", "female_warm", "Party toh banti hai boss!"),
    ("match_lose_1", "match_lose", "male_energetic", "Agle match mein sabka hisaab hoga!"),
    ("match_lose_2", "match_lose", "female_sharp", "Traffic ki galti thi, meri nahi!"),
    ("deathmatch_streak_1", "deathmatch_streak", "male_deep", "Lagatar jhatka! Koi rok nahi sakta!"),
    ("deathmatch_streak_2", "deathmatch_streak", "female_sharp", "Bazaar ka boss aa gaya!"),
    ("unexpected_collision_1", "unexpected_collision", "male_energetic", "Auto wala kahan se aa gaya?"),
    ("unexpected_collision_2", "unexpected_collision", "female_warm", "Break maar bhai! Break!"),
    ("close_call_1", "close_call", "male_energetic", "Dil garden garden ho gaya, bach gaye!"),
    ("close_call_2", "close_call", "female_sharp", "Ekdum last second escape!"),
    ("horn_taunt_1", "horn_taunt", "male_energetic", "Arey bhai! Side de na!"),
    ("horn_taunt_2", "horn_taunt", "male_deep", "Pee peep! Raasta khali karo!"),
]


def save_mp3_and_mirror(wav_or_mp3_path, rel_path, bitrate="96k", extra_af=None):
    dst_audio = os.path.join(AUDIO_ROOT, rel_path)
    dst_public = os.path.join(PUBLIC_AUDIO_ROOT, rel_path)
    os.makedirs(os.path.dirname(dst_audio), exist_ok=True)
    os.makedirs(os.path.dirname(dst_public), exist_ok=True)
    cmd = ["ffmpeg", "-y", "-i", wav_or_mp3_path]
    if extra_af:
        cmd += ["-af", extra_af]
    cmd += ["-ac", "1", "-ar", "44100", "-b:a", bitrate, dst_audio]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    shutil.copy2(dst_audio, dst_public)


def write_synth(rel_path, samples, bitrate="96k", stereo=False):
    samples = np.asarray(samples, dtype=np.float32)
    peak = np.max(np.abs(samples))
    if peak > 0.0001:
        samples = samples * (0.88 / peak)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp_path = tmp.name
    try:
        sf.write(tmp_path, samples, SR)
        dst_audio = os.path.join(AUDIO_ROOT, rel_path)
        dst_public = os.path.join(PUBLIC_AUDIO_ROOT, rel_path)
        os.makedirs(os.path.dirname(dst_audio), exist_ok=True)
        os.makedirs(os.path.dirname(dst_public), exist_ok=True)
        channels = "2" if stereo else "1"
        subprocess.run(
            ["ffmpeg", "-y", "-i", tmp_path, "-ac", channels, "-ar", "44100", "-b:a", bitrate, dst_audio],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
        )
        shutil.copy2(dst_audio, dst_public)
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)


def env_ad(n, a=0.005, d=0.15):
    t = np.arange(n) / SR
    att = np.clip(t / max(a, 1e-4), 0, 1)
    dec = np.exp(-t / max(d, 1e-4))
    return att * dec


def generate_sfx():
    rng = np.random.default_rng(42)

    # 1. Vehicle: Scooter engine loop (1.5s warm purr)
    n = int(SR * 1.5)
    t = np.arange(n) / SR
    f0 = 56.0
    eng = (
        0.5 * np.sin(2 * np.pi * f0 * t)
        + 0.35 * np.sin(2 * np.pi * (f0 * 2) * t + 0.3)
        + 0.2 * np.sin(2 * np.pi * (f0 * 3) * t)
        + 0.08 * np.sin(2 * np.pi * (f0 * 6) * t)
        + 0.05 * rng.normal(0, 1, n)
    )
    pulse = 0.65 + 0.35 * np.sin(2 * np.pi * 18 * t)
    write_synth("vehicle/engine_loop.mp3", np.tanh(eng * pulse * 1.4), "80k")

    # 2. Vehicle: Iconic Indian double-beep horn
    n = int(SR * 0.65)
    t = np.arange(n) / SR
    gate = ((t >= 0.0) & (t < 0.16)).astype(float) + ((t >= 0.23) & (t < 0.45)).astype(float)
    horn = gate * (
        0.55 * np.sin(2 * np.pi * 415 * t)
        + 0.45 * np.sin(2 * np.pi * 522 * t)
        + 0.2 * np.sin(2 * np.pi * 830 * t)
    )
    write_synth("vehicle/horn_double.mp3", np.tanh(horn * 1.6), "80k")

    # 3. Vehicle: Drift screech loop
    n = int(SR * 1.0)
    t = np.arange(n) / SR
    noise = rng.normal(0, 1, n)
    screech = np.convolve(noise, np.ones(12) / 12, mode="same")
    screech = screech * 0.5 + 0.25 * np.sin(2 * np.pi * (1450 + 60 * np.sin(2 * np.pi * 9 * t)) * t)
    write_synth("vehicle/drift_screech.mp3", screech, "64k")

    # 4. Vehicle: Boost whoosh
    n = int(SR * 0.85)
    t = np.arange(n) / SR
    sweep = np.sin(2 * np.pi * np.cumsum(240 + 900 * (t / 0.85)) / SR)
    noise = rng.normal(0, 1, n) * env_ad(n, 0.03, 0.32)
    boost = (0.35 * sweep + 0.65 * noise) * env_ad(n, 0.02, 0.42)
    write_synth("vehicle/boost_whoosh.mp3", boost, "80k")

    # 5. Vehicle: Crash impact
    n = int(SR * 0.55)
    t = np.arange(n) / SR
    thud = np.sin(2 * np.pi * np.cumsum(140 * np.exp(-t * 9) + 38) / SR) * env_ad(n, 0.002, 0.14)
    crunch = rng.normal(0, 1, n) * env_ad(n, 0.003, 0.10)
    clang = np.sin(2 * np.pi * 620 * t) * np.exp(-t * 14) * 0.25
    write_synth("vehicle/crash_impact.mp3", np.tanh((thud + 0.7 * crunch + clang) * 1.4), "80k")

    # 6. Combat: Bollywood punch hit ("dhishoom")
    n = int(SR * 0.32)
    t = np.arange(n) / SR
    punch = np.sin(2 * np.pi * np.cumsum(240 * np.exp(-t * 18) + 55) / SR) * env_ad(n, 0.002, 0.08)
    slap = rng.normal(0, 1, n) * env_ad(n, 0.001, 0.045)
    write_synth("combat/punch_hit.mp3", np.tanh((punch * 1.1 + slap * 0.9) * 1.6), "80k")

    # 7. Combat: Chappal throw
    n = int(SR * 0.35)
    t = np.arange(n) / SR
    whoosh = np.sin(2 * np.pi * (420 + 260 * np.sin(2 * np.pi * 16 * t)) * t) * env_ad(n, 0.02, 0.14)
    flick = rng.normal(0, 1, n) * env_ad(n, 0.008, 0.06)
    write_synth("combat/chappal_throw.mp3", whoosh * 0.5 + flick * 0.6, "80k")

    # 8. Combat: Rocket launch whistle
    n = int(SR * 0.85)
    t = np.arange(n) / SR
    fizz = rng.normal(0, 1, n) * env_ad(n, 0.02, 0.5)
    whistle = np.sin(2 * np.pi * np.cumsum(650 + 2100 * (t / 0.85)) / SR) * env_ad(n, 0.04, 0.45)
    write_synth("combat/rocket_launch.mp3", fizz * 0.55 + whistle * 0.55, "80k")

    # 9. Combat: Explosion
    n = int(SR * 1.1)
    t = np.arange(n) / SR
    boom = np.sin(2 * np.pi * np.cumsum(110 * np.exp(-t * 5) + 28) / SR) * env_ad(n, 0.004, 0.36)
    blast = rng.normal(0, 1, n) * env_ad(n, 0.005, 0.34)
    crackle = (rng.random(n) > 0.992).astype(float) * np.exp(-t * 2.5) * 0.8
    write_synth("combat/explosion.mp3", np.tanh((boom * 1.2 + blast * 0.85 + crackle) * 1.5), "80k")

    # 10. Combat: Shield on (brass kavach ring)
    n = int(SR * 0.65)
    t = np.arange(n) / SR
    bell = (np.sin(2 * np.pi * 523 * t) + 0.6 * np.sin(2 * np.pi * 784 * t) + 0.35 * np.sin(2 * np.pi * 1046 * t)) * env_ad(n, 0.01, 0.28)
    write_synth("combat/shield_on.mp3", bell, "80k")

    # 11. Combat: Oil spill / Smoke / Trap
    n = int(SR * 0.45)
    t = np.arange(n) / SR
    glug = np.sin(2 * np.pi * (190 + 130 * np.sin(2 * np.pi * 14 * t)) * t) * env_ad(n, 0.01, 0.16)
    write_synth("combat/oil_spill.mp3", glug, "64k")
    smoke = rng.normal(0, 1, int(SR * 0.65)) * env_ad(int(SR * 0.65), 0.02, 0.26)
    write_synth("combat/smoke_bomb.mp3", np.convolve(smoke, np.ones(6) / 6, mode="same"), "64k")
    n = int(SR * 0.28)
    t = np.arange(n) / SR
    trap = np.sign(np.sin(2 * np.pi * (660 + 500 * np.sin(2 * np.pi * 24 * t)) * t)) * env_ad(n, 0.004, 0.09)
    write_synth("combat/trap_arm.mp3", trap * 0.5, "64k")

    # 12. UI cues
    for name, freqs, dur in [
        ("ui/click.mp3", [780], 0.07),
        ("ui/countdown_tick.mp3", [520], 0.14),
        ("ui/countdown_go.mp3", [784, 1046], 0.36),
        ("ui/parcel_pickup.mp3", [523, 659, 784], 0.34),
        ("ui/delivery_fanfare.mp3", [523, 659, 784, 1046], 0.58),
        ("ui/win_fanfare.mp3", [523, 659, 784, 1046, 1318], 1.1),
    ]:
        n = int(SR * dur)
        sig = np.zeros(n, dtype=np.float32)
        seg = max(1, n // len(freqs))
        for i, fq in enumerate(freqs):
            s = i * seg
            e = n if i == len(freqs) - 1 else min(n, s + seg)
            lt = np.arange(e - s) / SR
            sig[s:e] += (np.sin(2 * np.pi * fq * lt) + 0.35 * np.sin(2 * np.pi * fq * 2 * lt)) * np.exp(-lt * 6.5)
        write_synth(name, sig, "80k")

    # 13. Ambience: warm Indian city bazaar loop (8s)
    n = int(SR * 8.0)
    t = np.arange(n) / SR
    hum = np.convolve(rng.normal(0, 1, n), np.ones(180) / 180, mode="same") * 0.5
    rumble = 0.25 * np.sin(2 * np.pi * 62 * t) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.25 * t))
    bell_sig = np.zeros(n, dtype=np.float32)
    for bt in [1.4, 5.2]:
        idx = int(bt * SR)
        ln = min(int(0.8 * SR), n - idx)
        lt = np.arange(ln) / SR
        bell_sig[idx:idx + ln] += 0.14 * np.sin(2 * np.pi * 1120 * lt) * np.exp(-lt * 4.0)
    write_synth("ambience/city_bazaar.mp3", hum + rumble + bell_sig, "64k")

    # 14. Music: original upbeat 128 BPM Indian street-funk dhol groove (16 beats = 7.5s seamless loop!)
    bpm = 128
    beat_sec = 60.0 / bpm
    total_beats = 16
    n = int(SR * beat_sec * total_beats)
    music = np.zeros(n, dtype=np.float32)

    def add_hit(beat_pos, wave):
        idx = int(beat_pos * beat_sec * SR)
        ln = min(len(wave), n - idx)
        if ln > 0 and idx >= 0:
            music[idx:idx + ln] += wave[:ln]

    # Dhol bass kick ("dha")
    kn = int(SR * 0.26)
    kt = np.arange(kn) / SR
    dhol_low = np.sin(2 * np.pi * np.cumsum(135 * np.exp(-kt * 16) + 52) / SR) * np.exp(-kt * 11)
    # Dhol rim slap ("ge/na")
    sn = int(SR * 0.13)
    st = np.arange(sn) / SR
    dhol_high = (np.sin(2 * np.pi * 340 * st) * 0.6 + rng.normal(0, 0.35, sn)) * np.exp(-st * 24)
    # Shaker
    shn = int(SR * 0.05)
    shaker = rng.normal(0, 0.14, shn) * np.exp(-np.arange(shn) / (SR * 0.015))

    for b in range(total_beats):
        # Classic energetic bhangra-funk swung pattern
        add_hit(b, dhol_low * 0.85)
        add_hit(b + 0.5, dhol_high * 0.65)
        add_hit(b + 0.75, dhol_low * 0.45)
        add_hit(b + 0.25, shaker)
        add_hit(b + 0.75, shaker * 1.1)

    # Punchy bassline (D minor / Bhairav cheeky street scale: D, F, G, A, Bb)
    bass_notes = [146.83, 146.83, 174.61, 164.81, 146.83, 196.0, 220.0, 174.61] * 2
    for i, fq in enumerate(bass_notes):
        ln = int(SR * beat_sec * 0.8)
        lt = np.arange(ln) / SR
        bw = (np.sin(2 * np.pi * fq * lt) + 0.3 * np.sin(2 * np.pi * fq * 2 * lt)) * np.exp(-lt * 5.0)
        add_hit(i, bw * 0.36)

    # Cheeky brassy synth hook (tumbi-style pluck)
    hook = [
        (0.0, 587.33), (0.5, 698.46), (1.0, 659.25), (1.5, 587.33),
        (2.0, 523.25), (2.5, 587.33), (3.0, 698.46), (4.0, 783.99),
        (4.5, 698.46), (5.0, 659.25), (6.0, 587.33), (7.0, 440.0),
    ]
    for offset in [0.0, 8.0]:
        for bp, fq in hook:
            ln = int(SR * 0.22)
            lt = np.arange(ln) / SR
            pluck = (
                0.6 * np.sin(2 * np.pi * fq * lt)
                + 0.3 * np.sin(2 * np.pi * fq * 2 * lt)
                + 0.15 * np.sign(np.sin(2 * np.pi * fq * lt))
            ) * np.exp(-lt * 10.5)
            add_hit(offset + bp, pluck * 0.22)

    # Soft crossfade ends for seamless loop
    xf = int(SR * 0.03)
    music[:xf] *= np.linspace(0, 1, xf)
    music[-xf:] *= np.linspace(1, 0, xf)
    write_synth("music/masala_groove.mp3", np.tanh(music * 1.15), "96k")
    print("[SFX + MUSIC + AMBIENCE] Generated cleanly.")


async def generate_one_voice(sem, clip_id, event_id, voice_key, text):
    voice_name, rate, pitch = VOICES[voice_key]
    async with sem:
        with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tmp:
            tmp_path = tmp.name
        try:
            comm = edge_tts.Communicate(text, voice=voice_name, rate=rate, pitch=pitch)
            await comm.save(tmp_path)
            rel = f"meme-voices/{clip_id}.mp3"
            af = "silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=1:stop_threshold=-40dB,loudnorm=I=-16:TP=-1.5:LRA=11"
            save_mp3_and_mirror(tmp_path, rel, bitrate="64k", extra_af=af)
            return True
        except Exception as exc:
            print(f"[WARN] TTS failed for {clip_id}: {exc}")
            return False
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)


async def generate_voices():
    sem = asyncio.Semaphore(5)
    tasks = [generate_one_voice(sem, *item) for item in VOICE_CLIPS]
    results = await asyncio.gather(*tasks)
    ok = sum(1 for r in results if r)
    print(f"[VOICES] Generated {ok}/{len(VOICE_CLIPS)} original Hindi/Hinglish meme clips.")


def write_manifest():
    manifest = {
        "version": "1.0.0",
        "license": "Original GULLY RUSH audio assets",
        "voicesCount": len(VOICE_CLIPS),
        "events": sorted(list({c[1] for c in VOICE_CLIPS})),
    }
    for root in (AUDIO_ROOT, PUBLIC_AUDIO_ROOT):
        with open(os.path.join(root, "manifest.json"), "w", encoding="utf-8") as f:
            json.dump(manifest, f, indent=2)


async def main():
    os.makedirs(AUDIO_ROOT, exist_ok=True)
    os.makedirs(PUBLIC_AUDIO_ROOT, exist_ok=True)
    generate_sfx()
    await generate_voices()
    write_manifest()


if __name__ == "__main__":
    asyncio.run(main())
