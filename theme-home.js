"use strict";

// 첫 화면의 놀잇거리. 화면 스타일마다 하나씩 있고, 게임의 승패와는 상관없다.
// 촛불과 명령창은 게임에 도움이 되는 말을 하나씩 알려 준다.
(() => {
  const TIPS = [
    "[최근 사건]에서 그때 근처에 있던 사람부터 살펴보세요.",
    "어디 있었는지 채팅으로 묻고, 위치 기록과 비교하세요.",
    "지도에서 250m 안의 마피아는 빨간 표시로 보입니다.",
    "죽은 사람의 위치 기록도 [참가자]에서 볼 수 있습니다.",
    "피가 묻은 마피아는 화장실을 찾습니다. 화장실 근처를 보세요.",
    "상수도를 막으면 마피아가 피를 씻지 못합니다.",
    "셋 이상 모여 있으면 마피아가 다가와도 알림이 없습니다.",
    "먼 두 곳에 잇따라 기록된 사람은 순간이동을 의심하세요.",
    "투표 이유에 시각과 장소를 적으면 사람들이 믿기 쉽습니다.",
    "교회에서 기도하면 위치가 자주 기록되어 알리바이가 됩니다.",
  ];
  const root = document.documentElement, calm = () => root.dataset.fx !== "full";
  let turn = Math.floor(Math.random() * TIPS.length);
  const nextTip = () => TIPS[turn = (turn + 1) % TIPS.length];
  const art = (body) => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;
  const ART = {
    candle: '<path d="M16 22h16v20H16z" fill="#e9dcc4" stroke="#2a1a14" stroke-width="2"/><path d="M16 22q3 7 5 3t4 6 7-9z" fill="#fff6e2" stroke="#2a1a14" stroke-width="1.500"/><path d="M10 42h28v4H10z" fill="#7a5a34" stroke="#2a1a14" stroke-width="2"/><path class="is-flame" d="M24 3q8 9 5 15-5 5-10 0-3-6 5-15z" fill="#ff9a2e" stroke="#8a3a08" stroke-width="1.500"/>',
    sticker: '<path d="M24 41Q5 28 8 16q4-10 16-2 12-8 16 2 3 12-16 25z" fill="#ff6fa5" stroke="#fff" stroke-width="3"/><path d="M14 17q2-5 6-3" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
    city: '<path d="M4 44V22h10v22zM16 44V8h12v36zM30 44V17h13v27z" fill="#0d1c38" stroke="#4beaff" stroke-width="2"/><path d="M8 27h3M8 33h3M20 14h4M20 21h4M20 28h4M34 23h5M34 30h5" stroke="#ff4fd2" stroke-width="3"/>',
    letter: '<path d="M17 4h14v7H17z" fill="#c99a5b" stroke="#3a2310" stroke-width="2"/><path d="M18 11h12v6q9 4 9 13v10q0 5-5 5H14q-5 0-5-5V30q0-9 9-13z" fill="#7fc4cf" fill-opacity=".75" stroke="#1d3a40" stroke-width="2"/><path d="M15 27h18v12H15z" fill="#f6e6ba" stroke="#7a5426" stroke-width="1.500"/><path d="M18 31h12M18 35h8" stroke="#7a5426" stroke-width="1.500"/>',
    warp: '<circle cx="24" cy="24" r="8" fill="#e4fbff"/><circle cx="24" cy="24" r="14" fill="none" stroke="#67d3ff" stroke-width="2.500"/><circle cx="24" cy="24" r="20" fill="none" stroke="#3f8fd6" stroke-width="2" stroke-dasharray="12 7"/>',
  };

  let box = null, say = null, undo = null;
  const talk = (text) => { say.textContent = text; };
  const button = (picture, name) => { box.innerHTML = `<button type="button" class="home-prop-button"><span>${picture}</span><b>${name}</b></button><p class="home-prop-say" role="status"></p>`; say = box.querySelector(".home-prop-say"); return box.querySelector(".home-prop-button"); };
  const layer = (tag, name) => { const element = document.createElement(tag); element.className = name; $("homeScreen").prepend(element); return element; };

  /* ---------- 스타일마다 하나씩 ---------- */
  const PLAY = {
    // 촛불을 끄면 손전등만 남고, 벽에 적힌 글씨가 보인다.
    horror() {
      const candle = button(art(ART.candle), "촛불 끄기");
      let dark = null, scrawl = null;
      const aim = (event) => { root.style.setProperty("--light-x", `${event.clientX}px`); root.style.setProperty("--light-y", `${event.clientY}px`); };
      const off = () => { dark?.remove(); scrawl?.remove(); dark = null; removeEventListener("pointermove", aim); removeEventListener("pointerdown", aim); };
      candle.addEventListener("click", () => {
        candle.querySelector(".is-flame").style.opacity = dark ? "1" : "0";
        candle.querySelector("b").textContent = dark ? "촛불 끄기" : "촛불 켜기";
        if (dark) { off(); talk(""); return; }
        const tip = nextTip(), wide = innerWidth > 1100;
        scrawl = layer("p", "home-scrawl"); scrawl.textContent = tip; scrawl.setAttribute("aria-hidden", "true");
        scrawl.style.left = wide ? `calc(${Math.random() < .5 ? 3 : 80} * var(--vw, 1vw))` : "8vw"; scrawl.style.top = wide ? `calc(${24 + Math.random() * 30} * var(--vh, 1vh))` : "72px"; scrawl.style.maxWidth = wide ? "calc(15 * var(--vw, 1vw))" : "84vw";
        dark = document.createElement("div"); dark.className = "home-dark"; document.querySelector(".home-row").prepend(dark);
        addEventListener("pointermove", aim, { passive: true }); addEventListener("pointerdown", aim, { passive: true });
        talk("불빛으로 벽을 비춰 보세요.");
      });
      return off;
    },
    // 바탕에 스티커를 붙인다. 끌면 옮겨지고 누르면 떨어진다.
    pink() {
      const KEY = "blockout_stickers", LIMIT = 24;
      const SHAPES = [ART.sticker, '<path d="M24 4l6 13 14 2-10 10 2 14-12-7-12 7 2-14L4 19l14-2z" fill="#ffd35c" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>', '<g stroke="#fff" stroke-width="2.500"><circle cx="24" cy="12" r="8" fill="#c9a7ff"/><circle cx="36" cy="22" r="8" fill="#c9a7ff"/><circle cx="31" cy="36" r="8" fill="#c9a7ff"/><circle cx="17" cy="36" r="8" fill="#c9a7ff"/><circle cx="12" cy="22" r="8" fill="#c9a7ff"/></g><circle cx="24" cy="25" r="7" fill="#ffd35c"/>', '<path d="M12 40Q4 38 6 30q1-6 8-6 2-11 12-10 8 1 9 9 8 1 8 9 0 8-9 8z" fill="#8fd4ff" stroke="#fff" stroke-width="3"/><path d="M18 30v2M29 30v2M21 35q3 3 5 0" stroke="#24506e" stroke-width="2.500" stroke-linecap="round" fill="none"/>', '<path d="M24 14q-14-14-16 2-4 12 7 16l9-8 9 8q11-4 7-16-2-16-16-2z" fill="#ff8fc0" stroke="#fff" stroke-width="3"/><circle cx="24" cy="18" r="5" fill="#e0508c"/>'];
      let list = [];
      try { list = JSON.parse(storeRead(KEY, "[]")); } catch { /* 저장한 것이 없다. */ }
      list = Array.isArray(list) ? list.filter((item) => Number.isFinite(item?.x) && Number.isFinite(item?.y) && SHAPES[item.kind]).slice(0, LIMIT) : [];
      const board = layer("div", "home-stickers"), save = () => storeWrite(KEY, JSON.stringify(list));
      const place = (element, item) => { element.style.left = `${item.x}%`; element.style.top = `${item.y}%`; element.style.rotate = `${item.turn || 0}deg`; };
      const add = (item) => {
        const element = document.createElement("button");
        element.type = "button"; element.className = "home-sticker"; element.setAttribute("aria-label", "스티커 떼기"); element.innerHTML = art(SHAPES[item.kind]);
        place(element, item);
        let moved = 0;
        element.addEventListener("pointerdown", (event) => { moved = 0; element.setPointerCapture(event.pointerId); });
        element.addEventListener("pointermove", (event) => {
          if (!element.hasPointerCapture(event.pointerId)) return;
          moved += Math.abs(event.movementX) + Math.abs(event.movementY);
          item.x = Math.max(2, Math.min(98, event.clientX / innerWidth * 100)); item.y = Math.max(8, Math.min(92, event.clientY / innerHeight * 100));
          place(element, item);
        });
        element.addEventListener("click", () => { if (moved < 6) { element.remove(); list = list.filter((other) => other !== item); } save(); });
        board.append(element);
      };
      list.forEach(add);
      button(art(ART.sticker), "스티커 붙이기").addEventListener("click", () => {
        if (list.length >= LIMIT) { talk("스티커를 다 썼습니다. 하나를 눌러 떼어 보세요."); return; }
        const side = Math.random() < .5, wide = innerWidth > 900, item = { kind: (list.at(-1)?.kind + 1 || 0) % SHAPES.length, x: wide ? (side ? 4 : 80) + Math.random() * 15 : 8 + Math.random() * 84, y: 14 + Math.random() * 72, turn: Math.round(Math.random() * 40 - 20) };
        list.push(item); add(item); save();
        talk("끌면 옮겨지고, 누르면 떨어집니다.");
      });
      return () => board.remove();
    },
    // 도시의 네온 색
    cyber() {
      const HUES = ["0deg", "55deg", "-75deg"], KEY = "blockout_city";
      let now = Number(storeRead(KEY, "0")) % HUES.length || 0;
      const paint = () => root.style.setProperty("--city-hue", HUES[now]);
      paint();
      button(art(ART.city), "도시 색 바꾸기").addEventListener("click", () => { now = (now + 1) % HUES.length; storeWrite(KEY, String(now)); paint(); });
      return () => root.style.removeProperty("--city-hue");
    },
    // 던전과 해적은 단추를 따로 두지 않는다. 대표 캐릭터를 누르면 도움말을 들려준다.
    dungeon() { box.classList.add("hidden"); },
    pirate() { box.classList.add("hidden"); },
    // 별빛이 늘어났다가 다른 별계에 닿는다.
    space() {
      let now = 0, frame = 0, sky = null;
      const arrive = () => { now = (now + 1) % 4; root.dataset.warp = String(now); talk(["출발한 별계로 돌아왔습니다.", "보랏빛 별계에 닿았습니다.", "초록빛 별계에 닿았습니다.", "노을빛 별계에 닿았습니다."][now]); };
      const go = button(art(ART.warp), "다른 별계로");
      go.addEventListener("click", () => {
        const desk = document.querySelector(".app-shell > .fx-desk");
        if (root.dataset.fx === "off" || !desk) { arrive(); return; }
        go.disabled = true; SCENE_LIVE.step(1.6);
        sky = document.createElement("canvas"); sky.className = "home-warp"; sky.width = innerWidth; sky.height = innerHeight; desk.append(sky);
        const pen = sky.getContext("2d"), stars = Array.from({ length: 150 }, () => ({ turn: Math.random() * Math.PI * 2, far: 20 + Math.random() * innerWidth * .6, tone: Math.random() < .3 ? "#9fd8ff" : "#fff" })), began = performance.now(), life = 1_600;
        let landed = false;
        const draw = (time) => {
          const at = Math.min(1, (time - began) / life), speed = Math.sin(at * Math.PI);
          pen.clearRect(0, 0, sky.width, sky.height);
          for (const star of stars) {
            const reach = star.far * (1 + at * .9), long = 2 + speed * (calm() ? 60 : 190);
            pen.strokeStyle = star.tone; pen.globalAlpha = Math.min(1, speed * 1.4); pen.lineWidth = 1.6; pen.beginPath();
            pen.moveTo(sky.width / 2 + Math.cos(star.turn) * reach, sky.height / 2 + Math.sin(star.turn) * reach);
            pen.lineTo(sky.width / 2 + Math.cos(star.turn) * (reach + long), sky.height / 2 + Math.sin(star.turn) * (reach + long)); pen.stroke();
          }
          if (!landed && at > .5) { landed = true; arrive(); }
          if (at < 1) frame = requestAnimationFrame(draw); else { sky.remove(); go.disabled = false; }
        };
        frame = requestAnimationFrame(draw);
      });
      return () => { cancelAnimationFrame(frame); sky?.remove(); delete root.dataset.warp; };
    },
    // 직접 치는 명령창
    dev() {
      box.innerHTML = '<label class="home-shell"><span aria-hidden="true">$</span><input id="homeShell" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40" placeholder="help 를 쳐 보세요" aria-label="명령 입력" /></label><p class="home-prop-say" role="status"></p>';
      say = box.querySelector(".home-prop-say");
      const press = (id) => () => $(id)?.click();
      const RUN = [
        [["online", "play", "온라인"], press("onlineMatchButton")], [["rank", "ranked", "랭킹", "벤치마크"], press("rankButton")], [["codex", "jobs", "도감", "권한"], press("codexButton")],
        [["rules", "readme", "규칙"], press("rulesButton")], [["tutorial", "튜토리얼", "샌드박스"], press("tutorialButton")], [["settings", "config", "설정"], press("settingsButton")], [["mission", "미션"], () => openMissionScreen("basic")],
        [["tip", "hint", "단서"], () => talk(nextTip())], [["clear", "cls", "지우기"], () => talk("")],
        [["help", "?", "도움말"], () => talk("online · rank · codex · rules · tutorial · settings · mission · tip · clear")],
        [["whoami"], () => talk(state.nickname || "게스트")], [["date", "time"], () => talk(new Date().toLocaleString(LANG.locale))],
      ];
      const input = $("homeShell"), past = [];
      let at = 0;
      input.addEventListener("keydown", (event) => {
        if (event.key === "ArrowUp" || event.key === "ArrowDown") { at = Math.max(0, Math.min(past.length, at + (event.key === "ArrowUp" ? -1 : 1))); input.value = past[at] || ""; event.preventDefault(); return; }
        if (event.key !== "Enter" || event.isComposing) return;
        const word = input.value.trim().toLowerCase().replace(/^\.\/|^run\s+/, "");
        input.value = "";
        if (!word) return;
        past.push(word); at = past.length;
        const found = RUN.find(([names]) => names.includes(word));
        if (found) found[1](); else talk("없는 명령입니다. help 를 쳐 보세요.");
      });
    },
  };

  /* ---------- 첫 화면의 대표 캐릭터 ---------- */
  // 스토리 모드에서 고른 주인공이 서 있고, 누르면 한마디씩 한다. "한국어|영어|일본어" 순서이고, 두 번째 말은 게임에 도움이 되는 말이다.
  const TALK = {
    hina: ["어서 와! 너는 이름이 뭐야? 내가 지어 줄까?|Welcome! What's your name? Want me to pick one?|いらっしゃい！名前は？私がつけてあげようか？", "잃어버린 게 있으면 해바라기를 따라와. 꼭 찾아 줄게!|Lost something? Follow the sunflowers. I'll help you find it!|なくし物なら、ひまわりについてきて。必ず見つけるよ！", "오늘도 이름 부르기부터! 하나, 둘, 안녕!|First, we call everyone's name! One, two, hello!|今日も名前を呼ぶところから！せーの、おはよう！"],
    nao: ["우어어! …어서 오세요! 발밑 조심하시고요!|Woooo! ...Welcome! Mind your step!|うおおお！…いらっしゃいませ！足元に気をつけて！", "헤매면 마지막으로 사람이 있던 곳부터 보세요. 손님 찾을 때도 그렇게 해요!|If you're lost, start from where someone was last seen. That's how I find my guests!|迷ったら、最後に人がいた所から見てください。お客さんを捜す時も、そうしてます！", "무서우면 소리 질러도 돼요! 저도 질러요!|If you're scared, go ahead and scream! I do, too!|怖かったら叫んでいいですよ！私も叫びます！"],
    natsu: ["새벽 두 시가 아니어도 반가워요! 지금 막 마이크 켰어요!|Good to see you, even if it's not two in the morning! I just turned on the mic!|午前二時じゃなくてもうれしいです！今、マイクを入れたところですよ！", "사람들 말은 끝까지 들어 봐요. 그다음에 기록이랑 나란히 놓으면, 딱 들려요.|Hear people out to the end. Then put it next to the records, and you'll hear what's off.|人の話は最後まで聞いてみて。それから記録と並べると、ちゃんと聞こえてきます。", "가도 돼요. 저는 먼저 안 끊을 거지만요!|You can go anytime. But I won't be the first to hang up!|行ってもいいですよ。私は先に切りませんけどね！"],
    kaya: ["왔네. 신발 끈부터 다시 묶어.|You're here. Retie your boots first.|来たね。まず靴ひもを結び直して。", "마지막으로 본 사람부터 찾아. 수색은 늘 거기서 시작해.|Find whoever saw them last. Every search starts there.|最後に見た人から探して。捜索はいつもそこから始まる。", "무서우면 무섭다고 말해. 그게 신호탄이야.|If you're scared, say so. That's your flare.|怖いなら怖いって言って。それが信号弾だよ。"],
    aoi: ["배달 왔습니다! 오늘 편지는 저예요!|Mail's here! Today's letter is me!|郵便でーす！今日のお手紙は、私です！", "최근 사건 근처를 지나간 사람부터 물어봐요. 지나간 길은 기록에 남거든요.|Ask whoever passed near the latest event first. The path they took stays on record.|最近の事件の近くを通った人から聞いてみて。通った道は記録に残りますから。", "이름을 알면 덜 무서워요. 진짜예요.|It's less scary once you know their name. Really.|名前がわかると、怖くなくなるんです。本当ですよ。"],
    lea: ["왔구나. 불 꺼지기 전에 출발하자.|You made it. Let us go before the lights die.|来たね。明かりが消える前に行こう。", "마지막으로 본 사람이 누구인지부터 물어봐. 의외로 잘 걸려.|Start by asking who saw them last. It works more often than you think.|最後に見たのは誰か、まず聞いてみて。意外と引っかかるよ。", "손전등 건전지? 세 개 더 챙겼지. 겁나서 그런 거 아니야.|Spare batteries? I packed three. Not because I am scared.|電池？三つ多めに持ってきた。怖いからじゃないよ。"],
    eve: ["쉿. 방금 발소리, 들었어?|Shh. Did you hear those steps just now?|しっ。今の足音、聞こえた？", "피가 묻은 마피아는 화장실을 찾아. 그 근처를 지켜봐.|A Mafia with blood on them looks for a restroom. Watch around there.|血のついたマフィアはトイレを探す。その近くを見張って。", "이 머리띠는 할머니가 주셨어. 길을 잃지 말라고.|My grandmother gave me this headband. So I would not get lost.|このカチューシャは祖母がくれたの。迷わないようにって。"],
    mori: ["기다리고 있었어요. 혼자는 무서워서….|I was waiting for you. Being alone is scary...|待っていました。一人は怖くて…。", "죽은 사람의 위치 기록도 볼 수 있어요. 슬프지만 꼭 봐 주세요.|You can still read where the dead have been. It is sad, but please look.|亡くなった人の位置記録も見られます。悲しいけど、必ず見てください。", "밤에 피는 꽃을 아세요? 다 끝나면 보여 드릴게요.|Do you know the flower that blooms at night? I will show you when this is over.|夜に咲く花を知っていますか？全部終わったらお見せしますね。"],
    momo: ["왔다냥! 기다렸다냥! …답장, 봤냥?|You came, meow! I waited, meow! ...Did you see my message, meow?|来たにゃ！待ってたにゃ！…お返事、見たにゃ？", "[최근 사건] 근처에 있던 사람부터 살펴보라냥.|Check the people who were near the [latest events] first, meow.|[最近の事件]の近くにいた人から調べるにゃ。", "오늘 너를 만난 거, 일기에 쓸 거다냥.|I will write about meeting you in my diary, meow.|今日会えたこと、日記に書くにゃ。"],
    yume: ["어서 와요! 오늘도 답장, 기다렸어요!|Welcome! I was waiting for your reply today, too!|いらっしゃい！今日もお返事、待ってました！", "읽었으면 한 글자라도 좋아요. ‘응’이면 충분해요.|If you read it, even one word is fine. A “yes” is plenty.|読んだら、ひと言でもいいんです。「うん」でじゅうぶん。", "말이 다정할수록 기록도 같이 봐요. …제가 잘 알거든요.|The kinder the words, the more you should check the record. ...I would know.|言葉がやさしいほど、記録も一緒に見てください。…私、よく知ってるんです。"],
    mochi: ["왔다냥! 오늘도 같이 놀자냥!|You came, meow! Let us play today too, meow!|来たにゃ！今日も一緒に遊ぶにゃ！", "[최근 사건] 근처에 있던 냥이부터 살펴보라냥.|Check the kitties who were near the [Recent Events] first, meow.|[最近の事件]の近くにいた子から調べるにゃ。", "쓰다듬는 건… 한 번만이다냥.|You may pet me... just once, meow.|なでるのは…一回だけにゃ。"],
    latte: ["어서 와. 차는 따뜻할 때 마셔.|Welcome. Drink your tea while it is warm.|いらっしゃい。お茶は温かいうちにどうぞ。", "어디 있었는지 묻고, 기록이랑 맞춰 봐.|Ask where they were, then match it with the record.|どこにいたか聞いて、記録と合わせてみて。", "귀는 만지지 마. 소리가 안 들리잖아.|Do not touch my ears. I cannot hear anything.|耳はさわらないで。音が聞こえないでしょ。"],
    pudding: ["기다렸어요멍! 오늘은 뭐 할까요멍?|I waited for you, woof! What shall we do today, woof?|待ってたわん！今日は何するわん？", "투표할 때 시각과 장소를 적으면 모두가 믿어 줘요멍!|Write the time and place when you vote and everyone will believe you, woof!|投票に時刻と場所を書くと、みんな信じてくれるわん！", "이 푸딩 쿠션, 안아 볼래요멍?|Want to hug this pudding cushion, woof?|このプリンクッション、抱っこするわん？"],
    rei: ["오늘은 누구 이름으로 들어갈까.|Whose name shall we go in with today?|今日は誰の名前で入ろうか。", "말한 곳과 기록이 다르면, 그게 거짓말이야.|When the place they say and the place on record differ, that is the lie.|言った場所と記録が違えば、それがうそだよ。", "커피는 식을 때까지 둬. 그게 좋아.|Leave the coffee until it is cold. That is how I like it.|コーヒーは冷めるまで置いといて。そのほうが好き。"],
    jin: ["왔나. 커피는 식혀 뒀어.|You're here. I let the coffee go cold for you.|来たか。コーヒーは冷ましておいた。", "대답이 반 박자 빠른 사람을 봐. 미리 준비한 말이야.|Watch whoever answers half a beat too soon. They had it ready.|返事が半拍早い人を見ろ。用意しておいた言葉だ。", "이름은 외워 둬. 지워질 때를 대비해서.|Memorize the names. In case they get erased.|名前は覚えておけ。消されたときのために。"],
    neon: ["늦었네. 그래도 접속은 빨랐어.|You are late. Fast connection, though.|遅かったね。でも接続は速かった。", "먼 두 곳에 연달아 찍힌 녀석? 순간이동이야. 의심해.|Logged at two far places in a row? That is a teleport. Suspect them.|遠い二か所に続けて記録された奴？瞬間移動だよ。疑って。", "헤드폰 한쪽 빌려줄까? 이 동네 빗소리, 꽤 좋거든.|Want one side of my headphones? The rain here sounds pretty good.|ヘッドホン、片方貸そうか？この街の雨音、けっこういいよ。"],
    arc: ["접속 확인. 기다리고 있었어.|Connection confirmed. I was waiting.|接続確認。待ってたよ。", "말은 지울 수 있어도 위치 기록은 못 지워.|You can take back words. You cannot take back a location record.|言葉は消せても、位置記録は消せない。", "눈이 피곤하면 창밖을 봐. 나도 얼마 전에 배웠어.|If your eyes are tired, look out the window. I learned that recently too.|目が疲れたら窓の外を見て。私も最近知った。"],
    yuki: ["연결됐어요! 오늘도 잘 부탁해요.|Connected! Glad to be with you today.|つながりました！今日もよろしくお願いします。", "지도에서 250m 안의 마피아는 빨갛게 보여요. 놓치지 마세요.|On the map, Mafia within 250m show in red. Do not miss them.|地図では250m以内のマフィアが赤く見えます。見逃さないで。", "제 신호가 약해지면… 이름을 불러 주세요.|If my signal gets weak... call my name.|私の信号が弱くなったら…名前を呼んでください。"],
    kai: ["괜찮아요! 하나도 안 무거워요!|I'm fine! It's not heavy at all!|大丈夫です！全然重くないです！", "본 건 전부 그려 뒀어요. 말이랑 다른 데를 찾아봐요!|I drew everything I saw. Let's find where it doesn't match their words!|見たものは全部描いておきました。言葉と違う所を探しましょう！", "꼴찌지만, 길은 안 잃어요!|I may be last, but I never lose my way!|最下位だけど、道には迷いません！"],
    saya: ["왔구나. 다친 데는 없지? 웃는 얼굴이 보기 좋네.|You came. Not hurt, are you? You have a nice smile.|来たのね。けがはない？笑顔がすてきね。", "너무 완벽하게 대답하는 사람을 봐. 연습한 거야.|Watch whoever answers too perfectly. They practiced it.|完璧すぎる返事をする人を見て。練習したのよ。", "숟가락? …아, 이건 그냥, 수프 먹으려고.|The spoon? ...Oh, this is just for my soup.|スプーン？…ああ、これはただ、スープを飲もうと思って。"],
    ria: ["왔구나! 횃불은 벌써 켜 뒀어.|There you are! The torches are already lit.|来たね！たいまつはもうつけておいたよ。", "셋 이상 모이면 마피아가 와도 몰라. 조금 떨어져서 걷자!|With three or more together, you can't tell when the Mafia comes. Let's spread out!|3人以上集まると、マフィアが来ても気づけない。少し離れて歩こう！", "검은 무겁지 않아. 지키고 싶은 게 있을 때는.|A sword is not heavy when you have something to protect.|剣は重くないよ。守りたいものがある時はね。"],
    serena: ["서두르지 마. 던전은 도망가지 않아.|No need to rush. The dungeon is not going anywhere.|急がないで。ダンジョンは逃げないよ。", "말과 기록이 다른 사람. 찾을 건 그거 하나야.|Someone whose words do not match the record. That is all you look for.|言葉と記録が違う人。探すのはそれだけ。", "이 책? 반은 주문, 반은 요리법이야.|This book? Half spells, half recipes.|この本？半分は呪文、半分は料理のレシピ。"],
    miel: ["무사히 오셨네요. 안심했어요.|You arrived safely. I am relieved.|ご無事でしたね。安心しました。", "교회에서 기도하면 위치가 자주 기록돼요. 알리바이가 된답니다.|Praying at the church records your location often. It makes a good alibi.|教会で祈ると位置がよく記録されます。アリバイになりますよ。", "다친 곳은 없죠? …마음도요.|You are not hurt, are you? ...Your heart too.|けがはないですね？…心も。"],
    nagi: ["폭풍 선장 나기 님의 등장이다! …박수는, 천천히 쳐도 돼.|Captain Storm has arrived! ...You can take your time with the applause.|嵐の船長ナギ様の登場だ！…拍手は、ゆっくりでいい。", "상수도를 막으면 마피아는 피를 못 씻어.|Block the water supply and the Mafia cannot wash off the blood.|水道を止めれば、マフィアは血を洗えない。", "이번 이야기는 진짜야. …절반은.|This story is true. ...Half of it.|今度の話は本当だ。…半分は。"],
    shiori: ["오셨네요. 배는 제가 준비해 뒀어요.|You are here. I have the ship ready.|いらっしゃい。船は用意してあります。", "항해 일지처럼, 시각과 장소를 나란히 적어 보세요.|Like a ship's log, write the time and the place side by side.|航海日誌のように、時刻と場所を並べて書いてみてください。", "…선장 말은 절반만 믿으세요. 제 말은요? 글쎄요.|...Believe half of what the captain says. And me? Well.|…船長の話は半分だけ信じてください。私の話は？さあ。"],
    sayo: ["좋은 아침입니다. …대답은, 안 하셔도 돼요.|Good morning. ...You do not have to answer.|おはようございます。…お返事は、なくても大丈夫です。", "촛불이 꺼지기 전에 누가 어디 있었는지 봐 두세요.|Note where everyone was before the candles went out.|ろうそくが消える前に、誰がどこにいたか見ておいてください。", "차가 식어요. 여기, 당신 자리예요.|The tea is getting cold. Here, this seat is yours.|お茶が冷めますよ。ここ、あなたの席です。"],
    ren: ["…왔구나. 문은 열려 있어. 두드리지 않아도 돼.|...You came. The door is open. You do not have to knock.|…来たんだね。扉は開いてるよ。叩かなくていい。", "대답이 너무 빠른 사람을 봐. 외워 둔 말일 때가 많아.|Watch for those who answer too fast. They often learned it by heart.|返事が早すぎる人を見て。覚えておいた言葉のことが多いから。", "담요, 하나 더 있어. …누구 거냐고? 글쎄.|There is one more blanket. ...Whose is it? Well.|毛布、もう一枚あるよ。…誰のかって？さあ。"],
    marie: ["선장 등장! 닻 올릴 준비 됐어?|Your captain is here! Ready to raise the anchor?|船長の登場！いかりを上げる準備はいい？", "상수도를 막으면 마피아가 피를 못 씻어. 꽤 통쾌해!|Block the water supply and the Mafia cannot wash off the blood. So satisfying!|水道を止めればマフィアは血を洗えない。すっきりするよ！", "보물 지도? 사실 반은 내가 그린 거야.|The treasure map? Truth is, I drew half of it.|宝の地図？実は半分は私が描いたんだ。"],
    coral: ["바람이 바뀌었어. 누가 탔네.|The wind changed. Someone came aboard.|風が変わった。誰か乗ったね。", "파도보다 사람을 봐. 방금 어디서 왔는지.|Watch people, not the waves. Where did they just come from?|波より人を見て。今どこから来たのか。", "진주는 조용한 곳에서 자라. 나도 그래.|Pearls grow in quiet places. So do I.|真珠は静かな所で育つ。私もそう。"],
    isla: ["어서 와요! 갑판은 제가 다 닦아 놨어요.|Welcome! I already scrubbed the whole deck.|いらっしゃい！甲板は全部みがいておきました。", "투표할 땐 시각과 장소를 적어요. 그래야 다들 믿어 줘요!|Write the time and place when you vote. That is how people believe you!|投票の時は時刻と場所を書いてね。みんな信じてくれます！", "매듭은 서른 가지 알아요. 하나씩 알려 드릴까요?|I know thirty knots. Shall I teach you one by one?|結び方は三十種類知ってます。一つずつ教えましょうか？"],
    toki: ["수프 식기 전에 왔네. 드문 일이야.|You came before the soup went cold. That's rare.|スープが冷める前に来たね。珍しい。", "사건이 난 시각에 근처에 있던 사람. 그것부터 보면 돼.|Whoever was nearby when it happened. Start with that.|事件の時刻に近くにいた人。まずそこから見ればいい。", "…좋은 아침. 아니, 아무것도 아니야.|...Good morning. No, it's nothing.|…おはよう。ううん、なんでもない。"],
    kyo: ["…왔군. 수프 있어. 식기 전에 먹어.|...You're here. There's soup. Eat before it gets cold.|…来たか。スープがある。冷める前に食え。", "준비가 끝났는데 기다리는 사람. 까닭이 있어.|Someone who is ready, but waits. There's a reason for that.|準備ができているのに待つやつ。理由がある。", "졸리냐고? …5분만 더 있다가.|Am I sleepy? ...In five more minutes.|眠いかって？…あと五分したらな。"],
    nova: ["탑승 확인! 벨트 매, 바로 뜬다!|Boarding confirmed! Buckle up, we are lifting off!|搭乗確認！ベルト締めて、すぐ飛ぶよ！", "지도에서 최근 사건부터 봐. 그 근처에 있던 사람이 수상해!|Look at the latest events on the map first. Whoever was near is suspicious!|地図で最近の事件から見て。その近くにいた人が怪しい！", "별 하나만 골라. 거기까지 태워 줄게.|Pick any star. I will fly you there.|星を一つ選んで。そこまで乗せてあげる。"],
    luna: ["지구 시간으로… 응, 딱 맞게 왔어.|In Earth time... yes, right on time.|地球時間で…うん、ぴったりだね。", "조용해진 사람을 봐. 말이 줄면 이유가 있어.|Watch whoever went quiet. There is a reason they talk less.|静かになった人を見て。口数が減るのには理由がある。", "달은 뒷모습을 보여 주지 않아. 나랑 비슷하지.|The moon never shows its back. A little like me.|月は裏側を見せない。私と似てるね。"],
    stella: ["반짝! 제가 제일 먼저 찾았죠?|Twinkle! I found you first, right?|きらり！私が一番に見つけましたね？", "죽은 사람의 위치 기록도 [참가자]에서 볼 수 있어요.|You can see where the dead have been in [Players] too.|亡くなった人の位置記録も[参加者]で見られます。", "별똥별 봤어요? 소원은 비밀로 할게요.|Did you see the shooting star? My wish is a secret.|流れ星、見ました？願い事はひみつです。"],
    shin: ["아, 안녕하세요. 저, 그… 네. 맞습니다.|Oh, hello. I, um... yes. That's right.|あ、こんにちは。あの、えっと…はい。そうです。", "기록부터 보면 된대요. …저도 어제 찾아봤어요.|They say to start with the records. ...I looked it up yesterday.|記録から見ればいいそうです。…僕も昨日調べました。", "화장실에 잠깐 다녀올게요. 검색은 아니고요.|I'll just be in the bathroom. Not to look anything up.|ちょっとトイレに行ってきます。検索じゃないですよ。"],
    sae: ["12시 34분. 늦었네. 적어 둘게.|12:34. You're late. I'm writing that down.|12時34分。遅刻ね。書いておく。", "말한 시각이랑 기록의 시각, 순서를 봐. 답이 먼저면 이상한 거야.|Check the order of what was said and what was logged. If the answer came first, something's off.|言った時刻と記録の時刻、順番を見て。答えが先なら、おかしいの。", "맞은편 의자? …앉든가.|The chair across from me? ...Sit, if you want.|向かいの椅子？…座れば。"],
    pi: ["커피 완료, 빌드 완료. 시작하자!|Coffee done, build done. Let us start!|コーヒー完了、ビルド完了。始めよう！", "[최근 사건] 근처에 있던 사람부터 뒤지면 빨라.|Search the people near the [Recent Events] first. It is faster.|[最近の事件]の近くにいた人から当たると早いよ。", "이번엔 진짜 안 터져. …아마도.|It really will not crash this time. ...Probably.|今回は本当に落ちない。…たぶん。"],
    ruby: ["왔네. 로그는 정리해 뒀어.|You are here. I sorted the logs.|来たね。ログは整理しておいた。", "시각이 안 맞는 말은 전부 버그야. 표시해 둬.|Any story with the wrong time is a bug. Mark it.|時刻が合わない話は全部バグ。印をつけて。", "주석 한 줄이 사람 하나를 살려. 진짜로.|One line of comment saves a life. Really.|コメント一行が人を一人救う。本当に。"],
    lint: ["오늘도 오타 없이 시작해요.|Let us start today without a typo.|今日も誤字なしで始めましょう。", "어디 있었는지 채팅으로 묻고, 기록과 비교해 보세요.|Ask in chat where they were, then compare it with the record.|どこにいたかチャットで聞いて、記録と比べてください。", "칭찬 한 줄, 적어도 될까요? …잘하고 있어요.|May I write one line of praise? ...You are doing well.|ほめ言葉を一行、書いてもいいですか？…よくできています。"],
  };
  let hero = null, heroSaid = "";
  // 고른 주인공의 그림이 아직 없으면 그림이 있는 사람이 대신 선다.
  const heroNow = () => {
    if (!WORLD.id) return null;
    const drawn = [...(CAST.CREW[WORLD.id] || []), ...(CAST.HEROES[WORLD.id] || [])].filter((who) => TALK[who.id] && CAST.ART[`${WORLD.id}-${who.id}`]);
    return drawn.find((who) => who.id === storyRoute(WORLD.id)) || drawn[0] || null;
  };
  function heroSay(quiet = false) {
    if (!hero) return;
    hero.line = quiet ? 0 : (hero.line + 1) % 3;
    clearTimeout(hero.timer);
    if (!quiet && hero.line === 1) hero.say.textContent = nextTip();
    else hero.say.innerHTML = storyText(TALK[hero.who.id][hero.line]);
    hero.box.classList.remove("is-talking");
    void hero.say.offsetWidth;
    hero.box.classList.add("is-talking");
    hero.live?.setTalking(true);
    hero.timer = setTimeout(() => { hero?.box.classList.remove("is-talking"); hero?.live?.setTalking(false); }, 2_600 + hero.say.textContent.length * 95);
    if (!quiet) playSfx("turn");
  }
  function heroLeave() {
    if (!hero) return;
    clearTimeout(hero.timer); hero.live?.stop?.(); hero.box.remove(); hero = null;
  }
  function heroShow() {
    const who = heroNow(), home = $("homeScreen");
    if (hero && hero.who === who && hero.world === WORLD.id) return;
    heroLeave();
    // 대기실이나 설정 창 뒤에도 메인 화면이 깔려 있다. 그때 세우면 큰 그림이 참가자 칸과 겹친다.
    if (!who || home.classList.contains("hidden") || state.screen !== "homeScreen") return;
    const picture = CAST.live(WORLD.id, who), box = layer("section", "home-hero"), high = picture.face[1];
    box.setAttribute("aria-label", "대표 캐릭터");
    // 누구든 얼굴이 같은 높이에 오도록 그림에서 얼굴이 있는 높이를 알려 준다.
    box.style.setProperty("--face", String(high)); box.style.setProperty("--face-x", String(picture.face[0])); box.style.setProperty("--zoom", (0.18 / picture.face[3]).toFixed(3));
    box.innerHTML = '<span class="home-hero-frame" aria-hidden="true"></span><button type="button" class="home-hero-body" aria-label="말 걸기"><span class="home-hero-art"></span></button><div class="home-hero-say"><b data-raw></b><p role="status" data-raw></p></div>';
    hero = { who, world: WORLD.id, box, say: box.querySelector("p"), line: 0, timer: 0, live: null };
    box.querySelector(".home-hero-say b").textContent = who.name[Math.max(0, ["ko", "en", "ja"].indexOf(LANG.code))];
    box.querySelector("button").addEventListener("click", () => heroSay());
    const mine = hero;
    // 그림을 다 받은 다음에 등장한다. 받지 못하면 메뉴만 있는 화면으로 둔다.
    LIVE.picture(picture.url).then(() => {
      if (hero !== mine) return;
      mine.live = LIVE.mount(box.querySelector(".home-hero-art"), picture, "normal");
      box.classList.add("is-here");
      if (heroSaid !== WORLD.id) { heroSaid = WORLD.id; mine.timer = setTimeout(() => heroSay(true), 900); }
    }).catch(() => { if (hero === mine) heroLeave(); });
  }

  function show() {
    if (typeof state === "undefined" || !document.getElementById("homeProp")) return;
    heroShow();
    undo?.();
    undo = null;
    box = $("homeProp");
    const play = WORLD.id && PLAY[WORLD.id];
    box.classList.toggle("hidden", !play);
    box.replaceChildren();
    if (play) undo = play() || null;
  }
  document.addEventListener("uistylechange", show);
  window.addEventListener("fx:level", () => { heroLeave(); heroShow(); });
  // 다른 화면으로 가면 촛불은 다시 켠다.
  document.addEventListener("screenchange", (event) => {
    if (event.detail === "homeScreen") heroShow(); else heroLeave();
    if (event.detail !== "homeScreen" && document.querySelector(".home-dark")) show();
  });
  if (document.readyState === "complete") show(); else addEventListener("load", show, { once: true });
})();
