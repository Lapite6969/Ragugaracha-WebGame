"use strict";

// 파는 스킨. 모두 모습만 바뀌고 능력에는 영향이 없다. 뽑기가 아니라 고른 것을 그대로 받는다.
// 서버와 화면이 함께 쓴다. 값은 늘 서버가 다시 셈한다.
(function attach(root) {
  const WORLDS = Object.freeze({ classic: "클래식", horror: "호러", pink: "핑크핑크", cyber: "사이버펑크", dungeon: "던전", pirate: "해적", space: "우주", dev: "개발자" });
  // 스타일마다 고를 수 있는 캐릭터(assets/cast 의 그림 이름)
  const PEOPLE = Object.freeze({
    classic: ["classic-hanbyeol", "classic-seoyun"], horror: ["horror-lea", "horror-eve", "horror-mori"], pink: ["pink-mochi", "pink-latte", "pink-pudding"],
    cyber: ["cyber-neon", "cyber-arc", "cyber-yuki"], dungeon: ["dungeon-ria", "dungeon-serena", "dungeon-miel"], pirate: ["pirate-marie", "pirate-coral", "pirate-isla"],
    space: ["space-nova", "space-luna", "space-stella"], dev: ["dev-pi", "dev-ruby", "dev-lint"],
  });
  // 스킨으로만 볼 수 있는 의상. 그림이 완성된 것만 적는다.
  const DRESSES = Object.freeze({/*의상 시작*//*의상 끝*/});
  const PRICE = Object.freeze({ plate: 3_000, who: 5_900, fx: 9_900, dress: 14_900, all: 100_000 });
  const KINDS = Object.freeze({ plate: "이름표", who: "캐릭터", fx: "연출", dress: "전용 의상", set: "묶음", all: "전체 소장" });

  const worldOf = (id) => String(id).split("-")[1];
  const pictureOf = (id) => String(id).split("-").slice(1).join("-");
  const partsOf = (world) => [`plate-${world}`, ...PEOPLE[world].map((person) => `who-${person}`), `fx-${world}`, ...(DRESSES[world] || []).map((dress) => `dress-${dress}`)];
  const singles = () => Object.keys(WORLDS).flatMap(partsOf);
  // 물건 하나를 사면 받는 낱개들. 없는 물건이면 빈 배열이다.
  function contains(id) {
    if (id === "all-all") return singles();
    const world = worldOf(id);
    if (!Object.hasOwn(WORLDS, world)) return [];
    if (id === `set-${world}`) return partsOf(world);
    return partsOf(world).includes(id) ? [id] : [];
  }
  const kindOf = (id) => String(id).split("-")[0];
  const worthOf = (ids) => ids.reduce((sum, id) => sum + PRICE[kindOf(id)], 0);
  // 묶음에 이미 가진 것이 있으면 그만큼 값을 뺀다. 다 가졌으면 0이다. full 은 따로 살 때의 값.
  function quote(id, owned = []) {
    const parts = contains(id), left = parts.filter((part) => !owned.includes(part));
    if (!left.length) return { price: 0, full: worthOf(parts), left };
    if (parts.length === 1) return { price: PRICE[kindOf(id)], full: PRICE[kindOf(id)], left };
    // 테마 묶음은 따로 살 때보다 20% 싸다. 천 원 단위로 맞춘 뒤 100원을 뺀다.
    const whole = id === "all-all" ? PRICE.all : Math.round(worthOf(parts) * .8 / 1_000) * 1_000 - 100;
    const share = whole * worthOf(left) / worthOf(parts);
    return { price: Math.max(PRICE.plate, Math.round(share / 100) * 100), full: worthOf(left), left };
  }
  const items = () => ["all-all", ...Object.keys(WORLDS).flatMap((world) => [`set-${world}`, ...partsOf(world)])];
  // 한 번에 하나씩 쓰는 자리. 의상은 캐릭터 자리에 들어간다.
  const SLOTS = Object.freeze({ plate: "plate", fx: "fx", who: "who", dress: "who" });

  const api = { WORLDS, PEOPLE, DRESSES, PRICE, KINDS, SLOTS, items, contains, partsOf, quote, kindOf, worldOf, pictureOf, worthOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SKINS = api;
}(typeof globalThis === "undefined" ? this : globalThis));
