import { fetchWrapper } from '@/utils/helpers/fetch-helpers';
import type {
    CreateProjectionPayload,
    ImportProjectionLinesPayload,
    ProjectionDetail,
    ProjectionImportCandidateList,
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

    /** Duplication (D2) : « … (copie) », solde de départ et lignes repris tels quels. */
    duplicate(publicId: string) {
        return fetchWrapper.post(`${BASE}/${id(publicId)}/duplicate`, {}) as Promise<ProjectionDetail>;
    },

    /** Reprendre le solde actuel des comptes (D3) ; liste vide = mêmes comptes que la capture précédente. */
    captureStartBalance(publicId: string, accountPublicIds: string[]) {
        return fetchWrapper.post(`${BASE}/${id(publicId)}/start-balance/capture`, { accountPublicIds }) as Promise<ProjectionDetail>;
    },

    remove(publicId: string, undoId?: string) {
        return fetchWrapper.delete(`${BASE}/${id(publicId)}`, undefined, { undoId }) as Promise<void>;
    },

    /** Comptes proposés pour le solde de départ (personnels, actifs, de la devise), avec leur solde du jour. */
    startBalanceAccounts(currency: string) {
        return fetchWrapper.get(
            `${BASE}/start-balance/accounts?currency=${encodeURIComponent(currency)}`
        ) as Promise<ProjectionStartBalanceAccountList>;
    },

    /** Récurrences importables dans cette projection (devise, départ, horizon et « déjà dans la projection »). */
    importCandidates(projectionPublicId: string) {
        return fetchWrapper.get(
            `${BASE}/import-candidates?projectionPublicId=${encodeURIComponent(projectionPublicId)}`
        ) as Promise<ProjectionImportCandidateList>;
    },

    /** Import tout ou rien ; une hausse datée ajoute une ligne. */
    importLines(publicId: string, body: ImportProjectionLinesPayload) {
        return fetchWrapper.post(`${BASE}/${id(publicId)}/lines/import`, body) as Promise<ProjectionDetail>;
    },

    addLine(publicId: string, body: SaveProjectionLinePayload) {
        return fetchWrapper.post(`${BASE}/${id(publicId)}/lines`, body) as Promise<ProjectionDetail>;
    },

    updateLine(publicId: string, linePublicId: string, body: SaveProjectionLinePayload) {
        return fetchWrapper.put(`${BASE}/${id(publicId)}/lines/${id(linePublicId)}`, body) as Promise<ProjectionDetail>;
    },

    removeLine(publicId: string, linePublicId: string, undoId?: string) {
        return fetchWrapper.delete(`${BASE}/${id(publicId)}/lines/${id(linePublicId)}`, undefined, { undoId }) as Promise<void>;
    }
};
