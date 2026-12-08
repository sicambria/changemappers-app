'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { RadioPlayer } from '@/components/features/bottom-bar/RadioPlayer';
import { NewsTicker } from '@/components/features/bottom-bar/NewsTicker';
import { QuoteDisplay } from '@/components/features/bottom-bar/QuoteDisplay';
import { BottomBarSettingsPopover } from '@/components/features/bottom-bar/BottomBarSettingsPopover';
import type { BottomBarSettings } from '@/app/actions/bottom-bar-settings';
import type { BottomBannerData } from '@/app/actions/bottom-bar-data';
import { Z_CLASS } from '@/lib/z-index';

const FULLSCREEN_PATHS = ['/draw', '/planet', '/canvas', '/energy', '/map', '/graph'];

export function BottomBanner() {
  const pathname = usePathname();
  const { t } = useTranslation('common');
  const tRef = useRef(t);
  useEffect(() => { tRef.current = t; }); // §1B: mirror latest t for callbacks below; no deps array on purpose
  const [data, setData] = useState<BottomBannerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<BottomBarSettings | null>(null);
  // Mutation sequence: an older in-flight save must never roll back a newer
  // successful edit (20261117-bottom-bar-overlapping-save-rollback).
  const saveSeq = useRef(0);
  // Last value the server confirmed (and the save that confirmed it): the only
  // safe rollback target, since an earlier optimistic value may never have been stored.
  const confirmed = useRef<{ seq: number; settings: BottomBarSettings | null }>({ seq: 0, settings: null });
  const pendingSaves = useRef(0);

  const isFullscreen = FULLSCREEN_PATHS.some(
    (p) => pathname === p || pathname.startsWith(p + '/'),
  );

  useEffect(() => {
    let mounted = true;
    setLoading(true);

    const fetchData = async () => {
      const seqAtStart = saveSeq.current;
      try {
        const { getBottomBannerDataAction } = await import('@/app/actions/bottom-bar-data');
        const result = await getBottomBannerDataAction();
        if (!mounted) return;

        if (result.success && result.data) {
          setData(result.data);
          // A load that overlaps a save may be stale: keep the edit on screen.
          if (saveSeq.current === seqAtStart && pendingSaves.current === 0) {
            confirmed.current = { seq: seqAtStart, settings: result.data.settings };
            setSettings(result.data.settings);
          }
        } else {
          setData(null);
        }
      } catch {
        if (mounted) setData(null);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchData();
    return () => { mounted = false; };
  }, [pathname]);

  const handleSettingsChange = useCallback(async (update: Partial<BottomBarSettings>) => {
    if (!settings) return;
    const merged = {
      visibleModules: { ...settings.visibleModules, ...update.visibleModules },
      selectedRssSourceIds: update.selectedRssSourceIds ?? settings.selectedRssSourceIds,
      radioVolume: update.radioVolume ?? settings.radioVolume,
      lastStationId: update.lastStationId === undefined ? settings.lastStationId : update.lastStationId,
    };
    setSettings(merged);
    const seq = ++saveSeq.current;
    pendingSaves.current += 1;

    let saved = false;
    try {
      const { updateBottomBarSettingsAction } = await import('@/app/actions/bottom-bar-settings');
      saved = (await updateBottomBarSettingsAction(merged)).success;
    } catch {
      saved = false;
    }
    pendingSaves.current -= 1;

    // Next.js dispatches Server Actions one at a time per client, so an older save
    // cannot succeed after a newer one has already failed.
    if (saved) {
      if (seq > confirmed.current.seq) confirmed.current = { seq, settings: merged };
    } else if (saveSeq.current === seq) {
      // The latest save failed: show what the server holds. A stale older
      // failure keeps the newer edit.
      setSettings(confirmed.current.settings);
      toast.error(tRef.current('errors.saveFailed'));
    }
  }, [settings]);

  if (isFullscreen) return null;
  if (loading) {
    return (
      <div className={`fixed bottom-0 left-0 right-0 ${Z_CLASS.bottomBanner} h-12 sm:h-14 bg-gray-100 dark:bg-gray-800 animate-pulse border-t border-gray-200 dark:border-gray-700`} />
    );
  }

  if (!data?.featureEnabled) return null;

  const hasAnyModule = settings && (
    settings.visibleModules.radio ||
    settings.visibleModules.news ||
    settings.visibleModules.quotes
  );

  if (!hasAnyModule) {
    return (
      <div className={`fixed bottom-0 left-0 right-0 ${Z_CLASS.bottomBanner} h-12 sm:h-14 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700 flex items-center justify-end px-3`}>
        <BottomBarSettingsPopover settings={settings!} onSettingsChange={handleSettingsChange} />
      </div>
    );
  }

  return (
    <div className={`fixed bottom-0 left-0 right-0 ${Z_CLASS.bottomBanner} h-12 sm:h-14 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700 shadow-lg`}>
      <div className="mx-auto max-w-7xl h-full px-2 sm:px-3 flex items-center gap-1 sm:gap-2">
        <RadioPlayer
          stations={data.radioStations}
          settings={settings}
          onSettingsChange={handleSettingsChange}
        />

        <div className="hidden sm:flex flex-1 min-w-0 items-center gap-1">
          <NewsTicker settings={settings} />
          <QuoteDisplay quote={data.dailyQuote} settings={settings} />
        </div>

        <BottomBarSettingsPopover settings={settings} onSettingsChange={handleSettingsChange} />
      </div>
    </div>
  );
}
