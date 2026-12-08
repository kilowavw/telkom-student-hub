const BOOKING = /^\/bookings\/[a-z0-9-]{1,80}$/i;
const OFFER = /^\/rides\/[a-z0-9-]{1,80}\?book=1(?:&resume=[a-f0-9]{32})?$/i;
const REQUEST_DRAFT = /^\/requests\/new\?(?:origin|destination)=[a-z0-9+%.-]{1,160}(?:&destination=[a-z0-9+%.-]{1,160})?$/i;

export const LOGIN_RETURN_COOKIE = 'hub_after_login';

export function safeReturnPath(value: string | null | undefined) {
  if (value && (value === '/search' || value === '/rides/create' || value === '/requests' || value === '/requests/new' || value === '/activity' || value === '/activity?tab=driver' || BOOKING.test(value) || OFFER.test(value) || REQUEST_DRAFT.test(value))) {
    return value;
  }
  return '/';
}
