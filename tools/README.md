# Piper: how Mittenz gets its German voice

**Piper** is a free program that turns text into spoken audio, offline, on your own computer. We use it ONCE per word or
sentence to make an MP3. The MP3s live in `assets/audio/` and are served with the app, so every phone hears exactly the
same natural voice, with no server and no cost. (Only a text that has no MP3 falls back to the phone's own voice.)

Voice in use: **ramona (German, female, higher pitch)**. Piper voices list and samples:
https://huggingface.co/rhasspy/piper-voices/tree/v1.0.0/de/de_DE (open a voice folder > `samples` to listen).

## The one rule
Every time German text is added or changed in `data.js` (a word, a sentence, a grammar exercise) run:

    python3 tools/make_audio.py

It makes MP3s only for what is missing (takes seconds), deletes MP3s nobody uses any more and rewrites
`assets/audio/manifest.json`. Then commit `assets/audio/` together with `data.js`.
Before pushing: `python3 tools/make_audio.py --check` must say `ok` (it fails if some text has no MP3).
If a NEW kind of text gets a speaker button in the app, add it to `tools/export_texts.js` too (that file lists what is
spoken).

## Set it up on a new computer (once)
1. Install Python 3, Node.js and ffmpeg.
2. `pip install piper-tts lameenc numpy`
3. Nothing else: the first run downloads the voice (about 60 MB) from Hugging Face into `~/.cache/mittenz-piper`.

## Try it yourself
- Hear any text: `python3 tools/make_audio.py --say "Der Pfirsich ist süß"` then open `say.wav`.
- Another voice: `python3 tools/make_audio.py --voice de_DE-kerstin-low --force` (regenerates everything; voices:
  `de_DE-thorsten-high` is male, `de_DE-ramona-low` / `de_DE-kerstin-low` are female).
  To keep a new voice permanently, change `DEFAULT_VOICE` in `tools/make_audio.py`.
- Speak slower or faster: change `LENGTH_SCALE` in `tools/make_audio.py` (1.1 = a bit slower, 1.0 = normal) and run with `--force`.

## Why not plain `piper` on the command line?
Piper's German voices drop the "ch" sound (Pfirsich, ich, Milch) because of a character-encoding detail. `make_audio.py`
fixes it (look for "NFC" in the file). Always make audio with `make_audio.py`, not with the bare `piper` command.
