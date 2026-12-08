begin;

create index idx_booking_reports_by_reporter
  on public.reports (order_id, reporter_id, created_at desc) where order_id is not null;

create function public.report_ride_order(booking_id uuid, report_reason text, report_description text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  booking public.service_orders;
  recipient uuid;
  receipt uuid;
begin
  if actor is null then raise exception 'Masuk untuk mengirim laporan.'; end if;
  if report_reason is null or report_reason not in (
    'Perilaku tidak sesuai', 'Informasi palsu', 'Penipuan', 'Pelecehan', 'Pengemudi berbahaya', 'Lainnya'
  ) then raise exception 'Pilih alasan laporan yang tersedia.'; end if;
  if char_length(coalesce(report_description, '')) > 1000 then raise exception 'Rincian laporan maksimal 1.000 karakter.'; end if;

  select o.* into booking from public.service_orders o
  where o.id = booking_id and actor in (o.customer_id, o.provider_id)
  for update;
  if not found then raise exception 'Hanya peserta pesanan ini yang bisa melaporkannya.'; end if;

  -- A retry or a double tap should return the existing open receipt.
  select r.id into receipt from public.reports r where r.order_id = booking.id and r.reporter_id = actor
    and r.status in ('pending', 'reviewed') order by r.created_at desc nulls last, r.id limit 1;
  if found then return receipt; end if;

  recipient := case when actor = booking.customer_id then booking.provider_id else booking.customer_id end;
  insert into public.reports (reporter_id, reported_user_id, listing_id, order_id, reason, description)
  values (actor, recipient, booking.listing_id, booking.id, report_reason, nullif(btrim(report_description), ''))
  returning id into receipt;
  return receipt;
end;
$$;

revoke execute on function public.report_ride_order(uuid, text, text) from public, anon, authenticated;
grant execute on function public.report_ride_order(uuid, text, text) to authenticated;
notify pgrst, 'reload schema';

commit;
