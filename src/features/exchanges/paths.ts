/** Page Échanges : liste des conversations, et le fil d’une personne. */
export const EXCHANGES_PATH = '/app/echanges';

/** Fil d’échanges avec une personne (identifiant public de l’utilisateur). */
export function exchangeConversationPath(userPublicId: string): string {
    return `${EXCHANGES_PATH}/${encodeURIComponent(userPublicId)}`;
}
