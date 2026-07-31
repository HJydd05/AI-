-- =====================================================================
-- 20260731100000_multilang_and_fixes.sql
-- Phase 2 修正 + 多语种扩展
--
-- 本迁移是幂等的，可在已执行过 20260730120000 的库上安全重跑；
-- 若初版迁移从未执行，请先执行 20260730120000_init_user_table.sql。
--
-- 变更点：
--   1. 放宽 translation_history 的语种 check 约束（支持日/韩/俄/印/西/法…）
--   2. translation_history.user_id 允许为空（免登录态可落库）
--   3. document_task 补齐后端实际写入的 file_size / target_lang 字段
--   4. document_task 放宽 file_type 与语种约束
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. translation_history：语种约束改为白名单表驱动
-- ---------------------------------------------------------------------

-- 免登录用户也需要能落库（业务层负责隔离）
alter table public.translation_history
  alter column user_id drop not null;

-- 旧约束只允许 en/zh，扩展语种会直接写入失败
alter table public.translation_history
  drop constraint if exists translation_history_source_lang_check;

alter table public.translation_history
  drop constraint if exists translation_history_target_lang_check;

-- 用长度与格式校验替代硬编码枚举：新增语种无需再改库
alter table public.translation_history
  add constraint translation_history_source_lang_check
  check (source_lang ~ '^(auto|[a-z]{2,3}(-[A-Za-z]{2,4})?)$');

alter table public.translation_history
  add constraint translation_history_target_lang_check
  check (target_lang ~ '^[a-z]{2,3}(-[A-Za-z]{2,4})?$');

-- ---------------------------------------------------------------------
-- 2. document_task：补齐后端写入的字段
-- ---------------------------------------------------------------------

alter table public.document_task
  add column if not exists file_size integer;

alter table public.document_task
  add column if not exists target_lang text not null default 'zh';

alter table public.document_task
  drop constraint if exists document_task_file_type_check;

alter table public.document_task
  add constraint document_task_file_type_check
  check (file_type in ('pdf', 'docx', 'txt', 'md'));

-- ---------------------------------------------------------------------
-- 3. glossary：术语大小写不敏感唯一，避免 API / api 重复录入
-- ---------------------------------------------------------------------

alter table public.glossary
  drop constraint if exists glossary_user_id_source_term_key;

create unique index if not exists glossary_user_term_lower_idx
  on public.glossary (user_id, lower(source_term));

-- ---------------------------------------------------------------------
-- 4. 免登录历史的 RLS：仅 service_role 可读写 user_id 为空的行
-- ---------------------------------------------------------------------

drop policy if exists "users read own history" on public.translation_history;

create policy "users read own history"
  on public.translation_history for select
  using (auth.uid() = user_id);

drop policy if exists "service_role manages history" on public.translation_history;

create policy "service_role manages history"
  on public.translation_history for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');
