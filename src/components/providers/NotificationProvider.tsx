'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import * as Sentry from '@sentry/nextjs';
import { useAuth } from './AuthProvider';
import { socket, SOCKET_OFFLINE_POLL_INTERVAL_MS, registerOfflinePoller, socketE2EDebug } from '@/lib/socket';
import { getUnreadMessageCountAction } from '@/app/actions/message';
import { checkProximityNotificationsAction } from '@/app/actions/proximity';


const NOTIFICATION_SYNC_CHANNEL = 'changemappers-notifications';

type NotificationSyncMessage = {
    type: 'unread-count';
    userId: string;
    count: number;
};

interface NotificationContextType {
    unreadCount: number;
    refreshUnreadCount: () => Promise<void>;
    decrementUnreadCount: (amount?: number) => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const useNotifications = () => {
    const context = useContext(NotificationContext);
    if (context === undefined) {
        throw new Error('useNotifications must be used within a NotificationProvider');
    }
    return context;
};

export function NotificationProvider({ children }: Readonly<{ children: React.ReactNode }>) {
    const { user } = useAuth();
    // Narrow effect/callback deps to the stable user id (see AuthProvider `tRef`
    // storm note): the whole `user` object identity churns on every auth refresh,
    // which re-armed every effect below into a server-action storm. Every site
    // below reads only `userId`; `userId` transitions on every null<->object
    // change (undefined<->id string), so behavior is identical to `[user]` deps.
    const userId = user?.id;
    const [unreadCount, setUnreadCount] = useState(0);
    const [socketConnected, setSocketConnected] = useState(socket.connected);
    const syncChannelRef = useRef<BroadcastChannel | null>(null);

    const broadcastUnreadCount = useCallback((count: number) => {
        if (!userId) return;
        syncChannelRef.current?.postMessage({
            type: 'unread-count',
            userId,
            count,
        } satisfies NotificationSyncMessage);
    }, [userId]);

    const refreshUnreadCount = useCallback(async () => {
        if (!userId) return;
        try {
            const result = await getUnreadMessageCountAction(userId);
            if (result.success && typeof result.data === 'number') {
                setUnreadCount(result.data);
                broadcastUnreadCount(result.data);
            } else if (process.env.NODE_ENV === 'development') {
                console.warn('[NotificationProvider] Failed to refresh unread count:', result);
            }
        } catch (error) {
            if (process.env.NODE_ENV === 'development') {
                console.warn('[NotificationProvider] Failed to refresh unread count:', error);
            } else {
                Sentry.captureException(error, { tags: { scope: 'notifications:refresh' } });
            }
        }
    }, [userId, broadcastUnreadCount]);

    const decrementUnreadCount = useCallback((amount = 1) => {
        setUnreadCount(prev => {
            const nextCount = Math.max(0, prev - amount);
            broadcastUnreadCount(nextCount);
            return nextCount;
        });
    }, [broadcastUnreadCount]);

    useEffect(() => {
        if (!userId || typeof BroadcastChannel === 'undefined') return;

        const channel = new BroadcastChannel(NOTIFICATION_SYNC_CHANNEL);
        syncChannelRef.current = channel;

        const handleMessage = (event: MessageEvent<NotificationSyncMessage>) => {
            if (
                event.data?.type === 'unread-count' &&
                event.data.userId === userId &&
                typeof event.data.count === 'number'
            ) {
                setUnreadCount(Math.max(0, event.data.count));
            }
        };

        channel.addEventListener('message', handleMessage);

        return () => {
            channel.removeEventListener('message', handleMessage);
            channel.close();
            syncChannelRef.current = null;
        };
    }, [userId]);

    useEffect(() => {
        if (userId) {
            void refreshUnreadCount();
            // Trigger proximity check on login/user change. Floating promise
            // is intentional: failures must never break the sync effect, but
            // they must be observed — dev warns, prod reports to Sentry.
            void checkProximityNotificationsAction().catch((error: unknown) => {
                if (process.env.NODE_ENV === 'development') {
                    console.warn('[NotificationProvider] Proximity check failed:', error);
                } else {
                    Sentry.captureException(error, { tags: { scope: 'notifications:proximity' } });
                }
            });
        } else {
            setUnreadCount(0);
        }
    }, [userId, refreshUnreadCount]);

    useEffect(() => {
        if (!userId) return;

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                void refreshUnreadCount();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [userId, refreshUnreadCount]);


    useEffect(() => {
        if (!userId) return;

        const handleReceiveMessage = () => {
            // Increment unread count on new message
            // Ideally we check if we are on the messaging page for this sender, 
            // but for now simplistic approach: always increment, accessing chat clears it.
            // Actually, if the chat window is open and focused, we might not want to increment.
            // But coordinating that global state is complex. 
            // Better strategy: increment here, and the ChatInterface will clear it when viewed.
            // Or better: refreshing count is safer source of truth.

            // Simple optimistic update:
            setUnreadCount(prev => {
                const nextCount = prev + 1;
                broadcastUnreadCount(nextCount);
                return nextCount;
            });
        };

        const handleConnect = () => setSocketConnected(true);
        const handleDisconnect = () => setSocketConnected(false);

        socket.on('receive-message', handleReceiveMessage);
        socket.on('connect', handleConnect);
        socket.on('disconnect', handleDisconnect);

        return () => {
            socket.off('receive-message', handleReceiveMessage);
            socket.off('connect', handleConnect);
            socket.off('disconnect', handleDisconnect);
        };
    }, [userId, broadcastUnreadCount]);

    // Wave-3 receive-side fallback: while the socket stays down beyond the
    // connect cycle, poll the unread count on the named slow interval. The
    // interval is armed ONLY while disconnected and torn down on reconnect
    // (effect cleanup), so it can never linger after recovery.
    useEffect(() => {
        if (!userId || socketConnected) return;
        const stopPoller = registerOfflinePoller();
        const timer = setInterval(() => {
            socketE2EDebug.offlinePollTicks += 1;
            void refreshUnreadCount();
        }, SOCKET_OFFLINE_POLL_INTERVAL_MS);
        return () => {
            clearInterval(timer);
            stopPoller();
        };
    }, [userId, socketConnected, refreshUnreadCount]);

    const contextValue = useMemo(
        () => ({ unreadCount, refreshUnreadCount, decrementUnreadCount }),
        [unreadCount, refreshUnreadCount, decrementUnreadCount],
    );

    return (
        <NotificationContext.Provider value={contextValue}>
            {children}
        </NotificationContext.Provider>
    );
}
