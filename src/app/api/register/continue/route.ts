import { NextRequest, NextResponse } from 'next/server';
import { shouldUseSecureAuthCookies } from '@/lib/auth-cookie-policy';
import { resolveAuthLanguage } from '@/lib/auth-localization';
import { setLanguageCookie, withLanguage } from '@/lib/registration-confirmation-page';
import { buildTrustedRedirectUrl } from '@/lib/security-utils';

function getRequestedLanguage(request: NextRequest) {
  return resolveAuthLanguage(
    request.nextUrl.searchParams.get('lang') ??
    request.cookies.get('cm_ui_language')?.value,
  );
}

// AUDIT-20260628-004: anchor the redirect to the trusted canonical origin
// (NEXT_PUBLIC_APP_URL via getSiteOrigin), never the client-controllable
// x-forwarded-host / Host header (open-redirect vector).
function redirectToRegister(path: string, language: string) {
  const response = NextResponse.redirect(buildTrustedRedirectUrl(withLanguage(path, language)));
  setLanguageCookie(response, language, shouldUseSecureAuthCookies());
  return response;
}

export function GET(request: NextRequest) {
  const language = getRequestedLanguage(request);
  const hasContinuationCookie = Boolean(request.cookies.get('lean_reg_uid')?.value);

  if (hasContinuationCookie) {
    return redirectToRegister('/register?step=3', language);
  }

  return redirectToRegister('/register?step=3&continuation=cookie-missing', language);
}
