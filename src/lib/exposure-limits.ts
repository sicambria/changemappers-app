/** A cause page names at most this many members per list; a full list is shown as "24+". */
export const CAUSE_MEMBER_LIST_CAP = 24;

/** Aggregates about wellbeing or needs are published only for groups of at least this size. */
export const MIN_AGGREGATE_GROUP = 5;

/** Label for a capped list length, so it is not read as a total. */
export function cappedCount(count: number, cap: number = CAUSE_MEMBER_LIST_CAP): string {
    return count >= cap ? `${count}+` : String(count);
}
