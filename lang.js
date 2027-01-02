"use strict";

// 언어 정하기와 화면 글 바꾸기.
// 게임 코드는 한국어로 쓰고, 다른 언어로 볼 때는 화면에 나온 글을 lang-words.js 사전에서 찾아 바꾼다.
// 서버도 봇의 이름과 채팅을 만들 때 createTranslator 를 쓴다.
(function (root) {
  const CODES = ["ko", "en", "ja"];
  const LOCALES = { ko: "ko-KR", en: "en-US", ja: "ja-JP" };
  // 영어에서는 SNS 라는 말을 잘 쓰지 않아 한글이 없어도 사전에서 찾는다.
  const TO_TRANSLATE = /[가-힣]|^\s*SNS\s*$/;
  const COUNTERS = /^(?:초|명|칸|분|번|자|개|표|건|일|시간|단계|등|장|그릇|m\b|%|P\b)/;
  const CACHE_LIMIT = 4_000;

  function compile(key, value) {
    const order = [], literals = [];
    let last = 0, source = "", next = false;
    for (const hole of key.matchAll(/\{(\d)\}/g)) {
      const before = key.slice(last, hole.index), after = key.slice(hole.index + 3);
      literals.push(before);
      source += before.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // 뒤에 세는 말이 오면 숫자만, 03-04 같은 칸 번호도 숫자만 받는다.
      // 다른 자리에 바로 붙은 자리는 띄어쓰기나 기호로 시작하거나 비어 있고, 글 끝에 붙은 자리도 비어 있어도 된다.
      source += next && !before ? "((?:[\\s·,(].*?)?)" : COUNTERS.test(after) ? "([\\d.,:]+)" : /-$/.test(before) || /^-/.test(after) ? "(\\d+)" : !after && /\S$/.test(before) ? "(.*)" : "(.+?)";
      next = true;
      order.push(hole[1]);
      last = hole.index + 3;
    }
    literals.push(key.slice(last));
    source += key.slice(last).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const longest = literals.reduce((best, part) => part.length > best.length ? part : best, "");
    return { regex: new RegExp(`^${source}$`), order, value, longest, weight: literals.join("").length };
  }

  function createTranslator(words, code) {
    const column = CODES.indexOf(code);
    if (column < 1) return (text) => text;
    const exact = new Map(), patterns = [], cache = new Map();
    const add = (key, value) => {
      if (/\{\d\}/.test(key)) patterns.push(compile(key, value));
      else if (!exact.has(key)) exact.set(key, value);
      // "· 나"처럼 뒤에 이어 붙는 조각은 가운뎃점 없이도 찾는다.
      if (key.startsWith("· ")) add(key.slice(2), value.slice(2));
    };
    for (const row of words) add(row[0], row[column]);
    patterns.sort((a, b) => b.weight - a.weight);

    function fill({ value, order }, found, depth) {
      const values = {};
      order.forEach((name, index) => { values[name] = part(found[index + 1], depth + 1); });
      const text = value.replace(/\{(\d)\}/g, (_, name) => values[name] ?? "");
      return code === "en" ? text.replace(/(\S+)((?: [a-z]+)? [a-z]+)\((e?s)\)/g, (_, count, word, s) => `${count}${word}${count === "1" ? "" : s}`) : text;
    }
    // 문장 틀에 맞춰 보고, 여러 문장이나 가운뎃점으로 이은 글은 나누어서도 찾는다. 한글이 가장 적게 남는 것을 고른다.
    function search(core, depth) {
      let best = null, least = Infinity;
      const better = (text) => {
        const left = (text.match(/[가-힣]/g) || []).length;
        if (left < least) { best = text; least = left; }
        return !left;
      };
      const pieces = (separator, glue) => {
        const list = core.split(separator);
        return list.length > 1 && better(list.map((piece) => part(piece, depth + 1)).join(glue));
      };
      const loose = [];
      let tried = 0;
      for (const pattern of patterns) {
        if (!core.includes(pattern.longest)) continue;
        const found = pattern.regex.exec(core);
        if (!found) continue;
        // 한 자리가 문장 여러 개를 삼키면 나누어 찾는 쪽을 먼저 본다.
        if (found.slice(1).some((value) => / · |[.!?]\s/.test(value))) { loose.push([pattern, found]); continue; }
        if (better(fill(pattern, found, depth))) return best;
        if (++tried >= 6) break;
      }
      if (pieces(" · ", " · ") || pieces(/(?<=[.!?])\s+/, code === "ja" ? "" : " ")) return best;
      for (const [pattern, found] of loose.slice(0, 6)) if (better(fill(pattern, found, depth))) return best;
      pieces(", ", code === "ja" ? "、" : ", ");
      return best;
    }
    function part(text, depth) {
      if (!text || depth > 4 || !TO_TRANSLATE.test(text)) return text;
      const known = cache.get(text);
      if (known !== undefined) return known;
      const [, lead, body, tail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
      const core = body.replace(/\s+/g, " ");
      const result = exact.get(core) ?? search(core, depth);
      const translated = result == null ? text : lead + result + tail;
      if (cache.size >= CACHE_LIMIT) cache.clear();
      cache.set(text, translated);
      return translated;
    }
    return (text) => part(String(text ?? ""), 0);
  }

  // 접속한 나라는 인터넷 주소로 짐작한 것이라 VPN이나 통신사에 따라 틀릴 때가 있다. 기기의 시간대, 브라우저 언어와 견주어 정한다.
  function guess(region, zone, language) {
    const spoken = CODES.find((code) => code !== "en" && String(language || "").toLowerCase().startsWith(code)) || "en";
    if (spoken === "ko") return "ko";
    const votes = [region && ({ KR: "ko", JP: "ja" }[region] || "en"), zone && ({ "Asia/Seoul": "ko", "Asia/Tokyo": "ja" }[zone] || "en"), spoken].filter(Boolean);
    return CODES.find((code) => votes.filter((vote) => vote === code).length > 1) || (votes.includes("ko") ? "ko" : votes[0]);
  }

  // 직접 고른 언어 → 접속한 지역(나라, 시간대, 브라우저 언어) 순서로 정한다.
  // 영어로 검색하면 ?lang=en 주소로 들어오지만, 한국에서 왔으면 한국어로 연다. 주소의 언어는 검색 로봇이거나 지역을 모를 때만 따른다.
  function decide({ asked = "", picked = false, saved = "", bot = false, region = "", zone = "", language = "" }) {
    const wanted = CODES.includes(asked) ? asked : "";
    if (wanted && picked) return wanted;
    if (CODES.includes(saved)) return saved;
    // 검색 로봇은 대부분 미국에서 온다. 기본 주소는 한국어로 두고, 다른 언어는 ?lang= 주소로 알린다.
    if (bot) return wanted || "ko";
    // 시간대를 숨기는 브라우저는 UTC라고 답한다.
    const place = /^(UTC|Etc\/)/.test(zone) ? "" : zone;
    return !region && !place && wanted ? wanted : guess(region, place, language);
  }

  if (typeof module === "object") { module.exports = { CODES, LOCALES, createTranslator, guess, decide }; return; }

  function detect() {
    const params = new URLSearchParams(location.search);
    let saved = "", zone = "";
    try { saved = localStorage.getItem("blockout_lang"); } catch { /* 저장소를 막은 브라우저 */ }
    try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* 시간대를 모르는 브라우저 */ }
    return decide({ asked: params.get("lang"), picked: params.has("pick"), saved, zone, region: document.documentElement.dataset.region, language: navigator.language, bot: /bot|crawl|spider|lighthouse|slurp|yeti|daum/i.test(navigator.userAgent) });
  }

  const ATTRIBUTES = ["title", "aria-label", "placeholder", "alt", "label"];
  const code = detect();
  let translate = (text) => String(text ?? "");

  function applyText(node) {
    if (!TO_TRANSLATE.test(node.nodeValue)) return;
    // 사람이 쓴 글(data-raw)과 입력칸은 그대로 둔다.
    if (node.parentElement?.closest("script, style, textarea, [data-raw]")) return;
    const next = translate(node.nodeValue);
    if (next !== node.nodeValue) node.nodeValue = next;
  }
  function applyAttribute(element, name) {
    const value = element.getAttribute(name);
    if (!value || !TO_TRANSLATE.test(value) || element.closest("[data-raw]")) return;
    const next = translate(value);
    if (next !== value) element.setAttribute(name, next);
  }
  function apply(top) {
    if (code === "ko" || !top) return;
    if (top.nodeType === Node.TEXT_NODE) { applyText(top); return; }
    const walker = document.createTreeWalker(top, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let node = top; node; node = walker.nextNode()) {
      if (node.nodeType === Node.TEXT_NODE) applyText(node);
      else if (node.nodeType === Node.ELEMENT_NODE) for (const name of ATTRIBUTES) if (node.hasAttribute(name)) applyAttribute(node, name);
    }
  }
  function start(words) {
    translate = createTranslator(words, code);
    apply(document);
    new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData") applyText(record.target);
        else if (record.type === "attributes") applyAttribute(record.target, record.attributeName);
        else for (const node of record.addedNodes) if (node.isConnected) apply(node);
      }
    }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
  }
  function choose(next) {
    if (!CODES.includes(next) || next === code) return;
    try { localStorage.setItem("blockout_lang", next); } catch { /* 저장소를 막은 브라우저 */ }
    const url = new URL(location.href);
    url.searchParams.delete("lang");
    url.searchParams.delete("pick");
    // 저장하지 못하는 브라우저에서는 직접 골랐다는 표시와 함께 주소에 적어 둔다.
    let kept = false;
    try { kept = localStorage.getItem("blockout_lang") === next; } catch { /* 저장소를 막은 브라우저 */ }
    if (!kept) { url.searchParams.set("lang", next); url.searchParams.set("pick", "1"); }
    if (url.href === location.href) location.reload();
    else location.replace(url.href);
  }

  root.LANG = Object.freeze({ code, locale: LOCALES[code], t: (text) => translate(text), apply, start, choose });
  document.documentElement.lang = code;
  // 필요할 때 받는 파일의 주소. 파일마다의 지문은 tools/build.js 가 index.html 에 적어 둔다.
  const files = (document.querySelector('meta[name="files"]')?.content || "").split(" ");
  root.fileUrl = (name) => `./${files.find((file) => file.startsWith(`${name}?`)) || name}`;
  if (code !== "ko") document.write(`<script src="${root.fileUrl(`app-words-${code}.js`)}"><\/script>`);
})(globalThis);
