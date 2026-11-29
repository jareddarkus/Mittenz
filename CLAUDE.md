# Mittenz

Duolingo-style language-learning app, served via GitHub Pages from `main`.

## Workflow
- Commit and push directly to `main` so the live app always has the latest updates (owner's standing instruction). No PRs unless asked.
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
- Corrections (capitals/umlauts) are shown with an underline in the same color as the text (not a highlight). The panel stays minimal: just the exact spelling (+ the noun rule when it applies), no praise word, no "Watch the capital letters" line.
- The mascot "talks" in exams: frames 2 and 3 of the current emotion (Normal for questions, Excited when right, Decisive when wrong) alternate for ~0.5s, then it rests on frame 1 (`talk()` in `app.js`; off under reduced motion).
- Navigation: bottom tabs are Words, Grammar, Profile. Words and Grammar each have two buttons, Learn and Exams, under a page title; sub-pages show a small tab label above the title. Routes: `#/words`, `#/words/learn[/topic]`, `#/words/exams[/play/<topic|all>]`, same for `#/grammar`.
- Grading is lenient about capitals and umlaut spelling (ae/oe/ue/ss), but the feedback panel always shows the exact spelling with the differing letters highlighted (`spellingNotice` in `app.js`).
- Motion: soft ease-out animations (see the Motion section at the end of `styles.css`). Use opacity/transform, fill-mode `backwards` (so :active press states still work), and keep everything off under `prefers-reduced-motion`.
- Appearance (Profile): System / Light / Dark, saved on the device.
- Word exam: 10 words, first 5 German->English then 5 English->German. Correct = green/known, wrong = gray. Right answers make a word appear less often.
- No AI features (decided: too costly).

## Local testing
`cd worker && npx wrangler dev --local --port 8787` + `python3 -m http.server 8000` in the repo root. The app uses http://localhost:8787 as API when served from localhost.
