'use client';

import { MessageSquareIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ContentAdminTable, type ContentColumn, type ContentRow } from '@/components/features/admin/ContentAdminTable';
import { adminUpdateMentoringRequestAction, adminDeleteMentoringRequestAction } from '@/app/actions/admin/content-management';

interface MentoringAdminItem {
  id: string;
  domain: string;
  guidanceSought: string;
  isWithdrawn: boolean;
  ownerName: string;
}

export function MentoringAdminClient({ initial }: Readonly<{ initial: MentoringAdminItem[] }>) {
  const { t } = useTranslation('admin');

  const columns: ContentColumn[] = [
    { key: 'domain', label: t('contentManagement.mentoring.domain'), editable: true },
    { key: 'guidanceSought', label: t('contentManagement.mentoring.guidanceSought'), editable: true },
    {
      key: 'isWithdrawn',
      label: t('contentManagement.mentoring.withdrawn'),
      editable: true,
      options: [
        { value: 'false', label: t('contentManagement.mentoring.active') },
        { value: 'true', label: t('contentManagement.mentoring.withdrawnLabel') },
      ],
    },
  ];

  const rows: ContentRow[] = initial.map((m) => ({
    id: m.id,
    owner: m.ownerName,
    fields: { domain: m.domain, guidanceSought: m.guidanceSought, isWithdrawn: String(m.isWithdrawn) },
  }));

  return (
    <ContentAdminTable
      title={t('contentManagement.mentoring.title')}
      icon={<MessageSquareIcon className="h-5 w-5 text-teal-500" />}
      columns={columns}
      initialRows={rows}
      onSave={(id, fields) =>
        adminUpdateMentoringRequestAction(id, {
          domain: fields.domain,
          guidanceSought: fields.guidanceSought,
          isWithdrawn: fields.isWithdrawn === 'true',
        })
      }
      onDelete={adminDeleteMentoringRequestAction}
    />
  );
}
