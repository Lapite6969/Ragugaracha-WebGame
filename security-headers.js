"use strict";

// 게임 서버(server.js)와 Cloudflare Worker(cloudflare/worker.js)가 함께 쓰는 보안 헤더. 한 곳만 고치면 양쪽에 적용된다.
const CONTENT_SECURITY_POLICY = {
  "default-src": "'self'",
  "img-src": "'self' blob: data: https://*.googleusercontent.com https://*.google-analytics.com https://*.googletagmanager.com https://*.g.doubleclick.net https://www.google.com https://www.google.co.kr",
  "media-src": "'self'",
  "font-src": "'self'",
  "style-src": "'self' https://accounts.google.com/gsi/style",
  "script-src": "'self' https://accounts.google.com/gsi/client https://www.googletagmanager.com",
  "connect-src": "'self' stun: ws://localhost:* ws://127.0.0.1:* wss://ragugaracha.app wss://*.ragugaracha.app wss://ragugaracha.kro.kr wss://*.ragugaracha.kro.kr wss://*.onrender.com https://accounts.google.com/gsi/ https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://*.googletagmanager.com https://*.g.doubleclick.net https://www.google.com",
  "frame-src": "https://accounts.google.com/gsi/",
  "object-src": "'none'",
  "base-uri": "'none'",
  "frame-ancestors": "'none'",
  "form-action": "'self'",
};

// 결제 페이지(pay.html)에서만 토스페이먼츠를 허용한다. 게임 화면의 규칙은 느슨해지지 않는다.
const TOSS = "https://*.tosspayments.com https://*.toss.im";
const PAYMENT_POLICY = {
  ...CONTENT_SECURITY_POLICY,
  "img-src": `'self' data: ${TOSS}`,
  "style-src": "'self' 'unsafe-inline'",
  "script-src": `'self' ${TOSS}`,
  "connect-src": `'self' ${TOSS}`,
  "frame-src": TOSS,
  "form-action": `'self' ${TOSS}`,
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
