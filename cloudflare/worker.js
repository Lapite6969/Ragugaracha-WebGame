// Cloudflare 입구. 화면 파일은 여기서 바로 내보내고, /api 와 /ws 는 게임 서버 컨테이너로 넘긴다.
import { DurableObject } from "cloudflare:workers";
import { localizePage } from "../page-language.js";
import { cacheRule, inlineScripts, securityHeaders } from "../security-headers.js";

const PORT = 8080;
// 방 12개(144명)를 돌려도 메모리 60MB 정도다. CPU는 쓴 만큼만 요금이 붙으므로 빨리 켜지도록 넉넉히 둔다.
const SIZE = { vcpu: 0.25, memoryMib: 256, diskMb: 2000 };
const IDLE_MS = 10 * 60_000;
const PLAYER_CHECK_MS = 3 * 60_000;
const START_LIMIT_MS = 20_000;
const START_TRIES = 3;
const STOP_LIMIT_MS = 10_000;
const ANSWER_LIMIT_MS = 2_000;
const SECRETS = ["GOOGLE_CLIENT_ID", "SUPABASE_URL", "SUPABASE_SECRET_KEY", "CONSENT_HASH_SECRET", "PORTONE_MODE", "PORTONE_STORE_ID", "PORTONE_CHANNEL_KEY", "PORTONE_API_SECRET"];

async function sha256(text) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

function json(status, value, headers = {}) {
  return Response.json(value, { status, headers: { ...securityHeaders(), "Cache-Control": "no-store", ...headers } });
}

// 방과 접속 정보가 서버 메모리에 있으므로 컨테이너는 항상 한 대만 쓴다.
export class GameServer extends DurableObject {
  current = false;
  preparing = null;

  constructor(ctx, env) {
    super(ctx, env);
    if (ctx.container.running) ctx.blockConcurrencyWhile(() => ctx.container.setInactivityTimeout(IDLE_MS));
  }

  async fetch(request) {
    if (!this.current || !this.ctx.container.running) {
      this.preparing ??= this.prepare().finally(() => { this.preparing = null; });
      await this.preparing;
    }
    const response = await this.ctx.container.getTcpPort(PORT).fetch(request);
    if (response.status === 101 && await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + PLAYER_CHECK_MS);
    return response;
  }

  // 접속한 사람이 있는 동안에는 컨테이너가 쉬지 않게 한다.
  async alarm() {
    if (!this.ctx.container.running) return;
    const { online } = await (await this.health()).json();
    if (!online) return;
    await this.ctx.container.setInactivityTimeout(IDLE_MS);
    await this.ctx.storage.setAlarm(Date.now() + PLAYER_CHECK_MS);
  }

  health() {
    return this.ctx.container.getTcpPort(PORT).fetch("http://container/api/health", { signal: AbortSignal.timeout(2_000) });
  }

  // 새로 배포했거나 비밀키를 바꿨으면 옛 서버를 끄고 새로 켠다. 하던 게임이 있으면 끝날 때까지 옛 서버를 그대로 쓴다.
  async prepare() {
    const { container } = this.ctx;
    const env = { COOKIE_SECURE: "true", TRUST_RENDER_FORWARDED_IP: "true" };
    for (const name of SECRETS) if (this.env[name]) env[name] = this.env[name];
    const image = container.images.game;
    const config = [...await sha256(JSON.stringify(env))].slice(0, 16).map((byte) => byte.toString(16).padStart(2, "0")).join("");

    if (container.running) {
      const ready = await this.waitUntilReady();
      const info = ready && await container.inspect();
      if (!info || info.image !== image || info.labels.config !== config) {
        if (!info || !await this.announce()) await this.stop();
      }
    }
    for (let attempt = 1; !container.running; attempt += 1) {
      container.start({ image, instance: SIZE, enableInternet: true, env, labels: { config } });
      if (await this.waitUntilReady()) break;
      if (container.running) await container.destroy();
      else await container.monitor().catch((error) => console.error("게임 서버가 꺼졌습니다.", error));
      if (attempt >= START_TRIES) throw new Error("게임 서버를 켜지 못했습니다.");
      await scheduler.wait(attempt * 500);
    }
    await container.setInactivityTimeout(IDLE_MS);
    this.current = true;
  }

  // 옛 서버에 곧 바뀐다고 알린다. 알아들은 서버는 사람들에게 알리고, 게임이 모두 끝나면 스스로 꺼진다.
  async announce() {
    const { container } = this.ctx;
    container.signal(12);
    for (const deadline = Date.now() + ANSWER_LIMIT_MS; Date.now() < deadline && container.running;) {
      try { if ((await (await this.health()).json()).closing) return true; }
      catch { /* 막 꺼지는 중 */ }
      await scheduler.wait(150);
    }
    return false;
  }

  // 바로 끄지 않고, 서버가 아직 저장하지 못한 점수를 저장할 시간을 준다.
  async stop() {
    const { container } = this.ctx;
    if (!container.running) return;
    const stopped = container.monitor().catch(() => {});
    container.signal(15);
    await Promise.race([stopped, scheduler.wait(STOP_LIMIT_MS)]);
    if (container.running) await container.destroy();
  }

  async waitUntilReady() {
    for (const deadline = Date.now() + START_LIMIT_MS; Date.now() < deadline && this.ctx.container.running;) {
      try {
        const response = await this.health();
        await response.body?.cancel();
        if (response.ok) return true;
      } catch { /* 아직 켜지는 중 */ }
      await scheduler.wait(150);
    }
    return false;
  }
}

async function toGameServer(request, env, url) {
  // 컨테이너와는 http로만 통신한다. 서버가 요청 출처를 주소와 비교하므로 호스트는 그대로 둔다.
  url.protocol = "http:";
  const forwarded = new Request(url, request);
  // 접속자가 보낸 값은 믿지 않고 Cloudflare가 확인한 주소로 바꾼다.
  forwarded.headers.set("X-Forwarded-For", request.headers.get("CF-Connecting-IP") || "");
  forwarded.headers.set("X-Forwarded-Proto", "https");
  try {
    return await env.GAME_SERVER.getByName("main", { locationHint: "apac-ne" }).fetch(forwarded);
  } catch (error) {
    console.error("게임 서버 연결 실패", error);
    return json(503, { error: "게임 서버를 켜는 중입니다. 잠시 뒤 다시 시도해 주세요." }, { "Retry-After": "5" });
  }
}

let firstPage = null;
function loadFirstPage(env, url) {
  firstPage ??= (async () => {
    const response = await env.ASSETS.fetch(new URL("/index.html", url));
    if (!response.ok) throw new Error(`index.html ${response.status}`);
    const html = await response.text();
    return { html, hashes: await Promise.all(inlineScripts(html).map(async (body) => btoa(String.fromCharCode(...await sha256(body))))) };
  })().catch((error) => { firstPage = null; throw error; });
  return firstPage;
}

async function toFile(request, env, url) {
  if (request.method !== "GET" && request.method !== "HEAD") return json(405, { error: "method not allowed" });
  if (url.pathname === "/") url.pathname = "/index.html";
  // 첫 화면은 한 번 읽어 둔 것을 바로 보낸다. 새로 배포하면 이 코드도 새로 시작하므로 옛것이 남지 않는다.
  const first = url.pathname === "/index.html" && request.method === "GET" && loadFirstPage(env, url).then(({ html }) => new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } }));
  const [file, { html, hashes }] = await Promise.all([first || env.ASSETS.fetch(new Request(url, request)), loadFirstPage(env, url)]);
  // 첫 화면에는 접속한 나라를 적어 보낸다. 화면이 그것을 보고 언어를 정한다.
  const page = url.pathname === "/index.html" && file.ok && request.method === "GET";
  const response = new Response(page ? localizePage(await file.text(), { country: request.cf?.country, agent: request.headers.get("User-Agent") || "", lang: url.searchParams.get("lang"), style: url.searchParams.get("style"), room: url.searchParams.get("room") }) : file.body, file);
  if (page) for (const name of ["Content-Length", "ETag"]) response.headers.delete(name);
  for (const [name, value] of Object.entries(securityHeaders(hashes, url.pathname))) response.headers.set(name, value);
  response.headers.set("Cache-Control", file.ok ? cacheRule(html, url.pathname, url.searchParams.get("v")) : "no-store");
  return response;
}

// 쉬고 있던 게임 서버는 켜지는 데 몇 초 걸린다. 사람이 첫 화면을 여는 순간 미리 깨워, 버튼을 누를 때쯤에는 켜져 있게 한다.
const ROBOT = /bot|crawl|spider|lighthouse|slurp|yeti|daum|preview|scrap|curl|monitor|headless|http/i;
function wakeGameServer(request, env, context) {
  if (request.method !== "GET" || !/^Mozilla\//.test(request.headers.get("User-Agent") || "") || ROBOT.test((request.headers.get("User-Agent") || "").slice(12)) || !(request.headers.get("Accept") || "").includes("text/html")) return;
  context.waitUntil(env.GAME_SERVER.getByName("main", { locationHint: "apac-ne" }).fetch("http://container/api/health").then((answer) => answer.body?.cancel()).catch(() => {}));
}

export default {
  fetch(request, env, context) {
    const url = new URL(request.url);
    if (url.pathname === "/") wakeGameServer(request, env, context);
    return url.pathname === "/ws" || url.pathname.startsWith("/api/") ? toGameServer(request, env, url) : toFile(request, env, url);
  },
};
