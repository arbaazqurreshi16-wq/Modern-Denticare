-- Modern Denticare database. Safe to re-run (idempotent).
-- Run in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Then add the clinic's admin email (see the line near the bottom) and work through the checklist.
--
-- Security model in one paragraph:
--   * Row Level Security (RLS) is ON for every table. No policy = no access.
--   * The public "anon" key ships in the browser, so it is treated as untrusted. Table privileges
--     are also trimmed (defence in depth): even a policy mistake cannot expose a column or verb
--     that was never granted.
--   * Admin = the exact account linked in public.admins. Approved doctor = the exact account approved in
--     public.doctor_access. An email address alone never grants anything: sign-up does not verify it.
--     Never use the service_role key in the site.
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

-- Doctor and clinic operations portal. Access belongs to an account (user_id), never to an email alone.
-- A row with status 'approved' and no user_id is a pre-approval that still waits for its invite code.
create table if not exists public.doctor_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete cascade,
  email text not null unique check (email = lower(email) and char_length(email) between 3 and 254),
  full_name text not null check (char_length(full_name) between 2 and 80),
  role_label text not null default '' check (char_length(role_label) <= 60),
  status text not null default 'pending' check (status in ('pending', 'approved', 'revoked')),
  created_at timestamptz not null default now(),
  approved_at timestamptz
);

-- Hashed one-time invite codes. No visitor can read this table.
create table if not exists public.doctor_invites (
  access_id uuid primary key references public.doctor_access(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null
);

create table if not exists public.clinic_contacts (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('plumber', 'electrician', 'chair_mechanic', 'senior_doctor', 'lab', 'other')),
  name text not null check (char_length(name) between 2 and 80),
  phone text not null check (phone ~ '^[+]?[0-9]{6,15}$'),
  alt_phone text not null default '' check (alt_phone = '' or alt_phone ~ '^[+]?[0-9]{6,15}$'),
  location text not null default '' check (char_length(location) <= 120),
  notes text not null default '' check (char_length(notes) <= 400),
  updated_at timestamptz not null default now()
);

create table if not exists public.restock_items (
  id uuid primary key default gen_random_uuid(),
  item_name text not null check (char_length(item_name) between 2 and 100),
  category text not null check (char_length(category) between 2 and 40),
  clinic_location text not null check (char_length(clinic_location) between 2 and 60),
  quantity_needed int not null check (quantity_needed between 1 and 10000),
  urgency text not null default 'normal' check (urgency in ('low', 'normal', 'urgent')),
  status text not null default 'needed' check (status in ('needed', 'ordered', 'restocked')),
  notes text not null default '' check (char_length(notes) <= 400),
  updated_by uuid references auth.users(id) on delete set null,   -- set by a trigger, not by the browser
  updated_by_name text not null default '',
  updated_at timestamptz not null default now()
);
create index if not exists restock_items_status_idx on public.restock_items (status, updated_at desc);

-- Clinical case discussions. Anonymised records only: no patient names or contact details.
-- Text that looks like a phone number is refused (the same pattern is in src/lib/portal/cases.ts).
create or replace function public.has_phone_number(p_text text) returns boolean
language sql immutable set search_path = '' as $$
  select translate(coalesce(p_text, ''), '०१२३४५६७८९૦૧૨૩૪૫૬૭૮૯', '01234567890123456789')
    ~ '(^|[^0-9])([0-9]{10,}|[6-9][0-9]{4}[ .-][0-9]{5}|[6-9][0-9]{2}[ .-][0-9]{3}[ .-][0-9]{4}|0[0-9]{2,4}[ -][0-9]{6,8}|[+][0-9][0-9 ()-]{8,}[0-9])($|[^0-9])';
$$;

create table if not exists public.clinical_cases (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references auth.users(id) on delete set null,   -- set by a trigger
  author_name text not null default '',
  title text not null check (char_length(title) between 3 and 120 and not public.has_phone_number(title)),
  patient_age_sex text not null check (patient_age_sex ~ '^(1[01][0-9]|120|[1-9]?[0-9]) / (Female|Male|Other)$'),
  chief_complaint text not null check (char_length(chief_complaint) between 3 and 300 and not public.has_phone_number(chief_complaint)),
  clinical_notes text not null default '' check (char_length(clinical_notes) <= 4000 and not public.has_phone_number(clinical_notes)),
  consent_confirmed boolean not null check (consent_confirmed),  -- patient agreed and identifying details removed
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now()
);

create table if not exists public.case_comments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.clinical_cases(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  author_name text not null default '',
  body text not null check (char_length(body) between 1 and 2000 and not public.has_phone_number(body)),
  created_at timestamptz not null default now()
);
create index if not exists case_comments_case_idx on public.case_comments (case_id, created_at);

create table if not exists public.case_photos (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.clinical_cases(id) on delete cascade,
  storage_path text not null unique check (
    storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.](jpg|png|webp)$' and split_part(storage_path, '/', 1) = case_id::text),
  caption text not null default '' check (char_length(caption) <= 200 and not public.has_phone_number(caption)),
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists case_photos_case_idx on public.case_photos (case_id, created_at);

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

-- ---- Doctor portal ----
-- True for an approved doctor account, or an admin.
create or replace function public.is_approved_doctor() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin()
      or exists (select 1 from public.doctor_access d where d.user_id = auth.uid() and d.status = 'approved');
$$;

-- A signed-in visitor asks for access. The email comes from their account, and the status is always
-- 'pending'. Asking again changes nothing, so a revoked account cannot restore itself.
create or replace function public.request_doctor_access(p_full_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_status text;
  v_name text := btrim(coalesce(p_full_name, ''));
begin
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid();
  if v_email is null then raise exception 'doctor_login'; end if;
  perform pg_advisory_xact_lock(hashtext('public.doctor_access'));
  select d.status into v_status from public.doctor_access d where d.user_id = auth.uid();
  if found then return v_status; end if;
  -- A pre-approved (or removed) email can only be taken up with an invite code.
  if exists (select 1 from public.doctor_access d where d.email = v_email) then raise exception 'doctor_invited'; end if;
  if char_length(v_name) not between 2 and 80 then raise exception 'doctor_name'; end if;
  if (select count(*) from public.doctor_access d where d.status = 'pending') >= 20 then raise exception 'doctor_busy'; end if;
  insert into public.doctor_access (user_id, email, full_name) values (auth.uid(), v_email, v_name);
  return 'pending';
end $$;

-- Links a pre-approval to the signed-in account. Needs both the invited email and the private code.
create or replace function public.claim_doctor_invite(p_code text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_id uuid;
begin
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid();
  if v_email is null then raise exception 'doctor_login'; end if;
  perform pg_advisory_xact_lock(hashtext('public.doctor_access'));
  select d.id into v_id from public.doctor_access d join public.doctor_invites i on i.access_id = d.id
  where d.email = v_email and (d.user_id is null or d.user_id = auth.uid()) and i.expires_at > now()
    and i.code_hash = encode(sha256(convert_to(lower(btrim(coalesce(p_code, ''))), 'UTF8')), 'hex');
  if v_id is null then return false; end if;
  if exists (select 1 from public.doctor_access d where d.user_id = auth.uid() and d.id <> v_id) then return false; end if;
  update public.doctor_access set user_id = auth.uid(), status = 'approved', approved_at = now() where id = v_id;
  delete from public.doctor_invites where access_id = v_id;
  return true;
end $$;

-- Admin: pre-approve an email and get a one-time code (valid 7 days) to share privately.
-- Access starts only when the code is entered. Running it again replaces the old code.
create or replace function public.admin_invite_doctor(p_email text, p_full_name text, p_role_label text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := btrim(coalesce(p_full_name, ''));
  v_role text := btrim(coalesce(p_role_label, ''));
  v_code text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
  v_row public.doctor_access;
begin
  if not public.is_admin() then raise exception 'doctor_forbidden'; end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or char_length(v_email) > 254 then raise exception 'doctor_email'; end if;
  if char_length(v_name) not between 2 and 80 or char_length(v_role) > 60 then raise exception 'doctor_name'; end if;
  perform pg_advisory_xact_lock(hashtext('public.doctor_access'));
  select * into v_row from public.doctor_access d where d.email = v_email;
  if not found then
    insert into public.doctor_access (email, full_name, role_label, status) values (v_email, v_name, v_role, 'approved') returning * into v_row;
  elsif v_row.user_id is null then
    update public.doctor_access set full_name = v_name, role_label = v_role, status = 'approved' where id = v_row.id;
  elsif v_row.status = 'approved' then
    raise exception 'doctor_already';
  else
    update public.doctor_access set full_name = v_name, role_label = v_role where id = v_row.id;
  end if;
  insert into public.doctor_invites (access_id, code_hash, expires_at)
  values (v_row.id, encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), now() + interval '7 days')
  on conflict (access_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at;
  return v_code;
end $$;

-- Admin: approve or revoke. Only a row that belongs to an account can be approved here.
create or replace function public.admin_set_doctor_access(p_id uuid, p_status text, p_role_label text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'doctor_forbidden'; end if;
  if p_status is null or p_status not in ('approved', 'revoked') then raise exception 'doctor_status'; end if;
  if char_length(coalesce(p_role_label, '')) > 60 then raise exception 'doctor_name'; end if;
  update public.doctor_access
  set status = p_status,
      role_label = coalesce(btrim(p_role_label), role_label),
      approved_at = case when p_status = 'approved' then coalesce(case when status = 'approved' then approved_at end, now()) else approved_at end
  where id = p_id and (p_status = 'revoked' or user_id is not null);
  if not found then return false; end if;
  delete from public.doctor_invites where access_id = p_id;
  return true;
end $$;

-- Stamps who changed a record and when, so the browser cannot claim to be someone else.
create or replace function public.stamp_contact() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create or replace function public.stamp_restock() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;   -- maintenance from the SQL editor or an account deletion
  new.updated_by := auth.uid();
  new.updated_by_name := coalesce((select d.full_name from public.doctor_access d where d.user_id = auth.uid()), 'Clinic admin');
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists clinic_contacts_stamp on public.clinic_contacts;
create trigger clinic_contacts_stamp before insert or update on public.clinic_contacts for each row execute function public.stamp_contact();
drop trigger if exists restock_items_stamp on public.restock_items;
create trigger restock_items_stamp before insert or update on public.restock_items for each row execute function public.stamp_restock();

-- Supabase grants new functions to visitors by default, so revoke from anon by name as well.
revoke all on function public.is_approved_doctor(), public.request_doctor_access(text), public.claim_doctor_invite(text),
  public.admin_invite_doctor(text, text, text), public.admin_set_doctor_access(uuid, text, text),
  public.stamp_contact(), public.stamp_restock() from public, anon;
grant execute on function public.is_approved_doctor(), public.request_doctor_access(text), public.claim_doctor_invite(text),
  public.admin_invite_doctor(text, text, text), public.admin_set_doctor_access(uuid, text, text) to authenticated;

-- ---- Case discussions ----
-- Who may change a case and its photos: its author (while still approved) or an admin.
create or replace function public.can_manage_case(p_case uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_approved_doctor()
     and exists (select 1 from public.clinical_cases c where c.id = p_case and (c.author_id = auth.uid() or public.is_admin()));
$$;

-- A photo file lives at <case id>/<random id>.<ext>. Anything else is refused.
create or replace function public.can_manage_case_file(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_name is null or p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f-]{36}[.](jpg|png|webp)$' then return false; end if;
  return public.can_manage_case(split_part(p_name, '/', 1)::uuid);
end $$;

-- Sets the author from the signed-in account, so the browser cannot post as someone else.
create or replace function public.stamp_case_author() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := coalesce((select d.full_name from public.doctor_access d where d.user_id = auth.uid()), 'Clinic admin');
begin
  if auth.uid() is null then return new; end if;
  new.created_at := now();
  if tg_table_name = 'case_photos' then
    new.uploaded_by := auth.uid();
    perform pg_advisory_xact_lock(hashtext(new.case_id::text));
    if (select count(*) from public.case_photos p where p.case_id = new.case_id) >= 12 then raise exception 'case_photo_limit'; end if;
  else
    new.author_id := auth.uid();
    new.author_name := v_name;
  end if;
  return new;
end $$;
drop trigger if exists clinical_cases_stamp on public.clinical_cases;
create trigger clinical_cases_stamp before insert on public.clinical_cases for each row execute function public.stamp_case_author();
drop trigger if exists case_comments_stamp on public.case_comments;
create trigger case_comments_stamp before insert on public.case_comments for each row execute function public.stamp_case_author();
drop trigger if exists case_photos_stamp on public.case_photos;
create trigger case_photos_stamp before insert on public.case_photos for each row execute function public.stamp_case_author();

revoke all on function public.has_phone_number(text), public.can_manage_case(uuid), public.can_manage_case_file(text),
  public.stamp_case_author() from public, anon;
grant execute on function public.has_phone_number(text), public.can_manage_case(uuid), public.can_manage_case_file(text) to authenticated;

-- 3. Row Level Security ---------------------------------------------------------------
alter table public.entries enable row level security;
alter table public.chat_messages enable row level security;
alter table public.admins enable row level security;
alter table public.ayan_analytics enable row level security;
alter table public.bookings enable row level security;
alter table public.doctor_access enable row level security;
alter table public.doctor_invites enable row level security;
alter table public.clinic_contacts enable row level security;
alter table public.restock_items enable row level security;
alter table public.clinical_cases enable row level security;
alter table public.case_comments enable row level security;
alter table public.case_photos enable row level security;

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

-- ---- doctor_access and doctor_invites ----
drop policy if exists "doctor_access: own or admin reads" on public.doctor_access;
-- There are no write policies: rows change only through the functions above. doctor_invites has no policies at all.
create policy "doctor_access: own or admin reads" on public.doctor_access for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ---- clinic_contacts ----
drop policy if exists "contacts: approved doctors read" on public.clinic_contacts;
drop policy if exists "contacts: admin adds" on public.clinic_contacts;
drop policy if exists "contacts: admin updates" on public.clinic_contacts;
drop policy if exists "contacts: admin deletes" on public.clinic_contacts;
create policy "contacts: approved doctors read" on public.clinic_contacts for select to authenticated using (public.is_approved_doctor());
create policy "contacts: admin adds" on public.clinic_contacts for insert to authenticated with check (public.is_admin());
create policy "contacts: admin updates" on public.clinic_contacts for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "contacts: admin deletes" on public.clinic_contacts for delete to authenticated using (public.is_admin());

-- ---- restock_items ----
drop policy if exists "restock: approved doctors read" on public.restock_items;
drop policy if exists "restock: approved doctors add" on public.restock_items;
drop policy if exists "restock: approved doctors update" on public.restock_items;
drop policy if exists "restock: admin deletes" on public.restock_items;
create policy "restock: approved doctors read" on public.restock_items for select to authenticated using (public.is_approved_doctor());
create policy "restock: approved doctors add" on public.restock_items for insert to authenticated with check (public.is_approved_doctor() and status = 'needed');
create policy "restock: approved doctors update" on public.restock_items for update to authenticated using (public.is_approved_doctor()) with check (public.is_approved_doctor());
create policy "restock: admin deletes" on public.restock_items for delete to authenticated using (public.is_admin());

-- ---- clinical_cases, case_comments, case_photos ----
drop policy if exists "cases: approved doctors read" on public.clinical_cases;
drop policy if exists "cases: approved doctors add" on public.clinical_cases;
drop policy if exists "cases: author or admin updates" on public.clinical_cases;
drop policy if exists "cases: author or admin deletes" on public.clinical_cases;
create policy "cases: approved doctors read" on public.clinical_cases for select to authenticated using (public.is_approved_doctor());
create policy "cases: approved doctors add" on public.clinical_cases for insert to authenticated with check (public.is_approved_doctor() and status = 'open');
create policy "cases: author or admin updates" on public.clinical_cases for update to authenticated
  using (public.is_approved_doctor() and (author_id = auth.uid() or public.is_admin()))
  with check (public.is_approved_doctor() and (author_id = auth.uid() or public.is_admin()));
create policy "cases: author or admin deletes" on public.clinical_cases for delete to authenticated
  using (public.is_approved_doctor() and (author_id = auth.uid() or public.is_admin()));

drop policy if exists "comments: approved doctors read" on public.case_comments;
drop policy if exists "comments: approved doctors add" on public.case_comments;
drop policy if exists "comments: own or admin deletes" on public.case_comments;
create policy "comments: approved doctors read" on public.case_comments for select to authenticated using (public.is_approved_doctor());
create policy "comments: approved doctors add" on public.case_comments for insert to authenticated with check (public.is_approved_doctor());
create policy "comments: own or admin deletes" on public.case_comments for delete to authenticated
  using (public.is_approved_doctor() and (author_id = auth.uid() or public.is_admin()));

drop policy if exists "photos: approved doctors read" on public.case_photos;
drop policy if exists "photos: case author or admin adds" on public.case_photos;
drop policy if exists "photos: case author or admin deletes" on public.case_photos;
create policy "photos: approved doctors read" on public.case_photos for select to authenticated using (public.is_approved_doctor());
create policy "photos: case author or admin adds" on public.case_photos for insert to authenticated with check (public.can_manage_case(case_id));
create policy "photos: case author or admin deletes" on public.case_photos for delete to authenticated using (public.can_manage_case(case_id));

-- ---- Private photo storage ----
-- The bucket is never public. Images are shown through short-lived signed links. No update policy: files are never overwritten.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('case-photos', 'case-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "case photos: approved doctors read" on storage.objects;
drop policy if exists "case photos: case author or admin uploads" on storage.objects;
drop policy if exists "case photos: case author or admin deletes" on storage.objects;
create policy "case photos: approved doctors read" on storage.objects for select to authenticated
  using (bucket_id = 'case-photos' and public.is_approved_doctor());
create policy "case photos: case author or admin uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'case-photos' and public.can_manage_case_file(name));
create policy "case photos: case author or admin deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'case-photos' and (public.is_admin() or public.can_manage_case_file(name)));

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
revoke all on public.doctor_access, public.doctor_invites, public.clinic_contacts, public.restock_items from anon, authenticated;
grant select on public.doctor_access to authenticated;                                   -- RLS: own row, or admin
grant select, delete on public.clinic_contacts to authenticated;                         -- RLS: doctors read, admins delete
grant insert (category, name, phone, alt_phone, location, notes) on public.clinic_contacts to authenticated;
grant update (category, name, phone, alt_phone, location, notes) on public.clinic_contacts to authenticated;
grant select, delete on public.restock_items to authenticated;                           -- RLS: admins delete
grant insert (item_name, category, clinic_location, quantity_needed, urgency, notes) on public.restock_items to authenticated;
grant update (item_name, category, clinic_location, quantity_needed, urgency, notes, status) on public.restock_items to authenticated;
revoke all on public.clinical_cases, public.case_comments, public.case_photos from anon, authenticated;
grant select, delete on public.clinical_cases, public.case_comments, public.case_photos to authenticated; -- RLS limits which rows
grant insert (title, patient_age_sex, chief_complaint, clinical_notes, consent_confirmed) on public.clinical_cases to authenticated;
grant update (status) on public.clinical_cases to authenticated;
grant insert (case_id, body) on public.case_comments to authenticated;
grant insert (case_id, storage_path, caption) on public.case_photos to authenticated;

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
-- A. RLS must be ON for all twelve tables (every row should show rls_on = true):
--      select tablename, rowsecurity as rls_on from pg_tables
--      where schemaname = 'public' and tablename in ('entries','chat_messages','admins','ayan_analytics','bookings',
--        'doctor_access','doctor_invites','clinic_contacts','restock_items',
--        'clinical_cases','case_comments','case_photos');
-- B. Review the policies (expect: 5 on entries, 3 on chat_messages, 1 on ayan_analytics, 3 on bookings, 1 on doctor_access,
--    4 on clinic_contacts, 4 on restock_items, 4 on clinical_cases, 3 on case_comments,
--    3 on case_photos, 0 on admins and doctor_invites):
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
--    Storage: "select id, public from storage.buckets where id = 'case-photos';" must show public = false, and
--    Storage -> Policies should show 3 "case photos" policies. Remove any other policy that covers this bucket.
-- G. Security advisor: Database -> Advisors -> Security. Expect no "RLS disabled" warnings for these tables.
