"use strict";

// 등장인물을 그린다. 그림 파일 대신 부품을 조합해 그리므로 가볍고, 표정·깜빡임·입 모양을 바로 바꿀 수 있다.
// 배색 규칙(보는 순간의 자극을 위해): 넓은 면은 거의 무채색으로 비워 두고, 머리는 탁한 색에서 시작해 끝으로 갈수록
// 옅은 무지갯빛을 거쳐 선명한 포인트 색으로 터진다. 그 포인트 색 하나만 눈·목의 보석·리본·머리끝·둘레 빛에 되풀이한다.
(function attach(root) {
  const SKIN = "#ffeae0", SHADE = "#f7c6ba", LINE = "#a8574f";
  const num = (value) => parseInt(value, 16);
  function mix(a, b, rate) {
    const part = (index) => Math.round(num(a.slice(index, index + 2)) * (1 - rate) + num(b.slice(index, index + 2)) * rate).toString(16).padStart(2, "0");
    return `#${part(1)}${part(3)}${part(5)}`;
  }
  const dark = (color, rate = 0.35) => mix(color, "#2a1838", rate);
  const light = (color, rate = 0.4) => mix(color, "#ffffff", rate);
  const fill = (d, color, more = "") => `<path d="${d}" fill="${color}" ${more}/>`;
  const shape = (d, color, edge, width = 2.4) => `<path d="${d}" fill="${color}" stroke="${edge}" stroke-width="${width}" stroke-linejoin="round"/>`;
  const line = (d, color, width = 2.2, more = "") => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
  const oval = (x, y, rx, ry, color, more = "") => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}" ${more}/>`;
  const both = (art) => `${art}<g transform="matrix(-1 0 0 1 400 0)">${art}</g>`;
  const star = (x, y, r, color, edge = "none") => `<path d="M${Array.from({ length: 10 }, (_, i) => { const size = i % 2 ? r * 0.46 : r, turn = Math.PI * i / 5; return `${(x + size * Math.sin(turn)).toFixed(1)} ${(y - size * Math.cos(turn)).toFixed(1)}`; }).join("L")}z" fill="${color}" stroke="${edge}" stroke-width="1.6" stroke-linejoin="round"/>`;
  const bow = (x, y, s, color) => `<g transform="translate(${x} ${y}) scale(${s})">${shape("M0 0C-10-16-30-20-34-12-30-2-32 8-28 14-18 16-6 8 0 0z", color, dark(color, 0.5))}${shape("M0 0C10-16 30-20 34-12 30-2 32 8 28 14 18 16 6 8 0 0z", color, dark(color, 0.5))}${line("M-8-3L-22-7M8-3L22-7M-8 3L-20 7M8 3L20 7", dark(color, 0.25), 1.8)}${shape("M-6-7h12v14h-12z", light(color, 0.2), dark(color, 0.5))}</g>`;
  const gem = (x, y, color, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${shape("M0-10L8-2 0 11-8-2z", color, dark(color, 0.6), 2)}${fill("M-4-2L0-7 1-1-1 5z", "#fff", 'opacity=".75"')}</g>`;

  // ---------- 머리 ----------
  const TOP = "M106 206C88 98 138 42 200 42S312 98 294 206";
  const BANGS = {
    soft: "Q289 184 278 152 274 168 256 176 252 160 242 146 234 172 212 188 212 164 204 144 194 168 168 174 172 158 162 146 156 168 134 180 134 164 124 152 112 184 106 206z",
    hime: "Q288 184 280 158L276 171Q262 175 246 173L243 160 240 174Q222 178 204 176L201 160 198 176Q180 178 162 174L159 160 155 173Q138 175 124 171L120 158Q112 184 106 206z",
    swept: "Q290 170 262 116 258 150 268 176 244 150 240 108 214 160 160 178 168 168 172 156 148 178 124 186 128 172 126 158 112 184 106 206z",
    center: "Q292 176 276 176 246 152 204 96 206 118 214 134 204 122 199 96 176 150 132 178 116 178 106 206z",
    messy: "Q292 190 280 160 280 176 266 182 262 160 250 148 250 174 232 182 226 160 218 146 212 180 196 192 192 164 186 148 174 172 154 180 156 162 148 150 140 174 120 188 122 168 118 156 110 184 106 206z",
    long: "Q290 184 276 156 270 178 250 178 246 160 236 146 228 178 204 192 204 164 192 144 186 186 174 226 146 218 130 186 126 166 122 152 112 184 106 206z",
  };
  const BANG_LINES = {
    soft: "M242 146Q236 112 224 86M204 144Q202 108 204 80M162 146Q168 112 182 86", hime: "M243 160V96M201 160V84M159 160V96M222 150V104M180 150V104",
    swept: "M240 108Q244 86 250 74M172 156Q206 130 236 86M126 158Q170 132 222 76", center: "M204 96Q202 74 200 56M262 150Q240 116 218 72M140 152Q164 116 184 72",
    messy: "M250 148Q244 112 232 84M218 146Q214 112 212 78M186 148Q188 112 194 80M148 150Q156 116 176 84", long: "M236 146Q230 112 220 84M192 144Q194 108 200 78M122 152Q140 108 172 76",
  };
  const STREAK = { soft: "M242 146Q234 172 212 188 212 164 204 144 210 106 218 84 236 110 242 146z", hime: "M243 160L240 174Q222 178 204 176L201 160V90h42z", swept: "M172 156Q148 178 124 186 128 172 126 158 168 130 214 82 200 128 172 156z", center: "M204 96Q246 152 276 176 268 140 236 92 214 74 204 96z", messy: "M218 146Q212 180 196 192 192 164 186 148 190 110 200 82 214 110 218 146z", long: "M192 144Q186 186 174 226 146 218 130 186 160 120 194 84z" };
  const LOCKS = {
    mid: "M112 160C98 206 104 262 124 302 136 268 142 220 134 168z", long: "M112 160C94 220 98 330 120 396 138 330 146 232 134 168z",
    short: "M110 160C98 196 104 236 122 260 134 232 140 200 134 168z", blunt: "M112 160C102 206 104 246 106 268L136 266C140 230 140 196 134 168z", curl: "M112 160C92 210 116 240 104 280 100 306 126 316 130 296 150 262 132 224 136 168z",
  };
  const BACKS = {
    long: ["M104 140C62 250 66 400 82 500L104 482 118 520 146 494 170 526 200 500 230 526 254 494 282 520 296 482 318 500C334 400 338 250 296 140z", "M126 250C112 340 118 430 130 500L152 480 172 508 200 490 228 508 248 480 270 500C282 430 288 340 274 250z"],
    wavy: ["M104 140C56 200 92 250 66 310 46 370 88 400 66 470 92 482 104 470 112 496 140 500 150 480 170 508 190 514 210 514 230 508 250 480 260 500 288 496 296 470 308 482 334 470 312 400 354 370 334 310 308 250 344 200 296 140z", "M128 250C100 320 138 360 118 430 140 470 170 460 200 486 230 460 260 470 282 430 262 360 300 320 272 250z"],
    bob: ["M102 140C78 214 82 278 108 312 122 306 132 314 146 308H254C268 314 278 306 292 312 318 278 322 214 298 140z", "M126 230C120 270 128 296 140 304H260C272 296 280 270 274 230z"],
    wolf: ["M102 140C74 210 84 250 74 292L104 280 104 330 134 300 146 336H254L266 300 296 330 296 280 326 292C316 250 326 210 298 140z", "M124 230C120 280 130 310 146 330L160 306H240L254 330C270 310 280 280 276 230z"],
    twin: ["M104 140C88 200 92 250 108 300L116 352H284L292 300C308 250 312 200 296 140z", "M126 230C122 270 126 310 132 352H268C274 310 278 270 274 230z"],
    pony: ["M104 140C88 200 92 250 108 300L116 352H284L292 300C308 250 312 200 296 140z", "M126 230C122 270 126 310 132 352H268C274 310 278 270 274 230z"],
  };
  const TAIL = "M112 118C52 104 14 180 26 290 30 360 14 400 30 462 44 446 46 432 54 420 58 446 72 462 84 470 82 420 104 370 98 300 94 230 112 190 122 150z";
  const TAIL_IN = "M96 150C62 180 58 260 66 330 64 380 56 400 62 440 76 400 88 350 82 290 80 230 96 190 112 156z";
  const PONY = "M236 60C300 20 372 90 364 210 360 300 388 350 356 440 344 424 340 414 336 402 330 424 316 440 300 446 316 380 296 320 306 240 312 170 280 120 236 96z";
  const PONY_IN = "M286 96C334 130 336 220 330 290 334 340 344 370 340 410 322 370 316 310 322 240 324 180 312 130 286 96z";
  const LOWTAIL = "M118 262C92 300 86 380 100 450L112 436 124 462C146 400 150 330 140 268z";
  const BUN = (color, edge) => shape("M92 86a34 32 0 1 1 62-24 34 32 0 1 1-62 24z", color, edge) + line("M104 82q8-26 34-24M112 92q20 4 34-16", edge, 1.8);
  const BRAID = (color, edge) => [0, 1, 2, 3, 4].map((i) => shape(`M${116 + i * 2} ${276 + i * 34}q-22 14-6 38 12 8 16-2 10 8 18-4 10-26-10-34-8-6-18 2z`, color, edge)).join("");

  // ---------- 옷 ----------
  const BODY = "M84 562C86 470 80 404 92 366 102 336 142 326 174 314H226C258 326 298 336 308 366 320 404 314 470 316 562z";
  const NECK = "M182 244C184 280 184 296 170 314 184 336 216 336 230 314 216 296 216 280 218 244z";
  const ARMS = "M126 404C120 456 124 510 126 562M274 404C280 456 276 510 274 562";
  const SHADE_SIDE = fill("M258 326C300 338 306 352 312 384 318 430 314 500 316 562H262C280 480 282 400 258 326z", "#5a4aa8", 'opacity=".17"');
  const base = (color) => shape(BODY, color, dark(color, 0.5)) + SHADE_SIDE + line(ARMS, dark(color, 0.4), 2);
  const shirt = (color) => shape("M170 314L160 562H240L230 314Q200 344 170 314z", color, dark(color, 0.4), 2);
  const collar = (color) => both(shape("M172 306L200 342 178 362 158 320z", color, dark(color, 0.45), 2.2));
  const OUTFITS = {
    coat: (a, b, c, g) => base(a) + shirt(b) + both(shape("M168 312L186 428 160 470 128 344z", light(a, 0.16), dark(a, 0.55)) + fill("M130 338L112 346 120 392 134 390z", dark(a, 0.18))) + collar(light(b, 0.6)) + shape("M194 340h12l8 74-14 18-14-18z", c, dark(c, 0.5), 2) + oval(176, 494, 4.6, 4.6, c) + oval(224, 494, 4.6, 4.6, c) + gem(200, 344, g),
    sailor: (a, b, c, g) => base(b) + both(shape("M170 308L200 392 178 402 112 366 122 340z", a, dark(a, 0.5)) + line("M166 326L192 388 176 393 122 364", light(b, 0.5), 2.6)) + bow(200, 396, 1.15, c) + gem(200, 396, g, 0.9) + line("M160 460H240", light(a, 0.2), 3),
    hoodie: (a, b, c, g) => shape("M120 338C120 280 280 280 280 338 260 366 140 366 120 338z", light(a, 0.12), dark(a, 0.5)) + base(a) + shape("M166 312C150 330 156 356 200 372 244 356 250 330 234 312 220 334 180 334 166 312z", b, dark(a, 0.5)) + line("M200 372V562", dark(a, 0.35), 2.4) + line("M178 356Q174 396 180 424M222 356Q226 396 220 424", light(c, 0.2), 4) + both(shape("M130 476L176 470 180 530 122 540z", light(a, 0.1), dark(a, 0.4), 2)) + gem(200, 338, g, 0.9),
    cape: (a, b, c, g) => base(b) + line("M200 400V562", dark(b, 0.3), 2) + both(shape("M172 310C120 322 82 350 70 440 110 460 160 446 196 420L200 344z", a, dark(a, 0.5)) + line("M80 418C114 436 156 424 192 400", c, 3.6) + shape("M70 440q6 14 16 8 4 14 18 8 6 12 20 4 8 10 20 0 10 6 18-6 12 4 18-10 10 0 16-24-26 18-60 24-40 4-66-4z", light(b, 0.4), dark(b, 0.4), 1.8)) + collar(light(b, 0.5)) + bow(200, 352, 0.7, c) + gem(200, 354, g, 1.05),
    armor: (a, b, c, g) => both(shape("M150 318C80 330 52 420 48 562H112C108 460 116 380 160 330z", a, dark(a, 0.5))) + base(b) + shape("M146 330Q200 372 254 330L266 420Q256 486 200 506 144 486 134 420z", "#e9edf6", "#4a5270") + fill("M206 356Q232 350 252 334L264 420Q254 480 206 502z", "#7f8bb0", 'opacity=".28"') + line("M200 362V502M148 402Q200 432 252 402", "#9aa4c4", 2.4) + both(shape("M88 372C88 332 128 322 152 330 158 356 146 392 116 404 98 402 88 392 88 372z", "#e9edf6", "#4a5270") + line("M98 380Q124 384 146 344", c, 3.4)) + shape("M168 306Q200 340 232 306L236 328Q200 358 164 328z", c, dark(c, 0.5)) + gem(200, 342, g, 1.1),
    robe: (a, b, c, g) => shape("M112 344C120 292 280 292 288 344 262 376 138 376 112 344z", dark(a, 0.18), dark(a, 0.55)) + base(a) + shape("M172 314L186 562H214L228 314Q200 340 172 314z", b, dark(b, 0.4), 2) + line("M168 316L182 562M232 316L218 562", c, 4.6) + shape("M118 474Q200 500 282 474L280 500Q200 528 120 500z", c, dark(c, 0.5), 2) + gem(200, 500, g, 1.1) + gem(200, 340, g, 0.9),
    tech: (a, b, c, g) => base(a) + shape("M158 300Q200 326 242 300L250 350Q200 380 150 350z", light(a, 0.1), dark(a, 0.6)) + shape("M200 366L236 354 246 562H176z", b, dark(b, 0.5), 2) + line("M200 366L176 562M106 372Q120 356 146 350M294 372Q280 356 254 350M104 440H128M272 440H296", c, 3.6) + line("M156 314Q200 340 244 314", c, 2.8) + both(shape("M96 392h34v20H94z", light(a, 0.14), dark(a, 0.5), 2)) + gem(200, 348, g, 0.95),
    suit: (a, b, c, g) => base(a) + shape("M150 318Q200 356 250 318L262 420 236 562H164L138 420z", b, dark(b, 0.4), 2.2) + shape("M160 300Q200 330 240 300 252 312 246 326 200 362 154 326 148 312 160 300z", light(a, 0.5), dark(a, 0.5)) + line("M138 420Q200 446 262 420", c, 3.4) + shape("M172 380h56v26h-56z", dark(b, 0.12), dark(b, 0.5), 2) + `<g>${oval(184, 393, 4.6, 4.6, c)}${oval(200, 393, 4.6, 4.6, g)}${oval(216, 393, 4.6, 4.6, light(c, 0.5))}</g>` + both(star(112, 384, 11, c, dark(c, 0.5))) + gem(200, 330, g, 0.7),
    dress: (a, b, c, g) => base(a) + both(shape("M150 324C100 326 72 366 80 420 108 440 134 424 140 400z", light(a, 0.12), dark(a, 0.5)) + line("M92 420Q112 400 116 366M112 426Q130 400 130 366", dark(a, 0.3), 1.8)) + shape("M156 312Q132 340 146 358 158 350 164 366 178 356 184 374 194 362 200 378 206 362 216 374 222 356 236 366 242 350 254 358 268 340 244 312 200 344 156 312z", b, dark(b, 0.4), 2) + line("M200 390V562", light(a, 0.3), 2) + [420, 452, 484, 516].map((y) => oval(200, y, 4, 4, c)).join("") + bow(200, 366, 0.85, c) + gem(200, 367, g),
    naval: (a, b, c, g) => base(a) + shape("M162 314L150 562H250L238 314Q200 346 162 314z", light(a, 0.1), dark(a, 0.5)) + shape("M170 312L200 392 230 312Q200 340 170 312z", b, dark(b, 0.4), 2) + both(shape("M166 306L198 392 168 380 146 326z", dark(a, 0.14), c, 2.6) + shape("M84 362Q108 334 146 336L142 354Q112 352 92 378z", c, dark(c, 0.5), 2) + line("M88 380v14M97 374v14M106 368v14M115 364v14", c, 3) + [420, 458, 496].map((y) => oval(172, y, 5, 5, c)).join("")) + line("M140 400Q168 430 176 420", c, 2.4) + bow(200, 352, 0.62, light(b, 0.3)) + gem(200, 352, g),
    apron: (a, b, c, g) => base(a) + both(shape("M150 324C104 326 78 366 86 412 112 428 136 414 140 396z", light(a, 0.2), dark(a, 0.45)) + line("M86 410Q112 428 138 398", b, 5)) + shape("M158 372Q200 392 242 372L252 460 270 562H130L148 460z", b, dark(b, 0.35)) + line("M158 372L150 330M242 372L250 330", b, 13) + line("M150 462Q200 480 250 462", c, 5) + `<path d="M200 520c-16-12-22-26-10-30 6-2 10 4 10 7 0-3 4-9 10-7 12 4 6 18-10 30z" fill="${c}"/>` + collar(light(b, 0.4)) + bow(200, 352, 0.95, c) + gem(200, 353, g, 0.95),
  };

  // ---------- 장식 ----------
  const DECOR = {
    ribbon: (c) => bow(286, 92, 0.95, c), ribbons: (c) => both(bow(108, 118, 0.8, c)), topbow: (c) => bow(200, 42, 1.2, c),
    band: (c) => shape("M108 128C112 74 156 38 200 38S288 74 292 128L282 126C276 84 240 54 200 54S124 84 118 126z", c, dark(c, 0.5)),
    pin: (c) => line("M250 122L274 134M247 132L270 144", c, 5) , star: (c) => star(262, 116, 16, c, dark(c, 0.5)),
    flower: (c) => [0, 1, 2, 3, 4].map((i) => oval((276 + 13 * Math.sin(i * 1.257)).toFixed(1), (112 - 13 * Math.cos(i * 1.257)).toFixed(1), 9.5, 9.5, c, `stroke="${dark(c, 0.4)}" stroke-width="1.8"`)).join("") + oval(276, 112, 6, 6, "#ffe27a"),
    beret: (c) => shape("M104 98C92 40 176 8 244 20 304 30 316 78 294 104 240 72 160 70 104 98z", c, dark(c, 0.5)) + line("M214 18q2-12 10-14", dark(c, 0.4), 5) + line("M112 92C164 66 238 68 288 96", light(c, 0.3), 3),
    cap: (c) => shape("M106 112C100 44 150 20 200 20S300 44 294 112Q200 74 106 112z", c, dark(c, 0.5)) + shape("M98 116Q200 66 302 116 280 134 200 106 120 134 98 116z", dark(c, 0.18), dark(c, 0.55)) + line("M200 20V84", dark(c, 0.3), 2),
    detective: (c) => shape("M112 98C108 40 150 14 200 14S292 40 288 98Q200 66 112 98z", c, dark(c, 0.5)) + line("M156 24Q146 56 150 80M244 24Q254 56 250 80M116 66Q200 38 284 66", dark(c, 0.22), 3) + shape("M94 110Q200 60 306 110 292 128 200 98 108 128 94 110z", dark(c, 0.14), dark(c, 0.5)) + bow(200, 18, 0.55, dark(c, 0.1)),
    witch: (c, d) => shape("M56 112Q200 40 344 112 300 136 200 104 100 136 56 112z", c, dark(c, 0.55)) + shape("M118 96C132 40 176 8 246-34 236 6 268 40 282 96Q200 64 118 96z", c, dark(c, 0.55)) + shape("M122 82Q200 50 278 82L282 98Q200 66 118 98z", d, dark(d, 0.5), 2) + star(200, 74, 12, light(d, 0.5), dark(d, 0.5)),
    tricorne: (c, d) => shape("M70 96C96 30 150 10 200 14S304 30 330 96C282 66 238 60 200 80 162 60 118 66 70 96z", c, dark(c, 0.6)) + line("M76 92C120 64 160 58 200 78 240 58 280 64 324 92", d, 5) + star(200, 46, 12, d, dark(d, 0.5)) + line("M292 58C330 30 352 40 360 66 340 58 320 64 300 74", light(d, 0.4), 6),
    bandana: (c, d = "#fff") => shape("M108 118C108 60 152 36 200 36S292 60 292 118Q200 72 108 118z", c, dark(c, 0.5)) + shape("M290 108L338 96 326 116 344 136 294 122z", c, dark(c, 0.5)) + both(oval(154, 72, 6, 6, d) + oval(182, 56, 5, 5, d)),
    puppy: (c, d) => both(shape("M118 74C92 58 68 70 60 104 52 140 58 172 74 184 94 190 108 160 116 128 122 104 130 88 118 74z", c, dark(c, 0.5)) + fill("M108 86C90 78 78 90 74 114 70 140 72 158 80 166 92 164 102 144 107 120z", d)),
    bunny: (c, d) => both(shape("M128 66C104 34 92-22 102-56 122-60 150-10 160 48z", c, dark(c, 0.5)) + fill("M132 50C118 22 108-14 110-36 122-24 140 14 148 44z", d)),
    ears: (c, d) => both(shape("M112 108C96 66 98 30 106 14 136 28 164 48 174 66z", c, dark(c, 0.5)) + fill("M118 82C110 60 110 44 114 34 132 44 146 54 152 64z", d)),
    phones: (c, d) => line("M104 190C82 84 140 32 200 32S318 84 296 190", c, 11) + both(shape("M88 170h18q10 0 10 10v34q0 10-10 10H88q-12-6-12-27t12-27z", light(c, 0.12), dark(c, 0.5)) + line("M88 184v26", d, 4.4)),
    goggles: (c, d) => line("M106 122Q200 74 294 122", dark(c, 0.3), 12) + both(shape("M142 88Q170 72 192 80 196 104 186 114 160 122 146 116 136 104 142 88z", d, dark(c, 0.4), 5) + fill("M150 92Q164 84 176 86L160 110 150 108z", "#fff", 'opacity=".55"')),
    glasses: (c) => both(`<rect x="137" y="174" width="52" height="44" rx="17" fill="rgba(255,255,255,.16)" stroke="${c}" stroke-width="3.600"/>`) + line("M189 190q11-7 22 0", c, 3.4),
    halfglasses: (c) => both(line("M138 196q2 24 26 24t26-24", c, 3.4)) + line("M190 198q10-6 20 0", c, 3.2),
    crown: (c, d) => shape("M150 66L142 24 170 44 200 10 230 44 258 24 250 66Q200 48 150 66z", c, dark(c, 0.5)) + gem(200, 46, d, 0.8),
    tiara: (c, d) => line("M124 116Q200 70 276 116", c, 5) + both(line("M160 92q8-16 18-6", c, 3.6)) + gem(200, 86, d, 0.95),
    horns: (c) => both(shape("M132 70C106 64 90 36 98 4 112 28 134 36 160 50z", c, dark(c, 0.5)) + line("M106 34l10-6M118 52l10-8", dark(c, 0.3), 2)),
    veil: (c) => fill("M200 26C100 26 78 140 60 330L96 316C98 200 116 90 200 82 284 90 302 200 304 316L340 330C322 140 300 26 200 26z", c, 'opacity=".9"') + line("M96 316C98 200 116 90 200 82 284 90 302 200 304 316", light(c, 0.55), 3.4),
    antenna: (c, d) => both(shape("M96 156h16v44H96q-10-8-10-22t10-22z", light(c, 0.2), dark(c, 0.5)) + line("M98 156L82 92", c, 5) + oval(81, 88, 7, 7, d)),
    screen: (c) => `<path d="M124 176L276 176 268 218Q200 230 132 218z" fill="${c}" opacity=".32" stroke="${c}" stroke-width="3"/>` + line("M150 184L138 206", "#fff", 4, 'opacity=".8"'),
    patch: () => line("M118 222l22-8M122 230l18 2", "#fff", 7) + line("M124 216l10 14", SHADE, 1.6),
    clips: (c) => both(line("M128 122l18-16M132 132l18-16", c, 5)), choker: () => "", moon: (c) => shape("M284 96a24 24 0 1 0 6 38 20 20 0 1 1-6-38z", c, dark(c, 0.5), 2),
    candy: (c) => oval(278, 112, 15, 15, "#fff", `stroke="${dark(c, 0.3)}" stroke-width="2"`) + line("M278 112q4-8 8 0t-10 8-12-12 18-12", c, 4),
    shell: (c) => shape("M262 128C250 102 268 88 282 92 298 88 312 104 298 128 286 136 274 136 262 128z", c, dark(c, 0.45), 2) + line("M280 130V98M271 128L266 104M289 128L296 104", dark(c, 0.3), 1.8),
  };

  // 머리끝에서 흩어지는 빛. 포인트 색을 한 번 더 되풀이한다.
  const AURA = {
    classic: (x, y, s, c) => `<path d="M${x} ${y - 11 * s}q${2 * s} ${9 * s} ${9 * s} ${11 * s}-${7 * s} ${2 * s}-${9 * s} ${11 * s}-${2 * s}-${9 * s}-${9 * s}-${11 * s} ${7 * s}-${2 * s} ${9 * s}-${11 * s}z" fill="${c}"/>`,
    horror: (x, y, s, c) => `<path d="M${x} ${y - 14 * s}q${10 * s} ${10 * s} ${4 * s} ${20 * s}-${6 * s} ${6 * s}-${11 * s}-${2 * s} ${1 * s}-${6 * s} ${5 * s}-${8 * s} ${3 * s}-${4 * s} ${2 * s}-${10 * s}z" fill="${c}"/>`,
    pink: (x, y, s, c) => `<path d="M${x} ${y + 9 * s}c-${16 * s}-${11 * s}-${9 * s}-${22 * s} 0-${14 * s} ${9 * s}-${8 * s} ${16 * s} ${3 * s} 0 ${14 * s}z" fill="${c}"/>`,
    cyber: (x, y, s, c) => `<path d="M${x - 5 * s} ${y - 5 * s}h${10 * s}v${10 * s}h-${10 * s}z" fill="${c}"/>`,
    pirate: (x, y, s, c) => `<circle cx="${x}" cy="${y}" r="${7 * s}" fill="${c}" fill-opacity=".35" stroke="${c}" stroke-width="2"/>`,
    space: (x, y, s, c) => star(x, y, 10 * s, c),
    dev: (x, y, s, c) => `<path d="M${x - 8 * s} ${y - 3 * s}h${16 * s}v${6 * s}h-${16 * s}z" fill="${c}"/>`,
  };
  AURA.dungeon = AURA.classic;
  const aura = (world, color) => [[42, 300, 0.9], [66, 392, 1.3], [30, 452, 0.7], [356, 262, 0.7], [338, 372, 1.2], [366, 446, 1]].map(([x, y, s], i) => `<g class="cast-spark" data-n="${i}" opacity="${(0.55 + (i % 3) * 0.15).toFixed(2)}">${(AURA[world] || AURA.classic)(x, y, s, i % 2 ? color : light(color, 0.35))}</g>`).join("");

  // ---------- 얼굴 ----------
  const OPEN = "M-18 4C-15-15 2-23 15-15 21-9 22 4 18 14 11 22-6 23-13 16-17 12-18 8-18 4z";
  const LASH = "M-21 0C-14-18 4-29 19-19 24-15 27-9 33-12 32-3 27 4 22 6 21-5 18-10 12-13 1-19-11-14-21 0z";
  const BROWS = { normal: [0, 0], happy: [-3, -2], smile: [-3, -2], surprise: [-9, -2], worry: [-3, -13], sad: [0, -14], firm: [6, 12], angry: [9, 16], shy: [-2, -8], think: [1, 5] };
  const MOUTH = {
    normal: line("M189 240Q200 248 211 240", LINE, 2.6),
    happy: `<path d="M185 236Q200 242 215 236 213 258 200 259 187 258 185 236z" fill="#a8394a" stroke="${LINE}" stroke-width="2"/><path d="M191 252Q200 245 209 252 205 258 200 258 195 258 191 252z" fill="#ff8f9c"/><path d="M188 238Q200 243 212 238L211 242Q200 246 189 242z" fill="#fff"/>`,
    surprise: oval(200, 246, 6.5, 8.5, "#a8394a", `stroke="${LINE}" stroke-width="2"`),
    worry: line("M187 244Q193 238 199 243T213 242", LINE, 2.6), sad: line("M189 247Q200 239 211 247", LINE, 2.6),
    firm: line("M190 243Q200 241 210 243", LINE, 2.8), angry: `<path d="M188 248Q200 236 212 248 208 254 192 254z" fill="#a8394a" stroke="${LINE}" stroke-width="2"/>`,
    shy: line("M193 243Q197 247 200 243 203 247 207 243", LINE, 2.6), think: line("M196 243Q203 240 210 244", LINE, 2.8),
    cat: line("M187 239Q193 248 200 240 207 248 213 239", LINE, 2.6),
  };
  MOUTH.smile = MOUTH.happy;
  const LENGTH = { bob: 334, wolf: 352, twin: 440, pony: 430, wavy: 450, long: 440 };
  let serial = 0;
  function face(who, mood = "normal") {
    const id = `ch${++serial}`, eye = who.eye, hair = who.hair, lash = dark(mix(hair, "#3a1f3a", 0.45), 0.55);
    const wide = mood === "surprise" ? 1.17 : 1.1, small = mood === "surprise" ? 0.86 : 1, look = mood === "shy" ? 5 : mood === "think" ? -4 : 0;
    const lid = ["sad", "worry", "shy"].includes(mood) ? 3 : who.sleepy ? 5 : 0;
    const [lift, slope] = BROWS[mood] || BROWS.normal;
    const sides = [-1, 1].map((side) => {
      const x = 200 + side * 37, y = 197;
      const brow = line(`M${x - side * 14} ${159 + lift + slope / 2}Q${x + side * 4} ${151 + lift - slope / 4} ${x + side * 20} ${159 + lift - slope / 2}`, dark(hair, 0.42), 3.6);
      if (mood === "smile") return brow + line(`M${x - 18} ${y + 4}Q${x} ${y - 18} ${x + 18} ${y + 4}`, lash, 5.4) + line(`M${x + side * 17} ${y + 1}l${side * 8}-3`, lash, 3.4);
      const flip = `translate(${x} ${y}) scale(${side * wide} ${wide})`;
      return `${brow}<g class="cast-eye"><clipPath id="${id}${side}"><path transform="${flip}" d="${OPEN}"/></clipPath><path transform="${flip}" d="${OPEN}" fill="#fff"/><g clip-path="url(#${id}${side})"><g transform="translate(${x + look} ${y + 1}) scale(${small})">${oval(0, 0, 16.5, 22, `url(#${id}i)`, `stroke="${dark(eye, 0.62)}" stroke-width="1.800"`)}${oval(0, 12, 11, 7.5, light(who.shine?.[1] || eye, 0.35), 'opacity=".8"')}${oval(0, -1, 6.5, 9, dark(eye, 0.72))}</g><path transform="${flip}" d="M-22-26H24V${-8 + lid}Q2-${17 - lid}-18 ${-1 + lid}z" fill="#8a6a9a" opacity=".3"/>${oval(x - 5 + look, y - 9, 6, 6.8, "#fff")}${oval(x + 7 + look, y + 9, 3, 3.4, "#fff")}${oval(x - 8 + look, y + 6, 1.6, 1.8, "#fff")}</g><path transform="${flip}${lid ? ` translate(0 ${lid})` : ""}" d="${LASH}" fill="${lash}"/><path transform="${flip}" d="M22 7Q17 17 9 20" fill="none" stroke="${eye}" stroke-width="3" stroke-linecap="round" opacity=".8"/><path transform="${flip}" d="M17 15Q10 22 0 22M-10-24Q4-33 20-24" fill="none" stroke="${LINE}" stroke-width="1.600" stroke-linecap="round" opacity=".75"/></g>`;
    }).join("");
    const strong = mood === "shy";
    const cheeks = both(oval(146, 226, 16, 8, "#ff8596", `opacity="${strong ? 0.66 : 0.36}"`) + (strong || mood === "smile" ? line("M138 228l4-6M146 228l4-6M154 228l4-6", "#f0697c", 1.8) : ""));
    const sweat = mood === "worry" || mood === "surprise" ? `<path d="M284 168q12 18 0 24-12-6 0-24z" fill="#a8dcff" stroke="#5a9ad0" stroke-width="1.800"/>` : "";
    const mouth = MOUTH[mood === "normal" && who.cat ? "cat" : mood] || MOUTH.normal;
    return `<defs><linearGradient id="${id}i" x2="0" y2="1"><stop offset="0" stop-color="${dark(eye, 0.62)}"/><stop offset=".48" stop-color="${eye}"/><stop offset="1" stop-color="${light(eye, 0.42)}"/></linearGradient></defs>${cheeks}${sides}${fill("M199 219q4 4 0 6-3-1 0-6z", "#e59a90")}<g class="cast-mouth">${mouth}</g><g class="cast-mouth-open">${MOUTH.happy}</g>${sweat}`;
  }

  function hairParts(who) {
    const { hair, eye, shine = [light(who.hair, 0.3), light(who.eye, 0.5)], back = "long", bangs = "soft", locks = "mid" } = who, id = `ch${++serial}h`;
    const edge = dark(hair, 0.52), paint = `url(#${id})`, deep = dark(hair, 0.16);
    const defs = `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="${["twin", "pony", "wavy"].includes(back) ? 40 : 0}" y2="${LENGTH[back] || 500}"><stop offset="0" stop-color="${light(hair, 0.14)}"/><stop offset=".46" stop-color="${hair}"/><stop offset=".64" stop-color="${mix(hair, shine[0], 0.8)}"/><stop offset=".78" stop-color="${shine[1]}"/><stop offset="1" stop-color="${light(eye, 0.08)}"/></linearGradient><linearGradient id="${id}n" gradientUnits="userSpaceOnUse" x1="0" y1="200" x2="0" y2="${LENGTH[back] || 500}"><stop offset="0" stop-color="${dark(hair, 0.34)}"/><stop offset=".42" stop-color="${mix(dark(hair, 0.2), shine[0], 0.45)}"/><stop offset=".7" stop-color="${mix(shine[1], eye, 0.35)}"/><stop offset="1" stop-color="${eye}"/></linearGradient></defs>`, inner = `url(#${id}n)`;
    const tails = back === "twin" ? both(shape(TAIL, paint, edge) + fill(TAIL_IN, inner, 'opacity=".85"') + line("M104 150C60 176 48 250 60 330", edge, 1.6)) : back === "pony" ? shape(PONY, paint, edge) + fill(PONY_IN, inner, 'opacity=".85"') : "";
    const [outer, inside] = BACKS[back] || BACKS.long;
    const behind = defs + fill("M100 214C84 98 134 40 200 40S316 98 300 214z", deep) + tails + shape(outer, back === "twin" || back === "pony" ? deep : paint, edge) + fill(inside, inner, 'opacity=".9"') + fill(back === "bob" ? "M128 240Q200 316 272 240L262 303H138z" : back === "wolf" ? "M128 240Q200 316 272 240L240 304H160z" : "M130 246Q200 330 270 246L264 350H136z", dark(hair, 0.62), 'opacity=".42"');
    const over = (who.low ? both(shape(LOWTAIL, paint, edge) + line("M122 290Q112 370 116 430", edge, 1.6)) : "") + (who.braid ? BRAID(hair, edge) : "");
    const sideLocks = both(shape(LOCKS[locks] || LOCKS.mid, paint, edge) + line("M120 180Q114 226 122 270", edge, 1.4));
    const front = sideLocks + (who.buns ? both(BUN(hair, edge)) : "") + shape(`${TOP}${BANGS[bangs] || BANGS.soft}`, paint, edge) + (who.streak ? `<path d="${STREAK[bangs] || STREAK.soft}" fill="${who.streak}" opacity=".92"/>` : "") + line(BANG_LINES[bangs] || BANG_LINES.soft, edge, 1.7)
      + fill("M124 116Q152 84 176 88L172 100Q178 92 196 90L194 102Q204 90 226 90L226 102Q246 92 276 116 250 104 228 110L222 118 206 106 192 118 180 106 168 118 152 110Q138 108 124 116z", "#fff", 'opacity=".42"')
      + (who.ahoge ? shape("M204 46C196 20 214 4 240 8 226 14 218 26 216 46z", hair, edge, 2) : "");
    return { behind, over, front };
  }
  const FACE = "M126 150C124 192 128 214 144 234 160 252 184 270 200 270S240 252 256 234C272 214 276 192 274 150 272 100 240 78 200 78S128 100 126 150z";
  // ---------- 완성된 그림 ----------
  // assets/cast 에 그림이 있는 캐릭터는 그 그림을 쓰고, 없으면 아래의 도형으로 그린다.
  // size: 그림 크기, face: 얼굴이 들어가는 네모, box: 표정 조각의 자리(모두 픽셀), moods: 따로 그린 표정, 아이디는 "스타일-캐릭터"
  const ART = {/*그림 시작*/
    "classic-mio": { size: [1248, 1824], face: [393, 38, 660], box: [532, 300, 375, 345], moods: [] },
    "classic-yuzu": { size: [1248, 1824], face: [210, 150, 675], box: [412, 420, 330, 300], moods: [] },
    "classic-yuzu-worry": { size: [1248, 1824], face: [210, 112, 660], box: [368, 429, 345, 300], moods: [] },
    "classic-shiro": { size: [1248, 1824], face: [458, 225, 630], box: [622, 435, 315, 285], moods: [] },
    "horror-lea": { size: [1248, 1824], face: [390, 375, 660], box: [570, 660, 330, 270], moods: [] },
    "pink-mochi": { size: [1248, 1824], face: [360, 90, 645], box: [502, 345, 360, 285], moods: [] },
    "classic-hanbyeol": { size: [1248, 1824], face: [345, 135, 660], box: [495, 465, 375, 270], moods: [] },
    "cyber-neon": { size: [1248, 1824], face: [300, 22, 630], box: [435, 225, 375, 285], moods: [] },
    "space-nova": { size: [1248, 1824], face: [352, 90, 675], box: [488, 375, 405, 315], moods: [] },
    "dev-pi": { size: [1248, 1824], face: [375, 375, 630], box: [525, 570, 315, 300], moods: [] },
    "horror-eve": { size: [1248, 1824], face: [292, 45, 660], box: [412, 420, 390, 255], moods: [] },
    "pink-pudding": { size: [1248, 1824], face: [285, 60, 645], box: [450, 352, 375, 255], moods: [] },
    "dungeon-ria": { size: [1248, 1824], face: [382, 75, 675], box: [555, 375, 375, 285], moods: [] },
    "pirate-marie": { size: [1248, 1824], face: [308, 93, 660], box: [428, 435, 428, 270], moods: [] },
    "horror-mori": { size: [1248, 1824], face: [300, 82, 675], box: [458, 458, 405, 278], moods: [] },
    "cyber-arc": { size: [1248, 1824], face: [248, 0, 645], box: [393, 318, 375, 278], moods: [] },
    "pirate-coral": { size: [1248, 1824], face: [300, 90, 690], box: [423, 450, 412, 278], moods: [] },
    "cyber-yuki": { size: [1248, 1824], face: [270, 38, 660], box: [393, 382, 428, 278], moods: [] },
    "pirate-isla": { size: [1248, 1824], face: [369, 112, 660], box: [502, 428, 368, 278], moods: [] },
    "dungeon-serena": { size: [1248, 1824], face: [300, 150, 645], box: [458, 405, 345, 270], moods: [] },
    "dungeon-miel": { size: [1248, 1824], face: [278, 165, 645], box: [435, 360, 345, 270], moods: [] },
    "space-luna": { size: [1248, 1824], face: [270, 128, 660], box: [405, 352, 405, 338], moods: [] },
    "space-stella": { size: [1248, 1824], face: [308, 68, 660], box: [435, 435, 405, 270], moods: [] },
    "dev-ruby": { size: [1248, 1824], face: [405, 68, 660], box: [502, 405, 368, 248], moods: [] },
    "dev-lint": { size: [1248, 1824], face: [322, 0, 660], box: [488, 322, 352, 255], moods: [] },
    "classic-seoyun": { size: [1248, 1824], face: [308, 60, 660], box: [450, 412, 368, 240], moods: [] },
    "pink-latte": { size: [1248, 1824], face: [294, 142, 660], box: [450, 495, 360, 240], moods: [] },
    "extra-coco": { size: [1248, 1824], face: [322, 142, 675], box: [412, 450, 345, 315], moods: [] },
    "extra-lena": { size: [1248, 1824], face: [248, 15, 675], box: [472, 300, 375, 345], moods: [] },
    "classic-yuna": { size: [1248, 1824], face: [262, 45, 690], box: [412, 382, 368, 255], moods: [] },
    "extra-mina": { size: [1248, 1824], face: [519, 183, 639], box: [602, 530, 310, 237], moods: [] },
    "extra-eri": { size: [1248, 1824], face: [320, 9, 766], box: [466, 456, 390, 320], moods: [] },
    "extra-karin": { size: [1248, 1824], face: [378, 158, 554], box: [528, 420, 273, 197], moods: [] },
    "pirate-nagi": { size: [1248, 1824], face: [488, 8, 615], box: [630, 255, 285, 255], moods: [] },
    "pirate-nagi-happy": { size: [1248, 1824], face: [495, 30, 600], box: [660, 255, 278, 248], moods: [] },
    "pirate-nagi-worry": { size: [1248, 1824], face: [375, 195, 645], box: [495, 450, 285, 255], moods: [] },
    "pirate-shiori": { size: [1248, 1824], face: [142, 90, 495], box: [278, 278, 158, 172], moods: [] },
    "pirate-shiori-happy": { size: [1248, 1824], face: [142, 90, 495], box: [188, 248, 225, 180], moods: [] },
    "pirate-shiori-worry": { size: [1248, 1824], face: [382, 405, 600], box: [525, 600, 308, 248], moods: [] },
    "pirate-hanabi": { size: [1248, 1824], face: [442, 300, 600], box: [548, 555, 285, 285], moods: [] },
    "pirate-hanabi-worry": { size: [1248, 1824], face: [352, 428, 525], box: [480, 660, 278, 188], moods: [] },
    "classic-haru": { size: [1248, 1824], face: [435, 68, 630], box: [548, 300, 285, 300], moods: [] },
    "classic-mio-worry": { size: [1248, 1824], face: [450, 398, 570], box: [578, 630, 255, 248], moods: [] },
    "horror-sayo": { size: [1248, 1824], face: [420, 15, 705], box: [518, 322, 375, 345], moods: [] },
    "horror-towa": { size: [1248, 1824], face: [352, 60, 600], box: [510, 240, 248, 225], moods: [] },
    "pirate-hanabi-happy": { size: [1248, 1824], face: [405, 195, 660], box: [525, 465, 375, 345], moods: [] },
    "horror-shizu": { size: [1248, 1824], face: [405, 68, 690], box: [578, 360, 315, 285], moods: [] },
    "horror-ren": { size: [1248, 1824], face: [405, 68, 585], box: [555, 382, 248, 210], moods: [] },
    "pink-momo": { size: [1248, 1824], face: [225, 180, 795], box: [405, 608, 450, 368], moods: [] },
    "pink-sora": { size: [1248, 1824], face: [514, 22, 698], box: [592, 342, 352, 330], moods: [] },
    "pink-yume": { size: [1248, 1824], face: [312, 195, 750], box: [420, 578, 488, 390], moods: [] },
    "pink-kurumi": { size: [1248, 1824], face: [338, 98, 720], box: [525, 338, 352, 300], moods: [] },
    "cyber-rei": { size: [1248, 1824], face: [405, 22, 720], box: [495, 285, 375, 390], moods: [] },
    "cyber-mei": { size: [1248, 1824], face: [368, 68, 705], box: [540, 322, 360, 352], moods: [] },
    "cyber-jin": { size: [1248, 1824], face: [450, 60, 592], box: [600, 308, 270, 248], moods: [] },
    "cyber-rin": { size: [1248, 1824], face: [338, 21, 735], box: [518, 420, 405, 360], moods: [] },
    "dungeon-kai": { size: [1248, 1824], face: [502, 0, 630], box: [600, 262, 300, 270], moods: [] },
    "dungeon-suzu": { size: [1248, 1824], face: [450, 0, 660], box: [615, 255, 315, 278], moods: [] },
    "dungeon-nemu": { size: [1248, 1824], face: [412, 30, 690], box: [578, 390, 300, 278], moods: [] },
    "dungeon-saya": { size: [1248, 1824], face: [375, 158, 652], box: [585, 345, 330, 360], moods: [] },
    "classic-aoi": { size: [1248, 1824], face: [382, 45, 660], box: [562, 322, 300, 255], moods: [] },
    "classic-chika": { size: [1248, 1824], face: [236, 159, 813], box: [478, 555, 426, 368], moods: [] },
    "classic-kotone": { size: [1248, 1824], face: [420, 68, 600], box: [592, 248, 270, 225], moods: [] },
    "horror-kaya": { size: [1248, 1824], face: [178, 369, 678], box: [384, 636, 294, 258], moods: [] },
    "horror-tsumugi": { size: [1248, 1824], face: [525, 537, 651], box: [696, 636, 290, 254], moods: [] },
    "horror-chiyo": { size: [1248, 1824], face: [532, 612, 597], box: [728, 860, 273, 238], moods: [] },
    "classic-jinwoo": { size: [1248, 1824], face: [502, 15, 615], box: [622, 262, 322, 300], moods: [] },
    "classic-guide": { size: [1248, 1824], face: [450, 90, 630], box: [638, 338, 278, 262], moods: [] },
    "horror-guide": { size: [1248, 1824], face: [188, 165, 660], box: [322, 428, 330, 345], moods: [] },
    "pink-guide": { size: [1248, 1824], face: [465, 15, 750], box: [592, 420, 330, 330], moods: [] },
    "cyber-guide": { size: [1248, 1824], face: [165, 98, 765], box: [375, 488, 338, 308], moods: [] },
    "dungeon-guide": { size: [1248, 1824], face: [322, 338, 495], box: [450, 495, 255, 225], moods: [] },
    "pirate-guide": { size: [1248, 1824], face: [382, 0, 518], box: [495, 90, 195, 285], moods: [] },
    "space-guide": { size: [1248, 1824], face: [338, 0, 645], box: [495, 195, 345, 390], moods: [] },
    "dev-guide": { size: [1248, 1824], face: [338, 248, 720], box: [450, 615, 405, 322], moods: [] },
    "pink-hina": { size: [1248, 1824], face: [128, 240, 645], box: [322, 518, 278, 248], moods: [] },
    "pink-anzu": { size: [1248, 1824], face: [322, 240, 720], box: [450, 578, 300, 240], moods: [] },
    "pink-ruru": { size: [1248, 1824], face: [180, 278, 780], box: [308, 592, 405, 375], moods: [] },
    "classic-hound": { size: [1248, 1824], face: [322, 525, 645], box: [518, 720, 232, 270], moods: [] },
    "classic-circle": { size: [1248, 1824], face: [240, 720, 750], box: [518, 1050, 180, 180], moods: [] },
    "classic-sister": { size: [1248, 1824], face: [128, 506, 826], box: [432, 702, 283, 360], moods: [] },
    "classic-guitar": { size: [1248, 1824], face: [15, 540, 600], box: [225, 682, 240, 285], moods: [] },
    "space-toki": { size: [1248, 1824], face: [225, 315, 690], box: [442, 600, 360, 285], moods: [] },
    "space-nana": { size: [1248, 1824], face: [390, 105, 660], box: [540, 375, 330, 315], moods: [] },
    "space-yuri": { size: [1248, 1824], face: [435, 75, 645], box: [555, 375, 330, 285], moods: [] },
    "space-kyo": { size: [1248, 1824], face: [81, 225, 954], box: [393, 786, 386, 358], moods: [] },
    "dev-shin": { size: [1248, 1824], face: [495, 0, 630], box: [615, 240, 285, 285], moods: [] },
    "dev-aya": { size: [1248, 1824], face: [435, 8, 675], box: [555, 300, 390, 345], moods: [] },
    "dev-nene": { size: [1248, 1824], face: [510, 240, 630], box: [615, 450, 330, 285], moods: [] },
    "dev-sae": { size: [1248, 1824], face: [420, 112, 675], box: [615, 330, 300, 300], moods: [] },
    "classic-natsu": { size: [1248, 1824], face: [482, 462, 593], box: [529, 685, 207, 250], moods: [] },
    "classic-misaki": { size: [1248, 1824], face: [748, 204, 492], box: [777, 429, 172, 165], moods: [] },
    "classic-akari": { size: [1248, 1824], face: [228, 27, 693], box: [496, 338, 324, 237], moods: [] },
    "horror-nao": { size: [1248, 1824], face: [374, 438, 548], box: [530, 630, 328, 255], moods: [] },
    "horror-honoka": { size: [1248, 1824], face: [288, 64, 657], box: [466, 338, 345, 273], moods: [] },
    "horror-mahiru": { size: [1248, 1824], face: [438, 434, 501], box: [597, 657, 214, 237], moods: [] },
    "classic-sachi": { size: [1248, 1824], face: [398, 368, 495], box: [502, 608, 262, 180], moods: [] },
    "horror-toru": { size: [1248, 1824], face: [450, 285, 660], box: [570, 585, 345, 270], moods: [] },
    "horror-boss": { size: [1248, 1824], face: [393, 393, 480], box: [532, 600, 210, 285], moods: [] },
    "pink-moko": { size: [1248, 1824], face: [105, 60, 720], box: [450, 360, 240, 360], moods: [] },
    "pink-gen": { size: [1248, 1824], face: [405, 60, 570], box: [525, 315, 270, 232], moods: [] },
    "pink-post": { size: [1248, 1824], face: [142, 645, 465], box: [308, 885, 195, 172], moods: [] },
    "pink-kid": { size: [1248, 1824], face: [270, 638, 480], box: [420, 818, 232, 188], moods: [] },
  /*그림 끝*/};
  const ART_FOLDER = "./assets/cast/";
  // 휴대폰과 보통 모니터에는 작은 그림(assets/cast/m)이면 충분하다. 받는 양이 절반이다.
  const whole = (id) => `${ART_FOLDER}${innerWidth < 900 || innerHeight * (devicePixelRatio || 1) <= 1000 ? "m/" : ""}${id}.webp`;
  // 비슷한 표정은 같은 그림을 쓴다.
  const LIKE = { smile: "happy", sad: "worry", think: "worry", shy: "happy", firm: "firm", surprise: "surprise" };
  const moodArt = (art, mood) => art.moods.includes(mood) ? mood : art.moods.includes(LIKE[mood]) ? LIKE[mood] : "";
  // light 는 아무 일도 없던 날의 얼굴(라이트사이드)이다. 온라인에서는 이 얼굴로 시작하고, 이야기에서는 회복 장면과 결말에서 쓴다.
  // 감정이 크게 바뀌면 얼굴만이 아니라 그림 전체가 바뀐다. 아이디 뒤에 감정을 붙인 그림이 있으면 그것을 쓴다(예: pirate-nagi-worry).
  const POSES = { worry: ["worry"], sad: ["worry"], firm: ["firm"], surprise: ["surprise", "firm"], smile: ["happy"], happy: ["happy"], shy: ["shy", "happy"], think: ["think"], inner: ["inner"], light: ["light", "happy"] };
  const artOf = (world, who, mood = "normal") => { const base = `${world}-${who?.id}`, id = (POSES[mood] || []).map((pose) => `${base}-${pose}`).find((one) => ART[one]) || base; return ART[id] ? { id, ...ART[id] } : null; };
  function painted(art, mood, crop, label) {
    const [w, h] = art.size, [fx, fy, fs] = art.face, part = moodArt(art, mood);
    const box = crop === "face" ? [fx, fy, fs, fs] : crop === "bust" ? [fx - fs * 0.35, fy - fs * 0.25, fs * 1.7, fs * 2.1] : [0, 0, w, h];
    return `<svg class="cast-art is-painted" viewBox="${box.join(" ")}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><image href="${whole(art.id)}" width="${w}" height="${h}"/>${part ? `<image href="${ART_FOLDER}${art.id}-${part}.webp" x="${art.box[0]}" y="${art.box[1]}" width="${art.box[2]}" height="${art.box[3]}"/>` : ""}</svg>`;
  }
  // 움직이는 그림(cast-live.js)이 쓰는 모양. 자리는 그림 크기에 대한 비율이다.
  function live(world, who) {
    const art = artOf(world, who);
    if (!art) return null;
    const poses = {};
    for (const mood of Object.keys(POSES)) { const one = artOf(world, who, mood), [x, y, s] = one.face, [wide, high] = one.size; if (one.id !== art.id) poses[mood] = { url: whole(one.id), face: [(x + s / 2) / wide, (y + s / 2) / high, s / 2 / wide, s / 2 / high] }; }
    const [w, h] = art.size, [fx, fy, fs] = art.face, part = (name) => art.moods.includes(name) ? `${ART_FOLDER}${art.id}-${name}.webp` : "";
    return {
      url: whole(art.id), ratio: w / h, face: [(fx + fs / 2) / w, (fy + fs / 2) / h, fs / 2 / w, fs / 2 / h], box: [art.box[0] / w, art.box[1] / h, art.box[2] / w, art.box[3] / h],
      closed: part("closed"), talk: part("talk"), closedMoods: ["happy", "shy"], moods: Object.fromEntries(Object.keys(BROWS).map((mood) => [mood, part(moodArt(art, mood))]).filter(([, url]) => url)),
      poses, still: (mood) => painted(artOf(world, who, mood), mood, "full", ""),
    };
  }
  function draw(who, { mood = "normal", crop = "full", label = "", world = "" } = {}) {
    const art = artOf(world, who, mood);
    if (art) return painted(art, mood, crop, label);
    // 그림이 오기 전의 새 인물은 어두운 실루엣으로 선다.
    if (!who.outfit) return `<svg class="cast-art" xmlns="http://www.w3.org/2000/svg" viewBox="${crop === "face" ? "84 60 232 232" : crop === "bust" ? "30 -40 340 420" : "0 -40 400 600"}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><path fill="#4a5068" d="M200 96c44 0 70 34 70 80 0 34-14 62-34 78v24c60 14 98 48 104 110l22 172H38l22-172c6-62 44-96 104-110v-24c-20-16-34-44-34-78 0-46 26-80 70-80z"/></svg>`;
    const hair = hairParts(who), [kind, a, b, c] = who.outfit, bang = BANGS[who.bangs] || BANGS.soft;
    const id = `ch${++serial}f`, decor = (who.decor || []).map(([name, ...colors]) => [name, DECOR[name](...colors)]);
    const under = decor.filter(([name]) => ["glasses", "halfglasses", "screen", "patch"].includes(name)).map((item) => item[1]).join("");
    const above = decor.filter(([name]) => !["glasses", "halfglasses", "screen", "patch"].includes(name)).map((item) => item[1]).join("");
    const box = crop === "face" ? "84 60 232 232" : crop === "bust" ? "30 -40 340 420" : "0 -40 400 600";
    return `<svg class="cast-art" xmlns="http://www.w3.org/2000/svg" viewBox="${box}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><g class="cast-sway">${hair.behind}${world && crop !== "face" ? aura(world, who.eye) : ""}</g><g class="cast-body">${shape(NECK, SKIN, LINE, 2)}${fill("M184 262Q202 284 218 258L220 296Q202 306 182 288z", SHADE)}${(OUTFITS[kind] || OUTFITS.coat)(a, b, c || who.eye, who.eye)}</g>${hair.over}<g class="cast-head">${both(shape("M128 176Q112 170 114 192 118 212 132 210z", SKIN, LINE, 2))}${shape(FACE, SKIN, LINE, 2.2)}<clipPath id="${id}"><path d="${FACE}"/></clipPath><g clip-path="url(#${id})"><path transform="translate(0 12)" d="${TOP}${bang}" fill="${SHADE}" opacity=".85"/></g><g class="cast-face">${face(who, mood)}</g>${under}${hair.front}${above}</g></svg>`;
  }

  // ---------- 주인공 ----------
  // type: bold(활발한 앞장이) · calm(차분한 분석가) · kind(다정한 도우미). 스타일마다 셋 중 하나를 골라 주인공으로 삼는다.
  const HEROES = {
    classic: [
      { id: "hanbyeol", type: "bold", name: ["해솔", "Haesol", "ヘソル"], full: ["윤해솔", "Haesol Yoon", "ユン・ヘソル"], hair: "#e6c4a6", shine: ["#fff0c4", "#c4f2e4"], eye: "#0fb49a", back: "pony", bangs: "soft", locks: "mid", ahoge: true, cat: true, outfit: ["coat", "#f1e6d4", "#ffffff", "#0fb49a"], decor: [["detective", "#d6bd98"]] },
      { id: "seoyun", type: "calm", name: ["이담", "Idam", "イダム"], full: ["서이담", "Idam Seo", "ソ・イダム"], hair: "#8b91b4", shine: ["#cbd6ff", "#ffe6b4"], eye: "#f59f12", back: "long", bangs: "hime", locks: "blunt", outfit: ["cape", "#2c304c", "#f7f6fb", "#f59f12"], decor: [["halfglasses", "#2c304c"], ["pin", "#f59f12"]] },
      { id: "yuna", type: "kind", name: ["다온", "Daon", "ダオン"], full: ["한다온", "Daon Han", "ハン・ダオン"], hair: "#d8c8b6", shine: ["#ffe6d6", "#e6d6ff"], eye: "#f24c7c", back: "wavy", bangs: "swept", locks: "curl", outfit: ["sailor", "#8a9cc0", "#fdfcff", "#f24c7c"], decor: [["beret", "#f3f0f8"], ["flower", "#f7a8c0"]] },
    ],
    horror: [
      { id: "lea", type: "bold", name: ["로완", "Rowan", "ローワン"], full: ["로완 그레이", "Rowan Gray", "ローワン・グレイ"], hair: "#8c7672", shine: ["#d09a78", "#ffc06a"], eye: "#ff7414", back: "wolf", bangs: "messy", locks: "short", outfit: ["coat", "#2b272c", "#e8e0d8", "#ff7414"], decor: [["patch"]] },
      { id: "eve", type: "calm", name: ["오딜리", "Odilie", "オディリー"], full: ["오딜리 블랑", "Odilie Blanc", "オディリー・ブラン"], hair: "#e6e2ea", shine: ["#dcc8d4", "#e88ca0"], eye: "#dc1c40", back: "long", bangs: "hime", locks: "long", sleepy: true, outfit: ["dress", "#26212c", "#f6f2f6", "#dc1c40"], decor: [["band", "#26212c"], ["ribbon", "#dc1c40"]] },
      { id: "mori", type: "kind", name: ["네티", "Nettie", "ネティ"], full: ["네티 모스", "Nettie Moss", "ネティ・モス"], hair: "#74827d", shine: ["#b0ccb0", "#e0f6a0"], eye: "#9ddb1c", back: "bob", bangs: "long", locks: "mid", outfit: ["cape", "#3a3736", "#ded9cd", "#9ddb1c"], decor: [["veil", "#3a3736"]] },
    ],
    pink: [
      { id: "mochi", type: "bold", name: ["묘미", "Myomi", "ミョミ"], full: ["묘미 슈가", "Myomi Sugar", "ミョミ・シュガー"], hair: "#ffd6e4", shine: ["#fff4d0", "#ccefff"], eye: "#ff3f8c", back: "twin", bangs: "soft", locks: "curl", cat: true, ahoge: true, outfit: ["apron", "#ffe9f1", "#ffffff", "#ff3f8c"], decor: [["ears", "#ffd6e4", "#ff9cc2"], ["ribbons", "#ff3f8c"]] },
      { id: "latte", type: "calm", name: ["라비타", "Rabita", "ラビタ"], full: ["라비타 민트", "Rabita Mint", "ラビタ・ミント"], hair: "#e0ccbb", shine: ["#fff0dc", "#ffd0dc"], eye: "#f23a5a", back: "bob", bangs: "hime", locks: "blunt", cat: true, outfit: ["dress", "#fff4ee", "#ffffff", "#f23a5a"], decor: [["bunny", "#e0ccbb", "#ffb8c6"], ["candy", "#f23a5a"]] },
      { id: "pudding", type: "kind", name: ["포멜", "Pomel", "ポメル"], full: ["포멜 커스터드", "Pomel Custard", "ポメル・カスタード"], hair: "#fff0d2", shine: ["#ffdcea", "#dccfff"], eye: "#8b53f5", back: "wavy", bangs: "swept", locks: "curl", cat: true, outfit: ["hoodie", "#fdf8ff", "#e8daff", "#8b53f5"], decor: [["puppy", "#d9b483", "#f4dcb8"], ["flower", "#b492ff"]] },
    ],
    cyber: [
      { id: "neon", type: "bold", name: ["지안", "Zian", "ジアン"], full: ["지안 볼트", "Zian Volt", "ジアン・ボルト"], hair: "#eeebf6", shine: ["#ccdcff", "#ffb8ea"], eye: "#ff1f98", back: "wolf", bangs: "messy", locks: "short", outfit: ["tech", "#1c1e34", "#f6f6fd", "#ff1f98"], decor: [["phones", "#ff1f98", "#ffffff"]] },
      { id: "arc", type: "calm", name: ["미르", "Mir", "ミル"], full: ["미르 사이퍼", "Mir Cipher", "ミル・サイファー"], hair: "#5e688c", shine: ["#86b0ee", "#9cf4ff"], eye: "#08dcf5", back: "long", bangs: "long", locks: "long", outfit: ["tech", "#121526", "#2a3150", "#08dcf5"], decor: [["screen", "#08dcf5"], ["clips", "#08dcf5"]] },
      { id: "yuki", type: "kind", name: ["루체", "Luce", "ルーチェ"], full: ["루체 와이어", "Luce Wire", "ルーチェ・ワイヤー"], hair: "#d0cae2", shine: ["#dcc8ff", "#fff6b0"], eye: "#ffce00", back: "twin", bangs: "soft", locks: "mid", outfit: ["hoodie", "#26223e", "#f6f2ff", "#ffce00"], decor: [["antenna", "#c8c0e0", "#ffce00"], ["pin", "#ffce00"]] },
    ],
    dungeon: [
      { id: "ria", type: "bold", name: ["에델린", "Edelin", "エーデリン"], full: ["에델린 바이스", "Edelin Weiss", "エーデリン・ヴァイス"], hair: "#ecdab0", shine: ["#fff6d8", "#c0daff"], eye: "#2766f2", back: "pony", bangs: "swept", locks: "mid", outfit: ["armor", "#f4f1ea", "#2c3560", "#2766f2"], decor: [["tiara", "#e8c86a", "#2766f2"]] },
      { id: "serena", type: "calm", name: ["윌로", "Willow", "ウィロー"], full: ["윌로 페이지", "Willow Page", "ウィロー・ペイジ"], hair: "#a59bc6", shine: ["#d6c8ff", "#b4f4de"], eye: "#0bbd8a", back: "wavy", bangs: "center", locks: "long", outfit: ["robe", "#292340", "#f6f2fb", "#0bbd8a"], decor: [["witch", "#292340", "#0bbd8a"]] },
      { id: "miel", type: "kind", name: ["아넬", "Anel", "アネル"], full: ["아넬 솔라", "Anel Sola", "アネル・ソラ"], hair: "#f5eee6", shine: ["#ffeccf", "#ffd0ae"], eye: "#f57512", back: "long", bangs: "hime", locks: "curl", outfit: ["robe", "#fffbf3", "#f6ead2", "#f5a04c"], decor: [["horns", "#d8c4a4"], ["flower", "#ffc89a"]] },
    ],
    pirate: [
      { id: "marie", type: "bold", name: ["베로나", "Verona", "ヴェロナ"], full: ["베로나 스톰", "Verona Storm", "ヴェロナ・ストーム"], hair: "#caa392", shine: ["#ffd4a4", "#fff0ae"], eye: "#f0322c", back: "wavy", bangs: "swept", locks: "curl", cat: true, outfit: ["naval", "#fbf6ee", "#ffffff", "#f0322c"], decor: [["tricorne", "#2c2224", "#f0322c"]] },
      { id: "coral", type: "calm", name: ["셀린", "Celine", "セリーヌ"], full: ["셀린 펄", "Celine Pearl", "セリーヌ・パール"], hair: "#c0dfda", shine: ["#e6fff6", "#ffdccf"], eye: "#ff5f4e", back: "long", bangs: "center", locks: "long", outfit: ["naval", "#1f3a56", "#f8fdfd", "#ff5f4e"], decor: [["shell", "#ff8a7a"], ["clips", "#ffffff"]] },
      { id: "isla", type: "kind", name: ["베키", "Becky", "ベッキー"], full: ["베키 앵커", "Becky Anchor", "ベッキー・アンカー"], hair: "#a88f7a", shine: ["#ecd2a8", "#b0f0ff"], eye: "#0fa6e6", back: "bob", bangs: "soft", locks: "short", low: true, outfit: ["sailor", "#1f5f86", "#ffffff", "#0fa6e6"], decor: [["bandana", "#f4f8fb", "#0fa6e6"]] },
    ],
    space: [
      { id: "nova", type: "bold", name: ["카시아", "Cassia", "カシア"], full: ["카시아 코메트", "Cassia Comet", "カシア・コメット"], hair: "#dfbca8", shine: ["#ffe0b0", "#b4d2ff"], eye: "#ff6410", back: "wolf", bangs: "messy", locks: "short", ahoge: true, outfit: ["suit", "#f8f9fd", "#e8edf7", "#ff6410"], decor: [["goggles", "#4a5268", "#ff9a5a"]] },
      { id: "luna", type: "calm", name: ["디오네", "Dione", "ディオネ"], full: ["디오네 문", "Dione Moon", "ディオネ・ムーン"], hair: "#cdd5e6", shine: ["#d0d0ff", "#c4b0ff"], eye: "#7545f7", back: "long", bangs: "hime", locks: "blunt", outfit: ["suit", "#22283f", "#f0f4fd", "#7545f7"], decor: [["antenna", "#c4ccde", "#a684ff"], ["moon", "#ffefc0"]] },
      { id: "stella", type: "kind", name: ["라이라", "Lyra", "ライラ"], full: ["라이라 스파클", "Lyra Sparkle", "ライラ・スパークル"], hair: "#f4e6ee", shine: ["#d8f6f2", "#b4f4e6"], eye: "#04c2aa", back: "twin", bangs: "soft", locks: "curl", outfit: ["suit", "#ffffff", "#eefbf9", "#04c2aa"], decor: [["star", "#ffdf6a"], ["ribbons", "#04c2aa"]] },
    ],
    dev: [
      { id: "pi", type: "bold", name: ["모카", "Mocha", "モカ"], full: ["모카 빌드", "Mocha Build", "モカ・ビルド"], hair: "#94a4ba", shine: ["#c8def4", "#ffeeae"], eye: "#f7b500", back: "pony", bangs: "messy", locks: "short", ahoge: true, outfit: ["hoodie", "#f1f3f1", "#ffffff", "#f7b500"], decor: [["cap", "#2b302d"], ["star", "#f7b500"]] },
      { id: "ruby", type: "calm", name: ["에이다", "Ada", "エイダ"], full: ["에이다 로그", "Ada Log", "エイダ・ログ"], hair: "#5c4e5a", shine: ["#b07e8c", "#ff9caa"], eye: "#f51f46", back: "bob", bangs: "hime", locks: "blunt", outfit: ["coat", "#fcfdfc", "#262b33", "#f51f46"], decor: [["glasses", "#f51f46"], ["pin", "#f51f46"]] },
      { id: "lint", type: "kind", name: ["헬렌", "Helen", "ヘレン"], full: ["헬렌 노트", "Helen Note", "ヘレン・ノート"], hair: "#d6e3d6", shine: ["#ecffe6", "#b0f5c6"], eye: "#06b656", back: "long", bangs: "soft", locks: "mid", braid: true, outfit: ["hoodie", "#222b26", "#ecf6ee", "#06b656"], decor: [["phones", "#ecf6ee", "#06b656"]] },
    ],
  };
  // 이름만 있는 참가자의 얼굴. 같은 이름이면 언제나 같은 얼굴이고, 옷은 보는 사람의 화면 스타일을 따른다.
  const WARDROBE = {
    classic: [["coat", "#efe8dc", "#ffffff"], ["sailor", "#6a7a98", "#fdfcff"], ["hoodie", "#f6f4ee", "#ffffff"], ["cape", "#3a3a4c", "#f7f6fb"], ["hoodie", "#3c4048", "#e8e8ee"]],
    horror: [["coat", "#332f34", "#ddd5cc"], ["dress", "#2c2730", "#efe9ee"], ["cape", "#39393a", "#d6d0c6"], ["dress", "#e6dfe2", "#ffffff"]],
    pink: [["apron", "#fff0f5", "#ffffff"], ["dress", "#fdf4ff", "#ffffff"], ["hoodie", "#fff8ee", "#ffffff"], ["sailor", "#ffb8d2", "#fffafc"]],
    cyber: [["tech", "#1c2036", "#f2f4fd"], ["tech", "#241a30", "#3a2c4c"], ["hoodie", "#1c2436", "#dfe6f6"], ["tech", "#e8ebf4", "#2a3048"]],
    dungeon: [["armor", "#f2eee4", "#3a3440"], ["robe", "#f8f4ea", "#efe2c8"], ["cape", "#4a4038", "#f4ecdc"], ["robe", "#30293c", "#f4eff8"]],
    pirate: [["sailor", "#2f4f6c", "#ffffff"], ["naval", "#f8f4ec", "#ffffff"], ["naval", "#2c3444", "#f8f6f0"], ["coat", "#e6d8c2", "#ffffff"]],
    space: [["suit", "#f6f8fc", "#e4eaf6"], ["suit", "#2a3048", "#eef2fc"], ["suit", "#fbf8f2", "#ffffff"], ["tech", "#e6eaf4", "#30384e"]],
    dev: [["hoodie", "#2a302c", "#e8f0ea"], ["hoodie", "#eef1ec", "#ffffff"], ["coat", "#f8faf8", "#2c323a"], ["hoodie", "#dfe3e0", "#3a423d"]],
  };
  // [머리, 가운데 빛, 끝 빛, 포인트]
  const TONES = [["#ecd0da", "#fff0d4", "#d0ecff", "#f23f86"], ["#b8c2da", "#dce6ff", "#ffe8bc", "#f59a14"], ["#c9c0dc", "#e8dcff", "#fff4b8", "#e6b400"], ["#ecdfc0", "#fff6dc", "#c8dcff", "#2f6ff0"], ["#c8dccf", "#ecfff0", "#ffd4de", "#f04870"], ["#a08c80", "#e0c8b0", "#c0f0d4", "#0fae72"], ["#6c7088", "#a8b4e0", "#ffc0d0", "#ee3a68"], ["#eeebf2", "#e0d8f4", "#ccb8ff", "#7f4cf2"], ["#d0a898", "#ffdcb8", "#b8f0ec", "#08a8b0"], ["#a8c4cc", "#dcf8f4", "#ffd8c4", "#ff6a48"], ["#c8b0c4", "#f0d8f0", "#dcf4b8", "#62b81c"], ["#cfc6b8", "#f4ead8", "#ffc8bc", "#e8432c"], ["#4e4a58", "#8a80a8", "#c8a8ff", "#9a5cff"], ["#dcb8a0", "#ffe4c0", "#ffc0e0", "#e83fae"]];
  function hash(text) { let value = 2166136261; for (const letter of String(text)) value = Math.imul(value ^ letter.codePointAt(0), 16777619) >>> 0; return value; }
  function extra(name, world = "classic") {
    let seed = hash(name);
    const pick = (list) => { seed = Math.imul(seed ^ (seed >>> 13), 1540483477) >>> 0; return list[(seed >>> 8) % list.length]; };
    const [hair, one, two, eye] = pick(TONES), bangs = pick(Object.keys(BANGS)), soft = light(eye, 0.35);
    const small = [["pin", eye], ["ribbon", eye], ["flower", soft], ["star", soft], ["clips", eye], ["candy", eye], ["moon", "#ffefc0"], ...(bangs === "long" ? [] : [["glasses", dark(eye, 0.3)], ["halfglasses", dark(eye, 0.45)]])];
    return { hair, shine: [one, two], eye, back: pick(["long", "wavy", "bob", "wolf", "twin", "pony"]), bangs, locks: pick(Object.keys(LOCKS)), ahoge: pick([true, false, false]), cat: world === "pink", outfit: [...pick(WARDROBE[world] || WARDROBE.classic), eye], decor: [...(world === "pink" ? [["ears", hair, soft]] : []), pick(small)] };
  }
  // 이야기의 인물. 스타일마다 남자 한 명과 여자들이다. 짧은 이름에 이야기의 뜻을 담았다(나기 凪 바람 없는 바다, 시오리 栞 책갈피 …). alias 는 진짜 이름이 밝혀지기 전의 이름이다. HEROES 는 스킨과 온라인 봇으로 만난다.
  const CREW = {
    classic: [
      { id: "mio", type: "calm", name: ["미오", "Mio", "ミオ"] },
      { id: "yuzu", type: "bold", name: ["유즈", "Yuzu", "ユズ"] },
      { id: "shiro", type: "calm", name: ["시로", "Shiro", "シロ"] },
      { id: "haru", type: "kind", name: ["하루", "Haru", "ハル"] },
      { id: "aoi", type: "bold", name: ["아오이", "Aoi", "アオイ"] },
      { id: "chika", type: "bold", name: ["치카", "Chika", "チカ"] },
      { id: "kotone", type: "calm", name: ["코토네", "Kotone", "コトネ"] },
      { id: "jinwoo", type: "bold", name: ["이진우", "Lee Jinwoo", "イ・ジヌ"] },
      { id: "natsu", type: "bold", name: ["나츠", "Natsu", "ナツ"] },
      { id: "misaki", type: "calm", name: ["미사키", "Misaki", "ミサキ"] },
      { id: "akari", type: "kind", name: ["아카리", "Akari", "アカリ"] },
    ],
    horror: [
      { id: "sayo", type: "calm", name: ["사요", "Sayo", "サヨ"] },
      { id: "towa", type: "bold", name: ["토와", "Towa", "トワ"] },
      { id: "shizu", type: "calm", name: ["시즈", "Shizu", "シズ"] },
      { id: "ren", type: "kind", name: ["렌", "Ren", "レン"] },
      { id: "kaya", type: "bold", name: ["카야", "Kaya", "カヤ"] },
      { id: "tsumugi", type: "kind", name: ["츠무기", "Tsumugi", "ツムギ"] },
      { id: "chiyo", type: "calm", name: ["치요", "Chiyo", "チヨ"] },
      { id: "nao", type: "bold", name: ["나오", "Nao", "ナオ"] },
      { id: "honoka", type: "calm", name: ["호노카", "Honoka", "ホノカ"] },
      { id: "mahiru", type: "kind", name: ["마히루", "Mahiru", "マヒル"] },
    ],
    pink: [
      { id: "momo", type: "bold", name: ["모모", "Momo", "モモ"] },
      { id: "sora", type: "calm", name: ["소라", "Sora", "ソラ"] },
      { id: "kurumi", type: "bold", name: ["쿠루미", "Kurumi", "クルミ"] },
      { id: "yume", type: "calm", name: ["유메", "Yume", "ユメ"] },
      { id: "hina", type: "bold", name: ["히나", "Hina", "ヒナ"] },
      { id: "anzu", type: "calm", name: ["안즈", "Anzu", "アンズ"] },
      { id: "ruru", type: "kind", name: ["루루", "Ruru", "ルル"] },
    ],
    cyber: [
      { id: "rei", type: "calm", name: ["레이", "Rei", "レイ"] },
      { id: "rin", type: "bold", name: ["린", "Rin", "リン"] },
      { id: "mei", type: "kind", name: ["메이", "Mei", "メイ"] },
      { id: "jin", type: "calm", name: ["진", "Jin", "ジン"] },
    ],
    dungeon: [
      { id: "kai", type: "bold", name: ["카이", "Kai", "カイ"] },
      { id: "suzu", type: "bold", name: ["스즈", "Suzu", "スズ"] },
      { id: "nemu", type: "calm", name: ["네무", "Nemu", "ネム"] },
      { id: "saya", type: "calm", name: ["사야", "Saya", "サヤ"] },
    ],
    pirate: [
      { id: "nagi", type: "bold", name: ["나기", "Nagi", "ナギ"], alias: ["폭풍 선장", "Captain Storm", "嵐の船長"] },
      { id: "shiori", type: "calm", name: ["시오리", "Shiori", "シオリ"] },
      { id: "hanabi", type: "bold", name: ["하나비", "Hanabi", "ハナビ"] },
    ],
    space: [
      { id: "toki", type: "calm", name: ["토키", "Toki", "トキ"] },
      { id: "nana", type: "bold", name: ["나나", "Nana", "ナナ"] },
      { id: "yuri", type: "calm", name: ["유리", "Yuri", "ユリ"] },
      { id: "kyo", type: "calm", name: ["쿄", "Kyo", "キョウ"] },
    ],
    dev: [
      { id: "shin", type: "calm", name: ["신", "Shin", "シン"] },
      { id: "aya", type: "calm", name: ["아야", "Aya", "アヤ"] },
      { id: "nene", type: "bold", name: ["네네", "Nene", "ネネ"] },
      { id: "sae", type: "calm", name: ["사에", "Sae", "サエ"] },
    ],
  };
  // 주인공마다 이야기가 다르다. [주인공, 늘 곁에 있는 사람, 또 한 친구]. 새 이야기가 아직 없는 스타일은 처음의 세 사람 가운데 한 명이 주인공이고 이야기는 같다.
  const ROUTES = { ...Object.fromEntries(Object.entries(HEROES).map(([world, three]) => [world, Object.fromEntries(three.map((hero) => [hero.id, [hero, ...three.filter((one) => one !== hero).sort((one) => one.type === (hero.type === "kind" ? "bold" : "kind") ? -1 : 1)].map((one) => one.id)]))])),
    classic: { mio: ["mio", "yuzu", "shiro"], haru: ["haru", "shiro", "mio"], aoi: ["aoi", "chika", "kotone"], natsu: ["natsu", "misaki", "akari"] },
    horror: { sayo: ["sayo", "shizu", "ren"], ren: ["ren", "sayo", "shizu"], kaya: ["kaya", "tsumugi", "chiyo"], nao: ["nao", "honoka", "mahiru"] },
    pink: { momo: ["momo", "sora", "kurumi"], yume: ["yume", "momo", "kurumi"], hina: ["hina", "anzu", "ruru"] },
    cyber: { rei: ["rei", "rin", "jin"], jin: ["jin", "rei", "rin"] },
    dungeon: { kai: ["kai", "suzu", "nemu"], saya: ["saya", "kai", "suzu"] },
    space: { toki: ["toki", "nana", "yuri"], kyo: ["kyo", "toki", "nana"] },
    dev: { shin: ["shin", "nene", "aya"], sae: ["sae", "shin", "aya"] },
    pirate: { nagi: ["nagi", "shiori", "hanabi"], shiori: ["shiori", "nagi", "hanabi"] },
  };
  const crewOf = (world, role, hero) => {
    const routes = ROUTES[world] || ROUTES.classic;
    return heroOf(world, (Object.hasOwn(routes, hero) ? routes[hero] : Object.values(routes)[0])["hfa".indexOf(role)]);
  };
  const heroOf = (world, id) => [...(CREW[world] || []), ...(HEROES[world] || HEROES.classic)].find((hero) => hero.id === id) || null;
  const byName = (name, world) => [...(CREW[world] || []), ...(HEROES[world] || HEROES.classic)].find((hero) => hero.name.includes(name)) || null;
  // 목록과 대화에 쓰는 작은 얼굴 그림의 주소. 한 번 만든 그림은 다시 만들지 않는다.
  const made = new Map();
  // 온라인 대전에서는 다른 세계의 캐릭터도 만나므로 이름만으로 찾는다. 뒤의 다섯은 주인공이 아닌 이웃이다.
  const NEIGHBORS = { 피코: "extra-coco", 클라라: "extra-lena", 팔레: "extra-mina", 헤디: "extra-eri", 메이벨: "extra-karin" };
  const IDS = new Map([...Object.entries(CREW).flatMap(([world, people]) => people.map((one) => [one.name[0], `${world}-${one.id}`])), ...Object.entries(HEROES).flatMap(([world, heroes]) => heroes.map((hero) => [hero.name[0], `${world}-${hero.id}`])), ...Object.entries(NEIGHBORS)]);
  // 봇으로 만나는 인물의 소개. habit 은 게임하는 버릇(참가자 창), mind 는 속마음(게임이 끝난 뒤). bot-engine.js 의 PLAY, bot-mind.js 와 뜻이 같아야 한다.
  const NOTES = {
    "pink-hina": { habit: ["꽃에도 빗자루에도 이름을 지어 주고, 아침마다 인사한다", "Gives names to flowers and brooms alike, and greets them every morning", "花にもほうきにも名前をつけて、毎朝あいさつする"], mind: ["이름을 불러 주면 누구든 조금은 덜 외로워진다고 믿는다", "Believes anyone feels a little less lonely once you call them by name", "名前を呼べば、誰でも少しはさびしくなくなると信じている"] },
    "pink-anzu": { habit: ["차갑게 말한 다음, 집에 가는 길에 꼭 과자를 두고 간다", "Says something cold, then always leaves sweets on your doorstep", "冷たいことを言ったあと、帰りに必ずお菓子を置いていく"], mind: ["말로는 못 해도 과자로는 거짓말을 못 한다", "Can't say it in words, and can't lie in pastry", "言葉では言えないけれど、お菓子ではうそをつけない"] },
    "pink-ruru": { habit: ["불안하면 나사를 크기대로 한 줄로 늘어놓는다", "Lines up screws by size whenever something worries her", "不安になると、ねじを大きさ順に一列に並べる"], mind: ["한 번도 다친 사람이 없다는 것이 상장보다 자랑스럽다", "Prouder of zero injuries than of any award", "けが人が一人もいないことが、どんな賞よりも自慢"] },
    "horror-nao": { habit: ["무서운 말을 하려다가 꼭 친절한 말로 끝내고, 마지막 사람이 갈 때까지 배웅한다", "Starts out scary and always ends up kind, and sees everyone off until the last one has gone", "怖いことを言おうとして必ず親切で終わり、最後の一人が帰るまで見送る"], mind: ["무서우면 소리를 지르고, 지른 다음에 바로 도와주러 간다", "Screams when scared, then goes straight to help", "怖ければ叫び、叫んだあとすぐ助けに行く"] },
    "horror-honoka": { habit: ["무서운 것을 보면 잘 만들었는지부터 살핀다. 얼굴은 늘 그대로다", "On seeing something scary, she first checks how well it's made. Her face never changes", "怖いものを見ると、まず出来ばえを調べる。表情はいつもそのまま"], mind: ["좋아하는 것은 말로 하지 않고 그림으로 그려 둔다", "Doesn't say what she likes. She draws it instead", "好きなものは口に出さず、絵に描いておく"] },
    "horror-mahiru": { habit: ["무엇을 보든 소리부터 지르고, 다 지른 다음에 제일 정확하게 설명한다", "Screams first at everything, then gives the most accurate account of it", "何を見てもまず叫び、叫び終わると誰よりも正確に説明する"], mind: ["무서운데도 도망가지 않는다. 다리가 안 움직여서가 아니라고 한다", "Scared, but never runs away. Says it isn't because her legs won't move", "怖いのに逃げない。足が動かないからではない、と言っている"] },
    "classic-natsu": { habit: ["조용해지면 못 참고 말을 걸고, 누가 말하는 동안에는 절대로 끼어들지 않는다", "Can't bear silence and always starts talking, yet never interrupts anyone who is speaking", "静かになると我慢できずに話しかけ、誰かが話している間は絶対に割り込まない"], mind: ["틀려도 웃고 다시 읽는다. 실수도 방송의 일부라고 생각한다", "Laughs and reads it again after a mistake. Thinks slips are part of the show", "まちがえても笑って読み直す。失敗も放送のうちだと思っている"] },
    "classic-misaki": { habit: ["말보다 손짓이 먼저 나오고, 아무도 못 듣는 소리를 혼자 듣는다", "Signs before she speaks, and hears sounds that no one else can", "言葉より先に手が動き、誰にも聞こえない音を一人だけ聞いている"], mind: ["도와주고도 말하지 않는다. 대신 다음에도 또 도와준다", "Helps and never mentions it. Then quietly does it again", "助けても言わない。その代わり、次もまた助ける"] },
    "classic-akari": { habit: ["잘 울지만, 울면서도 표를 만들고 숫자를 끝까지 센다", "Cries easily, yet keeps making charts and counting through the tears", "よく泣くけれど、泣きながらも表を作り、最後まで数える"], mind: ["울고 나면 밥을 잘 먹는다. 우는 것을 창피해하지 않는다", "Eats well after a good cry, and isn't ashamed of crying", "泣いたあとはよく食べる。泣くことを恥ずかしがらない"] },
    "classic-jinwoo": { habit: ["배고프면 먹고 졸리면 눕는다. 큰 거짓말을 할 때마다 넥타이를 쥔다", "Eats when hungry, lies down when sleepy, and grips his necktie with every big lie", "お腹がすけば食べ、眠ければ横になる。大きなうそをつくたびにネクタイを握る"], mind: ["모두가 자기 말을 믿어 주는 순간이 딸기잼만큼 좋다", "Loves the moment everyone believes him as much as he loves strawberry jam", "みんなが自分の話を信じる瞬間が、いちごジャムと同じくらい好き"] },
    "horror-kaya": { habit: ["사건이 나면 맨 먼저 달려가고, 돌아올 때는 사람 수를 센다", "First to run when something happens, and counts heads on the way back", "何か起きると一番に走り、帰りには人数を数える"], mind: ["자기 몸부터 챙겨야 남도 구할 수 있다는 것을 안다", "Knows you have to look after yourself before you can save anyone", "まず自分の体を守らないと、人も助けられないと知っている"] },
    "horror-tsumugi": { habit: ["누구 옷인지, 언제 해졌는지 옷만 보고도 안다", "Knows whose clothes they are, and when they wore thin, at a glance", "誰の服で、いつほつれたか、見ただけでわかる"], mind: ["느려도 끝까지 뜨면 언젠가 목도리가 된다고 믿는다", "Believes that slow stitches still become a scarf in the end", "遅くても編み続ければ、いつかマフラーになると信じている"] },
    "horror-chiyo": { habit: ["누가 다치면 농담부터 하고, 손은 이미 움직이고 있다", "Jokes first when someone is hurt, with both hands already at work", "誰かがけがをするとまず冗談を言い、手はもう動いている"], mind: ["못 구한 사람의 이름을 숨기지 않고, 해마다 꽃을 놓는다", "Never hides the names of those she couldn't save, and lays flowers every year", "救えなかった人の名前を隠さず、毎年花を供える"] },
    "classic-aoi": { habit: ["만나는 사람마다 이름을 부르고, 온 동네를 한 바퀴씩 돈다", "Greets everyone by name, and makes a full round of the town", "会う人みんなの名前を呼び、町をぐるりと一周する"], mind: ["힘들면 힘들다고 말하고, 하룻밤 자면 다시 웃는다", "Says so when it's hard, and smiles again after a night's sleep", "つらいときはつらいと言い、一晩寝ればまた笑う"] },
    "classic-chika": { habit: ["사람이 모이면 먹을 것부터 챙기고, 혼자 가겠다는 사람을 꼭 따라간다", "Feeds any crowd first, and always follows whoever says they'll go alone", "人が集まるとまず食べ物を配り、一人で行くと言う人には必ずついていく"], mind: ["새벽 네 시에 일어나서 모두의 아침을 굽는 것이 제일 좋다", "Loves nothing more than baking everyone's breakfast at four in the morning", "朝四時に起きて、みんなの朝ごはんを焼くのが一番好き"] },
    "classic-kotone": { habit: ["말하기 전에 오래 보고, 본 것만 짧게 말한다", "Looks for a long time before speaking, and says only what was seen", "話す前に長く見て、見たことだけを短く言う"], mind: ["혼자 있는 시간도, 셋이서 먹는 빵도 똑같이 좋아한다", "Likes time alone just as much as bread shared by three", "一人の時間も、三人で食べるパンも、同じくらい好き"] },
    "classic-mio": { habit: ["확실해질 때까지 같은 기록을 다시 보고, 문은 세 번 확인한다", "Rereads the same records until certain, and checks every lock three times", "確信できるまで同じ記録を見直し、鍵は三回たしかめる"], mind: ["한 번 확인하지 않은 밤에 사람을 잃었다", "Lost someone on the one night she did not check", "一度だけたしかめなかった夜に、人を失った"] },
    "horror-shizu": { habit: ["시각과 사람 수를 세고, 사람이 많은 곳은 피한다", "Counts hours and people, and avoids crowds", "時刻と人数を数え、人の多い所を避ける"], mind: ["울면 진짜가 될까 봐 울지 않는다", "Won't cry, because crying would make it real", "泣いたら本当になりそうで、泣かない"] },
    "space-nana": { habit: ["쉬지 않고 말을 걸고, 불이 꺼지면 노래를 부른다", "Never stops talking, and sings when the lights go out", "休まず話しかけ、明かりが消えると歌う"], mind: ["조용해지면 그날의 소리가 들린다", "In silence, she hears the sounds of that day", "静かになると、あの日の音が聞こえる"] },
    "space-stella": { habit: ["사람 많은 곳으로 가고, 말을 걸어 주면 힘이 난다", "Goes where people are, and lights up when spoken to", "人の多い所へ行き、話しかけられると元気になる"], mind: ["보는 사람이 없으면 사라질 것 같다", "Feels she would vanish with no one watching", "見る人がいないと消えてしまいそう"] },
    "cyber-rei": { habit: ["한 일을 팔에 적고, 적힌 것만 믿는다", "Writes everything on her arm and trusts only what is written", "したことを腕に書き、書いてあることだけを信じる"], mind: ["어젯밤 자기가 무엇을 했는지 모른다", "Does not know what she did last night", "昨夜、自分が何をしたのか知らない"] },
    "cyber-arc": { habit: ["사건 사이의 시간을 재고, 여럿의 의견에 흔들리지 않는다", "Times the gaps between cases, unmoved by the crowd", "事件の間隔を測り、多数の意見に流されない"], mind: ["자기 감정의 이름을 모른다", "Doesn't know the names of his own feelings", "自分の感情の名前を知らない"] },
    "extra-lena": { habit: ["정비소를 정해진 시간에 돌고, 앞뒤가 맞는 말만 믿는다", "Rounds the garage on schedule, trusts only what adds up", "整備所を決まった時間に回り、つじつまの合う話だけ信じる"], mind: ["정해진 대로가 아니면 숨이 막힌다", "Can't breathe when things go off plan", "決まりどおりでないと息が詰まる"] },
    "dev-shin": { habit: ["모르는 말이 나오면 고개부터 끄덕이고, 다수의 의견을 따른다", "Nods at words he doesn't know, and goes with the crowd", "知らない言葉が出るととりあえずうなずき、多数の意見に従う"], mind: ["모른다고 말할 때를 놓쳤다", "Missed the moment to say “I don't know”", "「わかりません」と言う時を逃した"] },
    "dev-lint": { habit: ["식당을 드나들며 사람들 곁을 챙긴다", "In and out of the diner, looking after everyone", "食堂に出入りしながらみんなの世話をする"], mind: ["남을 챙기느라 자기를 잊는다", "Forgets herself while caring for others", "人の世話ばかりで自分を忘れる"] },
    "cyber-rin": { habit: ["위험한 곳에 먼저 달려가고, 힘들다는 말은 하지 않는다", "First to run into danger, never says it is hard", "危ない所へ真っ先に走り、つらいとは言わない"], mind: ["쓸모없어지면 버려진다고 믿는다", "Believes she will be left behind once she is not useful", "役に立たなくなったら捨てられると思っている"] },
    "cyber-neon": { habit: ["가만있지 못하고, 전기가 끊기면 제일 먼저 뛰어간다", "Can't sit still, first to run when the power goes", "じっとしていられず、停電すると真っ先に走る"], mind: ["생각보다 손이 먼저 나간다", "Hands move before the thought does", "考えるより先に手が出る"] },
    "dev-sae": { habit: ["사람 말보다 기록을 믿고, 남과 거리를 둔다", "Trusts records over people, and keeps a distance", "人の言葉より記録を信じ、距離を置く"], mind: ["믿었다가 당한 뒤로 혼자 밥을 먹는다", "Has eaten alone ever since trust was betrayed", "信じて裏切られてから、一人でご飯を食べている"] },
    "dev-ruby": { habit: ["투표를 가장 늦게 정하고, 틀리면 더 신중해진다", "Last to decide a vote, and warier after a mistake", "投票を決めるのが一番遅く、外すとさらに慎重になる"], mind: ["하나라도 틀리면 전부 틀린 것 같다", "One mistake feels like everything is wrong", "一つ間違えると全部間違いに思える"] },
    "dungeon-suzu": { habit: ["도움을 받으면 꼭 값을 치르고, 하루에 한 번 동전을 센다", "Always pays for help, and counts her coins once a day", "助けられたら必ず代金を払い、一日一度硬貨を数える"], mind: ["값을 못 하면 버려진다고 믿는다", "Believes she will be left behind if she is not worth the price", "値打ちがなければ捨てられると思っている"] },
    "dungeon-ria": { habit: ["사건이 난 곳으로 달려가고, 마피아가 와도 버틴다", "Runs to the scene, and stands her ground against the mafia", "事件の場所へ走り、マフィアが来ても踏みとどまる"], mind: ["모두를 구하지 못하면 자기를 용서하지 못한다", "Can't forgive herself unless everyone is saved", "全員を救えないと自分を許せない"] },
    "classic-shiro": { habit: ["멈추지 않고 돌아다니며, 여럿이 모인 곳은 피한다", "Never stops moving, and stays away from crowds", "止まらずに走り回り、人の集まる所は避ける"], mind: ["멈추면 생각이 따라와서 집에 가지 못한다", "Can't go home, because thoughts catch up when she stops", "止まると考えが追いついてくるので、家に帰れない"] },
    "classic-haru": { habit: ["모두에게 먼저 인사하고, 누가 언제 다녀갔는지 다 기억한다", "Greets everyone first, and remembers who came by and when", "誰にでも先に挨拶し、誰がいつ来たか全部覚えている"], mind: ["웃는 연습을 하지만, 아무도 자기를 보지 않는다고 믿는다", "Practices smiling, but believes no one ever sees him", "笑う練習をしているが、誰も自分を見ていないと思っている"] },
    "classic-yuzu": { habit: ["인사보다 “죄송합니다”가 먼저 나오고, 칭찬받으려고 핏자국부터 쫓는다", "Says sorry before hello, and chases bloodstains to be praised", "挨拶より先に「すみません」が出て、ほめられたくて血の跡を追う"], mind: ["칭찬받지 못하면 쓸모없는 사람 같다", "Feels useless without praise", "ほめられないと、自分には価値がない気がする"] },
    "space-toki": { habit: ["시각을 초까지 재고, 인사는 하지 않는다", "Counts time to the second, and never says hello", "時刻を秒まで測り、挨拶はしない"], mind: ["어차피 다들 잊을 거라고 생각한다", "Believes everyone will forget anyway", "どうせみんな忘れると思っている"] },
    "space-luna": { habit: ["오래 멈춰 있다가 느릿하게 움직인다", "Stays still for long, then drifts along slowly", "長く止まっていて、ゆっくり動く"], mind: ["꿈과 지금이 자주 섞인다", "Dreams and the present often blur", "夢と今がよく混ざる"] },
    "pink-momo": { habit: ["사람이 모인 곳으로 달려가고, 답이 늦으면 안절부절못한다", "Runs to wherever people gather, restless when replies are slow", "人の集まる所へ走り、返事が遅いとそわそわする"], mind: ["모두가 좋아해 주지 않으면 안 된다고 믿는다", "Believes everyone has to like her", "みんなに好かれなきゃいけないと思っている"] },
    "pink-mochi": { habit: ["속상한 일이 생기면 식당으로 가서 더 크게 웃는다", "When upset, goes to the diner and laughs louder", "つらいことがあると食堂へ行って、もっと大きく笑う"], mind: ["슬플수록 더 크게 웃는다", "Laughs louder the sadder she gets", "悲しいほど大きく笑う"] },
    "dungeon-nemu": { habit: ["졸린 얼굴로 다 보고 있고, 이름을 자꾸 틀리게 부른다", "Watches everything with sleepy eyes, and keeps getting names wrong", "眠そうな顔で全部見ていて、名前をいつも間違える"], mind: ["잊은 척하면 덜 아프다고 믿는다", "Believes it hurts less if she pretends to forget", "忘れたふりをすれば、痛みが減ると思っている"] },
    "dungeon-serena": { habit: ["모두의 기록을 외우고, 혼자 있으려 한다", "Memorises everyone's records and keeps to herself", "全員の記録を覚え、一人でいようとする"], mind: ["아무것도 잊지 못한다", "Cannot forget anything", "何も忘れられない"] },
    "dungeon-kai": { habit: ["본 것은 전부 지도에 그리고, 남의 짐까지 들려고 한다", "Draws everything on the map, and tries to carry everyone's bags", "見たものを全部地図に描き、人の荷物まで持とうとする"], mind: ["“괜찮아요”가 아픔보다 먼저 나온다", "Says “I'm fine” before it even hurts", "痛くなる前に「大丈夫です」が出る"] },
    "dungeon-miel": { habit: ["교회에서 기도하고, 누가 다치면 자기 탓을 한다", "Prays in the church, blames herself when someone is hurt", "教会で祈り、誰かが傷つくと自分を責める"], mind: ["좋은 일은 신의 덕, 나쁜 일은 내 탓이라 여긴다", "Good things are God's doing, bad things are her fault", "良いことは神のおかげ、悪いことは自分のせいだと思う"] },
    "pink-kurumi": { habit: ["본 것을 날짜까지 적어 두고, 쉽게 자리를 뜨지 않는다", "Notes everything with a date, and is slow to leave a place", "見たものを日付まで書きとめ、なかなかその場を離れない"], mind: ["버리면 없던 일이 될까 봐 아무것도 못 버린다", "Keeps everything, afraid that what is thrown away never happened", "捨てたらなかったことになりそうで、何も捨てられない"] },
    "pink-latte": { habit: ["가까이 가면 피하고, 의심받으면 크게 흔들린다", "Pulls away when you get close, badly shaken when accused", "近づくと離れ、疑われると大きく揺れる"], mind: ["가까워지면 먼저 밀어낸다", "Pushes people away before they get close", "近づくと先に突き放す"] },
    "pink-sora": { habit: ["부탁을 손등에 적고, 부르면 어디든 달려간다", "Writes favors on his hand and runs wherever he is called", "頼まれごとを手の甲に書き、呼ばれるとどこへでも走る"], mind: ["싫다는 말을 못 한다", "Cannot bring himself to say no", "いやだと言えない"] },
    "pink-pudding": { habit: ["늘 누군가를 따라다니고, 혼자 남으면 무너진다", "Always follows someone, falls apart when left alone", "いつも誰かについて行き、一人になると崩れる"], mind: ["혼자 남으면 숨이 가빠진다", "Gets short of breath when left alone", "一人になると息が苦しくなる"] },
    "horror-sayo": { habit: ["대답이 없어도 모두에게 인사하고, 사람들 곁을 맴돈다", "Greets everyone even without a reply, and stays near people", "返事がなくても全員に挨拶し、人のそばを離れない"], mind: ["대답을 못 받는 일에 익숙한 척한다", "Pretends to be used to getting no answer", "返事をもらえないことに、慣れたふりをする"] },
    "dev-nene": { habit: ["칭찬이 먼저 나오고, 아무도 없어도 방송하듯 말한다", "Praises first, and talks as if streaming even when alone", "まず褒め、誰もいなくても配信のように話す"], mind: ["봐 주는 사람이 한 명은 있어야 버틴다", "Needs at least one person watching to keep going", "見てくれる人が一人いないと、もたない"] },
    "dev-pi": { habit: ["맞힐수록 더 몰아붙이고, 한 번 막히면 크게 꺾인다", "Pushes harder with every hit, crashes hard when stopped", "当たるほど攻め、一度止まると大きく折れる"], mind: ["다 타 버렸는데 멈추지 못한다", "Burnt out, yet can't stop", "燃え尽きたのに止まれない"] },
    "extra-mina": { habit: ["본 것을 잘 기억하지만 거의 말하지 않는다", "Remembers what she sees but hardly speaks", "見たものはよく覚えるが、ほとんど話さない"], mind: ["말이 목에서 멈춘다", "Words stop in her throat", "言葉がのどで止まる"] },
    "pirate-shiori": { habit: ["기록을 하나도 빠뜨리지 않고, 틀린 투표를 오래 후회한다", "Misses no record, and regrets a wrong vote for long", "記録を一つも漏らさず、外した投票を長く悔やむ"], mind: ["지난 잘못을 매일 밤 다시 쓴다", "Rewrites old mistakes every night", "過去の過ちを毎晩書き直す"] },
    "pirate-nagi": { habit: ["큰소리치며 앞장서지만, 불이 꺼지면 등불부터 찾는다", "Talks big and leads, but looks for a lamp when it's dark", "大口をたたいて先頭に立つが、暗くなるとまず灯りを探す"], mind: ["진짜 나를 알면 다들 떠날 것 같다", "Fears everyone would leave if they knew the real him", "本当の自分を知られたらみんな離れていく気がする"] },
    "pirate-hanabi": { habit: ["조용하면 못 견디고, 헤어질 때 꼭 ‘또 봐’를 말하게 한다", "Can't bear silence, always makes you say 'see you'", "静かだと耐えられず、別れ際に必ず「またね」と言わせる"], mind: ["조용하면 버려진 것 같다", "Silence feels like being abandoned", "静かだと捨てられた気がする"] },
    "space-kyo": { habit: ["한곳을 오래 지키고, 누구의 말도 쉽게 믿지 않는다", "Guards one spot for long, and trusts no one's word easily", "一つの場所を長く守り、誰の言葉も簡単には信じない"], mind: ["지키지 못할까 봐 잠을 자지 않는다", "Won't sleep, for fear of failing to protect", "守れないのが怖くて眠らない"] },
    "space-nova": { habit: ["쉬지 않고 돌아다니고, 남이 모는 버스를 무서워한다", "Never rests, and fears a bus driven by someone else", "休まず動き回り、人が運転するバスを怖がる"], mind: ["멈추면 사고 난 날이 떠오른다", "Stopping brings back the day of the crash", "止まると事故の日を思い出す"] },
    "cyber-mei": { habit: ["모두에게 괜찮냐고 묻고, 다친 사람 곁에 남는다", "Asks everyone if they are okay and stays with the hurt", "みんなに大丈夫かと聞き、傷ついた人のそばに残る"], mind: ["자기가 괜찮은지는 생각해 본 적이 없다", "Has never asked herself if she is okay", "自分が大丈夫かどうかは、考えたことがない"] },
    "cyber-yuki": { habit: ["정비소에 숨어 있고, 여럿이 가리키면 따라간다", "Hides in the garage, follows when the crowd points", "整備所に隠れていて、みんなが指すと従う"], mind: ["어제 한 말을 밤새 되짚는다", "Goes over yesterday's words all night", "昨日言ったことを一晩中思い返す"] },
    "extra-eri": { habit: ["단서 하나로 결론을 내리고, 남의 말은 잘 안 듣는다", "Decides on one clue and rarely listens", "手がかり一つで結論を出し、人の話はあまり聞かない"], mind: ["우연에서도 줄거리를 찾는다", "Finds a plot even in coincidence", "偶然にも筋書きを見つける"] },
    "extra-karin": { habit: ["말이 끊기면 불안해하고, 위험을 크게 본다", "Uneasy when talk stops, sees danger as bigger than it is", "話が途切れると不安になり、危険を大きく見る"], mind: ["조용해지면 나쁜 일이 떠오른다", "Bad things come to mind when it's quiet", "静かになると悪いことが浮かぶ"] },
    "horror-towa": { habit: ["한곳에 오래 머물지 않고 버스로 계속 옮겨 다닌다", "Never stays long in one place, always taking the next bus", "一つの所に長くとどまらず、バスで動き続ける"], mind: ["버려지기 전에 먼저 떠난다", "Leaves first, before anyone can leave her", "捨てられる前に、先に去る"] },
    "classic-hanbyeol": { habit: ["핏자국을 쫓아다니고, 틀려도 금방 또 의심한다", "Chases bloodstains, and soon suspects again even when wrong", "血の跡を追い、外してもすぐまた疑う"], mind: ["사건이 끝나기 전에는 잠들지 못한다", "Can't sleep until the case is closed", "事件が終わるまで眠れない"] },
    "classic-seoyun": { habit: ["확실해질 때까지 같은 기록을 다시 본다", "Rereads the same records until certain", "確信できるまで同じ記録を見直す"], mind: ["확인을 멈추지 못한다", "Cannot stop checking", "確認をやめられない"] },
    "classic-yuna": { habit: ["말없이 곁에 있어 주고, 여럿의 의견을 따른다", "Stays quietly beside people and goes with the group", "黙ってそばにいて、みんなの意見に合わせる"], mind: ["남의 말만 듣다 자기 말을 잃었다", "Listened to others until her own words were gone", "人の話ばかり聞いて自分の言葉をなくした"] },
    "horror-lea": { habit: ["위험한 곳에 먼저 들어가고, 마피아가 와도 도망치지 않는다", "First into danger, won't run from the mafia", "危ない場所に先に入り、マフィアが来ても逃げない"], mind: ["혼자 살아남은 일을 갚으려 한다", "Trying to repay being the only survivor", "一人だけ生き残ったことを償おうとする"] },
    "horror-eve": { habit: ["교회에 혼자 머물고, 무슨 일에도 잘 놀라지 않는다", "Stays alone in the church, hardly ever startled", "教会に一人でいて、何があってもあまり驚かない"], mind: ["자기를 멀리서 보는 느낌이 든다", "Feels like watching herself from far away", "自分を遠くから見ている感じがする"] },
    "horror-mori": { habit: ["전력 관리소의 불을 지키고, 마피아를 가장 먼저 알아챈다", "Guards the lights, first to sense the mafia", "発電所の明かりを守り、マフィアに一番早く気づく"], mind: ["갑자기 숨이 막히는 때가 있다", "Sometimes her breath suddenly stops", "急に息が詰まることがある"] },
    "pirate-marie": { habit: ["사건이 난 곳으로 먼저 뛰어들고, 다수의 의견을 거스른다", "First to jump into a scene, and goes against the crowd", "事件の場所へ真っ先に飛び込み、多数の意見に逆らう"], mind: ["멈춰 서면 무서워져서 계속 달린다", "Keeps running, because stopping is frightening", "立ち止まると怖くなるので走り続ける"] },
    "pirate-coral": { habit: ["시각이 맞는지 따지고, 혼자 오래 지켜본다", "Checks whether the times fit, and watches alone for long", "時刻が合うかを調べ、一人で長く見守る"], mind: ["기분을 물으면 날씨로 답한다", "Asked how she feels, she answers with the weather", "気分を聞かれると天気で答える"] },
    "pirate-isla": { habit: ["정비소를 돌며 빠진 것이 없는지 되풀이해 살핀다", "Goes around the garage, checking again and again for anything missing", "整備所を回り、抜けがないか何度も見る"], mind: ["할 일이 없으면 불안해서 일을 만든다", "Uneasy without a task, so she makes one up", "やることがないと不安で、仕事を作ってしまう"] },
    "horror-ren": { habit: ["누군가의 곁에 조용히 있고, 아는 것도 한 박자 늦게 말한다", "Stays quietly beside someone, and tells what he knows a beat late", "誰かのそばに静かにいて、知っていることも一拍遅れて言う"], mind: ["말하면 끝나 버릴 일을 혼자 안고 있다", "Carries alone something that would end if he said it", "言えば終わってしまうことを、一人で抱えている"] },
    "pink-yume": { habit: ["사람 많은 곳에서 손을 흔들고, 이름을 불러 주면 힘이 난다", "Waves where people gather, and lights up when her name is called", "人の多い所で手を振り、名前を呼ばれると元気になる"], mind: ["박수가 멎는 순간을 제일 무서워한다", "Fears the moment the applause stops most of all", "拍手がやむ瞬間がいちばん怖い"] },
    "cyber-jin": { habit: ["말없이 시각을 맞추고, 아는 것은 다 말하지 않는다", "Matches the times in silence, and never tells all he knows", "黙って時刻を合わせ、知っていることを全部は言わない"], mind: ["떠난 사람들의 이름을 혼자 외운다", "Recites the names of the gone, alone", "いなくなった人たちの名前を一人で覚えている"] },
    "dungeon-saya": { habit: ["곁에 있는 사람을 지키고, 모두가 좋아할 말을 고른다", "Guards whoever is near, and picks the words everyone will like", "そばにいる人を守り、みんなが喜ぶ言葉を選ぶ"], mind: ["완벽하지 않으면 자기가 누군지 모른다", "Not perfect, she would not know who she is", "完璧でないと、自分が誰なのかわからない"] },
    "space-yuri": { habit: ["다친 사람이 없는지 살피고, 모두의 곁을 돈다", "Checks that no one is hurt, and stays near everyone", "けが人がいないか見て、みんなのそばを回る"], mind: ["남은 살피면서 자기는 보지 않는다", "Looks after others, but never at herself", "人のことは見るのに、自分のことは見ない"] },
    "dev-aya": { habit: ["할 말을 여러 번 고치느라 늦고, 투표는 끝까지 고민한다", "Late to speak from too much editing, and agonizes over every vote", "言葉を何度も直して遅くなり、投票は最後まで悩む"], mind: ["고치지 않은 말은 부끄러워서 못 보낸다", "Too ashamed to send words she hasn't fixed", "直していない言葉は、恥ずかしくて送れない"] },
    "extra-coco": { habit: ["잘 나서지 않고, 자기 의견을 농담처럼 말한다", "Rarely steps up, and says her opinion like a joke", "あまり前に出ず、自分の意見を冗談みたいに言う"], mind: ["거절당할까 봐 먼저 자기를 깎는다", "Puts herself down before others can", "断られる前に自分を下げる"] },
  };
  const WORLD_OF = {
    classic: ["기본 이야기의 인물", "From the Classic story", "基本の物語の人物"], horror: ["잔혹한 호러 이야기의 인물", "From the Horror story", "ホラーの物語の人物"], pink: ["핑크핑크 이야기의 인물", "From the Pink Pink story", "ピンクピンクの物語の人物"],
    cyber: ["사이버펑크 이야기의 인물", "From the Cyberpunk story", "サイバーパンクの物語の人物"], dungeon: ["던전 판타지 이야기의 인물", "From the Dungeon story", "ダンジョンの物語の人物"], pirate: ["해적 모험 이야기의 인물", "From the Pirate story", "海賊の物語の人物"],
    space: ["우주선 이야기의 인물", "From the Spaceship story", "宇宙船の物語の人物"], dev: ["개발자 터미널 이야기의 인물", "From the Dev Terminal story", "開発者の物語の人物"], extra: ["강남구 이웃", "A Gangnam neighbor", "江南区の隣人"],
  };
  // 이름으로 찾은 봇의 소개. lang 은 ko·en·ja.
  function note(name, lang = "ko") {
    const id = IDS.get(name), own = NOTES[id], at = Math.max(0, ["ko", "en", "ja"].indexOf(lang));
    return own ? { world: id.split("-")[0], from: WORLD_OF[id.split("-")[0]][at], habit: own.habit[at], mind: own.mind[at] } : null;
  }
  // 새 그림이 있는 사람이면 그 그림을 가리킨다. live 에 그대로 넘길 수 있다.
  const painting = (name) => { const id = IDS.get(name); return ART[id] ? { world: id.split("-")[0], id: id.split("-")[1] } : null; };
  // 이야기의 조연과 안내역. 여러 이야기에 함께 나오는 사람은 그림 하나를 같이 쓴다. 이야기 속 이름표가 달라도 얼굴은 같다.
  const SAME_FACE = { "classic-mourner": "sister", "classic-clerk": "haru" };
  const side = (world, key) => { const id = SAME_FACE[`${world}-${key}`] || key; return ART[`${world}-${id}`] ? { world, id } : null; };
  const sideFace = (world, key) => { const found = side(world, key); return found ? `${ART_FOLDER}face/${world}-${found.id}.webp` : ""; };
  // 보스가 사람들 사이에 섞여 말을 걸 때
  const SIDE_BOSS = { "classic-hp": 18 };
  const sideBoss = (world, key) => { const stage = SIDE_BOSS[`${world}-${key}`]; return stage && BOSSES.has(`${world}-${stage}`) ? stage : 0; };
  function portrait(name, world = "classic", mood = "normal") {
    const id = IDS.get(name), art = ART[id], pose = (POSES[mood] || []).map((one) => `${id}-${one}`).find((one) => ART[one]);
    if (pose) return `${ART_FOLDER}face/${pose}.webp`;
    if (art) { const part = moodArt(art, mood); return `${ART_FOLDER}face/${id}${part && ["happy", "worry", "firm"].includes(part) ? `-${part}` : ""}.webp`; }
    const key = `${world}/${mood}/${name}`;
    if (!made.has(key)) made.set(key, URL.createObjectURL(new Blob([draw(byName(name, world) || extra(name, world), { mood, crop: "face" })], { type: "image/svg+xml" })));
    return made.get(key);
  }
  // 그림이 있는 보스. 없는 보스는 예전 그림을 그대로 쓴다. (studio/draw/bossart.py 가 고친다)
  const BOSSES = new Set([/*보스 시작*/"classic-12", "classic-14", "classic-18", "classic-20", "classic-26", "classic-27", "classic-4", "classic-8", "cyber-12", "cyber-14", "cyber-18", "cyber-20", "cyber-4", "cyber-8", "dev-12", "dev-14", "dev-18", "dev-20", "dev-4", "dev-8", "dungeon-12", "dungeon-14", "dungeon-18", "dungeon-20", "dungeon-4", "dungeon-8", "horror-12", "horror-14", "horror-18", "horror-20", "horror-27", "horror-4", "horror-8", "pink-12", "pink-14", "pink-18", "pink-20", "pink-27", "pink-4", "pink-8", "pirate-12", "pirate-14", "pirate-18", "pirate-20", "pirate-4", "pirate-8", "space-12", "space-14", "space-18", "space-20", "space-4", "space-8",/*보스 끝*/]);
  // 얼굴이 그림 가운데에 있는 보스는 대화할 때 조금 올려서, 얼굴이 글상자에 가리지 않게 한다. [그림에서 보여 줄 높이 %]
  const BOSS_LOW = { "classic-4": 34, "classic-8": 26, "pirate-4": 24, "pirate-12": 20 };
  const boss = (world, stage, small = false) => BOSSES.has(`${world}-${stage}`) ? `./assets/boss/${small ? "face/" : ""}${world}-${stage}.webp` : `./assets/themes/${world}-${stage}.svg`;
  const api = { HEROES, CREW, ROUTES, BOSS_LOW, crewOf, ART, IDS, BOSSES, boss, draw, face, extra, heroOf, byName, painting, side, sideFace, sideBoss, portrait, note, NOTES, live, moods: Object.keys(BROWS) };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CAST = api;
}(typeof globalThis === "undefined" ? this : globalThis));
