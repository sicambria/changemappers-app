'use server';
// Cross-board initiative scan action.
//
// Authorization mirrors getBoardsAction in board.ts (lines 209–236): we build the
// same accessConditions OR-clause and push it as a nested Board relation filter on
// the initiative query so the DB enforces visibility — never leaking initiatives
// the viewer cannot see.
//
// Note: Prisma generates the relation field as "Board" (capital B) on Initiative,
// matching the model name in schema.prisma line 1067.
import prisma, { BoardScope, InitiativeState, Prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-current-user';
import { redactHiddenCardFields } from '@/lib/profile-exposure';
import { runAction } from '@/lib/server-action-wrapper';
import { boardAccessConditions } from '@/lib/permissions/board';
import type { ApiResponse } from '@/types/modalities';

export type ScanFilters = {
  query?: string;
  state?: string;
  scope?: string;
};

// Normalised initiative shape returned to the UI
export type ScanGroupItem = {
  id: string;
  title: string;
  description: string;
  state: string;
  createdAt: Date;
  boardId: string;
  boardName: string;
  boardScope: string;
  assignee: { id: string; name: string | null; profilePhoto: string | null } | null;
  createdBy: { id: string; name: string | null; profilePhoto: string | null };
  _count: { updates: number; roles: number };
};

export type ScanGroup = {
  boardId: string;
  boardName: string;
  boardScope: string;
  initiatives: ScanGroupItem[];
};

export type ScanResult = {
  groups: ScanGroup[];
  total: number;
};

type RawRow = {
  id: string;
  title: string;
  description: string;
  state: string;
  createdAt: Date;
  Board: { id: string; name: string; scope: string } | null;
  assignee: { id: string; name: string | null; profilePhoto: string | null; federationSettings?: unknown } | null;
  createdBy: { id: string; name: string | null; profilePhoto: string | null; federationSettings?: unknown };
  _count: { updates: number; roles: number };
};

function toGroupItem(row: RawRow & { Board: NonNullable<RawRow['Board']> }, viewerId: string | null): ScanGroupItem {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    state: row.state,
    createdAt: row.createdAt,
    boardId: row.Board.id,
    boardName: row.Board.name,
    boardScope: row.Board.scope,
    // AUDIT-20261205-006: clear the card fields the assignee and creator hid (own card exempt).
    assignee: row.assignee && redactHiddenCardFields(row.assignee, viewerId),
    createdBy: redactHiddenCardFields(row.createdBy, viewerId),
    _count: row._count,
  };
}

function groupByBoard(items: ScanGroupItem[]): ScanGroup[] {
  const map = new Map<string, ScanGroup>();

  for (const item of items) {
    const existing = map.get(item.boardId);
    if (existing) {
      existing.initiatives.push(item);
    } else {
      map.set(item.boardId, {
        boardId: item.boardId,
        boardName: item.boardName,
        boardScope: item.boardScope,
        initiatives: [item],
      });
    }
  }

  return Array.from(map.values());
}

export async function scanInitiativesAction(
  filters: ScanFilters = {},
): Promise<ApiResponse<ScanResult>> {
  return runAction('scanInitiativesAction', async () => {
    const auth = await getCurrentUser();
    const userId = auth.success && auth.data ? auth.data.id : null;

    const accessConditions = await boardAccessConditions(userId);

    // Build board filter — accumulate scope if provided
    const boardFilter: Prisma.BoardWhereInput = {
      deletedAt: null,
      OR: accessConditions,
    };
    if (filters.scope) {
      boardFilter.scope = filters.scope as BoardScope;
    }

    const initiativeWhere: Prisma.InitiativeWhereInput = {
      Board: boardFilter,
      state: filters.state
        ? (filters.state as InitiativeState)
        : { not: 'ARCHIVED' as InitiativeState },
    };

    if (filters.query && filters.query.trim().length > 0) {
      const q = filters.query.trim();
      initiativeWhere.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
      ];
    }

    const rows = await prisma.initiative.findMany({
      where: initiativeWhere,
      select: {
        id: true,
        title: true,
        description: true,
        state: true,
        createdAt: true,
        Board: {
          select: { id: true, name: true, scope: true },
        },
        assignee: {
          select: { id: true, name: true, profilePhoto: true, federationSettings: true },
        },
        createdBy: {
          select: { id: true, name: true, profilePhoto: true, federationSettings: true },
        },
        _count: { select: { updates: true, roles: true } },
      },
      orderBy: [{ Board: { name: 'asc' } }, { createdAt: 'desc' }],
      take: 200,
    });

    // Exclude initiatives with no board (boardId null — see moveInitiativeBetweenBoards)
    const withBoard = (rows as RawRow[]).filter(
      (r): r is RawRow & { Board: NonNullable<RawRow['Board']> } => r.Board !== null,
    );

    const items = withBoard.map((row) => toGroupItem(row, userId));
    const groups = groupByBoard(items);

    return {
      success: true,
      data: { groups, total: items.length },
    };
  });
}
