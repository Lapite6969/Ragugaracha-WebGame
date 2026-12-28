"use strict";

const payBody = document.getElementById("payBody");
const params = new URLSearchParams(location.search);
const orderId = params.get("order") || "";
const escapeText = (text) => String(text ?? "").replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);

function frameSample(id, stage) {
  return `<span class="frame-sample has-frame">${profileFrameMarkup({ id, stage })}</span>`;
}

function renderShop(shop, message = "") {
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
    <div class="pay-price"><span>프로필 테두리 뽑기 1회</span><span>${Number(shop.price || 5000).toLocaleString()}원</span></div>
    ${remaining.length ? `<p>남은 ${remaining.length}개 중 하나가 같은 확률(${chance}%)로 나옵니다. 이미 가진 테두리는 다시 나오지 않습니다.</p><div class="pay-frames">${remaining.map((id) => `<span>${frameSample(id, account.stage)}${escapeText(PROFILE_FRAMES[id].name)}</span>`).join("")}</div>` : "<p>모든 테두리를 이미 가지고 있습니다.</p>"}
    ${message ? `<p id="paymentStatus" role="status" aria-live="polite">${escapeText(message)}</p>` : ""}
    <button type="button" class="is-main" id="drawFrame" ${disabled ? "disabled" : ""}>${shop.open ? "뽑기 · 5,000원" : "결제 연결 필요"}</button>`;
  document.getElementById("drawFrame")?.addEventListener("click", beginDraw);
}

async function getShop() {
  const response = await fetch("/api/shop", { credentials: "same-origin", cache: "no-store" });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "상점을 열지 못했습니다.");
  return body;
}

async function beginDraw(event) {
  const button = event.currentTarget;
  button.disabled = true;
  button.textContent = "결제창을 여는 중입니다.";
  try {
    const response = await fetch("/api/shop/order", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const order = await response.json();
    if (!response.ok) throw new Error(order.error || "주문을 만들지 못했습니다.");
    const payUrl = new URL(order.payUrl);
    if (payUrl.protocol !== "https:" || !payUrl.hostname.endsWith(".kcp.co.kr")) throw new Error("KCP 결제창 주소를 확인하지 못했습니다.");
    const form = document.createElement("form");
    form.method = "post";
    form.action = payUrl.href;
    form.acceptCharset = "UTF-8";
    for (const [name, value] of Object.entries(order.fields || {})) {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = name;
      input.value = String(value);
      form.append(input);
    }
    document.body.append(form);
    form.submit();
  } catch (error) {
    button.disabled = false;
    button.textContent = "뽑기 · 5,000원";
    let status = document.getElementById("paymentStatus");
    if (!status) {
      status = document.createElement("p");
      status.id = "paymentStatus";
      status.setAttribute("role", "status");
      payBody.insertBefore(status, button);
    }
    status.textContent = error.message || "결제를 시작하지 못했습니다.";
  }
}

async function waitForResult(id) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const response = await fetch(`/api/shop/result?order=${encodeURIComponent(id)}`, { credentials: "same-origin", cache: "no-store" });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "결제 결과를 확인하지 못했습니다.");
    if (["paid", "failed"].includes(body.status)) return body;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  return { status: "confirming" };
}

function showReward(frameId, stage) {
  const reward = document.createElement("div");
  reward.className = "pay-reward-shade";
  reward.setAttribute("role", "dialog");
  reward.setAttribute("aria-modal", "true");
  reward.setAttribute("aria-label", "뽑기 보상");
  reward.innerHTML = `<div class="pay-reward-card"><p>뽑기 완료</p><div class="pay-reward-frame">${frameSample(frameId, stage)}</div><strong>${escapeText(PROFILE_FRAMES[frameId]?.name || "프로필 테두리")}</strong><small>화면을 누르면 뽑기 화면으로 돌아갑니다.</small></div>`;
  reward.addEventListener("click", () => reward.remove(), { once: true });
  document.body.append(reward);
  reward.focus?.();
}

async function showOrder() {
  let shop;
  try {
    shop = await getShop();
  } catch (error) {
    payBody.innerHTML = `<p role="alert">${escapeText(error.message || "상점을 열지 못했습니다.")}</p>`;
    return;
  }

  const paymentStatus = params.get("payment");
  if (!orderId || !paymentStatus) {
    if (paymentStatus === "failed") renderShop(shop, "결제가 완료되지 않았습니다.");
    else renderShop(shop);
    return;
  }

  renderShop(shop, paymentStatus === "failed" ? "결제가 완료되지 않았습니다." : "결제 결과를 확인하고 있습니다.");
  if (paymentStatus === "failed") return;
  try {
    const result = await waitForResult(orderId);
    if (result.status !== "paid" || !result.frame) {
      renderShop(shop, result.status === "failed" ? "결제가 완료되지 않았습니다." : "결제 확인이 진행 중입니다. 잠시 뒤 새로고침해 주세요.");
      return;
    }
    const updated = await getShop();
    renderShop(updated);
    showReward(result.frame, updated.account?.stage || 1);
  } catch (error) {
    renderShop(shop, error.message || "결제 결과를 확인하지 못했습니다.");
  }
}

showOrder();
