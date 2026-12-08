begin;

alter table public.service_orders
  add column pickup_label text,
  add column pickup_lat double precision,
  add column pickup_lng double precision,
  add column driver_arrived_at timestamptz,
  add column passenger_ready_at timestamptz,
  add constraint pickup_coordinate_pair check (
    (pickup_lat is null and pickup_lng is null) or
    (pickup_lat is not null and pickup_lng is not null and pickup_lat between -85 and 85 and pickup_lng between -180 and 180)
  );

update public.service_orders o set
  pickup_label = l.origin,
  pickup_lat = case when l.origin_lat between -85 and 85 and l.origin_lng between -180 and 180 then l.origin_lat end,
  pickup_lng = case when l.origin_lat between -85 and 85 and l.origin_lng between -180 and 180 then l.origin_lng end
from public.service_listings l where l.id = o.listing_id;

create function public.set_default_booking_pickup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select l.origin,
    case when l.origin_lat between -85 and 85 and l.origin_lng between -180 and 180 then l.origin_lat end,
    case when l.origin_lat between -85 and 85 and l.origin_lng between -180 and 180 then l.origin_lng end
  into new.pickup_label, new.pickup_lat, new.pickup_lng
  from public.service_listings l where l.id = new.listing_id;
  return new;
end;
$$;
create trigger on_booking_default_pickup before insert on public.service_orders
for each row execute function public.set_default_booking_pickup();

create function public.book_ride_with_pickup(ride_id uuid, seats integer, booking_note text, gender_choice text,
  meet_label text, meet_lat double precision, meet_lng double precision)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  booking_id uuid;
begin
  if meet_label is null or char_length(btrim(meet_label)) not between 1 and 160
    or meet_lat is null or meet_lng is null or meet_lat not between -85 and 85 or meet_lng not between -180 and 180 then
    raise exception 'Pilih titik jemput yang valid pada peta.';
  end if;
  -- The original command validates the request and holds the listing lock until commit.
  perform public.book_ride(ride_id, seats, booking_note, gender_choice);
  update public.service_orders
    set pickup_label = btrim(meet_label), pickup_lat = meet_lat, pickup_lng = meet_lng
    where listing_id = ride_id and customer_id = auth.uid() and status = 'pending'
    returning id into strict booking_id;
  return booking_id;
end;
$$;

create function public.confirm_pickup_presence(booking_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  driver uuid;
  customer uuid;
begin
  select l.provider_id, o.customer_id into driver, customer
    from public.service_orders o join public.service_listings l on l.id = o.listing_id
    where o.id = booking_id and o.status = 'accepted'
    for update of o;
  if actor is null or driver is null or actor not in (driver, customer) then
    raise exception 'Status jemput hanya tersedia untuk peserta pesanan yang diterima.';
  end if;
  if actor = driver then
    update public.service_orders set driver_arrived_at = coalesce(driver_arrived_at, now()), updated_at = now() where id = booking_id;
  else
    update public.service_orders set passenger_ready_at = coalesce(passenger_ready_at, now()), updated_at = now() where id = booking_id;
  end if;
end;
$$;

create table public.booking_locations (
  booking_id uuid not null references public.service_orders(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  lat double precision not null check (lat between -85 and 85),
  lng double precision not null check (lng between -180 and 180),
  updated_at timestamptz not null default now(),
  primary key (booking_id, user_id)
);
alter table public.booking_locations enable row level security;
revoke all on public.booking_locations from anon, authenticated;

create function public.share_booking_location(target_booking uuid, latitude double precision, longitude double precision)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then raise exception 'Masuk untuk membagikan posisi.'; end if;
  if latitude is null and longitude is null then
    delete from public.booking_locations where booking_id = target_booking and user_id = actor;
    return;
  end if;
  if latitude is null or longitude is null or latitude not between -85 and 85 or longitude not between -180 and 180 then
    raise exception 'Posisi perangkat tidak valid.';
  end if;
  perform 1 from public.service_orders o join public.service_listings l on l.id = o.listing_id
    where o.id = target_booking and o.status = 'accepted' and actor in (o.customer_id, l.provider_id)
    for share of o;
  if not found then raise exception 'Posisi hanya bisa dibagikan saat pesanan diterima.'; end if;

  insert into public.booking_locations(booking_id, user_id, lat, lng, updated_at)
  values (target_booking, actor, latitude, longitude, now())
  on conflict (booking_id, user_id) do update set lat = excluded.lat, lng = excluded.lng, updated_at = excluded.updated_at;
end;
$$;

create function public.read_booking_locations(target_booking uuid)
returns table(role text, lat double precision, lng double precision, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select case when p.user_id = l.provider_id then 'driver' else 'passenger' end, p.lat, p.lng, p.updated_at
    from public.booking_locations p
    join public.service_orders o on o.id = p.booking_id
    join public.service_listings l on l.id = o.listing_id
  where p.booking_id = target_booking and o.status = 'accepted'
    and auth.uid() in (l.provider_id, o.customer_id)
    and p.updated_at > now() - interval '90 seconds';
$$;

create function public.remove_closed_booking_locations()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'accepted' and new.status <> 'accepted' then
    delete from public.booking_locations where booking_id = new.id;
  end if;
  return new;
end;
$$;
create trigger on_booking_status_location_cleanup after update of status on public.service_orders
for each row execute function public.remove_closed_booking_locations();

revoke execute on function public.book_ride_with_pickup(uuid, integer, text, text, text, double precision, double precision),
  public.confirm_pickup_presence(uuid), public.share_booking_location(uuid, double precision, double precision),
  public.read_booking_locations(uuid), public.remove_closed_booking_locations(), public.set_default_booking_pickup() from public, anon, authenticated;
grant execute on function public.book_ride_with_pickup(uuid, integer, text, text, text, double precision, double precision),
  public.confirm_pickup_presence(uuid), public.share_booking_location(uuid, double precision, double precision),
  public.read_booking_locations(uuid) to authenticated;

commit;
