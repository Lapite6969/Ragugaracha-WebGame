"use strict";

const payBody = document.getElementById("payBody");
const escapeText = (text) => String(text ?? "").replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);
const sample = (id, stage = 1) => `<span class="frame-sample has-frame">${profileFrameMarkup({ id, stage })}</span>`;

async function showOrder() {
  let shop;
  try {
    const response = await fetch("/api/shop", { credentials: "same-origin", cache: "no-store" });
    shop = await response.json();
    if (!response.ok) throw new Error(shop.error || "상점을 열지 못했습니다.");
  } catch (error) {
    payBody.innerHTML = `<p role="alert">${escapeText(error.message || "상점을 열지 못했습니다.")}</p><button type="button" id="payHome">처음 화면으로</button>`;
    document.getElementById("payHome").onclick = () => location.replace("/");
    return;
  }
  const { account } = shop;
  if (!account) {
    payBody.innerHTML = '<p>Google 계정을 연결하면 스킨 뽑기를 이용할 수 있습니다.</p><p>결제 서비스는 아직 연결되지 않았습니다. 지금은 결제되지 않습니다.</p><button type="button" id="payHome">처음 화면으로</button>';
    document.getElementById("payHome").onclick = () => location.replace("/");
    return;
  }
  const left = Object.keys(PROFILE_FRAMES).filter((id) => !account.frames.includes(id));
  const chance = left.length ? Number((100 / left.length).toFixed(1)) : 0;
  payBody.innerHTML = `
    <div class="pay-price"><span>프로필 테두리 뽑기 1회</span><span>5,000원</span></div>
    ${left.length ? `<p>남은 ${left.length}개 중 하나가 같은 확률(${chance}%)로 나옵니다. 이미 가진 테두리는 다시 나오지 않습니다.</p><div class="pay-frames">${left.map((id) => `<span>${sample(id, account.stage)}${escapeText(PROFILE_FRAMES[id].name)}</span>`).join("")}</div>` : "<p>모든 테두리를 이미 가지고 있습니다.</p>"}
    <p id="paymentStatus" role="status" aria-live="polite">결제 서비스는 아직 연결되지 않았습니다. 지금은 결제되지 않습니다.</p>
    <button type="button" id="payHome">처음 화면으로</button>`;
  document.getElementById("payHome").onclick = () => location.replace("/");
}

showOrder();
