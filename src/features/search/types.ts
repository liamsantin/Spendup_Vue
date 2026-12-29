/** Types de résultats de `GET /api/search`, dans l'ordre d'affichage. */
export const SEARCH_TYPES = [
    'accounts',
    'transactions',
    'tiers',
    'categories',
    'tags',
    'budgets',
    'goals',
    'recurring',
    'contracts',
    'events',
    'files'
] as const;

export type SearchType = (typeof SEARCH_TYPES)[number];

export const SEARCH_MIN = 2;
export const SEARCH_MAX = 100;
/** Résultats par type : à l'ouverture, puis par page de « Afficher plus ». */
export const SEARCH_LIMIT = 5;
export const SEARCH_LIMIT_MAX = 20;

export interface SearchItem {
    publicId: string;
    title: string;
    subtitle?: string | null;
    /** Type de la transaction ou de la catégorie, nature du tiers, `expense` / `income` d'une récurrence. */
    kind?: string | null;
    date?: string | null;
    /** Toujours positif : le sens vient de `kind`. */
    amount?: number | null;
    currency?: string | null;
    color?: string | null;
    icon?: string | null;
    parentPublicId?: string | null;
}

export interface SearchGroup {
    type: SearchType;
    items: SearchItem[];
    hasMore: boolean;
}

export interface SearchResponse {
    query: string;
    groups: SearchGroup[];
}
