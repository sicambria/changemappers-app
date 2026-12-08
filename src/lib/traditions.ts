import type { Tradition, TraditionView } from '@/types/learning';

/** Strips the how-to from in-person-only practices before it can reach the client. */
export function withholdInPersonDetails(traditions: Tradition[]): TraditionView[] {
    return traditions.map((tradition) => (tradition.inPersonOnly ? { ...tradition, details: null } : tradition));
}
