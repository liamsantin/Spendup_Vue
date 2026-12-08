import { fetchWrapper } from '@/utils/helpers/fetch-helpers';
import type { StepUpProof } from '@/features/auth/types';
import type {
    InviteLegacyContactPayload,
    LegacyContact,
    LegacyEntrusted,
    SealLegacyContactPayload,
    UpdateLegacyContactPayload
} from '@/features/legacy/contacts';
import type {
    CreateLegacyDossierPayload,
    CreateLegacyItemPayload,
    LegacyDossier,
    LegacyDossierEnvelope,
    LegacyItem,
    ReorderLegacyItemsPayload,
    ReviewLegacyDossierPayload,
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

    /**
     * Marque le dossier revu maintenant et fixe la période du rappel (6, 12, 24 mois ou `null`). Jamais soumis à l'offre :
     * aucun contenu ne change, et une offre échue ne doit pas laisser l'utilisateur sous les rappels.
     */
    reviewDossier(body: ReviewLegacyDossierPayload) {
        return fetchWrapper.post('/api/legacy/dossier/review', body) as Promise<LegacyDossier>;
    },

    /** Supprime le dossier et ses éléments (step-up, 403 `STEP_UP_REQUIRED`). Jamais soumis à l'offre. */
    deleteDossier(stepUp?: StepUpProof) {
        return fetchWrapper.delete('/api/legacy/dossier', stepUp ? { stepUp } : {}) as Promise<void>;
    },

    /** Ajoute un élément à la fin de sa partie (offre requise) ; 409 si l'entité liée l'est déjà par un autre élément. */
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
    },

    /** Proches du dossier (propriétaire). Jamais soumis à l'offre. */
    listContacts() {
        return fetchWrapper.get('/api/legacy/contacts') as Promise<LegacyContact[]>;
    },

    /**
     * Invite un proche par adresse (offre requise). Même réponse qu'un compte existe ou non ; 409 si l'adresse est déjà
     * invitée, 400 au-delà de 10 proches ou pour sa propre adresse.
     */
    inviteContact(body: InviteLegacyContactPayload) {
        return fetchWrapper.post('/api/legacy/contacts', body) as Promise<LegacyContact>;
    },

    /** Change les réglages d'un proche (offre requise). */
    updateContact(publicId: string, body: UpdateLegacyContactPayload) {
        return fetchWrapper.put(`/api/legacy/contacts/${encodeURIComponent(publicId)}`, body) as Promise<LegacyContact>;
    },

    /** Scelle la clé du dossier pour un proche accepté ; 409 si sa clé publique a changé entre-temps. Jamais soumis à l'offre. */
    sealContact(publicId: string, body: SealLegacyContactPayload) {
        return fetchWrapper.put(`/api/legacy/contacts/${encodeURIComponent(publicId)}/seal`, body) as Promise<LegacyContact>;
    },

    /** Révoque un proche ou retire une invitation. Jamais soumis à l'offre. */
    revokeContact(publicId: string) {
        return fetchWrapper.delete(`/api/legacy/contacts/${encodeURIComponent(publicId)}`) as Promise<void>;
    },

    /** Dossiers confiés à l'utilisateur (invitations à son adresse vérifiée et désignations acceptées). */
    listEntrusted() {
        return fetchWrapper.get('/api/legacy/entrusted') as Promise<LegacyEntrusted[]>;
    },

    /** Accepte une invitation (paire de clés du Coffre requise, 400 sinon). */
    acceptEntrusted(publicId: string) {
        return fetchWrapper.post(`/api/legacy/entrusted/${encodeURIComponent(publicId)}/accept`) as Promise<LegacyEntrusted>;
    },

    /** Refuse une invitation (la désignation disparaît, le propriétaire est prévenu). */
    declineEntrusted(publicId: string) {
        return fetchWrapper.post(`/api/legacy/entrusted/${encodeURIComponent(publicId)}/decline`) as Promise<void>;
    },

    /** Se retire d'un dossier accepté (le propriétaire est prévenu). */
    leaveEntrusted(publicId: string) {
        return fetchWrapper.post(`/api/legacy/entrusted/${encodeURIComponent(publicId)}/leave`) as Promise<void>;
    }
};
