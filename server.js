"use strict";

// Web game server: online multiplayer, private participation audit, and consent storage.
// Bind to loopback by default; hosted deployments should set HOST=0.0.0.0.
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const net = require("node:net");
const crypto = require("node:crypto");
const { OAuth2Client } = require("google-auth-library");
const { createReports, fileReportStore, supabaseReportStore } = require("./reports.js");
const { createOnlineMultiplayer } = require("./online-multiplayer.js");
const { STAGE_POINTS, accountId, createAccounts, fileStore, openLogin, sealLogin, supabaseStore } = require("./accounts.js");
const { createProgress, fileProgressStore, supabaseProgressStore } = require("./progress.js");
const { createAi, fileAiStore, supabaseAiStore } = require("./ai-commander.js");
const { createShop } = require("./shop.js");
const { createSkinShop } = require("./skin-shop.js");
const SKINS = require("./skins.js");
const { localizePage } = require("./page-language.js");
const { inlineScripts, securityHeaders } = require("./security-headers.js");

const ROOT = __dirname;
const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 4173);
const AUDIT_DIR = process.env.AUDIT_DIR ? path.resolve(process.env.AUDIT_DIR) : path.join(ROOT, "data", "private");
const AUDIT_FILE = path.join(AUDIT_DIR, "participation-audit.jsonl");
const CONSENT_FILE = path.join(AUDIT_DIR, "participation-consent.json");
const CONSENT_SECRET_FILE = path.join(AUDIT_DIR, "participation-consent.key");
const requestedRetentionDays = Number(process.env.AUDIT_RETENTION_DAYS || 30);
const AUDIT_RETENTION_DAYS = Number.isFinite(requestedRetentionDays) ? Math.max(1, Math.min(365, requestedRetentionDays)) : 30;
const MAX_BODY_BYTES = 8 * 1024;
const AUDIT_WINDOW_MS = 60_000;
const AUDIT_MAX_PER_WINDOW = 45;
const TRUSTED_PROXY_IP = process.env.TRUSTED_PROXY_IP || "";
const TRUST_RENDER_FORWARDED_IP = process.env.TRUST_RENDER_FORWARDED_IP === "true";
const GOOGLE_CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || "").trim();
const SUPABASE_URL = String(process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
const SUPABASE_SECRET_KEY = String(process.env.SUPABASE_SECRET_KEY || "").trim();
const SUPABASE_CONSENT_ENABLED = Boolean(SUPABASE_URL && SUPABASE_SECRET_KEY);
const SUPABASE_CONSENT_TABLE = "participation_consents";
// 마지막으로 접속한 때부터 이만큼 지나기 전에는 자동으로 로그인된다.
const GOOGLE_SESSION_TTL_SECONDS = 180 * 24 * 60 * 60;
const GOOGLE_SESSION_RENEW_MS = 24 * 60 * 60 * 1000;
const GOOGLE_COOKIE_SECURE = process.env.COOKIE_SECURE === "true";
const auditRate = new Map();
const googleAuthRate = new Map();
const googleVerifier = new OAuth2Client();
let auditWriteQueue = Promise.resolve();
let consentWriteQueue = Promise.resolve();
let consentSecret = null;
let acceptedConsentHashes = new Set();

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".woff2": "font/woff2",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};
const PUBLIC_FILES = new Set(["/index.html", "/styles.css", "/game.js", "/profile-frames.js", "/skins.js", "/skin-store.js", "/skin-store.css", "/job-art.js", "/progress-ui.js", "/progress.css", "/frames.css", "/pay.css", "/themes-classic.css", "/themes-horror.css", "/themes-pink.css", "/themes-cyber.css", "/themes-dungeon.css", "/themes-pirate.css", "/themes-space.css", "/themes-dev.css", "/themes.js", "/worlds.js", "/world-sounds.js", "/theme-home.js", "/theme-fx.js", "/cast.js", "/cast-live.js", "/scene-worlds.js", "/scene-live.js", "/theme-live.js", "/story-mode.js", "/story-words.js", "/story-tales.js", "/story-book.js", "/first-case.js", "/first-case.css", "/story.css", "/movie.js", "/film.js", "/movie-words.js", "/music.js", "/business-info.js", "/ranked-prep.js", "/fx.js", "/sound.js", "/game-fx.js", "/fx.css", "/tutorial.js", "/online-client.js", "/voice-chat.js", "/lang.js", "/lang-words.js", "/about.html", "/about-en.html", "/about-ja.html", "/privacy.html", "/pay.html", "/pay.js", "/about.css", "/robots.txt", "/sitemap.xml", "/google5cda92011db7db62.html"]);

// 예전 주소로 첫 화면을 열면 새 주소로 넘긴다. 이미 열려 있는 화면의 연결과 파일은 그대로 받아 준다.
const MOVED_HOSTS = new Map([["ragugaracha.kro.kr", "https://ragugaracha.app"], ["ragugaracha-webgame.onrender.com", "https://ragugaracha.app"]]);
const MOVED_PAGES = new Map([["/", "/"], ["/index.html", "/"], ["/about.html", "/about.html"], ["/privacy.html", "/privacy.html"]]);

// index.html 안에 직접 적은 스크립트(Google 태그)만 실행을 허용한다. 내용을 바꾸면 해시도 서버를 켤 때 저절로 바뀐다.
const SECURITY_HASHES = (() => {
  let hashes = [];
  try {
    const html = require("fs").readFileSync(path.join(ROOT, "index.html"), "utf8");
    hashes = inlineScripts(html).map((body) => crypto.createHash("sha256").update(body).digest("base64"));
  } catch { /* 화면 파일 없이 서버만 켠 경우(Cloudflare) */ }
  return hashes;
})();
const SECURITY_HEADERS = Object.entries(securityHeaders(SECURITY_HASHES));

function sendJson(res, status, value) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(value));
}

function consentHash(kind, value) {
  if (!consentSecret || !value) return "";
  return crypto.createHmac("sha256", consentSecret).update(kind + ":" + value).digest("hex");
}

async function loadConsentStore() {
  if (Boolean(SUPABASE_URL) !== Boolean(SUPABASE_SECRET_KEY)) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set together");
  if (SUPABASE_CONSENT_ENABLED) {
    consentSecret = Buffer.from(process.env.CONSENT_HASH_SECRET || SUPABASE_SECRET_KEY, "utf8");
    acceptedConsentHashes = new Set();
    return;
  }
  await fs.mkdir(AUDIT_DIR, { recursive: true });
  try { consentSecret = await fs.readFile(CONSENT_SECRET_FILE); }
  catch (error) {
    if (error.code !== "ENOENT") throw error;
    const generated = crypto.randomBytes(32);
    try { await fs.writeFile(CONSENT_SECRET_FILE, generated, { flag: "wx", mode: 0o600 }); consentSecret = generated; }
    catch (writeError) {
      if (writeError.code !== "EEXIST") throw writeError;
      consentSecret = await fs.readFile(CONSENT_SECRET_FILE);
    }
  }
  try {
    const parsed = JSON.parse(await fs.readFile(CONSENT_FILE, "utf8"));
    acceptedConsentHashes = new Set(Array.isArray(parsed.hashes) ? parsed.hashes.filter((hash) => /^[a-f0-9]{64}$/.test(hash)) : []);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    acceptedConsentHashes = new Set();
  }
}

function consentIdentityHashes(req) {
  const address = remoteIp(req);
  const ipHash = net.isIP(address) ? consentHash("ip", address) : "";
  const googleHash = consentHash("google", currentGoogleSession(req)?.subject || "");
  return { ipHash, googleHash };
}

function supabaseHeaders(prefer = "") {
  const headers = { apikey: SUPABASE_SECRET_KEY, "Content-Type": "application/json" };
  if (SUPABASE_SECRET_KEY.startsWith("eyJ")) headers.Authorization = `Bearer ${SUPABASE_SECRET_KEY}`;
  if (prefer) headers.Prefer = prefer;
  return headers;
}

// 저장된 값 가운데 어느 것이 있는지 찾는다.
async function findHashes(hashes) {
  if (SUPABASE_CONSENT_ENABLED) {
    if (!hashes.length) return new Set();
    const url = new URL(`/rest/v1/${SUPABASE_CONSENT_TABLE}`, SUPABASE_URL);
    url.searchParams.set("select", "identity_hash");
    url.searchParams.set("identity_hash", `in.(${hashes.join(",")})`);
    const response = await fetch(url, { headers: supabaseHeaders(), signal: AbortSignal.timeout(5_000) });
    if (!response.ok) throw new Error(`Supabase consent lookup failed (${response.status})`);
    const rows = await response.json();
    return new Set(Array.isArray(rows) ? rows.map((row) => row.identity_hash) : []);
  }
  return new Set(hashes.filter((hash) => acceptedConsentHashes.has(hash)));
}
async function consentMatches(req) {
  const { ipHash, googleHash } = consentIdentityHashes(req);
  const found = await findHashes([ipHash, googleHash].filter(Boolean));
  return { ip: found.has(ipHash), google: found.has(googleHash) };
}

async function recordHashes(hashes) {
  if (SUPABASE_CONSENT_ENABLED) {
    if (!hashes.length) throw new Error("no consent identity available");
    const url = new URL(`/rest/v1/${SUPABASE_CONSENT_TABLE}`, SUPABASE_URL);
    url.searchParams.set("on_conflict", "identity_hash");
    const response = await fetch(url, {
      method: "POST",
      headers: supabaseHeaders("resolution=ignore-duplicates,return=minimal"),
      body: JSON.stringify(hashes.map((identity_hash) => ({ identity_hash }))),
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error(`Supabase consent write failed (${response.status})`);
    return;
  }
  for (const hash of hashes) acceptedConsentHashes.add(hash);
  consentWriteQueue = consentWriteQueue.catch(() => {}).then(async () => {
    const data = JSON.stringify({ version: 1, hashes: [...acceptedConsentHashes] }) + "\n";
    const temporary = CONSENT_FILE + "." + process.pid + "." + crypto.randomBytes(6).toString("hex") + ".tmp";
    await fs.writeFile(temporary, data, { encoding: "utf8", mode: 0o600 });
    await fs.rename(temporary, CONSENT_FILE);
  });
  await consentWriteQueue;
}

function validOrigin(req) {
  const origin = req.headers.origin;
  if (typeof origin !== "string" || !origin) return false;
  try {
    const parsed = new URL(origin);
    return ["http:", "https:"].includes(parsed.protocol) && parsed.host === req.headers.host && !parsed.username && !parsed.password && parsed.pathname === "/" && !parsed.search && !parsed.hash;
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
  if (TRUST_RENDER_FORWARDED_IP) {
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",").map((value) => value.trim()).find((value) => net.isIP(value));
    if (forwarded) return forwarded;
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

function readCookie(req, cookieName) {
  const header = String(req.headers.cookie || "");
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== cookieName) continue;
    return part.slice(separator + 1).trim();
  }
  return "";
}

// 운영자 계정은 모든 것이 열려 있다. 구글이 확인한 지메일 주소로만 알아보고, 주소 대신 해시만 적어 둔다.
const MASTER_LOGIN = "80499ed7fd7811fcc548420eeaa08aebbd193fb2018f67851dd6ba479f295c95";
const isMasterLogin = (login) => /@gmail\.com$/i.test(login?.user?.email || "") && crypto.createHash("sha256").update(login.user.email.toLowerCase()).digest("hex") === MASTER_LOGIN;
function currentGoogleSession(req) {
  const login = openLogin(consentSecret, readCookie(req, "lac_session"), GOOGLE_SESSION_TTL_SECONDS * 1000);
  if (isMasterLogin(login)) for (const store of [progress, accounts]) store.unlockAll(accountId(login.subject));
  return login;
}

function startGoogleSession(req, res, { subject, user }) {
  setGoogleSessionCookie(req, res, sealLogin(consentSecret, { subject, user, at: Date.now() }), GOOGLE_SESSION_TTL_SECONDS);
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
    const user = publicGoogleProfile(claims);
    startGoogleSession(req, res, { subject: claims.sub, user });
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

function recordOnlineAudit(record) {
  const allowedEvents = new Set(["session.join", "session.leave", "room.create", "room.join", "room.leave", "room.disband", "room.host_transfer", "game.start", "game.finish", "profile.nickname_change"]);
  if (!record || !allowedEvents.has(record.event)) return;
  const userId = typeof record.userId === "string" && /^[a-zA-Z0-9_-]{4,64}$/.test(record.userId) ? record.userId : "online-guest";
  const nickname = typeof record.nickname === "string" ? record.nickname.slice(0, 18) : "게스트";
  const roomId = typeof record.roomId === "string" && /^[A-Z0-9-]{2,24}$/.test(record.roomId) ? record.roomId : null;
  const ip = net.isIP(String(record.ip || "")) ? String(record.ip) : "unknown";
  auditWriteQueue = auditWriteQueue.catch(() => {}).then(async () => {
    await fs.mkdir(AUDIT_DIR, { recursive: true });
    await fs.appendFile(AUDIT_FILE, `${JSON.stringify({ at: record.at || new Date().toISOString(), event: record.event, userId, nickname, roomId, ip })}\n`, { encoding: "utf8", mode: 0o600 });
  });
}

const accounts = createAccounts(SUPABASE_CONSENT_ENABLED
  ? { store: supabaseStore({ url: SUPABASE_URL, headers: supabaseHeaders }), durable: true }
  : { store: fileStore(path.join(AUDIT_DIR, "accounts.json")) });
const shop = createShop({
  accounts,
  supabaseUrl: SUPABASE_URL,
  supabaseKey: SUPABASE_SECRET_KEY,
  mode: process.env.PORTONE_MODE,
  storeId: process.env.PORTONE_STORE_ID,
  channelKey: process.env.PORTONE_CHANNEL_KEY,
  apiSecret: process.env.PORTONE_API_SECRET,
  publicOrigin: process.env.PUBLIC_ORIGIN || "https://ragugaracha.app",
});
// 마스터 티어 랭킹전의 AI. 함께 올린 ai-model.json에서 시작해 실제 판이 끝날 때마다 조금씩 배운다.
const ai = createAi({
  store: SUPABASE_CONSENT_ENABLED ? supabaseAiStore({ url: SUPABASE_URL, headers: supabaseHeaders }) : fileAiStore(path.join(AUDIT_DIR, "ai-model.json")),
  shipped: require("./ai-model.json"),
});
const progress = createProgress({
  store: SUPABASE_CONSENT_ENABLED ? supabaseProgressStore({ url: SUPABASE_URL, headers: supabaseHeaders }) : fileProgressStore(path.join(AUDIT_DIR, "progress.json")),
});
const shopRate = new Map();
function shopLimited(id) {
  const now = Date.now();
  if (shopRate.size > 2_000) for (const [key, stamps] of shopRate) if (now - stamps.at(-1) > 60_000) shopRate.delete(key);
  const recent = (shopRate.get(id) || []).filter((stamp) => now - stamp < 60_000);
  recent.push(now);
  shopRate.set(id, recent.slice(-31));
  return recent.length > 30;
}

// 상점 요청. 누구의 계정인지는 서버가 확인한 구글 로그인으로만 정하고, 게스트는 볼 수만 있다.
const SKIN_ACTIONS = { "/api/skins": "skins", "/api/skins/order": "skin-order", "/api/skins/complete": "skin-complete", "/api/skins/use": "skin-use" };
async function handleShop(req, res, action, url) {
  const session = currentGoogleSession(req);
  const subject = session?.subject;
  const account = subject ? accountId(subject) : null;
  try {
    if (shopLimited(account || remoteIp(req))) { sendJson(res, 429, { error: "잠시 뒤 다시 시도해 주세요." }); return; }
    if (req.method === "GET" && action === "skins") { sendJson(res, 200, await skinShop.status(account)); return; }
    if (req.method === "GET" && action === "status") { sendJson(res, 200, await shop.status(account)); return; }
    if (req.method === "GET" && action === "result") {
      if (!account) { sendJson(res, 401, { error: "Google 계정을 연결해 주세요." }); return; }
      sendJson(res, 200, await shop.result(account, url.searchParams.get("order")));
      return;
    }
    if (req.method !== "POST") { sendJson(res, 405, { error: "method not allowed" }); return; }
    if (!validOrigin(req)) { sendJson(res, 403, { error: "요청 출처가 올바르지 않습니다." }); return; }
    if (!String(req.headers["content-type"] || "").toLowerCase().startsWith("application/json")) { sendJson(res, 415, { error: "JSON 요청이 필요합니다." }); return; }
    if (!account) { sendJson(res, 401, { error: "Google 계정을 연결하면 이용할 수 있습니다." }); return; }
    const input = await readJson(req) || {};
    if (action === "skin-order") { sendJson(res, 200, await skinShop.order(account, String(input.item || ""), session?.user?.email || "")); return; }
    if (action === "skin-complete") { sendJson(res, 200, await skinShop.complete(account, String(input.paymentId || ""))); return; }
    if (action === "skin-use") { sendJson(res, 200, await skinShop.use(account, String(input.slot || ""), input.id === null ? null : String(input.id || ""))); return; }
    if (action === "order") {
      sendJson(res, 200, await shop.order(account, session?.user?.email || ""));
      return;
    }
    if (action === "complete") { sendJson(res, 200, await shop.complete(account, String(input.paymentId || ""))); return; }
    if (action !== "frame") { sendJson(res, 404, { error: "요청을 찾을 수 없습니다." }); return; }
    await accounts.setFrame(account, input.frame ?? null);
    sendJson(res, 200, { ok: true });
  } catch (error) {
    if (!error.status) process.stderr.write(`상점 오류: ${error.message}\n`);
    const diagnostic = typeof error.diagnostic === "string" && /^[A-Z0-9_-]{1,48}$/.test(error.diagnostic) ? error.diagnostic : "";
    sendJson(res, error.status || 503, {
      error: error.status ? error.message : "상점을 잠시 사용할 수 없습니다.",
      ...(diagnostic ? { diagnostic } : {}),
    });
  }
}

const skinShop = createSkinShop({
  progress,
  durable: SUPABASE_CONSENT_ENABLED,
  mode: process.env.PORTONE_MODE,
  storeId: process.env.PORTONE_STORE_ID,
  channelKey: process.env.PORTONE_CHANNEL_KEY,
  apiSecret: process.env.PORTONE_API_SECRET,
  publicOrigin: process.env.PUBLIC_ORIGIN || "https://ragugaracha.app",
});
const reports = createReports({
  store: SUPABASE_CONSENT_ENABLED ? supabaseReportStore({ url: SUPABASE_URL, headers: supabaseHeaders }) : fileReportStore(path.join(AUDIT_DIR, "reports.json")),
  // 게스트는 접속한 곳으로 구분한다. 주소는 알아볼 수 없게 바꿔서 저장한다.
  guestKey: (ip) => `guest_${consentHash("report", ip).slice(0, 32)}`,
});
const onlineMultiplayer = createOnlineMultiplayer({
  secureCookies: GOOGLE_COOKIE_SECURE,
  getClientIp: remoteIp,
  getGoogleSubject: (req) => currentGoogleSession(req)?.subject || null,
  accounts,
  progress,
  ai,
  reports,
  recordAudit: recordOnlineAudit,
});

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

// 산 이야기의 대본. 그 캐릭터를 산 계정에만 준다. 누구나 보는 첫 이야기 하나만 assets/story 에서 바로 나간다.
async function serveStory(req, res, name) {
  const [, world, hero, lang] = /^([a-z]+)-([a-z]+)-(ko|en|ja)$/.exec(name) || [], subject = currentGoogleSession(req)?.subject;
  if (!world || !Object.hasOwn(SKINS.WORLDS, world)) { sendJson(res, 404, { error: "이야기를 찾을 수 없습니다." }); return; }
  try {
    const owned = subject ? (await progress.looks(accountId(subject))).owned : [];
    if (!SKINS.hasStory(world, hero, owned)) { sendJson(res, 403, { error: "상점에서 캐릭터를 사면 볼 수 있습니다." }); return; }
    const text = await fs.readFile(path.join(ROOT, "assets/story", `${world}-${hero}-${lang}.json`));
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, max-age=31536000" });
    res.end(text);
  } catch (error) { sendJson(res, error.code === "ENOENT" ? 404 : 503, { error: "이야기를 불러오지 못했습니다." }); }
}

async function serveStatic(pathname, res, visitor = {}) {
  const requested = pathname === "/" ? "/index.html" : pathname;
  let decoded;
  try { decoded = decodeURIComponent(requested); } catch { res.writeHead(400); res.end("Bad request"); return; }
  if (/^\/(?:data(?:\/|$)|\.env(?:[./]|$))/i.test(decoded)) { res.writeHead(404); res.end("Not found"); return; }
  const isPublicAsset = /^\/assets\/(?:[a-z0-9_-]+\/){0,3}[a-z0-9_-]+\.(?:json|svg|webp|png|jpe?g|wav|ogg|mp3|mp4|woff2)$/i.test(decoded);
  const isSold = decoded.startsWith("/assets/story/") && !decoded.startsWith(`/assets/story/${SKINS.FREE_STORY}-`);
  if (isSold || (!PUBLIC_FILES.has(decoded) && !isPublicAsset)) { res.writeHead(404); res.end("Not found"); return; }
  res.setHeader("Content-Security-Policy", securityHeaders(SECURITY_HASHES, decoded)["Content-Security-Policy"]);
  const fullPath = path.resolve(ROOT, `.${decoded}`);
  if (fullPath !== ROOT && !fullPath.startsWith(`${ROOT}${path.sep}`)) { res.writeHead(403); res.end("Forbidden"); return; }
  try {
    const file = await fs.readFile(fullPath);
    const type = MIME[path.extname(fullPath).toLowerCase()] || "application/octet-stream";
    res.setHeader("Content-Type", type);
    res.setHeader("Cache-Control", path.extname(fullPath) === ".html" ? "no-store" : "public, max-age=300");
    res.writeHead(200);
    res.end(decoded === "/index.html" ? localizePage(file.toString("utf8"), visitor) : file);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

const server = http.createServer(async (req, res) => {
  for (const [name, value] of SECURITY_HEADERS) res.setHeader(name, value);
  let url;
  try { url = new URL(req.url, `http://${req.headers.host || "localhost"}`); }
  catch { res.writeHead(400); res.end("Bad request"); return; }

  const movedTo = MOVED_HOSTS.get(url.hostname);
  if (movedTo && ["GET", "HEAD"].includes(req.method) && MOVED_PAGES.has(url.pathname)) {
    res.writeHead(301, { Location: `${movedTo}${MOVED_PAGES.get(url.pathname)}${url.search}`, "Cache-Control": "no-store" });
    res.end();
    return;
  }

  if (await onlineMultiplayer.handleHttp(req, res, url)) return;

  if (req.method === "GET" && url.pathname === "/api/health") {
    // saved가 false면 점수가 서버 메모리에만 있어서 서버를 다시 켤 때 사라진다.
    sendJson(res, 200, { ok: true, online: onlineMultiplayer.onlineCount(), saved: SUPABASE_CONSENT_ENABLED && accounts.isReady() && progress.isReady(), reports: SUPABASE_CONSENT_ENABLED && reports.isReady(), closing: Boolean(updateAt) });
    return;
  }

  if (req.method === "GET" && url.pathname.startsWith("/api/story/")) { await serveStory(req, res, url.pathname.slice(11)); return; }

  if (req.method === "GET" && url.pathname === "/api/consent/status") {
    try {
      const matches = await consentMatches(req);
      sendJson(res, 200, { consented: Object.values(matches).some(Boolean), matches, storage: SUPABASE_CONSENT_ENABLED ? "supabase" : "local" });
    } catch {
      sendJson(res, 503, { error: "consent store unavailable" });
    }
    return;
  }
  if (req.method === "POST" && url.pathname === "/api/consent") {
    if (!validOrigin(req)) { sendJson(res, 403, { error: "origin rejected" }); return; }
    if (!auditLimited(remoteIp(req))) { sendJson(res, 429, { error: "too many requests" }); return; }
    if (!String(req.headers["content-type"] || "").toLowerCase().startsWith("application/json")) { sendJson(res, 415, { error: "JSON required" }); return; }
    try {
      const payload = await readJson(req);
      if (payload?.accepted !== true) { sendJson(res, 400, { error: "consent acceptance required" }); return; }
      await recordHashes(Object.values(consentIdentityHashes(req)).filter(Boolean));
      sendJson(res, 200, { ok: true, storage: SUPABASE_CONSENT_ENABLED ? "supabase" : "local" });
    } catch (error) { sendJson(res, error.status || 503, { error: error.status ? error.message : "consent store unavailable" }); }
    return;
  }
  if (Object.hasOwn(SKIN_ACTIONS, url.pathname)) { await handleShop(req, res, SKIN_ACTIONS[url.pathname], url); return; }
  const shopAction = { "/api/shop": "status", "/api/shop/frame": "frame", "/api/shop/order": "order", "/api/shop/complete": "complete", "/api/shop/result": "result" }[url.pathname];
  if (shopAction) { await handleShop(req, res, shopAction, url); return; }
  if (req.method === "GET" && url.pathname === "/api/auth/config") {
    sendJson(res, 200, { enabled: Boolean(GOOGLE_CLIENT_ID), clientId: GOOGLE_CLIENT_ID || null });
    return;
  }
  if (req.method === "GET" && url.pathname === "/api/auth/me") {
    const session = currentGoogleSession(req);
    // 자주 오는 사람은 기한이 계속 뒤로 밀린다.
    if (session && Date.now() - session.at > GOOGLE_SESSION_RENEW_MS) startGoogleSession(req, res, session);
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
  await serveStatic(url.pathname, res, { country: String(req.headers["cf-ipcountry"] || "").toUpperCase(), agent: String(req.headers["user-agent"] || ""), lang: url.searchParams.get("lang"), style: url.searchParams.get("style"), room: url.searchParams.get("room") });
});

async function startServer() {
  await fs.mkdir(AUDIT_DIR, { recursive: true });
  await loadConsentStore();
  await pruneAudit();
  accounts.start();
  progress.start();
  ai.start();
  reports.start();
  server.listen(PORT, HOST, () => {
    process.stdout.write(`라꾸까라차 server: http://${HOST}:${PORT}\n`);
    process.stdout.write(`Private participation log: ${path.relative(ROOT, AUDIT_FILE)} (retention: ${AUDIT_RETENTION_DAYS} days)\n`);
  });
  const retentionTimer = setInterval(() => {
    auditWriteQueue = auditWriteQueue.then(pruneAudit).catch(() => {});
  }, 86_400_000);
  retentionTimer.unref();
}

// 새 버전을 올리면 서버가 꺼진다. 아직 저장하지 못한 점수를 마저 저장하고 끈다.
const CLOSE_LIMIT_MS = 8_000;
let closing = false;
function closeServer() {
  if (closing) return;
  closing = true;
  setTimeout(() => process.exit(0), CLOSE_LIMIT_MS);
  Promise.allSettled([accounts.flush(), progress.flush(), ai.flush(), reports.flush(), auditWriteQueue]).then(() => process.exit(0));
}
process.on("SIGTERM", closeServer);
process.on("SIGINT", closeServer);

// Cloudflare에 새 버전이 올라오면 바로 끄지 않고 먼저 이 신호를 받는다. 모두에게 알리고, 하던 게임이 끝나면 스스로 꺼진다.
const UPDATE_LIMIT_MS = 10 * 60_000;
const UPDATE_NOTICE_MS = 30_000; // 안내를 읽고, 끝난 게임의 결과를 볼 시간
let updateAt = 0;
process.on("SIGUSR2", () => {
  if (updateAt) return;
  if (onlineMultiplayer.isEmpty()) { closeServer(); return; }
  updateAt = Date.now() + UPDATE_LIMIT_MS;
  let quietSince = Date.now();
  onlineMultiplayer.announceClosing();
  setInterval(() => {
    const now = Date.now();
    if (onlineMultiplayer.isPlaying()) quietSince = now;
    if (now >= updateAt || now - quietSince >= UPDATE_NOTICE_MS || onlineMultiplayer.isEmpty()) closeServer();
  }, 1_000);
});

onlineMultiplayer.attach(server);

startServer().catch((error) => {
  process.stderr.write(`Server startup failed: ${error.message}\n`);
  process.exitCode = 1;
});
