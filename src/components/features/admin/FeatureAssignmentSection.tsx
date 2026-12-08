'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { toast } from 'sonner';
import { UsersIcon, Loader2Icon } from 'lucide-react';
import {
  grantFeatureAssignmentAction,
  revokeFeatureAssignmentAction,
  grantCohortAssignmentAction,
  revokeCohortAssignmentAction,
  listFeatureAssignmentsAction,
  type FeatureAssignee,
} from '@/app/actions/admin/experimental-features';

// Targeted-rollout (dark-deploy cohort) management for one feature. Cohorts are
// server-driven (listFeatureAssignmentsAction returns the vocabulary) so this
// client component never imports the server-only flag lib.
export function FeatureAssignmentSection({ slug }: Readonly<{ slug: string }>) {
  const { t } = useTranslation(['admin', 'common']);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [assignees, setAssignees] = useState<FeatureAssignee[] | null>(null);
  const [cohorts, setCohorts] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = async () => {
    setLoading(true);
    const result = await listFeatureAssignmentsAction(slug);
    if (result.success && result.data) {
      setAssignees(result.data.assignees);
      setCohorts(result.data.cohorts);
    } else {
      toast.error(t('experimental.assignLoadError'));
    }
    setLoading(false);
  };

  const toggle = async () => {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (assignees === null) {
      await refresh();
    }
  };

  const sectionId = `feature-assignments-${slug}`;
  const grantedRoles = new Set((assignees ?? []).map((a) => a.role).filter((r): r is string => r !== null));

  return (
    <div className="border-t pt-3">
      <button
        type="button"
        onClick={toggle}
        className="flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        aria-expanded={open}
        aria-controls={sectionId}
      >
        <UsersIcon className="h-3.5 w-3.5" />
        {open ? t('experimental.assignHide') : t('experimental.assignShow')}
      </button>

      {open && (
        <div className="mt-3 space-y-3" id={sectionId}>
          <p className="text-[11px] text-muted-foreground">{t('experimental.assignDescription')}</p>

          {loading && assignees === null ? (
            <output className="flex items-center justify-center py-4">
              <Loader2Icon className="h-5 w-5 animate-spin text-muted-foreground" />
            </output>
          ) : (
            <>
              <AssigneeList
                assignees={assignees ?? []}
                busy={busy}
                onRevokeUser={(userId) => revokeUser(slug, userId, setBusy, refresh, t)}
                onRevokeCohort={(role) => revokeCohort(slug, role, setBusy, refresh, t)}
              />
              <GrantForm
                busy={busy !== null}
                onGrant={(email) => grantByEmail(slug, email, setBusy, refresh, t)}
              />              <CohortGrantList
                roles={cohorts.filter((role) => !grantedRoles.has(role))}
                busy={busy !== null}
                onGrant={(role) => grantCohort(slug, role, setBusy, refresh, t)}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}

type TFunction = (key: string) => string;
type BusySetter = (busy: string | null) => void;
type Refresher = () => Promise<void>;

async function grantByEmail(slug: string, email: string, setBusy: BusySetter, refresh: Refresher, t: TFunction): Promise<boolean> {
  setBusy('grant');
  const result = await grantFeatureAssignmentAction(slug, { targetEmail: email });
  if (result.success) {
    toast.success(t('experimental.assignGranted'));
    await refresh();
  } else {
    toast.error(t('experimental.assignGrantError'));
  }
  setBusy(null);
  return result.success;
}

async function revokeUser(slug: string, userId: string, setBusy: BusySetter, refresh: Refresher, t: TFunction) {
  setBusy(`user:${userId}`);
  const result = await revokeFeatureAssignmentAction(slug, userId);
  if (result.success) {
    toast.success(t('experimental.assignRevoked'));
    await refresh();
  } else {
    toast.error(t('experimental.assignRevokeError'));
  }
  setBusy(null);
}

async function grantCohort(slug: string, role: string, setBusy: BusySetter, refresh: Refresher, t: TFunction) {
  setBusy(`cohort:${role}`);
  const result = await grantCohortAssignmentAction(slug, role);
  if (result.success) {
    toast.success(t('experimental.assignGranted'));
    await refresh();
  } else {
    toast.error(t('experimental.assignGrantError'));
  }
  setBusy(null);
}

async function revokeCohort(slug: string, role: string, setBusy: BusySetter, refresh: Refresher, t: TFunction) {
  setBusy(`cohort:${role}`);
  const result = await revokeCohortAssignmentAction(slug, role);
  if (result.success) {
    toast.success(t('experimental.assignRevoked'));
    await refresh();
  } else {
    toast.error(t('experimental.assignRevokeError'));
  }
  setBusy(null);
}

function AssigneeList({
  assignees,
  busy,
  onRevokeUser,
  onRevokeCohort,
}: Readonly<{
  assignees: FeatureAssignee[];
  busy: string | null;
  onRevokeUser: (userId: string) => void;
  onRevokeCohort: (role: string) => void;
}>) {
  const { t } = useTranslation(['admin', 'common']);
  if (assignees.length === 0) {
    return <p className="text-[11px] text-muted-foreground italic">{t('experimental.assignEmpty')}</p>;
  }
  return (
    <ul className="space-y-1.5">
      {assignees.map((a) => {
        const key = a.userId ? `user:${a.userId}` : `cohort:${a.role}`;
        const busyKey = a.userId ? `user:${a.userId}` : `cohort:${a.role}`;
        return (
          <li key={key} className="flex items-center justify-between gap-2 rounded bg-muted/60 px-2 py-1.5">
            <span className="min-w-0 truncate text-[11px]">
              {a.role ? (
                <span className="font-medium">
                  {t('experimental.assignCohortLabel')}: {a.role}
                </span>
              ) : (
                <span title={a.userId ?? undefined}>{a.email ?? a.userId}</span>
              )}
            </span>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => (a.userId ? onRevokeUser(a.userId) : a.role && onRevokeCohort(a.role))}
              aria-label={`${t('experimental.assignRevoke')}: ${a.email ?? a.userId ?? a.role}`}
              className="shrink-0 text-[11px] font-medium text-destructive hover:underline disabled:opacity-50"
            >
              {busy === busyKey ? '…' : t('experimental.assignRevoke')}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function GrantForm({ busy, onGrant }: Readonly<{ busy: boolean; onGrant: (email: string) => Promise<boolean> }>) {
  const { t } = useTranslation(['admin', 'common']);
  const [email, setEmail] = useState('');
  const submit = async () => {
    const targetEmail = email.trim();
    if (!targetEmail || busy) return;
    const ok = await onGrant(targetEmail);
    if (ok) setEmail('');
  };
  return (
    <div className="flex items-center gap-2">
      <Input
        placeholder={t('experimental.assignEmailPlaceholder')}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') submit();
        }}
        aria-label={t('experimental.assignEmailLabel')}
        className="h-8 text-xs"
      />
      <Button size="sm" onClick={submit} disabled={busy || !email.trim()}>
        {t('experimental.assignGrant')}
      </Button>
    </div>
  );
}

function CohortGrantList({
  roles,
  busy,
  onGrant,
}: {
  roles: string[];
  busy: boolean;
  onGrant: (role: string) => void;
}) {
  const { t } = useTranslation(['admin', 'common']);
  return roles.map((role) => (
    <div key={role} className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-muted-foreground">
        {t('experimental.assignCohortLabel')}: {role}
      </span>
      <Button variant="outline" size="sm" onClick={() => onGrant(role)} disabled={busy}>
        {t('experimental.assignGrant')}
      </Button>
    </div>
  ));
}
