# Mittenz

A Duolingo-style language-learning web app (PWA). German first.

Live: https://jareddarkus.github.io/Mittenz/

- **App:** plain HTML/CSS/JS (`index.html`, `styles.css`, `app.js`, `data.js`), served by GitHub Pages from `main`. No build step.
- **Content:** `data.js` (vocabulary topics + grammar topics with exercises). Add words/topics there.
- **Mascot:** `assets/mascot/*.svg`.
- **Backend:** `worker/` is a Cloudflare Worker + D1 (accounts, sessions, progress, live sync). API: https://mittenz-api.pokequest-realtime.workers.dev
