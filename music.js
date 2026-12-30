"use strict";

// 브금. 화면 스타일과 상관없이 고를 수 있고, 고르지 않으면 스타일에 맞는 곡이 나온다.
// 고른 곡의 파일만 받는다. 곡은 끝이 처음과 이어지게 만들어 두어 되풀이해도 끊기지 않는다.
// 무비에서는 잠깐 그 장면의 곡으로, 보스전에서는 그 스타일의 보스 테마로 바뀌었다가 돌아온다.
const MUSIC = (() => {
  const KEY = "blockout_music";
  // 이름, 한 바퀴의 길이(초). 파일은 앞뒤로 조금 더 길어서 이 길이만큼만 되풀이한다.
  const SONGS = Object.freeze({
    classic: "비 내리는 골목", horror: "안개 숲의 오르골", pink: "과자 마을 산책", cyber: "네온 거리",
    dungeon: "횃불 아래에서", pirate: "순풍의 뱃노래", space: "별 사이로", dev: "새벽의 키보드",
  });
  // 보스 테마. 스타일마다 갈래가 다르다. 보스전에서 저절로 나오고, 골라서 늘 들을 수도 있다.
  const BOSS_SONGS = Object.freeze({
    "classic-boss": "마지막 목격자", "horror-boss": "부서진 태엽", "pink-boss": "심술 가득 장난감 상자", "cyber-boss": "마지막 한 장",
    "dungeon-boss": "무너진 대성당", "pirate-boss": "검은 돛과의 한판", "space-boss": "별을 삼키는 자", "dev-boss": "멈추지 않는 오류",
  });
  const LONG = Object.freeze({ "classic-boss": 100.4651, "horror-boss": 109.7143, "pink-boss": 102.4, "cyber-boss": 104.7273, "dungeon-boss": 102.8571, "pirate-boss": 101.0526, "space-boss": 102.8571, "dev-boss": 103.2258, "classic": 49.2308, "classic-love": 58.1818, "classic-act": 29.0909, "horror": 49.6552, "horror-love": 64.0, "horror-act": 30.9677, "pink": 33.1034, "pink-love": 45.7143, "pink-act": 25.2632, "cyber": 36.9231, "cyber-love": 48.0, "cyber-act": 27.4286, "dungeon": 32.7273, "dungeon-love": 50.5263, "dungeon-act": 28.2353, "pirate": 20.8696, "pirate-love": 53.3333, "pirate-act": 27.4286, "space": 43.6364, "space-love": 61.9355, "space-act": 30.0, "dev": 43.6364, "dev-love": 51.8919, "dev-act": 26.6667 });
  const SKIP = 0.12;
  let context = null, out = null, playing = null, scene = "", wanted = "", asked = 0;
  const files = new Map();
  // 보스 테마곡은 그 스타일의 보스를 산 사람만 배경음악으로 고를 수 있다. 보스전에서는 누구에게나 나온다.
  const isLocked = (id) => { const looks = typeof progressUi === "object" ? progressUi.data?.looks : null; return Boolean(BOSS_SONGS[id] && looks?.bossSale && !looks.owned.some((item) => item.startsWith(`boss-${id.slice(0, -5)}-`))); };
  const choice = () => { try { const picked = localStorage.getItem(KEY) || "auto"; return isLocked(picked) ? "auto" : picked; } catch { return "auto"; } };
  const level = () => Math.max(0, Math.min(1, volume.music / 100)) ** 1.6 * (window.VoiceChat?.live ? 0.35 : 1);
  function nameNow() {
    if (scene) return volume.music ? scene : "";
    const picked = choice();
    if (!volume.music || picked === "off") return "";
    return SONGS[picked] || BOSS_SONGS[picked] ? picked : bossFight() ? `${uiStyle()}-boss` : uiStyle();
  }
  const bossFight = () => state.screen === "gameScreen" && Boolean(state.game && !state.game.ended && !state.tutorialMode && (state.room?.boss || state.room?.story?.phase));
  // 보스전이 시작되거나 끝나면 곡을 바꾼다. 그대로면 아무것도 하지 않는다.
  function follow() { if (nameNow() !== wanted) void update(); }
  function load(name) {
    if (!files.has(name)) {
      const job = fetch(`./assets/music/${name}.mp3?v=4`).then((response) => { if (!response.ok) throw new Error(String(response.status)); return response.arrayBuffer(); }).then((data) => context.decodeAudioData(data));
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
    if (isLocked(id)) { if (state.game && !state.game.ended) toast("보스를 사면 들을 수 있습니다. 상점은 게임이 끝난 뒤에 열어 주세요."); else void showSkinStore(id.slice(0, -5), "boss"); return; }
    try { localStorage.setItem(KEY, id); } catch { /* 저장하지 못해도 이번에는 바뀐다. */ }
    wake();
    void update(0.7);
    render();
  }
  // 무비와 보스전이 잠깐 다른 곡을 쓴다. 빈 이름이면 고른 곡으로 돌아간다.
  function setScene(name, seconds) { if (scene === name) return; scene = name; void update(seconds); }
  // 음성 안내가 나오는 동안에는 잠깐 작게 한다.
  function duck(on) { if (playing) fade(playing, level() * (on ? 0.45 : 1), on ? 0.15 : 0.8); }
  function render() {
    const list = document.getElementById("musicList");
    if (!list) return;
    const now = choice(), tile = (id, label, more = "") => `<button type="button" data-music="${id}" aria-pressed="${now === id}">${label}${more}</button>`;
    setMarkup(list, `${tile("auto", "<b>화면 스타일에 맞춤</b>")}${Object.entries(SONGS).map(([id, name]) => tile(id, `<b>${name}</b>`)).join("")}${tile("off", "<b>끄기</b>")}
      <details class="music-bosses"${BOSS_SONGS[now] ? " open" : ""}><summary>보스 테마곡 고르기</summary>${Object.keys(BOSS_SONGS).some(isLocked) ? "<p>보스를 사면 그 스타일의 곡을 고를 수 있습니다.</p>" : ""}<div>${Object.entries(BOSS_SONGS).map(([id, name]) => tile(id, `<b${isLocked(id) ? ' class="is-locked"' : ""}>${name}</b>`)).join("")}</div></details>`);
  }
  for (const type of ["pointerup", "touchend", "keydown"]) document.addEventListener(type, wake, { passive: true, capture: true });
  document.addEventListener("visibilitychange", () => { if (context) void (document.hidden ? context.suspend() : context.resume()); });
  document.addEventListener("uistylechange", () => void update());
  document.addEventListener("screenchange", follow);
  return Object.freeze({ choose, setScene, follow, duck, render, update, SONGS, BOSS_SONGS, get name() { return playing?.name || ""; }, get context() { return context; } });
})();
