'use client';

import { useLanguage } from '@/components/providers/LanguageProvider';

interface ToolIframeClientProps {
  toolPath: string;
  title: string;
  bgColor?: string;
}

export function ToolIframeClient({ toolPath, title, bgColor = 'bg-stone-50' }: Readonly<ToolIframeClientProps>) {
  const { language } = useLanguage();
  const lang = language.split('-')[0] || 'hu';
  const src = `${toolPath}?lang=${lang}`;

  return (
    <div className={`min-h-screen ${bgColor}`}>
      <iframe
        src={src}
        className="w-full h-screen border-0"
        title={title}
        // allow-scripts + allow-same-origin: page logic + localStorage/blob
        // downloads. allow-popups (+escape): the 4 static target=_blank
        // outbound links. allow-modals: print button + alert fallbacks.
        // Deliberately absent: allow-forms (no submit paths — JS-only form
        // reads), allow-top-navigation. See plan honesty probe / F1.
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-modals"
      />
    </div>
  );
}
