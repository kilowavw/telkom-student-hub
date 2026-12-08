import { createBrowserClient } from '@supabase/ssr';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const HUB_CONFIGURED = Boolean(url && key);

export function createClient() {
  return url && key ? createBrowserClient(url, key) : null;
}
