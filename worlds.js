"use strict";

// 화면 스타일마다 다른 세계. 규칙, 거리, 좌표는 그대로 두고 장소와 물건, 편의 이름만 바꾼다.
// 게임 코드와 서버는 늘 원래 이름(대치동, 버스, 마피아 …)을 쓰고, 화면에 나온 글을 여기서 그 세계의 이름으로 바꾼다.
// 그래서 한 방에 다른 스타일을 고른 사람이 섞여 있어도 저마다 자기 세계의 이름으로 읽는다.
(function (root) {
  const CODES = ["ko", "en", "ja"];
  // 서버의 GANGNAM_LEGAL_DONGS 와 같은 순서
  const DONGS = {
    ko: ["신사동", "논현동", "압구정동", "청담동", "삼성동", "역삼동", "대치동", "도곡동", "개포동", "일원동", "수서동", "세곡동", "자곡동", "율현동"],
    en: ["Sinsa", "Nonhyeon", "Apgujeong", "Cheongdam", "Samseong", "Yeoksam", "Daechi", "Dogok", "Gaepo", "Irwon", "Suseo", "Segok", "Jagok", "Yulhyeon"],
    ja: ["シンサ洞", "ノニョン洞", "アックジョン洞", "チョンダム洞", "サムソン洞", "ヨクサム洞", "テチ洞", "トゴク洞", "ケポ洞", "イルォン洞", "スソ洞", "セゴク洞", "チャゴク洞", "ユルヒョン洞"],
  };
  // 원래 말: [한국어, 영어, 일본어]. 영어는 쓰이는 꼴을 차례로 적고, 세계 이름도 같은 차례로 적는다. /…/ 는 정규식이다.
  const BASE = {
    mafia: [["마피아"], ["mafia"], ["マフィア"]],
    citizen: [["시민"], ["citizen", "citizens"], ["市民"]],
    passerby: [["행인"], ["passerby", "passersby"], ["通行人"]],
    bus: [["/버스(?!트)/", "대중교통"], ["bus", "buses"], ["バス", "公共交通"]],
    power: [["전력 관리소", "전력관리소", "전력 시설"], ["power station"], ["電力管理所", "電力施設"]],
    energy: [["전력"], [], ["電力"]],
    blackout: [["정전"], ["blackout", "blackouts"], ["停電"]],
    hack: [["해킹"], ["hack", "hacks", "hacking", "hacked"], ["ハッキング"]],
    water: [["상수도 관리소", "상수도 시설"], ["water works", "water station"], ["水道管理所", "水道施設"]],
    tap: [["상수도", "/수도(?= 공급|를 차단|가 복구| 복구)/"], [], ["水道"]],
    restroom: [["화장실"], ["restroom", "restrooms"], ["トイレ"]],
    garage: [["정비소"], ["garage", "garages"], ["整備所"]],
    tire: [["타이어"], ["tire", "tires"], ["タイヤ"]],
    wheel: [["바퀴 자리"], ["wheel spot"], ["車輪の場所"]],
    diner: [["식당"], ["diner", "diners"], ["食堂"]],
    soup: [["순두부찌개", "순두부"], ["soft tofu stew", "tofu stew", "soft tofu"], ["スンドゥブチゲ", "スンドゥブ"]],
    church: [["교회"], ["church", "churches"], ["教会"]],
    pray: [["/(?<![가-힣])기도/"], ["pray", "prays", "praying"], ["祈る", "祈っ", "祈れ", "祈り"]],
    cross: [["십자가"], ["cross"], ["十字架"]],
    sns: [["SNS"], ["feed"], ["SNS"]],
    kill: [["암살"], ["assassinate", "assassinates", "assassinated", "assassinating", "assassination", "kill", "kills", "killed", "killing", "killer"], ["暗殺"]],
    stain: [["혈흔"], [], ["血痕"]],
    blood: [["/(?<![가-힣])피(?=[가를는도와에의 .,]|$)/"], ["blood"], ["血"]],
    power_worker: [["전력관리자"], ["electrician"], ["電力管理者"]],
    bus_union: [["버스노조"], ["bus union"], ["バス労組"]],
    social_admin: [["SNS관리자", "SNS 관리자"], ["feed admin"], ["SNS管理者", "SNS 管理者"]],
    racer: [["레이서"], ["racer", "racers"], ["レーサー"]],
    area: [["강남구", "강남"], ["gangnam"], ["カンナム区", "カンナム"]],
    // 메뉴와 창의 이름. '설정한'처럼 문장 속에서 다른 뜻으로 쓰는 말은 이름으로 쓰인 자리만 바꾼다.
    online: [["온라인 대전"], ["play online"], ["オンライン対戦"]],
    ranked: [["랭킹전"], ["ranked"], ["ランク戦"]],
    codex: [["직업 도감"], ["job guide"], ["職業図鑑"]],
    rule_help: [["규칙 설명"], [], []],
    tutorial: [["튜토리얼"], ["tutorial"], ["チュートリアル"]],
    settings: [["/(?<=^\\s*|\\[)설정(?=\\s*$|\\]| 창)/"], ["/(?<=^\\s*|\\[)settings(?=\\s*$|\\])/"], ["/(?<=^\\s*|\\[)設定(?=\\s*$|\\])/"]],
    lobby: [["대기실"], ["lobby"], ["ロビー"]],
    new_room: [["방 만들기"], ["create room"], ["部屋を作る"]],
    rooms: [["방 목록"], [], []],
    host: [["방장"], ["host"], ["ホスト"]],
    boss_in: [["보스 난입"], ["a boss joins"], ["ボス乱入"]],
    begin: [["/(?<=^\\s*|\\[)게임 시작(?=\\s*$|\\])/"], ["start game"], ["ゲーム開始"]],
    quit: [["게임 나가기"], ["leave game"], []],
    quick: [["빠른 행동"], ["quick actions"], ["アクション"]],
    alerts: [["알림 설정"], ["alerts"], ["通知設定"]],
    desktop: [["바탕 화면"], ["desktop"], []],
    map: [["지도"], ["map"], ["地図"]],
    player: [["참가자"], ["player", "players"], ["参加者"]],
    chatting: [["/채팅(?=하|합|했)/"], [], []],
    chat: [["채팅"], ["chat"], ["チャット"]],
    vote: [["/(?<!재)투표(?!권)/"], [], ["投票"]],
    rules: [["/(?<=^\\s*|\\[)규칙(?=\\s*$|\\])/"], ["/(?<=^\\s*|\\[)rules(?=\\s*$|\\])/"], ["/(?<=^\\s*|\\[)ルール(?=\\s*$|\\])/"]],
    job: [["직업"], ["job", "jobs"], ["職業"]],
    mission: [["미션"], ["mission", "missions"], ["ミッション"]],
    teleport: [["순간이동"], ["teleport", "teleports", "teleporting", "teleported"], ["瞬間移動"]],
    game: [["/게임(?=이 시작|을 시작|이 끝|이 종료| 중)/"], [], []],
  };
  // 세계마다 다른 직업 이름. 능력은 같다. 사칭, 유저몬 마스터, 공연무술 달인은 어디서나 그대로 부른다.
  const JOBS = {
    ko: ["일반인", "선동가", "정치인", "인플루언서", "봄버", "/(?<![가-힣])의사(?!소통|결정)/", "닌자", "교도소장", "약초 수집가", "게임 마스터", "건축가", "차원 이동자", "차원 유폐자", "차원 교환자", "대지의 초월자", "천공의 초월자", "광대", "무술가", "저격수", "감시자", "환술사"],
    en: ["Civilian", "Agitator", "Politician", "Influencer", "Bomber", "Doctor", "Ninja", "Warden", "Herbalist", "Game Master", "Architect", "Dimension Walker", "Dimension Exiler", "Dimension Swapper", "Earth Transcendent", "Sky Transcendent", "Clown", "Martial Artist", "Sniper", "Watcher", "Illusionist"],
    ja: ["一般人", "扇動家", "政治家", "インフルエンサー", "ボマー", "/(?<!の)医者/", "忍者", "刑務所長", "薬草採集家", "ゲームマスター", "建築家", "次元移動者", "次元幽閉者", "次元交換者", "大地の超越者", "天空の超越者", "道化師", "武術家", "狙撃手", "監視者", "イリュージョニスト"],
  };
  // 채팅처럼 사람이 쓴 글에서는 다른 뜻으로도 자주 쓰는 말을 건드리지 않는다.
  const TALK_SKIP = new Set(["blood", "energy", "tap", "wheel", "pray", "kill", "cross", "area", "online", "ranked", "boss_in", "codex", "rule_help", "tutorial", "settings", "lobby", "new_room", "rooms", "host", "begin", "quit", "quick", "alerts", "desktop", "map", "player", "chatting", "chat", "rules", "job", "mission", "teleport", "game"]);
  // 보낼 때 원래 말로 돌리면 뜻이 달라지기 쉬운 말
  const PLAIN_SKIP = /^(?:사용자|주민|로그|모듈|돛|우물|바퀴|동력|전원|마력|에너지|.)$|^[a-z]+$/i;

  // 값은 "한국어|영어|일본어". 비워 두면 원래 말을 그대로 쓴다.
  const WORLDS = {
    horror: {
      area: "안개 마을|the Fog|霧の村", mafia: "살인마|Slasher|殺人鬼", citizen: "생존자|survivor,survivors|生存者", passerby: "까마귀|crow,crows|カラス", bus: "영구차|hearse,hearses|霊柩車",
      power: "발전기실|generator room|発電機室", energy: "발전기||発電機", hack: "파손|break,breaks,breaking,broken|破損", water: "녹슨 급수탑|old water tower|錆びた給水塔", tap: "급수탑||給水塔", restroom: "세면대|washstand,washstands|洗面台",
      garage: "폐차장|scrapyard,scrapyards|廃車場", tire: "낡은 바퀴|old wheel,old wheels|古い車輪", diner: "낡은 부엌|old kitchen,old kitchens|古い台所", soup: "붉은 스튜|red stew,red stew,red stew|赤いシチュー", church: "무너진 예배당|ruined chapel,ruined chapels|廃礼拝堂",
      sns: "벽보|Wall Notes|貼り紙", kill: "살해||殺害", power_worker: "발전기 수리공|Generator Mechanic|発電機の修理工", bus_union: "장의사 조합|Undertaker Union|葬儀屋組合", social_admin: "벽보 관리인|Notes Keeper|貼り紙の管理人", racer: "폭주 운전사|Reckless Driver|暴走ドライバー",
      boss_in: "두 번째 사냥꾼|another hunter joins|二人目の狩人", online: "사냥 시작|Enter the Hunt|狩りの始まり", ranked: "생존 순위전|survival|生存順位戦", codex: "생존자 수첩|survivor notes|生存者手帳", rule_help: "생존 수칙", tutorial: "첫날 밤|first night|最初の夜", settings: "은신처|shelter|隠れ家", lobby: "모닥불 앞|campfire|焚き火の前", new_room: "모닥불 피우기|light a campfire|焚き火をおこす", rooms: "모닥불 목록", host: "안내인|guide|案内人", begin: "밤 맞이하기|begin the night|夜を迎える", quit: "마을 탈출|flee the village", quick: "생존 행동|survival moves|生存行動", alerts: "경보 장치|alarm|警報装置", desktop: "수첩|notebook", map: "약도|sketch|略図", player: "방문자|visitor,visitors|訪問者", chat: "속삭임|whispers|ささやき", vote: "심판||審判", rules: "수칙|laws|掟", job: "특기|talent,talents|特技", mission: "밤의 과제|night task,night tasks|夜の課題", teleport: "그림자 이동|shadow step,shadow steps,shadow stepping,shadow stepped|影移動", game: "사냥",
      jobs: ["평범한 사람|Ordinary Soul|普通の人", "까마귀 부리는 자|Crow Caller|カラス使い", "마을 이장|Village Elder|村の長老", "피리 부는 자|Piper|笛吹き", "화약 광인|Powder Maniac|火薬狂", "떠돌이 의원|Field Surgeon|流れの医師", "그림자|Shade|影法師", "지하 간수|Jailer|地下の看守", "독초 채집가|Root Gatherer|毒草採り", "인형사|Puppeteer|人形師", "무덤 파는 자|Gravedigger|墓掘り", "안개 걷는 자|Fog Walker|霧渡り", "안개로 보내는 자|Fog Banisher|霧流し", "혼 바꾸는 자|Soul Swapper|魂替え", "땅의 저주|Earth Curse|地の呪い", "하늘의 저주|Sky Curse|天の呪い", "삐에로|Pierrot|ピエロ", "맨손 싸움꾼|Brawler|素手の喧嘩屋", "사냥꾼|Hunter|猟師", "벽 속의 눈|Eye in the Wall|壁の中の目", "악몽술사|Nightmare Weaver|悪夢使い"],
      dongs: ["까마귀 숲|Crow Woods|カラスの森", "낡은 묘지|Old Graves|古い墓地", "안개 늪|Fog Swamp|霧の沼", "핏빛 저택|Red Manor|赤い屋敷", "폐병원|Dead Ward|廃病院", "도살장 거리|Butcher Row|屠殺場通り", "울음 골목|Wailing Alley|泣き小路", "인형 가게|Doll Shop|人形店", "버려진 농장|Lost Farm|捨てられた農場", "폐광|Dead Mine|廃坑", "썩은 호수|Rot Lake|腐れ湖", "뼈 언덕|Bone Hill|骨の丘", "덫 사냥터|Trap Ground|罠の狩場", "검은 우물|Black Well|黒い井戸"],
    },
    pink: {
      area: "과자 나라|Candy Land|お菓子の国", mafia: "심술냥이|Naughty Kitty|いじわるにゃんこ", citizen: "착한냥이|good kitty,good kitties|いいこにゃんこ", passerby: "토끼|bunny,bunnies|うさぎ", bus: "꽃마차|flower cart,flower carts|花馬車",
      power: "별빛 공장|starlight mill|星明かり工房", energy: "별빛||星明かり", blackout: "소등||消灯", hack: "장난|prank,pranks,pranking,pranked|いたずら", water: "분수 정원|fountain garden,fountain garden|噴水庭園", tap: "분수||噴水", restroom: "빨래터|laundry,laundries|洗濯場",
      garage: "꽃마차 공방|cart workshop,cart workshops|花馬車工房", tire: "쿠키 바퀴|cookie wheel,cookie wheels|クッキー車輪", diner: "디저트 카페|dessert cafe,dessert cafes|デザートカフェ", soup: "딸기 수프|strawberry soup,strawberry soup,strawberry soup|いちごスープ", church: "소원 종탑|wishing tower,wishing towers|願いの塔", cross: "종|bell|鐘",
      sns: "교환 일기|Diary|交換日記", kill: "냥펀치|cat-punch,cat-punches,cat-punched,cat-punching,cat-punch,cat-punch,cat-punches,cat-punched,cat-punch,cat-puncher|ねこパンチ", stain: "잼 자국||ジャムのしみ", blood: "딸기잼|jam|ジャム",
      power_worker: "별빛지기|Star Keeper|星明かり係", bus_union: "꽃마차 조합|Cart Union|花馬車組合", social_admin: "일기장 반장|Diary Monitor|日記係", racer: "쌩쌩 마부|Speedy Driver|びゅんびゅん御者",
      boss_in: "대장 냥이 등장|the big kitty appears|ボスにゃんこ登場", online: "친구랑 놀기|Play with Friends|みんなで遊ぶ", ranked: "별 모으기 대회|star|星あつめ大会", codex: "꿈 도감|dream book|夢の図鑑", rule_help: "우리의 약속", tutorial: "놀이 연습|play practice|あそびの練習", settings: "내 방 꾸미기|my room|お部屋", lobby: "다과회|tea party|お茶会", new_room: "다과회 열기|hold a tea party|お茶会を開く", rooms: "다과회 목록", host: "대장|leader|リーダー", begin: "놀이 시작|let's play|遊び始める", quit: "집에 가기|go home", quick: "반짝 행동|sparkle moves|きらきら行動", alerts: "초인종|doorbell|呼び鈴", desktop: "책상|desk", map: "그림 약도|picture chart|絵の案内図", player: "친구|friend,friends|お友だち", chat: "수다|chitchat|おしゃべり", vote: "마을 회의||村の会議", rules: "약속|promises|お約束", job: "꿈|dream,dreams|夢", mission: "숙제|homework,homework|宿題", teleport: "요술 이동|magic hop,magic hops,magic hopping,magic hopped|まほう移動", game: "놀이",
      jobs: ["평범한 냥이|Ordinary Kitty|ふつうのにゃんこ", "토끼 응원단장|Bunny Cheerleader|うさぎ応援団長", "학급 회장|Class President|学級委員長", "인기 아이돌|Popular Idol|人気アイドル", "폭죽 장난꾼|Firecracker Kid|花火いたずらっ子", "반창고 요정|Bandage Fairy|ばんそうこうの精", "숨바꼭질 대장|Hide-and-Seek Champ|かくれんぼ名人", "생각 의자 선생님|Time-out Teacher|おしおき先生", "꽃잎 수집가|Petal Collector|花びら集め", "보드게임 부장|Board Game Captain|ボードゲーム部長", "블록 놀이 대장|Block Builder|つみき名人", "요술 문 요정|Magic Door Fairy|まほうの扉の精", "요술 풍선 요정|Balloon Fairy|風船の精", "자리 바꾸기 요정|Swap Fairy|席替えの精", "젤리 바닥 마녀|Jelly Floor Witch|ゼリー床の魔女", "낮잠 구름 마녀|Nap Cloud Witch|お昼寝雲の魔女", "곰돌이 재롱꾼|Teddy Joker|くまのおどけ者", "발레 무도가|Ballet Fighter|バレエ武闘家", "큐피드|Cupid|キューピッド", "망원경 소녀|Telescope Girl|望遠鏡の子", "비눗방울 마술사|Bubble Magician|しゃぼん玉の魔術師"],
      dongs: ["딸기 마을|Berry Village|いちご村", "쿠키 골목|Cookie Lane|クッキー小路", "솜사탕 언덕|Cotton Hill|わたあめの丘", "마카롱 광장|Macaron Plaza|マカロン広場", "리본 거리|Ribbon Street|リボン通り", "젤리 호수|Jelly Lake|ゼリー湖", "하트 정원|Heart Garden|ハートの庭", "푸딩 동산|Pudding Peak|プリン山", "사탕 숲|Candy Forest|キャンディの森", "벚꽃 길|Blossom Road|桜の道", "토끼 언덕|Bunny Hill|うさぎの丘", "우유 해변|Milk Beach|ミルク海岸", "별사탕 들|Sugar Field|金平糖の野", "무지개 다리|Rainbow Bridge|虹の橋"],
    },
    cyber: {
      area: "네온 시티|Neon City|ネオンシティ", mafia: "해커|Hacker|ハッカー", passerby: "드론|drone,drones|ドローン", bus: "호버카|hovercar,hovercars|ホバーカー",
      power: "코어 발전소|core plant|コア発電所", energy: "코어||コア", water: "냉각수 탑|coolant tower,coolant tower|冷却水タワー", tap: "냉각수||冷却水", restroom: "세척 부스|wash booth,wash booths|洗浄ブース",
      garage: "호버카 차고|hover dock,hover docks|ホバー車庫", tire: "부양 링|hover ring,hover rings|浮上リング", wheel: "링 자리|ring spot|リングの場所", diner: "라멘 바|ramen bar,ramen bars|ラーメンバー", soup: "네온 라멘|neon ramen,neon ramen,neon ramen|ネオンラーメン", church: "명상 캡슐|calm pod,calm pods|瞑想カプセル", pray: "명상|meditate,meditates,meditating|瞑想する,瞑想し,瞑想でき,瞑想", cross: "코어 칩|core chip|コアチップ",
      sns: "넷피드|Netfeed|ネットフィード", power_worker: "코어 기술자|Core Tech|コア技師", bus_union: "호버카 노조|Hover Union|ホバー労組", social_admin: "넷피드 관리자|Netfeed Admin|ネットフィード管理者", racer: "스트리트 러너|Street Runner|ストリートランナー",
      boss_in: "침입 감지|intrusion detected|侵入検知", online: "접속하기|Jack In|接続する", ranked: "랭크 리그|league|ランクリーグ", codex: "클래스 목록|class list|クラス一覧", rule_help: "접속 프로토콜", tutorial: "시뮬레이션|simulation|シミュレーション", settings: "시스템|system|システム", lobby: "라운지|lounge|ラウンジ", new_room: "라운지 열기|open a lounge|ラウンジを開く", rooms: "라운지 목록", host: "오퍼레이터|operator|オペレーター", begin: "작전 개시|start the run|作戦開始", quit: "접속 끊기|log out", quick: "퀵 커맨드|quick commands|クイックコマンド", alerts: "감지기|sensor|センサー", desktop: "홈 화면|home screen", map: "시티 맵|city grid|シティマップ", player: "접속자|runner,runners|接続者", chat: "통신|channel|通信", vote: "판정||判定", rules: "프로토콜|protocol|プロトコル", job: "클래스|class,classes|クラス", mission: "의뢰|contract,contracts|依頼", teleport: "점멸|blink,blinks,blinking,blinked|ブリンク", game: "작전",
      jobs: ["일반 시민권자|Plain Resident|一般居住者", "광고 해적|Ad Pirate|広告ジャック", "기업 임원|Corp Exec|企業の役員", "스트리머|Streamer|ストリーマー", "플라즈마 폭파범|Plasma Burster|プラズマ爆破犯", "리퍼 닥터|Ripper Doc|リッパードク", "스텔스 요원|Stealth Agent|ステルス要員", "격리 책임자|Lockdown Chief|隔離責任者", "나노 약제상|Nano Dealer|ナノ薬剤商", "게임 AI|Game AI|ゲームAI", "구역 설계자|Block Designer|区画設計者", "글리치 워커|Glitch Walker|グリッチウォーカー", "강제 전송자|Force Porter|強制転送者", "좌표 스와퍼|Grid Swapper|座標スワッパー", "그라운드 제로|Ground Zero|グラウンドゼロ", "스카이 넷|Sky Net|スカイネット", "글리치 피에로|Glitch Pierrot|グリッチピエロ", "강화 격투가|Augmented Fighter|強化格闘家", "레일건 사수|Railgun Shooter|レールガン射手", "감시 카메라|Watch Cam|監視カメラ", "홀로그램 마술사|Hologram Magician|ホログラム魔術師"],
      dongs: ["네온 거리|Neon Street|ネオン街", "하층 구역|Undercity|下層区", "전광판 광장|Billboard Square|電光板広場", "크롬 항구|Chrome Harbor|クローム港", "데이터 타워|Data Tower|データタワー", "홀로 시장|Holo Market|ホロ市場", "섹터 제로|Sector Zero|セクターゼロ", "고철 지대|Scrap Zone|鉄くず地帯", "레일 지구|Rail District|レール地区", "콘크리트 숲|Concrete Woods|コンクリートの森", "플라즈마 공단|Plasma Works|プラズマ工業区", "에코 단지|Echo Block|エコー団地", "미러 빌딩|Mirror Block|ミラービル", "안개 부두|Haze Pier|もや埠頭"],
    },
    dungeon: {
      area: "지하 던전|the Dungeon|地下ダンジョン", mafia: "도플갱어|Doppelganger|ドッペルゲンガー", citizen: "모험가|adventurer,adventurers|冒険者", passerby: "요정|fairy,fairies|妖精", bus: "마차|carriage,carriages|馬車",
      power: "마력로|mana forge|魔力炉", energy: "마력||魔力", blackout: "암흑||魔力切れ", hack: "봉인|seal,seals,sealing,sealed|封印", water: "지하 수문|floodgate,floodgate|地下水門", tap: "수문||水門", restroom: "우물|well,wells|井戸",
      garage: "대장간|smithy,smithies|鍛冶場", tire: "수레바퀴|cart wheel,cart wheels|荷車の輪", diner: "그리핀 주점|griffin tavern,griffin taverns|グリフィン酒場", soup: "드래곤 스튜|dragon stew,dragon stew,dragon stew|ドラゴンシチュー", church: "신전|temple,temples|神殿", cross: "성배|grail|聖杯",
      sns: "길드 소식지|Guild News|ギルド新聞", power_worker: "마력지기|Mana Keeper|魔力番", bus_union: "마부 조합|Coachman Union|御者組合", social_admin: "소식지 서기|News Scribe|新聞の書記", racer: "질풍 마부|Gale Coachman|疾風の御者",
      boss_in: "우두머리 강림|the overlord descends|魔将降臨", online: "모험 떠나기|Begin the Quest|冒険に出る", ranked: "투기장|arena|闘技場", codex: "소명의 서|book of callings|天職の書", rule_help: "길드 규약", tutorial: "수련장|training hall|修練場", settings: "야영지|camp|野営地", lobby: "여관|inn|宿屋", new_room: "파티 꾸리기|form a party|パーティーを組む", rooms: "파티 목록", host: "파티장|party leader|パーティー長", begin: "던전 입장|enter the dungeon|ダンジョンに入る", quit: "던전 탈출|leave the dungeon", quick: "전투 태세|battle stance|戦闘態勢", alerts: "파수꾼|sentry|見張り番", desktop: "배낭|backpack", map: "양피지 도면|parchment|羊皮紙の図面", player: "파티원|ally,allies|パーティー員", chat: "파티 대화|party talk|パーティー会話", vote: "재판||裁判", rules: "규약|code|規約", job: "소명|calling,callings|天職", mission: "퀘스트|quest,quests|クエスト", teleport: "공간 도약|warp,warps,warping,warped|空間跳躍", game: "모험",
      jobs: ["떠돌이 농부|Wandering Farmer|旅の農夫", "요정 조련사|Fairy Tamer|妖精使い", "왕국 귀족|Kingdom Noble|王国の貴族", "음유 시인|Bard|吟遊詩人", "화염 연금술사|Fire Alchemist|炎の錬金術師", "성직자|Cleric|聖職者", "도적|Rogue|盗賊", "지하 간수|Dungeon Keeper|地下の看守", "약초 드루이드|Herb Druid|薬草ドルイド", "미궁의 주인|Maze Master|迷宮の主", "드워프 석공|Dwarf Mason|ドワーフの石工", "차원문 마법사|Portal Mage|門の魔術師", "추방 마법사|Exile Mage|追放の魔術師", "뒤바꿈 마법사|Swap Mage|入れ替えの魔術師", "대지의 정령왕|Earth Spirit King|大地の精霊王", "폭풍의 정령왕|Storm Spirit King|嵐の精霊王", "궁정 어릿꾼|Court Jester|宮廷道化", "수도승|Monk|修道僧", "엘프 궁수|Elf Archer|エルフの弓手", "수정 구슬 점술사|Crystal Seer|水晶の占い師", "환영 마법사|Phantom Mage|幻影の魔術師"],
      dongs: ["버섯 동굴|Mushroom Cave|きのこ洞窟", "고블린 야영지|Goblin Camp|ゴブリン野営地", "거미 굴|Spider Den|蜘蛛の巣穴", "용의 둥지|Dragon Nest|竜の巣", "왕의 홀|King's Hall|王の間", "보물 창고|Treasure Vault|宝物庫", "수정 광산|Crystal Mine|水晶鉱山", "금서 서고|Cursed Library|禁書の書庫", "용암 다리|Lava Bridge|溶岩の橋", "뼈 무덤방|Bone Crypt|骨の墓室", "잊힌 제단|Lost Altar|忘れられた祭壇", "독 늪|Poison Bog|毒の沼", "마법사 탑|Wizard Tower|魔術師の塔", "지하 감옥|Dungeon Cell|地下牢"],
    },
    // 해적은 누르는 것(앱, 메뉴, 단추)의 이름을 바로 아는 말로 두고, 역할·장소·직업·사건만 해적 말로 부른다.
    pirate: {
      area: "넓은 바다|the High Sea|大海原", mafia: "반란자|Mutineer|反乱者", citizen: "선원|sailor,sailors|船員", passerby: "앵무새|parrot,parrots|オウム", bus: "해적선|pirate ship,pirate ships|海賊船",
      power: "등대|lighthouse|灯台", energy: "등대||灯台", blackout: "소등||消灯", hack: "파괴|wreck,wrecks,wrecking,wrecked|破壊", water: "식수 창고|fresh water hold,fresh water hold|真水の倉庫", tap: "식수||真水", restroom: "빗물 통|rain barrel,rain barrels|雨水の樽",
      garage: "조선소|shipyard,shipyards|造船所", tire: "돛|sail,sails|帆", wheel: "돛대 자리|mast|マストの場所", diner: "선술집|grog house,grog houses|船乗り酒場", soup: "해물 스튜|seafood stew,seafood stew,seafood stew|海鮮シチュー", church: "바다 신전|sea shrine,sea shrines|海の祠", cross: "삼지창|trident|三叉の矛",
      sns: "목격 편지|Letters|目撃の手紙", power_worker: "등대지기|Lighthouse Keeper|灯台守", bus_union: "선장 조합|Captain Union|船長組合", social_admin: "편지 관리인|Bottle Clerk|手紙の番人", racer: "쾌속 선장|Swift Captain|快速船長",
      boss_in: "악명 높은 자 난입|a notorious one boards|悪名高き者の乱入", online: "출항하기|Set Sail|出航する", ranked: "현상금 랭킹전|bounty ranked|賞金ランク戦", tutorial: "견습 항해|apprentice voyage|見習い航海", host: "선장|captain|船長", begin: "닻 올리기|raise the anchor|錨を上げる", quick: "지금 할 일|what to do now|今すること", teleport: "소용돌이 이동|whirl,whirls,whirling,whirled|渦潮移動", game: "항해",
      jobs: ["갑판 청소부|Deck Swabber|甲板掃除係", "앵무새 조련사|Parrot Tamer|オウム使い", "총독|Governor|総督", "뱃노래꾼|Shanty Singer|舟歌の歌い手", "화약고 지기|Powder Keeper|火薬庫番", "선상 의무관|Ship Surgeon|船医", "밀항자|Stowaway|密航者", "쇠사슬 간수|Brig Keeper|鎖の看守", "해초 채집가|Seaweed Gatherer|海藻採り", "도박꾼|Gambler|博打打ち", "배 목수|Ship Carpenter|船大工", "소용돌이 항해사|Whirlpool Navigator|渦潮の航海士", "널빤지 형리|Plank Master|板渡しの刑吏", "닻 바꾸는 자|Anchor Swapper|錨替え", "크라켄|Kraken|クラーケン", "폭풍술사|Stormcaller|嵐使い", "뱃머리 익살꾼|Bow Jester|船首のおどけ者", "갈고리 싸움꾼|Hook Fighter|鉤手の闘士", "대포 명수|Cannon Ace|大砲の名手", "망루지기|Lookout|見張り番", "신기루술사|Mirage Weaver|蜃気楼使い"],
      dongs: ["해골섬|Skull Isle|ドクロ島", "앵무새 만|Parrot Bay|オウム湾", "럼주섬|Rum Isle|ラム酒島", "보물섬|Treasure Isle|宝島", "화산섬|Volcano Isle|火山島", "안개섬|Fog Isle|霧の島", "고래섬|Whale Isle|クジラ島", "산호섬|Coral Isle|サンゴ島", "야자섬|Palm Isle|ヤシの島", "난파섬|Wreck Isle|難破島", "거북섬|Turtle Isle|カメの島", "폭풍섬|Storm Isle|嵐の島", "닻 바위|Anchor Rock|いかり岩", "조개섬|Shell Isle|貝の島"],
    },
    space: {
      area: "변두리 은하|the Outer Galaxy|辺境の銀河", mafia: "침입자|Intruder|侵入者", citizen: "승무원|crewmate,crewmates|乗組員", passerby: "로봇|robot,robots|ロボット", bus: "셔틀|shuttle,shuttles|シャトル",
      power: "동력실|reactor room|動力室", energy: "동력||動力", water: "급수실|water bay,water bay|給水室", tap: "급수||給水", restroom: "세척실|wash room,wash rooms|洗浄室",
      garage: "격납고|hangar,hangars|格納庫", tire: "추진기|thruster,thrusters|推進器", wheel: "엔진 자리|engine spot|エンジンの場所", diner: "배식실|mess hall,mess halls|配食室", soup: "우주 수프|space soup,space soup,space soup|宇宙スープ", church: "명상실|calm room,calm rooms|瞑想室", pray: "명상|meditate,meditates,meditating|瞑想する,瞑想し,瞑想でき,瞑想", cross: "수정 구슬|crystal|水晶玉",
      sns: "통신기|Comms|通信機", power_worker: "동력 기술자|Reactor Engineer|動力技師", bus_union: "조종사 조합|Pilot Union|操縦士組合", social_admin: "통신 담당|Comms Officer|通信係", racer: "에이스 조종사|Ace Pilot|エース操縦士",
      boss_in: "미확인 개체 접근|unknown entity approaching|未確認個体接近", online: "발진하기|Launch|発進する", ranked: "함대 리그|fleet|艦隊リーグ", codex: "보직 편람|crew manual|職務便覧", rule_help: "운항 수칙", tutorial: "모의 비행|flight simulator|模擬飛行", settings: "함선 제어|ship controls|艦の制御", lobby: "승강장|docking bay|乗降場", new_room: "함선 띄우기|ready a ship|船を用意する", rooms: "대기 중인 함선", host: "함장|commander|艦長", begin: "발사|liftoff|発射", quit: "탈출정 타기|take the escape pod", quick: "제어판|control panel|制御盤", alerts: "레이더|radar|レーダー", desktop: "계기판|dashboard", map: "항성도|star chart|星図", player: "탑승자|passenger,passengers|搭乗者", chat: "교신|comms|交信", vote: "표결||表決", rules: "수칙|directives|規則", job: "보직|post,posts|職務", mission: "임무|assignment,assignments|任務", teleport: "워프|warp,warps,warping,warped|ワープ", game: "비행",
      jobs: ["견습 승무원|Cadet|見習い乗組員", "로봇 지휘관|Robot Handler|ロボット指揮官", "함대 의원|Fleet Senator|艦隊議員", "우주 방송인|Star Caster|宇宙配信者", "반물질 기술자|Antimatter Tech|反物質技師", "의무 장교|Medical Officer|医務士官", "은폐 요원|Cloak Agent|隠蔽要員", "구금실 담당|Brig Officer|拘禁室担当", "외계 식물학자|Xenobotanist|宇宙植物学者", "전략 AI|Strategy AI|戦略AI", "정거장 설계사|Station Designer|駅の設計士", "워프 조종사|Warp Pilot|ワープ操縦士", "사출 담당|Airlock Officer|射出担当", "좌표 교환사|Coordinate Swapper|座標交換士", "중력 지배자|Gravity Lord|重力の支配者", "항성 지배자|Star Lord|恒星の支配者", "고장 난 안드로이드|Broken Android|壊れたアンドロイド", "해병 대원|Space Marine|宇宙海兵", "광선포 사수|Beam Gunner|光線砲射手", "위성 관제사|Satellite Controller|衛星管制官", "홀로그램 공학자|Hologram Engineer|ホログラム技師"],
      dongs: ["붉은 행성|Red Planet|赤い惑星", "얼음 위성|Ice Moon|氷の衛星", "소행성 지대|Asteroid Belt|小惑星帯", "고리 행성|Ring Planet|環の惑星", "수송 정거장|Cargo Station|輸送ステーション", "모래 행성|Sand Planet|砂の惑星", "푸른 성운|Blue Nebula|青い星雲", "쌍둥이 달|Twin Moons|双子の月", "채굴 기지|Mining Base|採掘基地", "검은 별|Black Star|黒い星", "혜성 길|Comet Trail|彗星の道", "유리 행성|Glass Planet|ガラスの惑星", "관측소|Observatory|観測所", "난파 함선|Lost Cruiser|難破した艦"],
    },
    dev: {
      area: "서버실|the Server Room|サーバー室", mafia: "바이러스|Virus|ウイルス", citizen: "사용자|user,users|ユーザー", passerby: "크롤러|crawler,crawlers|クローラー", bus: "패킷|packet,packets|パケット",
      power: "전원 장치|power unit|電源装置", energy: "전원||電源", blackout: "셧다운|shutdown,shutdowns|シャットダウン", water: "냉각 장치|cooling unit,cooling unit|冷却装置", tap: "냉각수||冷却水", restroom: "청소 서버|cleanup server,cleanup servers|掃除サーバー",
      garage: "빌드 서버|build server,build servers|ビルドサーバー", tire: "모듈|module,modules|モジュール", wheel: "빈 슬롯|empty slot|空きスロット", diner: "구내 매점|snack server,snack servers|売店サーバー", soup: "알파벳 수프|alphabet soup,alphabet soup,alphabet soup|アルファベットスープ", church: "오리 상담소|duck desk,duck desks|アヒル相談所", pray: "디버깅|debug,debugs,debugging|デバッグする,デバッグし,デバッグでき,デバッグ", cross: "고무 오리|rubber duck|ゴムのアヒル",
      sns: "로그|Log|ログ", kill: "강제 종료|terminate,terminates,terminated,terminating,termination,kill,kills,killed,kill,killer|強制終了", stain: "감염 흔적||感染の跡", blood: "오류|error|エラー",
      power_worker: "전원 관리인|Power Admin|電源管理者", bus_union: "패킷 노조|Packet Union|パケット労組", social_admin: "로그 관리인|Log Admin|ログ管理者", racer: "초고속 회선|Fiber Line|光回線",
      boss_in: "치명적 예외 발생|fatal exception|致命的例外発生", online: "원격 접속|Connect Remote|リモート接続", ranked: "벤치마크|benchmark|ベンチマーク", codex: "권한 목록|role list|権限一覧", rule_help: "리드미", tutorial: "샌드박스|sandbox|サンドボックス", settings: "환경 변수|config|環境変数", lobby: "대기 세션|pending session|待機セッション", new_room: "세션 만들기|new session|セッション作成", rooms: "세션 목록", host: "루트|root|ルート", begin: "배포|deploy|デプロイ", quit: "세션 종료|exit session", quick: "명령 목록|command list|コマンド一覧", alerts: "훅|hooks|フック", desktop: "홈 디렉터리|home directory", map: "토폴로지|topology|トポロジー", player: "프로세스|process,processes|プロセス", chat: "콘솔|console|コンソール", vote: "합의||合意", rules: "리드미|readme|README", job: "권한|role,roles|権限", mission: "이슈|issue,issues|イシュー", teleport: "점프|jump,jumps,jumping,jumped|ジャンプ", game: "세션",
      jobs: ["게스트 계정|Guest Account|ゲストアカウント", "크롤러 관리자|Crawler Admin|クローラー管理者", "프로젝트 매니저|Project Manager|プロジェクトマネージャー", "오픈소스 스타|Open Source Star|OSSスター", "포크 폭탄|Fork Bomb|フォーク爆弾", "롤백 담당|Rollback Engineer|ロールバック担当", "데몬|Daemon|デーモン", "방화벽 관리자|Firewall Admin|ファイアウォール管理者", "캐시 수집가|Cache Collector|キャッシュ収集家", "스크럼 마스터|Scrum Master|スクラムマスター", "시스템 설계자|Systems Designer|システム設計者", "포인터|Pointer|ポインタ", "리다이렉터|Redirector|リダイレクタ", "스왑 메모리|Swap Memory|スワップメモリ", "커널 패닉|Kernel Panic|カーネルパニック", "서비스 거부|Service Denial|サービス拒否", "셔플 함수|Shuffle Function|シャッフル関数", "킬 시그널|Kill Signal|キルシグナル", "정규식 달인|Regex Master|正規表現の達人", "모니터링 봇|Monitoring Bot|監視ボット", "목 객체|Mock Object|モックオブジェクト"],
      dongs: ["로그인 서버|login|ログインサーバー", "캐시 서버|cache|キャッシュサーバー", "메일 서버|mail|メールサーバー", "메인 서버|main|メインサーバー", "데이터 창고|database|データ倉庫", "검색 서버|search|検索サーバー", "커널 영역|kernel|カーネル", "백업 서버|backup|バックアップサーバー", "테스트 서버|staging|テストサーバー", "프록시|proxy|プロキシ", "방화벽|firewall|ファイアウォール", "이미지 창고|cdn|画像倉庫", "대기열|queue|待ち行列", "휴지통|trash|ごみ箱"],
    },
  };

  /* ---------- 낱말 바꾸기 ---------- */
  const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const batchim = (word) => { const code = word.charCodeAt(word.length - 1) - 0xac00; return code < 0 || code > 11171 ? -1 : code % 28; };
  // 받침이 달라지면 조사도 맞춘다: 버스를 → 해적선을, 시민이 → 모험가가
  const CLOSED = [["는", "은"], ["를", "을"], ["가", "이"], ["와", "과"], ["나", "이나"], ["였", "이었"], ["예요", "이에요"], ["라", "이라"], ["로", "으로"]];
  function particle(from, to, rest) {
    // "[화장실]을"처럼 묶인 낱말은 묶음 바로 뒤의 조사를 본다.
    if (/^[\]"'”’)]/.test(rest)) return rest[0] + particle(from, to, rest.slice(1));
    const before = batchim(from), after = batchim(to);
    // SNS는 '에스'로 읽어 받침이 없는 것과 같다.
    const was = before < 0 ? 0 : before, now = after < 0 ? 0 : after;
    if ((was > 0) === (now > 0) && (was === 8) === (now === 8)) return rest;
    for (const [open, closed] of CLOSED) {
      const have = rest.startsWith(closed) ? closed : rest.startsWith(open) ? open : null;
      if (!have) continue;
      const next = rest.slice(have.length);
      if (["가", "이", "나", "이나", "와", "과", "라", "이라"].includes(have) && /^[가-힣]/.test(next)) return rest;
      const want = open === "로" ? (now > 0 && now !== 8 ? closed : open) : now > 0 ? closed : open;
      return want + next;
    }
    return rest;
  }
  const upper = (text) => text.charAt(0).toUpperCase() + text.slice(1);
  function sameCase(source, target) {
    const words = source.split(" ");
    if (words.length > 1 && words.every((word) => /^[A-Z]/.test(word))) return target.split(" ").map(upper).join(" ");
    return /^[A-Z]/.test(source) ? upper(target) : target;
  }
  const VOWEL = /^(?:[aeio]|u(?!ser|ni))/i;

  // 한 세계, 한 언어의 바꾸기 표
  function compile(world, column, talk) {
    const table = WORLDS[world], rows = [];
    const add = (sources, targets) => sources.forEach((source, index) => {
      const target = targets[Math.min(index, targets.length - 1)];
      if (!target || target === source) return;
      const raw = /^\/(.*)\/$/.exec(source);
      rows.push({ source: raw ? raw[1].replace(/\(\?.*?\)/g, "") : source, pattern: raw ? raw[1] : column === 1 ? `\\b${escape(source)}\\b` : escape(source), target });
    });
    for (const [key, sources] of Object.entries(BASE)) {
      if ((!table[key] && key !== "chatting") || (talk && TALK_SKIP.has(key))) continue;
      const wanted = key === "chatting" ? "대화" : table[key].split("|")[column];
      // 영어와 '기도하다'처럼 꼴이 바뀌는 일본어만 차례로 맞춘다. 나머지는 모두 같은 이름을 쓴다.
      if (wanted) add(sources[column], wanted.split(","));
    }
    add(DONGS[CODES[column]], table.dongs.map((names) => names.split("|")[column]));
    JOBS[CODES[column]].forEach((source, index) => add([source], [table.jobs[index].split("|")[column]]));
    rows.sort((a, b) => b.source.length - a.source.length);
    return rows;
  }
  function createWorld(world, code, talk = false) {
    const column = CODES.indexOf(code);
    if (!WORLDS[world] || column < 0) return (text) => text;
    const rows = compile(world, column, talk);
    if (column === 1) {
      const find = new RegExp(`(\\b[Aa]n? )?(${rows.map((row) => row.pattern).join("|")})`, "gi"), targets = new Map(rows.map((row) => [row.source.toLowerCase(), row.target]));
      return (text) => text.replace(/, Gangnam\b/g, "").replace(find, (_, article, word) => {
        const target = sameCase(word, targets.get(word.toLowerCase()));
        return (article ? (/^A/.test(article) ? "A" : "a") + (VOWEL.test(target) ? "n " : " ") : "") + target;
      });
    }
    const find = new RegExp(rows.map((row) => `(${row.pattern})`).join("|"), "g");
    // 주소 앞의 '강남구 '는 떼고, 칸 이름 앞의 '강남 '도 뗀다.
    const trim = talk ? (text) => text : column ? (text) => text.replace(/カンナム区? (?=\S)/g, "") : (text) => text.replace(/강남구 (?=\S)/g, "").replace(/강남 (?=칸 )/g, "");
    return (text) => {
      const value = trim(text);
      let out = "", last = 0, from = "", to = "", found;
      find.lastIndex = 0;
      const tail = (piece) => from && !column ? particle(from, to, piece) : piece;
      while ((found = find.exec(value))) {
        out += tail(value.slice(last, found.index));
        from = found[0];
        to = rows[found.slice(1).findIndex((part) => part !== undefined)].target;
        out += to;
        last = found.index + from.length;
      }
      if (!last) return value;
      out += tail(value.slice(last));
      return talk || column ? out : out.replace(/(?<![가-힣])([가-힣]{2,}) \1(?= )/g, "$1"); // "갑판 갑판 대화" → "갑판 대화"
    };
  }
  // 그 세계의 이름으로 쓴 글을 원래 말로 되돌린다. 보내는 채팅에 쓴다.
  function createPlain(world, code) {
    const column = CODES.indexOf(code);
    if (!WORLDS[world] || column < 0) return (text) => text;
    const back = new Map(), jobs = new Set(JOBS[CODES[column]].map((source) => source.replace(/^\/.*\/$/, "의사")));
    // 한 이름에 원래 말이 여럿이면 먼저 적은 말로 되돌린다. 한 낱말짜리 직업 이름은 흔한 말이라 그대로 둔다.
    const first = new Map(Object.values(BASE).flatMap((sources) => sources[column]).map((source, index) => [source.replace(/^\/|\/$/g, ""), index]));
    for (const row of compile(world, column, true).sort((a, b) => (first.get(a.pattern) ?? 999) - (first.get(b.pattern) ?? 999))) {
      if (PLAIN_SKIP.test(row.target) || back.has(row.target) || (jobs.has(row.source) && !row.target.includes(" "))) continue;
      back.set(row.target, row.source);
    }
    const names = [...back.keys()].sort((a, b) => b.length - a.length);
    const find = new RegExp(names.map((name) => column === 1 ? `\\b${escape(name)}\\b` : escape(name)).join("|"), "g");
    return (text) => {
      let out = "", last = 0, from = "", to = "", found;
      find.lastIndex = 0;
      while ((found = find.exec(text))) {
        const piece = text.slice(last, found.index);
        out += from && !column ? particle(from, to, piece) : piece;
        from = found[0]; to = back.get(from); out += to; last = found.index + from.length;
      }
      return last ? out + (column ? text.slice(last) : particle(from, to, text.slice(last))) : text;
    };
  }

  /* ---------- 말투 바꾸기 ---------- */
  // 안내 글의 끝맺음을 세계에 맞춘다. 사람이 쓴 글, 결제와 개인정보 안내에는 쓰지 않는다.
  const jong = (letter) => { const at = letter.charCodeAt(0) - 0xac00; return at < 0 || at > 11171 ? -1 : at % 28; };
  const withJong = (word, value) => { const at = word.charCodeAt(word.length - 1) - 0xac00; return at < 0 || at > 11171 ? word : word.slice(0, -1) + String.fromCharCode(0xac00 + at - at % 28 + value); };
  const endsAny = (word, list) => list.some((end) => word.endsWith(end));
  // 'ㅂ니다'와 '세요' 앞에서 사라진 ㄹ을 되살린다: 만듭니다 → 만들, 여세요 → 열
  const LOST = ["만드", "줄어드", "스며드", "힘드", "이끄", "흔드", "기우", "머무", "떠드", "베푸"], LOST_ALONE = new Set(["여", "머", "아", "드", "거", "도", "푸", "미", "노", "파", "사", "기", "다", "부", "마", "비", "우", "무", "떠", "저무"]);
  const fullStem = (stem) => LOST_ALONE.has(stem) || endsAny(stem, LOST) || /(?:들어|빨아|끌어|늘어|달아)(?:드)$/.test(stem) ? withJong(stem, 8) : stem;
  // 입니다의 '이'인지, 보이다의 '이'인지 가른다.
  const VERB_I = ["보이", "쓰이", "움직이", "높이", "줄이", "붙이", "먹이", "죽이", "모이", "숨이", "속이", "놓이", "쌓이", "섞이", "들이", "기울이", "반짝이", "깜빡이", "끓이", "녹이", "깎이", "뒤섞이", "묶이", "꺾이", "덮이", "파이", "조이", "늘이", "매이", "서성이", "망설이"];
  const isCopula = (stem) => stem.endsWith("이") && !endsAny(stem, VERB_I);
  const PLAIN_ADJECTIVE = /(?:필요|가능|안전|위험|유리|불리|수상|편|불편|중요|비슷|정확|조용|충분|부족|확실|동일|다양|강|(?<![예요절계])약|(?<![지언공])급|간단|특별|이상|공정|투명|미안|(?<![도부접정안])착|순|선명|희미|완벽|당연|뚜렷|(?<![시경실])험|흔|뜸)하$|(?:빠르|다르|느리|크|흐리|나쁘|바쁘|예쁘|아프|고프|기쁘|슬프|푸르|서투르|드무|아니|시끄럽|짙)$/;
  const CLOSED_VERB = /[찾묻막받읽남얻씻끊놓죽숨먹잡닫앉듣걷넣쌓잃꺾밟웃참뜯깎섞묶벗뽑입집긁훑]$/;
  const YANG = new Set([0, 2, 8]);
  // '해요', '눌러'처럼 '아/어'가 붙은 꼴
  const INFINITIVE = new Map([["누르", "눌러"], ["고르", "골라"], ["모르", "몰라"], ["다르", "달라"], ["빠르", "빨라"], ["흐르", "흘러"], ["부르", "불러"], ["오르", "올라"], ["자르", "잘라"], ["지르", "질러"], ["찌르", "찔러"], ["서두르", "서둘러"], ["가르", "갈라"], ["기르", "길러"], ["따르", "따라"], ["들르", "들러"], ["치르", "치러"], ["모으", "모아"], ["아프", "아파"], ["나쁘", "나빠"], ["바쁘", "바빠"], ["푸르", "푸르러"], ["돕", "도와"], ["듣", "들어"], ["걷", "걸어"], ["짓", "지어"], ["잇", "이어"], ["낫", "나아"], ["뛰", "뛰어"], ["쉬", "쉬어"], ["나뉘", "나뉘어"], ["바뀌", "바뀌어"], ["튀", "튀어"], ["띄", "띄어"]]);
  function infinitive(stem) {
    for (const [from, to] of INFINITIVE) if (stem.endsWith(from)) return stem.slice(0, -from.length) + to;
    const last = stem.at(-1), at = last.charCodeAt(0) - 0xac00;
    if (at < 0 || at > 11171) return stem + "어";
    const vowel = Math.floor(at / 28) % 21, end = at % 28, head = stem.slice(0, -1), swap = (next) => head + String.fromCharCode(0xac00 + at + (next - vowel) * 28);
    if (end === 17 && /(?:어렵|쉽|어둡|가깝|무겁|가볍|아쉽|고맙|눕|줍|굽|맵|반갑|무섭|아름답)$/.test(stem)) return withJong(stem, 0) + "워";
    if (end) return stem + (end !== 20 && YANG.has(vowel) && vowel !== 2 ? "아" : "어");
    if (last === "하") return head + "해";
    // ㅏㅐㅓㅔㅕㅖ 는 그대로, ㅗ→ㅘ, ㅜ→ㅝ, ㅡ→ㅓ, ㅣ→ㅕ, ㅚ→ㅙ
    return { 0: stem, 1: stem, 4: stem, 5: stem, 6: stem, 7: stem, 8: swap(9), 13: swap(14), 18: swap(4), 20: swap(6), 11: swap(10) }[vowel] || stem + "어";
  }
  const openEnd = (word) => word ? jong(word.at(-1)) <= 0 : true;
  // 말끝 하나를 세계의 말투로. stem: 어간, kind: tell(합니다) / ask(합니까) / bid(하세요)
  const TONES = {
    dungeon: {
      tell: (stem, closed) => closed ? `${stem}소` : `${stem}오`, ask: (stem, closed) => closed ? `${stem}소` : `${stem}오`,
      bid: (stem) => `${stem}시오`, may: (stem) => `${stem === "여" ? "열" : stem}겠소`,
    },
    pirate: {
      tell: (stem, closed, before) => stem.endsWith("아니") ? `${stem.slice(0, -1)}닐세` : !closed && isCopula(stem) ? `${stem.slice(0, -1)}일세` : `${stem}네`, ask: (stem) => `${stem}나`,
      bid: (stem, _, end) => `${{ 들으: "듣", 지으: "짓", 도우: "돕", 누우: "눕" }[stem] || fullStem(stem.length > 1 && stem.endsWith("으") && jong(stem.at(-2)) > 0 ? stem.slice(0, -1) : stem)}게${end ? "나" : ""}`,
    },
    dev: {
      tell: (stem, closed) => closed ? /(?:어렵|쉽|어둡|가깝|무겁|가볍|아쉽)$/.test(stem) ? `${withJong(stem, 0)}움` : `${stem}음` : withJong(stem, fullStem(stem) === stem ? 16 : 10), ask: (stem) => `${stem}나`,
      bid: (stem) => `${withJong(stem, 8)} 것`,
    },
    horror: {
      tell(stem, closed, before) {
        if (closed) return stem.endsWith("않") ? `${stem}${/(?:많|좋|같|크|쉽|높|낮|멀|깊|안전하|필요하|위험하)지 $/.test(before) ? "다" : "는다"}` : CLOSED_VERB.test(stem) && !stem.endsWith("좋") ? `${stem}는다` : `${stem}다`;
        if (stem === "머") return "멀다";
        if (isCopula(stem) && !stem.endsWith("아니")) { const noun = stem.slice(0, -1); return noun && openEnd(noun) ? `${noun}다` : `${noun}이다`; }
        return PLAIN_ADJECTIVE.test(stem) ? `${stem}다` : `${withJong(stem, 4)}다`;
      },
      ask: (stem, closed) => isCopula(stem) && !closed ? `${stem.slice(0, -1)}인가` : `${stem}는가`, bid: (stem) => stem === "마" ? "마라" : `${fullStem(stem)}라`,
    },
    space: { bid: (stem) => `${stem}십시오` },
    cyber: {
      tell: (stem, closed, before, noun) => soft(stem, closed, noun, "야", "이야", "아니야"), ask: (stem) => `${stem}나`,
      bid: (stem) => stem === "마" ? "마" : infinitive(fullStem(stem.length > 1 && stem.endsWith("으") && jong(stem.at(-2)) > 0 ? { 들으: "듣", 물으: "묻" }[stem] || stem.slice(0, -1) : stem)),
    },
    // 이야기의 친구가 하는 말. casual 은 위의 cyber 와 같은 반말, kind 는 해요체다.
    kind: { tell: (stem, closed, before, noun) => soft(stem, closed, noun, "예요", "이에요", "아니에요") },
    // 냥체: 시작했다냥 / 있냐옹 / 골라라냥
    pink: {
      tell(stem, closed, before, noun) { return `${isCopula(stem) && !closed && stem === "이" && noun ? openEnd(noun) ? "다" : "이다" : TONES.horror.tell(stem, closed, before)}냥`; },
      ask: (stem, closed) => isCopula(stem) && !closed && openEnd(stem.slice(0, -1)) ? `${stem.slice(0, -1)}냐옹` : `${stem}냐옹`,
      bid: (stem) => `${TONES.cyber.bid(stem)}라냥`,
    },
  };
  function soft(stem, closed, noun, open, shut, not) {
    const tail = open.endsWith("요") ? "요" : "";
    if (stem.endsWith("아니")) return `${stem.slice(0, -2)}${not}`;
    if (!closed && isCopula(stem)) { const word = stem.slice(0, -1); return word === "것" || word.endsWith(" 것") ? `거${open}` : word + (openEnd(word || noun) ? open : shut); }
    return (stem.endsWith("계시") ? "있어" : infinitive(closed ? stem : fullStem(stem))) + tail;
  }
  // 낱말 하나하나에 붙은 말끝만 본다. 뒤에 한글이 이어지면(합니다만) 건드리지 않는다.
  const ENDINGS = /([가-힣]*?)(습니다|습니까|[가-힣]니다|[가-힣]니까|세요|십시오|까요|나요|[았었했있없같겠]어요|이에요|예요|해요)(?![가-힣])/g;
  function toneKo(world, text, noun = "") {
    const tone = TONES[world];
    if (!tone || !/[다까요오](?![가-힣])/.test(text)) return text;
    // “ ” 안은 사람이 한 말이다.
    if (text.includes("“")) return text.split(/(“[^”]*”)/).map((part, index) => index % 2 ? part : toneKo(world, part, index ? "" : noun)).join("");
    if (world === "pink") text = text.replace(/냥펀치([되됩된될돼])/g, (_, end) => `냥펀치당${{ 되: "하", 됩: "합", 된: "한", 될: "할", 돼: "해" }[end]}`);
    return text.replace(ENDINGS, (all, head, end, at) => {
      const before = text.slice(0, at), after = text.slice(at + all.length), stop = /^[.!]/.test(after);
      const tell = (stem, closed) => tone.tell ? tone.tell(stem, closed, before, noun) : null;
      const give = (value) => value ?? all;
      if (end === "습니다") return head ? give(tell(head, true)) : all;
      if (end === "습니까") return head && tone.ask ? tone.ask(head, true) : all;
      if (/니[다까]$/.test(end)) {
        if (jong(end[0]) !== 17) return all;
        const stem = head + withJong(end[0], 0);
        return end.endsWith("다") ? give(tell(stem, false)) : tone.ask ? tone.ask(stem, false) : all;
      }
      if (end === "세요" || end === "십시오") {
        const stem = head;
        if (!stem || stem === "안녕하" || stem === "어서 오") return all;
        if (stem.endsWith("계")) return world === "dungeon" || world === "space" ? tone.bid(stem) : tone.bid ? { pirate: `있게${stop ? "나" : ""}`, dev: "있을 것", horror: "있어라", cyber: "있어", pink: "있어라냥" }[world] : all;
        return tone.bid ? tone.bid(stem, false, stop) : all;
      }
      if (world === "space" && end !== "해요") return all;
      if (world === "kind") return all;
      if (world === "pink" && /[까나]요/.test(end)) return end === "까요" ? `${head}까냥` : `${head}냐옹`;
      if (end === "까요") { const cut = withJong(head, 0); return tone.may ? tone.may(head.endsWith("을") && jong(head.at(-2) || "") > 0 ? head.slice(0, -1) : cut) : `${head}까`; }
      if (end === "나요") return tone.may ? (jong(head.at(-1) || "") > 0 ? `${head}소` : `${head}오`) : `${head}나`;
      // 묻는 말은 묻는 말투로: 이게 뭐예요? → 이게 뭐인가?
      if (after.startsWith("?") && tone.ask) {
        if (end === "해요") return tone.ask(`${head}하`, false);
        if (end.endsWith("어요")) return tone.ask(head + end[0], true);
        if (world === "pink") return `${head}냐옹`;
        if (world === "horror" || world === "pirate") return `${head}인가`;
      }
      if (end === "해요") return give(tell(`${head}하`, false));
      if (end.endsWith("어요")) return give(tell(head + end[0], true));
      return give(tell(`${head}이`, false));
    });
  }
  // 영어와 일본어는 말끝이 단순해서 어울리는 세계에서만 가볍게 바꾼다.
  const JA_ENDS = { pirate: ["だぜ", "ますぜ"], dungeon: ["でござる", "まする"], pink: ["ですにゃ", "ますにゃ"], space: ["であります", "ます"], dev: ["です", "ます"] };
  const toneJa = (world, text) => world === "pink" ? text.replace(/(です|ます|でした|ました|ません|ください)(か)?(?=[。！？]|$)/g, "$1$2にゃ") : JA_ENDS[world] ? text.replace(/です(?=[。！]|$)/g, JA_ENDS[world][0]).replace(/ます(?=[。！]|$)/g, JA_ENDS[world][1]) : text;
  const toneEn = (world, text) => world === "pink" ? text.replace(/([a-z]{2,}(?: [\w'-]+)+)([.!?])$/i, "$1, meow$2") : world !== "pirate" ? text : text.replace(/\b([Yy])ou\b(?!')/g, (_, y) => `${y}e`).replace(/\b([Yy])our\b/g, (_, y) => `${y}er`);
  // noun: 바로 앞 칸에 있는 낱말. "<b>마피아</b>입니다"처럼 나뉜 글에서 받침을 본다.
  const createTone = (world, code) => (text, noun = "") => code === "ko" ? toneKo(world, text, noun) : code === "ja" ? toneJa(world, text) : toneEn(world, text);

  if (typeof module === "object") { module.exports = { WORLDS, BASE, DONGS, JOBS, CODES, createWorld, createPlain, createTone }; return; }

  /* ---------- 지도에 쓰는 그림. 가운데가 (0, 0)이다 ---------- */
  // is-a: 그 사람의 색, is-b: 밝은 곳, is-c: 어두운 곳
  const RIDES = {
    horror: '<path class="is-c" d="M-15 6h30v4h-30z"/><path class="is-a" d="M-15 6v-9q1-6 7-6h13q6 0 8 7l2 8z"/><path class="is-c" d="M-12-1q0-5 4-5h5v5zM0-6h4q4 0 5 5h-9z"/><path class="is-b" d="M-9-12h2v3h-2zM-11-11h6v1h-6z"/><circle class="is-c" cx="-8" cy="10" r="3.4"/><circle class="is-c" cx="9" cy="10" r="3.4"/>',
    pink: '<path class="is-a" d="M-12-1q0-11 11-11t11 11v5h-22z"/><path class="is-b" d="M-8-1q0-7 7-7t7 7z"/><path class="is-c" d="M-15 4h30v2h-30z"/><circle class="is-b" cx="-7" cy="8" r="4"/><circle class="is-b" cx="7" cy="8" r="4"/><path class="is-a" d="M-1-12q-4-3-2-5t2 1q0-3 2-1t-2 5z"/>',
    cyber: '<path class="is-a" d="M-16 3l8-8h13l11 6v4h-32z"/><path class="is-b" d="M-6-3h9l5 3h-17z"/><path class="is-b" d="M-14 8h9v2h-9zM4 8h9v2h-9z"/><path class="is-c" d="M-16 3h32v1h-32z"/>',
    dungeon: '<path class="is-a" d="M-12 3v-6q12-13 24 0v6z"/><path class="is-c" d="M-14 3h28v3h-28zM-4 3v-11h1v11zM4 3v-11h1v11z"/><circle class="is-c" cx="-8" cy="8" r="4.500"/><circle class="is-c" cx="8" cy="8" r="4.500"/><circle class="is-b" cx="-8" cy="8" r="1.800"/><circle class="is-b" cx="8" cy="8" r="1.800"/>',
    pirate: '<path class="is-c" d="M-1-17h2v21h-2z"/><path class="is-a" d="M-3-14q-12 5-11 14h11zM3-15q12 5 11 15h-11z"/><path class="is-c" d="M-16 3h32l-6 9h-20z"/><path class="is-b" d="M-12 6h24l-1 2h-22z"/><path class="is-b" d="M1-19h7l-2 2 2 2h-7z"/>',
    space: '<path class="is-b" d="M-14-4l-6 4 6 4z"/><path class="is-a" d="M-13-6h16q12 1 13 6-1 5-13 6h-16z"/><path class="is-c" d="M-11-6l-3-6h6l7 6zM-11 6l-3 6h6l7-6z"/><circle class="is-b" cx="6" cy="0" r="3"/>',
    dev: '<path class="is-a" d="M-13-8h26v16h-26z"/><path class="is-c" d="M-13-8h26v4h-26z"/><path class="is-b" d="M-9-1h7v2h-7zM0-1h9v2h-9zM-9 3h12v2h-12z"/>',
  };
  const PEOPLE = {
    horror: "M0-8q5 1 5 6 0 2-1 3l2 5h-12l2-5q-1-1-1-3 0-5 5-6zM-2-3h1.500v2h-1.500zM.5-3h1.500v2h-1.500z",
    pink: "M-4-8q2-1 2 4h4q0-5 2-4t0 5q2 2 1 5-1 3-5 3t-5-3q-1-3 1-5-2-4 0-5zM-2 0h1v1.500h-1zM1 0h1v1.500h-1z",
    cyber: "M0-7l6 6-6 7-6-7zM0-3l-2.500 2 2.500 3 2.500-3z",
    dungeon: "M-5-6l5-2 5 2v6q0 4-5 6-5-2-5-6zM-1-4v3h-2v2h2v3h2v-3h2v-2h-2v-3z",
    pirate: "M-7 1h14l-3 5h-8zM-1-8h1v8h-1zM1-8l5 7h-5z",
    space: "M0-8a5.500 5.500 0 0 1 5.500 5.500v3l-2 1.500v4h-7v-4l-2-1.500v-3a5.500 5.500 0 0 1 5.500-5.500zM-3.500-4.500h7v4h-7z",
    dev: "M-4-8l10 9h-5l3 6-2.500 1-3-6-2.500 3z",
  };

  /* ---------- 화면에 적용하기 ---------- */
  const html = document.documentElement;
  const code = () => root.LANG?.code || "ko";
  const active = () => { const id = html.dataset.uiStyle; return WORLDS[id] && !html.classList.contains("kids-on") && !(typeof kids === "object" && kids.on) ? id : ""; };
  // 결제, 개인정보, 출처 안내는 뜻이 달라지면 안 되므로 이름도 말투도 그대로 둔다.
  const built = new Map(), caches = new Map(), shownText = new WeakMap(), shownAttribute = new WeakMap();
  const tool = (kind, id, language) => {
    const key = `${kind}/${id}/${language}`;
    if (!built.has(key)) built.set(key, kind === "plain" ? createPlain(id, language) : kind === "tone" ? createTone(id, language) : createWorld(id, language, kind === "talk"));
    return built.get(key);
  };
  // 별명에 '버스' 같은 말이 들어 있어도 별명은 바꾸지 않는다.
  let nameList = null, nameKeep = null, nameAt = 0;
  function keepNames() {
    if (Date.now() - nameAt > 900 && typeof state === "object") {
      nameAt = Date.now();
      const names = [...(state.room?.members || []), ...(state.game?.players || [])].map((person) => person.nickname).concat(state.nickname || []).filter((name) => typeof name === "string" && name.length > 1);
      const id = active(), risky = id ? [...new Set(names)].filter((name) => tool("ui", id, code())(name) !== name) : [];
      const key = risky.join("\n");
      if (key !== nameList) { nameList = key; nameKeep = risky.length ? new RegExp(risky.sort((a, b) => b.length - a.length).map(escape).join("|"), "g") : null; caches.clear(); }
    }
    return nameKeep;
  }
  function change(text, kind, noun = "") {
    const id = active();
    if (!id || !text) return text;
    const keep = keepNames(), key = `${kind}/${id}/${noun && /^입니/.test(text) ? jong(noun.at(-1)) > 0 : ""}`;
    if (!caches.has(key)) caches.set(key, new Map());
    const cache = caches.get(key), known = cache.get(text);
    if (known !== undefined) return known;
    const run = kind === "name" ? (part) => tool("ui", id, code())(part) : kind === "talk" ? (part) => CODES.reduce((value, language) => tool("talk", id, language)(value), part) : (part) => tool("tone", id, code())(tool("ui", id, code())(part), noun);
    let result = text;
    if (keep?.test(text)) { keep.lastIndex = 0; const names = text.match(keep) || []; result = text.split(keep).map((part, index) => run(part) + (names[index] || "")).join(""); }
    else result = run(text);
    if (cache.size > 3000) cache.clear();
    cache.set(text, result);
    return result;
  }
  const SKIP = "script, style, textarea, template, #kidsGame, .home-legal, .business-info-dialog, [data-plain]";
  function applyText(node) {
    const parent = node.parentElement, value = node.nodeValue;
    if (!parent || !value || !/\S/.test(value)) return;
    const seen = shownText.get(node), id = active();
    if (seen && seen.shown === value && seen.id === id) return;
    const raw = seen && seen.shown === value ? seen.raw : value;
    if (parent.closest(SKIP)) return;
    const talk = parent.closest("[data-talk]");
    if (!talk && parent.closest("[data-raw]")) return;
    let next = id ? change(raw, talk ? "talk" : "ui", node.previousSibling?.textContent || "") : raw;
    // "<b>SNS</b>를"처럼 이름과 조사가 나뉘어 있어도 조사를 맞춘다.
    const before = id && code() === "ko" && /^[가-힣]/.test(raw) ? node.previousSibling : null, name = before?.nodeType === 1 ? shownText.get(before.lastChild) : null;
    if (name && name.raw !== name.shown) next = particle(name.raw, name.shown, next);
    if (next !== raw || seen) shownText.set(node, { raw, shown: next, id });
    if (next !== value) node.nodeValue = next;
  }
  const ATTRIBUTES = ["title", "aria-label", "placeholder", "alt"];
  function applyAttribute(element, name) {
    const value = element.getAttribute(name);
    if (!value || element.closest(`[data-raw], ${SKIP}`)) return;
    const all = shownAttribute.get(element) || {}, seen = all[name], id = active();
    if (seen && seen.shown === value && seen.id === id) return;
    const raw = seen && seen.shown === value ? seen.raw : value, next = id ? change(raw, "ui") : raw;
    if (next !== raw || seen) shownAttribute.set(element, { ...all, [name]: { raw, shown: next, id } });
    if (next !== value) element.setAttribute(name, next);
  }
  function apply(top) {
    if (top.nodeType === Node.TEXT_NODE) { applyText(top); return; }
    if (top.nodeType !== Node.ELEMENT_NODE) return;
    const walker = document.createTreeWalker(top, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let node = top; node; node = walker.nextNode()) {
      if (node.nodeType === Node.TEXT_NODE) applyText(node);
      else for (const name of ATTRIBUTES) if (node.hasAttribute(name)) applyAttribute(node, name);
    }
  }
  let watching = false;
  function watch() {
    if (watching) return;
    watching = true;
    new MutationObserver((records) => {
      if (!active()) return;
      for (const record of records) {
        if (record.type === "characterData") applyText(record.target);
        else if (record.type === "attributes") applyAttribute(record.target, record.attributeName);
        else for (const node of record.addedNodes) if (node.isConnected && !node.parentElement?.closest("head")) apply(node);
      }
    }).observe(html, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
  }
  // 스타일이나 어린이 화면이 바뀌면 화면 전체의 이름을 다시 맞춘다.
  function refresh() {
    nameAt = 0;
    if (!watching && !active()) return;
    watch();
    if (document.body) apply(document.body);
  }

  root.WORLD = Object.freeze({
    ready: true,
    get id() { return active(); },
    t: (text) => change(String(text ?? ""), "ui"),
    // 보내는 글은 원래 말로 되돌린다. 서버와 봇, 다른 스타일을 쓰는 사람이 모두 알아듣는다.
    plain(text) { const id = active(); return id ? CODES.reduce((value, language) => tool("plain", id, language)(value), String(text ?? "")) : text; },
    // 다른 사람이 쓴 글을 보여 줄 때처럼, 장소와 물건의 이름만 바꾸고 말투는 그대로 둔다.
    talk: (text) => change(String(text ?? ""), "talk"),
    // 말투를 이미 맞춰 쓴 글(튜토리얼 이야기)에서 이름만 모두 바꾼다.
    names: (text) => change(String(text ?? ""), "name"),
    // 안내 글을 이야기의 친구가 말하는 것처럼 바꾼다. manner: casual(반말), kind(해요체)
    say: (text, manner) => createTone(manner === "kind" ? "kind" : "cyber", code())(change(String(text ?? ""), "name")),
    ride: () => RIDES[active()] || "",
    person: () => PEOPLE[active()] || "",
    refresh,
  });
  if (html.dataset.uiStyle) refresh();
  html.classList.remove("world-wait");
})(globalThis);
