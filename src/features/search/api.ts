import { SEARCH_LIMIT, SEARCH_MAX, type SearchResponse, type SearchType } from '@/features/search/types';
import { fetchWrapper } from '@/utils/helpers/fetch-helpers';

export const searchApi = {
    /** Recherche groupée ; `page` ne vaut qu'avec un seul type (« Afficher plus »). */
    search({ q, type, limit = SEARCH_LIMIT, page = 1 }: { q: string; type?: SearchType; limit?: number; page?: number }) {
        const params = new URLSearchParams({ q: q.trim().slice(0, SEARCH_MAX), limit: String(limit) });
        if (type) {
            params.set('types', type);
            params.set('page', String(page));
        }
        return fetchWrapper.get(`/api/search?${params}`) as Promise<SearchResponse>;
    }
};
