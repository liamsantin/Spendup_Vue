/**
 * Ajoute au message d'une erreur du serveur (5xx) l'identifiant de la requête (`requestId`), à donner au support.
 * Seules ces erreurs sont écrites dans le journal de l'API avec cet identifiant : ailleurs, il ne mènerait à rien.
 * Appelé « référence » et non « code » : le « code d'assistance » ouvre la consultation du compte (`user-settings`).
 */
export async function withSupportReference(message: string, status: number, requestId: string | null | undefined): Promise<string> {
    if (status < 500 || !requestId) return message;
    // À la demande : `app-error.ts` tire ce module, donc presque tout le front, qui n'a pas besoin de l'i18n pour autant.
    const { i18n } = await import('@/plugins/i18n');
    return i18n.global.t('common.supportReference', { message, reference: requestId });
}
