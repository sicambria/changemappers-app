'use client';

import { memo, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { createEntityIcon } from '@/lib/map-icon-builders';
import { EntityPreview } from './EntityPreview';
import type { MapEntity } from './map-entity-types';

const Marker = dynamic(
    () => import('react-leaflet').then((mod) => mod.Marker),
    { ssr: false }
);
const Popup = dynamic(
    () => import('react-leaflet').then((mod) => mod.Popup),
    { ssr: false }
);

// Memoized marker child: keeps the Leaflet divIcon and the eventHandlers
// object referentially stable across DiscoveryMap re-renders (search
// keystrokes, filter/layer toggles, cluster interactions), so react-leaflet
// does not rebuild up to ~1,400 icons + handler closures per render
// (AUDIT-20260613-017). It only re-renders when its own entity (or the
// leaflet instance / locale) changes.
//
// The i18n t function gets a new identity on every parent render, so keying the
// memo on it rebuilt every icon per tick and Leaflet setIcon re-created the marker
// DOM (visible flicker). localeKey is the real change signal instead.
type EntityMarkerProps = {
    entity: MapEntity;
    leaflet: typeof import('leaflet');
    t: (key: string, opts?: Record<string, unknown>) => string;
    localeKey: string;
    onEntityClick?: (entity: MapEntity) => void;
};

// Every prop except `t` must be listed here. The Record type makes adding a prop to
// EntityMarkerProps without deciding its memo behavior a compile error.
const COMPARED_PROPS: Record<Exclude<keyof EntityMarkerProps, 't'>, true> = {
    entity: true,
    leaflet: true,
    localeKey: true,
    onEntityClick: true,
};
const COMPARED_KEYS = Object.keys(COMPARED_PROPS) as Array<keyof typeof COMPARED_PROPS>;

function areEntityMarkerPropsEqual(
    prev: Readonly<EntityMarkerProps>,
    next: Readonly<EntityMarkerProps>,
) {
    return COMPARED_KEYS.every((key) => prev[key] === next[key]);
}

export const EntityMarker = memo(function EntityMarker({
    entity,
    leaflet,
    t,
    localeKey,
    onEntityClick,
}: Readonly<EntityMarkerProps>) {
    // `t` is deliberately not an input: a fresh `t` rides along with handler/entity
    // re-renders and must not rebuild the icon. localeKey covers real locale changes.
    const [iconCache, setIconCache] = useState(() => ({
        entity,
        leaflet,
        localeKey,
        icon: createEntityIcon(entity, leaflet, t),
    }));
    let icon = iconCache.icon;
    if (iconCache.entity !== entity || iconCache.leaflet !== leaflet || iconCache.localeKey !== localeKey) {
        icon = createEntityIcon(entity, leaflet, t);
        setIconCache({ entity, leaflet, localeKey, icon });
    }
    const eventHandlers = useMemo(
        () => ({ click: () => onEntityClick?.(entity) }),
        [entity, onEntityClick],
    );

    return (
        <Marker
            position={[entity.latitude, entity.longitude]}
            icon={icon}
            title={entity.id}
            eventHandlers={eventHandlers}
        >
            {/* When the parent owns selection (e.g. the map page's details
                sidebar), suppress the inline popup so a marker click yields a
                single, consistent surface. Consumers without a click handler
                keep the quick-preview popup as a fallback. */}
            {!onEntityClick && (
                <Popup>
                    <EntityPreview entity={entity} />
                </Popup>
            )}
        </Marker>
    );
}, areEntityMarkerPropsEqual);
