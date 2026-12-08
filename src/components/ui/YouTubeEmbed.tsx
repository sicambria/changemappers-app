'use client';

import { useState } from 'react';
import { PlayIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface YouTubeEmbedProps {
    videoId: string;
    title?: string;
    aspectRatio?: '16/9' | '4/3' | '1/1';
    /** Optional tabIndex for the play button (e.g. -1 inside an already-focusable card). */
    buttonTabIndex?: number;
}

export function YouTubeEmbed({
    videoId,
    title,
    aspectRatio = '16/9',
    buttonTabIndex
}: Readonly<YouTubeEmbedProps>) {
    const { t } = useTranslation('common');
    const [isLoaded, setIsLoaded] = useState(false);
    // Privacy: nothing is requested from YouTube/Google (no thumbnail, no iframe)
    // until the visitor clicks play. The placeholder below is purely local.
    const resolvedTitle = title ?? t('youtubeEmbed.defaultTitle');

    // Padding hack for aspect ratio
    let paddingBottom: string;
    if (aspectRatio === '16/9') {
        paddingBottom = '56.25%';
    } else if (aspectRatio === '4/3') {
        paddingBottom = '75%';
    } else {
        paddingBottom = '100%';
    }

    return (
        <div
            className="relative w-full rounded-xl overflow-hidden shadow-sm border border-gray-200 dark:border-gray-800 bg-gray-100 dark:bg-gray-900"
            style={{ paddingBottom }}
        >
            {isLoaded ? (
                <iframe
                    className="absolute inset-0 w-full h-full"
                    src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`}
                    title={resolvedTitle}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                />
            ) : (
                <button
                    type="button"
                    tabIndex={buttonTabIndex}
                    onClick={() => setIsLoaded(true)}
                    className="absolute inset-0 w-full h-full group flex flex-col items-center justify-center gap-2 cursor-pointer bg-gradient-to-br from-gray-800 to-gray-900 text-white"
                    aria-label={t('youtubeEmbed.playLabel', { title: resolvedTitle })}
                >
                    <div className="relative z-10 w-16 h-16 bg-red-600/90 rounded-full flex items-center justify-center text-white shadow-lg transform transition-transform group-hover:scale-110 group-hover:bg-red-600">
                        <PlayIcon className="w-8 h-8 ml-1" fill="currentColor" aria-hidden="true" />
                    </div>
                    <span className="relative z-10 px-4 text-center text-xs text-gray-200">
                        {t('youtubeEmbed.notice')}
                    </span>
                </button>
            )}
        </div>
    );
}
