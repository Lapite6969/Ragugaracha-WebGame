# 무료 동의 저장소 설정

Render Free의 로컬 파일은 재시작·절전·재배포 뒤 보존되지 않습니다. 이 프로젝트는 Supabase Free의 Postgres를 통해 IP와 검증된 Google 계정 동의를 저장할 수 있습니다.

## 1. Supabase 프로젝트와 테이블 만들기

Supabase에서 Free 프로젝트를 만든 뒤 **SQL Editor**에서 아래를 한 번 실행합니다.

```sql
create table if not exists public.participation_consents (
  identity_hash text primary key check (identity_hash ~ '^[a-f0-9]{64}$'),
  accepted_at timestamptz not null default now()
);

alter table public.participation_consents enable row level security;
revoke all on public.participation_consents from anon, authenticated;
grant select, insert on public.participation_consents to service_role;
```

## 2. Render 환경 변수 넣기

Supabase **Project URL**과 서버용 **Secret key**를 Render 서비스의 Environment Variables에 추가합니다.

- `SUPABASE_URL`: Supabase 프로젝트 URL
- `SUPABASE_SECRET_KEY`: `sb_secret_`로 시작하는 Secret key

Cloudflare로 운영할 때는 같은 값을 Worker의 **Settings → Variables and Secrets**에 **Secret** 형식으로 넣습니다. 순서는 `DEPLOYMENT.md`에 있습니다.

Secret key는 서버에서만 쓰며 브라우저나 GitHub 파일에 넣지 않습니다. Blueprint 설정은 이 값들을 Render에서 입력받도록 되어 있습니다.

## 3. 배포하고 확인하기

Render에서 최신 GitHub 커밋을 배포합니다. Supabase가 연결된 상태로 참여 안내에 동의하면 해시 값이 테이블에 저장되고, 같은 IP 또는 Google 계정으로 다시 접속했을 때 안내를 건너뜁니다.

Supabase Free 프로젝트는 일정 기간 활동이 적으면 일시 중지될 수 있습니다. 데이터는 보존되지만, 멈춘 프로젝트는 Supabase 대시보드에서 다시 시작해야 합니다. 사용량이나 조건은 바뀔 수 있으므로 [Supabase Free 요금제](https://supabase.com/pricing)와 [프로젝트 일시 중지 안내](https://supabase.com/docs/guides/platform/free-project-pausing)를 확인하세요.
