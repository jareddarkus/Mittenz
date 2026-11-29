(() => {
  "use strict";

  const D = window.MITTENZ_DATA;
  const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
  const VERSION = window.MITTENZ_VERSION || "dev"; // set in index.html (also used to bust the cache)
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
    tilde: '<svg viewBox="0 0 24 24"><path d="M4.5 13.5c2.2-4.5 4.4-4.5 7.5-1.5s5.3 3 7.5-1.5"/></svg>',
    speaker: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.8a7.6 7.6 0 0 1 0 10.4"/></svg>',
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
  // Learning state of a word or sentence: 0 = not learned yet (gray), 1 = in progress (orange ~), 2 = known (green check).
  //  - words: translating the German word to English correctly = in progress; WRITING it in German correctly = known
  //  - sentences (always written in German): first right = in progress, second right = known
  //  - a miss on a KNOWN (green) item sends it back to in progress (orange): it must be written in German again.
  //    Items that are orange or gray stay where they are. The more you get right, the less often it comes back.
  const stOf = (s) => (!s ? 0 : s.st != null ? s.st : s.last === true ? 1 : 0); // old saves: "right last time" = in progress
  const wordSt = (id) => stOf(state.progress.data.words[id]);
  const gramSt = (id) => stOf(state.progress.data.grammar[id]);
  const tally = (ids, stFn) => { let known = 0, prog = 0; ids.forEach((id) => { const v = stFn(id); if (v === 2) known++; else if (v === 1) prog++; }); return { known, prog, total: ids.length }; };
  const counts = (t) => tally(t.words.map((w) => w.id), wordSt);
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

  // An exam has 10 questions at most, drawn at random from the topic's pool with strict priority:
  // not-learned (gray) first, then in-progress (orange), then known (green).
  function prioritySample(items, stFn, wf, n) {
    const out = [];
    for (const tier of [0, 1, 2]) {
      if (out.length >= n) break;
      out.push(...weightedSample(items.filter((it) => stFn(it) === tier), wf, n - out.length));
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
        if (!b) return topics(a);
        if (b === "learn" && c) return a === "words" ? wordsTopic(c) : grammarTopic(c);
        if (b === "exams" && c === "play" && d) return startQuiz(a, d);
        return go(a, true); // old links (#/words/learn, #/words/exams) land on the topics
      case "profile": return profileScreen();
      case "language": return languageScreen();
    }
    go("words", true);
  }

  const render = (html) => { app.classList.remove("with-side"); app.innerHTML = html; };
  // One nav element: a bottom bar on phones, a left sidebar (with logo + labels) on wide screens.
  const tabbar = (active) =>
    `<nav class="tabbar"><div class="side-brand"><a class="side-logo" href="#/words" aria-label="Mittenz">mittenz</a><span class="side-ver">v${esc(VERSION)}</span></div>${[["words", "Words", I.words], ["grammar", "Grammar", I.pencil], ["profile", "Profile", I.user]]
      .map(([k, label, icon]) => `<a class="tab ${active === k ? "active" : ""}" data-tab="${k}" href="#/${k}" aria-label="${label}">${icon}<span class="tab-label">${label}</span></a>`).join("")}</nav>`;
  const head = (title, back, eyebrow) => `<div class="page-head">${back ? `<a class="back" href="${back}" aria-label="Back">${I.back}</a>` : ""}<div class="page-titles">${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ""}<h1>${esc(title)}</h1></div></div>`;
  // The nav (sidebar / bottom bar) is never rebuilt or moved between tab screens: only the content area is swapped,
  // so the nav doesn't flicker or replay its entrance animation, and the highlight can glide.
  function tabScreen(active, inner) {
    const nav = $(".tabbar"), old = $(".screen.tabs");
    const html = `<div class="screen tabs">${inner}</div>`;
    app.classList.add("with-side");
    if (nav && old) {
      old.outerHTML = html;
      $$(".tab", nav).forEach((t) => {
        const on = t.dataset.tab === active, was = t.classList.contains("active");
        t.classList.toggle("active", on);
        if (on && !was) { t.classList.remove("pop"); void t.offsetWidth; t.classList.add("pop"); }
      });
    } else {
      app.innerHTML = html + tabbar(active);
      const n = $(".tabbar");
      n.classList.add("enter");
      n.addEventListener("animationend", () => n.classList.remove("enter"), { once: true });
    }
  }

  /* ---------- auth screens ---------- */
  function welcomeScreen() {
    render(`<div class="screen center">
      ${mascot("Normal2", "lg", "bob")}
      <h1 class="wordmark">mittenz</h1>
      <p class="app-ver">v${esc(VERSION)}</p>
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
        play("wrong");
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

  /* ---------- tabs: Words and Grammar. Each shows its topics; every topic has Review + Exam ---------- */
  const SECTIONS = { words: { title: "Words" }, grammar: { title: "Grammar" } };

  // Grammar progress = sentences you got right the last time you saw them.
  const gramCounts = (t) => tally(t.exercises.map((e) => e.id), gramSt);
  // Progress bar: green = known, orange = in progress; the count (known/total) is inside it:
  // white on the colored part, gray on the rest (see .pbar in styles.css).
  const pbar = (c) => {
    const k = c.total ? Math.round((c.known / c.total) * 100) : 0, a = c.total ? Math.round(((c.known + c.prog) / c.total) * 100) : 0;
    return `<div class="pbar" style="--p:${a}%"><div class="fill prog" style="width:${a}%"></div><div class="fill" style="width:${k}%"></div><span class="lbl">${c.known}/${c.total}</span></div>`;
  };
  // A topic card is collapsed: tap it to reveal its Review + Exam buttons (only one card is open at a time).
  const topicCard = (kind, t, c) => {
    const id = t.id, more = `tc-${kind}-${id}`;
    return `<div class="topic-card">
      <div class="tc-toggle" role="button" tabindex="0" aria-expanded="false" aria-controls="${more}">
        <div class="tc-head"><div class="ico ${c.known === c.total ? "green" : ""}">${t.icon}</div><div class="tc-titles"><h3>${esc(t.name)}</h3><p>${esc(t.de)}</p></div><span class="tc-chev">${I.chev}</span></div>
        ${pbar(c)}
      </div>
      <div class="tc-more" id="${more}" inert><div class="tc-more-in"><div class="tc-actions"><a class="btn btn-white" href="#/${kind}/learn/${id}">Review</a><a class="btn btn-green" href="#/${kind}/exams/play/${id}">Exam</a></div></div></div></div>`;
  };

  function setTopicOpen(card, open, quiet) {
    if (!quiet && card.classList.contains("open") !== open) play(open ? "open" : "close");
    card.classList.toggle("open", open);
    const t = $(".tc-toggle", card), more = $(".tc-more", card);
    if (t) t.setAttribute("aria-expanded", String(open));
    if (more) { if (open) more.removeAttribute("inert"); else more.setAttribute("inert", ""); } // hidden buttons can't be tabbed to
    if (open) setTimeout(() => card.scrollIntoView({ block: "nearest", behavior: "smooth" }), 330); // keep the buttons in view
  }
  function toggleTopic(card) {
    $$(".topic-card.open").forEach((c) => { if (c !== card) setTopicOpen(c, false, true); }); // a different topic closes the others
    setTopicOpen(card, !card.classList.contains("open"));
  }
  // One delegated listener for all topic cards (they are re-created on every render).
  document.addEventListener("click", (e) => {
    const card = e.target.closest && e.target.closest(".topic-card");
    $$(".topic-card.open").forEach((c) => { if (c !== card) setTopicOpen(c, false, !!card); }); // clicking anywhere else closes (silently if another topic is being opened)
    if (card && e.target.closest(".tc-toggle")) toggleTopic(card);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") $$(".topic-card.open").forEach((c) => setTopicOpen(c, false));
    const t = e.target;
    if ((e.key === "Enter" || e.key === " ") && t && t.classList && t.classList.contains("tc-toggle")) { e.preventDefault(); toggleTopic(t.closest(".topic-card")); }
  });

  function topics(kind) {
    const isWords = kind === "words", list = isWords ? D.vocab : D.grammar;
    const cnt = (t) => (isWords ? counts(t) : gramCounts(t));
    tabScreen(kind, `${head(SECTIONS[kind].title)}
      <div class="all-box"><a class="btn btn-blue" href="#/${kind}/exams/play/all">Exam: all topics</a></div>
      ${list.map((t) => topicCard(kind, t, cnt(t))).join("")}`);
  }

  const ST_CLASS = ["", "prog", "known"];
  const wordTable = (t) => `<table class="word-table"><thead><tr><th>German</th><th>English</th><th>Status</th></tr></thead><tbody>
      ${t.words.map((w) => { const v = wordSt(w.id); return `<tr class="${ST_CLASS[v]}"><td class="de">${esc(w.de)}${speakBtn(w.de, "sm")}</td><td>${esc(w.en[0])}</td><td><span class="dot">${v === 1 ? I.tilde : I.check}</span></td></tr>`; }).join("")}
      </tbody></table>`;

  function wordsTopic(id) {
    const t = D.vocab.find((x) => x.id === id);
    if (!t) return go("words", true);
    const c = counts(t);
    tabScreen("words", `${head(t.name, "#/words", "Words · Review")}
      <div class="summary">${pbar(c)}</div>
      ${wordTable(t)}
      <div class="legend"><span class="known"><span class="dot"></span>known</span><span class="prog"><span class="dot"></span>in progress</span><span><span class="dot"></span>not learned yet</span></div>
      <a class="btn btn-green practice" href="#/words/exams/play/${t.id}">Take the exam</a>`);
  }

  const grammarBody = (t) => t.sections.map((s) => {
    if (s.t === "p") return `<p class="g-p">${s.html}</p>`;
    if (s.t === "table") return `<table class="g-table"><thead><tr>${s.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${s.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    if (s.t === "mittenz") return `<div class="mittenz-note">${mascot(s.mood, "sm")}<div class="bubble">${s.html}</div></div>`;
    return "";
  }).join("");

  function grammarTopic(id) {
    const t = D.grammar.find((x) => x.id === id);
    if (!t) return go("grammar", true);
    tabScreen("grammar", `${head(t.name, "#/grammar", "Grammar · Review")}
      ${grammarBody(t)}
      <a class="btn btn-green practice" href="#/grammar/exams/play/${t.id}">Take the exam</a>`);
  }

  /* ---------- quiz engine ---------- */
  function startQuiz(kind, topicId) {
    let qs = [];
    if (kind === "words") {
      const pool = topicId === "all" ? allWords() : (D.vocab.find((t) => t.id === topicId) || { words: [] }).words;
      const stats = state.progress.data.words, n = Math.min(10, pool.length);
      const st = (w) => stOf(stats[w.id]), rt = (w) => (stats[w.id] || {}).r || 0;
      // First half: words you WRITE in German. Only words you already translated once qualify (in progress first),
      // so a brand-new word is first shown in German for you to translate. Second half: you write English (new words first).
      const picked = prioritySample(pool, st, (w) => 1 / (1 + rt(w) * 0.3), n); // gray first, then orange, then green
      const germanPool = picked.filter((w) => st(w) >= 1); // gray words can only be translated to English
      const half1 = weightedSample(germanPool, (w) => (st(w) === 1 ? 3 : 1) / (1 + rt(w) * 0.3), Math.min(5, germanPool.length));
      const half2 = picked.filter((w) => !half1.includes(w));
      const everyWord = allWords();
      // English -> German: besides the word itself, accept any other German word that also means the shown English
      // (e.g. "bye" is both "Tschüss" and "Auf Wiedersehen").
      const germanFor = (w) => {
        const key = stripEn(w.en[0]);
        const same = everyWord.filter((o) => o.id !== w.id && o.en.some((e) => stripEn(e) === key));
        return [w.de, ...w.alt, ...same.flatMap((o) => [o.de, ...o.alt])];
      };
      qs = [
        ...shuffle(half1).map((w) => ({ kind: "word", id: w.id, dir: "en-de", prompt: w.en[0], answers: germanFor(w), display: w.de, noun: w.noun })),
        ...shuffle(half2).map((w) => ({ kind: "word", id: w.id, dir: "de-en", prompt: w.de, answers: w.en, display: w.en[0], noun: w.noun })),
      ];
    } else {
      const pool = topicId === "all" ? allExercises() : ((D.grammar.find((t) => t.id === topicId) || { exercises: [] }).exercises);
      qs = shuffle(prioritySample(pool, (e) => gramSt(e.id), (e) => 1 / (1 + ((state.progress.data.grammar[e.id] || {}).r || 0) * 0.3), Math.min(10, pool.length)))
        .map((e) => {
          const start = /^\s*___/.test(e.text); // blank opens the sentence, so the answer starts with a capital
          return { kind: "gram", id: e.id, text: e.text, hint: e.hint, answers: e.answers, sentenceStart: start, display: start ? capFirst(e.answers[0]) : e.answers[0] };
        });
    }
    if (!qs.length) return go(kind, true);
    state.lesson = { kind, topicId, qs, i: 0, typed: "", phase: "answer", correct: 0, results: [], modal: false, back: "#/" + kind };
    window.addEventListener("keydown", onKey);
    renderQuestion();
  }

  function cleanupLesson() {
    window.removeEventListener("keydown", onKey);
    clearTimeout(repeatTimer);
    clearTimeout(talkTimer);
    if (synth) { try { synth.cancel(); } catch {} } // stop talking when you leave the exam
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

  /* ---------- sound effects: small UI sounds (Kenney "Interface Sounds", CC0; see assets/sfx/License.txt) ---------- */
  const SFX_KEY = "mittenz_sfx";
  const sfxOn = () => store.get(SFX_KEY) !== "off";
  const SFX = { // name: [file in assets/sfx, volume]
    key: ["tick_004", 0.45], tap: ["select_002", 0.55], tab: ["pluck_001", 0.55], toggle: ["toggle_001", 0.6], select: ["select_005", 0.6],
    open: ["open_001", 0.5], close: ["close_001", 0.5], back: ["back_002", 0.6],
    right: ["confirmation_001", 0.75], wrong: ["error_008", 0.9], done: ["confirmation_004", 0.8], low: ["drop_003", 0.75], sparkle: ["select_006", 0.5],
  };
  let ac = null; const rawSfx = {}, bufSfx = {};
  function decodeSfx(k, data) {
    try { new Promise((res, rej) => ac.decodeAudioData(data.slice(0), res, rej)).then((b) => { b.name = k; bufSfx[k] = b; }).catch(() => {}); } catch {}
  }
  function ensureAudio() { // browsers only allow audio after a tap/keypress: create the audio engine on the first one
    if (ac) { if (ac.state === "suspended") ac.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ac = new AC(); } catch { ac = null; return; }
    Object.entries(rawSfx).forEach(([k, d]) => decodeSfx(k, d));
  }
  function loadSfx() { // download the (tiny) files early; they are decoded on the first tap
    Object.entries(SFX).forEach(([k, [file]]) => fetch(`assets/sfx/${file}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((d) => { if (d) { rawSfx[k] = d; if (ac) decodeSfx(k, d); } }).catch(() => {}));
  }
  function play(name, o = {}) {
    const b = bufSfx[name];
    if (!sfxOn() || !ac || !b || document.hidden) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = b; src.playbackRate.value = o.rate || 1; g.gain.value = (o.vol == null ? 1 : o.vol) * SFX[name][1];
    src.connect(g); g.connect(ac.destination); src.start(ac.currentTime + (o.delay || 0));
  }
  // "Perfect!": the ding climbs in a rising major chord (pitch-shifted copies of the same bell), ending in a sparkle
  const fanfare = () => { play("right"); play("right", { rate: 1.2599, delay: 0.11 }); play("right", { rate: 1.4983, delay: 0.22 }); play("sparkle", { delay: 0.3 }); };
  const SFX_TARGETS = [[".key", null], [".tc-toggle", null], [".speak", null], [".seg button", "toggle"], [".tab", "tab"], [".lang-card", "select"], [".back, .x", "back"], [".btn", "tap"]];
  document.addEventListener("pointerdown", (e) => {
    ensureAudio();
    const t = e.target;
    if (!t || !t.closest) return;
    for (const [sel, name] of SFX_TARGETS) { const el = t.closest(sel); if (el) { if (name && !el.disabled) play(name); return; } }
  }, true);
  document.addEventListener("keydown", ensureAudio, { once: true, capture: true });
  loadSfx();

  /* ---------- voice: reads German aloud with the device's built-in voice (free, no setup) ---------- */
  const SOUND_KEY = "mittenz_sound";
  const soundOn = () => store.get(SOUND_KEY) !== "off"; // auto-play on/off (the speaker buttons always work)
  const synth = window.speechSynthesis || null;
  let deVoice = null, voicesLoaded = false;
  function pickVoice() {
    if (!synth) return;
    const vs = synth.getVoices() || [];
    voicesLoaded = vs.length > 0;
    const score = (v) => (/google|natural|neural|premium|enhanced/i.test(v.name) ? 4 : 0) + (/^de[-_]DE/i.test(v.lang) ? 2 : 0) + (v.localService ? 1 : 0);
    deVoice = vs.filter((v) => /^de([-_]|$)/i.test(v.lang)).sort((a, b) => score(b) - score(a))[0] || null;
  }
  if (synth) { pickVoice(); if (synth.addEventListener) synth.addEventListener("voiceschanged", pickVoice); else synth.onvoiceschanged = pickVoice; }
  const voiceOk = () => !!synth && (!voicesLoaded || !!deVoice); // voices not loaded yet = assume there is one
  function speak(text) {
    if (!synth || !text) return;
    try {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "de-DE"; if (deVoice) u.voice = deVoice; u.rate = 0.92;
      synth.speak(u);
    } catch {}
  }
  const autoSpeak = (text) => { if (soundOn() && voiceOk()) speak(text); };
  const speakBtn = (text, cls = "") => voiceOk() ? `<button class="speak ${cls}" type="button" data-say="${esc(text)}" aria-label="Listen">${I.speaker}</button>` : "";
  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest(".speak"); if (b) speak(b.dataset.say); });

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
  const lessonExtras = (q) => {
    if (!finePointer()) return "";
    const german = !(q.kind === "word" && q.dir === "de-en");
    return (german ? `<div class="chars">${["⇧", "ä", "ö", "ü", "ß"].map(keyHTML).join("")}</div>` : "") +
      `<p class="enter-hint">Press Enter to check.${german ? ' For umlauts press <kbd>"</kbd> then <b>a</b>, <b>o</b> or <b>u</b> (and <b>s</b> for ß).' : ""}</p>`;
  };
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
      body = `<div class="speech-row">${mascot("Normal1", "md", "", "mascot")}<div class="bubble big sentence">${esc(pre)}<span class="blank" id="blank"><input id="answer" class="answer-input blank-input" type="text" inputmode="none" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" maxlength="60" aria-label="Your answer"></span>${esc(post)}</div></div>
        <p class="hint">${esc(q.hint)}</p>${lessonExtras(q)}`;
    } else {
      title = q.dir === "de-en" ? "Write this in English" : 'Write this in <span class="lang-de">German</span>';
      body = `<div class="speech-row">${mascot("Normal1", "md", "", "mascot")}<div class="bubble big${q.dir === "de-en" && voiceOk() ? " with-speak" : ""}"><span>${esc(q.prompt)}</span>${q.dir === "de-en" ? speakBtn(q.prompt) : ""}</div></div>
        ${q.noun && q.dir === "en-de" ? '<p class="hint">Include the article: der, die or das</p>' : ""}
        <div class="answer-box" id="box"><input id="answer" class="answer-input" type="text" inputmode="none" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" maxlength="60" aria-label="Your answer"></div>${lessonExtras(q)}`;
    }
    render(`<div class="lesson${L.i === 0 ? " enter" : ""}">
      <header class="lesson-top"><button class="x" id="quit" type="button" aria-label="Quit">${I.close}</button><div class="progress"><div class="fill" style="width:${prevPct}%"></div></div></header>
      <main class="lesson-body"><h2 class="lesson-title">${title}</h2>${body}</main>
      <footer class="lesson-bottom" id="bottom"><button class="btn btn-green" id="check" type="button" disabled>Check</button>${keyboardHTML(q.kind === "word" && q.dir === "de-en" ? "en" : "de")}</footer></div>`);
    L.shift = false;
    talk("Normal", 150); // the cat "says" the question
    if (q.kind === "word" && q.dir === "de-en") setTimeout(() => { if (state.lesson === L && L.qs[L.i] === q) autoSpeak(q.prompt); }, 250); // German prompt is read aloud
    if (prevPct !== pct) requestAnimationFrame(() => requestAnimationFrame(() => { const f = $(".progress .fill"); if (f) f.style.width = pct + "%"; }));
    $("#quit").onclick = confirmQuit;
    $("#check").onclick = check;
    bindKeyboard();
    const inp = answerInput();
    inp.addEventListener("input", syncAnswer);
    inp.addEventListener("keydown", onAnswerKey);
    inp.addEventListener("blur", dropPending);
    L.pendingAt = null;
    syncAnswer();
    inp.focus({ preventScroll: true });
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
      play("key");
      press(key.dataset.k);
      if (key.dataset.k === "⌫") {
        const rep = () => { press("⌫"); repeatTimer = setTimeout(rep, 70); };
        repeatTimer = setTimeout(rep, 420);
      }
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => kb.addEventListener(ev, stop));
  }

  /* ---------- the answer field ----------
     It is a REAL text field, so caret, selection (drag, double-click, Shift+arrows, Ctrl/Cmd+A), copy / cut / paste and
     every shortcut work natively on computers, and tap-to-place-caret, selection handles and the copy/paste menu work
     on phones. inputmode="none" keeps the phone's own keyboard away (the app has its own); dead keys / IME composition
     (e.g. US-International " then u) are native and show their pending accent in the field. */
  const UMLAUT = { a: "ä", o: "ö", u: "ü", A: "Ä", O: "Ö", U: "Ü" };
  const answerInput = () => $("#answer");
  const fireInput = (inp) => inp.dispatchEvent(new Event("input", { bubbles: true }));
  function insertText(inp, t) { // at the caret, replacing the selection (used by the on-screen keys)
    const s0 = inp.selectionStart, e0 = inp.selectionEnd;
    if (inp.value.length - (e0 - s0) + t.length > inp.maxLength) return;
    inp.setRangeText(t, s0, e0, "end"); fireInput(inp);
  }
  function backspaceAt(inp) { // deletes the selection, or the character before the caret
    let s0 = inp.selectionStart; const e0 = inp.selectionEnd;
    if (s0 === e0) { if (!s0) return; s0 -= 1; }
    inp.setRangeText("", s0, e0, "end"); fireInput(inp);
  }
  function fitBlank(inp) { // the blank inside a sentence grows with what you type
    const cs = getComputedStyle(inp), ctx = fitBlank.ctx || (fitBlank.ctx = document.createElement("canvas").getContext("2d"));
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    inp.style.width = Math.max(84, Math.ceil(ctx.measureText(inp.value).width) + 32) + "px";
  }
  function syncAnswer() { // keeps the lesson in step with the field and wakes up the Check button
    const L = state.lesson, inp = answerInput();
    if (!L || !inp) return;
    L.typed = inp.value;
    if (inp.classList.contains("blank-input")) fitBlank(inp);
    const c = $("#check");
    if (c) {
      const wasDisabled = c.disabled;
      c.disabled = !inp.value.trim();
      if (wasDisabled && !c.disabled) { c.classList.remove("pop"); void c.offsetWidth; c.classList.add("pop"); }
    }
  }

  /* Plain US keyboard (no dead keys): press " and a ¨ appears, selected, right where the letter will go; then a / o / u
     gives ä / ö / ü and s gives ß. Any other key cancels the accent. */
  function dropPending() {
    const L = state.lesson, inp = answerInput();
    if (!L || L.pendingAt == null) return;
    const at = L.pendingAt; L.pendingAt = null;
    if (inp && inp.value[at] === "¨") { inp.setRangeText("", at, at + 1, "end"); fireInput(inp); }
  }
  function onAnswerKey(e) {
    const L = state.lesson;
    if (!L || L.phase !== "answer" || e.isComposing) return;
    if (["Shift", "Alt", "AltGraph", "Control", "Meta", "CapsLock"].includes(e.key)) return;
    const inp = e.target;
    if (L.pendingAt != null) {
      const k = e.key, mapped = UMLAUT[k] || (k === "s" || k === "S" ? "ß" : null);
      if (mapped && !e.ctrlKey && !e.metaKey) { e.preventDefault(); const at = L.pendingAt; L.pendingAt = null; inp.setRangeText(mapped, at, at + 1, "end"); fireInput(inp); return; }
      if (k === '"') { e.preventDefault(); L.pendingAt = null; inp.setSelectionRange(inp.selectionEnd, inp.selectionEnd); return; } // "" keeps a real ¨
      if (k === "Escape" || k === "Backspace") { e.preventDefault(); dropPending(); return; }
      dropPending(); // any other key cancels the accent, then does its normal job
      return;
    }
    if (e.key === '"' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const s0 = inp.selectionStart;
      if (inp.value.length - (inp.selectionEnd - s0) + 1 > inp.maxLength) return;
      inp.setRangeText("¨", s0, inp.selectionEnd, "select"); fireInput(inp);
      L.pendingAt = s0;
    }
  }

  function press(ch) { // the on-screen keys
    const L = state.lesson, inp = answerInput();
    if (!L || !inp || L.phase !== "answer" || L.modal) return;
    if (ch === "⇧") { L.shift = !L.shift; refreshKeys(); return; }
    dropPending();
    if (ch === "⌫") backspaceAt(inp);
    else {
      insertText(inp, L.shift && hasCase(ch) ? ch.toUpperCase() : ch);
      if (L.shift) { L.shift = false; refreshKeys(); } // shift capitalizes one letter, then switches off
    }
    inp.focus({ preventScroll: true });
  }

  function onKey(e) { // page-level keys: Enter checks / continues; typing anywhere goes to the field
    const L = state.lesson;
    if (!L || L.modal) return;
    if (e.key === "Enter") {
      if (e.metaKey || e.ctrlKey) return;
      e.preventDefault(); dropPending();
      const inp = answerInput();
      if (L.phase === "answer") { if (inp && inp.value.trim()) check(); }
      else if (L.phase === "feedback") next();
      return;
    }
    if (L.phase !== "answer") return;
    const inp = answerInput();
    if (inp && document.activeElement !== inp && !e.ctrlKey && !e.metaKey && (e.key.length === 1 || e.key === "Backspace" || e.key === "Dead")) inp.focus({ preventScroll: true });
  }

  function record(q, ok) {
    const bucket = q.kind === "word" ? state.progress.data.words : state.progress.data.grammar;
    const s = bucket[q.id] || (bucket[q.id] = { r: 0, w: 0, last: null });
    let v = stOf(s);
    if (ok) {
      s.r++; s.last = true;
      if (q.kind === "word") v = q.dir === "en-de" ? 2 : Math.max(v, 1); // wrote the German = known; translated to English = in progress
      else v = Math.min(2, v + 1); // sentence: first right = in progress, second right = known
    } else {
      s.w++; s.last = false;
      if (v === 2) v = 1; // missing something you "knew" (green) puts it back to in progress (orange)
    }
    s.st = v;
    saveProgress();
  }

  const PRAISE = ["Nice!", "Great job!", "Perfect!", "Awesome!", "Super!", "You got it!"];

  // An answer can be accepted yet have a real spelling slip. We only mention two kinds, nothing else:
  //  - a NOUN written without its capital ("guten tag" -> Tag, "der vater" -> Vater): a noun is a capitalized word
  //    that isn't the first word of the answer ("Danke", "Hallo", a sentence start etc. are NOT flagged);
  //  - an umlaut / ß spelled out ("gruen" -> grün, "weiss" -> weiß).
  // Grading stays lenient; we show the exact form with the wrong letters underlined.
  const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function spellingNotice(q, typed) {
    if (q.kind === "word" && q.dir === "de-en") return ""; // English answers: no spelling rules to teach
    const t = typed.trim().replace(/\s+/g, " ");
    const matched = q.answers.find((a) => norm(a) === norm(t));
    if (!matched || t === matched) return "";
    const cw = matched.split(" "), tw = t.split(" ");
    let flagged = false, nounCaps = false;
    const html = cw.map((c, i) => {
      const x = tw[i] || "";
      if (c === x) return esc(c);
      const missingNounCapital = i > 0 && /^[A-ZÄÖÜ]/.test(c) && c[0] !== x[0] && c[0].toLowerCase() === (x[0] || "").toLowerCase();
      const spelledOut = c.toLowerCase() !== x.toLowerCase(); // ae/oe/ue/ss instead of ä/ö/ü/ß
      if (!missingNounCapital && !spelledOut) return esc(c); // e.g. "guten" vs "Guten": not worth mentioning
      flagged = true; if (missingNounCapital) nounCaps = true;
      if (c.length === x.length) return [...c].map((ch, j) => (ch === x[j] ? esc(ch) : `<span class="hl">${esc(ch)}</span>`)).join("");
      return `<span class="hl">${esc(c)}</span>`;
    }).join(" ");
    if (!flagged) return "";
    return `<div class="fb-note"><b>${html}</b>${nounCaps ? '<span class="fb-sub">In German, nouns always start with a capital letter.</span>' : ""}</div>`;
  }

  function check() {
    const L = state.lesson, q = L.qs[L.i];
    const field = answerInput();
    if (L.phase !== "answer" || !field) return;
    dropPending(); L.typed = field.value;
    if (!L.typed.trim()) return;
    field.readOnly = true; field.blur(); // locked once checked
    const ok = isCorrect(q, L.typed);
    play(ok ? "right" : "wrong");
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
    const say = q.kind === "gram" ? q.text.replace("___", q.display) : q.dir === "en-de" ? q.display : ""; // German to read aloud
    bottom.innerHTML = `<div class="fb"><div>${heading ? `<strong>${heading}</strong>` : ""}${ok ? tip : `<div class="fb-ans">${esc(shown)}</div>`}${say ? speakBtn(say, "fb-speak") : ""}</div>
      <button class="btn ${ok ? "btn-green" : "btn-red"}" id="next" type="button">Continue</button></div>`;
    $("#next").onclick = next;
    if (say) setTimeout(() => { if (state.lesson === L && L.qs[L.i] === q) autoSpeak(say); }, sfxOn() ? 450 : 0); // after the chime, not on top of it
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
    if (pct === 100) fanfare(); else play(pct >= 50 ? "done" : "low");
    const mood = pct >= 80 ? "Excited3" : pct >= 50 ? "Excited2" : "Normal3";
    const title = pct === 100 ? "Perfect!" : pct >= 80 ? "Great job!" : pct >= 50 ? "Nice work!" : "Keep practicing!";
    const missed = L.results.filter((r) => !r.ok);
    render(`<div class="screen results">
      ${mascot(mood, "lg", "bob")}<h1>${title}</h1>
      <div class="stats"><div class="stat g"><div class="k">Correct</div><div class="v">${L.correct}/${L.qs.length}</div></div><div class="stat b"><div class="k">Accuracy</div><div class="v">${pct}%</div></div></div>
      ${missed.length ? `<div class="review"><p class="section-label">To review</p><ul>${missed.map((r) => `<li>${esc(r.q.kind === "gram" ? r.q.text.replace("___", r.q.display) : (r.q.dir === "de-en" ? r.q.prompt + " = " + r.q.display : r.q.prompt + " = " + r.q.display))}<small>You wrote: ${esc(r.typed)}</small></li>`).join("")}</ul></div>` : ""}
      <div style="height:${missed.length ? 170 : 96}px"></div>
      <div class="bottom-bar"><div class="bar-actions">${missed.length ? '<button class="btn btn-white" id="retake" type="button">Retake</button>' : ""}<a class="btn btn-green" href="${L.back}">Continue</a></div></div></div>`);
    // Not perfect? Offer to take the same exam again (a fresh draw, which favors the words/sentences you missed).
    const rt = $("#retake");
    if (rt) rt.onclick = () => { window.scrollTo(0, 0); startQuiz(L.kind, L.topicId); };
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
      <p class="section-label">Voice</p>
      <div class="seg" role="group" aria-label="Voice">${[["on", "Read aloud"], ["off", "Silent"]]
        .map(([k, l]) => `<button type="button" data-sound="${k}" aria-pressed="${(soundOn() ? "on" : "off") === k}">${l}</button>`).join("")}</div>
      <p class="note">${!synth ? "This browser can't read text aloud." : voicesLoaded && !deVoice ? "No German voice found on this device. Add one in your system settings." : `Reads German words and sentences aloud with your device's voice${deVoice ? ` (${esc(deVoice.name)})` : ""}. The speaker buttons always work.`} ${speakBtn("Hallo! Willkommen bei Mittenz.", "sm")}</p>
      <p class="section-label">Sound effects</p>
      <div class="seg" role="group" aria-label="Sound effects">${[["on", "On"], ["off", "Off"]]
        .map(([k, l]) => `<button type="button" data-fx="${k}" aria-pressed="${(sfxOn() ? "on" : "off") === k}">${l}</button>`).join("")}</div>
      <p class="note">Little sounds for answers, buttons and finishing a lesson. Sounds by Kenney (CC0).</p>
      <button class="btn btn-white" id="logout" type="button" style="color:var(--red)">Log out</button>
      <p class="app-ver" style="margin-top:22px">Mittenz v${esc(VERSION)}</p>`);
    $$(".seg button[data-theme]").forEach((b) => (b.onclick = () => {
      store.set(THEME_KEY, b.dataset.theme);
      applyTheme(true);
      $$(".seg button[data-theme]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    }));
    $$(".seg button[data-sound]").forEach((b) => (b.onclick = () => {
      store.set(SOUND_KEY, b.dataset.sound);
      $$(".seg button[data-sound]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      if (b.dataset.sound === "on") speak("Hallo!");
    }));
    $$(".seg button[data-fx]").forEach((b) => (b.onclick = () => {
      store.set(SFX_KEY, b.dataset.fx);
      $$(".seg button[data-fx]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      if (b.dataset.fx === "on") play("right");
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
