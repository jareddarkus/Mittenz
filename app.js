(() => {
  "use strict";

  const D = window.MITTENZ_DATA;
  const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
  const API = LOCAL ? "http://localhost:8787" : "https://mittenz-api.pokequest-realtime.workers.dev";
  const app = document.getElementById("app");

  /* ---------- helpers ---------- */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const shuffle = (a) => {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
    del: (k) => { try { localStorage.removeItem(k); } catch {} },
  };

  const I = {
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    chev: '<svg class="chev" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    words: '<svg viewBox="0 0 24 24"><path d="M12 7.2C10.6 6 8.5 5.5 4.5 5.5v12c4 0 6.1.5 7.5 1.7 1.4-1.2 3.5-1.7 7.5-1.7v-12c-4 0-6.1.5-7.5 1.7z"/><path d="M12 7.2v12"/></svg>',
    pencil: '<svg viewBox="0 0 24 24"><path d="M4.5 19.5l1.3-4.6 9.9-9.9a2.1 2.1 0 0 1 3 3l-9.9 9.9z"/><path d="M13.8 7l3.2 3.2"/></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>',
    backspace: '<svg viewBox="0 0 24 24"><path class="shape" d="M8.2 5.5h12.3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H8.2L3 12z"/><path class="cross" d="M10.5 9.5l5 5M15.5 9.5l-5 5"/></svg>',
    shift: '<svg viewBox="0 0 24 24"><path d="M12 4.5l7.5 8.5h-4.5v6h-6v-6H4.5z"/></svg>',
  };
  const mascot = (name, size = "md", extra = "", id = "") =>
    `<img ${id ? `id="${id}"` : ""} class="mascot ${size} ${extra}" src="assets/mascot/${name}.svg" alt="" draggable="false">`;

  /* ---------- theme: system / light / dark (saved on this device) ---------- */
  const THEME_KEY = "mittenz_theme";
  const themeMode = () => { const m = store.get(THEME_KEY); return m === "light" || m === "dark" ? m : "system"; };
  const systemDark = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  let themeTimer = null;
  function applyTheme(animate) {
    if (animate === true) { // user changed it: fade the colors instead of snapping
      document.documentElement.classList.add("theme-anim");
      clearTimeout(themeTimer);
      themeTimer = setTimeout(() => document.documentElement.classList.remove("theme-anim"), 400);
    }
    const m = themeMode();
    const dark = m === "dark" || (m === "system" && !!systemDark && systemDark.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    const meta = document.querySelector("meta[name=theme-color]");
    if (meta) meta.content = dark ? "#131f24" : "#ffffff";
  }
  if (systemDark) { if (systemDark.addEventListener) systemDark.addEventListener("change", applyTheme); else systemDark.addListener(applyTheme); }
  applyTheme();

  /* ---------- state + API ---------- */
  const blank = () => ({ xp: 0, streak: 0, data: { language: null, words: {}, grammar: {} } });
  const state = { token: store.get("mittenz_token"), user: null, progress: blank(), netError: false, lesson: null };

  async function api(path, opts = {}) {
    const headers = { "Content-Type": "application/json" };
    if (state.token) headers.Authorization = "Bearer " + state.token;
    let res;
    try {
      res = await fetch(API + path, { method: opts.method || "GET", headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
    } catch {
      const e = new Error("Can't reach the server. Check your connection and try again.");
      e.network = true;
      throw e;
    }
    let json = {};
    try { json = await res.json(); } catch {}
    if (!res.ok) {
      const e = new Error(json.error || "Something went wrong. Please try again.");
      e.status = res.status;
      throw e;
    }
    return json;
  }

  function normProgress(p) {
    const d = (p && p.data) || {};
    return { xp: (p && p.xp) || 0, streak: (p && p.streak) || 0, data: { ...d, language: d.language || null, words: d.words || {}, grammar: d.grammar || {} } };
  }

  let saveTimer = null;
  let saveChain = Promise.resolve();
  function saveProgress() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushProgress, 300);
  }
  function flushProgress() {
    clearTimeout(saveTimer);
    saveChain = saveChain
      .then(() => {
        const p = state.progress;
        return api("/progress", { method: "PUT", body: { xp: p.xp, streak: p.streak, data: p.data } });
      })
      .catch((e) => console.warn("Could not save progress:", e.message));
    return saveChain;
  }

  async function loadSession() {
    if (!state.token) return;
    try {
      state.user = (await api("/me")).user;
      state.progress = normProgress((await api("/progress")).progress);
    } catch (e) {
      if (e.status === 401) { store.del("mittenz_token"); state.token = null; state.user = null; }
      else state.netError = true;
    }
  }

  /* ---------- content helpers ---------- */
  const allWords = () => D.vocab.flatMap((t) => t.words.map((w) => ({ ...w, topic: t.id })));
  const allExercises = () => D.grammar.flatMap((t) => t.exercises.map((e) => ({ ...e, topic: t.id })));
  const isKnown = (id) => (state.progress.data.words[id] || {}).last === true;
  const counts = (t) => ({ known: t.words.filter((w) => isKnown(w.id)).length, total: t.words.length });
  const bar = (n, total) => `<div class="bar"><div class="fill" style="width:${total ? Math.round((n / total) * 100) : 0}%"></div></div>`;

  // Less likely to appear the more often you got it right; words you got wrong (gray) and unseen words come first.
  const weightOf = (s) => (!s ? 1.5 : (s.last === true ? 0.35 : 1) / (1 + s.r * 0.5));
  function weightedSample(items, wf, n) {
    const pool = items.map((it) => ({ it, w: wf(it) }));
    const out = [];
    while (out.length < n && pool.length) {
      let r = Math.random() * pool.reduce((s, p) => s + p.w, 0);
      let idx = 0;
      for (; idx < pool.length; idx++) { r -= pool[idx].w; if (r <= 0) break; }
      out.push(pool.splice(Math.min(idx, pool.length - 1), 1)[0].it);
    }
    return out;
  }

  /* ---------- answer checking ---------- */
  const norm = (s) =>
    s.normalize("NFC").toLowerCase().trim()
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .replace(/[.,!?¿¡;:"'’‘“”]/g, "").replace(/\s+/g, " ");
  const stripEn = (s) => norm(s).replace(/^(the|a|an) /, "");
  const isCorrect = (q, typed) => {
    const f = q.kind === "word" && q.dir === "de-en" ? stripEn : norm;
    const t = f(typed);
    return !!t && q.answers.some((a) => f(a) === t);
  };

  /* ---------- router ---------- */
  function go(path, replace) {
    const h = "#/" + path;
    if (replace) { history.replaceState(null, "", h); route(); }
    else if (location.hash === h) route();
    else location.hash = h;
  }

  function route() {
    cleanupLesson();
    window.scrollTo(0, 0);
    const [a, b, c, d] = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
    if (state.netError) return netErrorScreen();
    if (!state.user) {
      if (a === "signup" || a === "login") return authScreen(a);
      return welcomeScreen();
    }
    if (!state.progress.data.language) return a === "language" ? languageScreen() : go("language", true);
    switch (a) {
      case "words":
      case "grammar":
        if (!b) return hub(a);
        if (b === "learn") return c ? (a === "words" ? wordsTopic(c) : grammarTopic(c)) : (a === "words" ? wordsLearn() : grammarLearn());
        if (b === "exams") {
          if (!c) return examsPick(a);
          if (c === "play" && d) return startQuiz(a, d);
        }
        break;
      case "profile": return profileScreen();
      case "language": return languageScreen();
    }
    go("words", true);
  }

  const render = (html) => { app.classList.remove("with-side"); app.innerHTML = html; };
  // One nav element: a bottom bar on phones, a left sidebar (with logo + labels) on wide screens.
  const tabbar = (active) =>
    `<nav class="tabbar"><a class="side-logo" href="#/words" aria-label="Mittenz">mittenz</a>${[["words", "Words", I.words], ["grammar", "Grammar", I.pencil], ["profile", "Profile", I.user]]
      .map(([k, label, icon]) => `<a class="tab ${active === k ? "active" : ""}" data-tab="${k}" href="#/${k}" aria-label="${label}">${icon}<span class="tab-label">${label}</span></a>`).join("")}</nav>`;
  const head = (title, back, eyebrow) => `<div class="page-head">${back ? `<a class="back" href="${back}" aria-label="Back">${I.back}</a>` : ""}<div class="page-titles">${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ""}<h1>${esc(title)}</h1></div></div>`;
  // The tab bar element is kept between tab screens so the highlight can glide instead of flashing.
  function tabScreen(active, inner) {
    const nav = $(".tabbar");
    app.innerHTML = `<div class="screen tabs">${inner}</div>`;
    app.classList.add("with-side");
    if (nav) {
      app.appendChild(nav);
      $$(".tab", nav).forEach((t) => {
        const on = t.dataset.tab === active, was = t.classList.contains("active");
        t.classList.toggle("active", on);
        if (on && !was) { t.classList.remove("pop"); void t.offsetWidth; t.classList.add("pop"); }
      });
    } else {
      app.insertAdjacentHTML("beforeend", tabbar(active));
      $(".tabbar").classList.add("enter");
    }
  }

  /* ---------- auth screens ---------- */
  function welcomeScreen() {
    render(`<div class="screen center">
      ${mascot("Normal2", "lg", "bob")}
      <h1 class="wordmark">mittenz</h1>
      <p class="tagline">Learn German the playful way.</p>
      <div class="stack">
        <a class="btn btn-green" href="#/signup">Get started</a>
        <a class="btn btn-white" href="#/login">I already have an account</a>
      </div></div>`);
  }

  function authScreen(mode) {
    const signup = mode === "signup";
    render(`<div class="screen">
      <a class="back" href="#/welcome" aria-label="Back">${I.back}</a>
      <div class="auth-head">${mascot("Normal1", "sm")}<h2>${signup ? "Create your profile" : "Welcome back"}</h2></div>
      <form id="authForm" novalidate>
        <label class="field"><input id="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Email" aria-label="Email"></label>
        <label class="field"><input id="password" type="password" autocomplete="${signup ? "new-password" : "current-password"}" placeholder="${signup ? "Password (at least 8 characters)" : "Password"}" aria-label="Password"></label>
        <p class="error" id="err" role="alert"></p>
        <button class="btn btn-green" id="submit" type="submit" disabled>${signup ? "Create account" : "Log in"}</button>
      </form>
      <p class="switch">${signup ? 'Already have an account? <a href="#/login">Log in</a>' : 'New here? <a href="#/signup">Create an account</a>'}</p></div>`);
    const email = $("#email"), pass = $("#password"), btn = $("#submit"), err = $("#err");
    const valid = () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim()) && pass.value.length >= (signup ? 8 : 1);
    const refresh = () => { btn.disabled = !valid(); err.textContent = ""; };
    email.addEventListener("input", refresh);
    pass.addEventListener("input", refresh);
    $("#authForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!valid() || btn.disabled) return;
      btn.disabled = true; btn.textContent = "One moment...";
      try {
        const res = await api(signup ? "/auth/signup" : "/auth/login", { method: "POST", body: { email: email.value.trim(), password: pass.value } });
        state.token = res.token; store.set("mittenz_token", res.token);
        state.user = res.user;
        state.progress = normProgress((await api("/progress")).progress);
        go(state.progress.data.language ? "words" : "language", true);
      } catch (ex) {
        err.textContent = ex.message;
        btn.textContent = signup ? "Create account" : "Log in";
        btn.disabled = !valid();
        btn.classList.remove("shake"); void btn.offsetWidth; btn.classList.add("shake");
      }
    });
  }

  function netErrorScreen() {
    render(`<div class="screen center">${mascot("Decisive1", "lg")}<h2 style="color:var(--strong)">Can't reach Mittenz</h2><p class="muted">Check your connection and try again.</p>
      <div class="stack"><button class="btn btn-green" id="retry">Try again</button></div></div>`);
    $("#retry").onclick = async () => { state.netError = false; render('<div class="loading"><div class="spinner"></div></div>'); await loadSession(); route(); };
  }

  function languageScreen() {
    render(`<div class="screen">
      <div class="speech-row" style="margin-top:12px">${mascot("Excited2", "md")}<div class="bubble">What do you want to learn?</div></div>
      <div class="lang-list">${D.languages.map((l) => `<button class="lang-card" data-code="${l.code}" type="button"><span class="flag">${l.flag}</span><span>${esc(l.name)}</span></button>`).join("")}</div>
      <p class="muted center-text">More languages are coming soon!</p>
      <div class="bottom-bar"><button class="btn btn-green" id="continue" type="button" disabled>Continue</button></div></div>`);
    let chosen = null;
    $$(".lang-card").forEach((c) => (c.onclick = () => {
      chosen = c.dataset.code;
      $$(".lang-card").forEach((x) => x.classList.toggle("selected", x === c));
      $("#continue").disabled = false;
    }));
    $("#continue").onclick = async () => {
      if (!chosen) return;
      $("#continue").disabled = true;
      state.progress.data.language = chosen;
      await flushProgress();
      go("words", true);
    };
  }

  /* ---------- tabs: Words and Grammar, each with Learn + Exams ---------- */
  const SECTIONS = {
    words: {
      title: "Words",
      learnMascot: "Excited2", examsMascot: "Excited1",
      learnSub: () => { const all = allWords(); return `${all.filter((w) => isKnown(w.id)).length} of ${all.length} words known`; },
      examsSub: () => "10 words: German to English, then English to German",
    },
    grammar: {
      title: "Grammar",
      learnMascot: "Decisive2", examsMascot: "Decisive3",
      learnSub: () => `${D.grammar.length} topics, with notes from Mittenz`,
      examsSub: () => "Fill in the blank",
    },
  };

  function hub(kind) {
    const S = SECTIONS[kind];
    tabScreen(kind, `${head(S.title)}
      <a class="card big" href="#/${kind}/learn">${mascot(S.learnMascot, "xs")}<div class="card-t"><h3>Learn</h3><p>${esc(S.learnSub())}</p></div>${I.chev}</a>
      <a class="card big" href="#/${kind}/exams">${mascot(S.examsMascot, "xs")}<div class="card-t"><h3>Exams</h3><p>${esc(S.examsSub())}</p></div>${I.chev}</a>`);
  }

  function wordsLearn() {
    const all = allWords(), known = all.filter((w) => isKnown(w.id)).length;
    tabScreen("words", `${head("Learn", "#/words", "Words")}
      <div class="summary"><p>${known} of ${all.length} words known</p>${bar(known, all.length)}</div>
      ${D.vocab.map((t) => { const c = counts(t); return `<a class="card" href="#/words/learn/${t.id}"><div class="ico ${c.known === c.total ? "green" : ""}">${t.icon}</div>
        <div class="card-t"><h3>${esc(t.name)}</h3><p>${esc(t.de)}</p>${bar(c.known, c.total)}</div><span class="count">${c.known}/${c.total}</span></a>`; }).join("")}`);
  }

  function wordsTopic(id) {
    const t = D.vocab.find((x) => x.id === id);
    if (!t) return go("words/learn", true);
    const c = counts(t);
    tabScreen("words", `${head(t.name, "#/words/learn", "Words · Learn")}
      <div class="summary"><p>${c.known} of ${c.total} words known</p>${bar(c.known, c.total)}</div>
      <table class="word-table"><thead><tr><th>German</th><th>English</th><th>Known</th></tr></thead><tbody>
      ${t.words.map((w) => `<tr class="${isKnown(w.id) ? "known" : ""}"><td class="de">${esc(w.de)}</td><td>${esc(w.en[0])}</td><td><span class="dot">${I.check}</span></td></tr>`).join("")}
      </tbody></table>
      <div class="legend"><span class="known"><span class="dot"></span>known</span><span><span class="dot"></span>not learned yet</span></div>
      <a class="btn btn-green practice" href="#/words/exams/play/${t.id}">Practice these words</a>`);
  }

  function grammarLearn() {
    tabScreen("grammar", `${head("Learn", "#/grammar", "Grammar")}${D.grammar.map((t) => `<a class="card" href="#/grammar/learn/${t.id}"><div class="ico">${t.icon}</div>
      <div class="card-t"><h3>${esc(t.name)}</h3><p>${esc(t.de)}</p></div>${I.chev}</a>`).join("")}`);
  }

  function grammarTopic(id) {
    const t = D.grammar.find((x) => x.id === id);
    if (!t) return go("grammar/learn", true);
    const sec = t.sections.map((s) => {
      if (s.t === "p") return `<p class="g-p">${s.html}</p>`;
      if (s.t === "table") return `<table class="g-table"><thead><tr>${s.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${s.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
      if (s.t === "mittenz") return `<div class="mittenz-note">${mascot(s.mood, "sm")}<div class="bubble">${s.html}</div></div>`;
      return "";
    }).join("");
    tabScreen("grammar", `${head(t.name, "#/grammar/learn", "Grammar · Learn")}${sec}<a class="btn btn-green practice" href="#/grammar/exams/play/${t.id}">Practice this topic</a>`);
  }

  function examsPick(kind) {
    const topics = kind === "words" ? D.vocab : D.grammar;
    tabScreen(kind, `${head("Exams", "#/" + kind, SECTIONS[kind].title)}
      <p class="section-label">Choose</p>
      <a class="card" href="#/${kind}/exams/play/all"><div class="ico green">⭐</div><div class="card-t"><h3>All topics</h3><p>A mix of everything</p></div>${I.chev}</a>
      ${topics.map((t) => `<a class="card" href="#/${kind}/exams/play/${t.id}"><div class="ico">${t.icon}</div><div class="card-t"><h3>${esc(t.name)}</h3><p>${esc(t.de)}</p></div>${I.chev}</a>`).join("")}`);
  }

  /* ---------- quiz engine ---------- */
  function startQuiz(kind, topicId) {
    let qs = [];
    if (kind === "words") {
      const pool = topicId === "all" ? allWords() : (D.vocab.find((t) => t.id === topicId) || { words: [] }).words;
      const picked = shuffle(weightedSample(pool, (w) => weightOf(state.progress.data.words[w.id]), Math.min(10, pool.length)));
      const half = Math.ceil(picked.length / 2); // first half: German -> English, second half: English -> German
      const everyWord = allWords();
      // English -> German: besides the word itself, accept any other German word that also means the shown English
      // (e.g. "bye" is both "Tschüss" and "Auf Wiedersehen").
      const germanFor = (w) => {
        const key = stripEn(w.en[0]);
        const same = everyWord.filter((o) => o.id !== w.id && o.en.some((e) => stripEn(e) === key));
        return [w.de, ...w.alt, ...same.flatMap((o) => [o.de, ...o.alt])];
      };
      qs = picked.map((w, i) => i < half
        ? { kind: "word", id: w.id, dir: "de-en", prompt: w.de, answers: w.en, display: w.en[0], noun: w.noun }
        : { kind: "word", id: w.id, dir: "en-de", prompt: w.en[0], answers: germanFor(w), display: w.de, noun: w.noun });
    } else {
      const pool = topicId === "all" ? allExercises() : ((D.grammar.find((t) => t.id === topicId) || { exercises: [] }).exercises);
      qs = shuffle(weightedSample(pool, (e) => weightOf(state.progress.data.grammar[e.id]), Math.min(10, pool.length)))
        .map((e) => {
          const start = /^\s*___/.test(e.text); // blank opens the sentence, so the answer starts with a capital
          return { kind: "gram", id: e.id, text: e.text, hint: e.hint, answers: e.answers, sentenceStart: start, display: start ? capFirst(e.answers[0]) : e.answers[0] };
        });
    }
    if (!qs.length) return go(kind + "/exams", true);
    state.lesson = { qs, i: 0, typed: "", phase: "answer", correct: 0, results: [], modal: false, back: "#/" + kind + "/exams" };
    window.addEventListener("keydown", onKey);
    renderQuestion();
  }

  function cleanupLesson() {
    window.removeEventListener("keydown", onKey);
    clearTimeout(repeatTimer);
    clearTimeout(talkTimer);
    state.lesson = null;
  }

  // The mascot "talks" like in anime: its mouth flaps between frame 2 and 3 of the current emotion for
  // about half a second, then rests on frame 1 (mouth closed). Emotions: Normal / Excited (right) / Decisive (wrong).
  let talkTimer = null;
  const TALK_FRAMES = [2, 3, 2, 3], TALK_FRAME_MS = 125; // 4 frames x 125ms = 0.5s
  const prefersReducedMotion = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const frameSrc = (emotion, n) => `assets/mascot/${emotion}${n}.svg`;
  function talk(emotion, delay = 0) {
    clearTimeout(talkTimer);
    const set = (n) => { const el = $("#mascot"); if (el) el.src = frameSrc(emotion, n); };
    if (prefersReducedMotion()) { set(1); return; }
    let i = 0;
    const step = () => {
      if (i < TALK_FRAMES.length) { set(TALK_FRAMES[i++]); talkTimer = setTimeout(step, TALK_FRAME_MS); }
      else set(1);
    };
    talkTimer = setTimeout(step, delay);
  }
  function preloadMascots() { // so frame swaps never flicker
    ["Normal", "Decisive", "Excited"].forEach((e) => [1, 2, 3].forEach((n) => { new Image().src = frameSrc(e, n); }));
  }

  // Two keyboards: QWERTZ with ä ö ü ß when typing German, QWERTY when typing English. ⇧ = shift (one capital letter).
  const KEYBOARDS = {
    de: { n: 11, rows: ["qwertzuiopü".split(""), "asdfghjklöä".split(""), ["⇧", ..."yxcvbnmß".split(""), "⌫"], [" "]] },
    en: { n: 10, rows: ["qwertyuiop".split(""), "asdfghjkl".split(""), ["⇧", ..."zxcvbnm".split(""), "⌫"], ["'", " "]] },
  };
  const keyHTML = (k) => {
    if (k === "⇧") return `<button class="key key-wide key-shift" type="button" tabindex="-1" data-k="⇧" aria-label="Shift">${I.shift}</button>`;
    if (k === "⌫") return `<button class="key key-wide" type="button" tabindex="-1" data-k="⌫" aria-label="Delete">${I.backspace}</button>`;
    if (k === " ") return `<button class="key key-space" type="button" tabindex="-1" data-k=" ">space</button>`;
    return `<button class="key" type="button" tabindex="-1" data-k="${k}">${k}</button>`;
  };
  const keyboardHTML = (lang) => `<div class="kb" id="kb" style="--n:${KEYBOARDS[lang].n}">${KEYBOARDS[lang].rows.map((r) => `<div class="kb-row">${r.map(keyHTML).join("")}</div>`).join("")}</div>`;
  // On computers (mouse + real keyboard) the big on-screen keyboard is hidden; these extras take its place:
  // a small bar for ⇧ ä ö ü ß (German questions only) and a reminder that Enter checks the answer.
  const finePointer = () => !!(window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches);
  const lessonExtras = (q) => !finePointer() ? "" :
    (q.kind === "word" && q.dir === "de-en" ? "" : `<div class="chars">${["⇧", "ä", "ö", "ü", "ß"].map(keyHTML).join("")}</div>`) +
    '<p class="enter-hint">Press Enter to check</p>';
  const hasCase = (c) => c.length === 1 && c !== "ß" && c.toLowerCase() !== c.toUpperCase();
  function refreshKeys() {
    const L = state.lesson;
    if (!L) return;
    $$(".key").forEach((k) => {
      const c = k.dataset.k;
      if (c === "⇧") k.classList.toggle("on", L.shift);
      else if (hasCase(c)) k.textContent = L.shift ? c.toUpperCase() : c;
    });
  }

  function renderQuestion() {
    const L = state.lesson, q = L.qs[L.i];
    const pct = Math.round((L.i / L.qs.length) * 100);
    const prevPct = L.prevPct == null ? pct : L.prevPct; // the bar starts where it was, then glides to the new value
    L.prevPct = pct;
    let title, body;
    if (q.kind === "gram") {
      const [pre, post] = q.text.split("___");
      title = "Fill in the blank";
      body = `<div class="speech-row">${mascot("Normal1", "md", "", "mascot")}<div class="bubble big sentence">${esc(pre)}<span class="blank" id="blank"><span id="typed"></span><i class="caret"></i></span>${esc(post)}</div></div>
        <p class="hint">${esc(q.hint)}</p>${lessonExtras(q)}`;
    } else {
      title = q.dir === "de-en" ? "Write this in English" : "Write this in German";
      body = `<div class="speech-row">${mascot("Normal1", "md", "", "mascot")}<div class="bubble big">${esc(q.prompt)}</div></div>
        ${q.noun && q.dir === "en-de" ? '<p class="hint">Include the article: der, die or das</p>' : ""}
        <div class="answer-box" id="box"><span id="typed"></span><i class="caret"></i></div>${lessonExtras(q)}`;
    }
    render(`<div class="lesson${L.i === 0 ? " enter" : ""}">
      <header class="lesson-top"><button class="x" id="quit" type="button" aria-label="Quit">${I.close}</button><div class="progress"><div class="fill" style="width:${prevPct}%"></div></div></header>
      <main class="lesson-body"><h2 class="lesson-title">${title}</h2>${body}</main>
      <footer class="lesson-bottom" id="bottom"><button class="btn btn-green" id="check" type="button" disabled>Check</button>${keyboardHTML(q.kind === "word" && q.dir === "de-en" ? "en" : "de")}</footer></div>`);
    L.shift = false;
    talk("Normal", 150); // the cat "says" the question
    if (prevPct !== pct) requestAnimationFrame(() => requestAnimationFrame(() => { const f = $(".progress .fill"); if (f) f.style.width = pct + "%"; }));
    $("#quit").onclick = confirmQuit;
    $("#check").onclick = check;
    bindKeyboard();
  }

  let repeatTimer = null;
  function bindKeyboard() {
    const kb = $(".lesson"); // covers the on-screen keyboard and the ä ö ü ß bar
    const stop = () => { clearTimeout(repeatTimer); $$(".key.down").forEach((k) => k.classList.remove("down")); };
    kb.addEventListener("pointerdown", (e) => {
      const key = e.target.closest(".key");
      if (!key) return;
      e.preventDefault(); // never focus anything: the system keyboard must not appear
      key.classList.add("down");
      press(key.dataset.k);
      if (key.dataset.k === "⌫") {
        const rep = () => { press("⌫"); repeatTimer = setTimeout(rep, 70); };
        repeatTimer = setTimeout(rep, 420);
      }
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => kb.addEventListener(ev, stop));
  }

  function press(ch) {
    const L = state.lesson;
    if (!L || L.phase !== "answer" || L.modal) return;
    if (ch === "⇧") { L.shift = !L.shift; refreshKeys(); return; }
    if (ch === "⌫") L.typed = L.typed.slice(0, -1);
    else if (L.typed.length < 40 && !(ch === " " && (!L.typed || L.typed.endsWith(" ")))) {
      L.typed += L.shift && hasCase(ch) ? ch.toUpperCase() : ch;
      if (L.shift) { L.shift = false; refreshKeys(); } // shift capitalizes one letter, then switches off
    }
    const t = $("#typed"), c = $("#check");
    if (t) t.textContent = L.typed;
    if (c) {
      const wasDisabled = c.disabled;
      c.disabled = !L.typed.trim();
      if (wasDisabled && !c.disabled) { c.classList.remove("pop"); void c.offsetWidth; c.classList.add("pop"); } // Check "wakes up"
    }
  }

  function onKey(e) { // physical keyboard (desktop): same behaviour as the on-screen one
    const L = state.lesson;
    if (!L || L.modal || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (L.phase === "answer") { if (L.typed.trim()) check(); }
      else if (L.phase === "feedback") next();
      return;
    }
    if (L.phase !== "answer") return;
    if (e.key === "Backspace") { e.preventDefault(); press("⌫"); }
    else if (e.key.length === 1 && /[a-zA-ZäöüÄÖÜß' ]/.test(e.key)) { e.preventDefault(); press(e.key); }
  }

  function record(q, ok) {
    const bucket = q.kind === "word" ? state.progress.data.words : state.progress.data.grammar;
    const s = bucket[q.id] || (bucket[q.id] = { r: 0, w: 0, last: null });
    if (ok) { s.r++; s.last = true; } else { s.w++; s.last = false; }
    saveProgress();
  }

  const PRAISE = ["Nice!", "Great job!", "Perfect!", "Awesome!", "Super!", "You got it!"];

  // An answer can be accepted yet not written exactly right: "guten tag" vs "Guten Tag", or "gruen" vs "grün".
  // Grading stays lenient, but we show the exact form with the differing letters highlighted.
  const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function spellingNotice(q, typed) {
    if (q.kind === "word" && q.dir === "de-en") return ""; // English answers: no spelling rules to teach
    const t = typed.trim().replace(/\s+/g, " ");
    const matched = q.answers.find((a) => norm(a) === norm(t));
    if (!matched) return "";
    const canon = q.sentenceStart ? capFirst(matched) : matched; // a blank at the start of a sentence is capitalized
    if (t === canon) return "";
    const cw = canon.split(" "), tw = t.split(" ");
    let caps = false, accents = false;
    const html = cw.map((c, i) => {
      const x = tw[i] || "";
      if (c === x) return esc(c);
      if (c.toLowerCase() === x.toLowerCase()) caps = true; else accents = true;
      if (c[0] !== x[0] && c[0].toLowerCase() === (x[0] || "").toLowerCase()) caps = true;
      if (c.length === x.length) return [...c].map((ch, j) => (ch === x[j] ? esc(ch) : `<span class="hl">${esc(ch)}</span>`)).join("");
      return `<span class="hl">${esc(c)}</span>`;
    }).join(" ");
    // Kept short on purpose: just the exact spelling (differences underlined) + the noun rule when it applies.
    const noun = caps && (/^(der|die|das) /.test(canon) || cw.slice(1).some((w) => /^[A-ZÄÖÜ]/.test(w)));
    return `<div class="fb-note"><b>${html}</b>${noun ? '<span class="fb-sub">In German, nouns always start with a capital letter.</span>' : ""}</div>`;
  }

  function check() {
    const L = state.lesson, q = L.qs[L.i];
    if (L.phase !== "answer" || !L.typed.trim()) return;
    const ok = isCorrect(q, L.typed);
    L.phase = "feedback";
    L.results.push({ q, ok, typed: L.typed });
    if (ok) L.correct++;
    record(q, ok);
    clearTimeout(repeatTimer);
    const shown = q.kind === "gram" ? q.text.replace("___", q.display) : q.display;
    const bottom = $("#bottom");
    bottom.className = "lesson-bottom " + (ok ? "good" : "bad");
    // Counted as correct, but if the spelling isn't exact (capital letters, umlauts) show the exact form.
    const tip = ok ? spellingNotice(q, L.typed) : "";
    // With a spelling correction the panel shows only the correction (no praise word): less to read.
    const heading = ok ? (tip ? "" : pick(PRAISE)) : "Correct answer:";
    bottom.innerHTML = `<div class="fb"><div>${heading ? `<strong>${heading}</strong>` : ""}${ok ? tip : `<div class="fb-ans">${esc(shown)}</div>`}</div>
      <button class="btn ${ok ? "btn-green" : "btn-red"}" id="next" type="button">Continue</button></div>`;
    $("#next").onclick = next;
    ["#blank", "#box"].forEach((s) => $(s) && $(s).classList.add(ok ? "ok" : "no"));
    $$(".caret").forEach((c) => c.remove());
    const mc = $("#mascot");
    talk(ok ? "Excited" : "Decisive"); // reacts out loud, then settles on the closed-mouth frame
    mc.classList.remove("jump", "shake"); void mc.offsetWidth;
    mc.classList.add(ok ? "jump" : "shake"); // hops when you're right, shakes its head when not
  }

  function next() {
    const L = state.lesson;
    if (!L || L.phase !== "feedback") return;
    L.i++;
    if (L.i >= L.qs.length) return finishLesson();
    L.typed = ""; L.phase = "answer";
    renderQuestion();
  }

  async function finishLesson() {
    const L = state.lesson;
    L.phase = "done";
    flushProgress();
    const pct = Math.round((L.correct / L.qs.length) * 100);
    const mood = pct >= 80 ? "Excited3" : pct >= 50 ? "Excited2" : "Normal3";
    const title = pct === 100 ? "Perfect!" : pct >= 80 ? "Great job!" : pct >= 50 ? "Nice work!" : "Keep practicing!";
    const missed = L.results.filter((r) => !r.ok);
    render(`<div class="screen results">
      ${mascot(mood, "lg", "bob")}<h1>${title}</h1>
      <div class="stats"><div class="stat g"><div class="k">Correct</div><div class="v">${L.correct}/${L.qs.length}</div></div><div class="stat b"><div class="k">Accuracy</div><div class="v">${pct}%</div></div></div>
      ${missed.length ? `<div class="review"><p class="section-label">To review</p><ul>${missed.map((r) => `<li>${esc(r.q.kind === "gram" ? r.q.text.replace("___", r.q.display) : (r.q.dir === "de-en" ? r.q.prompt + " = " + r.q.display : r.q.prompt + " = " + r.q.display))}<small>You wrote: ${esc(r.typed)}</small></li>`).join("")}</ul></div>` : ""}
      <div style="height:96px"></div>
      <div class="bottom-bar"><a class="btn btn-green" href="${L.back}">Continue</a></div></div>`);
  }

  function confirmQuit() {
    const L = state.lesson;
    if (!L || L.modal) return;
    L.modal = true;
    const m = document.createElement("div");
    m.className = "modal";
    m.innerHTML = `<div class="sheet">${mascot("Decisive1", "md")}<h3>Wait, don't go!</h3><p>Your answers so far are already saved.</p>
      <button class="btn btn-green" id="keep" type="button">Keep learning</button><button class="btn btn-ghost" id="end" type="button">End session</button></div>`;
    app.appendChild(m);
    $("#keep").onclick = () => { L.modal = false; m.classList.add("out"); setTimeout(() => m.remove(), 190); };
    $("#end").onclick = () => { flushProgress(); location.hash = L.back; };
  }

  /* ---------- profile ---------- */
  function profileScreen() {
    const lang = D.languages.find((l) => l.code === state.progress.data.language);
    tabScreen("profile", `${head("Profile")}
      <div style="display:flex;flex-direction:column;align-items:center;gap:6px;margin:6px 0 26px">${mascot("Normal2", "lg", "bob")}<h3 style="font-size:20px;color:var(--strong);max-width:100%;text-align:center;overflow-wrap:anywhere">${esc(state.user.email)}</h3></div>
      <div class="card" style="box-shadow:0 4px 0 var(--line)"><div class="ico">${lang ? lang.flag : "🌍"}</div><div class="card-t"><h3>Learning ${lang ? esc(lang.name) : ""}</h3><p>${lang ? esc(lang.native) : ""}</p></div></div>
      <p class="section-label">Appearance</p>
      <div class="seg" role="group" aria-label="Appearance">${[["system", "System"], ["light", "Light"], ["dark", "Dark"]]
        .map(([k, l]) => `<button type="button" data-theme="${k}" aria-pressed="${themeMode() === k}">${l}</button>`).join("")}</div>
      <p class="note">System follows your phone's setting.</p>
      <button class="btn btn-white" id="logout" type="button" style="color:var(--red)">Log out</button>`);
    $$(".seg button").forEach((b) => (b.onclick = () => {
      store.set(THEME_KEY, b.dataset.theme);
      applyTheme(true);
      $$(".seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    }));
    $("#logout").onclick = async () => {
      try { await api("/auth/logout", { method: "POST" }); } catch {}
      store.del("mittenz_token");
      state.token = null; state.user = null; state.progress = blank();
      go("welcome", true);
    };
  }

  /* ---------- app-like behaviour ---------- */
  document.addEventListener("contextmenu", (e) => { if (!e.target.closest("input")) e.preventDefault(); });
  ["gesturestart", "gesturechange"].forEach((ev) => document.addEventListener(ev, (e) => e.preventDefault()));
  document.addEventListener("dragstart", (e) => e.preventDefault());
  document.addEventListener("selectstart", (e) => { if (!e.target.closest || !e.target.closest("input")) e.preventDefault(); });

  window.addEventListener("hashchange", route);
  preloadMascots();
  (async function boot() {
    render('<div class="loading"><div class="spinner"></div></div>');
    await loadSession();
    route();
  })();
})();
