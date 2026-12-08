import { NextResponse } from 'next/server';
import { getSiteOrigin } from '@/lib/site-url';

// AUDIT-20260628-005: anchor the redirect host to the trusted canonical origin,
// not request.url (which derives from the client-controllable Host header).
export async function GET() {
  return NextResponse.redirect(new URL('/api/gdpr/export', getSiteOrigin()), 307);
}
