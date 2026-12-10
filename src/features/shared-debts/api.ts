import { fetchWrapper } from '@/utils/helpers/fetch-helpers';
import {
    SHARED_DEBT_ROLES,
    SHARED_DEBT_STATUSES,
    type CreateSharedDebtPayload,
    type DeclareSharedDebtRepaymentPayload,
    type ListSharedDebtsQuery,
    type SettleSharedDebtPayload,
    type SharedDebt,
    type SharedDebtsListResult,
    type UpdateSharedDebtPayload
} from '@/features/shared-debts/types';

function listQueryString(query: ListSharedDebtsQuery = {}): string {
    const params = new URLSearchParams();
    if (query.role && SHARED_DEBT_ROLES.includes(query.role)) params.set('role', query.role);
    if (query.status && SHARED_DEBT_STATUSES.includes(query.status)) params.set('status', query.status);
    const qs = params.toString();
    return qs ? `?${qs}` : '';
}

function path(publicId: string, suffix = ''): string {
    return `/api/shared-debts/${encodeURIComponent(publicId)}${suffix}`;
}

export const sharedDebtsApi = {
    list(query: ListSharedDebtsQuery = {}) {
        return fetchWrapper.get(`/api/shared-debts${listQueryString(query)}`) as Promise<SharedDebtsListResult>;
    },

    get(publicId: string) {
        return fetchWrapper.get(path(publicId)) as Promise<SharedDebt>;
    },

    create(body: CreateSharedDebtPayload) {
        return fetchWrapper.post('/api/shared-debts', body) as Promise<SharedDebt>;
    },

    update(publicId: string, body: UpdateSharedDebtPayload) {
        return fetchWrapper.put(path(publicId), body) as Promise<SharedDebt>;
    },

    settle(publicId: string, body: SettleSharedDebtPayload = {}) {
        return fetchWrapper.post(path(publicId, '/settle'), body) as Promise<SharedDebt>;
    },

    cancel(publicId: string) {
        return fetchWrapper.post(path(publicId, '/cancel'), {}) as Promise<SharedDebt>;
    },

    remove(publicId: string) {
        return fetchWrapper.delete(path(publicId)) as Promise<void>;
    },

    /** Créancier : rappel prédéfini, une fois par 7 jours. */
    remind(publicId: string) {
        return fetchWrapper.post(path(publicId, '/remind'), {}) as Promise<SharedDebt>;
    },

    /** Débiteur : « j’ai remboursé », à confirmer par le créancier. */
    declareRepayment(publicId: string, body: DeclareSharedDebtRepaymentPayload) {
        return fetchWrapper.post(path(publicId, '/declare-repayment'), body) as Promise<SharedDebt>;
    },

    confirmRepayment(publicId: string) {
        return fetchWrapper.post(path(publicId, '/declared-repayment/confirm'), {}) as Promise<SharedDebt>;
    },

    contestRepayment(publicId: string) {
        return fetchWrapper.post(path(publicId, '/declared-repayment/contest'), {}) as Promise<SharedDebt>;
    },

    /** Créancier : un de ses fichiers personnels, en ligne, hors coffre. */
    setAttachment(publicId: string, filePublicId: string) {
        return fetchWrapper.put(path(publicId, '/attachment'), { filePublicId }) as Promise<SharedDebt>;
    },

    removeAttachment(publicId: string) {
        return fetchWrapper.delete(path(publicId, '/attachment')) as Promise<SharedDebt>;
    },

    /** Contenu du justificatif (les deux parties), jamais via `/api/files`. */
    attachmentContent(publicId: string) {
        return fetchWrapper.getBlob(path(publicId, '/attachment/content'));
    }
};
