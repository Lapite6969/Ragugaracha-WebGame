"use strict";

// 프로필 테두리 그림. 색은 정해 두지 않고 플레이어 색(--player-color)의 밝고 어두운 단계로만 칠한다.
// 29x29칸이고 가운데 15x15칸은 프로필 자리다. 글자: 1 플레이어 색, 2 밝은 색, 3 어두운 색, 4 흰색
const PROFILE_FRAMES = Object.freeze({
  // small, big: 왼쪽 위 모서리(나머지는 뒤집어 쓴다), edge: 변의 가운데부터 바깥으로 8칸, emblem: 위아래 장식
  window: { name: "창틀", edge: "....2...", small: ["2222", "2112", "2112", "2222"],
    big: ["222222", "211112", "212212", "212212", "211112", "222222"],
    emblem: ["111111111", "122212221", "122212221", "111111111", "122212221", "111111111"] },
  brick: { name: "벽돌", edge: "....11.1", small: ["1.11", "1111", "1313", "1111"],
    big: ["11..11", "11..11", "111111", "131131", "111111", "113311"],
    emblem: ["11.111.11", "11.111.11", "111111111", ".1311131.", ".1113111.", ".1133311."] },
  vine: { name: "넝쿨", edge: "....2.2.", small: [".22.", "2212", "2122", ".22."],
    big: ["..222.", ".22122", "221222", "212221", "22211.", ".221.1"],
    emblem: ["..22.22..", ".2222222.", "..24442..", ".2244422.", "..24442..", "..22.22.."] },
  gear: { name: "톱니", edge: "....1.1.", small: ["1.11", ".11.", ".11.", "11.1"],
    big: [".1..1.", "111111", ".1331.", ".1331.", "111111", ".1..1."],
    emblem: [".1.1.1.1.", ".1111111.", "111333111", ".1134311.", "111333111", ".1111111."] },
  star: { name: "별", edge: ".....4..", small: [".2..", "222.", ".2..", "...."],
    big: ["..22..", "..22..", "222222", ".2442.", ".2222.", "22..22"],
    emblem: ["....2....", "...222...", "222242222", ".2244422.", "..22222..", ".22...22."] },
  wave: { name: "물결", edge: "....22.2", small: [".22.", "2..2", "2.22", ".2.."],
    big: [".2222.", "2....2", "2.22.2", "2.2..2", "2.2222", ".2...."],
    emblem: ["..22222..", ".2121212.", "212121212", "212121212", ".2121212.", "..21112.."] },
  chain: { name: "사슬", edge: "....111.", small: ["111.", "1.11", "1111", ".1.1"],
    big: ["1111..", "1..1..", "1.1222", "1122.2", "..2..2", "..2222"],
    emblem: ["...222...", "..2...2..", "..2...2..", ".1111111.", ".1113111.", ".1111111."] },
  roach: { name: "바퀴", edge: "....1..1", small: ["2..2", ".11.", ".11.", "2..2"],
    big: ["2....2", ".2..2.", "..11..", "211112", ".1331.", "2.11.2"],
    emblem: ["2.......2", ".2.....2.", "..21112..", ".1113111.", "211131112", ".1113111."] },
});
const PROFILE_FRAME_STAGES = 10;
// 순위로만 얻는 장식: 8단계 월계관, 9단계 날개, 10단계 왕관
const PROFILE_LAUREL = ["....22", "...22.", ".2.2..", "2212..", ".212..", "...12.", ".2212.", "2221..", "...12.", ".2212.", "..221.", "....12", "...222"];
const PROFILE_WING = ["22....", "221...", "2221..", ".2221.", "222211", "2222.1", ".22222", ".2221.", "..2222", "..221.", "...222", "....22"];
const PROFILE_CROWN = ["4.....4.....4", "1.....1.....1", "11...111...11", "121.11211.121", "1221122211221", "1111111111111", "1411411141141"];

// 단계마다 그림이 하나씩 더해진다.
function profileFramePixels(id, stage) {
  const art = PROFILE_FRAMES[id], last = 28, cells = new Map();
  const put = (x, y, shade) => { if (x >= 0 && y >= -4 && x <= last && y <= last && !(x >= 7 && x <= 21 && y >= 7 && y <= 21)) cells.set(`${x},${y}`, shade); };
  // 조각마다 어두운 윤곽선을 먼저 둘러, 겹쳐도 서로 구분되게 한다(3단계부터).
  const stamp = (pixels) => {
    if (stage >= 3) for (const [x, y] of pixels) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(x + dx, y + dy, "3");
    for (const [x, y, shade] of pixels) put(x, y, shade);
  };
  const sprite = (rows, left, top, { flipX = false, flipY = false } = {}) => stamp(rows.flatMap((row, y) => [...row].flatMap((shade, x) =>
    shade === "." ? [] : [[flipX ? last - left - x : left + x, flipY ? last - top - y : top + y, shade]])));
  // 프로필을 한 바퀴 두른다. depth 1은 프로필 바로 바깥이다. 창문처럼 위와 왼쪽은 밝고 아래와 오른쪽은 어둡다.
  const ring = (depth, light, dark = light) => {
    const from = 7 - depth, to = 21 + depth;
    for (let at = from; at <= to; at += 1) { put(at, to, dark); put(to, at, dark); }
    for (let at = from; at < to; at += 1) { put(at, from, light); put(from, at, light); }
  };

  if (stage >= 8) for (const flipX of [false, true]) sprite(stage >= 9 ? PROFILE_WING : PROFILE_LAUREL, 0, 8, { flipX });
  if (stage >= 3) ring(3, "3");
  if (stage >= 2) ring(2, "2", "1");
  ring(1, stage >= 7 ? "3" : "1");
  if (stage >= 6 && stage < 8) stamp([...art.edge].flatMap((shade, offset) => shade === "." ? [] : [14 - offset, 14 + offset].flatMap((at) => [[4, at, shade], [24, at, shade]])));
  if (stage >= 6) stamp([...art.edge].flatMap((shade, offset) => shade === "." ? [] : [14 - offset, 14 + offset].flatMap((at) => [[at, 4, shade], [at, 24, shade]])));
  const corner = stage >= 4 ? art.big : art.small;
  for (const flipX of [false, true]) for (const flipY of [false, true]) sprite(corner, 7 - corner[0].length, 7 - corner.length, { flipX, flipY });
  if (stage >= 7) sprite(art.emblem.slice(0, 5), 10, 1, { flipY: true });
  if (stage >= 10) sprite(PROFILE_CROWN, 8, -3);
  else if (stage >= 5) sprite(art.emblem, 10, 1);
  return cells;
}

function profileFrameSymbol(id, stage) {
  const paths = {};
  for (const [key, shade] of profileFramePixels(id, stage)) {
    const [x, y] = key.split(",");
    paths[shade] = `${paths[shade] || ""}M${x} ${y}h1v1h-1z`;
  }
  return `<symbol id="profile-frame-${id}-${stage}" viewBox="0 0 29 29">${Object.keys(paths).sort().map((shade) => `<path class="frame-shade-${shade}" d="${paths[shade]}"/>`).join("")}</symbol>`;
}

// 처음 쓰는 그림만 만들어 두고, 그다음부터는 불러다 쓴다.
const profileFrameSymbols = new Set();
function profileFrameMarkup(frame) {
  const stage = Math.max(1, Math.min(PROFILE_FRAME_STAGES, Math.trunc(Number(frame?.stage)) || 1));
  if (!frame || !Object.hasOwn(PROFILE_FRAMES, frame.id)) return "";
  const key = `${frame.id}-${stage}`;
  if (!profileFrameSymbols.has(key)) {
    let sheet = document.getElementById("profileFrameSheet");
    if (!sheet) {
      sheet = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      sheet.id = "profileFrameSheet";
      sheet.setAttribute("aria-hidden", "true");
      document.body.append(sheet);
    }
    sheet.insertAdjacentHTML("beforeend", profileFrameSymbol(frame.id, stage));
    profileFrameSymbols.add(key);
  }
  return `<svg class="profile-frame frame-stage-${stage}" viewBox="0 0 29 29" aria-hidden="true"><use href="#profile-frame-${key}"/></svg>`;
}
