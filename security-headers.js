"use strict";

// 게임 서버(server.js)와 Cloudflare Worker(cloudflare/worker.js)가 함께 쓰는 보안 헤더. 한 곳만 고치면 양쪽에 적용된다.
const CONTENT_SECURITY_POLICY = {
  "default-src": "'self'",
  "img-src": "'self' blob: data: https://*.googleusercontent.com https://*.google-analytics.com https://*.googletagmanager.com https://*.g.doubleclick.net https://www.google.com https://www.google.co.kr",
  "media-src": "'self'",
  "font-src": "'self'",
  "style-src": "'self' https://accounts.google.com/gsi/style",
  "script-src": "'self' https://accounts.google.com/gsi/client https://www.googletagmanager.com https://cdn.portone.io",
  "connect-src": "'self' stun: ws://localhost:* ws://127.0.0.1:* wss://ragugaracha.app wss://*.ragugaracha.app wss://ragugaracha.kro.kr wss://*.ragugaracha.kro.kr wss://*.onrender.com https://accounts.google.com/gsi/ https://api.portone.io https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://*.googletagmanager.com https://*.g.doubleclick.net https://www.google.com",
  "frame-src": "https://accounts.google.com/gsi/",
  "object-src": "'none'",
  "base-uri": "'none'",
  "frame-ancestors": "'none'",
  "form-action": "'self'",
};

// 결제 페이지에서는 포트원 SDK를 사용한다.
const PAYMENT_POLICY = {
  ...CONTENT_SECURITY_POLICY,
  "script-src": `${CONTENT_SECURITY_POLICY["script-src"]} https://kcp.co.kr https://*.kcp.co.kr`,
  "frame-src": `${CONTENT_SECURITY_POLICY["frame-src"]} https://checkout-service.prod.iamport.co https://checkout.portone.io https://kcp.co.kr https://*.kcp.co.kr https://payment-gateway-sandbox.tosspayments.com https://payment-gateway.tosspayments.com`,
  "connect-src": `${CONTENT_SECURITY_POLICY["connect-src"]} https://checkout-service.prod.iamport.co https://payment-bridge.prod.iamport.co https://tx-gateway-service.prod.iamport.co https://kcp.co.kr https://*.kcp.co.kr`,
  "form-action": "'self' https://checkout-service.prod.iamport.co https://checkout.portone.io https://kcp.co.kr https://*.kcp.co.kr",
};
const PAYMENT_PAGE = "/pay.html";

// index.html 안에 직접 적은 스크립트(Google 태그)의 내용. 이것만 실행을 허용하려고 해시를 만든다.
function inlineScripts(html) {
  return [...html.replace(/\r\n/g, "\n").matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, body]) => body);
}

function securityHeaders(scriptHashes = [], page = "") {
  const policy = Object.entries({ [PAYMENT_PAGE]: PAYMENT_POLICY }[page] || CONTENT_SECURITY_POLICY).map(([name, value]) =>
    `${name} ${value}${name === "script-src" ? scriptHashes.map((hash) => ` 'sha256-${hash}'`).join("") : ""}`);
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(self), geolocation=()",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    "Content-Security-Policy": policy.join("; "),
  };
}

module.exports = { inlineScripts, securityHeaders };
