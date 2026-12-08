'use client';

import { ExternalLink, Globe, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui';

const WORLD_MONITOR_URL = 'https://www.worldmonitor.app/dashboard';

export default function WorldMonitorClient() {
  const { t } = useTranslation('common');
  const [isIframeLoaded, setIsIframeLoaded] = useState(false);

  return (
    <main className="mx-auto flex min-h-[calc(100vh-120px)] w-full max-w-7xl flex-col px-4 py-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <Globe className="h-6 w-6 text-primary" aria-hidden="true" />
            <h1 className="text-2xl font-semibold tracking-normal">{t('worldMonitor.title')}</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{t('worldMonitor.subtitle')}</p>
        </div>
        <a
          href={WORLD_MONITOR_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
          data-testid="world-monitor-open-external"
        >
          {t('worldMonitor.openExternal')}
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>

      {isIframeLoaded ? (
        <div className="relative min-h-[600px] flex-1 overflow-hidden rounded-md border bg-background md:min-h-[720px]">
          <iframe
            src={WORLD_MONITOR_URL}
            title={t('worldMonitor.iframeTitle')}
            className="h-full min-h-[600px] w-full md:min-h-[720px]"
            loading="lazy"
            referrerPolicy="no-referrer"
            allow="fullscreen"
            data-testid="world-monitor-iframe"
          />
        </div>
      ) : (
        <Card className="mx-auto w-full max-w-3xl" data-testid="world-monitor-consent">
          <CardHeader>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <CardTitle>{t('worldMonitor.privacyTitle')}</CardTitle>
                <CardDescription>{t('worldMonitor.subtitle')}</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('worldMonitor.privacyBody')}</p>
            <Button type="button" onClick={() => setIsIframeLoaded(true)}>
              {t('worldMonitor.load')}
            </Button>
          </CardContent>
        </Card>
      )}
    </main>
  );
}
