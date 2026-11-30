/* Mittenz social: profile (username + picture), friends, study groups, feed with likes / comments / replies / @mentions.
   Loaded before app.js; app.js calls window.MITTENZ_SOCIAL(core) once and routes #/social/... to it. */
window.MITTENZ_SOCIAL = function (c) {
  "use strict";
  const { state, api, esc, $, $$, I, mascot, tabScreen, head, go, D, pbar, counts, gramCounts } = c;

  const ICON = {
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z"/></svg>',
    chat: '<svg viewBox="0 0 24 24"><path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7.5L7 19.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/></svg>',
    people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c0-3.6 3-5.5 6.5-5.5s6.5 1.9 6.5 5.5"/><path d="M16 5.3a3.4 3.4 0 0 1 0 6.4M18 14.8c2.2.6 3.5 2.3 3.5 5.2"/></svg>',
    camera: '<svg viewBox="0 0 24 24"><path d="M4 8h3l1.6-2.2h6.8L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.4"/></svg>',
  };
  const ICONS = ICON;

  /* ---------- small helpers ---------- */
  const avatar = (u, cls = "md") =>
    `<span class="avatar ${cls}">${u && u.avatar ? `<img src="${esc(u.avatar)}" alt="">` : `<img class="def" src="assets/mascot/Normal1.svg" alt="">`}</span>`;
  const ago = (t) => {
    const s = Math.max(0, Math.floor(Date.now() / 1000) - t);
    if (s < 60) return "now";
    if (s < 3600) return Math.floor(s / 60) + "m";
    if (s < 86400) return Math.floor(s / 3600) + "h";
    if (s < 86400 * 7) return Math.floor(s / 86400) + "d";
    return new Date(t * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };
  const rich = (t) => esc(t).replace(/@([a-z0-9_]{3,20})/gi, '<a class="mention" href="#/social/u/$1">@$1</a>').replace(/\n/g, "<br>");
  const uLink = (u) => `#/social/u/${encodeURIComponent(u.username)}`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const spinner = '<div class="soc-loading"><div class="spinner"></div></div>';
  const failed = (msg) => `<div class="soc-empty">${mascot("Decisive1", "md")}<p>${esc(msg || "Couldn't load this.")}</p><button class="btn btn-white" type="button" data-act="retry">Try again</button></div>`;
  let rid = 0; // bumped on every screen change so late answers from an old screen are ignored

  /* ---------- badge on the Social tab: friend requests + new mentions ---------- */
  let badge = 0;
  function applyBadge() {
    const t = $('.tab[data-tab="social"]');
    if (!t) return;
    let b = $(".badge", t);
    if (!badge) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("span"); b.className = "badge"; t.appendChild(b); }
    b.textContent = badge > 9 ? "9+" : String(badge);
  }
  async function refreshBadge() {
    try { const r = await api("/badge"); badge = (r.requests || 0) + (r.mentions || 0); sub = r; } catch {}
    applyBadge();
    const f = $('.soc-nav a[data-k="friends"] .dot'), m = $('.soc-nav a[data-k="mentions"] .dot');
    if (f) f.hidden = !(sub.requests > 0);
    if (m) m.hidden = !(sub.mentions > 0);
  }
  let sub = { requests: 0, mentions: 0 };

  /* ---------- screen shell ---------- */
  const NAV = [["", "Feed"], ["friends", "Friends"], ["groups", "Groups"], ["mentions", "Mentions"]];
  const nav = (active) => `<nav class="soc-nav">${NAV.map(([k, l]) => `<a href="#/social${k ? "/" + k : ""}" data-k="${k}" class="${active === k ? "on" : ""}">${l}${k === "friends" || k === "mentions" ? `<i class="dot" ${(k === "friends" ? sub.requests : sub.mentions) > 0 ? "" : "hidden"}></i>` : ""}</a>`).join("")}</nav>`;
  const shell = (active, inner) => tabScreen("social", `${head("Social")}${nav(active)}${inner}`);
  const sub_ = (title, back, eyebrow, inner) => tabScreen("social", `${head(title, back, eyebrow)}${inner}`);
  const soc = () => $("#soc");
  const toast = (msg) => {
    const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t);
    setTimeout(() => t.classList.add("out"), 1900); setTimeout(() => t.remove(), 2200);
  };
  const guard = async (fn) => { try { return await fn(); } catch (e) { toast(e.message || "Something went wrong"); return null; } };

  /* ---------- progress summary used by "Share my progress" and achievements ---------- */
  function topicRows() {
    return [...D.vocab.map((t) => ({ kind: "words", t, c: counts(t) })), ...D.grammar.map((t) => ({ kind: "grammar", t, c: gramCounts(t) }))];
  }
  function progressMeta() {
    const rows = topicRows();
    const known = rows.reduce((n, r) => n + r.c.known, 0), total = rows.reduce((n, r) => n + r.c.total, 0);
    const topics = rows.filter((r) => r.c.known + r.c.prog > 0).sort((a, b) => b.c.known - a.c.known || b.c.prog - a.c.prog).slice(0, 6)
      .map((r) => ({ name: r.t.name, icon: r.t.icon || "📘", known: r.c.known, prog: r.c.prog, total: r.c.total }));
    return { xp: state.progress.xp, streak: state.progress.streak, known, total, topics };
  }
  async function shareAchievement(kind, topic) {
    const total = kind === "words" ? topic.words.length : kind === "verbs" ? topic.verbs.length : topic.exercises.length;
    await api("/posts", { method: "POST", body: { kind: "achievement", body: "", meta: { kind, id: topic.id, name: topic.name, icon: topic.icon || "🏆", total } } });
  }

  /* ---------- posts ---------- */
  function attach(p) {
    const m = p.meta;
    if (!m) return "";
    if (p.kind === "achievement") return `<div class="ach"><span class="ach-ico">${esc(m.icon || "🏆")}</span><div><b>Topic complete!</b><span>${esc(m.name)} · ${m.kind === "grammar" ? "Grammar" : "Vocabulary"} · ${m.total}/${m.total}</span></div></div>`;
    if (p.kind === "progress") return `<div class="prog-card"><div class="chips"><span>⭐ ${m.xp} XP</span><span>🔥 ${plural(m.streak, "day")}</span><span>✓ ${m.known}/${m.total} known</span></div>
      ${(m.topics || []).map((t) => `<div class="mini-t"><span>${esc(t.icon)} ${esc(t.name)}</span>${pbar({ known: t.known, prog: t.prog, total: t.total })}</div>`).join("")}</div>`;
    return "";
  }
  const likeBtn = (type, id, n, on) => `<button class="act like ${on ? "on" : ""}" type="button" data-act="like" data-type="${type}" data-id="${esc(id)}" aria-pressed="${!!on}" aria-label="Like">${ICON.heart}<span>${n || ""}</span></button>`;
  function postCard(p, detail) {
    const mine = p.username.toLowerCase() === state.user.username.toLowerCase();
    return `<article class="post" data-post="${esc(p.id)}">
      <header><a class="who" href="${uLink(p)}">${avatar(p, "md")}<b>@${esc(p.username)}</b></a><span class="ago">${ago(p.created_at)}</span></header>
      ${p.body ? `<p class="post-body">${rich(p.body)}</p>` : ""}${attach(p)}
      <footer>${likeBtn("post", p.id, p.likes, p.liked)}<a class="act" href="#/social/p/${esc(p.id)}" aria-label="Comments">${ICON.chat}<span>${p.comments || ""}</span></a>
        ${mine ? `<button class="act del" type="button" data-act="del-post" data-id="${esc(p.id)}">Delete</button>` : ""}</footer></article>`;
  }

  async function feed() {
    const my = ++rid;
    shell("", `<div class="composer"><textarea id="postText" rows="2" maxlength="500" placeholder="Share something with your friends. Use @ to mention someone." aria-label="Write a post"></textarea>
      <div class="row2"><button class="btn btn-white" type="button" data-act="share-progress">Share my progress</button><button class="btn btn-blue" type="button" id="postBtn" data-act="post" disabled>Post</button></div></div>
      <div id="soc">${spinner}</div>`);
    refreshBadge();
    await loadFeed(my);
  }
  async function loadFeed(my) {
    try {
      const { posts } = await api("/feed");
      if (my !== rid || !soc()) return;
      soc().innerHTML = posts.length ? posts.map((p) => postCard(p)).join("")
        : `<div class="soc-empty">${mascot("Normal2", "md")}<p>No posts yet. Add friends to see how they are doing, or share your own progress!</p><a class="btn btn-green" href="#/social/friends">Find friends</a></div>`;
    } catch (e) { if (my === rid && soc()) soc().innerHTML = failed(e.message); }
  }

  /* ---------- one post + its comments (replies can be replied to, any depth) ---------- */
  let reply = null, curPost = null;
  function commentTree(list, postOwner) {
    const kids = {};
    list.forEach((cm) => (kids[cm.parent_id || ""] = kids[cm.parent_id || ""] || []).push(cm));
    const me = state.user.username.toLowerCase();
    const node = (cm, depth) => {
      const mine = cm.username.toLowerCase() === me, ch = kids[cm.id] || [];
      return `<div class="cm" id="cm-${esc(cm.id)}"><a href="${uLink(cm)}">${avatar(cm, "sm")}</a><div class="cm-main">
        <div class="cm-top"><a href="${uLink(cm)}"><b>@${esc(cm.username)}</b></a><span class="ago">${ago(cm.created_at)}</span></div>
        <p>${rich(cm.body)}</p>
        <div class="cm-acts">${likeBtn("comment", cm.id, cm.likes, cm.liked)}<button class="act" type="button" data-act="reply" data-id="${esc(cm.id)}" data-name="${esc(cm.username)}">Reply</button>
          ${mine || postOwner ? `<button class="act del" type="button" data-act="del-comment" data-id="${esc(cm.id)}">Delete</button>` : ""}</div>
        ${ch.length ? `<div class="cm-kids ${depth >= 2 ? "flat" : ""}">${ch.map((k) => node(k, depth + 1)).join("")}</div>` : ""}</div></div>`;
    };
    return (kids[""] || []).map((cm) => node(cm, 0)).join("") || '<p class="soc-note">No comments yet. Be the first!</p>';
  }
  const replyChip = () => reply ? `<div class="reply-chip">Replying to @${esc(reply.name)} <button type="button" data-act="cancel-reply" aria-label="Cancel reply">${I.close}</button></div>` : "";
  async function loadComments(my) {
    try {
      const { comments } = await api(`/posts/${curPost.id}/comments`);
      if (my !== rid || !$("#comments")) return;
      $("#comments").innerHTML = commentTree(comments, curPost.mine);
    } catch (e) { if (my === rid && $("#comments")) $("#comments").innerHTML = failed(e.message); }
  }
  async function postPage(id) {
    const my = ++rid; reply = null;
    sub_("Post", "#/social", "Social", `<div id="soc">${spinner}</div>`);
    try {
      const { post } = await api("/posts/" + encodeURIComponent(id));
      if (my !== rid) return;
      curPost = { id: post.id, mine: post.username.toLowerCase() === state.user.username.toLowerCase() };
      soc().innerHTML = `${postCard(post, true)}
        <form class="cm-form" id="cmForm"><div id="replyChip">${replyChip()}</div><div class="cm-row"><input id="cmText" maxlength="300" autocomplete="off" autocapitalize="off" placeholder="Add a comment..." aria-label="Add a comment"><button class="btn btn-blue" type="submit" id="cmBtn" disabled>Send</button></div></form>
        <div id="comments">${spinner}</div>`;
      await loadComments(my);
    } catch (e) { if (my === rid && soc()) soc().innerHTML = failed(e.status === 404 ? "This post isn't available." : e.message); }
  }

  /* ---------- friends ---------- */
  const relBtn = (u) => {
    const n = esc(u.username);
    if (u.relation === "friend") return '<span class="tag">Friends</span>';
    if (u.relation === "requested") return `<button class="btn btn-white sm" type="button" data-act="fr-cancel" data-name="${n}">Requested</button>`;
    if (u.relation === "incoming") return `<button class="btn btn-green sm" type="button" data-act="fr-accept" data-name="${n}">Accept</button>`;
    return `<button class="btn btn-blue sm" type="button" data-act="fr-add" data-name="${n}">Add</button>`;
  };
  const personRow = (u, right, sub) => `<div class="row"><a class="row-main" href="${uLink(u)}">${avatar(u, "md")}<span class="row-t"><b>@${esc(u.username)}</b>${sub ? `<small>${sub}</small>` : ""}</span></a>${right || ""}</div>`;
  async function friends() {
    const my = ++rid;
    shell("friends", `<label class="field"><input id="friendQ" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Find a friend by username" aria-label="Find a friend by username"></label>
      <div id="results"></div><div id="soc">${spinner}</div>`);
    refreshBadge();
    await loadFriends(my);
  }
  async function loadFriends(my) {
    try {
      const f = await api("/friends");
      if (my !== rid || !soc()) return;
      state.user.friendCount = f.friends.length;
      soc().innerHTML = `${f.incoming.length ? `<p class="section-label">Friend requests</p>${f.incoming.map((u) => personRow(u, `<span class="pair"><button class="btn btn-green sm" type="button" data-act="fr-accept" data-name="${esc(u.username)}">Accept</button><button class="btn btn-white sm" type="button" data-act="fr-decline" data-name="${esc(u.username)}" aria-label="Decline">${I.close}</button></span>`)).join("")}` : ""}
        <p class="section-label">Your friends (${f.friends.length})</p>
        ${f.friends.length ? f.friends.map((u) => personRow(u, ICON_CHEV, `🔥 ${u.streak} · ⭐ ${u.xp} XP`)).join("") : '<p class="soc-note">No friends yet. Search for a username above and tap Add.</p>'}
        ${f.outgoing.length ? `<p class="section-label">Waiting for an answer</p>${f.outgoing.map((u) => personRow(u, `<button class="btn btn-white sm" type="button" data-act="fr-cancel" data-name="${esc(u.username)}">Cancel</button>`)).join("")}` : ""}`;
      state.friendList = f.friends;
    } catch (e) { if (my === rid && soc()) soc().innerHTML = failed(e.message); }
  }
  const ICON_CHEV = `<span class="row-chev">${I.chev}</span>`;
  let searchTimer = null;
  function searchFriends() {
    clearTimeout(searchTimer);
    const q = ($("#friendQ") || {}).value || "";
    searchTimer = setTimeout(async () => {
      const box = $("#results"); if (!box) return;
      if (!q.trim()) { box.innerHTML = ""; return; }
      try {
        const { users } = await api("/users/search?q=" + encodeURIComponent(q.trim().replace(/^@/, "")));
        if (!$("#results") || ($("#friendQ") || {}).value !== q) return;
        box.innerHTML = `<p class="section-label">Results</p>${users.length ? users.map((u) => personRow(u, relBtn(u))).join("") : '<p class="soc-note">No one with that username.</p>'}`;
      } catch {}
    }, 250);
  }

  /* ---------- a person's page: their progress per topic ---------- */
  async function userPage(name) {
    const my = ++rid;
    sub_("@" + name, "#/social/friends", "Social", `<div id="soc">${spinner}</div>`);
    try {
      const u = await api("/u/" + encodeURIComponent(name));
      if (my !== rid) return;
      const self = u.relation === "self", fr = u.relation === "friend";
      const ids = (arr) => arr.map((x) => x.id);
      const sec = (title, list, get) => `<p class="section-label">${title}</p>${list.map((t) => { const cc = get(t); return `<div class="u-topic"><div class="u-topic-h"><span>${esc(t.icon || "📘")}</span><b>${esc(t.name)}</b></div>${pbar(cc)}</div>`; }).join("")}`;
      const tl = (xs, map) => { let known = 0, prog = 0; xs.forEach((id) => { const v = map[id] || 0; if (v === 2) known++; else if (v === 1) prog++; }); return { known, prog, total: xs.length }; };
      const action = self ? '<a class="btn btn-white" href="#/profile">Edit my profile</a>'
        : fr ? `<button class="btn btn-ghost" type="button" data-act="fr-remove" data-name="${esc(u.username)}">Remove friend</button>`
        : u.relation === "incoming" ? `<button class="btn btn-green" type="button" data-act="fr-accept" data-name="${esc(u.username)}" data-then="reload">Accept friend request</button>`
        : u.relation === "requested" ? `<button class="btn btn-white" type="button" data-act="fr-cancel" data-name="${esc(u.username)}" data-then="reload">Request sent. Tap to cancel</button>`
        : `<button class="btn btn-blue" type="button" data-act="fr-add" data-name="${esc(u.username)}" data-then="reload">Add friend</button>`;
      soc().innerHTML = `<div class="u-head">${avatar(u, "xl")}<h2>@${esc(u.username)}</h2><p class="muted">${plural(u.friendCount || 0, "friend")}</p>
        ${fr || self ? `<div class="chips"><span>⭐ ${u.xp} XP</span><span>🔥 ${plural(u.streak, "day")}</span></div>` : ""}</div>
        <div class="u-action">${action}</div>
        ${fr || self ? sec("Vocabulary", D.vocab, (t) => tl(ids(t.words), u.data.words)) + sec("Grammar", D.grammar, (t) => tl(ids(t.exercises), u.data.grammar)) + sec("Verbs", D.verbs, (t) => tl(ids(t.verbs), u.data.verbs || {}))
          : '<p class="soc-note center-text">Become friends to see how they are doing in each topic.</p>'}`;
    } catch (e) { if (my === rid && soc()) soc().innerHTML = failed(e.status === 404 ? "No one with that username." : e.message); }
  }

  /* ---------- study groups ---------- */
  async function groups() {
    const my = ++rid;
    shell("groups", `<div id="soc">${spinner}</div>`);
    refreshBadge();
    try {
      const [{ groups: gs }, f] = await Promise.all([api("/groups"), api("/friends")]);
      if (my !== rid || !soc()) return;
      state.friendList = f.friends;
      soc().innerHTML = `<button class="btn btn-blue" type="button" data-act="new-group">New study group</button>
        <form class="gform" id="gform" hidden><label class="field"><input id="gname" maxlength="40" autocomplete="off" placeholder="Group name" aria-label="Group name"></label>
          ${f.friends.length ? `<p class="soc-note">Add friends:</p><div class="pills">${f.friends.map((u) => `<button class="pill" type="button" data-act="pick" data-name="${esc(u.username)}" aria-pressed="false">@${esc(u.username)}</button>`).join("")}</div>` : '<p class="soc-note">Add some friends first to invite them.</p>'}
          <button class="btn btn-green" type="submit">Create group</button></form>
        <p class="section-label" style="margin-top:22px">Your groups</p>
        ${gs.length ? gs.map((g) => `<a class="row row-link" href="#/social/g/${esc(g.id)}"><span class="g-ico">${ICON.people}</span><span class="row-t"><b>${esc(g.name)}</b><small>${plural(g.members, "member")}</small></span>${ICON_CHEV}</a>`).join("") : '<p class="soc-note">No groups yet. Create one to study together and compare progress.</p>'}`;
    } catch (e) { if (my === rid && soc()) soc().innerHTML = failed(e.message); }
  }
  async function groupPage(id) {
    const my = ++rid;
    sub_("Group", "#/social/groups", "Social · Groups", `<div id="soc">${spinner}</div>`);
    try {
      const [g, f] = await Promise.all([api("/groups/" + encodeURIComponent(id)), api("/friends")]);
      if (my !== rid || !soc()) return;
      const inGroup = new Set(g.members.map((m) => m.username.toLowerCase()));
      const addable = f.friends.filter((u) => !inGroup.has(u.username.toLowerCase()));
      $(".page-titles h1").textContent = g.name;
      soc().innerHTML = `<p class="section-label">Members (${g.members.length}) · most words known first</p>
        ${g.members.map((m, i) => personRow(m, g.iAmOwner && !m.me ? `<button class="btn btn-white sm" type="button" data-act="g-kick" data-id="${esc(g.id)}" data-name="${esc(m.username)}" aria-label="Remove">${I.close}</button>` : ICON_CHEV,
          `${i + 1}. ✓ ${m.known} known · ⭐ ${m.xp} · 🔥 ${m.streak}${m.owner ? " · owner" : ""}${m.me ? " · you" : ""}`)).join("")}
        ${addable.length ? `<p class="section-label" style="margin-top:22px">Add a friend</p><div class="pills">${addable.map((u) => `<button class="pill" type="button" data-act="g-add" data-id="${esc(g.id)}" data-name="${esc(u.username)}">+ @${esc(u.username)}</button>`).join("")}</div>` : ""}
        <button class="btn btn-ghost" type="button" data-act="g-leave" data-id="${esc(g.id)}" style="margin-top:26px">Leave group</button>`;
    } catch (e) { if (my === rid && soc()) soc().innerHTML = failed(e.status === 404 ? "You're not in this group." : e.message); }
  }

  /* ---------- mentions ---------- */
  async function mentions() {
    const my = ++rid;
    shell("mentions", `<div id="soc">${spinner}</div>`);
    try {
      const { mentions: list } = await api("/activity");
      if (my !== rid || !soc()) return;
      soc().innerHTML = list.length ? list.map((m) => `<a class="row row-link ${m.seen ? "" : "new"}" href="#/social/p/${esc(m.post_id)}">${avatar(m, "md")}<span class="row-t"><b>@${esc(m.username)} mentioned you</b><small>${esc(m.snippet)} · ${ago(m.created_at)}</small></span>${ICON_CHEV}</a>`).join("")
        : `<div class="soc-empty">${mascot("Normal2", "md")}<p>Nothing yet. When a friend mentions you with @${esc(state.user.username)}, it shows up here.</p></div>`;
      if (list.some((m) => !m.seen)) { await api("/activity/seen", { method: "POST" }).catch(() => {}); refreshBadge(); }
    } catch (e) { if (my === rid && soc()) soc().innerHTML = failed(e.message); }
  }

  /* ---------- router ---------- */
  let lastRoute = [];
  function route(parts) {
    lastRoute = parts;
    const [a, b] = parts;
    if (!a) return feed();
    if (a === "friends") return friends();
    if (a === "groups") return groups();
    if (a === "g" && b) return groupPage(b);
    if (a === "u" && b) return userPage(b);
    if (a === "p" && b) return postPage(b);
    if (a === "mentions") return mentions();
    go("social", true);
  }
  const reload = () => route(lastRoute);

  /* ---------- profile tab: username + picture ---------- */
  function profileHeader() {
    const u = state.user, n = u.friendCount || 0;
    return `<div class="me-head"><button class="avatar-btn" type="button" id="avatarBtn" aria-label="Change profile picture">${avatar(u, "xl")}<span class="cam">${ICON.camera}</span></button>
      <input id="avatarFile" type="file" accept="image/*" hidden>
      <h3 id="meName">@${esc(u.username || "")}</h3>
      <a class="muted friend-count" id="meFriends" href="#/social/friends">${plural(n, "friend")}</a>
      <button class="link-btn" type="button" id="avatarRm" ${u.avatar ? "" : "hidden"}>Remove picture</button></div>
      <p class="section-label">Username</p>
      <form class="handle-form" id="handleForm"><label class="field"><input id="handle" name="handle" data-1p-ignore data-lpignore="true" data-form-type="other" value="${esc(u.username || "")}" maxlength="20" autocomplete="nickname" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Your @name"></label>
        <button class="btn btn-blue" id="handleSave" type="submit" disabled>Save</button></form>
      <p class="note" id="handleMsg">Letters, numbers and _ (3 to 20). Friends find you with it.</p>`;
  }
  async function toAvatar(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const s = Math.min(img.width, img.height), cv = document.createElement("canvas");
      cv.width = cv.height = 192;
      cv.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 192, 192);
      let q = 0.86, d = cv.toDataURL("image/jpeg", q);
      while (d.length > 55000 && q > 0.3) { q -= 0.1; d = cv.toDataURL("image/jpeg", q); }
      return d;
    } finally { URL.revokeObjectURL(url); }
  }
  const setAvatarEverywhere = () => {
    const b = $("#avatarBtn"); if (b) b.querySelector(".avatar").outerHTML = avatar(state.user, "xl");
    const r = $("#avatarRm"); if (r) r.hidden = !state.user.avatar;
  };
  async function bindProfile() {
    const inp = $("#handle"), save = $("#handleSave"), msg = $("#handleMsg");
    if (!inp) return;
    const base = msg.textContent;
    inp.addEventListener("input", () => { save.disabled = inp.value.trim() === state.user.username || !/^[a-z0-9_]{3,20}$/i.test(inp.value.trim()); msg.textContent = base; msg.style.color = ""; });
    $("#handleForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (save.disabled) return;
      save.disabled = true;
      try {
        const r = await api("/profile", { method: "PUT", body: { username: inp.value.trim() } });
        state.user.username = r.profile.username; $("#meName").textContent = "@" + r.profile.username;
        msg.textContent = "Saved!"; msg.style.color = "var(--green-t)";
      } catch (ex) { msg.textContent = ex.message; msg.style.color = "var(--red-t)"; save.disabled = false; }
    });
    $("#avatarBtn").addEventListener("click", () => $("#avatarFile").click());
    $("#avatarFile").addEventListener("change", async (e) => {
      const f = e.target.files && e.target.files[0]; e.target.value = "";
      if (!f) return;
      try {
        const data = await toAvatar(f);
        const r = await api("/profile", { method: "PUT", body: { avatar: data } });
        state.user.avatar = r.profile.avatar; setAvatarEverywhere(); toast("Picture updated");
      } catch (ex) { toast(ex.message && !ex.network ? ex.message : "Couldn't use that picture"); }
    });
    $("#avatarRm").addEventListener("click", async () => {
      try { await api("/profile", { method: "PUT", body: { avatar: null } }); state.user.avatar = null; setAvatarEverywhere(); } catch (ex) { toast(ex.message); }
    });
    try { // refresh the friend count
      const me = (await api("/me")).user; Object.assign(state.user, me);
      const fc = $("#meFriends"); if (fc) fc.textContent = plural(me.friendCount || 0, "friend");
    } catch {}
  }

  /* ---------- clicks and typing ---------- */
  const ACTS = {
    async retry() { reload(); },
    async post() {
      const t = $("#postText"), b = $("#postBtn"); if (!t || !t.value.trim()) return;
      b.disabled = true;
      const r = await guard(() => api("/posts", { method: "POST", body: { kind: "text", body: t.value } }));
      if (r) { t.value = ""; $("#postBtn").disabled = true; await loadFeed(rid); } else b.disabled = false;
    },
    async "share-progress"() {
      const t = $("#postText");
      const r = await guard(() => api("/posts", { method: "POST", body: { kind: "progress", body: t ? t.value : "", meta: progressMeta() } }));
      if (r) { if (t) t.value = ""; if ($("#postBtn")) $("#postBtn").disabled = true; toast("Progress shared!"); await loadFeed(rid); }
    },
    async "del-post"(el) {
      if (!confirm("Delete this post?")) return;
      const r = await guard(() => api("/posts/delete", { method: "POST", body: { id: el.dataset.id } }));
      if (r) { if (lastRoute[0] === "p") go("social"); else reload(); }
    },
    async like(el) {
      const r = await guard(() => api("/like", { method: "POST", body: { type: el.dataset.type, id: el.dataset.id } }));
      if (!r) return;
      el.classList.toggle("on", r.liked); el.setAttribute("aria-pressed", String(r.liked)); el.querySelector("span").textContent = r.count || "";
      el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
    },
    async reply(el) {
      reply = { id: el.dataset.id, name: el.dataset.name };
      $("#replyChip").innerHTML = replyChip();
      const inp = $("#cmText"); inp.value = `@${reply.name} `; inp.focus(); $("#cmBtn").disabled = false;
      inp.scrollIntoView({ block: "center", behavior: "smooth" });
    },
    async "cancel-reply"() { reply = null; $("#replyChip").innerHTML = ""; const i = $("#cmText"); if (i && /^@\w+ $/.test(i.value)) { i.value = ""; $("#cmBtn").disabled = true; } },
    async "del-comment"(el) {
      if (!confirm("Delete this comment and its replies?")) return;
      const r = await guard(() => api("/comments/delete", { method: "POST", body: { id: el.dataset.id } }));
      if (r) loadComments(rid);
    },
    async "fr-add"(el) { const r = await guard(() => api("/friends/request", { method: "POST", body: { username: el.dataset.name } })); if (r) after(el, r.relation === "friend" ? "You are now friends!" : "Request sent"); },
    async "fr-accept"(el) { const r = await guard(() => api("/friends/accept", { method: "POST", body: { username: el.dataset.name } })); if (r) after(el, "You are now friends!"); },
    async "fr-decline"(el) { const r = await guard(() => api("/friends/decline", { method: "POST", body: { username: el.dataset.name } })); if (r) after(el); },
    async "fr-cancel"(el) { const r = await guard(() => api("/friends/decline", { method: "POST", body: { username: el.dataset.name } })); if (r) after(el); },
    async "fr-remove"(el) {
      if (!confirm(`Remove @${el.dataset.name} from your friends?`)) return;
      const r = await guard(() => api("/friends/remove", { method: "POST", body: { username: el.dataset.name } }));
      if (r) { toast("Friend removed"); reload(); }
    },
    async "new-group"() { const f = $("#gform"); f.hidden = !f.hidden; if (!f.hidden) $("#gname").focus(); },
    async pick(el) { el.setAttribute("aria-pressed", String(el.getAttribute("aria-pressed") !== "true")); },
    async "g-add"(el) { const r = await guard(() => api("/groups/add", { method: "POST", body: { id: el.dataset.id, username: el.dataset.name } })); if (r) reload(); },
    async "g-kick"(el) { if (!confirm(`Remove @${el.dataset.name} from this group?`)) return; const r = await guard(() => api("/groups/remove", { method: "POST", body: { id: el.dataset.id, username: el.dataset.name } })); if (r) reload(); },
    async "g-leave"(el) { if (!confirm("Leave this group?")) return; const r = await guard(() => api("/groups/remove", { method: "POST", body: { id: el.dataset.id } })); if (r) go("social/groups"); },
  };
  async function after(el, msg) { // friend actions: refresh whichever screen we are on
    if (msg) toast(msg);
    refreshBadge();
    if (lastRoute[0] === "friends") { await loadFriends(rid); searchFriends(); } else reload();
  }
  document.addEventListener("click", (e) => {
    const el = e.target.closest && e.target.closest("[data-act]");
    if (!el || el.disabled || !ACTS[el.dataset.act] || !$("#app").contains(el)) return;
    ACTS[el.dataset.act](el);
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "postText") { const b = $("#postBtn"); if (b) b.disabled = !e.target.value.trim(); }
    else if (e.target.id === "cmText") { const b = $("#cmBtn"); if (b) b.disabled = !e.target.value.trim(); }
    else if (e.target.id === "friendQ") searchFriends();
  });
  document.addEventListener("submit", async (e) => {
    if (e.target.id === "cmForm") {
      e.preventDefault();
      const i = $("#cmText"), b = $("#cmBtn"); if (!i || !i.value.trim() || !curPost) return;
      b.disabled = true;
      const r = await guard(() => api("/comments", { method: "POST", body: { post_id: curPost.id, parent_id: reply ? reply.id : undefined, body: i.value } }));
      if (r) { i.value = ""; reply = null; $("#replyChip").innerHTML = ""; await loadComments(rid); } else b.disabled = false;
    } else if (e.target.id === "gform") {
      e.preventDefault();
      const name = $("#gname").value.trim(); if (!name) { $("#gname").focus(); return; }
      const members = $$('#gform .pill[aria-pressed="true"]').map((p) => p.dataset.name);
      const r = await guard(() => api("/groups", { method: "POST", body: { name, members } }));
      if (r) go("social/g/" + r.id);
    }
  });

  return { route, refreshBadge, badgeCount: () => badge, profileHeader, bindProfile, shareAchievement };
};
