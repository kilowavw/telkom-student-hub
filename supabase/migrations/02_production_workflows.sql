begin;

alter table public.profiles add column gender text check (gender in ('female', 'male', 'other'));
alter table public.vehicles add column type text not null default 'Motor' check (type in ('Motor', 'Mobil'));
update public.vehicles set type = 'Mobil' where capacity > 1;
alter table public.service_orders add column passenger_gender text check (passenger_gender in ('female', 'male', 'other'));
alter table public.reports add column moderated_by uuid references public.profiles(id) on delete set null;

insert into public.service_categories(id, slug, name, active)
values ('11111111-1111-1111-1111-111111111111', 'ride', 'Ride Sharing', true)
on conflict (slug) do nothing;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, display_name)
  values (new.id, left(coalesce(nullif(btrim(new.raw_user_meta_data->>'display_name'), ''),
    nullif(split_part(new.email, '@', 1), ''), 'Mahasiswa'), 80))
  on conflict (id) do nothing;
  return new;
end;
$$;

create function public.sync_student_verification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
  set student_verified = new.email_confirmed_at is not null
    and coalesce(lower(split_part(new.email, '@', 2)) in ('student.telkomuniversity.ac.id', 'telkomuniversity.ac.id'), false)
  where id = new.id;
  return new;
end;
$$;

-- Runs after the original on_auth_user_created trigger on INSERT.
create trigger z_sync_student_insert after insert on auth.users
for each row execute function public.sync_student_verification();

create trigger z_sync_student_update after update of email, email_confirmed_at on auth.users
for each row execute function public.sync_student_verification();

update public.profiles p
set student_verified = u.email_confirmed_at is not null
  and coalesce(lower(split_part(u.email, '@', 2)) in ('student.telkomuniversity.ac.id', 'telkomuniversity.ac.id'), false)
from auth.users u where u.id = p.id;

create function public.my_profile() returns setof public.profiles
language sql stable security definer set search_path = '' as $$
  select * from public.profiles where id = auth.uid();
$$;

create function public.is_hub_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin);
$$;

create function public.has_ride_booking(ride_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.service_orders o where o.listing_id = ride_id and o.customer_id = auth.uid());
$$;

-- Explicit grants keep internal phone, plate and authority fields out of public reads.
revoke select, update, insert, delete, truncate, references, trigger on public.profiles, public.vehicles,
  public.service_listings, public.service_orders, public.ratings, public.reports, public.service_categories
  from anon, authenticated;

grant select (id, display_name, avatar_url, student_verified, university, rating_average, rating_count, gender, created_at, updated_at)
  on public.profiles to anon, authenticated;
grant update (display_name, phone, bio, gender, updated_at) on public.profiles to authenticated;
grant select (id, owner_id, type, brand, model, color, capacity, created_at, updated_at) on public.vehicles to anon, authenticated;
grant insert (owner_id, type, brand, model, color, license_plate, capacity) on public.vehicles to authenticated;
grant select on public.service_categories, public.service_listings to anon, authenticated;
grant insert (provider_id, vehicle_id, category_id, title, description, origin, destination, origin_lat, origin_lng,
  destination_lat, destination_lng, scheduled_at, price, capacity, available_capacity) on public.service_listings to authenticated;
grant select on public.service_orders, public.reports to authenticated;
grant select (id, order_id) on public.ratings to authenticated;
grant insert (reporter_id, reported_user_id, listing_id, reason, description) on public.reports to authenticated;

drop policy "Listings are viewable by everyone" on public.service_listings;
drop policy "Authenticated users can create listings" on public.service_listings;
create policy "Read rides in discovery or activity" on public.service_listings
for select using (
  (status = 'active' and scheduled_at > now()) or provider_id = auth.uid()
  or public.has_ride_booking(id) or public.is_hub_admin()
);

create policy "Publish valid rides" on public.service_listings for insert to authenticated
with check (
  provider_id = auth.uid() and status = 'active' and scheduled_at > now()
  and category_id = (select c.id from public.service_categories c where c.slug = 'ride' and c.active)
  and exists (select 1 from public.vehicles v where v.id = vehicle_id and v.owner_id = auth.uid()
    and service_listings.capacity between 1 and v.capacity)
  and available_capacity = capacity and price between 0 and 1000000
  and char_length(btrim(title)) between 1 and 200
  and char_length(btrim(origin)) between 1 and 160 and char_length(btrim(destination)) between 1 and 160
  and char_length(coalesce(description, '')) <= 1000
  and ((origin_lat is null and origin_lng is null) or (origin_lat is not null and origin_lng is not null
    and origin_lat between -85 and 85 and origin_lng between -180 and 180))
  and ((destination_lat is null and destination_lng is null) or (destination_lat is not null and destination_lng is not null
    and destination_lat between -85 and 85 and destination_lng between -180 and 180))
);

drop policy "Users can insert their own vehicle" on public.vehicles;
create policy "Add own valid vehicle" on public.vehicles for insert to authenticated
with check (owner_id = auth.uid() and ((type = 'Motor' and capacity = 1) or (type = 'Mobil' and capacity between 1 and 4))
  and greatest(char_length(brand), char_length(model), char_length(color), char_length(license_plate)) <= 50);

create policy "Admin sees all reports" on public.reports for select to authenticated using (public.is_hub_admin());
drop policy "Authenticated users can create reports" on public.reports;
create policy "Create valid incident report" on public.reports for insert to authenticated
with check (reporter_id = auth.uid() and status = 'pending'
  and reason in ('Perilaku tidak sesuai', 'Informasi palsu', 'Penipuan', 'Pelecehan', 'Pengemudi berbahaya', 'Lainnya')
  and char_length(coalesce(description, '')) <= 1000);

create index if not exists ride_orders_lookup on public.service_orders(listing_id, customer_id);
create index if not exists ride_discovery_by_time on public.service_listings(scheduled_at) where status = 'active';

create function public.book_ride(ride_id uuid, seats integer, booking_note text, gender_choice text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  ride public.service_listings;
begin
  select * into ride from public.service_listings where id = ride_id for update;
  if actor is null or ride.id is null or ride.provider_id = actor or ride.status <> 'active' or ride.scheduled_at <= now() then
    raise exception 'Perjalanan ini tidak dapat dipesan.';
  end if;
  if seats is null or seats < 1 or seats > least(4, ride.available_capacity) then
    raise exception 'Kursi tersedia tidak mencukupi.';
  end if;
  if exists (select 1 from public.service_orders o where o.listing_id = ride.id and o.customer_id = actor
      and o.status in ('pending', 'accepted')) then
    raise exception 'Kamu sudah punya booking aktif untuk perjalanan ini.';
  end if;
  insert into public.service_orders(listing_id, customer_id, quantity, total_price, note, passenger_gender)
  values (ride.id, actor, seats, ride.price * seats, nullif(left(btrim(booking_note), 500), ''), gender_choice);
end;
$$;

create function public.set_ride_order_status(booking_id uuid, next_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  ride public.service_listings;
  booking public.service_orders;
begin
  -- Every transition locks the shared ride first, then any affected bookings.
  select l.* into ride from public.service_listings l
    join public.service_orders o on o.listing_id = l.id where o.id = booking_id for update of l;
  select * into booking from public.service_orders where id = booking_id for update;
  if actor is null or ride.id is null or booking.id is null then
    raise exception 'Booking tidak ditemukan.';
  end if;
  if actor = ride.provider_id and booking.status = 'pending' and next_status = 'accepted'
      and ride.status = 'active' and ride.scheduled_at > now() then
    if ride.available_capacity < booking.quantity then raise exception 'Kursi tersedia tidak mencukupi.'; end if;
    update public.service_listings set available_capacity = available_capacity - booking.quantity, updated_at = now() where id = ride.id;
  elsif actor = ride.provider_id and ((booking.status = 'pending' and next_status = 'rejected')
      or (booking.status = 'accepted' and next_status = 'completed')) then
    null;
  elsif actor = booking.customer_id and next_status = 'cancelled' and booking.status = 'pending' then
    null;
  elsif actor = booking.customer_id and next_status = 'cancelled' and booking.status = 'accepted'
      and ride.status = 'active' and ride.scheduled_at > now() then
    update public.service_listings set available_capacity = available_capacity + booking.quantity, updated_at = now() where id = ride.id;
  else
    raise exception 'Perubahan status ini tidak tersedia.';
  end if;
  update public.service_orders set status = next_status, updated_at = now() where id = booking.id;
end;
$$;

create function public.close_ride(ride_id uuid, next_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare ride public.service_listings;
begin
  select * into ride from public.service_listings where id = ride_id for update;
  if auth.uid() is null or ride.id is null or ride.status <> 'active' or next_status is null
    or next_status not in ('completed', 'cancelled') or
    (ride.provider_id <> auth.uid() and not (next_status = 'cancelled' and public.is_hub_admin())) then
    raise exception 'Perjalanan tidak dapat diubah.';
  end if;
  update public.service_listings set status = next_status, updated_at = now() where id = ride.id;
  update public.service_orders set status = case when status = 'accepted' then next_status else 'cancelled' end,
    updated_at = now() where listing_id = ride.id and status in ('pending', 'accepted');
end;
$$;

alter function public.update_user_rating() set search_path = '';

create function public.rate_ride(booking_id uuid, stars integer, review_text text)
returns void language plpgsql security definer set search_path = '' as $$
declare driver_id uuid;
begin
  select l.provider_id into driver_id from public.service_orders o
  join public.service_listings l on l.id = o.listing_id
  where o.id = booking_id and o.customer_id = auth.uid() and o.status = 'completed';
  if driver_id is null or stars is null or stars not between 1 and 5 then
    raise exception 'Ulasan ini tidak dapat dikirim.';
  end if;
  perform 1 from public.profiles where id = driver_id for update;
  if exists (select 1 from public.ratings where order_id = booking_id and from_user_id = auth.uid()) then
    raise exception 'Booking ini sudah diulas.';
  end if;
  insert into public.ratings(order_id, from_user_id, to_user_id, rating, review)
  values (booking_id, auth.uid(), driver_id, stars, nullif(left(btrim(review_text), 500), ''));
end;
$$;

create function public.set_report_status(report_id uuid, next_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_hub_admin() or next_status is null or next_status not in ('reviewed', 'resolved', 'dismissed') then
    raise exception 'Akses khusus admin atau status tidak valid.';
  end if;
  update public.reports set status = next_status, moderated_by = auth.uid(), updated_at = now()
  where id = report_id and (status = 'pending' or (status = 'reviewed' and next_status <> 'reviewed'));
  if not found then raise exception 'Status laporan tidak dapat diubah.'; end if;
end;
$$;

revoke execute on function public.my_profile(), public.is_hub_admin(), public.has_ride_booking(uuid),
  public.book_ride(uuid, integer, text, text), public.set_ride_order_status(uuid, text),
  public.close_ride(uuid, text), public.rate_ride(uuid, integer, text), public.set_report_status(uuid, text),
  public.handle_new_user(), public.sync_student_verification(), public.update_user_rating()
  from public, anon, authenticated;

grant execute on function public.is_hub_admin(), public.has_ride_booking(uuid) to anon, authenticated;
grant execute on function public.my_profile(), public.book_ride(uuid, integer, text, text),
  public.set_ride_order_status(uuid, text), public.close_ride(uuid, text), public.rate_ride(uuid, integer, text),
  public.set_report_status(uuid, text) to authenticated;

commit;
