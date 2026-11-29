# Mittenz voice: how the German audio is made

Every German word and sentence in the app has a pre-generated MP3 in `assets/audio/` (listed in `manifest.json`).
The app plays these first; only a text with no MP3 falls back to the phone's own voice. No server, no cost while
learning: the MP3s are made once, here, and served with the app.

**Voice in use:** Microsoft neural German female voice `de-DE-KatjaNeural`, made with the free `edge-tts` Python package
(no account or key), slightly faster (+6%) and brighter (+4Hz) so she sounds cheerful. It needs internet only while
generating. (Unofficial route to the same voices Microsoft sells as Azure Speech; for a commercial app switch to Azure Speech
with a key.)
We first tried **Piper** (free, offline, `--engine piper`): its German female voices were flat, "sleepy" and mispronounced
words, so it is only kept as a fallback.

## The one rule
Every time German text is added or changed in `data.js` (a word, a sentence, a grammar exercise) run:

    python3 tools/make_audio.py

It makes MP3s only for what is missing (a couple of seconds per clip), deletes MP3s nobody uses any more and rewrites
`assets/audio/manifest.json`. Commit `assets/audio/` together with `data.js`.
Before pushing: `python3 tools/make_audio.py --check` must say `ok` (it fails if some text has no MP3).
If a NEW kind of text gets a speaker button in the app, add it to `tools/export_texts.js` too (that file lists what is spoken).

## Set it up on a computer (once)
1. Install Python 3, Node.js and ffmpeg.
2. `pip install edge-tts`
3. (Claude cloud environment only) `export SSL_CERT_FILE=/root/.ccr/ca-bundle.crt`

## Try it yourself
- Hear any text: `python3 tools/make_audio.py --say "Der Pfirsich ist süß"` then open `say.mp3`.
- Happier or calmer: `--rate +10% --pitch +6Hz` (livelier) or `--rate -5% --pitch +0Hz` (calmer), then add `--force`
  to regenerate everything. To keep it, change `DEFAULT_RATE` / `DEFAULT_PITCH` in `tools/make_audio.py`.
- Another voice: `--voice de-DE-ChristophNeural` (male), `de-AT-IngridNeural`, `de-CH-LeniNeural`, ... (list them with
  `python3 -c "import asyncio,edge_tts;print([v['ShortName'] for v in asyncio.run(edge_tts.list_voices()) if v['Locale'].startswith('de')])"`).
- Offline Piper voice: `--engine piper --voice de_DE-ramona-low` (`pip install piper-tts lameenc numpy`; samples:
  https://huggingface.co/rhasspy/piper-voices/tree/v1.0.0/de/de_DE).
