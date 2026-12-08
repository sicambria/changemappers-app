/** Shared word limit for profile free-text help fields ("Can help with", "Looking for help with"). */
export const PROFILE_WORD_LIMIT = 300;

export const PROFILE_WORD_LIMIT_MESSAGE = 'Must be 300 words or fewer';

/** Counts whitespace-separated words; nullish or blank text counts as zero. */
export function countWords(text: string | null | undefined): number {
    if (!text) return 0;
    const trimmed = text.trim();
    if (trimmed === '') return 0;
    return trimmed.split(/\s+/).length;
}
