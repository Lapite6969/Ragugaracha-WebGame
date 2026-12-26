"use strict";

// 첫 화면(index.html)을 내보낼 때 접속한 나라와 언어를 적어 넣는다. server.js와 cloudflare/worker.js가 함께 쓴다.
// 실제 글은 브라우저에서 lang.js가 바꾼다. 여기서는 검색 결과에 보이는 제목과 설명만 바꾼다.
const SITE = "https://ragugaracha.app/";
const PAGES = {
  en: {
    title: "라꾸까라차 — Online Mafia Game",
    description: "Ragugaracha is a real-time chase on a map of Gangnam, Seoul. Follow the traces of the Mafia and find the culprit with your fellow citizens, right in your browser.",
  },
  ja: {
    title: "라꾸까라차 — オンラインマフィア推理ゲーム",
    description: "ソウル・カンナムの地図の上で繰り広げられるリアルタイム追跡戦（Ragugaracha）。マフィアの痕跡を追い、市民と一緒に犯人を見つけましょう。",
  },
};

// country: 두 글자 나라 이름(KR, JP …). 모르면 빈 글. lang: 주소의 ?lang= 값
function localizePage(html, { country = "", lang = "" } = {}) {
  // XX는 알 수 없음, T1은 Tor다.
  const region = /^[A-Z]{2}$/.test(country || "") && country !== "XX" ? country : "";
  const words = Object.hasOwn(PAGES, lang || "") ? PAGES[lang] : null;
  const page = html.replace('<html lang="ko">', `<html lang="${words ? lang : "ko"}"${region ? ` data-region="${region}"` : ""}>`);
  if (!words) return page;
  const title = /<title>([^<]*)<\/title>/.exec(page)?.[1], description = /<meta name="description" content="([^"]*)"/.exec(page)?.[1];
  const end = page.indexOf("</head>");
  let head = page.slice(0, end);
  if (title) head = head.replaceAll(title, words.title);
  if (description) head = head.replaceAll(description, words.description);
  head = head.replace(`rel="canonical" href="${SITE}"`, `rel="canonical" href="${SITE}?lang=${lang}"`).replace(`property="og:url" content="${SITE}"`, `property="og:url" content="${SITE}?lang=${lang}"`);
  return head + page.slice(end);
}

module.exports = { localizePage };
