import { fetchWrapper } from '@/utils/helpers/fetch-helpers';
import type {
    CreateProjectionPayload,
    ProjectionDetail,
    ProjectionList,
    ProjectionStartBalanceAccountList,
    SaveProjectionLinePayload,
    UpdateProjectionPayload
} from '@/features/projections/types';

const BASE = '/api/projections';

const id = (value: string) => encodeURIComponent(value);

export const projectionsApi = {
    list() {
        return fetchWrapper.get(BASE) as Promise<ProjectionList>;
    },

    get(publicId: string) {
        return fetchWrapper.get(`${BASE}/${id(publicId)}`) as Promise<ProjectionDetail>;
    },

    /** Création ; pour la source `accounts`, la capture est faite par l'API. */
    create(body: CreateProjectionPayload) {
        return fetchWrapper.post(BASE, body) as Promise<ProjectionDetail>;
    },

    update(publicId: string, body: UpdateProjectionPayload) {
        return fetchWrapper.put(`${BASE}/${id(publicId)}`, body) as Promise<ProjectionDetail>;
    },

    remove(publicId: string) {
        return fetchWrapper.delete(`${BASE}/${id(publicId)}`) as Promise<void>;
    },

    /** Comptes proposés pour le solde de départ (personnels, actifs, de la devise), avec leur solde du jour. */
    startBalanceAccounts(currency: string) {
        return fetchWrapper.get(
            `${BASE}/start-balance/accounts?currency=${encodeURIComponent(currency)}`
        ) as Promise<ProjectionStartBalanceAccountList>;
    },

    addLine(publicId: string, body: SaveProjectionLinePayload) {
        return fetchWrapper.post(`${BASE}/${id(publicId)}/lines`, body) as Promise<ProjectionDetail>;
    },

    updateLine(publicId: string, linePublicId: string, body: SaveProjectionLinePayload) {
        return fetchWrapper.put(`${BASE}/${id(publicId)}/lines/${id(linePublicId)}`, body) as Promise<ProjectionDetail>;
    },

    removeLine(publicId: string, linePublicId: string) {
        return fetchWrapper.delete(`${BASE}/${id(publicId)}/lines/${id(linePublicId)}`) as Promise<void>;
    }
};
