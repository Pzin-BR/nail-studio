-- Nail Studio: schema, RLS, anti-conflito de horários e RPCs públicas.
create extension if not exists btree_gist;

create type appt_status as enum ('pending','confirmed','completed','cancelled','no_show');
create type pay_method  as enum ('pix','cash','debit','credit','other');

create function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  slug text unique not null check (slug ~ '^[a-z0-9-]{3,40}$'),
  studio_name text not null check (char_length(studio_name) between 2 and 100),
  owner_name text, avatar_url text, phone text, address text, city text, state text, bio text, instagram text,
  cancellation_policy text,
  auto_confirm boolean not null default false,
  min_notice_hours int not null default 2 check (min_notice_hours >= 0),
  max_days_ahead int not null default 60 check (max_days_ahead > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table services (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references profiles on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  description text, image_url text,
  price numeric(10,2) not null check (price >= 0),
  duration_min int not null check (duration_min > 0),
  buffer_min int not null default 0 check (buffer_min >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table clients (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references profiles on delete cascade,
  full_name text not null, phone text not null, email text, birth_date date, notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (professional_id, phone)
);

create table appointments (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references profiles on delete cascade,
  client_id uuid not null references clients on delete restrict,
  service_id uuid not null references services on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,            -- inclui o tempo extra de preparo/limpeza
  price numeric(10,2) not null check (price >= 0),
  status appt_status not null default 'pending',
  notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  -- Garantia no banco: nenhuma sobreposição para a mesma profissional, mesmo com reservas simultâneas.
  exclude using gist (professional_id with =, tstzrange(starts_at, ends_at) with &&)
    where (status in ('pending','confirmed','completed'))
);

create table availability_rules (   -- várias faixas por dia permitem intervalo de almoço
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references profiles on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),  -- 0 = domingo
  start_time time not null, end_time time not null,
  check (end_time > start_time)
);

create table blocked_periods (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references profiles on delete cascade,
  starts_at timestamptz not null, ends_at timestamptz not null, reason text,
  check (ends_at > starts_at)
);

create table transactions (          -- receita só existe quando o pagamento é registrado
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references profiles on delete cascade,
  appointment_id uuid unique references appointments on delete set null,  -- evita receita duplicada
  amount numeric(10,2) not null check (amount > 0),
  method pay_method not null default 'pix',
  paid_at timestamptz not null default now(), notes text,
  created_at timestamptz not null default now()
);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references profiles on delete cascade,
  description text not null,
  category text not null check (category in ('materials','products','equipment','rent','energy','water','marketing','other')),
  amount numeric(10,2) not null check (amount > 0),
  spent_on date not null default current_date,
  created_at timestamptz not null default now()
);

create table portfolio_images (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references profiles on delete cascade,
  image_url text not null, caption text, position int not null default 0,
  created_at timestamptz not null default now()
);

create index on services (professional_id);
create index on clients (professional_id, full_name);
create index on appointments (professional_id, starts_at);
create index on availability_rules (professional_id, weekday);
create index on blocked_periods (professional_id, starts_at);
create index on transactions (professional_id, paid_at);
create index on expenses (professional_id, spent_on);
create index on portfolio_images (professional_id, position);

do $$ declare t text; begin
  foreach t in array array['profiles','services','clients','appointments'] loop
    execute format('create trigger touch before update on %I for each row execute function set_updated_at()', t);
  end loop;
  -- RLS: cada profissional só enxerga e altera as próprias linhas.
  foreach t in array array['profiles','services','clients','appointments','availability_rules','blocked_periods','transactions','expenses','portfolio_images'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own_rows on %I for all to authenticated using (%s = auth.uid()) with check (%s = auth.uid())',
      t, case when t = 'profiles' then 'id' else 'professional_id' end, case when t = 'profiles' then 'id' else 'professional_id' end);
  end loop;
end $$;

-- Perfil + horários padrão (seg-sex, 9h-12h e 13h-18h) criados no cadastro.
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare base text := coalesce(nullif(new.raw_user_meta_data->>'slug',''), 'studio'); s text;
begin
  if base !~ '^[a-z0-9-]{3,40}$' then base := 'studio'; end if;
  s := base;
  while exists (select 1 from profiles where slug = s) loop s := left(base, 34) || '-' || (100 + floor(random()*900))::int; end loop;
  insert into profiles (id, slug, studio_name)
    values (new.id, s, coalesce(nullif(new.raw_user_meta_data->>'studio_name',''), 'Meu estúdio'));
  insert into availability_rules (professional_id, weekday, start_time, end_time)
    select new.id, d, t.s, t.e from generate_series(1,5) d, (values ('09:00'::time,'12:00'::time), ('13:00'::time,'18:00'::time)) t(s,e);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- ===== API pública (anon): expõe só o necessário, nunca dados de clientes =====
create function get_public_studio(p_slug text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'studio_name', p.studio_name, 'owner_name', p.owner_name, 'bio', p.bio, 'city', p.city, 'state', p.state,
    'instagram', p.instagram, 'cancellation_policy', p.cancellation_policy,
    'services', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'description', s.description,
                 'price', s.price, 'duration_min', s.duration_min) order by s.name), '[]'::jsonb)
                 from services s where s.professional_id = p.id and s.active),
    'portfolio', (select coalesce(jsonb_agg(jsonb_build_object('url', i.image_url, 'caption', i.caption) order by i.position), '[]'::jsonb)
                  from portfolio_images i where i.professional_id = p.id))
  from profiles p where p.slug = p_slug;
$$;

create function get_available_slots(p_slug text, p_service_id uuid, p_date date)
returns table (slot timestamptz) language sql stable security definer set search_path = public as $$
  with p as (select id, min_notice_hours, max_days_ahead from profiles where slug = p_slug),
  s as (select sv.duration_min + sv.buffer_min as dur from services sv join p on sv.professional_id = p.id
        where sv.id = p_service_id and sv.active),
  g as (
    select gs.slot from p, s, availability_rules r,
      lateral generate_series(((p_date + r.start_time) at time zone 'America/Sao_Paulo'),
                              ((p_date + r.end_time) at time zone 'America/Sao_Paulo') - make_interval(mins => s.dur),
                              interval '30 minutes') as gs(slot)
    where r.professional_id = p.id and r.weekday = extract(dow from p_date)
  )
  select g.slot from g, p, s
  where g.slot >= now() + make_interval(hours => p.min_notice_hours)
    and g.slot <= now() + make_interval(days => p.max_days_ahead)
    and not exists (select 1 from appointments a where a.professional_id = p.id
          and a.status in ('pending','confirmed','completed')
          and tstzrange(a.starts_at, a.ends_at) && tstzrange(g.slot, g.slot + make_interval(mins => s.dur)))
    and not exists (select 1 from blocked_periods b where b.professional_id = p.id
          and tstzrange(b.starts_at, b.ends_at) && tstzrange(g.slot, g.slot + make_interval(mins => s.dur)))
  order by g.slot;
$$;

create function create_public_booking(p_slug text, p_service_id uuid, p_starts_at timestamptz, p_name text, p_phone text, p_notes text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_prof profiles; v_svc services; v_client uuid; v_appt appointments;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_name text := btrim(coalesce(p_name, ''));
begin
  if char_length(v_name) not between 2 and 100 or char_length(v_phone) not between 10 and 13
     or char_length(coalesce(p_notes, '')) > 500 then raise exception 'invalid_input'; end if;
  select * into v_prof from profiles where slug = p_slug;
  if not found then raise exception 'not_found'; end if;
  select * into v_svc from services where id = p_service_id and professional_id = v_prof.id and active;
  if not found then raise exception 'not_found'; end if;
  if not exists (select 1 from get_available_slots(p_slug, p_service_id, (p_starts_at at time zone 'America/Sao_Paulo')::date) g
                 where g.slot = p_starts_at) then raise exception 'slot_unavailable'; end if;

  insert into clients (professional_id, full_name, phone) values (v_prof.id, v_name, v_phone)
    on conflict (professional_id, phone) do update set phone = excluded.phone   -- não sobrescreve dados existentes
    returning id into v_client;
  begin
    insert into appointments (professional_id, client_id, service_id, starts_at, ends_at, price, status, notes)
    values (v_prof.id, v_client, v_svc.id, p_starts_at, p_starts_at + make_interval(mins => v_svc.duration_min + v_svc.buffer_min),
            v_svc.price, case when v_prof.auto_confirm then 'confirmed'::appt_status else 'pending'::appt_status end, nullif(btrim(p_notes), ''))
    returning * into v_appt;
  exception when exclusion_violation then raise exception 'slot_unavailable';  -- reserva simultânea perdeu a corrida
  end;
  return jsonb_build_object('id', v_appt.id, 'starts_at', v_appt.starts_at, 'status', v_appt.status);
end $$;

revoke all on function get_public_studio(text), get_available_slots(text, uuid, date),
  create_public_booking(text, uuid, timestamptz, text, text, text) from public;
grant execute on function get_public_studio(text), get_available_slots(text, uuid, date),
  create_public_booking(text, uuid, timestamptz, text, text, text) to anon, authenticated;

-- ===== Storage: bucket público "media", escrita só na pasta do próprio usuário (<uid>/arquivo) =====
insert into storage.buckets (id, name, public) values ('media', 'media', true) on conflict (id) do nothing;
create policy media_read  on storage.objects for select using (bucket_id = 'media');
create policy media_write on storage.objects for all to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
