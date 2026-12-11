-- Endurece register_booking_attempt (a 0003 tinha corrida: chamadas simultâneas contavam só linhas já confirmadas e todas passavam,
-- e tentativas bloqueadas também eram gravadas, crescendo sem limite).
create index if not exists booking_attempts_created_at_idx on booking_attempts (created_at);

create or replace function register_booking_attempt(p_ip_hash text, p_limit int default 5, p_window interval default '10 minutes')
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  -- Serializa as chamadas da mesma chave até o fim da transação: quem espera enxerga o insert já confirmado de quem passou antes.
  perform pg_advisory_xact_lock(hashtextextended('booking_attempt:' || p_ip_hash, 0));

  -- Limpeza em lotes pequenos, só em ~2% das chamadas, usando o índice de created_at (sem varrer a tabela toda).
  if random() < 0.02 then
    delete from booking_attempts where id in (select id from booking_attempts where created_at < now() - interval '1 day' order by created_at limit 1000);
  end if;

  select count(*) into n from booking_attempts where ip_hash = p_ip_hash and created_at > now() - p_window;
  if n >= p_limit then return false; end if;      -- bloqueada: não grava nada
  insert into booking_attempts (ip_hash) values (p_ip_hash);
  return true;
end $$;
-- CREATE OR REPLACE preserva os privilégios: continua executável só por service_role, e a tabela segue com RLS e sem policies.
