create role anon;
create role authenticated;
create schema auth;
create schema storage;
create schema extensions;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as
$$ select '{}'::jsonb $$;
grant usage on schema auth to authenticated;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (bucket_id text, name text, owner_id text);
create publication supabase_realtime;
-- Права Supabase Data API до применения миграций и их revoke.
alter default privileges in schema public grant all on tables to anon, authenticated;
