"use strict";

const fs = require("node:fs");
const path = require("node:path");

const API_URL = "https://kkukowiki.kr/api.php";
const TOPIC_TEMPLATES = [
  "틀:한국어 비 어인정 주제",
  "틀:한국어 어인정 주제",
  "틀:영어 주제",
];
const OUTPUT_DIR = path.join(__dirname, "..", "assets", "topic-words");
const WAIT_MS = 180;

function wait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

async function api(params) {
  const url = new URL(API_URL);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await fetch(url, { headers: { "User-Agent": "RakuKkaracha topic word importer/1.0" } });
    if (response.status === 429 || response.status >= 500) {
      await wait(800 * (attempt + 1));
      continue;
    }
    if (!response.ok) throw new Error(`KkuKoWiki API returned HTTP ${response.status}`);
    return response.json();
  }
  throw new Error("KkuKoWiki API remained unavailable after retries.");
}

async function templateText(title) {
  const result = await api({ action: "parse", page: title, prop: "wikitext", format: "json" });
  if (result.error) throw new Error(`${title}: ${result.error.info}`);
  return result.parse.wikitext["*"];
}

function extractTopics(wikitext) {
  const topics = new Map();
  for (const match of wikitext.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g)) {
    const target = match[1].trim();
    if (target.includes(":")) continue;
    const name = target.replace(/\(주제\)$/, "").trim();
    if (!name || name.includes("/")) continue;
    if (!topics.has(name)) topics.set(name, { name, pageTitle: target });
  }
  return [...topics.values()];
}

async function categoryWords(topicName) {
  const words = new Set();
  let continuation = {};
  do {
    const result = await api({
      action: "query", list: "categorymembers", cmtitle: `분류:${topicName}`,
      cmlimit: "max", cmtype: "page", format: "json", ...continuation,
    });
    if (result.error) {
      if (result.error.code === "missingtitle" || result.error.code === "invalidtitle") return [];
      throw new Error(`${topicName}: ${result.error.info}`);
    }
    for (const item of result.query?.categorymembers || []) {
      const word = String(item.title || "").trim();
      if (!word || word.includes("/") || word.endsWith("(주제)")) continue;
      words.add(word);
    }
    continuation = result.continue || {};
    if (Object.keys(continuation).length) await wait(WAIT_MS);
  } while (Object.keys(continuation).length);
  return [...words].sort((a, b) => a.localeCompare(b, "ko"));
}

async function letterPages(topicName) {
  const pages = [];
  let continuation = {};
  const prefix = `${topicName}/글자별 단어 목록/`;
  do {
    const result = await api({
      action: "query", list: "allpages", apprefix: prefix, aplimit: "max", format: "json", ...continuation,
    });
    if (result.error) throw new Error(`${topicName}: ${result.error.info}`);
    for (const page of result.query?.allpages || []) pages.push(page.title);
    continuation = result.continue || {};
    if (Object.keys(continuation).length) await wait(WAIT_MS);
  } while (Object.keys(continuation).length);
  return pages;
}

function extractWordsFromLetterPage(wikitext) {
  const words = new Set();
  for (const match of wikitext.matchAll(/^\|\s*\d+\s*\|\|\s*\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]/gm)) {
    const word = match[1].replace(/_/g, " ").trim();
    if (word && !word.includes("/") && !word.includes(":")) words.add(word);
  }
  return words;
}

async function letterPageWords(pages) {
  const words = new Set();
  for (let offset = 0; offset < pages.length; offset += 4) {
    const titles = pages.slice(offset, offset + 4).join("|");
    const result = await api({
      action: "query", prop: "revisions", rvprop: "content", rvslots: "main", titles, format: "json",
    });
    if (result.error) throw new Error(result.error.info);
    for (const page of Object.values(result.query?.pages || {})) {
      const text = page.revisions?.[0]?.slots?.main?.["*"] || "";
      for (const word of extractWordsFromLetterPage(text)) words.add(word);
    }
    await wait(WAIT_MS);
  }
  return words;
}

async function allTopicWords(topicName) {
  const pages = await letterPages(topicName);
  const words = pages.length ? await letterPageWords(pages) : new Set();
  for (const word of await categoryWords(topicName)) words.add(word);
  return [...words].sort((a, b) => a.localeCompare(b, "ko"));
}

async function main() {
  const topicsByName = new Map();
  for (const template of TOPIC_TEMPLATES) {
    const text = await templateText(template);
    for (const topic of extractTopics(text)) if (!topicsByName.has(topic.name)) topicsByName.set(topic.name, topic);
    await wait(WAIT_MS);
  }
  const topics = [...topicsByName.values()];
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const index = {
    source: "https://kkukowiki.kr/w/주제",
    api: API_URL,
    license: "CC BY-SA 4.0",
    attribution: "끄코위키 (KkuKoWiki), topic-category word titles retrieved through its public MediaWiki API.",
    fetchedAt: new Date().toISOString(),
    topics: [],
  };
  for (let indexNumber = 0; indexNumber < topics.length; indexNumber += 1) {
    const topic = topics[indexNumber];
    const id = `topic-${String(indexNumber + 1).padStart(3, "0")}`;
    const words = await allTopicWords(topic.name);
    fs.writeFileSync(path.join(OUTPUT_DIR, `${id}.json`), `${JSON.stringify({ id, name: topic.name, words })}\n`, "utf8");
    index.topics.push({ id, name: topic.name, pageTitle: topic.pageTitle, count: words.length });
    process.stdout.write(`${id} ${topic.name}: ${words.length} words\n`);
    await wait(WAIT_MS);
  }
  fs.writeFileSync(path.join(OUTPUT_DIR, "index.json"), `${JSON.stringify(index, null, 2)}\n`, "utf8");
  process.stdout.write(`Wrote ${topics.length} topic files to ${OUTPUT_DIR}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error.message}\n`);
  process.exitCode = 1;
});
