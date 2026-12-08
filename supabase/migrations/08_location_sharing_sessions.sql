begin;

alter table public.booking_locations add column sharing_session uuid;

create function public.share_booking_location(target_booking uuid, latitude double precision, longitude double precision, session_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  driver uuid;
  sharing boolean := latitude is not null or longitude is not null;
begin
  if actor is null then raise exception 'Masuk untuk membagikan posisi.'; end if;
  if sharing and (latitude is null or longitude is null or latitude not between -85 and 85 or longitude not between -180 and 180) then
    raise exception 'Posisi perangkat tidak valid.';
  end if;

  select o.provider_id into driver from public.service_orders o
    where o.id = target_booking and o.status = 'accepted' and actor in (o.customer_id, o.provider_id)
    for update;
  if driver is null then
    if not sharing then return true; end if;
    raise exception 'Posisi hanya bisa dibagikan saat pesanan diterima.';
  end if;

  if not sharing then
    if session_id is null then
      update public.booking_locations set is_sharing = false, lat = 0, lng = 0, updated_at = now()
      where booking_id = target_booking and user_id = actor and sharing_session is null and is_sharing;
    else
      -- A delayed stop can only change the row written by the same session.
      insert into public.booking_locations(booking_id, user_id, lat, lng, updated_at, is_sharing, sharing_session)
      values (target_booking, actor, 0, 0, now(), false, session_id)
      on conflict (booking_id, user_id) do update set is_sharing = false, lat = 0, lng = 0, updated_at = now()
      where booking_locations.sharing_session = session_id and booking_locations.is_sharing;
    end if;
    return true;
  end if;

  insert into public.booking_locations(booking_id, user_id, lat, lng, updated_at, is_sharing, sharing_session)
  values (target_booking, actor, latitude, longitude, now(), true, session_id)
  on conflict (booking_id, user_id) do update
    set lat = excluded.lat, lng = excluded.lng, updated_at = excluded.updated_at, is_sharing = true,
        sharing_session = excluded.sharing_session
    where (not booking_locations.is_sharing and (session_id is null or booking_locations.sharing_session is distinct from session_id))
       or (booking_locations.is_sharing and booking_locations.updated_at <= now() - interval '4 seconds');
  if not found then return false; end if;

  if driver = actor then
    update public.service_orders set driver_en_route_at = now(), updated_at = now()
    where id = target_booking and driver_en_route_at is null and driver_arrived_at is null;
  end if;
  return true;
end;
$$;

-- Keep callers from earlier releases on the original three-argument API.
create or replace function public.share_booking_location(target_booking uuid, latitude double precision, longitude double precision)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.share_booking_location(target_booking, latitude, longitude, null::uuid);
end;
$$;

revoke execute on function public.share_booking_location(uuid, double precision, double precision, uuid) from public, anon, authenticated;
grant execute on function public.share_booking_location(uuid, double precision, double precision, uuid) to authenticated;
notify pgrst, 'reload schema';

commit;
