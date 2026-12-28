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
    <h2>환불 규정</h2>
    <p>청약철회와 환급은 관련 법령에 따릅니다. 계약내용 서면을 받은 날부터 7일 이내 신청할 수 있습니다. 디지털 콘텐츠 제공이 시작된 경우에는 청약철회 제한 사실을 결제 전에 명확히 알리고 법령상 필요한 조치를 갖춘 경우에만 청약철회가 제한될 수 있습니다. 표시·광고 또는 계약 내용과 다르게 제공된 경우에는 공급받은 날부터 3개월 이내 또는 그 사실을 안 날부터 30일 이내 신청할 수 있습니다. 환급 대상은 법정 기준일부터 3영업일 이내 처리합니다.</p>
    <p id="paymentStatus" role="status" aria-live="polite">결제 서비스는 아직 연결되지 않았습니다. 지금은 결제되지 않습니다.</p>
    <button type="button" class="is-main" id="payStart" ${left.length ? "" : "disabled"}>결제창 열기</button>
    <button type="button" id="payHome">처음 화면으로</button>`;
  document.getElementById("payStart").onclick = () => {
    document.getElementById("paymentStatus").textContent = "결제 서비스가 아직 연결되지 않아 결제가 진행되지 않았습니다.";
  };
  document.getElementById("payHome").onclick = () => location.replace("/");
}

showOrder();
