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
  if (kind === "boss") return `${LANG.t("보스 스킨")} + ${LANG.t("배경음악")} "${LANG.t(MUSIC.BOSS_SONGS[`${SKINS.worldOf(id)}-boss`])}"`;
  if (kind === "set") return LANG.t(`캐릭터 ${parts.filter((part) => SKINS.kindOf(part) === "who").length}명, 이름표, 연출`);
  return LANG.t({ who: "모두에게 보이는 내 얼굴과 승리 장면", dress: "여기서만 얻는 옷", plate: "모두에게 보이는 내 이름의 바탕", fx: "능력과 암살, 시작과 끝의 화면 효과" }[kind]);
}

// 상점은 보스부터 보여 준다. 지금 스타일에 보스 그림이 있으면 그 스타일로, 없으면 보스가 있는 첫 스타일로 연다.
const bossWorld = () => [uiStyle(), ...Object.keys(SKINS.WORLDS)].find((world) => SKINS.WORLDS[world] && SKINS.bossesOf(world).length) || "";
// pick 이 "boss" 이면 그 스타일의 첫 보스를 고른 채로 연다.
async function openSkinStore(world = "", pick = "") {
  countStep("shop_open");
  skinStore.world = world || bossWorld() || (uiStyle() === "pink" ? "pirate" : "pink");
  skinStore.pick = pick === "boss" ? SKINS.bossesOf(skinStore.world)[0] || "" : pick;
  if (!skinStore.host) {
    const host = skinStore.host = document.createElement("div");
    host.id = "skinStore";
    host.attachShadow({ mode: "open" }).innerHTML = `<link rel="stylesheet" href="${document.querySelector('link[href*="frames.css"]').href}" /><link rel="stylesheet" href="${fileUrl("skin-store.css")}" /><div class="shade" part="shade"></div>`;
    host.shadowRoot.addEventListener("click", skinStoreClick);
    host.addEventListener("keydown", (event) => { if (event.key === "Escape") closeSkinStore(); });
    document.body.append(host);
  }
  skinStore.host.hidden = false;
  renderSkinStore();
  await loadSkinData();
  if (pick) skinStore.host.shadowRoot.querySelector('.row[aria-pressed="true"]')?.scrollIntoView({ block: "center" });
}
async function loadSkinData() {
  try {
    const response = await fetch("/api/skins", { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error();
    skinStore.data = await response.json();
  } catch { skinStore.data = { open: false, items: [], account: null, failed: true }; }
  renderSkinStore();
  if (skinStore.data.account) warmPayment();
}
function closeSkinStore() {
  if (skinStore.host) skinStore.host.hidden = true;
  THEME_FX.wear("");
}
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
          : data.open ? ["buy", LANG.t(`${skinPrice(price)}에 사기`), false] : ["", LANG.t("지금은 결제할 수 없습니다"), true];
  const shade = skinStore.host.shadowRoot.querySelector(".shade");
  const top = shade.querySelector(".list")?.scrollTop || 0;
  shade.innerHTML = `<section class="store" role="dialog" aria-modal="true" aria-label="${LANG.t("스킨 상점")}" data-world="${world}">
    <header><h2>${LANG.t("스킨 상점")}</h2><nav>${[...(mine.length ? [["mine", "내 스킨"]] : []), ...Object.entries(SKINS.WORLDS)].map(([id, name]) => `<button type="button" data-world-pick="${id}" aria-pressed="${id === skinStore.world}">${LANG.t(name)}</button>`).join("")}</nav><button type="button" class="close" data-close aria-label="${LANG.t("닫기")}">×</button></header>
    <div class="stage" data-world="${world}"><div class="people is-${shown.length > 3 ? "crowd" : shown.length > 1 ? "trio" : "one"}">${shown.map((id) => `<img src="${SKINS.fileOf(id, "m")}" alt="" />`).join("")}</div><mark class="name-plate" data-plate="${plate}">${esc(userNickname() === "게스트" ? LANG.t("게스트") : userNickname())}</mark></div>
    <div class="side"><ul class="list">${(isMine ? parts : [...SKINS.bossesOf(skinStore.world), set, ...parts, "all-all"]).map(row).join("")}<li><button type="button" class="row is-frame" data-frames><i class="mark is-frame" aria-hidden="true"></i><span><b>${LANG.t("프로필 테두리")}</b><small>${LANG.t("뽑기 5,000원 · 나올 확률은 모두 같습니다")}</small></span></button></li></ul>
      <button type="button" class="act" data-act="${act[0]}" ${act[2] ? "disabled" : ""}>${act[1]}</button>
      <p>${LANG.t("모습만 바뀌고 능력은 그대로입니다.")} <button type="button" class="link" data-refund>${LANG.t("환불 규정")}</button></p></div></section>`;
  shade.querySelector(".list").scrollTop = top;
}
async function skinStoreClick(event) {
  if (event.target.classList.contains("shade")) { closeSkinStore(); return; }
  const button = event.target.closest("button");
  if (!button) return;
  const { pick, worldPick, act } = button.dataset;
  if (button.hasAttribute("data-close")) { closeSkinStore(); return; }
  if (button.hasAttribute("data-refund")) { closeSkinStore(); showRefundRules(); return; }
  if (button.hasAttribute("data-frames")) { closeSkinStore(); void showFrameShop(); return; }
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
