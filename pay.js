"use strict";

const payBody = document.getElementById("payBody");
const params = new URLSearchParams(location.search);
const orderId = params.get("order") || "";
const escapeText = (text) => String(text ?? "").replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);

window.addEventListener("securitypolicyviolation", (event) => {
  const blocked = String(event.blockedURI || "unknown");
  let blockedHost = blocked;
  try { blockedHost = new URL(blocked).host || blocked; } catch {}
  const diagnostic = `CSP 차단: ${event.violatedDirective || "unknown"} · ${blockedHost}`;
  console.warn("Payment CSP violation", { directive: event.violatedDirective, blockedHost, documentPath: location.pathname });
  let status = document.getElementById("paymentStatus");
  if (!status) {
    status = document.createElement("p");
    status.id = "paymentStatus";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
  }
  status.classList.add("pay-diagnostic");
  document.body.append(status);
  status.textContent = diagnostic;
});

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
    if (!window.PortOne?.requestPayment) throw new Error("포트원 결제창을 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    const response = await fetch("/api/shop/order", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const order = await response.json();
    if (!response.ok) throw new Error(order.error || "주문을 만들지 못했습니다.");
    if (order.orderId !== order.payment?.paymentId || !order.payment?.storeId || !order.payment?.channelKey) throw new Error("주문 정보를 확인하지 못했습니다.");
    const result = await window.PortOne.requestPayment(order.payment);
    if (!result) return;
    if (result.code) {
      if (result.code === "PAYMENT_ALREADY_PAID") {
        await showVerifiedReward(order.orderId);
        return;
      }
      const error = new Error(result.message || "결제가 완료되지 않았습니다.");
      error.code = result.code;
      error.pgCode = result.pgCode;
      error.pgMessage = result.pgMessage;
      throw error;
    }
    await showVerifiedReward(result.paymentId || order.orderId);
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
    status.textContent = [
      error.message || "결제를 시작하지 못했습니다.",
      error.code && `code=${error.code}`,
      error.pgCode && `pgCode=${error.pgCode}`,
      error.pgMessage && `pgMessage=${String(error.pgMessage).slice(0, 180)}`,
    ].filter(Boolean).join(" · ");
  }
}

async function showVerifiedReward(paymentId) {
  const response = await fetch("/api/shop/complete", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ paymentId }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "결제 결과를 확인하지 못했습니다.");
  if (result.status !== "paid" || !result.frame) throw new Error("결제 결과를 확인하지 못했습니다.");
  const updated = await getShop();
  renderShop(updated);
  showReward(result.frame, updated.account?.stage || 1);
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
  const paymentId = params.get("paymentId");
  const paymentError = params.get("code");
  if (paymentError) {
    renderShop(shop, params.get("message") || "결제가 완료되지 않았습니다.");
    return;
  }
  if (paymentStatus === "failed") { renderShop(shop, "결제가 완료되지 않았습니다."); return; }
  if (!paymentId) { renderShop(shop); return; }
  if (orderId && orderId !== paymentId) { renderShop(shop, "주문 정보를 확인할 수 없습니다."); return; }
  renderShop(shop, "결제 결과를 확인하고 있습니다.");
  try {
    await showVerifiedReward(paymentId);
  } catch (error) {
    renderShop(shop, error.message || "결제 결과를 확인하지 못했습니다.");
  }
}

showOrder();
