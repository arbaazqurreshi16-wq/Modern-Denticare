-- Modern Denticare database. Safe to re-run (idempotent).
-- Run in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Then add the clinic's admin email (see the line near the bottom) and work through the checklist.
--
-- Security model in one paragraph:
--   * Row Level Security (RLS) is ON for every table. No policy = no access.
--   * The public "anon" key ships in the browser, so it is treated as untrusted. Table privileges
--     are also trimmed (defence in depth): even a policy mistake cannot expose a column or verb
--     that was never granted.
--   * Admin = a confirmed login whose email is in public.admins. Never use the service_role key in the site.
--   * There is no separate "profiles" table on purpose: the visitor's display name lives in the auth
--     user metadata, so there is no extra public table of personal data to protect.

-- 1. Tables ----------------------------------------------------------------------

-- Reviews and comments. Public only after the clinic approves them.
create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,   -- null = guest (no account)
  kind text not null check (kind in ('review', 'comment')),
  rating int check (rating between 1 and 5),
  display_name text not null check (char_length(display_name) between 1 and 60),
  body text not null check (char_length(body) between 10 and 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  check ((kind = 'review' and rating is not null) or (kind = 'comment' and rating is null))
);
alter table public.entries alter column user_id drop not null;   -- upgrades older installs
create index if not exists entries_status_idx on public.entries (status, created_at desc);

-- Saved AYAN chats for signed-in visitors.
create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) <= 4000),
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_user_idx on public.chat_messages (user_id, id);

-- Clinic admins (can moderate reviews and read analytics).
create table if not exists public.admins (email text primary key check (email = lower(email)));

-- Admin rights are tied to one account id, not just an email address, because sign-up does not verify email.
-- The backfill runs only once, when the column is first added, and links admins who already have an account.
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'admins' and column_name = 'user_id') then
    alter table public.admins add column user_id uuid references auth.users(id) on delete set null;
    update public.admins a set user_id = u.id from auth.users u
    where lower(u.email) = a.email and u.email_confirmed_at is not null;
  end if;
end $$;

-- AYAN telemetry. Holds NO message text and NO user identity: only how the answer was produced.
create table if not exists public.ayan_analytics (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  mode text not null check (mode in ('ai', 'basic', 'urgent')),
  latency_ms int not null check (latency_ms between 0 and 120000),
  topics text[] not null default '{}' check (cardinality(topics) <= 8),
  no_match boolean not null default false,   -- true when no clinic knowledge matched the question
  fallback boolean not null default false,   -- true when the AI was skipped or failed and a keyword reply was used
  feedback smallint check (feedback in (-1, 1)) -- thumbs down / up, set later by the visitor
);
create index if not exists ayan_analytics_created_idx on public.ayan_analytics (created_at desc);

-- Appointment requests sent from the chat's booking card. A row is a request, never a confirmed booking.
-- Keep the branch ids, slot ids and 90-day limit in step with src/data/clinic.ts (a unit test checks this).
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,       -- null = guest
  name text not null check (char_length(name) between 2 and 80),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  branch text not null check (branch in ('rajpardi')),
  service text not null check (service ~ '^[a-z0-9-]{1,60}$'),
  preferred_date date not null,
  slot text not null check (slot in ('morning', 'midday', 'late')),
  notes text not null default '' check (char_length(notes) <= 400),
  status text not null default 'new' check (status in ('new', 'contacted', 'confirmed', 'cancelled')),
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists bookings_status_idx on public.bookings (status, preferred_date);
create index if not exists bookings_phone_idx on public.bookings (phone, created_at desc);

-- 2. Helper functions ----------------------------------------------------------------

-- True only for the exact account linked in public.admins. Signing up with the admin's email is not enough.
-- SECURITY DEFINER lets it read admins, which visitors cannot read themselves.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- Writes one telemetry row and returns its id. The ONLY way to insert into ayan_analytics
-- (there is no insert policy), and it validates its own inputs.
create or replace function public.ayan_log(p_mode text, p_latency_ms int, p_topics text[], p_no_match boolean, p_fallback boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if p_mode not in ('ai', 'basic', 'urgent') or p_latency_ms not between 0 and 120000 then
    raise exception 'invalid telemetry';
  end if;
  insert into public.ayan_analytics (mode, latency_ms, topics, no_match, fallback)
  values (p_mode, p_latency_ms,
          (select coalesce(array_agg(left(t, 60)), '{}') from unnest(p_topics[1:8]) as t),
          coalesce(p_no_match, false), coalesce(p_fallback, false))
  returning id into new_id;
  return new_id;
end $$;

-- Lets a visitor rate an answer. Possible only with the unguessable row id the server just returned,
-- and only touches the `feedback` column.
create or replace function public.ayan_feedback(p_id uuid, p_value smallint)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_value not in (-1, 1) then return false; end if;
  update public.ayan_analytics set feedback = p_value where id = p_id;
  return found;
end $$;

revoke all on function public.ayan_log(text, int, text[], boolean, boolean) from public;
revoke all on function public.ayan_feedback(uuid, smallint) from public;
grant execute on function public.ayan_log(text, int, text[], boolean, boolean) to anon, authenticated;
grant execute on function public.ayan_feedback(uuid, smallint) to anon, authenticated;

-- Slows review spam: 10 submissions per account per day. Guests cannot be told apart, so all guests
-- together share a cap of 20 per hour. SECURITY DEFINER is needed to count pending guest rows.
create or replace function public.limit_entries() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null then
    if (select count(*) from public.entries where user_id is null and created_at > now() - interval '1 hour') >= 20 then
      raise exception 'Too many submissions right now. Please try again later.';
    end if;
  elsif (select count(*) from public.entries where user_id = new.user_id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Too many submissions today. Please try again tomorrow.';
  end if;
  return new;
end $$;
revoke all on function public.limit_entries() from public;
drop trigger if exists entries_limit on public.entries;
create trigger entries_limit before insert on public.entries for each row execute function public.limit_entries();

-- The ONLY way to add a booking request (there is no insert policy or grant). The public key lets anyone
-- call it directly, so it checks everything itself. Errors are short codes the website turns into friendly text.
create or replace function public.create_booking(p_name text, p_phone text, p_branch text, p_service text, p_date date, p_slot text, p_notes text, p_consent boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  local_now timestamp := now() at time zone 'Asia/Kolkata';
  v_name text := btrim(coalesce(p_name, ''));
begin
  if p_consent is not true then raise exception 'booking_consent'; end if;
  if p_date is null or p_date < local_now::date or p_date > local_now::date + 90 or extract(isodow from p_date) = 7 then
    raise exception 'booking_date';
  end if;
  if p_slot is null or p_slot not in ('morning', 'midday', 'late') then raise exception 'booking_slot'; end if;
  if p_date = local_now::date and local_now::time >= (case p_slot when 'morning' then time '12:00' when 'midday' then time '15:00' else time '17:30' end) then
    raise exception 'booking_slot';
  end if;
  if char_length(v_name) not between 2 and 80 or coalesce(p_phone, '') !~ '^[6-9][0-9]{9}$'
     or coalesce(p_branch, '') not in ('rajpardi') or coalesce(p_service, '') !~ '^[a-z0-9-]{1,60}$'
     or char_length(coalesce(p_notes, '')) > 400 then
    raise exception 'booking_details';
  end if;

  -- One request at a time, so the checks below cannot be raced.
  perform pg_advisory_xact_lock(hashtext('public.create_booking'));
  -- A repeat is accepted but not stored twice. Answering the same way avoids revealing who has booked.
  if exists (select 1 from public.bookings where phone = p_phone and lower(name) = lower(v_name) and preferred_date = p_date and slot = p_slot and status <> 'cancelled') then
    return true;
  end if;
  -- Spam caps: 3 per phone number per day, 20 in total per hour.
  if (select count(*) from public.bookings where phone = p_phone and created_at > now() - interval '1 day') >= 3
     or (select count(*) from public.bookings where created_at > now() - interval '1 hour') >= 20 then
    raise exception 'booking_busy';
  end if;

  insert into public.bookings (user_id, name, phone, branch, service, preferred_date, slot, notes)
  values (auth.uid(), v_name, p_phone, p_branch, p_service, p_date, p_slot, coalesce(p_notes, ''));
  return true;
end $$;
revoke all on function public.create_booking(text, text, text, text, date, text, text, boolean) from public;
grant execute on function public.create_booking(text, text, text, text, date, text, text, boolean) to anon, authenticated;

-- 3. Row Level Security ---------------------------------------------------------------
alter table public.entries enable row level security;
alter table public.chat_messages enable row level security;
alter table public.admins enable row level security;
alter table public.ayan_analytics enable row level security;
alter table public.bookings enable row level security;

-- ---- entries (reviews and comments) ----
drop policy if exists "read approved, own or admin" on public.entries;
drop policy if exists "entries: read approved, own or admin" on public.entries;
-- Anyone may read approved entries. A logged-in author also sees their own pending/rejected ones. Admins see all.
create policy "entries: read approved, own or admin" on public.entries for select
  using (status = 'approved' or user_id = auth.uid() or public.is_admin());

drop policy if exists "add own pending" on public.entries;
drop policy if exists "entries: logged-in users add own pending" on public.entries;
-- Only logged-in users may submit, only as themselves, and only as 'pending' (they cannot self-approve).
create policy "entries: logged-in users add own pending" on public.entries for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');

drop policy if exists "entries: guests add pending" on public.entries;
-- Visitors without an account may submit too. Nothing is public until an admin approves it.
create policy "entries: guests add pending" on public.entries for insert to anon
  with check (user_id is null and status = 'pending');

drop policy if exists "admin moderates" on public.entries;
drop policy if exists "entries: admin moderates" on public.entries;
-- Only admins may change an entry (approve / reject). Authors cannot edit after posting.
create policy "entries: admin moderates" on public.entries for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "delete own or admin" on public.entries;
drop policy if exists "entries: delete own or admin" on public.entries;
-- Authors may withdraw their own entry; admins may remove any.
create policy "entries: delete own or admin" on public.entries for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ---- chat_messages (AYAN memory) ----
drop policy if exists "own chat" on public.chat_messages;
drop policy if exists "chat: read own" on public.chat_messages;
drop policy if exists "chat: add own" on public.chat_messages;
drop policy if exists "chat: delete own" on public.chat_messages;
-- A user can read, add and delete only their own messages. Nobody (not even admins) can read others'. No update.
create policy "chat: read own" on public.chat_messages for select to authenticated using (user_id = auth.uid());
create policy "chat: add own" on public.chat_messages for insert to authenticated with check (user_id = auth.uid());
create policy "chat: delete own" on public.chat_messages for delete to authenticated using (user_id = auth.uid());

-- ---- admins ----
-- Deliberately NO policies: with RLS on, no visitor can read or change this list.
-- Only is_admin() (security definer) reads it. Manage it from the SQL editor.

-- ---- ayan_analytics ----
drop policy if exists "analytics: admin reads" on public.ayan_analytics;
-- Only admins can read telemetry. There are no insert/update/delete policies: rows are written
-- only through ayan_log() and ayan_feedback() above.
create policy "analytics: admin reads" on public.ayan_analytics for select to authenticated using (public.is_admin());

-- ---- bookings ----
drop policy if exists "bookings: admin reads" on public.bookings;
drop policy if exists "bookings: admin updates" on public.bookings;
drop policy if exists "bookings: admin deletes" on public.bookings;
-- Patient details: only admins may read, change the status of, or delete requests. Rows are added only by create_booking().
create policy "bookings: admin reads" on public.bookings for select to authenticated using (public.is_admin());
create policy "bookings: admin updates" on public.bookings for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "bookings: admin deletes" on public.bookings for delete to authenticated using (public.is_admin());

-- 4. Table privileges (defence in depth, on top of RLS) -------------------------------
revoke all on public.entries, public.chat_messages, public.admins, public.ayan_analytics from anon, authenticated;
grant select on public.entries to anon, authenticated;                                   -- RLS limits which rows
grant insert (user_id, kind, rating, display_name, body) on public.entries to anon, authenticated; -- cannot set status/created_at
grant update (status) on public.entries to authenticated;                                -- RLS: admins only
grant delete on public.entries to authenticated;
grant select, delete on public.chat_messages to authenticated;
grant insert (user_id, role, content) on public.chat_messages to authenticated;
grant select on public.ayan_analytics to authenticated;                                  -- RLS: admins only
grant usage on sequence public.chat_messages_id_seq to authenticated;
revoke all on public.bookings from anon, authenticated;
grant select, delete on public.bookings to authenticated;                                -- RLS: admins only
grant update (status) on public.bookings to authenticated;                               -- RLS: admins only

-- 5. Admin and retention -------------------------------------------------------------
-- First sign up on the website with the clinic's email. Then replace the address below (lower case) and run it.
-- Check in Authentication -> Users that this account is really yours (created when you signed up).
-- insert into public.admins (email, user_id)
--   select lower(email), id from auth.users where lower(email) = 'clinic-admin@example.com'
--   on conflict (email) do update set user_id = excluded.user_id;

-- Optional: keep analytics for 90 days only (needs the pg_cron extension, Database -> Extensions).
-- select cron.schedule('ayan-analytics-retention', '17 3 * * *', $$delete from public.ayan_analytics where created_at < now() - interval '90 days'$$);

-- Optional: delete booking requests 90 days after the preferred date (pg_cron). Agree the period with the clinic first.
-- select cron.schedule('booking-retention', '27 3 * * *', $$delete from public.bookings where preferred_date < current_date - 90$$);

-- 6. Verification checklist (read-only; nothing here changes data) --------------------
-- A. RLS must be ON for all five tables (every row should show rls_on = true):
--      select tablename, rowsecurity as rls_on from pg_tables
--      where schemaname = 'public' and tablename in ('entries','chat_messages','admins','ayan_analytics','bookings');
-- B. Review the policies (expect: 5 on entries, 3 on chat_messages, 1 on ayan_analytics, 3 on bookings, 0 on admins):
--      select tablename, policyname, cmd, roles from pg_policies where schemaname = 'public' order by 1, 2;
-- C. Act as an anonymous visitor. Expect: only approved entries; ayan_analytics returns 0 rows
--    or "permission denied"; chat_messages and admins say "permission denied":
--      begin; set local role anon;
--        select count(*) from public.entries where status <> 'approved';   -- expect 0
--        select count(*) from public.ayan_analytics;                        -- expect error or 0
--        select count(*) from public.chat_messages;                         -- expect permission denied
--      rollback;
-- D. Act as a random logged-in user (replace the uuid with any real user id). Expect: 0 rows of other people's chats,
--    cannot read analytics, cannot approve:
--      begin; set local role authenticated;
--        select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000000","role":"authenticated","email":"nobody@example.com"}', true);
--        select count(*) from public.chat_messages;                         -- expect 0
--        select count(*) from public.ayan_analytics;                        -- expect 0
--        select public.is_admin();                                          -- expect false
--      rollback;
-- E. Confirm your admin works: log in as the admin, open /admin/reviews. In the SQL editor,
--    "select email from public.admins;" should list only the clinic email.
-- F. Anon cannot approve: in the browser console of the site (logged out), an update on entries must change 0 rows.
-- G. Security advisor: Database -> Advisors -> Security. Expect no "RLS disabled" warnings for these tables.
