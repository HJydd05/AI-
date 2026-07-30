-- =====================================================================
-- 20260730120000_init_user_table.sql
-- Phase 0.6 · MVP-P0 数据模型首版
-- 详见：doc/研发评审材料-MVP-P0.md §5（数据模型细化）
--      doc/产品需求文档（MVP）优化版.md §8
-- =====================================================================

-- 启用必要扩展
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. user_profile（Supabase Auth 用户的业务扩展）
--    注：auth.users 由 Supabase 管理，本表 1:1 关联，存额度等业务字段
-- ---------------------------------------------------------------------
create table public.user_profile (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  monthly_quota integer not null default 100000,  -- 10 万字符
  used_quota integer not null default 0,
  quota_reset_date date not null default (date_trunc('month', now()) + interval '1 month')::date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.user_profile is '用户业务资料；额度惰性重置（请求时比对 quota_reset_date）';

create index user_profile_email_idx on public.user_profile(email);

-- 自动更新 updated_at
create or replace function public.touch_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger user_profile_touch
  before update on public.user_profile
  for each row execute function public.touch_updated_at();

-- auth.users 插入后自动创建 profile
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.user_profile (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- RLS：用户只能读写自己的资料
alter table public.user_profile enable row level security;

create policy "users can read own profile"
  on public.user_profile for select
  using (auth.uid() = id);

create policy "users can update own profile"
  on public.user_profile for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 仅 service_role 可插入（注册流程由后端触发器完成）
create policy "service_role inserts profile"
  on public.user_profile for insert
  with check (auth.role() = 'service_role');

-- ---------------------------------------------------------------------
-- 2. translation_history（最近 50 条历史；免登录不写）
-- ---------------------------------------------------------------------
create table public.translation_history (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.user_profile(id) on delete cascade,
  source_text text not null,
  translated_text text not null,
  source_lang text not null check (source_lang in ('auto', 'en', 'zh')),
  target_lang text not null check (target_lang in ('en', 'zh')),
  type text not null check (type in ('text', 'doc', 'image')),
  created_at timestamptz not null default now()
);

create index translation_history_user_created_idx
  on public.translation_history (user_id, created_at desc);

alter table public.translation_history enable row level security;

create policy "users read own history"
  on public.translation_history for select
  using (auth.uid() = user_id);

create policy "users insert own history"
  on public.translation_history for insert
  with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------
-- 3. glossary（术语库）
-- ---------------------------------------------------------------------
create table public.glossary (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.user_profile(id) on delete cascade,
  source_term text not null,
  target_term text not null,
  created_at timestamptz not null default now(),
  unique (user_id, source_term)
);

create index glossary_user_idx on public.glossary (user_id);

alter table public.glossary enable row level security;

create policy "users read own glossary"
  on public.glossary for select
  using (auth.uid() = user_id);

create policy "users manage own glossary"
  on public.glossary for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------
-- 4. document_task（文档翻译异步任务）
-- ---------------------------------------------------------------------
create table public.document_task (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.user_profile(id) on delete cascade,  -- 免登录态可为 null
  file_name text not null,
  file_type text not null check (file_type in ('pdf', 'docx', 'txt')),
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'completed', 'failed')),
  progress smallint not null default 0 check (progress between 0 and 100),
  extracted_text text,
  translated_text text,
  error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index document_task_status_idx on public.document_task (status);
create index document_task_user_created_idx on public.document_task (user_id, created_at desc);

alter table public.document_task enable row level security;

-- 免登录任务通过临时 task_id + secret 校验（具体由后端业务层把关）
create policy "users read own document tasks"
  on public.document_task for select
  using (auth.uid() = user_id);

-- 任务写入由后端 service_role 完成，不开放给前端