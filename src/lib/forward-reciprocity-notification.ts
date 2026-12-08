/**
 * Stored text of the pass-it-forward notification. Notifications are rendered as stored,
 * so the text is written in the recipient's saved interface language. Call it before
 * opening a transaction: the language is not part of any atomic invariant.
 */
import prisma from '@/lib/prisma';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@/lib/get-locale';
import { logger } from '@/lib/logger';
import { getTranslationForLanguage } from '@/lib/server-i18n';

async function recipientLanguage(recipientId: string): Promise<SupportedLanguage> {
  try {
    const user = await prisma.user.findUnique({ where: { id: recipientId }, select: { uiLanguage: true } });
    const saved = user?.uiLanguage as SupportedLanguage | null | undefined;
    return saved && SUPPORTED_LANGUAGES.includes(saved) ? saved : 'en';
  } catch (error) {
    logger.warn({ err: error }, 'Recipient language lookup failed; writing the notification in English');
    return 'en';
  }
}

export async function forwardReciprocityNotificationText(
  recipientId: string,
  variant: 'carry' | 'passForward',
): Promise<{ title: string; message?: string }> {
  const { t } = await getTranslationForLanguage('contribute', await recipientLanguage(recipientId));
  if (variant === 'carry') return { title: t('forwardReciprocity.title') };
  return {
    title: t('forwardReciprocity.notification.passForwardTitle'),
    message: t('forwardReciprocity.notification.passForwardMessage'),
  };
}

/** The requester reads this, so it is written in their language, not the accepting user's. */
export async function connectionAcceptedNotificationText(
  recipientId: string,
  name: string,
): Promise<{ title: string; message: string }> {
  const { t } = await getTranslationForLanguage('actions', await recipientLanguage(recipientId));
  return {
    title: t('connection.notification.acceptedTitle'),
    message: t('connection.notification.acceptedMessage', { name }),
  };
}

/** Asks the reader to reflect once an engagement closes or an initiative starts integrating. */
export async function reflectionRequestNotificationText(
  recipientId: string,
  kind: 'training' | 'peer' | 'coaching' | 'mentoring' | 'retrospective',
): Promise<{ title: string; message: string }> {
  const { t } = await getTranslationForLanguage('contribute', await recipientLanguage(recipientId));
  return { title: t(`reflectionRequest.${kind}.title`), message: t(`reflectionRequest.${kind}.message`) };
}
