"use strict";

/* ---------- 낮은 화면에 맞추기 ---------- */

// 노트북은 글자 크기를 125~150%로 쓰는 일이 많아 브라우저 안의 높이가 550쯤밖에 안 된다. 그대로 두면 메뉴와 창이 서로 덮인다.
// 그래서 높이 660, 너비 1180보다 좁은 PC 화면에서는 전체를 줄여 그린다. 휴대폰 배치(너비 900 미만)에는 쓰지 않는다.
// 게임 코드는 줄어든 것을 몰라도 된다. 화면 크기와 누른 자리를 모두 줄이기 전의 길이로 바꿔서 알려 준다.
const SCREEN_FIT = (() => {
  const root = document.documentElement, SMALLEST = 0.75;
  let scale = 1;
  // currentCSSZoom 이 있는 브라우저만 좌표 규칙이 같다. 없으면 예전처럼 줄이지 않는다.
  if (!("currentCSSZoom" in Element.prototype)) return { get scale() { return 1; } };
  const real = (owner, name) => Object.getOwnPropertyDescriptor(owner, name);
  const width = real(window, "innerWidth"), height = real(window, "innerHeight");
  if (!width?.get || !height?.get || !width.configurable) return { get scale() { return 1; } };
  const fit = () => {
    const w = width.get.call(window), h = height.get.call(window);
    scale = w < 900 ? 1 : Math.max(SMALLEST, Math.min(1, h / 660, w / 1180));
    if (scale > 0.985) scale = 1;
    root.style.zoom = scale === 1 ? "" : String(scale);
    for (const unit of ["vh", "vw", "dvh", "svh", "lvh", "vmin", "vmax"]) {
      if (scale === 1) root.style.removeProperty(`--${unit}`); else root.style.setProperty(`--${unit}`, `${1 / scale}${unit}`);
    }
  };
  Object.defineProperty(window, "innerWidth", { configurable: true, get: () => width.get.call(window) / scale });
  Object.defineProperty(window, "innerHeight", { configurable: true, get: () => height.get.call(window) / scale });
  // 코드가 만든 누르기(AUTO 모드)는 이미 줄이기 전의 길이로 적혀 있다.
  for (const [owner, names] of [[MouseEvent.prototype, ["clientX", "clientY", "x", "y", "pageX", "pageY"]], ...(window.Touch ? [[Touch.prototype, ["clientX", "clientY", "pageX", "pageY"]]] : [])]) {
    for (const name of names) {
      const found = real(owner, name);
      if (found?.get) Object.defineProperty(owner, name, { ...found, get() { const value = found.get.call(this); return scale === 1 || this.isTrusted === false ? value : value / scale; } });
    }
  }
  const smaller = (box) => scale === 1 ? box : new DOMRect(box.x / scale, box.y / scale, box.width / scale, box.height / scale);
  const rect = Element.prototype.getBoundingClientRect, matrix = SVGGraphicsElement.prototype.getScreenCTM, at = Document.prototype.elementFromPoint;
  Element.prototype.getBoundingClientRect = function getBoundingClientRect() { return smaller(rect.call(this)); };
  SVGGraphicsElement.prototype.getScreenCTM = function getScreenCTM() {
    const found = matrix.call(this);
    if (found && scale !== 1) for (const key of ["a", "b", "c", "d", "e", "f"]) found[key] /= scale;
    return found;
  };
  Document.prototype.elementFromPoint = function elementFromPoint(x, y) { return at.call(this, x * scale, y * scale); };
  fit();
  addEventListener("resize", fit);
  return { get scale() { return scale; } };
})();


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
// 초대 주소로 처음 온 친구에게는 초대한 사람의 스타일로 보여 준다. 저장하지는 않는다.
const cameWith = new URLSearchParams(location.search);
showUiStyle(readUiStyle() || (cameWith.has("room") && cameWith.get("style")) || "");

// 고르기 전에 어떤 모습인지 보이도록, 작은 창 그림에 그 스타일의 색을 그대로 입힌다.
function uiStyleTiles() {
  const now = uiStyle();
  return `<div class="style-choices">${UI_STYLES.map(([id, name]) => `<button type="button" data-ui-style-choice="${id}" aria-pressed="${id === now}"><span class="style-sample" data-ui-style="${id}" aria-hidden="true"><i class="style-sample-window"><i></i><i></i><i></i></i></span><b>${name}</b></button>`).join("")}</div>`;
}
function styleSettings() { return uiStyleTiles(); }

/* ---------- 처음 온 사람에게 묻기 ---------- */

// 이 브라우저에 고른 스타일이 없으면 첫 화면보다 먼저 세계를 고르게 한다(welcome.js).
// 친구가 보낸 초대 주소로 온 사람은 바로 방에 들어가야 하므로 묻지 않는다. 검색 로봇에게도 묻지 않는다.
const firstVisit = !readUiStyle() && !cameWith.has("room") && !/bot|crawl|spider|lighthouse|slurp|yeti|daum/i.test(navigator.userAgent);
if (firstVisit) document.documentElement.classList.add("is-welcome");
function askUiStyleOnce() {
  if (!firstVisit) return;
  document.head.append(Object.assign(document.createElement("script"), { src: fileUrl("welcome.js"), onerror: () => document.documentElement.classList.remove("is-welcome") }));
}
