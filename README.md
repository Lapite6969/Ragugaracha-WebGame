# 라꾸까라차

픽셀 인터넷 커뮤니티 안을 바퀴벌레가 돌아다니는 한국어 소셜 추리 웹게임입니다. 게임 시작 컷인이 끝난 뒤 세로형 9:16 스마트폰만 화면 중앙에 보여 주고, 게시판·채팅·미션·투표를 기기 안에서 이용합니다.

## 실행

Node.js 20 이상에서 의존성을 설치하고 실행합니다.

```powershell
npm install
npm start
```

브라우저에서 `http://localhost:4173`을 열면 됩니다. `server.js`는 기본으로 로컬 컴퓨터에서만 접속할 수 있게 묶여 있습니다.

현재 대전은 한 브라우저 안에서만 작동합니다. 방·채팅·봇·게임 상태는 브라우저 메모리에 있고 서버는 뉴스·Google 인증·참여 로그만 처리하므로, 같은 LAN의 다른 기기에서 페이지가 열려도 같은 방에 참가할 수 없습니다. LAN이나 인터넷 실시간 대전에는 서버의 공유 방 상태와 WebSocket 연결이 먼저 필요합니다. TLS 인증서만 추가해도 이 상태 공유가 생기지는 않습니다.

### Google 프로필 연결

Google Cloud에서 OAuth 2.0 웹 클라이언트를 만들고 JavaScript 승인 출처에 `http://localhost`와 `http://localhost:4173`을 추가합니다. 브라우저에서 `127.0.0.1` 주소로 열 경우에는 `http://127.0.0.1:4173`도 추가해야 합니다. 주소는 경로 없이 scheme·host·port가 브라우저 주소와 정확히 같아야 합니다. OAuth 동의 화면도 설정한 뒤, 아래처럼 Client ID를 환경 변수로 지정하고 서버를 시작합니다.

```powershell
$env:GOOGLE_CLIENT_ID = "1234567890-example.apps.googleusercontent.com"
npm start
```

Client ID는 공개 식별자라 브라우저에 전달되지만, 인증 토큰 검증은 서버에서 `google-auth-library`로 합니다. 브라우저에는 12시간 만료의 HttpOnly 세션 쿠키만 전달하며 ID 토큰은 저장하지 않습니다. 이 데모는 프로필 세션을 메모리에 보관하므로 서버가 재시작되면 다시 연결해야 합니다. HTTPS 배포에서는 `COOKIE_SECURE=true`로 Secure 쿠키를 켜세요. TLS 역방향 프록시를 쓰면 `TRUSTED_PROXY_IP`에 프록시 주소를 지정하고, 프록시가 `X-Forwarded-Proto`를 `https`로 설정하도록 해야 서버가 HTTPS 출처를 확인할 수 있습니다.

## 현재 플레이 흐름

- 메인 화면에서 온라인 대전, 규칙, 출처를 선택합니다. 대전 화면에는 사설방 목록과 시즌 점수 상위 5명이 표시됩니다.
- 방장 기능: 사설방 생성·해산, 참가자 나가기, 초대 링크 복사, 봇 추가, 방장 위임, 대기실 채팅.
- 봇은 서로 다른 성격의 미리 작성한 9개 프로필 중에서 선택합니다. 한 방에는 같은 봇을 두 번 넣을 수 없습니다.
- 방장은 대기실에서 게임 제한 시간을 10~60분 사이로 설정할 수 있습니다. 기본값은 20분입니다.
- 게임 시작 컷인이 끝나면 화면 가운데 세로형 9:16 스마트폰만 열립니다. 앱은 커뮤니티 게시판과 메신저이며, 차단 관리와 프로필도 화면 안에서 열 수 있습니다.
- 글은 플레이어마다 1분에 하나, 닉네임은 게시물마다 바꿀 수 있습니다. 댓글과 2MB 이하 JPEG·PNG·WebP 사진 첨부를 지원합니다. 사진은 현재 브라우저 세션의 Blob URL로만 보여 주며 서버에 업로드하지 않습니다.
- 마피아 미션 목표는 방장이 1~10개(기본 2개)로 설정합니다. 게임 시작 즉시 첫 임무를 받고, 완료할 때마다 목표 수에 도달할 때까지 다음 임무로 교체됩니다. 리롤권은 1~5개(기본 1개)로 설정합니다. 임무는 본인이 지정 장소에서 단어를 말하거나, 지정 참가자가 아무 공간에서든 단어를 말하게 하는 두 유형입니다. 시민도 시작 시와 이후 7분마다 같은 두 유형 중 하나를 받습니다. 시민 미션을 완료하면 체크 표시와 랜덤 마피아 임무 하나를 단어 후보 없이 보여 주는 닫기 팝업이 뜹니다.
- 누구나 참가자를 지정해 새 채팅방을 만들 수 있고, 초대한 사람은 자동으로 입장합니다. 투표 제안은 참가 인원 40%가 승인하면 시작되어 2분간 진행됩니다. 투표는 한 게임에 한 번, 무효 처리되면 한 번 재시도할 수 있습니다. 후보가 선출되면 마피아 선출 시 시민 팀이, 다른 사람이 선출되면 마피아 팀이 승리합니다. 마피아 팀 승리는 +100점, 시민 팀 승리는 +20점입니다. 브라우저에 저장한 데모 점수로 상위 5위를 만듭니다.
- 시작 컷인, 승패 종료음, 버튼 클릭음, 키 입력음은 `assets/sfx/`에 둡니다. 게임 시작에는 시작 징글이, 게임 종료에는 플레이어의 승패에 맞는 징글이 나옵니다.
- 봇 성격, 역할별 계획, 대화 주기, 키워드 기반 텍스트 신호 감식은 `bot-engine.js`에서 처리합니다. 현재 텍스트 감식은 게임 내부의 단순 규칙이며 사람의 실제 성향이나 진실을 판정하지 않습니다.

추가 규칙: 방장은 마피아 미션 목표를 1~10개(기본 2개), 리롤권을 1~5개(기본 1개)로 설정합니다. 봇은 성격에 따라 말투와 반응을 달리하지만 모두 미션 수행과 게임 정보 수집을 먼저 고려합니다. 봇도 플레이어처럼 채팅방을 만들고 참가자를 초대할 수 있습니다.

모든 봇은 질문에 답하고, 토론 내용을 살피며, 맡은 미션을 계속 시도합니다. 성격에 따라 반응 속도, 질문의 직접성, 발언 빈도를 다르게 둡니다.

## GameMeca 뉴스

서버가 GameMeca RSS를 가져와 2분간 캐시합니다. 게임 안 게시판의 검색창 바로 아래에서 최신 항목을 1분마다 무작위로 표시하며, 원문 제목과 링크를 누르면 게임메카로 이동합니다.

## 에셋

화면 제목과 짧은 메뉴 이름에는 Dalgona의 [Neo둥근모](https://github.com/neodgm/neodgm-webfont) 1.601 웹폰트를 사용합니다. 글꼴 파일은 44 KB WOFF2로 로컬 제공하고, 본문은 시스템 한글 글꼴을 사용합니다. SIL Open Font License 1.1 전문은 `assets/fonts/LICENSE-NeoDunggeunmo.txt`에 있습니다.

`assets/pixel-community.svg`와 `assets/pixel-roach.svg`는 인터넷 게시판과 돌아다니는 바퀴벌레를 그린 픽셀 SVG입니다. `assets/app-board.svg`, `assets/app-chat.svg`도 프로젝트에서 직접 만든 픽셀 이미지입니다.

효과음은 Kenney의 [UI Audio](https://kenney.nl/assets/ui-audio) 및 [Music Jingles](https://kenney.nl/assets/music-jingles)에서 가져왔습니다. 두 팩은 CC0 1.0으로 제공되며 출처 표기는 의무가 아니지만, 게임의 출처 창에 사용 파일을 적었습니다.

- `assets/sfx/ui-click.wav` — UI Audio `click1.wav`, 버튼 클릭
- `assets/sfx/typing-key.wav` — UI Audio `click3.wav`, 텍스트 입력
- `assets/sfx/game-start.ogg` — Music Jingles `jingles_NES07.ogg`, 게임 시작
- `assets/sfx/game-win.ogg` — Music Jingles `jingles_NES03.ogg`, 승리 종료
- `assets/sfx/game-over.ogg` — Music Jingles `jingles_NES00.ogg`, 패배 종료

- `assets/pixel-community.svg` — 메인 장면과 게임 기기 배경
- `assets/pixel-roach.svg` — 화면을 돌아다니는 바퀴벌레 스프라이트
- `assets/app-board.svg` — 커뮤니티 앱 아이콘
- `assets/app-chat.svg` — 메신저 아이콘

Gemini에서 교체 이미지를 만들 때는 원본의 시각 언어를 유지할 수 있도록 320×200 픽셀아트 도시 배경, 16×16 픽셀 격자의 64×64 앱 아이콘, 읽을 수 있는 글자·실제 브랜드·식별 가능한 인물은 없는 형식으로 각각 생성하면 됩니다. 생성 후 SVG 파일명에 맞춰 PNG 또는 WebP로 저장하고 HTML/CSS 경로를 바꾸면 됩니다.

## 보안과 로그 범위

로컬 서버는 보안 헤더와 엄격한 CSP를 설정하고, 감사 로그 요청의 본문 크기·이벤트 종류·Origin·요청 횟수를 제한합니다. 기본으로 loopback에만 바인딩하며 `data/` 경로는 정적 파일로 제공하지 않습니다.

참여 로그는 `data/private/participation-audit.jsonl`에 따로 저장합니다. 로그인·방 생성·참가·나가기·방장 변경·게임 시작/종료·닉네임 변경 시 서버 시각, 닉네임, 방 ID, 연결 IP를 기록하고 30일 후 제거합니다. 게시글·댓글·채팅 본문·사진은 로그에 넣지 않습니다. 로컬 브라우저의 IP는 보통 `127.0.0.1` 또는 `::1`이므로, 현재 파일은 실제 인터넷 플레이어 IP 기록이나 법적 증거로 쓸 수 없습니다. 사용자 ID도 게스트 브라우저 값이므로 실제 신원을 인증하지 않습니다.

실제 공개 서비스로 옮기기 전에는 개인정보 처리 목적·법적 근거·보유 기간을 정식 처리방침에 반영해야 합니다. 인증 세션에서 서버가 계정을 식별하고, 역방향 프록시가 사용자 IP를 `X-Real-IP`로 덮어쓰도록 구성한 경우에만 `TRUSTED_PROXY_IP` 환경 설정으로 그 프록시를 신뢰해야 합니다. 로그 접근은 운영자 권한으로 제한해야 합니다. 사진 업로드는 서버에서 다시 디코딩·재인코딩해 EXIF를 제거하고, 웹 루트 밖에 저장해야 합니다. 현재 서버를 공용 인터넷에 바로 노출하지 마세요.

Google 계정 연결은 프로필 이름과 사진만 읽습니다. 이메일이나 토큰을 감사 로그에 쓰지 않습니다. 계정 데이터베이스와 다중 기기 랭킹은 아직 연결하지 않았고, 게임 점수는 브라우저 데모 저장소에 남습니다. 스킨 상점도 결제 연동 전이라 미리보기만 있습니다.

## 온라인 확장 시

이 데모의 방·랭킹·봇 상태는 한 브라우저 안에 있습니다. 온라인 대전에서는 게임 승패와 미션 진행 상태를 서버가 판정해야 합니다. 지역별 게시판만 지연 로딩하고, 이미지 크기·페이지 길이·게시 빈도를 서버에서도 제한하세요. AI 모델은 `BotEngine.decide(context)`와 같은 제한된 액션 계약 뒤에 두고, 시간 제한·JSON 스키마 검증·출력 이스케이프·요청량 한도를 적용하세요.

보안 참고 자료:

- [OWASP ASVS 5.0.0](https://asvs.owasp.org/)
- [OWASP API Security Top 10: 2023](https://api-security.owasp.org/editions/2023/en/0x11-t10/)
- [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)
- [개인정보 보호법 제29조·제30조](https://www.law.go.kr/LSW/lsPdfPrint.do?ancYnChk=0&efYd=20260911&joAllCheck=Y&lsiSeq=283839#page=21)
- [개인정보 보호법 제21조](https://www.law.go.kr/lsLinkProc.do?joNo=002100&lsClsCd=L&lsNm=%EA%B0%9C%EC%9D%B8%EC%A0%95%EB%B3%B4+%EB%B3%B4%ED%98%B8%EB%B2%95&mode=11)
- [Google backend authentication](https://developers.google.com/identity/sign-in/web/backend-auth)
- [X authentication overview](https://docs.x.com/fundamentals/authentication/overview)
- [GameMeca RSS](https://www.gamemeca.com/rss.php)
