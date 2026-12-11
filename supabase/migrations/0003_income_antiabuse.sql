-- Receitas avulsas: transação sem atendimento precisa ter descrição.
alter table transactions add column description text;
alter table transactions add constraint tx_needs_origin check (appointment_id is not null or char_length(coalesce(description, '')) > 0);

-- Anti-abuso: a reserva pública passa a ser feita só pela Edge Function (Turnstile + limite de tentativas).
create table booking_attempts (id bigserial primary key, ip_hash text not null, created_at timestamptz not null default now());
create index on booking_attempts (ip_hash, created_at);
alter table booking_attempts enable row level security;   -- sem policies: somente service_role

create function register_booking_attempt(p_ip_hash text, p_limit int default 5, p_window interval default '10 minutes')
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from booking_attempts where created_at < now() - interval '1 day';
  insert into booking_attempts (ip_hash) values (p_ip_hash);
  select count(*) into n from booking_attempts where ip_hash = p_ip_hash and created_at > now() - p_window;
  return n <= p_limit;
end $$;
revoke all on function register_booking_attempt(text, int, interval) from public, anon, authenticated;
grant execute on function register_booking_attempt(text, int, interval) to service_role;

revoke execute on function create_public_booking(text, uuid, timestamptz, text, text, text) from anon, authenticated;
grant  execute on function create_public_booking(text, uuid, timestamptz, text, text, text) to service_role;
