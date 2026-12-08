begin;

-- A participant filter lets Realtime send each signed-in driver only their own orders.
alter table public.service_orders add column provider_id uuid;
update public.service_orders o set provider_id = l.provider_id
from public.service_listings l where o.listing_id = l.id;
alter table public.service_orders alter column provider_id set not null;

alter table public.service_listings add constraint service_listings_id_provider_key unique (id, provider_id);
alter table public.service_orders add constraint service_orders_listing_provider_fkey
  foreign key (listing_id, provider_id) references public.service_listings (id, provider_id)
  on delete cascade on update cascade;

create function public.set_order_provider() returns trigger
language plpgsql set search_path = '' as $$
begin
  select l.provider_id into new.provider_id from public.service_listings l where l.id = new.listing_id;
  return new;
end;
$$;

create trigger on_order_set_provider before insert or update of listing_id on public.service_orders
for each row execute function public.set_order_provider();
revoke execute on function public.set_order_provider() from public, anon, authenticated;

create index idx_ride_orders_provider_created on public.service_orders (provider_id, created_at desc);
create index idx_ride_orders_provider_pending on public.service_orders (provider_id) where status = 'pending';

notify pgrst, 'reload schema';

commit;
