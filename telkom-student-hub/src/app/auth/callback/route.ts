import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { LOGIN_RETURN_COOKIE, safeReturnPath } from '@/lib/auth-return';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const flowId = request.nextUrl.searchParams.get('sb_flow_id');
  const supabase = await createClient();
  const saved = request.cookies.get(LOGIN_RETURN_COOKIE)?.value;
  let destination = '/login?error=callback';
  if (code && supabase) {
    const { error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (!error) destination = safeReturnPath(saved);
  }
  const response = new NextResponse(null, { status: 303, headers: { Location: destination, 'Cache-Control': 'no-store' } });
  response.cookies.delete(LOGIN_RETURN_COOKIE);
  return response;
}
