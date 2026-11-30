// Social features: usernames + avatars, friends, study groups, feed posts, comments (nested replies), likes, @mentions.

const now = () => Math.floor(Date.now() / 1000);
const UNAME = /^[a-z0-9_]{3,20}$/i;
const AVATAR = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_GROUP = 30;

const rows = async (stmt) => (await stmt.all()).results || [];
const stOf = (s) => (!s ? 0 : s.st != null ? s.st : s.last === true ? 1 : 0);

export async function ensureProfile(env, user) {
  let p = await env.DB.prepare("SELECT username, avatar FROM profiles WHERE user_id = ?").bind(user.id).first();
  if (p) return p;
  let base = (user.email.split("@")[0] || "user").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 14);
  if (base.length < 3) base = (base + "user").slice(0, 8);
  for (let i = 0; i < 12; i++) {
    const name = i === 0 ? base : base + Math.floor(Math.random() * 9000 + 100);
    try {
      await env.DB.prepare("INSERT INTO profiles (user_id, username, created_at) VALUES (?, ?, ?)").bind(user.id, name, now()).run();
      return { username: name, avatar: null };
    } catch (e) {
      if (!String(e).includes("UNIQUE")) throw e;
      const again = await env.DB.prepare("SELECT username, avatar FROM profiles WHERE user_id = ?").bind(user.id).first();
      if (again) return again;
    }
  }
  throw new Error("could not create a username");
}

const byName = (env, name) =>
  typeof name === "string" && UNAME.test(name)
    ? env.DB.prepare("SELECT user_id AS id, username, avatar FROM profiles WHERE username = ?").bind(name).first()
    : Promise.resolve(null);

const areFriends = async (env, a, b) =>
  a === b || !!(await env.DB.prepare("SELECT 1 AS x FROM friends WHERE user_id = ? AND friend_id = ?").bind(a, b).first());

async function relation(env, me, other) {
  if (me === other) return "self";
  if (await areFriends(env, me, other)) return "friend";
  if (await env.DB.prepare("SELECT 1 AS x FROM friend_requests WHERE from_id = ? AND to_id = ?").bind(me, other).first()) return "requested";
  if (await env.DB.prepare("SELECT 1 AS x FROM friend_requests WHERE from_id = ? AND to_id = ?").bind(other, me).first()) return "incoming";
  return "none";
}

function compact(dataStr) {
  let d = {};
  try { d = JSON.parse(dataStr || "{}"); } catch {}
  const out = { language: d.language || null, words: {}, grammar: {}, verbs: {} };
  for (const k of ["words", "grammar", "verbs"]) for (const [id, s] of Object.entries(d[k] || {})) { const v = stOf(s); if (v > 0) out[k][id] = v; }
  return out;
}
const knownCount = (c) => Object.values(c.words).filter((v) => v === 2).length + Object.values(c.grammar).filter((v) => v === 2).length + Object.values(c.verbs).filter((v) => v === 2).length;

const cleanBody = (s, max) => (typeof s === "string" ? s.replace(/\r/g, "").trim().slice(0, max) : "");

async function addMentions(env, author, post, commentId, body) {
  const names = [...new Set((body.match(/@([a-z0-9_]{3,20})/gi) || []).map((m) => m.slice(1).toLowerCase()))].slice(0, 8);
  for (const n of names) {
    const t = await byName(env, n);
    if (!t || t.id === author) continue;
    if (!(await areFriends(env, post.user_id, t.id))) continue; // they must be able to see the post
    await env.DB.prepare("INSERT INTO mentions (user_id, from_id, post_id, comment_id, snippet, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(t.id, author, post.id, commentId, body.slice(0, 120), now()).run();
  }
}

const POST_SQL = `SELECT p.id, p.kind, p.body, p.meta, p.created_at, pr.username, pr.avatar,
  (SELECT COUNT(*) FROM likes l WHERE l.target_type = 'post' AND l.target_id = p.id) AS likes,
  (SELECT COUNT(*) FROM likes l WHERE l.target_type = 'post' AND l.target_id = p.id AND l.user_id = ?1) AS liked,
  (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comments
  FROM posts p JOIN profiles pr ON pr.user_id = p.user_id`;
const fmtPost = (r) => ({ ...r, liked: !!r.liked, meta: r.meta ? JSON.parse(r.meta) : null });

async function visiblePost(env, me, id) {
  const p = await env.DB.prepare("SELECT id, user_id FROM posts WHERE id = ?").bind(String(id || "")).first();
  return p && (await areFriends(env, me, p.user_id)) ? p : null;
}

export async function social({ request, env, user, pathname, url, json, readJson }) {
  const me = user.id, GET = request.method === "GET", POST = request.method === "POST";
  const err = (m, s = 400) => json(request, { error: m }, s);
  const body = POST || request.method === "PUT" ? await readJson(request) : null;
  const B = body || {};

  /* ----- profile ----- */
  if (pathname === "/profile" && request.method === "PUT") {
    await ensureProfile(env, user);
    if ("username" in B) {
      const name = typeof B.username === "string" ? B.username.trim() : "";
      if (!UNAME.test(name)) return err("Username: 3-20 letters, numbers or _");
      try { await env.DB.prepare("UPDATE profiles SET username = ? WHERE user_id = ?").bind(name, me).run(); }
      catch (e) { if (String(e).includes("UNIQUE")) return err("That username is taken", 409); throw e; }
    }
    if ("avatar" in B) {
      if (B.avatar !== null && !(typeof B.avatar === "string" && B.avatar.length <= 60000 && AVATAR.test(B.avatar))) return err("Invalid picture");
      await env.DB.prepare("UPDATE profiles SET avatar = ? WHERE user_id = ?").bind(B.avatar, me).run();
    }
    return json(request, { profile: await ensureProfile(env, user) });
  }

  /* ----- people ----- */
  if (pathname === "/users/search" && GET) {
    const q = (url.searchParams.get("q") || "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20);
    if (!q) return json(request, { users: [] });
    const found = await rows(env.DB.prepare("SELECT user_id AS id, username, avatar FROM profiles WHERE username LIKE ? AND user_id != ? ORDER BY username LIMIT 10").bind(q + "%", me));
    const users = [];
    for (const u of found) users.push({ username: u.username, avatar: u.avatar, relation: await relation(env, me, u.id) });
    return json(request, { users });
  }

  if (pathname.startsWith("/u/") && GET) {
    const t = await byName(env, decodeURIComponent(pathname.slice(3)));
    if (!t) return err("No such user", 404);
    const rel = await relation(env, me, t.id);
    const fc = await env.DB.prepare("SELECT COUNT(*) AS n FROM friends WHERE user_id = ?").bind(t.id).first();
    const out = { username: t.username, avatar: t.avatar, relation: rel, friendCount: fc.n };
    if (rel === "self" || rel === "friend") {
      const pr = await env.DB.prepare("SELECT xp, streak, last_active, data FROM progress WHERE user_id = ?").bind(t.id).first();
      Object.assign(out, { xp: pr?.xp || 0, streak: pr?.streak || 0, lastActive: pr?.last_active || null, data: compact(pr?.data) });
    }
    return json(request, out);
  }

  /* ----- friends ----- */
  if (pathname === "/friends" && GET) {
    const friends = await rows(env.DB.prepare(`SELECT p.username, p.avatar, COALESCE(r.xp, 0) AS xp, COALESCE(r.streak, 0) AS streak, r.last_active AS lastActive
      FROM friends f JOIN profiles p ON p.user_id = f.friend_id LEFT JOIN progress r ON r.user_id = f.friend_id WHERE f.user_id = ? ORDER BY p.username`).bind(me));
    const incoming = await rows(env.DB.prepare("SELECT p.username, p.avatar FROM friend_requests q JOIN profiles p ON p.user_id = q.from_id WHERE q.to_id = ? ORDER BY q.created_at DESC").bind(me));
    const outgoing = await rows(env.DB.prepare("SELECT p.username, p.avatar FROM friend_requests q JOIN profiles p ON p.user_id = q.to_id WHERE q.from_id = ? ORDER BY q.created_at DESC").bind(me));
    return json(request, { friends, incoming, outgoing });
  }
  const befriend = (a, b) => env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?)").bind(a, b, now()),
    env.DB.prepare("INSERT OR IGNORE INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?)").bind(b, a, now()),
    env.DB.prepare("DELETE FROM friend_requests WHERE (from_id = ?1 AND to_id = ?2) OR (from_id = ?2 AND to_id = ?1)").bind(a, b),
  ]);
  if (pathname === "/friends/request" && POST) {
    const t = await byName(env, B.username);
    if (!t) return err("No one with that username", 404);
    if (t.id === me) return err("That's you!");
    const rel = await relation(env, me, t.id);
    if (rel === "friend") return json(request, { relation: "friend" });
    if (rel === "incoming") { await befriend(me, t.id); return json(request, { relation: "friend" }); }
    await env.DB.prepare("INSERT OR IGNORE INTO friend_requests (from_id, to_id, created_at) VALUES (?, ?, ?)").bind(me, t.id, now()).run();
    return json(request, { relation: "requested" });
  }
  if (pathname === "/friends/accept" && POST) {
    const t = await byName(env, B.username);
    if (!t) return err("No such user", 404);
    if (!(await env.DB.prepare("SELECT 1 AS x FROM friend_requests WHERE from_id = ? AND to_id = ?").bind(t.id, me).first())) return err("No request from that user", 404);
    await befriend(me, t.id);
    return json(request, { relation: "friend" });
  }
  if (pathname === "/friends/decline" && POST) { // declines an incoming request or cancels one you sent
    const t = await byName(env, B.username);
    if (t) await env.DB.prepare("DELETE FROM friend_requests WHERE (from_id = ?1 AND to_id = ?2) OR (from_id = ?2 AND to_id = ?1)").bind(me, t.id).run();
    return json(request, { relation: "none" });
  }
  if (pathname === "/friends/remove" && POST) {
    const t = await byName(env, B.username);
    if (t) await env.DB.prepare("DELETE FROM friends WHERE (user_id = ?1 AND friend_id = ?2) OR (user_id = ?2 AND friend_id = ?1)").bind(me, t.id).run();
    return json(request, { relation: "none" });
  }

  /* ----- study groups ----- */
  const memberOf = (gid) => env.DB.prepare("SELECT 1 AS x FROM group_members WHERE group_id = ? AND user_id = ?").bind(String(gid || ""), me).first();
  if (pathname === "/groups" && GET) {
    const gs = await rows(env.DB.prepare(`SELECT g.id, g.name, (SELECT COUNT(*) FROM group_members m WHERE m.group_id = g.id) AS members
      FROM groups g JOIN group_members gm ON gm.group_id = g.id WHERE gm.user_id = ? ORDER BY g.created_at DESC`).bind(me));
    return json(request, { groups: gs });
  }
  if (pathname === "/groups" && POST) {
    const name = cleanBody(B.name, 40);
    if (!name) return err("Give the group a name");
    const mine = await env.DB.prepare("SELECT COUNT(*) AS n FROM group_members WHERE user_id = ?").bind(me).first();
    if (mine.n >= 20) return err("You're in too many groups");
    const ids = [];
    for (const n of (Array.isArray(B.members) ? B.members : []).slice(0, MAX_GROUP - 1)) {
      const t = await byName(env, n);
      if (t && t.id !== me && (await areFriends(env, me, t.id)) && !ids.includes(t.id)) ids.push(t.id);
    }
    const id = crypto.randomUUID();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO groups (id, name, owner_id, created_at) VALUES (?, ?, ?, ?)").bind(id, name, me, now()),
      ...[me, ...ids].map((u) => env.DB.prepare("INSERT INTO group_members (group_id, user_id, created_at) VALUES (?, ?, ?)").bind(id, u, now())),
    ]);
    return json(request, { id }, 201);
  }
  if (pathname.startsWith("/groups/") && GET) {
    const id = pathname.slice(8);
    if (!(await memberOf(id))) return err("No such group", 404);
    const g = await env.DB.prepare("SELECT id, name, owner_id FROM groups WHERE id = ?").bind(id).first();
    const ms = await rows(env.DB.prepare(`SELECT p.username, p.avatar, gm.user_id AS uid, COALESCE(r.xp, 0) AS xp, COALESCE(r.streak, 0) AS streak, r.last_active AS lastActive, r.data AS data
      FROM group_members gm JOIN profiles p ON p.user_id = gm.user_id LEFT JOIN progress r ON r.user_id = gm.user_id WHERE gm.group_id = ?`).bind(id));
    const members = ms.map((m) => ({ username: m.username, avatar: m.avatar, xp: m.xp, streak: m.streak, lastActive: m.lastActive, known: knownCount(compact(m.data)), owner: m.uid === g.owner_id, me: m.uid === me }))
      .sort((a, b) => b.known - a.known || b.xp - a.xp);
    return json(request, { id: g.id, name: g.name, iAmOwner: g.owner_id === me, members });
  }
  if (pathname === "/groups/add" && POST) {
    if (!(await memberOf(B.id))) return err("No such group", 404);
    const t = await byName(env, B.username);
    if (!t || !(await areFriends(env, me, t.id)) || t.id === me) return err("You can only add your friends");
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM group_members WHERE group_id = ?").bind(B.id).first();
    if (n.n >= MAX_GROUP) return err("This group is full");
    await env.DB.prepare("INSERT OR IGNORE INTO group_members (group_id, user_id, created_at) VALUES (?, ?, ?)").bind(B.id, t.id, now()).run();
    return json(request, { ok: true });
  }
  if (pathname === "/groups/remove" && POST) { // leave (no username) or, as the owner, remove someone
    if (!(await memberOf(B.id))) return err("No such group", 404);
    const g = await env.DB.prepare("SELECT owner_id FROM groups WHERE id = ?").bind(B.id).first();
    let target = me;
    if (B.username) {
      const t = await byName(env, B.username);
      if (!t) return err("No such user", 404);
      if (t.id !== me && g.owner_id !== me) return err("Only the group owner can remove people", 403);
      target = t.id;
    }
    await env.DB.prepare("DELETE FROM group_members WHERE group_id = ? AND user_id = ?").bind(B.id, target).run();
    const next = await env.DB.prepare("SELECT user_id FROM group_members WHERE group_id = ? ORDER BY created_at LIMIT 1").bind(B.id).first();
    if (!next) await env.DB.prepare("DELETE FROM groups WHERE id = ?").bind(B.id).run();
    else if (g.owner_id === target) await env.DB.prepare("UPDATE groups SET owner_id = ? WHERE id = ?").bind(next.user_id, B.id).run();
    return json(request, { ok: true });
  }

  /* ----- feed, posts ----- */
  if (pathname === "/feed" && GET) {
    const list = await rows(env.DB.prepare(`${POST_SQL} WHERE (p.user_id = ?1 OR p.user_id IN (SELECT friend_id FROM friends WHERE user_id = ?1)) ORDER BY p.created_at DESC, p.rowid DESC LIMIT 60`).bind(me));
    return json(request, { posts: list.map(fmtPost) });
  }
  if (pathname.startsWith("/posts/") && GET && !pathname.endsWith("/comments")) {
    const id = pathname.slice(7);
    if (!(await visiblePost(env, me, id))) return err("No such post", 404);
    const r = await env.DB.prepare(`${POST_SQL} WHERE p.id = ?2`).bind(me, id).first();
    return json(request, { post: fmtPost(r) });
  }
  if (pathname === "/posts" && POST) {
    const kind = ["text", "progress", "achievement"].includes(B.kind) ? B.kind : "text";
    const text = cleanBody(B.body, 500);
    const metaStr = B.meta == null ? null : JSON.stringify(B.meta);
    if (metaStr && metaStr.length > 3000) return err("Too much data");
    if (kind === "text" && !text) return err("Write something first");
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO posts (id, user_id, kind, body, meta, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, me, kind, text, kind === "text" ? null : metaStr, now()).run();
    await addMentions(env, me, { id, user_id: me }, null, text);
    return json(request, { id }, 201);
  }
  if (pathname === "/posts/delete" && POST) {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM likes WHERE target_type = 'comment' AND target_id IN (SELECT c.id FROM comments c JOIN posts p ON p.id = c.post_id WHERE p.id = ?1 AND p.user_id = ?2)").bind(String(B.id || ""), me),
      env.DB.prepare("DELETE FROM likes WHERE target_type = 'post' AND target_id = ?1 AND EXISTS (SELECT 1 FROM posts WHERE id = ?1 AND user_id = ?2)").bind(String(B.id || ""), me),
      env.DB.prepare("DELETE FROM posts WHERE id = ? AND user_id = ?").bind(String(B.id || ""), me),
    ]);
    return json(request, { ok: true });
  }

  /* ----- comments (replies to replies, any depth) ----- */
  if (pathname.startsWith("/posts/") && pathname.endsWith("/comments") && GET) {
    const id = pathname.slice(7, -9);
    if (!(await visiblePost(env, me, id))) return err("No such post", 404);
    const list = await rows(env.DB.prepare(`SELECT c.id, c.parent_id, c.body, c.created_at, pr.username, pr.avatar,
      (SELECT COUNT(*) FROM likes l WHERE l.target_type = 'comment' AND l.target_id = c.id) AS likes,
      (SELECT COUNT(*) FROM likes l WHERE l.target_type = 'comment' AND l.target_id = c.id AND l.user_id = ?1) AS liked
      FROM comments c JOIN profiles pr ON pr.user_id = c.user_id WHERE c.post_id = ?2 ORDER BY c.created_at, c.rowid LIMIT 500`).bind(me, id));
    return json(request, { comments: list.map((c) => ({ ...c, liked: !!c.liked })) });
  }
  if (pathname === "/comments" && POST) {
    const post = await visiblePost(env, me, B.post_id);
    if (!post) return err("No such post", 404);
    const text = cleanBody(B.body, 300);
    if (!text) return err("Write something first");
    let parent = null;
    if (B.parent_id) {
      parent = await env.DB.prepare("SELECT id FROM comments WHERE id = ? AND post_id = ?").bind(String(B.parent_id), post.id).first();
      if (!parent) return err("That comment is gone", 404);
    }
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO comments (id, post_id, parent_id, user_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, post.id, parent ? parent.id : null, me, text, now()).run();
    await addMentions(env, me, post, id, text);
    return json(request, { id }, 201);
  }
  if (pathname === "/comments/delete" && POST) {
    const c = await env.DB.prepare("SELECT c.id, c.user_id, p.user_id AS post_owner FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.id = ?").bind(String(B.id || "")).first();
    if (!c || (c.user_id !== me && c.post_owner !== me)) return err("Not allowed", 403);
    const tree = "WITH RECURSIVE d(id) AS (SELECT ?1 UNION SELECT c.id FROM comments c JOIN d ON c.parent_id = d.id)";
    await env.DB.batch([
      env.DB.prepare(`${tree} DELETE FROM likes WHERE target_type = 'comment' AND target_id IN (SELECT id FROM d)`).bind(c.id),
      env.DB.prepare(`${tree} DELETE FROM comments WHERE id IN (SELECT id FROM d)`).bind(c.id),
    ]);
    return json(request, { ok: true });
  }

  /* ----- likes ----- */
  if (pathname === "/like" && POST) {
    const type = B.type === "comment" ? "comment" : "post";
    let postId = String(B.id || "");
    if (type === "comment") {
      const c = await env.DB.prepare("SELECT post_id FROM comments WHERE id = ?").bind(postId).first();
      if (!c) return err("Not found", 404);
      postId = c.post_id;
    }
    if (!(await visiblePost(env, me, postId))) return err("Not found", 404);
    const tid = String(B.id);
    const had = await env.DB.prepare("SELECT 1 AS x FROM likes WHERE target_type = ? AND target_id = ? AND user_id = ?").bind(type, tid, me).first();
    if (had) await env.DB.prepare("DELETE FROM likes WHERE target_type = ? AND target_id = ? AND user_id = ?").bind(type, tid, me).run();
    else await env.DB.prepare("INSERT INTO likes (target_type, target_id, user_id, created_at) VALUES (?, ?, ?, ?)").bind(type, tid, me, now()).run();
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM likes WHERE target_type = ? AND target_id = ?").bind(type, tid).first();
    return json(request, { liked: !had, count: n.n });
  }

  /* ----- mentions / badge ----- */
  if (pathname === "/activity" && GET) {
    const list = await rows(env.DB.prepare(`SELECT m.id, m.post_id, m.comment_id, m.snippet, m.created_at, m.seen, p.username, p.avatar
      FROM mentions m JOIN profiles p ON p.user_id = m.from_id WHERE m.user_id = ? ORDER BY m.created_at DESC LIMIT 30`).bind(me));
    return json(request, { mentions: list.map((m) => ({ ...m, seen: !!m.seen })) });
  }
  if (pathname === "/activity/seen" && POST) {
    await env.DB.prepare("UPDATE mentions SET seen = 1 WHERE user_id = ?").bind(me).run();
    return json(request, { ok: true });
  }
  if (pathname === "/badge" && GET) {
    const r = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM friend_requests WHERE to_id = ?1) AS requests, (SELECT COUNT(*) FROM mentions WHERE user_id = ?1 AND seen = 0) AS mentions").bind(me).first();
    return json(request, r);
  }

  return null;
}
