#!/usr/bin/env python3
"""Pre-generate the German audio (MP3) for every word and sentence in data.js.

Default engine "edge": Microsoft's neural German voices through the free `edge-tts` package (natural, cheerful female
voice, no account / key). Engine "piper": the offline Piper voices (lower quality, kept as a fallback).

    python3 tools/make_audio.py            # generate only what is missing, delete clips nobody uses any more
    python3 tools/make_audio.py --check    # no generating: exit 1 if some text has no clip (use before pushing)
    python3 tools/make_audio.py --voice de-DE-AmalaNeural --force   # switch voice: regenerate everything
    python3 tools/make_audio.py --rate +10% --pitch +6Hz --force    # happier / faster (edge engine)
    python3 tools/make_audio.py --say "Der Pfirsich"                # try the voice: writes say.mp3

Output: assets/audio/<hash>.mp3 + assets/audio/manifest.json (text -> file). The app plays these first and only
falls back to the phone's built-in voice for a text that has no clip.
One-time setup: pip install edge-tts   (and ffmpeg + node on the PATH). Piper engine: pip install piper-tts lameenc numpy
In the Claude cloud environment also: export SSL_CERT_FILE=/root/.ccr/ca-bundle.crt (edge-tts uses the proxy from HTTPS_PROXY).
"""
import argparse, asyncio, hashlib, json, os, subprocess, sys, tempfile, unicodedata, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "audio"
DEFAULT_VOICE = "de-DE-KatjaNeural"  # female; the owner wants a woman's voice that sounds clear and happy
DEFAULT_RATE, DEFAULT_PITCH = "+6%", "+4Hz"  # a little quicker and brighter = cheerful
# Clean-up applied to every clip: cut silence at both ends, even loudness, a little silence in front (phones clip the
# first milliseconds of audio) and behind.
TRIM = "silenceremove=start_periods=1:start_threshold=-50dB"  # only the silence at the very start (we also trim the end, reversed)
POLISH = f"{TRIM},areverse,{TRIM},areverse,loudnorm=I=-17:TP=-2:LRA=7,adelay=80|80,apad=pad_dur=0.12,aresample=async=1:first_pts=0"
# Piper engine (offline, lower quality)
PIPER_DIR = Path(os.environ.get("MITTENZ_VOICES", Path.home() / ".cache" / "mittenz-piper"))
HF = "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0"
LENGTH_SCALE = 1.1

def texts():
    return json.loads(subprocess.check_output(["node", str(ROOT / "tools" / "export_texts.js")], text=True))

def clip_name(key, text):
    return hashlib.sha1(f"{key}|{text}".encode("utf-8")).hexdigest()[:12] + ".mp3"

def polish_to_mp3(src, dest, extra_in=()):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *extra_in, "-i", str(src), "-af", POLISH, "-ac", "1",
                    "-codec:a", "libmp3lame", "-b:a", "56k", str(dest)], check=True)

# ---------- engine: edge (Microsoft neural voices) ----------
async def edge_make(items, voice, rate, pitch, workers=6):
    import edge_tts
    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    sem = asyncio.Semaphore(workers)  # several clips at a time: a few seconds each, so this is much faster
    done = 0
    async def one(text, dest, tmp):
        nonlocal done
        raw = Path(tmp) / (dest.stem + ".raw.mp3")
        async with sem:
            for attempt in range(5):
                try:
                    await edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, proxy=proxy).save(str(raw)); break
                except Exception:
                    if attempt == 4: raise
                    await asyncio.sleep(1.5 * (attempt + 1))
        await asyncio.get_running_loop().run_in_executor(None, polish_to_mp3, raw, dest)
        done += 1
        print(f"[{done}/{len(items)}] {text}", flush=True)
    with tempfile.TemporaryDirectory() as tmp:
        await asyncio.gather(*(one(t, d, tmp) for t, d in items))

# ---------- engine: piper (offline) ----------
def fetch_piper_voice(voice):
    lang, name, quality = voice.split("-")  # de_DE-ramona-low
    PIPER_DIR.mkdir(parents=True, exist_ok=True)
    for ext in ("onnx", "onnx.json"):
        dest = PIPER_DIR / f"{voice}.{ext}"
        if not dest.exists():
            url = f"{HF}/{lang.split('_')[0]}/{lang}/{name}/{quality}/{voice}.{ext}"
            print("downloading", url)
            urllib.request.urlretrieve(url, dest)
    return PIPER_DIR / f"{voice}.onnx"

def piper_synthesize(voice, cfg, text):
    import numpy as np
    parts = []
    for sent in voice.phonemize(text):
        # Piper hands back decomposed characters (c + combining cedilla); the voice knows the composed 'ç'.
        ph = list(unicodedata.normalize("NFC", "".join(sent)))
        parts.append(voice.phoneme_ids_to_audio(voice.phonemes_to_ids(ph), cfg))
    audio = np.concatenate(parts).astype(np.float32)
    return audio / max(1e-6, float(np.abs(audio).max())) * 0.89

def piper_make(items, voice_name):
    import numpy as np
    from piper import PiperVoice, SynthesisConfig
    voice = PiperVoice.load(str(fetch_piper_voice(voice_name)))
    cfg = SynthesisConfig(length_scale=LENGTH_SCALE)
    sr = voice.config.sample_rate
    for i, (text, dest) in enumerate(items, 1):
        pcm = (np.clip(piper_synthesize(voice, cfg, text), -1, 1) * 32767).astype("<i2").tobytes()
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(sr), "-ac", "1", "-i", "-", "-af", POLISH,
                        "-codec:a", "libmp3lame", "-b:a", "56k", str(dest)], input=pcm, check=True)
        print(f"[{i}/{len(items)}] {text}")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--engine", choices=["edge", "piper"], default="edge")
    ap.add_argument("--voice", default=None, help=f"edge: e.g. {DEFAULT_VOICE}; piper: e.g. de_DE-ramona-low")
    ap.add_argument("--rate", default=DEFAULT_RATE, help="edge only, e.g. +6%% (faster) or -5%%")
    ap.add_argument("--pitch", default=DEFAULT_PITCH, help="edge only, e.g. +4Hz (brighter)")
    ap.add_argument("--force", action="store_true", help="regenerate every clip")
    ap.add_argument("--check", action="store_true", help="only verify that every text has a clip")
    ap.add_argument("--say", metavar="TEXT", help="just speak TEXT into say.mp3 (to try the voice); touches nothing else")
    a = ap.parse_args()
    voice = a.voice or (DEFAULT_VOICE if a.engine == "edge" else "de_DE-ramona-low")
    key = f"{a.engine}|{voice}|{a.rate}|{a.pitch}" if a.engine == "edge" else f"piper|{voice}"

    if a.say:
        dest = Path("say.mp3")
        if a.engine == "edge": asyncio.run(edge_make([(a.say, dest)], voice, a.rate, a.pitch))
        else: piper_make([(a.say, dest)], voice)
        print("wrote say.mp3"); return

    want = texts()
    old = {}
    if (OUT / "manifest.json").exists():
        old = json.loads((OUT / "manifest.json").read_text()).get("clips", {})
    clips = {t: clip_name(key, t) for t in want}

    if a.check:
        bad = [t for t in want if not (OUT / clips[t]).exists() or old.get(t) != clips[t]]
        if bad:
            print(f"{len(bad)} text(s) have no audio yet; run: python3 tools/make_audio.py"); [print("  -", t) for t in bad[:20]]
            sys.exit(1)
        print(f"ok: all {len(want)} texts have audio"); return

    OUT.mkdir(parents=True, exist_ok=True)
    missing = [t for t in want if a.force or not (OUT / clips[t]).exists()]
    items = [(t, OUT / clips[t]) for t in missing]
    if items:
        if a.engine == "edge": asyncio.run(edge_make(items, voice, a.rate, a.pitch))
        else: piper_make(items, voice)
    # drop clips no text uses any more (old voice, edited or removed words)
    keep = set(clips.values()) | {"manifest.json"}
    for f in OUT.iterdir():
        if f.name not in keep:
            f.unlink(); print("removed", f.name)
    (OUT / "manifest.json").write_text(json.dumps({"voice": voice, "engine": a.engine, "clips": clips}, ensure_ascii=False, indent=0) + "\n")
    print(f"done: {len(want)} texts, {len(missing)} generated, {a.engine} voice {voice}")

if __name__ == "__main__":
    main()
