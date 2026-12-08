import { io } from 'socket.io-client';

// Use empty string to default to window.location (current host)
// In production, might be different if hosted separately, but custom server runs both.
const URL = process.env.NEXT_PUBLIC_SOCKET_URL || ''; // SAFE:
export const SOCKET_CHAT_ENABLED = (process.env.NEXT_PUBLIC_ENABLE_SOCKET_CHAT === 'true' || process.env.NEXT_PUBLIC_E2E_MODE === 'true'); // SAFE: Feature toggle

// Reconnect backoff (transport hardening): explicit jittered exponential backoff so a reconnect
// storm after a deploy does not synchronize across the single-instance cohort.
// SOCKET_RECONNECTION_DELAY_MAX_MS (10s) satisfies the ≤30s binding constraint and stays far
// below the 15m access-token rotation, so backoff never outlives a token.
export const SOCKET_RECONNECTION_DELAY_MS = 1000;
export const SOCKET_RECONNECTION_DELAY_MAX_MS = 10000;
export const SOCKET_RECONNECTION_RANDOMIZATION = 0.5;
// Mirrors the server handshake reject: a presented-but-invalid token is refused with
// `next(new Error('Unauthorized'))`, which surfaces on the client as connect_error.
export const SOCKET_AUTH_REJECT_MESSAGE = 'Unauthorized';

// Wave-3 soft auth-expiry: at authExpiresAt the server emits this terminal event
// (ids only in logs) and then disconnects. The client treats it as recoverable
// and reconnects once after the delay below; the reconnect handshake re-reads
// the live (possibly rotated) httpOnly cookie, which is the single auth
// mechanism — no separate re-auth event exists by design.
export const SOCKET_AUTH_EXPIRED_EVENT = 'auth-expired';
export const SOCKET_AUTH_EXPIRED_RECONNECT_DELAY_MS = 1000;

// Wave-3 offline fallback cadence (shared by NotificationProvider unread-count
// polling and the open-chat history poll): 15s keeps a down-socket client
// usefully fresh without hammering the actions API. Pollers run ONLY while
// the socket stays down and stop on reconnect (see registerOfflinePoller).
export const SOCKET_OFFLINE_POLL_INTERVAL_MS = 15000;

/** True when the server event names a recoverable auth-expiry disconnect. */
export function shouldReconnectAfterAuthExpired(eventName: string): boolean {
    return eventName === SOCKET_AUTH_EXPIRED_EVENT;
}

/** Single recoverable reconnect after an auth-expiry disconnect. */
export function scheduleAuthExpiredReconnect(
    connect: () => void,
    delayMs: number = SOCKET_AUTH_EXPIRED_RECONNECT_DELAY_MS,
): ReturnType<typeof setTimeout> {
    return setTimeout(connect, delayMs);
}

// E2E-only observability: programmatic disconnect/connect handle plus the
// offline-polling state, exposed on window behind the existing E2E flags (no
// new surface; SOCKET_CHAT_ENABLED already ORs NEXT_PUBLIC_E2E_MODE).
export const socketE2EDebug = {
    offlinePollTicks: 0,
    pollingActive: false,
};

let activeOfflinePollers = 0;

/**
 * Mark an offline fallback poller as running; the returned cleanup stops it.
 * pollingActive is true while ANY poller runs, so the E2E spec can assert the
 * fallback stops after recovery without timing-based waits.
 */
export function registerOfflinePoller(): () => void {
    activeOfflinePollers += 1;
    socketE2EDebug.pollingActive = true;
    return () => {
        activeOfflinePollers -= 1;
        if (activeOfflinePollers <= 0) {
            activeOfflinePollers = 0;
            socketE2EDebug.pollingActive = false;
        }
    };
}

export function resetSocketE2EDebugForTests(): void {
    activeOfflinePollers = 0;
    socketE2EDebug.offlinePollTicks = 0;
    socketE2EDebug.pollingActive = false;
}

export const socket = io(URL, {
    path: '/api/socket/io',
    autoConnect: false,
    withCredentials: true, // Send cookies
    reconnection: true,
    reconnectionDelay: SOCKET_RECONNECTION_DELAY_MS,
    reconnectionDelayMax: SOCKET_RECONNECTION_DELAY_MAX_MS,
    randomizationFactor: SOCKET_RECONNECTION_RANDOMIZATION,
});

// Deterministic core of the jittered backoff curve for the constants above (attempts are 1-based).
export function backoffBaseDelayMs(attempt: number): number {
    const exp = Math.max(0, Math.floor(attempt) - 1);
    return Math.min(SOCKET_RECONNECTION_DELAY_MAX_MS, SOCKET_RECONNECTION_DELAY_MS * 2 ** exp);
}

export function jitteredBackoffDelayMs(attempt: number, random: () => number = Math.random): number {
    const base = backoffBaseDelayMs(attempt);
    const delta = base * SOCKET_RECONNECTION_RANDOMIZATION * (random() * 2 - 1);
    return Math.max(0, Math.round(base + delta));
}

// Auth-vs-transport retry distinction: a transport drop falls through to the client's jittered
// reconnect; an auth rejection stops (no hot-spin) and surfaces via the flag below. Recovery is
// the existing manual-connect pattern (useChat connects when not connected), which re-runs the
// handshake against the rotated cookie.
let socketAuthRejected = false;
export function isSocketAuthRejected(): boolean {
    return socketAuthRejected;
}
export function resetSocketAuthRejected(): void {
    socketAuthRejected = false;
}
export function handleSocketConnectError(err: Error): void {
    if (err?.message === SOCKET_AUTH_REJECT_MESSAGE) {
        socketAuthRejected = true;
        socket.disconnect();
    }
}
socket.on('connect_error', handleSocketConnectError);
socket.on('connect', resetSocketAuthRejected);

// Wave-3: the server emits a terminal auth-expired event before disconnecting
// at the token boundary. Reconnect once after a short delay so the handshake
// re-runs against the (possibly rotated) cookie — the single auth mechanism.
socket.on(SOCKET_AUTH_EXPIRED_EVENT, () => {
    scheduleAuthExpiredReconnect(() => {
        if (!socket.connected) {
            socket.connect();
        }
    });
});

// E2E-only handle: programmatic disconnect/connect for the deterministic
// reconnect/resume spec. Rides the existing SOCKET_CHAT_ENABLED flag (which
// already ORs NEXT_PUBLIC_E2E_MODE) — no new surface, and production bundles
// with the chat flag off expose nothing.
if (globalThis.window !== undefined && SOCKET_CHAT_ENABLED) {
    (globalThis.window as unknown as { __socketE2E?: unknown }).__socketE2E = socket;
    (globalThis.window as unknown as { __socketE2EDebug?: unknown }).__socketE2EDebug = socketE2EDebug;
}
