#!/usr/bin/env python3
"""Pre-generate the German audio (MP3) for every word and sentence in data.js with Piper (free, offline neural TTS).

    python3 tools/make_audio.py            # generate only what is missing, delete clips nobody uses any more
    python3 tools/make_audio.py --check    # no generating: exit 1 if some text has no clip (use before pushing)
    python3 tools/make_audio.py --voice de_DE-kerstin-low --force   # switch voice: regenerate everything

Output: assets/audio/<hash>.mp3 + assets/audio/manifest.json (text -> file). The app plays these first and only
falls back to the phone's built-in voice for a text that has no clip.
One-time setup: pip install piper-tts lameenc numpy   (and ffmpeg on the PATH)
"""
import argparse, hashlib, json, os, subprocess, sys, unicodedata, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "audio"
VOICE_DIR = Path(os.environ.get("MITTENZ_VOICES", Path.home() / ".cache" / "mittenz-piper"))
DEFAULT_VOICE = "de_DE-ramona-low"  # female, clear and higher pitched (the owner prefers a woman's voice)
HF = "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0"
LENGTH_SCALE = 1.1  # a little slower than normal speech: easier for a learner

def texts():
    return json.loads(subprocess.check_output(["node", str(ROOT / "tools" / "export_texts.js")], text=True))

def clip_name(voice, text):
    return hashlib.sha1(f"{voice}|{text}".encode("utf-8")).hexdigest()[:12] + ".mp3"

def fetch_voice(voice):
    lang, name, quality = voice.split("-")  # de_DE-ramona-low
    VOICE_DIR.mkdir(parents=True, exist_ok=True)
    for ext in ("onnx", "onnx.json"):
        dest = VOICE_DIR / f"{voice}.{ext}"
        if not dest.exists():
            url = f"{HF}/{lang.split('_')[0]}/{lang}/{name}/{quality}/{voice}.{ext}"
            print("downloading", url)
            urllib.request.urlretrieve(url, dest)
    return VOICE_DIR / f"{voice}.onnx"

def synthesize(voice, cfg, text):
    """text -> float32 audio (numpy), with the 'ch' fix, normalized and padded with a little silence."""
    import numpy as np
    sr = voice.config.sample_rate
    parts = []
    for sent in voice.phonemize(text):
        # Piper hands back decomposed characters (c + combining cedilla); the voice knows the composed 'ç'.
        # Without this fix the "ch" in Pfirsich / ich / Milch is dropped and the word sounds wrong.
        ph = list(unicodedata.normalize("NFC", "".join(sent)))
        parts.append(voice.phoneme_ids_to_audio(voice.phonemes_to_ids(ph), cfg))
    audio = np.concatenate(parts).astype(np.float32)
    audio = audio / max(1e-6, float(np.abs(audio).max())) * 0.89  # about -1 dBFS
    pad = lambda sec: np.zeros(int(sr * sec), dtype=np.float32)
    return np.concatenate([pad(0.08), audio, pad(0.12)])

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voice", default=DEFAULT_VOICE)
    ap.add_argument("--force", action="store_true", help="regenerate every clip")
    ap.add_argument("--check", action="store_true", help="only verify that every text has a clip")
    ap.add_argument("--say", metavar="TEXT", help="just speak TEXT into say.wav (to try the voice); touches nothing else")
    a = ap.parse_args()

    if a.say:
        import wave, numpy as np
        from piper import PiperVoice, SynthesisConfig
        voice = PiperVoice.load(str(fetch_voice(a.voice)))
        audio = synthesize(voice, SynthesisConfig(length_scale=LENGTH_SCALE), a.say)
        with wave.open("say.wav", "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(voice.config.sample_rate)
            w.writeframes((np.clip(audio, -1, 1) * 32767).astype("<i2").tobytes())
        print("wrote say.wav"); return

    want = texts()
    old = {}
    if (OUT / "manifest.json").exists():
        old = json.loads((OUT / "manifest.json").read_text()).get("clips", {})
    clips = {t: clip_name(a.voice, t) for t in want}
    missing = [t for t in want if a.force or not (OUT / clips[t]).exists()]

    if a.check:
        bad = [t for t in want if not (OUT / clips[t]).exists() or old.get(t) != clips[t]]
        if bad:
            print(f"{len(bad)} text(s) have no audio yet; run: python3 tools/make_audio.py"); [print("  -", t) for t in bad[:20]]
            sys.exit(1)
        print(f"ok: all {len(want)} texts have audio"); return

    OUT.mkdir(parents=True, exist_ok=True)
    if missing:
        import numpy as np
        from piper import PiperVoice, SynthesisConfig
        voice = PiperVoice.load(str(fetch_voice(a.voice)))
        cfg = SynthesisConfig(length_scale=LENGTH_SCALE)
        sr = voice.config.sample_rate
        for i, t in enumerate(missing, 1):
            audio = synthesize(voice, cfg, t)
            pcm = (np.clip(audio, -1, 1) * 32767).astype("<i2").tobytes()
            dest = OUT / clips[t]
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(sr), "-ac", "1", "-i", "-",
                            "-codec:a", "libmp3lame", "-b:a", "56k", str(dest)], input=pcm, check=True)
            print(f"[{i}/{len(missing)}] {t}")
    # drop clips no text uses any more (old voice, edited or removed words)
    keep = set(clips.values()) | {"manifest.json"}
    for f in OUT.iterdir():
        if f.name not in keep:
            f.unlink(); print("removed", f.name)
    (OUT / "manifest.json").write_text(json.dumps({"voice": a.voice, "clips": clips}, ensure_ascii=False, indent=0) + "\n")
    print(f"done: {len(want)} texts, {len(missing)} generated, voice {a.voice}")

if __name__ == "__main__":
    main()
