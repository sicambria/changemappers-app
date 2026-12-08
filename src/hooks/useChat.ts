import { useEffect, useState, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
    socket,
    SOCKET_AUTH_EXPIRED_EVENT,
    SOCKET_AUTH_EXPIRED_RECONNECT_DELAY_MS,
    SOCKET_CHAT_ENABLED,
} from '@/lib/socket';
import { getNewestHeldMessageId, mergeResumeReplay, newClientMessageId } from '@/lib/socket-resume';
import { useAuth } from '@/components/providers';
import { sendMessageAction } from '@/app/actions/message';

interface Message {
    id?: string;
    senderId: string;
    receiverId?: string;
    content: string;
    timestamp: Date;
    isSelf?: boolean;
}

export interface ResumeRefetchSignal {
    partnerId: string;
    at: number;
}

interface ResumeReplayRow {
    id: string;
    senderId: string;
    receiverId: string;
    content: string;
    timestamp: string;
}

function newestIdPerPartner(messages: Message[], selfId: string): Map<string, string> {
    const newest = new Map<string, string>();
    for (let index = messages.length - 1; index >= 0; index -= 1) {
        const message = messages[index];
        if (!message.senderId || !message.receiverId) continue;
        const partnerId = message.senderId === selfId ? message.receiverId : message.senderId;
        if (newest.has(partnerId)) continue;
        const heldId = getNewestHeldMessageId([message]);
        if (heldId) newest.set(partnerId, heldId);
    }
    return newest;
}

function toMessage(row: ResumeReplayRow, selfId: string): Message {
    return {
        id: row.id,
        senderId: row.senderId,
        receiverId: row.receiverId,
        content: row.content,
        timestamp: new Date(row.timestamp),
        isSelf: row.senderId === selfId,
    };
}

function toMessages(rows: ResumeReplayRow[], selfId: string): Message[] {
    return rows.map((row) => toMessage(row, selfId));
}

function mergeReplayState(prev: Message[], rows: ResumeReplayRow[], selfId: string): Message[] {
    return mergeResumeReplay(prev, toMessages(rows, selfId));
}

function appendReceivedIfNew(
    prev: Message[],
    data: { id: string; senderId: string; receiverId: string; content: string; timestamp: string },
): Message[] {
    if (prev.some((m) => m.id === data.id)) return prev;
    return [...prev, {
        id: data.id,
        senderId: data.senderId,
        receiverId: data.receiverId,
        content: data.content,
        timestamp: new Date(data.timestamp),
        isSelf: false,
    }];
}

interface Message {
    id?: string;
    senderId: string;
    receiverId?: string;
    content: string;
    timestamp: Date;
    isSelf?: boolean;
}

function addSentMessageIfNew(
    prev: Message[],
    data: { id: string; senderId: string; receiverId: string; content: string; createdAt: string },
): Message[] {
    if (prev.some(m => m.id === data.id)) return prev;
    return [...prev, {
        id: data.id,
        senderId: data.senderId,
        receiverId: data.receiverId,
        content: data.content,
        timestamp: new Date(data.createdAt),
        isSelf: true,
    }];
}

interface ServerConfirmation extends Record<string, unknown> {
    id: string;
    senderId: string;
    receiverId: string;
    content: string;
    createdAt: string;
    clientMessageId?: unknown;
}

function confirmedMessage(data: ServerConfirmation): Message {
    return {
        id: data.id,
        senderId: data.senderId,
        receiverId: data.receiverId,
        content: data.content,
        timestamp: new Date(data.createdAt),
        isSelf: true,
    };
}

/** The idempotency key the server echoes back on confirmations and send failures, if any. */
function echoedClientMessageId(data: { clientMessageId?: unknown } | null | undefined): string | undefined {
    return typeof data?.clientMessageId === 'string' ? data.clientMessageId : undefined;
}

export function useChat() {
    const { t } = useTranslation('common');
    const tRef = useRef(t);
    useEffect(() => { tRef.current = t; });
    const { user } = useAuth();
    const [isConnected, setIsConnected] = useState(socket.connected);
    const [messages, setMessages] = useState<Message[]>([]);
    const [resumeRefetch, setResumeRefetch] = useState<ResumeRefetchSignal | null>(null);
    const messagesRef = useRef<Message[]>([]);
    const userIdRef = useRef(user?.id);
    // In-flight socket sends: idempotency key -> optimistic temp id. The
    // server echoes the key on message-sent/message-error so the temp can be
    // replaced on confirm or dropped on failure (never duplicated, never stuck).
    const pendingRef = useRef(new Map<string, string>());

    // Correlated confirmation: replace OUR pending temp row so the message
    // renders exactly once. Unknown keys (other tabs, or a confirmation for
    // a temp already dropped) fall back to add-if-new. Component-level (not
    // inside the subscribe effect) so the effect stays within budget; all
    // inputs are stable refs/setters, so the identity never goes stale.
    const onMessageSent = useCallback((data: { id: string, senderId: string, receiverId: string, content: string, createdAt: string, clientMessageId?: unknown }) => {
        const key = echoedClientMessageId(data);
        const tempId = key ? pendingRef.current.get(key) : undefined;
        if (key) pendingRef.current.delete(key);
        if (tempId) {
            const confirmed = confirmedMessage(data as ServerConfirmation);
            setMessages((prev) => {
                const index = prev.findIndex((m) => m.id === tempId);
                if (index === -1) return addSentMessageIfNew(prev, data);
                const next = [...prev];
                next[index] = confirmed;
                return next;
            });
            return;
        }
        setMessages(prev => addSentMessageIfNew(prev, data));
    }, []);

    // Correlated failure: drop OUR pending temp row and surface the failure.
    // Unknown/missing keys toast only — never bulk-drop.
    const onMessageError = useCallback((data: { clientMessageId?: unknown } | null | undefined) => {
        const key = echoedClientMessageId(data);
        const tempId = key ? pendingRef.current.get(key) : undefined;
        if (key) pendingRef.current.delete(key);
        if (tempId) {
            setMessages((prev) => prev.filter((m) => m.id !== tempId));
        }
        toast.error(tRef.current('errors.sendFailed'));
    }, []);
    // Mirror latest values for the socket handlers below; no deps array on purpose.
    useEffect(() => {
        messagesRef.current = messages;
        userIdRef.current = user?.id;
    });

    useEffect(() => {
        if (!user || !SOCKET_CHAT_ENABLED) {
            setIsConnected(false);
            return;
        }

        function emitResumeHandshake() {
            const selfId = userIdRef.current;
            if (!selfId) return;
            for (const [partnerId, afterId] of newestIdPerPartner(messagesRef.current, selfId)) {
                socket.emit('resume', { partnerId, afterId });
            }
        }

        function onConnect() {
            setIsConnected(true);
            // Missed-message resume: ask the server for rows newer than the
            // newest id held per open conversation (capped server-side; older
            // windows fall back to history refetch via resume-refetch).
            emitResumeHandshake();
        }

        function onDisconnect() {
            setIsConnected(false);
        }

        function onConnectError() {
            setIsConnected(false);
        }

        function onAuthExpired() {
            // Recoverable terminal signal from the server expiry timer: the
            // reconnect handshake re-reads the live (rotated) cookie, which is
            // the single auth mechanism — no separate re-auth event exists.
            setIsConnected(false);
            setTimeout(() => {
                if (!socket.connected) {
                    socket.connect();
                }
            }, SOCKET_AUTH_EXPIRED_RECONNECT_DELAY_MS);
        }

        function onResumeReplay(data: { partnerId: string; messages: ResumeReplayRow[] }) {
            const selfId = userIdRef.current;
            if (!selfId || !Array.isArray(data?.messages)) return;
            setMessages((prev) => mergeReplayState(prev, data.messages, selfId));
        }

        function onResumeRefetch(data: { partnerId: string | null }) {
            if (typeof data?.partnerId !== 'string') return;
            // Window exceeds the server replay cap: the open chat refetches the
            // full bounded history for this partner (ChatInterface watches this).
            setResumeRefetch({ partnerId: data.partnerId, at: Date.now() });
        }

        function onReceiveMessage(data: { id: string, senderId: string, receiverId: string, content: string, timestamp: string }) {
            // Id guard: a row already merged via resume replay (or a redelivered
            // event) must not render twice.
            setMessages((prev) => appendReceivedIfNew(prev, data));
        }

        socket.on('connect', onConnect);
        socket.on('disconnect', onDisconnect);
        socket.on('connect_error', onConnectError);
        socket.on(SOCKET_AUTH_EXPIRED_EVENT, onAuthExpired);
        socket.on('receive-message', onReceiveMessage);
        socket.on('message-sent', onMessageSent);
        socket.on('message-error', onMessageError);
        socket.on('resume-replay', onResumeReplay);
        socket.on('resume-refetch', onResumeRefetch);

        if (!socket.connected) {
            socket.connect();
        }

        return () => {
            socket.off('connect', onConnect);
            socket.off('disconnect', onDisconnect);
            socket.off('connect_error', onConnectError);
            socket.off(SOCKET_AUTH_EXPIRED_EVENT, onAuthExpired);
            socket.off('receive-message', onReceiveMessage);
            socket.off('message-sent', onMessageSent);
            socket.off('message-error', onMessageError);
            socket.off('resume-replay', onResumeReplay);
            socket.off('resume-refetch', onResumeRefetch);
        };
    }, [user, onMessageSent, onMessageError]);

    const sendMessage = useCallback(async (receiverId: string, content: string) => {
        // Optimistic update
        if (user) {
            const clientMessageId = newClientMessageId();
            // The temp id is keyed off the idempotency key (not Date.now):
            // unique per send, correlatable with the server confirmation,
            // and still skipped by the resume handshake's temp- prefix rule.
            const tempId = `temp-${clientMessageId}`;
            pendingRef.current.set(clientMessageId, tempId);
            setMessages(prev => [...prev, {
                id: tempId,
                senderId: user.id,
                receiverId: receiverId,
                content,
                timestamp: new Date(),
                isSelf: true
            }]);

            if (socket.connected) {
                // clientMessageId is the idempotency key: a send retried across
                // a reconnect resolves to the original row server-side.
                socket.emit('send-message', { receiverId, content, clientMessageId });
            } else {
                // Use Server Action as fallback when the socket is disconnected
                try {
                    const result = await sendMessageAction(receiverId, content, clientMessageId);
                    if (result.success && result.data) {
                        // Update the temp message with the real ID from DB
                        pendingRef.current.delete(clientMessageId);
                        setMessages(prev => prev.map(m => m.id === tempId ? {
                            ...m,
                            id: result.data.id,
                            timestamp: new Date(result.data.createdAt)
                        } : m));
                    } else {
                        console.error('Failed to send message via Server Action:', result.error);
                        pendingRef.current.delete(clientMessageId);
                        setMessages(prev => prev.filter(m => m.id !== tempId));
                        toast.error(tRef.current('errors.sendFailed'));
                    }
                } catch (error) {
                    console.error('Error in sendMessage fallback:', error);
                    pendingRef.current.delete(clientMessageId);
                    setMessages(prev => prev.filter(m => m.id !== tempId));
                    toast.error(tRef.current('errors.sendFailed'));
                }
            }
        }
    }, [user]);

    return {
        isConnected: SOCKET_CHAT_ENABLED ? isConnected : false,
        messages,
        sendMessage,
        resumeRefetch
    };
}
