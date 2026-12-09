/** `VITE_LEGAL_NOTICE_PAGE` : `true` affiche la page Mentions légales, `false` (défaut) la masque partout. */
export function isLegalNoticePageEnabled(): boolean {
    const raw = String(import.meta.env.VITE_LEGAL_NOTICE_PAGE ?? 'false')
        .trim()
        .toLowerCase();
    return raw === 'true' || raw === '1';
}
