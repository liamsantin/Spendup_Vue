import { fetchWrapper } from '@/utils/helpers/fetch-helpers';
import type { Contract, ContractCancellationPayload, ContractPayload, ContractsListResult, ContractSuggestionsResult } from './types';

const base = '/api/contracts';
const one = (publicId: string) => `${base}/${encodeURIComponent(publicId)}`;

export const contractsApi = {
    /** Contrats personnels et du foyer, triés par l'API (dernier jour pour résilier le plus proche d'abord). */
    list() {
        return fetchWrapper.get(base) as Promise<ContractsListResult>;
    },
    /** Charges d'assurance, d'abonnement, de loyer, de leasing ou de crédit sans contrat, avec le contrat proposé. */
    suggestions() {
        return fetchWrapper.get(`${base}/suggestions`) as Promise<ContractSuggestionsResult>;
    },
    /** Un contrat par charge cochée, tout ou rien. */
    createFromExpenses(recurringExpensePublicIds: string[]) {
        return fetchWrapper.post(`${base}/from-expenses`, { recurringExpensePublicIds }) as Promise<ContractsListResult>;
    },
    get(publicId: string) {
        return fetchWrapper.get(one(publicId)) as Promise<Contract>;
    },
    create(body: ContractPayload) {
        return fetchWrapper.post(base, body) as Promise<Contract>;
    },
    update(publicId: string, body: ContractPayload) {
        return fetchWrapper.put(one(publicId), body) as Promise<Contract>;
    },
    remove(publicId: string, undoId?: string) {
        return fetchWrapper.delete(one(publicId), undefined, { undoId }) as Promise<void>;
    },
    cancel(publicId: string, body: ContractCancellationPayload) {
        return fetchWrapper.post(`${one(publicId)}/cancellation`, body) as Promise<Contract>;
    },
    uncancel(publicId: string) {
        return fetchWrapper.delete(`${one(publicId)}/cancellation`) as Promise<Contract>;
    },
    suspend(publicId: string, undoId?: string) {
        return fetchWrapper.post(`${one(publicId)}/suspend`, {}, { undoId }) as Promise<Contract>;
    },
    resume(publicId: string, undoId?: string) {
        return fetchWrapper.post(`${one(publicId)}/resume`, {}, { undoId }) as Promise<Contract>;
    },
    returnToPersonal(publicId: string) {
        return fetchWrapper.post(`${one(publicId)}/personal`, {}) as Promise<Contract>;
    }
};
