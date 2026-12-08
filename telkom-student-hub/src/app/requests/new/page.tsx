import { RequestForm } from '@/components/rides/request-form';
import { exactPlace } from '@/lib/map-places';

export default async function NewRequestPage({ searchParams }: {
  searchParams: Promise<{ origin?: string; destination?: string }>;
}) {
  const params = await searchParams;
  const origin = typeof params.origin === 'string' ? exactPlace(params.origin)?.label : undefined;
  const destination = typeof params.destination === 'string' ? exactPlace(params.destination)?.label : undefined;
  return <RequestForm initialOrigin={origin} initialDestination={destination} />;
}
