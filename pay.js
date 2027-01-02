"use strict";

const payBody = document.getElementById("payBody");
const params = new URLSearchParams(location.search);
const orderId = params.get("order") || "";
// 스킨은 고른 것을 바로 사고, 테두리는 뽑는다. 주문 번호의 앞 글자로도 구분된다.
let skinItem = params.get("item") || "";
const isSkin = Boolean(skinItem) || [orderId, params.get("paymentId")].some((id) => id?.startsWith("skin-"));
const escapeText = (text) => String(text ?? "").replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);

/* ---------- 미리 준비하기 ---------- */

// 결제창 파일은 화면과 따로 받는다. 늦게 와도 상점은 먼저 보이고, 못 받았으면 누를 때 다시 받는다.
let sdkLoading = null;
function loadSdk() {
  if (window.PortOne?.requestPayment) return Promise.resolve(window.PortOne);
  sdkLoading ||= new Promise((done, fail) => {
    const script = document.createElement("script"), problem = () => { sdkLoading = null; script.remove(); fail(new Error("포트원 결제창을 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.")); };
    script.src = "https://cdn.portone.io/v2/browser-sdk.js";
    script.addEventListener("load", () => window.PortOne?.requestPayment ? done(window.PortOne) : problem());
    script.addEventListener("error", problem);
    document.head.append(script);
  });
  return sdkLoading;
}
// 주문을 미리 만들어 두면 누르자마자 결제창이 열린다. 끝나지 않은 주문은 계정마다 하나뿐이고 다시 쓰이므로, 결제하지 않고 나가도 쌓이지 않는다.
const ORDER_FRESH_MS = 5 * 60_000;
let prepared = null;
async function requestOrder() {
  const response = await fetch(isSkin ? "/api/skins/order" : "/api/shop/order", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(isSkin ? { item: skinItem } : {}),
  });
  const order = await response.json();
  if (!response.ok) throw Object.assign(new Error(order.error || "주문을 만들지 못했습니다."), { code: order.diagnostic });
  return order;
}
function prepareOrder() {
  if (!prepared || Date.now() - prepared.at > ORDER_FRESH_MS) {
    const mine = { at: Date.now(), order: requestOrder() };
    mine.order.catch(() => { if (prepared === mine) prepared = null; });
    prepared = mine;
  }
  return prepared.order;
}
// 게임 화면의 상점에서 방금 본 내용이 있으면 그것부터 보여 준다.
function recentShop() {
  try {
    const { at, shop } = JSON.parse(sessionStorage.getItem("blockout_shop") || "{}");
    sessionStorage.removeItem("blockout_shop");
    return shop?.account && Date.now() - at < 60_000 ? shop : null;
  } catch { return null; }
}

// 결제창이 보안 정책에 막히면 기록만 남긴다. 화면에는 테스트 결제일 때만 보여 준다.
let testMode = false;
window.addEventListener("securitypolicyviolation", (event) => {
  const blocked = String(event.blockedURI || "unknown");
  let blockedHost = blocked;
  try { blockedHost = new URL(blocked).host || blocked; } catch {}
  console.warn("Payment CSP violation", { directive: event.violatedDirective, blockedHost, documentPath: location.pathname });
  if (testMode) showStatus(`CSP 차단: ${event.violatedDirective || "unknown"} · ${blockedHost}`);
});

const won = (price) => `${Number(price || 5000).toLocaleString()}원`;
// 손님에게는 쉬운 말만 보여 주고, 문의할 때 쓸 짧은 코드만 뒤에 붙인다. 결제사 오류 전문은 테스트 결제일 때만 보인다.
function problemText(error, fallback) {
  if (error?.pgMessage || error?.pgCode) console.warn("Payment failed", { code: error.code, pgCode: error.pgCode, pgMessage: error.pgMessage });
  const details = testMode ? [error?.pgCode && `pgCode=${error.pgCode}`, error?.pgMessage && String(error.pgMessage).slice(0, 180)] : [];
  return [error?.message || fallback, error?.code && `문의 코드 ${error.code}`, ...details].filter(Boolean).join(" · ");
}
function showStatus(text) {
  let status = document.getElementById("paymentStatus");
  if (!status) {
    status = document.createElement("p");
    status.id = "paymentStatus";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    const button = document.getElementById("drawFrame");
    if (button) button.before(status); else payBody.append(status);
  }
  status.textContent = text;
}

function frameSample(id, stage) {
  return `<span class="frame-sample has-frame">${profileFrameMarkup({ id, stage })}</span>`;
}

const skinPictures = (id) => {
  const parts = SKINS.contains(id), people = parts.filter((part) => ["who", "dress", "boss"].includes(SKINS.kindOf(part)));
  if (people.length) return people.slice(0, 8).map((part) => `<img src="${escapeText(SKINS.fileOf(SKINS.pictureOf(part), "m"))}" alt="" />`).join("");
  return SKINS.kindOf(id) === "plate" ? `<mark class="name-plate" data-plate="${escapeText(SKINS.worldOf(id))}">${escapeText(SKINS.WORLDS[SKINS.worldOf(id)])}</mark>` : `<img src="./assets/cast/m/${escapeText(SKINS.PEOPLE[SKINS.worldOf(id)]?.[0] || "pink-momo")}.webp" alt="" />`;
};
// 이 물건으로 열리는 테마. 기본 테마는 처음부터 무료라 뺀다.
const opensTheme = (id) => Object.keys(SKINS.WORLDS).filter((world) => world !== SKINS.FREE && SKINS.hasTheme(world, SKINS.contains(id)));
// 묶음에 든 것을 결제 전에 모두 적는다.
function skinInside(shop) {
  const owned = shop.account?.owned || [], parts = SKINS.contains(skinItem).filter((part) => !owned.includes(part));
  const count = (kind) => parts.filter((part) => SKINS.kindOf(part) === kind).length;
  return [["who", "캐릭터", "명"], ["dress", "전용 의상", "벌"], ["boss", "보스 스킨과 그 보스의 테마곡", ""], ["plate", "이름표", "개"], ["fx", "연출", "개"]].filter(([kind]) => count(kind)).map(([kind, name, unit]) => unit ? `${name} ${count(kind)}${unit}` : name).join(", ");
}
function renderSkin(shop, message = "") {
  const product = shop.items.find((item) => item.id === skinItem), back = '<a class="pay-link" href="/#skins">상점으로 돌아가기</a>';
  const note = message ? `<p id="paymentStatus" role="status" aria-live="polite">${escapeText(message)}</p>` : "";
  if (product?.price && SKINS.giftOn()) { payBody.innerHTML = `<p>1월 30일까지 모든 스킨이 무료입니다.</p><p>결제하지 않고 상점에서 바로 쓸 수 있습니다.</p>${note}${back}`; return; }
  if (!shop.account) { payBody.innerHTML = `<p>Google 계정을 연결하면 스킨을 살 수 있습니다.</p><p>게임 화면에서 Google 계정을 연결해 주세요.</p>${note}${back}`; return; }
  if (!product || product.soon) { payBody.innerHTML = `${note || `<p>${product ? "곧 나옵니다" : "없는 스킨입니다."}</p>`}${back}`; return; }
  const has = !product.price;
  payBody.innerHTML = `<div class="pay-skin${skinItem === "all-all" ? " is-all" : ""}" data-world="${skinItem === "all-all" ? "space" : escapeText(SKINS.worldOf(skinItem))}">${skinPictures(skinItem)}</div>
    <div class="pay-price"><span>${escapeText(product.title)}</span><span>${has ? "가지고 있음" : `${product.full > product.price ? `<s>${won(product.full)}</s> ` : ""}${won(product.price)}`}</span></div>
    ${has ? "" : `<p>받는 것: ${skinInside(shop)}. 결제하면 바로 받고, 서비스가 이어지는 동안 계속 씁니다.</p>`}
    ${has || !opensTheme(skinItem).length ? "" : `<p>${opensTheme(skinItem).length > 1 ? "일곱 테마의" : `${product.story ? `${escapeText(product.story)}의 이야기와 ` : ""}${escapeText(SKINS.WORLDS[opensTheme(skinItem)[0]])} 테마의`} ${product.story ? "" : "이야기, "}화면, 음악이 함께 열립니다.</p>`}
    <p>${["who", "set", "all"].includes(SKINS.kindOf(skinItem)) ? "캐릭터를 입으면 게임 안내가 그 목소리로 나오고, 온라인 대전과 랭킹전에 봇으로도 찾아옵니다. " : ""}모습만 바뀌고 능력에는 영향이 없습니다.</p>${note}
    <button type="button" class="is-main" id="drawFrame" ${has || !shop.open ? "disabled" : ""}>${has ? "이미 가지고 있습니다" : shop.open ? `${won(product.price)} 결제하기` : "지금은 결제할 수 없습니다"}</button>${back}`;
  document.getElementById("drawFrame").addEventListener("click", beginDraw);
}
// 산 뒤에는 바로 쓸지 스스로 고른다. 묶음이면 자리마다 첫 번째 것을 쓴다.
function showSkinReward({ item, gives }, earlier = false) {
  const reward = document.createElement("div"), title = document.createElement("div");
  reward.className = "pay-reward-shade is-skin";
  reward.setAttribute("role", "dialog"); reward.setAttribute("aria-modal", "true"); reward.setAttribute("aria-label", "산 스킨");
  title.textContent = skinTitles.get(item) || "스킨";
  reward.innerHTML = `<div class="pay-reward-card"><p>${earlier ? "지난번에 결제한 스킨입니다" : "내 스킨이 되었습니다"}</p><div class="pay-skin${item === "all-all" ? " is-all" : ""}" data-world="${item === "all-all" ? "space" : escapeText(SKINS.worldOf(item))}">${skinPictures(item)}</div><strong>${title.innerHTML}</strong><button type="button" class="is-main" data-wear>지금 쓰기</button><a class="pay-link" href="/#skins">내 스킨 보기</a></div>`;
  reward.querySelector("[data-wear]").addEventListener("click", async (event) => {
    event.currentTarget.disabled = true;
    const picks = new Map();
    for (const part of gives) { const slot = SKINS.SLOTS[SKINS.kindOf(part)]; if (!picks.has(slot)) picks.set(slot, part); }
    try {
      for (const [slot, id] of picks) {
        const response = await fetch("/api/skins/use", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slot, id }) });
        if (!response.ok) throw new Error((await response.json()).error);
      }
      const [world] = opensTheme(item);
      if (world && picks.has("who")) try { localStorage.setItem("blockout_ui_style", world); } catch { /* 설정에서 고를 수 있다. */ }
    } catch { /* 쓰지 못했어도 스킨은 받았다. 내 스킨에서 다시 고를 수 있다. */ }
    location.assign("/#skins");
  });
  document.body.append(reward);
  reward.querySelector("[data-wear]").focus();
}
const skinTitles = new Map();

function renderShop(shop, message = "") {
  if (isSkin) { renderSkin(shop, message); return; }
  const account = shop.account;
  if (!account) {
    payBody.innerHTML = `<p>Google 계정을 연결하면 프로필 테두리를 뽑을 수 있습니다.</p><p>게임 화면에서 Google 계정을 연결해 주세요.</p>${message ? `<p role="status">${escapeText(message)}</p>` : ""}`;
    return;
  }
  const frames = Array.isArray(account.frames) ? account.frames : [];
  const remaining = Object.keys(PROFILE_FRAMES).filter((id) => !frames.includes(id));
  const chance = remaining.length ? Number((100 / remaining.length).toFixed(1)) : 0;
  const disabled = !shop.open || !remaining.length;
  payBody.innerHTML = `
    <div class="pay-price"><span>프로필 테두리 뽑기 1회</span><span>${won(shop.price)}</span></div>
    ${remaining.length ? `<p>남은 ${remaining.length}개 중 하나가 같은 확률(${chance}%)로 나옵니다. 이미 가진 테두리는 다시 나오지 않습니다.</p><div class="pay-frames">${remaining.map((id) => `<span>${frameSample(id, account.stage)}${escapeText(PROFILE_FRAMES[id].name)}</span>`).join("")}</div>` : "<p>모든 테두리를 이미 가지고 있습니다.</p>"}
    ${message ? `<p id="paymentStatus" role="status" aria-live="polite">${escapeText(message)}</p>` : ""}
    <button type="button" class="is-main" id="drawFrame" ${disabled ? "disabled" : ""}>${!remaining.length ? "모두 모았습니다" : shop.open ? `뽑기 · ${won(shop.price)}` : "지금은 결제할 수 없습니다"}</button>`;
  document.getElementById("drawFrame")?.addEventListener("click", beginDraw);
}

async function getShop() {
  const response = await fetch(isSkin ? "/api/skins" : "/api/shop", { credentials: "same-origin", cache: "no-store" });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "상점을 열지 못했습니다.");
  if (isSkin) for (const item of body.items) skinTitles.set(item.id, item.title);
  return body;
}

async function beginDraw(event) {
  const button = event.currentTarget, label = button.textContent;
  let requestedPaymentId = "";
  button.disabled = true;
  button.dataset.busy = "1";
  button.textContent = "결제창을 여는 중입니다.";
  try {
    const [portone, order] = await Promise.all([loadSdk(), prepareOrder()]);
    // 한 번 쓴 주문은 다음에 누를 때 서버에 다시 물어본다. 그사이 결제됐으면 서버가 알려 준다.
    prepared = null;
    if (order.completed && order.orderId) {
      await showVerifiedReward(order.orderId, true);
      return;
    }
    if (order.orderId !== order.payment?.paymentId || !order.payment?.storeId || !order.payment?.channelKey) throw new Error("주문 정보를 확인하지 못했습니다.");
    requestedPaymentId = order.orderId;
    const result = await portone.requestPayment(order.payment);
    if (!result) return;
    if (result.code) {
      const error = new Error(result.message || "결제가 완료되지 않았습니다.");
      error.code = result.code;
      error.pgCode = result.pgCode;
      error.pgMessage = result.pgMessage;
      throw error;
    }
    await showVerifiedReward(result.paymentId || order.orderId);
  } catch (error) {
    const alreadyPaid = error?.code === "PAYMENT_ALREADY_PAID" || String(error?.message || "").includes("PAYMENT_ALREADY_PAID");
    if (alreadyPaid && requestedPaymentId) {
      try {
        await showVerifiedReward(requestedPaymentId);
        return;
      } catch (verificationError) {
        error = verificationError;
      }
    }
    button.disabled = false;
    delete button.dataset.busy;
    button.textContent = label;
    showStatus(problemText(error, "결제를 시작하지 못했습니다."));
  }
}

async function showVerifiedReward(paymentId, earlier = false) {
  const response = await fetch(isSkin ? "/api/skins/complete" : "/api/shop/complete", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ paymentId }),
  });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || "결제 결과를 확인하지 못했습니다.");
    if (typeof result.diagnostic === "string") error.code = result.diagnostic;
    throw error;
  }
  if (result.status !== "paid" || !(isSkin ? result.item : result.frame)) throw new Error("결제 결과를 확인하지 못했습니다.");
  // 주소에 남은 주문 번호를 지운다. 새로고침해도 뽑기 결과가 다시 뜨지 않는다.
  history.replaceState(null, "", location.pathname);
  const updated = await getShop();
  if (isSkin) skinItem = result.item;
  renderShop(updated);
  if (isSkin) { showSkinReward(result, earlier); return; }
  showReward(result.frame, updated.account?.stage || 1, earlier);
}

function showReward(frameId, stage, earlier = false) {
  const reward = document.createElement("div");
  reward.className = "pay-reward-shade";
  reward.setAttribute("role", "dialog");
  reward.setAttribute("aria-modal", "true");
  reward.setAttribute("aria-label", "뽑기 보상");
  reward.innerHTML = `<div class="pay-reward-card"><p>${earlier ? "지난번에 결제한 뽑기입니다" : "뽑기 완료"}</p><div class="pay-reward-frame">${frameSample(frameId, stage)}</div><strong>${escapeText(PROFILE_FRAMES[frameId]?.name || "프로필 테두리")}</strong><small>화면을 누르면 뽑기 화면으로 돌아갑니다.</small></div>`;
  reward.tabIndex = -1;
  reward.addEventListener("click", () => reward.remove(), { once: true });
  reward.addEventListener("keydown", (event) => { if (["Enter", " ", "Escape"].includes(event.key)) reward.remove(); });
  document.body.append(reward);
  reward.focus();
}

async function showOrder() {
  const paymentId = params.get("paymentId"), code = params.get("code"), returned = Boolean(orderId || paymentId || code);
  const recent = returned || isSkin ? null : recentShop();
  if (recent) { testMode = Boolean(recent.test); renderShop(recent); }
  if (!returned) loadSdk().catch(() => {});
  let shop;
  try {
    shop = await getShop();
    testMode = Boolean(shop.test);
  } catch (error) {
    if (recent) return;
    payBody.innerHTML = `<p role="alert">${escapeText(error.message || "상점을 열지 못했습니다.")}</p>`;
    return;
  }
  // 먼저 보여 준 화면에서 이미 뽑기를 눌렀으면 그쪽에 맡긴다. 지난 주문이 있었다면 그때 서버가 함께 알려 준다.
  if (document.getElementById("drawFrame")?.dataset.busy) return;

  // 결제하고 나서 화면이 닫혔던 주문은 상점을 여는 순간 서버가 마저 처리해서 알려 준다.
  if (shop.restored) {
    history.replaceState(null, "", location.pathname);
    if (isSkin) skinItem = shop.restored.item;
    renderShop(shop);
    if (isSkin) { showSkinReward(shop.restored, !paymentId); return; }
    showReward(shop.restored, shop.account?.stage || 1, !paymentId);
    return;
  }
  if (orderId && paymentId && orderId !== paymentId) { renderShop(shop, "주문 정보를 확인할 수 없습니다."); return; }
  if (code && code !== "PAYMENT_ALREADY_PAID") {
    renderShop(shop, problemText({ message: params.get("message"), code, pgCode: params.get("pgCode"), pgMessage: params.get("pgMessage") }, "결제가 완료되지 않았습니다."));
    history.replaceState(null, "", location.pathname);
    return;
  }
  const paidId = paymentId || (code && orderId);
  if (!paidId) {
    renderShop(shop);
    if (document.querySelector("#drawFrame:not(:disabled)")) prepareOrder().catch(() => {});
    return;
  }
  renderShop(shop, "결제 결과를 확인하고 있습니다.");
  try {
    await showVerifiedReward(paidId);
  } catch (error) {
    renderShop(shop, problemText(error, "결제 결과를 확인하지 못했습니다."));
  }
}

showOrder();
