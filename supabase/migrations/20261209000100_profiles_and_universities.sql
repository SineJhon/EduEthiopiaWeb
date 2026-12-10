begin;

create table public.universities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  email text not null,
  university_id uuid not null references public.universities(id) on delete restrict,
  role text not null default 'student' check (role in ('student', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index profiles_email_lower_unique on public.profiles (lower(email));
create index profiles_university_id_idx on public.profiles (university_id);
create index universities_active_name_idx on public.universities (name) where active = true;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;
create trigger universities_set_updated_at before update on public.universities for each row execute function public.set_updated_at();
create trigger profiles_set_updated_at before update on public.profiles for each row execute function public.set_updated_at();

create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  requested_name text;
  requested_university_id uuid;
begin
  requested_name := nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'full_name'), '');
  if requested_name is null or pg_catalog.char_length(requested_name) < 2 or pg_catalog.char_length(requested_name) > 120 then
    raise exception 'A valid full name is required to create a student profile';
  end if;
  begin
    requested_university_id := (new.raw_user_meta_data ->> 'university_id')::uuid;
  exception when invalid_text_representation then
    raise exception 'A valid university selection is required';
  end;
  if not exists (select 1 from public.universities u where u.id = requested_university_id and u.active) then
    raise exception 'The selected university is unavailable';
  end if;
  if new.email is null or pg_catalog.char_length(new.email) > 254 then
    raise exception 'A valid email address is required';
  end if;
  insert into public.profiles (id, full_name, email, university_id, role)
  values (new.id, requested_name, pg_catalog.lower(new.email), requested_university_id, 'student');
  return new;
end;
$$;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_auth_user();

create or replace function public.sync_profile_email_from_auth()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email and new.email is not null then
    update public.profiles set email = pg_catalog.lower(new.email) where id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.sync_profile_email_from_auth() from public, anon, authenticated;
create trigger on_auth_user_email_updated after update of email on auth.users for each row execute function public.sync_profile_email_from_auth();

alter table public.universities enable row level security;
alter table public.profiles enable row level security;
revoke all on public.universities from anon, authenticated;
revoke all on public.profiles from anon, authenticated;
grant select on public.universities to anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, university_id) on public.profiles to authenticated;

create policy "Anyone can read active universities" on public.universities for select to anon, authenticated using (active = true);
create policy "Students can read their own profile" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "Students can update permitted fields on their own profile"
  on public.profiles for update to authenticated
  using (auth.uid() = id and role = 'student')
  with check (auth.uid() = id and role = 'student' and exists (
    select 1 from public.universities u where u.id = university_id and u.active
  ));

insert into public.universities (name, slug) values
  ('Addis Ababa Science and Technology University', 'addis-ababa-science-and-technology-university'),
  ('Addis Ababa University', 'addis-ababa-university'),
  ('Adama Science and Technology University', 'adama-science-and-technology-university'),
  ('Adigrat University', 'adigrat-university'),
  ('Aksum University', 'aksum-university'),
  ('Ambo University', 'ambo-university'),
  ('Arba Minch University', 'arba-minch-university'),
  ('Arsi University', 'arsi-university'),
  ('Assosa University', 'assosa-university'),
  ('Bahir Dar University', 'bahir-dar-university'),
  ('Bonga University', 'bonga-university'),
  ('Borena University', 'borena-university'),
  ('Bule Hora University', 'bule-hora-university'),
  ('Debark University', 'debark-university'),
  ('Debre Berhan University', 'debre-berhan-university'),
  ('Debre Markos University', 'debre-markos-university'),
  ('Debre Tabor University', 'debre-tabor-university'),
  ('Dembi Dolo University', 'dembi-dolo-university'),
  ('Dilla University', 'dilla-university'),
  ('Dire Dawa University', 'dire-dawa-university'),
  ('Gambella University', 'gambella-university'),
  ('Haramaya University', 'haramaya-university'),
  ('Hawassa University', 'hawassa-university'),
  ('Injibara University', 'injibara-university'),
  ('Jigjiga University', 'jigjiga-university'),
  ('Jinka University', 'jinka-university'),
  ('Jimma University', 'jimma-university'),
  ('Kebri Dehar University', 'kebri-dehar-university'),
  ('Madda Walabu University', 'madda-walabu-university'),
  ('Mekdela Amba University', 'mekdela-amba-university'),
  ('Mekelle University', 'mekelle-university'),
  ('Mettu University', 'mettu-university'),
  ('Mizan-Tepi University', 'mizan-tepi-university'),
  ('Oda Bultum University', 'oda-bultum-university'),
  ('Raya University', 'raya-university'),
  ('Samara University', 'samara-university'),
  ('Selale University', 'selale-university'),
  ('University of Gondar', 'university-of-gondar'),
  ('Wachamo University', 'wachamo-university'),
  ('Woldia University', 'woldia-university'),
  ('Wolaita Sodo University', 'wolaita-sodo-university'),
  ('Wolkite University', 'wolkite-university'),
  ('Wollega University', 'wollega-university'),
  ('Wollo University', 'wollo-university'),
  ('Werabe University', 'werabe-university'),
  ('Other', 'other')
on conflict (slug) do nothing;

commit;