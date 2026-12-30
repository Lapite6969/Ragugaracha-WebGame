"use strict";

// 화면 스타일. 규칙은 같고 세계가 다르다. 색과 배치는 themes.css, 이름과 말투는 worlds.js, 메뉴의 놀이는 theme-home.js 에 있다.
// 화면이 그려지기 전에 입혀야 하므로 index.html 의 머리에서 바로 불러온다.
const UI_STYLES = Object.freeze([
  ["classic", "기본", "#008080"], ["horror", "잔혹한 호러", "#140f0e"], ["pink", "핑크핑크", "#ffcfe1"], ["cyber", "사이버펑크", "#0b1730"],
  ["dungeon", "던전 판타지", "#2b2620"], ["pirate", "해적 모험", "#6f4a2a"], ["space", "우주선", "#0a1a38"], ["dev", "개발자 터미널", "#0d1410"],
]);
const UI_STYLE_KEY = "blockout_ui_style";
const readUiStyle = () => { try { return localStorage.getItem(UI_STYLE_KEY) || ""; } catch { return ""; } };
const uiStyle = () => document.documentElement.dataset.uiStyle || "classic";
// 고른 스타일의 꾸밈 파일만 받는다. 파일은 tools/build.js 가 themes.css 에서 만들고, index.html 의 머리에서 글꼴과 함께 미리 부탁해 둔다.
const styleLinks = () => [...document.querySelectorAll("link[data-style-sheet]")];
let wantedStyle = "";
// 세계마다 다른 이름과 말투(worlds.js), 메뉴와 놀이(theme-home.js). 기본 화면에서는 받지 않는다.
globalThis.WORLD = { id: "", ready: false, t: (text) => text, talk: (text) => text, names: (text) => text, say: (text) => text, plain: (text) => text, ride: () => "", person: () => "", refresh() {} };
let worldLoading = false;
function loadWorld() {
  if (worldLoading) return;
  worldLoading = true;
  const root = document.documentElement;
  // 원래 이름이 잠깐 보였다가 바뀌지 않도록, 아주 잠깐만 글을 가린다.
  if (!document.body) { root.classList.add("world-wait"); setTimeout(() => root.classList.remove("world-wait"), 1_500); }
  for (const file of ["worlds.js", "world-sounds.js", "theme-home.js"]) {
    const script = document.createElement("script");
    script.src = fileUrl(file);
    script.async = false;
    if (file === "worlds.js") script.onerror = () => { worldLoading = false; root.classList.remove("world-wait"); };
    document.head.append(script);
  }
}
// 화면이 그려지기 전에는 꾸밈 파일을 기다리고, 그 뒤에는 새 파일이 온 다음에 옷을 갈아입는다.
function showUiStyle(id) {
  const [name, , color] = UI_STYLES.find(([known]) => known === id) || UI_STYLES[0];
  const first = !wantedStyle, wear = () => { if (wantedStyle === name) wearUiStyle(name, color); };
  wantedStyle = name;
  if (first) {
    document.write(`<link rel="stylesheet" data-style-sheet="${name}" href="${fileUrl(`themes-${name}.css`)}">`);
    wear();
    return;
  }
  let link = styleLinks().find((found) => found.dataset.styleSheet === name);
  if (link?.sheet) { wear(); return; }
  if (!link) {
    link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: fileUrl(`themes-${name}.css`) });
    link.dataset.styleSheet = name;
    link.addEventListener("error", () => { link.remove(); wantedStyle = uiStyle(); toast("화면 스타일을 받지 못했습니다. 잠시 뒤 다시 골라 주세요."); }, { once: true });
    styleLinks().at(-1).after(link);
  }
  link.addEventListener("load", wear, { once: true });
}
function wearUiStyle(name, color) {
  const root = document.documentElement;
  for (const link of styleLinks()) if (link.sheet) link.sheet.disabled = link.dataset.styleSheet !== name;
  if (name === "classic") delete root.dataset.uiStyle;
  else root.dataset.uiStyle = name;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  for (const button of document.querySelectorAll("[data-ui-style-choice]")) button.setAttribute("aria-pressed", String(button.dataset.uiStyleChoice === name));
  if (name !== "classic") loadWorld();
  WORLD.refresh();
  document.dispatchEvent(new CustomEvent("uistylechange", { detail: name }));
}
function setUiStyle(id) {
  showUiStyle(id);
  try { localStorage.setItem(UI_STYLE_KEY, wantedStyle); } catch { /* 저장하지 못해도 이번에는 바뀐다. */ }
}
showUiStyle(readUiStyle());

// 고르기 전에 어떤 모습인지 보이도록, 작은 창 그림에 그 스타일의 색을 그대로 입힌다.
function uiStyleTiles() {
  const now = uiStyle();
  return `<div class="style-choices">${UI_STYLES.map(([id, name]) => `<button type="button" data-ui-style-choice="${id}" aria-pressed="${id === now}"><span class="style-sample" data-ui-style="${id}" aria-hidden="true"><i class="style-sample-window"><i></i><i></i><i></i></i></span><b>${name}</b></button>`).join("")}</div>`;
}
function styleSettings() { return uiStyleTiles(); }

/* ---------- 처음 온 사람에게 한 번만 묻기 ---------- */

async function askUiStyleOnce() {
  if (readUiStyle() || /bot|crawl|spider|lighthouse|slurp|yeti|daum/i.test(navigator.userAgent)) return;
  try {
    const response = await fetch("/api/first-visit", { cache: "no-store", credentials: "same-origin" });
    if (!response.ok || (await response.json()).seen) return;
  } catch { return; }
  // 다른 창이 열려 있거나 첫 화면이 아니면 기다린다.
  const waiting = setInterval(() => {
    if (state.screen !== "homeScreen" || !$("modalBackdrop").classList.contains("hidden")) return;
    clearInterval(waiting);
    if (!readUiStyle()) showUiStyleQuestion();
  }, 400);
}
function showUiStyleQuestion() {
  const choose = (id) => {
    setUiStyle(id);
    void fetch("/api/first-visit", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
  };
  openModal({
    title: "어떤 화면이 좋으세요?",
    body: `<p>눌러 보면 바로 바뀝니다. 나중에 [설정]에서 다시 고를 수 있습니다.</p>${uiStyleTiles()}`,
    confirmText: "이 화면으로 시작",
    hideCancel: true,
    onConfirm: () => choose(wantedStyle),
    onCancel: () => choose("classic"),
  });
  $("modalBody").querySelector(".style-choices").addEventListener("click", (event) => {
    const button = event.target.closest("[data-ui-style-choice]");
    if (button) showUiStyle(button.dataset.uiStyleChoice);
  });
}
