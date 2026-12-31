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
  if (kind === "all") return `${LANG.t(`여덟 스타일의 스킨 ${parts.length}개 전부`)}${bossWorld() ? ` · ${LANG.t("보스는 따로")}` : ""}`;
  if (kind === "boss") return `${LANG.t("보스 스킨")} + ${LANG.t("배경음악")} "${LANG.t(MUSIC.BOSS_SONGS[SKINS.pictureOf(id)])}"`;
  if (kind === "set") return LANG.t(`캐릭터 ${parts.filter((part) => SKINS.kindOf(part) === "who").length}명, 이름표, 연출`);
  if (kind === "who" && storyOfItem(id)) return LANG.t("이야기 + 테마 + 음악 + 내 모습");
  return LANG.t({ who: "내 얼굴과 승리 장면 + 보스 테마곡", dress: "여기서만 얻는 옷", plate: "모두에게 보이는 내 이름의 바탕", fx: "능력과 암살, 시작과 끝의 화면 효과" }[kind]);
}

// 캐릭터를 사면 열리는 이야기. 사기 전에 무슨 이야기인지 알 수 있게 첫머리만 적는다. [제목, 소개]
const STORY_TASTE = Object.freeze({
  "classic-haru": ["어서 오세요|Welcome In|いらっしゃいませ", "편의점 직원은 하루에 이백 명을 만난다. 칠 년 동안, 그의 이름을 물어본 사람은 단 한 명이다.|The clerk meets two hundred people a day. In seven years, only one has ever asked for his name.|コンビニの店員は一日に二百人と会う。七年で、名前を聞いてくれたのはたった一人だった。"],
  "classic-aoi": ["주소 불명|Address Unknown|宛先不明", "동네 사람 이름을 전부 외우는 배달부에게, 주소 없는 편지가 온다. 편지를 받은 집에서는 그날 밤 꼭 사건이 난다.|A mail carrier who knows every name in town gets a letter with no address. Every home that receives one is struck that very night.|町じゅうの名前を覚えている配達員に、宛先のない手紙が届く。手紙を受け取った家では、その夜かならず事件が起きる。"],
  "horror-ren": ["늦은 대답|A Late Answer|遅れた返事", "산장지기 렌은 사요가 무슨 말을 해도 대답해 준다. 아침 인사만 빼고.|Ren, the lodge keeper, answers everything Sayo says. Everything but good morning.|山荘番のレンは、サヨの言葉に何でも答える。朝の挨拶だけを除いて。"],
  "pink-yume": ["첫 번째 팬|Her First Fan|はじめてのファン", "온 마을이 유메를 안다. 그런데 유메에게 답장한 사람은, 한 명도 없다.|The whole town knows Yume. Yet not one person has ever written her back.|町じゅうがユメを知っている。なのに、ユメに返事をくれた人は一人もいない。"],
  "pirate-nagi": ["폭풍 선장의 항해 일지|The Log of Captain Storm|嵐の船長の航海日誌", "허풍쟁이 선장과 거짓말을 고쳐 주는 항해사. 지어낸 이름 하나가 온 바다를 속인다.|A bragging captain and the first mate who corrects every lie. One made-up name fools the whole sea.|ほら吹き船長と、うそを直す航海士。でっち上げた名前ひとつが、海じゅうをだます。"],
  "pirate-shiori": ["보내지 않은 보고서|The Report I Never Sent|送らなかった報告書", "시오리는 선장의 거짓말을 고쳐 주는 항해사다. 그리고 블랙코트의 첩자다.|Shiori is the first mate who corrects the captain's lies. She is also Blackcoat's spy.|シオリは、船長のうそを直す航海士。そして、ブラックコートのスパイだ。"],
  "horror-sayo": ["좋은 아침입니다|Good Morning|おはようございます", "손님은 일곱, 찻잔은 여덟. 안주인 사요의 아침 인사에는 아무도 대답하지 않는다.|Seven guests, eight cups. No one ever answers when Sayo says good morning.|お客は七人、カップは八つ。女主人サヨの朝の挨拶には、誰も返事をしない。"],
  "horror-kaya": ["마지막 한 사람|The Last One Down|最後の一人", "아무도 산에 두고 오지 않는 구조대원. 그런데 밤마다, 무전기에서 아직 산에 남은 사람의 목소리가 들린다.|A rescuer who never leaves anyone on the mountain. Yet every night, her radio carries the voice of someone still up there.|誰も山に置いてこない救助隊員。なのに毎晩、無線機から、まだ山に残っている人の声がする。"],
  "pink-momo": ["답장이 올 때까지|Until You Write Back|お返事が来るまで", "모모의 교환일기에는 매일 다정한 답장이 온다. 그런데 소라는, 일기를 받은 적이 없다고 한다.|Every day, a tender reply waits in Momo's exchange diary. But Sora says he never had the diary.|モモの交換日記には毎日やさしい返事が来る。でもソラは、日記なんて持っていないと言う。"],
  "cyber-rei": ["빌린 이름|Borrowed Names|借りた名前", "남의 이름을 빌려 어디든 들어가는 레이. 밤마다 세 시간, 팔에 모르는 글씨가 늘어난다.|Rei borrows names to walk in anywhere. For three hours every night, unknown handwriting grows on that arm.|他人の名前を借りて、どこへでも入るレイ。毎晩三時間、腕に知らない字が増えていく。"],
  "cyber-jin": ["식은 커피|Cold Coffee|冷めたコーヒー", "진은 남의 신분을 지어낸다. 버릇도, 좋아하는 것도 한 줄이면 된다. 그가 끝내 말하지 못한 것도, 단 한 줄이다.|Jin makes up other people's identities. A habit, a favorite thing: one line each is enough. What he can never bring himself to say is only one line, too.|ジンは他人の身分を作り上げる。癖も、好きなものも、一行あれば足りる。彼がどうしても言えなかったことも、たった一行だ。"],
  "dungeon-kai": ["꼴찌의 지도|The Map of Last Place|最下位の地図", "재능은 없지만 한 번 본 것은 잊지 않는 카이. 내려가며 그린 지도에, 범인은 처음부터 그려져 있었다.|Kai has no talent, but never forgets a thing once seen. The culprit was on the map from the very start.|才能はないが、一度見たものは忘れないカイ。降りながら描いた地図に、犯人は最初から描かれていた。"],
  "dungeon-saya": ["1위의 얼굴|The Face of Number One|一位の顔", "길드 1위 사야는 누구에게나 웃어 준다. 그 웃음은, 밤마다 숟가락 앞에서 연습한 것이다.|Saya, the guild's number one, has a smile for everyone. It is a smile practiced every night, in the back of a spoon.|ギルド一位のサヤは、誰にでも笑いかける。その笑顔は、毎晩スプーンの前で練習したものだ。"],
  space: ["산소가 5분 남았다|Five minutes of air left|酸素はあと5分", "함선이 나를 위험하다고 표시했다. 승무원은 여덟, 심장 소리는 아홉.|The ship marked me as a danger. Eight crew members, nine heartbeats.|艦が私を危険と表示した。乗員は8人、心拍は9つ。"],
  dev: ["로그에 남은 내 이름|My name is in the log|ログに残った私の名前", "내 계정이 서버를 멈췄다. 아침까지 진짜 범인을 못 찾으면 내 자리는 없다.|My account took the server down. If I can't find who did it by morning, I'm out.|私のアカウントがサーバーを止めた。朝までに犯人を見つけないと、席がなくなる。"],
});
// 이 물건을 사면 열리는 이야기의 주인공. 기본 테마의 이야기는 처음부터 무료라 없다.
function storyOfItem(id) {
  const world = SKINS.worldOf(id), hero = SKINS.pictureOf(id).split("-")[1], own = SKINS.STORIES[world] || [];
  if (world === SKINS.FREE || !SKINS.WORLDS[world] || !["who", "dress", "set"].includes(SKINS.kindOf(id))) return null;
  return { world, hero: own.length && !own.includes(hero) ? own[0] : hero, taste: STORY_TASTE[`${world}-${hero}`] || STORY_TASTE[world] || STORY_TASTE[`${world}-${own[0]}`] };
}
const storeSay = (text) => text.split("|")[Math.max(0, ["ko", "en", "ja"].indexOf(LANG.code))];

// 상점은 보스부터 보여 준다. 다른 테마를 쓰고 있으면 그 테마로, 기본 테마면 아직 사지 않은 테마로 연다.
const bossWorld = () => [uiStyle() === SKINS.FREE ? "" : uiStyle(), ...["pirate", ...Object.keys(SKINS.WORLDS)].filter((world) => !SKINS.hasTheme(world, myThings())), ...Object.keys(SKINS.WORLDS)].find((world) => SKINS.WORLDS[world] && SKINS.bossesOf(world).length) || "";
// 보스는 이야기에서 그 보스전을 이긴 사람만 살 수 있다.
const bossBeaten = (id) => { const [world, stage] = SKINS.pictureOf(id).split("-"); return Object.entries(globalThis.STORY_BOOKS?.[world] || {}).some(([way, book]) => storyOwn(world, way).done.some((number) => book.list[number - 1]?.f?.includes(Number(stage)))); };
// pick 이 "boss" 나 "who" 이면 그 테마의 첫 보스나 첫 캐릭터를 고른 채로 연다.
async function openSkinStore(world = "", pick = "") {
  countStep("shop_open");
  skinStore.world = world || bossWorld() || (uiStyle() === "pink" ? "pirate" : "pink");
  skinStore.pick = pick === "boss" ? SKINS.bossesOf(skinStore.world)[0] || "" : pick === "who" ? SKINS.partsOf(skinStore.world).find((id) => SKINS.kindOf(id) === "who") : pick;
  if (!skinStore.host) {
    const host = skinStore.host = document.createElement("div");
    host.id = "skinStore";
    host.attachShadow({ mode: "open" }).innerHTML = `<link rel="stylesheet" href="${document.querySelector('link[href*="frames.css"]').href}" /><link rel="stylesheet" href="${fileUrl("skin-store.css")}" /><div class="shade" part="shade"></div>`;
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
const skinInUse = (id) => Object.values(skinStore.data?.account?.use || {}).includes(id);
function skinPriceOf(id) { return skinStore.data?.items.find((item) => item.id === id) || { price: SKINS.quote(id).price, full: SKINS.quote(id).full }; }

function renderSkinStore() {
  const { data } = skinStore, own = data?.account, mine = own?.owned || [];
  if (skinStore.world === "mine" && data && !mine.length) skinStore.world = bossWorld() || "pink";
  // "내 스킨"에는 가진 것만 모으고, 배경은 고른 스킨의 스타일로 보여 준다.
  const isMine = skinStore.world === "mine", parts = isMine ? mine : SKINS.partsOf(skinStore.world);
  const pick = isMine && !data ? "who-pink-mochi" : skinStore.pick ||= (isMine ? own?.use.who : SKINS.bossesOf(skinStore.world)[0]) || parts.find((id) => SKINS.kindOf(id) === "dress") || parts.find((id) => SKINS.kindOf(id) === "who") || parts[0] || "who-pink-mochi";
  const world = SKINS.WORLDS[SKINS.worldOf(pick)] ? SKINS.worldOf(pick) : isMine ? "pink" : skinStore.world, set = `set-${world}`;
  const kind = SKINS.kindOf(pick), people = SKINS.PEOPLE[world], single = !["set", "all"].includes(kind);
  // 이름표나 연출을 고르면 지금 쓰는 캐릭터나 그 스타일의 첫 캐릭터 위에 보여 준다.
  const shown = ["who", "dress", "boss"].includes(kind) ? [SKINS.pictureOf(pick)] : kind === "set" ? people : kind === "all" ? Object.values(SKINS.PEOPLE).map((list) => list[0]) 
    : [own?.use.who ? SKINS.pictureOf(own.use.who) : people[0]];
  const plate = kind === "plate" || !single ? world : own?.use.plate?.slice(6) || "";
  const row = (id) => {
    const { price, full, soon } = skinPriceOf(id), bundle = !["who", "plate", "fx", "dress", "boss"].includes(SKINS.kindOf(id)), face = ["who", "dress", "boss"].includes(SKINS.kindOf(id));
    const state = soon ? skinPrice(price) : skinInUse(id) ? LANG.t("쓰는 중") : skinOwned(id) || !price ? LANG.t("가지고 있음") : skinPrice(price);
    return `<li><button type="button" class="row${bundle ? " is-bundle" : ""}" data-pick="${id}" aria-pressed="${id === pick}">
      ${face ? `<img src="${SKINS.fileOf(SKINS.pictureOf(id), "face")}" alt="" loading="lazy" />` : `<i class="mark is-${SKINS.kindOf(id)}" data-world="${SKINS.worldOf(id)}" aria-hidden="true"></i>`}
      <span><b>${esc(isMine && ["plate", "fx"].includes(SKINS.kindOf(id)) ? LANG.t(`${SKINS.WORLDS[SKINS.worldOf(id)]} ${SKINS.KINDS[SKINS.kindOf(id)]}`) : skinTitle(id))}</b><small>${esc(skinAbout(id))}</small></span>
      <em class="${skinInUse(id) || skinOwned(id) || !price ? "is-own" : ""}">${price && full > price ? `<s>${skinPrice(full)}</s>` : ""}${state}</em></button></li>`;
  };
  const { price, soon } = skinPriceOf(pick), has = single && skinOwned(pick), using = skinInUse(pick);
  const act = !data ? ["", LANG.t("불러오는 중입니다."), true]
    : soon ? ["", LANG.t("곧 나옵니다"), true]
    : !own ? ["login", LANG.t(data.failed ? "다시 불러오기" : "Google 계정 연결"), false]
      : has ? ["use", LANG.t(using ? "빼기" : "쓰기"), false]
        : !price ? ["", LANG.t("가지고 있음"), true]
          : kind === "boss" && !bossBeaten(pick) ? ["", LANG.t("보스전을 이기면 살 수 있습니다"), true]
          : data.open ? ["buy", LANG.t(`${skinPrice(price)}에 사기`), false] : ["", LANG.t("지금은 결제할 수 없습니다"), true];
  const shade = skinStore.host.shadowRoot.querySelector(".shade");
  const top = shade.querySelector(".list")?.scrollTop || 0, tale = storyOfItem(pick);
  shade.innerHTML = `<section class="store" role="dialog" aria-modal="true" aria-label="${LANG.t("스킨 상점")}" data-world="${world}">
    <header><h2>${LANG.t("스킨 상점")}</h2><nav>${[...(mine.length ? [["mine", "내 스킨"]] : []), ...Object.entries(SKINS.WORLDS)].map(([id, name]) => `<button type="button" data-world-pick="${id}" aria-pressed="${id === skinStore.world}">${LANG.t(name)}</button>`).join("")}</nav><button type="button" class="close" data-close aria-label="${LANG.t("닫기")}">×</button></header>
    <div class="stage" data-world="${world}"><div class="people is-${shown.length > 3 ? "crowd" : shown.length > 1 ? "trio" : "one"}">${shown.map((id) => `<img src="${SKINS.fileOf(id, "m")}" alt="" />`).join("")}</div>${tale ? `<button type="button" class="shot" data-shot aria-label="${LANG.t("테마 화면 크게 보기")}"><img src="./assets/themes/shot-${world}.webp" alt="" /><span>${LANG.t("이 테마의 화면")}</span></button><div class="taste"><b>${esc(storeSay(tale.taste[0]))}</b><p>${esc(storeSay(tale.taste[1]))}</p></div>` : ""}${kind === "boss" ? hearButton(SKINS.pictureOf(pick)) : ""}<mark class="name-plate" data-plate="${plate}">${esc(userNickname() === "게스트" ? LANG.t("게스트") : userNickname())}</mark></div>
    <div class="side"><ul class="list">${(isMine ? parts : [...SKINS.bossesOf(skinStore.world), set, ...parts, "all-all"]).map(row).join("")}<li><button type="button" class="row is-frame" data-frames><i class="mark is-frame" aria-hidden="true"></i><span><b>${LANG.t("프로필 테두리")}</b><small>${LANG.t("뽑기 5,000원 · 나올 확률은 모두 같습니다")}</small></span></button></li></ul>
      <div class="acts">${tale && kind !== "set" && has ? `<button type="button" class="act" data-act="story">${LANG.t("이야기 보기")}</button>` : ""}<button type="button" class="act${tale && kind !== "set" && has ? " is-second" : ""}" data-act="${act[0]}" ${act[2] ? "disabled" : ""}>${act[1]}</button></div>
      <p>${["who", "set", "all"].includes(kind) ? `${LANG.t("산 캐릭터는 온라인 대전과 랭킹전에 봇으로도 찾아옵니다.")} ` : ""}${LANG.t("모습만 바뀌고 능력은 그대로입니다.")} <button type="button" class="link" data-refund>${LANG.t("환불 규정")}</button></p></div></section>`;
  shade.querySelector(".list").scrollTop = top;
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
  if (act === "story") { const tale = storyOfItem(skinStore.pick); closeSkinStore(); setUiStyle(tale.world); storyChoose(tale.hero, tale.world); void openStoryMode(); return; }
  if (act !== "use") return;
  const id = skinStore.pick, slot = SKINS.SLOTS[SKINS.kindOf(id)];
  button.disabled = true;
  try {
    const response = await fetch("/api/skins/use", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slot, id: skinInUse(id) ? null : id }) }), body = await response.json();
    if (!response.ok) throw new Error(body.error);
    skinStore.data.account.use = body.use;
    // 캐릭터를 쓰면 그 테마로 함께 바뀐다. 뺄 때는 테마를 그대로 둔다.
    if (slot === "who" && body.use.who === id) setUiStyle(SKINS.worldOf(id));
  } catch (error) { toast(error.message || "스킨을 바꾸지 못했습니다."); }
  renderSkinStore();
}
