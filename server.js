"use strict";

// Local demo server: RSS proxy + private participation audit log.
// Bind to loopback by default. Do not expose this unauthenticated demo to the internet.
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const net = require("node:net");
const crypto = require("node:crypto");
const { OAuth2Client } = require("google-auth-library");

const ROOT = __dirname;
const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 4173);
const AUDIT_DIR = path.join(ROOT, "data", "private");
const AUDIT_FILE = path.join(AUDIT_DIR, "participation-audit.jsonl");
const requestedRetentionDays = Number(process.env.AUDIT_RETENTION_DAYS || 30);
const AUDIT_RETENTION_DAYS = Number.isFinite(requestedRetentionDays) ? Math.max(1, Math.min(365, requestedRetentionDays)) : 30;
const MAX_BODY_BYTES = 8 * 1024;
const AUDIT_WINDOW_MS = 60_000;
const AUDIT_MAX_PER_WINDOW = 45;
const TRUSTED_PROXY_IP = process.env.TRUSTED_PROXY_IP || "";
const GOOGLE_CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || "").trim();
const GOOGLE_SESSION_TTL_SECONDS = 12 * 60 * 60;
const GOOGLE_COOKIE_SECURE = process.env.COOKIE_SECURE === "true";
const auditRate = new Map();
const googleAuthRate = new Map();
const googleSessions = new Map();
const googleVerifier = new OAuth2Client();
let auditWriteQueue = Promise.resolve();
let newsCache = { refreshedAt: 0, items: [] };

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".woff2": "font/woff2",
};
const PUBLIC_FILES = new Set(["/index.html", "/styles.css", "/game.js", "/bot-engine.js"]);

function securityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' blob: https://*.googleusercontent.com; media-src 'self'; font-src 'self'; style-src 'self' https://accounts.google.com/gsi/style; script-src 'self' https://accounts.google.com/gsi/client; connect-src 'self' https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
}

function sendJson(res, status, value) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(value));
}

function decodeEntities(input) {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, number) => String.fromCodePoint(Number(number)))
    .replace(/&#x([\da-f]+);/gi, (_, number) => String.fromCodePoint(parseInt(number, 16)))
    .replace(/<[^>]*>/g, "")
    .trim();
}

function xmlTag(xml, tag) {
  const match = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeEntities(match[1]) : "";
}

async function getNews() {
  if (Date.now() - newsCache.refreshedAt < 120_000 && newsCache.items.length) return newsCache;
  const response = await fetch("https://www.gamemeca.com/rss.php", { signal: AbortSignal.timeout(5_000), headers: { "User-Agent": "RakuKkaracha local demo news reader" } });
  if (!response.ok) throw new Error("GameMeca RSS request failed");
  const xml = await response.text();
  const items = [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)]
    .slice(0, 16)
    .map(([, item]) => {
      const title = xmlTag(item, "title").slice(0, 180);
      const rawLink = xmlTag(item, "link");
      const published = xmlTag(item, "pubDate");
      let link = "https://www.gamemeca.com/news.php";
      try {
        const candidate = new URL(rawLink);
        if (candidate.protocol === "https:" && candidate.hostname === "www.gamemeca.com") link = candidate.href;
      } catch { /* use the known GameMeca news page */ }
      return { title, link, published };
    })
    .filter((item) => item.title);
  if (!items.length) throw new Error("GameMeca RSS had no readable stories");
  newsCache = { refreshedAt: Date.now(), items };
  return newsCache;
}

function validOrigin(req) {
  const origin = req.headers.origin;
  if (typeof origin !== "string" || !origin) return false;
  try {
    const directAddress = (req.socket.remoteAddress || "").replace(/^::ffff:/, "");
    const trustedProxy = TRUSTED_PROXY_IP && directAddress === TRUSTED_PROXY_IP;
    const forwardedProtocol = trustedProxy ? String(req.headers["x-forwarded-proto"] || "").toLowerCase() : "";
    const protocol = ["http", "https"].includes(forwardedProtocol)
      ? forwardedProtocol
      : req.socket.encrypted ? "https" : "http";
    const expected = new URL(`${protocol}://${req.headers.host}`).origin;
    const parsed = new URL(origin);
    return parsed.origin === expected && !parsed.username && !parsed.password && parsed.pathname === "/" && !parsed.search && !parsed.hash;
  } catch { return false; }
}

function remoteIp(req) {
  const address = req.socket.remoteAddress || "unknown";
  const normalizedAddress = address.startsWith("::ffff:") ? address.slice(7) : address;
  // Only trust X-Real-IP when the direct peer is an explicitly configured proxy.
  if (TRUSTED_PROXY_IP && normalizedAddress === TRUSTED_PROXY_IP) {
    const forwarded = String(req.headers["x-real-ip"] || "").trim();
    if (net.isIP(forwarded)) return forwarded;
  }
  return normalizedAddress;
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error("request too large"), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Object.assign(new Error("invalid JSON"), { status: 400 }); }
}

function auditLimited(ip) {
  const now = Date.now();
  const recent = (auditRate.get(ip) || []).filter((stamp) => now - stamp < AUDIT_WINDOW_MS);
  if (recent.length >= AUDIT_MAX_PER_WINDOW) return false;
  recent.push(now);
  auditRate.set(ip, recent);
  return true;
}

function googleAuthLimited(ip) {
  const now = Date.now();
  if (googleAuthRate.size > 2_000) {
    for (const [key, stamps] of googleAuthRate) {
      if (!stamps.some((stamp) => now - stamp < 60_000)) googleAuthRate.delete(key);
    }
  }
  const recent = (googleAuthRate.get(ip) || []).filter((stamp) => now - stamp < 60_000);
  if (recent.length >= 10) return false;
  recent.push(now);
  googleAuthRate.set(ip, recent);
  return true;
}

function pruneGoogleSessions() {
  const now = Date.now();
  for (const [id, session] of googleSessions) {
    if (session.expiresAt <= now) googleSessions.delete(id);
  }
}

function readCookie(req, cookieName) {
  const header = String(req.headers.cookie || "");
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== cookieName) continue;
    return part.slice(separator + 1).trim();
  }
  return "";
}

function currentGoogleSession(req) {
  const sessionId = readCookie(req, "lac_session");
  if (!/^[a-f0-9]{64}$/.test(sessionId)) return null;
  const session = googleSessions.get(sessionId);
  if (!session || session.expiresAt <= Date.now()) {
    googleSessions.delete(sessionId);
    return null;
  }
  return session;
}

function setGoogleSessionCookie(req, res, value, maxAge) {
  const secure = GOOGLE_COOKIE_SECURE || Boolean(req.socket.encrypted);
  res.setHeader("Set-Cookie", `lac_session=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure ? "; Secure" : ""}`);
}

function publicGoogleProfile(payload) {
  const picture = typeof payload.picture === "string" && /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(payload.picture)
    ? payload.picture.slice(0, 800)
    : null;
  const email = typeof payload.email === "string" && payload.email.length <= 254 ? payload.email : "";
  return {
    name: String(payload.name || payload.given_name || "Google 사용자").replace(/[\r\n\t]/g, " ").trim().slice(0, 80),
    email,
    picture,
  };
}

async function signInWithGoogle(req, res) {
  if (!GOOGLE_CLIENT_ID) { sendJson(res, 503, { error: "Google 로그인 설정이 아직 완료되지 않았습니다." }); return; }
  if (!validOrigin(req)) { sendJson(res, 403, { error: "요청 출처가 올바르지 않습니다." }); return; }
  const ip = remoteIp(req);
  if (!googleAuthLimited(ip)) { sendJson(res, 429, { error: "로그인 요청이 너무 많습니다." }); return; }
  pruneGoogleSessions();
  if (googleSessions.size >= 5_000) { sendJson(res, 503, { error: "로그인 세션을 잠시 만들 수 없습니다." }); return; }
  if (!String(req.headers["content-type"] || "").toLowerCase().startsWith("application/json")) { sendJson(res, 415, { error: "JSON 요청이 필요합니다." }); return; }
  try {
    const input = await readJson(req);
    const credential = typeof input.credential === "string" && input.credential.length <= 8192 ? input.credential : "";
    if (!credential) { sendJson(res, 400, { error: "Google 인증 정보를 받지 못했습니다." }); return; }
    const ticket = await googleVerifier.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID });
    const claims = ticket.getPayload();
    if (!claims?.sub || !["accounts.google.com", "https://accounts.google.com"].includes(claims.iss)) {
      sendJson(res, 401, { error: "Google 인증 정보를 확인할 수 없습니다." }); return;
    }
    const sessionId = crypto.randomBytes(32).toString("hex");
    const user = publicGoogleProfile(claims);
    googleSessions.set(sessionId, { user, expiresAt: Date.now() + GOOGLE_SESSION_TTL_SECONDS * 1000 });
    setGoogleSessionCookie(req, res, sessionId, GOOGLE_SESSION_TTL_SECONDS);
    sendJson(res, 200, { user });
  } catch (error) {
    const status = error?.status || error?.code;
    if (status === 413) { sendJson(res, 413, { error: "요청 크기가 너무 큽니다." }); return; }
    if (status === 400) { sendJson(res, 400, { error: "Google 인증 요청 형식이 올바르지 않습니다." }); return; }
    sendJson(res, 401, { error: "Google 인증에 실패했습니다." });
  }
}

function signOutGoogle(req, res) {
  if (!validOrigin(req)) { sendJson(res, 403, { error: "요청 출처가 올바르지 않습니다." }); return; }
  const sessionId = readCookie(req, "lac_session");
  if (/^[a-f0-9]{64}$/.test(sessionId)) googleSessions.delete(sessionId);
  setGoogleSessionCookie(req, res, "", 0);
  sendJson(res, 200, { ok: true });
}

async function writeAudit(req, payload) {
  const allowedEvents = new Set(["session.join", "session.leave", "room.create", "room.join", "room.leave", "room.disband", "room.host_transfer", "game.start", "game.finish", "profile.nickname_change"]);
  if (!payload || typeof payload !== "object" || !allowedEvents.has(payload.event)) throw Object.assign(new Error("event not allowed"), { status: 400 });
  if (!validOrigin(req)) throw Object.assign(new Error("origin rejected"), { status: 403 });
  const userId = typeof payload.userId === "string" && /^[a-zA-Z0-9_-]{4,64}$/.test(payload.userId) ? payload.userId : "local-guest";
  const nickname = typeof payload.nickname === "string" ? payload.nickname.trim().slice(0, 18) : "게스트";
  const roomId = typeof payload.roomId === "string" && /^[A-Z0-9-]{2,24}$/.test(payload.roomId) ? payload.roomId : null;
  const record = { at: new Date().toISOString(), event: payload.event, userId, nickname, roomId, ip: remoteIp(req) };
  auditWriteQueue = auditWriteQueue.catch(() => {}).then(async () => {
    await fs.mkdir(AUDIT_DIR, { recursive: true });
    await fs.appendFile(AUDIT_FILE, `${JSON.stringify(record)}\n`, { encoding: "utf8", mode: 0o600 });
  });
  await auditWriteQueue;
}

async function pruneAudit() {
  let contents;
  try { contents = await fs.readFile(AUDIT_FILE, "utf8"); }
  catch (error) { if (error.code === "ENOENT") return; throw error; }
  const cutoff = Date.now() - AUDIT_RETENTION_DAYS * 86_400_000;
  const kept = contents.split(/\r?\n/).filter((line) => {
    if (!line) return false;
    try {
      const record = JSON.parse(line);
      const timestamp = Date.parse(record.at);
      return !Number.isFinite(timestamp) || timestamp >= cutoff;
    } catch { return true; }
  });
  const next = kept.length ? `${kept.join("\n")}\n` : "";
  if (next === contents) return;
  const temporary = `${AUDIT_FILE}.${process.pid}.tmp`;
  await fs.writeFile(temporary, next, { encoding: "utf8", mode: 0o600 });
  await fs.rename(temporary, AUDIT_FILE);
}

async function serveStatic(pathname, res) {
  const requested = pathname === "/" ? "/index.html" : pathname;
  let decoded;
  try { decoded = decodeURIComponent(requested); } catch { res.writeHead(400); res.end("Bad request"); return; }
  if (/^\/(?:data(?:\/|$)|\.env(?:[./]|$))/i.test(decoded)) { res.writeHead(404); res.end("Not found"); return; }
  const isPublicAsset = /^\/assets\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)?\.(?:svg|webp|png|jpe?g|wav|ogg|woff2)$/i.test(decoded);
  if (!PUBLIC_FILES.has(decoded) && !isPublicAsset) { res.writeHead(404); res.end("Not found"); return; }
  const fullPath = path.resolve(ROOT, `.${decoded}`);
  if (fullPath !== ROOT && !fullPath.startsWith(`${ROOT}${path.sep}`)) { res.writeHead(403); res.end("Forbidden"); return; }
  try {
    const file = await fs.readFile(fullPath);
    const type = MIME[path.extname(fullPath).toLowerCase()] || "application/octet-stream";
    res.setHeader("Content-Type", type);
    res.setHeader("Cache-Control", path.basename(fullPath) === "index.html" ? "no-store" : "public, max-age=300");
    res.writeHead(200);
    res.end(file);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

const server = http.createServer(async (req, res) => {
  securityHeaders(res);
  let url;
  try { url = new URL(req.url, `http://${req.headers.host || "localhost"}`); }
  catch { res.writeHead(400); res.end("Bad request"); return; }

  if (req.method === "GET" && url.pathname === "/api/news") {
    try {
      const news = await getNews();
      sendJson(res, 200, { source: "GameMeca RSS", updatedAt: new Date(news.refreshedAt).toISOString(), items: news.items });
    } catch {
      sendJson(res, 502, { error: "GameMeca 소식을 불러오지 못했습니다." });
    }
    return;
  }
  if (req.method === "GET" && url.pathname === "/api/auth/config") {
    sendJson(res, 200, { enabled: Boolean(GOOGLE_CLIENT_ID), clientId: GOOGLE_CLIENT_ID || null });
    return;
  }
  if (req.method === "GET" && url.pathname === "/api/auth/me") {
    const session = currentGoogleSession(req);
    sendJson(res, 200, { user: session?.user || null });
    return;
  }
  if (req.method === "POST" && url.pathname === "/api/auth/google") {
    await signInWithGoogle(req, res);
    return;
  }
  if (req.method === "POST" && url.pathname === "/api/auth/logout") {
    signOutGoogle(req, res);
    return;
  }
  if (req.method === "POST" && url.pathname === "/api/audit") {
    const ip = remoteIp(req);
    if (!auditLimited(ip)) { sendJson(res, 429, { error: "too many events" }); return; }
    if (!String(req.headers["content-type"] || "").toLowerCase().startsWith("application/json")) { sendJson(res, 415, { error: "JSON required" }); return; }
    try {
      const payload = await readJson(req);
      await writeAudit(req, payload);
      sendJson(res, 202, { ok: true });
    } catch (error) {
      sendJson(res, error.status || 500, { error: error.status ? error.message : "audit write failed" });
    }
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") { sendJson(res, 405, { error: "method not allowed" }); return; }
  await serveStatic(url.pathname, res);
});

async function startServer() {
  await fs.mkdir(AUDIT_DIR, { recursive: true });
  await pruneAudit();
  server.listen(PORT, HOST, () => {
    process.stdout.write(`라꾸까라차 local demo: http://${HOST}:${PORT}\n`);
    process.stdout.write(`Private participation log: ${path.relative(ROOT, AUDIT_FILE)} (retention: ${AUDIT_RETENTION_DAYS} days)\n`);
  });
  const retentionTimer = setInterval(() => {
    auditWriteQueue = auditWriteQueue.then(pruneAudit).catch(() => {});
  }, 86_400_000);
  retentionTimer.unref();
}

startServer().catch((error) => {
  process.stderr.write(`Server startup failed: ${error.message}\n`);
  process.exitCode = 1;
});
