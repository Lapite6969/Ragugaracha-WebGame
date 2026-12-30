"use strict";

// 처음 온 사람에게 어떤 스킨으로 시작할지 묻는 화면. 이 브라우저에 고른 스타일이 없을 때만 themes.js 가 부른다.
// 여덟 세계를 한 화면에 보여 주고, 고르면 그 세계의 첫 사건으로 바로 들어간다. 그림자 안에 그려 테마의 꾸밈이 섞이지 않는다.
(function () {
  // [이야기의 첫마디, 무슨 일이 벌어졌는지]. "한국어|영어|일본어" 순서다.
  const HOOKS = {
    classic: ["내가 범인이라고?|You think it was me?|私が犯人だって？", "친구가 사라진 밤, 모두가 나를 의심한다. 진실을 아는 건 버스 카드 한 장뿐.|The night my friend vanished, everyone suspected me. Only a bus card knows the truth.|友達が消えた夜、全員が私を疑った。真実を知るのは、一枚のバスカードだけ。"],
    horror: ["손에 흙이 묻어 있었다|There was dirt on my hands|手に土がついていた", "촛불이 꺼진 사이 한 사람이 사라졌다. 문은 잠겼고, 모두가 나를 본다.|Someone vanished while the candles were out. The door is locked, and all eyes are on me.|ろうそくが消えた間に、一人消えた。扉は閉ざされ、全員が私を見ている。"],
    pink: ["내 볼에 왜 크림이?|Why is there cream on my cheek?|ほっぺにクリーム？", "생일 케이크와 왕관이 사라졌다냥! 부스러기를 따라가면 진짜 도둑이 나온다냥!|The birthday cake and crown are gone, meow! Follow the crumbs to the real thief, meow!|誕生日ケーキと冠が消えたにゃ！かけらをたどれば本当の泥棒がいるにゃ！"],
    cyber: ["10분 뒤, 나는 지워진다|In ten minutes, I get erased|10分後、私は消される", "도시의 모든 화면이 나를 범인이라고 한다. 지워지기 전에 내 이름을 되찾아야 한다.|Every screen in the city calls me the culprit. I have to win my name back before I'm wiped.|街じゅうの画面が私を犯人だと言う。消される前に、名前を取り戻す。"],
    dungeon: ["내 얼굴을 한 괴물|A monster with my face|私の顔をした怪物", "동료가 쓰러진 자리에서 나를 봤다고 한다. 하지만 그건 내가 아니었다.|They say they saw me where our friend fell. But that wasn't me.|仲間が倒れた場所で私を見たという。でも、それは私じゃない。"],
    pirate: ["널빤지 끝에 섰다|At the end of the plank|板の先に立っている", "첫 항해 사흘째, 배신자로 몰렸다. 나를 살릴 수 있는 건 낡은 해도 한 장.|Day three of my first voyage, and they call me a traitor. One old chart can save me.|初航海の3日目、裏切り者にされた。私を救えるのは、古い海図一枚。"],
    space: ["산소가 5분 남았다|Five minutes of air left|酸素はあと5分", "함선이 나를 위험하다고 표시했다. 승무원은 여덟, 심장 소리는 아홉.|The ship marked me as a danger. Eight crew members, nine heartbeats.|艦が私を危険と表示した。乗員は8人、心拍は9つ。"],
    dev: ["로그에 남은 내 이름|My name is in the log|ログに残った私の名前", "내 계정이 서버를 멈췄다. 아침까지 진짜 범인을 못 찾으면 내 자리는 없다.|My account took the server down. If I can't find who did it by morning, I'm out.|私のアカウントがサーバーを止めた。朝までに犯人を見つけないと、席がなくなる。"],
  };
  const WORDS = {
    ask: "마피아 게임에 사용할 스킨을 선택해 주세요!|Choose a skin for your Mafia game!|マフィアゲームで使うスキンを選んでください！",
    same: "(서버는 통합됩니다)|(Everyone plays on the same server)|（サーバーは共通です）",
    later: "나중에 설정에서 언제든 바꿀 수 있어요.|You can change it any time in Settings.|あとで設定からいつでも変えられます。",
    who: "누구로 시작할까요?|Who will you be?|誰で始めますか？",
    start: "이야기 시작하기|Start the story|物語を始める", look: "먼저 둘러보기|Look around first|先に見て回る", back: "다른 스킨 보기|Other skins|ほかのスキンを見る", wait: "여는 중…|Opening...|開いています…",
  };
  const at = (text) => { const parts = text.split("|"); return parts[Math.max(0, ["ko", "en", "ja"].indexOf(LANG.code))] || parts[0]; };
  const lang = () => Math.max(0, ["ko", "en", "ja"].indexOf(LANG.code));
  // 그림이 완성된 사람을 앞에 세운다.
  const heroes = (id) => Object.keys(CAST.ROUTES[id]).map((hero) => CAST.heroOf(id, hero));
  const lead = (id) => heroes(id).find((person) => CAST.live(id, person)) || heroes(id)[0];

  const host = document.createElement("div"), root = host.attachShadow({ mode: "open" });
  host.className = "world-pick";
  host.setAttribute("role", "dialog");
  host.setAttribute("aria-modal", "true");
  host.setAttribute("aria-label", at(WORDS.ask));
  root.innerHTML = `<link rel="stylesheet" href="${fileUrl("welcome.css")}" /><section class="pick"><h1>${at(WORDS.ask)} <small>${at(WORDS.same)}</small></h1><div class="worlds">${UI_STYLES.map(([id, name]) => `<button type="button" class="world" data-w="${id}"><img src="${CAST.portrait(lead(id).name[0], id)}" alt="" /><span><b>${LANG.t(name)}</b><small>${at(HOOKS[id][0])}</small></span></button>`).join("")}</div><p>${at(WORDS.later)}</p></section><section class="cover" hidden></section>`;
  const pick = root.querySelector(".pick"), cover = root.querySelector(".cover");

  function close() {
    host.remove();
    document.documentElement.classList.remove("is-welcome");
  }
  function open(id) {
    let hero = lead(id);
    showUiStyle(id);
    const draw = () => {
      cover.dataset.w = id;
      cover.innerHTML = `<button type="button" class="back">← ${at(WORDS.back)}</button><div class="art">${CAST.draw(hero, { mood: "normal", world: id })}</div><div class="copy"><p class="name">${LANG.t(UI_STYLES.find(([known]) => known === id)[1])}</p><h2>${at(HOOKS[id][0])}</h2><p>${at(HOOKS[id][1])}</p><p class="name">${at(WORDS.who)}</p><div class="who">${heroes(id).map((person) => `<button type="button" data-hero="${person.id}" aria-pressed="${person === hero}"><img src="${CAST.portrait(person.name[0], id)}" alt="" />${person.name[lang()]}</button>`).join("")}</div><div class="go"><button type="button" class="start">${at(WORDS.start)}</button><button type="button" class="look">${at(WORDS.look)}</button></div></div>`;
    };
    draw();
    pick.hidden = true;
    cover.hidden = false;
    cover.querySelector(".start").focus({ preventScroll: true });
    cover.onclick = async (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.dataset.hero) { hero = CAST.heroOf(id, button.dataset.hero); draw(); cover.querySelector(`[data-hero="${hero.id}"]`).focus({ preventScroll: true }); }
      else if (button.matches(".back")) { cover.hidden = true; pick.hidden = false; pick.querySelector(`[data-w="${id}"]`).focus({ preventScroll: true }); }
      else {
        setUiStyle(id);
        countStep("style_pick", { style: id, next: button.matches(".look") ? "home" : "story" });
        if (button.matches(".look")) { close(); return; }
        button.disabled = true;
        button.textContent = at(WORDS.wait);
        // 고른 세계의 꾸밈과 이야기를 다 받은 다음에 연다. 늦으면 기다리지 않는다.
        await Promise.race([Promise.all([loadStory().catch(() => {}), new Promise((done) => { const look = () => uiStyle() === id ? done() : setTimeout(look, 60); look(); })]), new Promise((done) => setTimeout(done, 8_000))]);
        storyChoose(hero.id, id);
        await openStoryMode();
        close();
        void playStory(1);
      }
    };
  }
  pick.addEventListener("click", (event) => { const card = event.target.closest(".world"); if (card) open(card.dataset.w); });
  // 고르려고 다가오면 이야기를 미리 받아 둔다.
  pick.addEventListener("pointerover", () => void loadStory().catch(() => {}), { once: true });
  // 꾸밈이 다 온 다음에 보여 준다.
  host.hidden = true;
  // ?style=pirate 처럼 스타일이 적힌 주소로 왔으면 그 세계를 바로 펼쳐 보인다.
  const asked = new URLSearchParams(location.search).get("style") || "";
  const show = () => { host.hidden = false; if (Object.hasOwn(HOOKS, asked)) open(asked); else pick.querySelector(".world").focus({ preventScroll: true }); };
  for (const event of ["load", "error"]) root.querySelector("link").addEventListener(event, show, { once: true });
  document.body.append(host);
}());
