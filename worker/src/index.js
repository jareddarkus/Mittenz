import { social, ensureProfile } from "./social.js";

// Mittenz API: email/password auth + per-user progress, on Cloudflare Workers + D1.

const SESSION_TTL = 60 * 60 * 24 * 30; // 30 days (seconds)
const PBKDF2_ITERATIONS = 100000; // Workers' maximum
const ALLOWED_ORIGINS = [
  "https://jareddarkus.github.io",
  "http://localhost:8000",
  "http://localhost:3000",
  "http://127.0.0.1:8000",
];

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));
const now = () => Math.floor(Date.now() / 1000);

async function hashPassword(password, saltBytes) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return hex(bits);
}

async function sha256(text) {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  const h = { Vary: "Origin" };
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    h["Access-Control-Allow-Methods"] = "GET, POST, PUT, OPTIONS";
    h["Access-Control-Max-Age"] = "86400";
  }
  return h;
}

function json(request, body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(request) },
  });
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function createSession(env, userId) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = hex(bytes);
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(await sha256(token), userId, now() + SESSION_TTL)
    .run();
  return token;
}

async function authUser(request, env, rawToken) {
  const m = rawToken ? [null, rawToken] : /^Bearer (.+)$/.exec(request.headers.get("Authorization") || "");
  if (!m) return null;
  const row = await env.DB.prepare(
    "SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?",
  )
    .bind(await sha256(m[1]), now())
    .first();
  return row || null;
}

const validEmail = (e) => typeof e === "string" && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export default {
  async fetch(request, env, ctx) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request) });

    const { pathname } = new URL(request.url);
    try {
      if (pathname === "/" && request.method === "GET") return json(request, { ok: true, service: "mittenz-api" });

      if (pathname === "/auth/signup" && request.method === "POST") {
        const body = await readJson(request);
        const email = body?.email?.trim?.().toLowerCase();
        const password = body?.password;
        if (!validEmail(email)) return json(request, { error: "Invalid email" }, 400);
        if (typeof password !== "string" || password.length < 8 || password.length > 200)
          return json(request, { error: "Password must be 8-200 characters" }, 400);

        const salt = crypto.getRandomValues(new Uint8Array(16));
        const id = crypto.randomUUID();
        const pwHash = await hashPassword(password, salt);
        try {
          await env.DB.prepare("INSERT INTO users (id, email, pw_hash, salt, created_at) VALUES (?, ?, ?, ?, ?)")
            .bind(id, email, pwHash, hex(salt), now())
            .run();
        } catch (e) {
          if (String(e).includes("UNIQUE")) return json(request, { error: "Email already registered" }, 409);
          throw e;
        }
        await env.DB.prepare("INSERT INTO progress (user_id, updated_at) VALUES (?, ?)").bind(id, now()).run();
        return json(request, { token: await createSession(env, id), user: { id, email } }, 201);
      }

      if (pathname === "/auth/login" && request.method === "POST") {
        const body = await readJson(request);
        const email = body?.email?.trim?.().toLowerCase();
        const password = body?.password;
        if (!validEmail(email) || typeof password !== "string" || password.length > 200)
          return json(request, { error: "Invalid email or password" }, 401);
        const user = await env.DB.prepare("SELECT id, email, pw_hash, salt FROM users WHERE email = ?").bind(email).first();
        // Hash even for unknown users so response time doesn't reveal which emails exist.
        const computed = await hashPassword(password, user ? fromHex(user.salt) : new Uint8Array(16));
        if (!user || !timingSafeEqual(computed, user.pw_hash))
          return json(request, { error: "Invalid email or password" }, 401);
        return json(request, { token: await createSession(env, user.id), user: { id: user.id, email: user.email } });
      }

      if (pathname === "/auth/logout" && request.method === "POST") {
        const m = /^Bearer (.+)$/.exec(request.headers.get("Authorization") || "");
        if (m) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(m[1])).run();
        return json(request, { ok: true });
      }

      if (pathname === "/sync") {
        if (request.headers.get("Upgrade") !== "websocket") return json(request, { error: "Expected WebSocket" }, 426);
        const origin = request.headers.get("Origin");
        if (origin && !ALLOWED_ORIGINS.includes(origin)) return json(request, { error: "Forbidden" }, 403);
        // Browsers can't set headers on WebSockets, so the token rides in the subprotocol: ["mittenz", token]
        const protocols = (request.headers.get("Sec-WebSocket-Protocol") || "").split(",").map((p) => p.trim());
        const wsUser = protocols[0] === "mittenz" && protocols[1] ? await authUser(request, env, protocols[1]) : null;
        if (!wsUser) return json(request, { error: "Unauthorized" }, 401);
        return env.SYNC.get(env.SYNC.idFromName(wsUser.id)).fetch("https://sync/connect", request);
      }

      const user = await authUser(request, env);
      if (!user) return json(request, { error: "Unauthorized" }, 401);

      if (pathname === "/me" && request.method === "GET") {
        const profile = await ensureProfile(env, user);
        const fc = await env.DB.prepare("SELECT COUNT(*) AS n FROM friends WHERE user_id = ?").bind(user.id).first();
        return json(request, { user: { ...user, username: profile.username, avatar: profile.avatar, friendCount: fc.n } });
      }

      if (pathname === "/progress" && request.method === "GET") {
        const row = await env.DB.prepare("SELECT xp, streak, last_active, data, updated_at FROM progress WHERE user_id = ?")
          .bind(user.id)
          .first();
        return json(request, { progress: row ? { ...row, data: JSON.parse(row.data) } : null });
      }

      if (pathname === "/progress" && request.method === "PUT") {
        const body = await readJson(request);
        const xp = Number.isInteger(body?.xp) && body.xp >= 0 ? body.xp : null;
        const streak = Number.isInteger(body?.streak) && body.streak >= 0 ? body.streak : null;
        const data = body?.data === undefined ? {} : body.data;
        const dataStr = JSON.stringify(data);
        if (xp === null || streak === null || typeof data !== "object" || data === null || dataStr.length > 100000)
          return json(request, { error: "Invalid progress payload" }, 400);
        await env.DB.prepare(
          `INSERT INTO progress (user_id, xp, streak, last_active, data, updated_at) VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET xp = excluded.xp, streak = excluded.streak,
             last_active = excluded.last_active, data = excluded.data, updated_at = excluded.updated_at`,
        )
          .bind(user.id, xp, streak, new Date().toISOString().slice(0, 10), dataStr, now())
          .run();
        const progress = { xp, streak, last_active: new Date().toISOString().slice(0, 10), data, updated_at: now() };
        ctx.waitUntil(
          env.SYNC.get(env.SYNC.idFromName(user.id)).fetch("https://sync/broadcast", {
            method: "POST",
            body: JSON.stringify({ type: "progress", progress }),
          }),
        );
        return json(request, { ok: true, progress });
      }

      await ensureProfile(env, user);
      const res = await social({ request, env, user, pathname, url: new URL(request.url), json, readJson });
      if (res) return res;

      return json(request, { error: "Not found" }, 404);
    } catch (e) {
      console.error(e);
      return json(request, { error: "Server error" }, 500);
    }
  },
};

// One Durable Object per user = a live "room" holding that user's open WebSockets.
export class UserSync {
  constructor(state) {
    this.state = state;
  }
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname === "/connect") {
      const pair = new WebSocketPair();
      this.state.acceptWebSocket(pair[1]); // hibernation API: idle sockets cost nothing
      return new Response(null, { status: 101, webSocket: pair[0], headers: { "Sec-WebSocket-Protocol": "mittenz" } });
    }
    if (pathname === "/broadcast") {
      const msg = await request.text();
      for (const ws of this.state.getWebSockets()) {
        try {
          ws.send(msg);
        } catch {}
      }
      return new Response("ok");
    }
    return new Response("Not found", { status: 404 });
  }
  webSocketMessage(ws, message) {
    if (message === "ping") ws.send("pong");
  }
  webSocketClose(ws, code) {
    try {
      ws.close(code === 1005 ? 1000 : code, "bye");
    } catch {}
  }
}
