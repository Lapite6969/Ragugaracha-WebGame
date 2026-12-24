"use strict";

const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const storeRead = (key, fallback) => { try { const value = localStorage.getItem(key); return value === null ? fallback : value; } catch { return fallback; } };
const storeWrite = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode: keep this session in memory */ } };
const makeId = (prefix = "id") => `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
const SKIP_BALLOT = "__skip__";
const pointerFirstActivatedButtons = new WeakSet();
const pendingPointerFirstActions = new Map();
let pendingPointerClick = null;
let pointerFirstActionDispatcherInstalled = false;
const JOB_OPTIONS = Object.freeze([
  ["civilian", "일반인", false], ["impersonator", "사칭", true], ["power_worker", "전력관리자", true],
  ["agitator", "선동가", true], ["social_admin", "SNS관리자", true], ["politician", "정치인", true], ["bus_union", "버스노조", true], ["racer", "레이서", true],
]);
const BUILTIN_ROOM_PRESETS = Object.freeze([
  { id: "quick", name: "찍먹", durationMinutes: 15, maxPlayers: 7, mafiaCount: 1, bannedJobs: [] },
  { id: "middle", name: "중간", durationMinutes: 25, maxPlayers: 12, mafiaCount: 2, bannedJobs: [] },
]);
const jobLabel = (jobId) => JOB_OPTIONS.find(([id]) => id === jobId)?.[1] || "일반인";
const maxMafiaCountFor = (players) => Math.max(1, Math.min(5, Math.floor(players / 5)));
const SFX = Object.freeze({
  start: "./assets/sfx/game-start.ogg",
  win: "./assets/sfx/game-win.ogg",
  lose: "./assets/sfx/game-over.ogg",
  click: "./assets/sfx/ui-click.wav",
  key: "./assets/sfx/typing-key.wav",
});
const RANKING_RESET_VERSION = "2026-12-21-win95";
if (storeRead("blockout_ranking_reset_version", "") !== RANKING_RESET_VERSION) {
  storeWrite("blockout_scores", "{}");
  storeWrite("blockout_ranking_reset_version", RANKING_RESET_VERSION);
}
const VOICE = Object.freeze({
  gameStarted: "./assets/sfx/tts/game-started.wav",
  voteStarted: "./assets/sfx/tts/vote-start.wav",
  assassinated: "./assets/sfx/tts/assassinated.wav",
  mafiaVictory: "./assets/sfx/tts/mafia-victory.wav",
  citizenVictory: "./assets/sfx/tts/citizen-victory.wav",
});
const sfxPlayers = new Map();
let voiceQueueTail = Promise.resolve();
let lastTypingSfxAt = 0;

const state = {
  userId: storeRead("blockout_user_id", makeId("guest")),
  accountId: storeRead("blockout_account_id", storeRead("blockout_user_id", "guest")),
  nickname: storeRead("blockout_nickname", "게스트"),
  screen: "homeScreen",
  room: null,
  game: null,
  currentChannel: "general",
  googleClientId: "",
  googleProfile: null,
  googleInitialized: false,
  googleConfigLoaded: false,
  googleConfigReady: false,
  googleRenderTimer: null,
  toastTimer: null,
  onlineReady: false,
  onlineConnected: false,
  roomListConnectionFailed: false,
  onlineRanking: [],
  onlineLastStartedAt: 0,
  onlineShownEndAt: 0,
  onlineShownLiveAt: 0,
  onlineShownVoteKey: "",
  onlineShownVoteEndKey: "",
  onlineStartCutinPending: false,
  onlineGameAbandoned: false,
  onlineTickerId: null,
  onlineSettingsTimer: null,
  voteChatDraft: "",
  localVoteDraft: null,
  transitDestinationPickMode: false,
  selectedMapTransitDestination: null,
  playerColorAssignments: new Map(),
  selectedAgitatorRegions: [],
  mapCamera: { scale: 1, x: 0, y: 0 },
  mapGesture: null,
  mapSuppressClickUntil: 0,
  selectedPlayerId: null,
  playerListScrollTop: 0,
  socialMapPins: new Set(),
  hiddenPlayerLocationIds: new Set(),
  subscriptionGridPickMode: false,
  selectedSubscriptionCells: [],
  pendingSubscriptionSave: null,
  appUnread: { chat: false, social: false, vote: false, subscriptions: false },
  appWindowZIndex: 12,
  appWindowGesture: null,
  quickActionsOpen: true,
  gameTaskbarQuestEnabled: true,
  gameTaskbarRecommendation: "",
  gameTaskbarRecommendationUntil: 0,
  gameTaskbarRecommendationPool: [],
  gameTaskbarCompletedRecommendations: [],
  gameTaskbarMatchKey: 0,
  assistantUiExecution: null,
  assistantUiRunningKey: "",
  lastAssistantUiActionKey: "",
  assistantUiChurchPointerId: 0,
  gameActionNavigation: null,
  gameActionPickerOpen: false,
  lastSystemGuideEventId: "",
  lastObservedPowerActive: null,
  lastObservedPowerTaskKey: "",
  lastObservedVoteGuideKey: "",
  prayerUiOpen: false,
  prayerLocalHolding: false,
  prayerLocalHeldAt: 0,
  prayerHeartbeatId: null,
  prayerUiTickerId: null,
  prayerDragPointerId: null,
  prayerHandRatio: 0.78,
  prayerUiLastTickAt: 0,
  tutorialPrayerComplete: false,
  pendingSecretRoomId: null,
  rooms: [],
  tutorialStepIndex: -1,
  tutorialMode: false,
  tutorialMockMode: false,
  tutorialScene: "",
  tutorialRenderedStepIndex: -1,
  tutorialTargetSelector: "",
  tutorialPrevious: null,
  tutorialChapterIndex: -1,
  tutorialEndIndex: 0,
  tutorialTargetRetryStep: -1,
  tutorialPickerFromTutorial: false,
  tutorialNoticeNeedsClick: false,
  tutorialBlockedClickAt: 0,
  tutorialTickerId: null,
  facilityPuzzles: { garage: null, restaurant: null },
  facilityPuzzlePending: null,
  facilityPuzzleRefreshTimers: { garage: null, restaurant: null },
  restaurantSoupIdleTimer: null,
  tutorialMiniGameActions: new Set(),
};
const TUTORIAL_ACTION_DELAY_MS = 4_000;
const TUTORIAL_STEPS = Object.freeze([
 {topic:"게임의 진행",scene:"overview",passive:true,target:"#gameScreen .match-bar",guide:"게임은 이동·추리·투표·승패 확인 순서입니다. 초록 테두리는 설명 대상이며, 앱 버튼은 작동하지 않습니다."},
 {topic:"게임의 진행",scene:"overview",passive:true,target:"#phoneHome .phone-home-heading",guide:"생존 인원과 내 역할을 확인합니다. 시민은 기록과 제보로 마피아를 찾고, 마피아는 시민 수와 같아질 때까지 암살하면 승리합니다."},
 {topic:"게임의 진행",scene:"overview",passive:true,target:"#openPlayers",guide:"참가자 앱은 생존 상태와 위치 기록을 확인하는 곳입니다. 창은 앱을 다시 누르거나 ×로 닫습니다."},
 {topic:"게임의 진행",scene:"overview",passive:true,target:"#openMap",guide:"지도에서 참가자와 시설 위치를 봅니다. 버스는 맵 이동의 필수 수단으로, 어몽어스처럼 맵을 오가며 위치를 확인하는 방식과 비슷합니다."},
 {topic:"게임의 진행",scene:"overview",passive:true,target:"#openTransport",guide:"버스 앱에서 목적지를 고르고, 도착까지의 경로와 시간을 확인합니다."},
 {topic:"게임의 진행",scene:"overview",passive:true,target:"#openMessenger",guide:"전체 채팅은 모든 생존자가 대화하는 곳입니다. 투표가 열리면 투표 채팅을 사용합니다."},
 {topic:"게임의 진행",scene:"overview",passive:true,target:"#openSNS",guide:"SNS는 목격 행인의 증언 게시판입니다. 일반적인 마피아 게임의 낮 토론처럼 단서를 모으고, 목격 글 위치와 참가자 기록을 비교합니다."},
 {topic:"게임의 진행",scene:"overview",passive:true,target:"#openSubscriptions",guide:"알림 설정은 선택한 참가자와 지도 칸의 새 위치 기록·목격 글 알림을 모아 보여줍니다."},
 {topic:"게임의 진행",scene:"overview",passive:true,target:"#openVote",guide:"투표 채팅에서 제안과 토론을 확인하고 투표합니다."},
 {topic:"게임의 진행",scene:"overview",passive:true,target:"#openRulesApp",guide:"게임 규칙 앱에서 기본 진행과 세부 규칙을 다시 볼 수 있습니다."},
 {topic:"게임의 진행",scene:"overview",passive:true,target:"#gameActionPanel .action-panel-titlebar",guide:"빠른 행동 창에는 지금 쓸 수 있는 능력과 시설 행동, 남은 시간이 표시됩니다."},
 {topic:"게임의 진행",scene:"overview",passive:true,target:"#closeGameActionPanel",guide:"빠른 행동 창은 이 ×로 접고, 작업 표시줄의 빠른 행동 버튼으로 다시 엽니다."},
 {topic:"게임의 진행",scene:"overview",passive:true,target:"#phoneAppName",guide:"작업 표시줄에는 현재 연 앱 이름이 나타납니다. 앱 아이콘을 다시 누르거나 창의 ×를 눌러 닫을 수 있습니다."},
 {topic:"게임의 진행",scene:"overview",passive:true,target:"#gameTaskbarNotice",guide:"작업 표시줄 오른쪽 할 일 버튼에서 현재 안내를 보고, 다시 누르면 행동 목록을 닫습니다."},
 {topic:"게임의 진행",scene:"overview",passive:true,target:"#exitGameButton",guide:"게임 나가기는 진행 중인 게임을 떠나는 버튼입니다. 이 설명 챕터에서는 화면을 가리키기만 합니다."},
 {topic:"버스 이용",scene:"transit",situation:"먼저 버스 앱을 연 뒤 목적지를 정합니다.",target:"#openTransport",text:"버스 앱을 열어 목적지를 고르세요. 참가자나 시설 핀을 선택해야 버스가 출발하고 경로와 도착 시간이 표시됩니다."},
 {topic:"버스 이용",scene:"transit",situation:"시민은 지도를 열고 다른 참가자나 시설 핀을 목적지로 고릅니다.",target:"#chooseTransitDestination",app:"transport",text:"이 버튼은 목적지 선택 지도를 엽니다. 지도에서 핀을 직접 눌러야 이동 경로가 정해집니다. 튜토리얼 이동은 4초로 줄였습니다."},
 {topic:"버스 이용",scene:"transit",situation:"대중교통 앱에서 다른 참가자나 시설을 목적지로 고릅니다.",target:"#gangnamMap .map-facility-marker[data-transit-destination='true']",app:"map",text:"시설 핀을 목적지로 고르세요. 버스가 그곳까지 이동합니다."},
 {topic:"버스 이용",scene:"transit",situation:"선택한 목적지가 지도에 표시되었습니다.",target:"#confirmMapTransit",app:"map",text:"이동을 눌러 버스를 출발시키세요."},
 {topic:"순간이동과 암살",scene:"mafia",situation:"마피아는 참가자 위치를 추적해 가까이 이동한 뒤 암살을 시도합니다.",target:"#openPlayers",home:true,text:"위치 정보는 추리 단서입니다. 마피아는 실시간 위치, 시민은 1분 30초 간격 기록과 500m 안의 실시간 위치를 확인합니다."},
 {topic:"순간이동과 암살",scene:"mafia",situation:"마피아는 참가자 위치를 추적해 가까이 이동한 뒤 암살을 시도합니다.",target:"#gamePlayersAppList [data-teleport-x]",app:"players",text:"마피아는 시민 가까이 가야 암살할 수 있습니다. 튜토리얼 순간이동 대기시간은 4초입니다."},
 {topic:"순간이동과 암살",scene:"mafia",situation:"마피아는 참가자 위치를 추적해 가까이 이동한 뒤 암살을 시도합니다.",target:"#gamePlayersAppList [data-assassinate-target]",app:"players",text:"암살은 대상 20m 안에서 가능합니다. 튜토리얼 암살 대기시간은 4초입니다. 성공하면 피해자는 관전자가 됩니다."},
 {topic:"암살과 은폐",scene:"evidence",situation:"시민 한 명을 암살한 직후입니다. 현장 목격 행인이 아직 주변에 있습니다.",target:"#mafiaBystanderList [data-assassinate-target]",app:"players",text:"현장을 본 행인은 SNS에 위치를 제보할 수 있습니다. 남은 목격 행인을 먼저 암살해 제보를 막고, 그 뒤 화장실로 이동해 혈흔을 씻으세요."},
 {topic:"암살과 은폐",scene:"evidence",situation:"혈흔을 본 행인도 SNS에 위치 제보를 올릴 수 있습니다. 혈흔을 지우려면 화장실까지 이동해야 합니다.",target:"#openTransport",home:true,text:"혈흔을 본 행인도 SNS에 제보할 수 있어 위치가 드러날 수 있습니다. 화장실로 가서 혈흔 노출 시간을 줄이세요."},
 {topic:"암살과 은폐",scene:"evidence",situation:"지도에서 화장실 핀을 목적지로 선택합니다.",target:"#chooseTransitDestination",app:"transport",text:"화장실까지의 경로를 정하세요. 혈흔이 오래 노출될수록 행인에게 발견될 위험이 커집니다."},
 {topic:"암살과 은폐",scene:"evidence",situation:"대중교통 앱에서 가까운 화장실을 목적지로 고릅니다.",target:"#gangnamMap .map-restroom-marker[data-transit-destination='true']",app:"map",text:"화장실 핀을 목적지로 고르세요. 목적지를 정하면 버스가 출발합니다."},
 {topic:"암살과 은폐",scene:"evidence",situation:"화장실이 목적지로 선택되었습니다.",target:"#confirmMapTransit",app:"map",text:"이동을 눌러 화장실로 출발하세요. 도착하면 혈흔을 씻습니다."},
 {topic:"암살과 은폐",scene:"evidence",situation:"버스 위치와 도착 카운트다운이 갱신됩니다.",target:"#transitArrivalEta",app:"transport",waitForArrival:true,text:"이동 중에는 혈흔이 계속 노출됩니다. 도착 시간을 확인하고 도착하면 바로 세척하세요."},
 {topic:"암살과 은폐",scene:"evidence",situation:"화장실에 도착했습니다. 세척 시간은 혈흔 수치에 비례합니다.",target:"#gameQuickActionButtons [data-game-quick-action='restroom-clean']",home:true,text:"‘혈흔 씻기’를 시작하세요. 실제 게임은 혈흔 1%당 1.2초가 걸립니다. 튜토리얼에서는 4초로 줄였습니다."},
 {topic:"암살과 은폐",scene:"evidence",situation:"혈흔 제거 작업의 남은 시간이 표시됩니다.",target:"#gameActionClocks [data-action-clock='restroom.clean']",home:true,waitForTask:"restroom.clean",text:"연습 세척은 4초 뒤 끝납니다. 작업이 끝나야 흔적이 지워집니다."},
 {topic:"전력시설 복구와 상수도 차단",scene:"power",situation:"마피아는 전력 관리소를 해킹해 시민의 위치 추리를 방해할 수 있습니다.",target:"#gameQuickActionButtons [data-game-quick-action='power-hack']",home:true,text:"마피아는 전력 관리소를 해킹해 시민 지도에서 위치 좌표를 숨깁니다. 시민의 추리를 방해하는 행동입니다."},
 {topic:"전력시설 복구와 상수도 차단",scene:"power",situation:"전력 해킹 작업이 진행 중입니다.",target:"#gameActionClocks [data-action-clock='power.hack']",home:true,waitForTask:"power.hack",text:"튜토리얼 해킹은 4초 후 완료됩니다. 정전되면 전력 관리소와 500m 안 플레이어 위치는 보이고, 더 먼 좌표는 숨겨집니다."},
 {topic:"전력시설 복구와 상수도 차단",scene:"power",situation:"정전 중에도 시민 기준 500m 안 플레이어 위치는 계속 표시됩니다.",target:"#openMap",home:true,text:"전력 관리소 외 원거리 좌표는 숨겨지지만, 500m 안 플레이어는 실시간으로 보입니다. 복구하면 먼 위치도 다시 확인할 수 있습니다."},
 {topic:"전력시설 복구와 상수도 차단",scene:"power",situation:"대중교통 앱의 목적지 지도에 전력 관리소 핀이 표시됩니다.",target:"#gangnamMap .map-facility-marker[data-facility-id='power']",app:"map",pickTransitDestination:true,text:"전력 관리소 핀을 목적지로 고르세요."},
 {topic:"전력시설 복구와 상수도 차단",scene:"power",situation:"전력 관리소가 목적지로 선택되었습니다.",target:"#confirmMapTransit",app:"map",text:"이동을 눌러 전력 관리소로 출발하세요."},
 {topic:"전력시설 복구와 상수도 차단",scene:"power",situation:"버스가 전력 관리소로 이동하며 도착 시간을 표시합니다.",target:"#transitArrivalEta",app:"transport",waitForArrival:true,text:"복구 행동은 도착한 뒤 쓸 수 있습니다. 도착 시간을 확인하고 기다린 뒤 빠른 행동을 여세요."},
 {topic:"전력시설 복구와 상수도 차단",scene:"power",situation:"전력 관리소에 도착했습니다. 튜토리얼 복구는 4초가 걸립니다.",target:"#gameQuickActionButtons [data-game-quick-action='power-repair']",home:true,text:"전력 복구를 시작하세요. 작업이 끝나면 시민 지도에 숨겨졌던 좌표가 다시 나타납니다."},
 {topic:"전력시설 복구와 상수도 차단",scene:"power",situation:"전력 복구 카운트다운이 끝나면 시민 지도 좌표가 다시 표시됩니다.",target:"#gameActionClocks [data-action-clock='power.repair']",home:true,waitForTask:"power.repair",text:"튜토리얼 복구는 4초가 걸립니다. 카운트다운이 끝난 뒤 지도를 확인해 좌표가 돌아왔는지 보세요."},
 {topic:"전력시설 복구와 상수도 차단",scene:"water",situation:"시민은 상수도를 차단해 마피아의 혈흔 은폐를 막을 수 있습니다.",target:"#openTransport",home:true,text:"시민은 상수도를 차단해 마피아가 혈흔을 씻지 못하게 합니다. 시설까지 이동해 차단하세요."},
 {topic:"전력시설 복구와 상수도 차단",scene:"water",situation:"상수도 관리소까지 버스로 이동합니다.",target:"#chooseTransitDestination",app:"transport",text:"상수도 차단은 시민 전용 행동입니다. 목적지 지도를 열어 상수도 관리소를 선택하세요."},
 {topic:"전력시설 복구와 상수도 차단",scene:"water",situation:"대중교통 앱의 목적지 지도에서 상수도 관리소를 고릅니다.",target:"#gangnamMap .map-facility-marker[data-facility-id='water']",app:"map",text:"상수도 관리소 핀을 목적지로 고르세요."},
 {topic:"전력시설 복구와 상수도 차단",scene:"water",situation:"상수도 관리소가 목적지로 선택되었습니다.",target:"#confirmMapTransit",app:"map",text:"이동을 눌러 상수도 관리소로 출발하세요."},
 {topic:"전력시설 복구와 상수도 차단",scene:"water",situation:"버스가 상수도시설로 이동하며 도착 시간을 표시합니다.",target:"#transitArrivalEta",app:"transport",waitForArrival:true,text:"상수도시설에 도착해야 차단 버튼이 나타납니다. 도착 시간을 확인하고 이동을 마치세요."},
 {topic:"전력시설 복구와 상수도 차단",scene:"water",situation:"시민이 상수도 차단을 시작합니다.",target:"#gameQuickActionButtons [data-game-quick-action='water-shut']",home:true,text:"마피아가 혈흔을 씻지 못하게 수도를 차단하세요. 튜토리얼 작업은 4초 걸립니다."},
 {topic:"전력시설 복구와 상수도 차단",scene:"water",situation:"상수도 차단 작업의 남은 시간이 표시됩니다.",target:"#gameActionClocks [data-action-clock='water.shut']",home:true,waitForTask:"water.shut",text:"차단이 끝나면 물 공급이 1분 30초 멈춥니다. 그동안 화장실에서 혈흔을 씻을 수 없습니다."},
 {topic:"SNS와 위치 특정",scene:"social",situation:"목격 글에는 사건을 본 위치가 표시될 수 있습니다.",target:"#openSNS",home:true,text:"SNS 목격 글은 사건의 시간과 장소 단서가 됩니다. 위치 기록과 함께 비교해 의심 대상을 좁히세요."},
 {topic:"SNS와 위치 특정",scene:"social",situation:"목격 글에는 사건을 본 위치가 표시될 수 있습니다.",target:"#socialFeed [data-social-pin]",app:"social",text:"목격 글의 핀을 누르면 목격 위치가 지도에 표시됩니다. 글의 내용과 위치를 지도에 연결하세요."},
 {topic:"SNS와 위치 특정",scene:"social",situation:"SNS 핀을 지도에 표시했습니다. 지도에서 목격 글 위치를 확인하세요.",target:"#gangnamMap",app:"map",passive:true,confirmLabel:"확인했어요",text:"목격 글 핀의 위치를 확인하세요. 이 핀은 단서이며, 그 위치에 있었다고 바로 범인인 것은 아닙니다."},
 {topic:"투표와 승리",scene:"vote",situation:"시민은 단서를 바탕으로 용의자를 제안하고, 투표로 마피아를 지목합니다.",target:"#openVote",home:true,text:"투표는 추리를 결과로 확인하는 단계입니다. 목격 글과 위치 기록처럼 설명할 수 있는 근거로 용의자를 제안하세요."},
 {topic:"투표와 승리",scene:"vote",situation:"시민은 단서를 바탕으로 용의자를 제안하고, 투표로 마피아를 지목합니다.",target:"#voteAppBody [data-vote-open]",app:"vote",text:"용의자 한 명과 근거를 붙여 제안을 올리세요. 다른 생존자들이 동의해야 투표가 열립니다."},
 {topic:"투표와 승리",scene:"vote",situation:"시민은 단서를 바탕으로 용의자를 제안하고, 투표로 마피아를 지목합니다.",target:"#voteAppBody [data-vote-nominee='tutorial_mafia']",app:"vote",text:"용의자의 위치와 단서를 비교하세요. 근거가 약하면 잘못 지목해 시민에게 불리할 수 있습니다."},
 {topic:"투표와 승리",scene:"vote",situation:"시민은 단서를 바탕으로 용의자를 제안하고, 투표로 마피아를 지목합니다.",target:"#voteAppBody [data-vote-submit]",app:"vote",text:"제안된 근거는 다른 사람도 검토합니다. 내용을 확인하고 제출한 뒤 생존자들의 동의를 기다리세요."},
 {topic:"투표와 승리",scene:"vote",situation:"시민은 단서를 바탕으로 용의자를 제안하고, 투표로 마피아를 지목합니다.",target:"#voteAppBody [data-vote-approve]",app:"vote",text:"동의 기준이 차면 투표가 시작됩니다. 의심 근거가 충분한지 확인한 뒤 동의하세요."},
 {topic:"투표와 승리",scene:"vote",situation:"시민은 단서를 바탕으로 용의자를 제안하고, 투표로 마피아를 지목합니다.",target:"#voteAppBody [data-vote-ballot='tutorial_mafia']",app:"vote",text:"마피아라고 의심하는 참가자에게 표를 주세요. 다수결 결과로 정체를 가려 시민 팀 승리를 노립니다."},
 {topic:"정비소 · 빠른 이동",scene:"garage",situation:"정비소 가까이에 도착하면 바탕 화면에 정비소 앱이 나타납니다.",target:"#openGarageApp",home:true,text:"시설 반경 10m 안에서만 전용 앱이 보입니다. 앱을 열어 타이어 교체 작업을 시작하세요."},
 {topic:"정비소 · 빠른 이동",scene:"garage",situation:"타이어를 차의 초록 표시가 있는 바퀴 자리로 옮깁니다.",target:"#garageTirePiece",app:"garage",waitForTask:"garage.tire",waitForMiniGame:"garage.tire",text:"타이어를 초록 표시가 있는 바퀴 자리로 끌어 놓으세요. 작업이 끝날 때마다 버스 1km 이동 시간이 0.2초 줄어듭니다. 누적 수치는 화면에 표시되지 않습니다."},
 {topic:"식당 · 혈흔 강화",scene:"restaurant",situation:"식당 가까이에 도착하면 바탕 화면에 식당 앱이 나타납니다.",target:"#openRestaurantApp",home:true,text:"시설 반경 10m 안에서 전용 앱이 보입니다. 식당 앱을 열어 순두부찌개를 먹는 작업을 시작하세요."},
 {topic:"식당 · 혈흔 강화",scene:"restaurant",situation:"그릇을 연달아 눌러 국물을 비웁니다.",target:"#restaurantSoupClick",app:"restaurant",waitForMiniGame:"restaurant.soup",text:"그릇을 연달아 눌러 국물을 비우세요. 시작 국물은 5~15단계이며, 비우면 강화가 적용됩니다."},
 {topic:"교회 · 빠른 위치 기록",scene:"church",situation:"교회 가까이에 도착하면 바탕 화면에 교회 앱이 나타납니다.",target:"#openChurchApp",home:true,text:"교회 반경 10m 안에서 전용 앱을 열 수 있습니다. 십자가를 초록 표시까지 끌어 올린 뒤 누른 채 유지하세요."},
 {topic:"교회 · 빠른 위치 기록",scene:"church",situation:"십자가를 초록 표시까지 끌어 올린 뒤 계속 누릅니다.",target:"#churchPrayerHand",app:"church",waitForPrayer:true,text:"십자가가 초록 표시 안에 들어온 순간부터 시간이 흐릅니다. 십자가를 놓거나 표시 밖으로 내리면 진행 시간이 초기화됩니다. 실제 게임에서는 연속 30초마다 위치 기록 간격이 5초 짧아집니다."},
 {topic:"시민 모의전",scene:"citizen-investigation",situation:"게임이 시작됐습니다. 당신은 시민입니다.",target:"#openPlayers",home:true,guide:"참가자 앱을 여세요. 시민은 목격 글과 위치 기록을 맞춰 마피아를 찾아야 합니다."},
 {topic:"시민 모의전",scene:"citizen-investigation",situation:"사건 시각에 가까운 참가자 위치 기록을 확인합니다.",target:"#gamePlayersAppList .game-player-name[data-open-player-detail='tutorial_mafia']",app:"players",guide:"도윤을 눌러 위치 기록을 여세요. 사건 시각에 역삼동 04-04에 있었는지 확인합니다."},
 {topic:"시민 모의전",scene:"citizen-investigation",situation:"도윤의 기록은 목격 장소와 겹칩니다.",target:"#gamePlayersAppList [data-player-list-back]",app:"players",guide:"도윤은 사건 시각에 역삼동 04-04에 있었습니다. 목격 글과 기록이 같은 장소를 가리키므로, 다른 참가자의 알리바이도 비교하세요."},
 {topic:"시민 모의전",scene:"citizen-investigation",situation:"다른 생존자의 위치 기록과 대조합니다.",target:"#gamePlayersAppList .game-player-name[data-open-player-detail='tutorial_player_1']",app:"players",guide:"‘민준’을 눌러 같은 시각의 위치 기록을 확인하세요."},
 {topic:"시민 모의전",scene:"citizen-investigation",situation:"민준은 사건 시각에 다른 장소에 있었습니다.",target:"#gamePlayersAppList [data-player-list-back]",app:"players",guide:"민준은 사건 시각에 삼성동 07-06에 있었습니다. 목격 장소인 역삼동과 달라 알리바이가 확인됩니다."},
 {topic:"시민 모의전",scene:"citizen-investigation",situation:"행인의 목격 글로 사건 시각과 장소를 확인합니다.",target:"#openSNS",home:true,guide:"SNS 앱을 여세요. 목격 글의 시각과 지번이 위치 기록과 맞는지 대조합니다."},
 {topic:"시민 모의전",scene:"citizen-investigation",situation:"목격 글에 사건 장소 핀을 표시합니다.",target:"#socialFeed [data-social-pin]",app:"social",guide:"역삼동 04-04 목격 글의 ‘지도에 핀 표시’를 누르세요."},
 {topic:"시민 모의전",scene:"citizen-investigation",situation:"지도에서 목격 장소와 알리바이를 비교합니다.",target:"#gangnamMap",app:"map",passive:true,confirmLabel:"확인했어요",guide:"핀은 목격 장소입니다. 도윤은 같은 시각 역삼동 04-04, 민준은 삼성동 07-06에 있어 알리바이가 확인됩니다. 투표할 사람은 도윤입니다."},
 {topic:"시민 모의전",scene:"vote",situation:"목격 장소와 기록이 일치한 도윤을 제안합니다.",target:"#openVote",home:true,guide:"투표 앱을 여세요. ‘도윤은 사건 시각에 역삼동 04-04, 민준은 삼성동 07-06에 있었다’는 근거로 제안합니다."},
 {topic:"시민 모의전",scene:"vote",situation:"투표 제안에서 용의자를 고릅니다.",target:"#voteAppBody [data-vote-open]",app:"vote",guide:"‘투표 제안하기’를 눌러 용의자를 선택하세요."},
 {topic:"시민 모의전",scene:"vote",situation:"사건 장소에 있었던 도윤을 지목합니다.",target:"#voteAppBody [data-vote-nominee='tutorial_mafia']",app:"vote",guide:"도윤을 선택하세요. 민준은 사건 시각에 삼성동에 있어 알리바이가 있고, 도윤의 기록은 목격 장소인 역삼동과 겹칩니다."},
 {topic:"시민 모의전",scene:"vote",situation:"알리바이와 현장 기록을 근거로 투표를 제안합니다.",target:"#voteAppBody [data-vote-submit]",app:"vote",guide:"‘민준은 삼성동 07-06에 있어 알리바이가 있고, 도윤은 역삼동 04-04에 있었다’고 적어 제출하세요."},
 {topic:"시민 모의전",scene:"vote",situation:"투표 제안이 올라갔습니다. 승인이 모이면 투표가 시작됩니다.",target:"#voteAppBody [data-vote-approve]",app:"vote",guide:"제안 승인을 눌러 투표를 시작하세요. 실제 판에서는 투표 채팅으로 근거를 함께 확인합니다."},
 {topic:"시민 모의전",scene:"vote",situation:"기록이 현장과 겹친 도윤에게 투표합니다.",target:"#voteAppBody [data-vote-ballot='tutorial_mafia']",app:"vote",guide:"도윤에게 투표하세요. 민준의 알리바이와 도윤의 현장 기록을 비교해 지목한 것입니다."},
 {topic:"마피아 모의전",scene:"mafia",situation:"게임이 시작됐습니다. 당신은 마피아입니다.",target:"#openPlayers",home:true,guide:"참가자 앱을 여세요. 가까운 시민을 암살한 뒤 다른 시민 위치로 순간이동해 한 번 더 암살합니다."},
 {topic:"마피아 모의전",scene:"mafia",situation:"시민 A가 바로 가까이에 있습니다.",target:"#gamePlayersAppList [data-assassinate-target='tutorial_player_1']",app:"players",guide:"시민 A는 20m 안에 있습니다. 순간이동 없이 암살 버튼을 누르세요."},
 {topic:"마피아 모의전",scene:"mafia",situation:"첫 암살 뒤 시민 B의 위치를 찾습니다.",target:"#gamePlayersAppList .game-player-name[data-open-player-detail='tutorial_player_2']",app:"players",guide:"시민 B의 프로필을 열어 위치를 확인하세요. 마피아는 위치를 실시간으로 볼 수 있습니다."},
 {topic:"마피아 모의전",scene:"mafia",situation:"시민 B의 위치로 순간이동합니다.",target:"#gamePlayersAppList [data-teleport-x]",app:"players",guide:"‘이 위치로 순간이동’을 누르세요. 도착하면 시민 B가 암살 범위 안에 들어옵니다."},
 {topic:"마피아 모의전",scene:"mafia",situation:"시민 B를 암살하면 마피아 승리 조건을 달성합니다.",target:"#gamePlayersAppList [data-assassinate-target='tutorial_player_2']",app:"players",guide:"시민 B를 암살하세요. 생존 마피아와 시민 수가 같아져 마피아 팀이 승리합니다."},
]);
const TUTORIAL_CHAPTERS = Object.freeze([...new Set(TUTORIAL_STEPS.map((step) => step.topic))]);
storeWrite("blockout_user_id", state.userId);

function isOnlineRoom() { return Boolean(state.room?.online); }
function onlineSend(type, payload = {}) {
  if (!window.OnlineGame?.connected) { toast("온라인 서버에 연결하는 중입니다."); return false; }
  return window.OnlineGame.send(type, payload);
}
function onlineGameAction(action, data = {}) {
  if (state.tutorialMode) return runTutorialGameAction(action, data);
  if (!isOnlineRoom()) return false;
  const assistant = state.assistantUiExecution;
  const assistantActionId = assistant && assistantPayloadMatches(assistant, action, data) ? assistant.id : undefined;
  const sent = onlineSend("game.action", { action, data, ...(assistantActionId ? { assistantActionId } : {}) });
  if (sent && assistantActionId) state.assistantUiExecution = null;
  return sent;
}
function syncOnlineRoomSettings(immediate = false) {
  if (!isOnlineRoom() || state.room.hostId !== state.userId) return;
  clearTimeout(state.onlineSettingsTimer);
  const settings = {
    durationMinutes: state.room.durationMinutes,
    mafiaCount: state.room.mafiaCount,
    maxPlayers: state.room.maxPlayers,
    bannedJobs: [...(state.room.bannedJobs || [])],
  };
  if (immediate) { onlineSend("room.settings", settings); return; }
  state.onlineSettingsTimer = setTimeout(() => onlineSend("room.settings", settings), 180);
}

function setMafiaCount(value) {
  if (!state.room || state.room.hostId !== state.userId) return;
  const maximum = maxMafiaCountFor(state.room.maxPlayers || 30);
  state.room.mafiaCount = Math.min(maximum, Math.max(1, Number(value) || 1));
  $("mafiaCountRange").max = String(maximum);
  $("mafiaCountRange").value = String(state.room.mafiaCount);
  $("mafiaCountOutput").textContent = `${state.room.mafiaCount}명`;
  $("mafiaCountHelp").textContent = `지금 인원에서는 ${maximum}명까지 둘 수 있습니다. 마피아를 1명 늘릴 때마다 투표 기회가 2번 늘어납니다.`;
  $("mafiaCountDown").disabled = state.room.mafiaCount <= 1;
  $("mafiaCountUp").disabled = state.room.mafiaCount >= maximum;
  syncOnlineRoomSettings();
}

function roomPresetStorageKey() { return `raku_room_presets_${state.accountId || state.userId}`; }
function readSavedRoomPresets() {
  try {
    const parsed = JSON.parse(storeRead(roomPresetStorageKey(), "[]"));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((preset) => preset && typeof preset.id === "string" && typeof preset.name === "string")
      .map((preset) => ({
        id: preset.id.slice(0, 40), name: preset.name.slice(0, 24),
        durationMinutes: Math.min(60, Math.max(10, Number(preset.durationMinutes) || 20)),
        maxPlayers: Math.min(30, Math.max(3, Number(preset.maxPlayers) || 30)),
        mafiaCount: Math.min(5, Math.max(1, Number(preset.mafiaCount) || 1)),
        bannedJobs: Array.isArray(preset.bannedJobs) ? preset.bannedJobs.filter((id) => JOB_OPTIONS.some(([jobId, , unique]) => unique && jobId === id)) : [],
      })).slice(0, 12);
  } catch { return []; }
}
function ensureRoomPresetControls() {
  if ($("roomPresetControls")) return;
  const slot = $("roomPresetSlot") || $("lobbyAdvancedSettings") || $("startMatchButton");
  if (!slot) return;
  const markup = `<section class="room-preset-setting" id="roomPresetControls">
    <div class="room-preset-heading"><label for="roomPresetSelect">방 프리셋</label></div>
    <div class="room-preset-actions"><select id="roomPresetSelect" aria-label="불러올 방 프리셋"></select><button type="button" class="secondary-button compact-button" id="loadRoomPresetButton">불러오기</button><button type="button" class="secondary-button compact-button" id="saveRoomPresetButton">현재 설정 저장</button></div>
  </section>`;
  if (slot.id === "roomPresetSlot") slot.insertAdjacentHTML("afterbegin", markup);
  else slot.insertAdjacentHTML("beforebegin", markup);
}

const PLAYER_UI_COLORS = Object.freeze([
  "#c43f47", "#286fb4", "#2b8a62", "#a64d9e", "#d07a24", "#397f9a", "#7e6ab0", "#687f25",
  "#bd5a32", "#246b78", "#9a6d20", "#5467b8", "#9c3f6f", "#3d8050", "#805239", "#4f758f",
  "#ae6231", "#547431", "#644da0", "#287c8b", "#b34561", "#6a7130", "#a34e2d", "#3e67a0",
  "#7a4e7b", "#37725f", "#a47723", "#475e8c", "#9b4543", "#4f7662",
]);
function playerUiColor(playerId, roster = state.room?.members || state.game?.players || []) {
  const roomId = state.room?.id || "current";
  const members = [...new Map((roster || []).filter((player) => player?.id).map((player) => [player.id, player])).values()]
    .sort((first, second) => String(first.id).localeCompare(String(second.id)));
  const used = new Set();
  for (const member of members) {
    let hash = 2166136261;
    const identity = `${roomId}:${member.id}`;
    for (let index = 0; index < identity.length; index += 1) {
      hash ^= identity.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    const start = (hash >>> 0) % PLAYER_UI_COLORS.length;
    let color = PLAYER_UI_COLORS[start];
    for (let offset = 0; offset < PLAYER_UI_COLORS.length && used.has(color); offset += 1) {
      color = PLAYER_UI_COLORS[(start + offset + 1) % PLAYER_UI_COLORS.length];
    }
    used.add(color);
    state.playerColorAssignments.set(`${roomId}:${member.id}`, color);
  }
  const cacheKey = `${roomId}:${playerId}`;
  return state.playerColorAssignments.get(cacheKey) || PLAYER_UI_COLORS[0];
}
function renderRoomPresetControls(room, isHost) {
  ensureRoomPresetControls();
  const controls = $("roomPresetControls");
  const banSettings = $("roomJobBanSettings");
  if (!controls || !banSettings) return;
  controls.classList.toggle("hidden", !isOnlineRoom() || room.gameActive);
  banSettings.classList.toggle("hidden", !isOnlineRoom());
  const presetSelect = $("roomPresetSelect");
  const previousValue = presetSelect.value;
  const saved = readSavedRoomPresets();
  presetSelect.innerHTML = `<optgroup label="기본 프리셋">${BUILTIN_ROOM_PRESETS.map((preset) => `<option value="builtin:${preset.id}">${preset.name} · ${preset.durationMinutes}분 · ${preset.maxPlayers}명 · 마피아 ${preset.mafiaCount}명</option>`).join("")}</optgroup>${saved.length ? `<optgroup label="계정 저장 프리셋">${saved.map((preset) => `<option value="saved:${esc(preset.id)}">${esc(preset.name)} · ${preset.durationMinutes}분 · ${preset.maxPlayers}명 · 마피아 ${preset.mafiaCount}명</option>`).join("")}</optgroup>` : ""}`;
  if ([...presetSelect.options].some((option) => option.value === previousValue)) presetSelect.value = previousValue;
  presetSelect.disabled = !isHost || room.gameActive;
  $("loadRoomPresetButton").disabled = !isHost || room.gameActive;
  $("saveRoomPresetButton").disabled = !isHost || room.gameActive;
  const banned = new Set(room.bannedJobs || []);
  const randomizeAllDisabled = !isHost || room.gameActive || !isOnlineRoom() || !room.members.length;
  const randomizeAllOption = `<label class="room-job-ban-option room-job-randomize-option"><input type="checkbox" data-randomize-all-jobs ${randomizeAllDisabled ? "disabled" : ""}><span>전원 랜덤 배정</span></label>`;
  $("roomJobBanList").innerHTML = `${randomizeAllOption}${JOB_OPTIONS.filter(([, , unique]) => unique).map(([id, label]) => `<label class="room-job-ban-option"><input type="checkbox" data-banned-job="${id}" ${banned.has(id) ? "checked" : ""} ${!isHost || room.gameActive ? "disabled" : ""}><span>${label}</span></label>`).join("")}`;
}
function selectedRoomPreset() {
  const value = $("roomPresetSelect")?.value || "";
  if (value.startsWith("builtin:")) return BUILTIN_ROOM_PRESETS.find((preset) => preset.id === value.slice(8)) || null;
  if (value.startsWith("saved:")) return readSavedRoomPresets().find((preset) => preset.id === value.slice(6)) || null;
  return null;
}
function applyRoomPreset() {
  const room = state.room;
  const preset = selectedRoomPreset();
  if (!room || !preset || room.hostId !== state.userId) return;
  if (room.members.length > preset.maxPlayers) { toast(`현재 ${room.members.length}명이 참가 중이라 ${preset.maxPlayers}명 프리셋을 적용할 수 없습니다.`); return; }
  const currentBotCount = room.members.filter((member) => member.isBot).length;
  const neededBots = Math.max(0, preset.maxPlayers - room.members.length);
  const availableBots = Math.max(0, Number(room.availableBotCount ?? (29 - currentBotCount)) || 0);
  const botsToAdd = Math.min(neededBots, availableBots, Math.max(0, 29 - currentBotCount));
  room.durationMinutes = preset.durationMinutes;
  room.maxPlayers = preset.maxPlayers;
  room.mafiaCount = Math.min(maxMafiaCountFor(preset.maxPlayers), preset.mafiaCount);
  room.bannedJobs = [...preset.bannedJobs];
  clearTimeout(state.onlineSettingsTimer);
  const settingsSent = onlineSend("room.settings", {
    durationMinutes: room.durationMinutes,
    mafiaCount: room.mafiaCount,
    maxPlayers: room.maxPlayers,
    bannedJobs: [...room.bannedJobs],
  });
  if (settingsSent) {
    for (let index = 0; index < botsToAdd; index += 1) {
      if (!onlineSend("room.bot.add")) break;
    }
  }
  renderLobby();
  toast(botsToAdd
    ? `${preset.name} 프리셋 적용 · 봇 ${botsToAdd}명을 채웁니다.`
    : `${preset.name} 프리셋을 적용했습니다.`);
}
function saveCurrentRoomPreset() {
  const room = state.room;
  if (!room || room.hostId !== state.userId) return;
  const body = `<label class="modal-field">프리셋 이름<input class="modal-input" id="roomPresetNameInput" maxlength="24" value="내 프리셋" autocomplete="off"></label>`;
  openModal({ title: "방 프리셋 저장", body, confirmText: "저장", onConfirm: () => {
    const name = $("roomPresetNameInput")?.value.trim().slice(0, 24) || "내 프리셋";
    const presets = readSavedRoomPresets();
    const preset = { id: makeId("preset"), name, durationMinutes: room.durationMinutes, maxPlayers: room.maxPlayers || 30, mafiaCount: room.mafiaCount, bannedJobs: [...(room.bannedJobs || [])] };
    const existingIndex = presets.findIndex((item) => item.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    if (existingIndex >= 0) { preset.id = presets[existingIndex].id; presets[existingIndex] = preset; }
    else presets.unshift(preset);
    storeWrite(roomPresetStorageKey(), JSON.stringify(presets.slice(0, 12)));
    renderRoomPresetControls(room, true);
    $("roomPresetSelect").value = `saved:${preset.id}`;
    toast(`“${name}” 프리셋을 계정에 저장했습니다.`);
  } });
  $("roomPresetNameInput")?.select();
}

function avatarLetter(name) { return Array.from(String(name || "게스트"))[0] || "?"; }
function avatarMarkup(name, picture = null, className = "post-avatar") {
  const safePicture = typeof picture === "string" && /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(picture) ? picture : "";
  return '<span class="' + className + '">' + (safePicture ? '<img src="' + esc(safePicture) + '" alt="" referrerpolicy="no-referrer" />' : esc(avatarLetter(name))) + '</span>';
}
function durationLabel(minutes) { return minutes === 60 ? "1시간" : `${minutes}분`; }
function userNickname() { return state.nickname || "게스트"; }
function currentPlayer() { return state.game?.players.find((player) => player.id === state.userId); }
function findPlayer(playerId) { return state.game?.players.find((player) => player.id === playerId); }
function isBlockedByUser(playerId) { return currentPlayer()?.blocks.has(playerId) || false; }
function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}
const MASTER_AUDIO_GAIN = 0.75;
function playSfx(name) {
  const url = SFX[name];
  if (!url) return;
  let audio = sfxPlayers.get(name);
  if (!audio) {
    audio = new Audio(url);
    audio.preload = "auto";
    audio.volume = (name === "key" ? .12 : name === "click" ? .2 : .36) * MASTER_AUDIO_GAIN;
    sfxPlayers.set(name, audio);
  }
  audio.pause();
  try { audio.currentTime = 0; } catch { /* audio metadata may still be loading */ }
  const playback = audio.play();
  if (name === "key" || name === "click") {
    playback?.then(() => setTimeout(() => { audio.pause(); try { audio.currentTime = 0; } catch { /* ignore an unloaded audio source */ } }, name === "key" ? 105 : 125)).catch(() => {});
  } else playback?.catch(() => {});
}

function playAudioToEnd(url, volume = .86) {
  if (!url) return Promise.resolve();
  return new Promise((resolve) => {
    const audio = new Audio(url);
    audio.preload = "auto";
    audio.volume = volume * MASTER_AUDIO_GAIN;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      resolve();
    };
    audio.addEventListener("ended", finish, { once: true });
    audio.addEventListener("error", finish, { once: true });
    audio.play().catch(finish);
  });
}

function playSfxToEnd(name) {
  return playAudioToEnd(SFX[name], name === "start" ? .5 : .42);
}

function playVoice(name) {
  const url = VOICE[name];
  if (!url) return Promise.resolve();
  const playback = voiceQueueTail.then(() => playAudioToEnd(url));
  voiceQueueTail = playback.catch(() => {});
  return playback;
}

let gameAudioUnlocked = false;
function unlockGameAudio() {
  if (gameAudioUnlocked) return;
  gameAudioUnlocked = true;
  // Prime a real media element during a user gesture so later WebSocket-driven
  // voice replies are allowed to play by the browser's autoplay policy.
  const audio = new Audio(VOICE.gameStarted);
  audio.preload = "auto";
  audio.muted = true;
  const started = audio.play();
  started?.then(() => {
    audio.pause();
    audio.currentTime = 0;
    audio.muted = false;
  }).catch(() => { gameAudioUnlocked = false; });
}

function speakSystemText(text) {
  if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== "function") return Promise.resolve();
  const playback = voiceQueueTail.then(() => new Promise((resolve) => {
    let spoken = false;
    const startSpeaking = () => {
      if (spoken) return;
      spoken = true;
      window.speechSynthesis.removeEventListener?.("voiceschanged", startSpeaking);
      clearTimeout(voiceLoadTimeout);
      try {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "ko-KR";
        utterance.rate = 0.92;
        utterance.pitch = 0.88;
        utterance.volume = 0.9 * MASTER_AUDIO_GAIN;
        const koreanVoices = window.speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith("ko"));
        const preferredVoice = koreanVoices.find((voice) => /injoon|male|masculine|man/i.test(voice.name)) || koreanVoices[0];
        if (preferredVoice) utterance.voice = preferredVoice;
        utterance.onend = resolve;
        utterance.onerror = resolve;
        window.speechSynthesis.speak(utterance);
      } catch { resolve(); }
    };
    const voiceLoadTimeout = setTimeout(startSpeaking, 600);
    try {
      if (window.speechSynthesis.getVoices().some((voice) => voice.lang.toLowerCase().startsWith("ko"))) startSpeaking();
      else window.speechSynthesis.addEventListener?.("voiceschanged", startSpeaking, { once: true });
      setTimeout(resolve, 6000);
    } catch { clearTimeout(voiceLoadTimeout); resolve(); }
  }));
  voiceQueueTail = playback.catch(() => {});
  return playback;
}

function toast(message) {
  if (state.tutorialMode) return;
  const element = $("toast");
  element.textContent = message;
  element.classList.add("visible");
  const notice = $("taskbarNotice");
  if (notice) notice.textContent = message;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => element.classList.remove("visible"), 2400);
}

function speechToast(message, voiceName, useBrowserSpeech = false) {
  const element = $("toast");
  element.textContent = message;
  element.classList.add("visible");
  const notice = $("taskbarNotice");
  if (notice) notice.textContent = message;
  clearTimeout(state.toastTimer);
  const playback = voiceName && VOICE[voiceName] ? playVoice(voiceName) : useBrowserSpeech ? speakSystemText(message) : Promise.resolve();
  playback.then(() => {
    state.toastTimer = setTimeout(() => element.classList.remove("visible"), 250);
  });
}

function showScreen(id) {
  const keepDesktop = id === "roomsScreen" || id === "lobbyScreen";
  if (id !== "gameScreen") {
    closeGameActionPicker();
    $("gameControlModeToggle")?.classList.add("hidden");
    $("phoneAppName")?.classList.remove("hidden");
  }
  document.querySelectorAll(".screen").forEach((screen) => {
    const keepHome = keepDesktop && screen.id === "homeScreen";
    screen.classList.toggle("hidden", screen.id !== id && !keepHome);
  });
  state.screen = id;
  document.body.classList.toggle("game-immersive", id === "gameScreen");
  document.body.classList.toggle("home-active", id === "homeScreen" || keepDesktop);
  if (id !== "gameScreen") document.body.classList.remove("game-starting");
  $("profileMenu").classList.add("hidden");
  $("profileButton").setAttribute("aria-expanded", "false");
  const activeWindow = $("taskbarActiveWindow");
  if (activeWindow) activeWindow.textContent = id === "roomsScreen" ? "온라인 대전" : id === "lobbyScreen" ? (state.room?.name || "대기실") : id === "gameScreen" ? "게임" : id === "tutorialChapterPicker" ? "튜토리얼 챕터" : "라꾸까라차";
  updateClock();
  window.scrollTo({ top: 0, behavior: id === "gameScreen" ? "auto" : "smooth" });
}

function openModal({ title, body, kicker = "라꾸까라차 / 안내", confirmText = "확인", cancelText = "취소", hideCancel = false, onConfirm = null, onCancel = null }) {
  $("modalTitle").textContent = title;
  $("modalWindowTitle").textContent = title;
  $("modalKicker").textContent = kicker;
  $("modalBody").innerHTML = body;
  $("modalBackdrop").classList.toggle("rules-modal-open", body.includes("rules-grid"));
  $("modalConfirm").textContent = confirmText;
  $("modalCancel").textContent = cancelText;
  $("modalActions").classList.toggle("single-action", hideCancel);
  $("modalBackdrop").classList.remove("hidden");
  const modalCard = $("modalBackdrop").querySelector(".modal-card");
  if (modalCard) { modalCard.scrollTop = 0; modalCard.scrollLeft = 0; }
  $("modalBody").scrollTop = 0;
  $("modalBody").scrollLeft = 0;
  const finish = (accepted) => {
    $("modalBackdrop").classList.add("hidden");
    if (accepted) onConfirm?.(); else onCancel?.();
  };
  $("modalConfirm").onclick = () => finish(true);
  $("modalCancel").onclick = () => finish(false);
  $("modalClose").onclick = () => finish(false);
  let backdropPointerStarted = false;
  $("modalBackdrop").onpointerdown = (event) => { backdropPointerStarted = event.target === $("modalBackdrop"); };
  $("modalBackdrop").onclick = (event) => {
    const dismiss = event.target === $("modalBackdrop") && backdropPointerStarted;
    backdropPointerStarted = false;
    if (dismiss) finish(false);
  };
  $("modalConfirm").focus({ preventScroll: true });
}

function audit(event, roomId = state.room?.id || null, nickname = userNickname()) {
  fetch("/api/audit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event, roomId, userId: state.userId, nickname }),
    keepalive: true,
  }).catch(() => { /* static-file preview has no audit server */ });
}

function updateProfileUI() {
  const profileLocked = Boolean(state.game && !state.game.ended);
  const self = currentPlayer();
  const possessedBodyId = state.game?.possessedBodyId || self?.possessedBodyId;
  const possessedBody = possessedBodyId ? state.game?.players.find((player) => player.id === possessedBodyId) : null;
  const gameIdentityName = state.game?.possessedBodyNickname || possessedBody?.nickname || userNickname();
  const gameIdentityPicture = possessedBody?.avatarUrl || state.googleProfile?.picture || null;
  $("headerNickname").textContent = userNickname();
  $("headerAvatarInitial").textContent = avatarLetter(userNickname());
  $("headerAvatarInitial").hidden = Boolean(state.googleProfile?.picture);
  $("headerAvatarImage").hidden = !state.googleProfile?.picture;
  if (state.googleProfile?.picture) $("headerAvatarImage").src = state.googleProfile.picture;
  else $("headerAvatarImage").removeAttribute("src");
  $("phoneProfileName").textContent = gameIdentityName;
  $("phoneProfileInitial").textContent = avatarLetter(gameIdentityName);
  $("phoneProfileInitial").hidden = Boolean(gameIdentityPicture);
  $("phoneProfileImage").hidden = !gameIdentityPicture;
  if (gameIdentityPicture) $("phoneProfileImage").src = gameIdentityPicture;
  else $("phoneProfileImage").removeAttribute("src");
  $("profileMenuStatus").textContent = state.googleProfile
    ? "Google 연결 · " + state.googleProfile.email
    : "Google 계정을 연결하면 프로필 사진을 사용할 수 있어요.";
  $("phoneProfileStatus").textContent = possessedBody
    ? "사칭 중 · 피해자의 게임 내 이름과 사진을 이어받았습니다. Google 계정은 그대로입니다."
    : state.googleProfile
    ? "Google 연결됨 · " + state.googleProfile.email
    : "Google 계정을 연결해 프로필 사진을 가져올 수 있어요.";
  const connectState = state.googleProfile ? "연결됨" : state.googleClientId ? "연결하기" : state.googleConfigReady ? "서버 설정 필요" : "설정 확인 중";
  $("googleHeaderConnectState").textContent = connectState;
  $("googlePhoneConnectState").textContent = state.googleProfile ? "연결 상태와 해제 관리" : state.googleClientId ? "프로필 사진과 이름 연결" : "서버 Google 설정 필요";
  $("googleProfileConnect").querySelector("b").textContent = state.googleProfile ? "Google 연결 관리" : "Google 계정 연결";
  $("profileNicknameInput").value = userNickname();
  $("profileNicknameInput").disabled = profileLocked;
  $("saveNickname").disabled = profileLocked;
  $("googleProfileConnect").disabled = profileLocked;
  $("gameProfileLockNotice").classList.toggle("hidden", !profileLocked);
  $("phoneProfileApp").classList.toggle("is-game-locked", profileLocked);
}

function setNickname(nextName) {
  if (state.game && !state.game.ended) {
    updateProfileUI();
    toast("게임 중에는 프로필을 수정할 수 없습니다. 사칭은 대상의 게임 내 정체성을 자동으로 이어받습니다.");
    return false;
  }
  const safeName = String(nextName || "").trim().replace(/[\r\n\t]/g, " ").slice(0, 18);
  if (!safeName) { toast("닉네임을 입력해 주세요."); return false; }
  const changed = safeName !== state.nickname;
  state.nickname = safeName;
  storeWrite("blockout_nickname", safeName);
  if (window.OnlineGame?.connected) window.OnlineGame.updateProfile({ nickname: safeName, avatarUrl: state.googleProfile?.picture || null });
  updateProfileUI();
  if (state.room) {
    const member = state.room.members.find((item) => item.id === state.userId);
    if (member) { member.nickname = safeName; member.avatarUrl = state.googleProfile?.picture || null; }
    renderLobby();
  }
  const player = currentPlayer();
  if (player) {
    player.nickname = safeName;
    player.avatar = avatarLetter(safeName);
    player.avatarUrl = state.googleProfile?.picture || null;
    state.game.messages.forEach((message) => { if (message.authorId === state.userId) { message.nickname = safeName; message.avatarUrl = player.avatarUrl; } });
    renderGame();
  }
  if (changed) audit("profile.nickname_change", state.room?.id, safeName);
  toast("기본 닉네임을 저장했습니다.");
  return true;
}

function renderRanking() {
  if (state.onlineReady) {
    const ranking = state.onlineRanking.slice(0, 5);
    if (!ranking.length) {
      $("rankingList").innerHTML = '<div class="ranking-empty">온라인 승리 점수를 기록한 유저가 아직 없습니다.</div>';
      return;
    }
    $("rankingList").innerHTML = ranking.map((item, index) => `<div class="rank-row"><span class="rank-no">${String(index + 1).padStart(2, "0")}</span><span class="rank-avatar">${esc(avatarLetter(item.nickname))}</span><span class="rank-name">${esc(item.nickname)}${item.isSelf || item.id === state.userId ? " · 나" : ""}</span><span class="rank-score">${Number(item.score || 0).toLocaleString()} P</span></div>`).join("");
    return;
  }
  const stored = (() => { try { return JSON.parse(storeRead("blockout_scores", "{}")); } catch { return {}; } })();
  const ownScore = Number(stored[state.userId] || 0);
  const base = ownScore > 0 ? [{ id: state.userId, nickname: userNickname(), score: ownScore }] : [];
  if (!base.length) {
    $("rankingList").innerHTML = '<div class="ranking-empty">아직 기록된 순위 점수가 없습니다.</div>';
    return;
  }
  $("rankingList").innerHTML = base.slice(0, 5).map((item, index) => `<div class="rank-row"><span class="rank-no">${String(index + 1).padStart(2, "0")}</span><span class="rank-avatar">${esc(avatarLetter(item.nickname))}</span><span class="rank-name">${esc(item.nickname)}${item.id === state.userId ? " · 나" : ""}</span><span class="rank-score">${item.score.toLocaleString()} P</span></div>`).join("");
}

function showRankingWindow() {
  const rows = $("rankingList").innerHTML || '<div class="ranking-empty">아직 기록된 순위 점수가 없습니다.</div>';
  openModal({
    title: "이번 시즌 순위",
    kicker: "TOP 5",
    body: `<p class="ranking-account-note">Google 연결 계정은 같은 계정끼리 점수를 합산합니다. 게스트 점수는 서버가 재시작되기 전까지 유지됩니다.</p><div class="ranking-window-list">${rows}</div><div class="rank-note"><strong>이기면 받는 점수</strong><br />마피아 팀 승리 <b>+100</b><br />시민 팀 승리 <b>+20</b></div>`,
    confirmText: "닫기",
    hideCancel: true,
  });
}

function createTutorialGame() {
  const names=["나","윤서","재민","하린","도현","서연","지후","수빈","현우","도윤"];
  const players=names.map((nickname,index)=>({id:index===0?state.userId:index===9?"tutorial_mafia":"tutorial_player_"+index,nickname:index===0?userNickname():nickname,avatarUrl:null,role:index===9?"mafia":"citizen",jobId:"civilian",alive:true,spectating:false,blocks:new Set(),position:{x:1000+index*170,y:1100+index*90},positionHistory:[],transit:null}));
  const now=Date.now();
  const game = {phase:"live",ended:false,seconds:1200,players,mafiaCount:1,world:{size:6000,position:{x:1000,y:1000},transit:null,vehicles:[],facilities:{power:{id:"power",name:"전력 관리소",x:1350,y:1650,active:false,readyAt:now},water:{id:"water",name:"상수도 관리소",x:4650,y:4350,active:false,readyAt:now}},restrooms:[],restroomMapPoints:[],dongGrid:[],legalDongs:[],transitPausedClientUntil:0},voteState:{status:"idle",attemptsUsed:0,maxAttempts:2,draft:null,approvals:new Set(),ballots:new Map(),eligibleVoterIds:[],seconds:0,proposalSeconds:0,lastResult:null},voteQuorum:4,voteChat:[],messages:[],socialFeed:[],assassinationTargets:[],mafiaCoordinates:[],nearbyCoordinates:[],mafiaBystanders:[],myBloodRisk:0,ownedPersonas:[],activePersonaId:state.userId,teleportClientReadyAt:0,assassinationClientReadyAt:0,socialDeleteClientReadyAt:0,transitStopClientReadyAt:0,facilityTask:null,currentApp:"home"};
  game.world.facilities.garage = { id: "garage", name: "\uC815\uBE44\uC18C", x: 2000, y: 2000 };
  game.world.facilities.restaurant = { id: "restaurant", name: "\uC2DD\uB2F9", x: 2500, y: 2500 };
  game.world.facilities.church = { id: "church", name: "\uAD50\uD68C", x: 3000, y: 3000 };
  return game;
}
function closeTutorialApps() {
  if (state.prayerLocalHolding) stopChurchPrayerHold();
  state.prayerUiOpen = false;
  restoreTutorialDockedAppWindows();
  document.querySelectorAll("#gameScreen .phone-app").forEach(app=>app.classList.add("hidden"));
  document.body.classList.remove("game-app-open");
  if(state.game)state.game.currentApp="home";
  setQuickActionsOpen(true);$("phoneAppName").textContent="바탕 화면";renderAppWindowTaskbar();
}
function prepareTutorialScene(scene) {
  const game=state.game;if(!game)return;
  const step=TUTORIAL_STEPS[state.tutorialStepIndex];
  clearFacilityPuzzleRefreshTimers();
  state.facilityPuzzlePending = null;
  if (scene === "garage") state.facilityPuzzles.garage = null;
  if (scene === "restaurant") state.facilityPuzzles.restaurant = null;
  const me=currentPlayer(), target=game.players.find(p=>p.id==="tutorial_player_1"), secondTarget=game.players.find(p=>p.id==="tutorial_player_2"), thirdTarget=game.players.find(p=>p.id==="tutorial_player_3"), mafia=game.players.find(p=>p.id==="tutorial_mafia");
  game.ended=false;game.phase="live";game.seconds=1200;game.assassinationTargets=[];game.mafiaCoordinates=[];game.nearbyCoordinates=[];game.mafiaBystanders=[];game.myBloodRisk=0;game.socialFeed=[];game.facilityTask=null;
  game.voteState={status:"idle",attemptsUsed:0,maxAttempts:2,draft:null,approvals:new Set(),ballots:new Map(),eligibleVoterIds:[],seconds:0,proposalSeconds:0,lastResult:null};game.voteQuorum=4;
  game.players.forEach(p=>{p.alive=true;p.role="citizen";p.jobId="civilian";p.position={x:1000,y:1000};});
  if(target)target.nickname="민준";if(mafia)mafia.nickname="도윤";
  game.world.transit=null;game.world.vehicles=[];game.world.clientTransitArrivalAt=0;game.world.lastTransitArrival=null;game.world.position={x:1000,y:1000};game.world.facilities.power.active=false;game.world.facilities.water.active=false;game.world.facilities.power.readyAt=Date.now();game.world.facilities.water.readyAt=Date.now();game.world.restrooms=[];
  state.selectedPlayerId=null;state.transitDestinationPickMode=false;state.socialMapPins=new Set();
  if(scene==="transit"){me.role="citizen";}
  else if(scene==="mafia"){
    me.role="mafia";me.jobId="civilian";game.mafiaCount=1;game.world.position={x:1000,y:1000};me.position={...game.world.position};
    const aliveIds=new Set([state.userId,target?.id,secondTarget?.id,thirdTarget?.id]);
    game.players=game.players.filter(player=>aliveIds.has(player.id));
    game.players.forEach(player=>{player.alive=true;player.spectating=false;});
    if(target)target.nickname="시민 A";if(secondTarget)secondTarget.nickname="시민 B";if(thirdTarget)thirdTarget.nickname="시민 C";
    const targetLocations=[
      {player:target,x:1010,y:1000,location:"강남구 역삼동 03-04"},
      {player:secondTarget,x:2600,y:2200,location:"강남구 대치동 05-04"},
      {player:thirdTarget,x:4300,y:4200,location:"강남구 삼성동 08-08"},
    ].filter(item=>item.player);
    game.assassinationTargets=targetLocations.map(({player})=>({id:player.id,nickname:player.nickname,avatarUrl:null}));
    game.mafiaCoordinates=targetLocations.map(({player,x,y,location})=>({id:player.id,nickname:player.nickname,x,y,distance:Math.round(Math.hypot(x-me.position.x,y-me.position.y)),location,live:true,updatedAt:Date.now()}));
    game.nearbyCoordinates=game.mafiaCoordinates;
  }else if(scene==="evidence"){
    me.role="mafia";game.world.position={x:2000,y:2000};me.position={...game.world.position};game.myBloodRisk=35;
    if(target){target.alive=false;target.spectating=true;target.position={x:2000,y:2000};}
    game.messages=[{id:"tutorial-prior-assassination",authorId:"system",nickname:"SYSTEM",text:"민준이 암살당했습니다. 현장에 목격 행인이 남아 있습니다.",channel:"general",at:Date.now(),likes:new Set()}];
    game.mafiaBystanders=[{id:"tutorial_witness",kind:"crime",x:2002,y:2000,distance:2,location:"강남구 역삼동"}];
    game.world.restroomMapPoints=[];
    game.world.restrooms=state.tutorialMockMode
      ? [{id:"화장실",x:2200,y:2000,distance:200}]
      : [{id:"화장실",x:3000,y:2000,distance:1000}];
    if(step?.target?.includes("restroom-clean")){game.myBloodRisk=35;game.world.restrooms[0]={id:"화장실",x:2005,y:2000,distance:5};}
  }else if(scene==="power"){
    const mafiaAction=step?.target?.includes("power-hack")||step?.waitForTask==="power.hack";
    me.role=mafiaAction?"mafia":"citizen";
    const atPower=step?.target?.includes("power-repair")||step?.target?.includes("power-hack")||step?.waitForTask==="power.hack";
    game.world.position=atPower?{x:1350,y:1650}:{x:1000,y:1000};me.position={...game.world.position};game.world.facilities.power.active=!mafiaAction;
    if(target){target.position={x:1420,y:2650};game.nearbyCoordinates=[{id:target.id,nickname:target.nickname,x:target.position.x,y:target.position.y,distance:70,location:"강남구 도곡동",live:true,updatedAt:Date.now()}];}
  }else if(scene==="water"){me.role="citizen";game.world.position=step?.target?.includes("water-shut")?{x:4650,y:4350}:{x:3650,y:4350};me.position={...game.world.position};}
  else if(scene==="garage"){
    me.role="citizen";me.jobId="civilian";game.world.facilities.garage={id:"garage",name:"\uC815\uBE44\uC18C",x:2000,y:2000};game.world.position={x:2000,y:2000};me.position={...game.world.position};
  }else if(scene==="restaurant"){
    me.role="citizen";me.jobId="civilian";game.world.facilities.restaurant={id:"restaurant",name:"\uC2DD\uB2F9",x:2500,y:2500};game.world.position={x:2500,y:2500};me.position={...game.world.position};
  }else if(scene==="church"){
    me.role="citizen";me.jobId="civilian";game.world.facilities.church={id:"church",name:"\uAD50\uD68C",x:3000,y:3000};game.world.position={x:3000,y:3000};me.position={...game.world.position};state.prayerUiOpen=false;state.tutorialPrayerComplete=false;
  }
  else if(scene==="social"){me.role="citizen";game.world.position={x:2200,y:1800};game.socialFeed=[{id:"tutorial-post",author:"목격자",avatarUrl:null,text:"역삼동 전력 관리소 근처에서 사건을 봤습니다.",location:"강남구 역삼동",x:2350,y:1850,kind:"crime",at:Date.now()}];}
  else if(scene==="citizen-investigation"){
    me.role="citizen";me.jobId="civilian";mafia.role="mafia";game.mafiaCount=1;
    game.world.position={x:1000,y:1000};me.position={...game.world.position};
    mafia.nickname="도윤";if(target)target.nickname="민준";
    const incidentAt=Date.now()-90_000;
    const comparePlaces=["강남구 삼성동 07-06","강남구 대치동 08-07","강남구 도곡동 05-09","강남구 청담동 02-03","강남구 논현동 03-02","강남구 압구정동 01-04","강남구 개포동 09-08","강남구 수서동 11-07"];
    const coordinates=new Map([[state.userId,{x:1000,y:1000,location:"강남구 역삼동 03-04"}],[mafia.id,{x:1450,y:1250,location:"강남구 역삼동 04-04"}],[target?.id,{x:4300,y:4200,location:"강남구 삼성동 07-06"}]]);
    game.players.forEach((player,index)=>{
      const place=coordinates.get(player.id)||{x:2600+(index%3)*350,y:3300+Math.floor(index/3)*330,location:comparePlaces[index%comparePlaces.length]};
      player.position={x:place.x,y:place.y};
      player.locationVisible=true;
      const recordLocation=player.id===mafia.id?"강남구 역삼동 04-04":place.location;
      player.locationHistory=[
        {at:incidentAt-90_000,location:recordLocation},
        {at:incidentAt,location:recordLocation},
      ];
    });
    game.nearbyCoordinates=game.players.filter(player=>player.id!==state.userId).map(player=>({id:player.id,nickname:player.nickname,x:player.position.x,y:player.position.y,distance:Math.round(Math.hypot(player.position.x-me.position.x,player.position.y-me.position.y)),location:player.locationHistory.at(-1)?.location||"강남구 위치",live:false,updatedAt:incidentAt,alive:player.alive}));
    const incidentTime=new Date(incidentAt).toLocaleTimeString("ko-KR",{hour:"2-digit",minute:"2-digit"});
    game.socialFeed=[{id:"tutorial-citizen-witness",author:"역삼동 목격자",avatarUrl:null,text:`${incidentTime} 역삼동 04-04 골목에서 암살 현장을 목격했습니다.`,location:"강남구 역삼동 04-04",x:1200,y:1000,kind:"crime",at:incidentAt+12_000}];
  }
  else if(scene==="vote"){
    me.role="citizen";mafia.role="mafia";game.world.position={x:2200,y:1800};me.position={...game.world.position};
    const nomineeId=mafia.id, now=Date.now(), vote=game.voteState;
    vote.draft={proposerId:me.id,nominees:[nomineeId],evidenceText:"민준은 사건 시각에 삼성동 07-06에 있어 알리바이가 있고, 도윤은 목격 장소인 역삼동 04-04에 있었습니다."};
    if(step?.target?.includes("data-vote-submit")){vote.status="draft";vote.approvals=new Set([me.id]);}
    else if(step?.target?.includes("data-vote-approve")){vote.status="proposal";vote.approvals=new Set([mafia.id]);vote.proposalSeconds=60;}
    else if(step?.target?.includes("data-vote-ballot")){vote.status="active";vote.approvals=new Set([me.id]);vote.startedAt=now;vote.clientEndsAt=now+120_000;vote.seconds=120;vote.eligibleVoterIds=game.players.filter(player=>player.alive).map(player=>player.id);vote.ballots=new Map();}
    else {vote.status="idle";vote.draft=null;}
  }
  game.teleportClientReadyAt=0;game.assassinationClientReadyAt=0;renderGame();
}
function restoreTutorialTargetHighlight() {
  if (!state.tutorialMode || state.tutorialStepIndex < 0 || state.tutorialStepIndex >= state.tutorialEndIndex) return;
  document.querySelectorAll(".tutorial-step-target").forEach((element) => element.classList.remove("tutorial-step-target"));
  document.querySelectorAll(".tutorial-step-target-group").forEach((element) => element.classList.remove("tutorial-step-target-group"));
  if (state.tutorialNoticeNeedsClick) return;
  const selector = state.tutorialTargetSelector;
  if (!selector) return;
  const step = TUTORIAL_STEPS[state.tutorialStepIndex];
  const targets = [...document.querySelectorAll(selector)];
  if (!targets.length) return;
  targets.forEach((target) => target.classList.add("tutorial-step-target"));
}
function restoreTutorialDockedAppWindows() {
  document.querySelectorAll("#phoneHome.tutorial-target-layer, .phone-app.tutorial-target-layer")
    .forEach((element) => element.classList.remove("tutorial-target-layer"));
  document.querySelectorAll("#gameScreen .phone-app").forEach((app) => {
    if (app.dataset.tutorialDockOriginalStyles == null) return;
    let original = {};
    try { original = JSON.parse(app.dataset.tutorialDockOriginalStyles); } catch { /* stale tutorial state */ }
    Object.entries(original).forEach(([property, entry]) => {
      const value = typeof entry === "string" ? entry : entry?.value || "";
      const priority = typeof entry === "string" ? "" : entry?.priority || "";
      if (value) app.style.setProperty(property, value, priority);
      else app.style.removeProperty(property);
    });
    delete app.dataset.tutorialDockOriginalStyles;
    updatePhoneAppWindowScale(app);
  });
}
let tutorialInstructionLayoutFrame = 0;
function scheduleTutorialInstructionLayout() {
  if (!state.tutorialMode || tutorialInstructionLayoutFrame) return;
  tutorialInstructionLayoutFrame = requestAnimationFrame(() => {
    tutorialInstructionLayoutFrame = requestAnimationFrame(() => {
      tutorialInstructionLayoutFrame = 0;
      if (state.tutorialMode) positionTutorialInstructionBar();
    });
  });
}
let tutorialAppDockFrame = 0;
function scheduleTutorialAppDock() {
  if (!state.tutorialMode || tutorialAppDockFrame) return;
  tutorialAppDockFrame = requestAnimationFrame(() => {
    tutorialAppDockFrame = requestAnimationFrame(() => {
      tutorialAppDockFrame = 0;
      if (state.tutorialMode) fitTutorialAppWindows();
    });
  });
}
function fitTutorialAppWindows() {
  const bar = $("tutorialInstructionBar");
  const overlay = $("tutorialOverlay");
  if (!bar || !overlay || overlay.classList.contains("hidden")) return;
  const rootZoom = Number.parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
  const barRect = bar.getBoundingClientRect();
  const overlayRect = overlay.getBoundingClientRect();
  const visibleTaskbar = [...document.querySelectorAll("#desktopTaskbar, .phone-bottom")]
    .filter((element) => element.getClientRects().length && getComputedStyle(element).display !== "none")
    .map((element) => element.getBoundingClientRect())
    .sort((a, b) => a.top - b.top)[0] || null;
  const safeTop = overlayRect.top + 8 * rootZoom;
  const safeBottom = Math.min(overlayRect.bottom, (visibleTaskbar?.top ?? overlayRect.bottom) - 8 * rootZoom);
  const gap = 12 * rootZoom;
  const upperBottom = Math.min(barRect.top - gap, safeBottom);
  const lowerTop = Math.max(barRect.bottom + gap, safeTop);
  const upperHeight = Math.max(0, upperBottom - safeTop);
  const lowerHeight = Math.max(0, safeBottom - lowerTop);
  const useUpperRegion = upperHeight >= lowerHeight;
  const regionTop = useUpperRegion ? safeTop : lowerTop;
  const regionBottom = useUpperRegion ? upperBottom : safeBottom;
  document.querySelectorAll("#gameScreen .phone-app:not(.hidden)").forEach((app) => {
    // Facility mini-games need their full playfield visible. Docking them into
    // the strip above or below the tutorial card repeatedly changed their
    // height (and made the restaurant window visibly jump during reflow).
    // Restore their normal desktop size once, then leave geometry to the
    // regular viewport resize handler.
    if (["garage", "restaurant", "church"].includes(app.dataset.appView)) {
      if (app.dataset.tutorialDockOriginalStyles != null) {
        let original = {};
        try { original = JSON.parse(app.dataset.tutorialDockOriginalStyles); } catch { /* stale tutorial state */ }
        Object.entries(original).forEach(([property, entry]) => {
          const value = typeof entry === "string" ? entry : entry?.value || "";
          const priority = typeof entry === "string" ? "" : entry?.priority || "";
          if (value) app.style.setProperty(property, value, priority);
          else app.style.removeProperty(property);
        });
        delete app.dataset.tutorialDockOriginalStyles;
        updatePhoneAppWindowScale(app);
      }
      return;
    }
    if (app.dataset.tutorialDockOriginalStyles == null) {
      app.dataset.tutorialDockOriginalStyles = JSON.stringify(Object.fromEntries(
        ["inset", "top", "left", "right", "bottom", "width", "height", "min-height", "max-height", "transform"]
          .map((property) => [property, { value: app.style.getPropertyValue(property), priority: app.style.getPropertyPriority(property) }]),
      ));
    }
    let original = {};
    try { original = JSON.parse(app.dataset.tutorialDockOriginalStyles); } catch { /* stale tutorial state */ }
    const originalValue = (property) => {
      const entry = original[property];
      return typeof entry === "string" ? entry : entry?.value || "";
    };
    Object.entries(original).forEach(([property, entry]) => {
      const value = typeof entry === "string" ? entry : entry?.value || "";
      const priority = typeof entry === "string" ? "" : entry?.priority || "";
      if (value) app.style.setProperty(property, value, priority);
      else app.style.removeProperty(property);
    });
    const parent = app.parentElement;
    const parentRect = parent?.getBoundingClientRect();
    if (!parentRect || parent.clientHeight <= 0 || parent.clientWidth <= 0) return;
    const scaleY = parentRect.height / Math.max(1, parent.clientHeight) || rootZoom;
    const scaleX = parentRect.width / Math.max(1, parent.clientWidth) || rootZoom;
    const regionTopInParent = (regionTop - parentRect.top) / scaleY;
    const regionBottomInParent = (regionBottom - parentRect.top) / scaleY;
    const originalTop = Number.parseFloat(originalValue("top")) || app.offsetTop || 8;
    const originalRect = app.getBoundingClientRect();
    const originalHeight = Number.parseFloat(originalValue("height")) || originalRect.height / scaleY;
    const originalWidth = Number.parseFloat(originalValue("width")) || originalRect.width / scaleX;
    const availableHeight = Math.max(0, regionBottomInParent - regionTopInParent);
    const minimumUsefulHeight = Math.min(128, availableHeight);
    const topInParent = Math.max(regionTopInParent, Math.min(originalTop, regionBottomInParent - minimumUsefulHeight));
    const fittedHeight = Math.max(0, Math.min(originalHeight, regionBottomInParent - topInParent));
    const availableWidth = Math.max(180, parent.clientWidth - 16 * rootZoom);
    const originalLeft = Number.parseFloat(originalValue("left")) || app.offsetLeft || 8;
    const leftInParent = Math.max(8, Math.min(originalLeft, parent.clientWidth - Math.min(originalWidth, availableWidth) - 8));
    app.style.setProperty("bottom", "auto", "important");
    app.style.setProperty("right", "auto", "important");
    app.style.setProperty("transform", "none", "important");
    app.style.setProperty("min-height", "0", "important");
    app.style.setProperty("max-height", "none", "important");
    app.style.setProperty("left", Math.round(leftInParent) + "px", "important");
    app.style.setProperty("top", Math.round(topInParent) + "px", "important");
    app.style.setProperty("width", Math.round(Math.min(originalWidth, availableWidth)) + "px", "important");
    app.style.setProperty("height", Math.round(fittedHeight) + "px", "important");
    updatePhoneAppWindowScale(app);
    const target = document.querySelector(".tutorial-step-target");
    let scrollArea = null;
    if (target && app.contains(target)) {
      for (let ancestor = target.parentElement; ancestor && ancestor !== app; ancestor = ancestor.parentElement) {
        const overflowY = getComputedStyle(ancestor).overflowY;
        if ((overflowY === "auto" || overflowY === "scroll") && ancestor.scrollHeight > ancestor.clientHeight + 1) {
          scrollArea = ancestor;
          break;
        }
      }
    }
    if (!scrollArea) return;
    const fittedRect = app.getBoundingClientRect();
    const bodyRect = scrollArea.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const headerBottom = app.querySelector(".phone-app-header")?.getBoundingClientRect().bottom ?? fittedRect.top;
    const visibleTop = Math.max(bodyRect.top, headerBottom) + 8 * rootZoom;
    const visibleBottom = Math.min(bodyRect.bottom, fittedRect.bottom) - 8 * rootZoom;
    let scrollDelta = 0;
    if (targetRect.top < visibleTop) scrollDelta = (targetRect.top - visibleTop) / scaleY;
    else if (targetRect.bottom > visibleBottom) scrollDelta = (targetRect.bottom - visibleBottom) / scaleY;
    if (scrollDelta) scrollArea.scrollTop += scrollDelta;
  });
}
function positionTutorialInstructionBar() {
  const bar = $("tutorialInstructionBar");
  const overlay = $("tutorialOverlay");
  if (!bar || !overlay || overlay.classList.contains("hidden")) return;
  const visibleTaskbar = [...document.querySelectorAll("#desktopTaskbar, .phone-bottom")]
    .filter((element) => element.getClientRects().length && getComputedStyle(element).display !== "none")
    .map((element) => element.getBoundingClientRect())
    .sort((a, b) => a.top - b.top)[0] || null;
  const rootZoom = Number.parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
  const overlayRect = overlay.getBoundingClientRect();
  const margin = 12 * rootZoom;
  const safeLeft = overlayRect.left + margin;
  const safeRight = overlayRect.right - margin;
  const availableWidth = Math.max(1, (safeRight - safeLeft) / rootZoom);
  ["inset", "right", "bottom", "width", "max-height", "overflow-y", "transform"].forEach((property) => {
    bar.style.removeProperty(property);
  });
  bar.style.setProperty("position", "absolute", "important");
  bar.style.setProperty("left", "12px", "important");
  bar.style.setProperty("top", "8px", "important");
  bar.style.setProperty("min-width", "0", "important");
  bar.style.setProperty("transition", "none", "important");
  const safeTop = overlayRect.top + margin;
  const safeBottom = Math.min(overlayRect.bottom, visibleTaskbar?.top ?? overlayRect.bottom) - margin * 2;
  const targets = [...document.querySelectorAll(".tutorial-step-target, .tutorial-step-target-group")]
    .filter((target) => target.getClientRects().length && !bar.contains(target))
    .map((target) => target.getBoundingClientRect());
  // Keep the persistent quick-action panel visible throughout the tutorial.
  // The guide previously considered only the highlighted control, so its wide
  // card could be laid over the right-hand panel and make it look as if it had
  // disappeared. Treat the panel as a protected area in the same placement
  // calculation used for highlighted targets.
  const quickActionsPanel = $("gameActionPanel");
  if (quickActionsPanel && !quickActionsPanel.classList.contains("hidden") && quickActionsPanel.getClientRects().length) {
    targets.push(quickActionsPanel.getBoundingClientRect());
  }
  const step = TUTORIAL_STEPS[state.tutorialStepIndex];
  const protectedSelectors = [];
  if (step?.waitForPrayer) protectedSelectors.push("#churchPrayerGame");
  if (step?.waitForMiniGame === "garage.tire") protectedSelectors.push("#garageScene");
  if (step?.waitForMiniGame === "restaurant.soup") protectedSelectors.push("#restaurantSoupCanvas");
  if (step?.target?.includes("data-vote-submit")) protectedSelectors.push("#voteEvidenceText");
  protectedSelectors.forEach((selector) => {
    document.querySelectorAll(selector).forEach((element) => {
      if (element.getClientRects().length && !bar.contains(element)) targets.push(element.getBoundingClientRect());
    });
  });
  document.querySelectorAll("#phoneHome.tutorial-target-layer, .phone-app.tutorial-target-layer")
    .forEach((element) => element.classList.remove("tutorial-target-layer"));
  const activeTarget = document.querySelector(".tutorial-step-target, .tutorial-step-target-group");
  const targetLayer = activeTarget?.closest(".phone-app") || activeTarget?.closest("#phoneHome");
  targetLayer?.classList.add("tutorial-target-layer");
  const safeWidth = Math.max(1, safeRight - safeLeft);
  const safeHeight = Math.max(1, safeBottom - safeTop);
  const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));
  const candidates = [];
  // On phone-sized viewports, keep the guide short enough to reserve a clear
  // strip for the quick-action panel. The guide remains scrollable when its
  // text or controls need more room.
  const maxHeightCss = Math.max(1, Math.min(safeHeight / rootZoom, window.innerWidth <= 360 ? 220 : Infinity));
  bar.style.setProperty("max-height", `${Math.floor(maxHeightCss)}px`, "important");
  bar.style.setProperty("overflow-y", "auto", "important");
  const widths = [...new Set([
    availableWidth, Math.min(780, availableWidth), 720, 640, 560, 480,
    400, 360, 320, 280, 240, 200, 180, 176, 168, 160, 152, 140, 120,
  ].map((width) => Math.max(1, Math.min(availableWidth, Math.floor(width)))))].sort((a, b) => b - a);
  widths.forEach((widthCss) => {
    bar.style.setProperty("width", `${widthCss}px`, "important");
    const rect = bar.getBoundingClientRect();
    const cardWidth = Math.min(rect.width, safeWidth);
    const cardHeight = Math.min(rect.height, safeHeight);
    const xCandidates = new Set([safeLeft, safeRight - cardWidth, safeLeft + (safeWidth - cardWidth) / 2]);
    const yCandidates = new Set([safeTop, safeBottom - cardHeight, safeTop + (safeHeight - cardHeight) / 2]);
    targets.forEach((target) => {
      xCandidates.add(clamp(target.left - cardWidth - margin, safeLeft, safeRight - cardWidth));
      xCandidates.add(clamp(target.right + margin, safeLeft, safeRight - cardWidth));
      yCandidates.add(clamp(target.top - cardHeight - margin, safeTop, safeBottom - cardHeight));
      yCandidates.add(clamp(target.bottom + margin, safeTop, safeBottom - cardHeight));
    });
    xCandidates.forEach((x) => yCandidates.forEach((y) => {
      const left = clamp(x, safeLeft, safeRight - cardWidth);
      const top = clamp(y, safeTop, safeBottom - cardHeight);
      const right = left + cardWidth;
      const bottom = top + cardHeight;
      const overlap = targets.reduce((area, target) => {
        const width = Math.max(0, Math.min(right, target.right + margin) - Math.max(left, target.left - margin));
        const height = Math.max(0, Math.min(bottom, target.bottom + margin) - Math.max(top, target.top - margin));
        return area + width * height;
      }, 0);
      candidates.push({ left, top, overlap, cardWidth, widthCss, edgePreference: (safeRight - right) + (safeBottom - bottom) });
    }));
  });
  const best = candidates.sort((a, b) => a.overlap - b.overlap || b.widthCss - a.widthCss || a.edgePreference - b.edgePreference)[0]
    || { left: safeLeft, top: safeTop, widthCss: availableWidth };
  bar.style.setProperty("width", `${best.widthCss}px`, "important");
  bar.style.setProperty("left", `${Math.round((best.left - overlayRect.left) / rootZoom)}px`, "important");
  bar.style.setProperty("top", `${Math.round((best.top - overlayRect.top) / rootZoom)}px`, "important");
  bar.classList.toggle("tutorial-instruction-compact", best.widthCss <= 240);

  scheduleTutorialAppDock();
}
function tutorialAppGate(step) {
  if (!step?.app) return null;
  const openers = {
    players: "#openPlayers", map: "#openMap", social: "#openSNS", transport: "#openTransport",
    chat: "#openMessenger", vote: "#openVote", rules: "#openRulesApp", garage: "#openGarageApp", restaurant: "#openRestaurantApp", church: "#openChurchApp",
  };
  if (!appWindowIsOpen(step.app)) return openers[step.app] ? { selector: openers[step.app], kind: "open" } : null;
  if (state.game?.currentApp !== step.app) return openers[step.app] ? { selector: openers[step.app], kind: "focus" } : null;
  return null;
}
function tutorialTargetSelector(step) {
  return tutorialAppGate(step)?.selector || step?.target || "";
}
function tutorialSingleSentence(step, appGate = null) {
  if (!step) {
    const topic = TUTORIAL_CHAPTERS[state.tutorialChapterIndex];
    if (topic === "시민 모의전") return "결과: 시민이 투표로 마피아를 지목해 승리했습니다. 다음 판에는 위치와 SNS 단서를 모아 근거와 함께 투표하세요.";
    if (topic === "마피아 모의전") return "결과: 시민 두 명을 암살해 생존 마피아와 시민 수가 같아졌습니다. 마피아 팀이 승리했습니다.";
    return "다른 챕터를 골라 계속 연습하세요.";
  }
  const appNames = { players: "참가자", map: "지도", social: "SNS", transport: "대중교통", chat: "전체 채팅", vote: "투표", rules: "게임 규칙", garage: "정비소", restaurant: "식당", church: "교회" };
  if (appGate) {
    const target = String(step.target || "");
    const isTransitDestinationPin = step.app === "map"
      && ["transit", "evidence", "power", "water"].includes(step.scene)
      && target.includes("#gangnamMap")
      && (target.includes(".map-facility-marker") || target.includes(".map-restroom-marker"));
    const appName = isTransitDestinationPin ? "버스 목적지 선택 화면" : (appNames[step.app] || "앱");
    const appInstruction = isTransitDestinationPin
      ? `버스 목적지 선택 화면${appGate.kind === "open" ? "을 여세요." : "창을 선택하세요."}`
      : `${appName} ${appGate.kind === "open" ? "앱을 여세요." : "창을 선택하세요."}`;
    return appInstruction;
  }
  if (step.guide) return step.guide;
  // Most action steps were authored with a target-specific instruction in
  // `text`. Prefer that copy over generic selector fallbacks so the sentence
  // changes with the button the player should use now.
  if (step.text) return step.text;
  if (step.waitForArrival) return "도착까지 남은 시간을 확인하세요.";
  if (step.waitForTask) return "남은 시간을 확인하고 작업이 끝날 때까지 기다리세요.";
  if (step.waitForPrayer) return "십자가를 초록 표시까지 끌어 올리고 30초 동안 누르고 계세요.";
  if (step.waitForMiniGame === "garage.tire") return "타이어를 초록 표시가 있는 바퀴 자리로 끌어 놓으세요.";
  if (step.waitForMiniGame === "restaurant.soup") return "그릇을 연달아 눌러 국물을 비우세요.";
  const target = String(step.target || "");
  if (target.includes("chooseTransitDestination")) return "목적지 선택을 눌러 지도를 여세요.";
  if (target.includes("confirmMapTransit")) return "이동을 눌러 버스를 출발시키세요.";
  if (target.includes("transitArrivalEta")) return "도착까지 남은 시간을 확인하세요.";
  if (target.includes("data-assassinate-target")) return "20m 안의 대상을 골라 암살하세요.";
  if (target.includes("mafiaBystanderList")) return "현장을 본 행인을 찾아 암살하세요.";
  if (target.includes("data-teleport-x")) return "시민 위치를 확인하고 순간이동하세요.";
  if (target.includes("data-facility-id='power'")) return "전력 관리소 핀을 눌러 목적지로 정하세요.";
  if (target.includes("data-facility-id='water'")) return "상수도 관리소 핀을 눌러 목적지로 정하세요.";
  if (target.includes("map-restroom-marker")) return "화장실 핀을 눌러 목적지로 정하세요.";
  if (target.includes("map-facility-marker")) return "시설 핀을 눌러 목적지로 정하세요.";
  if (target.includes("data-game-quick-action='power-hack'")) return "시민의 지도 시야를 끊으려 해킹하세요.";
  if (target.includes("data-game-quick-action='power-repair'")) return "숨은 위치를 보려면 전력을 복구하세요.";
  if (target.includes("data-game-quick-action='water-shut'")) return "마피아가 혈흔을 씻지 못하게 수도를 차단하세요.";
  if (target.includes("data-game-quick-action='restroom-clean'")) return "목격 단서가 되니 혈흔을 지우세요.";
  if (target.includes("data-vote-open")) return "투표 제안하기를 누르세요.";
  if (target.includes("data-vote-nominee")) return "도윤을 선택하세요.";
  if (target.includes("data-vote-submit")) return "의심하는 이유를 입력하고 제출하세요.";
  if (target.includes("data-vote-approve")) return "찬성하기를 누르세요.";
  if (target.includes("data-vote-ballot")) return "도윤에게 투표하세요.";
  if (target.includes("data-vote-")) return "투표 화면에서 현재 표시된 버튼을 누르세요.";
  if (target.includes("data-social-pin")) return "목격 글의 위치를 지도에 표시하세요.";
  if (target.includes("#gangnamMap")) return "지도에서 위치와 시설을 살펴보세요.";
  if (target.includes("#openTransport")) return "버스 앱을 여세요.";
  if (target.includes("#openPlayers")) return "참가자 앱에서 위치를 확인하세요.";
  if (target.includes("#openSNS")) return "SNS 앱을 열어 제보를 확인하세요.";
  if (target.includes("#openMap")) return "지도 앱을 열어 위치를 살펴보세요.";
  if (target.includes("#openGarageApp")) return "정비소 앱에서 타이어를 교체하세요.";
  if (target.includes("#openRestaurantApp")) return "식당 앱에서 국물을 비우세요.";
  if (target.includes("#openChurchApp")) return "미션 수행을 위해 교회 앱을 들어가세요.";
  if (target.includes("#openVote")) return "투표 앱을 열어 용의자를 지목하세요.";
  if (step.scene === "garage") return "타이어를 초록 표시가 있는 바퀴 자리로 끌어 놓으세요.";
  if (step.scene === "restaurant") return "국물을 연속 클릭해 그릇을 비우세요.";
  if (step.scene === "church") return "십자가를 초록 표시까지 끌어 올리고 30초 동안 누르고 계세요.";
  if (step.scene === "vote") return "근거를 확인하고 용의자를 지목하세요.";
  if (step.scene === "social") return "목격 글과 위치 기록을 함께 살펴보세요.";
  return "화면의 표시된 버튼을 눌러 진행하세요.";
}
function tutorialReasonForStep(step, appGate = null) {
  if (!step) return "";
  const target = String(step.target || "");
  const topic = String(step.topic || "");
  if (step.scene === "evidence") {
    if (target.includes("#openTransport")) return "버스로 이동하는 동안에도 혈흔이 보여 화장실로 서둘러야 합니다.";
    if (target.includes("chooseTransitDestination")) return "화장실에 도착하면 남은 혈흔을 씻을 수 있습니다.";
    if (target.includes("map-restroom-marker")) return "화장실을 목적지로 골라야 씻기 작업을 시작할 수 있습니다.";
    if (target.includes("confirmMapTransit")) return "화장실까지 이동해야 혈흔을 지울 수 있습니다.";
    if (target.includes("transitArrivalEta")) return "도착 전까지 혈흔은 계속 노출됩니다.";
    if (target.includes("restroom-clean")) return "혈흔을 씻으면 목격 단서가 줄어듭니다.";
    if (target.includes("restroom.clean")) return "씻기가 끝나야 혈흔이 사라집니다.";
  }
  if (step.scene === "water") {
    if (target.includes("#openTransport")) return "상수도 관리소에 도착해야 차단할 수 있습니다.";
    if (target.includes("chooseTransitDestination")) return "시설 행동은 도착한 뒤에 사용할 수 있습니다.";
    if (target.includes("facility-id='water'")) return "상수도 관리소를 목적지로 정합니다.";
    if (target.includes("confirmMapTransit")) return "버스가 출발하면 상수도 관리소로 이동합니다.";
    if (target.includes("transitArrivalEta")) return "차단은 상수도 관리소에 도착한 뒤 가능합니다.";
    if (target.includes("water-shut")) return "수도가 끊기면 마피아는 화장실에서 혈흔을 씻지 못합니다.";
    if (target.includes("water.shut")) return "작업이 끝나야 수도 공급이 차단됩니다.";
  }
  let reason = "이 과정을 알면 다음 행동을 고르기 쉽습니다.";
  if (topic === "게임의 진행") {
    if (target.includes(".match-bar") || target.includes(".phone-home-heading")) reason = "생존 인원과 내 역할을 알아야 승리 조건에 맞는 행동을 고를 수 있습니다.";
    else if (target.includes("#openPlayers")) reason = "참가자 상태와 위치 기록을 알아야 추리하거나 다음 행동을 정할 수 있습니다.";
    else if (target.includes("#openMap")) reason = "참가자와 시설의 위치를 알아야 이동 경로와 사건 동선을 살필 수 있습니다.";
    else if (target.includes("#openTransport")) reason = "버스 목적지를 정해야 멀리 있는 참가자나 시설까지 이동할 수 있습니다.";
    else if (target.includes("#openMessenger")) reason = "전체 채팅에서 정보를 나누면 서로의 추리를 맞춰 볼 수 있습니다.";
    else if (target.includes("#openSNS")) reason = "행인의 목격 글이 사건의 시간과 장소를 알려주는 단서가 됩니다.";
    else if (target.includes("#openSubscriptions")) reason = "관심 참가자와 칸의 새 기록을 놓치지 않도록 알림을 모아 볼 수 있습니다.";
    else if (target.includes("#openVote")) reason = "모은 단서를 투표로 연결해 의심 인물을 함께 판단합니다.";
    else if (target.includes("#openRulesApp")) reason = "규칙을 다시 확인하면 각 단계에서 가능한 행동을 판단하기 쉽습니다.";
    else if (target.includes("#gameActionPanel") || target.includes("#closeGameActionPanel")) reason = "빠른 행동 창에서 지금 가능한 능력과 남은 시간을 확인할 수 있습니다.";
    else if (target.includes("#phoneAppName")) reason = "현재 열린 앱을 알아야 창을 다시 찾거나 닫을 수 있습니다.";
    else if (target.includes("#gameTaskbarNotice")) reason = "작업 표시줄 안내를 확인하면 지금 할 일을 놓치지 않습니다.";
    else if (target.includes("#exitGameButton")) reason = "나가기 버튼의 위치를 알아 두면 판을 마친 뒤 대기실로 돌아가기 쉽습니다.";
    else reason = "화면과 앱의 역할을 알면 실제 판에서 필요한 정보와 행동을 빠르게 찾을 수 있습니다.";
  } else if (topic === "순간이동과 암살" || topic === "마피아 모의전") {
    if (target.includes("#openPlayers")) reason = "시민의 실시간 위치를 알아야 접근할 대상을 고를 수 있습니다.";
    else if (target.includes("data-teleport-x")) reason = "순간이동으로 암살 가능한 거리까지 빠르게 접근합니다.";
    else if (target.includes("data-assassinate-target")) reason = "시민을 줄여 마피아 승리 조건에 다가갑니다.";
    else if (target.includes("data-open-player-detail")) reason = "마피아는 시민의 위치를 실시간으로 추적할 수 있습니다.";
    else reason = "마피아는 시민 수를 줄여 생존 시민과 같아지면 승리합니다.";
  } else if (topic === "암살과 은폐") {
    if (target.includes("mafiaBystanderList")) reason = "현장 목격 행인이 살아 있으면 사건 위치가 SNS에 제보됩니다.";
    else if (target.includes("restroom-clean") || target.includes("restroom.clean")) reason = "혈흔이 남아 있으면 행인이 발견해 위치를 제보할 수 있습니다.";
    else if (target.includes("transitArrivalEta") || target.includes("chooseTransitDestination") || target.includes("map-restroom-marker") || target.includes("openTransport")) reason = "혈흔은 버스 이동 중에도 노출되므로 화장실에 빨리 도착해야 합니다.";
    else reason = "암살 뒤 남은 혈흔은 행인이 발견하면 위치 단서가 됩니다.";
  } else if (topic === "전력시설 복구와 상수도 차단" && step.scene === "water") {
    reason = target.includes("water-shut")
      ? "수도 공급이 끊기면 마피아는 화장실에서 혈흔을 씻지 못합니다."
      : "차단이 끝날 때까지 화장실을 사용할 수 없습니다.";
  } else if (target.includes("mafiaBystanderList")) {
    reason = "목격 행인이 남아 있으면 사건 장소를 SNS에 제보할 수 있습니다.";
  } else if (target.includes("restroom-clean")) {
    reason = "혈흔이 남으면 행인이 발견해 SNS에 올릴 수 있으므로 화장실에서 씻어야 합니다.";
  } else if (target.includes("power-hack") || target.includes("power.hack")) {
    reason = "정전은 시민의 먼 위치 정보를 가려 추리를 어렵게 합니다.";
  } else if (target.includes("power-repair") || target.includes("power.repair")) {
    reason = "정전을 끝내면 시민이 먼 위치 기록을 다시 확인할 수 있습니다.";
  } else if (target.includes("water-shut") || target.includes("water.shut")) {
    reason = "수도 공급을 막으면 마피아가 화장실에서 혈흔을 씻지 못합니다.";
  } else if (target.includes("garageTirePiece") || target.includes("openGarageApp")) {
    reason = "타이어를 교체하면 이후 버스 이동 시간이 짧아집니다.";
  } else if (target.includes("restaurantSoupClick") || target.includes("openRestaurantApp")) {
    reason = "국물을 비우면 나를 암살한 마피아에게 남는 혈흔 단서가 강해집니다.";
  } else if (target.includes("churchPrayerHand") || target.includes("openChurchApp")) {
    reason = "교회에서 십자가를 유지하면 참가자의 위치 기록이 더 자주 갱신됩니다.";
  } else if (target.includes("data-teleport-x")) {
    reason = "멀리 있는 시민에게 접근해 암살 가능한 거리 안으로 들어가기 위해 순간이동합니다.";
  } else if (target.includes("data-assassinate-target")) {
    reason = "시민을 탈락시키면 마피아와 시민 수를 좁혀 마피아 승리 조건에 다가갑니다.";
  } else if (target.includes("chooseTransitDestination")) {
    reason = "목적지를 정해야 버스 경로와 도착 시간이 계산됩니다.";
  } else if (target.includes("map-facility-marker") || target.includes("map-restroom-marker") || target.includes("facility-id='power'") || target.includes("facility-id='water'")) {
    reason = "목적지 핀을 골라야 버스가 필요한 시설까지 이동합니다.";
  } else if (target.includes("confirmMapTransit")) {
    reason = "이동을 확인해야 버스가 출발하고 시설에 갈 수 있습니다.";
  } else if (target.includes("transitArrivalEta")) {
    reason = "시설 행동은 도착한 뒤에만 쓸 수 있으므로 이동이 끝났는지 확인합니다.";
  } else if (target.includes("socialFeed") || target.includes("#openSNS")) {
    reason = "목격 글의 시각과 장소를 위치 기록에 대조해야 의심 대상을 좁힐 수 있습니다.";
  } else if (target.includes("#gangnamMap")) {
    reason = "지도에서 목격 위치와 참가자 기록을 나란히 봐야 동선을 비교할 수 있습니다.";
  } else if (target.includes("data-vote-approve")) {
    reason = "생존자 동의가 모여야 정식 투표가 시작됩니다.";
  } else if (target.includes("data-vote-ballot")) {
    reason = "투표로 마피아를 지목해야 시민 팀 승리로 이어집니다.";
  } else if (target.includes("data-vote-submit")) {
    reason = "근거를 제출해야 다른 생존자가 제안을 검토하고 승인할 수 있습니다.";
  } else if (target.includes("data-vote-nominee")) {
    reason = "사건 장소와 위치 기록이 일치하는 참가자를 제안 대상으로 정합니다.";
  } else if (target.includes("data-vote-open") || target.includes("#openVote")) {
    reason = "모은 단서를 용의자 제안으로 이어야 생존자들이 함께 판단할 수 있습니다.";
  } else if (target.includes("data-player-list-back") || target.includes("data-open-player-detail")) {
    reason = "사건 시각의 위치 기록을 여러 참가자와 비교해야 한 사람만 보고 성급히 단정하지 않습니다.";
  } else if (target.includes("#openTransport")) {
    reason = "버스는 참가자와 시설 사이를 이동하는 수단이므로 목적지를 정해야 합니다.";
  } else if (target.includes("#openPlayers")) {
    reason = topic === "마피아 모의전"
      ? "시민의 위치와 거리를 확인해야 안전하게 접근해 암살할 수 있습니다."
      : "생존 상태와 위치 기록을 확인해야 사건 시각의 동선을 추리할 수 있습니다.";
  } else if (target.includes("#openMap")) {
    reason = "지도에서 참가자와 시설의 위치를 확인해야 이동과 추리를 계획할 수 있습니다.";
  } else if (target.includes("#openRulesApp")) {
    reason = "필요할 때 규칙을 다시 확인하면 다음 행동을 판단하기 쉽습니다.";
  } else if (target.includes("#gameActionPanel") || target.includes("#closeGameActionPanel")) {
    reason = "빠른 행동 창에서 현재 가능한 능력과 남은 시간을 확인할 수 있습니다.";
  } else if (target.includes("#gameTaskbarNotice")) {
    reason = "작업 표시줄 안내를 확인하면 지금 할 일을 놓치지 않습니다.";
  } else if (target.includes("#exitGameButton")) {
    reason = "나가기 버튼의 위치를 알아 두면 판을 마친 뒤 대기실로 돌아가기 쉽습니다.";
  }
  return reason;
}
function renderTutorialStep() {
  const step = state.tutorialStepIndex >= state.tutorialEndIndex ? null : TUTORIAL_STEPS[state.tutorialStepIndex];
  document.querySelectorAll(".tutorial-step-target").forEach((element) => element.classList.remove("tutorial-step-target"));
  document.querySelectorAll(".tutorial-step-target-group").forEach((element) => element.classList.remove("tutorial-step-target-group"));
  state.tutorialTargetSelector = tutorialTargetSelector(step);
  if (!step) {
    state.tutorialNoticeNeedsClick = false;
    $("tutorialReasonRow")?.classList.add("hidden");
    if ($("tutorialReason")) $("tutorialReason").textContent = "";
    const topic = TUTORIAL_CHAPTERS[state.tutorialChapterIndex];
    const mockChapter = topic === "시민 모의전" || topic === "마피아 모의전";
    if (mockChapter && state.game) {
      state.game.ended = true;
      state.game.phase = "ended";
      state.game.endReason = tutorialSingleSentence(null);
    }
    $("tutorialProgressLabel").textContent = mockChapter ? "모의전 종료" : "챕터 완료";
    $("tutorialProgressTopic").textContent = TUTORIAL_CHAPTERS[state.tutorialChapterIndex] || "";
    $("tutorialExplanation").textContent = tutorialSingleSentence(null);
    positionTutorialInstructionBar();
    scheduleTutorialInstructionLayout();
    $("tutorialChapterButton").textContent = mockChapter ? "다른 챕터 선택" : "챕터 선택";
    $("tutorialSkipButton").textContent = mockChapter ? "끝내기" : "나가기";
    $("tutorialPreviousButton")?.classList.remove("hidden");
    if ($("tutorialPreviousButton")) {
      $("tutorialPreviousButton").textContent = "\uC774\uC804 \uC124\uBA85";
      $("tutorialPreviousButton").disabled = state.tutorialStepIndex <= 0;
    }
    $("tutorialNextButton")?.classList.add("hidden");
    return;
  }
  const enteringStep = state.tutorialRenderedStepIndex !== state.tutorialStepIndex;
  if (step.scene !== state.tutorialScene) {
    state.tutorialScene = step.scene;
    closeTutorialApps();
    prepareTutorialScene(step.scene);
  } else if (step.home && enteringStep) {
    closeTutorialApps();
    renderGameActionPanel();
  }
  state.tutorialRenderedStepIndex = state.tutorialStepIndex;
  if (enteringStep && step.pickTransitDestination) {
    state.transitDestinationPickMode = true;
    renderMapApp();
  }
  const chapterRange = currentTutorialChapterRange();
  const chapterPosition = state.tutorialStepIndex - chapterRange.first + 1;
  const mockChapter = step.topic === "시민 모의전" || step.topic === "마피아 모의전";
  $("tutorialProgressLabel").textContent = mockChapter
    ? `모의전 ${chapterPosition} / ${chapterRange.end - chapterRange.first}`
    : `챕터 ${state.tutorialChapterIndex} / ${TUTORIAL_CHAPTERS.length - 1}`;
  $("tutorialProgressTopic").textContent = step.topic;
  $("tutorialChapterButton").textContent = "챕터 선택";
  $("tutorialSkipButton").textContent = "나가기";
  $("tutorialPreviousButton")?.classList.remove("hidden");
  if ($("tutorialPreviousButton")) {
    $("tutorialPreviousButton").textContent = "\uC774\uC804 \uC124\uBA85";
    $("tutorialPreviousButton").disabled = state.tutorialStepIndex <= 0;
  }
  const nextButton = $("tutorialNextButton");
  nextButton?.classList.toggle("hidden", !step.passive);
  if (step.passive && nextButton) nextButton.textContent = step.confirmLabel || (state.tutorialStepIndex >= chapterRange.end - 1 ? "처음 설명" : "다음 설명");
  const appGate = tutorialAppGate(step);
  const reasonText = appGate ? "" : tutorialReasonForStep(step, appGate);
  const explanationText = tutorialSingleSentence(step, appGate);
  const normalizeGuideText = (text) => String(text || "").toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");
  const normalizedReason = normalizeGuideText(reasonText);
  const normalizedExplanation = normalizeGuideText(explanationText);
  const repeatedReason = normalizedReason && normalizedExplanation
    && (normalizedReason === normalizedExplanation
      || (Math.min(normalizedReason.length, normalizedExplanation.length) >= 12
        && (normalizedReason.includes(normalizedExplanation) || normalizedExplanation.includes(normalizedReason))));
  $("tutorialReasonRow").classList.toggle("hidden", !reasonText || repeatedReason);
  $("tutorialReason").textContent = repeatedReason ? "" : reasonText;
  $("tutorialExplanation").textContent = explanationText;
  positionTutorialInstructionBar();
  scheduleTutorialInstructionLayout();
  if (state.tutorialNoticeNeedsClick) return;
  const targetSelector = state.tutorialTargetSelector;
  const targets = [...document.querySelectorAll(targetSelector)];
  const target = targets[0];
  if (target) {
    state.tutorialTargetRetryStep = -1;
    // Scrolling an absolutely positioned app control with scrollIntoView can
    // move the whole game page on short screens. App content is fitted and
    // scrolled by positionTutorialInstructionBar instead.
    if (!target.closest(".phone-app")) {
      target.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" });
    }
    restoreTutorialTargetHighlight();
    positionTutorialInstructionBar();
    target.focus?.({ preventScroll: true });
  } else {
    // Keep the step's actual instruction while a dynamic button is being rendered.
    // Replacing it with a generic loading sentence leaves the player unsure what to do.
    const retryStep = state.tutorialStepIndex;
    if (state.tutorialTargetRetryStep !== retryStep) {
      state.tutorialTargetRetryStep = retryStep;
      requestAnimationFrame(() => {
        if (state.tutorialMode && state.tutorialStepIndex === retryStep && document.querySelector(targetSelector)) renderTutorialStep();
      });
    }
  }
}

function openTutorialChapterPicker() {
  closeGameActionPicker();
  state.tutorialPickerFromTutorial = state.tutorialMode;
  if (state.tutorialMode) { $("tutorialOverlay").classList.add("hidden"); $("tutorialOverlay").setAttribute("aria-hidden", "true"); }
  showScreen("tutorialChapterPicker");
  ($("tutorialPickerClose")).focus();
}
function closeTutorialChapterPicker() {
  const tutorialFinished = state.tutorialPickerFromTutorial && state.tutorialStepIndex >= state.tutorialEndIndex;
  const resumeTutorial = state.tutorialPickerFromTutorial && !tutorialFinished;
  state.tutorialPickerFromTutorial = false;
  if (resumeTutorial) {
    showScreen("gameScreen");
    $("tutorialOverlay").classList.remove("hidden");
    $("tutorialOverlay").setAttribute("aria-hidden", "false");
    renderTutorialStep();
    $("tutorialChapterButton")?.focus();
  } else if (tutorialFinished) {
    closeTutorial();
  } else {
    showScreen("homeScreen");
    $("tutorialButton")?.focus();
  }
}
function startTutorial(chapterIndex) {
  const topic = TUTORIAL_CHAPTERS[chapterIndex];
  if (!topic) return;
  restoreTutorialDockedAppWindows();
  const first = TUTORIAL_STEPS.findIndex((step) => step.topic === topic);
  const nextChapter = TUTORIAL_STEPS.findIndex((step, index) => index > first && step.topic !== topic);
  if (!state.tutorialMode || !state.tutorialPrevious) {
    state.tutorialPrevious = { room: state.room, game: state.game, screen: state.screen === "tutorialChapterPicker" ? "homeScreen" : state.screen, quickActionsOpen: state.quickActionsOpen, socialMapPins: state.socialMapPins, selectedPlayerId: state.selectedPlayerId };
  }
  state.tutorialMode = true;
  state.tutorialMockMode = topic === "시민 모의전" || topic === "마피아 모의전";
  clearFacilityPuzzleRefreshTimers();
  state.tutorialScene = "";
  state.tutorialRenderedStepIndex = -1;
  state.tutorialMiniGameActions.clear();
  state.facilityPuzzlePending = null;
  state.facilityPuzzles = { garage: null, restaurant: null };
  state.tutorialChapterIndex = chapterIndex;
  state.tutorialEndIndex = nextChapter < 0 ? TUTORIAL_STEPS.length : nextChapter;
  state.tutorialStepIndex = first;
  state.tutorialTargetRetryStep = -1;
  state.tutorialNoticeNeedsClick = false;
  state.gameActionNavigation = null;
  document.querySelectorAll(".event-navigation-target, .recommended-navigation-target, .tutorial-step-target").forEach((element) => {
    element.classList.remove("event-navigation-target", "recommended-navigation-target", "tutorial-step-target");
  });
  state.gameActionPickerOpen = false;
  state.room = { id: "PRACTICE", name: "튜토리얼", hostId: state.userId, online: true, gameActive: true };
  state.game = createTutorialGame();
  state.quickActionsOpen = true;
  state.socialMapPins = new Set();
  closeTutorialApps();
  state.tutorialPickerFromTutorial = false;
  $("tutorialOverlay").classList.remove("hidden");
  $("tutorialOverlay").setAttribute("aria-hidden", "false");
  document.body.classList.add("tutorial-active");
  showScreen("gameScreen");
  renderTutorialStep();
  startTutorialTicker();
}
function returnToTutorialChapters() {
  openTutorialChapterPicker();
}

function moveTutorialToStep(index) {
  if (!state.tutorialMode || !TUTORIAL_STEPS.length) return;
  const nextIndex = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, Number(index) || 0));
  const nextStep = TUTORIAL_STEPS[nextIndex];
  if (!nextStep) return;
  const nextChapterIndex = TUTORIAL_CHAPTERS.indexOf(nextStep.topic);
  const nextChapterStep = TUTORIAL_STEPS.findIndex((step, stepIndex) => stepIndex > nextIndex && step.topic !== nextStep.topic);
  state.tutorialStepIndex = nextIndex;
  state.tutorialChapterIndex = Math.max(0, nextChapterIndex);
  state.tutorialEndIndex = nextChapterStep < 0 ? TUTORIAL_STEPS.length : nextChapterStep;
  state.tutorialMockMode = nextStep.topic === "시민 모의전" || nextStep.topic === "마피아 모의전";
  state.tutorialNoticeNeedsClick = false;
  state.tutorialScene = "";
  state.tutorialRenderedStepIndex = -1;
  state.tutorialTargetSelector = "";
  state.tutorialTargetRetryStep = -1;
  state.tutorialMiniGameActions.clear();
  state.tutorialPrayerComplete = false;
  state.gameActionNavigation = null;
  document.querySelectorAll(".tutorial-step-target, .tutorial-step-target-group").forEach((element) => {
    element.classList.remove("tutorial-step-target", "tutorial-step-target-group");
  });
  closeGameActionPicker();
  renderTutorialStep();
}

function moveTutorialStepBackward() {
  if (!state.tutorialMode || state.tutorialStepIndex <= 0) return;
  moveTutorialToStep(state.tutorialStepIndex - 1);
}

function moveTutorialStepForward() {
  const step = state.tutorialMode ? TUTORIAL_STEPS[state.tutorialStepIndex] : null;
  if (!step?.passive) return;
  const { first, end } = currentTutorialChapterRange();
  state.tutorialNoticeNeedsClick = false;
  state.tutorialStepIndex = state.tutorialStepIndex + 1 >= end ? first : state.tutorialStepIndex + 1;
  renderTutorialStep();
}

function tutorialTargetMatches(target,step=TUTORIAL_STEPS[state.tutorialStepIndex]) {
  const selector=tutorialTargetSelector(step);
  if(!target||!selector||typeof target.closest!=="function")return false;try{return Boolean(target.closest(selector));}catch{return false;}
}
function isTutorialRulesControl(target) {
  return Boolean(target?.closest?.("#openRulesApp, #rulesApp [data-phone-home]"));
}
function captureTutorialClick(event) {
  if (!event.target?.closest) return;
  if (pendingPointerClick && event.detail > 0 && Date.now() - pendingPointerClick.at < 10_000
    && (!Number.isFinite(event.pointerId) || event.pointerId === pendingPointerClick.pointerId)) {
    pendingPointerClick = null;
    return;
  }
  const pointerActivatedButton = event.target.closest("button");
  if (pointerActivatedButton && pointerFirstActivatedButtons.has(pointerActivatedButton)) {
    pointerFirstActivatedButtons.delete(pointerActivatedButton);
    return;
  }
  if (state.tutorialMode && state.tutorialStepIndex < state.tutorialEndIndex) {
    const tutorialControl = event.target.closest("#tutorialSkipButton, #tutorialChapterButton, #tutorialPreviousButton, #tutorialNextButton");
    if (tutorialControl) return;
    if (event.target.closest("#cancelMapTransit")) {
      const previousIndex = state.tutorialStepIndex - 1;
      const previousStep = TUTORIAL_STEPS[previousIndex];
      if (previousStep?.app === "map" && previousStep.target?.includes("#gangnamMap")) {
        moveTutorialToStep(previousIndex);
      }
      return;
    }
    if (isTutorialRulesControl(event.target)) return;
    const chapterPicker = $("tutorialChapterPicker");
    if (chapterPicker && !chapterPicker.classList.contains("hidden")
      && event.target.closest("#tutorialPickerClose, #tutorialChapterPicker [data-tutorial-chapter]")) return;
    const taskbarNotice = event.target.closest("#gameTaskbarNotice");
    if (state.tutorialNoticeNeedsClick && taskbarNotice) return;
    if (TUTORIAL_STEPS[state.tutorialStepIndex]?.passive) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      return;
    }
    // Tutorial navigation gates buttons, but must still let players focus and edit text fields.
    const editableField = event.target.closest(
      'textarea, input:not([type="radio"]):not([type="checkbox"]):not([type="button"]):not([type="submit"]), [contenteditable="true"]',
    );
    if (editableField && !editableField.disabled && !editableField.readOnly) return;
    if (!state.tutorialNoticeNeedsClick && tutorialTargetMatches(event.target)) {
      const step = TUTORIAL_STEPS[state.tutorialStepIndex];
      if (tutorialAppGate(step)) {
        const retryStep = state.tutorialStepIndex;
        setTimeout(() => {
          if (state.tutorialMode && state.tutorialStepIndex === retryStep) renderTutorialStep();
        }, 0);
        return;
      }
      advanceActionNavigationFromClick(event.target);
      advanceTutorialFromTarget(state.tutorialStepIndex);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if (Date.now() - state.tutorialBlockedClickAt > 1_200) {
      state.tutorialBlockedClickAt = Date.now();
      toast("초록색 테두리로 안내된 버튼을 눌러 주세요.");
    }
    return;
  }
  if (event.target.closest("#gameTaskbarNotice")) {
    if (state.tutorialMode) state.tutorialNoticeNeedsClick = false;
    return;
  }
  advanceActionNavigationFromClick(event.target);
}
function advanceTutorialFromTarget(stepIndex) {
  setTimeout(() => {
    if (state.tutorialMode && state.tutorialStepIndex === stepIndex) {
      const step = TUTORIAL_STEPS[stepIndex];
      if (step?.waitForArrival && state.game?.world?.transit) {
        return;
      }
      if (step?.waitForPrayer && !state.tutorialPrayerComplete) {
        return;
      }
      if (step?.waitForMiniGame && !state.tutorialMiniGameActions.has(step.waitForMiniGame)) {
        return;
      }
      if (step?.waitForTask && state.game?.facilityTask?.action === step.waitForTask) {
        return;
      }
      state.tutorialStepIndex += 1;
      renderTutorialStep();
    }
  }, 0);
}
function captureTutorialKey(event) {
  const currentStep = state.tutorialMode ? TUTORIAL_STEPS[state.tutorialStepIndex] : null;
  if (currentStep?.passive && ["Enter", " "].includes(event.key)
    && !event.target?.closest?.("#tutorialPreviousButton, #tutorialNextButton, #tutorialChapterButton, #tutorialSkipButton")
    && !isTutorialRulesControl(event.target)) {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    return;
  }
  if (event.key === "Escape" && state.gameActionPickerOpen) {
    event.preventDefault();
    closeGameActionPicker();
    return;
  }
  const picker = $("tutorialChapterPicker");
  if (event.key === "Escape" && picker && !picker.classList.contains("hidden")) {
    event.preventDefault();
    closeTutorialChapterPicker();
    return;
  }
  if (event.key === "Escape" && state.tutorialMode) {
    event.preventDefault();
    closeTutorial();
  }
}

function bindPointerFirstAction(container, selector, actionKey, handler) {
  if (!container) return;
  const pointerActivations = new Map();
  const resolveButton = (target) => target?.closest?.(selector) || null;
  const allowedByTutorial = (button) => !state.tutorialMode
    || isTutorialRulesControl(button)
    || (!TUTORIAL_STEPS[state.tutorialStepIndex]?.passive && tutorialTargetMatches(button));
  if (!pointerFirstActionDispatcherInstalled) {
    document.addEventListener("pointerup", (event) => {
      const pending = pendingPointerFirstActions.get(event.pointerId);
      if (!pending) return;
      pendingPointerFirstActions.delete(event.pointerId);
      if (Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY) > 12) return;
      const button = resolvePointerActionAtPoint(pending, event.clientX, event.clientY);
      if (!button || button.disabled || !pending.allowedByTutorial(button)) return;
      pendingPointerClick = { pointerId: event.pointerId, at: Date.now() };
      setTimeout(() => {
        if (pendingPointerClick?.pointerId === event.pointerId) pendingPointerClick = null;
      }, 1_500);
      pointerFirstActivatedButtons.add(button);
      setTimeout(() => pointerFirstActivatedButtons.delete(button), 1_500);
      pending.pointerActivations.set(pending.key, Date.now());
      const tutorialStepIndex = state.tutorialStepIndex;
      const tutorialStep = state.tutorialMode ? TUTORIAL_STEPS[tutorialStepIndex] : null;
      const isTutorialAppGate = Boolean(state.tutorialMode && tutorialAppGate(tutorialStep));
      const isTutorialRulesAction = Boolean(state.tutorialMode && isTutorialRulesControl(button));
      pending.handler(button, event);
      if (state.tutorialMode && !isTutorialAppGate && !isTutorialRulesAction) {
        advanceActionNavigationFromClick(button);
        advanceTutorialFromTarget(tutorialStepIndex);
      } else if (!state.tutorialMode) advanceActionNavigationFromClick(button);
    });
    document.addEventListener("pointercancel", (event) => pendingPointerFirstActions.delete(event.pointerId));
    pointerFirstActionDispatcherInstalled = true;
  }
  container.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.isPrimary === false) return;
    const button = resolveButton(event.target);
    if (!button || button.disabled || !allowedByTutorial(button)) return;
    pendingPointerFirstActions.set(event.pointerId, {
      container, selector, actionKey, key: actionKey(button), handler, allowedByTutorial,
      pointerActivations, startX: event.clientX, startY: event.clientY,
    });
  });
  container.addEventListener("click", (event) => {
    const button = resolveButton(event.target);
    if (!button || button.disabled) return;
    const key = actionKey(button);
    const pointerAt = pointerActivations.get(key);
    if (event.isTrusted && pointerAt && Date.now() - pointerAt < 1_500) {
      pointerActivations.delete(key);
      return;
    }
    pointerActivations.delete(key);
    if (!allowedByTutorial(button)) return;
    handler(button, event);
  });
}

function resolvePointerActionAtPoint(pending, x, y) {
  const element = document.elementFromPoint(x, y);
  const button = element?.closest?.(pending.selector) || null;
  if (!button || !pending.container.contains(button) || pending.actionKey(button) !== pending.key) return null;
  return button;
}

function runTutorialGameAction(action,data={}) {
  const game=state.game, me=currentPlayer();if(!game||!me)return false;const now=Date.now();
  const mafiaMock=state.tutorialMockMode&&TUTORIAL_CHAPTERS[state.tutorialChapterIndex]==="마피아 모의전";
  if(action==="transport.destination"){
    const destination={x:Number(data.x),y:Number(data.y)};
    const restroom=game.world.restrooms.find((item)=>Math.hypot(item.x-destination.x,item.y-destination.y)<2);
    const facility=Object.values(game.world.facilities||{}).find((item)=>item&&Math.hypot(item.x-destination.x,item.y-destination.y)<2);
    const destinationLocation=data.destinationLocation||(restroom?"화장실":facility?.name||"목적지");
    const origin={...game.world.position};
    const duration=TUTORIAL_ACTION_DELAY_MS;
    game.world.transit={id:"BUS-01",direction:"route",destination,destinationLocation,origin,startedAt:now,nextMoveAt:now+TUTORIAL_ACTION_DELAY_MS};
    game.world.vehicles=[{id:"BUS-01",playerId:state.userId,x:origin.x,y:origin.y,direction:"route",destination:{...destination},destinationLocation}];
    game.world.clientTransitArrivalAt=now+duration;game.world.lastTransitArrival=null;
  }
  else if(action==="mafia.teleport"){
    game.world.position={x:Number(data.x),y:Number(data.y)};me.position={...game.world.position};
    game.mafiaCoordinates=game.mafiaCoordinates.map(item=>({...item,distance:Math.round(Math.hypot(Number(item.x)-game.world.position.x,Number(item.y)-game.world.position.y)),live:true,updatedAt:now}));
    game.nearbyCoordinates=game.mafiaCoordinates;game.teleportClientReadyAt=now+TUTORIAL_ACTION_DELAY_MS;
  }
  else if(action==="mafia.assassinate"){
    const victim=game.players.find(p=>p.id===data.targetId);if(victim){victim.alive=false;victim.spectating=true;}
    game.mafiaBystanders=game.mafiaBystanders.filter(item=>item.id!==data.targetId);
    game.myBloodRisk=Math.max(35,game.myBloodRisk||0);game.assassinationClientReadyAt=now+TUTORIAL_ACTION_DELAY_MS;
    if(mafiaMock){
      const livingMafia=game.players.filter(player=>player.alive&&player.role==="mafia").length;
      const livingCitizens=game.players.filter(player=>player.alive&&player.role!=="mafia").length;
      if(livingMafia>=livingCitizens){game.ended=true;game.phase="ended";game.endReason="생존 마피아 수가 시민 수 이상이 되어 마피아 팀이 승리했습니다.";}
    }
    if(state.tutorialScene==="evidence"&&victim){
      game.socialFeed=[
        {id:"tutorial-report-scene",author:"역삼동 목격자",avatarUrl:null,text:"역삼동 골목에서 암살 현장을 목격했습니다.",location:"강남구 역삼동",x:2001,y:2000,kind:"crime",at:now},
        {id:"tutorial-report-blood",author:"역삼동 행인",avatarUrl:null,text:"역삼동 길가에서 혈흔을 발견했습니다.",location:"강남구 역삼동",x:2004,y:2000,kind:"blood",at:now+1},
      ];
    }
  }
  else if(action==="restroom.clean"){game.facilityTask={action:"restroom.clean",facilityId:data.restroomId||"tutorial-restroom",clientCompletesAt:now+TUTORIAL_ACTION_DELAY_MS};}
  else if(action==="facility.action"&&data.action==="garage.tire"){game.facilityTask={action:"garage.tire",facilityId:"garage",clientCompletesAt:now+TUTORIAL_ACTION_DELAY_MS};}
  else if(action==="facility.action"&&data.action==="restaurant.soup"){me.soupBloodBonus=(me.soupBloodBonus||0)+1;game.facilityCompletion={action:"restaurant.soup",at:now};}
  else if(action==="church.prayer.hold"){state.tutorialPrayerHeld=Boolean(data.holding);}
  else if(action==="facility.action"&&data.action==="power.hack"){game.facilityTask={action:"power.hack",facilityId:"power",clientCompletesAt:now+TUTORIAL_ACTION_DELAY_MS};}
  else if(action==="facility.action"&&data.action==="power.repair"){game.facilityTask={action:"power.repair",facilityId:"power",clientCompletesAt:now+TUTORIAL_ACTION_DELAY_MS};}
  else if(action==="facility.action"&&data.action==="water.shut"){game.facilityTask={action:"water.shut",facilityId:"water",clientCompletesAt:now+TUTORIAL_ACTION_DELAY_MS};}
  else if(action==="vote.propose"){const ids=game.players.filter(p=>p.id!==state.userId).slice(0,3).map(p=>p.id);game.voteState.status="proposal";game.voteState.draft={proposerId:state.userId,nominees:[...(data.nominees||[])],evidenceText:data.evidenceText||"목격 글과 위치 기록이 일치합니다."};game.voteState.approvals=new Set(ids);game.voteState.proposalSeconds=60;}
  else if(action==="vote.approve"){game.voteState.approvals.add(state.userId);game.voteState.status="active";game.voteState.attemptsUsed+=1;game.voteState.seconds=120;game.voteState.ballots=new Map();game.voteState.eligibleVoterIds=game.players.filter(p=>p.alive).map(p=>p.id);}
  else if(action==="vote.ballot"){const suspect=game.players.find(p=>p.id===data.playerId);if(suspect)suspect.alive=false;game.voteState.status="idle";game.voteState.lastResult="마피아가 지목되어 시민 팀이 승리했습니다.";game.ended=true;}
  else return false;renderGame();return true;
}
function stopTutorialTicker() {
  if (state.tutorialTickerId !== null) clearInterval(state.tutorialTickerId);
  state.tutorialTickerId = null;
}
function startTutorialTicker() {
  stopTutorialTicker();
  state.tutorialTickerId = setInterval(() => {
    if (!state.tutorialMode || !state.game) { stopTutorialTicker(); return; }
    const game=state.game,world=game.world,now=Date.now(),me=currentPlayer();
    let changed=false;
    let arrived=false;
    const transit=world?.transit;
    if(transit?.direction==="route"&&transit.destination&&world.clientTransitArrivalAt){
      const duration=Math.max(1,world.clientTransitArrivalAt-Number(transit.startedAt||now));
      const progress=Math.min(1,Math.max(0,(now-Number(transit.startedAt||now))/duration));
      if(progress>=1){
        world.position={...transit.destination};
        world.lastTransitArrival={at:now};
        world.transit=null;world.vehicles=[];world.clientTransitArrivalAt=0;
        arrived=true;
      }else{
        world.position={x:transit.origin.x+(transit.destination.x-transit.origin.x)*progress,y:transit.origin.y+(transit.destination.y-transit.origin.y)*progress};
        if(world.vehicles?.[0]){world.vehicles[0].x=world.position.x;world.vehicles[0].y=world.position.y;}
      }
      if(me)me.position={...world.position};
      for(const restroom of world.restrooms||[])restroom.distance=Math.round(Math.hypot(world.position.x-restroom.x,world.position.y-restroom.y));
      changed=true;
    }
    const task=game.facilityTask;
    let completedTask=null;
    if(task&&Number(task.clientCompletesAt)<=now){
      completedTask=task.action;
      if(task.action==="restroom.clean")game.myBloodRisk=0;
      if(task.action==="garage.tire"&&me)me.tireChanges=(me.tireChanges||0)+1;
      if(task.action==="restaurant.soup"&&me)me.soupBloodBonus=(me.soupBloodBonus||0)+1;
      if(task.action==="garage.tire"||task.action==="restaurant.soup")facilityPuzzleActionComplete(task.action);
      if(task.action==="power.hack"){
        world.facilities.power.active=true;
        if(me){me.role="citizen";world.position={x:1350,y:2650};me.position={...world.position};}
      }
      if(task.action==="power.repair")world.facilities.power.active=false;
      if(task.action==="water.shut"){world.facilities.water.active=true;world.facilities.water.activeUntil=now+90_000;}
      game.facilityTask=null;changed=true;
    }
    if(changed){
      if(appWindowIsOpen("map"))renderMapApp();
      if(appWindowIsOpen("transport"))renderTransportApp();
      if(appWindowIsOpen("players"))renderPlayersApp();
      restoreTutorialTargetHighlight();
    }
    if(completedTask)renderGame();
    else renderGameActionPanel();
    const step=TUTORIAL_STEPS[state.tutorialStepIndex];
    if(arrived&&step?.waitForArrival){
      state.tutorialStepIndex+=1;
      renderTutorialStep();
      return;
    }
    if(completedTask&&step?.waitForTask===completedTask){
      state.tutorialStepIndex+=1;
      renderTutorialStep();
    }
  },1000);
}
function restoreTutorialSession() {
  closeGameActionPicker();
  state.gameActionNavigation = null;
  state.tutorialNoticeNeedsClick = false;
  stopChurchPrayerHold();
  state.prayerUiOpen = false;
  stopTutorialTicker();
  document.querySelectorAll(".tutorial-step-target").forEach((element) => element.classList.remove("tutorial-step-target"));
  document.querySelectorAll(".tutorial-step-target-group").forEach((element) => element.classList.remove("tutorial-step-target-group"));
  $("tutorialOverlay").classList.add("hidden");
  $("tutorialOverlay").setAttribute("aria-hidden", "true");
  document.body.classList.remove("tutorial-active");
  restoreTutorialDockedAppWindows();
  state.tutorialMode = false; state.tutorialTargetSelector = ""; state.tutorialScene = "";
  state.tutorialMockMode = false;
  state.tutorialStepIndex = -1; state.tutorialRenderedStepIndex = -1; state.tutorialChapterIndex = -1; state.tutorialEndIndex = 0;
  state.tutorialTargetRetryStep = -1;
  state.tutorialPickerFromTutorial = false;
  const previous = state.tutorialPrevious; state.tutorialPrevious = null; closeTutorialApps();
  state.room = previous?.room || null; state.game = previous?.game || null;
  state.quickActionsOpen = previous?.quickActionsOpen ?? true;
  state.socialMapPins = previous?.socialMapPins || new Set();
  state.selectedPlayerId = previous?.selectedPlayerId || null;
  showScreen(previous?.screen || "homeScreen");
  if (state.game) renderGame();
}
function closeTutorial() {
  restoreTutorialSession();
  $("tutorialChapterPicker").classList.add("hidden");
  $("tutorialButton")?.focus();
}

function renderRoomList() {
  if (state.roomListConnectionFailed) {
    $("roomList").innerHTML = '<div class="room-list-empty"><b>서버에 연결하지 못했습니다. 잠시 뒤 새로고침을 눌러 주세요.</b></div>';
    return;
  }
  if (!state.onlineReady && !state.onlineConnected) {
    $("roomList").innerHTML = '<div class="room-list-empty"><b>방 목록을 불러오는 중입니다.</b></div>';
    return;
  }
  if (!state.rooms.length) {
    $("roomList").innerHTML = '<div class="room-list-empty"><b>열려 있는 방이 없습니다.</b></div>';
    return;
  }
  $("roomList").innerHTML = state.rooms.map((room) => {
    const count = Number.isFinite(room.memberCount) ? room.memberCount : 0;
    const capacity = Number(room.capacity) || 30;
    return `<article class="room-row"><div class="room-row-info"><b>${esc(room.name)}</b><span>방장 ${esc(room.host)} · ${count} / ${capacity}명 · 코드 ${esc(room.id)}</span></div><button class="secondary-button compact-button" data-join-room="${esc(room.id)}" ${count >= capacity ? "disabled" : ""}>참가</button></article>`;
  }).join("");
}

function createUserMember() {
  return { id: state.userId, nickname: userNickname(), avatar: avatarLetter(userNickname()), avatarUrl: state.googleProfile?.picture || null, blocks: new Set() };
}

function joinRoom(seed, password = null) {
  if (seed?.online && window.OnlineGame) { onlineSend("room.join", { roomId: seed.id, ...(password === null ? {} : { password }) }); return; }
  toast("온라인 서버에서 만든 방만 참가할 수 있습니다.");
}

function promptSecretRoomPassword(roomId) {
  const normalizedRoomId = String(roomId || "").toUpperCase();
  state.pendingSecretRoomId = normalizedRoomId;
  openModal({
    title: "비밀방 참가",
    kicker: "비밀방",
    body: '<p>방장이 설정한 비밀번호를 입력하세요.</p><label class="section-kicker" for="joinSecretRoomPassword">참가 비밀번호</label><input class="modal-input" id="joinSecretRoomPassword" type="password" maxlength="32" autocomplete="current-password" />',
    confirmText: "참가",
    onConfirm: () => {
      const password = $("joinSecretRoomPassword")?.value || "";
      if (password.length < 4 || password.length > 32) {
        toast("비밀번호는 4~32자로 입력해 주세요.");
        promptSecretRoomPassword(normalizedRoomId);
        return;
      }
      onlineSend("room.join", { roomId: normalizedRoomId, password });
    },
    onCancel: () => {
      if (state.pendingSecretRoomId === normalizedRoomId) state.pendingSecretRoomId = null;
    },
  });
  $("joinSecretRoomPassword")?.focus();
}

async function newRoom(name, options = {}) {
  if (!window.OnlineGame) { toast("온라인 서버 설정을 확인해 주세요."); return; }
  if (state.roomCreating) return;
  state.roomCreating = true;
  try {
    if (!window.OnlineGame.connected) {
      toast("온라인 서버에 연결 중입니다. 잠시만 기다려 주세요.");
      await window.OnlineGame.connect({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    }
    window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    if (!window.OnlineGame.send("room.create", { name, secret: Boolean(options.secret), password: options.password || "" })) throw new Error("방을 만들지 못했습니다. 서버 연결을 확인해 주세요.");
  } catch (error) {
    if (!window.OnlineGame.connected) setOnlineConnectionStatus("서버에 연결하지 못했습니다. 잠시 뒤 새로고침을 눌러 주세요.", true);
    toast(error?.message || "온라인 방을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.");
  } finally {
    state.roomCreating = false;
  }
}

function renderLobby() {
  closeGameActionPicker();
  if (!state.room) return;
  const textInputs = captureTextInputState($("lobbyScreen"));
  const room = state.room;
  room.maxPlayers = Math.min(30, Math.max(3, Number(room.maxPlayers) || 30));
  room.bannedJobs = Array.isArray(room.bannedJobs) ? room.bannedJobs : [];
  const isHost = room.hostId === state.userId;
  $("roomCodeLabel").textContent = room.id;
  $("lobbyRoomTypeLabel").textContent = room.secret ? "비밀방" : "공개방";
  $("lobbyRoomName").textContent = room.name;
  $("lobbyHostName").textContent = room.members.find((member) => member.id === room.hostId)?.nickname || "참가자";
  $("lobbyPlayerCount").textContent = `${room.members.length} / ${room.maxPlayers}`;
  $("phoneParticipantCount").textContent = `방 참가자 ${room.members.length}명`;
  const durationControl = $("gameDurationRange");
  const editingDuration = isHost && document.activeElement === durationControl;
  const durationMinutes = Math.min(60, Math.max(10, Number(editingDuration ? durationControl.value : room.durationMinutes) || 20));
  room.durationMinutes = durationMinutes;
  $("lobbyDurationDisplay").textContent = durationLabel(durationMinutes);
  if (!editingDuration) durationControl.value = String(durationMinutes);
  durationControl.disabled = !isHost;
  $("gameDurationOutput").textContent = durationLabel(durationMinutes);
  const mafiaRange = $("mafiaCountRange");
  const editingMafiaCount = isHost && document.activeElement === mafiaRange;
  const mafiaMaximum = maxMafiaCountFor(room.maxPlayers);
  room.mafiaCount = Math.min(mafiaMaximum, Math.max(1, Number(editingMafiaCount ? mafiaRange.value : room.mafiaCount) || 1));
  mafiaRange.max = String(mafiaMaximum);
  if (!editingMafiaCount) mafiaRange.value = String(room.mafiaCount);
  mafiaRange.disabled = !isHost;
  $("mafiaCountOutput").textContent = `${room.mafiaCount}명`;
  $("mafiaCountHelp").textContent = `지금 인원에서는 ${mafiaMaximum}명까지 둘 수 있습니다. 마피아를 1명 늘릴 때마다 투표 기회가 2번 늘어납니다.`;
  $("mafiaCountDown").disabled = !isHost || room.mafiaCount <= 1;
  $("mafiaCountUp").disabled = !isHost || room.mafiaCount >= mafiaMaximum;
  const botCount = room.members.filter((member) => member.isBot).length;
  const botButton = $("addBotButton");
  botButton.textContent = `봇 추가 (${botCount}/29)`;
  botButton.title = `서로 다른 봇 ${room.availableBotCount ?? Math.max(0, 29 - botCount)}종을 더 추가할 수 있습니다.`;
  botButton.disabled = !isHost || !isOnlineRoom() || room.gameActive || room.members.length >= room.maxPlayers || botCount >= 29 || room.availableBotCount === 0;
  botButton.classList.toggle("hidden", !isHost || !isOnlineRoom());
  renderRoomPresetControls(room, isHost);
  $("lobbyPlayerList").innerHTML = room.members.map((member) => {
    const canEditJob = member.id === state.userId || (isHost && member.isBot);
    const options = JOB_OPTIONS.map(([id, label, unique]) => {
      const banned = room.bannedJobs.includes(id);
      const taken = unique && room.members.some((candidate) => candidate.id !== member.id && candidate.jobId === id);
      const suffix = banned ? " · 금지" : taken ? " · 이미 선택됨" : "";
      return `<option value="${id}" ${banned || taken ? "disabled" : ""}>${label}${suffix}</option>`;
    }).join("");
    const selectedJobId = member.jobId || "";
    const status = member.isBot ? `봇 · ${member.botStyle || "참가자"}` : member.connected === false ? "오프라인" : "온라인 플레이어";
    const jobControl = canEditJob
      ? `<label class="lobby-job-picker"><span>${member.id === state.userId ? `내 선택 · ${jobLabel(selectedJobId)} · 나만 표시` : `봇 선택 · ${jobLabel(selectedJobId)} · 방장만 표시`}</span><select data-job-select data-job-player-id="${esc(member.id)}" ${!isOnlineRoom() || room.gameActive ? "disabled" : ""}><option value="" selected disabled>${room.gameActive ? "게임 중 · 변경 불가" : "직업 선택 / 변경"}</option><option value="__random_self__">랜덤</option>${options}</select></label>`
      : '<span class="lobby-job-private">직업 선택 · 비공개</span>';
    const kickButton = isHost && member.id !== state.userId && !room.gameActive
      ? `<button type="button" class="lobby-kick-button" data-kick-player="${esc(member.id)}">강퇴</button>`
      : "";
    const controlMode = member.controlMode === "manual" ? "manual" : "beginner";
    const controlModeLabel = controlMode === "beginner" ? "켜짐" : "꺼짐";
    const controlModeButton = member.id === state.userId && !member.isBot
      ? `<button type="button" class="lobby-control-mode-toggle ${controlMode === "beginner" ? "is-beginner" : "is-manual"}" data-control-mode-toggle aria-pressed="${controlMode === "beginner"}" aria-label="AUTO 모드 ${controlModeLabel}" title="현재 ${controlMode === "beginner" ? "켜짐 · AI가 앱을 열고 필요한 버튼을 순서대로 눌러 행동합니다. 채팅은 직접 입력합니다." : "꺼짐 · 이동과 능력을 직접 조작합니다."}" ${room.gameActive ? "disabled" : ""}><span class="mode-button-label">AUTO 모드</span><span class="mode-button-state ${controlMode === "beginner" ? "is-on" : "is-off"}">${controlModeLabel}</span></button>`
      : "";
    const playerColor = playerUiColor(member.id, room.members);
    return `<div class="lobby-player-row" style="--player-color:${playerColor}">${avatarMarkup(member.nickname, member.avatarUrl, "avatar-block")}<span class="lobby-person"><b>${esc(member.nickname)}${member.id === state.userId ? " · 나" : ""}</b><small>${esc(status)}</small></span>${jobControl}${controlModeButton}${member.id === room.hostId ? "<i class=\"host-chip\">방장</i>" : ""}${kickButton}</div>`;
  }).join("");
  $("lobbyPlayerList").querySelectorAll("[data-job-select]").forEach((select) => {
    const member = room.members.find((candidate) => candidate.id === select.dataset.jobPlayerId);
    if (member?.jobId) select.value = member.jobId;
  });
  const hostSelect = $("hostSelect");
  $("hostTools").classList.toggle("hidden", !isHost);
  const previousHostSelection = hostSelect.value;
  const hostCandidates = room.members.filter((member) => !member.isBot && member.id !== state.userId && (!room.online || member.connected));
  hostSelect.innerHTML = hostCandidates.length
    ? hostCandidates.map((member) => `<option value="${esc(member.id)}" style="color:${playerUiColor(member.id, room.members)}">● ${esc(member.nickname)}</option>`).join("")
    : "<option value=\"\">다른 접속 중인 플레이어 없음</option>";
  if (hostCandidates.some((member) => member.id === previousHostSelection)) hostSelect.value = previousHostSelection;
  hostSelect.disabled = !isHost || !hostCandidates.length;
  $("transferHost").disabled = !isHost || !hostCandidates.length;
  $("disbandRoom").classList.toggle("hidden", !isHost);
  const minimumForMafiaCount = room.mafiaCount > 1 ? room.mafiaCount * 5 : 3;
  const missingPlayers = Math.max(0, minimumForMafiaCount - room.members.length);
  $("startMatchButton").disabled = room.online && room.gameActive ? false : !isHost || missingPlayers > 0;
  $("startMatchButton").textContent = room.online && room.gameActive ? "게임으로 돌아가기 →" : isHost ? "게임 시작 →" : "게임 시작 대기";
  $("startMatchRequirement").textContent = room.online && room.gameActive
    ? "진행 중인 게임으로 돌아갑니다."
    : missingPlayers > 0
      ? `${missingPlayers}명이 더 필요합니다. 친구를 초대하거나 봇을 추가하세요.`
      : isHost ? "시작 인원을 채웠습니다. 게임을 시작할 수 있습니다." : "방장이 게임을 시작할 때까지 기다려 주세요.";
  $("startMatchButton").title = room.members.length < minimumForMafiaCount ? `마피아 ${room.mafiaCount}명 설정은 참가자 ${minimumForMafiaCount}명부터 시작할 수 있습니다.` : "";
  const lobbyChatFeed = $("lobbyChatFeed");
  const lobbyChatViewport = captureFeedViewport(lobbyChatFeed);
  lobbyChatFeed.innerHTML = room.chat.slice(-45).map((message) => `<div class="lobby-chat-message" data-feed-scroll-key="${esc(String(message.id || `${message.at || 0}-${message.nickname || ""}-${message.text || ""}`))}"><b>${esc(message.nickname)}</b><small>${new Date(message.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}</small><p>${esc(message.text)}</p></div>`).join("");
  restoreFeedViewport(lobbyChatFeed, lobbyChatViewport, "bottom", "bottom");
  restoreTextInputState($("lobbyScreen"), textInputs);
}

function transferHost() {
  const nextHost = $("hostSelect").value;
  if (!state.room || !nextHost) return;
  const member = state.room.members.find((item) => item.id === nextHost);
  if (!member) return;
  if (isOnlineRoom()) {
    openModal({ title: "방장 넘기기", body: `<p><strong>${esc(member.nickname)}</strong>에게 방장 권한을 넘길까요?</p>`, confirmText: "방장 넘기기", onConfirm: () => onlineSend("room.host.transfer", { playerId: member.id }) });
    return;
  }
  openModal({ title: "방장 넘기기", body: `<p><strong>${esc(member.nickname)}</strong>에게 방장 권한을 넘길까요?</p><p>새 방장이 다시 넘기면 방장 권한을 돌려받을 수 있습니다.</p>`, confirmText: "방장 넘기기", onConfirm: () => { state.room.hostId = member.id; audit("room.host_transfer"); renderLobby(); toast(`${member.nickname}님에게 방장을 넘겼습니다.`); } });
}

function disbandRoom() {
  if (!state.room || state.room.hostId !== state.userId) return;
  if (isOnlineRoom()) {
    openModal({ title: "방 해산", body: "방을 닫고 모든 참가자를 내보낼까요?", confirmText: "방 해산", onConfirm: () => onlineSend("room.disband") });
    return;
  }
  openModal({ title: "방 해산", body: "이 방을 닫고 모든 참가자를 목록으로 돌려보낼까요?", confirmText: "방 해산", onConfirm: () => { audit("room.disband"); state.room = null; showScreen("roomsScreen"); renderRoomList(); } });
}

function leaveLobby() {
  if (!state.room) { showScreen("roomsScreen"); return; }
  if (isOnlineRoom()) {
    openModal({ title: "대기실 나가기", body: "현재 방에서 나올까요?", confirmText: "나가기", onConfirm: () => onlineSend("room.leave") });
    return;
  }
  if (state.room.hostId === state.userId && state.room.members.length > 1) {
    toast("방장이라면 먼저 방장을 위임하거나 방을 해산해 주세요.");
    return;
  }
  openModal({ title: "대기실 나가기", body: "현재 대기실에서 나와 방 목록으로 돌아갈까요?", confirmText: "나가기", onConfirm: () => { audit("room.leave"); state.room = null; showScreen("roomsScreen"); renderRoomList(); } });
}

async function copyInvite() {
  if (!state.room) return;
  const invite = `${location.origin}${location.pathname}?room=${encodeURIComponent(state.room.id)}${state.room.secret ? "&secret=1" : ""}`;
  try {
    await navigator.clipboard.writeText(invite);
    toast("초대 링크를 복사했습니다.");
  } catch {
    openModal({ title: "초대 링크", body: `<p>이 링크를 공유하면 같은 방을 찾을 수 있습니다.</p><input class="modal-input" value="${esc(invite)}" readonly aria-label="초대 링크" />`, confirmText: "닫기", hideCancel: true });
  }
}

function addLobbyChat(text) {
  const clean = String(text || "").trim().slice(0, 160);
  if (!clean || !state.room) return;
  if (isOnlineRoom()) { onlineSend("room.chat", { text: clean }); return; }
  state.room.chat.push({ nickname: userNickname(), text: clean, at: Date.now() });
  renderLobby();
}

function startMatch() {
  if (isOnlineRoom() && state.room.gameActive && state.game) {
    state.onlineGameAbandoned = false;
    onlineGameAction("rejoin");
    showScreen("gameScreen");
    setPhoneView("map");
    renderGame();
    return;
  }
  if (!state.room || state.room.hostId !== state.userId) { toast("방장만 게임을 시작할 수 있어요."); return; }
  if (!isOnlineRoom()) { toast("온라인 서버에 연결해 주세요."); return; }
  state.onlineStartCutinPending = true;
  clearTimeout(state.onlineSettingsTimer);
  onlineSend("room.settings", {
    durationMinutes: state.room.durationMinutes,
    mafiaCount: state.room.mafiaCount,
    maxPlayers: state.room.maxPlayers,
    bannedJobs: [...(state.room.bannedJobs || [])],
  });
  if (!onlineSend("game.start")) state.onlineStartCutinPending = false;
}

function preparePixelCurtain() {
  const curtain = $("pixelCurtain");
  if (!curtain || curtain.childElementCount) return;
  const columns = 18;
  const rows = 10;
  const centerX = (columns - 1) / 2;
  const centerY = (rows - 1) / 2;
  const waves = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      const wave = Math.round(Math.abs(x - centerX) + Math.abs(y - centerY));
      waves.push(wave);
      const pixel = document.createElement("i");
      pixel.className = "pixel-curtain-cell";
      pixel.style.setProperty("--pixel-wave", String(wave));
      curtain.append(pixel);
    }
  }
  curtain.style.setProperty("--pixel-columns", String(columns));
  curtain.style.setProperty("--pixel-waves", String(Math.max(...waves)));
}

function animatePixelCurtain(reveal) {
  const curtain = $("pixelCurtain");
  if (!curtain) return Promise.resolve();
  const maxWave = Number(curtain.style.getPropertyValue("--pixel-waves")) || 12;
  curtain.classList.remove("is-covering", "is-revealing");
  const animations = [];
  const duration = maxWave * 30 + 360;
  for (const pixel of curtain.children) {
    const wave = Number(pixel.style.getPropertyValue("--pixel-wave")) || 0;
    const sequence = reveal ? maxWave - wave : wave;
    const delay = sequence * 30;
    pixel.style.setProperty("--pixel-delay", `${delay}ms`);
    const from = reveal ? "scale(1)" : "scale(0)";
    const to = reveal ? "scale(0)" : "scale(1)";
    pixel.style.transform = from;
    if (typeof pixel.animate === "function") {
      const animation = pixel.animate([{ transform: from }, { transform: to }], {
        delay,
        duration: 360,
        easing: "steps(1, end)",
        fill: "forwards",
      });
      animations.push(animation);
    }
  }
  if (!animations.length) {
    void curtain.offsetWidth;
    curtain.classList.add(reveal ? "is-revealing" : "is-covering");
  }
  return new Promise((resolve) => setTimeout(() => {
    for (const animation of animations) animation.cancel();
    for (const pixel of curtain.children) pixel.style.transform = reveal ? "scale(0)" : "scale(1)";
    resolve();
  }, duration));
}

let gameCutinQueue = Promise.resolve();
function queueGameCutin(kind, detail, after, resultSound = "win") {
  const queued = gameCutinQueue.then(() => showGameCutin(kind, detail, after, resultSound));
  gameCutinQueue = queued.catch(() => {});
  return queued;
}

async function showGameCutin(kind, detail, after, resultSound = "win") {
  const ending = kind === "end";
  const title = kind === "live" ? "\uC218\uC0AC \uD398\uC774\uC988 \uC2DC\uC791" : kind === "vote" ? "\uD22C\uD45C \uC2DC\uC791" : kind === "voteEnd" ? "\uD22C\uD45C \uC885\uB8CC" : ending ? "\uAC8C\uC784 \uC885\uB8CC" : "\uAC8C\uC784 \uC2DC\uC791";
  const overlay = $("gameCutin");
  if (!overlay) { after?.(); return; }
  document.body.classList.toggle("game-starting", kind === "prep" || kind === "start" || kind === "live");
  preparePixelCurtain();
  $("cutinEyebrow").textContent = "\uB77C\uAFB8\uAE4C\uB77C\uCC28";
  $("cutinTitle").textContent = title;
  $("cutinSubtitle").textContent = detail;
  overlay.classList.remove("hidden", "message-visible");
  overlay.classList.add("is-visible");
  try {
    await animatePixelCurtain(false);
    overlay.classList.add("message-visible");
    const voiceName = ending
      ? detail.includes("\uB9C8\uD53C\uC544") ? "mafiaVictory" : detail.includes("\uC2DC\uBBFC") ? "citizenVictory" : null
      : kind === "vote" ? "voteStarted" : kind === "start" ? "gameStarted" : null;
    const cutinSfx = kind === "voteEnd" ? Promise.resolve() : playSfxToEnd(ending ? resultSound : "start");
    const messageVisibleAt = performance.now();
    const audioPlayback = Promise.all([
      Promise.resolve().then(() => kind === "voteEnd" ? speakSystemText(detail) : playVoice(voiceName)).catch(() => {}),
      Promise.resolve(cutinSfx).catch(() => {}),
    ]);
    let audioTimeout;
    try {
      await Promise.race([audioPlayback, new Promise((resolve) => { audioTimeout = setTimeout(resolve, 12_000); })]);
    } finally {
      clearTimeout(audioTimeout);
    }
    const remainingMessageTime = 2_000 - (performance.now() - messageVisibleAt);
    if (remainingMessageTime > 0) await new Promise((resolve) => setTimeout(resolve, remainingMessageTime));
  } finally {
    overlay.classList.remove("message-visible");
    try { await animatePixelCurtain(true); } catch { /* hide the cut-in even if an animation is interrupted */ }
    overlay.classList.add("hidden");
    overlay.classList.remove("is-visible", "cutin-start", "cutin-end");
    document.body.classList.remove("game-starting");
    after?.();
  }
}

const GAME_APP_WINDOWS = Object.freeze({
  players: { id: "playersApp", label: "참가자" }, map: { id: "mapApp", label: "강남 지도" },
  chat: { id: "chatApp", label: "전체 채팅" }, social: { id: "socialApp", label: "SNS" },
  subscriptions: { id: "subscriptionApp", label: "알림 설정" },
  transport: { id: "transportApp", label: "버스" }, blocked: { id: "blockedApp", label: "채팅 차단 관리" },
  profile: { id: "phoneProfileApp", label: "내 프로필" }, vote: { id: "voteApp", label: "투표 채팅" },
  voteResult: { id: "voteResultApp", label: "투표 결과" }, rules: { id: "rulesApp", label: "게임 규칙" },
  garage: { id: "garageApp", label: "정비소" }, restaurant: { id: "restaurantApp", label: "식당" }, church: { id: "churchApp", label: "교회" },
});
function appWindowIsOpen(view) {
  const spec = GAME_APP_WINDOWS[view];
  return Boolean(spec && !$(spec.id)?.classList.contains("hidden"));
}
function updatePhoneAppWindowScale(app) {
  if (!app) return;
  if (!app.clientWidth || !app.clientHeight) return;
  // Keep the 900×600 app design proportional and fit it to the tighter viewport dimension.
  const scale = Math.min(1.8, Math.max(.55, Math.min(app.clientWidth / 900, app.clientHeight / 600)));
  app.style.setProperty("--app-window-scale", scale.toFixed(2));
  app.style.setProperty("--app-font-size", `${Math.max(12, 14 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-small-size", `${Math.max(10, 11 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-title-size", `${Math.max(15, 20 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-heading-size", `${Math.max(15, 18 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-control-height", `${Math.max(32, 38 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-space", `${Math.max(5, 8 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-padding", `${Math.max(8, 12 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-row-gap", `${Math.max(7, 10 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-row-padding", `${Math.max(8, 12 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-avatar-size", `${Math.max(30, 38 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-block-width", `${Math.max(64, 72 * scale).toFixed(1)}px`);
}
function renderAppWindowTaskbar() {
  const quickActionButton = $("toggleQuickActions");
  const quickActionsVisible = Boolean(state.game && !state.game.ended && state.quickActionsOpen);
  if (quickActionButton) {
    quickActionButton.classList.toggle("active", quickActionsVisible);
    quickActionButton.setAttribute("aria-pressed", String(quickActionsVisible));
    quickActionButton.disabled = !state.game || state.game.ended;
  }
}
const FACILITY_APP_CONFIG = Object.freeze({
  garage: { facility: "garage", icon: "openGarageApp", action: "garage.tire", label: "정비소" },
  restaurant: { facility: "restaurant", icon: "openRestaurantApp", action: "restaurant.soup", label: "식당" },
  church: { facility: "church", icon: "openChurchApp", action: "church.prayer.hold", label: "교회" },
});
function facilityAppAvailable(view) {
  const config = FACILITY_APP_CONFIG[view];
  const game = state.game;
  const me = currentPlayer();
  const facility = config && game?.world?.facilities?.[config.facility];
  const position = game?.world?.position;
  return Boolean(config && !game?.ended && me?.alive && me.role === "citizen" && facility && position
    && Math.hypot(Number(position.x) - Number(facility.x), Number(position.y) - Number(facility.y)) <= 10);
}
function syncFacilityAppShortcuts() {
  const wrapper = $("facilityAppIcons");
  if (!wrapper) return;
  let visible = 0;
  for (const view of Object.keys(FACILITY_APP_CONFIG)) {
    const config = FACILITY_APP_CONFIG[view];
    const button = $(config.icon);
    const available = facilityAppAvailable(view);
    button?.classList.toggle("facility-shortcut-unavailable", !available);
    if (button) {
      button.disabled = !available;
      button.setAttribute("aria-hidden", String(!available));
    }
    if (available) visible += 1;
    else if (appWindowIsOpen(view)) closePhoneAppWindow($(GAME_APP_WINDOWS[view].id));
  }
  wrapper.classList.toggle("hidden", visible === 0);
}
function clearFacilityPuzzleRefreshTimers() {
  for (const view of ["garage", "restaurant"]) {
    const timer = state.facilityPuzzleRefreshTimers?.[view];
    if (timer) clearInterval(timer);
    if (state.facilityPuzzleRefreshTimers) state.facilityPuzzleRefreshTimers[view] = null;
  }
  if (state.restaurantSoupIdleTimer) clearTimeout(state.restaurantSoupIdleTimer);
  state.restaurantSoupIdleTimer = null;
  updateRestaurantRefillCountdown(0);
}
function initializeGaragePuzzle() {
  const scene = $("garageScene");
  const slot = $("garageTargetSlot");
  const tire = $("garageTirePiece");
  if (!scene || !slot || !tire) return;
  const existing = state.facilityPuzzles.garage;
  if (existing?.complete && Number(existing.refreshAt || 0) > Date.now()) return;
  if (existing && !existing.complete) return;
  const wheelSlots = [
    { x: 24.4, y: 24.8 }, { x: 75.6, y: 24.8 },
    { x: 24.4, y: 75.2 }, { x: 75.6, y: 75.2 },
  ];
  const targetIndex = Math.floor(Math.random() * wheelSlots.length);
  const initial = { x: 10 + Math.random() * 80, y: 12 + Math.random() * 76 };
  state.facilityPuzzles.garage = { targetIndex, initial, complete: false, dragging: false };
  const target = wheelSlots[targetIndex];
  slot.classList.remove("hidden");
  slot.style.left = `${target.x}%`;
  slot.style.top = `${target.y}%`;
  tire.style.left = `${initial.x}%`;
  tire.style.top = `${initial.y}%`;
  tire.disabled = false;
  $("garageFacilityStatus").textContent = "타이어를 초록 표시가 있는 바퀴 자리에 끌어다 놓으세요.";
}
function renderRestaurantSoupStage(level) {
  const image = $("restaurantSoupStageImage");
  if (!image) return;
  const stage = Math.max(0, Math.min(15, Math.floor(Number(level) || 0)));
  image.src = "./assets/soup-stages/soup-" + String(stage).padStart(2, "0") + ".svg?v=soup-empty-click-clock-20261223q";
  image.alt = stage === 0 ? "\uAD6D\uBB3C\uC774 \uBE44\uC6CC\uC9C4 \uADF8\uB987" : "\uAD6D\uBB3C\uC774 " + stage + "\uB2E8\uACC4 \uB0A8\uC740 \uC21C\uB450\uBD80\uCC0C\uAC1C";
}
function randomRestaurantSoupLevel() {
  return 5 + Math.floor(Math.random() * 11);
}
function updateRestaurantRefillCountdown(seconds = 0) {
  const countdown = $("restaurantSoupRefillCountdown");
  if (!countdown) return;
  const remaining = Math.max(0, Math.ceil(Number(seconds) || 0));
  countdown.textContent = remaining > 0 ? `${remaining}초` : "";
  countdown.classList.toggle("hidden", remaining <= 0);
}
function scheduleRestaurantSoupIdleReset(puzzle) {
  if (state.restaurantSoupIdleTimer) clearTimeout(state.restaurantSoupIdleTimer);
  state.restaurantSoupIdleTimer = null;
  if (!puzzle || puzzle.phase !== "eating") return;
  const roundId = puzzle.roundId;
  state.restaurantSoupIdleTimer = setTimeout(() => {
    state.restaurantSoupIdleTimer = null;
    if (state.facilityPuzzles.restaurant !== puzzle || puzzle.phase !== "eating" || puzzle.roundId !== roundId) return;
    const next = randomRestaurantSoupLevel();
    puzzle.initial = next;
    puzzle.remaining = next;
    puzzle.lastClickAt = 0;
    renderRestaurantSoupStage(next);
    $("restaurantFacilityStatus").textContent = "";
  }, 700);
}
function initializeRestaurantPuzzle(force = false, reason = "") {
  const container = $("restaurantSoupTargets");
  const clickSurface = $("restaurantSoupClick");
  if (!container || !clickSurface) return;
  const existing = state.facilityPuzzles.restaurant;
  if (state.facilityPuzzlePending?.action === "restaurant.soup") return;
  if (!force && existing?.complete && Number(existing.refreshAt || 0) > Date.now()) return;
  if (!force && existing && !existing.complete && existing.layoutVersion === 16) return;
  if (state.restaurantSoupIdleTimer) clearTimeout(state.restaurantSoupIdleTimer);
  state.restaurantSoupIdleTimer = null;
  updateRestaurantRefillCountdown(0);
  const initial = randomRestaurantSoupLevel();
  const puzzle = { remaining: initial, initial, complete: false, phase: "eating", roundId: (existing?.roundId || 0) + 1, lastClickAt: 0, layoutVersion: 16 };
  state.facilityPuzzles.restaurant = puzzle;
  clickSurface.disabled = false;
  renderRestaurantSoupStage(initial);
  $("restaurantFacilityStatus").textContent = "";
}
function scheduleFacilityPuzzleRefresh(view) {
  const timers = state.facilityPuzzleRefreshTimers;
  if (timers?.[view]) clearInterval(timers[view]);
  const refillMs = state.tutorialMode
    ? TUTORIAL_ACTION_DELAY_MS
    : view === "restaurant" ? 3_000 + Math.floor(Math.random() * 3_001) : 5_000;
  let seconds = Math.ceil(refillMs / 1_000);
  const status = $(view === "garage" ? "garageFacilityStatus" : "restaurantFacilityStatus");
  const puzzle = state.facilityPuzzles[view];
  if (puzzle) {
    puzzle.refreshAt = Date.now() + refillMs;
    if (view === "restaurant") puzzle.phase = "refill";
  }
  if (view === "restaurant") updateRestaurantRefillCountdown(seconds);
  if (view === "restaurant") $("restaurantSoupClick").disabled = false;
  if (status) status.textContent = view === "restaurant"
    ? "\uAC15\uD654 \uC644\uB8CC \u00B7 \uB9AC\uD544 \uB300\uAE30 " + seconds + "\uCD08"
    : "\uAC15\uD654 \uC644\uB8CC \u00B7 " + seconds + "\uCD08 \uB4A4 \uB2E4\uC2DC \uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.";
  timers[view] = setInterval(() => {
    const remainingMs = Number(state.facilityPuzzles[view]?.refreshAt || 0) - Date.now();
    seconds = Math.max(0, Math.ceil(remainingMs / 1_000));
    if (view === "restaurant") updateRestaurantRefillCountdown(seconds);
    if (seconds > 0) {
      if (status) status.textContent = view === "restaurant"
        ? "\uAC15\uD654 \uC644\uB8CC \u00B7 \uB9AC\uD544 \uB300\uAE30 " + seconds + "\uCD08"
        : "\uAC15\uD654 \uC644\uB8CC \u00B7 " + seconds + "\uCD08 \uB4A4 \uB2E4\uC2DC \uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.";
      return;
    }
    clearInterval(timers[view]);
    timers[view] = null;
    if (view === "restaurant" && state.tutorialMode && TUTORIAL_STEPS[state.tutorialStepIndex]?.waitForMiniGame === "restaurant.soup" && state.facilityPuzzles.restaurant?.phase === "refill") {
      const practicePuzzle = state.facilityPuzzles.restaurant;
      practicePuzzle.phase = "tutorialComplete";
      $("restaurantSoupClick").disabled = true;
      state.tutorialMiniGameActions.add("restaurant.soup");
      if (status) status.textContent = "\uC5F0\uC2B5 \uC644\uB8CC. \uC2E4\uC81C \uAC8C\uC784\uC5D0\uC120 \uC774 \uC870\uAC74\uC73C\uB85C \uAC15\uD654\uAC00 \uC801\uC6A9\uB429\uB2C8\uB2E4.";
      advanceTutorialFromTarget(state.tutorialStepIndex);
      return;
    }
    state.facilityPuzzles[view] = null;
    if (view === "restaurant" && facilityAppAvailable(view)) initializeRestaurantPuzzle();
    else if (view === "garage" && appWindowIsOpen(view) && facilityAppAvailable(view)) initializeGaragePuzzle();
  }, view === "restaurant" ? 200 : 1_000);
}
function facilityPuzzleActionComplete(action) {
  const view = action === "garage.tire" ? "garage" : action === "restaurant.soup" ? "restaurant" : null;
  if (!view) return;
  const status = $(view === "garage" ? "garageFacilityStatus" : "restaurantFacilityStatus");
  const puzzle = state.facilityPuzzles[view];
  if (puzzle) puzzle.complete = true;
  state.facilityPuzzlePending = null;
  if (view === "garage") {
    const refreshTimer = state.facilityPuzzleRefreshTimers.garage;
    if (refreshTimer) clearInterval(refreshTimer);
    state.facilityPuzzleRefreshTimers.garage = null;
    state.facilityPuzzles.garage = null;
    const tire = $("garageTirePiece");
    if (tire) tire.disabled = false;
    if (appWindowIsOpen("garage") && facilityAppAvailable("garage")) initializeGaragePuzzle();
    if (status) status.textContent = "버스 1km 이동 시간이 0.2초 줄었습니다. 다음 타이어를 놓으세요.";
    return;
  }
  if (view === "restaurant" && puzzle?.refillClickedWhilePending) {
    puzzle.complete = false;
    puzzle.phase = "eating";
    puzzle.refillClickedWhilePending = false;
    puzzle.refreshAt = 0;
    puzzle.lastClickAt = 0;
    $("restaurantSoupClick").disabled = false;
    if (status) status.textContent = "";
    return;
  }
  if (status) status.textContent = view === "garage" ? `타이어 교체 완료! 강화가 적용되었습니다. ${state.tutorialMode ? 4 : 5}초 뒤 다시 할 수 있습니다.` : `한 그릇 완료! 강화가 적용되었습니다. ${state.tutorialMode ? 4 : 5}초 뒤 다시 할 수 있습니다.`;
  if (view === "garage") $("garageTirePiece").disabled = true;
  scheduleFacilityPuzzleRefresh(view);
}
function scheduleGaragePuzzleRetry(delayMs = 1_200) {
  const timers = state.facilityPuzzleRefreshTimers;
  if (timers.garage) clearInterval(timers.garage);
  timers.garage = setTimeout(() => {
    timers.garage = null;
    state.facilityPuzzles.garage = null;
    if (appWindowIsOpen("garage") && facilityAppAvailable("garage")) initializeGaragePuzzle();
  }, delayMs);
}
function submitFacilityPuzzle(action) {
  if (state.facilityPuzzlePending) return;
  state.facilityPuzzlePending = {
    action,
    since: Date.now(),
    previousCompletionAt: Number(state.game?.facilityCompletion?.at || 0),
  };
  const view = action === "garage.tire" ? "garage" : "restaurant";
  const status = $(view === "garage" ? "garageFacilityStatus" : "restaurantFacilityStatus");
  if (status) status.textContent = "작업을 등록했습니다. 잠시 기다려 주세요.";
  if (view === "garage") $("garageTirePiece").disabled = true;
  if (view === "restaurant") $("restaurantSoupClick").disabled = false;
  if (state.tutorialMode) state.tutorialMiniGameActions.add(action);
  if (!onlineGameAction("facility.action", { action })) {
    state.facilityPuzzlePending = null;
    const puzzle = state.facilityPuzzles[view];
    if (puzzle) puzzle.complete = false;
    if (view === "garage") $("garageTirePiece").disabled = false;
    if (view === "restaurant") $("restaurantSoupClick").disabled = true;
    if (status) status.textContent = view === "garage" ? "작업 등록 실패 · 잠시 뒤 새 타이어로 준비합니다." : "작업 등록이 실패해 새 국물량으로 재시작합니다.";
    if (view === "garage") scheduleGaragePuzzleRetry();
    if (view === "restaurant") initializeRestaurantPuzzle(true);
  }
}
function syncFacilityPuzzleProgress(game) {
  const pending = state.facilityPuzzlePending;
  if (!pending) return;
  const task = game.world?.facilityTask || game.facilityTask;
  if (task?.action === pending.action) {
    pending.started = true;
    const deadline = Number(task.clientCompletesAt || task.completesAt || 0);
    const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    const status = $(pending.action === "garage.tire" ? "garageFacilityStatus" : "restaurantFacilityStatus");
    if (status) status.textContent = `${pending.action === "garage.tire" ? "타이어 교체" : "순두부 먹기"} 중 · ${formatTimer(seconds)}`;
  }
  const completion = game.facilityCompletion;
  if (completion?.action === pending.action && Number(completion.at) > pending.previousCompletionAt) {
    facilityPuzzleActionComplete(pending.action);
    return;
  }
  if (Date.now() - pending.since > 20_000 && (!pending.started || task?.action !== pending.action)) {
    const action = pending.action;
    state.facilityPuzzlePending = null;
    const view = action === "garage.tire" ? "garage" : "restaurant";
    if (state.facilityPuzzles[view]) state.facilityPuzzles[view].complete = false;
    const status = $(view === "garage" ? "garageFacilityStatus" : "restaurantFacilityStatus");
    if (view === "restaurant") {
      initializeRestaurantPuzzle(true, "\uC791\uC5C5 \uC751\uB2F5\uC774 \uC5C6\uC5B4 \uC0C8 \uAD6D\uBB3C\uB7C9\uC73C\uB85C \uB3CC\uC544\uAC11\uB2C8\uB2E4.");
      return;
    }
    if (status) status.textContent = "\uC791\uC5C5\uC774 \uC811\uC218\uB418\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4. \uB2E4\uC2DC \uC2DC\uB3C4\uD574 \uC8FC\uC138\uC694.";
    $("garageTirePiece").disabled = false;
    scheduleGaragePuzzleRetry();
  }
}
function setupFacilityPuzzleInteractions() {
  const tire = $("garageTirePiece");
  const scene = $("garageScene");
  if (tire && scene) {
    tire.addEventListener("pointerdown", (event) => {
      const puzzle = state.facilityPuzzles.garage;
      if (!puzzle || puzzle.complete || state.facilityPuzzlePending || !facilityAppAvailable("garage")) return;
      event.preventDefault();
      event.stopPropagation();
      puzzle.dragging = true;
      const tireBounds = tire.getBoundingClientRect();
      // Recenter the dragged tire under the pointer instead of preserving the grabbed corner.
      puzzle.grabOffsetX = tireBounds.width / 2;
      puzzle.grabOffsetY = tireBounds.height / 2;
      puzzle.pointerId = event.pointerId;
      const sceneBounds = scene.getBoundingClientRect();
      const halfWidth = tireBounds.width / 2;
      const halfHeight = tireBounds.height / 2;
      const centerX = Math.max(halfWidth, Math.min(sceneBounds.width - halfWidth, event.clientX - sceneBounds.left));
      const centerY = Math.max(halfHeight, Math.min(sceneBounds.height - halfHeight, event.clientY - sceneBounds.top));
      tire.style.left = `${centerX / Math.max(1, sceneBounds.width) * 100}%`;
      tire.style.top = `${centerY / Math.max(1, sceneBounds.height) * 100}%`;
      try { tire.setPointerCapture(event.pointerId); } catch { /* synthetic assistant drags bubble through the same scene handlers */ }
      $("garageFacilityStatus").textContent = "타이어를 초록 표시가 있는 바퀴 자리로 끌어 놓으세요.";
    });
    const moveTireWithPointer = (event, puzzle) => {
      if (puzzle.pointerId != null && event.pointerId !== puzzle.pointerId) return;
      const bounds = scene.getBoundingClientRect();
      const tireBounds = tire.getBoundingClientRect();
      const halfWidth = tireBounds.width / 2;
      const halfHeight = tireBounds.height / 2;
      const centerX = Math.max(halfWidth, Math.min(bounds.width - halfWidth, event.clientX - bounds.left - puzzle.grabOffsetX + halfWidth));
      const centerY = Math.max(halfHeight, Math.min(bounds.height - halfHeight, event.clientY - bounds.top - puzzle.grabOffsetY + halfHeight));
      tire.style.left = `${centerX / Math.max(1, bounds.width) * 100}%`;
      tire.style.top = `${centerY / Math.max(1, bounds.height) * 100}%`;
    };
    scene.addEventListener("pointermove", (event) => {
      const puzzle = state.facilityPuzzles.garage;
      if (!puzzle?.dragging) return;
      moveTireWithPointer(event, puzzle);
    });
    const finishDrag = (event) => {
      const puzzle = state.facilityPuzzles.garage;
      if (!puzzle?.dragging) return;
      if (puzzle.pointerId != null && event.pointerId !== puzzle.pointerId) return;
      moveTireWithPointer(event, puzzle);
      puzzle.dragging = false;
      puzzle.pointerId = null;
      try { if (tire.hasPointerCapture(event.pointerId)) tire.releasePointerCapture(event.pointerId); } catch { /* capture may not exist for synthetic input */ }
      const target = $("garageTargetSlot").getBoundingClientRect();
      const tireBounds = tire.getBoundingClientRect();
      const tireCenterX = tireBounds.left + tireBounds.width / 2;
      const tireCenterY = tireBounds.top + tireBounds.height / 2;
      const accepted = tireCenterX >= target.left && tireCenterX <= target.right
        && tireCenterY >= target.top && tireCenterY <= target.bottom;
      if (accepted) {
        tire.style.left = $("garageTargetSlot").style.left;
        tire.style.top = $("garageTargetSlot").style.top;
        submitFacilityPuzzle("garage.tire");
      } else {
        tire.style.left = `${puzzle.initial.x}%`;
        tire.style.top = `${puzzle.initial.y}%`;
        $("garageFacilityStatus").textContent = "맞는 자리와 다릅니다. 초록 표시된 바퀴에 놓아 주세요.";
      }
    };
    scene.addEventListener("pointerup", finishDrag);
    scene.addEventListener("pointercancel", (event) => {
      const puzzle = state.facilityPuzzles.garage;
      if (!puzzle?.dragging) return;
      if (puzzle.pointerId != null && event.pointerId !== puzzle.pointerId) return;
      puzzle.dragging = false;
      puzzle.pointerId = null;
      tire.style.left = `${puzzle.initial.x}%`;
      tire.style.top = `${puzzle.initial.y}%`;
    });
  }
  const soupClick = $("restaurantSoupClick");
  soupClick?.addEventListener("click", () => {
    let puzzle = state.facilityPuzzles.restaurant;
    if (!puzzle || !facilityAppAvailable("restaurant")) return;
    if (puzzle.phase === "submitting" && state.facilityPuzzlePending?.action === "restaurant.soup") {
      if (!puzzle.refillClickedWhilePending) {
        const next = randomRestaurantSoupLevel();
        puzzle.refillClickedWhilePending = true;
        puzzle.initial = next;
        puzzle.remaining = next;
        renderRestaurantSoupStage(next);
        $("restaurantFacilityStatus").textContent = "\uB9AC\uD544 \uC804 \uD074\uB9AD\uC73C\uB85C \uC0C8 \uAD6D\uBB3C " + next + "/15\uC73C\uB85C \uCD08\uAE30\uD654\uD588\uC2B5\uB2C8\uB2E4. \uAC15\uD654 \uB4F1\uB85D \uC751\uB2F5\uC744 \uAE30\uB2E4\uB9BD\uB2C8\uB2E4.";
      }
      return;
    }
    if (state.facilityPuzzlePending) return;
    if (puzzle.phase === "refill") {
      const timer = state.facilityPuzzleRefreshTimers.restaurant;
      if (timer) clearInterval(timer);
      state.facilityPuzzleRefreshTimers.restaurant = null;
      initializeRestaurantPuzzle(true);
      return;
    }
    if (puzzle.complete || puzzle.phase !== "eating") return;
    const now = Date.now();
    if (puzzle.lastClickAt && now - Number(puzzle.lastClickAt) > 700) {
      initializeRestaurantPuzzle(true);
      puzzle = state.facilityPuzzles.restaurant;
      if (!puzzle || puzzle.phase !== "eating") return;
    }
    puzzle.lastClickAt = now;
    scheduleRestaurantSoupIdleReset(puzzle);
    puzzle.remaining = Math.max(0, puzzle.remaining - 1);
    renderRestaurantSoupStage(puzzle.remaining);
    if (puzzle.remaining > 0) {
      $("restaurantFacilityStatus").textContent = "국물 " + puzzle.remaining + "/" + puzzle.initial;
      return;
    }
    if (state.restaurantSoupIdleTimer) clearTimeout(state.restaurantSoupIdleTimer);
    state.restaurantSoupIdleTimer = null;
    puzzle.complete = true;
    const tutorialSoup = state.tutorialMode && TUTORIAL_STEPS[state.tutorialStepIndex]?.waitForMiniGame === "restaurant.soup";
    if (tutorialSoup) {
      puzzle.phase = "refill";
      scheduleFacilityPuzzleRefresh("restaurant");
      return;
    }
    puzzle.phase = "submitting";
    $("restaurantFacilityStatus").textContent = "\uADF8\uB987\uC744 \uBE44\uC6E0\uC2B5\uB2C8\uB2E4. \uAC15\uD654 \uC791\uC5C5\uC744 \uB4F1\uB85D\uD569\uB2C8\uB2E4.";
    submitFacilityPuzzle("restaurant.soup");
  });
}
function placePhoneAppWindow(app, view) {
  if (!app) return;
  const layoutVersion = "win97-shortcuts-window-drag-20261222-d";
  if (app.dataset.windowLayoutVersion !== layoutVersion) {
    delete app.dataset.windowPlaced;
    for (const property of ["left", "top", "right", "bottom", "width", "height", "inset", "transform"]) app.style.removeProperty(property);
    app.dataset.windowLayoutVersion = layoutVersion;
  }
  if (app.dataset.windowPlaced) return;
  const parent = app.closest(".phone-screen");
  const width = parent?.clientWidth || window.innerWidth;
  const height = parent?.clientHeight || window.innerHeight;
  const taskbar = app.closest(".phone-frame")?.querySelector(".phone-bottom");
  const parentBounds = parent?.getBoundingClientRect();
  const workspaceHeight = taskbar && parentBounds
    ? Math.max(0, taskbar.getBoundingClientRect().top - parentBounds.top)
    : height;
  const smallScreen = width <= 760;
  const visibleCount = Object.values(GAME_APP_WINDOWS).filter((spec) => !$(spec.id).classList.contains("hidden")).length;
  const desiredWidth = Math.min(smallScreen ? 520 : 820, width * (smallScreen ? .54 : width <= 1200 ? .55 : .58));
  const maxWindowHeight = Math.max(160, workspaceHeight - 8);
  const desiredHeight = Math.min(smallScreen ? 470 : 560, maxWindowHeight, height * (smallScreen ? .72 : .68));
  const windowWidth = Math.max(Math.min(300, width - 16), Math.min(width - (smallScreen ? 16 : 500), desiredWidth));
  const windowHeight = Math.max(Math.min(220, maxWindowHeight), Math.min(maxWindowHeight, desiredHeight));
  const cascade = (Math.max(0, visibleCount - 1) % 5) * (smallScreen ? 17 : 38);
  const left = smallScreen
    ? Math.max(8, Math.min(width - windowWidth - 8, (width - windowWidth) / 2 + cascade))
    : Math.max(205, Math.min((width - windowWidth - 360) / 2 + cascade, width - windowWidth - 300));
  const top = smallScreen
    ? Math.max(0, Math.min(58 + cascade, workspaceHeight - windowHeight - 8))
    : Math.max(0, Math.min(156 + cascade, workspaceHeight - windowHeight - 8));
  app.style.inset = "auto";
  app.style.transform = "none";
  app.style.left = `${left}px`;
  app.style.top = `${top}px`;
  app.style.right = "auto";
  app.style.bottom = "auto";
  app.style.width = `${windowWidth}px`;
  app.style.height = `${windowHeight}px`;
  app.dataset.windowPlaced = "true";
  app.dataset.appView = view;
  updatePhoneAppWindowScale(app);
}
function raisePhoneAppWindow(view) {
  const spec = GAME_APP_WINDOWS[view];
  if (!spec) return;
  const app = $(spec.id);
  const openApps = Object.values(GAME_APP_WINDOWS).map((item) => $(item.id))
    .filter((item) => !item.classList.contains("hidden"))
    .sort((first, second) => Number(first.style.zIndex || 0) - Number(second.style.zIndex || 0));
  const orderedApps = [...openApps.filter((item) => item !== app), app];
  orderedApps.forEach((item, index) => { item.style.zIndex = String(12 + index); });
  state.appWindowZIndex = 11 + orderedApps.length;
  if (state.game) state.game.currentApp = view;
  $("phoneAppName").textContent = spec.label;
  updateRelevantAppIcons();
  renderAppWindowTaskbar();
}
function focusPhoneAppWindow(view) {
  const spec = GAME_APP_WINDOWS[view];
  if (!spec) return;
  if (view === "chat" || view === "social" || view === "vote" || view === "subscriptions") {
    state.appUnread[view] = false;
    renderAppNotificationBadges();
  }
  if (view === "subscriptions") state.subscriptionSeenAlertIds = new Set((state.game?.subscriptionAlerts || []).map((alert) => alert.id));
  const app = $(spec.id);
  if (["garage", "restaurant", "church"].includes(view) && !facilityAppAvailable(view)) {
    toast("시설 10m 안에서만 이 앱을 열 수 있습니다.");
    return;
  }
  const wasHidden = app.classList.contains("hidden");
  app.classList.remove("hidden");
  placePhoneAppWindow(app, view);
  if (wasHidden && ["garage", "restaurant", "church"].includes(view)) {
    const body = app.querySelector(".facility-app-body");
    if (body) body.scrollTop = 0;
  }
  raisePhoneAppWindow(view);
  document.body.classList.add("game-app-open");
  if (view === "garage") initializeGaragePuzzle();
  if (view === "restaurant") initializeRestaurantPuzzle();
  if (view === "church") {
    state.prayerUiOpen = true;
    if (state.tutorialMode) {
      const practiceDuration = Math.ceil(TUTORIAL_ACTION_DELAY_MS / 1000);
      const instruction = $("churchApp")?.querySelector(".facility-app-instruction");
      if (instruction) instruction.textContent = `연습에서는 십자가를 초록 표시까지 끌어 올리고 ${practiceDuration}초 동안 누르고 계세요.`;
      const timer = $("churchPrayerTimer");
      if (timer && !state.prayerLocalHolding) timer.textContent = `십자가를 초록 표시까지 끌어 올리고 ${practiceDuration}초 동안 누르고 계세요.`;
    }
  }
  if (view === "chat") renderLiveChatApp();
  if (view === "players") renderPlayersApp();
  if (view === "map") renderMapApp();
  if (view === "social") renderSocialApp();
  if (view === "subscriptions") renderSubscriptionsApp();
  if (view === "transport") renderTransportApp();
  if (view === "blocked") renderBlockList();
  if (view === "profile") updateProfileUI();
  if (view === "vote") renderVoteApp();
  if (view === "voteResult") renderVoteResultApp();
  if (view === "rules") renderRulesApp();
  if (["garage", "restaurant", "church"].includes(view)) renderGameActionPanel();
  if (state.screen === "gameScreen" && state.game && !state.game.ended) {
    if (state.tutorialMode) renderTutorialStep();
    else renderGameTaskbarNotice(state.game, currentPlayer());
  }
  if (state.tutorialMode) scheduleTutorialInstructionLayout();
}
function assistantPayloadMatches(assistantAction, action, data = {}) {
  if (!assistantAction || String(assistantAction.action) !== String(action)) return false;
  const expected = assistantAction.data || {};
  if (["transport.destination", "mafia.teleport"].includes(String(action))) {
    return Math.trunc(Number(expected.x)) === Math.trunc(Number(data.x))
      && Math.trunc(Number(expected.y)) === Math.trunc(Number(data.y));
  }
  return Object.keys(expected).every((key) => JSON.stringify(expected[key]) === JSON.stringify(data?.[key]));
}
function assistantWait(ms = 100) { return new Promise((resolve) => setTimeout(resolve, ms)); }
async function pressAssistantControl(control, delay = 130) {
  if (!control || control.disabled || control.closest?.(".hidden")) return false;
  control.scrollIntoView?.({ block: "center", inline: "center" });
  control.classList.add("assistant-ui-pressing");
  await assistantWait(85);
  if (control.disabled || !control.isConnected) {
    control.classList.remove("assistant-ui-pressing");
    return false;
  }
  control.click();
  await assistantWait(delay);
  control.classList.remove("assistant-ui-pressing");
  return true;
}
async function assistantOpenApp(view) {
  const spec = GAME_APP_WINDOWS[view];
  if (!spec || !state.game || state.game.ended) return false;
  const app = $(spec.id);
  const openerIds = {
    vote: "openVote", rules: "openRulesApp", players: "openPlayers", map: "openMap", social: "openSNS",
    subscriptions: "openSubscriptions", transport: "openTransport", garage: "openGarageApp",
    restaurant: "openRestaurantApp", church: "openChurchApp", chat: "openMessenger",
  };
  const opener = $(openerIds[view]);
  if (appWindowIsOpen(view)) {
    if (state.game.currentApp === view) return true;
    if (!await pressAssistantControl(opener, 80)) return false;
    await assistantWait(100);
    return state.game.currentApp === view;
  }
  if (!await pressAssistantControl(opener)) return false;
  await assistantWait(150);
  return appWindowIsOpen(view);
}
async function assistantOpenQuickActions() {
  if (!state.quickActionsOpen || $("gameActionPanel")?.classList.contains("hidden")) {
    if (!await pressAssistantControl($("toggleQuickActions"))) return false;
    await assistantWait(100);
  }
  return !$("gameActionPanel")?.classList.contains("hidden");
}
function assistantQuickAction(key, target = "") {
  return [...document.querySelectorAll("#gameQuickActionButtons [data-game-quick-action]")]
    .find((button) => button.dataset.gameQuickAction === key
      && (!target || button.dataset.gameQuickTarget === target));
}
async function assistantPressQuickAction(key, target = "") {
  if (!await assistantOpenQuickActions()) return false;
  renderGameActionPanel();
  await assistantWait(60);
  const clicked = await pressAssistantControl(assistantQuickAction(key, target));
  return clicked && state.assistantUiExecution === null;
}
function assistantFindMapPin(x, y) {
  const candidates = [...document.querySelectorAll("#gangnamMap [data-transit-destination='true'][data-map-point-x][data-map-point-y]")];
  return candidates.filter((pin) => Math.trunc(Number(pin.dataset.mapPointX)) === Math.trunc(Number(x))
    && Math.trunc(Number(pin.dataset.mapPointY)) === Math.trunc(Number(y)))
    .sort((a, b) => Math.hypot(Number(a.dataset.mapPointX) - Number(x), Number(a.dataset.mapPointY) - Number(y))
      - Math.hypot(Number(b.dataset.mapPointX) - Number(x), Number(b.dataset.mapPointY) - Number(y)))[0] || null;
}
async function assistantSelectMapPin(x, y) {
  const pin = assistantFindMapPin(x, y);
  if (!pin) return false;
  pin.scrollIntoView?.({ block: "center", inline: "center" });
  pin.classList.add("assistant-ui-pressing");
  await assistantWait(100);
  pin.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: pin.getBoundingClientRect().left + pin.getBoundingClientRect().width / 2, clientY: pin.getBoundingClientRect().top + pin.getBoundingClientRect().height / 2 }));
  await assistantWait(140);
  if (state.selectedMapTransitDestination) {
    const confirm = $("confirmMapTransit");
    if (confirm && !confirm.disabled) {
      confirm.click();
      await assistantWait(140);
    }
  }
  pin.classList.remove("assistant-ui-pressing");
  return state.assistantUiExecution === null;
}
async function assistantClickPlayerAction(selector, actionData, coordinate = false) {
  if (!await assistantOpenApp("players")) return false;
  renderPlayersApp();
  await assistantWait(60);
  const button = [...document.querySelectorAll(selector)].find((candidate) => {
    if (coordinate) return Math.trunc(Number(candidate.dataset.teleportX)) === Math.trunc(Number(actionData.x))
      && Math.trunc(Number(candidate.dataset.teleportY)) === Math.trunc(Number(actionData.y));
    return candidate.dataset.assassinateTarget === actionData.targetId || candidate.dataset.possessBody === actionData.targetId;
  });
  const clicked = await pressAssistantControl(button);
  return clicked && state.assistantUiExecution === null;
}
async function assistantDragGarageTire() {
  if (!await assistantOpenApp("garage")) return false;
  initializeGaragePuzzle();
  const tire = $("garageTirePiece");
  const slot = $("garageTargetSlot");
  if (!tire || !slot || tire.disabled || !tire.isConnected) return false;
  const from = tire.getBoundingClientRect();
  const to = slot.getBoundingClientRect();
  const pointerId = (Date.now() % 100_000) + 1;
  const eventAt = (type, x, y) => new PointerEvent(type, { bubbles: true, cancelable: true, pointerId, pointerType: "mouse", isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y });
  tire.dispatchEvent(eventAt("pointerdown", from.left + from.width / 2, from.top + from.height / 2));
  await assistantWait(100);
  tire.dispatchEvent(eventAt("pointermove", to.left + to.width / 2, to.top + to.height / 2));
  await assistantWait(100);
  tire.dispatchEvent(eventAt("pointerup", to.left + to.width / 2, to.top + to.height / 2));
  return Boolean(state.facilityPuzzlePending?.action === "garage.tire");
}
async function assistantEatRestaurantSoup() {
  if (!await assistantOpenApp("restaurant")) return false;
  initializeRestaurantPuzzle();
  const puzzle = state.facilityPuzzles.restaurant;
  const soup = $("restaurantSoupClick");
  if (!puzzle || !soup || soup.disabled) return false;
  let remainingClicks = 18;
  while (remainingClicks-- > 0 && !state.facilityPuzzlePending && !state.game?.ended) {
    const current = state.facilityPuzzles.restaurant;
    if (!current || current.phase !== "eating") break;
    if (!await pressAssistantControl(soup, 85)) return false;
    if (state.facilityPuzzlePending?.action === "restaurant.soup") return true;
    await assistantWait(110);
  }
  return Boolean(state.facilityPuzzlePending?.action === "restaurant.soup");
}
async function assistantSelectAgitatorRegions(regions = []) {
  if (!await assistantOpenApp("map")) return false;
  state.selectedAgitatorRegions = [];
  for (const regionData of regions.slice(0, 4)) {
    const region = [...document.querySelectorAll("#gangnamMap [data-map-region-x][data-map-region-y]")]
      .find((item) => Number(item.dataset.mapRegionX) === Number(regionData.x) && Number(item.dataset.mapRegionY) === Number(regionData.y));
    if (!region) return false;
    const bounds = region.getBoundingClientRect();
    const hitPoints = [[.22, .22], [.78, .22], [.22, .78], [.78, .78], [.5, .5]]
      .map(([horizontal, vertical]) => ({ x: bounds.left + bounds.width * horizontal, y: bounds.top + bounds.height * vertical }))
      .find((candidate) => document.elementFromPoint(candidate.x, candidate.y)?.closest?.("[data-map-region-x]") === region);
    if (!hitPoints) return false;
    const { x, y } = hitPoints;
    const pointerId = (Date.now() % 100_000) + 1;
    const options = { bubbles: true, cancelable: true, pointerId, pointerType: "mouse", isPrimary: true, button: 0, buttons: 1, clientX: x, clientY: y };
    region.dispatchEvent(new PointerEvent("pointerdown", options));
    region.dispatchEvent(new PointerEvent("pointerup", { ...options, buttons: 0 }));
    await assistantWait(90);
  }
  const apply = $("activateAgitatorBoost");
  const clicked = await pressAssistantControl(apply);
  return clicked && state.assistantUiExecution === null;
}
async function assistantStartOrStopPrayer(holding) {
  if (!await assistantOpenApp("church")) return false;
  const hand = $("churchPrayerHand");
  const track = $("churchPrayerTrack");
  if (!hand || !track) return false;
  if (holding) {
    const bounds = track.getBoundingClientRect();
    const pointerId = (Date.now() % 100_000) + 1;
    state.assistantUiChurchPointerId = pointerId;
    hand.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId, pointerType: "mouse", isPrimary: true, button: 0, buttons: 1, clientX: bounds.left + bounds.width / 2, clientY: bounds.top + bounds.height * 0.28 }));
    hand.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, cancelable: true, pointerId, pointerType: "mouse", isPrimary: true, button: 0, buttons: 1, clientX: bounds.left + bounds.width / 2, clientY: bounds.top + bounds.height * 0.28 }));
    await assistantWait(120);
    return Boolean(state.prayerLocalHolding) && state.assistantUiExecution === null;
  }
  const pointerId = state.assistantUiChurchPointerId;
  if (pointerId) hand.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true, pointerId, pointerType: "mouse", isPrimary: true, button: 0, buttons: 0 }));
  state.assistantUiChurchPointerId = 0;
  if (state.prayerLocalHolding) stopChurchPrayerHold();
  return state.assistantUiExecution === null;
}
async function runAssistantUiAction(assistantAction) {
  const action = String(assistantAction?.action || "");
  const data = assistantAction?.data || {};
  if (!action || !state.game || state.game.ended || !isOnlineRoom()) return false;
  state.assistantUiExecution = assistantAction;
  try {
    if (action === "transport.destination") {
      if (!await assistantOpenApp("transport")) return false;
      if (!state.transitDestinationPickMode && !await pressAssistantControl($("chooseTransitDestination"))) return false;
      if (!await assistantOpenApp("map")) return false;
      return assistantSelectMapPin(data.x, data.y);
    }
    if (action === "mafia.teleport") return assistantClickPlayerAction("#gamePlayersAppList [data-teleport-x]", data, true);
    if (action === "mafia.assassinate") return assistantClickPlayerAction("#gamePlayersAppList [data-assassinate-target], #mafiaBystanderList [data-assassinate-target]", data);
    if (action === "impersonator.possess") return assistantClickPlayerAction("#gamePlayersAppList [data-possess-body]", data);
    if (action === "impersonator.release") return assistantPressQuickAction("impersonator-release");
    if (action === "mafia.persona.select") {
      if (!await assistantOpenApp("chat")) return false;
      const select = $("personaSelect");
      if (!select || ![...select.options].some((option) => option.value === data.personaId)) return false;
      select.value = data.personaId;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      return state.assistantUiExecution === null;
    }
    if (action === "vote.propose") {
      if (!await assistantOpenApp("vote")) return false;
      let open = $("voteAppBody [data-vote-open]");
      if (open && !await pressAssistantControl(open)) return false;
      await assistantWait(80);
      const nominee = [...document.querySelectorAll('#voteAppBody input[name="voteNominee"]')].find((input) => input.value === data.nominees?.[0]);
      if (!nominee || !await pressAssistantControl(nominee, 80)) return false;
      const evidence = $("voteEvidenceText");
      if (evidence) {
        evidence.value = String(data.evidenceText || "");
        evidence.dispatchEvent(new Event("input", { bubbles: true }));
      }
    const submitted = await pressAssistantControl($("voteAppBody [data-vote-submit]"));
    return submitted && state.assistantUiExecution === null;
    }
    if (action === "vote.approve") {
      if (!await assistantOpenApp("vote")) return false;
      const clicked = await pressAssistantControl($("voteAppBody [data-vote-approve]"));
      return clicked && state.assistantUiExecution === null;
    }
    if (action === "vote.ballot") {
      if (!await assistantOpenApp("vote")) return false;
      const button = [...document.querySelectorAll("#voteAppBody [data-vote-ballot]")]
        .find((candidate) => candidate.dataset.voteBallot === String(data.playerId));
      const clicked = await pressAssistantControl(button);
      return clicked && state.assistantUiExecution === null;
    }
    if (action === "social.delete") {
      if (!await assistantOpenApp("social")) return false;
      const search = $("socialSearchInput");
      if (search && search.value) { search.value = ""; renderSocialApp(); }
      const clicked = await pressAssistantControl([...document.querySelectorAll("#socialFeed [data-delete-social-post]")]
        .find((button) => button.dataset.deleteSocialPost === data.postId));
      return clicked && state.assistantUiExecution === null;
    }
    if (action === "transit.pause") return assistantPressQuickAction("bus-stop");
    if (action === "restroom.clean") return assistantPressQuickAction("restroom-clean", String(data.restroomId || ""));
    if (action === "agitator.boost") return assistantSelectAgitatorRegions(data.regions || []);
    if (action === "church.prayer.hold") return assistantStartOrStopPrayer(Boolean(data.holding));
    if (action === "facility.action") {
      const facilityAction = String(data.action || "");
      if (facilityAction === "garage.tire") return assistantDragGarageTire();
      if (facilityAction === "restaurant.soup") return assistantEatRestaurantSoup();
      const quickKey = { "power.hack": "power-hack", "power.repair": "power-repair", "water.shut": "water-shut" }[facilityAction];
      return quickKey ? assistantPressQuickAction(quickKey) : false;
    }
    return false;
  } catch (error) {
    console.warn("Beginner mode UI action failed", error);
    return false;
  } finally {
    if (state.assistantUiExecution?.id === assistantAction.id) state.assistantUiExecution = null;
  }
}
function reflectAssistantGameAction(assistantAction) {
  const actionKey = `${state.game?.startedAt || 0}:${assistantAction?.id || 0}`;
  if (!assistantAction?.id || actionKey === state.assistantUiRunningKey || actionKey === state.lastAssistantUiActionKey) return;
  state.assistantUiRunningKey = actionKey;
  void runAssistantUiAction(assistantAction).then((succeeded) => {
    state.assistantUiRunningKey = "";
    state.lastAssistantUiActionKey = actionKey;
    if (!succeeded && isOnlineRoom() && window.OnlineGame?.connected) {
      onlineSend("game.assistant.action.failed", { id: assistantAction.id, reason: "필요한 조작 버튼을 찾지 못했습니다." });
    }
  });
}
function renderAppNotificationBadges() {
  $("chatNotificationDot")?.classList.toggle("hidden", !state.appUnread.chat);
  $("socialNotificationDot")?.classList.toggle("hidden", !state.appUnread.social);
  $("voteNotificationDot")?.classList.toggle("hidden", !state.appUnread.vote);
  $("subscriptionNotificationDot")?.classList.toggle("hidden", !state.appUnread.subscriptions);
}
function minimizePhoneAppWindows() {
  if (state.prayerLocalHolding) stopChurchPrayerHold();
  state.prayerUiOpen = false;
  Object.values(GAME_APP_WINDOWS).forEach(({ id }) => $(id).classList.add("hidden"));
  setQuickActionsOpen(!state.tutorialMode);
  if (state.game) state.game.currentApp = "home";
  $("phoneAppName").textContent = "바탕 화면";
  document.body.classList.remove("game-app-open");
  updateRelevantAppIcons();
  renderAppWindowTaskbar();
}
function closePhoneAppWindow(app) {
  if (!app) return;
  if (app.id === "churchApp") {
    state.prayerUiOpen = false;
    if (state.prayerLocalHolding) stopChurchPrayerHold();
  }
  if (app.id === "mapApp" && state.transitDestinationPickMode) {
    state.transitDestinationPickMode = false;
    renderMapApp();
  }
  if (app.id === "mapApp" && state.subscriptionGridPickMode) {
    state.subscriptionGridPickMode = false;
    renderMapApp();
  }
  if (app.id === "transportApp" && state.transitDestinationPickMode) {
    state.transitDestinationPickMode = false;
    if (appWindowIsOpen("map")) renderMapApp();
  }
  app.classList.add("hidden");
  const next = Object.entries(GAME_APP_WINDOWS).filter(([, spec]) => !$(spec.id).classList.contains("hidden"))
    .sort((first, second) => Number($(second[1].id).style.zIndex || 0) - Number($(first[1].id).style.zIndex || 0))[0];
  if (next) focusPhoneAppWindow(next[0]);
  else {
    if (state.game) state.game.currentApp = "home";
    $("phoneAppName").textContent = "바탕 화면";
    document.body.classList.remove("game-app-open");
    renderAppWindowTaskbar();
    updateRelevantAppIcons();
  }
  if (state.screen === "gameScreen" && state.game && !state.game.ended) {
    if (state.tutorialMode) renderTutorialStep();
    else renderGameTaskbarNotice(state.game, currentPlayer());
  }
}
function togglePhoneAppWindow(view) {
  const spec = GAME_APP_WINDOWS[view];
  if (!spec) return;
  const app = $(spec.id);
  if (!app.classList.contains("hidden")) {
    if (state.game?.currentApp !== view) focusPhoneAppWindow(view);
    else closePhoneAppWindow(app);
  } else focusPhoneAppWindow(view);
}
function setQuickActionsOpen(open) {
  state.quickActionsOpen = state.tutorialMode ? true : Boolean(open);
  const panel = $("gameActionPanel");
  const canShow = Boolean(state.game && !state.game.ended && currentPlayer());
  panel?.classList.toggle("hidden", !canShow || !state.quickActionsOpen);
  renderAppWindowTaskbar();
}
function toggleQuickActions() {
  if (!state.game || state.game.ended) return;
  setQuickActionsOpen(!state.quickActionsOpen);
}
function ensureGameAppWindows() {
  const exitButton = $("exitGameButton");
  $("gameWindowTaskbar")?.remove();
  if (!$("toggleQuickActions")) exitButton.insertAdjacentHTML("afterend", '<button class="phone-desktop-button quick-action-taskbar-button" id="toggleQuickActions" type="button" aria-controls="gameActionPanel" aria-pressed="true">빠른 행동</button>');
  if (!$("minimizeGameApps")) $("toggleQuickActions").insertAdjacentHTML("afterend", '<button class="phone-desktop-button" id="minimizeGameApps" type="button">바탕 화면</button>');
  Object.entries(GAME_APP_WINDOWS).forEach(([view, spec]) => {
    const app = $(spec.id);
    app.dataset.appView = view;
    app.querySelectorAll(".phone-back").forEach((button) => button.setAttribute("aria-label", "창 닫기"));
    if (!app.querySelector("[data-app-window-resize]")) app.insertAdjacentHTML("beforeend", '<button type="button" class="app-window-resize-handle" data-app-window-resize aria-label="창 크기 조절"></button>');
  });
}
function setPhoneView(view) {
  if (view !== "map" && view !== "transport") state.transitDestinationPickMode = false;
  if (view === "home") { minimizePhoneAppWindows(); return; }
  focusPhoneAppWindow(view);
}
function setupGameAppWindowInteractions() {
  ensureGameAppWindows();
  if (state.appWindowInteractionsReady) return;
  state.appWindowInteractionsReady = true;
  const apps = Object.values(GAME_APP_WINDOWS).map((spec) => $(spec.id));
  for (const app of apps) {
    const header = app.querySelector(".phone-app-header");
    const handle = app.querySelector("[data-app-window-resize]");
    const beginGesture = (event, type, captureTarget) => {
      if (event.isPrimary === false || (event.pointerType === "mouse" && event.button !== 0) || (type === "move" && event.target.closest("button, input, select, textarea, a"))) return;
      if (type === "resize" && event.target !== handle) return;
      const view = app.dataset.appView;
      raisePhoneAppWindow(view);
      const bounds = app.getBoundingClientRect();
      const parentBounds = app.parentElement.getBoundingClientRect();
      state.appWindowGesture = type === "move"
        ? { type, app, captureTarget, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, left: bounds.left - parentBounds.left, top: bounds.top - parentBounds.top }
        : { type, app, captureTarget, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, left: bounds.left - parentBounds.left, top: bounds.top - parentBounds.top, width: bounds.width, height: bounds.height };
      try { captureTarget.setPointerCapture(event.pointerId); } catch { /* document listeners still track the gesture */ }
      event.stopPropagation();
      event.preventDefault();
    };
    header?.addEventListener("pointerdown", (event) => beginGesture(event, "move", header));
    handle?.addEventListener("pointerdown", (event) => beginGesture(event, "resize", handle));
    app.addEventListener("pointerdown", (event) => {
      if (event.target.closest(".phone-app-header, [data-app-window-resize]")) return;
      if (Number(app.style.zIndex || 0) < Number(state.appWindowZIndex || 0)) raisePhoneAppWindow(app.dataset.appView);
    });
  }
  document.addEventListener("pointermove", (event) => {
    const gesture = state.appWindowGesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const parent = gesture.app.parentElement.getBoundingClientRect();
    if (gesture.type === "move") {
      const appWidth = Math.min(gesture.app.offsetWidth, parent.width);
      const taskbar = gesture.app.closest(".phone-frame")?.querySelector(".phone-bottom");
      const taskbarTop = taskbar ? Math.max(0, taskbar.getBoundingClientRect().top - parent.top) : parent.height;
      const appHeight = Math.min(gesture.app.offsetHeight, taskbarTop);
      const left = Math.max(0, Math.min(parent.width - appWidth, gesture.left + event.clientX - gesture.startX));
      const top = Math.max(0, Math.min(taskbarTop - appHeight, gesture.top + event.clientY - gesture.startY));
      gesture.app.style.left = `${left}px`;
      gesture.app.style.top = `${top}px`;
    } else {
      const taskbar = gesture.app.closest(".phone-frame")?.querySelector(".phone-bottom");
      const taskbarTop = taskbar ? Math.max(0, taskbar.getBoundingClientRect().top - parent.top) : parent.height;
      const maximumWidth = Math.max(160, parent.width - 16);
      const maximumHeight = Math.max(0, taskbarTop - gesture.top - 8);
      const minimumWidth = Math.min(330, maximumWidth);
      const minimumHeight = Math.min(250, maximumHeight);
      const nextWidth = Math.max(minimumWidth, Math.min(maximumWidth, gesture.width + event.clientX - gesture.startX));
      const nextHeight = Math.max(minimumHeight, Math.min(maximumHeight, gesture.height + event.clientY - gesture.startY));
      const nextLeft = Math.max(8, Math.min(gesture.left, parent.width - nextWidth - 8));
      gesture.app.style.left = `${nextLeft}px`;
      gesture.app.style.width = `${nextWidth}px`;
      gesture.app.style.height = `${nextHeight}px`;
      updatePhoneAppWindowScale(gesture.app);
    }
  }, true);
  const finishGesture = (event) => {
    const gesture = state.appWindowGesture;
    if (gesture?.pointerId !== event.pointerId) return;
    try { if (gesture.captureTarget.hasPointerCapture(event.pointerId)) gesture.captureTarget.releasePointerCapture(event.pointerId); } catch { /* capture may already have ended */ }
    state.appWindowGesture = null;
    if (state.tutorialMode) requestAnimationFrame(positionTutorialInstructionBar);
  };
  document.addEventListener("pointerup", finishGesture, true);
  document.addEventListener("pointercancel", finishGesture, true);
  document.addEventListener("lostpointercapture", finishGesture, true);
  window.addEventListener("blur", () => { state.appWindowGesture = null; });
  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver((entries) => entries.forEach((entry) => updatePhoneAppWindowScale(entry.target)));
    apps.forEach((app) => observer.observe(app));
  }
  window.addEventListener("resize", () => {
    for (const { id } of Object.values(GAME_APP_WINDOWS)) {
      const app = $(id);
      if (app.classList.contains("hidden") || !app.dataset.windowPlaced) continue;
      const parent = app.parentElement;
      const width = parent.clientWidth;
      const height = parent.clientHeight;
      const taskbar = app.closest(".phone-frame")?.querySelector(".phone-bottom");
      const taskbarTop = taskbar ? Math.max(0, taskbar.offsetTop) : height;
      const minimumWidth = Math.min(300, Math.max(120, width - 16));
      const left = Math.max(8, Math.min(width - minimumWidth - 8, app.offsetLeft));
      const availableWidth = Math.max(160, width - left - 8);
      const top = Math.max(0, Math.min(Math.max(0, taskbarTop - 108), app.offsetTop));
      const appHeight = Math.min(app.offsetHeight, Math.max(0, taskbarTop - top - 8));
      app.style.left = `${left}px`;
      app.style.top = `${top}px`;
      app.style.width = `${Math.min(app.offsetWidth, availableWidth)}px`;
      app.style.height = `${appHeight}px`;
      updatePhoneAppWindowScale(app);
    }
    if (state.tutorialMode) requestAnimationFrame(positionTutorialInstructionBar);
  });
}

function renderPlayersApp() {
  const game = state.game;
  if (!game) return;
  const me = currentPlayer();
  const targets = new Map((me?.role === "mafia" ? game.assassinationTargets || [] : []).map((target) => [target.id, target]));
  const impersonationTargets = new Map((me?.role === "citizen" && me?.jobId === "impersonator" ? game.impersonationTargets || [] : []).map((target) => [target.id, target]));
  const hiddenPlayerLocationIds = state.hiddenPlayerLocationIds instanceof Set ? state.hiddenPlayerLocationIds : new Set();
  const positions = new Map((game.nearbyCoordinates || game.mafiaCoordinates || [])
    .filter((target) => target.id === state.userId || !hiddenPlayerLocationIds.has(target.id))
    .map((target) => [target.id, target]));
  const teleportCooldown = Math.max(0, Math.ceil(((game.teleportClientReadyAt || Date.now()) - Date.now()) / 1000));
  const assassinationCooldown = Math.max(0, Math.ceil(((game.assassinationClientReadyAt || 0) - Date.now()) / 1000));
  const canAssassinate = me?.role === "mafia" && me.alive && !game.ended;
  const listedPlayers = [...game.players].sort((first, second) =>
    Number(positions.get(first.id)?.distance ?? Infinity) - Number(positions.get(second.id)?.distance ?? Infinity));
  const detailMode = Boolean(state.selectedPlayerId && game.players.some((player) => player.id === state.selectedPlayerId));
  const playersToRender = detailMode ? listedPlayers.filter((player) => player.id === state.selectedPlayerId) : listedPlayers;
  $("playersListHeading").textContent = detailMode ? "참가자 상세" : "참가자";
  const playerList = $("gamePlayersAppList");
  const previousScrollTop = detailMode ? state.playerListScrollTop : playerList.scrollTop;
  playerList.innerHTML = listedPlayers.map((player) => {
    if (!playersToRender.some((item) => item.id === player.id)) return "";
    const self = player.id === state.userId;
    const location = positions.get(player.id);
    const hiddenByViewer = !self && hiddenPlayerLocationIds.has(player.id);
    const locationHistory = hiddenByViewer ? [] : player.locationHistory || [];
    const historyRows = [...locationHistory].reverse().map((record) => {
      const time = new Date(record.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      return `<li><time>${esc(time)}</time><span>${esc(record.location)}</span></li>`;
    }).join("");
    const closeEnough = location && location.distance <= 20;
    const eligible = !self && !hiddenByViewer && player.alive && targets.has(player.id) && me?.role === "mafia" && me.alive && !game.ended;
    const canViewHistory = !hiddenByViewer && Boolean(player.locationVisible || location || self || locationHistory.length);
    const historyContents = hiddenByViewer
      ? `<small>\uC774 \uCC38\uAC00\uC790\uC758 \uC704\uCE58\uC640 \uAE30\uB85D\uC744 \uB0B4 \uD654\uBA74\uC5D0\uC11C \uAC00\uB838\uC2B5\uB2C8\uB2E4.</small>`
      : locationHistory.length
        ? `<b>1\uBD84 30\uCD08 \uAC04\uACA9 \uC704\uCE58 \uAE30\uB85D &middot; ${locationHistory.length}\uAC74</b><ol>${historyRows}</ol>`
        : `<small>${canViewHistory ? "\uAC8C\uC784 \uC2DC\uC791 \uD6C4 \uC704\uCE58 \uAE30\uB85D\uC744 \uBAA8\uC73C\uACE0 \uC788\uC2B5\uB2C8\uB2E4." : "\uD604\uC7AC 500m \uBC16\uC774\uB77C \uC704\uCE58\uC640 \uC774\uB825\uC774 \uBE44\uACF5\uAC1C\uC785\uB2C8\uB2E4."}</small>`;
    const historyDetails = `<section class="player-location-history" data-location-history="${esc(player.id)}">${historyContents}</section>`;
    const moveButton = eligible && location
      ? teleportCooldown
      ? `<button class="player-teleport-button" type="button" disabled>쿨타임 ${formatTimer(teleportCooldown)}</button>`
        : `<button class="player-teleport-button" type="button" data-teleport-x="${location.x}" data-teleport-y="${location.y}" ${game.ended ? "disabled" : ""}>이 위치로 순간이동</button>`
      : "";
    const assassinationButton = eligible
      ? `<button class="mafia-assassinate-button" data-assassinate-target="${esc(player.id)}" ${!canAssassinate || assassinationCooldown > 0 || !closeEnough ? "disabled" : ""}>${assassinationCooldown ? `쿨타임 ${formatTimer(assassinationCooldown)}` : closeEnough ? "암살하기" : "20m 밖"}</button>`
      : "";
    const canImpersonate = me?.alive && me?.role === "citizen" && me?.jobId === "impersonator" && !game.ended && impersonationTargets.has(player.id);
    const impersonationButton = canImpersonate
      ? `<button class="player-possess-button" type="button" data-possess-body="${esc(player.id)}">사칭</button>`
      : "";
    const blockButton = self ? "" : `<button class="player-block-button" data-block-user="${esc(player.id)}" ${game.ended ? "disabled" : ""}>${me?.blocks.has(player.id) ? "차단 해제" : "차단"}</button>`;
    const actionButtons = moveButton || assassinationButton || impersonationButton
      ? `<div class="player-app-actions">${moveButton}${assassinationButton}${impersonationButton}</div>`
      : "";
    const blockControl = blockButton ? `<div class="player-app-block-slot">${blockButton}</div>` : "";
    const locationTime = Number(location?.updatedAt) ? new Date(location.updatedAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";
    const riderVehicle = (game.world?.vehicles || []).find((vehicle) => vehicle.playerId === player.id);
    const routeLabel = me?.role === "mafia" && !self && !hiddenByViewer && riderVehicle?.destinationLocation ? ` · 버스 목적지 ${riderVehicle.destinationLocation}` : "";
    const locationLabel = hiddenByViewer ? "지도에서 숨긴 참가자입니다." : (location ? `${location.location || "강남구 위치"} · ${location.live ? "실시간" : `${locationTime} 기록`}${location.live ? ` · ${location.distance}m` : ""}` : self ? "내 현재 위치" : "아직 기록 없음") + routeLabel;
    const locationVisibilityButton = !self
      ? `<button type="button" class="player-location-visibility-button" data-hide-player-location="${esc(player.id)}" aria-pressed="${hiddenByViewer}">${hiddenByViewer ? "지도에 표시" : "지도에서 숨기기"}</button>`
      : "";
    const utilityButtons = locationVisibilityButton
      ? `<div class="player-location-tools">${locationVisibilityButton}</div>`
      : "";
    const playerColor = playerUiColor(player.id, state.room?.members || game.players);
    if (detailMode) return `<button type="button" class="player-detail-back" data-player-list-back>← 참가자 목록</button><article class="game-player-app-row player-detail-card ${player.alive ? "alive" : "dead"}" style="--player-color:${playerColor}">${avatarMarkup(player.nickname, player.avatarUrl, "player-app-avatar")}<div class="player-app-copy"><b>${esc(player.nickname)}${self ? " · 나" : ""}</b><small>${player.alive ? "생존" : "탈락"}</small><small class="player-location-latest">${esc(locationLabel)}</small></div><div class="player-detail-actions">${utilityButtons}${actionButtons}${blockControl}</div>${historyDetails}</article>`;
    const profileActions = actionButtons || utilityButtons ? `<div class="player-list-actions">${actionButtons}${utilityButtons}</div>` : "";
    return `<article class="game-player-app-row ${player.alive ? "alive" : "dead"}" style="--player-color:${playerColor}">${avatarMarkup(player.nickname, player.avatarUrl, "player-app-avatar")}<div class="player-app-copy"><button type="button" class="game-player-name" data-open-player-detail="${esc(player.id)}">${esc(player.nickname)}${self ? " · 나" : ""}</button><small>${player.alive ? "생존" : "탈락"}</small><small class="player-location-latest">${esc(locationLabel)}</small></div>${profileActions}</article>`;
  }).join("");
  if (detailMode) playerList.scrollTop = 0;
  else {
    playerList.scrollTop = Math.min(previousScrollTop, Math.max(0, playerList.scrollHeight - playerList.clientHeight));
    state.playerListScrollTop = playerList.scrollTop;
  }
  const mafiaTargetPanel = $("mafiaTargetPanel");
  const bystanders = me?.role === "mafia" ? game.mafiaBystanders || [] : [];
  mafiaTargetPanel.classList.toggle("hidden", me?.role !== "mafia");
  if (me?.role === "mafia" && bystanders.length) {
    $("mafiaBystanderList").innerHTML = bystanders.map((target) => {
      const closeEnough = Number(target.distance) <= 20;
      const transitPaused = Number(game.world?.transitPausedClientUntil || 0) > Date.now();
      const onRouteToTarget = game.world?.transit?.direction === "route" && game.world.transit.destination
        && Math.hypot(Number(game.world.transit.destination.x) - Number(target.x), Number(game.world.transit.destination.y) - Number(target.y)) <= 3;
      const witnessLabel = target.kind === "blood" ? "혈흔 목격 행인" : "암살 목격 행인";
      const approachButton = closeEnough ? "" : `<button class="secondary-button bystander-approach-button" type="button" data-bystander-approach data-target-x="${Number(target.x)}" data-target-y="${Number(target.y)}" ${!canAssassinate || transitPaused || onRouteToTarget ? "disabled" : ""}>${onRouteToTarget ? "행인 위치로 이동 중" : transitPaused ? "운행 중단" : "버스로 접근"}</button>`;
      return `<article class="mafia-bystander-row"><div><b>${witnessLabel}</b><small>${esc(target.location)} · ${target.distance}m</small></div><div class="player-app-actions">${approachButton}<button class="mafia-assassinate-button" type="button" data-assassinate-target="${esc(target.id)}" ${!canAssassinate || assassinationCooldown > 0 || !closeEnough ? "disabled" : ""}>${assassinationCooldown ? `쿨타임 ${formatTimer(assassinationCooldown)}` : closeEnough ? "암살하기" : "20m 밖"}</button></div></article>`;
    }).join("");
  } else if (me?.role === "mafia") {
    $("mafiaBystanderList").innerHTML = '<p class="map-empty">20m 안에 확인된 목격 행인이 없습니다.</p>';
  } else $("mafiaBystanderList").innerHTML = "";
  $("openBlockedFromPlayers").classList.toggle("hidden", detailMode);
  restoreTutorialTargetHighlight();
}

function voteThreshold() {
  return state.game?.voteQuorum || Math.ceil((state.game?.players.filter((player) => player.alive).length || 0) * 0.4);
}
function ballotChoices(ballot) {
  if (Array.isArray(ballot)) return ballot.filter((choice) => typeof choice === "string");
  if (Array.isArray(ballot?.choices)) return ballot.choices.filter((choice) => typeof choice === "string");
  if (typeof ballot === "string") return [ballot];
  if (typeof ballot?.choice === "string") return Array(Math.max(1, Math.min(3, Number(ballot.weight) || 1))).fill(ballot.choice);
  return [];
}
function ballotDone(ballot) {
  if (typeof ballot?.done === "boolean") return ballot.done;
  return ballotChoices(ballot).length > 0;
}
function ballotTally(ballots, choice) {
  let total = 0;
  for (const ballot of ballots.values()) total += ballotChoices(ballot).filter((selected) => selected === choice).length;
  return total;
}
function ballotDoneCount(vote, eligibleVoters) {
  return eligibleVoters.filter((id) => ballotDone(vote.ballots.get(id))).length;
}

function openVoteDraft() {
  const vote = state.game?.voteState;
  if (!vote || state.game.ended || state.game.phase !== "live" || !currentPlayer()?.alive || vote.status !== "idle" || vote.attemptsUsed >= (vote.maxAttempts || 2)) return;
  vote.status = "draft";
  state.localVoteDraft = { proposerId: state.userId, nominees: [], evidenceText: "" };
  vote.draft = state.localVoteDraft;
  renderVoteApp();
}

function submitVoteProposal() {
  const vote = state.game?.voteState;
  if (!vote || vote.status !== "draft" || state.game.ended) return;
  if (isOnlineRoom()) {
    const nominees = [...document.querySelectorAll('input[name="voteNominee"]:checked')].map((input) => input.value).slice(0, 1);
    if (nominees.length !== 1) { toast("지목 대상을 한 명 선택해 주세요."); return; }
    onlineGameAction("vote.propose", { nominees, evidenceText: $("voteEvidenceText").value.trim().slice(0, 300) });
    return;
  }
  const nominees = [...document.querySelectorAll('input[name="voteNominee"]:checked')].map((input) => input.value).slice(0, 1);
  if (nominees.length !== 1) { toast("지목할 사람을 한 명 선택해 주세요."); return; }
  vote.draft.nominees = nominees;
  vote.draft.evidenceText = $("voteEvidenceText").value.trim().slice(0, 300);
  vote.approvals = new Set([state.userId]);
  vote.status = "proposal";
  renderVoteApp();
}

function beginActiveVote() {
  const game = state.game;
  const vote = game?.voteState;
  if (!vote || vote.status !== "proposal" || vote.approvals.size < voteThreshold()) return;
  vote.status = "active";
  vote.attemptsUsed += 1;
  vote.seconds = 120;
  vote.ballots = new Map();
  vote.eligibleVoterIds = state.game.players.filter((player) => player.alive).map((player) => player.id);
  vote.startedAt = Date.now();
  const voteId = makeId("vote");
  vote.id = voteId;
  game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: "", channel: "general", at: Date.now(), likes: new Set(), voteAnnouncement: true, voteId, countdown: 120 });
  renderLiveChatApp();
  renderVoteApp();
  toast("투표가 시작되었습니다. 제한 시간은 2분입니다.");
}

function approveVoteProposal() {
  const vote = state.game?.voteState;
  if (!vote || vote.status !== "proposal" || vote.approvals.has(state.userId)) return;
  if (isOnlineRoom()) { onlineGameAction("vote.approve"); return; }
  vote.approvals.add(state.userId);
  if (vote.approvals.size >= voteThreshold()) beginActiveVote();
  else renderVoteApp();
}

function cancelVoteProposal() {
  const vote = state.game?.voteState;
  if (!vote || vote.status !== "draft") return;
  if (isOnlineRoom() && vote.status === "draft") { state.localVoteDraft = null; vote.status = "idle"; vote.draft = null; renderVoteApp(); return; }
  vote.status = "idle";
  vote.draft = null;
  state.localVoteDraft = null;
  vote.approvals.clear();
  renderVoteApp();
}

function castVote(playerId) {
  const game = state.game;
  const vote = game?.voteState;
  const me = currentPlayer();
  const existing = vote?.ballots.get(state.userId);
  const choices = ballotChoices(existing);
  const maxBallots = me?.jobId === "politician" ? 2 : 1;
  if (!vote || game.ended || !me?.alive || vote.status !== "active" || ballotDone(existing) || choices.length >= maxBallots || (playerId !== SKIP_BALLOT && (!vote.draft.nominees.includes(playerId) || !findPlayer(playerId)?.alive))) return;
  if (isOnlineRoom()) { onlineGameAction("vote.ballot", { playerId }); return; }
  choices.push(playerId);
  vote.ballots.set(state.userId, { choices, done: me.jobId !== "politician" || choices.length >= maxBallots });
  resolveActiveVote();
  renderVoteApp();
}

function finishVoteBallot() {
  const game = state.game;
  const vote = game?.voteState;
  const me = currentPlayer();
  const existing = vote?.ballots.get(state.userId);
  if (!vote || game.ended || !me?.alive || me.jobId !== "politician" || vote.status !== "active" || ballotDone(existing) || !ballotChoices(existing).length) return;
  if (isOnlineRoom()) { onlineGameAction("vote.finish"); return; }
  vote.ballots.set(state.userId, { choices: ballotChoices(existing), done: true });
  resolveActiveVote();
  renderVoteApp();
}

function resolveActiveVote(force = false) {
  const game = state.game;
  const vote = game?.voteState;
  if (!vote || vote.status !== "active") return;
  const eligibleVoters = (vote.eligibleVoterIds || game.players.filter((player) => player.alive).map((player) => player.id)).filter((id) => findPlayer(id)?.alive);
  const livingCount = game.players.filter((player) => player.alive).length;
  const counts = new Map(vote.draft.nominees.filter((id) => findPlayer(id)?.alive).map((id) => [id, 0]));
  counts.set(SKIP_BALLOT, 0);
  for (const [voterId, ballot] of vote.ballots) {
    if (!eligibleVoters.includes(voterId)) continue;
    for (const candidateId of ballotChoices(ballot)) if (counts.has(candidateId)) counts.set(candidateId, counts.get(candidateId) + 1);
  }
  const skipCount = counts.get(SKIP_BALLOT) || 0;
  const ranked = [...counts.entries()].filter(([id]) => id !== SKIP_BALLOT).sort((a, b) => b[1] - a[1]);
  const selected = ranked[0];
  const topCount = Math.max(0, ...counts.values());
  const tied = topCount > 0 && [...counts.values()].filter((count) => count === topCount).length > 1;
  if (livingCount && skipCount > livingCount / 2) {
    vote.status = "idle";
    vote.draft = null;
    vote.eligibleVoterIds = [];
    vote.lastResult = "생존자 과반이 건너뛰기를 선택했습니다. " + (vote.attemptsUsed < (vote.maxAttempts || 2) ? "재투표할 수 있습니다." : "투표 기회를 모두 사용했습니다.");
    game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: vote.lastResult, channel: "general", at: Date.now(), likes: new Set(), voteResult: true });
    renderLiveChatApp();
    renderVoteApp();
    return;
  }
  if (livingCount && selected?.[1] > livingCount / 2 && !tied) {
    const elected = findPlayer(selected[0]);
    elected.alive = false;
    elected.spectating = true;
    vote.status = "idle";
    vote.draft = null;
    vote.eligibleVoterIds = [];
    vote.lastResult = `${elected.nickname}님이 과반 지목으로 관전 상태가 되었습니다.`;
    game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: vote.lastResult, channel: "general", at: Date.now(), likes: new Set(), voteResult: true });
    renderLiveChatApp();
    renderGame();
    return;
  }
  const doneCount = ballotDoneCount(vote, eligibleVoters);
  if (!force && doneCount < eligibleVoters.length) return;
  const reason = !selected || !selected[1]
    ? "과반 지목이 없어 투표가 무효 처리되었습니다."
    : tied ? "동률로 투표가 스킵되었습니다."
      : "한 사람에게 과반 표가 모이지 않아 투표가 무효 처리되었습니다.";
  vote.status = "idle";
  vote.draft = null;
  vote.eligibleVoterIds = [];
  vote.lastResult = reason + (vote.attemptsUsed < (vote.maxAttempts || 2) ? " 재투표할 수 있습니다." : " 투표 기회를 모두 사용했습니다.");
  game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: vote.lastResult, channel: "general", at: Date.now(), likes: new Set(), voteResult: true });
  renderLiveChatApp();
  renderVoteApp();
}

function messageLength(text) {
  if (typeof Intl.Segmenter === "function") return [...new Intl.Segmenter("ko", { granularity: "grapheme" }).segment(text)].length;
  return Array.from(text).length;
}

function latestGameSystemNotice(game) {
  const messages = [
    ...(game.messages || []),
    ...(game.voteChat || []),
  ].filter((message) => message && (message.system || message.authorId === "system"));
  const normalized = messages.map((message) => ({
    id: message.id || `${message.at || 0}:${message.text || "vote"}`,
    at: Number(message.at || 0),
    text: String(message.text || (message.voteAnnouncement ? "투표가 시작되었습니다." : "")).trim(),
  })).filter((message) => message.text);
  return normalized.sort((first, second) => second.at - first.at)[0] || null;
}

function recommendationTargetSelector(action) {
  const text = String(action || "");
  if (text.includes("\uAD00\uC804")) return "#openChat";
  if (text.includes("\uD22C\uD45C")) return "#openVote";
  if (text.includes("SNS") || text.includes("\uAC8C\uC2DC\uAE00")) return "#openSNS";
  if (text.includes("\uC2DC\uC57C") || text.includes("\uC9C0\uC5ED")) return "#openMap";
  if (text.includes("\uC0AC\uCE6D")) return "#openPlayers";
  if (text.includes("\uC21C\uAC04\uC774\uB3D9")) return "#openPlayers";
  if (text.includes("\uBC84\uC2A4 \uC6B4\uD589")) return "#gameQuickActionButtons [data-game-quick-action='bus-stop']";
  if (text.includes("\uC2DC\uC124 \uC791\uC5C5")) return "#gameActionClocks";
  if (text.includes("\uC774\uB3D9")) return "#openTransport";
  if (text.includes("\uC9C0\uB3C4") || text.includes("\uC704\uCE58")) return "#openPlayers";
  if (text.includes("\uC804\uB825") && text.includes("\uBCF5\uAD6C")) return "#gameQuickActionButtons [data-game-quick-action='power-repair']";
  if (text.includes("\uC804\uB825") && text.includes("\uD574\uD0B9")) return "#gameQuickActionButtons [data-game-quick-action='power-hack']";
  if (text.includes("\uC0C1\uC218\uB3C4")) return "#gameQuickActionButtons [data-game-quick-action='water-shut']";
  if (text.includes("\uD608\uD754") || text.includes("\uD654\uC7A5\uC2E4")) return "#gameQuickActionButtons [data-game-quick-action='restroom-clean']";
  if (text.includes("\uC815\uBE44\uC18C")) return "#openGarageApp";
  if (text.includes("\uC2DD\uB2F9")) return "#openRestaurantApp";
  if (text.includes("\uAD50\uD68C")) return "#openChurchApp";
  if (text.includes("\uBC84\uC2A4") || text.includes("\uB300\uC911\uAD50\uD1B5") || text.includes("\uC774\uB3D9")) return "#openTransport";
  return "#openPlayers";
}

function chooseNextGameRecommendation(actions, avoid = "") {
  let pool = state.gameTaskbarRecommendationPool.filter((action) => actions.includes(action));
  if (!pool.length) {
    state.gameTaskbarCompletedRecommendations = [];
    pool = [...actions];
  }
  const choices = pool.length > 1 ? pool.filter((action) => action !== avoid) : pool;
  return choices[Math.floor(Math.random() * choices.length)] || "";
}

function syncGameRecommendationPool(actions) {
  const valid = new Set(actions);
  if (state.gameActionNavigation?.type === "recommendation" && !valid.has(state.gameActionNavigation.label)) {
    state.gameActionNavigation = null;
  }
  state.gameTaskbarRecommendationPool = state.gameTaskbarRecommendationPool.filter((action) => valid.has(action));
  state.gameTaskbarCompletedRecommendations = state.gameTaskbarCompletedRecommendations.filter((action) => valid.has(action));
  for (const action of actions) {
    if (!state.gameTaskbarCompletedRecommendations.includes(action) && !state.gameTaskbarRecommendationPool.includes(action)) {
      state.gameTaskbarRecommendationPool.push(action);
    }
  }
  if (!valid.has(state.gameTaskbarRecommendation) || state.gameTaskbarCompletedRecommendations.includes(state.gameTaskbarRecommendation)) {
    state.gameTaskbarRecommendation = "";
  }
  if (!state.gameTaskbarQuestEnabled) state.gameTaskbarRecommendation = "";
  else if (!state.gameTaskbarRecommendation) state.gameTaskbarRecommendation = chooseNextGameRecommendation(actions);
}

function completeGameRecommendation(label) {
  if (!label) return;
  const actions = recommendedGameActions(state.game, currentPlayer());
  state.gameTaskbarRecommendationPool = state.gameTaskbarRecommendationPool.filter((action) => action !== label);
  if (!state.gameTaskbarCompletedRecommendations.includes(label)) state.gameTaskbarCompletedRecommendations.push(label);
  state.gameTaskbarRecommendation = chooseNextGameRecommendation(actions, label);
}

function recommendedGameActions(game, me) {
  if (!game || !me || game.ended || game.phase !== "live") return [];
  const now = Date.now();
  const world = game.world || {};
  const facilities = world.facilities || {};
  const position = world.position || { x: 0, y: 0 };
  const distanceTo = (facility) => facility
    ? Math.hypot(Number(position.x) - Number(facility.x), Number(position.y) - Number(facility.y))
    : Infinity;
  const near = (facility) => distanceTo(facility) <= 10;
  const actions = [];
  const add = (label) => { if (!actions.includes(label)) actions.push(label); };
  const task = world.facilityTask || game.facilityTask;
  const waterActive = Boolean(facilities.water?.active || Number(facilities.waterActiveUntil || 0) > now);
  const waterReady = Number(facilities.water?.readyAt || 0) <= now;
  const powerReady = Number(facilities.power?.readyAt || 0) <= now;
  const vote = game.voteState;

  if (!me.alive) {
    if (game.players?.some((player) => player.alive)) add("\uAD00\uC804 \uCC44\uD305\uC744 \uD655\uC778\uD558\uC138\uC694.");
    return actions;
  }
  if (vote?.status === "active") {
    const ballot = vote.ballots?.get?.(me.id);
    const choices = Array.isArray(ballot?.choices) ? ballot.choices : [];
    const maxChoices = me.jobId === "politician" ? 2 : 1;
    const submitted = Boolean(ballot?.done || choices.length >= maxChoices);
    if (!submitted) add("\uD22C\uD45C\uD558\uC138\uC694.");
    else add("\uD22C\uD45C \uACB0\uACFC\uB97C \uD655\uC778\uD558\uC138\uC694.");
    return actions;
  }
  if (me.role === "mafia") {
    if (Number(game.myBloodRisk || 0) > 0) {
      const restroomNearby = (world.restrooms || []).some((restroom) => Number(restroom.distance) <= 10);
      if (waterActive) add("수도 공급이 되돌아오면 혈흔을 세척하세요.");
      else if (task?.action === "restroom.clean") add("혈흔 세척 완료를 기다리세요.");
      else if (task) add("진행 중인 작업이 끝나기를 기다리세요.");
      else if (restroomNearby) add("혈흔을 세척하세요.");
      else add("가까운 화장실로 이동하세요.");
      return actions;
    }
    if (!task && !facilities.power?.active && powerReady) {
      add(near(facilities.power)
        ? "\uC804\uB825 \uC2DC\uC124\uC744 \uD574\uD0B9\uD558\uC138\uC694."
        : "\uC804\uB825 \uC2DC\uC124\uB85C \uC774\uB3D9\uD558\uC138\uC694.");
    }
    if (me.jobId === "power_worker" && (facilities.power?.active || task?.action === "power.hack")) {
      add("\uC6D0\uAC70\uB9AC\uC5D0\uC11C \uC804\uB825\uC744 \uBCF5\uAD6C\uD558\uC138\uC694.");
    }
    if (me.jobId === "agitator" && Number(game.agitatorReadyAt || 0) <= now) {
      add("\uC9C0\uB3C4\uC5D0\uC11C \uC2DC\uC57C\uB97C \uAC15\uD654\uD560 \uC9C0\uC5ED\uC744 \uACE0\uB974\uC138\uC694.");
    }
    if (me.jobId === "social_admin" && game.socialFeed?.length) {
      add(Number(game.socialDeleteReadyAt || 0) <= now
        ? "SNS \uAC8C\uC2DC\uAE00\uC744 \uAC80\uC0C9\uD558\uACE0 \uD544\uC694\uD558\uBA74 \uC0AD\uC81C\uD558\uC138\uC694."
        : "SNS \uAC8C\uC2DC\uAE00\uC744 \uAC80\uC0C9\uD558\uC138\uC694.");
    }
    if (me.jobId === "bus_union" && Number(game.transitStopReadyAt || 0) <= now
      && Number(world.transitPausedUntil || 0) <= now
      && (world.vehicles?.length || 0) > 0) {
      add("\uBC84\uC2A4 \uC6B4\uD589\uC744 \uC911\uB2E8\uD558\uC138\uC694.");
    }
    const coordinates = new Map((game.nearbyCoordinates || []).map((player) => [player.id, player]));
    const closeCitizen = (game.assassinationTargets || []).some((target) => {
      const point = coordinates.get(target.id);
      return point?.alive && Number(point.distance) <= 20;
    });
    const closeWitness = (game.mafiaBystanders || []).some((target) => Number(target.distance) <= 20);
    const teleportReady = Number(game.teleportReadyAt || game.teleportClientReadyAt || 0) <= now;
    const assassinationReady = Number(game.assassinationReadyAt || game.assassinationClientReadyAt || 0) <= now;
    if (closeWitness && assassinationReady) add("\uC778\uADFC \uBAA9\uACA9 \uD589\uC778\uC744 \uC554\uC0B4\uD558\uC138\uC694.");
    else if (closeCitizen && assassinationReady) add("\uAC00\uAE4C\uC6B4 \uC2DC\uBBFC\uC744 \uC554\uC0B4\uD558\uC138\uC694.");
    else if (!closeCitizen && !closeWitness && teleportReady) add("\uC2DC\uBBFC \uC704\uCE58\uB85C \uC21C\uAC04\uC774\uB3D9\uD558\uC138\uC694.");
    if (state.appUnread.social) add("\uC0C8 SNS \uC81C\uBCF4\uB97C \uD655\uC778\uD558\uC138\uC694.");
    add("\uCC38\uAC00\uC790 \uC704\uCE58\uC640 \uAE30\uB85D\uC744 \uD655\uC778\uD558\uC138\uC694.");
  } else {
    const powerRepairNeeded = Boolean(facilities.power?.active || task?.action === "power.hack");
    if (me.jobId === "power_worker" && powerRepairNeeded && (!task || task.action === "power.hack")) {
      add("\uC6D0\uAC70\uB9AC\uC5D0\uC11C \uC804\uB825\uC744 \uBCF5\uAD6C\uD558\uC138\uC694.");
    } else if (!task && powerRepairNeeded) {
      add(near(facilities.power)
        ? "\uC804\uB825 \uC2DC\uC124\uC5D0\uC11C \uC804\uB825\uC744 \uBCF5\uAD6C\uD558\uC138\uC694."
        : "\uC804\uB825 \uC2DC\uC124\uB85C \uC774\uB3D9\uD574 \uBCF5\uAD6C\uD558\uC138\uC694.");
    }
    if (!task && !waterActive && waterReady) {
      add(near(facilities.water)
        ? "\uC0C1\uC218\uB3C4 \uC2DC\uC124\uC5D0\uC11C \uC218\uB3C4\uB97C \uCC28\uB2E8\uD558\uC138\uC694."
        : "\uC0C1\uC218\uB3C4 \uC2DC\uC124\uB85C \uC774\uB3D9\uD558\uC138\uC694.");
    }
    if (me.jobId === "impersonator" && !game.possessedBodyId && game.impersonationTargets?.length) {
      add("\uC0AC\uCE6D\uD560 \uB300\uC0C1\uC744 \uC120\uD0DD\uD558\uC138\uC694.");
    }
    if (me.jobId === "agitator" && Number(game.agitatorReadyAt || 0) <= now) {
      add("\uC9C0\uB3C4\uC5D0\uC11C \uC2DC\uC57C\uB97C \uAC15\uD654\uD560 \uC9C0\uC5ED\uC744 \uACE0\uB974\uC138\uC694.");
    }
    if (me.jobId === "social_admin" && game.socialFeed?.length) {
      add(Number(game.socialDeleteReadyAt || 0) <= now
        ? "SNS \uAC8C\uC2DC\uAE00\uC744 \uAC80\uC0C9\uD558\uACE0 \uD544\uC694\uD558\uBA74 \uC0AD\uC81C\uD558\uC138\uC694."
        : "SNS \uAC8C\uC2DC\uAE00\uC744 \uAC80\uC0C9\uD558\uC138\uC694.");
    }
    if (me.jobId === "bus_union" && Number(game.transitStopReadyAt || 0) <= now
      && Number(world.transitPausedUntil || 0) <= now
      && (world.vehicles?.length || 0) > 0) {
      add("\uBC84\uC2A4 \uC6B4\uD589\uC744 \uC911\uB2E8\uD558\uC138\uC694.");
    }
    for (const [facilityId, label] of [["garage", "\uC815\uBE44\uC18C"], ["restaurant", "\uC2DD\uB2F9"], ["church", "\uAD50\uD68C"]]) {
      if (!task && near(facilities[facilityId])) {
        const action = facilityId === "garage" ? "garage.tire" : facilityId === "restaurant" ? "restaurant.soup" : "church.prayer.hold";
        const puzzle = state.facilityPuzzles?.[facilityId];
        const pending = state.facilityPuzzlePending?.action === action;
        const waitingRefresh = puzzle?.complete && Number(puzzle.refreshAt || 0) > now;
        if (!pending && !waitingRefresh && !(facilityId === "church" && state.prayerLocalHolding)) add(label + "\uC5D0\uC11C \uAC15\uD654\uD558\uC138\uC694.");
      }
    }
    if (state.appUnread.social) add("\uC0C8 SNS \uC81C\uBCF4\uB97C \uD655\uC778\uD558\uC138\uC694.");
    add("\uCC38\uAC00\uC790 \uC704\uCE58\uC640 \uAE30\uB85D\uC744 \uD655\uC778\uD558\uC138\uC694.");
  }

  if (task) add("\uC9C4\uD589 \uC911\uC778 \uC2DC\uC124 \uC791\uC5C5\uC744 \uD655\uC778\uD558\uC138\uC694.");
  if (world.transit?.direction === "route") add("\uB300\uC911\uAD50\uD1B5 \uB3C4\uCC29 \uC2DC\uAC04\uC744 \uD655\uC778\uD558\uC138\uC694.");
  return actions;
}

function gameQuestStep(selector, title, hint, extra = {}) {
  return { selector, title, hint, enteredAt: 0, ...extra };
}

function gameQuestAppStep(view, selector, title, hint) {
  const openers = {
    players: "#openPlayers", map: "#openMap", social: "#openSNS", transport: "#openTransport", chat: "#openMessenger",
    vote: "#openVote", garage: "#openGarageApp", restaurant: "#openRestaurantApp", church: "#openChurchApp",
  };
  if (!appWindowIsOpen(view) && openers[view]) {
    const names = { players: "참가자", map: "지도", social: "SNS", transport: "버스", chat: "채팅", vote: "투표", garage: "정비소", restaurant: "식당", church: "교회" };
    return [gameQuestStep(openers[view], `${names[view]} 앱 열기`, "표시된 앱 아이콘을 누르세요.")];
  }
  if (appWindowIsOpen(view) && state.game?.currentApp !== view) {
    const names = { players: "참가자", map: "지도", social: "SNS", transport: "버스", chat: "채팅", vote: "투표", garage: "정비소", restaurant: "식당", church: "교회" };
    const openers = { players: "#openPlayers", map: "#openMap", social: "#openSNS", transport: "#openTransport", chat: "#openMessenger", vote: "#openVote", garage: "#openGarageApp", restaurant: "#openRestaurantApp", church: "#openChurchApp" };
    return [gameQuestStep(openers[view], `${names[view]} 창 앞으로 가져오기`, "앱 아이콘을 누르세요.")];
  }
  return [];
}

function buildGameRecommendationSteps(label, game, me) {
  const steps = [];
  const world = game?.world || {};
  const facilities = world.facilities || {};
  const position = world.position || { x: 0, y: 0 };
  const near = (facility) => facility && Math.hypot(Number(position.x) - Number(facility.x), Number(position.y) - Number(facility.y)) <= 10;
  const add = (selector, title, hint, extra = {}) => steps.push(gameQuestStep(selector, title, hint, extra));
  const addApp = (view, selector, title, hint, extra = {}) => {
    steps.push(...gameQuestAppStep(view, selector, title, hint));
    add(selector, title, hint, { ...extra, app: view });
  };
  const readApp = (view, selector, title, hint) => {
    steps.push(...gameQuestAppStep(view, selector, title, hint));
    add(selector, title, hint, { app: view });
  };
  const waitForArrival = () => add("#transitArrivalStatus", "\uBAA9\uC801\uC9C0 \uB3C4\uCC29 \uD655\uC778", "\uC0AC\uC6A9\uC790 \uC704\uCE58\uAC00 \uBAA9\uC801\uC9C0 10m \uC548\uC5D0 \uB4E4\uC5B4\uC624\uBA74 \uB2E4\uC74C \uD589\uB3D9\uC744 \uC548\uB0B4\uD569\uB2C8\uB2E4.", { waitFor: "location", app: "transport" });
  const waitForTask = (action, title) => add("#gameActionClocks", `${title} 완료 기다리기`, "작업 시간이 끝나면 다음 행동으로 넘어갑니다.", { waitFor: "task", action });
  const trip = (facilityId, facilityName, actionKey, actionName) => {
    if (near(facilities[facilityId])) {
      add(`#gameQuickActionButtons [data-game-quick-action='${actionKey}']:not(:disabled)`, actionName, "빠른 행동의 표시된 버튼을 누르세요.");
    } else if (world.transit?.direction === "route") waitForArrival();
    else {
      addApp("transport", "#chooseTransitDestination:not(:disabled)", "목적지 선택 열기", `${facilityName} 핀으로 이동합니다.`);
      add("#gangnamMap .map-facility-marker[data-facility-id='" + facilityId + "'][data-transit-destination='true']", `${facilityName} 핀 선택`, "지도에서 시설 핀을 눌러 경로를 정하세요.");
      waitForArrival();
      add(`#gameQuickActionButtons [data-game-quick-action='${actionKey}']:not(:disabled)`, actionName, "도착하면 빠른 행동 버튼이 나타납니다.");
    }
    const action = actionKey === "power-hack" ? "power.hack" : actionKey === "power-repair" ? "power.repair" : "water.shut";
    waitForTask(action, actionName);
  };

  if (label.includes("혈흔 세척 완료를 기다리세요") || label.includes("진행 중인 작업이 끝나기를 기다리세요")) {
    add("#gameActionClocks", "진행 중인 작업 기다리기", "빠른 행동 창의 남은 시간을 확인하세요.", { waitFor: "task", action: "*" });
    return steps;
  }
  if (label.includes("수도 공급이 되돌아오면")) {
    add("#gameActionClocks", "수도 공급 복구 기다리기", "수도가 복구되면 화장실에서 혈흔을 씻으세요.", { waitFor: "water" });
    return steps;
  }
  if (label.includes("투표 제안 결과")) {
    readApp("vote", "#voteAppBody", "투표 제안 결과 확인", "승인 진행 상태를 확인하세요.");
    return steps;
  }
  if (label.includes("투표 제안") || label.includes("제안을 확인")) {
    addApp("vote", "#voteAppBody [data-vote-approve]:not(:disabled)", "투표 제안 확인", "제안 내용을 읽고 승인 버튼을 누르세요.");
    return steps;
  }
  if (label === "투표하세요.") {
    addApp("vote", "#voteAppBody [data-vote-ballot]:not(:disabled)", "투표 대상 선택", "의심하는 참가자 또는 건너뛰기를 고르세요.", { waitFor: "ballot" });
    return steps;
  }
  if (label.includes("투표 결과")) {
    readApp("vote", "#voteAppBody", "투표 결과 확인", "현재 투표 진행 상황과 결과를 확인하세요.");
    return steps;
  }
  if (label.includes("전력 시설로 이동")) {
    trip("power", "전력 관리소", me.role === "mafia" ? "power-hack" : "power-repair", me.role === "mafia" ? "전력 해킹" : "전력 복구");
    return steps;
  }
  if (label.includes("상수도 시설로 이동")) {
    trip("water", "상수도 관리소", "water-shut", "상수도 차단");
    return steps;
  }
  if (label.includes("전력 시설을 해킹")) {
    add("#gameQuickActionButtons [data-game-quick-action='power-hack']:not(:disabled)", "전력 해킹", "빠른 행동의 번개 버튼을 누르세요.");
    waitForTask("power.hack", "전력 해킹");
    return steps;
  }
  if (label.includes("전력 시설에서 전력 복구") || label.includes("원거리에서 전력을 복구")) {
    add("#gameQuickActionButtons [data-game-quick-action='power-repair']:not(:disabled)", "전력 복구", "빠른 행동의 번개 버튼을 누르세요.");
    if (me.jobId !== "power_worker") waitForTask("power.repair", "전력 복구");
    return steps;
  }
  if (label.includes("상수도 시설에서 수도를 차단")) {
    add("#gameQuickActionButtons [data-game-quick-action='water-shut']:not(:disabled)", "상수도 차단", "빠른 행동의 물방울 버튼을 누르세요.");
    waitForTask("water.shut", "상수도 차단");
    return steps;
  }
  if (label.includes("화장실로 이동")) {
    if (world.transit?.direction === "route") waitForArrival();
    else {
      addApp("transport", "#chooseTransitDestination:not(:disabled)", "목적지 선택 열기", "가까운 화장실 핀을 선택합니다.");
      add("#gangnamMap .map-restroom-marker[data-transit-destination='true']", "화장실 핀 선택", "지도에서 화장실 핀을 눌러 경로를 정하세요.");
      waitForArrival();
    }
    add("#gameQuickActionButtons [data-game-quick-action='restroom-clean']:not(:disabled)", "혈흔 세척", "도착하면 화장실 버튼으로 혈흔을 지우세요.", { waitFor: "task", action: "restroom.clean" });
    return steps;
  }
  if (label.includes("혈흔을 지우세요") || label.includes("혈흔을 세척하세요")) {
    add("#gameQuickActionButtons [data-game-quick-action='restroom-clean']:not(:disabled)", "혈흔 세척", "화장실 버튼을 누르고 세척이 끝날 때까지 기다리세요.", { waitFor: "task", action: "restroom.clean" });
    return steps;
  }
  if (label.includes("정비소에서 강화")) {
    addApp("garage", "#garageTirePiece:not(:disabled)", "타이어 교체", "타이어를 표시된 바퀴 자리로 끌어 옮기세요.", { waitForPuzzle: "garage" });
    return steps;
  }
  if (label.includes("식당에서 강화")) {
    addApp("restaurant", "#restaurantSoupClick:not(:disabled)", "순두부찌개 먹기", "그릇이 빌 때까지 국물 버튼을 연속으로 누르세요.", { waitForPuzzle: "restaurant" });
    return steps;
  }
  if (label.includes("교회에서 강화")) {
    addApp("church", "#churchPrayerHand", "십자가 유지", "십자가를 초록 표시까지 끌어 올리고 30초 동안 누르고 계세요.", { waitForPrayer: true });
    return steps;
  }
  if (label.includes("순간이동")) {
    addApp("players", "#gamePlayersAppList [data-teleport-x]:not(:disabled)", "시민 위치 선택", "표시된 시민 위치를 누르면 순간이동합니다.");
    return steps;
  }
  if (label.includes("목격 행인")) {
    addApp("players", "#mafiaBystanderList [data-assassinate-target]:not(:disabled)", "인근 목격 행인 암살", "현장이나 혈흔을 본 행인을 선택해 제보를 막으세요.");
    return steps;
  }
  if (label.includes("암살")) {
    addApp("players", "#gamePlayersAppList [data-assassinate-target]:not(:disabled), #mafiaBystanderList [data-assassinate-target]:not(:disabled)", "암살 대상 선택", "20m 안의 대상에서 암살 버튼을 누르세요.");
    return steps;
  }
  if (label.includes("사칭할 대상")) {
    addApp("players", "#gamePlayersAppList [data-possess-body]:not(:disabled)", "사칭 대상 선택", "생존한 시민의 몸을 선택하세요.");
    return steps;
  }
  if (label.includes("지역 시야") || label.includes("시야를 강화")) {
    addApp("map", "#gangnamMap [data-map-region-x]", "강화할 지역 선택", "지도에서 지역을 고른 뒤 적용 버튼을 누르세요.");
    add("#activateAgitatorBoost:not(:disabled)", "지역 시야 강화 적용", "선택한 지역에 시야 강화 효과를 적용하세요.");
    return steps;
  }
  if (label.includes("버스 운행을 중단")) {
    add("#gameQuickActionButtons [data-game-quick-action='bus-stop']:not(:disabled)", "버스 운행 중단", "빠른 행동의 버스 버튼을 누르세요.");
    return steps;
  }
  if (label.includes("SNS 검색") || label.includes("목격 글") || label.includes("SNS 제보")) {
    if (label.includes("삭제")) {
      addApp("social", "#socialSearchInput", "목격 글 검색", "검색어를 입력해 확인할 글을 찾으세요.", { waitForInput: true });
      add("#socialFeed [data-delete-social-post]:not(:disabled)", "목격 글 삭제", "필요한 글의 삭제 버튼을 누르세요.");
    } else readApp("social", "#socialFeed", "새 제보 확인", "새 목격 글의 내용과 위치를 확인하세요.");
    return steps;
  }
  if (label.includes("버스 도착까지") || label.includes("대중교통 도착 시간")) {
    addApp("transport", "#transitArrivalStatus", "도착 시간 확인", "목적지와 남은 시간을 확인하세요.");
    return steps;
  }
  if (label.includes("지도") || label.includes("시야") || label.includes("위치")) {
    readApp("players", "#gamePlayersAppList", "참가자 위치 확인", "위치 기록과 주변 참가자를 확인하세요.");
    return steps;
  }
  if (label.includes("관전 채팅")) {
    readApp("chat", "#chatApp", "관전자 채팅 확인", "관전자끼리 나눈 대화를 확인하세요.");
    return steps;
  }
  const fallback = recommendationTargetSelector(label);
  const view = fallback.includes("openSNS") ? "social" : fallback.includes("openVote") ? "vote" : fallback.includes("openMap") ? "map" : fallback.includes("openTransport") ? "transport" : "players";
  const target = fallback.startsWith("#open") ? (view === "social" ? "#socialFeed" : view === "vote" ? "#voteAppBody" : view === "map" ? "#gangnamMap" : view === "transport" ? "#transitArrivalStatus" : "#gamePlayersAppList") : fallback;
  addApp(view, target, label, "표시된 버튼을 누르면 이 행동을 확인할 수 있습니다.");
  return steps;
}

function startGameRecommendation(label) {
  if (!label || !state.game || state.game.ended || state.tutorialMode) return;
  const steps = buildGameRecommendationSteps(label, state.game, currentPlayer());
  if (!steps.length) return;
  state.gameTaskbarRecommendation = label;
  steps[0].enteredAt = Date.now();
  state.gameActionNavigation = { type: "recommendation", event: false, label, steps, index: 0, selector: steps[0].selector };
  refreshActionNavigation();
  renderGameQuestCard();
}

function finishGameRecommendation(navigation = state.gameActionNavigation) {
  if (!navigation || navigation.type !== "recommendation" || state.gameActionNavigation !== navigation) return;
  const label = navigation.label;
  state.gameActionNavigation = null;
  completeGameRecommendation(label);
  renderGameTaskbarNotice(state.game, currentPlayer());
}

function advanceGameRecommendationStep(navigation = state.gameActionNavigation) {
  if (!navigation || navigation.type !== "recommendation" || state.gameActionNavigation !== navigation) return;
  navigation.index += 1;
  if (navigation.index >= navigation.steps.length) {
    finishGameRecommendation(navigation);
    return;
  }
  navigation.steps[navigation.index].enteredAt = Date.now();
  navigation.selector = navigation.steps[navigation.index].selector;
  refreshActionNavigation();
  renderGameQuestCard();
}

function updateGameRecommendationProgress(game, me) {
  const navigation = state.gameActionNavigation;
  if (!navigation) return;
  if (navigation.type === "vote" && navigation.event) {
    const ballot = game?.voteState?.ballots?.get?.(me?.id);
    if (game?.voteState?.status !== "active" || ballotDone(ballot)) state.gameActionNavigation = null;
    return;
  }
  if (navigation.type !== "recommendation") return;
  const step = navigation.steps[navigation.index];
  if (!step) return;
  const world = game?.world || {};
  if (step.waitFor === "location") {
    if (world.transit?.direction === "route" && world.transit.destination) {
      const currentTarget = step.destination;
      if (!currentTarget || Math.hypot(Number(currentTarget.x) - Number(world.transit.destination.x), Number(currentTarget.y) - Number(world.transit.destination.y)) > 1) step.destination = { ...world.transit.destination };
    }
    const destination = step.destination || (world.transit?.direction === "route" ? world.transit.destination : null);
    const position = world.position || me?.position;
    if (destination && position && Math.hypot(Number(position.x) - Number(destination.x), Number(position.y) - Number(destination.y)) <= 10) {
      renderGameActionPanel();
      advanceGameRecommendationStep(navigation);
    }
  } else if (step.waitFor === "task") {
    const task = world.facilityTask || game.facilityTask;
    if (task && (step.action === "*" || task.action === step.action)) step.observed = true;
    else if (step.observed) advanceGameRecommendationStep(navigation);
  } else if (step.waitFor === "ballot") {
    const ballot = game.voteState?.ballots?.get?.(me?.id);
    if (ballotChoices(ballot).length) step.observed = true;
    if (step.observed && ballotDone(ballot)) finishGameRecommendation(navigation);
  } else if (step.waitForPuzzle && state.facilityPuzzles?.[step.waitForPuzzle]?.complete) {
    finishGameRecommendation(navigation);
  } else if (step.waitForPrayer && state.prayerLocalHolding && Date.now() - Number(state.prayerLocalHeldAt || 0) >= 30_000) {
    finishGameRecommendation(navigation);
  } else if (step.waitForInput) {
    const input = document.querySelector(step.selector);
    if (input && input.value.trim() && Date.now() > Number(step.enteredAt || 0)) advanceGameRecommendationStep(navigation);
  } else if (step.waitFor === "water") {
    const active = Boolean(world.facilities?.water?.active || Number(world.facilities?.waterActiveUntil || 0) > Date.now());
    if (!active) advanceGameRecommendationStep(navigation);
  }
}

function renderGameQuestCard() {
  const card = $("gameQuestCard");
  if (!card) return;
  card.classList.toggle("hidden", Boolean(state.tutorialMode || state.game?.ended));
  if (state.tutorialMode || state.game?.ended) return;
  $("gameQuestTime").textContent = formatTimer(state.game?.seconds || 0);
  const navigation = state.gameActionNavigation;
  const title = $("gameQuestTitle");
  const stepText = $("gameQuestStep");
  const progress = $("gameQuestProgress");
  if (navigation?.event) {
    card.classList.add("is-event");
    title.textContent = actionNavigationLabel();
    const eventStep = navigation.steps?.[navigation.index];
    stepText.textContent = `${eventStep?.title || "표시된 행동"} · ${eventStep?.hint || "현재 단계에서 필요한 버튼입니다."}`;
    progress.textContent = "긴급";
  } else if (navigation?.type === "recommendation") {
    card.classList.remove("is-event");
    const step = navigation.steps[navigation.index];
    title.textContent = step?.title || navigation.label;
    stepText.textContent = step?.hint || "아래 실행 버튼을 누르면 필요한 앱을 엽니다.";
    progress.textContent = `${navigation.index + 1} / ${navigation.steps.length}`;
  } else {
    card.classList.remove("is-event");
    title.textContent = state.gameTaskbarQuestEnabled
      ? state.gameTaskbarRecommendation || "지금 할 수 있는 행동이 없습니다"
      : "추천 행동 없음";
    stepText.textContent = state.gameTaskbarQuestEnabled
      ? "현재 상황에 맞는 행동을 선택해 시작하세요."
      : "추천 행동 안내를 끈 상태입니다. 필요하면 다시 선택하세요.";
    progress.textContent = state.gameTaskbarQuestEnabled ? "대기" : "꺼짐";
  }
  const choose = $("gameQuestChooseButton");
  if (choose) choose.textContent = navigation ? "실행" : "행동 선택";
}

function updateRelevantAppIcons() {
  const navigation = state.gameActionNavigation;
  const step = navigation?.steps?.[navigation.index];
  const selector = String(navigation?.selector || step?.selector || "");
  const selectorView = selector.includes("openPlayers") || selector.includes("gamePlayersAppList") ? "players"
    : selector.includes("openMap") || selector.includes("gangnamMap") ? "map"
      : selector.includes("openSNS") || selector.includes("socialFeed") ? "social"
        : selector.includes("openTransport") || selector.includes("transit") || selector.includes("chooseTransitDestination") ? "transport"
          : selector.includes("openVote") || selector.includes("voteAppBody") ? "vote"
            : selector.includes("openMessenger") ? "chat" : "";
  const currentView = state.game?.currentApp && state.game.currentApp !== "home" ? state.game.currentApp : "";
  const fallbackView = state.game?.voteState?.status === "active" ? "vote" : currentView || (currentPlayer()?.role === "mafia" ? "players" : "map");
  const relevant = step?.app || selectorView || currentView || fallbackView;
  document.querySelectorAll("#phoneHome .phone-app-grid [data-game-app]").forEach((button) => {
    const active = button.dataset.gameApp === relevant || button.dataset.gameApp === state.game?.currentApp;
    button.classList.toggle("is-relevant", active);
    button.classList.toggle("is-dimmed", !active);
  });
}

function executeGameQuestCardAction() {
  const navigation = state.gameActionNavigation;
  if (!navigation || navigation.type !== "recommendation" && !navigation.event) {
    openGameActionPicker();
    return;
  }
  const step = navigation.steps?.[navigation.index];
  const view = step?.app;
  if (view && !appWindowIsOpen(view)) {
    const opener = ({ players: "openPlayers", map: "openMap", social: "openSNS", transport: "openTransport", chat: "openMessenger", vote: "openVote", garage: "openGarageApp", restaurant: "openRestaurantApp", church: "openChurchApp" })[view];
    if (opener) $(opener)?.click();
    return;
  }
  let target = null;
  try { target = document.querySelector(navigation.selector || step?.selector || ""); } catch { target = null; }
  if (target && !target.disabled) target.click();
  else if (view) {
    const opener = ({ players: "openPlayers", map: "openMap", social: "openSNS", transport: "openTransport", chat: "openMessenger", vote: "openVote", garage: "openGarageApp", restaurant: "openRestaurantApp", church: "openChurchApp" })[view];
    if (opener) $(opener)?.click();
  } else openGameActionPicker();
}

function currentTutorialChapterRange() {
  const topic = TUTORIAL_CHAPTERS[state.tutorialChapterIndex];
  const first = TUTORIAL_STEPS.findIndex((step) => step.topic === topic);
  const next = TUTORIAL_STEPS.findIndex((step, index) => index > first && step.topic !== topic);
  return { first, end: next < 0 ? TUTORIAL_STEPS.length : next };
}

function tutorialActionStepIndices(first, end) {
  const indices = [];
  for (let index = first; index < end; index += 1) {
    const step = TUTORIAL_STEPS[index];
    if (step.waitForArrival || (step.waitForTask && step.target?.includes("#gameActionClocks"))) continue;
    indices.push(index);
  }
  return indices.length ? indices : [first];
}

function renderGameActionPicker() {
  const list = $("gameActionPickerList");
  if (!list) return;
  const tutorial = state.tutorialMode;
  $("gameActionPickerTitle").textContent = tutorial ? "\uD29C\uD1A0\uB9AC\uD589\uB3D9 \uBAA9\uB85D" : "\uCD94\uCC9C \uD589\uB3D9";
  $("gameActionPickerHint").textContent = tutorial
    ? "\uD589\uB3D9\uC744 \uACE0\uB974\uBA74 \uD574\uB2F9 \uBC84\uD2BC\uC73C\uB85C \uC548\uB0B4\uD569\uB2C8\uB2E4. \uC870\uC791\uC740 \uC81C\uD55C\uD558\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4."
    : "\uC6D0\uD558\uB294 \uD589\uB3D9\uC744 \uACE0\uB974\uBA74 \uD544\uC694\uD55C \uC571\uACFC \uBC84\uD2BC\uC744 \uC54C\uB824\uC90D\uB2C8\uB2E4.";
  if (tutorial) {
    const { first, end } = currentTutorialChapterRange();
    list.innerHTML = tutorialActionStepIndices(first, end).map((index) => {
      const step = TUTORIAL_STEPS[index];
      return `<button type="button" class="game-action-choice" data-tutorial-action-step="${index}"><b>${esc(step.situation)}</b><small>${esc(step.text)}</small></button>`;
    }).join("");
    return;
  }
  const rows = recommendedGameActions(state.game, currentPlayer()).map((label) => ({
    label, selector: recommendationTargetSelector(label), urgent: false,
    recommended: label === state.gameTaskbarRecommendation,
  }));
  rows.unshift({ label: "추천 행동 없음", selector: "", urgent: false, recommended: !state.gameTaskbarQuestEnabled, none: true });
  if (state.gameActionNavigation?.event) rows.unshift({ label: actionNavigationLabel(), selector: state.gameActionNavigation.selector || "#openPlayers", urgent: true });
  list.innerHTML = rows.length ? rows.map((row, index) => {
    const classes = "game-action-choice" + (row.urgent ? " urgent" : "") + (row.recommended ? " recommended" : "") + (row.none ? " no-quest-choice" : "");
    const hint = row.urgent ? "\uC774\uBCA4\uD2B8 \uD6C4 \uC6B0\uC120 \uC218\uD589"
      : row.recommended ? "\uD604\uC7AC \uCD94\uCC9C \u00B7 \uB2E4\uB978 \uD589\uB3D9\uB3C4 \uC120\uD0DD \uAC00\uB2A5"
        : "\uD604\uC7AC \uC0C1\uD669\uC5D0 \uAC00\uB2A5\uD55C \uD589\uB3D9";
    return "<button type=\"button\" class=\"" + classes + "\" data-game-action-index=\"" + index + "\" data-game-action-selector=\"" + esc(row.selector) + "\"" + (row.none ? " data-game-quest-none=\"true\"" : "") + "><b>" + esc(row.label) + "</b><small>" + (row.none ? "\uC0C1\uD669 \uC54C\uB9BC\uACFC \uAE34\uAE09 \uC548\uB0B4\uB294 \uC720\uC9C0\uB429\uB2C8\uB2E4." : hint) + "</small></button>";
  }).join("") : "<p class=\"game-action-empty\">\uD604\uC7AC \uC120\uD0DD\uD560 \uC218 \uC788\uB294 \uD589\uB3D9\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.</p>";
}

function openGameActionPicker() {
  const picker = $("gameActionPicker");
  if (!picker || state.screen !== "gameScreen" || !state.game || state.game.ended) return;
  state.gameActionPickerOpen = true;
  renderGameActionPicker();
  picker.classList.remove("hidden");
  $("gameTaskbarNotice")?.setAttribute("aria-expanded", "true");
  $("gameTaskbarNotice")?.setAttribute("aria-label", "할 일 목록 닫기");
  picker.querySelector("[data-tutorial-action-step], [data-game-action-index]")?.focus();
}

function closeGameActionPicker() {
  state.gameActionPickerOpen = false;
  $("gameActionPicker")?.classList.add("hidden");
  $("gameTaskbarNotice")?.setAttribute("aria-expanded", "false");
  $("gameTaskbarNotice")?.setAttribute("aria-label", "할 일 목록 열기");
}

function actionNavigationLabel() {
  const navigation = state.gameActionNavigation;
  if (!navigation) return "";
  if (navigation.type === "assassination") return navigation.steps?.[navigation.index]?.title || "\uC0AC\uAC74 \uC815\uBCF4\uB97C \uD655\uC778\uD558\uC138\uC694";
  if (navigation.type === "vote") return navigation.steps?.[navigation.index]?.title || "\uD22C\uD45C \uC911: \uD22C\uD45C\uD558\uC138\uC694";
  if (navigation.type === "power") {
    if (navigation.stage === "route") return "\uC804\uB825 \uBCF5\uAD6C\uD558\uAE30: \uC9C0\uB3C4\uC5D0\uC11C \uAD00\uB9AC\uC18C\uB97C \uBAA9\uC801\uC9C0\uB85C \uACE0\uB974\uC138\uC694";
    if (navigation.stage === "pin") return "\uC804\uB825 \uBCF5\uAD6C\uD558\uAE30: \uC804\uB825 \uAD00\uB9AC\uC18C \uD551\uC744 \uB204\uB974\uC138\uC694";
    if (navigation.stage === "await") return "\uC804\uB825 \uAD00\uB9AC\uC18C\uB85C \uC774\uB3D9 \uC911. \uB3C4\uCC29\uD558\uBA74 \uBCF5\uAD6C\uD558\uC138\uC694";
    if (navigation.stage === "repair") return "\uC804\uB825 \uBCF5\uAD6C\uD558\uAE30";
    return "\uC804\uB825 \uBCF5\uAD6C\uD558\uAE30: \uC804\uB825 \uAD00\uB9AC\uC18C\uB85C \uC774\uB3D9\uD558\uC138\uC694";
  }
  return navigation.label || "\uCD94\uCC9C \uD589\uB3D9";
}

function setEventNavigation(type, key) {
  if (type === "power" && currentPlayer()?.role !== "citizen") return;
  if (type === "assassination") {
    const steps = [
      ...gameQuestAppStep("social", "#socialFeed", "SNS 제보 확인", "사건 시간과 위치를 읽으세요."),
      gameQuestStep("#socialFeed", "SNS 제보 확인", "사건 시간과 위치를 읽으세요."),
      ...gameQuestAppStep("map", "#gangnamMap", "지도에서 위치 대조", "SNS 제보 위치와 플레이어 기록을 비교하세요."),
      gameQuestStep("#gangnamMap", "지도에서 위치 대조", "SNS 제보 위치와 플레이어 기록을 비교하세요."),
    ];
    state.gameActionNavigation = { type, event: true, key, index: 0, steps, selector: steps[0]?.selector || "#socialFeed" };
  }
  else if (type === "vote") {
    const game = state.game;
    const me = currentPlayer();
    const vote = game?.voteState;
    const ownBallot = vote?.ballots?.get?.(me?.id);
    if (vote?.status !== "active" || !me?.alive || ballotDone(ownBallot)) return;
    const selector = "#voteAppBody [data-vote-ballot]:not(:disabled)";
    const steps = gameQuestAppStep("vote", selector, "투표 대상 선택", "생존자 한 명을 지목하거나 투표를 건너뛰세요.");
    steps.push(gameQuestStep(selector, "투표 대상 선택", "생존자 한 명을 지목하거나 투표를 건너뛰세요.", { waitForBallot: true }));
    state.gameActionNavigation = { type, event: true, key, index: 0, steps, selector: steps[0]?.selector || selector };
  }
  else if (type === "power") state.gameActionNavigation = { type, event: true, key, stage: "start" };
  refreshActionNavigation();
}

function detectGameNavigationEvents(game, me) {
  if (!game || !me) return;
  const matchKey = Number(game.startedAt || game.liveStartedAt || 0);
  if (matchKey && state.gameTaskbarMatchKey !== matchKey) {
    state.gameTaskbarMatchKey = matchKey;
    state.gameTaskbarRecommendation = "";
    state.gameTaskbarQuestEnabled = true;
    state.gameTaskbarRecommendationUntil = 0;
    state.gameTaskbarRecommendationPool = [];
    state.gameTaskbarCompletedRecommendations = [];
    state.gameActionNavigation = null;
    state.lastSystemGuideEventId = "";
    state.lastObservedPowerActive = null;
    state.lastObservedPowerTaskKey = "";
    state.lastObservedVoteGuideKey = "";
  }
  const notice = latestGameSystemNotice(game);
  if (notice && notice.id !== state.lastSystemGuideEventId) {
    state.lastSystemGuideEventId = notice.id;
    const text = notice.text;
    if (text.includes("\uC554\uC0B4") || text.includes("\uC0AC\uB9DD")) setEventNavigation("assassination", notice.id);
    else if (text.includes("\uC804\uB825") && (text.includes("\uD574\uD0B9") || text.includes("\uC815\uC804"))) setEventNavigation("power", notice.id);
  }
  const powerTask = game.world?.facilityTask || game.facilityTask;
  const powerTaskKey = powerTask?.action === "power.hack" ? `${powerTask.actorId || "mafia"}:${powerTask.completesAt || "pending"}` : "";
  if (powerTaskKey && powerTaskKey !== state.lastObservedPowerTaskKey) setEventNavigation("power", `${matchKey}:power-task:${powerTaskKey}`);
  if (!powerTaskKey && !game.world?.facilities?.power?.active) state.lastObservedPowerTaskKey = "";
  else if (powerTaskKey) state.lastObservedPowerTaskKey = powerTaskKey;
  const powerActive = Boolean(game.world?.facilities?.power?.active);
  if (state.lastObservedPowerActive === null) {
    state.lastObservedPowerActive = powerActive;
    if (powerActive) setEventNavigation("power", `${matchKey}:power-active`);
  }
  else if (!state.lastObservedPowerActive && powerActive && !state.lastObservedPowerTaskKey) setEventNavigation("power", `${matchKey}:power:${Date.now()}`);
  state.lastObservedPowerActive = powerActive;
  const vote = game.voteState;
  const voteStatus = vote?.status;
  const voteKey = voteStatus === "active" && me.alive && !ballotDone(vote.ballots?.get?.(me.id))
    ? `${vote.id || vote.startedAt || voteStatus}:active`
    : "";
  if (!voteKey && state.gameActionNavigation?.type === "vote") state.gameActionNavigation = null;
  if (voteKey && voteKey !== state.lastObservedVoteGuideKey) {
    state.lastObservedVoteGuideKey = voteKey;
    setEventNavigation("vote", voteKey);
  }
}

function refreshActionNavigation() {
  document.querySelectorAll(".event-navigation-target, .recommended-navigation-target").forEach((element) => element.classList.remove("event-navigation-target", "recommended-navigation-target"));
  const notice = $("gameTaskbarNotice");
  notice?.classList.toggle("tutorial-launch-target", Boolean(state.tutorialMode && state.tutorialNoticeNeedsClick));
  const navigation = state.gameActionNavigation;
  if (!navigation) return;
  let selector = navigation.selector;
  if (navigation.type === "assassination") selector = navigation.steps[navigation.index]?.selector || navigation.steps[navigation.index] || "";
  if (navigation.type === "recommendation") {
    const step = navigation.steps[navigation.index];
    selector = step?.selector || "";
    if (step?.app) {
      const gate = gameQuestAppStep(step.app, selector, step.title, step.hint)[0];
      if (gate) selector = gate.selector;
    }
  }
  if (navigation.type === "vote") selector = navigation.steps[navigation.index]?.selector || "";
  if (navigation.type === "power") {
    if (currentPlayer()?.role !== "citizen" || !currentPlayer()?.alive) {
      state.gameActionNavigation = null;
      notice?.classList.remove("event-navigation-target");
      return;
    }
    const repairButton = $("gameQuickActionButtons")?.querySelector("[data-game-quick-action='power-repair']");
    if (repairButton) {
      navigation.stage = "repair";
      selector = "#gameQuickActionButtons [data-game-quick-action='power-repair']";
    } else if (state.game?.world?.transit?.direction === "route") {
      navigation.stage = "await";
      selector = "#transitArrivalStatus";
    } else if (navigation.stage === "route") selector = "#chooseTransitDestination";
    else if (navigation.stage === "pin") selector = "#gangnamMap .map-facility-marker[data-facility-id='power']";
    else if (navigation.stage === "await") selector = "#openTransport";
    else {
      const openStep = gameQuestAppStep("transport", "#chooseTransitDestination", "목적지 선택 열기", "전력 관리소 핀으로 이동합니다.")[0];
      if (openStep) selector = openStep.selector;
      else { navigation.stage = "route"; selector = "#chooseTransitDestination"; }
    }
  }
  navigation.selector = selector;
  if (!selector) return;
  if (selector.includes("gameQuickActionButtons") && !state.quickActionsOpen) setQuickActionsOpen(true);
  let target = null;
  try { target = document.querySelector(selector); } catch { target = null; }
  if (!target && navigation.type === "recommendation") {
    const fallback = navigation.steps[navigation.index]?.fallbackSelector;
    if (fallback) {
      try { target = document.querySelector(fallback); } catch { target = null; }
    }
  }
  // The central task card is the sole action guide. Keep tutorial highlights,
  // but do not paint a second navigation outline over ordinary game controls.
}

function advanceActionNavigationFromClick(target) {
  const navigation = state.gameActionNavigation;
  if (!navigation || !target?.closest || !navigation.selector) return;
  let matched = false;
  try { matched = Boolean(target.closest(navigation.selector)); } catch { matched = false; }
  if (!matched) return;
  if (navigation.type === "recommendation") {
    const step = navigation.steps[navigation.index];
    if (!step || step.waitFor || step.waitForPuzzle || step.waitForPrayer || step.waitForInput) return;
    if (step.app && gameQuestAppStep(step.app, step.selector, step.title, step.hint).length) return;
    const expectedNavigation = navigation;
    const expectedIndex = navigation.index;
    setTimeout(() => {
      if (state.gameActionNavigation !== expectedNavigation || expectedNavigation.index !== expectedIndex) return;
      advanceGameRecommendationStep(expectedNavigation);
      renderGameTaskbarNotice(state.game, currentPlayer());
    }, 0);
    return;
  }
  if (navigation.type === "vote") {
    const step = navigation.steps[navigation.index];
    if (step?.waitForBallot) return;
    navigation.index += 1;
    if (navigation.index >= navigation.steps.length) state.gameActionNavigation = null;
  } else if (navigation.type === "assassination") {
    navigation.index += 1;
    if (navigation.index >= navigation.steps.length) state.gameActionNavigation = null;
  } else if (navigation.type === "power") {
    if (navigation.stage === "start") navigation.stage = "route";
    else if (navigation.stage === "route") navigation.stage = "pin";
    else if (navigation.stage === "pin") navigation.stage = "await";
    else if (navigation.stage === "repair") state.gameActionNavigation = null;
  } else {
    if (navigation.type === "recommendation") completeGameRecommendation(navigation.label);
    state.gameActionNavigation = null;
  }
  setTimeout(() => {
    renderGameTaskbarNotice(state.game, currentPlayer());
    refreshActionNavigation();
  }, 0);
}

function renderGameControlModeToggle(game, me) {
  const toggle = $("gameControlModeToggle");
  const appName = $("phoneAppName");
  const available = Boolean(toggle && game && me && state.room?.online && !game.ended && !state.tutorialMode);
  toggle?.classList.toggle("hidden", !available);
  appName?.classList.toggle("hidden", available);
  if (!available) return;
  const beginner = me.controlMode !== "manual";
  toggle.classList.toggle("is-beginner", beginner);
  toggle.classList.toggle("is-manual", !beginner);
  toggle.setAttribute("aria-pressed", String(beginner));
  toggle.setAttribute("aria-label", `AUTO 모드 ${beginner ? "켜짐" : "꺼짐"}`);
  toggle.innerHTML = `<span class="mode-button-label">AUTO 모드</span><span class="mode-button-state ${beginner ? "is-on" : "is-off"}">${beginner ? "켜짐" : "꺼짐"}</span>`;
  toggle.title = beginner
    ? `켜짐 · 채팅을 제외한 게임 조작을 AI가 대신합니다. 현재: ${me.assistantStatus || "상황을 살피는 중"}`
    : "꺼짐 · 게임 조작을 직접 합니다. 누르면 AUTO 모드를 켭니다.";
}

function renderGameTaskbarNotice(game, me) {
  renderGameControlModeToggle(game, me);
  const notice = $("gameTaskbarNotice");
  if (!notice) return;
  if (!game || !me) {
    notice.classList.remove("is-beginner", "is-manual");
    notice.removeAttribute("aria-pressed");
    notice.textContent = "\uAC8C\uC784 \uC548\uB0B4\uB97C \uD655\uC778\uD558\uB824\uBA74 \uB204\uB974\uC138\uC694";
    refreshActionNavigation();
    return;
  }
  if (state.tutorialMode) {
    notice.classList.remove("is-beginner", "is-manual");
    notice.removeAttribute("aria-pressed");
    const step = TUTORIAL_STEPS[state.tutorialStepIndex];
    notice.textContent = step ? "튜토리얼 진행 중" : "튜토리얼 챕터 완료";
    state.gameActionNavigation = null;
    document.querySelectorAll(".event-navigation-target, .recommended-navigation-target").forEach((element) => element.classList.remove("event-navigation-target", "recommended-navigation-target"));
    refreshActionNavigation();
    renderGameQuestCard();
    return;
  }
  const assisted = me.controlMode !== "manual" && Boolean(state.room?.online) && !game.ended;
  if (!assisted) detectGameNavigationEvents(game, me);
  else {
    state.gameActionNavigation = null;
    document.querySelectorAll(".event-navigation-target, .recommended-navigation-target").forEach((element) => element.classList.remove("event-navigation-target", "recommended-navigation-target"));
  }
  const now = Date.now();
  const systemNotice = latestGameSystemNotice(game);
  const actions = recommendedGameActions(game, me);
  syncGameRecommendationPool(actions);
  updateGameRecommendationProgress(game, me);
  if (!state.gameActionNavigation?.event && !state.tutorialMode && !state.gameActionNavigation?.type && state.gameTaskbarRecommendation) {
    startGameRecommendation(state.gameTaskbarRecommendation);
  }
  let taskbarMessage = "";
  if (state.gameActionNavigation?.event) taskbarMessage = `\uAE34\uAE09 \uD589\uB3D9 \u00B7 ${actionNavigationLabel()}`;
  else if (state.tutorialMode && state.tutorialStepIndex >= 0 && state.tutorialStepIndex < state.tutorialEndIndex) {
    const step = TUTORIAL_STEPS[state.tutorialStepIndex];
    taskbarMessage = `\uCD94\uCC9C \uD589\uB3D9 \u00B7 ${step?.situation || "\uD589\uB3D9 \uBAA9\uB85D\uC744 \uC5EC\uC138\uC694"}`;
  } else if (state.gameActionNavigation?.type === "recommendation") {
    const step = state.gameActionNavigation.steps[state.gameActionNavigation.index];
    taskbarMessage = `추천 행동 ${state.gameActionNavigation.index + 1}/${state.gameActionNavigation.steps.length} · ${step?.title || state.gameTaskbarRecommendation} · 눌러서 변경`;
  } else if (systemNotice && now - systemNotice.at < 90_000) taskbarMessage = `\uC54C\uB9BC \u00B7 ${systemNotice.text}`;
  else if (!state.gameTaskbarQuestEnabled) taskbarMessage = "\uCD94\uCC9C \uD589\uB3D9 \uC5C6\uC74C \u00B7 \uC0C1\uD669 \uC54C\uB9BC\uB294 \uC720\uC9C0\uB429\uB2C8\uB2E4.";
  else if (me.role === "mafia" && game.myBloodRisk > 0) taskbarMessage = "\uCD94\uCC9C \uD589\uB3D9 \u00B7 " + state.gameTaskbarRecommendation;
  else taskbarMessage = "\uCD94\uCC9C \uD589\uB3D9 \u00B7 " + (state.gameTaskbarRecommendation || "\uD604\uC7AC \uD560 \uC218 \uC788\uB294 \uD589\uB3D9\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.");
  notice.textContent = taskbarMessage;
  notice.title = assisted
    ? `AUTO 모드 켜짐 · AI가 게임 버튼을 대신 조작합니다. 추천 행동: ${taskbarMessage}`
    : taskbarMessage;
  refreshActionNavigation();
  renderGameQuestCard();
  if (state.gameActionPickerOpen) renderGameActionPicker();
}

function renderGame() {
  const game = state.game;
  const me = currentPlayer();
  if (!game || !me) return;
  const textInputs = captureTextInputState($("gameScreen"));
  if (game.ended) {
    closeGameActionPicker();
    state.gameActionNavigation = null;
    minimizePhoneAppWindows();
    $("gameQuestCard")?.classList.add("hidden");
    document.querySelectorAll(".event-navigation-target, .recommended-navigation-target, .tutorial-step-target").forEach((element) => {
      element.classList.remove("event-navigation-target", "recommended-navigation-target", "tutorial-step-target");
    });
  }
  updateProfileUI();
  const mafia = me.role === "mafia";
  const activeVote = game.voteState?.status === "active";
  $("phoneModeLabel").textContent = game.ended ? "게임 종료" : activeVote ? "투표 중" : "추리 중";
  $("phoneParticipantCount").textContent = "생존 " + game.players.filter((player) => player.alive).length + " / " + game.players.length + "명";
  const jobName = jobLabel(me.jobId);
  const transitRate = me.jobId === "racer" ? "1,000m · 10초" : "1,000m · 20초";
  $("phoneRoleBadge").textContent = "역할 " + (mafia ? "마피아" : "시민") + " · 직업 " + jobName;
  $("phoneRoleBadge").classList.toggle("role-mafia", mafia);
  $("phoneRoleBadge").classList.toggle("role-citizen", !mafia);
  $("gameRoomCode").textContent = state.room?.id || "B-0000";
  $("gamePhase").textContent = game.ended ? "종료" : activeVote ? "투표" : "추리";
  $("gameTimer").textContent = formatTimer(game.seconds);
  $("gameQuestTime").textContent = formatTimer(game.seconds);
  $("gameFooterMessage").textContent = game.ended ? "게임 종료" : "남은 시간 " + formatTimer(game.seconds);
  renderGameTaskbarNotice(game, me);
  updateRelevantAppIcons();
  renderLiveChatApp();
  if (appWindowIsOpen("map")) renderMapApp();
  if (appWindowIsOpen("social")) renderSocialApp();
  if (appWindowIsOpen("subscriptions")) renderSubscriptionsApp();
  if (appWindowIsOpen("transport")) renderTransportApp();
  renderVoteApp();
  renderPlayersApp();
  renderBlockList();
  syncFacilityAppShortcuts();
  syncFacilityPuzzleProgress(game);
  renderGameActionPanel();
  restoreTutorialTargetHighlight();
  refreshActionNavigation();
  restoreTextInputState($("gameScreen"), textInputs);
}

function stopChurchPrayerHold(sendRelease = true, resetPosition = true) {
  const wasHolding = state.prayerLocalHolding;
  if (state.prayerHeartbeatId !== null) clearInterval(state.prayerHeartbeatId);
  if (state.prayerUiTickerId !== null) clearInterval(state.prayerUiTickerId);
  state.prayerHeartbeatId = null;
  state.prayerUiTickerId = null;
  state.prayerLocalHolding = false;
  state.prayerLocalHeldAt = 0;
  const hand = $("churchPrayerHand");
  const fill = $("churchPrayerProgressFill");
  const timer = $("churchPrayerTimer");
  if (hand && resetPosition) {
    hand.style.left = "50%";
    hand.style.top = "78%";
  }
  if (fill) fill.style.width = "0%";
  if (timer) timer.textContent = "십자가를 끌어 올려 유지하면 시작됩니다.";
  if (wasHolding && sendRelease && state.game && !state.tutorialMode && !state.game.ended) {
    onlineGameAction("church.prayer.hold", { holding: false });
  } else if (wasHolding && sendRelease && state.tutorialMode) {
    runTutorialGameAction("church.prayer.hold", { holding: false });
  }
}

function startChurchPrayerHold() {
  if (state.prayerLocalHolding || !state.game || state.game.ended) return;
  state.prayerLocalHolding = true;
  state.prayerLocalHeldAt = Date.now();
  state.prayerUiLastTickAt = Date.now();
  state.prayerHandRatio = Math.max(0.08, Math.min(0.43, Number.parseFloat($("churchPrayerHand")?.style.top) / 100 || 0.3));
  if (state.tutorialMode) runTutorialGameAction("church.prayer.hold", { holding: true });
  else onlineGameAction("church.prayer.hold", { holding: true });
  state.prayerHeartbeatId = setInterval(() => {
    if (!state.prayerLocalHolding) return;
    if (state.tutorialMode) runTutorialGameAction("church.prayer.hold", { holding: true });
    else onlineGameAction("church.prayer.hold", { holding: true });
  }, 4_000);
  state.prayerUiTickerId = setInterval(() => {
    if (!state.prayerLocalHolding || !state.prayerUiOpen) { stopChurchPrayerHold(); return; }
    const tickNow = Date.now();
    const elapsed = tickNow - state.prayerLocalHeldAt;
    const drift = Math.max(0, tickNow - state.prayerUiLastTickAt) / 30_000 * 0.12;
    state.prayerUiLastTickAt = tickNow;
    state.prayerHandRatio = Math.min(0.9, state.prayerHandRatio + drift);
    const hand = $("churchPrayerHand");
    if (hand) hand.style.top = `${Math.round(state.prayerHandRatio * 100)}%`;
    if (state.prayerHandRatio > 0.47) { stopChurchPrayerHold(); return; }
    const practice = state.tutorialMode;
    const period = practice ? TUTORIAL_ACTION_DELAY_MS : 30_000;
    const progress = practice ? 1 : (elapsed % period) / period;
    const fill = $("churchPrayerProgressFill");
    const timer = $("churchPrayerTimer");
    if (fill) fill.style.width = `${Math.round(progress * 100)}%`;
    if (timer) timer.textContent = practice
      ? "연습 동작을 유지하세요."
      : `유지 중 · 다음 주기까지 ${formatTimer(Math.ceil((period - (elapsed % period)) / 1000))}`;
    if (practice && elapsed >= period) {
      state.tutorialPrayerComplete = true;
      stopChurchPrayerHold();
      const step = TUTORIAL_STEPS[state.tutorialStepIndex];
      if (step?.waitForPrayer) {
        state.tutorialStepIndex += 1;
        renderTutorialStep();
      }
    }
  }, 150);
}

function renderGameActionPanel() {
  const game = state.game;
  const me = currentPlayer();
  const panel = $("gameActionPanel");
  if (!panel) return;
  if (state.tutorialMode && game && !game.ended && me) state.quickActionsOpen = true;
  panel.classList.toggle("hidden", !game || !me || game.ended || !state.quickActionsOpen);
  renderAppWindowTaskbar();
  if (!game || !me || game.ended) {
    $("churchPrayerGame")?.classList.add("hidden");
    if (state.prayerLocalHolding) stopChurchPrayerHold();
    return;
  }
  syncFacilityAppShortcuts();
  syncFacilityPuzzleProgress(game);
  const remaining = (deadline) => Math.max(0, Math.ceil((Number(deadline || 0) - Date.now()) / 1000));
  const clocks = [];
  const transit = game.world?.transit;
  if (me.role === "mafia") {
    const teleportSeconds = remaining(game.teleportClientReadyAt);
    const assassinationSeconds = remaining(game.assassinationClientReadyAt);
    clocks.push(["순간이동 쿨타임", teleportSeconds ? formatTimer(teleportSeconds) : "사용 가능"]);
    clocks.push(["암살 쿨타임", assassinationSeconds ? formatTimer(assassinationSeconds) : "사용 가능"]);
    if (game.myBloodRisk > 0) clocks.push(["묻은 혈흔", `${Math.round(Number(game.myBloodRisk) || 0)}%`]);
  }
  if (transit?.direction === "route" && game.world?.clientTransitArrivalAt) {
    const arrivalSeconds = remaining(game.world.clientTransitArrivalAt);
    clocks.push(["버스 도착까지", formatTimer(arrivalSeconds)]);
    if (transit.destination) clocks.push(["남은 거리", `${Math.round(Math.hypot(transit.destination.x - game.world.position.x, transit.destination.y - game.world.position.y))}m`]);
  } else if (transit) clocks.push(["버스", "탑승 중 · 목적지 미정"]);

  const quickButtons = [];
  const quickActionIcons = {
    restroom: '<svg viewBox="0 0 24 24"><path d="M5 3h6v7H5z"/><path d="M5 10h15v2c0 3.4-2.3 5.5-6 6v3H9v-3c-2-.8-4-2.8-4-6z"/></svg>',
    power: '<svg viewBox="0 0 24 24"><path d="M13.4 2 5 13h5l-.8 9L19 10h-5.1z"/></svg>',
    water: '<svg viewBox="0 0 24 24"><path d="M12 2C9.2 6.5 5 10.3 5 15a7 7 0 0 0 14 0c0-4.7-4.2-8.5-7-13z"/></svg>',
    bus: '<svg viewBox="0 0 24 24"><path d="M5 3h14a2 2 0 0 1 2 2v13h-2v3h-3v-3H8v3H5v-3H3V5a2 2 0 0 1 2-2zm0 3v6h14V6zm1 9v2h3v-2zm9 0v2h3v-2z"/></svg>',
    teleport: '<svg viewBox="0 0 24 24"><path d="M3 4h7v2H5v12h5v2H3zm11 0h7v16h-7v-2h5V6h-5zm-3 4 5 4-5 4v-3H8v-2h3z"/></svg>',
    players: '<svg viewBox="0 0 24 24"><path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm7-1a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20v-2c0-3 3-5 7-5s7 2 7 5v2zm14-6c3 0 6 1.5 6 4v2h-4v-2c0-1.7-.7-3-2-4z"/></svg>',
    chat: '<svg viewBox="0 0 24 24"><path d="M3 4h18v13H9l-6 4zm3 4v2h12V8zm0 4v2h8v-2z"/></svg>',
    eye: '<svg viewBox="0 0 24 24"><path d="M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm0-2a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/></svg>',
    search: '<svg viewBox="0 0 24 24"><path d="M10 3a7 7 0 1 0 4.5 12.4L20 21l1-1-5.5-5.5A7 7 0 0 0 10 3zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10z"/></svg>',
    vote: '<svg viewBox="0 0 24 24"><path d="M4 3h16v18H4zm3 3v2h10V6zm0 5v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2zm-8 4v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2z"/></svg>',
    impersonate: '<svg viewBox="0 0 24 24"><path d="M12 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM3 21v-2c0-4 4-6 9-6s9 2 9 6v2zm9-6c-3.8 0-7 1.3-7 4h14c0-2.7-3.2-4-7-4z"/></svg>',
    wrench: '<svg viewBox="0 0 24 24"><path d="M21 5.5a7 7 0 0 1-9.7 6.5l-6.8 6.8a2 2 0 0 1-2.8-2.8l6.8-6.8A7 7 0 0 1 17 2l-4 4 1 3 3 1 4-4z"/><circle cx="5" cy="18" r="1.4"/></svg>',
    soup: '<svg viewBox="0 0 24 24"><path d="M3 11h18v2a7 7 0 0 1-7 7h-4a7 7 0 0 1-7-7zm2 0a7 7 0 0 1 14 0zM7 3h2v5H7zm5-1h2v6h-2zm5 2h2v4h-2z"/><path d="M5 21h14v2H5z"/></svg>',
    church: '<svg viewBox="0 0 24 24"><path d="M10 2h4v4h4v2h-4v2l7 4v8h-6v-5h-6v5H3v-8l7-4V8H6V6h4zm-4 13v5h3v-5zm9 0v5h3v-5z"/></svg>',
  };
  const addButton = (key, title, detail, disabled = false, icon = "", target = "") => {
    const iconMarkup = icon ? `<span class="quick-action-icon quick-action-icon-${icon}" aria-hidden="true">${quickActionIcons[icon] || ""}</span>` : "";
    const targetAttribute = target ? ` data-game-quick-target="${esc(target)}"` : "";
    quickButtons.push(`<button type="button" class="game-quick-action ${icon ? "has-icon" : ""}" data-game-quick-action="${key}"${targetAttribute} ${disabled ? "disabled" : ""}>${iconMarkup}<span class="game-quick-action-copy"><b>${title}</b><small>${detail}</small></span></button>`);
  };
  if (me.role === "mafia") {
    const teleportSeconds = remaining(game.teleportClientReadyAt);
    const assassinationSeconds = remaining(game.assassinationClientReadyAt);
    const nearbyWitnessCount = (game.mafiaBystanders || []).length;
    addButton("mafia-teleport", "참가자 위치로 순간이동", teleportSeconds ? `쿨타임 ${formatTimer(teleportSeconds)}` : "참가자 앱에서 갈 사람을 고릅니다", !me.alive, "teleport");
    addButton("players", nearbyWitnessCount ? "근처 목격 행인 확인" : "암살 대상 찾기", assassinationSeconds ? `암살 쿨타임 ${formatTimer(assassinationSeconds)} · 근처 목격 행인 ${nearbyWitnessCount}명` : `근처 목격 행인 ${nearbyWitnessCount}명`, !me.alive, "players");
    const witnessHeading = $("mafiaTargetPanelHeading");
    if (witnessHeading) witnessHeading.textContent = `근처 목격 행인 ${nearbyWitnessCount}명`;
  } else {
    const impersonator = me.jobId === "impersonator" && me.role === "citizen";
    const bodyStatus = game.possessedBodyId
      ? `${game.possessedBodyNickname || "피해자"} 사칭 중`
      : impersonator ? `사망자 ${game.impersonationTargets?.length || 0}명` : "";
    if (impersonator && game.possessedBodyId) addButton("impersonator-release", "사칭 해제", bodyStatus, !me.alive, "impersonate");
    else addButton("players", impersonator ? "사칭 대상 선택" : "참가자 확인", bodyStatus, !me.alive, impersonator ? "impersonate" : "players");
    const transitDetail = transit?.destinationLocation
      ? `${transit.destinationLocation} · 도착까지 ${formatTimer(remaining(game.world.clientTransitArrivalAt))}${me.jobId === "racer" ? " · 레이서 1km/10초" : ""}`
      : me.jobId === "racer" ? "쿨타임 없음 · 버스 1km당 10초" : "지도에서 목적지 고르기";
    addButton("transport", transit ? "버스 이동 현황" : me.jobId === "racer" ? "레이서 버스" : "버스 이동", transitDetail, !me.alive, "bus");
  }
  if (me.role === "mafia" && me.jobId === "racer") {
    const detail = transit?.destinationLocation
      ? `${transit.destinationLocation} · 도착까지 ${formatTimer(remaining(game.world.clientTransitArrivalAt))} · 1km/10초`
      : "쿨타임 없음 · 버스 1km당 10초";
    addButton("transport", transit ? "레이서 이동 현황" : "레이서 버스", detail, !me.alive, "bus");
  }
  if (me.jobId === "agitator") {
    const seconds = remaining(game.agitatorClientReadyAt);
    clocks.push(["지역 선동", seconds ? formatTimer(seconds) : "사용 가능"]);
    addButton("agitator", "지역 시야 강화", seconds ? `쿨타임 ${formatTimer(seconds)}` : "지도에서 칸을 골라 시야 강화", !me.alive || seconds > 0, "eye");
  }
  if (me.jobId === "social_admin") {
    const seconds = remaining(game.socialDeleteClientReadyAt);
    clocks.push(["목격 글 삭제", seconds ? formatTimer(seconds) : "사용 가능"]);
    addButton("social", "SNS 검색 · 삭제", seconds ? `삭제 쿨타임 ${formatTimer(seconds)} · 검색 가능` : "목격 글 검색 후 1개 삭제 가능", !me.alive, "search");
    addButton("chat-pin", "전체 채팅 고정", "원하는 메시지를 상단에 상시 고정", !me.alive, "chat");
  }
  if (me.jobId === "politician") {
    const politicalBallot = game.voteState?.ballots?.get?.(me.id);
    const politicalChoices = ballotChoices(politicalBallot);
    const politicalDone = ballotDone(politicalBallot);
    const detail = politicalDone ? "투표 완료 · 결과 대기 중" : `남은 표 ${Math.max(0, 2 - politicalChoices.length)} · 건너뛰기 가능`;
    addButton("vote", "정치인 투표", detail, !me.alive, "vote");
  }
  if (me.jobId === "bus_union") {
    const seconds = remaining(game.transitStopClientReadyAt);
    const paused = remaining(game.world?.transitPausedClientUntil);
    clocks.push(["운행 중단", paused ? `진행 중 ${formatTimer(paused)}` : seconds ? formatTimer(seconds) : "사용 가능"]);
    addButton("bus-stop", "버스 운행 중단", paused ? `중단 종료까지 ${formatTimer(paused)}` : seconds ? `쿨타임 ${formatTimer(seconds)}` : "운행을 2분 30초 멈춥니다", !me.alive || seconds > 0 || paused > 0, "bus");
  }
  const position = game.world?.position || { x: 0, y: 0 };
  const distanceToFacility = (facility) => facility ? Math.hypot(position.x - Number(facility.x), position.y - Number(facility.y)) : Infinity;
  const facilities = game.world?.facilities || {};
  const powerFacility = facilities.power;
  const waterFacility = facilities.water;
  const facilityTask = game.world?.facilityTask || game.facilityTask;
  const powerDistance = distanceToFacility(powerFacility);
  const waterDistance = distanceToFacility(waterFacility);
  const nearPower = powerDistance <= 10;
  const nearWater = waterDistance <= 10;
  const powerCooldown = remaining(game.world?.facilityClientTimes?.powerReadyAt);
  const powerWorkerHackCooldown = remaining(game.powerWorkerHackClientReadyAt);
  const waterCooldown = remaining(game.world?.facilityClientTimes?.waterReadyAt);
  const facilityTaskDeadline = Number(facilityTask?.clientCompletesAt || facilityTask?.completesAt || 0);
  const facilityTaskSeconds = facilityTaskDeadline ? remaining(facilityTaskDeadline) : 0;
  const facilityTaskLabel = facilityTask?.action === "restroom.clean" ? "혈흔 씻기 작업"
    : facilityTask?.action === "garage.tire" ? "타이어 교체 작업"
      : facilityTask?.action === "restaurant.soup" ? "순두부 먹기 작업"
    : facilityTask?.action === "power.repair" ? "전력 복구 작업"
      : facilityTask?.action === "water.shut" ? "상수도 차단 작업"
        : facilityTask?.action === "power.hack" ? "전력 해킹 작업" : "시설 작업";
  if (facilityTask && facilityTaskDeadline) clocks.push([facilityTaskLabel, formatTimer(facilityTaskSeconds), facilityTask.action]);
  const isPowerWorker = me.jobId === "power_worker";
  const powerRepairNeeded = Boolean(powerFacility?.active || facilityTask?.action === "power.hack");
  if (me.alive && me.role === "mafia" && isPowerWorker && !powerFacility?.active) {
    const hackBusy = Boolean(facilityTask) || powerWorkerHackCooldown > 0;
    const hackDetail = facilityTask
      ? `해킹 중 · ${formatTimer(facilityTaskSeconds)} 남음`
      : powerWorkerHackCooldown
        ? `첫 사용은 게임 시작 10분 후 · ${formatTimer(powerWorkerHackCooldown)} 남음`
        : "원거리 전력 해킹 · 사용 후 10분 대기";
    addButton("power-hack", "전력 원거리 해킹", hackDetail, hackBusy, "power");
  }
  if (me.alive && isPowerWorker && powerRepairNeeded) {
    const repairInProgress = facilityTask?.action === "power.repair";
    addButton("power-repair", repairInProgress ? "전력 복구 중" : "전력 원거리 복구", repairInProgress ? "전력 복구 작업 진행 중" : "전력 장애를 원거리에서 즉시 복구", repairInProgress, "power");
  }
  if (me.alive && me.role === "mafia" && !isPowerWorker && nearPower && !powerFacility?.active) {
    const powerBusy = facilityTask || powerCooldown > 0;
    const detail = powerBusy
      ? facilityTask?.action === "power.hack" ? `전력 해킹 중 · ${formatTimer(facilityTaskSeconds)} 남음`
        : facilityTask ? `다른 시설 작업 대기 · ${formatTimer(facilityTaskSeconds)} 남음` : `쿨타임 ${formatTimer(powerCooldown)}`
      : "정전으로 시민의 지도를 가립니다";
    addButton("power-hack", "전력 해킹", detail, Boolean(powerBusy), "power");
  } else if (me.alive && me.role === "mafia" && nearPower && powerFacility?.active) {
    addButton("power-status", "전력 관리소", "정전이 진행 중입니다", true, "power");
  }
  if (me.alive && me.role === "citizen" && nearWater && !waterFacility?.active) {
    const waterBusy = facilityTask || waterCooldown > 0;
    const ownWaterTask = facilityTask?.action === "water.shut";
    const detail = ownWaterTask ? `차단 작업 중 · ${formatTimer(facilityTaskSeconds)} 남음`
      : waterBusy ? facilityTask ? `다른 시설 작업 대기 · ${formatTimer(facilityTaskSeconds)} 남음` : `쿨타임 ${formatTimer(waterCooldown)}`
      : "마피아가 혈흔을 씻지 못하게 합니다 · 작업 9초";
    addButton("water-shut", ownWaterTask ? "상수도 차단 중" : "상수도 차단", detail, Boolean(waterBusy), "water");
  } else if (me.alive && me.role === "citizen" && nearWater && waterFacility?.active) {
    addButton("water-status", "상수도 관리소", "공급 차단이 진행 중입니다", true, "water");
  }
  if (me.alive && me.role === "citizen" && me.jobId !== "power_worker" && nearPower && powerFacility?.active) {
    const ownRepairTask = facilityTask?.action === "power.repair";
    const repairBusy = Boolean(facilityTask);
    const detail = ownRepairTask ? `복구 작업 중 · ${formatTimer(facilityTaskSeconds)} 남음`
      : repairBusy ? `다른 시설 작업 대기 · ${formatTimer(facilityTaskSeconds)} 남음`
        : "정전을 끝냅니다 · 작업 6초";
    addButton("power-repair", ownRepairTask ? "전력 복구 중" : repairBusy ? "전력 복구 대기" : "전력 복구", detail, repairBusy, "power");
  }
  if (me.alive && me.role === "citizen" && me.jobId === "power_worker" && nearPower && !powerRepairNeeded) {
    addButton("power-status", "전력 관리소", "복구할 장애가 없습니다", true, "power");
  }
  if (me.alive && me.role === "mafia" && game.myBloodRisk > 0) {
    const restroom = (game.world?.restrooms || []).find((item) => Number(item.distance) <= 10);
    if (restroom) {
      const cleanBusy = Boolean(waterFacility?.active || facilityTask);
      const ownCleanTask = facilityTask?.action === "restroom.clean";
      const detail = waterFacility?.active ? "수도 복구 후 혈흔 씻기 가능"
        : ownCleanTask ? `혈흔 씻는 중 · ${formatTimer(facilityTaskSeconds)} 남음`
          : facilityTask ? `다른 시설 작업 대기 · ${formatTimer(facilityTaskSeconds)} 남음`
            : `${Math.ceil(Math.max(0, Number(game.myBloodRisk) || 0) * 1.2)}초 걸립니다`;
      addButton("restroom-clean", ownCleanTask ? "혈흔 씻는 중" : "혈흔 씻기", detail, cleanBusy, "restroom", restroom.id);
    }
  }
  const churchEligible = facilityAppAvailable("church") && appWindowIsOpen("church");
  const prayerGame = $("churchPrayerGame");
  if (prayerGame) prayerGame.classList.toggle("hidden", !churchEligible);
  if (!churchEligible && state.prayerLocalHolding) stopChurchPrayerHold();
  if (transit && !quickButtons.some((html) => html.includes('data-game-quick-action="transport"'))) {
    addButton("transport", "버스 이동 현황", transit.destinationLocation ? `${transit.destinationLocation}로 가는 중 · ${formatTimer(remaining(game.world.clientTransitArrivalAt))}` : "탑승 중 · 목적지를 지도에서 선택", !me.alive, "bus");
  }
  $("gameActionClocks").innerHTML = clocks.map(([label, value, key]) => `<div class="game-action-clock"${key ? ` data-action-clock="${esc(key)}"` : ""}><span>${label}</span><b>${value}</b></div>`).join("");
  $("gameQuickActionButtons").innerHTML = quickButtons.join("");
  const hint = document.querySelector(".game-action-hint");
  if (hint) hint.textContent = "결과는 참가자·지도·SNS 앱에 나옵니다.";
  renderGameQuestCard();
  restoreTutorialTargetHighlight();
}

function captureTextInputState(root) {
  if (!root) return [];
  return [...root.querySelectorAll("input, textarea")]
    .filter((field) => field.tagName === "TEXTAREA" || ["text", "search", "password"].includes(field.type))
    .map((field) => ({
    element: field,
    id: field.id,
    value: field.value,
    focused: field === document.activeElement,
    selectionStart: typeof field.selectionStart === "number" ? field.selectionStart : null,
    selectionEnd: typeof field.selectionEnd === "number" ? field.selectionEnd : null,
    selectionDirection: field.selectionDirection || "none",
    }));
}

function restoreTextInputState(root, savedInputs) {
  if (!root || !savedInputs?.length) return;
  for (const saved of savedInputs) {
    const field = saved.id ? document.getElementById(saved.id) : null;
    if (!field || !root.contains(field)) continue;
    if (field.value !== saved.value) field.value = saved.value;
    if (!saved.focused || field === saved.element || field.disabled || field.readOnly || !field.getClientRects().length) continue;
    field.focus({ preventScroll: true });
    if (saved.selectionStart !== null && typeof field.setSelectionRange === "function") {
      try { field.setSelectionRange(saved.selectionStart, saved.selectionEnd, saved.selectionDirection); } catch { /* some input types do not expose a selection */ }
    }
  }
}

function captureFeedViewport(feed) {
  const feedRect = feed.getBoundingClientRect();
  const visibleItem = [...feed.querySelectorAll("[data-feed-scroll-key]")].find((item) => {
    const rect = item.getBoundingClientRect();
    return rect.bottom > feedRect.top && rect.top < feedRect.bottom;
  });
  const visibleRect = visibleItem?.getBoundingClientRect();
  return {
    initialized: feed.dataset.scrollInitialized === "true",
    scrollTop: feed.scrollTop,
    atTop: feed.scrollTop <= 2,
    atBottom: feed.scrollHeight - feed.scrollTop - feed.clientHeight <= 2,
    anchorKey: visibleItem?.dataset.feedScrollKey || "",
    anchorOffset: visibleRect ? visibleRect.top - feedRect.top : 0,
  };
}

function restoreFeedViewport(feed, viewport, firstRenderPosition = "top", followEdge = "") {
  if (!viewport.initialized) {
    feed.scrollTop = firstRenderPosition === "bottom" ? feed.scrollHeight : 0;
    feed.dataset.scrollInitialized = "true";
    return;
  }
  if (followEdge === "top" && viewport.atTop) {
    feed.scrollTop = 0;
    return;
  }
  if (followEdge === "bottom" && viewport.atBottom) {
    feed.scrollTop = feed.scrollHeight;
    return;
  }
  const anchor = viewport.anchorKey
    ? [...feed.querySelectorAll("[data-feed-scroll-key]")].find((item) => item.dataset.feedScrollKey === viewport.anchorKey)
    : null;
  if (anchor) {
    const feedRect = feed.getBoundingClientRect();
    const nextRect = anchor.getBoundingClientRect();
    const nextAnchorAbsoluteTop = feed.scrollTop + nextRect.top - feedRect.top;
    feed.scrollTop = Math.max(0, nextAnchorAbsoluteTop - viewport.anchorOffset);
  } else {
    feed.scrollTop = Math.min(viewport.scrollTop, Math.max(0, feed.scrollHeight - feed.clientHeight));
  }
  feed.dataset.scrollInitialized = "true";
}

function renderLiveChatApp() {
  const game = state.game;
  const me = currentPlayer();
  if (!game || !me) return;
  const personas = game.ownedPersonas || [];
  const isMafia = me.role === "mafia";
  const selector = $("personaSwitcher");
  const select = $("personaSelect");
  selector.classList.toggle("hidden", !isMafia);
  const activeId = game.activePersonaId || me.id;
  let activePersona = null;
  if (isMafia) {
    select.innerHTML = personas.map((persona) => '<option value="' + esc(persona.id) + '"' + (persona.id === activeId ? " selected" : "") + ">" + esc(persona.nickname) + "</option>").join("");
    select.disabled = game.ended || !me.alive;
    activePersona = personas.find((persona) => persona.id === activeId);
    const queue = activePersona?.pendingLengths || [];
    $("personaConstraintNotice").textContent = queue.length
      ? "다음 메시지 " + queue[0] + "자" + (queue.length > 1 ? " · 대기 " + queue.length + "건" : "")
      : "이 프로필에는 글자 수 제한이 없습니다.";
  }
  const input = $("gameChatInput");
  const submit = $("gameChatForm").querySelector("button[type=submit]");
  const required = isMafia ? activePersona?.pendingLengths?.[0] : null;
  const spectatorChat = !me.alive && Boolean(me.spectating);
  input.disabled = game.ended || (!me.alive && !spectatorChat);
  submit.disabled = game.ended || (!me.alive && !spectatorChat);
  input.placeholder = spectatorChat ? "\uad00\uc804\uc790 \uc804\uc6a9 \ucc44\ud305" : required ? "\ub2e4\uc74c \uba54\uc2dc\uc9c0\uc5d0 \uacf5\ubc31 \ud3ec\ud568 " + required + "\uc790" : "\uba54\uc2dc\uc9c0 \uc785\ub825";
  const canPinChat = me.alive && me.jobId === "social_admin" && !game.ended;
  const pinForm = $("chatPinForm");
  pinForm.classList.toggle("hidden", !canPinChat);
  const pinned = game.pinnedChatMessage;
  const pinnedNotice = $("gameChatPinnedNotice");
  pinnedNotice.classList.toggle("hidden", !pinned?.text);
  pinnedNotice.innerHTML = pinned?.text
    ? `<b>상단 고정 · ${esc(pinned.nickname || "SNS 관리자")}</b><span>${esc(pinned.text)}</span>`
    : "";
  if (canPinChat) {
    $("chatPinStatus").textContent = pinned?.text ? "고정 메시지를 새 내용으로 바꿀 수 있습니다." : "원하는 안내를 입력해 전체 채팅 맨 위에 고정하세요.";
    $("chatPinInput").disabled = false;
    pinForm.querySelector("button[type=submit]").disabled = false;
  }
  const feed = $("gameChatFeed");
  const viewport = captureFeedViewport(feed);
  feed.innerHTML = (game.messages || []).map((message) => {
    const time = new Date(message.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const scrollKey = String(message.id || `${message.at || 0}-${message.nickname || ""}-${message.text || ""}`);
    if (message.system) return '<div class="live-chat-system" data-feed-scroll-key="' + esc(scrollKey) + '"><time>' + time + "</time><b>" + esc(message.text) + "</b></div>";
    const own = Boolean(message.own);
    const name = esc(message.nickname) + (message.spectatorOnly ? " \u00b7 \uad00\uc804\uc790" : "") + (message.controlledByMe && !own ? " · 내 전환 프로필" : "");
    return '<article class="live-chat-message ' + (own ? "own-message" : "") + '" data-feed-scroll-key="' + esc(scrollKey) + '">' +
      avatarMarkup(message.nickname, message.avatarUrl, "live-chat-avatar") +
      '<div class="live-chat-message-copy"><header><b>' + name + "</b><time>" + time + "</time></header><p>" + esc(message.text) + "</p></div></article>";
  }).join("") || '<div class="live-chat-empty">아직 대화가 없습니다.</div>';
  restoreFeedViewport(feed, viewport, "bottom", "bottom");
}
function normalizeMapCamera(camera = state.mapCamera) {
  const scale = Math.max(1, Math.min(5, Number(camera?.scale) || 1));
  const visibleSize = 600 / scale;
  return {
    scale,
    x: Math.max(0, Math.min(600 - visibleSize, Number(camera?.x) || 0)),
    y: Math.max(0, Math.min(600 - visibleSize, Number(camera?.y) || 0)),
  };
}
function applyMapCamera() {
  const svg = $("gangnamMap")?.querySelector(".gangnam-map-svg");
  if (!svg) return;
  state.mapCamera = normalizeMapCamera();
  const { x, y, scale } = state.mapCamera;
  const visibleSize = 600 / scale;
  svg.setAttribute("viewBox", `${x} ${y} ${visibleSize} ${visibleSize}`);
}
function setMapCamera(camera) {
  state.mapCamera = normalizeMapCamera(camera);
  applyMapCamera();
}
function mapPointFromClient(svg, clientX, clientY) {
  const screenMatrix = svg?.getScreenCTM();
  if (!screenMatrix) return { x: 0, y: 0 };
  const point = svg.createSVGPoint();
  point.x = clientX;
  point.y = clientY;
  return point.matrixTransform(screenMatrix.inverse());
}
function renderMapApp() {
  const game = state.game;
  if (!game?.world) return;
  const world = game.world;
  const me = currentPlayer();
  const blackout = me?.role === "citizen" && Boolean(world.facilities?.power?.active);
  const coordinate = world.position || { x: 0, y: 0 };
  const point = (x, y) => `${Math.max(0, Math.min(600, Number(x) / 10))},${Math.max(0, Math.min(600, Number(y) / 10))}`;
  const roads = [];
  for (let index = 1; index < 12; index += 1) {
    const position = index * 50;
    const roadColor = index % 3 === 0 ? "#707070" : "#a9a9a9";
    roads.push(`<path d="M${position} 0V600 M0 ${position}H600" stroke="${roadColor}" stroke-width="${index % 3 === 0 ? 4 : 2}" />`);
  }
  const selectedSubscriptionCells = Array.isArray(state.selectedSubscriptionCells) ? state.selectedSubscriptionCells : [];
  const mapCellHoverTargets = Array.from({ length: 144 }, (_, index) => {
    const cellX = index % 12;
    const cellY = Math.floor(index / 12);
    const selected = selectedSubscriptionCells.some((cell) => cell.x === cellX && cell.y === cellY);
    return `<rect class="map-cell-hover ${selected ? "selected" : ""}" data-subscription-grid-x="${cellX}" data-subscription-grid-y="${cellY}" x="${cellX * 50}" y="${cellY * 50}" width="50" height="50"/>`;
  }).join("");
  const selectedAgitatorRegions = Array.isArray(state.selectedAgitatorRegions) ? state.selectedAgitatorRegions : [];
  const transitPaused = Number(world.transitPausedClientUntil || 0) > Date.now();
  if (transitPaused) state.transitDestinationPickMode = false;
  const destinationPicking = state.transitDestinationPickMode;
  const dongGrid = world.dongGrid || [];
  const dongColors = ["#dbe4d4", "#e3dfcc", "#d7e2d8", "#e8ddca", "#d7dfeb", "#e5dfd0", "#d8e5df", "#e5d8d0", "#dce3d0", "#d8e0e7", "#e4dfd3", "#d5e0d8", "#e6e0ca", "#d8e3dc"];
  const dongTiles = dongGrid.flatMap((row, rowIndex) => row.map((dongIndex, columnIndex) =>
    `<rect class="map-dong-tile" x="${columnIndex * 50}" y="${rowIndex * 50}" width="50" height="50" fill="${dongColors[dongIndex] || "#e8e8d5"}" />`
  )).join("");
  const dongLabels = (world.legalDongs || []).map((name, dongIndex) => {
    const cells = [];
    dongGrid.forEach((row, rowIndex) => row.forEach((value, columnIndex) => {
      if (value === dongIndex) cells.push({ x: columnIndex * 50 + 25, y: rowIndex * 50 + 25 });
    }));
    if (!cells.length) return "";
    const center = cells.reduce((sum, cell) => ({ x: sum.x + cell.x / cells.length, y: sum.y + cell.y / cells.length }), { x: 0, y: 0 });
    return `<text class="map-dong-label" x="${center.x}" y="${center.y}">${esc(name)}</text>`;
  }).join("");
  const mapRoot = $("gangnamMap");
  let mapSvg = mapRoot.querySelector(".gangnam-map-svg");
  if (!mapSvg) {
    mapRoot.innerHTML = `<svg class="gangnam-map-svg" viewBox="0 0 600 600" preserveAspectRatio="xMidYMid meet" role="presentation"><rect width="600" height="600" class="map-land"/><g class="map-safe-margin" transform="translate(0 12) scale(1 .96)">${dongTiles}<path d="M0 110H600 M0 310H600 M0 500H600 M110 0V600 M310 0V600 M500 0V600" class="map-main-roads"/>${roads.join("")}<path d="M40 40L560 560 M570 30L30 570" class="map-cross-streets"/>${dongLabels}<g id="mapDynamicLayer"></g></g></svg>`;
    mapSvg = mapRoot.querySelector(".gangnam-map-svg");
  }
  const activeAgitatorRegions = (world.agitatorZones || (world.agitatorZone ? [world.agitatorZone] : []))
    .filter((region) => Number(region?.clientActiveUntil || region?.activeUntil || 0) > Date.now());
  const activeRegionMarker = blackout ? "" : activeAgitatorRegions.map((region) =>
    `<rect class="map-agitator-active" x="${region.x * 50}" y="${region.y * 50}" width="50" height="50"><title>행인 시야 강화 지역</title></rect>`
  ).join("");
  const regionHitTargets = !blackout && !destinationPicking && me?.jobId === "agitator"
    ? Array.from({ length: 144 }, (_, index) => {
      const regionX = index % 12;
      const regionY = Math.floor(index / 12);
      const selected = selectedAgitatorRegions.some((region) => region.x === regionX && region.y === regionY);
      return `<rect class="map-region-selectable ${selected ? "selected" : ""}" data-map-region-x="${regionX}" data-map-region-y="${regionY}" x="${regionX * 50}" y="${regionY * 50}" width="50" height="50"><title>강남 칸 ${regionX + 1}-${regionY + 1}</title></rect>`;
    }).join("")
    : "";
  const hiddenPlayerLocationIds = state.hiddenPlayerLocationIds instanceof Set ? state.hiddenPlayerLocationIds : new Set();
  const allTracked = game.nearbyCoordinates || game.mafiaCoordinates || [];
  const tracked = allTracked.filter((player) => !hiddenPlayerLocationIds.has(player.id) && (!blackout || (player.live && Number(player.distance) <= 500)));
  const trackedById = new Map(tracked.map((player) => [player.id, player]));
  const playerColor = (playerId) => playerUiColor(playerId, state.room?.members || game.players);
  const visibleVehicles = (blackout
    ? (world.vehicles || []).filter((vehicle) => vehicle.playerId === state.userId || trackedById.has(vehicle.playerId))
    : world.vehicles || []).filter((vehicle) => !hiddenPlayerLocationIds.has(vehicle.playerId));
  const riders = new Set(visibleVehicles.map((vehicle) => vehicle.playerId).filter(Boolean));
  const routeVehicles = visibleVehicles.filter((vehicle) => vehicle.direction === "route" && vehicle.destination);
  const readableMapName = (playerId, nickname) => nickname === "게스트"
    ? playerId === state.userId ? "나" : "참가자"
    : nickname;
  const routeLines = routeVehicles.map((vehicle) => {
    const [x, y] = point(vehicle.x, vehicle.y).split(",");
    const [destinationX, destinationY] = point(vehicle.destination.x, vehicle.destination.y).split(",");
    const color = playerColor(vehicle.playerId);
    const riderName = readableMapName(vehicle.playerId, trackedById.get(vehicle.playerId)?.nickname || vehicle.driver || "플레이어");
    return `<path class="map-route-line-underlay" d="M${x} ${y} L${destinationX} ${destinationY}"/><path class="map-route-line" style="--player-pin-color:${color}" d="M${x} ${y} L${destinationX} ${destinationY}"><title>${esc(riderName)} · ${esc(vehicle.destinationLocation || "목적지")}</title></path>`;
  }).join("");
  const routePins = routeVehicles.map((vehicle) => {
    const [x, y] = point(vehicle.destination.x, vehicle.destination.y).split(",");
    const color = playerColor(vehicle.playerId);
    const riderName = readableMapName(vehicle.playerId, trackedById.get(vehicle.playerId)?.nickname || vehicle.driver || "플레이어");
    const destinationLabel = String(vehicle.destinationLocation || "목적지").replace(/^강남구\s*/, "");
    return `<g class="map-route-pin" style="--player-pin-color:${color}" data-transit-destination="true" data-map-destination-label="${esc(vehicle.destinationLocation || destinationLabel)}" data-player-id="${esc(vehicle.playerId || "")}" data-map-point-x="${vehicle.destination.x}" data-map-point-y="${vehicle.destination.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="17"/><path class="map-route-pin-shape" d="M${x} ${Number(y) + 9} C${Number(x) - 1.5} ${Number(y) + 6} ${Number(x) - 8} ${Number(y) - 1} ${Number(x) - 8} ${Number(y) - 7} A8 8 0 1 1 ${Number(x) + 8} ${Number(y) - 7} C${Number(x) + 8} ${Number(y) - 1} ${Number(x) + 1.5} ${Number(y) + 6} ${x} ${Number(y) + 9} Z"/><circle class="map-route-pin-center" cx="${x}" cy="${Number(y) - 7}" r="2.5"/><text x="${Number(x) + 10}" y="${Number(y) - 5}">${esc(destinationLabel)}</text><title>${esc(riderName)} · 목적지 ${esc(vehicle.destinationLocation || "")}</title></g>`;
  }).join("");
  const vehicleMarkers = visibleVehicles.map((vehicle) => {
    const [x, y] = point(vehicle.x, vehicle.y).split(",");
    const color = playerColor(vehicle.playerId);
    const riderName = readableMapName(vehicle.playerId, trackedById.get(vehicle.playerId)?.nickname || vehicle.driver || "버스");
    return `<g class="map-vehicle-marker" style="--player-pin-color:${color}" data-transit-destination="true" data-map-destination-label="버스 · ${esc(riderName)}" data-player-id="${esc(vehicle.playerId || "")}" data-map-point-x="${vehicle.x}" data-map-point-y="${vehicle.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="19"/><rect class="map-bus-body" x="${Number(x) - 13}" y="${Number(y) - 9}" width="26" height="18" rx="3"/><rect class="map-bus-window" x="${Number(x) - 10}" y="${Number(y) - 6}" width="20" height="6"/><path class="map-bus-lower-window" d="M${Number(x) - 10} ${Number(y) + 2}h20"/><circle class="map-bus-wheel" cx="${Number(x) - 8}" cy="${Number(y) + 9}" r="2.3"/><circle class="map-bus-wheel" cx="${Number(x) + 8}" cy="${Number(y) + 9}" r="2.3"/><text x="${Number(x) + 14}" y="${Number(y) - 4}">${esc(riderName)}</text><title>${esc(riderName)} · 버스 ${esc(vehicle.id)}${vehicle.destinationLocation ? ` · 목적지 ${esc(vehicle.destinationLocation)}` : ""}</title></g>`;
  }).join("");
  const playerMarkers = tracked.filter((player) => player.id !== state.userId && !riders.has(player.id)).map((player) => {
    const [x, y] = point(player.x, player.y).split(",");
    const color = playerColor(player.id);
    const mapName = readableMapName(player.id, player.nickname);
    return `<g class="map-player-pin ${player.alive ? "" : "dead"}" style="--player-pin-color:${color}" data-transit-destination="true" data-map-destination-label="${esc(mapName)}" data-player-id="${esc(player.id)}" data-map-point-x="${player.x}" data-map-point-y="${player.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="14"/><circle class="map-person-halo" cx="${x}" cy="${Number(y) + 1}" r="8"/><circle class="map-person-head" cx="${x}" cy="${Number(y) - 4}" r="3.2"/><path class="map-person-body" d="M${Number(x) - 4} ${Number(y) + 5} L${Number(x) - 3} ${Number(y) - 1} Q${x} ${Number(y) - 4} ${Number(x) + 3} ${Number(y) - 1} L${Number(x) + 4} ${Number(y) + 5} L${Number(x) + 1.5} ${Number(y) + 5} L${x} ${Number(y) + 1} L${Number(x) - 1.5} ${Number(y) + 5} Z"/><text x="${Number(x) + 7}" y="${Number(y) - 4}">${esc(mapName)}</text><title>${esc(mapName)}</title></g>`;
  }).join("");
  const bystanderMarkers = me?.role === "mafia" ? (game.mafiaBystanders || []).map((target) => {
    const [x, y] = point(target.x, target.y).split(",");
    const clueType = target.kind === "blood" ? "혈흔 목격 행인" : "암살 목격 행인";
    return `<g class="map-bystander-pin" data-transit-destination="true" data-map-destination-label="목격 행인" data-map-point-x="${target.x}" data-map-point-y="${target.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="14"/><path d="M${x} ${Number(y) - 8} C${Number(x) - 7} ${Number(y) - 8}, ${Number(x) - 8} ${Number(y)}, ${x} ${Number(y) + 9} C${Number(x) + 8} ${Number(y)}, ${Number(x) + 7} ${Number(y) - 8}, ${x} ${Number(y) - 8} Z" /><circle cx="${x}" cy="${Number(y) - 2}" r="2.5" /><title>${clueType} · ${target.distance}m</title></g>`;
  }).join("") : "";
  const socialPinMarkers = (blackout ? [] : game.socialFeed || []).filter((post) => state.socialMapPins.has(post.id) && post.x !== null && post.x !== undefined && post.y !== null && post.y !== undefined && Number.isFinite(Number(post.x)) && Number.isFinite(Number(post.y))).map((post, index) => {
    const [x, y] = point(post.x, post.y).split(",");
    const offset = (index % 3) * 5;
    return `<g class="map-social-pin" data-transit-destination="true" data-map-destination-label="SNS · ${esc(post.location || "목격 위치")}" data-map-point-x="${Number(post.x)}" data-map-point-y="${Number(post.y)}"><path d="M${x} ${Number(y) - 13 - offset} C${Number(x) - 9} ${Number(y) - 13 - offset}, ${Number(x) - 10} ${Number(y) - 2 - offset}, ${x} ${Number(y) + 7 - offset} C${Number(x) + 10} ${Number(y) - 2 - offset}, ${Number(x) + 9} ${Number(y) - 13 - offset}, ${x} ${Number(y) - 13 - offset} Z" /><circle cx="${x}" cy="${Number(y) - 6 - offset}" r="3" /><text x="${Number(x) + 9}" y="${Number(y) - 10 - offset}">SNS · ${esc(post.author || "행인")}</text><title>${esc(post.location || "목격 위치")} · ${esc(post.text || "SNS 목격 글 핀")}</title></g>`;
  }).join("");
  const subscriptionPinMarkers = (blackout ? [] : game.subscriptionAlerts || []).filter((alert) => alert.kind === "location" && !hiddenPlayerLocationIds.has(alert.targetId) && Number.isFinite(Number(alert.x)) && Number.isFinite(Number(alert.y))).slice(-32).map((alert) => {
    const [x, y] = point(alert.x, alert.y).split(",");
    const pinColor = alert.kind === "social" ? "#e8a828" : "#2684f4";
    const pinLabel = alert.kind === "social" ? "구독 SNS" : "구독 위치";
    return `<g class="map-watch-pin" style="--watch-pin-color:${pinColor}" data-transit-destination="true" data-map-destination-label="${esc(alert.location || pinLabel)}" data-map-point-x="${Number(alert.x)}" data-map-point-y="${Number(alert.y)}"><circle class="map-watch-pin-halo" cx="${x}" cy="${y}" r="13"/><path d="M${x} ${Number(y) + 9} C${Number(x) - 8} ${Number(y) + 4} ${Number(x) - 8} ${Number(y) - 8} ${x} ${Number(y) - 8} C${Number(x) + 8} ${Number(y) - 8} ${Number(x) + 8} ${Number(y) + 4} ${x} ${Number(y) + 9} Z"/><circle cx="${x}" cy="${Number(y) - 2}" r="2.5"/><text x="${Number(x) + 10}" y="${Number(y) - 5}">${pinLabel}</text><title>${esc(alert.text || pinLabel)}</title></g>`;
  }).join("");
  const restroomSource = world.restroomMapPoints?.length ? world.restroomMapPoints : world.restrooms || [];
  const restroomPoints = me?.role === "mafia"
    ? restroomSource.filter((restroom) => Math.hypot(Number(restroom.x) - Number(coordinate.x), Number(restroom.y) - Number(coordinate.y)) <= 1_500)
    : [];
  const restroomMarkers = restroomPoints.map((restroom) => {
    const [x, y] = point(restroom.x, restroom.y).split(",");
    return `<g class="map-restroom-marker" role="button" aria-label="목적지" data-transit-destination="true" data-map-destination-label="목적지" data-map-point-x="${restroom.x}" data-map-point-y="${restroom.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="20"/><path d="M${Number(x) - 8} ${Number(y) - 3} L${x} ${Number(y) - 11} L${Number(x) + 8} ${Number(y) - 3} Z"/><rect x="${Number(x) - 7}" y="${Number(y) - 3}" width="14" height="12" rx="1"/><rect class="map-restroom-door" x="${Number(x) - 2}" y="${Number(y) + 2}" width="4" height="7"/></g>`;
  }).join("");
  const [ownX, ownY] = point(coordinate.x, coordinate.y).split(",");
  const power = world.facilities?.power;
  const water = world.facilities?.water;
  const facilities = [power, water, world.facilities?.garage, world.facilities?.restaurant, world.facilities?.church].filter((facility) => facility && (!blackout || facility === power)).map((facility) => {
    const [x, y] = point(facility.x, facility.y).split(",");
    const name = String(facility.name || "시설").replace(/^가상\s*/, "");
    const symbol = ({ power: "ϟ", water: "≈", garage: "⚒", restaurant: "●", church: "✚" })[facility.id] || "◆";
    const labelX = Number(x) + (facility.id === "power" ? -28 : facility.id === "garage" ? 26 : 15);
    const labelY = Number(y) + (facility.id === "power" ? -22 : facility.id === "garage" ? 28 : 4);
    const labelAnchor = facility.id === "power" ? "end" : "start";
    return `<g class="map-facility-marker map-facility-marker-${esc(facility.id)}" data-facility-id="${esc(facility.id)}" data-transit-destination="true" data-map-destination-label="${esc(name)}" data-map-point-x="${facility.x}" data-map-point-y="${facility.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="20"/><rect class="map-facility-marker-base" x="${Number(x) - 12}" y="${Number(y) - 12}" width="24" height="24" rx="6"/><text class="map-facility-symbol" x="${x}" y="${Number(y) + 5}">${symbol}</text><text text-anchor="${labelAnchor}" x="${labelX}" y="${labelY}">${esc(name)}</text></g>`;
  }).join("");
  const ownColor = playerColor(state.userId);
  const ownMapName = `${me?.nickname || "나"} · 나`;
  const ownMarker = riders.has(state.userId) ? ""
      : `<g class="map-player-pin map-own-pin" style="--player-pin-color:${ownColor}" data-transit-destination="true" data-map-destination-label="나" data-player-id="${esc(state.userId)}" data-map-point-x="${Number(coordinate.x)}" data-map-point-y="${Number(coordinate.y)}"><circle class="map-destination-hit" cx="${ownX}" cy="${ownY}" r="14"/><circle class="map-person-halo" cx="${ownX}" cy="${Number(ownY) + 1}" r="8"/><circle class="map-person-head" cx="${ownX}" cy="${Number(ownY) - 4}" r="3.2"/><path class="map-person-body" d="M${Number(ownX) - 4} ${Number(ownY) + 5} L${Number(ownX) - 3} ${Number(ownY) - 1} Q${ownX} ${Number(ownY) - 4} ${Number(ownX) + 3} ${Number(ownY) - 1} L${Number(ownX) + 4} ${Number(ownY) + 5} L${Number(ownX) + 1.5} ${Number(ownY) + 5} L${ownX} ${Number(ownY) + 1} L${Number(ownX) - 1.5} ${Number(ownY) + 5} Z"/><text x="${Number(ownX) + 7}" y="${Number(ownY) - 4}">${esc(ownMapName)}</text><title>${esc(ownMapName)}</title></g>`;
  const queuedAssistantDestination = destinationPicking && me?.assistantAction?.action === "transport.destination"
    ? me.assistantAction.data
    : null;
  const assistantDestinationMarker = queuedAssistantDestination
    ? (() => {
      const [x, y] = point(queuedAssistantDestination.x, queuedAssistantDestination.y).split(",");
      return `<g class="map-assistant-target" data-transit-destination="true" data-map-destination-label="AI 목적지" data-map-point-x="${Number(queuedAssistantDestination.x)}" data-map-point-y="${Number(queuedAssistantDestination.y)}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="19"/><circle cx="${x}" cy="${y}" r="9"/><path d="M${Number(x) - 5} ${Number(y)}h10M${x} ${Number(y) - 5}v10"/><title>AI가 고른 목적지</title></g>`;
    })()
    : "";
  const dynamicLayer = mapSvg.querySelector("#mapDynamicLayer");
  dynamicLayer.innerHTML = `<g class="map-interaction-layer">${mapCellHoverTargets}${activeRegionMarker}${regionHitTargets}</g>${routeLines}${restroomMarkers}${facilities}${vehicleMarkers}${playerMarkers}${bystanderMarkers}${socialPinMarkers}${subscriptionPinMarkers}${ownMarker}${assistantDestinationMarker}${routePins}`;
  mapRoot.classList.toggle("is-destination-picking", destinationPicking);
  applyMapCamera();
  const selectedDestination = state.selectedMapTransitDestination;
  const transitCard = $("mapTransitActionCard");
  transitCard?.classList.toggle("hidden", !selectedDestination || state.transitDestinationPickMode);
  if (selectedDestination) {
    $("mapTransitDestinationName").textContent = selectedDestination.label;
    $("mapTransitTravelTime").textContent = `버스로 이동 · ${formatTimer(selectedDestination.travelSeconds)}`;
    const paused = Math.ceil(((world.transitPausedClientUntil || 0) - Date.now()) / 1000) > 0;
    $("confirmMapTransit").disabled = !me?.alive || game.ended || paused;
    $("confirmMapTransit").textContent = paused ? "운행 중단" : "이동";
  }
  $("subscriptionMapPicker").classList.toggle("hidden", !state.subscriptionGridPickMode);
  const agitatorPanel = $("agitatorPanel");
  agitatorPanel.classList.toggle("hidden", me?.jobId !== "agitator");
  if (me?.jobId === "agitator") {
    const activeAgitatorRegion = activeAgitatorRegions[0] || null;
    const zoneRemaining = activeAgitatorRegion
      ? Math.max(0, Math.ceil(((activeAgitatorRegion.clientActiveUntil || activeAgitatorRegion.activeUntil || 0) - Date.now()) / 1000))
      : 0;
    const regionLabel = (region) => `칸 ${region.x + 1}-${region.y + 1}`;
    $("agitatorRegionStatus").textContent = zoneRemaining && activeAgitatorRegion
      ? `${activeAgitatorRegions.length}칸 활성 · ${formatTimer(zoneRemaining)} 남음${selectedAgitatorRegions.length ? ` · 선택 ${selectedAgitatorRegions.length}/4칸` : ""}`
      : selectedAgitatorRegions.length ? `${selectedAgitatorRegions.length}/4칸 선택 · 시야 최솟값 +10m · 6분` : "지도에서 500m 칸을 최대 4칸 선택하세요.";
    const agitatorCooldown = Math.max(0, Math.ceil(((game.agitatorClientReadyAt || Date.now()) - Date.now()) / 1000));
    $("agitatorCooldownStatus").textContent = agitatorCooldown ? `쿨타임 ${formatTimer(agitatorCooldown)}` : "사용 가능 · 최대 4칸 · 6분 지속";
    $("activateAgitatorBoost").textContent = `선택 지역 적용 (${selectedAgitatorRegions.length}/4)`;
    $("activateAgitatorBoost").disabled = !selectedAgitatorRegions.length || agitatorCooldown > 0 || !me.alive || game.ended;
  }
}

function currentTransitStepMs(game, player = currentPlayer()) {
  const serverValue = Number(game?.world?.transitStepMs);
  if (Number.isFinite(serverValue) && serverValue > 0) return Math.max(1_000, serverValue);
  const base = player?.jobId === "racer" ? 10_000 : 20_000;
  return Math.max(1_000, base - Math.max(0, Number(player?.tireChanges || 0)) * 200);
}

function stageMapTransitDestination(pin) {
  const game = state.game;
  const me = currentPlayer();
  const world = game?.world;
  if (!game || !world || !pin || !me?.alive || game.ended) return false;
  const x = Number(pin.dataset.mapPointX);
  const y = Number(pin.dataset.mapPointY);
  const mapSize = Number(world.size) || 6000;
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > mapSize || y > mapSize) {
    toast("선택한 핀의 위치를 읽지 못했습니다.");
    return false;
  }
  const facility = world.facilities?.[pin.dataset.facilityId];
  const player = game.players?.find((candidate) => candidate.id === pin.dataset.playerId);
  const restroom = pin.matches(".map-restroom-marker");
  const label = pin.dataset.mapDestinationLabel
    || (restroom ? "화장실" : facility?.name || player?.nickname || pin.querySelector("text")?.textContent?.trim() || "선택한 위치");
  const vehicle = (world.vehicles || []).find((candidate) => candidate.playerId === state.userId);
  const origin = vehicle || world.position || { x: 0, y: 0 };
  const originX = Number.isFinite(Number(origin.x)) ? Number(origin.x) : 0;
  const originY = Number.isFinite(Number(origin.y)) ? Number(origin.y) : 0;
  const distance = Math.hypot(x - originX, y - originY);
  const metersPerStep = 1000;
  const secondsPerStep = currentTransitStepMs(game, me) / 1000;
  const travelSeconds = distance < 1 ? 0 : Math.ceil(distance / metersPerStep * secondsPerStep);
  state.selectedMapTransitDestination = { x, y, label, travelSeconds };
  state.transitDestinationPickMode = false;
  renderMapApp();
  return true;
}

function confirmMapTransitDestination() {
  const destination = state.selectedMapTransitDestination;
  if (!destination) return;
  const accepted = onlineGameAction("transport.destination", {
    x: destination.x,
    y: destination.y,
    destinationLocation: destination.label,
  });
  if (!accepted) return;
  state.selectedMapTransitDestination = null;
  state.transitDestinationPickMode = false;
  setPhoneView("transport");
}

function renderTransportApp() {
  const game = state.game;
  if (!game?.world) return;
  const transit = game.world.transit;
  const me = currentPlayer();
  const isRacer = me?.jobId === "racer";
  const transitStepMs = currentTransitStepMs(game, me);
  const transitStepSeconds = transitStepMs / 1000;
  const transitStepLabel = Number.isInteger(transitStepSeconds) ? String(transitStepSeconds) : transitStepSeconds.toFixed(1);
  $("transitSpeedDescription").textContent = `버스는 ${transitStepLabel}초마다 1,000m 이동합니다.`;
  const pausedSeconds = Math.max(0, Math.ceil(((game.world.transitPausedClientUntil || 0) - Date.now()) / 1000));
  $("transitStepClock").textContent = pausedSeconds ? `운행 중단 ${formatTimer(pausedSeconds)}` : transit ? "탑승 중" : "미탑승";
  $("transitStepClock").classList.toggle("is-riding", Boolean(transit));
  $("transitArrivalStatus").classList.toggle("is-riding", Boolean(transit));
  const hasRouteDestination = transit?.direction === "route" && transit.destinationLocation;
  const destinationSeconds = Math.max(0, Math.ceil(((game.world.clientTransitArrivalAt || Date.now()) - Date.now()) / 1000));
  $("transitArrivalEta").textContent = hasRouteDestination
    ? `도착까지 ${formatTimer(destinationSeconds)}`
    : !transit && game.world.lastTransitArrival ? "목적지에 도착했습니다."
      : transit ? "탑승 중 · 목적지 미정" : "미탑승 · 목적지를 선택하세요";
  $("transitNextStepEta").textContent = hasRouteDestination
    ? pausedSeconds ? `운행 중단 · ${formatTimer(pausedSeconds)} 남음` : `${transit.destinationLocation}로 가는 중`
    : transit ? "가고 싶은 곳의 핀을 누르면 출발합니다." : "가고 싶은 곳의 핀을 누르면 출발합니다.";
  $("stopTransit").disabled = !transit || !me?.alive || game.ended;
  $("chooseTransitDestination").disabled = !me?.alive || game.ended || pausedSeconds > 0;
  $("chooseTransitDestination").textContent = pausedSeconds ? `운행 중단 · ${formatTimer(pausedSeconds)}` : transit?.destinationLocation ? "지도에서 목적지 변경" : "지도에서 목적지 고르기";
  $("transitDestinationStatus").textContent = pausedSeconds
    ? `버스 운행이 중단되었습니다 · ${formatTimer(pausedSeconds)} 남음`
    : transit?.destinationLocation
    ? `${transit.destinationLocation}로 가는 중`
    : "가고 싶은 곳의 핀을 누르면 출발합니다.";
  document.querySelectorAll("[data-transit-direction]").forEach((button) => {
    button.classList.toggle("selected", transit?.direction === button.dataset.transitDirection);
    button.disabled = !me?.alive || game.ended;
  });
  const unionPanel = $("busUnionControls");
  unionPanel.classList.toggle("hidden", me?.jobId !== "bus_union");
  if (me?.jobId === "bus_union") {
    const cooldown = Math.max(0, Math.ceil(((game.transitStopClientReadyAt || Date.now()) - Date.now()) / 1000));
    $("activateTransitStop").disabled = !me.alive || game.ended || cooldown > 0 || pausedSeconds > 0;
    $("transitStopStatus").textContent = pausedSeconds
      ? `현재 운행 중단 · ${formatTimer(pausedSeconds)} 남음`
      : cooldown ? `쿨타임 ${formatTimer(cooldown)}` : "사용 가능 · 7분마다 한 번";
  }
  $("transitVehicleList").innerHTML = (game.world.vehicles || []).map((vehicle) => `<div class="transit-vehicle-row"><b>${esc(vehicle.id)}</b><span>${esc(vehicle.driver)}</span><small>${esc(worldLocationLabel(vehicle))}</small></div>`).join("") || '<p class="map-empty">운행 중인 버스가 없습니다.</p>';
}

function worldLocationLabel(point) {
  const world = state.game?.world || {};
  const cellX = Math.max(0, Math.min(11, Math.floor(Number(point?.x || 0) / 500)));
  const cellY = Math.max(0, Math.min(11, Math.floor(Number(point?.y || 0) / 500)));
  const dongIndex = world.dongGrid?.[cellY]?.[cellX] ?? 0;
  const dong = world.legalDongs?.[dongIndex] || world.legalDongs?.[0] || "강남구";
  return `${dong} ${String(cellX + 1).padStart(2, "0")}-${String(cellY + 1).padStart(2, "0")}`;
}

function renderSocialApp() {
  const game = state.game;
  if (!game) return;
  const me = currentPlayer();
  const isSocialAdmin = me?.jobId === "social_admin";
  $("socialAdminTools").classList.toggle("hidden", !isSocialAdmin);
  const deleteCooldown = Math.max(0, Math.ceil(((game.socialDeleteClientReadyAt || Date.now()) - Date.now()) / 1000));
  if (isSocialAdmin) $("socialAdminStatus").textContent = `${deleteCooldown ? `검색 가능 · 쿨타임 ${formatTimer(deleteCooldown)}` : "목격 글 검색·삭제 가능"} · 전체 채팅 상단 고정 가능`;
  const query = isSocialAdmin ? $("socialSearchInput").value.trim().toLocaleLowerCase("ko") : "";
  const feed = $("socialFeed");
  const viewport = captureFeedViewport(feed);
  const posts = game.socialFeed || [];
  const visiblePosts = [...posts].reverse().filter((post) => !query || `${post.author || "행인"} ${post.text || ""} ${post.location || ""}`.toLocaleLowerCase("ko").includes(query));
  feed.innerHTML = visiblePosts.map((post) => {
    const hasMapPoint = post.x !== null && post.x !== undefined && post.y !== null && post.y !== undefined && Number.isFinite(Number(post.x)) && Number.isFinite(Number(post.y));
    const pinned = state.socialMapPins.has(post.id);
    const pinButton = hasMapPoint ? `<button type="button" class="social-post-pin ${pinned ? "is-pinned" : ""}" data-social-pin="${esc(post.id)}" aria-pressed="${pinned}">${pinned ? "지도에 표시됨" : "지도에 표시"}</button>` : "";
    const scrollKey = String(post.id || `${post.at || 0}-${post.author || ""}-${post.text || ""}`);
    return `<article class="social-post-card ${esc(post.kind || "post")}" data-feed-scroll-key="${esc(scrollKey)}"><header>${avatarMarkup(post.author, post.avatarUrl, "social-avatar")}<div><b>${esc(post.author || "행인")}</b><small>${new Date(post.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })} · ${esc(post.location || "강남구")}</small></div><div class="social-post-actions">${pinButton}${isSocialAdmin ? `<button type="button" class="social-post-delete" data-delete-social-post="${esc(post.id)}" ${game.ended || !me.alive || deleteCooldown > 0 ? "disabled" : ""}>삭제</button>` : ""}</div></header><p>${esc(post.text)}</p></article>`;
  }).join("") || `<div class="social-empty">${query ? "검색 결과가 없습니다." : "아직 목격 글이 없습니다."}</div>`;
  restoreFeedViewport(feed, viewport, "top", "top");
}

function renderSubscriptionsApp() {
  const game = state.game;
  if (!game) return;
  const targetSelect = $("subscriptionTarget");
  const currentTarget = targetSelect.value;
  targetSelect.innerHTML = game.players.map((player) => `<option value="${esc(player.id)}">${esc(player.nickname)}${player.id === state.userId ? " · 나" : ""}</option>`).join("");
  if (game.players.some((player) => player.id === currentTarget)) targetSelect.value = currentTarget;
  $("subscriptionSelectedCellLabel").textContent = state.selectedSubscriptionCells.length
    ? state.selectedSubscriptionCells.map((cell) => `${cell.x + 1}-${cell.y + 1}`).join(" · ")
    : "아직 고른 칸이 없습니다.";
  const playerById = new Map(game.players.map((player) => [player.id, player]));
  const rules = game.subscriptions || [];
  $("subscriptionRulesList").innerHTML = rules.map((rule) => {
    const target = playerById.get(rule.targetId);
    const cells = (rule.cells || []).map((cell) => `${Number(cell.x) + 1}-${Number(cell.y) + 1}`).join(" · ");
    return `<article class="subscription-rule-row"><div><b>${esc(target?.nickname || "참가자")}</b><small>${esc(cells)}칸 · 위치 기록과 목격 글 감지</small></div><button type="button" data-remove-subscription="${esc(rule.id)}">삭제</button></article>`;
  }).join("") || '<p class="subscription-empty">아직 구독한 참가자와 칸이 없습니다.</p>';
  const alerts = [...(game.subscriptionAlerts || [])].reverse();
  $("subscriptionAlertsList").innerHTML = alerts.slice(0, 30).map((alert) => {
    const stamp = Number(alert.at) ? new Date(alert.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";
    return `<button type="button" class="subscription-alert-row ${alert.kind === "social" ? "is-social" : "is-location"}" data-subscription-alert="${esc(alert.id)}" data-subscription-post="${esc(alert.postId || "")}"><b>${esc(alert.text || "알림")}</b><small>${stamp} · ${Number(alert.cellX) + 1}-${Number(alert.cellY) + 1}칸</small></button>`;
  }).join("") || '<p class="subscription-empty">구독 알림이 여기에 표시됩니다.</p>';
}

function updateSocialAdminTimer() {
  if (!appWindowIsOpen("social") || currentPlayer()?.jobId !== "social_admin") return;
  const remaining = Math.max(0, Math.ceil(((state.game.socialDeleteClientReadyAt || Date.now()) - Date.now()) / 1000));
  $("socialAdminStatus").textContent = `${remaining ? `검색 가능 · 쿨타임 ${formatTimer(remaining)}` : "목격 글 검색·삭제 가능"} · 전체 채팅 상단 고정 가능`;
  document.querySelectorAll("[data-delete-social-post]").forEach((button) => { button.disabled = remaining > 0 || state.game.ended || !currentPlayer()?.alive; });
}

function renderVoteApp() {
  const game = state.game;
  if (!game) return;
  const vote = game.voteState;
  const me = currentPlayer();
  const body = $("voteAppBody");
  const clock = $("voteAppClock");
  const bodyViewport = captureFeedViewport(body);
  const previousVoteChatFeed = body.querySelector(".vote-chat-feed");
  const voteChatViewport = previousVoteChatFeed ? captureFeedViewport(previousVoteChatFeed) : null;
  document.querySelector(".phone")?.classList.toggle("phone-voting-active", vote.status === "active" && !game.ended);
  clock.textContent = vote.status === "active" ? formatTimer(vote.seconds) : "";
  if (game.ended) { body.innerHTML = '<div class="vote-empty-card"><b>투표가 종료되었습니다</b><p>이번 게임은 끝났습니다.</p></div>'; return; }
  if (game.phase !== "live") { body.innerHTML = '<div class="vote-empty-card"><b>게임 중에 투표할 수 있습니다</b></div>'; return; }
  if (vote.status === "draft") {
    const candidates = game.players.filter((player) => player.alive).map((player) => `<label class="vote-nominee-option" data-vote-nominee="${esc(player.id)}"><input type="radio" name="voteNominee" value="${esc(player.id)}" ${vote.draft.nominees.includes(player.id) ? "checked" : ""} /><span>${esc(player.nickname)}${player.id === me.id ? " · 나" : ""}</span></label>`).join("");
    body.innerHTML = `<div class="vote-intro"><b>투표 제안</b><p>마피아로 의심되는 사람을 고르고 이유를 적어 주세요.</p></div><div class="vote-nominee-list">${candidates}</div><label class="vote-evidence-label" for="voteEvidenceText">의심하는 이유</label><textarea id="voteEvidenceText" maxlength="300" placeholder="예: 사건 시각에 현장 근처에 있었음">${esc(vote.draft.evidenceText || "")}</textarea><button type="button" class="vote-primary-button" data-vote-submit>투표 제안</button><button type="button" class="vote-secondary-button vote-cancel-button" data-vote-cancel>취소</button>`;
    return;
  }
  if (vote.status === "proposal") {
    const nominees = vote.draft.nominees.map((id) => findPlayer(id)?.nickname || "참가자").join(" · ");
    const quorum = game.voteQuorum || voteThreshold();
    const botNote = vote.draft.botInitiated ? "투표 제안이 올라왔습니다. 찬성이 모이면 투표가 시작됩니다." : "찬성이 모이면 2분 동안 투표합니다.";
    body.innerHTML = `<div class="vote-intro vote-proposal-intro"><b>투표 제안 승인 대기</b><p>찬성 ${vote.approvals.size}명 · ${quorum}명이 되면 시작</p><small>${botNote}</small></div><div class="vote-evidence-card"><b>지목 대상</b><p>${esc(nominees)}</p>${vote.draft.evidenceText ? `<p>${esc(vote.draft.evidenceText)}</p>` : ""}</div>${vote.approvals.has(me.id) ? '<div class="vote-approved-note">찬성했습니다.</div>' : me.alive ? '<button type="button" class="vote-primary-button" data-vote-approve>찬성하기</button>' : '<div class="vote-empty-card">탈락한 참가자는 투표 제안에 찬성할 수 없습니다.</div>'}`;
    return;
  }
  if (vote.status === "active") {
    const isPolitician = me.jobId === "politician";
    const maxBallots = isPolitician ? 2 : 1;
    const ownBallot = vote.ballots.get(me.id);
    const ownChoices = ballotChoices(ownBallot);
    const ownDone = ballotDone(ownBallot);
    const remainingBallots = Math.max(0, maxBallots - ownChoices.length);
    const politicianControls = isPolitician
      ? `<div class="politician-vote-power" data-feed-scroll-key="vote-politician"><b>정치인 투표권</b><span>${ownChoices.length} / ${maxBallots}표 사용 · ${ownDone ? "투표 완료" : `남은 ${remainingBallots}표`}</span>${!ownDone && ownChoices.length > 0 ? '<button type="button" class="vote-secondary-button" data-vote-finish>선택 완료</button>' : ""}</div>`
      : "";
    const candidates = vote.draft.nominees.filter((id) => findPlayer(id)?.alive).map((id) => {
      const player = findPlayer(id);
      const tally = ballotTally(vote.ballots, id);
      const mine = ownChoices.filter((choice) => choice === id).length;
      const canChoose = me.alive && !ownDone && remainingBallots > 0 && !game.ended;
      const candidateColor = player ? playerUiColor(player.id, state.room?.members || game.players) : "#286fb4";
      return `<button type="button" class="vote-candidate-button ${mine ? "selected" : ""}" style="--player-color:${candidateColor}" data-vote-ballot="${esc(id)}" ${canChoose ? "" : "disabled"}><span>${esc(player?.nickname || "참가자")}${mine ? ` · 내 표 ${mine}` : ""}</span><b>${tally}표</b></button>`;
    }).join("");
    const skipTally = ballotTally(vote.ballots, SKIP_BALLOT);
    const mySkipCount = ownChoices.filter((choice) => choice === SKIP_BALLOT).length;
    const canChoose = me.alive && !ownDone && remainingBallots > 0 && !game.ended;
    const skipButton = `<button type="button" class="vote-candidate-button vote-skip-button ${mySkipCount ? "selected" : ""}" data-vote-ballot="${SKIP_BALLOT}" ${canChoose ? "" : "disabled"}><span>투표 건너뛰기${mySkipCount ? ` · 내 표 ${mySkipCount}` : ""}</span><b>${skipTally}표</b></button>`;
    const livingCount = game.players.filter((player) => player.alive).length;
    const doneCount = Number.isFinite(vote.voterDoneCount)
      ? vote.voterDoneCount
      : ballotDoneCount(vote, (vote.eligibleVoterIds || game.players.filter((player) => player.alive).map((player) => player.id)).filter((id) => findPlayer(id)?.alive));
    const messages = (game.voteChat || []).map((message) => {
      const identity = message.authorId === "system" ? "" : avatarMarkup(message.nickname, message.avatarUrl, "vote-chat-avatar");
      const scrollKey = String(message.id || `${message.at || 0}-${message.authorId || message.nickname || ""}-${message.text || ""}`);
      return `<article class="vote-chat-message" data-feed-scroll-key="${esc(scrollKey)}">${identity}<div class="vote-chat-message-copy"><b>${esc(message.nickname)}</b><p>${esc(message.text)}</p></div></article>`;
    }).join("");
    body.innerHTML = `<div class="vote-intro vote-active-intro" data-feed-scroll-key="vote-intro"><b>투표 진행 중</b><p>남은 시간 ${formatTimer(vote.seconds)} · 투표 완료 ${doneCount} / ${livingCount}명</p><small>생존자 과반의 표가 모이면 바로 종료됩니다.</small></div><div class="vote-evidence-card" data-feed-scroll-key="vote-evidence"><b>지목 대상</b><p>${esc(vote.draft.nominees.filter((id) => findPlayer(id)?.alive).map((id) => findPlayer(id)?.nickname || "참가자").join(" · ") || "없음")}</p>${vote.draft.evidenceText ? `<p>${esc(vote.draft.evidenceText)}</p>` : ""}</div>${politicianControls}<div class="vote-candidate-list" data-feed-scroll-key="vote-candidates">${candidates}${skipButton}</div><div class="vote-chat-box" data-feed-scroll-key="vote-chat-box"><b>투표 토론</b><div class="vote-chat-feed">${messages || '<small>아직 메시지가 없습니다.</small>'}</div>${me.alive ? `<form id="voteChatForm"><input id="voteChatInput" maxlength="240" placeholder="의견을 입력하세요" value="${esc(state.voteChatDraft)}" /><button type="submit">보내기</button></form>` : '<small>탈락한 참가자는 투표 채팅에 참여할 수 없습니다.</small>'}</div>${ownDone ? `<div class="vote-approved-note" data-feed-scroll-key="vote-approved">내 투표 ${ownChoices.length}표가 반영되었습니다.</div>` : me.alive ? `<small class="vote-hint" data-feed-scroll-key="vote-hint">${isPolitician ? "남은 표를 같은 대상이나 건너뛰기에 나눠 투표할 수 있습니다." : "한 사람을 지목하거나 투표를 건너뛰세요."}</small>` : '<div class="vote-empty-card" data-feed-scroll-key="vote-hint">탈락했습니다. 투표 결과를 지켜보세요.</div>'}`;
    restoreFeedViewport(body, bodyViewport, "top");
    const nextVoteChatFeed = body.querySelector(".vote-chat-feed");
    restoreFeedViewport(nextVoteChatFeed, voteChatViewport || captureFeedViewport(nextVoteChatFeed), "bottom", "bottom");
    return;
  }
  const retry = vote.attemptsUsed < (vote.maxAttempts || 2);
  const remainingAttempts = Math.max(0, (vote.maxAttempts || 2) - vote.attemptsUsed);
  body.innerHTML = `<div class="vote-intro"><b>투표 기회 ${remainingAttempts}번 남음</b><p>투표 제안은 생존 인원의 40%가 찬성하면 시작합니다. 투표가 무효가 되면 남은 기회로 다시 제안할 수 있습니다.</p></div>${vote.lastResult ? `<div class="vote-result-note">${esc(vote.lastResult)}</div>` : ""}${retry && me.alive ? `<button type="button" class="vote-primary-button" data-vote-open>투표 제안하기 · ${remainingAttempts}번 남음</button>` : '<div class="vote-empty-card"><b>지금은 투표를 열 수 없습니다</b></div>'}`;
}

function renderVoteResultApp() {
  const result = state.game?.voteState?.lastResult || "투표 결과를 기다리는 중입니다.";
  $("voteResultWindowTitle").textContent = "투표가 종료되었습니다";
  $("voteResultWindowText").textContent = result;
}

function renderRulesApp() {
  const body = $("rulesAppBody");
  if (body) {
    body.innerHTML = buildRulesMarkup();
    body.scrollTop = 0;
    body.scrollLeft = 0;
  }
}

function formatTimer(seconds) { return `${String(Math.max(0, Math.floor(seconds / 60))).padStart(2, "0")}:${String(Math.max(0, seconds % 60)).padStart(2, "0")}`; }
function renderBlockList() {
  if (!state.game) return;
  const me = currentPlayer();
  const entries = [...me.blocks].map((id) => findPlayer(id)).filter(Boolean);
  $("blockList").innerHTML = entries.length ? entries.map((player) => `<div class="block-list-row"><span class="post-avatar">${esc(avatarLetter(player.nickname))}</span><span>${esc(player.nickname)}</span><button data-unblock-user="${esc(player.id)}">차단 해제</button></div>`).join("") : `<div class="empty-block-list">아직 차단한 사람이 없습니다.</div>`;
}

function blockPlayer(playerId) {
  const me = currentPlayer();
  const target = findPlayer(playerId);
  if (!state.game || state.game.ended || !me || !target || target.id === me.id) return;
  if (isOnlineRoom()) { onlineGameAction("block", { targetId: playerId }); return; }
  if (me.blocks.has(playerId)) {
    me.blocks.delete(playerId);
    toast(`${target.nickname}님의 차단을 해제했습니다.`);
  } else {
    me.blocks.add(playerId);
    toast(`${target.nickname}님을 차단했습니다.`);
  }
  renderGame();
}

function endGame(winner, detail) {
  if (!state.game || state.game.ended) return;
  state.game.ended = true;
  state.game.outcome = winner;
  clearInterval(state.game.timerId);
  const player = currentPlayer();
  const playerWon = (player.role === "mafia" && winner === "mafia") || (player.role === "citizen" && winner === "citizen");
  const points = playerWon ? (winner === "mafia" ? 100 : 20) : 0;
  if (points) {
    let scores = {};
    try { scores = JSON.parse(storeRead("blockout_scores", "{}")); } catch { scores = {}; }
    scores[state.userId] = Number(scores[state.userId] || 0) + points;
    storeWrite("blockout_scores", JSON.stringify(scores));
  }
  audit("game.finish");
  renderGame();
  renderRanking();
  const roleRows = state.game.players.map((item) => `<div class="modal-choice"><span>${esc(item.nickname)}</span><strong>${item.role === "mafia" ? "마피아" : "시민"}</strong></div>`).join("");
  const winnerText = winner === "mafia" ? "마피아 팀 승리" : winner === "citizen" ? "시민 팀 승리" : "무승부 · 게임 종료";
  const showResult = () => {
    showScreen("lobbyScreen");
    renderLobby();
    openModal({ title: winnerText, kicker: "MATCH RESULT / ROLE REVEAL", body: `<p>${esc(detail)}</p><p>${playerWon ? `내 점수 <strong>+${points}</strong>` : "이번 판 점수는 오르지 않았습니다."}</p><div class="modal-list">${roleRows}</div>`, confirmText: "대기실로", hideCancel: true, onConfirm: () => { showScreen("lobbyScreen"); renderLobby(); } });
  };
  if (state.screen === "gameScreen") queueGameCutin("end", winnerText, showResult, playerWon ? "win" : "lose");
  else showResult();
}

async function startNewRoomModal(values = {}) {
  const initialName = values.name || "막차 뒤 모임";
  const isSecretInitially = Boolean(values.secret);
  openModal({
    title: "방 만들기",
    kicker: "공개방 설정",
    body: `<p>방 이름을 정하고 친구를 초대하세요.</p><label class="section-kicker" for="newRoomName">방 이름</label><input class="modal-input" id="newRoomName" maxlength="28" value="${esc(initialName)}" autocomplete="off" /><label class="room-secret-toggle"><input type="checkbox" id="newRoomSecret" ${isSecretInitially ? "checked" : ""} /><span><b>비밀방</b><small>방 목록에 보이지 않고, 비밀번호를 아는 사람만 들어올 수 있습니다.</small></span></label><div id="newRoomPasswordField" class="room-secret-password ${isSecretInitially ? "" : "hidden"}"><label class="section-kicker" for="newRoomPassword">참가 비밀번호</label><input class="modal-input" id="newRoomPassword" type="password" minlength="4" maxlength="32" autocomplete="new-password" ${isSecretInitially ? "" : "disabled"} /><small>비밀방 링크를 받은 참가자에게 비밀번호를 알려주세요.</small></div>`,
    confirmText: "방 만들기",
    onConfirm: () => {
      const name = $("newRoomName")?.value.trim();
      const secret = Boolean($("newRoomSecret")?.checked);
      const password = $("newRoomPassword")?.value || "";
      if (!name) { toast("방 이름을 입력해 주세요."); startNewRoomModal({ name: initialName, secret }); return; }
      if (secret && (password.length < 4 || password.length > 32)) {
        toast("비밀방 비밀번호는 4~32자로 입력해 주세요.");
        startNewRoomModal({ name, secret });
        return;
      }
      newRoom(name, { secret, password });
    },
  });
  $("newRoomSecret")?.addEventListener("change", (event) => {
    const enabled = event.currentTarget.checked;
    $("newRoomPasswordField")?.classList.toggle("hidden", !enabled);
    const password = $("newRoomPassword");
    if (password) {
      password.disabled = !enabled;
      if (!enabled) password.value = "";
      else password.focus();
    }
  });
  $("newRoomName")?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); $("modalConfirm").click(); }
  });
  $("newRoomName")?.focus();
}

function continueToMatchmaking() {
  renderRanking();
  renderRoomList();
  showScreen("roomsScreen");
  audit("session.join", null);
}

async function saveParticipationConsent() {
  try {
    const response = await fetch("/api/consent", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accepted: true }) });
    if (!response.ok) throw new Error("consent endpoint unavailable");
    storeWrite("blockout_participation_consent_v1", "true");
    const result = await response.json();
    if (result.storage !== "supabase") toast("서버 로컬에 저장했습니다. Render Free에서는 재시작 후 초기화될 수 있어요.");
    return result.storage === "supabase";
  } catch {
    storeWrite("blockout_participation_consent_v1", "true");
    toast("저장 서버에 연결하지 못해 이 브라우저에서만 기억합니다.");
    return false;
  }
}

async function enterMatchmaking() {
  if (state.matchmakingPending) return;
  state.matchmakingPending = true;
  try {
    let status = null;
    try {
      const response = await fetch("/api/consent/status", { cache: "no-store", credentials: "same-origin" });
      if (response.ok) status = await response.json();
    } catch { /* static preview fallback */ }
    if (status?.consented) {
      if (state.googleProfile && !status.matches?.google) await saveParticipationConsent();
      else if (!status.matches?.ip && status.matches?.google) await saveParticipationConsent();
      continueToMatchmaking();
      return;
    }
    if (storeRead("blockout_participation_consent_v1", "false") === "true") {
      await saveParticipationConsent();
      continueToMatchmaking();
      return;
    }
    openModal({
      title: "참여 기록 안내",
      kicker: "ONLINE PLAY / PARTICIPATION LOG",
      body: `<p>온라인 대전 운영과 사후 분쟁 확인을 위해 참여 시각·방 코드·닉네임·접속 IP를 기록합니다. 참여 기록은 기본 30일 뒤 삭제되며, 채팅과 사진 내용은 이 로그에 포함하지 않습니다.</p><p>동의 여부는 접속 IP와 연결된 Google 계정 기준으로 기억해 같은 IP 또는 같은 Google 계정에서는 다시 묻지 않습니다. 식별 값은 서버에서 해시해 저장합니다.</p><label class="modal-choice"><input id="auditNoticeCheck" type="checkbox" /> 내용을 확인했습니다.</label>`,
      confirmText: "확인하고 계속",
      onConfirm: async () => {
        if (!$('auditNoticeCheck')?.checked) { toast("참여 기록 안내 확인을 선택해 주세요."); return; }
        await saveParticipationConsent();
        continueToMatchmaking();
      },
    });
  } finally {
    state.matchmakingPending = false;
  }
}

function buildRulesMarkup() {
  return `
    <h3 class="rules-flow-heading">승리 조건</h3>
    <div class="rules-grid rules-outcome-grid">
      <article class="rule-card rule-mafia"><small class="rule-number">MAFIA</small><h3>마피아 승리</h3><p>생존 마피아 수가 시민 수와 같거나 많아지면 승리합니다.</p></article>
      <article class="rule-card rule-citizen"><small class="rule-number">CITIZEN</small><h3>시민 승리</h3><p>마피아를 투표로 맞히거나, 전원 탈락시키거나, 시간까지 버티면 승리합니다.</p></article>
    </div>
    <h3 class="rules-flow-heading">한 판 진행 순서</h3>
    <ol class="rules-match-flow">
      <li><span>01</span><b>이동</b><p>지도에서 목적지를 골라 버스로 이동합니다.</p></li>
      <li><span>02</span><b>행동과 추리</b><p>시민은 위치 기록과 SNS를 비교합니다. 마피아는 시민을 암살하고 흔적을 관리합니다.</p></li>
      <li><span>03</span><b>투표</b><p>의심되는 마피아를 골라 투표를 합니다.</p></li>
    </ol>
    <details class="rules-details"><summary>자세히</summary>
    <section class="rules-section"><h3><span>01</span> 조작법</h3><div class="rules-control-grid">
      <article><b>지도와 버스</b><p>지도에서 목적지를 고르면 버스로 이동합니다. 도착 시간은 버스 앱과 빠른 행동 창에 표시됩니다.</p></article>
      <article><b>창 사용</b><p>앱 아이콘을 눌러 창을 엽니다. 제목 표시줄을 끌어 이동하고 오른쪽 아래 모서리를 끌어 크기를 조절하세요. ×는 닫기, 아래 작업표시줄은 열린 창 전환입니다.</p></article>
      <article><b>빠른 행동</b><p>직업 능력과 시설 버튼이 조건을 만족하면 나타납니다. 버튼 아래에서 쿨타임과 진행 상태를 확인하세요.</p></article>
      <article><b>시설</b><p>정비소·식당·교회는 바탕 화면에 나타난 앱에서, 전력 관리소·상수도 관리소는 빠른 행동 창에서 사용합니다.</p></article>
    </div></section>
    <section class="rules-section"><h3><span>02</span> 직업 능력</h3><p class="rules-section-note">직업은 비공개이며, 일반인 외에는 직업마다 한 명만 고를 수 있습니다.</p><div class="rules-job-list">
      <div><b>일반인</b><span>능력 없음</span></div><div><b>사칭</b><span>사망한 시민의 이름·사진·위치·채팅을 이어받음</span></div>
      <div><b>전력관리자</b><span>정전 즉시 복구. 마피아라면 시작 10분 뒤부터 10분마다 원격 해킹</span></div><div><b>선동가</b><span>5분마다 최대 4칸의 행인 시야를 6분간 강화</span></div>
      <div><b>SNS관리자</b><span>목격 글 검색·삭제, 전체 채팅에 메시지 고정</span></div><div><b>정치인</b><span>최대 2표를 대상과 건너뛰기에 나눠 투표합니다.</span></div>
      <div><b>버스노조</b><span>7분마다 버스를 2분 30초 중단합니다.</span></div><div><b>레이서</b><span>버스 속도가 2배입니다.</span></div>
    </div></section>
    <section class="rules-section"><h3><span>03</span> 상세 설명</h3><ol class="rules-flow">
      <li><b>지도</b><span>지도 한 칸은 500m × 500m입니다. 마피아는 모든 참가자 위치를 실시간으로 봅니다. 시민은 500m 안을 실시간으로 보고, 그 밖은 1분 30초마다 갱신되는 위치 기록으로 확인합니다. 정전 중에도 500m 안 위치는 보이며, 그 밖의 위치와 전력 관리소 외 시설은 가려집니다.</span></li>
      <li><b>마피아</b><span>순간이동은 게임 시작 6분 뒤 처음 사용할 수 있고, 이후 쿨타임도 6분입니다. 20m 안 시민이나 목격 행인을 암살할 수 있으며, 암살 쿨타임은 1초입니다.</span></li>
      <li><b>행인</b><span>지도 한 칸에는 약 1,000명의 행인이 있습니다. 각 행인은 10~30m 안의 암살이나 혈흔을 목격하면 0.8~4초 뒤 SNS에 알립니다.</span></li>
      <li><b>시설 행동</b><span>시설에 도착하면 이용할 수 있습니다. 정비소·식당·교회는 바탕 화면 앱에서, 전력 관리소·상수도 관리소는 빠른 행동 창에서 사용합니다.</span></li>
      <li><b>투표</b><span>생존 인원의 40%가 찬성하면 2분 동안 투표가 열립니다. 투표 기회는 한 판에 마피아 1명당 2번입니다. 생존자의 절반을 넘는 표가 한 대상이나 건너뛰기에 모이면 즉시 결과가 나옵니다.</span></li>
    </ol></section>
    <div class="rules-score-strip"><b>마피아 승리 <strong>+100점</strong></b><b>시민 승리 <strong>+20점</strong></b></div>
    </details>`;
}

function showRules() {
  openModal({ title: "게임 규칙", kicker: "한눈에 보기", body: buildRulesMarkup(), confirmText: "닫기", hideCancel: true });
}

function showCredits() {
  openModal({ title: "에셋과 외부 자료 출처", kicker: "CREDITS / ATTRIBUTION", body: `<p><strong>픽셀 표시 글꼴:</strong> Neo둥근모 (NeoDunggeunmo), Dalgona (Eunbin Jeong), SIL Open Font License 1.1. 제목과 짧은 화면 이름에 사용하며, 라이선스 전문은 assets/fonts/LICENSE-NeoDunggeunmo.txt에 있습니다.</p><p><strong>픽셀 SVG:</strong> 이 프로젝트 안에서 직접 만든 임시 벡터 에셋입니다. Gemini 웹에서 생성한 이미지는 아직 포함되지 않았습니다.</p><p><strong>버튼 클릭·키 입력음:</strong> Kenney, <a href="https://kenney.nl/assets/ui-audio" target="_blank" rel="noopener noreferrer">UI Audio</a> (CC0 1.0). 클릭음은 click1.wav, 키 입력음은 click3.wav를 사용합니다.</p><p><strong>게임 시작·종료음:</strong> Kenney, <a href="https://kenney.nl/assets/music-jingles" target="_blank" rel="noopener noreferrer">Music Jingles</a> (CC0 1.0). 시작에는 jingles_NES07, 승리에는 jingles_NES03, 패배에는 jingles_NES00을 사용합니다.</p><p><strong>한국어 음성 안내:</strong> 고정 안내 음성은 Qwen3-TTS로 생성했고, 투표 종료 컷인은 브라우저 한국어 음성으로 읽습니다. Qwen3-TTS는 <a href="https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice" target="_blank" rel="noopener noreferrer">모델 카드</a>에 Apache 2.0 라이선스로 표시되어 있으며, 사람 음성 녹음의 복제 없이 생성했습니다.</p>`, confirmText: "닫기", hideCancel: true });
}

async function applyGoogleProfile(user) {
  if (user && window.OnlineGame?.refreshIdentity) {
    try {
      const player = await window.OnlineGame.refreshIdentity();
      state.accountId = player?.rankingId || player?.id || state.userId;
      storeWrite("blockout_account_id", state.accountId);
    } catch { /* Google profile may still be used if ranking refresh is temporarily offline. */ }
  }
  if (!user) {
    state.accountId = state.userId;
    storeWrite("blockout_account_id", state.accountId);
  }
  state.googleProfile = user && typeof user.name === "string"
    ? { name: user.name.slice(0, 80), email: String(user.email || "").slice(0, 254), picture: typeof user.picture === "string" && /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(user.picture) ? user.picture : null }
    : null;
  if (window.OnlineGame?.connected) window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
  if (state.googleProfile && state.nickname === "게스트") setNickname(state.googleProfile.name);
  if (state.room) {
    const member = state.room.members.find((item) => item.id === state.userId);
    if (member) member.avatarUrl = state.googleProfile?.picture || null;
    renderLobby();
  }
  if (state.game) {
    const player = currentPlayer();
    if (player) player.avatarUrl = state.googleProfile?.picture || null;
    state.game.messages.forEach((message) => { if (message.authorId === state.userId) message.avatarUrl = state.googleProfile?.picture || null; });
    renderGame();
  }
  updateProfileUI();
}

async function loadGoogleAuthState() {
  if (state.googleConfigLoaded) return;
  state.googleConfigLoaded = true;
  try {
    const [configResponse, sessionResponse] = await Promise.all([
      fetch("/api/auth/config", { cache: "no-store", credentials: "same-origin" }),
      fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" }),
    ]);
    const config = configResponse.ok ? await configResponse.json() : { enabled: false };
    const session = sessionResponse.ok ? await sessionResponse.json() : { user: null };
    state.googleClientId = config.enabled && typeof config.clientId === "string" ? config.clientId : "";
    state.googleConfigReady = true;
    if (session.user) await applyGoogleProfile(session.user);
    else updateProfileUI();
  } catch {
    state.googleClientId = "";
    state.googleConfigReady = true;
    updateProfileUI();
  }
  if (!$('modalBackdrop').classList.contains("hidden") && $("googleSignInButton")) renderGoogleSignInButton();
}

function renderGoogleSignInButton(attempt = 0) {
  const host = $("googleSignInButton");
  if (!host || state.googleProfile) return;
  if (!state.googleClientId) {
    host.innerHTML = '<div class="google-setup-note"><b>Google 연결 설정이 필요합니다</b><span>서버의 GOOGLE_CLIENT_ID와 Google Cloud 허용 출처를 설정하면 연결할 수 있어요.</span></div>';
    return;
  }
  if (!window.google?.accounts?.id) {
    if (attempt >= 24) {
      host.innerHTML = '<div class="google-setup-note"><b>Google 로그인에 연결할 수 없습니다</b><span>Google Identity Services를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.</span></div>';
      return;
    }
    clearTimeout(state.googleRenderTimer);
    state.googleRenderTimer = setTimeout(() => renderGoogleSignInButton(attempt + 1), 350);
    return;
  }
  if (!state.googleInitialized) {
    window.google.accounts.id.initialize({ client_id: state.googleClientId, callback: handleGoogleCredential });
    state.googleInitialized = true;
  }
  host.replaceChildren();
  const buttonWidth = Math.min(330, Math.max(120, Math.floor(host.getBoundingClientRect().width || 330)));
  const buttonSize = buttonWidth < 220 ? "medium" : "large";
  window.google.accounts.id.renderButton(host, { type: "standard", theme: "outline", size: buttonSize, text: "continue_with", shape: "rectangular", width: buttonWidth, locale: "ko" });
}

async function handleGoogleCredential(response) {
  const credential = response?.credential;
  if (typeof credential !== "string" || credential.length > 8192) { toast("Google 인증 정보를 받지 못했습니다."); return; }
  try {
    const result = await fetch("/api/auth/google", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential }),
    });
    const payload = await result.json();
    if (!result.ok || !payload.user) { toast(payload.error || "Google 연결에 실패했습니다."); return; }
    await applyGoogleProfile(payload.user);
    toast("Google 프로필을 연결했습니다.");
    openGoogleConnectModal();
  } catch {
    toast("Google 연결 서버에 접근하지 못했습니다.");
  }
}

function openGoogleConnectModal() {
  if (state.googleProfile) {
    openModal({
      title: "Google 프로필 연결됨",
      kicker: "ACCOUNT / CONNECTED",
      body: '<div class="google-linked-card">' + avatarMarkup(state.googleProfile.name, state.googleProfile.picture, "google-linked-avatar") + '<span><b>' + esc(state.googleProfile.name) + '</b><small>' + esc(state.googleProfile.email) + '</small></span></div><p>Google 프로필 사진과 계정 이름을 게임 프로필에 사용합니다. 인증 토큰은 브라우저 저장소에 보관하지 않습니다.</p><button type="button" class="google-disconnect-button" id="googleDisconnectButton">Google 연결 해제</button>',
      confirmText: "닫기",
      hideCancel: true,
    });
    $("googleDisconnectButton").addEventListener("click", disconnectGoogleProfile);
    return;
  }
  openModal({
    title: "Google 계정 연결",
    kicker: "PROFILE / GOOGLE",
    body: '<p>Google 이름과 프로필 사진을 게임 프로필에 연결합니다.</p><div class="google-signin-holder" id="googleSignInButton"></div><small class="google-privacy-note">이메일은 표시용으로만 세션에 두고, Google 인증 토큰은 서버 검증 후 폐기합니다.</small>',
    confirmText: "닫기",
    hideCancel: true,
  });
  if (state.googleConfigLoaded) renderGoogleSignInButton();
  else loadGoogleAuthState();
}

async function disconnectGoogleProfile() {
  try {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" });
  } catch { /* clear local display even if the local server is offline */ }
  applyGoogleProfile(null);
  openModal({ title: "Google 연결 해제", kicker: "PROFILE / DISCONNECTED", body: "Google 프로필 사진과 계정 연결을 해제했습니다.", confirmText: "닫기", hideCancel: true });
}

function showProviderInfo(provider) {
  if (provider === "Google") { openGoogleConnectModal(); return; }
  const body = `<p>X 계정 연결은 X 개발자 앱과 Callback URL 설정이 필요합니다. 새 앱은 OAuth 2.0 Authorization Code Flow with PKCE 사용자 인증을 사용해야 합니다.</p><p>현재는 연결 설정 안내만 표시합니다.</p>`;
  openModal({ title: `${provider} 계정 연결`, kicker: "PROVIDER SETUP / NOT CONNECTED", body, confirmText: "확인", hideCancel: true });
}

function connectGoogleProfile() { openGoogleConnectModal(); }

function showSkinShop() {
  openModal({ title: "도트 프로필 스킨", kicker: "WEB STORE / PREVIEW", body: `<p>프로필 사진 스킨은 게임 안 채팅에 적용할 수 있도록 별도 상품으로 구성합니다.</p><p>현재는 결제 기능이 연결되지 않았습니다. 실제 구매를 열기 전에는 결제 사업자, 환불·미성년자 안내, 주문 내역 보안이 필요합니다.</p><div class="modal-choice"><span class="skin-swatch skin-default">B</span><span>기본 세이지 픽셀</span><strong>무료 미리보기</strong></div>`, confirmText: "닫기", hideCancel: true });
}

function exitGameToLobby() {
  if (!state.game || state.game.ended) { showScreen("lobbyScreen"); renderLobby(); return; }
  if (isOnlineRoom()) {
    openModal({ title: "온라인 대전에서 나가기", body: "이번 게임에서 나와 온라인 대전 방 목록으로 이동합니다.", confirmText: "온라인 대전으로", onConfirm: () => {
      state.onlineGameAbandoned = true;
      onlineGameAction("leave");
      stopOnlineTicker();
      showScreen("roomsScreen");
      renderRoomList();
    } });
    return;
  }
  openModal({ title: "게임에서 나가기", body: "이번 판에서 나와 온라인 대전 방 목록으로 이동합니다.", confirmText: "온라인 대전으로", onConfirm: () => { audit("session.leave"); state.game.ended = true; state.game = null; state.room = null; showScreen("roomsScreen"); renderRoomList(); } });
}

function stopOnlineTicker() {
  if (state.onlineTickerId !== null) clearInterval(state.onlineTickerId);
  state.onlineTickerId = null;
}

function startOnlineTicker() {
  if (state.onlineTickerId !== null) return;
  state.onlineTickerId = setInterval(() => {
    if (!isOnlineRoom() || !state.game || state.game.ended) {
      clearInterval(state.onlineTickerId);
      state.onlineTickerId = null;
      return;
    }
    const remainingSeconds = Math.max(0, Math.ceil((state.game.clientEndsAt - Date.now()) / 1000));
    state.game.seconds = remainingSeconds;
    updateClock();
    const vote = state.game.voteState;
    if (vote.status === "active") {
      vote.seconds = Math.max(0, Math.ceil((vote.clientEndsAt - Date.now()) / 1000));
      document.querySelectorAll(".vote-chat-countdown").forEach((clock) => {
        if (clock.dataset.voteAnnouncement === vote.id) clock.textContent = formatTimer(vote.seconds);
      });
      document.querySelectorAll(".vote-active-intro p").forEach((line) => {
        line.textContent = `남은 시간 ${formatTimer(vote.seconds)} · 투표 완료 ${Number(vote.voterDoneCount || 0)} / ${state.game.players.filter((player) => player.alive).length}명`;
      });
    } else if (vote.status === "proposal" && Number.isFinite(vote.proposalClientEndsAt)) {
      vote.proposalSeconds = Math.max(0, Math.ceil((vote.proposalClientEndsAt - Date.now()) / 1000));
      document.querySelectorAll(".vote-proposal-intro p").forEach((line) => {
        line.textContent = `${vote.draft?.botInitiated ? "봇 제안 · " : ""}찬성 ${vote.approvals.size}명 · ${state.game.voteQuorum || voteThreshold()}명이 되면 시작 · ${formatTimer(vote.proposalSeconds)} 남음`;
      });
    }
    const currentApp = state.game.currentApp;
    if (currentApp === "players") renderPlayersApp();
    if (appWindowIsOpen("map")) renderMapApp();
    if (appWindowIsOpen("transport")) renderTransportApp();
    if (appWindowIsOpen("social")) updateSocialAdminTimer();
    renderGameActionPanel();
    refreshActionNavigation();
    const remaining = state.game.seconds;
    $("gameTimer").textContent = formatTimer(remaining);
    const activeVote = vote.status === "active";
    $("gamePhase").textContent = activeVote ? "투표" : "추리";
    $("phoneModeLabel").textContent = activeVote ? "투표 중" : "추리 중";
    $("gameFooterMessage").textContent = "남은 시간 " + formatTimer(remaining);
    renderGameTaskbarNotice(state.game, currentPlayer());
    $("voteAppClock").textContent = vote.status === "active" ? formatTimer(vote.seconds) : "";
  }, 1000);
}

function showOnlineGameEnd(game) {
  if (!game || state.onlineShownEndAt === game.startedAt) return;
  state.onlineShownEndAt = game.startedAt;
  stopOnlineTicker();
  const player = currentPlayer();
  const won = Boolean(player && ((player.role === "mafia" && game.outcome === "mafia") || (player.role === "citizen" && game.outcome === "citizen")));
  const points = won ? (game.outcome === "mafia" ? 100 : 20) : 0;
  if (player) {
    let scores = {};
    try { scores = JSON.parse(storeRead("blockout_scores", "{}")); } catch { scores = {}; }
    scores[state.userId] = Number(player.score || 0);
    storeWrite("blockout_scores", JSON.stringify(scores));
    renderRanking();
  }
  const resultRows = [...game.players].sort((a, b) => Number(b.score || 0) - Number(a.score || 0)).map((item, index) => {
    const itemWon = (item.role === "mafia" && game.outcome === "mafia") || (item.role === "citizen" && game.outcome === "citizen");
    const earned = itemWon ? (game.outcome === "mafia" ? 100 : 20) : 0;
    const role = item.role === "mafia" ? "\uB9C8\uD53C\uC544" : "\uC2DC\uBBFC";
    return "<div class=\"modal-choice result-score-row\"><span>" + String(index + 1).padStart(2, "0") + " \u00B7 " + esc(item.nickname) + " \u00B7 " + role + "</span><strong>+" + earned + " \u00B7 " + Number(item.score || 0).toLocaleString() + " P</strong></div>";
  }).join("");
  const title = game.outcome === "mafia" ? "\uB9C8\uD53C\uC544 \uD300 \uC2B9\uB9AC" : game.outcome === "citizen" ? "\uC2DC\uBBFC \uD300 \uC2B9\uB9AC" : "\uBB34\uC2B9\uBD80 \u00B7 \uAC8C\uC784 \uC885\uB8CC";
  const showResult = () => {
    showScreen("lobbyScreen");
    renderLobby();
    openModal({
      title,
      kicker: "MATCH RESULT / SCORE",
      body: "<p>" + esc(game.endReason || "\uAC8C\uC784\uC774 \uC885\uB8CC\uB418\uC5C8\uC2B5\uB2C8\uB2E4.") + "</p><p>\uB0B4 \uD68D\uB4DD \uC810\uC218 <strong>+" + points + " P</strong></p><div class=\"modal-list result-score-list\">" + resultRows + "</div>",
      confirmText: "\uB300\uAE30\uC2E4\uB85C",
      hideCancel: true,
      onConfirm: () => { showScreen("lobbyScreen"); renderLobby(); },
    });
  };
  queueGameCutin("end", title, showResult, won ? "win" : "lose");
}

function applyOnlineSnapshot(snapshot) {
  if (!snapshot?.room || !snapshot.currentUser?.id) return;
  const previousRoomId = state.room?.id || null;
  const previousGame = state.game;
  const nextGame = snapshot.game;
  const pendingSubscriptionSave = state.pendingSubscriptionSave;
  if (nextGame && pendingSubscriptionSave && (nextGame.subscriptions || []).some((rule) =>
    rule.targetId === pendingSubscriptionSave.targetId && JSON.stringify(rule.cells) === JSON.stringify(pendingSubscriptionSave.cells))) {
    state.selectedSubscriptionCells = [];
    state.pendingSubscriptionSave = null;
  }
  const nextRoom = { ...snapshot.room, online: true };
  const isNewGame = Boolean(nextGame && nextGame.startedAt !== state.onlineLastStartedAt);
  const gameStarting = Boolean(nextGame && !nextGame.ended && (isNewGame || state.onlineStartCutinPending));
  const wasEnded = Boolean(previousGame?.ended);
  if (nextGame && isNewGame) {
    state.appUnread.chat = false;
    state.appUnread.social = false;
    state.appUnread.vote = false;
    state.appUnread.subscriptions = false;
    state.selectedSubscriptionCells = [];
    state.subscriptionGridPickMode = false;
    state.hiddenPlayerLocationIds.clear();
  } else if (nextGame && previousGame?.startedAt === nextGame.startedAt) {
    const previousMessageIds = new Set((previousGame.messages || []).map((message) => message.id));
    const hasNewMessage = (nextGame.messages || []).some((message) => message.id && !message.own && !previousMessageIds.has(message.id));
    if (hasNewMessage && !appWindowIsOpen("chat")) state.appUnread.chat = true;
    const previousPostIds = new Set((previousGame.socialFeed || []).map((post) => post.id));
    const hasNewPost = (nextGame.socialFeed || []).some((post) => post.id && !previousPostIds.has(post.id));
    if (hasNewPost && !appWindowIsOpen("social")) state.appUnread.social = true;
    const previousAlertIds = new Set((previousGame.subscriptionAlerts || []).map((alert) => alert.id));
    const newSubscriptionAlerts = (nextGame.subscriptionAlerts || []).filter((alert) => alert.id && !previousAlertIds.has(alert.id));
    for (const alert of newSubscriptionAlerts) {
      if (alert.kind === "social" && alert.postId) state.socialMapPins.add(alert.postId);
    }
    if (newSubscriptionAlerts.length && !appWindowIsOpen("subscriptions")) state.appUnread.subscriptions = true;
    const currentVote = nextGame.voteState;
    const priorVote = previousGame.voteState;
    const newProposal = currentVote?.status === "proposal"
      && (priorVote?.status !== "proposal" || priorVote?.proposalEndsAt !== currentVote.proposalEndsAt);
    if (newProposal && !appWindowIsOpen("vote")) state.appUnread.vote = true;
  }
  renderAppNotificationBadges();
  state.userId = snapshot.currentUser.id;
  storeWrite("blockout_user_id", state.userId);
  state.accountId = snapshot.currentUser.rankingId || state.userId;
  storeWrite("blockout_account_id", state.accountId);
  state.nickname = snapshot.currentUser.nickname || state.nickname;
  nextRoom.online = true;
  state.room = nextRoom;
  if (state.pendingSecretRoomId === nextRoom.id) state.pendingSecretRoomId = null;
  if (nextGame) {
    const voteStartedAt = Number(nextGame.voteState?.lastStartedAt || (nextGame.voteState?.status === "active" ? nextGame.voteState.startedAt : 0));
    if (!gameStarting && voteStartedAt && !state.onlineGameAbandoned) {
      const voteKey = `${nextGame.startedAt}:${voteStartedAt}`;
      if (state.onlineShownVoteKey !== voteKey) {
        state.onlineShownVoteKey = voteKey;
        queueGameCutin("vote", "투표가 시작되었습니다. 제한 시간은 2분입니다.", null, "start");
      }
    }
    const voteEndedNow = !gameStarting && previousGame?.voteState?.status === "active"
      && nextGame.voteState?.status === "idle" && Boolean(nextGame.voteState?.lastResult) && !state.onlineGameAbandoned;
    if (voteEndedNow) {
      const voteEndKey = `${nextGame.startedAt}:${nextGame.voteState.lastStartedAt || previousGame.voteState.startedAt}:${nextGame.voteState.lastResult}`;
      if (state.onlineShownVoteEndKey !== voteEndKey) {
        state.onlineShownVoteEndKey = voteEndKey;
        queueGameCutin("voteEnd", "투표가 종료되었습니다.", () => {
          renderVoteResultApp();
          focusPhoneAppWindow("voteResult");
        }, "win");
      }
    }
  }
  if (nextGame) {
    nextGame.timerId = null;
    const serverNow = Number(snapshot.serverNow) || Date.now();
    const reportedPhaseDeadline = Date.now() + Math.max(0, Number(nextGame.phaseEndsAt) - serverNow);
    nextGame.clientEndsAt = previousGame?.startedAt === nextGame.startedAt && previousGame.phase === nextGame.phase && Number.isFinite(previousGame.clientEndsAt)
      ? Math.min(previousGame.clientEndsAt, reportedPhaseDeadline)
      : reportedPhaseDeadline;
    const displayedPhaseSeconds = Math.max(0, Math.ceil((nextGame.clientEndsAt - Date.now()) / 1000));
    nextGame.seconds = displayedPhaseSeconds;
    if (nextGame.voteState?.status === "active") {
      const reportedVoteDeadline = Date.now() + Math.max(0, Number(nextGame.voteState.endsAt) - serverNow);
      nextGame.voteState.clientEndsAt = previousGame?.voteState?.id === nextGame.voteState.id && Number.isFinite(previousGame.voteState.clientEndsAt)
        ? Math.min(previousGame.voteState.clientEndsAt, reportedVoteDeadline)
        : reportedVoteDeadline;
      nextGame.voteState.seconds = Math.max(0, Math.ceil((nextGame.voteState.clientEndsAt - Date.now()) / 1000));
    } else if (nextGame.voteState?.status === "proposal") {
      const reportedProposalDeadline = Date.now() + Math.max(0, Number(nextGame.voteState.proposalEndsAt) - serverNow);
      const sameProposal = previousGame?.startedAt === nextGame.startedAt
        && previousGame.voteState?.status === "proposal"
        && previousGame.voteState?.proposalEndsAt === nextGame.voteState.proposalEndsAt;
      nextGame.voteState.proposalClientEndsAt = sameProposal && Number.isFinite(previousGame.voteState.proposalClientEndsAt)
        ? Math.min(previousGame.voteState.proposalClientEndsAt, reportedProposalDeadline)
        : reportedProposalDeadline;
      nextGame.voteState.proposalSeconds = Math.max(0, Math.ceil((nextGame.voteState.proposalClientEndsAt - Date.now()) / 1000));
    }
    nextGame.teleportClientReadyAt = Date.now() + Math.max(0, Number(nextGame.teleportReadyAt) - serverNow);
    nextGame.assassinationClientReadyAt = Date.now() + Math.max(0, Number(nextGame.assassinationReadyAt) - serverNow);
    nextGame.agitatorClientReadyAt = Date.now() + Math.max(0, Number(nextGame.agitatorReadyAt) - serverNow);
    nextGame.socialDeleteClientReadyAt = Date.now() + Math.max(0, Number(nextGame.socialDeleteReadyAt) - serverNow);
    nextGame.powerWorkerHackClientReadyAt = Date.now() + Math.max(0, Number(nextGame.powerWorkerHackReadyAt) - serverNow);
    nextGame.transitStopClientReadyAt = Date.now() + Math.max(0, Number(nextGame.transitStopReadyAt) - serverNow);
    if (nextGame.facilityTask?.completesAt) {
      nextGame.facilityTask.clientCompletesAt = Date.now() + Math.max(0, Number(nextGame.facilityTask.completesAt) - serverNow);
    }
    if (nextGame.world) {
      const restroomCacheKey = `blockout_map_restrooms_${nextGame.startedAt}`;
      if (Array.isArray(nextGame.world.restroomMapPoints)) storeWrite(restroomCacheKey, JSON.stringify(nextGame.world.restroomMapPoints));
      else {
        try {
          const cachedMapPoints = JSON.parse(storeRead(restroomCacheKey, "[]"));
          nextGame.world.restroomMapPoints = Array.isArray(cachedMapPoints) ? cachedMapPoints : [];
        } catch { nextGame.world.restroomMapPoints = []; }
      }
      nextGame.world.clientTransitNextMoveAt = Date.now() + Math.max(0, Number(nextGame.world.transit?.nextMoveAt) - serverNow);
      nextGame.world.clientTransitArrivalAt = Number.isFinite(Number(nextGame.world.transit?.arrivesAt)) && Number(nextGame.world.transit?.arrivesAt) > 0
        ? Date.now() + Math.max(0, Number(nextGame.world.transit.arrivesAt) - serverNow)
        : 0;
      nextGame.world.transitPausedClientUntil = Date.now() + Math.max(0, Number(nextGame.world.transitPausedUntil) - serverNow);
      nextGame.world.agitatorZones = (nextGame.world.agitatorZones || (nextGame.world.agitatorZone ? [nextGame.world.agitatorZone] : []))
        .map((region) => ({ ...region, clientActiveUntil: Date.now() + Math.max(0, Number(region.activeUntil) - serverNow) }));
      nextGame.world.agitatorZone = nextGame.world.agitatorZones[0] || null;
      nextGame.world.agitatorZoneClientUntil = nextGame.world.agitatorZone?.clientActiveUntil || 0;
      nextGame.world.facilityClientTimes = {
        powerActiveUntil: Date.now() + Math.max(0, Number(nextGame.world.facilities?.powerActiveUntil) - serverNow),
        waterActiveUntil: Date.now() + Math.max(0, Number(nextGame.world.facilities?.waterActiveUntil) - serverNow),
        powerReadyAt: Date.now() + Math.max(0, Number(nextGame.world.facilities?.power?.readyAt || 0) - serverNow),
        waterReadyAt: Date.now() + Math.max(0, Number(nextGame.world.facilities?.water?.readyAt || 0) - serverNow),
      };
      if (nextGame.world.facilityTask?.completesAt) {
        nextGame.world.facilityTask.clientCompletesAt = Date.now() + Math.max(0, Number(nextGame.world.facilityTask.completesAt) - serverNow);
      }
    }
    if (isNewGame) {
      state.localVoteDraft = null;
      state.selectedAgitatorRegions = [];
      state.quickActionsOpen = true;
      state.subscriptionSeenAlertIds = new Set();
      state.lastAssistantUiActionKey = "";
      state.assistantUiRunningKey = "";
      state.assistantUiExecution = null;
      state.assistantUiChurchPointerId = 0;
    }
    if (nextGame.voteState?.status === "idle" && state.localVoteDraft) {
      nextGame.voteState.status = "draft";
      nextGame.voteState.draft = state.localVoteDraft;
    } else if (nextGame.voteState?.status !== "idle") state.localVoteDraft = null;
    nextGame.currentApp = previousGame?.currentApp || "home";
    state.game = nextGame;
    const ownAssistantAction = nextGame.players.find((player) => player.id === snapshot.currentUser.id)?.assistantAction;
    if (!gameStarting && !nextGame.ended && !state.onlineGameAbandoned && ownAssistantAction?.id
      && currentPlayer()?.controlMode === "beginner") reflectAssistantGameAction(ownAssistantAction);
    else if (!ownAssistantAction?.id || nextGame.ended || state.onlineGameAbandoned || currentPlayer()?.controlMode === "manual") {
      state.assistantUiExecution = null;
      state.assistantUiRunningKey = "";
      state.lastAssistantUiActionKey = "";
      if (state.prayerLocalHolding) stopChurchPrayerHold(false);
      state.assistantUiChurchPointerId = 0;
    }
    updateClock();
    if (isNewGame) state.onlineLastStartedAt = nextGame.startedAt;
    if (gameStarting) {
      stopOnlineTicker();
      state.currentApp = "home";
      state.onlineLastStartedAt = nextGame.startedAt;
      state.onlineShownEndAt = 0;
      state.onlineShownLiveAt = 0;
      state.onlineShownVoteKey = "";
      state.onlineShownVoteEndKey = "";
      state.onlineStartCutinPending = false;
      state.onlineGameAbandoned = false;
      state.localVoteDraft = null;
      showScreen("gameScreen");
      setPhoneView("home");
      state.quickActionsOpen = true;
      renderGame();
      startOnlineTicker();
      queueGameCutin("start", "게임이 시작되었습니다.", null, "start");
    } else {
      const priorSystemMessages = new Set((previousGame?.messages || []).filter((message) => message.system).map((message) => message.id));
      const newAssassinationNotice = (nextGame.messages || []).find((message) => message.system && !priorSystemMessages.has(message.id) && String(message.text || "").endsWith("님이 암살당했습니다."));
      if (newAssassinationNotice) speechToast(newAssassinationNotice.text, "assassinated");
      const retainedTransitNotice = (previousGame?.messages || []).find((message) => message.localTransitArrival && Date.now() - Number(message.at || 0) < 90_000);
      nextGame.messages = (nextGame.messages || []).filter((message) => message.kind !== "transit-arrival");
      if (retainedTransitNotice) nextGame.messages.push(retainedTransitNotice);
      const ownArrival = nextGame.world?.lastTransitArrival;
      const previousOwnArrivalAt = Number(previousGame?.world?.lastTransitArrival?.at || 0);
      if (previousGame && ownArrival?.at && Number(ownArrival.at) !== previousOwnArrivalAt) {
        const arrivalText = "버스가 목적지에 도착했습니다.";
        const arrivalNotice = {
          id: `local-transit-arrival-${ownArrival.at}`, system: true, kind: "transit-arrival",
          localTransitArrival: true, text: arrivalText, at: Number(ownArrival.at),
        };
        nextGame.messages.push(arrivalNotice);
        speechToast(arrivalText, null, true);
      }
      if (!nextGame.ended && !state.onlineGameAbandoned && (state.screen === "roomsScreen" || state.screen === "lobbyScreen")) showScreen("gameScreen");
      if (!state.onlineGameAbandoned || nextGame.ended) renderGame();
      if (!nextGame.ended && !state.onlineGameAbandoned) startOnlineTicker();
      if (nextGame.ended && state.screen === "lobbyScreen") renderLobby();
      if (nextGame.ended && !wasEnded && !state.onlineGameAbandoned) showOnlineGameEnd(nextGame);
    }
  } else {
    state.game = null;
    state.onlineStartCutinPending = false;
    if (previousRoomId !== nextRoom.id || state.screen === "roomsScreen") {
      showScreen("lobbyScreen");
      renderLobby();
    } else if (state.screen === "lobbyScreen") renderLobby();
  }
}

function initializeOnlinePlay() {
  state.rooms = [];
  state.roomListConnectionFailed = false;
  setOnlineConnectionStatus("온라인 서버 연결 확인 중");
  renderRoomList();
  if (location.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) {
    const secure = new URL(location.href);
    secure.protocol = "https:";
    location.replace(secure.href);
    return;
  }
  window.addEventListener("online:status", (event) => {
    state.onlineConnected = Boolean(event.detail?.connected);
    state.roomListConnectionFailed = !state.onlineConnected;
    setOnlineConnectionStatus(state.onlineConnected ? "온라인 서버 연결됨" : "서버에 연결하지 못했습니다. 잠시 뒤 새로고침을 눌러 주세요.", !state.onlineConnected);
    renderRoomList();
    if (state.onlineConnected) window.OnlineGame.send("rooms.list");
  });
  window.addEventListener("online:ready", (event) => {
    state.onlineReady = true;
    state.roomListConnectionFailed = false;
    setOnlineConnectionStatus("온라인 서버 연결됨");
    const player = event.detail;
    if (player?.id) { state.userId = player.id; storeWrite("blockout_user_id", player.id); }
    state.accountId = player?.rankingId || player?.id || state.userId;
    storeWrite("blockout_account_id", state.accountId);
    window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    const inviteParams = new URLSearchParams(location.search);
    const invite = inviteParams.get("room");
    if (invite && !state.room) {
      if (inviteParams.get("secret") === "1") promptSecretRoomPassword(invite);
      else window.OnlineGame.send("room.join", { roomId: invite });
    } else window.OnlineGame.send("rooms.list");
  });
  window.addEventListener("online:rooms", (event) => {
    state.rooms = (Array.isArray(event.detail) ? event.detail : []).map((room) => ({ ...room, online: true }));
    renderRoomList();
  });
  window.addEventListener("online:ranking", (event) => {
    state.onlineRanking = Array.isArray(event.detail) ? event.detail : [];
    renderRanking();
  });
  window.addEventListener("online:snapshot", (event) => applyOnlineSnapshot(event.detail));
  window.addEventListener("online:left", (event) => {
    const wasKicked = Boolean(event.detail?.kicked);
    state.room = null;
    state.game = null;
    state.onlineLastStartedAt = 0;
    state.onlineShownEndAt = 0;
    state.onlineShownLiveAt = 0;
    state.onlineShownVoteKey = "";
    state.onlinePrepStartedAt = 0;
    state.onlineStartCutinPending = false;
    stopOnlineTicker();
    showScreen("roomsScreen");
    renderRoomList();
    if (wasKicked) toast("방에서 강퇴되었습니다. 해당 방에는 다시 참가할 수 없습니다.");
  });
  window.addEventListener("online:error", (event) => {
    state.onlineStartCutinPending = false;
    if (state.pendingSubscriptionSave) {
      state.pendingSubscriptionSave = null;
      if (appWindowIsOpen("subscriptions")) renderSubscriptionsApp();
    }
    const message = String(event.detail?.message || "");
    if (!state.pendingSecretRoomId && message.includes("비밀방 비밀번호를 입력해 주세요.")) {
      const inviteRoomId = new URLSearchParams(location.search).get("room");
      if (inviteRoomId) {
        promptSecretRoomPassword(inviteRoomId);
        return;
      }
    }
    if (state.pendingSecretRoomId && message.includes("비밀번호가 올바르지 않습니다.")) {
      toast(message);
      promptSecretRoomPassword(state.pendingSecretRoomId);
      return;
    }
    if (state.screen === "lobbyScreen") renderLobby();
    toast(event.detail?.message || "온라인 요청을 처리하지 못했습니다.");
  });
  window.OnlineGame.connect({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null }).then((player) => {
    state.onlineReady = true;
    state.onlineConnected = true;
    state.roomListConnectionFailed = false;
    if (player?.id) { state.userId = player.id; storeWrite("blockout_user_id", player.id); }
    state.accountId = player?.rankingId || player?.id || state.userId;
    storeWrite("blockout_account_id", state.accountId);
    window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    window.OnlineGame.send("rooms.list");
  }).catch((error) => {
    state.onlineReady = false;
    state.onlineConnected = false;
    state.roomListConnectionFailed = true;
    setOnlineConnectionStatus("서버에 연결하지 못했습니다. 잠시 뒤 새로고침을 눌러 주세요.", true);
    renderRoomList();
  });
}

function setOnlineConnectionStatus(message, failed = false) {
  state.roomListConnectionFailed = Boolean(failed);
  const element = $("onlineConnectionStatus");
  if (element) element.textContent = message;
  const retry = $("retryOnlineConnection");
  if (retry) retry.classList.toggle("hidden", !failed);
  const notice = $("taskbarNotice");
  if (notice) notice.textContent = message;
  if ($("roomList")) renderRoomList();
}

async function retryOnlineConnection() {
  const button = $("retryOnlineConnection");
  if (button) button.disabled = true;
  state.roomListConnectionFailed = false;
  renderRoomList();
  setOnlineConnectionStatus("온라인 서버 연결 다시 시도 중");
  try {
    const player = await window.OnlineGame.connect({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    state.onlineReady = true;
    state.onlineConnected = true;
    state.roomListConnectionFailed = false;
    if (player?.id) { state.userId = player.id; storeWrite("blockout_user_id", player.id); }
    state.accountId = player?.rankingId || player?.id || state.userId;
    storeWrite("blockout_account_id", state.accountId);
    window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    window.OnlineGame.send("rooms.list");
    setOnlineConnectionStatus("온라인 서버 연결됨");
  } catch (error) {
    state.onlineReady = false;
    state.onlineConnected = false;
    state.roomListConnectionFailed = true;
    setOnlineConnectionStatus("서버에 연결하지 못했습니다. 잠시 뒤 새로고침을 눌러 주세요.", true);
    renderRoomList();
  } finally {
    if (button) button.disabled = false;
  }
}

function setupEvents() {
  ensureRoomPresetControls();
  setupGameAppWindowInteractions();
  setupFacilityPuzzleInteractions();
  window.addEventListener("resize", () => {
    if (state.tutorialMode) {
      positionTutorialInstructionBar();
      scheduleTutorialInstructionLayout();
    }
  });
  let tutorialPositionFrame = 0;
  const scheduleTutorialPosition = () => {
    if (!state.tutorialMode || tutorialPositionFrame) return;
    tutorialPositionFrame = requestAnimationFrame(() => {
      tutorialPositionFrame = 0;
      positionTutorialInstructionBar();
    });
  };
  window.addEventListener("scroll", () => {
    scheduleTutorialPosition();
  }, { capture: true, passive: true });
  window.visualViewport?.addEventListener("resize", scheduleTutorialPosition, { passive: true });
  window.visualViewport?.addEventListener("scroll", scheduleTutorialPosition, { passive: true });
  if (window.ResizeObserver) {
    const instructionBar = $("tutorialInstructionBar");
    if (instructionBar) new ResizeObserver(scheduleTutorialPosition).observe(instructionBar);
  }
  document.addEventListener("pointerdown", unlockGameAudio, true);
  document.addEventListener("keydown", unlockGameAudio, true);
  $("homeBrand").addEventListener("click", (event) => {
    event.preventDefault();
    if (state.screen === "gameScreen" && state.game && !state.game.ended) exitGameToLobby();
    else if (state.screen === "lobbyScreen" && state.room) leaveLobby();
    else showScreen("homeScreen");
  });
  $("taskbarStartButton").addEventListener("click", () => {
    if (state.screen !== "homeScreen") showScreen("homeScreen");
    $("startMenuWindow").classList.remove("hidden");
  });
  $("taskbarActiveWindow").addEventListener("click", () => {
    if (state.screen === "roomsScreen" || state.screen === "lobbyScreen") showScreen(state.screen);
    else { showScreen("homeScreen"); $("startMenuWindow").classList.remove("hidden"); }
  });
  $("onlineMatchButton").addEventListener("click", enterMatchmaking);
  $("rulesButton").addEventListener("click", showRules);
  $("creditsButton").addEventListener("click", showCredits);
  $("tutorialButton").addEventListener("click", openTutorialChapterPicker);
  $("tutorialPickerClose").addEventListener("click", closeTutorialChapterPicker);
  $("tutorialChapterPicker").addEventListener("click", (event) => {
    const button = event.target.closest("[data-tutorial-chapter]");
    if (button) startTutorial(Number(button.dataset.tutorialChapter));
  });
  $("tutorialChapterButton").addEventListener("click", returnToTutorialChapters);
  $("tutorialSkipButton").addEventListener("click", closeTutorial);
  $("tutorialPreviousButton").addEventListener("click", moveTutorialStepBackward);
  $("tutorialNextButton").addEventListener("click", moveTutorialStepForward);
  $("gameTaskbarNotice").addEventListener("click", () => {
    if (state.tutorialMode && state.tutorialNoticeNeedsClick) {
      state.tutorialNoticeNeedsClick = false;
      renderTutorialStep();
      renderGameTaskbarNotice(state.game, currentPlayer());
      restoreTutorialTargetHighlight();
      closeGameActionPicker();
      return;
    }
    if (state.gameActionPickerOpen) {
      closeGameActionPicker();
      return;
    }
    renderGameTaskbarNotice(state.game, currentPlayer());
    restoreTutorialTargetHighlight();
    openGameActionPicker();
  });
  $("gameControlModeToggle").addEventListener("click", () => {
    const me = currentPlayer();
    if (state.tutorialMode || !isOnlineRoom() || !me || !state.game || state.game.ended) return;
    const nextMode = me.controlMode === "manual" ? "beginner" : "manual";
    onlineSend("room.control.mode", { mode: nextMode });
    toast(nextMode === "beginner"
      ? "AUTO 모드 켜짐 · 채팅을 제외한 게임 조작을 AI가 대신합니다."
      : "AUTO 모드 꺼짐 · 직접 게임을 조작합니다.");
  });
  $("gameQuestChooseButton")?.addEventListener("click", executeGameQuestCardAction);
  $("gameActionPickerClose").addEventListener("click", closeGameActionPicker);
  $("gameActionPickerList").addEventListener("click", (event) => {
    const tutorialChoice = event.target.closest("[data-tutorial-action-step]");
    if (tutorialChoice && state.tutorialMode) {
      moveTutorialToStep(Number(tutorialChoice.dataset.tutorialActionStep));
      return;
    }
    const actionChoice = event.target.closest("[data-game-action-index]");
    if (!actionChoice) return;
    if (actionChoice.dataset.gameQuestNone === "true") {
      state.gameTaskbarQuestEnabled = false;
      state.gameTaskbarRecommendation = "";
      if (state.gameActionNavigation?.type === "recommendation") state.gameActionNavigation = null;
      closeGameActionPicker();
      refreshActionNavigation();
      renderGameTaskbarNotice(state.game, currentPlayer());
      return;
    }
    const selector = actionChoice.dataset.gameActionSelector || "#openPlayers";
    const urgent = actionChoice.classList.contains("urgent");
    const label = actionChoice.querySelector("b")?.textContent || "";
    if (urgent && state.gameActionNavigation) {
      state.gameActionNavigation.selector = selector;
    } else {
      state.gameTaskbarQuestEnabled = true;
      state.gameTaskbarCompletedRecommendations = state.gameTaskbarCompletedRecommendations.filter((action) => action !== label);
      if (!state.gameTaskbarRecommendationPool.includes(label)) state.gameTaskbarRecommendationPool.push(label);
      startGameRecommendation(label);
    }
    closeGameActionPicker();
    refreshActionNavigation();
    renderGameTaskbarNotice(state.game, currentPlayer());
  });
  document.addEventListener("click", captureTutorialClick, true);
  document.addEventListener("keydown", captureTutorialKey, true);
  $("createRoomButton").addEventListener("click", startNewRoomModal);
  $("refreshRooms").addEventListener("click", () => {
    if (!window.OnlineGame?.connected) {
      setOnlineConnectionStatus("서버에 연결하지 못했습니다. 잠시 뒤 새로고침을 눌러 주세요.", true);
      toast("서버 연결을 확인한 뒤 다시 시도해 주세요.");
      return;
    }
    window.OnlineGame.send("rooms.list");
    toast("방 목록을 불러오는 중입니다.");
  });
  $("retryOnlineConnection").addEventListener("click", retryOnlineConnection);
  $("roomsWindowClose").addEventListener("click", () => showScreen("homeScreen"));
  $("lobbyWindowClose").addEventListener("click", leaveLobby);
  $("showRankingButton").addEventListener("click", showRankingWindow);
  $("roomList").addEventListener("click", (event) => { const button = event.target.closest("[data-join-room]"); if (!button) return; const seed = state.rooms.find((room) => room.id === button.dataset.joinRoom); if (seed) joinRoom(seed); });
  document.querySelectorAll("[data-go=home]").forEach((button) => button.addEventListener("click", () => showScreen("homeScreen")));
  $("leaveLobbyTop").addEventListener("click", leaveLobby);
  $("disbandRoom").addEventListener("click", disbandRoom);
  $("transferHost").addEventListener("click", transferHost);
  $("startMatchButton").addEventListener("click", startMatch);
  $("gameDurationRange").addEventListener("input", (event) => {
    if (!state.room || state.room.hostId !== state.userId) return;
    state.room.durationMinutes = Math.min(60, Math.max(10, Number(event.target.value) || 20));
    $("gameDurationOutput").textContent = durationLabel(state.room.durationMinutes);
    $("lobbyDurationDisplay").textContent = durationLabel(state.room.durationMinutes);
    syncOnlineRoomSettings();
  });
  $("mafiaCountRange").addEventListener("input", (event) => {
    setMafiaCount(event.target.value);
  });
  $("mafiaCountDown").addEventListener("click", () => setMafiaCount(Number($("mafiaCountRange").value) - 1));
  $("mafiaCountUp").addEventListener("click", () => setMafiaCount(Number($("mafiaCountRange").value) + 1));
  $("loadRoomPresetButton").addEventListener("click", applyRoomPreset);
  $("saveRoomPresetButton").addEventListener("click", saveCurrentRoomPreset);
  $("roomJobBanList").addEventListener("change", (event) => {
    const randomizeAll = event.target.closest("[data-randomize-all-jobs]");
    if (randomizeAll) {
      if (!randomizeAll.checked) return;
      if (!state.room || !isOnlineRoom() || state.room.hostId !== state.userId || state.room.gameActive || !state.room.members.length) {
        randomizeAll.checked = false;
        return;
      }
      randomizeAll.disabled = true;
      onlineSend("room.jobs.randomize");
      toast("전원 랜덤 배정을 요청했습니다. 각자 자신의 직업만 확인할 수 있습니다.");
      window.setTimeout(() => {
        if (randomizeAll.isConnected) {
          randomizeAll.checked = false;
          randomizeAll.disabled = !state.room || state.room.hostId !== state.userId || state.room.gameActive;
        }
      }, 600);
      return;
    }
    const checkbox = event.target.closest("[data-banned-job]");
    if (!checkbox || !state.room || state.room.hostId !== state.userId) return;
    const banned = new Set(state.room.bannedJobs || []);
    if (checkbox.checked) banned.add(checkbox.dataset.bannedJob);
    else banned.delete(checkbox.dataset.bannedJob);
    state.room.bannedJobs = [...banned];
    renderLobby();
    syncOnlineRoomSettings(true);
  });
  $("copyInvite").addEventListener("click", copyInvite);
  $("lobbyChatForm").addEventListener("submit", (event) => { event.preventDefault(); addLobbyChat($("lobbyChatInput").value); $("lobbyChatInput").value = ""; });
  $("profileButton").addEventListener("click", () => { const open = $("profileMenu").classList.toggle("hidden") === false; $("profileButton").setAttribute("aria-expanded", String(open)); });
  document.querySelectorAll(".provider-option").forEach((button) => button.addEventListener("click", () => showProviderInfo(button.dataset.provider)));
  $("openSkinShop").addEventListener("click", showSkinShop);
  $("phoneSkinShop").addEventListener("click", showSkinShop);
  $("saveNickname").addEventListener("click", () => setNickname($("profileNicknameInput").value));
  $("googleProfileConnect").addEventListener("click", connectGoogleProfile);
  for (const [id, view] of [
    ["openVote", "vote"], ["openRulesApp", "rules"], ["openPlayers", "players"], ["openMap", "map"],
    ["openSNS", "social"], ["openSubscriptions", "subscriptions"], ["openTransport", "transport"], ["openGarageApp", "garage"],
    ["openRestaurantApp", "restaurant"], ["openChurchApp", "church"],
  ]) {
    bindPointerFirstAction($(id), "button", () => `app:${view}`, () => togglePhoneAppWindow(view));
  }
  const runQuickAction = (button) => {
    if (!button || button.disabled) return;
    const action = button.dataset.gameQuickAction;
    if (action === "mafia-teleport") {
      setPhoneView("players");
      toast("참가자 프로필을 열고 위치 순간이동을 선택하세요.");
    } else if (action === "players") setPhoneView("players");
    else if (action === "transport") setPhoneView("transport");
    else if (action === "social") setPhoneView("social");
    else if (action === "chat-pin") {
      setPhoneView("chat");
      window.setTimeout(() => $("chatPinInput")?.focus(), 0);
    }
    else if (action === "vote") setPhoneView("vote");
    else if (action === "agitator") {
      setPhoneView("map");
      toast("지도에서 칸을 고른 다음 ‘선택 칸 최소 시야 +10m’를 누르세요.");
    } else if (action === "power-repair") onlineGameAction("facility.action", { action: "power.repair" });
    else if (action === "power-hack") onlineGameAction("facility.action", { action: "power.hack" });
    else if (action === "water-shut") onlineGameAction("facility.action", { action: "water.shut" });
    else if (action === "restroom-clean") onlineGameAction("restroom.clean", { restroomId: button.dataset.gameQuickTarget });
    else if (action === "impersonator-release") onlineGameAction("impersonator.release");
    else if (action === "bus-stop") onlineGameAction("transit.pause");
  };
  bindPointerFirstAction($("gameQuickActionButtons"), "[data-game-quick-action]", (button) => `quick:${button.dataset.gameQuickAction}`, runQuickAction);
  const prayerHand = $("churchPrayerHand");
  const prayerTrack = $("churchPrayerTrack");
  prayerHand.addEventListener("pointerdown", (event) => {
    if (!state.prayerUiOpen || !state.game || state.game.ended) return;
    event.preventDefault();
    if (state.prayerLocalHolding) stopChurchPrayerHold(true, false);
    const handBounds = prayerHand.getBoundingClientRect();
    state.prayerDragOffsetX = event.clientX - (handBounds.left + handBounds.width / 2);
    state.prayerDragOffsetY = event.clientY - (handBounds.top + handBounds.height / 2);
    state.prayerDragPointerId = event.pointerId;
    try { prayerHand.setPointerCapture(event.pointerId); } catch { /* synthetic assistant prayer hold does not own a native pointer */ }
  });
  prayerHand.addEventListener("pointermove", (event) => {
    if (state.prayerDragPointerId !== event.pointerId) return;
    const bounds = prayerTrack.getBoundingClientRect();
    const handBounds = prayerHand.getBoundingClientRect();
    const width = Math.max(1, bounds.width);
    const height = Math.max(1, bounds.height);
    const halfWidth = handBounds.width / 2;
    const halfHeight = handBounds.height / 2;
    const centerX = Math.max(halfWidth, Math.min(width - halfWidth, event.clientX - bounds.left - state.prayerDragOffsetX));
    const centerY = Math.max(halfHeight, Math.min(height - halfHeight, event.clientY - bounds.top - state.prayerDragOffsetY));
    const ratio = centerY / height;
    const safeBoundary = height * 0.43 - halfHeight;
    prayerHand.style.left = `${Math.round(centerX / width * 100)}%`;
    prayerHand.style.top = `${Math.round(ratio * 100)}%`;
    state.prayerHandRatio = ratio;
    if (centerY <= safeBoundary) startChurchPrayerHold();
    else stopChurchPrayerHold(true, false);
  });
  const finishPrayerDrag = (event) => {
    if (state.prayerDragPointerId !== event.pointerId) return;
    state.prayerDragPointerId = null;
    // Prayer only counts while the pointer is held in the green zone.
    // Releasing anywhere resets both the timer and the draggable immediately.
    stopChurchPrayerHold(true, true);
  };
  prayerHand.addEventListener("pointerup", finishPrayerDrag);
  prayerHand.addEventListener("pointercancel", finishPrayerDrag);
  prayerHand.addEventListener("lostpointercapture", finishPrayerDrag);
  $("openBlockedFromPlayers").addEventListener("click", () => setPhoneView("blocked"));
  const runPlayerAction = (button) => {
    const assassination = button.matches("[data-assassinate-target]") ? button : null;
    if (assassination) { onlineGameAction("mafia.assassinate", { targetId: assassination.dataset.assassinateTarget }); return; }
    const routeTarget = button.matches("[data-open-transit-map]") ? button : null;
    if (routeTarget) {
      state.selectedMapTransitDestination = null;
      state.transitDestinationPickMode = true;
      setPhoneView("map");
      toast("지도에서 표시된 핀을 버스 목적지로 고르세요.");
      return;
    }
    const bodyButton = button.matches("[data-possess-body]") ? button : null;
    if (bodyButton) { onlineGameAction("impersonator.possess", { targetId: bodyButton.dataset.possessBody }); return; }
    const teleport = button.matches("[data-teleport-x]") ? button : null;
    if (teleport) onlineGameAction("mafia.teleport", { x: Number(teleport.dataset.teleportX), y: Number(teleport.dataset.teleportY) });
  };
  bindPointerFirstAction($("gamePlayersAppList"), "[data-assassinate-target], [data-open-transit-map], [data-possess-body], [data-teleport-x]",
    (button) => {
      const targetId = button.dataset.assassinateTarget || button.dataset.possessBody;
      if (targetId) return `player:${targetId}`;
      if (button.dataset.teleportX !== undefined) return `player:teleport:${button.dataset.teleportX}:${button.dataset.teleportY}`;
      return "player:route";
    }, runPlayerAction);
  $("gamePlayersAppList").addEventListener("click", (event) => {
    const backToPlayers = event.target.closest("[data-player-list-back]");
    if (backToPlayers) {
      state.selectedPlayerId = null;
      renderPlayersApp();
      return;
    }
    const openPlayerDetail = event.target.closest("[data-open-player-detail]");
    if (openPlayerDetail) {
      state.playerListScrollTop = $("gamePlayersAppList").scrollTop;
      state.selectedPlayerId = openPlayerDetail.dataset.openPlayerDetail;
      renderPlayersApp();
      return;
    }
    const button = event.target.closest("[data-block-user]");
    if (button) blockPlayer(button.dataset.blockUser);
    const locationToggle = event.target.closest("[data-hide-player-location]");
    if (locationToggle) {
      const playerId = locationToggle.dataset.hidePlayerLocation;
      if (state.hiddenPlayerLocationIds.has(playerId)) state.hiddenPlayerLocationIds.delete(playerId);
      else state.hiddenPlayerLocationIds.add(playerId);
      if (appWindowIsOpen("map")) renderMapApp();
      renderPlayersApp();
      return;
    }
  });
  const runBystanderAction = (button) => {
    const approach = button.matches("[data-bystander-approach]") ? button : null;
    if (approach) {
      const accepted = onlineGameAction("transport.destination", {
        x: Number(approach.dataset.targetX), y: Number(approach.dataset.targetY),
      });
      if (accepted) {
        setPhoneView("transport");
        toast("행인 위치로 이동합니다. 20m 안에 도착하면 암살할 수 있습니다.");
      }
      return;
    }
    const assassination = button.matches("[data-assassinate-target]") ? button : null;
    if (assassination) onlineGameAction("mafia.assassinate", { targetId: assassination.dataset.assassinateTarget });
  };
  bindPointerFirstAction($("mafiaBystanderList"), "[data-bystander-approach], [data-assassinate-target]",
    (button) => button.dataset.assassinateTarget ? `bystander:${button.dataset.assassinateTarget}` : `bystander:approach:${button.dataset.targetX}:${button.dataset.targetY}`, runBystanderAction);
  $("onlineMatchButton").addEventListener("focus", () => $("profileMenu").classList.add("hidden"));
  $("exitGameButton").addEventListener("click", exitGameToLobby);
  bindPointerFirstAction($("openMessenger"), "button", () => "app:chat", () => togglePhoneAppWindow("chat"));
  document.querySelectorAll("[data-phone-home]").forEach((button) => bindPointerFirstAction(button, "button",
    () => `app-home:${button.closest(".phone-app")?.id || "window"}`, () => closePhoneAppWindow(button.closest(".phone-app"))));
  bindPointerFirstAction($("minimizeGameApps"), "button", () => "desktop:minimize", minimizePhoneAppWindows);
  bindPointerFirstAction($("toggleQuickActions"), "button", () => "desktop:quick-actions", toggleQuickActions);
  bindPointerFirstAction($("closeGameActionPanel"), "button", () => "desktop:close-quick-actions", () => setQuickActionsOpen(false));
  $("lobbyPlayerList").addEventListener("change", (event) => {
    const select = event.target.closest("[data-job-select]");
    if (!select || !state.room || !select.value) return;
    if (select.value === "__random_self__") {
      const member = state.room.members.find((candidate) => candidate.id === select.dataset.jobPlayerId);
      const currentJobId = member?.jobId || "civilian";
      const eligibleJobs = [...select.options]
        .filter((option) => option.value && !option.disabled && !option.value.startsWith("__random_"))
        .map((option) => option.value);
      const alternatives = eligibleJobs.filter((jobId) => jobId !== currentJobId);
      const choices = alternatives.length ? alternatives : eligibleJobs;
      select.value = currentJobId;
      if (!member || !choices.length) {
        toast("선택할 수 있는 직업이 없습니다.");
        return;
      }
      const jobId = choices[Math.floor(Math.random() * choices.length)];
      onlineSend("room.job.select", { jobId, playerId: member.id });
      toast("랜덤 직업 배정을 요청했습니다.");
      return;
    }
    if (isOnlineRoom()) onlineSend("room.job.select", { jobId: select.value, playerId: select.dataset.jobPlayerId });
  });
  $("lobbyPlayerList").addEventListener("click", (event) => {
    const modeButton = event.target.closest("[data-control-mode-toggle]");
    const room = state.room;
    if (modeButton && room && isOnlineRoom() && !room.gameActive) {
      const own = room.members.find((candidate) => candidate.id === state.userId);
      const nextMode = own?.controlMode === "manual" ? "beginner" : "manual";
      onlineSend("room.control.mode", { mode: nextMode });
      toast(nextMode === "beginner"
        ? "AUTO 모드 켜짐 · AI가 앱을 열고 필요한 버튼을 순서대로 눌러 행동합니다. 채팅은 직접 입력하세요."
        : "AUTO 모드 꺼짐 · 이동·시설·직업 능력·투표를 직접 조작합니다.");
      return;
    }
    const button = event.target.closest("[data-kick-player]");
    if (!button || !room || room.hostId !== state.userId || room.gameActive) return;
    const member = room.members.find((candidate) => candidate.id === button.dataset.kickPlayer);
    if (!member || member.id === state.userId) return;
    openModal({
      title: "참가자 강퇴",
      body: `${esc(member.nickname)}${member.isBot ? " 봇" : ""}을 방에서 강퇴할까요?<p>강퇴된 참가자는 이 방이 유지되는 동안 다시 참가할 수 없습니다.</p>`,
      confirmText: "강퇴",
      onConfirm: () => onlineSend("room.kick", { playerId: member.id }),
    });
  });
  $("addBotButton").addEventListener("click", () => {
    if (state.room?.hostId === state.userId && !state.room.gameActive) onlineSend("room.bot.add");
  });
  const gangnamMap = $("gangnamMap");
  gangnamMap.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || state.mapGesture) return;
    const interactivePin = event.target.closest?.('[data-transit-destination="true"]');
    if (interactivePin && gangnamMap.contains(interactivePin)) return;
    state.mapGesture = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      moved: false,
    };
    try { gangnamMap.setPointerCapture(event.pointerId); } catch { /* the map still works without pointer capture */ }
  });
  gangnamMap.addEventListener("pointermove", (event) => {
    const gesture = state.mapGesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const deltaFromStart = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY);
    if (!gesture.moved && deltaFromStart < 4) return;
    gesture.moved = true;
    gangnamMap.classList.add("is-panning");
    const svg = gangnamMap.querySelector(".gangnam-map-svg");
    const bounds = svg?.getBoundingClientRect();
    if (!svg || !bounds?.width || !bounds?.height) return;
    const visibleSize = 600 / state.mapCamera.scale;
    const deltaX = (event.clientX - gesture.lastX) * visibleSize / bounds.width;
    const deltaY = (event.clientY - gesture.lastY) * visibleSize / bounds.height;
    gesture.lastX = event.clientX;
    gesture.lastY = event.clientY;
    setMapCamera({ ...state.mapCamera, x: state.mapCamera.x - deltaX, y: state.mapCamera.y - deltaY });
    event.preventDefault();
  });
  const selectAgitatorRegion = (region) => {
    const selected = Array.isArray(state.selectedAgitatorRegions) ? [...state.selectedAgitatorRegions] : [];
    const nextRegion = { x: Number(region.dataset.mapRegionX), y: Number(region.dataset.mapRegionY) };
    const existingIndex = selected.findIndex((item) => item.x === nextRegion.x && item.y === nextRegion.y);
    if (existingIndex >= 0) selected.splice(existingIndex, 1);
    else if (selected.length < 4) selected.push(nextRegion);
    else toast("선동 지역은 한 번에 최대 4칸까지 선택할 수 있습니다.");
    state.selectedAgitatorRegions = selected;
    renderMapApp();
  };
  const finishMapGesture = (event) => {
    const gesture = state.mapGesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (!gesture.moved && !state.transitDestinationPickMode && currentPlayer()?.jobId === "agitator") {
      const hitTarget = document.elementFromPoint(event.clientX, event.clientY);
      const region = hitTarget?.closest?.("[data-map-region-x]");
      if (region && gangnamMap.contains(region)) {
        selectAgitatorRegion(region);
        event.preventDefault();
        event.stopPropagation();
      }
    }
    state.mapGesture = null;
    gangnamMap.classList.remove("is-panning");
    if (gesture.moved) {
      const expiresAt = Date.now() + 300;
      state.mapSuppressClickUntil = expiresAt;
      setTimeout(() => {
        if (state.mapSuppressClickUntil === expiresAt) state.mapSuppressClickUntil = 0;
      }, 320);
    }
    try { if (gangnamMap.hasPointerCapture(event.pointerId)) gangnamMap.releasePointerCapture(event.pointerId); } catch { /* capture may already be released */ }
  };
  gangnamMap.addEventListener("pointerup", finishMapGesture);
  gangnamMap.addEventListener("pointercancel", finishMapGesture);
  gangnamMap.addEventListener("lostpointercapture", finishMapGesture);
  gangnamMap.addEventListener("wheel", (event) => {
    event.preventDefault();
    const svg = gangnamMap.querySelector(".gangnam-map-svg");
    if (!svg) return;
    const anchor = mapPointFromClient(svg, event.clientX, event.clientY);
    const bounds = svg.getBoundingClientRect();
    const horizontalRatio = (event.clientX - bounds.left) / bounds.width;
    const verticalRatio = (event.clientY - bounds.top) / bounds.height;
    const nextScale = Math.max(1, Math.min(5, state.mapCamera.scale * (event.deltaY < 0 ? 1.16 : 1 / 1.16)));
    const nextVisibleSize = 600 / nextScale;
    setMapCamera({
      scale: nextScale,
      x: anchor.x - horizontalRatio * nextVisibleSize,
      y: anchor.y - verticalRatio * nextVisibleSize,
    });
  }, { passive: false });
  $("mapApp").addEventListener("click", (event) => {
    if (event.target.closest("#gangnamMap") && state.mapSuppressClickUntil > Date.now()) {
      state.mapSuppressClickUntil = 0;
      return;
    }
    if (event.target.closest("#confirmMapTransit")) {
      confirmMapTransitDestination();
      return;
    }
    if (event.target.closest("#cancelMapTransit")) {
      state.selectedMapTransitDestination = null;
      renderMapApp();
      return;
    }
    if (event.target.closest("#finishSubscriptionMapPick")) {
      state.subscriptionGridPickMode = false;
      setPhoneView("subscriptions");
      return;
    }
    if (event.target.closest("#cancelSubscriptionMapPick")) {
      state.subscriptionGridPickMode = false;
      setPhoneView("subscriptions");
      return;
    }
    if (state.subscriptionGridPickMode && event.target.closest("#gangnamMap")) {
      const mapSvg = $("gangnamMap").querySelector(".gangnam-map-svg");
      const mapPoint = mapPointFromClient(mapSvg, event.clientX, event.clientY);
      if (mapPoint.x < 0 || mapPoint.x >= 600 || mapPoint.y < 0 || mapPoint.y >= 600) return;
      const nextCell = { x: Math.min(11, Math.floor(mapPoint.x / 50)), y: Math.min(11, Math.floor(mapPoint.y / 50)) };
      const selected = [...state.selectedSubscriptionCells];
      const existingIndex = selected.findIndex((cell) => cell.x === nextCell.x && cell.y === nextCell.y);
      if (existingIndex >= 0) selected.splice(existingIndex, 1);
      else if (selected.length < 24) selected.push(nextCell);
      else toast("구독은 최대 24칸까지 고를 수 있습니다.");
      state.selectedSubscriptionCells = selected;
      $("subscriptionMapPickerText").textContent = selected.length
        ? `${selected.length}칸 선택 · 다시 누르면 해제됩니다.`
        : "관심 칸을 지도에서 선택하세요. 선택한 칸은 노란색으로 표시됩니다.";
      renderMapApp();
      return;
    }
    if (event.target.closest("#gangnamMap")) {
      const map = $("gangnamMap");
      const hit = [...map.querySelectorAll("[data-map-point-x][data-map-point-y] .map-destination-hit")].find((circle) => {
        const bounds = circle.getBoundingClientRect();
        return event.clientX >= bounds.left - 5 && event.clientX <= bounds.right + 5
          && event.clientY >= bounds.top - 5 && event.clientY <= bounds.bottom + 5;
      });
      const selectedPin = event.target.closest("[data-map-point-x][data-map-point-y]")
        || hit?.closest("[data-map-point-x][data-map-point-y]");
      if (selectedPin) stageMapTransitDestination(selectedPin);
      else {
        const svg = map.querySelector(".gangnam-map-svg");
        const mapPoint = mapPointFromClient(svg, event.clientX, event.clientY);
        if (mapPoint.x >= 0 && mapPoint.x <= 600 && mapPoint.y >= 0 && mapPoint.y <= 600) {
          const destination = { x: mapPoint.x * 10, y: mapPoint.y * 10 };
          stageMapTransitDestination({
            dataset: { mapPointX: String(destination.x), mapPointY: String(destination.y), mapDestinationLabel: worldLocationLabel(destination) },
            matches: () => false,
            querySelector: () => null,
          });
        } else if (state.transitDestinationPickMode) toast("지도 안의 위치를 선택하세요.");
      }
      return;
    }
    if (event.target.closest("#activateAgitatorBoost")) {
      const regions = state.selectedAgitatorRegions || [];
      if (regions.length && onlineGameAction("agitator.boost", { regions })) {
        state.selectedAgitatorRegions = [];
        renderMapApp();
      }
      return;
    }
  });
  $("transportApp").addEventListener("click", (event) => {
    if (event.target.closest("#chooseTransitDestination")) {
      state.selectedMapTransitDestination = null;
      state.transitDestinationPickMode = true;
      setPhoneView("map");
      toast("지도에서 표시된 핀이나 시설을 선택하세요.");
      return;
    }
    if (event.target.closest("#stopTransit")) onlineGameAction("transport.direction", { direction: "stop" });
    if (event.target.closest("#activateTransitStop")) onlineGameAction("transit.pause");
  });
  $("socialSearchInput").addEventListener("input", renderSocialApp);
  $("socialApp").addEventListener("click", (event) => {
    const pinButton = event.target.closest("[data-social-pin]");
    if (pinButton) {
      const postId = pinButton.dataset.socialPin;
      if (state.socialMapPins.has(postId)) state.socialMapPins.delete(postId);
      else state.socialMapPins.add(postId);
      if (appWindowIsOpen("map")) renderMapApp();
      renderSocialApp();
      if (state.tutorialMode && ["social", "citizen-investigation"].includes(state.tutorialScene) && state.socialMapPins.has(postId)) setPhoneView("map");
      return;
    }
    const deleteButton = event.target.closest("[data-delete-social-post]");
    if (deleteButton && !deleteButton.disabled) onlineGameAction("social.delete", { postId: deleteButton.dataset.deleteSocialPost });
  });
  $("subscriptionApp").addEventListener("click", (event) => {
    if (event.target.closest("#pickSubscriptionCells")) {
      if (!$("subscriptionTarget").value) return;
      state.subscriptionGridPickMode = true;
      state.transitDestinationPickMode = false;
      setPhoneView("map");
      return;
    }
    if (event.target.closest("#saveSubscription")) {
      const targetId = $("subscriptionTarget").value;
      const cells = state.selectedSubscriptionCells.map((cell) => ({ x: Number(cell.x), y: Number(cell.y) }));
      if (!targetId || !cells.length) { toast("참가자와 지도 칸을 먼저 고르세요."); return; }
      const saved = (state.game?.subscriptions || []).filter((rule) => !(rule.targetId === targetId
        && JSON.stringify(rule.cells) === JSON.stringify(cells)));
      saved.push({ targetId, cells });
      state.pendingSubscriptionSave = { targetId, cells };
      if (!onlineGameAction("subscriptions.set", { rules: saved })) state.pendingSubscriptionSave = null;
      return;
    }
    const removeRule = event.target.closest("[data-remove-subscription]");
    if (removeRule) {
      const rules = (state.game?.subscriptions || []).filter((rule) => rule.id !== removeRule.dataset.removeSubscription);
      onlineGameAction("subscriptions.set", { rules });
      return;
    }
    const alertButton = event.target.closest("[data-subscription-alert]");
    if (alertButton) {
      const postId = alertButton.dataset.subscriptionPost;
      if (postId) {
        state.socialMapPins.add(postId);
        setPhoneView("social");
      } else setPhoneView("map");
    }
  });
  $("gameChatForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("gameChatInput");
    const text = input.value.trim();
    const me = currentPlayer();
    if (!text || (!me?.alive && !me?.spectating) || state.game?.ended) return;
    const active = (state.game.ownedPersonas || []).find((persona) => persona.id === state.game.activePersonaId);
    const required = me.role === "mafia" ? active?.pendingLengths?.[0] : null;
    if (required && messageLength(text) !== required) { toast("현재 프로필의 다음 메시지는 공백 포함 " + required + "자여야 합니다."); return; }
    if (onlineGameAction("game.chat", { text })) input.value = "";
  });
  $("chatPinForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const me = currentPlayer();
    const input = $("chatPinInput");
    const text = input.value.trim();
    if (!me?.alive || me.jobId !== "social_admin" || !text || state.game?.ended) return;
    if (onlineGameAction("game.chat.pin", { text })) input.value = "";
  });
  $("personaSelect").addEventListener("change", (event) => {
    if (event.target.value) onlineGameAction("mafia.persona.select", { personaId: event.target.value });
  });
  $("voteAppBody").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    if (button.matches("[data-vote-open]")) openVoteDraft();
    else if (button.matches("[data-vote-submit]")) submitVoteProposal();
    else if (button.matches("[data-vote-approve]")) approveVoteProposal();
    else if (button.matches("[data-vote-cancel]")) cancelVoteProposal();
    else if (button.matches("[data-vote-ballot]")) castVote(button.dataset.voteBallot);
    else if (button.matches("[data-vote-finish]")) finishVoteBallot();
  });
  $("voteAppBody").addEventListener("change", (event) => {
    if (event.target.matches('input[name="voteNominee"]') && state.game?.voteState.status === "draft") {
      const nominees = [...document.querySelectorAll('input[name="voteNominee"]:checked')].map((input) => input.value).slice(0, 1);
      state.game.voteState.draft.nominees = nominees;
      if (state.localVoteDraft) state.localVoteDraft.nominees = nominees;
    }
  });
  $("voteAppBody").addEventListener("input", (event) => {
    if (event.target.id === "voteEvidenceText" && state.game?.voteState.status === "draft") {
      state.game.voteState.draft.evidenceText = event.target.value;
      if (state.localVoteDraft) state.localVoteDraft.evidenceText = event.target.value;
    }
  });
  $("voteAppBody").addEventListener("submit", (event) => {
    if (event.target.id !== "voteChatForm") return;
    event.preventDefault();
    const text = $("voteChatInput").value.trim();
    if (text) { state.voteChatDraft = ""; onlineGameAction("vote.chat", { text }); }
  });
  $("voteAppBody").addEventListener("input", (event) => {
    if (event.target.id === "voteChatInput") state.voteChatDraft = event.target.value;
  });
  $("blockList").addEventListener("click", (event) => { const button = event.target.closest("[data-unblock-user]"); if (button) blockPlayer(button.dataset.unblockUser); });
  document.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    playSfx("click");
    button.classList.remove("button-tap");
    void button.offsetWidth;
    button.classList.add("button-tap");
    setTimeout(() => button.classList.remove("button-tap"), 180);
  }, true);
  document.addEventListener("input", (event) => {
    const field = event.target;
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
    if (field instanceof HTMLInputElement && ["range", "checkbox", "radio", "file", "button", "submit"].includes(field.type)) return;
    if (!field.value || Date.now() - lastTypingSfxAt < 75) return;
    lastTypingSfxAt = Date.now();
    playSfx("key");
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".header-profile-wrap")) { $("profileMenu").classList.add("hidden"); $("profileButton").setAttribute("aria-expanded", "false"); }
  });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") $("modalBackdrop").classList.add("hidden"); });
}

function updateClock() {
  const now = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
  $("phoneClock").textContent = now;
  const activeGame = state.screen === "gameScreen" && state.game && !state.tutorialMode;
  const gameSeconds = state.game?.ended ? 0 : Number.isFinite(state.game?.clientEndsAt)
    ? Math.max(0, Math.ceil((state.game.clientEndsAt - Date.now()) / 1000))
    : Math.max(0, Number(state.game?.seconds || 0));
  const visibleClock = activeGame ? formatTimer(gameSeconds) : now;
  $("desktopClock").textContent = visibleClock;
  $("gameClock").textContent = visibleClock;
}

setupEvents();
updateProfileUI();
loadGoogleAuthState();
renderRanking();
renderRoomList();
initializeOnlinePlay();
updateClock();
setInterval(updateClock, 30_000);
