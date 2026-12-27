import type { StoredMapping } from '@/features/data-imports/mapping';
import type { DataType, ElementType } from '@/features/data-imports/types';
import type { PlanOperation } from '@/features/data-imports/plan';
import type { ImportStatus } from '@/features/imports/types';
import { fetchWrapper } from '@/utils/helpers/fetch-helpers';

/** Import de données enregistré : ce qu'il a créé et modifié, et les relevés créés avec lui. */
export interface DataImport {
    publicId: string;
    fileName: string;
    status: Extract<ImportStatus, 'valide' | 'annule'>;
    elements: { type: ElementType; created: number; updated: number }[];
    /** Imports de relevés de ses transactions, un par compte. */
    statements: {
        publicId: string;
        accountPublicId: string | null;
        accountName: string | null;
        status: ImportStatus;
        transactions: number;
    }[];
    createdAt: string;
    revertedAt: string | null;
    /** Fin du délai d'annulation ; `null` : il ne peut plus être annulé. */
    revertableUntil: string | null;
}

export interface DataImportList {
    items: DataImport[];
    page: number;
    pageSize: number;
    totalCount: number;
}

export interface ElementReference {
    type: ElementType;
    publicId: string;
}

export interface CreateDataImportResult {
    import: DataImport;
    created: { ref: string; publicId: string }[];
}

export interface RevertDataImportResult {
    import: DataImport;
    removed: ElementReference[];
    restored: ElementReference[];
    /** Éléments laissés en place : utilisés ailleurs, ou modifiés depuis. */
    kept: (ElementReference & { name: string; reason: 'used' | 'modified' })[];
}

/** Opération telle que l'API la reçoit : les champs sans objet sont absents. */
export type DataImportOperation = Pick<PlanOperation, 'type' | 'payload'> & { ref?: string; publicId?: string; previous?: object };

export const DATA_IMPORT_PAGE_SIZE = 20;
/** Éléments enregistrés par un seul import (les transactions n'en font pas partie). */
export const DATA_IMPORT_MAX_OPERATIONS = 2000;
/** Enregistrer ou annuler un gros import prend plus que les 30 s d'un appel ordinaire. */
const LONG_CALL = { timeout: 120_000 };

function pathOf(publicId: string, suffix = ''): string {
    return `/api/data-imports/${encodeURIComponent(publicId)}${suffix}`;
}

export const dataImportsApi = {
    list(page = 1) {
        return fetchWrapper.get(`/api/data-imports?page=${page}&pageSize=${DATA_IMPORT_PAGE_SIZE}`) as Promise<DataImportList>;
    },

    /** Tout ou rien. En erreur, `details.operation` donne le rang de l'opération refusée. */
    create(body: { fileName: string; operations: DataImportOperation[] }) {
        return fetchWrapper.post('/api/data-imports', body, LONG_CALL) as Promise<CreateDataImportResult>;
    },

    /** `unlockPeriod` : annule aussi des transactions d'une période pointée et verrouillée (retire le verrou). */
    revert(publicId: string, unlockPeriod = false) {
        const action = unlockPeriod ? '/revert?unlockPeriod=true' : '/revert';
        return fetchWrapper.post(pathOf(publicId, action), undefined, LONG_CALL) as Promise<RevertDataImportResult>;
    },

    /** Retire l'import de l'historique, sans toucher aux données. */
    remove(publicId: string) {
        return fetchWrapper.delete(pathOf(publicId)) as Promise<void>;
    }
};

/** Modèle enregistré : la correspondance d'une feuille, réappliquée quand un fichier a les mêmes colonnes. */
export interface DataImportTemplate {
    publicId: string;
    name: string;
    isActive: boolean;
    dataType: DataType;
    /** À relire avec `parseStoredMapping` : il a pu être enregistré par une autre version de l'app. */
    dataMapping: unknown;
    createdAt: string | null;
    updatedAt: string | null;
}

export const DATA_TEMPLATE_NAME_MAX = 150;

/** Mêmes routes que les modèles de relevés, distingués par `kind=data`. */
export const dataTemplatesApi = {
    list() {
        return fetchWrapper.get('/api/import-templates?kind=data') as Promise<{ items: DataImportTemplate[]; totalCount: number }>;
    },

    create(name: string, dataMapping: StoredMapping) {
        return fetchWrapper.post('/api/import-templates', {
            name,
            kind: 'data',
            sourceType: dataMapping.encoding ? 'csv' : 'excel',
            dataType: dataMapping.type,
            dataMapping
        }) as Promise<DataImportTemplate>;
    },

    update(publicId: string, body: Pick<DataImportTemplate, 'name' | 'isActive' | 'dataMapping'>) {
        return fetchWrapper.put(`/api/import-templates/${encodeURIComponent(publicId)}`, body) as Promise<DataImportTemplate>;
    },

    remove(publicId: string) {
        return fetchWrapper.delete(`/api/import-templates/${encodeURIComponent(publicId)}`) as Promise<void>;
    }
};
