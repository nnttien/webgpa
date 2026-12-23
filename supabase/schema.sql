-- Dán toàn bộ file này vào Supabase > SQL Editor rồi bấm Run. Chạy lại nhiều lần cũng không mất dữ liệu.

create table if not exists public.semesters (
  id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  year int not null check (year between 2000 and 2100),
  term int not null check (term between 1 and 3),
  primary key (user_id, id)
);

create table if not exists public.courses (
  id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  semester_id uuid not null,
  code text not null default '',
  name text not null default '',
  credits int not null check (credits between 1 and 30),
  scores jsonb not null,
  no_gpa boolean not null default false,
  pos double precision not null default 0,
  primary key (user_id, id),
  foreign key (user_id, semester_id) references public.semesters (user_id, id) on delete cascade
);

create table if not exists public.scenarios (
  id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '',
  assumed double precision check (assumed between 0 and 4),
  pos double precision not null default 0,
  primary key (user_id, id)
);

create table if not exists public.predicted_courses (
  id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  scenario_id uuid not null,
  code text not null default '',
  name text not null default '',
  credits int not null check (credits between 1 and 30),
  year int not null check (year between 2000 and 2100),
  term int not null check (term between 1 and 3),
  letter text not null,
  improve boolean not null default false,
  pos double precision not null default 0,
  primary key (user_id, id),
  foreign key (user_id, scenario_id) references public.scenarios (user_id, id) on delete cascade
);

create table if not exists public.settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null
);

create index if not exists courses_semester_idx on public.courses (user_id, semester_id);
create index if not exists predicted_scenario_idx on public.predicted_courses (user_id, scenario_id);

-- Mỗi tài khoản chỉ đọc và ghi được dòng của chính mình; người chưa đăng nhập không có quyền gì.
do $$
declare t text;
begin
  foreach t in array array['semesters', 'courses', 'scenarios', 'predicted_courses', 'settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "chi chu so huu" on public.%I', t);
    execute format(
      'create policy "chi chu so huu" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
