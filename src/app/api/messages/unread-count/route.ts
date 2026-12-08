import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import prisma from '@/lib/prisma';
import { verifyAccessToken, isAccessTokenRevoked } from '@/lib/auth';
import { reportError } from '@/lib/observability/report-error';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const cookieStore = await cookies();
        const token = cookieStore.get('accessToken')?.value;

        if (!token) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const payload = verifyAccessToken(token);
        if (!payload?.userId) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        // Revocation-awareness (Wave4b-A): a token minted before
        // tokenInvalidatedAt (logout / password change / suspension) must not
        // keep authorizing this endpoint for the token TTL.
        if (await isAccessTokenRevoked(payload)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const count = await prisma.message.count({
            where: {
                receiverId: payload.userId,
                isRead: false,
            },
        });

        return NextResponse.json({ count });
    } catch (error) {
        reportError(error, { scope: 'api:unread-count', msg: 'Unread count error' });
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
