begin;

create table if not exists public.profile_frame_inventory (
  account_id text not null references public.game_accounts(account_id) on delete cascade,
  frame text not null check (frame in ('window', 'brick', 'vine', 'gear', 'star', 'wave', 'chain', 'roach')),
  order_id text not null unique,
  created_at timestamptz not null default now(),
  primary key (account_id, frame)
);

create table if not exists public.profile_frame_orders (
  order_id text primary key check (order_id ~ '^frame-[a-f0-9]{32}$'),
  account_id text not null references public.game_accounts(account_id) on delete cascade,
  amount integer not null check (amount = 5000),
  frame text not null check (frame in ('window', 'brick', 'vine', 'gear', 'star', 'wave', 'chain', 'roach')),
  status text not null default 'ready' check (status in ('ready', 'confirming', 'paid', 'failed')),
  trace_no text,
  approval_key text,
  pay_url text,
  tno text unique,
  enc_data text,
  enc_info text,
  tran_cd text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create index if not exists profile_frame_orders_account_status
  on public.profile_frame_orders (account_id, status, created_at desc);

alter table public.profile_frame_inventory enable row level security;
alter table public.profile_frame_orders enable row level security;
revoke all on public.profile_frame_inventory, public.profile_frame_orders from anon, authenticated;
grant select, insert, update, delete on public.profile_frame_inventory, public.profile_frame_orders to service_role;

create or replace function public.create_profile_frame_order(p_order_id text, p_account_id text, p_amount integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_frame text;
  saved public.profile_frame_orders%rowtype;
begin
  if p_amount <> 5000 or p_order_id !~ '^frame-[a-f0-9]{32}$' then
    raise exception using errcode = '22023', message = 'invalid profile frame order';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_account_id, 0));
  insert into public.game_accounts (account_id, nickname)
  values (p_account_id, '게스트')
  on conflict (account_id) do nothing;
  perform 1 from public.game_accounts where account_id = p_account_id for update;

  select * into saved from public.profile_frame_orders
  where account_id = p_account_id and status = 'ready'
  order by created_at desc limit 1 for update;
  if found then return to_jsonb(saved); end if;
  if exists (select 1 from public.profile_frame_orders where account_id = p_account_id and status = 'confirming') then
    raise exception using errcode = 'P1002', message = 'profile frame payment is confirming';
  end if;

  select candidate.frame into selected_frame
  from unnest(array['window', 'brick', 'vine', 'gear', 'star', 'wave', 'chain', 'roach']) as candidate(frame)
  where not exists (
    select 1 from public.profile_frame_inventory owned
    where owned.account_id = p_account_id and owned.frame = candidate.frame
  )
  and not exists (
    select 1 from public.profile_frame_orders reserved
    where reserved.account_id = p_account_id
      and reserved.frame = candidate.frame
      and reserved.status in ('ready', 'confirming')
  )
  order by random()
  limit 1;

  if selected_frame is null then
    raise exception using errcode = 'P0001', message = 'no profile frame remains';
  end if;

  insert into public.profile_frame_orders (order_id, account_id, amount, frame)
  values (p_order_id, p_account_id, p_amount, selected_frame)
  returning * into saved;
  return to_jsonb(saved);
end;
$$;

create or replace function public.begin_profile_frame_order(p_order_id text, p_enc_data text, p_enc_info text, p_tran_cd text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  saved public.profile_frame_orders%rowtype;
begin
  update public.profile_frame_orders
  set status = 'confirming', enc_data = p_enc_data, enc_info = p_enc_info, tran_cd = p_tran_cd
  where order_id = p_order_id and status in ('ready', 'confirming')
  returning * into saved;
  if found then return to_jsonb(saved); end if;

  select * into saved from public.profile_frame_orders where order_id = p_order_id;
  if found then return to_jsonb(saved); end if;
  return null;
end;
$$;

create or replace function public.complete_profile_frame_order(p_order_id text, p_tno text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  saved public.profile_frame_orders%rowtype;
begin
  select * into saved from public.profile_frame_orders where order_id = p_order_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'profile frame order not found'; end if;
  if saved.status = 'paid' then return jsonb_build_object('frame', saved.frame); end if;
  if saved.status <> 'confirming' or p_tno is null or length(p_tno) = 0 then
    raise exception using errcode = 'P0001', message = 'profile frame order is not confirming';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(saved.account_id, 0));
  insert into public.profile_frame_inventory (account_id, frame, order_id)
  values (saved.account_id, saved.frame, saved.order_id);
  update public.game_accounts set frame = saved.frame where account_id = saved.account_id;
  update public.profile_frame_orders
  set status = 'paid', tno = p_tno, paid_at = now(), approval_key = null, pay_url = null, enc_data = null, enc_info = null, tran_cd = null
  where order_id = saved.order_id;
  return jsonb_build_object('frame', saved.frame);
end;
$$;

create or replace function public.fail_profile_frame_order(p_order_id text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profile_frame_orders set status = 'failed', approval_key = null, pay_url = null, enc_data = null, enc_info = null, tran_cd = null
  where order_id = p_order_id and status in ('ready', 'confirming');
  return found;
end;
$$;

create or replace function public.profile_frame_shop_ready()
returns boolean
language sql
security definer
set search_path = public
as $$
  select true;
$$;

revoke all on function public.create_profile_frame_order(text, text, integer) from public, anon, authenticated;
revoke all on function public.begin_profile_frame_order(text, text, text, text) from public, anon, authenticated;
revoke all on function public.complete_profile_frame_order(text, text) from public, anon, authenticated;
revoke all on function public.fail_profile_frame_order(text) from public, anon, authenticated;
revoke all on function public.profile_frame_shop_ready() from public, anon, authenticated;
grant execute on function public.create_profile_frame_order(text, text, integer) to service_role;
grant execute on function public.begin_profile_frame_order(text, text, text, text) to service_role;
grant execute on function public.complete_profile_frame_order(text, text) to service_role;
grant execute on function public.fail_profile_frame_order(text) to service_role;
grant execute on function public.profile_frame_shop_ready() to service_role;

commit;
