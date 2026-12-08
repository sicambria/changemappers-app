'use client';

import { useState, useRef, useEffect, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import RDGMultiSelect from '@/components/features/pitch/RDGMultiSelect';
import type { WizardField } from './config/wizard-types';

type RDGOption = { id: string; key: string; label: string; labelHu: string | null; category: string };

type Props = {
  field: WizardField;
  value: unknown;
  onChange: (value: unknown) => void;
  error?: string;
  rdgOptions?: RDGOption[];
  suggestions?: string[];
};

// Value coercers — extracted so the dispatcher function stays simple
const asStr = (v: unknown): string => (typeof v === 'string' ? v : '');
const asArr = (v: unknown): string[] => (Array.isArray(v) ? (v as string[]) : []);
const asBool = (v: unknown): boolean => v === true;
const resolveLabel = (field: WizardField, t: (k: string) => string): string => (field.labelKey ? t(field.labelKey) : t(`fields.${field.name}`));
const resolvePlaceholder = (field: WizardField, t: (k: string) => string): string | undefined => (field.placeholderKey ? t(field.placeholderKey) : undefined);

function FieldWrapper({ label, error, children, inputId }: Readonly<{ label: string; error?: string; children: React.ReactNode; inputId?: string }>) {
  return (
    <div>
      {inputId ? (
        <label htmlFor={inputId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{label}</label>
      ) : (
        <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{label}</span>
      )}
      {children}
      {error && <p role="alert" className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}

function WizardSelectField({ label, value, optionsKey, onChange, error, inputId }: Readonly<{
  label: string; value: string; optionsKey?: string; onChange: (v: string) => void; error?: string; inputId?: string;
}>) {
  const { t } = useTranslation('pitch-wizard');
  const opts = optionsKey ? (t(optionsKey, { returnObjects: true }) as Array<{ value: string; label: string }>) : [];
  return (
    <FieldWrapper label={label} error={error} inputId={inputId}>
      <select id={inputId} value={value} onChange={e => onChange(e.target.value)} className="w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-sm">
        <option value="">{t('fields.selectPlaceholder')}</option>
        {Array.isArray(opts) && opts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </FieldWrapper>
  );
}

function WizardMultiComboboxField({ label, value, optionsKey, onChange, error }: Readonly<{
  label: string; value: string[]; optionsKey?: string; onChange: (v: string[]) => void; error?: string;
}>) {
  const { t } = useTranslation('pitch-wizard');
  const opts = optionsKey ? (t(optionsKey, { returnObjects: true }) as Array<{ value: string; label: string }>) : [];
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter(x => x !== v) : [...value, v]);
  const groupLabelId = useId();
  return (
    <div>
      <span id={groupLabelId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{label}</span>
      <fieldset className="flex flex-wrap gap-2 min-w-0 border-0 p-0 m-0" aria-labelledby={groupLabelId}>
        {Array.isArray(opts) && opts.map(o => (
          <button key={o.value} type="button" aria-pressed={value.includes(o.value)} onClick={() => toggle(o.value)} className={`px-3 py-1 rounded-full text-sm border transition-colors ${value.includes(o.value) ? 'bg-emerald-600 text-white border-emerald-600' : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300'}`}>{o.label}</button>
        ))}
      </fieldset>
      {error && <p role="alert" className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}

function WizardTextareaField({ label, value, onChange, placeholder, rows, maxLength, error, inputId }: Readonly<{
  label: string; value: string; onChange: (v: unknown) => void; placeholder?: string; rows?: number; maxLength?: number; error?: string; inputId?: string;
}>) {
  return (
    <FieldWrapper label={label} error={error} inputId={inputId}>
      <Textarea id={inputId} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={rows ?? 3} maxLength={maxLength} className="w-full" />
    </FieldWrapper>
  );
}

export default function WizardFieldRenderer({ field, value, onChange, error, rdgOptions = [], suggestions = [] }: Readonly<Props>) {
  const { t, i18n } = useTranslation('pitch-wizard');
  const label = resolveLabel(field, t);
  const placeholder = resolvePlaceholder(field, t);
  const fieldInputId = useId();

  if (field.type === 'text') return <FieldWrapper label={label} error={error} inputId={fieldInputId}><Input id={fieldInputId} value={asStr(value)} onChange={e => onChange(e.target.value)} placeholder={placeholder} maxLength={field.maxLength} /></FieldWrapper>;
  if (field.type === 'textarea') return <WizardTextareaField label={label} value={asStr(value)} onChange={onChange} placeholder={placeholder} rows={field.rows} maxLength={field.maxLength} error={error} inputId={fieldInputId} />;
  if (field.type === 'select') return <WizardSelectField label={label} value={asStr(value)} optionsKey={field.optionsKey} onChange={v => onChange(v)} error={error} inputId={fieldInputId} />;
  if (field.type === 'rdg-multi') return <FieldWrapper label={label}><RDGMultiSelect options={rdgOptions} value={asArr(value)} onChange={onChange as (v: string[]) => void} max={5} fieldLabel={label} language={i18n.language as 'hu' | 'en' | 'es'} error={error} /></FieldWrapper>;
  if (field.type === 'tags') return <WizardTagsInput label={label} value={asArr(value)} onChange={onChange as (v: string[]) => void} suggestions={suggestions} maxTags={field.maxTags} error={error} placeholder={placeholder} inputId={fieldInputId} />;
  if (field.type === 'toggle') return <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={asBool(value)} onChange={e => onChange(e.target.checked)} className="h-4 w-4 rounded border-gray-300 text-emerald-600" /><span className="text-sm text-gray-700 dark:text-gray-300">{label}</span></label>;
  if (field.type === 'multi-combobox') return <WizardMultiComboboxField label={label} value={asArr(value)} optionsKey={field.optionsKey} onChange={v => onChange(v)} error={error} />;
  return null;
}

function WizardTagsInput({ label, value, onChange, suggestions, maxTags = 5, error, placeholder, inputId }: Readonly<{
  label: string; value: string[]; onChange: (v: string[]) => void;
  suggestions: string[]; maxTags?: number; error?: string; placeholder?: string; inputId?: string;
}>) {
  const { t } = useTranslation('pitch-wizard');
  const [input, setInput] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = suggestions.filter(s => s.toLowerCase().startsWith(input.toLowerCase()) && !value.includes(s));

  const add = (tag: string) => {
    const clean = tag.trim().toLowerCase();
    if (clean && !value.includes(clean) && value.length < maxTags) {
      onChange([...value, clean]);
      setInput('');
      setShowSuggestions(false);
    }
  };

  const handleKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === ',') && input.trim()) { e.preventDefault(); add(input); }
    if (e.key === 'Backspace' && !input && value.length > 0) onChange(value.slice(0, -1));
  };

  useEffect(() => { setShowSuggestions(input.length > 0 && filtered.length > 0); }, [input, filtered.length]);

  return (
    <div>
      <label htmlFor={inputId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{label}</label>
      <div className="flex flex-wrap gap-1 mb-2">
        {value.map(tag => (
          <span key={tag} className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 text-sm">
            {tag}
            <button type="button" onClick={() => onChange(value.filter(t => t !== tag))} aria-label={t('fields.removeTag', { tag })} className="ml-1 text-emerald-600 hover:text-red-500">×</button>
          </span>
        ))}
      </div>
      {value.length < maxTags && (
        <div className="relative">
          <Input id={inputId} ref={inputRef} value={input} onChange={e => setInput(e.target.value)} onKeyDown={handleKey} placeholder={placeholder ?? t('fields.tagsPlaceholder')} />
          {showSuggestions && (
            <ul className="absolute z-10 mt-1 w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-md shadow-lg max-h-40 overflow-auto">
              {filtered.slice(0, 8).map(s => <li key={s}><button type="button" className="w-full text-left px-3 py-1.5 text-sm hover:bg-emerald-50 dark:hover:bg-emerald-900" onMouseDown={() => add(s)}>{s}</button></li>)}
            </ul>
          )}
        </div>
      )}
      {error && <p role="alert" className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}
