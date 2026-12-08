'use client';

import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from 'react';

export interface NetworkDetailTab {
    key: string;
    label: string;
    content: ReactNode;
}

/**
 * Phase 2 — extensible tab shell for the network detail page. The page builds a `tabs` registry
 * (each entry is a server-rendered panel passed as `content`); this client shell renders an
 * accessible tab bar and shows the active panel. Adding a future tab (Phase 4 centrality)
 * is a one-line append to that registry — no change here. See the plan's "Tab contract"
 * section. Panels are eager-rendered in P2, except the Partners panel: that expensive
 * cross-network aggregation is a lazy island (`NetworkPartnersIsland` fetches it on
 * tab-open via a server action) so it does not force eager compute on every load.
 */
export function NetworkDetailTabs({ tabs, ariaLabel }: Readonly<{ tabs: NetworkDetailTab[]; ariaLabel: string }>) {
    const [active, setActive] = useState(tabs[0]?.key ?? '');
    const activeTab = tabs.find((tab) => tab.key === active) ?? tabs[0];
    const baseId = useId();
    const tabId = (key: string) => `${baseId}-tab-${key}`;
    const panelId = (key: string) => `${baseId}-panel-${key}`;

    useEffect(() => {
        // If the active tab was removed (a future dynamic registry drops it),
        // normalize selection to the first remaining tab. When focus was inside
        // the removed tab, it is lost with it (body in browsers, a detached
        // node in jsdom); move focus to the fallback tab so keyboard users
        // are not stranded.
        const fallbackKey = tabs[0]?.key ?? '';
        if (tabs.some((tab) => tab.key === active)) return;
        const focusLostWithRemovedTab =
            active !== '' &&
            (document.activeElement === document.body ||
                document.activeElement === document.documentElement ||
                !document.contains(document.activeElement));
        setActive(fallbackKey);
        if (focusLostWithRemovedTab) {
            document.getElementById(`${baseId}-tab-${fallbackKey}`)?.focus();
        }
    }, [active, baseId, tabs]);

    const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        if (tabs.length === 0) return;
        const idx = tabs.findIndex((tab) => tab.key === activeTab?.key);
        let next = -1;
        if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next < 0) return;
        e.preventDefault();
        setActive(tabs[next].key);
        document.getElementById(tabId(tabs[next].key))?.focus();
    };

    return (
        <div className="space-y-6">
            <div role="tablist" tabIndex={-1} aria-label={ariaLabel} onKeyDown={handleKeyDown} className="flex gap-2 border-b border-gray-200 dark:border-gray-800">
                {tabs.map((tab) => {
                    const isActive = tab.key === activeTab?.key;
                    return (
                        <button
                            key={tab.key}
                            id={tabId(tab.key)}
                            role="tab"
                            aria-controls={panelId(tab.key)}
                            tabIndex={isActive ? 0 : -1}
                            type="button"
                            aria-selected={isActive}
                            onClick={() => setActive(tab.key)}
                            className={`px-4 py-2 text-sm font-medium -mb-px border-b-2 transition-colors ${
                                isActive
                                    ? 'border-emerald-600 text-emerald-700 dark:border-emerald-400 dark:text-emerald-300'
                                    : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                            }`}
                        >
                            {tab.label}
                        </button>
                    );
                })}
            </div>
            {tabs.map((tab) => {
                const isActive = tab.key === activeTab?.key;
                return (
                    <div
                        key={tab.key}
                        role="tabpanel"
                        id={panelId(tab.key)}
                        aria-labelledby={tabId(tab.key)}
                        tabIndex={isActive ? 0 : -1}
                        hidden={!isActive}
                    >
                        {isActive ? tab.content : null}
                    </div>
                );
            })}
        </div>
    );
}
