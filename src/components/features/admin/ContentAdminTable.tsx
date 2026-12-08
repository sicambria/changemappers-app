'use client';

// Generic admin "manage any" table for content moderation (Pitch / Initiative /
// MentoringRequest). Renders rows with an inline edit form (a configurable field subset)
// and a soft-delete action. Cross-user authorization is enforced server-side in the
// actions; this is purely the moderation UI.

import { useState, type ReactNode, type Dispatch, type SetStateAction } from 'react';
import { Trash2Icon, PencilIcon, CheckIcon, XIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

export interface ContentRow {
  id: string;
  owner: string;
  fields: Record<string, string>;
}

export interface ContentColumn {
  key: string;
  label: string;
  editable?: boolean;
  options?: ReadonlyArray<{ value: string; label: string }>;
}

interface ContentAdminTableProps {
  title: string;
  icon: ReactNode;
  columns: ReadonlyArray<ContentColumn>;
  initialRows: ContentRow[];
  onSave: (id: string, fields: Record<string, string>) => Promise<{ success: boolean }>;
  onDelete: (id: string) => Promise<{ success: boolean }>;
}

// Single in-flight save/remove guard shared by all rows: while `savingId` is set,
// every row button is disabled and re-entrant saves short-circuit.
function useContentRowActions({ onSave, onDelete, draft, setRows, setEditingId, t }: Readonly<{
  onSave: (id: string, fields: Record<string, string>) => Promise<{ success: boolean }>;
  onDelete: (id: string) => Promise<{ success: boolean }>;
  draft: Record<string, string>;
  setRows: Dispatch<SetStateAction<ContentRow[]>>;
  setEditingId: Dispatch<SetStateAction<string | null>>;
  t: TFunction;
}>) {
  const [savingId, setSavingId] = useState<string | null>(null);

  const save = async (id: string) => {
    if (savingId !== null) return;
    setSavingId(id);
    try {
      const result = await onSave(id, draft);
      if (result.success) {
        setRows((prev) => prev.map((r) => (r.id === id ? { ...r, fields: { ...r.fields, ...draft } } : r)));
        setEditingId(null);
      }
    } finally {
      setSavingId(null);
    }
  };

  const remove = async (id: string) => {
    if (!globalThis.confirm(t('contentManagement.confirmDelete'))) return;
    if (savingId !== null) return;
    setSavingId(id);
    try {
      const result = await onDelete(id);
      if (result.success) setRows((prev) => prev.filter((r) => r.id !== id));
    } finally {
      setSavingId(null);
    }
  };

  return { savingId, save, remove };
}

export function ContentAdminTable(props: Readonly<ContentAdminTableProps>) {
  const { title, icon, columns, initialRows, onSave, onDelete } = props;
  const { t } = useTranslation('admin');
  const [rows, setRows] = useState<ContentRow[]>(initialRows);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const { savingId, save, remove } = useContentRowActions({ onSave, onDelete, draft, setRows, setEditingId, t });

  // Plain render-time handlers (not memoized): they consume `t`/`draft`, which are not
  // identity-stable, and are only used as onClick callbacks (ACTIVE_DEV_RULES §1B).
  const beginEdit = (row: ContentRow) => {
    setEditingId(row.id);
    setDraft({ ...row.fields });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        {icon}
        <h1 className="text-xl font-semibold text-gray-900 dark:text-white">{title}</h1>
      </div>
      <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
          <thead className="bg-gray-50 dark:bg-gray-900">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-gray-500">{c.label}</th>
              ))}
              <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-gray-500">{t('contentManagement.owner')}</th>
              <th className="px-4 py-2.5 text-right text-xs font-medium uppercase tracking-wider text-gray-500">{t('contentManagement.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
            {rows.map((row) => (
              <ContentAdminRow
                key={row.id}
                row={row}
                columns={columns}
                editing={editingId === row.id}
                busy={savingId !== null}
                draft={draft}
                setDraft={setDraft}
                onEdit={() => beginEdit(row)}
                onSave={() => save(row.id)}
                onCancel={() => setEditingId(null)}
                onDelete={() => remove(row.id)}
              />
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + 2} className="px-4 py-8 text-center text-sm text-gray-500">
                  {t('contentManagement.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface ContentAdminRowProps {
  row: ContentRow;
  columns: ReadonlyArray<ContentColumn>;
  editing: boolean;
  busy: boolean;
  draft: Record<string, string>;
  setDraft: (updater: (prev: Record<string, string>) => Record<string, string>) => void;
  onEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete: () => void;
}

function ContentAdminRow(props: Readonly<ContentAdminRowProps>) {
  const { row, columns, editing, busy, draft, setDraft, onEdit, onSave, onCancel, onDelete } = props;
  return (
    <tr className="hover:bg-gray-50 dark:hover:bg-gray-800/50 align-top">
      {columns.map((c) => (
        <td key={c.key} className="px-4 py-2.5 text-sm text-gray-900 dark:text-white max-w-[260px]">
          {editing && c.editable ? (
            <ContentFieldEditor column={c} value={draft[c.key] ?? ''} onChange={(v) => setDraft((p) => ({ ...p, [c.key]: v }))} />
          ) : (
            <span className="block truncate">{row.fields[c.key] || '—'}</span>
          )}
        </td>
      ))}
      <td className="px-4 py-2.5 text-sm text-gray-500 dark:text-gray-400">{row.owner}</td>
      <td className="px-4 py-2.5 text-right whitespace-nowrap">
        {editing ? (
          <span className="inline-flex gap-1">
            <button onClick={onSave} disabled={busy} className="p-1 text-green-500 hover:text-green-600 disabled:opacity-50" aria-label="Save"><CheckIcon className="h-4 w-4" /></button>
            <button onClick={onCancel} disabled={busy} className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-50" aria-label="Cancel"><XIcon className="h-4 w-4" /></button>
          </span>
        ) : (
          <span className="inline-flex gap-1">
            <button onClick={onEdit} disabled={busy} className="p-1 text-gray-400 hover:text-blue-500 disabled:opacity-50" aria-label="Edit"><PencilIcon className="h-3.5 w-3.5" /></button>
            <button onClick={onDelete} disabled={busy} className="p-1 text-gray-400 hover:text-red-500 disabled:opacity-50" aria-label="Delete"><Trash2Icon className="h-3.5 w-3.5" /></button>
          </span>
        )}
      </td>
    </tr>
  );
}

function ContentFieldEditor(props: Readonly<{ column: ContentColumn; value: string; onChange: (v: string) => void }>) {
  const { column, value, onChange } = props;
  const cls = 'w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-2 py-1 text-sm';
  if (column.options) {
    return (
      <select value={value} onChange={(e) => onChange(e.target.value)} className={cls}>
        {column.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  }
  return <input value={value} onChange={(e) => onChange(e.target.value)} className={cls} />;
}
