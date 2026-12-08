begin;

alter table public.service_listings
  add column passenger_preference text not null default 'any' check (passenger_preference in ('any', 'female', 'male', 'other')),
  add column is_sample boolean not null default false;
grant insert (passenger_preference) on public.service_listings to authenticated;
create policy "New rides have both pins" on public.service_listings as restrictive for insert to authenticated
with check (origin_lat is not null and origin_lng is not null and destination_lat is not null and destination_lng is not null);

alter table public.service_orders add column ride_started_at timestamptz, add column driver_en_route_at timestamptz;
alter table public.booking_locations add column is_sharing boolean not null default true;

create index idx_open_rides_pickup
  on public.service_listings (origin_lat, origin_lng)
  where status = 'active' and available_capacity > 0;

create function public.nearby_rides(latitude double precision, longitude double precision, radius_m integer)
returns setof public.service_listings
language sql stable set search_path = '' as $$
  select l.*
  from public.service_listings l
  join public.service_categories c on c.id = l.category_id
  cross join lateral (select
    12742000 * asin(least(1.0, sqrt(
      power(sin(radians(l.origin_lat::double precision - latitude) / 2), 2) +
      cos(radians(latitude)) * cos(radians(l.origin_lat::double precision)) *
      power(sin(radians(l.origin_lng::double precision - longitude) / 2), 2)
    ))) as meters
  ) d
  where latitude between -85 and 85 and longitude between -180 and 180
    and radius_m between 500 and 25000 and c.slug = 'ride' and c.active
    and l.status = 'active' and l.scheduled_at > now() and l.available_capacity > 0
    and l.origin_lat between (latitude - radius_m / 110000.0)::numeric and (latitude + radius_m / 110000.0)::numeric
    and l.origin_lng between (longitude - radius_m / (110000.0 * greatest(0.01, cos(radians(latitude)))))::numeric
      and (longitude + radius_m / (110000.0 * greatest(0.01, cos(radians(latitude)))))::numeric
    and d.meters <= radius_m
  order by d.meters, l.scheduled_at, l.id
  limit 120;
$$;

create function public.check_booking_passenger_preference() returns trigger
language plpgsql security definer set search_path = '' as $$
declare requirement text;
begin
  select l.passenger_preference into requirement from public.service_listings l where l.id = new.listing_id;
  if requirement <> 'any' and new.passenger_gender is distinct from requirement then
    raise exception 'Pilihan gender pemesan belum sesuai preferensi perjalanan ini.';
  end if;
  return new;
end;
$$;

create trigger on_booking_check_preference before insert or update of passenger_gender on public.service_orders
for each row execute function public.check_booking_passenger_preference();

create function public.start_booked_ride(booking_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.service_orders o set ride_started_at = coalesce(o.ride_started_at, now()), updated_at = now()
  from public.service_listings l
  where o.id = booking_id and o.listing_id = l.id and l.provider_id = auth.uid()
    and o.status = 'accepted' and o.driver_arrived_at is not null;
  if not found then raise exception 'Pengemudi perlu mengonfirmasi tiba sebelum memulai perjalanan.'; end if;
end;
$$;

create or replace function public.share_booking_location(target_booking uuid, latitude double precision, longitude double precision)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  driver uuid;
begin
  if actor is null then raise exception 'Masuk untuk membagikan posisi.'; end if;
  if latitude is null and longitude is null then
    update public.booking_locations
    set is_sharing = false, lat = 0, lng = 0, updated_at = now()
    where booking_id = target_booking and user_id = actor and is_sharing;
    return;
  end if;
  if latitude is null or longitude is null or latitude not between -85 and 85 or longitude not between -180 and 180 then
    raise exception 'Posisi perangkat tidak valid.';
  end if;
  select l.provider_id into driver from public.service_orders o join public.service_listings l on l.id = o.listing_id
    where o.id = target_booking and o.status = 'accepted' and actor in (o.customer_id, l.provider_id)
    for update of o;
  if driver is null then raise exception 'Posisi hanya bisa dibagikan saat pesanan diterima.'; end if;
  if driver = actor then
    update public.service_orders set driver_en_route_at = now(), updated_at = now()
    where id = target_booking and driver_en_route_at is null and driver_arrived_at is null;
  end if;

  insert into public.booking_locations(booking_id, user_id, lat, lng, updated_at, is_sharing)
  values (target_booking, actor, latitude, longitude, now(), true)
  on conflict (booking_id, user_id) do update
    set lat = excluded.lat, lng = excluded.lng, updated_at = excluded.updated_at, is_sharing = true
    where not booking_locations.is_sharing or booking_locations.updated_at <= now() - interval '4 seconds';
end;
$$;

create or replace function public.read_booking_locations(target_booking uuid)
returns table(role text, lat double precision, lng double precision, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select case when p.user_id = l.provider_id then 'driver' else 'passenger' end, p.lat, p.lng, p.updated_at
    from public.booking_locations p join public.service_orders o on o.id = p.booking_id
    join public.service_listings l on l.id = o.listing_id
  where p.booking_id = target_booking and o.status = 'accepted'
    and auth.uid() in (l.provider_id, o.customer_id)
    and p.is_sharing and p.updated_at > now() - interval '90 seconds';
$$;

grant select on public.booking_locations to authenticated;
create policy "Participants read current position events"
  on public.booking_locations for select to authenticated using (
    updated_at > now() - interval '90 seconds' and
    exists (
      select 1 from public.service_orders o join public.service_listings l on l.id = o.listing_id
      where o.id = booking_id and o.status = 'accepted' and auth.uid() in (o.customer_id, l.provider_id)
    )
  );

-- Supabase already creates the publication. Plain PostgreSQL can apply the schema for tests.
do $$
declare table_to_add text;
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime' and not puballtables) then
    foreach table_to_add in array array['service_orders', 'booking_locations'] loop
      if not exists (
        select 1 from pg_catalog.pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = table_to_add
      ) then
        execute format('alter publication supabase_realtime add table public.%I', table_to_add);
      end if;
    end loop;
  end if;
end;
$$;

revoke execute on function public.check_booking_passenger_preference(), public.start_booked_ride(uuid),
  public.nearby_rides(double precision, double precision, integer) from public, anon, authenticated;
grant execute on function public.nearby_rides(double precision, double precision, integer) to anon, authenticated;
grant execute on function public.start_booked_ride(uuid) to authenticated;
notify pgrst, 'reload schema';

commit;
