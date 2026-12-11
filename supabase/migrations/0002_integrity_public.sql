-- Integridade entre profissionais: cliente, serviço e agendamento referenciados precisam pertencer à mesma profissional.
-- (Trigger em vez de FK composta, para não criar relações ambíguas nas consultas do PostgREST.)
create function enforce_same_professional() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'appointments' then
    if not exists (select 1 from clients  where id = new.client_id  and professional_id = new.professional_id)
    or not exists (select 1 from services where id = new.service_id and professional_id = new.professional_id)
    then raise exception 'cross_professional_reference'; end if;
  elsif new.appointment_id is not null and not exists
    (select 1 from appointments where id = new.appointment_id and professional_id = new.professional_id)
  then raise exception 'cross_professional_reference'; end if;
  return new;
end $$;
create trigger same_prof_appt before insert or update on appointments for each row execute function enforce_same_professional();
create trigger same_prof_tx   before insert or update on transactions  for each row execute function enforce_same_professional();

revoke execute on function handle_new_user() from public, anon, authenticated;

-- A página pública passa a expor também a foto do perfil.
create or replace function get_public_studio(p_slug text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'studio_name', p.studio_name, 'owner_name', p.owner_name, 'avatar_url', p.avatar_url, 'bio', p.bio, 'city', p.city, 'state', p.state,
    'instagram', p.instagram, 'cancellation_policy', p.cancellation_policy,
    'services', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'description', s.description,
                 'price', s.price, 'duration_min', s.duration_min) order by s.name), '[]'::jsonb)
                 from services s where s.professional_id = p.id and s.active),
    'portfolio', (select coalesce(jsonb_agg(jsonb_build_object('url', i.image_url, 'caption', i.caption) order by i.position), '[]'::jsonb)
                  from portfolio_images i where i.professional_id = p.id))
  from profiles p where p.slug = p_slug;
$$;
