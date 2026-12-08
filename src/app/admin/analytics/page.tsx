import prisma from '@/lib/prisma';
import { AnalyticsResetClient } from '@/components/features/admin/AnalyticsResetClient';

// Admin access is enforced by src/app/admin/layout.tsx; this page just reads the current
// page-visit analytics counts so the admin can see what the destructive reset will purge.
export default async function AdminAnalyticsPage() {
  const [log, daily, weekly, monthly] = await Promise.all([
    prisma.pageVisitLog.count(),
    prisma.pageVisitDaily.count(),
    prisma.pageVisitWeekly.count(),
    prisma.pageVisitMonthly.count(),
  ]);

  return <AnalyticsResetClient initialCounts={{ log, daily, weekly, monthly }} />;
}
