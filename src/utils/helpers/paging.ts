/**
 * Page suivante à demander d’après le nombre d’éléments déjà chargés.
 * Après une suppression locale, les offsets serveur reculent d’un cran : repartir de `page + 1`
 * sauterait un élément. On recharge la page qui contient le premier élément manquant ; l’appelant
 * fusionne par `publicId`, donc les éléments déjà connus ne sont pas doublés.
 * @param loaded Nombre d’éléments déjà chargés.
 * @param pageSize Taille de page de la liste.
 * @param fallbackPageSize Taille utilisée si `pageSize` n’est pas un entier positif.
 */
export function nextPageFromLoaded(loaded: number, pageSize: number, fallbackPageSize = 50): number {
    const size = pageSize > 0 ? pageSize : Math.max(1, fallbackPageSize);
    return Math.floor(Math.max(0, loaded) / size) + 1;
}

/** Garde-fou de `readAllPages` : au plus 50 pages lues. */
export const READ_ALL_MAX_PAGES = 50;

/**
 * Lit toutes les pages d’une liste paginée (`items`, `totalCount`), jusqu’à `maxPages`.
 * S’arrête sur une page vide ou quand `totalCount` éléments sont chargés.
 * @param fetchPage Lecture d’une page (numérotée à partir de 1).
 * @param maxPages Nombre maximal de pages lues.
 */
export async function readAllPages<T>(
    fetchPage: (page: number) => Promise<{ items?: T[] | null; totalCount?: number | null }>,
    maxPages = READ_ALL_MAX_PAGES
): Promise<T[]> {
    const items: T[] = [];
    for (let page = 1; page <= maxPages; page += 1) {
        const result = await fetchPage(page);
        const batch = result?.items ?? [];
        items.push(...batch);
        if (!batch.length || items.length >= (result?.totalCount ?? 0)) break;
    }
    return items;
}
