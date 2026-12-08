'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Card, CardContent } from '@/components/ui';
import { UserIcon, MapPinIcon } from 'lucide-react';
import { ConnectionRequestButton } from '@/components/features/connections/ConnectionRequestButton';
import { ActiveBadge } from '@/components/ui/ActiveBadge';
import { LanguageFlags } from '@/components/ui/LanguageFlags';
import { archetypeLabelKey } from '@/lib/profile-options';

export interface PeopleCardUser {
    id: string;
    displayName?: string;
    name?: string;
    profilePhoto?: string;
    city?: string;
    archetypes?: string[];
    values?: string[];
    interests?: string[];
    skillsOffered?: string[];
    supportNeeded?: string[];
    rdgAreas?: string[];
    enjoyDoing?: string;
    currentIntention?: string;
    isRecentlyActive?: boolean;
    primaryLanguage?: string | null;
    spokenLanguages?: string[] | null;
}

function ChipList({ items }: { readonly items: string[] }) {
    if (items.length === 0) return null;
    return (
        <div className="flex flex-wrap justify-center gap-1 mt-2">
            {items.slice(0, 6).map((item) => (
                <span
                    key={item}
                    className="px-2 py-0.5 text-[11px] rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                >
                    {item}
                </span>
            ))}
        </div>
    );
}

function HelpBox({ label, items, text }: { readonly label: string; readonly items?: string[]; readonly text?: string }) {
    let lines: string[] = items && items.length > 0 ? items : [];
    if (lines.length === 0 && text) lines = [text];
    if (lines.length === 0) return null;
    return (
        <div className="w-full mt-2 rounded-lg bg-gray-50 dark:bg-gray-800 px-3 py-2 text-left">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {label}
            </p>
            <p className="text-xs text-gray-700 dark:text-gray-300 mt-0.5 line-clamp-3">
                {lines.join(' · ')}
            </p>
        </div>
    );
}

export function PeopleCard({ user, onConnected }: { readonly user: PeopleCardUser; readonly onConnected?: (userId: string) => void }) {
    const { t } = useTranslation(['people', 'profiles', 'common']);
    const name = user.displayName || user.name || user.id;

    return (
        <Card
            className="hover:shadow-md transition-shadow"
            data-testid={`people-card-${user.id}`}
        >
            <CardContent className="p-4">
                <div className="flex flex-col items-center text-center gap-3">
                    <Link href={`/profile/${user.id}`}>
                        <div className="relative w-20 h-20 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center overflow-hidden">
                            {user.profilePhoto ? (
                                <Image
                                    src={user.profilePhoto}
                                    alt={name}
                                    fill
                                    className="object-cover"
                                    unoptimized
                                />
                            ) : (
                                <UserIcon className="h-10 w-10 text-gray-400" />
                            )}
                        </div>
                    </Link>

                    <div className="w-full">
                        <Link
                            href={`/profile/${user.id}`}
                            className="font-semibold text-gray-900 dark:text-white hover:text-emerald-600 transition-colors block truncate"
                        >
                            {name}
                        </Link>
                        <LanguageFlags primaryLanguage={user.primaryLanguage} spokenLanguages={user.spokenLanguages} />
                        <ActiveBadge show={user.isRecentlyActive} className="mt-2" />

                        {user.city && (
                            <div className="flex items-center justify-center gap-1 text-xs text-gray-500 mt-1">
                                <MapPinIcon className="h-3 w-3" />
                                {user.city}
                            </div>
                        )}

                        {(user.archetypes?.length ?? 0) > 0 && (
                            <p className="text-xs text-emerald-600 mt-1">
                                {t(`profiles:individual.archetypes.${archetypeLabelKey(user.archetypes![0])}`, {
                                    defaultValue: user.archetypes![0],
                                })}
                            </p>
                        )}

                        <ChipList items={[...(user.values ?? []), ...(user.interests ?? [])]} />
                        <ChipList items={user.rdgAreas ?? []} />
                    </div>

                    <HelpBox label={t('people:card.canHelpWith')} items={user.skillsOffered} />
                    <HelpBox label={t('people:card.needsHelpWith')} items={user.supportNeeded} />
                    <HelpBox
                        label={t('people:card.focusNow')}
                        text={[user.currentIntention, user.enjoyDoing].filter(Boolean).join(' — ')}
                    />

                    <div className="w-full mt-2">
                        <ConnectionRequestButton
                            targetUserId={user.id}
                            targetUserName={name}
                            existingStatus="none"
                            onSuccess={() => onConnected?.(user.id)}
                        />
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
