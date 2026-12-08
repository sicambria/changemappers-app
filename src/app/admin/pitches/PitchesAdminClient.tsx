'use client';

import { LightbulbIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ContentAdminTable, type ContentColumn, type ContentRow } from '@/components/features/admin/ContentAdminTable';
import { adminUpdatePitchAction, adminDeletePitchAction } from '@/app/actions/admin/content-management';

interface PitchAdminItem {
  id: string;
  name: string;
  summary: string;
  status: string;
  ownerName: string;
}

const PITCH_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;

export function PitchesAdminClient({ initial }: Readonly<{ initial: PitchAdminItem[] }>) {
  const { t } = useTranslation('admin');

  const columns: ContentColumn[] = [
    { key: 'name', label: t('contentManagement.pitch.name'), editable: true },
    { key: 'summary', label: t('contentManagement.pitch.summary'), editable: true },
    {
      key: 'status',
      label: t('contentManagement.pitch.status'),
      editable: true,
      options: PITCH_STATUSES.map((s) => ({ value: s, label: s })),
    },
  ];

  const rows: ContentRow[] = initial.map((p) => ({
    id: p.id,
    owner: p.ownerName,
    fields: { name: p.name, summary: p.summary, status: p.status },
  }));

  return (
    <ContentAdminTable
      title={t('contentManagement.pitch.title')}
      icon={<LightbulbIcon className="h-5 w-5 text-emerald-500" />}
      columns={columns}
      initialRows={rows}
      onSave={(id, fields) =>
        adminUpdatePitchAction(id, {
          name: fields.name,
          summary: fields.summary,
          status: fields.status as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED',
        })
      }
      onDelete={adminDeletePitchAction}
    />
  );
}
