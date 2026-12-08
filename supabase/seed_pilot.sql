-- Run in a staging project or an agreed closed pilot. Use an existing Auth user's UUID.
-- These labeled sample offers are discoverable, including by guests, on that project.
begin;

set local hub.pilot_driver_id = '00000000-0000-0000-0000-000000000000';

do $pilot$
declare
  driver uuid := current_setting('hub.pilot_driver_id')::uuid;
  ride_category uuid;
  pilot_day date := (now() at time zone 'Asia/Jakarta')::date + 1;
  pilot_car constant uuid := '2bd0df80-76fd-4603-96df-0c817f194b37';
  pilot_bike constant uuid := '04d895bf-7b8c-4602-b340-93bc17841401';
begin
  if not exists (select 1 from public.profiles where id = driver) then
    raise exception 'Isi hub.pilot_driver_id dengan UUID akun pengemudi yang sudah terdaftar.';
  end if;
  select id into strict ride_category from public.service_categories where slug = 'ride' and active;
  insert into public.vehicles (id, owner_id, type, brand, model, color, license_plate, capacity)
  values
    (pilot_car, driver, 'Mobil', 'Toyota', 'Avanza', 'Putih', '', 3),
    (pilot_bike, driver, 'Motor', 'Honda', 'Vario', 'Hitam', '', 1)
  on conflict (id) do nothing;
  if (select count(*) from public.vehicles where id in (pilot_car, pilot_bike) and owner_id = driver) <> 2 then
    raise exception 'Data pilot sudah dimiliki akun lain. Gunakan akun pengemudi yang sama.';
  end if;

  insert into public.service_listings (
    id, provider_id, category_id, vehicle_id, title, description, origin, destination,
    origin_lat, origin_lng, destination_lat, destination_lng, scheduled_at,
    price, capacity, available_capacity, passenger_preference, is_sample
  )
  values
    ('23492d75-4954-40de-8eb2-f21b41585176', driver, ride_category, pilot_car,
      'Sukabirus ke kampus', 'Contoh pilot. Tunggu di tepi Jalan Sukabirus.', 'Jalan Sukabirus', 'Gerbang 3 Telkom University',
      -6.9727711, 107.6339247, -6.9739614, 107.6326403, (pilot_day + time '08:30') at time zone 'Asia/Jakarta', 5000, 3, 3, 'any', true),
    ('ceb7ff40-ee12-4ebf-9421-b787153319c5', driver, ride_category, pilot_bike,
      'Kampus ke Transmart Buahbatu', 'Contoh pilot untuk menguji filter gender.', 'Gerbang 3 Telkom University', 'Transmart Buahbatu',
      -6.9739614, 107.6326403, -6.9672094, 107.6376602, (pilot_day + time '11:30') at time zone 'Asia/Jakarta', 8000, 1, 1, 'female', true),
    ('cfed493b-c489-480e-9693-8dea2471cb21', driver, ride_category, pilot_car,
      'Transmart Buahbatu ke kampus', 'Contoh pilot untuk pencarian dari luar kampus.', 'Transmart Buahbatu', 'Gerbang 3 Telkom University',
      -6.9672094, 107.6376602, -6.9739614, 107.6326403, (pilot_day + time '15:30') at time zone 'Asia/Jakarta', 8000, 3, 3, 'any', true)
  on conflict (id) do nothing;
end;
$pilot$;

commit;
