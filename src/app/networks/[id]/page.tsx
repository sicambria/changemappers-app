import Link from 'next/link';
import ConnectingInvite from '@/components/features/learn/ConnectingInvite';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/app/actions/auth';
import { canManageNetworkMembership } from '@/lib/permissions';
import { findViewableNetwork, loadProjectedNetworkMemberships } from '@/lib/network-access';
import { getServerTranslation } from '@/lib/server-i18n';
import { safeExternalHref } from '@/lib/url-safety';
import { NetworkMembershipRequests } from '@/components/features/networks/NetworkMembershipRequests';
import { NetworkDetailTabs, type NetworkDetailTab } from '@/components/features/networks/NetworkDetailTabs';
import { NetworkHealthPanel } from '@/components/features/networks/NetworkHealthPanel';
import { NetworkRetrospectivePanel, type NetworkRetrospectiveItem } from '@/components/features/networks/NetworkRetrospectivePanel';
import { NetworkAnalyticsPanel } from '@/components/features/networks/NetworkAnalyticsPanel';
import { NetworkPartnersIsland } from '@/components/features/networks/NetworkPartnersIsland';
import { computeNetworkHealthAggregate } from '@/lib/network-health';
import { computeNetworkAnalyticsView } from '@/lib/network-analytics';

interface NetworkPageProps {
    params: Promise<{ id: string }>;
}

interface MemberLink {
    id: string;
    label: string;
    href: string;
}

async function loadNetworkPageData(id: string) {
    const userRes = await getCurrentUser();
    const user = userRes.data?.user;
    const actor = user ? { id: user.id, isAdmin: user.isAdmin ?? false } : null;
    // Shared read-authorization (visibility + moderation + lifecycle) — AUDIT-20261103-016.
    const network = await findViewableNetwork(id, actor);
    if (!network) return null;

    const canManage = actor ? await canManageNetworkMembership(actor, network.id) : false;

    // Related entities must be live, approved and PUBLIC (AUDIT-20261103-018, owner decision D2 A).
    const activeMemberships = await loadProjectedNetworkMemberships(network.id);

    const memberOrgs: MemberLink[] = activeMemberships
        .filter((m) => m.community !== null)
        .map((m) => ({ id: m.id, label: m.community!.name, href: `/communities/${m.community!.id}` }));
    const childNetworks: MemberLink[] = activeMemberships
        .filter((m) => m.childNetwork !== null)
        .map((m) => ({ id: m.id, label: m.childNetwork!.name, href: `/networks/${m.childNetwork!.id}` }));

    const pendingMemberships = canManage
        ? await prisma.networkMembership.findMany({
            where: { networkId: network.id, status: 'PENDING' },
            include: {
                community: { select: { id: true, name: true } },
                childNetwork: { select: { id: true, name: true } },
            },
        })
        : [];
    const pendingRequests = pendingMemberships.map((m) => ({
        id: m.id,
        label: m.community?.name ?? m.childNetwork?.name ?? m.id,
    }));

    // The Partners tab is a lazy island (fetched on tab-open by NetworkPartnersIsland),
    // so it stays OUT of this eager per-page compute — every network-detail load used to
    // pay its cross-network aggregation even when the tab was never opened.
    const [health, retroRows, analytics] = await Promise.all([
        computeNetworkHealthAggregate(network.id),
        prisma.networkRetrospective.findMany({
            where: { networkId: network.id },
            orderBy: { createdAt: 'desc' },
            select: { id: true, title: true, publicNarrative: true, createdAt: true, author: { select: { displayName: true, name: true } } },
        }),
        computeNetworkAnalyticsView(network.id, network.name),
    ]);
    const retrospectives: NetworkRetrospectiveItem[] = retroRows.map((r) => ({
        id: r.id,
        title: r.title,
        publicNarrative: r.publicNarrative,
        createdAt: r.createdAt.toISOString(),
        authorName: r.author?.displayName ?? r.author?.name ?? '',
    }));

    return { network, canManage, memberOrgs, childNetworks, pendingRequests, health, retrospectives, analytics };
}

function MemberLinkSection({ title, emptyLabel, items }: Readonly<{ title: string; emptyLabel: string; items: MemberLink[] }>) {
    return (
        <section className="space-y-3">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{title}</h2>
            {items.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">{emptyLabel}</p>
            ) : (
                <ul className="space-y-2">
                    {items.map((item) => (
                        <li key={item.id} className="rounded-md border border-gray-200 p-3 dark:border-gray-800">
                            <Link href={item.href} className="font-medium text-emerald-700 hover:underline dark:text-emerald-300">
                                {item.label}
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

export default async function NetworkPage({ params }: Readonly<NetworkPageProps>) {
    const { id } = await params;
    const { t } = await getServerTranslation('networks');
    const data = await loadNetworkPageData(id);

    if (!data) {
        notFound();
    }

    const { network, canManage, memberOrgs, childNetworks, pendingRequests, health, retrospectives, analytics } = data;

    // Tab registry — the extensible detail-page structure (Phase 2). A future phase appends one
    // { key, label, content } entry here (see the plan's "Tab contract"); the heading/back-link
    // below stay OUTSIDE the tabs so they always render (Phase-1 network-affiliation.spec relies on it).
    const overviewPanel = (
        <div className="space-y-8">
            <div className="grid gap-6 md:grid-cols-2">
                <MemberLinkSection title={t('networks.detail.memberOrgsTitle')} emptyLabel={t('networks.detail.memberOrgsEmpty')} items={memberOrgs} />
                <MemberLinkSection title={t('networks.detail.childNetworksTitle')} emptyLabel={t('networks.detail.childNetworksEmpty')} items={childNetworks} />
            </div>
            {canManage && <NetworkMembershipRequests requests={pendingRequests} />}
        </div>
    );
    const healthRetroPanel = (
        <div className="space-y-6">
            <NetworkHealthPanel networkId={network.id} canManage={canManage} health={health} />
            <NetworkRetrospectivePanel networkId={network.id} canManage={canManage} retrospectives={retrospectives} />
        </div>
    );
    const analyticsPanel = <NetworkAnalyticsPanel view={analytics} />;
    // Lazy island: the aggregation runs only when this tab mounts (on first open), never
    // as eager per-page compute. Inactive tab content unmounts, so tab-away-and-back refetches.
    const partnersPanel = (
        <Suspense fallback={null}>
            <NetworkPartnersIsland networkId={network.id} />
        </Suspense>
    );
    const tabs: NetworkDetailTab[] = [
        { key: 'overview', label: t('networks.detail.tabs.overview'), content: overviewPanel },
        { key: 'health', label: t('networks.detail.tabs.healthRetro'), content: healthRetroPanel },
        { key: 'analytics', label: t('networks.detail.tabs.analytics'), content: analyticsPanel },
        { key: 'partners', label: t('networks.detail.tabs.partners'), content: partnersPanel },
    ];

    return (
        <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
            <div>
                <Link href="/networks" className="text-sm text-emerald-700 hover:underline dark:text-emerald-300">
                    &larr; {t('networks.detail.backToList')}
                </Link>
            </div>

            <div>
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">{network.name}</h1>
                <span className="inline-block text-xs px-2 py-1 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-400 rounded-full">
                    {t(`networks.types.${network.type}`)}
                </span>
            </div>

            <p className="text-gray-600 dark:text-gray-400">
                {network.description || t('networks.detail.descriptionEmpty')}
            </p>

            <ConnectingInvite surface="network" />

            {safeExternalHref(network.website) && (
                <p className="text-sm">
                    <span className="text-gray-500 dark:text-gray-400">{t('networks.detail.websiteLabel')}: </span>
                    <a href={safeExternalHref(network.website)} target="_blank" rel="noopener noreferrer" className="text-emerald-700 hover:underline dark:text-emerald-300">
                        {network.website}
                    </a>
                </p>
            )}

            <NetworkDetailTabs tabs={tabs} ariaLabel={t('networks.detail.tabs.sectionsLabel')} />
        </div>
    );
}
