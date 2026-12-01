// Prints every German text the app can read aloud, as a JSON array (used by make_audio.py).
// Keep this in sync with app.js: words are spoken as `de`; grammar exercises as the full correct sentence.
const fs = require("fs"), path = require("path");
const win = {};
new Function("window", fs.readFileSync(path.join(__dirname, "..", "data.js"), "utf8"))(win);
const D = win.MITTENZ_DATA;
const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const out = new Set();
D.vocab.forEach((t) => t.words.forEach((w) => { out.add(w.de); if (w.show) out.add(w.show); })); // `show` = how an exam displays the correct answer
D.grammar.forEach((t) => t.exercises.forEach((e) => {
  const text = e.text.replace(/___(\s+___)+/g, "___"); // same normalisation as startQuiz in app.js
  const start = /^\s*___/.test(text); // a blank at the start means the answer is capitalized in the app
  out.add(text.replace("___", start ? capFirst(e.answers[0]) : e.answers[0]).replace(/\s*\([^)]*\)\s*$/, "")); // the "(infinitive)" hint is not read aloud
}));
// Verbs: the infinitive and every "pronoun + form" sentence the verb exam or the review table can read aloud.
// (spoken pronouns: ich du er sie(she) es wir ihr sie(they); the formal Sie is read as "sie")
const SAY = [["ich", 0], ["du", 1], ["er", 2], ["sie", 2], ["es", 2], ["wir", 3], ["ihr", 4], ["sie", 5]];
(D.verbs || []).forEach((t) => t.verbs.forEach((v) => {
  out.add(v.inf);
  SAY.forEach(([p, i]) => out.add(p + " " + v.forms[i]));
}));
out.add("Hallo! Willkommen bei Mittenz."); // Profile > Voice test button
out.add("Hallo!");
process.stdout.write(JSON.stringify([...out], null, 1));
