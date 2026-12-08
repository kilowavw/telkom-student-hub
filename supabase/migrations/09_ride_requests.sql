begin;

alter table public.profiles add column account_role text not null default 'member'
  check (account_role in ('member', 'admin', 'driver', 'passenger'));
update public.profiles set account_role = 'admin' where is_admin;
alter table public.service_listings add column is_request_match boolean not null default false;

create function public.current_ride_role() returns text
language sql stable security definer set search_path = '' as $$
  select case when is_admin then 'admin' else account_role end
  from public.profiles where id = auth.uid();
$$;
revoke execute on function public.current_ride_role() from public, anon;
grant execute on function public.current_ride_role() to authenticated;

create function public.check_ride_account() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  account_id uuid;
  required_role text;
begin
  if tg_table_name = 'service_orders' then
    account_id := new.customer_id;
    required_role := 'passenger';
    if new.status <> 'accepted' and exists (
      select 1 from public.service_listings where id = new.listing_id and is_request_match
    ) then
      raise exception 'Perjalanan ini hanya untuk peserta yang sudah dipasangkan.';
    end if;
  elsif tg_table_name = 'service_listings' then
    account_id := new.provider_id;
    required_role := 'driver';
  else
    account_id := new.owner_id;
    required_role := 'driver';
  end if;
  if auth.uid() is not null and not exists (
    select 1 from public.profiles
    where id = account_id and account_role in ('member', required_role) and is_admin is not true
  ) then
    raise exception 'Akun ini tidak memiliki akses untuk tindakan tersebut.';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_ride_account() from public, anon, authenticated;
create trigger check_ride_driver before insert on public.service_listings
  for each row execute function public.check_ride_account();
create trigger check_ride_passenger before insert on public.service_orders
  for each row execute function public.check_ride_account();
create trigger check_vehicle_driver before insert on public.vehicles
  for each row execute function public.check_ride_account();

drop policy "Read rides in discovery or activity" on public.service_listings;
create policy "Read rides in discovery or activity" on public.service_listings for select using (
  (not is_request_match and status = 'active' and scheduled_at > now())
  or provider_id = auth.uid() or public.has_ride_booking(id) or public.is_hub_admin()
);

create table public.ride_requests (
  id uuid primary key default gen_random_uuid(),
  passenger_id uuid not null constraint ride_requests_passenger_fkey references public.profiles(id) on delete cascade,
  origin text not null check (char_length(origin) between 1 and 160),
  destination text not null check (char_length(destination) between 1 and 160),
  origin_lat double precision not null check (origin_lat between -85 and 85),
  origin_lng double precision not null check (origin_lng between -180 and 180),
  destination_lat double precision not null check (destination_lat between -85 and 85),
  destination_lng double precision not null check (destination_lng between -180 and 180),
  scheduled_at timestamptz not null,
  seats integer not null check (seats between 1 and 4),
  budget integer not null check (budget between 0 and 1000000),
  note text not null default '' check (char_length(note) <= 280),
  passenger_gender text check (passenger_gender in ('female', 'male', 'other')),
  status text not null default 'open' check (status in ('open', 'matched', 'cancelled')),
  booking_id uuid references public.service_orders(id) on delete set null,
  created_at timestamptz not null default now(),
  check ((origin_lat, origin_lng) <> (destination_lat, destination_lng))
);

create table public.ride_request_offers (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.ride_requests(id) on delete cascade,
  driver_id uuid not null constraint ride_request_offers_driver_fkey references public.profiles(id) on delete cascade,
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  price integer not null check (price between 0 and 1000000),
  note text not null default '' check (char_length(note) <= 280),
  created_at timestamptz not null default now(),
  unique (request_id, driver_id)
);
alter table public.ride_requests add column selected_offer_id uuid references public.ride_request_offers(id) on delete set null;
create index ride_requests_by_passenger on public.ride_requests(passenger_id, created_at desc);
create index open_ride_requests_by_time on public.ride_requests(scheduled_at) where status = 'open';
create index ride_offers_by_driver on public.ride_request_offers(driver_id);

alter table public.ride_requests enable row level security;
alter table public.ride_request_offers enable row level security;
revoke all on public.ride_requests, public.ride_request_offers from public, anon, authenticated;
grant select (id, passenger_id, origin, destination, origin_lat, origin_lng, destination_lat,
  destination_lng, scheduled_at, seats, budget, note, status, booking_id, selected_offer_id, created_at)
  on public.ride_requests to authenticated;
grant select on public.ride_request_offers to authenticated;

create function public.has_offered_on_ride(target_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ride_request_offers where request_id = target_request and driver_id = auth.uid());
$$;
revoke execute on function public.has_offered_on_ride(uuid) from public, anon;
grant execute on function public.has_offered_on_ride(uuid) to authenticated;

create policy "Passengers and drivers read ride requests" on public.ride_requests
for select to authenticated using (
  passenger_id = auth.uid()
  or (public.current_ride_role() in ('driver', 'member') and (
    (status = 'open' and scheduled_at > now()) or public.has_offered_on_ride(id)
  ))
);
create policy "Only the offer author and passenger read an offer" on public.ride_request_offers
for select to authenticated using (
  driver_id = auth.uid() or exists (
    select 1 from public.ride_requests r where r.id = request_id and r.passenger_id = auth.uid()
  )
);

create function public.post_ride_request(
  pickup_label text, pickup_lat double precision, pickup_lng double precision,
  dropoff_label text, dropoff_lat double precision, dropoff_lng double precision,
  departure timestamptz, seat_count integer, budget_per_seat integer, request_note text, gender_choice text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare request_id uuid;
begin
  if coalesce(public.current_ride_role(), '') not in ('passenger', 'member') then
    raise exception 'Fitur ini tersedia untuk penumpang.';
  end if;
  if departure is null or departure <= now() then raise exception 'Pilih waktu berangkat yang akan datang.'; end if;
  insert into public.ride_requests(passenger_id, origin, origin_lat, origin_lng,
    destination, destination_lat, destination_lng, scheduled_at, seats, budget, note, passenger_gender)
  values (auth.uid(), btrim(pickup_label), pickup_lat, pickup_lng, btrim(dropoff_label),
    dropoff_lat, dropoff_lng, departure, seat_count, budget_per_seat, btrim(coalesce(request_note, '')), gender_choice)
  returning id into request_id;
  return request_id;
end;
$$;

create function public.submit_ride_offer(target_request uuid, offered_vehicle uuid, price_per_seat integer, offer_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  request public.ride_requests;
  offer_id uuid;
begin
  if coalesce(public.current_ride_role(), '') not in ('driver', 'member') then raise exception 'Fitur ini tersedia untuk pengendara.'; end if;
  select * into request from public.ride_requests where id = target_request for update;
  if request.id is null or request.status <> 'open' or request.scheduled_at <= now()
    or request.passenger_id = auth.uid() then raise exception 'Permintaan sudah tidak tersedia.'; end if;
  if not exists (select 1 from public.vehicles where id = offered_vehicle and owner_id = auth.uid()
    and capacity >= request.seats) then raise exception 'Pilih kendaraan milikmu dengan kursi yang cukup.'; end if;
  insert into public.ride_request_offers(request_id, driver_id, vehicle_id, price, note)
  values (request.id, auth.uid(), offered_vehicle, price_per_seat, btrim(coalesce(offer_note, '')))
  on conflict (request_id, driver_id) do update
    set vehicle_id = excluded.vehicle_id, price = excluded.price, note = excluded.note
  returning id into offer_id;
  return offer_id;
end;
$$;

create function public.cancel_ride_request(target_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.ride_requests set status = 'cancelled'
  where id = target_request and passenger_id = auth.uid() and status = 'open';
  if not found then raise exception 'Permintaan sudah tidak dapat dibatalkan.'; end if;
end;
$$;

create function public.accept_ride_offer(target_request uuid, target_offer uuid, displayed_price integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  request public.ride_requests;
  offer public.ride_request_offers;
  ride_category uuid;
  ride_id uuid;
  result_booking uuid;
begin
  if coalesce(public.current_ride_role(), '') not in ('passenger', 'member') then raise exception 'Fitur ini tersedia untuk penumpang.'; end if;
  select * into request from public.ride_requests where id = target_request and passenger_id = auth.uid() for update;
  if request.id is null then raise exception 'Permintaan tidak ditemukan.'; end if;
  if request.status = 'matched' and request.selected_offer_id = target_offer and request.booking_id is not null then
    return request.booking_id;
  end if;
  if request.status <> 'open' or request.scheduled_at <= now() then raise exception 'Permintaan sudah tidak tersedia.'; end if;
  select * into offer from public.ride_request_offers where id = target_offer and request_id = request.id;
  if offer.id is null or offer.price is distinct from displayed_price then
    raise exception 'Tawaran berubah. Muat ulang sebelum memilih pengendara.';
  end if;
  perform 1 from public.vehicles where id = offer.vehicle_id and owner_id = offer.driver_id
    and capacity >= request.seats for share;
  if not found then raise exception 'Kendaraan pengendara tidak tersedia.'; end if;
  select id into ride_category from public.service_categories where slug = 'ride' and active;
  if ride_category is null then raise exception 'Layanan tumpangan belum tersedia.'; end if;
  insert into public.service_listings(provider_id, category_id, vehicle_id, title, origin, destination,
    origin_lat, origin_lng, destination_lat, destination_lng, scheduled_at, price, capacity, available_capacity, is_request_match)
  values (offer.driver_id, ride_category, offer.vehicle_id, left(request.origin || ' → ' || request.destination, 200),
    request.origin, request.destination, request.origin_lat, request.origin_lng, request.destination_lat,
    request.destination_lng, request.scheduled_at, offer.price, request.seats, 0, true)
  returning id into ride_id;
  insert into public.service_orders(listing_id, customer_id, quantity, total_price, status, note, passenger_gender)
  values (ride_id, request.passenger_id, request.seats, offer.price * request.seats, 'accepted', nullif(request.note, ''), request.passenger_gender)
  returning id into result_booking;
  update public.ride_requests set status = 'matched', booking_id = result_booking, selected_offer_id = offer.id where id = request.id;
  return result_booking;
end;
$$;

revoke execute on function public.post_ride_request(text, double precision, double precision, text, double precision, double precision, timestamptz, integer, integer, text, text),
  public.submit_ride_offer(uuid, uuid, integer, text), public.cancel_ride_request(uuid), public.accept_ride_offer(uuid, uuid, integer) from public, anon;
grant execute on function public.post_ride_request(text, double precision, double precision, text, double precision, double precision, timestamptz, integer, integer, text, text),
  public.submit_ride_offer(uuid, uuid, integer, text), public.cancel_ride_request(uuid), public.accept_ride_offer(uuid, uuid, integer) to authenticated;

notify pgrst, 'reload schema';
commit;
