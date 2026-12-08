'use server';

import { logActionError } from '@/lib/action-logger';
import { localizeActionMessage, localizeActionZodError } from '@/lib/action-result-i18n';
import { z } from 'zod';
import prisma, { CampaignStatus, InviteStatus, ProfileType } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-current-user';
import { createAuditLog } from '@/lib/audit';
import { getWeekExpirationDate, generateInviteCode } from '@/lib/invite-utils';
import { deriveCampaignStats, type CampaignStats } from '@/lib/campaign-stats';
import { revalidatePath } from 'next/cache';

const createSchema = z.object({
  name: z.string().trim().min(2, 'admin.campaigns.validation.nameMin').max(120, 'admin.campaigns.validation.nameMax'),
  description: z.string().trim().max(2000, 'admin.campaigns.validation.descriptionMax').optional(),
  targetProfileType: z.enum(ProfileType).optional(),
  status: z.enum(CampaignStatus).optional(),
  startsAt: z.coerce.date().optional(),
  endsAt: z.coerce.date().optional(),
});

const attachSchema = z.object({
  campaignId: z.string().min(1),
  inviteIds: z.array(z.string().min(1)).min(1, 'admin.campaigns.validation.inviteRequired').max(200),
});

const generateSchema = z.object({
  campaignId: z.string().min(1),
  count: z.number().int().min(1, 'admin.campaigns.validation.countMin').max(100, 'admin.campaigns.validation.countMax'),
  profileType: z.enum(ProfileType),
});

type AdminResult<T> = { success: true; data: T } | { success: false; error: string };

async function requireAdmin() {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) return null;
  return auth.data;
}

export interface CampaignSummary {
  id: string;
  name: string;
  description: string | null;
  status: CampaignStatus;
  targetProfileType: ProfileType | null;
  startsAt: Date | null;
  endsAt: Date | null;
  createdAt: Date;
  inviteCount: number;
}

export async function adminCreateCampaignAction(
  data: z.infer<typeof createSchema>,
): Promise<AdminResult<{ id: string; name: string }>> {
  const actor = await requireAdmin();
  if (!actor) return { success: false, error: await localizeActionMessage('common.adminRequired') };

  try {
    const validated = createSchema.parse(data);
    const campaign = await prisma.campaign.create({
      data: {
        name: validated.name,
        description: validated.description || null,
        targetProfileType: validated.targetProfileType ?? null,
        status: validated.status ?? CampaignStatus.DRAFT,
        startsAt: validated.startsAt ?? null,
        endsAt: validated.endsAt ?? null,
        createdById: actor.id,
      },
      select: { id: true, name: true },
    });

    await createAuditLog({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Campaign',
      entityId: campaign.id,
      newState: { name: campaign.name, status: validated.status ?? CampaignStatus.DRAFT },
    });
    revalidatePath('/admin/campaigns');
    return { success: true, data: campaign };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { success: false, error: await localizeActionZodError(error, 'common.invalidData') };
    }
    logActionError('[admin/campaigns] Create failed', error);
    return { success: false, error: await localizeActionMessage('admin.campaigns.createFailed') };
  }
}

export async function adminListCampaignsAction(): Promise<AdminResult<CampaignSummary[]>> {
  const actor = await requireAdmin();
  if (!actor) return { success: false, error: await localizeActionMessage('common.adminRequired') };

  try {
    const campaigns = await prisma.campaign.findMany({
      take: 200,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        description: true,
        status: true,
        targetProfileType: true,
        startsAt: true,
        endsAt: true,
        createdAt: true,
        _count: { select: { invites: true } },
      },
    });

    const data: CampaignSummary[] = campaigns.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      status: c.status,
      targetProfileType: c.targetProfileType,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      createdAt: c.createdAt,
      inviteCount: c._count.invites,
    }));
    return { success: true, data };
  } catch (error) {
    logActionError('[admin/campaigns] List failed', error);
    return { success: false, error: await localizeActionMessage('admin.campaigns.listFailed') };
  }
}

export async function adminGetCampaignStatsAction(
  campaignId: string,
): Promise<AdminResult<CampaignStats>> {
  const actor = await requireAdmin();
  if (!actor) return { success: false, error: await localizeActionMessage('common.adminRequired') };

  try {
    const groups = await prisma.invite.groupBy({
      by: ['status'],
      where: { campaignId },
      _count: { _all: true },
    });
    return { success: true, data: deriveCampaignStats(groups) };
  } catch (error) {
    logActionError('[admin/campaigns] Stats failed', error);
    return { success: false, error: await localizeActionMessage('admin.campaigns.statsFailed') };
  }
}

export async function adminAttachInvitesToCampaignAction(
  data: z.infer<typeof attachSchema>,
): Promise<AdminResult<{ attached: number }>> {
  const actor = await requireAdmin();
  if (!actor) return { success: false, error: await localizeActionMessage('common.adminRequired') };

  try {
    const validated = attachSchema.parse(data);
    const campaign = await prisma.campaign.findUnique({ where: { id: validated.campaignId }, select: { id: true } });
    if (!campaign) return { success: false, error: await localizeActionMessage('admin.campaigns.notFound') };

    const result = await prisma.invite.updateMany({
      where: { id: { in: validated.inviteIds } },
      data: { campaignId: campaign.id },
    });

    await createAuditLog({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Campaign',
      entityId: campaign.id,
      metadata: { attached: result.count },
    });
    revalidatePath('/admin/campaigns');
    return { success: true, data: { attached: result.count } };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { success: false, error: await localizeActionZodError(error, 'common.invalidData') };
    }
    logActionError('[admin/campaigns] Attach failed', error);
    return { success: false, error: await localizeActionMessage('admin.campaigns.attachFailed') };
  }
}

export async function adminGenerateInvitesForCampaignAction(
  data: z.infer<typeof generateSchema>,
): Promise<AdminResult<{ created: number }>> {
  const actor = await requireAdmin();
  if (!actor) return { success: false, error: await localizeActionMessage('common.adminRequired') };

  try {
    const validated = generateSchema.parse(data);
    const campaign = await prisma.campaign.findUnique({ where: { id: validated.campaignId }, select: { id: true } });
    if (!campaign) return { success: false, error: await localizeActionMessage('admin.campaigns.notFound') };

    const expiresAt = getWeekExpirationDate();
    const rows = Array.from({ length: validated.count }, () => ({
      code: generateInviteCode(validated.profileType),
      createdById: actor.id,
      status: InviteStatus.CREATED,
      profileType: validated.profileType,
      campaignId: campaign.id,
      expiresAt,
    }));
    const result = await prisma.invite.createMany({ data: rows });

    await createAuditLog({
      userId: actor.id,
      action: 'INVITE_CREATED',
      entityType: 'Campaign',
      entityId: campaign.id,
      metadata: { generated: result.count, profileType: validated.profileType },
    });
    revalidatePath('/admin/campaigns');
    return { success: true, data: { created: result.count } };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { success: false, error: await localizeActionZodError(error, 'common.invalidData') };
    }
    logActionError('[admin/campaigns] Generate failed', error);
    return { success: false, error: await localizeActionMessage('admin.campaigns.generateFailed') };
  }
}
