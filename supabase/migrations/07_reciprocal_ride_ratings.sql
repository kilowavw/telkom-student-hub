begin;

alter table public.profiles
  add column passenger_rating_average numeric(3, 2) not null default 5.00,
  add column passenger_rating_count integer not null default 0;

-- Existing ride reviews were submitted by passengers for their drivers.
alter table public.ratings add column rated_as text not null default 'driver'
  check (rated_as in ('driver', 'passenger'));
create index idx_ratings_recipient_role on public.ratings (to_user_id, rated_as);
create index idx_ratings_order_reviewer on public.ratings (order_id, from_user_id);

drop policy "Ratings are viewable by everyone" on public.ratings;
create policy "Read your own submitted ratings" on public.ratings
  for select to authenticated using (from_user_id = auth.uid());

create or replace function public.update_user_rating() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  recipient uuid := case when tg_op = 'DELETE' then old.to_user_id else new.to_user_id end;
  target_role text := case when tg_op = 'DELETE' then old.rated_as else new.rated_as end;
  average numeric;
  total integer;
begin
  perform 1 from public.profiles where id = recipient for update;
  if not found then return null; end if;

  select coalesce(round(avg(r.rating), 2), 5.00), count(*) into average, total
  from public.ratings r where r.to_user_id = recipient and r.rated_as = target_role;

  if target_role = 'driver' then
    update public.profiles set rating_average = average, rating_count = total where id = recipient;
  else
    update public.profiles set passenger_rating_average = average, passenger_rating_count = total where id = recipient;
  end if;
  return null;
end;
$$;

create trigger on_rating_deleted after delete on public.ratings
for each row execute function public.update_user_rating();

create or replace function public.rate_ride(booking_id uuid, stars integer, review_text text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  booking public.service_orders;
  recipient uuid;
  target_role text;
begin
  select o.* into booking from public.service_orders o
  where o.id = booking_id and o.status = 'completed' and o.customer_id <> o.provider_id
    and actor in (o.customer_id, o.provider_id);
  if not found or stars is null or stars not between 1 and 5 then
    raise exception 'Ulasan ini tidak dapat dikirim.';
  end if;

  recipient := case when actor = booking.customer_id then booking.provider_id else booking.customer_id end;
  target_role := case when actor = booking.customer_id then 'driver' else 'passenger' end;
  perform 1 from public.profiles where id = recipient for update;
  if exists (select 1 from public.ratings where order_id = booking_id and from_user_id = actor) then
    raise exception 'Booking ini sudah diulas.';
  end if;

  insert into public.ratings(order_id, from_user_id, to_user_id, rated_as, rating, review)
  values (booking.id, actor, recipient, target_role, stars, nullif(left(btrim(review_text), 500), ''));
end;
$$;

notify pgrst, 'reload schema';

commit;
