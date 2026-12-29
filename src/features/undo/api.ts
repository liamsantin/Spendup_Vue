import { fetchWrapper } from '@/utils/helpers/fetch-helpers';

export const undoApi = {
    /** Remet ce qu'a changé l'action envoyée avec cet identifiant (`X-Undo-Id`). 404 trop tard, 409 changé depuis. */
    undo(id: string) {
        return fetchWrapper.post(`/api/undo/${encodeURIComponent(id)}`, {}) as Promise<unknown>;
    }
};
