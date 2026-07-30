-- =====================================================================
-- Seed data — for local development only
-- Run: supabase db seed
-- =====================================================================

-- Insert a test user profile (requires matching auth.users entry)
-- In local dev, you can create a user via Supabase Studio Auth UI,
-- then the trigger will auto-create the profile.

-- Example glossary entries (uncomment after creating a user)
-- insert into public.glossary (user_id, source_term, target_term) values
--   ('00000000-0000-0000-0000-000000000000', 'AI', '人工智能'),
--   ('00000000-0000-0000-0000-000000000000', 'LLM', '大语言模型'),
--   ('00000000-0000-0000-0000-000000000000', 'prompt', '提示词')
-- on conflict do nothing;
