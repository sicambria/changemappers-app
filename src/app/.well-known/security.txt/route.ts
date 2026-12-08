import { NextResponse } from 'next/server';

export const dynamic = 'force-static';

const CONTACT_URL = 'https://changemappers.org/about';
const CANONICAL_URL = 'https://changemappers.org/.well-known/security.txt';
// Static builds stamp Expires once; refresh window matches the rebuild cadence.
const EXPIRES_LEAD_MS = 180 * 24 * 60 * 60 * 1000;

function securityTxtBody(now: Date = new Date()): string {
  return (
    [
      `Canonical: ${CANONICAL_URL}`,
      `Contact: ${CONTACT_URL}`,
      `Expires: ${new Date(now.getTime() + EXPIRES_LEAD_MS).toISOString()}`,
      `Policy: ${CONTACT_URL}`,
      'Preferred-Languages: en, es, hu',
    ].join('\n') + '\n'
  );
}

function securityTxtResponse() {
  return new NextResponse(securityTxtBody(), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
    },
  });
}

export function GET() {
  return securityTxtResponse();
}
export function HEAD() {
  return securityTxtResponse();
}
