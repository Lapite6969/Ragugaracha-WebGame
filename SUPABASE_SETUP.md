# 무료 저장소 설정

Render Free의 로컬 파일은 재시작·절전·재배포 뒤 보존되지 않습니다. 이 프로젝트는 Supabase Free의 Postgres를 통해 IP와 검증된 Google 계정 동의, 게임 포인트와 프로필 테두리를 저장할 수 있습니다.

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

### 포인트와 프로필 테두리 테이블

구글 계정별 게임 포인트와 테두리를 저장하려면 같은 **SQL Editor**에서 아래도 한 번 실행합니다. 실행하기 전에도 게임은 그대로 되지만, 포인트는 서버가 다시 켜질 때 사라집니다.

```sql
create table if not exists public.game_accounts (
  account_id text primary key check (account_id ~ '^google_[a-f0-9]{32}$'),
  nickname text not null default '게스트',
  points bigint not null default 0 check (points >= 0),
  frame text,
  created_at timestamptz not null default now()
);
create index if not exists game_accounts_points on public.game_accounts (points desc, account_id);

create table if not exists public.game_point_entries (
  entry_id text primary key,
  account_id text not null,
  points integer not null check (points > 0),
  created_at timestamptz not null default now()
);

create or replace function public.add_game_points(p_entry text, p_account text, p_nickname text, p_points integer)
returns bigint language plpgsql set search_path = '' as $$
declare total bigint;
begin
  insert into public.game_accounts (account_id, nickname) values (p_account, p_nickname)
  on conflict (account_id) do update set nickname = excluded.nickname;
  insert into public.game_point_entries (entry_id, account_id, points) values (p_entry, p_account, p_points)
  on conflict (entry_id) do nothing;
  if found then
    update public.game_accounts set points = points + p_points where account_id = p_account;
  end if;
  select points into total from public.game_accounts where account_id = p_account;
  return total;
end $$;

alter table public.game_accounts enable row level security;
alter table public.game_point_entries enable row level security;
revoke all on public.game_accounts, public.game_point_entries from anon, authenticated;
revoke all on function public.add_game_points(text, text, text, integer) from public, anon, authenticated;
grant select, insert, update on public.game_accounts, public.game_point_entries to service_role;
grant execute on function public.add_game_points(text, text, text, integer) to service_role;
```

### 랭킹전, 미션, AI 테이블

티어와 MMR, 미션, 얻은 직업과 스킨, 그리고 AI가 배운 것을 저장하려면 아래도 한 번 실행합니다. 실행하기 전에도 게임은 되지만, 서버가 다시 켜질 때 이 기록이 사라집니다. 실행한 뒤 5분쯤 지나 게임 주소 끝에 `/api/health`를 붙여 열었을 때 `"saved":true`가 보이면 저장되고 있는 것입니다.

```sql
create table if not exists public.game_progress (
  account_id text primary key check (account_id ~ '^google_[a-f0-9]{32}$'),
  version integer not null default 1,
  nickname text not null default '게스트',
  mmr integer not null default 1000,
  ranked_games integer not null default 0,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists game_progress_mmr on public.game_progress (mmr desc, account_id) where ranked_games > 0;

create table if not exists public.game_ai (
  id text primary key,
  version integer not null default 1,
  model jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.game_progress enable row level security;
alter table public.game_ai enable row level security;
revoke all on public.game_progress, public.game_ai from anon, authenticated;
grant select, insert, update on public.game_progress, public.game_ai to service_role;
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
