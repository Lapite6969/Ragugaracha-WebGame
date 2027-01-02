"use strict";

// 파는 스킨. 모두 모습만 바뀌고 능력에는 영향이 없다. 뽑기가 아니라 고른 것을 그대로 받는다.
// 서버와 화면이 함께 쓴다. 값은 늘 서버가 다시 셈한다.
(function attach(root) {
  const WORLDS = Object.freeze({ classic: "클래식", horror: "호러", pink: "핑크핑크", cyber: "사이버펑크", dungeon: "던전", pirate: "해적", space: "우주", dev: "개발자" });
  // 스타일마다 고를 수 있는 캐릭터(assets/cast 의 그림 이름)
  const PEOPLE = Object.freeze({
    classic: ["classic-mio", "classic-yuzu", "classic-shiro", "classic-haru", "classic-aoi", "classic-chika", "classic-kotone", "classic-jinwoo", "classic-natsu", "classic-misaki", "classic-akari"], horror: ["horror-sayo", "horror-towa", "horror-shizu", "horror-ren", "horror-kaya", "horror-tsumugi", "horror-chiyo", "horror-nao", "horror-honoka", "horror-mahiru"], pink: ["pink-momo", "pink-sora", "pink-kurumi", "pink-yume", "pink-hina", "pink-anzu", "pink-ruru"],
    cyber: ["cyber-rei", "cyber-rin", "cyber-mei", "cyber-jin"], dungeon: ["dungeon-kai", "dungeon-suzu", "dungeon-nemu", "dungeon-saya"], pirate: ["pirate-nagi", "pirate-shiori"],
    space: ["space-toki", "space-nana", "space-yuri", "space-kyo"], dev: ["dev-shin", "dev-nene", "dev-aya", "dev-sae"],
  });
  // 따로 팔지 않는 친구. 같은 테마의 캐릭터를 산 사람이 있는 방에 함께 온다.
  const FRIENDS = Object.freeze(["pirate-hanabi"]);
  // 스킨으로만 볼 수 있는 의상. 그림이 완성된 것만 적는다.
  const DRESSES = Object.freeze({/*의상 시작*//*의상 끝*/});
  // 보스. 한 명마다 모습과 그 보스의 테마곡을 함께 준다. 묶음이나 전체 소장에는 들지 않고 따로만 판다.
  // 그림이 완성된 것만 적는다. 마지막 편의 보스가 맨 앞이다. 상점은 이 순서대로 맨 위에 보여 준다.
  const BOSSES = Object.freeze({/*보스 시작*/classic: ["20", "18", "14", "12", "8", "4", "26", "27"], horror: ["20", "18", "14", "12", "8", "4", "27"], pink: ["20", "18", "14", "12", "8", "4", "27"], cyber: ["20", "18", "14", "12", "8", "4"], dungeon: ["20", "18", "14", "12", "8", "4"], pirate: ["20", "18", "14", "12", "8", "4"], space: ["20", "18", "14", "12", "8", "4"], dev: ["20", "18", "14", "12", "8", "4"],/*보스 끝*/});
  // 그림에서 보스의 얼굴이 있는 높이(위에서부터 몇 %). 휴대폰의 상점처럼 좁은 곳에서 얼굴이 가려지지 않게 맞춘다.
  const BOSS_FACE = Object.freeze({/*얼굴 시작*/"classic-12": 33, "classic-14": 15, "classic-18": 18, "classic-20": 34, "classic-26": 14, "classic-27": 29, "classic-4": 46, "classic-8": 41, "cyber-12": 21, "cyber-14": 41, "cyber-18": 28, "cyber-20": 13, "cyber-4": 47, "cyber-8": 24, "dev-12": 22, "dev-14": 15, "dev-18": 37, "dev-20": 15, "dev-4": 15, "dev-8": 18, "dungeon-12": 25, "dungeon-14": 11, "dungeon-18": 28, "dungeon-20": 18, "dungeon-4": 17, "dungeon-8": 20, "horror-12": 19, "horror-14": 16, "horror-18": 25, "horror-20": 35, "horror-27": 17, "horror-4": 30, "horror-8": 33, "pink-12": 32, "pink-14": 17, "pink-18": 44, "pink-20": 21, "pink-27": 26, "pink-4": 16, "pink-8": 23, "pirate-12": 33, "pirate-14": 17, "pirate-18": 30, "pirate-20": 18, "pirate-4": 41, "pirate-8": 26, "space-12": 20, "space-14": 22, "space-18": 25, "space-20": 19, "space-4": 40, "space-8": 14/*얼굴 끝*/});
  // 보스 그림이 모두 끝나면 true 로 바꾼다. 그전에는 상점에 "곧 나옵니다"로 보이기만 하고 살 수 없다.
  const BOSS_OPEN = false;
  const PRICE = Object.freeze({ plate: 3_000, who: 5_000, fx: 9_900, dress: 14_900, boss: 59_000, all: 100_000 });
  const KINDS = Object.freeze({ plate: "이름표", who: "캐릭터", fx: "연출", dress: "전용 의상", boss: "보스", set: "묶음", all: "전체 소장" });

  const kindOf = (id) => String(id).split("-")[0];
  const worldOf = (id) => String(id).split("-")[1];
  const pictureOf = (id) => String(id).split("-").slice(1).join("-");
  const partsOf = (world) => [`plate-${world}`, ...PEOPLE[world].map((person) => `who-${person}`), `fx-${world}`, ...(DRESSES[world] || []).map((dress) => `dress-${dress}`)];
  const bossesOf = (world) => (BOSSES[world] || []).map((stage) => `boss-${world}-${stage}`);
  // 이야기의 인물이 보스로 나오는 편(24~). 누구인지 미리 알게 되므로 그 보스전을 이긴 사람에게만 보인다.
  const isPerson = (id) => Number(id.split("-")[2]) > 20;
  const bossSale = () => BOSS_OPEN;
  // 무료 기간. 이때까지는 상점의 스킨을 누구나 쓰고, 스킨 결제는 받지 않는다(프로필 테두리 뽑기는 그대로 판다). 지나면 마스터 계정과 결제한 것만 남고 저절로 모두 회수된다.
  const gift = { until: Date.UTC(2027, 0, 30, 15) }; // 한국 시간으로 2027년 1월 31일 0시
  const giftOn = (now = Date.now()) => now < gift.until;
  const giftItems = () => Object.keys(WORLDS).flatMap((world) => [...partsOf(world), ...(BOSS_OPEN ? bossesOf(world) : [])]);
  // 산 것에 지금 무료로 쓰는 것을 더한다. 무엇을 쓸 수 있는지는 모두 이것으로 본다.
  const withGift = (owned = [], now = Date.now()) => giftOn(now) ? [...new Set([...owned, ...giftItems()])] : owned;
  // 자기 이야기가 따로 있는 주인공. 첫 번째 사람의 이야기가 그 테마의 기본 이야기다. 여기 없는 테마는 이야기 하나를 모두가 함께 쓴다.
  const STORIES = Object.freeze({ classic: ["mio", "haru", "aoi", "natsu"], horror: ["sayo", "ren", "kaya", "nao"], pink: ["momo", "yume", "hina"], cyber: ["rei", "jin"], dungeon: ["kai", "saya"], pirate: ["nagi", "shiori"], space: ["toki", "kyo"], dev: ["shin", "sae"] });
  // 주인공은 아니지만 어느 이야기에 나오는지 정해진 사람과 보스. 그 사람을 사면 그 이야기가 열린다. 여기 없으면 그 테마의 첫 이야기다.
  const TOLD_IN = Object.freeze({
    "classic-chika": "aoi", "classic-kotone": "aoi", "classic-misaki": "natsu", "classic-akari": "natsu", "classic-27": "natsu", "horror-tsumugi": "kaya", "horror-chiyo": "kaya", "horror-honoka": "nao", "horror-mahiru": "nao", "horror-27": "nao",
    "pink-anzu": "hina", "pink-ruru": "hina", "pink-27": "hina", "cyber-kanade": "aki", "cyber-riko": "aki", "cyber-27": "aki",
    "dungeon-mao": "risa", "dungeon-fuuka": "risa", "dungeon-27": "risa", "pirate-tsubaki": "umi", "pirate-iori": "umi", "pirate-27": "umi",
    "space-hoshi": "arisa", "space-mirai": "arisa", "space-27": "arisa", "dev-mana": "chise", "dev-wakaba": "chise", "dev-27": "chise",
  });
  const leadOf = (world, hero) => { const own = STORIES[world] || [], lead = own.includes(hero) ? hero : TOLD_IN[`${world}-${hero}`]; return own.includes(lead) ? lead : own[0] || hero; };
  const FREE = "classic"; // 처음부터 누구나 쓰는 테마. 첫 이야기에서 게임을 배우므로 이야기도 무료다.
  const FREE_STORY = `${FREE}-${STORIES[FREE][0]}`; // 누구나 보는 이야기. 같은 테마라도 다른 주인공의 이야기는 그 캐릭터를 사야 열린다.
  // 캐릭터를 사면 그 테마의 화면, 이야기, 음악이 함께 열린다. 의상과 보스를 산 사람도 같다.
  const peopleOf = (world, owned) => owned.filter((id) => ["who", "dress", "boss"].includes(kindOf(id)) && worldOf(id) === world).map((id) => pictureOf(id).split("-")[1]);
  const hasTheme = (world, owned = []) => world === FREE || peopleOf(world, owned).length > 0;
  const hasSong = (world, owned = []) => peopleOf(world, owned).length > 0;
  function hasStory(world, hero, owned = []) {
    const own = STORIES[world] || [];
    if (!own.includes(hero)) return hasTheme(world, owned);
    if (world === FREE && hero === own[0]) return true;
    return peopleOf(world, owned).some((id) => leadOf(world, id) === hero);
  }
  // 캐릭터 봇은 그 캐릭터를 산 사람이 있는 방에만 온다. 따로 팔지 않는 친구는 같은 테마의 캐릭터를 산 사람과 함께 온다.
  function hasBot(person, owned = []) {
    const [world, hero] = String(person).split("-");
    if (!Object.hasOwn(PEOPLE, world)) return false;
    const mine = peopleOf(world, owned);
    return PEOPLE[world].includes(person) ? mine.includes(hero) : FRIENDS.includes(person) && mine.length > 0;
  }
  const singles = () => Object.keys(WORLDS).flatMap(partsOf);
  // 물건 하나를 사면 받는 낱개들. 없는 물건이면 빈 배열이다.
  function contains(id) {
    if (id === "all-all") return singles();
    const world = worldOf(id);
    if (!Object.hasOwn(WORLDS, world)) return [];
    if (id === `set-${world}`) return partsOf(world);
    return [...partsOf(world), ...(BOSS_OPEN ? bossesOf(world) : [])].includes(id) ? [id] : [];
  }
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
  const items = () => ["all-all", ...Object.keys(WORLDS).flatMap((world) => [`set-${world}`, ...partsOf(world), ...bossesOf(world)])];
  // 한 번에 하나씩 쓰는 자리. 의상과 보스는 캐릭터 자리에 들어간다.
  const SLOTS = Object.freeze({ plate: "plate", fx: "fx", who: "who", dress: "who", boss: "who" });
  // 그림이 있는 자리. 보스와 캐릭터는 폴더가 다르다. size: ""(보통) · "m"(작은 전신) · "face"(얼굴)
  const fileOf = (picture, size = "") => /^[a-z]+-\d+$/.test(picture) ? `./assets/boss/${size === "face" ? "face/" : ""}${picture}.webp` : `./assets/cast/${size ? `${size}/` : ""}${picture}.webp`;

  const api = { WORLDS, PEOPLE, DRESSES, BOSSES, BOSS_FACE, PRICE, KINDS, SLOTS, items, contains, partsOf, bossesOf, isPerson, bossSale, gift, giftOn, withGift, STORIES, FREE, FREE_STORY, hasTheme, hasStory, leadOf, hasSong, hasBot, fileOf, quote, kindOf, worldOf, pictureOf, worthOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SKINS = api;
}(typeof globalThis === "undefined" ? this : globalThis));
