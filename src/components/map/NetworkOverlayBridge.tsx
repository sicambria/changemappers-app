'use client';

import { useEffect, useMemo } from 'react';
import { useMap, useMapEvents } from 'react-leaflet';
import type L from 'leaflet';

interface Props {
    /** Receives the live Leaflet map on mount and null on unmount (MapContainer removes it). */
    onMap: (map: L.Map | null) => void;
    /** Called on every view change so the parent re-projects; true = hide while zooming, false = settled, undefined = just re-project. */
    onViewChange: (hide?: boolean) => void;
}

/** Rendered inside <MapContainer>: bridges the Leaflet map instance + view events to React state. */
export function NetworkOverlayBridge({ onMap, onViewChange }: Readonly<Props>) {
    const map = useMap();
    useEffect(() => {
        onMap(map);
        return () => onMap(null);
    }, [map, onMap]);
    // Stable identity: useMapEvents re-subscribes whenever the handlers object changes.
    const handlers = useMemo(
        () => ({
            zoomstart: () => onViewChange(true),
            zoomend: () => onViewChange(false),
            move: () => onViewChange(),
            viewreset: () => onViewChange(),
            resize: () => onViewChange(),
        }),
        [onViewChange],
    );
    useMapEvents(handlers);
    return null;
}
