'use client';

import { useTranslation } from 'react-i18next';
import { Z_CLASS } from '@/lib/z-index';
import type { OverlayNode, OverlaySegment } from '@/lib/network-geo-overlay';

interface Props {
    nodes: OverlayNode[];
    segments: OverlaySegment[];
    onSelect: (networkId: string) => void;
}

const EDGE_STYLE = {
    member_of: { stroke: '#10b981', dash: undefined },
    nests_under: { stroke: '#6366f1', dash: '6 4' },
} as const;

/**
 * Pixel-space overlay over DiscoveryMap: network pins at their footprint centroid plus
 * `member_of` / `nests_under` edges. Purely presentational — positions are projected by the
 * caller (`map.latLngToContainerPoint`) so this is testable without Leaflet.
 */
export function NetworkGeoOverlay({ nodes, segments, onSelect }: Readonly<Props>) {
    const { t } = useTranslation('networks');
    return (
        <div
            className={`absolute inset-0 overflow-hidden pointer-events-none ${Z_CLASS.mapOverlay}`}
            data-testid="network-geo-overlay"
            role="group"
            aria-label={t('networks.map.overlayLabel')}
        >
            <svg className="absolute inset-0 w-full h-full" aria-hidden="true">
                {segments.map((s) => (
                    <line
                        key={s.id}
                        data-testid={`network-edge-${s.kind}`}
                        x1={s.x1}
                        y1={s.y1}
                        x2={s.x2}
                        y2={s.y2}
                        stroke={EDGE_STYLE[s.kind].stroke}
                        strokeWidth={2}
                        strokeDasharray={EDGE_STYLE[s.kind].dash}
                        strokeOpacity={0.8}
                    />
                ))}
            </svg>
            <ul
                className="absolute bottom-4 left-4 pointer-events-none rounded-md bg-white/90 dark:bg-gray-900/90 px-3 py-2 text-xs text-gray-700 dark:text-gray-200 shadow"
                data-testid="network-geo-legend"
            >
                <li className="flex items-center gap-2">
                    <span className="inline-block h-0.5 w-6 bg-emerald-500" aria-hidden="true" />
                    {t('networks.map.legend.memberOf')}
                </li>
                <li className="flex items-center gap-2">
                    <span className="inline-block h-0 w-6 border-t-2 border-dashed border-indigo-500" aria-hidden="true" />
                    {t('networks.map.legend.nestsUnder')}
                </li>
            </ul>
            {nodes.filter((n) => n.inView).map((n) => (
                <button
                    key={n.id}
                    type="button"
                    data-testid={`network-node-${n.id}`}
                    className="absolute pointer-events-auto flex flex-col items-center -translate-x-1/2 -translate-y-1/2 group focus:outline-none"
                    style={{ left: n.x, top: n.y }}
                    onClick={() => onSelect(n.id)}
                    aria-label={t('networks.map.nodeLabel', { name: n.name, count: n.memberCount })}
                >
                    <span className="h-7 w-7 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-white shadow-lg group-hover:scale-110 group-focus-visible:ring-4 group-focus-visible:ring-indigo-300 transition-transform">
                        {n.memberCount}
                    </span>
                    <span className="mt-1 max-w-[110px] truncate text-[10px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                        {n.name}
                    </span>
                </button>
            ))}
        </div>
    );
}
