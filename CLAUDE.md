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
- Answers are typed on the in-app German keyboard (no system keyboard) in quizzes; account forms use the normal keyboard.
- Word quiz: 10 words, first 5 German->English then 5 English->German. Correct = green/known, wrong = gray. Right answers make a word appear less often.
- No AI features (decided: too costly).

## Local testing
`cd worker && npx wrangler dev --local --port 8787` + `python3 -m http.server 8000` in the repo root. The app uses http://localhost:8787 as API when served from localhost.
