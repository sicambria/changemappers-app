/**
 * GET /api/auth/reset-password?token=xxx
 * Verifies a password reset token and redirects to the reset password form.
 */

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { hashRefreshToken } from '@/lib/auth';
import { isPendingRegistrationAccount } from '@/lib/registration-completion';
import { reportError } from '@/lib/observability/report-error';
import { shouldUseSecureAuthCookies } from '@/lib/auth-cookie-policy';
import { buildTrustedRedirectUrl } from '@/lib/security-utils';

// AUDIT-20260627-005: anchor the redirect base to the trusted canonical origin
// (NEXT_PUBLIC_APP_URL) rather than the attacker-controllable x-forwarded-host /
// Host headers, closing the open-redirect vector on this reset-link click target.
function resetRedirect(search: string): NextResponse {
  return NextResponse.redirect(buildTrustedRedirectUrl(`/reset-password${search}`));
}

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token');

  if (!token || token.length < 64) {
    return resetRedirect('?error=reset_invalid');
  }

  try {
    // SEC-H4: tokens stored as SHA-256 hashes; hash before lookup
    const tokenHash = hashRefreshToken(token);
    const user = await prisma.user.findUnique({
      where: { resetToken: tokenHash },
      select: { id: true, name: true, passwordHash: true, isRegistrationPending: true, resetTokenExpiry: true, resetTokenClaimedAt: true },
    });

    if (!user) {
      return resetRedirect('?error=reset_invalid');
    }

    if (isPendingRegistrationAccount(user)) {
      await prisma.user.update({
        where: { id: user.id },
        data: { resetToken: null, resetTokenExpiry: null, resetTokenClaimedAt: null },
      });
      return resetRedirect('?error=reset_invalid');
    }

    if (!user.resetTokenExpiry || user.resetTokenExpiry < new Date()) {
      await prisma.user.update({
        where: { id: user.id },
        data: { resetToken: null, resetTokenExpiry: null, resetTokenClaimedAt: null },
      });
      return resetRedirect('?error=reset_expired');
    }

    if (user.resetTokenClaimedAt) {
      return resetRedirect('?error=reset_invalid');
    }

    const claimed = await prisma.user.updateMany({
      where: { id: user.id, resetToken: tokenHash, resetTokenExpiry: { gt: new Date() }, resetTokenClaimedAt: null },
      data: { resetTokenClaimedAt: new Date() },
    });

    if (claimed.count !== 1) {
      return resetRedirect('?error=reset_invalid');
    }

    const response = resetRedirect('?ready=1');
    response.cookies.set('resetToken', token, {
      httpOnly: true,
      secure: shouldUseSecureAuthCookies(),
      sameSite: 'lax',
      maxAge: 60 * 60,
      path: '/',
    });
    return response;
  } catch (err) {
    reportError(err, { scope: 'api:reset-password', msg: 'Password reset unexpected error' });
    return resetRedirect('?error=reset_server');
  }
}
