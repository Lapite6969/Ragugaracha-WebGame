"use strict";

// 브금. 화면 스타일과 상관없이 고를 수 있고, 고르지 않으면 스타일에 맞는 곡이 나온다.
// 고른 곡의 파일만 받는다. 곡은 끝이 처음과 이어지게 만들어 두어 되풀이해도 끊기지 않는다.
// 무비에서는 잠깐 그 장면의 곡으로, 보스전에서는 그 스타일의 보스 테마로 바뀌었다가 돌아온다.
const MUSIC = (() => {
  // 메인 화면의 곡과 게임(온라인 대전·랭킹전)의 곡을 따로 고른다.
  const KEYS = Object.freeze({ home: "blockout_music", game: "blockout_music_game" });
  // 이름, 한 바퀴의 길이(초). 파일은 앞뒤로 조금 더 길어서 이 길이만큼만 되풀이한다.
  const SONGS = Object.freeze({
    classic: "비 내리는 골목", horror: "안개 숲의 오르골", pink: "과자 마을 산책", cyber: "네온 거리",
    dungeon: "횃불 아래에서", pirate: "순풍의 뱃노래", space: "별 사이로", dev: "새벽의 키보드",
  });
  // 보스 테마. 보스마다 곡이 하나씩 있고 갈래가 모두 다르다. 보스전에서 저절로 나오고, 골라서 늘 들을 수도 있다.
  // -boss 는 테마의 곡이라 그 테마의 캐릭터를 사면 열리고, 번호가 붙은 곡은 그 보스를 사야 열린다.
  const BOSS_SONGS = Object.freeze({
    "classic-boss": "마지막 목격자", "horror-boss": "부서진 태엽", "pink-boss": "심술 가득 장난감 상자", "cyber-boss": "마지막 한 장",
    "dungeon-boss": "무너진 대성당", "pirate-boss": "검은 돛과의 한판", "space-boss": "별을 삼키는 자", "dev-boss": "멈추지 않는 오류",
    "classic-4": "적색 신호", "classic-8": "불 꺼진 무대", "classic-12": "끝나지 않는 사건", "classic-14": "아홉 번째 이름", "classic-18": "생일 폭죽", "classic-20": "빗속의 이름", "classic-26": "제일 큰 거짓말",
    "horror-4": "빈자리 하나", "horror-8": "꺼지지 않는 불", "horror-12": "나가지 마라", "horror-14": "한 걸음 모자란 밤", "horror-18": "빈자리 없는 천막", "horror-20": "좋은 아침",
    "pink-4": "놓지 않는 포옹", "pink-8": "아침이 오지 않는 꿈", "pink-12": "세 번 들은 거짓말", "pink-14": "꼭꼭 숨어라", "pink-18": "셋을 세면", "pink-20": "답장해 줘",
    "cyber-4": "붉은 정체 구간", "cyber-8": "꺼지는 도시", "cyber-12": "지켜", "cyber-14": "30초 뒤의 나", "cyber-18": "마지막 1초", "cyber-20": "덮어쓰기",
    "dungeon-4": "닫힌 문", "dungeon-8": "끝나지 않는 연주회", "dungeon-12": "거짓을 태우는 빛", "dungeon-14": "내 것이 아닌 그림자", "dungeon-18": "부러지지 않는 검", "dungeon-20": "빌린 얼굴",
    "pirate-4": "닻을 내려라", "pirate-8": "깊은 바다의 불빛", "pirate-12": "조준, 발사", "pirate-14": "그만 부르고 싶은 노래", "pirate-18": "한 번만 더, 불꽃놀이", "pirate-20": "하다 만 이야기",
    "space-4": "멈추면 따라잡힌다", "space-8": "별 없는 하늘", "space-12": "별의 올가미", "space-14": "한 사람분의 산소", "space-18": "마지막 별빛", "space-20": "열일곱 번째 똑딱",
    "dev-4": "네가 먼저 놓아줘", "dev-8": "저장하지 않은 어제", "dev-12": "오류 312건", "dev-14": "네가 진짜야", "dev-18": "아직 커지는 중", "dev-20": "관리자 권한",
  });
  // 어두운 쪽의 곡. 이야기가 무너지기 시작하는 뒤쪽 절반에서 저절로 나온다. 자기 곡이 있는 주인공은 그 곡이, 없으면 테마의 곡이 나온다.
  const DARK_SONGS = Object.freeze({
    "classic-dark": "새벽 세 시의 발소리", "horror-dark": "빈 식탁", "pink-dark": "혼자 도는 목마", "cyber-dark": "지워진 명단",
    "dungeon-dark": "거울 앞의 가면", "pirate-dark": "안개 속의 노", "space-dark": "남은 별 하나", "dev-dark": "읽지 않은 승인",
    "classic-mio-dark": "젖은 계단", "cyber-rei-dark": "오전 네 시, 오후 네 시", "dungeon-kai-dark": "끝없는 첫 층", "pirate-nagi-dark": "폭풍 한가운데", "space-toki-dark": "다시, 첫 번째", "dev-shin-dark": "모른다는 말",
  });
  const LONG = Object.freeze({ "classic-boss": 100.4651, "horror-boss": 109.7143, "pink-boss": 102.4, "cyber-boss": 104.7273, "dungeon-boss": 102.8571, "pirate-boss": 101.0526, "space-boss": 102.8571, "dev-boss": 103.2258, "classic": 49.2308, "classic-love": 58.1818, "classic-act": 29.0909, "horror": 49.6552, "horror-love": 64.0, "horror-act": 30.9677, "pink": 33.1034, "pink-love": 45.7143, "pink-act": 25.2632, "cyber": 36.9231, "cyber-love": 48.0, "cyber-act": 27.4286, "dungeon": 32.7273, "dungeon-love": 50.5263, "dungeon-act": 28.2353, "pirate": 20.8696, "pirate-love": 53.3333, "pirate-act": 27.4286, "space": 43.6364, "space-love": 61.9355, "space-act": 30.0, "dev": 43.6364, "dev-love": 51.8919, "dev-act": 26.6667, "classic-4": 95.228, "classic-8": 119.008, "classic-12": 83.08, "classic-14": 89.321, "classic-18": 88.083, "classic-20": 105.979, "horror-4": 102.904, "horror-8": 114.696, "horror-12": 103.161, "horror-14": 89.745, "horror-18": 87.773, "horror-20": 106.497, "pink-4": 115.955, "pink-8": 115.564, "pink-12": 103.778, "pink-14": 89.933, "pink-18": 81.256, "pink-20": 103.955, "cyber-4": 86.26, "cyber-8": 95.696, "cyber-12": 92.36, "cyber-14": 99.339, "cyber-18": 91.676, "cyber-20": 105.942, "dungeon-4": 103.094, "dungeon-8": 101.941, "dungeon-12": 105.283, "dungeon-14": 83.479, "dungeon-18": 82.412, "dungeon-20": 97.013, "pirate-4": 95.161, "pirate-8": 113.228, "pirate-12": 94.617, "pirate-14": 101.655, "pirate-18": 84.485, "pirate-20": 110.249, "space-4": 89.685, "space-8": 132.701, "space-12": 106.183, "space-14": 115.843, "space-18": 120.367, "space-20": 108.62, "dev-4": 98.347, "dev-8": 109.904, "dev-12": 100.433, "dev-14": 118.34, "dev-18": 95.796, "dev-20": 114.094, "classic-26": 103.122, "classic-dark": 137.169, "horror-dark": 152.901, "pink-dark": 103.217, "cyber-dark": 130.674, "dungeon-dark": 152.443, "pirate-dark": 188.049, "space-dark": 145.24, "dev-dark": 109.384, "classic-mio-dark": 167.134, "cyber-rei-dark": 147.207, "dungeon-kai-dark": 171.453, "pirate-nagi-dark": 106.883, "space-toki-dark": 122.413, "dev-shin-dark": 111.16 });
  const SKIP = 0.12;
  let context = null, out = null, playing = null, scene = "", wanted = "", asked = 0, hearing = null;
  const files = new Map();
  // 테마의 곡은 그 테마의 캐릭터나 보스를, 보스의 곡은 그 보스를 산 사람만 배경음악으로 고를 수 있다. 보스전에서는 누구에게나 나온다.
  // 24번 보스는 다른 이야기에서 쫓아오는 주인공이다. 그 사람의 어두운 곡이 곧 보스의 곡이다.
  const RIVAL_SONGS = Object.freeze(Object.fromEntries(Object.keys(DARK_SONGS).filter((id) => id.split("-").length === 3).map((id) => [`${id.split("-")[0]}-24`, id])));
  const bossTitle = (id) => BOSS_SONGS[id] || DARK_SONGS[RIVAL_SONGS[id]];
  const isTheme = (id) => id.endsWith("-boss") || id.endsWith("-dark");
  const openDark = (id, owned) => { const [world, hero] = id.slice(0, -5).split("-"); return hero ? owned.includes(`who-${world}-${hero}`) || owned.includes(`boss-${world}-24`) : SKINS.hasSong(world, owned); };
  const isLocked = (id) => { const owned = typeof progressUi === "object" ? progressUi.data?.looks?.owned || [] : []; return DARK_SONGS[id] ? !openDark(id, owned) : BOSS_SONGS[id] ? !(isTheme(id) ? SKINS.hasSong(id.slice(0, -5), owned) : owned.includes(`boss-${id}`)) : Boolean(SONGS[id]) && !SKINS.hasTheme(id, owned); };
  // 하나로 고르던 때의 곡은 게임에도 그대로 이어 준다.
  try { const old = localStorage.getItem(KEYS.home); if (old && localStorage.getItem(KEYS.game) === null) localStorage.setItem(KEYS.game, old); } catch { /* 저장소를 못 쓰면 테마에 맞춘다. */ }
  const choice = (place) => { try { const picked = localStorage.getItem(KEYS[place]) || "auto"; return isLocked(picked) ? "auto" : picked; } catch { return "auto"; } };
  const inMatch = () => state.screen === "gameScreen" && Boolean(state.game && !state.tutorialMode && !state.room?.story);
  // 곡을 고르는 창에서 보고 있는 쪽. 다른 쪽 곡을 골라도 지금 나오는 곡은 바뀌지 않는다.
  let tab = "";
  const here = () => inMatch() ? "game" : "home";
  const placeNow = () => tab || here();
  const level = () => Math.max(0, Math.min(1, volume.music / 100)) ** 1.6 * (window.VoiceChat?.live ? 0.35 : 1);
  function nameNow() {
    if (hearing) return "";
    if (scene) return volume.music ? scene : "";
    const picked = choice(here());
    if (!volume.music || picked === "off") return "";
    // 이야기의 보스전에서는 고른 곡과 상관없이 그 보스의 곡이 나온다.
    if (state.room?.story && bossFight()) return bossSong();
    if (picked === "auto" && reading()) return darkNow() || worldNow();
    return titleBy(picked) ? picked : bossFight() ? bossSong() : worldNow();
  }
  const titleBy = (id) => SONGS[id] || BOSS_SONGS[id] || DARK_SONGS[id];
  const reading = () => document.body.classList.contains("story-talking") && typeof story === "object" && Boolean(story.world);
  // 어두운 곡은 그 이야기에서 정말로 무거워지는 장면에서만 나온다. 자리는 이야기마다 다르다(새 이야기를 넣을 때 함께 적는다).
  const DARK_PARTS = Object.freeze({
    "classic-mio": [13, 15], "classic-haru": [9, 10, 11, 14], "classic-aoi": [7], "horror-sayo": [8, 12, 13], "horror-ren": [6, 9, 11, 12], "horror-kaya": [5, 6],
    "pink-momo": [9, 14], "pink-yume": [9, 11, 12], "pink-hina": [8], "cyber-rei": [4, 9, 10, 13], "cyber-jin": [3, 11, 14], "cyber-aki": [8],
    "dungeon-kai": [5, 10, 11], "dungeon-saya": [4, 9, 13], "dungeon-risa": [6, 7], "pirate-nagi": [12, 16], "pirate-shiori": [9, 11], "pirate-umi": [7],
    "space-toki": [9, 10], "space-kyo": [3, 8, 10], "space-arisa": [6], "dev-shin": [6, 10], "dev-sae": [6, 7, 9], "dev-chise": [5, 7],
  });
  const darkNow = () => { const tale = `${story.world}-${storyRoute(story.world)}`; return !DARK_PARTS[tale]?.includes(story.part) ? "" : DARK_SONGS[`${tale}-dark`] ? `${tale}-dark` : `${story.world}-dark`; };
  // 이야기를 읽거나 이야기의 실전을 하는 동안에는 화면의 테마가 달라도 그 이야기의 곡이 나온다.
  const worldNow = () => state.room?.story?.world || (document.body.classList.contains("story-talking") && typeof story === "object" && story.world) || uiStyle();
  // 지금 싸우는 보스의 곡. 보스가 없는 실전에서는 테마의 싸움 곡이 나온다.
  const bossSong = () => { const world = worldNow(), stage = state.room?.boss?.stage || state.room?.story?.stage, id = `${world}-${stage}`; return BOSS_SONGS[id] ? id : RIVAL_SONGS[id] || `${world}-boss`; };
  const bossFight = () => state.screen === "gameScreen" && Boolean(state.game && !state.game.ended && !state.tutorialMode && (state.room?.boss || state.room?.story?.phase));
  // 보스전이 시작되거나 끝나면 곡을 바꾼다. 그대로면 아무것도 하지 않는다.
  function follow() { if (hearing && (scene || bossFight())) hush(); else if (nameNow() !== wanted) void update(); }
  function load(name) {
    if (!files.has(name)) {
      const job = fetch(`./assets/music/${name}.mp3?v=15`).then((response) => { if (!response.ok) throw new Error(String(response.status)); return response.arrayBuffer(); }).then((data) => context.decodeAudioData(data));
      job.catch(() => files.delete(name));
      files.set(name, job);
      // 풀어 놓은 소리는 자리를 많이 차지하므로 최근 두 곡만 둔다.
      for (const old of [...files.keys()].slice(0, -2)) if (old !== playing?.name) files.delete(old);
    }
    return files.get(name);
  }
  function fade(track, to, seconds) {
    const now = context.currentTime, { gain } = track.volume;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(Math.max(gain.value, 0.0001), now);
    gain.exponentialRampToValueAtTime(Math.max(to, 0.0001), now + seconds);
  }
  function drop(seconds = 1.2) {
    if (!playing) return;
    const old = playing;
    playing = null;
    fade(old, 0, seconds);
    old.source.stop(context.currentTime + seconds + 0.05);
  }
  async function update(seconds = 1.6) {
    const name = nameNow();
    wanted = name;
    if (!context) return;
    if (!name) { drop(0.6); return; }
    if (playing?.name === name) { fade(playing, level(), 0.3); return; }
    const turn = ++asked;
    let sound;
    try { sound = await load(name); } catch { return; }
    if (turn !== asked || wanted !== name) return;
    drop(seconds);
    const source = context.createBufferSource(), gain = context.createGain(), length = LONG[name] || sound.duration - SKIP * 2;
    source.buffer = sound;
    source.loop = true;
    source.loopStart = SKIP;
    source.loopEnd = Math.min(sound.duration, SKIP + length);
    gain.gain.value = 0.0001;
    source.connect(gain).connect(out);
    source.start(0, SKIP);
    playing = { name, source, volume: gain };
    fade(playing, level(), seconds);
  }
  // 상점의 미리듣기. 곡마다 가장 강한 30초만 잘라 둔 작은 파일을 튼다. 듣는 동안 배경음악과 게임 소리는 쉬고, 멈추면 돌아온다.
  // 같은 곡을 다시 누르면 멈춘다. tell 은 상태가 바뀔 때마다 부른다(받지 못했으면 true).
  const clips = new Map();
  function hush() {
    if (!hearing) return;
    const { source, volume: gain, tell } = hearing;
    hearing = null;
    if (source) { source.onended = null; fade({ volume: gain }, 0, 0.25); source.stop(context.currentTime + 0.3); }
    tell();
    void update(1.2);
  }
  async function hear(id, tell) {
    const again = hearing?.id === id;
    hush();
    if (again || !bossTitle(id)) return;
    wake();
    if (!context) { tell(true); return; }
    const mine = hearing = { id, tell, since: 0 };
    tell();
    void update();
    if (!clips.has(id)) clips.set(id, fetch(`./assets/music/hear/${id}.mp3?v=15`).then((response) => { if (!response.ok) throw new Error(String(response.status)); return response.arrayBuffer(); }).then((data) => context.decodeAudioData(data)));
    let sound;
    try { sound = await clips.get(id); } catch { clips.delete(id); if (hearing === mine) { hush(); tell(true); } return; }
    if (hearing !== mine) return;
    for (const old of [...clips.keys()].slice(0, -3)) if (old !== id) clips.delete(old);
    const source = mine.source = context.createBufferSource(), gain = mine.volume = context.createGain();
    source.buffer = sound;
    gain.gain.value = Math.max(0.9, level()); // 직접 눌러 듣는 곡이라 배경음악 크기와 상관없이 크게 튼다.
    source.connect(gain).connect(out);
    source.onended = () => { if (hearing === mine) hush(); };
    source.start();
    mine.since = performance.now();
    tell();
  }
  // 브라우저는 한 번 누르기 전에는 소리를 막는다. 처음 누를 때 켠다.
  function wake() {
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      context = new Audio();
      out = context.createGain();
      out.connect(context.destination);
      void update();
    } else if (context.state !== "running" && !document.hidden) void context.resume();
  }
  function choose(id) {
    // 게임 중에는 상점이 화면을 가리므로 안내만 한다.
    if (isLocked(id)) { if (state.game && !state.game.ended) toast("상점에서 사면 쓸 수 있습니다. 상점은 게임이 끝난 뒤에 열어 주세요."); else void showSkinStore(id.split("-")[0], BOSS_SONGS[id] && !isTheme(id) ? "boss" : "who"); return; }
    try { localStorage.setItem(KEYS[placeNow()], id); } catch { /* 저장하지 못해도 이번에는 바뀐다. */ }
    wake();
    void update(0.7);
    render();
    if (id !== "off" && placeNow() !== here()) toast(here() === "home" ? "게임을 시작하면 이 음악이 나옵니다." : "메인 화면으로 가면 이 음악이 나옵니다.");
  }
  // 무비와 보스전이 잠깐 다른 곡을 쓴다. 빈 이름이면 고른 곡으로 돌아간다.
  function setScene(name, seconds) { if (scene === name) return; scene = name; void update(seconds); }
  // 음성 안내가 나오는 동안에는 잠깐 작게 한다.
  function duck(on) { if (playing) fade(playing, level() * (on ? 0.45 : 1), on ? 0.15 : 0.8); }
  // 무비의 영상에는 소리가 들어 있다. 그동안 곡은 멎었다가 돌아온다.
  function rest(on) { if (playing) fade(playing, on ? 0 : level(), on ? 0.08 : 0.5); }
  // 곡 고르는 창을 열거나(place 를 비우면 지금 있는 곳) 닫는다.
  function open(place = "") { tab = KEYS[place] ? place : here(); render(); }
  function close() { if (!tab) return; tab = ""; if (state.screen === "settingsScreen") paintPlaces(); }
  // 설정 화면에 적는 지금 곡의 이름
  const titleOf = (place) => { const id = choice(place); return id === "auto" ? "테마에 맞춤" : id === "off" ? "끄기" : titleBy(id); };
  function paintPlaces() { for (const place of Object.keys(KEYS)) { const name = document.querySelector(`[data-music-open="${place}"] small`); if (name) name.textContent = LANG.t(titleOf(place)); } }
  function render() {
    const list = document.getElementById("musicList");
    if (!list) return;
    const now = choice(placeNow()), side = (place, name, about) => `<button type="button" data-music-place="${place}" aria-pressed="${placeNow() === place}"><b>${name}</b><small>${about}</small></button>`, tile = (id, name) => `<button type="button" data-music="${id}" aria-pressed="${now === id}"><b${isLocked(id) ? ' class="is-locked"' : ""}>${name}</b></button>`;
    // 고를 수 있는 곡과 지금 테마의 곡만 보인다.
    const bosses = Object.entries({ ...DARK_SONGS, ...BOSS_SONGS }).filter(([id]) => id.startsWith(`${uiStyle()}-`) || !isLocked(id));
    setMarkup(document.getElementById("musicPlace"), side("home", "메인 화면", "대기실 포함") + side("game", "게임", "온라인 대전·랭킹전"));
    setMarkup(list, `${tile("auto", "테마에 맞춤")}${Object.entries(SONGS).map(([id, name]) => tile(id, name)).join("")}${tile("off", "끄기")}${Object.keys(SONGS).some(isLocked) ? "<p>테마의 캐릭터를 사면 그 테마의 음악을 고를 수 있습니다.</p>" : ""}
      <details class="music-bosses"${BOSS_SONGS[now] || DARK_SONGS[now] ? " open" : ""}><summary>어두운 곡과 보스 테마곡 고르기</summary><div>${bosses.map(([id, name]) => tile(id, name)).join("")}</div>${bosses.some(([id]) => isLocked(id) && !isTheme(id)) ? "<p>보스를 사면 그 보스의 곡을 고를 수 있습니다.</p>" : ""}</details>`);
  }
  for (const type of ["pointerup", "touchend", "keydown"]) document.addEventListener(type, wake, { passive: true, capture: true });
  document.addEventListener("visibilitychange", () => { if (document.hidden) hush(); if (context) void (document.hidden ? context.suspend() : context.resume()); });
  document.addEventListener("uistylechange", () => void update());
  document.addEventListener("screenchange", follow);
  return Object.freeze({ choose, open, close, titleOf, setScene, follow, duck, rest, render, update, hear, hush, bossTitle, SONGS, BOSS_SONGS, DARK_SONGS, RIVAL_SONGS, get hearing() { return hearing && { id: hearing.id, since: hearing.since }; }, get name() { return playing?.name || ""; }, get context() { return context; } });
})();
