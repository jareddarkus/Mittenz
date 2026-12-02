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
    people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c0-3.6 3-5.5 6.5-5.5s6.5 1.9 6.5 5.5"/><path d="M16 5.3a3.4 3.4 0 0 1 0 6.4M18 14.8c2.2.6 3.5 2.3 3.5 5.2"/></svg>',
    verbs: '<svg viewBox="0 0 24 24"><path d="M13 3L5.5 13.5H11L10 21l7.5-10.5H12z"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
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
  const blank = () => ({ xp: 0, streak: 0, data: { language: null, words: {}, grammar: {}, verbs: {}, vmeaning: {} } });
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
    return { xp: (p && p.xp) || 0, streak: (p && p.streak) || 0, data: { ...d, language: d.language || null, words: d.words || {}, grammar: d.grammar || {}, verbs: d.verbs || {}, vmeaning: d.vmeaning || {} } };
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
  // Only for plural-only German nouns (die Geschwister, die Eltern...): English singular or plural both count ("sibling" =
  // "siblings"), because German has no singular for them. For every other word the number must match: Hund = dog, not dogs.
  const numberForms = (s) => {
    const out = new Set([s]), m = /^(.*?)([a-z]+)$/.exec(s);
    if (!m) return out;
    const [, head, w] = m;
    out.add(head + w + "s"); out.add(head + w + "es");
    if (w.length > 3 && w.endsWith("s")) out.add(head + w.slice(0, -1));
    if (w.length > 4 && w.endsWith("es")) out.add(head + w.slice(0, -2));
    if (w.length > 3 && w.endsWith("y")) out.add(head + w.slice(0, -1) + "ies");
    if (w.length > 4 && w.endsWith("ies")) out.add(head + w.slice(0, -3) + "y");
    return out;
  };
  const isCorrect = (q, typed) => {
    const de2en = q.kind === "word" && q.dir === "de-en", f = de2en ? stripEn : norm;
    const t = f(typed);
    const lenient = de2en && q.plural; // only nouns that exist in the plural alone (Eltern, Geschwister...) accept singular or plural; dog is not dogs
    // A bracketed hint in an answer is optional: "goodbye (on the phone)" also accepts "goodbye" (never type the brackets).
    const answers = de2en ? q.answers.flatMap((a) => [a, a.replace(/\s*\([^)]*\)/g, "").trim()]) : q.answers;
    return !!t && answers.some((a) => (lenient ? numberForms(f(a)).has(t) : f(a) === t));
  };

  /* ---------- social (social.js): profile, friends, groups, feed ---------- */
  let Social = null;
  const social = () => Social || (Social = window.MITTENZ_SOCIAL({
    state, api, esc, $, $$, I, mascot, tabScreen, head, go, D, store,
    pbar: (c) => pbar(c), counts: (t) => counts(t), gramCounts: (t) => gramCounts(t),
  }));
  let badgeAt = 0;

  /* ---------- the phone's own keyboard: keep the lesson above it ----------
     When the keyboard opens, the lesson is pinned to the visible area (visualViewport) so Check / Continue stay in view. */
  const vv = window.visualViewport;
  function syncViewport() {
    if (!vv) return;
    const root = document.documentElement, open = !finePointer() && vv.height < window.innerHeight - 120;
    root.style.setProperty("--vvh", vv.height + "px"); root.style.setProperty("--vvt", vv.offsetTop + "px");
    const l = $(".lesson"); if (l) l.classList.toggle("kb-open", open);
  }
  if (vv) { vv.addEventListener("resize", syncViewport); vv.addEventListener("scroll", syncViewport); }
  // Phones only show the keyboard for a focus that happens inside a tap. Starting an exam is a link (the exam appears a
  // moment later), so a hidden field takes the focus during the tap and the real answer field takes over from it.
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href*="exams/play"]');
    if (!a || finePointer() || $("#kbprime")) return;
    const t = document.createElement("input");
    t.id = "kbprime"; t.setAttribute("aria-hidden", "true"); t.tabIndex = -1; t.autocapitalize = "off"; t.autocomplete = "off"; t.spellcheck = false;
    t.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;pointer-events:none";
    document.body.appendChild(t); t.focus({ preventScroll: true });
    setTimeout(() => t.remove(), 2000);
  }, true);

  /* ---------- router ---------- */
  function go(path, replace) {
    const h = "#/" + path;
    if (replace) { history.replaceState(null, "", h); route(); }
    else if (location.hash === h) route();
    else location.hash = h;
  }

  // Remember how far the lists (levels / topics) were scrolled: after an exam or a review you land at the same height again.
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  const scrollMem = {};
  let lastHash = null;
  const LIST_ROUTE = /^#\/(words|grammar|verbs)(\/[A-C][12])?\/?$/;
  function route() {
    if (lastHash !== null && !state.lesson) scrollMem[lastHash] = window.scrollY; // where the page we are leaving was scrolled to
    lastHash = location.hash;
    routeInner();
    const y = scrollMem[lastHash];
    if (y && LIST_ROUTE.test(lastHash)) { window.scrollTo(0, y); requestAnimationFrame(() => window.scrollTo(0, y)); }
  }
  function routeInner() {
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
      case "verbs":
        if (!b) return levels(a);
        if (/^[A-C][12]$/.test(b)) return topics(a, b);
        if (b === "learn" && c) return a === "words" ? wordsTopic(c) : a === "verbs" ? verbsTopic(c) : grammarTopic(c);
        if (b === "exams" && c === "play" && d) return startQuiz(a, d);
        if (a === "verbs" && b === "meaning" && c === "play" && d) return startQuiz("verbs", d, "meaning");
        return go(a, true); // old links (#/words/learn, #/words/exams) land on the topics
      case "social": return social().route([b, c].filter(Boolean));
      case "profile": return profileScreen();
      case "language": return languageScreen();
    }
    go("words", true);
  }
  // keep the little red dot on the Social tab fresh (friend requests, mentions), at most every 20 s
  window.addEventListener("hashchange", () => { if (state.user && Date.now() - badgeAt > 20000) { badgeAt = Date.now(); social().refreshBadge(); } });

  const render = (html) => { app.classList.remove("with-side"); app.innerHTML = html; };
  // One nav element: a bottom bar on phones, a left sidebar (with logo + labels) on wide screens.
  const tabbar = (active) =>
    `<nav class="tabbar"><div class="side-brand"><a class="side-logo" href="#/words" aria-label="Mittenz">mittenz</a><span class="side-ver">v${esc(VERSION)}</span></div>${[["words", "Vocabulary", I.words], ["grammar", "Grammar", I.pencil], ["verbs", "Verbs", I.verbs], ["social", "Social", I.people], ["profile", "Profile", I.user]]
      .map(([k, label, icon]) => { const n = k === "social" ? social().badgeCount() : 0; return `<a class="tab ${active === k ? "active" : ""}" data-tab="${k}" href="#/${k}" aria-label="${label}">${icon}<span class="tab-label">${label}</span>${n ? `<span class="badge">${n > 9 ? "9+" : n}</span>` : ""}</a>`; }).join("")}</nav>`;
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
        state.user = (await api("/me")).user; // includes the username + picture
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
  const SECTIONS = { words: { title: "Vocabulary" }, grammar: { title: "Grammar" }, verbs: { title: "Verbs" } };

  // Grammar progress = sentences you got right the last time you saw them.
  const gramCounts = (t) => tally(t.exercises.map((e) => e.id), gramSt);
  const verbSt = (id) => stOf(state.progress.data.verbs[id]);
  const verbCounts = (t) => tally(t.verbs.map((v) => v.id), verbSt);
  // Verbs have TWO separate progress lines: conjugating (data.verbs) and knowing what the verb means (data.vmeaning).
  const vmSt = (id) => stOf(state.progress.data.vmeaning[id]);
  const vmCounts = (t) => tally(t.verbs.map((v) => v.id), vmSt);
  // Progress bar: green = known, orange = in progress; the count (known/total) is inside it:
  // white on the colored part, gray on the rest (see .pbar in styles.css).
  const pbar = (c) => {
    const k = c.total ? Math.round((c.known / c.total) * 100) : 0, a = c.total ? Math.round(((c.known + c.prog) / c.total) * 100) : 0;
    return `<div class="pbar" style="--p:${a}%"><div class="fill prog" style="width:${a}%"></div><div class="fill" style="width:${k}%"></div><span class="lbl">${c.known}/${c.total}</span></div>`;
  };
  // Verbs show two thin bars (meaning / conjugating) with the count NEXT to each bar.
  const pthin = (c, label) => {
    const k = c.total ? Math.round((c.known / c.total) * 100) : 0, p = c.total ? Math.round(((c.known + c.prog) / c.total) * 100) : 0;
    return `<div class="pthin"><span class="pt-name">${label}</span><div class="pbar thin"><div class="fill prog" style="width:${p}%"></div><div class="fill" style="width:${k}%"></div></div><span class="pt-count">${c.known}/${c.total}</span></div>`;
  };
  const vbars = (m, c) => `<div class="vbars">${pthin(m, "Meaning")}${pthin(c, "Conjugating")}</div>`;
  // A topic card is collapsed: tap it to reveal its Review + Exam buttons (only one card is open at a time).
  const topicCard = (kind, t, c) => {
    const id = t.id, more = `tc-${kind}-${id}`;
    const vb = kind === "verbs";
    return `<div class="topic-card">
      <div class="tc-toggle" role="button" tabindex="0" aria-expanded="false" aria-controls="${more}">
        <div class="tc-head"><div class="ico ${c.known === c.total ? "green" : ""}">${t.icon}</div><div class="tc-titles"><h3>${esc(t.name)}</h3><p>${esc(t.de)}</p></div><span class="tc-chev">${I.chev}</span></div>
        ${vb ? vbars(vmCounts(t), c) : pbar(c)}
      </div>
      <div class="tc-more" id="${more}" inert><div class="tc-more-in"><div class="tc-actions${vb ? " three" : ""}"><a class="btn btn-white" href="#/${kind}/learn/${id}">Review</a>${vb ? `<a class="btn btn-blue" href="#/verbs/meaning/play/${id}">Meaning</a><a class="btn btn-green" href="#/verbs/exams/play/${id}">Conjugate</a>` : `<a class="btn btn-green" href="#/${kind}/exams/play/${id}">Exam</a>`}</div></div></div></div>`;
  };

  function setTopicOpen(card, open, quiet) {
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

  /* ---------- levels: A1 ... C2. Vocabulary and Grammar first show the six levels; a level opens its topics ---------- */
  const LEVELS = [["A1", "Beginner"], ["A2", "Elementary"], ["B1", "Intermediate"], ["B2", "Upper intermediate"], ["C1", "Advanced"], ["C2", "Mastery"]];
  const topicLevel = (t) => t.level || "A1"; // a topic without a level is A1
  const kindList = (kind) => (kind === "words" ? D.vocab : kind === "verbs" ? D.verbs : D.grammar);
  const topicsOf = (kind, level) => kindList(kind).filter((t) => topicLevel(t) === level);
  const topicCounts = (kind, t, mode) => (kind === "words" ? counts(t) : kind === "verbs" ? (mode === "meaning" ? vmCounts(t) : verbCounts(t)) : gramCounts(t));
  const levelCounts = (kind, level, mode) => topicsOf(kind, level).reduce((a, t) => { const c = topicCounts(kind, t, mode); return { known: a.known + c.known, prog: a.prog + c.prog, total: a.total + c.total }; }, { known: 0, prog: 0, total: 0 });
  // Which topics an exam covers: "all", "level-A1" (every topic of that level) or one topic id.
  const examTopics = (kind, id) => { const list = kindList(kind); return id === "all" ? list : id.startsWith("level-") ? topicsOf(kind, id.slice(6)) : list.filter((t) => t.id === id); };
  const backFor = (kind, id) => { if (id.startsWith("level-")) return `#/${kind}/${id.slice(6)}`; const t = examTopics(kind, id)[0]; return t ? `#/${kind}/${topicLevel(t)}` : `#/${kind}`; };

  function levels(kind) {
    tabScreen(kind, `${head(SECTIONS[kind].title)}
      ${LEVELS.map(([id, name]) => {
        const list = topicsOf(kind, id);
        if (!list.length) return `<div class="level-card locked" aria-disabled="true"><div class="lv-badge">${id}</div><div class="lv-body"><h3>${name}</h3><p>Coming soon</p></div><span class="lv-lock">${I.lock}</span></div>`;
        return `<a class="level-card" href="#/${kind}/${id}"><div class="lv-badge">${id}</div><div class="lv-body"><h3>${name}</h3>${kind === "verbs" ? vbars(levelCounts(kind, id, "meaning"), levelCounts(kind, id)) : pbar(levelCounts(kind, id))}</div><span class="lv-chev">${I.chev}</span></a>`;
      }).join("")}`);
  }

  function topics(kind, level) {
    const list = topicsOf(kind, level);
    if (!list.length) return go(kind, true);
    tabScreen(kind, `${head(level, "#/" + kind, SECTIONS[kind].title)}
      <div class="all-box">${kind === "verbs" ? `<div class="all-two"><a class="btn btn-blue" href="#/verbs/meaning/play/level-${level}">Meaning: all topics</a><a class="btn btn-green" href="#/verbs/exams/play/level-${level}">Conjugate: all topics</a></div>` : `<a class="btn btn-blue" href="#/${kind}/exams/play/level-${level}">Exam: all topics</a>`}</div>
      ${list.map((t) => topicCard(kind, t, topicCounts(kind, t))).join("")}`);
  }

  const ST_CLASS = ["", "prog", "known"];
  const wordTable = (t) => `<table class="word-table"><thead><tr><th>German</th><th>English</th><th>Status</th></tr></thead><tbody>
      ${t.words.map((w) => { const v = wordSt(w.id); return `<tr class="${ST_CLASS[v]}"><td class="de">${esc(w.de)}${w.plural ? '<em class="pl">pl.</em>' : ""}${speakBtn(w.de, "sm")}</td><td>${esc(w.en[0])}</td><td><span class="dot">${v === 1 ? I.tilde : I.check}</span></td></tr>`; }).join("")}
      </tbody></table>`;

  function wordsTopic(id) {
    const t = D.vocab.find((x) => x.id === id);
    if (!t) return go("words", true);
    const c = counts(t);
    prefetchClips(t.words.map((w) => w.de));
    tabScreen("words", `${head(t.name, `#/words/${topicLevel(t)}`, "Vocabulary · Review")}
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
    tabScreen("grammar", `${head(t.name, `#/grammar/${topicLevel(t)}`, "Grammar · Review")}
      ${grammarBody(t)}
      <a class="btn btn-green practice" href="#/grammar/exams/play/${t.id}">Take the exam</a>`);
  }

  /* ---------- verbs: review page = every verb with its present-tense forms ---------- */
  const ROWS = [["ich", 0, "ich"], ["du", 1, "du"], ["er / sie / es", 2, "er"], ["wir", 3, "wir"], ["ihr", 4, "ihr"], ["sie / Sie", 5, "sie"]];
  const verbCard = (v) => {
    const st = verbSt(v.id);
    return `<section class="verb-card ${ST_CLASS[st]}"><header><div class="vc-t"><h3>${esc(v.inf)}${speakBtn(v.inf, "sm")}</h3><p>${esc(v.en[0])}</p></div><span class="dot">${st === 1 ? I.tilde : I.check}</span></header>
      <table class="conj"><tbody>${ROWS.map(([label, i, say]) => `<tr><td class="pn">${label}</td><td class="fm">${esc(v.forms[i])}${speakBtn(say + " " + v.forms[i], "sm")}</td></tr>`).join("")}</tbody></table></section>`;
  };
  function verbsTopic(id) {
    const t = D.verbs.find((x) => x.id === id);
    if (!t) return go("verbs", true);
    const c = verbCounts(t);
    prefetchClips(t.verbs.flatMap((v) => [v.inf, ...ROWS.map(([, i, say]) => say + " " + v.forms[i])]));
    tabScreen("verbs", `${head(t.name, `#/verbs/${topicLevel(t)}`, "Verbs · Review")}
      <div class="summary">${pbar(c)}</div>
      ${t.verbs.map(verbCard).join("")}
      <div class="legend"><span class="known"><span class="dot"></span>known</span><span class="prog"><span class="dot"></span>in progress</span><span><span class="dot"></span>not learned yet</span></div>
      <div class="practice-two"><a class="btn btn-blue practice" href="#/verbs/meaning/play/${t.id}">Meaning exam</a><a class="btn btn-green practice" href="#/verbs/exams/play/${t.id}">Conjugate exam</a></div>`);
  }
  // Exam pronouns (always random, never attached to the verb): key -> [label shown, form index, spoken text, hint]
  const PRON = {
    ich: ["ich", 0, "ich", ""], du: ["du", 1, "du", ""], er: ["er", 2, "er", ""], sie_she: ["sie", 2, "sie", "sie = she"], es: ["es", 2, "es", ""],
    wir: ["wir", 3, "wir", ""], ihr: ["ihr", 4, "ihr", ""], sie_they: ["sie", 5, "sie", "sie = they"], Sie: ["Sie", 5, "sie", "Sie = you (formal)"],
  };
  const PRON_KEYS = Object.keys(PRON);

  /* ---------- quiz engine ---------- */
  // The complete correct sentence for feedback and for reading aloud: blank filled, without the "(infinitive)" hint.
  const fullSentence = (q) => q.text.replace("___", q.display).replace(/\s*\([^)]*\)\s*$/, "");
  const sayOf = (q) => q.sayText || fullSentence(q); // what is read aloud (a verb exam reads "sie ..." for the formal Sie)
  const fullTopics = (kind, mode) => new Set(kindList(kind).filter((t) => { const c = topicCounts(kind, t, mode); return c.total > 0 && c.known === c.total; }).map((t) => t.id));
  function startQuiz(kind, topicId, mode) {
    let qs = [];
    if (kind === "verbs" && mode === "meaning") {
      // Verb MEANING exam: same rules as vocabulary (gray = German shown, you write the English; orange = English shown, you write the German; green = either way).
      const pool = examTopics("verbs", topicId).flatMap((t) => t.verbs);
      const stats = state.progress.data.vmeaning, st = (v) => stOf(stats[v.id]);
      const picked = prioritySample(pool, st, (v) => 1 / (1 + (((stats[v.id] || {}).r) || 0) * 0.3), Math.min(10, pool.length));
      const everyVerb = D.verbs.flatMap((t) => t.verbs);
      const noTo = (e) => e.replace(/^to /, "");
      const writesGerman = (v) => (st(v) === 0 ? false : st(v) === 1 ? true : Math.random() < 0.5);
      qs = shuffle(picked).map((v) => writesGerman(v)
        ? { kind: "word", vm: true, id: v.id, dir: "en-de", prompt: v.en[0], answers: [v.inf, ...everyVerb.filter((o) => o.id !== v.id && o.en[0] === v.en[0]).map((o) => o.inf)], display: v.inf, noun: false }
        : { kind: "word", vm: true, id: v.id, dir: "de-en", prompt: v.inf, answers: [...v.en, ...v.en.map(noTo)], display: v.en[0], noun: false });
    } else if (kind === "words") {
      const pool = examTopics("words", topicId).flatMap((t) => t.words);
      const stats = state.progress.data.words, n = Math.min(10, pool.length);
      const st = (w) => stOf(stats[w.id]), rt = (w) => (stats[w.id] || {}).r || 0;
      // The direction depends on the word's state: gray (new) = shown in German, you translate to English; orange =
      // shown in English, you WRITE the German; green = either way, 50/50. Questions come in a random order.
      const picked = prioritySample(pool, st, (w) => 1 / (1 + rt(w) * 0.3), n); // gray first, then orange, then green
      // Keep a tiny log of what each exam picked (word id + its state at that moment), so a surprising exam can be checked later.
      const log = state.progress.data.examLog || [];
      log.unshift({ t: Date.now(), topic: topicId, picks: picked.map((w) => [w.id, st(w)]) });
      state.progress.data.examLog = log.slice(0, 5); saveProgress();
      const writesGerman = (w) => (st(w) === 0 ? false : st(w) === 1 ? true : Math.random() < 0.5);
      const everyWord = allWords();
      // English -> German: besides the word itself, accept any other German word that also means the shown English
      // (e.g. "bye" is both "Tschüss" and "Auf Wiedersehen").
      const germanFor = (w) => {
        const key = stripEn(w.en[0]);
        const same = everyWord.filter((o) => o.id !== w.id && o.en.some((e) => stripEn(e) === key));
        return [w.de, ...w.alt, ...same.flatMap((o) => [o.de, ...o.alt])];
      };
      qs = shuffle(picked).map((w) => writesGerman(w)
        ? { kind: "word", id: w.id, dir: "en-de", prompt: w.en[0], answers: germanFor(w), display: w.show || w.de, noun: w.noun, hint: w.hint }
        : { kind: "word", id: w.id, dir: "de-en", prompt: w.de, answers: w.en, display: w.en[0], noun: w.noun, plural: w.plural });
    } else if (kind === "verbs") {
      // Verb exam: each question is "<random pronoun> ___ (infinitive)" and you write the conjugated verb. The verb's state follows the
      // grammar rule: right once = orange, right again (a later exam) = green, a miss on green = orange (never back to gray). Same priority as everywhere.
      const pool = examTopics("verbs", topicId).flatMap((t) => t.verbs);
      const stats = state.progress.data.verbs, st = (v) => stOf(stats[v.id]);
      const picked = prioritySample(pool, st, (v) => 1 / (1 + (((stats[v.id] || {}).r) || 0) * 0.3), Math.min(10, pool.length));
      qs = shuffle(picked).map((v) => {
        const key = pick(v.only || PRON_KEYS), [label, i, say, hint] = PRON[key], form = v.forms[i];
        return { kind: "gram", verb: true, id: v.id, text: `${label} ___ (${v.inf})`, hint: [v.en[0], hint].filter(Boolean).join(" · "), answers: [form], sentenceStart: false, display: form, sayText: `${say} ${form}` };
      });
    } else {
      const pool = examTopics("grammar", topicId).flatMap((t) => t.exercises);
      qs = shuffle(prioritySample(pool, (e) => gramSt(e.id), (e) => 1 / (1 + ((state.progress.data.grammar[e.id] || {}).r || 0) * 0.3), Math.min(10, pool.length)))
        .map((e) => {
          const text = e.text.replace(/___(\s+___)+/g, "___"); // "Wo ___ ___?" is ONE blank for a two-word answer
          const start = /^\s*___/.test(text); // blank opens the sentence, so the answer starts with a capital
          return { kind: "gram", id: e.id, text, hint: e.hint, answers: e.answers, sentenceStart: start, display: start ? capFirst(e.answers[0]) : e.answers[0] };
        });
    }
    if (!qs.length) return go(kind, true);
    prefetchClips(qs.map((q) => (q.kind === "gram" ? sayOf(q) : q.dir === "de-en" ? q.prompt : q.display))); // the recordings are ready before they are needed
    state.lesson = { doneBefore: fullTopics(kind, mode), kind, mode, topicId, qs, i: 0, typed: "", phase: "answer", correct: 0, results: [], modal: false, back: backFor(kind, topicId) };
    window.addEventListener("keydown", onKey);
    document.documentElement.classList.add("lesson-lock");
    clearInterval(vvTimer); vvTimer = setInterval(syncViewport, 300); // keeps the lesson exactly as tall as the visible area, even if the phone forgets to tell us
    renderQuestion();
  }

  let vvTimer = null;
  function unlockPage() { clearInterval(vvTimer); document.documentElement.classList.remove("lesson-lock"); }
  function cleanupLesson() {
    unlockPage();
    window.removeEventListener("keydown", onKey);
    clearTimeout(repeatTimer);
    clearTimeout(talkTimer); clearInterval(talkLoop); clearTimeout(talkSafety);
    stopSpeech(); // stop talking when you leave the exam
    state.lesson = null;
  }

  // The mascot "talks" like in anime: its mouth flaps between frame 2 and 3 of the current emotion for
  // about half a second, then rests on frame 1 (mouth closed). Emotions: Normal / Excited (right) / Decisive (wrong).
  let talkTimer = null;
  const TALK_FRAMES = [2, 3, 2, 3], TALK_FRAME_MS = 125; // 4 frames x 125ms = 0.5s
  const prefersReducedMotion = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const frameSrc = (emotion, n) => `assets/mascot/${emotion}${n}.svg`;
  let talkLoop = null, talkSafety = null, talkEmotion = "Normal";
  const mascotFrame = (emotion, n) => { const el = $("#mascot"); if (el) el.src = frameSrc(emotion, n); };
  function talkStart(emotion, maxMs = 8000) { // mouth flaps (frames 2 and 3) for as long as the voice speaks (never longer than maxMs)
    clearTimeout(talkTimer); clearInterval(talkLoop); clearTimeout(talkSafety);
    talkEmotion = emotion;
    if (prefersReducedMotion()) return;
    let i = 0; mascotFrame(emotion, 2);
    talkLoop = setInterval(() => mascotFrame(emotion, [3, 2][i++ % 2]), TALK_FRAME_MS);
    talkSafety = setTimeout(talkStop, maxMs); // in case a browser never reports the end
  }
  function talkStop() { clearInterval(talkLoop); clearTimeout(talkSafety); talkLoop = null; mascotFrame(talkEmotion, 1); }
  function talk(emotion, delay = 0) {
    clearTimeout(talkTimer); clearInterval(talkLoop); clearTimeout(talkSafety);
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
    window.__mascotImgs = ["Normal", "Decisive", "Excited"].flatMap((e) => [1, 2, 3].map((n) => { const im = new Image(); im.src = frameSrc(e, n); if (im.decode) im.decode().catch(() => {}); return im; })); // kept referenced so the browser does not drop them
  }

  /* ---------- sound effects: synthesized in the browser (Web Audio oscillators, no audio files) ----------
     Only five soft sounds: open (Review / Exam), right, wrong, result (most right), result (not enough). */
  const SFX_KEY = "mittenz_sfx";
  const sfxOn = () => store.get(SFX_KEY) !== "off";
  let ac = null, master = null;
  function ensureAudio() { // browsers only allow audio after a tap/keypress: the engine is created on the first one
    if (ac && ac.state === "closed") ac = null; // the browser closed it: make a new one
    if (ac) { if (ac.state !== "running") ac.resume().catch(() => {}); return; } // suspended or interrupted (phone call, app switch): wake it up on this tap
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      try { if (navigator.audioSession && !finePointer()) navigator.audioSession.type = "ambient"; } catch {} // phones/tablets only (computers have no silent switch) // iOS: short app sounds that mix with other audio, and no "now playing" pill in the Dynamic Island (the silent switch mutes them)
      ac = new AC();
      const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600; // takes the harshness off
      master = ac.createGain(); master.gain.value = 0.55;
      master.connect(lp); lp.connect(ac.destination);
    } catch { ac = null; }
  }
  // One soft note: sine (or triangle) with a quick fade-in and a smooth fade-out, so it never clicks or distorts.
  function note(freq, at, dur, vol = 0.2, type = "sine", glideTo) {
    const t = ac.currentTime + 0.02 + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur * 0.8);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  const SFX = {
    open: () => { note(440, 0, 0.12, 0.16, "sine", 660); },                                          // soft rising "pop"
    right: () => { note(784, 0, 0.16, 0.2); note(1175, 0.09, 0.28, 0.18); },                         // two bright notes going up
    wrong: () => { note(247, 0, 0.2, 0.2, "triangle", 208); note(185, 0.13, 0.32, 0.2, "triangle", 156); }, // two low notes going down
    win: () => { [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.1, i === 3 ? 0.5 : 0.2, 0.17)); note(1319, 0.3, 0.5, 0.08); }, // happy arpeggio
    low: () => { [440, 392, 330].forEach((f, i) => note(f, i * 0.16, i === 2 ? 0.45 : 0.24, 0.16, "triangle")); }, // gentle, not a failure buzz
  };
  function play(name) {
    if (!sfxOn() || !ac || document.hidden || !SFX[name]) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});
    try { SFX[name](); } catch {}
  }
  const audioStatus = () => `Effects: ${!ac ? "start with your first tap" : ac.state === "running" ? "ready" : ac.state + " (tap the speaker once)"}. Voice: ${voiceUnlocked ? "ready" : "starts with your first tap"}.`;
  document.addEventListener("click", () => setTimeout(() => { const el = $("#audioStatus"); if (el) el.textContent = audioStatus(); }, 700)); // keeps the Profile status line current
  // Clicking Review or Exam (topic buttons, "Exam: all topics", "Take the exam") plays the "open" sound.
  document.addEventListener("pointerdown", (e) => {
    ensureAudio(); unlockVoice(); retryBlocked(e);
    const t = e.target;
    if (t && t.closest && t.closest(".tc-more a, .all-box .btn, .practice")) play("open");
  }, true);
  document.addEventListener("keydown", () => { ensureAudio(); unlockVoice(); }, { once: true, capture: true });
  document.addEventListener("keydown", (e) => retryBlocked(e), true);
  document.addEventListener("click", () => unlockVoice(), true);

  /* ---------- voice: reads German aloud with the device's built-in voice (free, no setup) ---------- */
  const SOUND_KEY = "mittenz_sound";
  const soundOn = () => store.get(SOUND_KEY) !== "off"; // auto-play on/off (the speaker buttons always work)
  const synth = window.speechSynthesis || null;
  let deVoice = null, voicesLoaded = false, synthUsed = false; // synthUsed: speechSynthesis.cancel() can freeze a Mac for a moment, so it is only called after the device voice really spoke
  const cancelSynth = () => { if (synth && synthUsed) { try { synth.cancel(); } catch {} } };
  function pickVoice() {
    if (!synth) return;
    const vs = synth.getVoices() || [];
    voicesLoaded = vs.length > 0;
    const score = (v) => (/google|natural|neural|premium|enhanced/i.test(v.name) ? 4 : 0) + (/^de[-_]DE/i.test(v.lang) ? 2 : 0) + (v.localService ? 1 : 0);
    deVoice = vs.filter((v) => /^de([-_]|$)/i.test(v.lang)).sort((a, b) => score(b) - score(a))[0] || null;
  }
  if (synth) { pickVoice(); if (synth.addEventListener) synth.addEventListener("voiceschanged", pickVoice); else synth.onvoiceschanged = pickVoice; }
  const synthOk = () => !!synth && (!voicesLoaded || !!deVoice); // voices not loaded yet = assume there is one

  /* Recorded German (Piper, see tools/make_audio.py): assets/audio/manifest.json maps every German word / sentence of the
     app to an MP3. Those play first (natural, the same on every phone); a text without a recording falls back to the
     device's own voice above. Clips are decoded into Web Audio buffers and prefetched when an exam starts, so they
     start instantly. */
  let clips = null; // text -> file name
  async function loadClipManifest() {
    try { const r = await fetch("assets/audio/manifest.json?v=" + VERSION); if (r.ok) clips = (await r.json()).clips || null; } catch {}
  }
  const hasClip = (text) => !!(clips && text && clips[text]);
  const voiceOk = (text) => hasClip(text) || synthOk();
  /* The recordings play through ONE shared <audio> element (the most compatible way on iPhone and Safari: the first tap
     unlocks it, after that every later clip may start by itself, e.g. the German prompt that appears with a new question).
     Clips are downloaded ahead into memory (blob URLs) so they start instantly. */
  const voiceEl = new Audio();
  voiceEl.preload = "auto";
  const SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
  let voiceUnlocked = false;
  function unlockVoice() { // called on the first tap / key press: lets the page play sounds later without a tap
    if (voiceUnlocked) return;
    voiceUnlocked = true;
    try { voiceEl.src = SILENT_WAV; const p = voiceEl.play(); if (p && p.catch) p.catch(() => { voiceUnlocked = false; }); } catch { voiceUnlocked = false; }
  }
  const clipBlob = new Map(); // text -> blob URL (null while downloading)
  function prefetchClips(texts) {
    texts.forEach((t) => {
      if (!hasClip(t) || clipBlob.has(t)) return;
      clipBlob.set(t, null);
      fetch("assets/audio/" + clips[t]).then((r) => (r.ok ? r.blob() : null)).then((b) => { if (b) clipBlob.set(t, URL.createObjectURL(b)); else clipBlob.delete(t); }).catch(() => clipBlob.delete(t));
    });
  }
  function stopSpeech() {
    clearInterval(talkLoop); clearTimeout(talkSafety); talkLoop = null; // the cat stops talking the moment the sound is stopped
    cancelSynth();
    try { voiceEl.onplaying = voiceEl.onended = voiceEl.onerror = null; voiceEl.pause(); } catch {}
  }
  // With an emotion (inside an exam) the cat talks exactly while the voice speaks: its mouth starts moving when the
  // sound starts and stops when it ends, so the animation and the audio stay together.
  let speechId = 0, blockedSpeech = null;
  function retryBlocked(e) { // the browser refused to auto-play (no recent tap): play it on the player's next tap / key press instead
    const b = blockedSpeech; blockedSpeech = null;
    if (!b || b.id !== speechId || Date.now() - b.at > 20000 || !state.lesson) return;
    if (e.target && e.target.closest && e.target.closest("#bottom, .speak, .x, .modal")) return; // Check/Continue/speaker/quit do their own thing
    if (e.type === "keydown" && e.key === "Enter") return;
    playClip(b.text, b.emotion, b.id);
  }
  // The recorded voice is the only one the owner wants to hear. The device voice is a last resort that speaks ONLY when the
  // recording itself cannot be loaded or played (never when the browser merely blocked auto-play, never after a recording
  // has started, never for an interrupted request), so one word is never said twice.
  const clipPlaying = () => !voiceEl.paused && !voiceEl.ended && voiceEl.currentTime > 0;
  function playClip(text, emotion, id) { // must run synchronously inside the tap (no waiting before play())
    voiceUnlocked = true;
    let started = false;
    const fallback = () => { if (id === speechId && !started && !clipPlaying()) speakSynth(text, emotion, id); };
    voiceEl.onplaying = () => {
      started = true;
      cancelSynth(); // never both voices
      if (id === speechId && emotion) talkStart(emotion, ((isFinite(voiceEl.duration) && voiceEl.duration) || 2) * 1000 + 400);
    };
    voiceEl.onended = () => { if (id === speechId && emotion) talkStop(); };
    voiceEl.onerror = fallback; // the file would not load: device voice
    voiceEl.src = clipBlob.get(text) || "assets/audio/" + clips[text];
    const p = voiceEl.play();
    if (p && p.catch) p.catch((e) => { if (e && (e.name === "NotSupportedError" || e.name === "EncodingError")) fallback(); else if (e && e.name === "NotAllowedError" && id === speechId) blockedSpeech = { text, emotion, id, at: Date.now() }; }); // blocked (NotAllowed) or interrupted (Abort): stay quiet, the speaker button works
  }
  function speakSynth(text, emotion, id) {
    if (!synth || !text) return;
    if (id !== speechId || clipPlaying()) return; // a newer request or a recording is already speaking
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "de-DE"; if (deVoice) u.voice = deVoice; u.rate = 0.92;
      if (emotion) {
        let started = false;
        u.onstart = () => { started = true; if (id !== speechId || clipPlaying()) { cancelSynth(); return; } talkStart(emotion, Math.min(10000, 1500 + text.length * 120)); };
        u.onend = u.onerror = () => { if (id === speechId) talkStop(); };
        // only if the voice never reports that it started (1.5 s), fall back to the short animation; a slow voice start must not make the cat talk early
        setTimeout(() => { if (id === speechId && !started) talk(emotion); }, 1500);
      }
      synthUsed = true;
      synth.speak(u);
    } catch {}
  }
  function speak(text, emotion) {
    if (!text) return;
    const id = ++speechId;
    stopSpeech();
    if (hasClip(text)) playClip(text, emotion, id); else speakSynth(text, emotion, id);
  }
  const autoSpeak = (text, emotion) => { if (soundOn() && voiceOk(text)) speak(text, emotion); };
  const willSpeak = (text) => !!text && soundOn() && voiceOk(text);
  const speakBtn = (text, cls = "") => voiceOk(text) ? `<button class="speak ${cls}" type="button" data-say="${esc(text)}" aria-label="Listen">${I.speaker}</button>` : "";
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest(".speak");
    if (!b) return;
    const L = state.lesson; // in an exam the cat talks along, with the emotion it currently has
    let emotion;
    if (L && $("#mascot")) { const last = L.results[L.results.length - 1]; emotion = L.phase === "feedback" && last ? (last.ok ? "Excited" : "Decisive") : "Normal"; }
    speak(b.dataset.say, emotion);
  });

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
  // On computers (mouse + real keyboard) the big on-screen keyboard is hidden; these extras take its place:
  // a small bar for ⇧ ä ö ü ß (German questions only) and a reminder that Enter checks the answer.
  const finePointer = () => !!(window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches);
  const lessonExtras = (q) => {
    // The phone / computer keyboard does the typing. German questions get a small ä ö ü ß bar (plus ⇧ on computers).
    const german = !(q.kind === "word" && q.dir === "de-en"), fine = finePointer();
    return (german ? `<div class="chars">${(fine ? ["⇧", "ä", "ö", "ü", "ß"] : ["ä", "ö", "ü", "ß"]).map(keyHTML).join("")}</div>` : "") +
      (fine ? `<p class="enter-hint">Press Enter to check.${german ? ' For umlauts press <kbd>"</kbd> then <b>a</b>, <b>o</b> or <b>u</b> (and <b>s</b> for ß).' : ""}</p>` : "");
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
      title = q.verb ? "Conjugate the verb" : "Fill in the blank";
      body = `<div class="speech-row">${mascot("Normal1", "md", "", "mascot")}<div class="bubble big sentence">${esc(pre)}<span class="blank" id="blank"><input id="answer" class="answer-input blank-input" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" maxlength="60" aria-label="Your answer"></span>${esc(post)}</div></div>
        <p class="hint">${esc(q.hint)}</p>${lessonExtras(q)}`;
    } else {
      title = q.dir === "de-en" ? 'Write this in <span class="lang-en">English</span>' : 'Write this in <span class="lang-de">German</span>';
      body = `<div class="speech-row">${mascot("Normal1", "md", "", "mascot")}<div class="bubble big${q.dir === "de-en" && voiceOk(q.prompt) ? " with-speak" : ""}"><span>${esc(q.prompt)}${q.plural ? '<em class="pl">pl.</em>' : ""}</span>${q.dir === "de-en" ? speakBtn(q.prompt) : ""}</div></div>
        ${q.noun && q.dir === "en-de" ? `<p class="hint">${esc(q.hint || "Include the article: der, die or das")}</p>` : ""}
        <div class="answer-box" id="box"><input id="answer" class="answer-input" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" maxlength="60" aria-label="Your answer"></div>${lessonExtras(q)}`;
    }
    render(`<div class="lesson${L.i === 0 ? " enter" : ""}">
      <header class="lesson-top"><button class="x" id="quit" type="button" aria-label="Quit">${I.close}</button><div class="progress"><div class="fill" style="width:${prevPct}%"></div></div><span class="count" aria-label="Question ${L.i + 1} of ${L.qs.length}">${L.i + 1}/${L.qs.length}</span></header>
      <main class="lesson-body"><h2 class="lesson-title">${title}</h2>${body}</main>
      <footer class="lesson-bottom" id="bottom"><button class="btn btn-green" id="check" type="button" disabled>Check</button></footer></div>`);
    L.shift = false;
    speechId++; stopSpeech(); // a new question: stop reading the last one
    const reads = q.kind === "word" && q.dir === "de-en" && willSpeak(q.prompt);
    // German prompt is read aloud, the cat talks with it. After Continue it starts inside that tap (allowed by every browser); the very first question has no tap to ride on, so it waits a moment.
    if (reads) { if (L.i > 0) autoSpeak(q.prompt, "Normal"); else setTimeout(() => { if (state.lesson === L && L.qs[L.i] === q) autoSpeak(q.prompt, "Normal"); }, 250); }
    else talk("Normal", 150); // otherwise the cat "says" the question with a short animation
    if (prevPct !== pct) requestAnimationFrame(() => requestAnimationFrame(() => { const f = $(".progress .fill"); if (f) f.style.width = pct + "%"; }));
    $("#quit").onclick = confirmQuit;
    $("#check").onclick = check;
    bindKeyboard();
    const inp = answerInput();
    inp.addEventListener("input", syncAnswer);
    inp.addEventListener("beforeinput", (e) => { if (state.lesson && state.lesson.phase !== "answer") e.preventDefault(); }); // locked after checking, but still focused
    inp.addEventListener("keydown", onAnswerKey);
    inp.addEventListener("blur", dropPending);
    L.pendingAt = null;
    syncAnswer();
    inp.lang = q.kind === "word" && q.dir === "de-en" ? "en" : "de";
    inp.focus({ preventScroll: true });
    const prime = $("#kbprime"); if (prime) prime.remove();
    syncViewport();
  }

  let repeatTimer = null;
  function bindKeyboard() {
    const kb = $(".lesson"); // covers the on-screen keyboard and the ä ö ü ß bar
    const stop = () => { clearTimeout(repeatTimer); $$(".key.down").forEach((k) => k.classList.remove("down")); };
    kb.addEventListener("pointerdown", (e) => {
      if (e.target.closest("#check, #next, .speak")) { e.preventDefault(); return; } // tapping them must not take the focus (and the phone keyboard) away from the field
      let key = e.target.closest(".key");
      if (!key) { // between keys / at the keyboard's edge: the nearest key gets the tap (no dead zones)
        const area = e.target.closest(".kb, .chars");
        if (!area) return;
        let best = 14; // only taps within 14px of a key count
        $$(".key", area).forEach((k) => {
          const r = k.getBoundingClientRect(), dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom), d = Math.hypot(dx, dy);
          if (d < best) { best = d; key = k; }
        });
        if (!key) return;
      }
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
    const ctx = fitBlank.ctx || (fitBlank.ctx = document.createElement("canvas").getContext("2d"));
    if (fitBlank.el !== inp) { const cs = getComputedStyle(inp); fitBlank.el = inp; ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; } // read the style once per field, not per key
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
    if (!L || L.phase !== "answer" || e.isComposing || !finePointer()) return; // the " + a/o/u shortcut is for computers; phones use their own keyboard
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
    const bucket = q.vm ? state.progress.data.vmeaning : q.verb ? state.progress.data.verbs : q.kind === "word" ? state.progress.data.words : state.progress.data.grammar;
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
    if (finePointer()) { field.readOnly = true; field.blur(); } // locked once checked (on phones the field keeps focus so the keyboard stays up; see beforeinput)
    const ok = isCorrect(q, L.typed);
    play(ok ? "right" : "wrong");
    L.phase = "feedback";
    L.results.push({ q, ok, typed: L.typed });
    if (ok) L.correct++;
    record(q, ok);
    clearTimeout(repeatTimer);
    const shown = q.kind === "gram" ? fullSentence(q) : q.display;
    const bottom = $("#bottom");
    bottom.className = "lesson-bottom " + (ok ? "good" : "bad");
    // Counted as correct, but if the spelling isn't exact (capital letters, umlauts) show the exact form.
    const tip = ok ? spellingNotice(q, L.typed) : "";
    // With a spelling correction the panel shows only the correction (no praise word): less to read.
    const heading = ok ? (tip ? "" : pick(PRAISE)) : "Correct answer:";
    const say = q.kind === "gram" ? sayOf(q) : q.dir === "en-de" ? q.display : ""; // German to read aloud
    bottom.innerHTML = `<div class="fb"><div>${heading ? `<strong>${heading}</strong>` : ""}${ok ? tip : `<div class="fb-ans">${esc(shown)}</div>`}${say ? speakBtn(say, "fb-speak") : ""}</div>
      <button class="btn ${ok ? "btn-green" : "btn-red"}" id="next" type="button">Continue</button></div>`;
    $("#next").onclick = next;
    const emo = ok ? "Excited" : "Decisive", reads = willSpeak(say);
    if (reads) autoSpeak(say, emo); // starts right away INSIDE the tap/Enter (browsers only allow sound that starts from a user action); the soft chime plays underneath
    ["#blank", "#box"].forEach((s) => $(s) && $(s).classList.add(ok ? "ok" : "no"));
    $$(".caret").forEach((c) => c.remove());
    const mc = $("#mascot");
    if (!reads) talk(emo); // no voice: a short animation; with the voice the cat talks along with it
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
    unlockPage(); // the results page scrolls normally
    flushProgress();
    const pct = Math.round((L.correct / L.qs.length) * 100);
    play(pct >= 60 ? "win" : "low");
    const mood = pct >= 80 ? "Excited3" : pct >= 50 ? "Excited2" : "Normal3";
    const title = pct === 100 ? "Perfect!" : pct >= 80 ? "Great job!" : pct >= 50 ? "Nice work!" : "Keep practicing!";
    const missed = L.results.filter((r) => !r.ok);
    const newly = kindList(L.kind).filter((t) => fullTopics(L.kind, L.mode).has(t.id) && !L.doneBefore.has(t.id)); // topics you just completed
    render(`<div class="screen results">
      ${mascot(mood, "lg", "bob")}<h1>${title}</h1>
      <div class="stats"><div class="stat g"><div class="k">Correct</div><div class="v">${L.correct}/${L.qs.length}</div></div><div class="stat b"><div class="k">Accuracy</div><div class="v">${pct}%</div></div></div>
      ${newly.map((t) => `<div class="ach done-ach"><span class="ach-ico">${esc(t.icon || "🏆")}</span><div><b>Topic complete!</b><span>${esc(t.name)}</span></div><button class="btn btn-blue sm" type="button" data-share="${esc(t.id)}">Share</button></div>`).join("")}
      ${missed.length ? `<div class="review"><p class="section-label">To review</p><ul>${missed.map((r) => `<li>${esc(r.q.kind === "gram" ? fullSentence(r.q) : (r.q.dir === "de-en" ? r.q.prompt + " = " + r.q.display : r.q.prompt + " = " + r.q.display))}<small>You wrote: ${esc(r.typed)}</small></li>`).join("")}</ul></div>` : ""}
      <div style="height:${missed.length ? 170 : 96}px"></div>
      <div class="bottom-bar"><div class="bar-actions">${missed.length ? '<button class="btn btn-white" id="retake" type="button">Retake</button>' : ""}<a class="btn btn-green" href="${L.back}">Continue</a></div></div></div>`);
    $$("[data-share]").forEach((b) => (b.onclick = async () => {
      const t = newly.find((x) => x.id === b.dataset.share); b.disabled = true; b.textContent = "...";
      try { await social().shareAchievement(L.kind, t); b.textContent = "Shared ✓"; } catch { b.disabled = false; b.textContent = "Try again"; }
    }));
    // Not perfect? Offer to take the same exam again (a fresh draw, which favors the words/sentences you missed).
    const rt = $("#retake");
    if (rt) rt.onclick = () => { window.scrollTo(0, 0); startQuiz(L.kind, L.topicId, L.mode); };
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
      ${social().profileHeader()}
      <div class="card" style="box-shadow:0 4px 0 var(--line)"><div class="ico">${lang ? lang.flag : "🌍"}</div><div class="card-t"><h3>Learning ${lang ? esc(lang.name) : ""}</h3><p>${lang ? esc(lang.native) : ""}</p></div></div>
      <p class="section-label">Appearance</p>
      <div class="seg" role="group" aria-label="Appearance">${[["system", "System"], ["light", "Light"], ["dark", "Dark"]]
        .map(([k, l]) => `<button type="button" data-theme="${k}" aria-pressed="${themeMode() === k}">${l}</button>`).join("")}</div>
      <p class="note">System follows your phone's setting.</p>
      <p class="section-label">Voice</p>
      <div class="seg" role="group" aria-label="Voice">${[["on", "Read aloud"], ["off", "Silent"]]
        .map(([k, l]) => `<button type="button" data-sound="${k}" aria-pressed="${(soundOn() ? "on" : "off") === k}">${l}</button>`).join("")}</div>
      <p class="note">${clips ? "Natural German voice, recorded for every word and sentence. Anything without a recording uses your device's voice." : !synth ? "This browser can't read text aloud." : voicesLoaded && !deVoice ? "No German voice found on this device. Add one in your system settings." : `Reads German words and sentences aloud with your device's voice${deVoice ? ` (${esc(deVoice.name)})` : ""}.`} The speaker buttons always work. ${speakBtn("Hallo! Willkommen bei Mittenz.", "sm")}</p>
      <p class="section-label">Sound effects</p>
      <div class="seg" role="group" aria-label="Sound effects">${[["on", "On"], ["off", "Off"]]
        .map(([k, l]) => `<button type="button" data-fx="${k}" aria-pressed="${(sfxOn() ? "on" : "off") === k}">${l}</button>`).join("")}</div>
      <p class="note">Short sounds when you open a review or exam, answer right or wrong, and finish a lesson.</p>
      <p class="note" id="audioStatus" style="margin-top:-8px">${audioStatus()}</p>
      <button class="btn btn-white" id="logout" type="button" style="color:var(--red)">Log out</button>
      <p class="app-ver" style="margin-top:22px">Mittenz v${esc(VERSION)}</p>`);
    social().bindProfile();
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
  document.addEventListener("contextmenu", (e) => { if (!e.target.closest("input, textarea")) e.preventDefault(); });
  ["gesturestart", "gesturechange"].forEach((ev) => document.addEventListener(ev, (e) => e.preventDefault()));
  document.addEventListener("dragstart", (e) => e.preventDefault());
  document.addEventListener("selectstart", (e) => { if (!e.target.closest || !e.target.closest("input, textarea")) e.preventDefault(); });

  window.addEventListener("hashchange", route);
  preloadMascots();
  (async function boot() {
    render('<div class="loading"><div class="spinner"></div></div>');
    await Promise.all([loadSession(), loadClipManifest()]);
    route();
  })();
})();
