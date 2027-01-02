"use strict";

// 스킨 상점 창. 스타일의 꾸밈 규칙이 닿지 않게 따로 떼어 낸 자리(shadow)에 그린다.
// 목록에서 고르면 왼쪽에 바로 보이고, 누를 단추는 아래에 하나만 둔다.
const skinStore = { data: null, world: "", pick: "", host: null };
const skinPrice = (value) => LANG.code === "ko" ? `${Number(value).toLocaleString()}원` : `₩${Number(value).toLocaleString()}`;
const skinPerson = (id) => { const [world, person] = SKINS.pictureOf(id).split("-"); return CAST.heroOf(world, person)?.name[Math.max(0, ["ko", "en", "ja"].indexOf(LANG.code))] || ""; };
function skinTitle(id) {
  const kind = SKINS.kindOf(id);
  if (kind === "all") return LANG.t("모든 스킨");
  if (kind === "who") return skinPerson(id);
  if (kind === "dress") return `${skinPerson(id)} · ${LANG.t("전용 의상")}`;
  if (kind === "boss") return skinStore.data?.items.find((item) => item.id === id)?.names?.[Math.max(0, ["ko", "en", "ja"].indexOf(LANG.code))] || LANG.t("보스");
  if (kind === "set") return LANG.t(`${SKINS.WORLDS[SKINS.worldOf(id)]} 묶음`);
  return LANG.t(SKINS.KINDS[kind]);
}
function skinAbout(id) {
  const kind = SKINS.kindOf(id), parts = SKINS.contains(id);
  if (kind === "all") return `${LANG.t(`여덟 스타일의 스킨 ${parts.length}개 전부`)}${SKINS.bossSale() ? ` · ${LANG.t("보스는 따로")}` : ""}`;
  if (kind === "boss") return `${LANG.t("보스 스킨")} + ${LANG.t("배경음악")} "${LANG.t(MUSIC.bossTitle(songOf(id)))}"`;
  if (kind === "set") return LANG.t(`캐릭터 ${parts.filter((part) => SKINS.kindOf(part) === "who").length}명, 이름표, 연출`);
  if (kind === "who" && storyOfItem(id)) return LANG.t("이야기 + 테마 + 음악 + 내 모습");
  return LANG.t({ who: "캐릭터 + 기본 테마", dress: "여기서만 얻는 옷", plate: "모두에게 보이는 내 이름의 바탕", fx: "능력과 암살, 시작과 끝의 화면 효과" }[kind]);
}

// 캐릭터를 사면 열리는 이야기의 제목. 내용을 미리 알게 되므로 소개는 적지 않는다.
const STORY_TITLES = Object.freeze({
  "classic-haru": "어서 오세요|Welcome In|いらっしゃいませ",
  "classic-aoi": "주소 불명|Address Unknown|宛先不明",
  "classic-natsu": "끊지 마세요|Stay on the Line|切らないでください",
  "horror-ren": "늦은 대답|A Late Answer|遅れた返事",
  "pink-yume": "첫 번째 팬|Her First Fan|はじめてのファン",
  "pirate-nagi": "폭풍 선장의 항해 일지|The Log of Captain Storm|嵐の船長の航海日誌",
  "pirate-shiori": "보내지 않은 보고서|The Report I Never Sent|送らなかった報告書",
  "horror-sayo": "좋은 아침입니다|Good Morning|おはようございます",
  "horror-kaya": "마지막 한 사람|The Last One Down|最後の一人",
  "horror-nao": "퇴근하겠습니다|Clocking Out|お先に失礼します",
  "pink-momo": "답장이 올 때까지|Until You Write Back|お返事が来るまで",
  "cyber-rei": "빌린 이름|Borrowed Names|借りた名前",
  "cyber-jin": "식은 커피|Cold Coffee|冷めたコーヒー",
  "dungeon-kai": "꼴찌의 지도|The Map of Last Place|最下位の地図",
  "dungeon-saya": "1위의 얼굴|The Face of Number One|一位の顔",
  "space-toki": "열일곱 분|Seventeen Minutes|十七分",
  "space-kyo": "5분만 더|Five More Minutes|あと五分だけ",
  "dev-shin": "전설의 신입|The Legendary Rookie|伝説の新人",
  "dev-sae": "기록에 없음|Not on Record|記録になし",
});
// 이 물건을 사면 열리는 이야기의 주인공. 기본 테마의 이야기는 처음부터 무료라 없다.
function storyOfItem(id) {
  const world = SKINS.worldOf(id), hero = SKINS.pictureOf(id).split("-")[1], own = SKINS.STORIES[world] || [];
  if (world === SKINS.FREE || !SKINS.WORLDS[world] || !["who", "dress", "set"].includes(SKINS.kindOf(id))) return null;
  return { world, hero: own.length && !own.includes(hero) ? own[0] : hero, title: STORY_TITLES[`${world}-${hero}`] || STORY_TITLES[world] || STORY_TITLES[`${world}-${own[0]}`] };
}
const storeSay = (text) => text.split("|")[Math.max(0, ["ko", "en", "ja"].indexOf(LANG.code))];

// 다른 테마를 쓰고 있으면 그 테마로, 기본 테마면 아직 사지 않은 테마로 연다. 살 수 있는 보스가 있으면 그 테마가 먼저다.
const firstWorld = () => { const list = [uiStyle() === SKINS.FREE ? "" : uiStyle(), ...["pirate", ...Object.keys(SKINS.WORLDS)].filter((world) => !SKINS.hasTheme(world, myThings())), ...Object.keys(SKINS.WORLDS)].filter((world) => SKINS.WORLDS[world]); return list.find((world) => bossRows(world).length) || list[0]; };
// 보스는 지금 살 수 있는 것만 보인다. 이미 산 보스는 언제나 보인다.
const bossRows = (world) => SKINS.bossesOf(world).filter((id) => skinOwned(id) || bossForSale(id));
const songOf = (id) => MUSIC.bossTitle(SKINS.pictureOf(id)) ? SKINS.pictureOf(id) : `${SKINS.worldOf(id)}-boss`;
// pick 이 "boss" 나 "who" 이면 그 테마의 첫 보스나 첫 캐릭터를 고른 채로 연다.
async function openSkinStore(world = "", pick = "") {
  countStep("shop_open");
  skinStore.world = world || firstWorld();
  skinStore.pick = pick === "boss" ? bossRows(skinStore.world)[0] || "" : pick === "who" ? SKINS.partsOf(skinStore.world).find((id) => SKINS.kindOf(id) === "who") : pick;
  if (!skinStore.host) {
    const host = skinStore.host = document.createElement("div");
    host.id = "skinStore";
    host.attachShadow({ mode: "open" }).innerHTML = `<link rel="stylesheet" href="${fileUrl("frames.css")}" /><link rel="stylesheet" href="${fileUrl("skin-store.css")}" /><div class="shade" part="shade"></div>`;
    host.shadowRoot.addEventListener("click", skinStoreClick);
    // 상점의 꾸밈이 늦게 오면 자리가 바뀌므로 다시 맞춘다.
    host.shadowRoot.querySelector('link[href*="skin-store"]').addEventListener("load", () => { if (skinStore.pick) showPicked(); });
    host.addEventListener("keydown", (event) => { if (event.key === "Escape") closeSkinStore(); });
    document.body.append(host);
  }
  skinStore.host.hidden = false;
  renderSkinStore();
  await loadSkinData();
  if (pick) showPicked();
}
// 고른 물건과 테마가 목록 밖에 숨지 않게 한다.
function showPicked() {
  const root = skinStore.host.shadowRoot, row = root.querySelector('.row[aria-pressed="true"]'), tab = root.querySelector('nav [aria-pressed="true"]');
  if (row) { const list = root.querySelector(".list"); list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top - (list.clientHeight - row.offsetHeight) / 2; }
  if (tab) tab.parentElement.scrollLeft = tab.offsetLeft - tab.parentElement.offsetLeft - 40;
}
async function loadSkinData() {
  try {
    const response = await fetch("/api/skins", { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error();
    skinStore.data = await response.json();
  } catch { skinStore.data = { open: false, items: [], account: null, failed: true }; }
  renderSkinStore();
  if (skinStore.data.account) warmPayment();
  // 보스전을 이겼는지는 이야기의 목차로 안다.
  if (SKINS.bossSale() && !globalThis.STORY_BOOKS) loadStory().then(renderSkinStore).catch(() => {});
}
function closeSkinStore() {
  MUSIC.hush();
  if (skinStore.host) skinStore.host.hidden = true;
  THEME_FX.wear("");
}
// 보스의 곡 미리듣기. 누르면 30초가 나오고, 한 번 더 누르거나 다른 것을 고르거나 상점을 닫으면 멈춘다.
function hearButton(song, failed = false) {
  const now = MUSIC.hearing?.id === song ? MUSIC.hearing : null, playing = Boolean(now?.since);
  return `<button type="button" class="hear" data-hear="${song}" aria-pressed="${Boolean(now)}"><i class="${playing ? "is-on" : now ? "is-wait" : ""}" aria-hidden="true"></i><span><b>${esc(LANG.t(MUSIC.BOSS_SONGS[song]))}</b><small>${LANG.t(failed ? "음악을 받지 못했습니다. 다시 눌러 주세요." : playing ? "멈추기" : now ? "불러오는 중입니다." : "30초 미리듣기")}</small></span></button>`;
}
function paintHear(failed) {
  const old = skinStore.host.shadowRoot.querySelector(".hear"), focused = old && skinStore.host.shadowRoot.activeElement === old;
  if (!old) return;
  old.outerHTML = hearButton(old.dataset.hear, failed === true);
  runHear();
  if (focused) skinStore.host.shadowRoot.querySelector(".hear").focus();
}
// 화면을 다시 그려도 진행 막대는 듣던 곳에서 이어진다.
function runHear() { if (MUSIC.hearing?.since) skinStore.host.shadowRoot.querySelector(".hear")?.style.setProperty("--at", `${Math.round(MUSIC.hearing.since - performance.now())}ms`); }
const skinOwned = (id) => (skinStore.data?.account?.owned || []).includes(id);
// 무료 기간에 사지 않고 쓸 수 있는 것
const skinFree = (id) => !skinOwned(id) && myThings().includes(id);
const skinInUse = (id) => Object.values(skinStore.data?.account?.use || {}).includes(id);
function skinPriceOf(id) { return skinStore.data?.items.find((item) => item.id === id) || { price: SKINS.quote(id).price, full: SKINS.quote(id).full }; }

function renderSkinStore() {
  const { data } = skinStore, own = data?.account, mine = own?.owned || [];
  if (skinStore.world === "mine" && data && !mine.length) skinStore.world = firstWorld();
  // "내 스킨"에는 가진 것만 모으고, 배경은 고른 스킨의 스타일로 보여 준다.
  const isMine = skinStore.world === "mine", parts = isMine ? mine : SKINS.partsOf(skinStore.world);
  const pick = isMine && !data ? "who-pink-momo" : skinStore.pick ||= (isMine ? own?.use.who : bossRows(skinStore.world)[0]) || parts.find((id) => SKINS.kindOf(id) === "dress") || parts.find((id) => SKINS.kindOf(id) === "who") || parts[0] || "who-pink-momo";
  const world = SKINS.WORLDS[SKINS.worldOf(pick)] ? SKINS.worldOf(pick) : isMine ? "pink" : skinStore.world, set = `set-${world}`;
  const kind = SKINS.kindOf(pick), people = SKINS.PEOPLE[world], single = !["set", "all"].includes(kind);
  // 이름표나 연출을 고르면 지금 쓰는 캐릭터나 그 스타일의 첫 캐릭터 위에 보여 준다.
  const shown = ["who", "dress", "boss"].includes(kind) ? [SKINS.pictureOf(pick)] : kind === "set" ? people : kind === "all" ? Object.values(SKINS.PEOPLE).map((list) => list[0]) 
    : [own?.use.who ? SKINS.pictureOf(own.use.who) : people[0]];
  const plate = kind === "plate" || !single ? world : own?.use.plate?.slice(6) || "";
  const row = (id) => {
    const { price, full } = skinPriceOf(id), bundle = !["who", "plate", "fx", "dress", "boss"].includes(SKINS.kindOf(id)), face = ["who", "dress", "boss"].includes(SKINS.kindOf(id));
    const state = skinInUse(id) ? LANG.t("쓰는 중") : skinOwned(id) || !price ? LANG.t("가지고 있음") : skinFree(id) ? LANG.t("무료") : skinPrice(price);
    return `<li><button type="button" class="row${bundle ? " is-bundle" : ""}" data-pick="${id}" aria-pressed="${id === pick}">
      ${face ? `<img src="${SKINS.fileOf(SKINS.pictureOf(id), "face")}" alt="" loading="lazy" />` : `<i class="mark is-${SKINS.kindOf(id)}" data-world="${SKINS.worldOf(id)}" aria-hidden="true"></i>`}
      <span><b>${esc(isMine && ["plate", "fx"].includes(SKINS.kindOf(id)) ? LANG.t(`${SKINS.WORLDS[SKINS.worldOf(id)]} ${SKINS.KINDS[SKINS.kindOf(id)]}`) : skinTitle(id))}</b><small>${esc(skinAbout(id))}</small></span>
      <em class="${skinInUse(id) || skinOwned(id) || !price ? "is-own" : ""}">${price && (full > price || skinFree(id)) ? `<s>${skinPrice(full)}</s>` : ""}${state}</em></button></li>`;
  };
  const { price } = skinPriceOf(pick), has = single && (skinOwned(pick) || skinFree(pick)), using = skinInUse(pick);
  const act = !data ? ["", LANG.t("불러오는 중입니다."), true]
    : !own ? ["login", LANG.t(data.failed ? "다시 불러오기" : "Google 계정 연결"), false]
      : has ? ["use", LANG.t(using ? "빼기" : skinFree(pick) ? "무료로 쓰기" : "쓰기"), false]
        : !price ? ["", LANG.t("가지고 있음"), true]
          : data.open ? ["buy", LANG.t(`${skinPrice(price)}에 사기`), false] : ["", LANG.t("지금은 결제할 수 없습니다"), true];
  const shade = skinStore.host.shadowRoot.querySelector(".shade");
  const top = shade.querySelector(".list")?.scrollTop || 0, left = shade.querySelector("nav")?.scrollLeft || 0, tale = storyOfItem(pick);
  shade.innerHTML = `<section class="store" role="dialog" aria-modal="true" aria-label="${LANG.t("스킨 상점")}" data-world="${world}">
    <header><h2>${LANG.t("스킨 상점")}</h2><nav>${[...(mine.length ? [["mine", "내 스킨"]] : []), ...Object.entries(SKINS.WORLDS)].map(([id, name]) => `<button type="button" data-world-pick="${id}" aria-pressed="${id === skinStore.world}">${LANG.t(name)}</button>`).join("")}</nav><button type="button" class="close" data-close aria-label="${LANG.t("닫기")}">×</button></header>
    <div class="stage" data-world="${world}"><div class="people is-${shown.length > 3 ? "crowd" : shown.length > 1 ? "trio" : "one"}">${shown.map((id) => `<img src="${SKINS.fileOf(id, "m")}" alt="" />`).join("")}</div>${tale ? `<button type="button" class="shot" data-shot aria-label="${LANG.t("테마 화면 크게 보기")}"><img src="./assets/themes/shot-${world}.webp" alt="" /><span>${LANG.t("이 테마의 화면")}</span></button><div class="taste"><b>${esc(storeSay(tale.title))}</b></div>` : ""}${kind === "boss" ? hearButton(songOf(pick)) : ""}<mark class="name-plate" data-plate="${plate}">${esc(userNickname() === "게스트" ? LANG.t("게스트") : userNickname())}</mark></div>
    <div class="side"><ul class="list">${(isMine ? parts : [...bossRows(skinStore.world), ...(SKINS.giftOn() ? parts : [set, ...parts, "all-all"])]).map(row).join("")}<li><button type="button" class="row is-frame" data-frames><i class="mark is-frame" aria-hidden="true"></i><span><b>${LANG.t("프로필 테두리")}</b><small>${LANG.t("뽑기 5,000원 · 나올 확률은 모두 같습니다")}</small></span></button></li></ul>
      <div class="acts">${tale && kind !== "set" && has ? `<button type="button" class="act" data-act="story">${LANG.t("이야기 보기")}</button>` : ""}<button type="button" class="act${tale && kind !== "set" && has ? " is-second" : ""}" data-act="${act[0]}" ${act[2] ? "disabled" : ""}>${act[1]}</button></div>
      <p>${SKINS.giftOn() ? `<b>${LANG.t("1월 30일까지 모두 무료입니다.")}</b> ${LANG.t("1월 31일에 모두 회수되고, 저절로 결제되지 않습니다.")} ` : ""}${tale && has && uiStyle() !== world ? `${LANG.t("화면 테마는 설정의 테마에서 바꿉니다.")} ` : ""}${["who", "set", "all"].includes(kind) && !SKINS.giftOn() ? `${LANG.t("캐릭터를 입으면 게임 안내가 그 목소리로 나오고, 온라인 대전과 랭킹전에 봇으로도 찾아옵니다.")} ` : ""}${LANG.t("모습만 바뀌고 능력은 그대로입니다.")} <button type="button" class="link" data-refund>${LANG.t("환불 규정")}</button></p></div></section>`;
  shade.querySelector(".list").scrollTop = top; shade.querySelector("nav").scrollLeft = left;
  if (kind === "boss") shade.querySelector(".people").style.setProperty("--face", `${SKINS.BOSS_FACE[SKINS.pictureOf(pick)] || 30}%`);
  runHear();
}
async function skinStoreClick(event) {
  if (event.target.classList.contains("shade")) { closeSkinStore(); return; }
  const button = event.target.closest("button");
  if (!button) return;
  const { pick, worldPick, act } = button.dataset;
  if (button.hasAttribute("data-close")) { closeSkinStore(); return; }
  if (button.hasAttribute("data-refund")) { closeSkinStore(); showRefundRules(); return; }
  if (button.dataset.hear) { void MUSIC.hear(button.dataset.hear, paintHear); return; }
  if (button.hasAttribute("data-shot")) { button.classList.toggle("is-big"); return; }
  if (button.hasAttribute("data-frames")) { closeSkinStore(); void showFrameShop(); return; }
  if (worldPick || pick) MUSIC.hush();
  if (worldPick) { Object.assign(skinStore, { world: worldPick, pick: "" }); THEME_FX.wear(""); renderSkinStore(); return; }
  if (pick) {
    skinStore.pick = pick;
    renderSkinStore();
    // 연출은 고르는 순간 한 번 보여 준다.
    if (SKINS.kindOf(pick) === "fx") { THEME_FX.wear(SKINS.worldOf(pick)); FX.wash("#d00024", { alpha: .5, life: 900 }); FX.burst(innerWidth * .3, innerHeight * .5, { color: "#ff5d73", count: 60, power: 560, sparks: .7 }); setTimeout(() => THEME_FX.wear(""), 1_200); }
    return;
  }
  if (act === "login") { if (skinStore.data?.failed) { skinStore.data = null; renderSkinStore(); void loadSkinData(); } else { closeSkinStore(); openGoogleConnectModal(); } return; }
  if (act === "buy") { location.assign(`/pay.html?item=${encodeURIComponent(skinStore.pick)}`); return; }
  if (act === "story") { const tale = storyOfItem(skinStore.pick); closeSkinStore(); storyChoose(tale.hero, tale.world); void openStoryMode(); return; }
  if (act !== "use") return;
  const id = skinStore.pick, slot = SKINS.SLOTS[SKINS.kindOf(id)];
  button.disabled = true;
  try {
    const response = await fetch("/api/skins/use", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slot, id: skinInUse(id) ? null : id }) }), body = await response.json();
    if (!response.ok) throw new Error(body.error);
    skinStore.data.account.use = body.use;
  } catch (error) { toast(error.message || "스킨을 바꾸지 못했습니다."); }
  renderSkinStore();
}
