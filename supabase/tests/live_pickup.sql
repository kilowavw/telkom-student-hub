-- SQL smoke test for nearby search, driver inbox, and location sharing; all fixtures roll back.
begin;

do $live$
declare
  driver uuid := gen_random_uuid();
  rider uuid := gen_random_uuid();
  stranger uuid := gen_random_uuid();
  vehicle uuid;
  category uuid;
  pickup_ride uuid;
  far_ride uuid;
  booking uuid;
  old_session uuid := gen_random_uuid();
  new_session uuid := gen_random_uuid();
begin
  insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data) values
    (driver, driver::text || '@example.invalid', now(), '{}'),
    (rider, rider::text || '@example.invalid', now(), '{}'),
    (stranger, stranger::text || '@example.invalid', now(), '{}');

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', driver::text, true);
  select id into strict category from public.service_categories where slug = 'ride';
  insert into public.vehicles(owner_id,type,brand,model,color,license_plate,capacity)
    values (driver,'Motor','Honda','Vario','','',1) returning id into vehicle;

  begin
    insert into public.service_listings(provider_id,category_id,vehicle_id,title,origin,destination,scheduled_at,price,capacity,available_capacity)
      values (driver,category,vehicle,'No pins','A','B',now()+interval '1 hour',5000,1,1);
    raise exception 'Ride without pins was published';
  exception when insufficient_privilege then null;
  end;
  insert into public.service_listings(provider_id,category_id,vehicle_id,title,origin,destination,scheduled_at,price,capacity,available_capacity,
    origin_lat,origin_lng,destination_lat,destination_lng,passenger_preference)
    values (driver,category,vehicle,'Near fixture','A','B',now()+interval '1 hour',5000,1,1,
      -6.9739614,107.6326403,-6.9672094,107.6376602,'female') returning id into pickup_ride;
  insert into public.service_listings(provider_id,category_id,vehicle_id,title,origin,destination,scheduled_at,price,capacity,available_capacity,
    origin_lat,origin_lng,destination_lat,destination_lng,passenger_preference)
    values (driver,category,vehicle,'Far fixture','C','D',now()+interval '1 hour',5000,1,1,
      -6.91,107.64,-6.9672094,107.6376602,'any') returning id into far_ride;

  reset role;
  set local role anon;
  perform set_config('request.jwt.claim.sub', '', true);
  assert exists(select 1 from public.nearby_rides(-6.974,107.632,1000) where id = pickup_ride), 'Near fixture is missing';
  assert not exists(select 1 from public.nearby_rides(-6.974,107.632,1000) where id = far_ride), 'Far fixture ignored radius';
  assert exists(select 1 from public.nearby_rides(-6.974,107.632,10000) where id = far_ride), 'Far fixture missing with broader radius';

  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', rider::text, true);
  begin
    perform public.book_ride_with_pickup(pickup_ride,1,'','male','Personal pickup',-6.97402,107.63266);
    raise exception 'Incompatible passenger gender was accepted';
  exception when raise_exception then
    if sqlerrm not like '%belum sesuai preferensi%' then raise; end if;
  end;
  booking := public.book_ride_with_pickup(pickup_ride,1,'','female','Personal pickup',-6.97402,107.63266);
  assert (select pickup_lat from public.service_orders where id = booking) = -6.97402, 'GPS pin was not preserved';

  perform set_config('request.jwt.claim.sub', driver::text, true);
  assert exists(select 1 from public.service_orders where id = booking and provider_id = driver and status = 'pending'), 'Driver inbox cannot read the assigned request';
  perform public.set_ride_order_status(booking,'accepted');
  begin
    perform public.start_booked_ride(booking);
    raise exception 'Driver started before arriving';
  exception when raise_exception then
    if sqlerrm not like '%mengonfirmasi tiba%' then raise; end if;
  end;
  perform public.share_booking_location(booking,-6.973,107.633);
  assert (select driver_en_route_at is not null from public.service_orders where id = booking), 'Driver never entered pickup journey';

  perform set_config('request.jwt.claim.sub', stranger::text, true);
  assert not exists(select 1 from public.service_orders where id = booking and provider_id = driver), 'Stranger can read driver inbox';
  assert not exists(select 1 from public.booking_locations where booking_id = booking), 'Stranger can read live coordinates';
  begin
    perform public.share_booking_location(booking,-6.972,107.633);
    raise exception 'Stranger can write live coordinates';
  exception when raise_exception then
    if sqlerrm not like '%pesanan diterima%' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub', rider::text, true);
  assert (select lat from public.read_booking_locations(booking) where role = 'driver') = -6.973, 'Rider cannot read driver location';
  assert exists(select 1 from public.booking_locations where booking_id = booking and is_sharing), 'RLS rejects the rider realtime record';
  perform public.confirm_pickup_presence(booking);
  perform set_config('request.jwt.claim.sub', driver::text, true);
  perform public.confirm_pickup_presence(booking);
  perform public.start_booked_ride(booking);
  assert (select ride_started_at is not null from public.service_orders where id = booking), 'Ride did not transition to in progress';
  perform public.share_booking_location(booking,null,null);
  perform set_config('request.jwt.claim.sub', rider::text, true);
  assert not exists(select 1 from public.read_booking_locations(booking)), 'Stopped marker still visible';
  assert exists(select 1 from public.booking_locations where booking_id = booking and not is_sharing and lat=0 and lng=0), 'No private revocation event possible';
  perform set_config('request.jwt.claim.sub', driver::text, true);
  assert public.share_booking_location(booking,-6.972,107.633,old_session), 'New location session did not start';
  perform public.share_booking_location(booking,null,null,old_session);
  assert not public.share_booking_location(booking,-6.972,107.633,old_session), 'Late sample restarted a stopped session';
  assert public.share_booking_location(booking,-6.9718,107.6334,new_session), 'Explicit restart did not replace the stopped session';
  perform public.share_booking_location(booking,null,null,old_session);
  perform public.share_booking_location(booking,null,null);
  perform set_config('request.jwt.claim.sub', rider::text, true);
  assert (select lat from public.read_booking_locations(booking) where role = 'driver') = -6.9718, 'Old stop cleared an active new session';
  perform set_config('request.jwt.claim.sub', driver::text, true);
  perform public.set_ride_order_status(booking,'completed');
  reset role;
  assert not exists(select 1 from public.booking_locations where booking_id = booking), 'Coordinates remain after trip completion';
end;
$live$;

rollback;
