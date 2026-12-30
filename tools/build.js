"use strict";

// 화면 파일을 올리기 전에 한 번 돌린다: node tools/build.js   (맞는지만 볼 때: node tools/build.js --check)
// 1) themes.css 하나를 스타일마다 한 파일(themes-<스타일>.css)로 나눈다. 고른 스타일의 파일만 받으면 된다.
// 2) HTML에 적힌 파일 주소의 ?v= 를 파일 내용의 지문으로 바꾼다. 내용이 바뀌면 주소도 바뀌므로 브라우저가 1년 동안 저장해도 안전하다.
// 3) 한국어 소개 페이지(about.html)에서 영어와 일본어 페이지를 만든다.
const crypto = require("node:crypto"), fs = require("node:fs"), path = require("node:path");

const ROOT = path.join(__dirname, "..");
const STYLES = ["classic", "horror", "pink", "cyber", "dungeon", "pirate", "space", "dev"];
const PAGES = ["index.html", "pay.html", "about.html", "privacy.html"];
// 화면이 뜬 뒤 필요할 때 받는 파일. index.html 의 <meta name="files"> 에 지문을 적어 둔다(lang.js 의 fileUrl 이 읽는다).
const LATER = ["lang-words.js", "worlds.js", "world-sounds.js", "theme-home.js", "story-words.js", "story-tales.js", "story-book.js", "first-case.js", "first-case.css", "story.css", "movie.js", "film.js", "movie-words.js", "skin-store.js", "skin-store.css", "pay.js", "pay.css", ...STYLES.map((style) => `themes-${style}.css`)];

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
