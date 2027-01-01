# 배포

두 곳에 배포할 수 있습니다. GitHub의 `main`에 올리면 연결된 곳에 자동으로 반영됩니다.

| 주소 | 배포 위치 | 설정 파일 |
| --- | --- | --- |
| https://ragugaracha.app | Cloudflare | `wrangler.jsonc`, `cloudflare/` |
| https://ragugaracha.kro.kr | Render | `render.yaml` |

방과 게임은 서버마다 따로 있으므로, `ragugaracha.kro.kr`의 첫 화면을 열면 `server.js`의 `MOVED_HOSTS` 설정에 따라 `ragugaracha.app`으로 넘어갑니다. Render는 이 이동을 위해 켜 둡니다.

## 올리기 전에

화면 파일(`*.js`, `*.css`, `*.html`)을 고쳤으면 `main`에 올리기 전에 한 번 돌립니다.

```
node tools/build.js
```

`themes.css`를 스타일마다 한 파일(`themes-cyber.css` 등)로 나누고, HTML에 적힌 주소의 `?v=`를 파일 내용의 지문으로 바꿉니다. 브라우저는 지문이 같은 파일을 1년 동안 저장하므로, 돌리지 않고 올리면 접속자에게 바뀐 화면이 보이지 않습니다. 빠뜨리면 `node --test`가 알려 줍니다. `themes-*.css`는 직접 고치지 않습니다.

## Cloudflare

화면 파일은 Worker(`cloudflare/worker.js`)가 바로 내보내고, `/api`와 `/ws`는 게임 서버 컨테이너 한 대로 넘깁니다. 컨테이너는 접속자가 모두 나가고 약 10분 뒤 쉬며, 누가 들어오면 다시 켜집니다.

처음 한 번만 설정합니다.

1. **Workers & Pages → Plans**에서 Workers Paid를 구독합니다. 컨테이너는 유료 요금제에서만 동작합니다.
2. Worker `ragugaracha-webgame`의 **Settings → Builds**에서 Deploy command가 `npx wrangler deploy`인지 확인하고 `main`에 올립니다. 첫 배포는 컨테이너 준비에 몇 분 걸릴 수 있습니다.
3. 배포가 끝나면 **Settings → Variables and Secrets**에 아래 값을 **Secret** 형식으로 넣고 배포합니다. 바뀐 값은 서버가 저절로 다시 켜지며 적용됩니다.
   - `GOOGLE_CLIENT_ID`
   - `SUPABASE_URL`
   - `SUPABASE_SECRET_KEY`
   - `CONSENT_HASH_SECRET`: 로그인 쿠키를 잠그는 비밀 값입니다. Render에서 쓰고 있을 때만 같은 값으로 넣습니다.
4. Google Cloud Console의 OAuth 클라이언트에서 승인된 JavaScript 원본에 `https://ragugaracha.app`을 추가합니다.

포트원 V2 결제 연결:

1. 포트원 전자결제 신청이 승인된 뒤, 포트원 관리자 콘솔에서 결제대행사 채널을 연결하고 테스트 또는 운영 채널의 `Store ID`와 `채널 키`를 확인합니다.
2. Supabase SQL Editor에서 `portone-frame-shop.sql`을 실행합니다. 기존 KCP용 상점 테이블이 이미 있다면 이 파일을 실행해 포트원 주문 확인 함수를 추가합니다.
3. Worker의 **Settings → Variables and Secrets**에 다음 값을 설정합니다. `PORTONE_API_SECRET`은 Secret으로 저장합니다.
   - `PORTONE_MODE`: 테스트 채널은 `test`, 운영 채널은 `live`
   - `PORTONE_STORE_ID`: 포트원 Store ID
   - `PORTONE_CHANNEL_KEY`: 연결한 결제대행사 채널 키
   - `PORTONE_API_SECRET`: 포트원 V2 API Secret
4. 테스트 결제 승인 확인 전에는 `PORTONE_MODE=test`와 테스트 채널 키를 사용합니다.

알아 둘 점:

- 새로 배포하면 서버가 다시 켜지므로 진행 중인 게임이 끝납니다.
- 웹에 공개할 파일은 `.assetsignore`, 컨테이너에 넣을 파일은 `.dockerignore`와 `cloudflare/Dockerfile`에 적은 것뿐입니다. 서버가 새 파일을 쓰게 되면 뒤의 두 곳에 추가합니다.
- 참여 기록 파일은 컨테이너가 쉬거나 다시 켜지면 사라집니다. 첫 규칙 안내를 본 것은 계정의 진행 기록에 남습니다.
- 빌드가 권한 오류로 실패하면 **Settings → Builds**에서 API token을 새로 만들어 선택합니다.

참고: [Cloudflare Containers](https://developers.cloudflare.com/containers/), [요금](https://developers.cloudflare.com/containers/platform/pricing/)

## Render

이 프로젝트는 정적 사이트가 아니라 HTTP와 WebSocket을 함께 쓰는 Node 웹 서비스입니다. GitHub 저장소를 Render의 **Web Service**로 연결하고 다음 명령을 사용합니다.

- Build Command: `npm ci`
- Start Command: `npm start`
- `render.yaml`을 적용하면 위 명령과 `HOST`, 쿠키 보안, Render 접속 IP 설정이 자동 입력됩니다. `GOOGLE_CLIENT_ID`는 Render 환경 변수 화면에서 Google OAuth 웹 클라이언트 ID를 입력합니다.
- Render의 `PORT` 환경 변수는 서버가 자동으로 사용합니다.

현재 멀티플레이 방, 연결 세션, 게임 점수는 Node 프로세스 메모리에 저장됩니다. 따라서 단일 인스턴스로 실행해야 하며, 재시작이나 무료 서비스의 유휴 정지 후에는 진행 중인 방과 게임이 초기화됩니다. 여러 인스턴스로 확장하기 전에 방·세션·점수 상태를 Redis나 데이터베이스로 옮겨야 합니다.

참여 기록은 기본적으로 `data/private/participation-audit.jsonl`에 기록되고 Render 무료 서비스에서는 재배포·재시작 시 파일이 사라집니다. 영구 보관이 필요하면 유료 Render Web Service에 디스크를 `/var/data`로 연결한 뒤 `AUDIT_DIR=/var/data`를 설정합니다. Render는 기본 파일 시스템이 임시 저장이며 무료 서비스에는 영구 디스크를 제공하지 않습니다.

Render Web Service는 공개 HTTP와 WebSocket 연결을 지원하고, 서비스는 `0.0.0.0:$PORT`에 바인딩해야 합니다. 접속이 한곳에서 쏟아지는지 볼 때 쓰는 주소는 `TRUST_RENDER_FORWARDED_IP=true`일 때 Render가 전달하는 `X-Forwarded-For`에서 읽고, 저장하지 않습니다.

- [Render Web Services](https://render.com/docs/web-services)
- [Render WebSockets](https://render.com/docs/websocket)
- [Render persistent disks](https://render.com/docs/disks)
