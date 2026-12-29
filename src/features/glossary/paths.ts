export const HELP_PATH = '/app/aide';

/** Fiche d'un terme dans la page Aide. */
export function glossaryEntryPath(id: string): string {
    return `${HELP_PATH}?terme=${encodeURIComponent(id)}`;
}
