'use client';

import { useTranslation } from 'react-i18next';
import { CheckIcon, XIcon } from 'lucide-react';

interface PasswordRequirement {
key: string;
label: string;
met: boolean;
}

interface PasswordStrengthIndicatorProps {
password: string;
className?: string;
}

export function PasswordStrengthIndicator({
password,
className = ''
}: Readonly<PasswordStrengthIndicatorProps>) {
const { t } = useTranslation('validation');

const requirements: PasswordRequirement[] = [
  { key: 'minLength', label: t('password.minLength'), met: password.length >= 12 },
  { key: 'uppercase', label: t('password.uppercase'), met: /[A-Z]/.test(password) },
  { key: 'lowercase', label: t('password.lowercase'), met: /[a-z]/.test(password) },
  { key: 'number', label: t('password.number'), met: /\d/.test(password) },
  { key: 'special', label: t('password.special'), met: /[^A-Za-z0-9]/.test(password) },
];

  return (
    <div aria-live="polite" className={`space-y-1 mt-2 ${className}`}>
      {requirements.map((req) => (
        <div key={req.key} className="flex items-center gap-2 text-xs">
          {req.met ? (
        <CheckIcon aria-hidden="true" className="h-3 w-3 text-emerald-500" />
      ) : (
        <XIcon aria-hidden="true" className="h-3 w-3 text-gray-300" />
      )}
      <span className={req.met ? 'text-emerald-600' : 'text-gray-400'}>
        {req.label}
      </span>
        </div>
      ))}
    </div>
  );
}
