"use strict";

// 채팅 신고와 이용 제한. 하루 안에 구글 계정을 연결한 서로 다른 세 사람이 신고하면 하루 동안 채팅과 마이크를 쓰지 못한다.
// 로그인하지 않은 사람의 신고도 운영자가 볼 수 있게 저장하지만, 브라우저만 바꿔 여러 번 신고할 수 있어서 저절로 막는 수에는 넣지 않는다.
// 운영자는 Supabase의 game_limits 표에서 제한을 직접 넣거나 지울 수 있다. kind가 play면 게임에도 들어가지 못한다.
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");

const DAY_MS = 86_400_000;
const REPORTS_TO_LIMIT = 3;
const LIMIT_MS = DAY_MS;
const KEEP_MS = 90 * DAY_MS;
const REFRESH_MS = 5 * 60_000;
const ASK_WINDOW_MS = 10 * 60_000;
const ASK_LIMIT = 10;
const WAITING_LIMIT = 500;
const problem = (message) => Object.assign(new Error(message), { status: 400 });

// 남은 시간을 알기 쉽게 적는다. 이틀이 넘으면 날로 센다.
function limitText(limit, now) {
  const hours = Math.max(1, Math.ceil((limit.until - now) / 3_600_000));
  const what = limit.kind === "play" ? "이용이" : "채팅이";
  return hours > 48 ? `${what} 제한되었습니다. ${Math.ceil(hours / 24)}일 뒤에 풀립니다.` : `${what} 제한되었습니다. ${hours}시간 뒤에 풀립니다.`;
}

function createReports({ store, now = () => Date.now() }) {
  // 말한 사람은 여기에만 적어 둔다. 화면으로 보내는 메시지에 넣으면 사칭이 들통난다.
  const authors = new WeakMap();
  const asked = new Map();
  const done = new Map();
  let reported = new Map();
  let limits = new Map();
  let waiting = [];
  let ready = false;
  let saving = null;
  const onLimit = new Set();

  // 구글 계정으로 구분하고, 로그인하지 않았으면 게임이 정해 준 번호로 구분한다. 접속 주소는 쓰지 않는다.
  const isAccount = (key) => String(key || "").startsWith("google_");
  const keyOf = (session) => isAccount(session.rankingKey) ? session.rankingKey : `guest_${session.playerId}`;
  function limitOf(session, kind = "chat") {
    const limit = limits.get(keyOf(session));
    return limit && limit.until > now() && (kind === "chat" || limit.kind === "play") ? limit : null;
  }
  // 제한된 사람이면 언제 풀리는지 알려 주고 막는다.
  function check(session, kind = "chat") {
    const limit = limitOf(session, kind);
    if (limit) throw problem(limitText(limit, now()));
  }
  function sign(message, session) {
    authors.set(message, { key: keyOf(session), name: session.nickname });
    return message;
  }
  function count(target, reporter, at) {
    if (!reported.has(target)) reported.set(target, new Map());
    const people = reported.get(target);
    if (isAccount(reporter)) people.set(reporter, Math.max(at, people.get(reporter) || 0));
    for (const [id, stamp] of people) if (now() - stamp >= DAY_MS) people.delete(id);
    return people.size;
  }
  function report(session, message, roomId) {
    const at = now();
    const reporter = keyOf(session);
    const recent = (asked.get(reporter) || []).filter((stamp) => at - stamp < ASK_WINDOW_MS);
    if (recent.length >= ASK_LIMIT) throw problem("신고를 너무 많이 했습니다. 잠시 뒤 다시 해 주세요.");
    asked.set(reporter, [...recent, at]);
    const author = authors.get(message);
    // 봇의 말은 조용히 넘긴다. 알려 주면 누가 봇인지 드러난다.
    if (!author || author.key === reporter) return;
    const once = `${reporter}:${message.id}`;
    if (done.has(once)) return;
    done.set(once, at);
    waiting.push({ type: "report", row: { id: crypto.randomUUID(), target: author.key, target_name: author.name, reporter, message: message.text, room: roomId, created_at: new Date(at).toISOString() } });
    const people = count(author.key, reporter, at);
    if (people >= REPORTS_TO_LIMIT && !(limits.get(author.key)?.until > at)) {
      const limit = { kind: "chat", until: at + LIMIT_MS };
      limits.set(author.key, limit);
      waiting.push({ type: "limit", row: { target: author.key, kind: limit.kind, until: new Date(limit.until).toISOString(), note: `${author.name} · 신고 ${people}명` } });
      for (const listener of onLimit) listener(author.key, limitText(limit, at));
    }
    if (waiting.length > WAITING_LIMIT) waiting = waiting.slice(-WAITING_LIMIT);
    flush();
  }
  function flush() {
    saving ||= (async () => {
      try {
        while (waiting.length) {
          const item = waiting[0];
          await (item.type === "limit" ? store.setLimit(item.row) : store.addReport(item.row));
          waiting = waiting.filter((other) => other !== item);
        }
      } catch (error) { process.stderr.write(`신고 저장 실패: ${error.message}\n`); }
    })().finally(() => { saving = null; });
    return saving;
  }
  // 서버를 다시 켜도 신고 수와 제한이 이어지고, 운영자가 표에서 고친 것도 들어온다.
  async function refresh() {
    const at = now();
    for (const [key, stamps] of asked) if (!stamps.some((stamp) => at - stamp < ASK_WINDOW_MS)) asked.delete(key);
    for (const [key, stamp] of done) if (at - stamp >= DAY_MS) done.delete(key);
    await flush();
    try {
      const saved = await store.read({ since: new Date(at - DAY_MS).toISOString(), now: new Date(at).toISOString() });
      reported = new Map();
      limits = new Map(saved.limits.map((row) => [row.target, { kind: row.kind === "play" ? "play" : "chat", until: Date.parse(row.until) }]));
      for (const { type, row } of waiting) if (type === "limit" && !limits.has(row.target)) limits.set(row.target, { kind: row.kind, until: Date.parse(row.until) });
      for (const row of [...saved.reports, ...waiting.filter((item) => item.type === "report").map((item) => item.row)]) count(row.target, row.reporter, Date.parse(row.created_at));
      ready = true;
    } catch (error) { ready = false; process.stderr.write(`신고 읽기 실패: ${error.message}\n`); }
  }
  async function prune() {
    try { await store.prune({ before: new Date(now() - KEEP_MS).toISOString(), now: new Date(now()).toISOString() }); }
    catch (error) { process.stderr.write(`신고 정리 실패: ${error.message}\n`); }
  }
  function start() {
    refresh();
    prune();
    setInterval(refresh, REFRESH_MS).unref();
    setInterval(prune, DAY_MS).unref();
  }
  return { start, refresh, flush, prune, sign, report, check, keyOf, isReady: () => ready, onLimit: (listener) => { onLimit.add(listener); } };
}

function supabaseReportStore({ url, headers }) {
  async function call(table, { method = "GET", query = {}, body, prefer = "return=minimal" } = {}) {
    const address = new URL(`/rest/v1/${table}`, url);
    for (const [name, value] of Object.entries(query)) address.searchParams.set(name, value);
    const response = await fetch(address, { method, headers: headers(method === "GET" ? "" : prefer), body: body && JSON.stringify(body), signal: AbortSignal.timeout(6_000) });
    if (!response.ok) throw new Error(`Supabase ${table} ${response.status}`);
    return JSON.parse(await response.text() || "null");
  }
  return {
    async read({ since, now }) {
      const [reports, limits] = await Promise.all([
        call("game_reports", { query: { select: "target,reporter,created_at", created_at: `gte.${since}`, order: "created_at.desc", limit: "1000" } }),
        call("game_limits", { query: { select: "target,kind,until", until: `gt.${now}`, limit: "1000" } }),
      ]);
      return { reports, limits };
    },
    addReport: (row) => call("game_reports", { method: "POST", query: { on_conflict: "id" }, prefer: "resolution=ignore-duplicates,return=minimal", body: row }),
    setLimit: (row) => call("game_limits", { method: "POST", query: { on_conflict: "target" }, prefer: "resolution=merge-duplicates,return=minimal", body: row }),
    // 신고는 90일, 이용 제한은 끝날 때까지만 남긴다.
    prune: ({ before, now }) => Promise.all([
      call("game_reports", { method: "DELETE", query: { created_at: `lt.${before}` } }),
      call("game_limits", { method: "DELETE", query: { until: `lt.${now}` } }),
    ]),
  };
}

function fileReportStore(file) {
  let data = null;
  let writing = Promise.resolve();
  async function open() {
    if (data) return;
    let saved = {};
    try { saved = JSON.parse(await fs.readFile(file, "utf8")); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    data ||= { reports: saved.reports || [], limits: saved.limits || [] };
  }
  function save() {
    writing = writing.catch(() => {}).then(async () => {
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(`${file}.tmp`, JSON.stringify(data), { mode: 0o600 });
      await fs.rename(`${file}.tmp`, file);
    });
    return writing;
  }
  return {
    async read({ since, now }) { await open(); return { reports: data.reports.filter((row) => row.created_at >= since), limits: data.limits.filter((row) => row.until > now) }; },
    async addReport(row) { await open(); if (!data.reports.some((saved) => saved.id === row.id)) data.reports.push(row); await save(); },
    async setLimit(row) { await open(); data.limits = [...data.limits.filter((saved) => saved.target !== row.target), row]; await save(); },
    async prune({ before, now }) {
      await open();
      const reports = data.reports.filter((row) => row.created_at >= before), limits = data.limits.filter((row) => row.until >= now);
      if (reports.length === data.reports.length && limits.length === data.limits.length) return;
      data = { reports, limits };
      await save();
    },
  };
}

module.exports = { createReports, fileReportStore, supabaseReportStore };
