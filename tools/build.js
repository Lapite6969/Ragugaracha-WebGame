"use strict";

// 화면 파일을 올리기 전에 한 번 돌린다: node tools/build.js   (맞는지만 볼 때: node tools/build.js --check)
// 1) themes.css 하나를 스타일마다 한 파일(themes-<스타일>.css)로 나눈다. 고른 스타일의 파일만 받으면 된다.
// 2) HTML에 적힌 파일 주소의 ?v= 를 파일 내용의 지문으로 바꾼다. 내용이 바뀌면 주소도 바뀌므로 브라우저가 1년 동안 저장해도 안전하다.
// 3) 한국어 소개 페이지(about.html)에서 영어와 일본어 페이지를 만든다.
// 4) 첫 화면이 빨리 뜨도록 여러 파일을 한데 묶고 줄여 app-*.js, app*.css 를 만든다. 고칠 때는 원래 파일을 고치고 다시 만든다.
const crypto = require("node:crypto"), fs = require("node:fs"), path = require("node:path");

const ROOT = path.join(__dirname, "..");
const STYLES = ["classic", "horror", "pink", "cyber", "dungeon", "pirate", "space", "dev"];
const PAGES = ["index.html", "pay.html", "about.html", "privacy.html"];
// 화면이 뜬 뒤 필요할 때 받는 파일. index.html 의 <meta name="files"> 에 지문을 적어 둔다(lang.js 의 fileUrl 이 읽는다).
// 결제 화면도 쓰는 파일. 첫 화면에서는 묶은 파일에 들어 있지만, 여기 적어 두어야 결제 화면이 저장해 두고 쓴다(security-headers.js 의 cacheRule).
const PAY_FILES = ["profile-frames.js", "skins.js"];
const LATER = ["app-words-en.js", "app-words-ja.js", "worlds.js", "world-sounds.js", "boss-sounds.js", "boss-duel.js", "theme-home.js", "story-words.js", "story-tales.js", "story-book.js", "story-cuts.js", "frames.css", "first-case.js", "first-case.css", "story.css", "skin-store.js", "skin-store.css", "pay.js", "pay.css", ...PAY_FILES, ...STYLES.map((style) => `themes-${style}.css`)];

// 한데 묶는 파일. 적은 차례대로 이어 붙이므로 차례가 중요하다. 게임 코드는 자주 바뀌므로 따로 묶어, 바뀌지 않은 쪽은 다시 받지 않게 한다.
const SCRIPTS = {
  "app-head.js": ["lang.js", "themes.js"],
  "app-parts.js": ["online-client.js", "voice-chat.js", "profile-frames.js", "tutorial.js", "cast.js", "cast-live.js", "story-mode.js", "theme-fx.js", "fx.js", "scene-worlds.js", "scene-live.js", "theme-live.js", "skins.js", "music.js", "sound.js", "game-fx.js", "job-art.js", "progress-ui.js", "ranked-prep.js"],
  "app-game.js": ["game.js", "business-info.js"],
};
const SHEETS = ["styles.css", "frames.css", "progress.css", "fx.css"];
const MADE = "tools/build.js 가 만든 파일이다. 직접 고치지 않는다.";

/* ---------- 묶고 줄이기 ---------- */

// 파일끼리 함께 쓰는 이름(맨 바깥의 이름)은 esbuild 가 바꾸지 않는다.
const squeeze = (code) => require("esbuild").transformSync(code, { minify: true, target: "es2022", charset: "utf8", legalComments: "none" }).code.trim();
// 꾸밈 파일은 빈칸만 줄인다. 규칙을 합치거나 고쳐 쓰면 화면이 달라질 수 있다.
const squeezeSheet = (css) => require("esbuild").transformSync(css, { loader: "css", minifyWhitespace: true, charset: "utf8", legalComments: "none" }).code.trim();

// 첫 화면에 보이는 요소(hidden 이 아닌 것)의 이름을 모은다.
function firstNames(html) {
  const names = new Set(["html", "body", ".hidden", ".world-wait"]), open = [], body = html.slice(html.indexOf("<body")).replace(/<!--[\s\S]*?-->/g, "");
  for (const [, close, tag, attributes] of body.matchAll(/<(\/?)([a-z][\w-]*)((?:\s+[^\s=>]+(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/gi)) {
    if (close) { const at = open.findLastIndex((item) => item.tag === tag); if (at >= 0) open.length = at; continue; }
    const read = (name) => new RegExp(`\\s${name}="([^"]*)"`).exec(attributes)?.[1] || "", classes = read("class").split(/\s+/).filter(Boolean);
    const away = open.at(-1)?.away || classes.includes("hidden") || tag === "dialog";
    if (!away) { names.add(tag); for (const name of classes) names.add(`.${name}`); if (read("id")) names.add(`#${read("id")}`); }
    if (!/^(?:area|br|col|hr|img|input|link|meta|source|path|circle|rect|use|line|polygon)$/.test(tag)) open.push({ tag, away });
  }
  return names;
}
// 첫 화면의 요소에 맞을 수 있는 규칙만 남긴다. 확실히 맞지 않는 것만 버린다.
function firstSheet(css, names) {
  const inside = (text, from) => { let depth = 1, at = from; for (; depth; at += 1) depth += text[at] === "(" ? 1 : text[at] === ")" ? -1 : 0; return at; };
  const fitsFirst = (selector) => {
    let text = selector.replace(/"[^"]*"|'[^']*'/g, "").replace(/\[[^\]]*\]/g, "");
    // :not() 과 :is() 는 안을 보지 않고 맞는 것으로 친다. :has() 안의 것은 있어야 한다.
    for (let found; (found = /:(?:not|is|where|nth-[a-z-]+|lang|dir|host)\(/.exec(text));) text = text.slice(0, found.index) + text.slice(inside(text, found.index + found[0].length));
    text = text.replace(/:has\(/g, " ").replace(/::?[a-z-]+(?:\([^)]*\))?/gi, "");
    return (text.match(/[.#]?-?[a-z_][\w-]*/gi) || []).every((name) => names.has(name) || names.has(name.toLowerCase()));
  };
  const sift = (part) => blocks(part).map(([head, body]) => {
    if (body === null) return `${head};`;
    if (/^@(media|layer|supports|container)/.test(head)) { const kept = sift(body); return kept.trim() ? `${head} {\n${kept}\n}` : ""; }
    if (head.startsWith("@")) return `${head} {${body}}`;
    const kept = selectors(head).filter(fitsFirst);
    return kept.length ? `${kept.join(", ")} {${body}}` : "";
  }).filter(Boolean).join("\n");
  return dropUnusedMotion(sift(css));
}

/* ---------- themes.css 나누기 ---------- */

// 글을 { 머리, 속 } 으로 자른다. 속이 없으면(@layer a, b;) null 이다.
function blocks(css) {
  const out = [];
  let from = 0;
  while (from < css.length) {
    let at = from, quote = "", depth = 0;
    for (; at < css.length; at += 1) {
      const letter = css[at];
      if (quote) { if (letter === quote) quote = ""; } else if (letter === '"' || letter === "'") quote = letter;
      else if (letter === "(") depth += 1;
      else if (letter === ")") depth -= 1;
      else if (!depth && (letter === "{" || letter === ";")) break;
    }
    if (at >= css.length) break;
    const head = css.slice(from, at).trim();
    if (css[at] === ";") { if (head) out.push([head, null]); from = at + 1; continue; }
    let end = at + 1, open = 1;
    for (quote = ""; open; end += 1) {
      const letter = css[end];
      if (letter === undefined) throw new Error(`닫히지 않은 괄호: ${head.slice(0, 80)}`);
      if (quote) { if (letter === quote) quote = ""; } else if (letter === '"' || letter === "'") quote = letter;
      else if (letter === "{") open += 1;
      else if (letter === "}") open -= 1;
    }
    out.push([head, css.slice(at + 1, end - 1)]);
    from = end;
  }
  return out;
}
function selectors(head) {
  const out = [];
  let depth = 0, from = 0, quote = "";
  [...head].forEach((letter, at) => {
    if (quote) { if (letter === quote) quote = ""; } else if (letter === '"' || letter === "'") quote = letter;
    else if ("([".includes(letter)) depth += 1;
    else if (")]".includes(letter)) depth -= 1;
    else if (letter === "," && !depth) { out.push(head.slice(from, at).trim()); from = at + 1; }
  });
  return [...out, head.slice(from).trim()].filter(Boolean);
}
// 맨 앞의 html[...] 덩어리만 본다. 그 스타일일 때 맞을 수 없는 선택자이면 false.
function fits(selector, style) {
  let depth = 0, end = 0;
  for (; end < selector.length; end += 1) {
    const letter = selector[end];
    if ("([".includes(letter)) depth += 1;
    else if (")]".includes(letter)) depth -= 1;
    else if (!depth && " >+~".includes(letter)) break;
  }
  let first = selector.slice(0, end);
  if (!first.startsWith("html")) return true;
  const refused = [];
  first = first.replace(/:not\(((?:[^()]|\([^()]*\))*)\)/g, (_, inside) => { refused.push(inside.trim()); return ""; });
  if (refused.includes(`[data-ui-style="${style}"]`) || (style !== "classic" && refused.includes("[data-ui-style]"))) return false;
  const names = [...first.matchAll(/data-ui-style="(\w+)"/g)].map((found) => found[1]);
  return names.length ? names.includes(style) : !(style === "classic" && first.includes("[data-ui-style]"));
}
function cut(css, style) {
  return blocks(css).map(([head, body]) => {
    if (body === null) return `${head};`;
    if (/^@(media|layer|supports|container)/.test(head)) { const inside = cut(body, style); return inside.trim() ? `${head} {\n${inside}\n}` : ""; }
    if (head.startsWith("@")) return `${head} {${body}}`;
    const kept = selectors(head).filter((selector) => fits(selector, style));
    return kept.length ? `${kept.join(", ")} {${body}}` : "";
  }).filter(Boolean).join("\n");
}
// 그 스타일이 쓰지 않는 움직임은 뺀다.
function dropUnusedMotion(css) {
  for (const [, name] of css.matchAll(/@keyframes ([\w-]+) \{/g)) {
    if (css.match(new RegExp(`(?<![\\w-])${name}(?![\\w-])`, "g")).length > 1) continue;
    const from = css.indexOf(`@keyframes ${name} {`);
    let at = css.indexOf("{", from) + 1;
    for (let open = 1; open; at += 1) open += css[at] === "{" ? 1 : css[at] === "}" ? -1 : 0;
    css = css.slice(0, from) + css.slice(at).replace(/^\n/, "");
  }
  return css;
}
function styleSheet(source, style) {
  return `/* tools/build.js 가 themes.css 에서 만든 파일이다. 고칠 때는 themes.css 를 고치고 다시 만든다. */\n${dropUnusedMotion(cut(source.replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, ""), style))}\n`;
}

/* ---------- 파일 지문 ---------- */

const fingerprint = (text) => crypto.createHash("sha256").update(text.replace(/\r\n/g, "\n")).digest("hex").slice(0, 10);

function build({ write = true } = {}) {
  const changed = [], made = new Map();
  const read = (file) => made.get(file) ?? fs.readFileSync(path.join(ROOT, file), "utf8");
  const save = (file, text) => {
    made.set(file, text);
    const old = fs.existsSync(path.join(ROOT, file)) ? fs.readFileSync(path.join(ROOT, file), "utf8") : null;
    if (old !== null && old.replace(/\r\n/g, "\n") === text.replace(/\r\n/g, "\n")) return;
    changed.push(file);
    if (write) fs.writeFileSync(path.join(ROOT, file), text);
  };
  const source = read("themes.css");
  for (const style of STYLES) save(`themes-${style}.css`, styleSheet(source, style));
  const clean = (file) => read(file).replace(/\r\n/g, "\n");
  for (const [file, parts] of Object.entries(SCRIPTS)) save(file, `/* ${MADE} */\n${parts.map((part) => squeeze(clean(part))).join("\n")}\n`);
  const sheet = SHEETS.map((file) => clean(file).replace(/\/\*[\s\S]*?\*\//g, "")).join("\n");
  save("app.css", `/* ${MADE} */\n${squeezeSheet(sheet)}\n`);
  save("app-first.css", `/* ${MADE} */\n${squeezeSheet(firstSheet(sheet, firstNames(read("index.html"))))}\n`);
  // 낱말 사전은 언어마다 따로 만들어, 쓰지 않는 말을 받지 않게 한다.
  const words = require("../lang-words.js");
  for (const [code, at] of [["en", 1], ["ja", 2]]) save(`app-words-${code}.js`, `/* ${MADE} */\nLANG.start([\n${words.map((row) => JSON.stringify(at === 1 ? [row[0], row[1]] : [row[0], 0, row[2]])).join(",\n")}\n]);\n`);
  const mark = (file) => `${file}?v=${fingerprint(read(file))}`;
  for (const page of PAGES) {
    let html = read(page).replace(/(["'])\.\/([\w-]+\.(?:js|css))(?:\?v=[\w-]*)?\1/g, (_, quote, file) => `${quote}./${mark(file)}${quote}`);
    html = html.replace(/(<meta name="files" content=")[^"]*"/, (_, head) => `${head}${LATER.map(mark).join(" ")}"`);
    save(page, html);
  }
  for (const [code, at] of [["en", 0], ["ja", 1]]) save(`about-${code}.html`, aboutPage(read("about.html"), code, at));
  return changed;
}

/* ---------- 소개 페이지의 다른 언어 ---------- */

function aboutPage(html, code, at) {
  const words = require("./about-words.js"), translate = require("../lang.js").createTranslator(require("../lang-words.js"), code);
  const say = (text) => {
    if (!/[가-힣]/.test(text)) return text;
    const out = words[text.trim()]?.[at] ?? translate(text.trim());
    if (/[가-힣]/.test(out.replace(/라꾸까라차/g, ""))) throw new Error(`소개 페이지에 ${code} 번역이 없습니다: ${text.trim()} (tools/about-words.js)`);
    return text.replace(text.trim(), () => out);
  };
  const [head, body] = html.split(/(?=<body)/);
  const texts = (part) => part.replace(/(?<=>)[^<>]+(?=<)/g, say).replace(/(?<=(?:content|alt)=")[^"]*(?=")/g, say);
  const keep = [];
  return (texts(head.replace(/<!--[\s\S]*?-->\s*/g, "")) + texts(body.replace(/<nav class="langs">[\s\S]*?<\/nav>/, (nav) => { keep.push(nav); return "<nav></nav>"; })).replace("<nav></nav>", () => keep[0].replace(/ aria-current="page"/, "").replace(`hreflang="${code}"`, `hreflang="${code}" aria-current="page"`)))
    .replace('<html lang="ko"', `<html lang="${code}"`)
    .replace(/(rel="canonical" href="|property="og:url" content=")[^"]*/g, (_, start) => `${start}https://ragugaracha.app/about-${code}.html`)
    .replace("/about-game.webp", `/about-game-${code}.webp`)
    .replace(/href="\.\/(#world-[a-z]+)?"/g, (_, world) => `href="./?lang=${code}${world || ""}"`);
}

module.exports = { STYLES, LATER, blocks, build, fits, styleSheet };
if (require.main === module) {
  const check = process.argv.includes("--check"), changed = build({ write: !check });
  console.log(changed.length ? `${check ? "다시 만들어야 할" : "새로 만든"} 파일: ${changed.join(", ")}` : "모두 최신입니다.");
  if (check && changed.length) process.exit(1);
}
