// Typed-confirmation keywords for irreversible account deletion. The profile and
// privacy dialogs show the keyword from the active locale (hu/en/es), so the server
// must accept every locale's keyword. Comparison is case-insensitive to match the
// dialogs, which enable the button on a case-insensitive match.
const DELETE_CONFIRMATION_KEYWORDS: ReadonlySet<string> = new Set(['DELETE', 'TÖRLÉS', 'ELIMINAR']);

export function isDeleteConfirmation(input: string): boolean {
    if (typeof input !== 'string') return false;
    return DELETE_CONFIRMATION_KEYWORDS.has(input.trim().toUpperCase());
}
