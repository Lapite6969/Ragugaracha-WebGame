# Render 배포

이 프로젝트는 정적 사이트가 아니라 HTTP와 WebSocket을 함께 쓰는 Node 웹 서비스입니다. GitHub 저장소를 Render의 **Web Service**로 연결하고 다음 명령을 사용합니다.

- Build Command: `npm ci`
- Start Command: `npm start`
- `render.yaml`을 적용하면 위 명령과 `HOST`, 쿠키 보안, Render 접속 IP 설정이 자동 입력됩니다. `GOOGLE_CLIENT_ID`는 Render 환경 변수 화면에서 Google OAuth 웹 클라이언트 ID를 입력합니다.
- Render의 `PORT` 환경 변수는 서버가 자동으로 사용합니다.

현재 멀티플레이 방, 연결 세션, 게임 점수는 Node 프로세스 메모리에 저장됩니다. 따라서 단일 인스턴스로 실행해야 하며, 재시작이나 무료 서비스의 유휴 정지 후에는 진행 중인 방과 게임이 초기화됩니다. 여러 인스턴스로 확장하기 전에 방·세션·점수 상태를 Redis나 데이터베이스로 옮겨야 합니다.

참여 기록은 기본적으로 `data/private/participation-audit.jsonl`에 기록되고 Render 무료 서비스에서는 재배포·재시작 시 파일이 사라집니다. 영구 보관이 필요하면 유료 Render Web Service에 디스크를 `/var/data`로 연결한 뒤 `AUDIT_DIR=/var/data`를 설정합니다. Render는 기본 파일 시스템이 임시 저장이며 무료 서비스에는 영구 디스크를 제공하지 않습니다.

Render Web Service는 공개 HTTP와 WebSocket 연결을 지원하고, 서비스는 `0.0.0.0:$PORT`에 바인딩해야 합니다. 실제 접속 IP 기록은 `TRUST_RENDER_FORWARDED_IP=true`일 때 Render가 전달하는 `X-Forwarded-For`에서 읽습니다.

- [Render Web Services](https://render.com/docs/web-services)
- [Render WebSockets](https://render.com/docs/websocket)
- [Render persistent disks](https://render.com/docs/disks)
