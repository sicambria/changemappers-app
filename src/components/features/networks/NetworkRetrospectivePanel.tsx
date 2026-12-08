'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Card, CardHeader, CardTitle, CardContent, Button, Input, Textarea, Label } from '@/components/ui';
import { Loader2, Trash2 } from 'lucide-react';
import { createNetworkRetrospectiveAction, deleteNetworkRetrospectiveAction } from '@/app/actions/network-retrospective';

export interface NetworkRetrospectiveItem {
    id: string;
    title: string;
    publicNarrative: string;
    createdAt: string;
    authorName: string;
}

interface NetworkRetrospectivePanelProps {
    networkId: string;
    canManage: boolean;
    retrospectives: NetworkRetrospectiveItem[];
}

function useRetroForm(networkId: string, onDone: () => void) {
    const { t } = useTranslation('networks');
    const [title, setTitle] = useState('');
    const [narrative, setNarrative] = useState('');
    const [saving, setSaving] = useState(false);

    const submit = async () => {
        setSaving(true);
        const result = await createNetworkRetrospectiveAction({ networkId, title, publicNarrative: narrative });
        if (result.success) {
            toast.success(t('networks.retro.saveSuccess'));
            setTitle('');
            setNarrative('');
            onDone();
        } else {
            toast.error(result.error);
        }
        setSaving(false);
    };

    return { t, title, setTitle, narrative, setNarrative, saving, submit };
}

function RetroForm({ networkId, onDone }: Readonly<{ networkId: string; onDone: () => void }>) {
    const { t, title, setTitle, narrative, setNarrative, saving, submit } = useRetroForm(networkId, onDone);
    return (
        <div className="space-y-3 rounded-lg border border-gray-200 p-4 dark:border-gray-800">
            <div className="space-y-1">
                <Label htmlFor="retro-title">{t('networks.retro.titleLabel')}</Label>
                <Input id="retro-title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('networks.retro.titlePlaceholder')} />
            </div>
            <div className="space-y-1">
                <Label htmlFor="retro-narrative">{t('networks.retro.narrativeLabel')}</Label>
                <Textarea id="retro-narrative" name="publicNarrative" rows={4} value={narrative} onChange={(e) => setNarrative(e.target.value)} placeholder={t('networks.retro.narrativePlaceholder')} />
            </div>
            <Button size="sm" onClick={submit} disabled={saving || title.trim().length < 2 || narrative.trim().length === 0}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                <span className={saving ? 'ml-2' : ''}>{saving ? t('networks.retro.submitting') : t('networks.retro.submit')}</span>
            </Button>
        </div>
    );
}

export function NetworkRetrospectivePanel({ networkId, canManage, retrospectives }: Readonly<NetworkRetrospectivePanelProps>) {
    const { t } = useTranslation('networks');
    const router = useRouter();
    const [deleting, setDeleting] = useState<string | null>(null);

    const handleDelete = async (id: string) => {
        if (!confirm(t('networks.retro.deleteConfirm'))) return;
        setDeleting(id);
        const result = await deleteNetworkRetrospectiveAction(id);
        if (result.success) {
            router.refresh();
        } else {
            toast.error(result.error);
        }
        setDeleting(null);
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-lg">{t('networks.retro.title')}</CardTitle>
                <p className="text-sm text-gray-500 dark:text-gray-400">{t('networks.retro.subtitle')}</p>
            </CardHeader>
            <CardContent className="space-y-4">
                {canManage && <RetroForm networkId={networkId} onDone={() => router.refresh()} />}
                {retrospectives.length === 0 ? (
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t('networks.retro.empty')}</p>
                ) : (
                    <ul className="space-y-3">
                        {retrospectives.map((retro) => (
                            <li key={retro.id} className="rounded-lg border border-gray-200 p-4 dark:border-gray-800">
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <h3 className="font-semibold text-gray-900 dark:text-gray-100">{retro.title}</h3>
                                        <p className="text-xs text-gray-500 dark:text-gray-400">{retro.authorName} · {new Date(retro.createdAt).toLocaleDateString()}</p>
                                    </div>
                                    {canManage && (
                                        <Button size="sm" variant="ghost" className="text-red-500 hover:text-red-600" onClick={() => handleDelete(retro.id)} disabled={deleting === retro.id}>
                                            {deleting === retro.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                                            <span className="ml-1">{t('networks.retro.deleteButton')}</span>
                                        </Button>
                                    )}
                                </div>
                                <p className="mt-2 whitespace-pre-line text-sm text-gray-700 dark:text-gray-300">{retro.publicNarrative}</p>
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
        </Card>
    );
}
