-- Run against a disposable Preview or local database after all migrations.
-- Fixtures stay inside the transaction and are rolled back at the end.
begin;

do $tests$
declare
  driver uuid := gen_random_uuid();
  passenger uuid := gen_random_uuid();
  second_passenger uuid := gen_random_uuid();
  moderator uuid := gen_random_uuid();
  vehicle uuid;
  ride uuid;
  first_booking uuid;
  second_booking uuid;
  incident uuid;
  booking_incident uuid;
  driver_incident uuid;
begin
  insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data) values
    (driver, driver::text || '@student.telkomuniversity.ac.id', now(), '{"display_name":"Driver fixture"}'),
    (passenger, passenger::text || '@example.invalid', now(), '{}'),
    (second_passenger, second_passenger::text || '@example.invalid', now(), '{}'),
    (moderator, moderator::text || '@example.invalid', now(), '{}');
  update public.profiles set is_admin = true where id = moderator;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', driver::text, true);
  assert (select student_verified from public.my_profile()), 'Confirmed campus account must be verified';

  begin
    update public.profiles set is_admin = true where id = driver;
    raise exception 'An ordinary user escalated their role';
  exception when insufficient_privilege then null;
  end;

  insert into public.vehicles(owner_id, type, brand, model, color, license_plate, capacity)
  values (driver, 'Motor', 'Honda', 'Vario', 'Hitam', '', 1) returning id into vehicle;
  insert into public.service_listings(provider_id, category_id, vehicle_id, title, origin, destination,
    scheduled_at, price, capacity, available_capacity, origin_lat, origin_lng, destination_lat, destination_lng)
  values (driver, (select id from public.service_categories where slug = 'ride'), vehicle,
    'Fixture ride', 'Sukabirus', 'Telkom University', now() + interval '1 day', 5000, 1, 1,
    -6.9727711, 107.6339247, -6.9739614, 107.6326403) returning id into ride;

  perform set_config('request.jwt.claim.sub', passenger::text, true);
  first_booking := public.book_ride_with_pickup(ride, 1, 'Tunggu di gerbang', 'female', 'Gerbang samping', -6.9734, 107.6262);
  begin
    perform public.book_ride(ride, 1, '', null);
    raise exception 'Duplicate booking was allowed';
  exception when raise_exception then
    if sqlerrm not like '%booking aktif%' then raise; end if;
  end;
  begin
    assert (select pickup_label from public.service_orders where id = first_booking) = 'Gerbang samping', 'Driver must see the shared pickup';
  assert (select pickup_lat from public.service_orders where id = first_booking) = -6.9734, 'Shared pickup coordinates must match';
  perform public.set_ride_order_status(first_booking, 'accepted');
  perform public.confirm_pickup_presence(first_booking);
  perform public.share_booking_location(first_booking, -6.9732, 107.6267);
  perform set_config('request.jwt.claim.sub', second_passenger::text, true);
  assert (select count(*) from public.read_booking_locations(first_booking)) = 0, 'Unrelated user can read live location';
  perform set_config('request.jwt.claim.sub', driver::text, true);
    raise exception 'Passenger accepted their own booking';
  exception when raise_exception then
    if sqlerrm not like '%tidak tersedia%' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub', second_passenger::text, true);
  assert (select count(*) from public.service_orders where id = first_booking) = 0, 'Unrelated user can read a booking';
  second_booking := public.book_ride_with_pickup(ride, 1, '', null, 'Titik temu kampus', -6.9748, 107.6301);

  perform set_config('request.jwt.claim.sub', driver::text, true);
  assert (select passenger_gender from public.service_orders where id = first_booking) = 'female',
    'Driver must see the optional booking value';
  assert (select pickup_label from public.service_orders where id = first_booking) = 'Gerbang samping', 'Driver must see the shared pickup';
  assert (select pickup_lat from public.service_orders where id = first_booking) = -6.9734, 'Shared pickup coordinates must match';
  perform public.set_ride_order_status(first_booking, 'accepted');
  perform public.confirm_pickup_presence(first_booking);
  perform public.share_booking_location(first_booking, -6.9732, 107.6267);
  perform set_config('request.jwt.claim.sub', second_passenger::text, true);
  assert (select count(*) from public.read_booking_locations(first_booking)) = 0, 'Unrelated user can read live location';
  perform set_config('request.jwt.claim.sub', driver::text, true);
  begin
    perform public.set_ride_order_status(second_booking, 'accepted');
    raise exception 'Overbooking was allowed';
  exception when raise_exception then
    if sqlerrm not like '%tidak mencukupi%' then raise; end if;
  end;
  assert (select available_capacity from public.service_listings where id = ride) = 0, 'Seat was not consumed';

  perform set_config('request.jwt.claim.sub', passenger::text, true);
  assert (select driver_arrived_at is not null from public.service_orders where id = first_booking), 'Arrival not visible to passenger';
  assert (select lat from public.read_booking_locations(first_booking) where role = 'driver') = -6.9732, 'Driver position was not shared';
  perform public.confirm_pickup_presence(first_booking);
  perform public.set_ride_order_status(first_booking, 'cancelled');
  assert (select count(*) from public.read_booking_locations(first_booking)) = 0, 'Location was not hidden after cancellation';
  assert (select available_capacity from public.service_listings where id = ride) = 1, 'Seat was not returned';
  insert into public.reports(reporter_id, listing_id, reason) values (passenger, ride, 'Informasi palsu')
    returning id into incident;
  booking_incident := public.report_ride_order(first_booking, 'Perilaku tidak sesuai', 'Koordinasi jemput');
  assert public.report_ride_order(first_booking, 'Perilaku tidak sesuai', 'Percobaan ulang') = booking_incident, 'Retry created a duplicate incident';
  assert exists(select 1 from public.reports where id = booking_incident and reported_user_id = driver and listing_id = ride
    and order_id = first_booking and status = 'pending' and description = 'Koordinasi jemput'), 'Report does not identify the booked ride and driver';
  begin
    perform public.set_report_status(incident, 'resolved');
    raise exception 'Non-admin user resolved a report';
  exception when raise_exception then
    if sqlerrm not like '%Akses khusus admin%' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub', second_passenger::text, true);
  assert not exists(select 1 from public.reports where order_id = first_booking), 'Unrelated passenger can read an incident';
  begin
    perform public.report_ride_order(first_booking, 'Informasi palsu', 'Pesanan pengguna lain');
    raise exception 'A stranger reported another passenger''s booking';
  exception when raise_exception then
    if sqlerrm not like '%Hanya peserta pesanan%' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub', driver::text, true);
  assert not exists(select 1 from public.reports where id = booking_incident), 'Reported driver can read the passenger complaint';
  driver_incident := public.report_ride_order(first_booking, 'Informasi palsu', null);
  assert exists(select 1 from public.reports where id = driver_incident and reported_user_id = passenger and order_id = first_booking),
    'Driver report does not point to the passenger';
  perform public.set_ride_order_status(second_booking, 'accepted');
  begin
    perform public.rate_ride(second_booking, 4, 'Perjalanan belum selesai');
    raise exception 'Driver reviewed an unfinished ride';
  exception when raise_exception then
    if sqlerrm not like '%Ulasan ini tidak dapat dikirim%' then raise; end if;
  end;
  perform public.close_ride(ride, 'completed');
  perform set_config('request.jwt.claim.sub', second_passenger::text, true);
  perform public.rate_ride(second_booking, 4, 'Baik');
  begin
    perform public.rate_ride(second_booking, 5, 'Duplikat');
    raise exception 'Duplicate rating was allowed';
  exception when raise_exception then
    if sqlerrm not like '%sudah diulas%' then raise; end if;
  end;
  assert (select rating_average from public.profiles where id = driver) = 4.0, 'Rating was not recalculated';
  perform set_config('request.jwt.claim.sub', driver::text, true);
  assert not exists(select 1 from public.ratings where order_id = second_booking), 'Passenger review marked the driver as reviewed';
  perform public.rate_ride(second_booking, 3, 'Mudah mengatur jemputan');
  assert (select count(*) from public.ratings where order_id = second_booking) = 1, 'Driver cannot read their own submitted review';
  begin
    perform public.rate_ride(second_booking, 5, 'Duplikat pengemudi');
    raise exception 'Duplicate driver review was allowed';
  exception when raise_exception then
    if sqlerrm not like '%sudah diulas%' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', second_passenger::text, true);
  assert (select passenger_rating_average from public.my_profile()) = 3.0, 'Passenger review is missing from the passenger profile';
  assert (select passenger_rating_count from public.my_profile()) = 1, 'Passenger count is incorrect';
  assert (select rating_count from public.my_profile()) = 0, 'A passenger rating changed the driver aggregate';
  assert (select count(*) from public.ratings where order_id = second_booking) = 1, 'Passenger review state includes the driver review';
  perform set_config('request.jwt.claim.sub', passenger::text, true);
  assert not exists(select 1 from public.ratings where order_id = second_booking), 'Unrelated user can read review status';
  begin
    perform public.rate_ride(second_booking, 1, 'Pesanan pengguna lain');
    raise exception 'Unrelated user wrote a review';
  exception when raise_exception then
    if sqlerrm not like '%Ulasan ini tidak dapat dikirim%' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub', moderator::text, true);
  perform public.set_report_status(incident, 'reviewed');
  perform public.set_report_status(incident, 'resolved');
  assert (select moderated_by from public.reports where id = incident) = moderator, 'Moderator was not recorded';
  assert (select count(*) from public.reports where order_id = first_booking) = 2, 'Moderation cannot see both booking reports';
  perform public.set_report_status(booking_incident, 'reviewed');
  perform public.set_report_status(booking_incident, 'resolved');
  perform set_config('request.jwt.claim.sub', passenger::text, true);
  assert (select status from public.reports where id = booking_incident) = 'resolved', 'Reporter cannot see the resolution';
  assert not exists(select 1 from public.reports where id = driver_incident), 'Passenger can read driver complaint';

  reset role;
  delete from public.ratings where order_id = second_booking and from_user_id = driver;
  assert (select passenger_rating_count from public.profiles where id = second_passenger) = 0, 'Passenger aggregate did not clear when a review was removed';
  assert (select rating_count from public.profiles where id = driver) = 1, 'Removing a passenger review changed the driver aggregate';
  set local role anon;
  perform set_config('request.jwt.claim.sub', '', true);
  assert (select count(*) from public.service_listings where id = ride) = 0, 'Completed ride is visible to guests';
  begin
    perform phone from public.profiles where id = driver;
    raise exception 'Phone is publicly readable';
  exception when insufficient_privilege then null;
  end;
  reset role;
end;
$tests$;

rollback;
