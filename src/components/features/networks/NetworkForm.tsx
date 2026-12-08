'use client';

import { useState } from 'react';
import { useForm, type UseFormRegister, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { toast } from 'sonner';
import {
    Button,
    Input,
    Textarea,
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
    Label,
    Alert, AlertDescription,
} from '@/components/ui';
import { createNetworkAction } from '@/app/actions/network';
import { useAuth } from '@/components/providers';
import { useValidationErrors } from '@/hooks/useValidationErrors';
import { NetworkType } from '@/lib/prisma-shared';

const NETWORK_TYPE_KEYS = [
    NetworkType.SAME_ACTIVITY,
    NetworkType.THEME,
    NetworkType.NETWORK_OF_NETWORKS,
    NetworkType.GEOGRAPHIC,
    NetworkType.SECTOR,
    NetworkType.FUNDER_COALITION,
    NetworkType.MOVEMENT,
];

const networkFormSchema = z.object({
    name: z.string().min(2).max(120),
    description: z.string().max(2000).optional().or(z.literal('')),
    type: z.enum(NetworkType, { message: 'Please select a network type' }),
    website: z.url().max(300).optional().or(z.literal('')),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
});

type FormData = z.infer<typeof networkFormSchema>;

// Empty numeric input -> undefined (not NaN) so optional() accepts a blank field.
const toOptionalNumber = (value: string) => (value === '' ? undefined : Number(value));

interface NetworkFormFieldsProps {
    register: UseFormRegister<FormData>;
    errors: FieldErrors<FormData>;
    t: TFunction<'networks'>;
}

function NetworkFormFields({ register, errors, t }: Readonly<NetworkFormFieldsProps>) {
    return (
        <>
            <div className="space-y-2">
                <Label htmlFor="name">{t('networks.form.nameLabel')} *</Label>
                <Input id="name" {...register('name')} placeholder={t('networks.form.namePlaceholder')} />
                {errors.name && <p className="text-destructive text-sm">{errors.name.message}</p>}
            </div>

            <div className="space-y-2">
                <Label htmlFor="type">{t('networks.form.typeLabel')} *</Label>
                <Select id="type" {...register('type')} defaultValue="">
                    <SelectTrigger>
                        <SelectValue placeholder={t('networks.form.typePlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                        {NETWORK_TYPE_KEYS.map((key) => (
                            <SelectItem key={key} value={key}>{t(`networks.types.${key}`)}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                {errors.type && <p className="text-destructive text-sm">{errors.type.message}</p>}
            </div>

            <div className="space-y-2">
                <Label htmlFor="description">{t('networks.form.descriptionLabel')}</Label>
                <Textarea
                    id="description"
                    {...register('description')}
                    placeholder={t('networks.form.descriptionPlaceholder')}
                    className="min-h-[120px]"
                />
                {errors.description && <p className="text-destructive text-sm">{errors.description.message}</p>}
            </div>

            <div className="space-y-2">
                <Label htmlFor="website">{t('networks.form.websiteLabel')}</Label>
                <Input id="website" {...register('website')} placeholder={t('networks.form.websitePlaceholder')} />
                {errors.website && <p className="text-destructive text-sm">{errors.website.message}</p>}
            </div>

            <div className="space-y-2">
                <Label>{t('networks.form.locationHint')}</Label>
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                        <Label htmlFor="latitude">{t('networks.form.latitudeLabel')}</Label>
                        <Input id="latitude" type="number" step="any" {...register('latitude', { setValueAs: toOptionalNumber })} />
                        {errors.latitude && <p className="text-destructive text-sm">{errors.latitude.message}</p>}
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="longitude">{t('networks.form.longitudeLabel')}</Label>
                        <Input id="longitude" type="number" step="any" {...register('longitude', { setValueAs: toOptionalNumber })} />
                        {errors.longitude && <p className="text-destructive text-sm">{errors.longitude.message}</p>}
                    </div>
                </div>
            </div>
        </>
    );
}

export function NetworkForm() {
    const { t } = useTranslation('networks');
    const router = useRouter();
    const { user } = useAuth();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const { formError, setErrors, clearErrors } = useValidationErrors();

    const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
        resolver: zodResolver(networkFormSchema),
        defaultValues: { type: undefined },
        mode: 'onTouched',
    });

    const onSubmit = async (data: FormData) => {
        if (!user) {
            setErrors({ success: false, error: t('networks.form.loginRequired') });
            return;
        }

        setIsSubmitting(true);
        clearErrors();

        try {
            const result = await createNetworkAction({
                name: data.name,
                description: data.description || undefined,
                type: data.type,
                website: data.website || undefined,
                latitude: data.latitude,
                longitude: data.longitude,
            });

            if (result.success && result.data) {
                toast.success(t('networks.form.createSuccess'));
                router.push(`/networks/${result.data.id}`);
                router.refresh();
            } else {
                setErrors({ success: false, error: result.error || t('networks.form.genericError') });
            }
        } catch {
            setErrors({ success: false, error: t('networks.form.genericError') });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 max-w-2xl mx-auto p-6 bg-card rounded-xl shadow-sm border">
            <h1 className="text-2xl font-bold border-b pb-4">
                {t('networks.form.createTitle')}
            </h1>

            {formError && (
                <Alert variant="destructive">
                    <AlertDescription>{formError}</AlertDescription>
                </Alert>
            )}

            <NetworkFormFields register={register} errors={errors} t={t} />

            <div className="pt-4 flex gap-4 justify-end border-t">
                <Button type="button" variant="outline" onClick={() => router.back()}>
                    {t('networks.form.cancel')}
                </Button>
                <Button type="submit" disabled={isSubmitting} size="lg">
                    {isSubmitting ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            {t('networks.form.creating')}
                        </>
                    ) : t('networks.form.createSubmit')}
                </Button>
            </div>
        </form>
    );
}
