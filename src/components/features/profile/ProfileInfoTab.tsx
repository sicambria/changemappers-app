'use client';

import type { ElementType, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, Button } from '@/components/ui';
import {
    UserIcon,
    MapPinIcon,
    CalendarIcon,
    Building2Icon,
    HeartIcon,
    EditIcon,
    ShieldCheckIcon,
    UsersIcon,
    LinkIcon,
    SparklesIcon,
    ActivityIcon,
    GlobeIcon,
    SmileIcon,
    LanguagesIcon,
} from 'lucide-react';
import { getLanguageName } from '@/lib/languages';
import { safeExternalHref } from '@/lib/url-safety';
import { VerificationBadge } from '@/components/profile/VerificationBadge';
import { AvailabilityDetailsTable } from '@/components/profile/AvailabilityDetailsTable';
import {
    formatAvailabilityDetails,
    formatCollaborationPreferenceLabel,
    formatProfileTag,
    parseStructuredAvailabilityDetails,
    TAG_PREFIXES,
} from '@/lib/profile-display-formatting';
import {
    archetypeIcon,
    archetypeLabelKey,
    changemakerLevelNumber,
    CHANGEMAKER_LEVEL_ICONS,
    formatRdgAreaLabel,
    socialPlatformLabel,
    socialPlatformIcon,
} from '@/lib/profile-options';
import type { AuthUserProfile } from './profile-page-types';

type TakeTest = (test: 'CHANGEMAKER' | 'ARCHETYPE') => void;
type Translate = ReturnType<typeof useTranslation>['t'];

const CHIP_BASE = 'px-2 py-1 rounded text-xs border';
const SECTION_TITLE = 'text-sm font-semibold uppercase tracking-wider text-gray-400';
const LABEL = 'text-xs text-gray-500 dark:text-gray-400';

function SectionHeading({ icon: Icon, title, iconClass = 'text-gray-400' }: Readonly<{ icon: ElementType; title: string; iconClass?: string }>) {
    return (
        <div className="flex items-center gap-2 mb-3">
            <Icon className={`w-4 h-4 ${iconClass}`} />
            <h2 className={SECTION_TITLE}>{title}</h2>
        </div>
    );
}

function InfoRow({ icon: Icon, label, children }: Readonly<{ icon: ElementType; label: string; children: ReactNode }>) {
    return (
        <div className="flex items-center gap-3 text-gray-600 dark:text-gray-300">
            <Icon className="h-5 w-5 text-gray-400" />
            <div>
                <p className={LABEL}>{label}</p>
                <div className="font-medium">{children}</div>
            </div>
        </div>
    );
}

/** Chip column that always renders either its chips or the "not set" hint (an empty array is truthy, so never use `||`). */
function TagColumn({ title, tags, chipClass, notSet }: Readonly<{ title: string; tags: string[]; chipClass: string; notSet: string }>) {
    return (
        <div>
            <h4 className="text-sm font-semibold mb-3 text-gray-500">{title}</h4>
            {tags.length === 0 ? (
                <p className="text-xs text-gray-400 italic">{notSet}</p>
            ) : (
                <div className="flex flex-wrap gap-2">
                    {tags.map((tag) => <span key={tag} className={`${CHIP_BASE} ${chipClass}`}>{tag}</span>)}
                </div>
            )}
        </div>
    );
}

function LanguagesRow({ user, t, language }: Readonly<{ user: AuthUserProfile; t: Translate; language: string }>) {
    const codes = [...new Set([user.primaryLanguage, ...(user.spokenLanguages ?? [])].filter((code): code is string => Boolean(code)))];
    if (codes.length === 0) return null;
    return <InfoRow icon={LanguagesIcon} label={t('edit.languages')}>{codes.map((code) => getLanguageName(code, language)).join(', ')}</InfoRow>;
}

function OrganizationRows({ user, t }: Readonly<{ user: AuthUserProfile; t: Translate }>) {
    return (
        <>
            {user.organizationName && <InfoRow icon={Building2Icon} label={t('individual.basicInfo.organizationName')}>{user.organizationName}</InfoRow>}
            {user.organizationDescription && (
                <InfoRow icon={Building2Icon} label={t('individual.basicInfo.organizationDescription')}>{user.organizationDescription}</InfoRow>
            )}
        </>
    );
}

function BasicInfoSection({ user, t, language }: Readonly<{ user: AuthUserProfile; t: Translate; language: string }>) {
    const level = (user.verificationLevel as 'SELF_DECLARED' | 'PEER_VOUCHED' | 'COMMUNITY_VERIFIED' | 'ADMIN_VERIFIED') || 'SELF_DECLARED';
    return (
        <section id="basic-info">
            <SectionHeading icon={UserIcon} title={t('individual.basicInfo.title')} />
            <Card>
                <CardContent className="p-5 space-y-4">
                    <InfoRow icon={UserIcon} label={t('individual.basicInfo.name')}>{user.name}</InfoRow>
                    {user.pronouns && <InfoRow icon={SmileIcon} label={t('individual.basicInfo.pronouns')}>{user.pronouns}</InfoRow>}
                    {user.city && (
                        <InfoRow icon={MapPinIcon} label={t('individual.basicInfo.location')}>
                            {user.city}{user.country ? `, ${user.country}` : ''}
                        </InfoRow>
                    )}
                    <LanguagesRow user={user} t={t} language={language} />
                    {user.mainCommunity && <InfoRow icon={UsersIcon} label={t('profile.page.mainCommunity')}>{user.mainCommunity}</InfoRow>}
                    {user.motto && <InfoRow icon={HeartIcon} label={t('individual.basicInfo.motto')}>{user.motto}</InfoRow>}
                    {user.timezone && <InfoRow icon={CalendarIcon} label={t('individual.basicInfo.timezone')}>{user.timezone}</InfoRow>}
                    <OrganizationRows user={user} t={t} />
                    <InfoRow icon={ShieldCheckIcon} label={t('individual.verification.title')}>
                        <span className="flex items-center gap-2 mt-0.5">
                            <VerificationBadge level={level} showLabel={true} />
                            {user.isEmailVerified && (
                                <span className="text-sm text-emerald-600 flex items-center gap-1">✓ {t('individual.verification.emailVerified')}</span>
                            )}
                        </span>
                    </InfoRow>
                </CardContent>
            </Card>
        </section>
    );
}

const LINK_CHIP = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gray-100 dark:bg-gray-800 text-sm text-gray-700 dark:text-gray-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors';

function BioSection({ user, t }: Readonly<{ user: AuthUserProfile; t: Translate }>) {
    // Defense-in-depth: only http(s) URLs reach the render sinks below
    // (mirrors PublicProfile.socialLinks handling).
    const socialEntries = Object.entries(user.socialLinks ?? {})
        .map(([platform, url]) => [platform, safeExternalHref(url)] as const)
        .filter((entry): entry is readonly [string, string] => Boolean(entry[1]));
    return (
        <section id="bio">
            <SectionHeading icon={EditIcon} title={t('individual.basicInfo.bio')} />
            <Card>
                <CardContent className="p-5">
                    <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap italic">
                        &quot;{user.bio || t('profile.page.noBio')}&quot;
                    </p>
                    {(user.website || socialEntries.length > 0) && (
                        <div className="mt-4 flex flex-wrap gap-2">
                            {safeExternalHref(user.website) && (
                                <a href={safeExternalHref(user.website)} target="_blank" rel="noopener noreferrer" className={LINK_CHIP}>
                                    <LinkIcon className="h-3.5 w-3.5" />
                                    {t('profile.page.website')}
                                </a>
                            )}
                            {socialEntries.map(([platform, href]) => {
                                const Icon = socialPlatformIcon(platform);
                                const label = socialPlatformLabel(platform);
                                return (
                                    // SAFE: href is safeExternalHref-filtered above (http(s) only).
                                    <a key={platform} href={href} target="_blank" rel="noopener noreferrer" className={LINK_CHIP} aria-label={label} title={label}>
                                        <Icon className="h-3.5 w-3.5" />
                                    </a>
                                );
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>
        </section>
    );
}

function HelpSection({ user, t }: Readonly<{ user: AuthUserProfile; t: Translate }>) {
    const calendlyHref = safeExternalHref(user.calendlyUrl);
    if (!user.canHelpWith && !user.lookingForHelp && !calendlyHref) return null;
    return (
        <section id="help-exchange">
            <SectionHeading icon={HeartIcon} title={t('edit.helpTitle')} iconClass="text-emerald-500" />
            <Card>
                <CardContent className="p-5 space-y-4">
                    {user.canHelpWith && (
                        <div>
                            <h3 className="text-sm font-semibold text-gray-900 dark:text-white mb-1">{t('edit.canHelpWith')}</h3>
                            <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap">{user.canHelpWith}</p>
                        </div>
                    )}
                    {user.lookingForHelp && (
                        <div>
                            <h3 className="text-sm font-semibold text-gray-900 dark:text-white mb-1">{t('edit.lookingForHelp')}</h3>
                            <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap">{user.lookingForHelp}</p>
                        </div>
                    )}
                    {calendlyHref && (
                        <a href={calendlyHref} target="_blank" rel="noopener noreferrer" className={LINK_CHIP}>
                            <CalendarIcon className="h-3.5 w-3.5" />
                            {t('edit.calendlyAction')}
                        </a>
                    )}
                </CardContent>
            </Card>
        </section>
    );
}

function ArchetypesSection({ user, t, onTakeTest }: Readonly<{ user: AuthUserProfile; t: Translate; onTakeTest: TakeTest }>) {
    const archetypes = user.archetypes ?? [];
    return (
        <section id="archetypes">
            <SectionHeading icon={SparklesIcon} title={t('individual.archetypes.title')} iconClass="text-emerald-500" />
            <Card className="border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/30 dark:bg-emerald-900/10">
                <CardContent className="p-5">
                    {archetypes.length > 0 ? (
                        <>
                            <div className="flex flex-wrap gap-2 mb-4">
                                {archetypes.map((arch) => (
                                    <div key={arch} className="bg-white dark:bg-gray-800 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 rounded-xl text-sm font-medium border border-emerald-100 dark:border-emerald-800 shadow-sm flex items-center gap-2">
                                        <span>{archetypeIcon(arch)}</span>
                                        {t(`individual.archetypes.${archetypeLabelKey(arch)}`)}
                                    </div>
                                ))}
                            </div>
                            <div className="flex justify-end">
                                <Button variant="ghost" size="sm" onClick={() => onTakeTest('ARCHETYPE')} className="text-emerald-700 dark:text-emerald-400">
                                    <EditIcon className="h-4 w-4 mr-2" /> {t('profile.page.retakeTest')}
                                </Button>
                            </div>
                        </>
                    ) : (
                        <div className="text-center py-4">
                            <p className="text-gray-500 dark:text-gray-400 mb-3">{t('individual.archetypes.notSet')}</p>
                            <Button variant="outline" size="sm" onClick={() => onTakeTest('ARCHETYPE')}>
                                {t('individual.archetypes.takeQuiz')}
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>
        </section>
    );
}

function ChangemakerLevelSection({ user, t, onTakeTest }: Readonly<{ user: AuthUserProfile; t: Translate; onTakeTest: TakeTest }>) {
    const levelNum = changemakerLevelNumber(user.changemakeLevel);
    return (
        <section id="changemaker-level">
            <div className="flex items-center gap-2 mb-3">
                <span className="text-base">🌱</span>
                <h2 className={SECTION_TITLE}>{t('individual.changemakeLevel.title')}</h2>
            </div>
            <Card>
                <CardContent className="p-5 flex items-center gap-4">
                    <div className="w-16 h-16 bg-gradient-to-br from-emerald-100 to-teal-100 dark:from-emerald-900/40 dark:to-teal-900/40 rounded-2xl flex items-center justify-center text-3xl shadow-inner shrink-0">
                        {CHANGEMAKER_LEVEL_ICONS[levelNum] ?? '♻️'}
                    </div>
                    <div>
                        <p className="text-lg font-bold text-gray-900 dark:text-white">{t(`individual.changemakeLevel.level${levelNum}.name`)}</p>
                        <p className="text-sm text-gray-500 dark:text-gray-400">{t(`individual.changemakeLevel.level${levelNum}.quality`)}</p>
                        <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 font-medium italic">{t(`individual.changemakeLevel.level${levelNum}.mindset`)}</p>
                        <Button variant="outline" size="sm" className="mt-3 text-xs" onClick={() => onTakeTest('CHANGEMAKER')}>
                            {t('profile.page.assessLevel')}
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </section>
    );
}

function SkillsSection({ user, t }: Readonly<{ user: AuthUserProfile; t: Translate }>) {
    const notSet = t('profile.page.notSet');
    const byType = (type: 'EXPERIENCE' | 'OFFERED' | 'SEEKING', prefixes: readonly string[]) =>
        (user.skills ?? []).filter((s) => s.skillType === type).map((s) => formatProfileTag(t, s.skill, prefixes));
    return (
        <section id="skills" className="md:col-span-2">
            <div className="flex items-center gap-2 mb-3">
                <span className="text-base">🛠️</span>
                <h2 className={SECTION_TITLE}>{t('individual.skills.title')}</h2>
            </div>
            <Card>
                <CardContent className="p-5 grid gap-6 md:grid-cols-2 lg:grid-cols-5">
                    <TagColumn title={t('individual.skills.experience')} tags={byType('EXPERIENCE', TAG_PREFIXES.skills)} notSet={notSet}
                        chipClass="bg-sky-50 dark:bg-sky-900/20 text-sky-700 dark:text-sky-300 border-sky-100" />
                    <TagColumn title={t('individual.skills.offered')} tags={byType('OFFERED', TAG_PREFIXES.offers)} notSet={notSet}
                        chipClass="bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border-emerald-100" />
                    <TagColumn title={t('individual.skills.seeking')} tags={byType('SEEKING', TAG_PREFIXES.needs)} notSet={notSet}
                        chipClass="bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border-amber-100" />
                    <TagColumn title={t('individual.values.title')} notSet={notSet}
                        tags={(user.values ?? []).map((v) => formatProfileTag(t, v.value, TAG_PREFIXES.values))}
                        chipClass="bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300 border-purple-100" />
                    <TagColumn title={t('individual.interests.title')} notSet={notSet}
                        tags={(user.interests ?? []).map((i) => formatProfileTag(t, i.interest, TAG_PREFIXES.interests))}
                        chipClass="bg-lime-50 dark:bg-lime-900/20 text-lime-700 dark:text-lime-300 border-lime-100" />
                </CardContent>
            </Card>
        </section>
    );
}

function CausesSection({ user, t }: Readonly<{ user: AuthUserProfile; t: Translate }>) {
    const main = user.mainCauses ?? [];
    const interested = user.interestedCauses ?? [];
    if (main.length === 0 && interested.length === 0) return null;
    return (
        <section id="causes" className="md:col-span-2">
            <SectionHeading icon={HeartIcon} title={t('edit.causes')} iconClass="text-rose-500" />
            <Card>
                <CardContent className="p-5 grid gap-6 md:grid-cols-2">
                    {main.length > 0 && (
                        <TagColumn title={t('edit.mainCauses')} tags={main.map((c) => c.title)} notSet=""
                            chipClass="bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-300 border-rose-100 dark:border-rose-800" />
                    )}
                    {interested.length > 0 && (
                        <TagColumn title={t('edit.interestedCauses')} tags={interested.map((c) => c.title)} notSet=""
                            chipClass="bg-violet-50 dark:bg-violet-900/20 text-violet-700 dark:text-violet-300 border-violet-100 dark:border-violet-800" />
                    )}
                </CardContent>
            </Card>
        </section>
    );
}

function RdgSection({ user, t }: Readonly<{ user: AuthUserProfile; t: Translate }>) {
    if ((user.rdgAreas?.length ?? 0) === 0) return null;
    return (
        <section id="rdg-areas" className="md:col-span-2">
            <SectionHeading icon={GlobeIcon} title={t('profile.page.rdgTitle')} iconClass="text-teal-500" />
            <Card className="border-teal-200 dark:border-teal-900/50 bg-teal-50/30 dark:bg-teal-900/10">
                <CardContent className="p-5 flex flex-wrap gap-2">
                    {user.rdgAreas?.map((rdg) => (
                        <span key={rdg} className="px-3 py-1.5 bg-teal-100 dark:bg-teal-900/40 text-teal-800 dark:text-teal-200 rounded-lg text-sm border border-teal-200 dark:border-teal-800">
                            {formatRdgAreaLabel(rdg)}
                        </span>
                    ))}
                </CardContent>
            </Card>
        </section>
    );
}

const INTENTION_FLAGS = [
    'seekingConnections', 'seekingCoFounders', 'seekingSupport',
    'seekingLocalEcoCommunity', 'seekingIntentionalCommunity', 'highStakesProjectHelp',
] as const;

function IntentionFlags({ user, t }: Readonly<{ user: AuthUserProfile; t: Translate }>) {
    const active = INTENTION_FLAGS.filter((flag) => user[flag] === true);
    if (active.length === 0 && !user.strictNoRomance) return null;
    return (
        <div className="space-y-2 md:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">{t('edit.intentionsBoundaries')}</p>
            <div className="flex flex-wrap gap-2">
                {active.map((flag) => (
                    <span key={flag} className={`${CHIP_BASE} bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border-emerald-100`}>
                        {t(`edit.intentions.${flag}`)}
                    </span>
                ))}
                {user.strictNoRomance && (
                    <span className={`${CHIP_BASE} bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-300 border-rose-100`}>
                        {t('edit.intentions.strictNoRomance')}
                    </span>
                )}
            </div>
        </div>
    );
}

const SUB_TITLE = 'text-xs font-semibold uppercase tracking-wider text-gray-400';

function AvailabilityBlock({ availability, t, language }: Readonly<{ availability: unknown; t: Translate; language: string }>) {
    const structured = parseStructuredAvailabilityDetails(availability);
    const label = structured ? '' : formatAvailabilityDetails(availability, language);
    return (
        <>
            {structured && (
                <div className="space-y-2 md:col-span-2">
                    <p className={SUB_TITLE}>{t('individual.availability.title')}</p>
                    <AvailabilityDetailsTable
                        availability={structured}
                        label={t('individual.availability.title')}
                        language={language}
                        selectedLabel={t('individual.availability.available', 'Available')}
                        unselectedLabel={t('individual.availability.unavailable', 'Not available')}
                    />
                </div>
            )}
            {label && (
                <div className="space-y-1">
                    <p className={SUB_TITLE}>{t('individual.availability.title')}</p>
                    <p className="text-gray-800 dark:text-gray-200">{label}</p>
                </div>
            )}
        </>
    );
}

function IntentionsSection({ user, t, language }: Readonly<{ user: AuthUserProfile; t: Translate; language: string }>) {
    return (
        <section id="intentions" className="md:col-span-2">
            <SectionHeading icon={ActivityIcon} title={t('profile.page.intentionsTitle')} />
            <Card>
                <CardContent className="p-5 grid gap-6 md:grid-cols-2">
                    {user.currentIntention && (
                        <div className="space-y-1">
                            <p className={SUB_TITLE}>{t('profile.page.currentFocus')}</p>
                            <p className="text-gray-800 dark:text-gray-200">{user.currentIntention}</p>
                        </div>
                    )}
                    {user.enjoyDoing && (
                        <div className="space-y-1">
                            <p className={SUB_TITLE}>{t('profile.page.enjoysTitle')}</p>
                            <p className="text-gray-800 dark:text-gray-200">{user.enjoyDoing}</p>
                        </div>
                    )}
                    {(user.collaborationPreference?.length ?? 0) > 0 && (
                        <div className="space-y-2">
                            <p className={SUB_TITLE}>{t('profile.page.collaborationTitle')}</p>
                            <div className="flex flex-wrap gap-2">
                                {user.collaborationPreference?.map((pref) => (
                                    <span key={pref} className={`${CHIP_BASE} px-2 py-0.5 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 border-blue-100 dark:border-blue-800`}>
                                        {formatCollaborationPreferenceLabel(pref, t)}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                    {user.isRemoteCapable && (
                        <div className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400 font-medium">
                            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            {t('profile.page.remoteCapable')}
                        </div>
                    )}
                    <IntentionFlags user={user} t={t} />
                    <AvailabilityBlock availability={user.availabilityDetails} t={t} language={language} />
                    {user.constraints && (
                        <div className="p-3 bg-amber-50 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-900/30 rounded-lg">
                            <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-1">{t('profile.page.constraintsTitle')}</p>
                            <p className="text-xs text-amber-800 dark:text-amber-300 italic">{user.constraints}</p>
                        </div>
                    )}
                </CardContent>
            </Card>
        </section>
    );
}

export function ProfileInfoTab({ user, onTakeTest }: Readonly<{ user: AuthUserProfile; onTakeTest: TakeTest }>) {
    const { t, i18n } = useTranslation(['profiles', 'common']);
    const language = i18n.resolvedLanguage ?? i18n.language;

    return (
        <div className="grid gap-6 md:grid-cols-2">
            <BasicInfoSection user={user} t={t} language={language} />
            <BioSection user={user} t={t} />
            <HelpSection user={user} t={t} />
            <ArchetypesSection user={user} t={t} onTakeTest={onTakeTest} />
            <ChangemakerLevelSection user={user} t={t} onTakeTest={onTakeTest} />
            <SkillsSection user={user} t={t} />
            <CausesSection user={user} t={t} />
            <RdgSection user={user} t={t} />
            <IntentionsSection user={user} t={t} language={language} />
        </div>
    );
}
