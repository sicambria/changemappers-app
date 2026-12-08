import { NextRequest, NextResponse } from 'next/server';
import { revokeAuthTokens } from '@/lib/auth';
import { reportError } from '@/lib/observability/report-error';

/**
 * POST /api/auth/logout
 *
 * Uses a route response for the browser-facing cookie boundary.  Unlike a
 * Server Action rerender, this response owns the Set-Cookie headers directly,
 * so the client does not report a signed-out UI state before its shared
 * browser-context credentials have been removed.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const accessToken = request.cookies.get('accessToken')?.value;
  const refreshToken = request.cookies.get('refreshToken')?.value;

  try {
    await revokeAuthTokens(refreshToken, accessToken);
  } catch (error) {
    // Best-effort revocation: credential removal below must still complete.
    reportError(error, { scope: 'api:auth-logout', msg: 'logout route token revocation error' });
  }

  const response = NextResponse.json({ success: true });
  response.cookies.delete('accessToken');
  response.cookies.delete('refreshToken');
  return response;
}
