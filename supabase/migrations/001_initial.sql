-- ResQNet baseline schema. Apply this before 002_resource_locations.sql.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '', full_name text not null default '',
  display_name text not null default '',
  role text not null default 'citizen' check (role in ('citizen','volunteer','admin')),
  requested_role text check (requested_role is null or requested_role in ('volunteer')),
  city text not null default '', state text not null default '', country text not null default 'India',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- Repair profiles created by an earlier/partial setup; CREATE TABLE IF NOT EXISTS
-- does not add columns to a table that is already present.
alter table public.profiles add column if not exists email text not null default '';
alter table public.profiles add column if not exists full_name text not null default '';
alter table public.profiles add column if not exists display_name text not null default '';
alter table public.profiles add column if not exists role text not null default 'citizen' check (role in ('citizen','volunteer','admin'));
alter table public.profiles add column if not exists requested_role text check (requested_role is null or requested_role in ('volunteer'));
alter table public.profiles add column if not exists city text not null default '';
alter table public.profiles add column if not exists state text not null default '';
alter table public.profiles add column if not exists country text not null default 'India';
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

create or replace function public.set_updated_at() returns trigger language plpgsql set search_path=public as $$
begin new.updated_at=now(); return new; end $$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public,auth as $$
begin
  insert into public.profiles(id,email,full_name,display_name,requested_role)
  values(
    new.id,
    coalesce(new.email,''),
    coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'display_name',''),
    coalesce(new.raw_user_meta_data->>'display_name',new.raw_user_meta_data->>'full_name',''),
    case when new.raw_user_meta_data->>'requested_role'='volunteer' then 'volunteer' else null end
  )
  on conflict(id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created_resqnet on auth.users;
create trigger on_auth_user_created_resqnet after insert on auth.users for each row execute function public.handle_new_user();

create table if not exists public.emergency_reports (
  id uuid primary key default gen_random_uuid(), report_code text not null unique,
  reporter_id uuid not null references public.profiles(id) on delete restrict,
  title text not null check (char_length(title) between 5 and 120),
  category text not null check (category in ('Flood','Fire','Road Accident','Medical Emergency','Blocked Road','Infrastructure Damage','Missing Person','Other')),
  description text not null check (char_length(description) between 12 and 4000),
  severity text not null check (severity in ('Low','Medium','High','Critical')),
  location text not null check (char_length(location) between 3 and 240),
  city text not null, state text not null, country text not null default 'India',
  latitude double precision not null check (latitude between -90 and 90), longitude double precision not null check (longitude between -180 and 180),
  occurred_at timestamptz not null, status text not null default 'Pending Review' check (status in ('Pending Review','Under Verification','Verified','Rejected','Duplicate')),
  source_label text, assigned_reviewer_id uuid references public.profiles(id) on delete set null,
  verification_notes text, last_verified_at timestamptz, duplicate_of uuid references public.emergency_reports(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists emergency_reports_city_status_created on public.emergency_reports(lower(city),lower(state),status,created_at desc);
create index if not exists emergency_reports_reporter_created on public.emergency_reports(reporter_id,created_at desc);
create index if not exists emergency_reports_coordinates on public.emergency_reports(latitude,longitude);
drop trigger if exists emergency_reports_updated_at on public.emergency_reports;
create trigger emergency_reports_updated_at before update on public.emergency_reports for each row execute function public.set_updated_at();
create or replace function public.secure_report_submission() returns trigger language plpgsql security invoker set search_path=public,auth as $$
begin
  if auth.uid() is null then raise exception 'Sign-in is required to submit a report'; end if;
  new.reporter_id:=auth.uid(); new.status:='Pending Review'; new.source_label:='Authenticated community report';
  new.assigned_reviewer_id:=null; new.last_verified_at:=null; new.duplicate_of:=null;
  new.created_at:=now(); new.updated_at:=now();
  return new;
end $$;
drop trigger if exists emergency_reports_secure_insert on public.emergency_reports;
create trigger emergency_reports_secure_insert before insert on public.emergency_reports for each row execute function public.secure_report_submission();

create table if not exists public.report_verification_history (
  id uuid primary key default gen_random_uuid(), report_id uuid not null references public.emergency_reports(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete restrict,
  status text not null check (status in ('Pending Review','Under Verification','Verified','Rejected','Duplicate')),
  note text not null default '', created_at timestamptz not null default now()
);
create index if not exists report_verification_history_report on public.report_verification_history(report_id,created_at desc);

create table if not exists public.report_attachments (
  id uuid primary key default gen_random_uuid(), report_id uuid not null references public.emergency_reports(id) on delete cascade,
  storage_path text not null unique, file_name text not null, mime_type text not null,
  byte_size bigint not null check (byte_size between 1 and 5000000), created_at timestamptz not null default now()
);
create table if not exists public.reporter_private_info (
  report_id uuid primary key references public.emergency_reports(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reporter_contact text not null, created_at timestamptz not null default now()
);
create table if not exists public.report_support (
  report_id uuid not null references public.emergency_reports(id) on delete cascade,
  supporting_report_id uuid not null references public.emergency_reports(id) on delete cascade,
  added_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key(report_id,supporting_report_id), check(report_id<>supporting_report_id)
);

create table if not exists public.emergency_alerts (
  id uuid primary key default gen_random_uuid(), author_id uuid not null references public.profiles(id),
  title text not null check(char_length(title) between 5 and 160), category text not null default 'Other',
  detail text not null check(char_length(detail) between 10 and 4000), severity text not null check(severity in ('Low','Medium','High','Critical')),
  city text not null, state text not null, country text not null default 'India', latitude double precision, longitude double precision,
  status text not null default 'Active' check(status in ('Draft','Active','Expired')), expires_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check ((latitude is null)=(longitude is null)), check(latitude is null or latitude between -90 and 90), check(longitude is null or longitude between -180 and 180)
);
create index if not exists emergency_alerts_city_active on public.emergency_alerts(lower(city),lower(state),status,created_at desc);

create table if not exists public.rescue_requests (
  id uuid primary key default gen_random_uuid(), request_code text not null unique,
  requester_id uuid not null references public.profiles(id) on delete restrict,
  assigned_volunteer_id uuid references public.profiles(id) on delete set null,
  category text not null check(category in ('Rescue','Medical assistance','Food','Drinking water','Medicine','Temporary shelter','Other essential support')),
  details text not null check(char_length(details) between 6 and 2000), priority text not null default 'Medium' check(priority in ('Low','Medium','High','Critical')),
  status text not null default 'Submitted' check(status in ('Submitted','Under Review','Assigned','In Progress','Completed','Cancelled')),
  location text not null, city text not null, state text not null, country text not null default 'India', latitude double precision, longitude double precision,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check ((latitude is null)=(longitude is null)), check(latitude is null or latitude between -90 and 90), check(longitude is null or longitude between -180 and 180)
);
create index if not exists rescue_requests_city_status on public.rescue_requests(lower(city),lower(state),status,created_at desc);
create index if not exists rescue_requests_assigned on public.rescue_requests(assigned_volunteer_id,status);

create table if not exists public.volunteer_tasks (
  id uuid primary key default gen_random_uuid(), task_code text not null unique,
  request_id uuid references public.rescue_requests(id) on delete set null,
  assigned_volunteer_id uuid not null references public.profiles(id) on delete restrict,
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null, details text not null default '', location text not null, city text not null, state text not null, country text not null default 'India',
  latitude double precision, longitude double precision, status text not null default 'Assigned' check(status in ('Assigned','In Progress','Completed','Cancelled')),
  completion_note text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check ((latitude is null)=(longitude is null)), check(latitude is null or latitude between -90 and 90), check(longitude is null or longitude between -180 and 180)
);
create index if not exists volunteer_tasks_assignee_status on public.volunteer_tasks(assigned_volunteer_id,status);

create table if not exists public.shelters (
  id uuid primary key default gen_random_uuid(), name text not null, address text not null default '', latitude double precision, longitude double precision,
  contact text, services text[] not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.hospitals (
  id uuid primary key default gen_random_uuid(), name text not null, address text not null default '', latitude double precision, longitude double precision,
  contact text, services text[] not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null, body text not null, read_at timestamptz, created_at timestamptz not null default now()
);
-- Also repairs an earlier partial setup where notifications existed without read_at.
alter table public.notifications add column if not exists read_at timestamptz;
create index if not exists notifications_user_unread on public.notifications(user_id,created_at desc) where read_at is null;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.profiles where id=auth.uid() and role='admin')
$$;

create or replace function public.review_emergency_report(p_report_code text,p_status text,p_note text default '',p_duplicate_code text default null)
returns void language plpgsql security definer set search_path=public,auth as $$
declare actor uuid:=auth.uid(); target_id uuid; duplicate_id uuid;
begin
  if actor is null or not public.is_admin() then raise exception 'Administrator permission required'; end if;
  if p_status not in ('Pending Review','Under Verification','Verified','Rejected','Duplicate') then raise exception 'Invalid report status'; end if;
  select id into target_id from public.emergency_reports where report_code=p_report_code for update;
  if target_id is null then raise exception 'Report not found'; end if;
  if p_status='Duplicate' then
    if p_duplicate_code is null then raise exception 'A duplicate report must be selected'; end if;
    select id into duplicate_id from public.emergency_reports where report_code=p_duplicate_code and id<>target_id;
    if duplicate_id is null then raise exception 'Duplicate target not found'; end if;
  end if;
  update public.emergency_reports set status=p_status,assigned_reviewer_id=actor,
    verification_notes=nullif(btrim(p_note),''),last_verified_at=case when p_status='Verified' then now() else last_verified_at end,
    duplicate_of=case when p_status='Duplicate' then duplicate_id else null end where id=target_id;
  insert into public.report_verification_history(report_id,reviewer_id,status,note) values(target_id,actor,p_status,coalesce(p_note,''));
end $$;

create or replace function public.set_report_support(p_report_code text,p_support_code text,p_checked boolean)
returns void language plpgsql security definer set search_path=public,auth as $$
declare actor uuid:=auth.uid(); target_id uuid; support_id uuid; current_status text;
begin
  if actor is null or not public.is_admin() then raise exception 'Administrator permission required'; end if;
  select id,status into target_id,current_status from public.emergency_reports where report_code=p_report_code;
  select id into support_id from public.emergency_reports where report_code=p_support_code;
  if target_id is null or support_id is null or target_id=support_id then raise exception 'Invalid supporting report'; end if;
  if p_checked then
    insert into public.report_support(report_id,supporting_report_id,added_by) values(target_id,support_id,actor) on conflict do nothing;
  else
    delete from public.report_support where report_id=target_id and supporting_report_id=support_id;
  end if;
  insert into public.report_verification_history(report_id,reviewer_id,status,note)
  values(target_id,actor,current_status,(case when p_checked then 'Added ' else 'Removed ' end)||p_support_code||' as an independently assessed supporting report.');
end $$;

create or replace function public.update_assigned_task(p_task_id uuid,p_status text,p_note text default '')
returns void language plpgsql security definer set search_path=public,auth as $$
begin
  if p_status not in ('In Progress','Completed') then raise exception 'Invalid task status'; end if;
  update public.volunteer_tasks set status=p_status,completion_note=coalesce(p_note,'')
  where id=p_task_id and (assigned_volunteer_id=auth.uid() or public.is_admin());
  if not found then raise exception 'Assigned task not found or permission denied'; end if;
end $$;

do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.emergency_reports;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

alter table public.profiles enable row level security;
alter table public.emergency_reports enable row level security;
alter table public.report_verification_history enable row level security;
alter table public.report_attachments enable row level security;
alter table public.reporter_private_info enable row level security;
alter table public.report_support enable row level security;
alter table public.emergency_alerts enable row level security;
alter table public.rescue_requests enable row level security;
alter table public.volunteer_tasks enable row level security;
alter table public.shelters enable row level security;
alter table public.hospitals enable row level security;
alter table public.notifications enable row level security;

drop policy if exists profiles_read_self_admin on public.profiles;
create policy profiles_read_self_admin on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
revoke all on public.profiles from anon,authenticated;
grant select on public.profiles to authenticated;
grant update(display_name,city,state,country) on public.profiles to authenticated;

drop policy if exists incidents_read_visible on public.emergency_reports;
create policy incidents_read_visible on public.emergency_reports for select to authenticated using(reporter_id=auth.uid() or public.is_admin() or status='Verified');
drop policy if exists incidents_insert_owner on public.emergency_reports;
create policy incidents_insert_owner on public.emergency_reports for insert to authenticated with check(reporter_id=auth.uid() and status='Pending Review' and assigned_reviewer_id is null and last_verified_at is null);
revoke all on public.emergency_reports from anon,authenticated;
grant select,insert on public.emergency_reports to authenticated;

drop policy if exists verification_history_read_visible on public.report_verification_history;
create policy verification_history_read_visible on public.report_verification_history for select to authenticated using(public.is_admin() or exists(select 1 from public.emergency_reports r where r.id=report_id and (r.reporter_id=auth.uid() or r.status='Verified')));
revoke all on public.report_verification_history from anon,authenticated;
grant select on public.report_verification_history to authenticated;

drop policy if exists attachment_read_owner_admin on public.report_attachments;
create policy attachment_read_owner_admin on public.report_attachments for select to authenticated using(public.is_admin() or exists(select 1 from public.emergency_reports r where r.id=report_id and r.reporter_id=auth.uid()));
drop policy if exists attachment_insert_owner on public.report_attachments;
create policy attachment_insert_owner on public.report_attachments for insert to authenticated with check(exists(select 1 from public.emergency_reports r where r.id=report_id and r.reporter_id=auth.uid()));
revoke all on public.report_attachments from anon,authenticated;
grant select,insert on public.report_attachments to authenticated;

drop policy if exists reporter_private_read_owner_admin on public.reporter_private_info;
create policy reporter_private_read_owner_admin on public.reporter_private_info for select to authenticated using(reporter_id=auth.uid() or public.is_admin());
drop policy if exists reporter_private_insert_owner on public.reporter_private_info;
create policy reporter_private_insert_owner on public.reporter_private_info for insert to authenticated with check(reporter_id=auth.uid() and exists(select 1 from public.emergency_reports r where r.id=report_id and r.reporter_id=auth.uid()));
drop policy if exists reporter_private_update_owner on public.reporter_private_info;
create policy reporter_private_update_owner on public.reporter_private_info for update to authenticated using(reporter_id=auth.uid()) with check(reporter_id=auth.uid());
revoke all on public.reporter_private_info from anon,authenticated;
grant select,insert,update on public.reporter_private_info to authenticated;

drop policy if exists report_support_read_visible on public.report_support;
create policy report_support_read_visible on public.report_support for select to authenticated using(public.is_admin() or exists(select 1 from public.emergency_reports r where r.id=report_id and (r.reporter_id=auth.uid() or r.status='Verified')));
revoke all on public.report_support from anon,authenticated;
grant select on public.report_support to authenticated;

drop policy if exists alerts_read_active on public.emergency_alerts;
create policy alerts_read_active on public.emergency_alerts for select to authenticated using(status='Active' or public.is_admin());
drop policy if exists alerts_admin_manage on public.emergency_alerts;
create policy alerts_admin_manage on public.emergency_alerts for all to authenticated using(public.is_admin()) with check(public.is_admin());
revoke all on public.emergency_alerts from anon,authenticated;
grant select,insert,update,delete on public.emergency_alerts to authenticated;

drop policy if exists requests_read_owner_assignment on public.rescue_requests;
create policy requests_read_owner_assignment on public.rescue_requests for select to authenticated using(requester_id=auth.uid() or assigned_volunteer_id=auth.uid() or public.is_admin());
drop policy if exists requests_insert_owner on public.rescue_requests;
create policy requests_insert_owner on public.rescue_requests for insert to authenticated with check(requester_id=auth.uid() and status='Submitted' and assigned_volunteer_id is null);
drop policy if exists requests_admin_update on public.rescue_requests;
create policy requests_admin_update on public.rescue_requests for update to authenticated using(public.is_admin()) with check(public.is_admin());
revoke all on public.rescue_requests from anon,authenticated;
grant select,insert,update on public.rescue_requests to authenticated;

drop policy if exists tasks_read_assigned_admin on public.volunteer_tasks;
create policy tasks_read_assigned_admin on public.volunteer_tasks for select to authenticated using(assigned_volunteer_id=auth.uid() or public.is_admin());
drop policy if exists tasks_admin_manage on public.volunteer_tasks;
create policy tasks_admin_manage on public.volunteer_tasks for all to authenticated using(public.is_admin()) with check(public.is_admin());
revoke all on public.volunteer_tasks from anon,authenticated;
grant select,insert,update,delete on public.volunteer_tasks to authenticated;

drop policy if exists shelters_read_authenticated on public.shelters;
create policy shelters_read_authenticated on public.shelters for select to authenticated using(true);
drop policy if exists shelters_admin_manage on public.shelters;
create policy shelters_admin_manage on public.shelters for all to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists hospitals_read_authenticated on public.hospitals;
create policy hospitals_read_authenticated on public.hospitals for select to authenticated using(true);
drop policy if exists hospitals_admin_manage on public.hospitals;
create policy hospitals_admin_manage on public.hospitals for all to authenticated using(public.is_admin()) with check(public.is_admin());
revoke all on public.shelters,public.hospitals from anon,authenticated;
grant select,insert,update,delete on public.shelters,public.hospitals to authenticated;

drop policy if exists notifications_read_owner on public.notifications;
create policy notifications_read_owner on public.notifications for select to authenticated using(user_id=auth.uid() or public.is_admin());
drop policy if exists notifications_update_owner on public.notifications;
create policy notifications_update_owner on public.notifications for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
revoke all on public.notifications from anon,authenticated;
grant select,update(read_at) on public.notifications to authenticated;

revoke all on function public.review_emergency_report(text,text,text,text) from public,anon;
grant execute on function public.review_emergency_report(text,text,text,text) to authenticated;
revoke all on function public.set_report_support(text,text,boolean) from public,anon;
grant execute on function public.set_report_support(text,text,boolean) to authenticated;
revoke all on function public.update_assigned_task(uuid,text,text) from public,anon;
grant execute on function public.update_assigned_task(uuid,text,text) to authenticated;
revoke all on function public.is_admin() from public,anon;
grant execute on function public.is_admin() to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('incident-evidence','incident-evidence',false,5000000,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'])
on conflict(id) do nothing;
drop policy if exists incident_evidence_insert_owner on storage.objects;
create policy incident_evidence_insert_owner on storage.objects for insert to authenticated
  with check(bucket_id='incident-evidence' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists incident_evidence_select_owner_admin on storage.objects;
create policy incident_evidence_select_owner_admin on storage.objects for select to authenticated
  using(bucket_id='incident-evidence' and ((storage.foldername(name))[1]=auth.uid()::text or public.is_admin()));
