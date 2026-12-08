'use client';

import { RouteIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ContentAdminTable, type ContentColumn, type ContentRow } from '@/components/features/admin/ContentAdminTable';
import { adminUpdateInitiativeAction, adminDeleteInitiativeAction } from '@/app/actions/admin/content-management';

interface InitiativeAdminItem {
  id: string;
  title: string;
  description: string;
  state: string;
  ownerName: string;
}

const INITIATIVE_STATES = [
  'IMAGINED',
  'EXPLORING',
  'PLANNED',
  'IN_PROGRESS',
  'INTEGRATING',
  'COMPLETED',
  'ARCHIVED',
] as const;

export function InitiativesAdminClient({ initial }: Readonly<{ initial: InitiativeAdminItem[] }>) {
  const { t } = useTranslation('admin');

  const columns: ContentColumn[] = [
    { key: 'title', label: t('contentManagement.initiative.titleField'), editable: true },
    { key: 'description', label: t('contentManagement.initiative.description'), editable: true },
    {
      key: 'state',
      label: t('contentManagement.initiative.state'),
      editable: true,
      options: INITIATIVE_STATES.map((s) => ({ value: s, label: s })),
    },
  ];

  const rows: ContentRow[] = initial.map((i) => ({
    id: i.id,
    owner: i.ownerName,
    fields: { title: i.title, description: i.description, state: i.state },
  }));

  return (
    <ContentAdminTable
      title={t('contentManagement.initiative.title')}
      icon={<RouteIcon className="h-5 w-5 text-indigo-500" />}
      columns={columns}
      initialRows={rows}
      onSave={(id, fields) =>
        adminUpdateInitiativeAction(id, {
          title: fields.title,
          description: fields.description,
          state: fields.state as (typeof INITIATIVE_STATES)[number],
        })
      }
      onDelete={adminDeleteInitiativeAction}
    />
  );
}
