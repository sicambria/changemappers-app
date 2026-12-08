'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, Button, Input } from '@/components/ui';
import { useTranslation } from 'react-i18next';
import {
  adminGetAllInvitesAction,
  adminGetInviteStatsAction,
  adminResendInviteAction,
  adminRevokeInviteAction,
} from '@/app/actions/admin/invite';
import { SearchIcon, ChevronLeftIcon, ChevronRightIcon, TicketIcon, SendIcon, Trash2Icon } from 'lucide-react';

interface InviteRow {
  id: string;
  code: string;
  status: string;
  expiresAt: Date;
  recipientEmail: string | null;
  resendCount: number;
  profileType: string | null;
}

function InviteStats({ total, byStatus }: Readonly<{ total: number; byStatus: Record<string, number> }>) {
  const { t } = useTranslation('admin');
  return (
    <div className="flex flex-wrap gap-2 text-xs">
      <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-1 font-medium">
        {t('registrations.manageInvites.statsTotal', { count: total })}
      </span>
      {Object.entries(byStatus).map(([status, count]) => (
        <span key={status} className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-1 text-gray-600 dark:text-gray-300">
          {status}: {count}
        </span>
      ))}
    </div>
  );
}

interface RowActionsProps {
  row: InviteRow;
  disabled: boolean;
  onResend: (inviteId: string) => void;
  onRevoke: (invite: InviteRow) => void;
}

function InviteRowActions({ row, disabled, onResend, onRevoke }: Readonly<RowActionsProps>) {
  const { t } = useTranslation('admin');
  return (
    <div className="flex items-center gap-1">
      <Button
        size="sm"
        variant="outline"
        onClick={() => onResend(row.id)}
        disabled={disabled}
        className="h-7 px-2 text-xs"
        aria-label={t('registrations.manageInvites.resendAria', { code: row.code })}
      >
        <SendIcon className="w-3.5 h-3.5 mr-1" />
        {t('registrations.manageInvites.resend')}
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() => onRevoke(row)}
        disabled={disabled}
        className="h-7 px-2 text-xs text-red-600 hover:text-red-700 dark:text-red-400"
        aria-label={t('registrations.manageInvites.revokeAria', { code: row.code })}
      >
        <Trash2Icon className="w-3.5 h-3.5 mr-1" />
        {t('registrations.manageInvites.revoke')}
      </Button>
    </div>
  );
}

interface PagerProps {
  page: number;
  totalPages: number;
  loading: boolean;
  onPage: (page: number) => void;
}

function InvitePager({ page, totalPages, loading, onPage }: Readonly<PagerProps>) {
  const { t } = useTranslation('admin');
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between px-1 py-2">
      <span className="text-xs text-gray-500">
        {t('manage.pagination', { current: page, total: totalPages })}
      </span>
      <div className="flex items-center gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() => onPage(page - 1)}
          disabled={page <= 1 || loading}
          className="h-7 w-7 p-0"
        >
          <ChevronLeftIcon className="w-3.5 h-3.5" />
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onPage(page + 1)}
          disabled={page >= totalPages || loading}
          className="h-7 w-7 p-0"
        >
          <ChevronRightIcon className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
}

export function AdminInviteManagement() {
  const { t } = useTranslation('admin');
  const translateRef = useRef(t);
  useEffect(() => { translateRef.current = t; }); // §1B: mirror latest t for effects/callbacks below; no deps array on purpose
  const [rows, setRows] = useState<InviteRow[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<{ total: number; byStatus: Record<string, number> }>({ total: 0, byStatus: {} });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchData = useCallback(async (p: number, q: string) => {
    setLoading(true);
    setError(null);
    const [listRes, statsRes] = await Promise.all([
      adminGetAllInvitesAction({ page: p, limit: 20, search: q || undefined }),
      adminGetInviteStatsAction(),
    ]);
    if (listRes.success && listRes.data) {
      setRows(listRes.data.invites as InviteRow[]);
      setTotal(listRes.data.total);
      setPage(listRes.data.page);
      setTotalPages(listRes.data.totalPages);
    } else {
      setError(listRes.error ?? translateRef.current('registrations.manageInvites.loadingError'));
    }
    if (statsRes.success && statsRes.data) {
      setStats({ total: statsRes.data.total, byStatus: statsRes.data.byStatus as Record<string, number> });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    setPage(1);
    fetchData(1, debouncedSearch);
  }, [debouncedSearch, fetchData]);

  const resendInvite = async (inviteId: string) => {
    setActingId(inviteId);
    setMessage(null);
    setError(null);
    const res = await adminResendInviteAction({ inviteId });
    if (res.success) {
      setMessage(t('registrations.manageInvites.resendSuccess'));
      await fetchData(page, debouncedSearch);
    } else {
      setError(res.error ?? t('registrations.manageInvites.resendError'));
    }
    setActingId(null);
  };

  const revokeInvite = async (invite: InviteRow) => {
    const reason = globalThis.prompt(t('registrations.manageInvites.revokeReasonPrompt', { code: invite.code }));
    if (reason === null) return;
    setActingId(invite.id);
    setMessage(null);
    setError(null);
    const res = await adminRevokeInviteAction({ inviteId: invite.id, reason });
    if (res.success) {
      setMessage(t('registrations.manageInvites.revokeSuccess'));
      await fetchData(page, debouncedSearch);
    } else {
      setError(res.error ?? t('registrations.manageInvites.revokeError'));
    }
    setActingId(null);
  };

  const goToPage = useCallback((p: number) => {
    setPage(p);
    fetchData(p, debouncedSearch);
  }, [fetchData, debouncedSearch]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <TicketIcon className="w-4 h-4 text-emerald-500" />
          {t('registrations.manageInvites.title')}
        </CardTitle>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {t('registrations.manageInvites.description')}
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <InviteStats total={stats.total} byStatus={stats.byStatus} />
        <div className="relative w-full sm:w-64">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('registrations.manageInvites.searchPlaceholder')}
            className="pl-8 h-8 text-sm"
            aria-label={t('registrations.manageInvites.searchPlaceholder')}
          />
        </div>
        {message && <p className="text-sm text-emerald-600 dark:text-emerald-400">{message}</p>}
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 dark:border-gray-800 text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                <th className="px-4 py-3 text-left font-medium">{t('registrations.manageInvites.code')}</th>
                <th className="px-4 py-3 text-left font-medium">{t('registrations.manageInvites.status')}</th>
                <th className="px-4 py-3 text-left font-medium">{t('registrations.manageInvites.recipient')}</th>
                <th className="px-4 py-3 text-left font-medium">{t('registrations.manageInvites.expires')}</th>
                <th className="px-4 py-3 text-left font-medium">{t('registrations.actions')}</th>
              </tr>
            </thead>
            <tbody className={loading ? 'opacity-50 pointer-events-none' : ''}>
              {rows.length === 0 && !loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                    {debouncedSearch ? t('registrations.noResults') : t('registrations.manageInvites.empty')}
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="border-b border-gray-50 dark:border-gray-800/50 hover:bg-gray-50 dark:hover:bg-gray-800/30 transition-colors">
                    <td className="px-4 py-3">
                      <code className="text-xs bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 rounded font-mono text-gray-700 dark:text-gray-300">
                        {row.code}
                      </code>
                    </td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{row.status}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-300 max-w-[200px] truncate">
                      {row.recipientEmail ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-gray-500 dark:text-gray-400 whitespace-nowrap">
                      {new Date(row.expiresAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <InviteRowActions row={row} disabled={actingId === row.id || loading} onResend={resendInvite} onRevoke={revokeInvite} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <InvitePager page={page} totalPages={totalPages} loading={loading} onPage={goToPage} />
        {!loading && (
          <span className="text-xs font-normal text-gray-400">({t('manage.totalResults', { count: total })})</span>
        )}
      </CardContent>
    </Card>
  );
}
