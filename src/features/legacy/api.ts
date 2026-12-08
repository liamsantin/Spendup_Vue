import { fetchWrapper } from '@/utils/helpers/fetch-helpers';
import type { StepUpProof } from '@/features/auth/types';
import type {
    CreateLegacyDossierPayload,
    CreateLegacyItemPayload,
    LegacyDossier,
    LegacyDossierEnvelope,
    LegacyItem,
    ReorderLegacyItemsPayload,
    UpdateLegacyDossierPayload,
    UpdateLegacyItemPayload
} from '@/features/legacy/types';

/**
 * Routes `/api/legacy` (enveloppe `Response<T>` dépaquetée par `fetchWrapper`). Tous les textes partent et reviennent
 * chiffrés (`enc:d1:`) : le serveur refuse une valeur en clair.
 */
export const legacyApi = {
    /** Dossier du propriétaire (`exists` faux sans dossier). Jamais soumis à l'offre. */
    getDossier() {
        return fetchWrapper.get('/api/legacy/dossier') as Promise<LegacyDossierEnvelope>;
    },

    /** Crée le dossier (offre requise) ; 409 `CONFLICT` si un dossier existe ou si le `publicId` est pris. */
    createDossier(body: CreateLegacyDossierPayload) {
        return fetchWrapper.post('/api/legacy/dossier', body) as Promise<LegacyDossier>;
    },

    /** Remplace l'introduction (offre requise). */
    updateDossier(body: UpdateLegacyDossierPayload) {
        return fetchWrapper.put('/api/legacy/dossier', body) as Promise<LegacyDossier>;
    },

    /** Supprime le dossier et ses éléments (step-up, 403 `STEP_UP_REQUIRED`). Jamais soumis à l'offre. */
    deleteDossier(stepUp?: StepUpProof) {
        return fetchWrapper.delete('/api/legacy/dossier', stepUp ? { stepUp } : {}) as Promise<void>;
    },

    /** Ajoute un élément à la fin de sa partie (offre requise). */
    createItem(body: CreateLegacyItemPayload) {
        return fetchWrapper.post('/api/legacy/items', body) as Promise<LegacyItem>;
    },

    /** Remplace un élément (état complet, offre requise) ; un changement de partie le place à la fin de la nouvelle. */
    updateItem(publicId: string, body: UpdateLegacyItemPayload) {
        return fetchWrapper.put(`/api/legacy/items/${encodeURIComponent(publicId)}`, body) as Promise<LegacyItem>;
    },

    /** Retire un élément. Jamais soumis à l'offre. */
    deleteItem(publicId: string) {
        return fetchWrapper.delete(`/api/legacy/items/${encodeURIComponent(publicId)}`) as Promise<void>;
    },

    /** Nouvel ordre d'une partie (offre requise) ; renvoie les éléments de la partie dans cet ordre. */
    reorderItems(body: ReorderLegacyItemsPayload) {
        return fetchWrapper.put('/api/legacy/items/order', body) as Promise<LegacyItem[]>;
    }
};
