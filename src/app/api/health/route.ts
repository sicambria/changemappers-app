import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { HEALTH_PROBE_STATEMENT_TIMEOUT_MS, withProbeDeadline, withStatementTimeout } from '@/lib/health-probe';
import { reportError } from '@/lib/observability/report-error';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await withProbeDeadline(
      withStatementTimeout(prisma, HEALTH_PROBE_STATEMENT_TIMEOUT_MS, (tx) => tx.$queryRaw`SELECT 1`),
    );
    return NextResponse.json({ status: 'ok' }, { status: 200 });
  } catch (error) {
    reportError(error, { scope: 'api:health', msg: 'Healthcheck DB error' });
    return NextResponse.json({ status: 'error' }, { status: 503 });
  }
}
