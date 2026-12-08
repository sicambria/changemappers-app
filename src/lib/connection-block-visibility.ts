/**
 * Which connection row between two people a viewer may be shown.
 *
 * A block is one directed row owned by its sender, and it can sit beside an
 * older row in the other direction. It is disclosed only to the person who
 * placed it: their own block comes first, and a block held by the other side is
 * ignored. This is a display rule. Permission checks must still refuse on a
 * block in either direction.
 */
export function pickVisibleConnection<T extends { status: string; senderId: string }>(
    rows: readonly T[],
    viewerId: string,
): T | null {
    const ownBlock = rows.find((row) => row.status === 'BLOCKED' && row.senderId === viewerId);
    if (ownBlock) return ownBlock;
    const others = rows.filter((row) => row.status !== 'BLOCKED');
    return others.find((row) => row.senderId === viewerId) ?? others[0] ?? null;
}
