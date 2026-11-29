# Mittenz

Duolingo-style language-learning app, served via GitHub Pages from `main`.

## Workflow
- Commit and push directly to `main` so the live app always has the latest updates (owner's standing instruction). No PRs unless asked.
- VERSIONING (owner's rule): the app shows its version (small gray text after the logo in the sidebar, under the logo on the welcome screen, and at the bottom of Profile). On EVERY user-visible update bump it: `sed -i 's/OLD/NEW/g' index.html` (it appears once as `window.MITTENZ_VERSION` and in the `?v=` cache-busting query strings of styles.css/data.js/app.js). Patch for fixes, minor for features. At the end of every message that ships an update, tell the owner the new version so they can confirm they are looking at the latest build (browsers cache).
- Test before pushing: the live site is what the owner opens on their phone.

## Layout
- `index.html`, `styles.css`, `app.js`, `data.js`: the app (vanilla JS, hash routes, no build).
- `data.js`: all learning content. Never change an existing word's German text or an exercise's position: saved progress is keyed by them.
- `assets/mascot/`: mascot expressions (Normal/Decisive/Excited x 1-3).
- `worker/`: Cloudflare Worker (`mittenz-api`) + D1 `mittenz-db`. Deploy: `cd worker && npx wrangler deploy`. Schema: `worker/schema.sql`.
- The Cloudflare account is shared with another project (`pokequest-realtime`): never touch that Worker or the account's workers.dev subdomain.

## Product rules (from the owner)
- Look: minimalist, white, vibrant accents, playful (Duolingo-like). Nothing selectable; behaves like an app.
- Answers are typed on the in-app keyboards (no system keyboard) in exams: QWERTZ with ä ö ü ß for German, QWERTY for English, both with a shift key; account forms use the normal keyboard.
- Responsive: phones use a bottom tab bar and a 520px column. From 880px wide the same nav becomes a left sidebar (logo + labels) with a 720px content column, a wide bottom bar in exams (Check/Continue on the right) and a centered quit dialog. Mouse + keyboard devices (`(hover:hover) and (pointer:fine)`) hide the on-screen keyboard: they type on the real keyboard (Enter checks/continues) and get a small ⇧ ä ö ü ß bar for German questions. Touch devices (including wide iPads) keep the on-screen keyboard.
- Corrections are shown with an underline in the same color as the text (not a highlight), and ONLY for real slips: a noun written without its capital (Tag, Vater) or a spelled-out umlaut/ß (gruen). Never for "Danke"/"Hallo", sentence starts or lowercase words typed with a capital. The panel stays minimal: just the exact spelling (+ the noun rule when it applies), no praise word, no "Watch the capital letters" line.
- The mascot "talks" in exams: frames 2 and 3 of the current emotion (Normal for questions, Excited when right, Decisive when wrong) alternate for ~0.5s, then it rests on frame 1 (`talk()` in `app.js`; off under reduced motion).
- Voice: German is read aloud with the device's built-in voice (Web Speech API, free, no setup): the German prompt of a "write in English" question is auto-played, the correct German is auto-played after checking, speaker buttons are in the prompt bubble, the feedback panel and the review tables. Profile > Voice turns auto-play off (buttons keep working). Planned upgrade (not built yet): pre-generate MP3s for all words/sentences with a neural voice (e.g. Piper, voice "thorsten", CC0) and play those first, falling back to the browser voice.
- The answer field is a REAL <input> (id `answer`, `inputmode="none"` so the phone keyboard stays hidden while caret, selection handles, copy/paste and all shortcuts stay native). The on-screen keys insert at the caret / replace the selection. Dead keys and IME (US-International, Mac Option+U, AltGr) are native. On a plain US keyboard \" shows a selected ¨ in the field and then a/o/u -> ä/ö/ü, s -> ß (see `onAnswerKey` in `app.js`).
- Navigation: bottom tabs are Words, Grammar, Profile. Words and Grammar open straight to their topics: at the top an overall progress bar with one button ("Exam: all topics"), then tall collapsed topic cards, each with the count inside a progress bar; tapping a card reveals its two buttons (only one card open at a time; tapping elsewhere or Esc closes it), Review (`#/<tab>/learn/<topic|all>`) and Exam (`#/<tab>/exams/play/<topic|all>`). Sub-pages show a small tab label above the title. Old routes (`#/words/learn`, `#/words/exams`) redirect to the tab's topics.
- Grading is lenient about capitals and umlaut spelling (ae/oe/ue/ss), but the feedback panel always shows the exact spelling with the differing letters highlighted (`spellingNotice` in `app.js`).
- After a lesson that wasn't perfect the results screen offers Retake (same exam, fresh draw) next to Continue.
- Motion: soft ease-out animations (see the Motion section at the end of `styles.css`). Use opacity/transform, fill-mode `backwards` (so :active press states still work), and keep everything off under `prefers-reduced-motion`.
- Appearance (Profile): System / Light / Dark, saved on the device.
- Learning status per word/sentence: gray = not learned, orange ~ = in progress, green = known. Translating a German word to English correctly = in progress; WRITING it in German correctly = known. A brand-new word is only ever shown in German first. Sentences (always written): 1st right = in progress, 2nd right = known. A miss on a GREEN item sends it back to orange; orange/gray stay. The topic bars show green (known) + orange (in progress) with the known count inside. Old saves (`last === true`, no `st`) count as in progress.
- Exam size/selection: an exam has 10 questions MAX, drawn at random from the topic's pool (topics will grow beyond 10 words) with strict priority gray (not learned) > orange (in progress) > green (known) (`prioritySample` in `app.js`; right answers make an item less likely within its tier). Same for grammar. Green words are asked randomly in either direction.
- Exam title: the word "German" is blue (`.lang-de`), "English" stays the normal text color.
- Progress bars (`.pbar`) never animate by themselves; they arrive with their parent card's fade-up.
- Sound effects: Web Audio engine in `app.js` (`SFX`, `play`, `fanfare`, global pointerdown mapping), 13 CC0 MP3s from Kenney "Interface Sounds" in `assets/sfx/` (license in `assets/sfx/License.txt`). Profile > Sound effects On/Off (`mittenz_sfx`). The German voice starts 450 ms after the right/wrong chime.
- Word exam: 10 words; the FIRST 5 you WRITE in German (English prompt, German keyboard), the NEXT 5 you write in English (German prompt). Correct = green/known, wrong = gray. Right answers make a word appear less often.
- No AI features (decided: too costly).

## Local testing
`cd worker && npx wrangler dev --local --port 8787` + `python3 -m http.server 8000` in the repo root. The app uses http://localhost:8787 as API when served from localhost.
