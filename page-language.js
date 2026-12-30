"use strict";

// 첫 화면(index.html)을 내보낼 때 접속한 나라와 언어를 적어 넣는다. server.js와 cloudflare/worker.js가 함께 쓴다.
// 실제 글은 브라우저에서 lang.js가 바꾼다. 여기서는 검색 결과에 보이는 제목과 설명만 바꾼다.
const SITE = "https://ragugaracha.app/";
const PAGES = {
  en: {
    title: "라꾸까라차 (Ragugaracha) — Online Mafia Game",
    description: "Ragugaracha is a real-time chase on a map of Gangnam, Seoul. Follow the traces of the Mafia and find the culprit with your fellow citizens, right in your browser.",
  },
  ja: {
    title: "라꾸까라차 (Ragugaracha) — オンラインマフィア推理ゲーム",
    description: "ソウル・カンナムの地図の上で繰り広げられるリアルタイム追跡戦（Ragugaracha）。マフィアの痕跡を追い、市民と一緒に犯人を見つけましょう。",
  },
};

// 스타일이 적힌 주소(?style=pirate)와 초대 주소(?room=)를 붙였을 때 보일 글. 그림은 assets/share 에 있다. "한국어|영어|일본어" 순서다.
const STYLES = {
  classic: ["막차가 끊긴 강남, 범인은 우리 중에|The last bus is gone, and the culprit is one of us|終バスの消えた街、犯人はこの中に", "버스 카드 한 장으로 누명을 벗어 보세요.|Clear your name with a single bus card.|バスカード一枚で濡れ衣を晴らしましょう。"],
  horror: ["촛불이 꺼지면 한 사람이 사라진다|When the candles go out, someone vanishes|ろうそくが消えると、一人いなくなる", "잠긴 산장에서 숨은 살인마를 찾는 추리 게임.|Find the killer hiding in a locked lodge.|閉ざされた山荘で殺人鬼を探す推理ゲーム。"],
  pink: ["생일 케이크를 훔쳐 간 냥이를 찾아라|Who stole the birthday cake?|誕生日ケーキを盗んだのはだれ？", "귀여운 친구들과 함께하는 달콤한 추리 게임.|A sweet whodunit with adorable friends.|かわいい仲間と楽しむ、あまい推理ゲーム。"],
  cyber: ["10분 뒤, 내 이름이 지워진다|In ten minutes, my name gets erased|10分後、私の名前が消される", "네온 도시에 숨은 해커를 찾아내세요.|Find the hacker hiding in a neon city.|ネオンの街に潜むハッカーを見つけ出せ。"],
  dungeon: ["내 얼굴을 한 괴물이 파티에 숨었다|A monster with my face joined the party|私の顔をした怪物がパーティーにいる", "횃불을 들고 던전의 배신자를 찾는 추리 게임.|Take a torch and find the traitor in the dungeon.|たいまつを手に、ダンジョンの裏切り者を探せ。"],
  pirate: ["이 배에 배신자가 타고 있다|There is a traitor aboard this ship|この船に裏切り者が乗っている", "낡은 해도를 들고 난파선 항구의 반란자를 찾으세요.|Take the old chart and find the mutineer.|古い海図を手に、反乱者を探し出そう。"],
  space: ["승무원은 여덟, 심장 소리는 아홉|Eight crew members, nine heartbeats|乗組員は八人、心臓の音は九つ", "산소가 떨어지기 전에 숨어든 침입자를 찾으세요.|Find the intruder before the air runs out.|酸素が尽きる前に侵入者を見つけよう。"],
  dev: ["로그에 내 이름이 남아 있다|My name is in the log|ログに私の名前が残っている", "아침까지 서버를 멈춘 진짜 범인을 찾으세요.|Find who took the server down before morning.|朝までに、サーバーを止めた真犯人を探せ。"],
};
const INVITED = ["마피아 게임에 초대받았어요|You're invited to a Mafia game|マフィアゲームに招待されました", "누르면 설치 없이 친구가 있는 방으로 바로 들어갑니다.|Tap to jump straight into your friend's room. No download.|タップすると、インストールなしで友だちの部屋に入れます。"];
function shareCard(page, lang, style, room) {
  const words = room ? INVITED : STYLES[style];
  if (!words) return page;
  const [title, description] = words.map((text) => text.split("|")[Math.max(0, ["ko", "en", "ja"].indexOf(lang))]), end = page.indexOf("</head>");
  let head = page.slice(0, end).replace(/(<meta (?:name|property)="(?:og|twitter):(title|description)" content=")[^"]*"/g, (_, start, kind) => `${start}${kind === "title" ? `${title} — 라꾸까라차` : description}"`);
  if (Object.hasOwn(STYLES, style)) head = head.replace(/(property="og:image" content="[^"]*\/share\/)all\.jpg"/, `$1${style}.jpg"`);
  return head + page.slice(end);
}

// country: 두 글자 나라 이름(KR, JP …). 모르면 빈 글. lang: 주소의 ?lang= 값. agent: 브라우저 이름
function localizePage(html, { country = "", lang: asked = "", style = "", room = "", agent = "" } = {}) {
  // XX는 알 수 없음, T1은 Tor다.
  const region = /^[A-Z]{2}$/.test(country || "") && country !== "XX" ? country : "";
  // 한국과 일본에서 온 사람은 영어 검색 결과(?lang=en)로 들어와도 제목을 그 나라 말로 본다. 로봇에게는 주소대로 보낸다.
  const lang = asked && !/bot|crawl|spider|lighthouse|slurp|yeti|daum|facebookexternalhit|preview|scrap/i.test(agent || "") && { KR: "ko", JP: "ja" }[region] || asked;
  const words = Object.hasOwn(PAGES, lang || "") ? PAGES[lang] : null;
  const page = html.replace('<html lang="ko"', `<html lang="${words ? lang : "ko"}"${region ? ` data-region="${region}"` : ""}`);
  const known = Object.hasOwn(STYLES, style || "") ? style : "";
  if (!words) return shareCard(page, lang, known, room);
  const end = page.indexOf("</head>");
  let head = page.slice(0, end).replace(/<title>[^<]*<\/title>/, `<title>${words.title}</title>`);
  // 검색 결과의 글과 공유할 때 보이는 글(og:, twitter:)을 함께 바꾼다.
  head = head.replace(/(<meta (?:name|property)="(?:og:|twitter:)?(title|description)" content=")[^"]*"/g, (_, start, kind) => `${start}${words[kind]}"`);
  head = head.replace(`rel="canonical" href="${SITE}"`, `rel="canonical" href="${SITE}?lang=${lang}"`).replace(`property="og:url" content="${SITE}"`, `property="og:url" content="${SITE}?lang=${lang}"`);
  return shareCard(head + page.slice(end), lang, known, room);
}

module.exports = { localizePage };
