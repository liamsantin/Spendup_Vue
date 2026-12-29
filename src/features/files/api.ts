import type { FileKind } from '@/features/files/kinds';
import { fetchWrapper, type FetchFormOptions } from '@/utils/helpers/fetch-helpers';
import {
    FILE_PAGE_SIZE_DEFAULT,
    FILE_PAGE_SIZE_MAX,
    FILE_UPLOAD_ENCRYPTED_FIELD,
    FILE_UPLOAD_FIELD,
    FILE_UPLOAD_KIND_FIELD,
    FILE_UPLOAD_PUBLIC_ID_FIELD,
    type FileChangesDto,
    type FileDto,
    type FileListDto,
    type FileUsage,
    type ListFilesQuery,
    type RegisterLocalFileRequest,
    type UpdateFileRequest
} from '@/features/files/types';

function clampPageSize(pageSize: number | undefined): number {
    const raw = pageSize ?? FILE_PAGE_SIZE_DEFAULT;
    if (!Number.isFinite(raw)) return FILE_PAGE_SIZE_DEFAULT;
    return Math.min(FILE_PAGE_SIZE_MAX, Math.max(1, Math.trunc(raw)));
}

export const filesApi = {
    list(query: ListFilesQuery = {}) {
        const page = Math.max(1, Math.trunc(query.page ?? 1));
        const params = new URLSearchParams({
            page: String(page),
            pageSize: String(clampPageSize(query.pageSize))
        });
        if (query.scope === 'foyer') params.set('scope', 'foyer');
        return fetchWrapper.get(`/api/files?${params}`) as Promise<FileListDto>;
    },

    get(publicId: string) {
        return fetchWrapper.get(`/api/files/${encodeURIComponent(publicId)}`) as Promise<FileDto>;
    },

    /** Quota blobs PDF uniques — ne pas dériver de `GET /api/files`. */
    usage() {
        return fetchWrapper.get('/api/files/usage') as Promise<FileUsage>;
    },

    /**
     * Contenu brut — pas d’enveloppe. Toujours via fetch authentifié, jamais en `src` iframe.
     * Un fichier chiffré par le Coffre arrive tel quel (octets opaques) : `vault.decryptFile` le rend lisible.
     */
    getContent(publicId: string) {
        return fetchWrapper.getBlob(`/api/files/${encodeURIComponent(publicId)}/content`);
    },

    /**
     * Upload multipart d'un PDF ou d'une photo (JPEG, PNG). `encrypted` : le contenu a été chiffré dans le navigateur
     * (pas de contrôle du contenu, pas de déduplication ; `kind` donne alors son type). `publicId` : identifiant choisi par le client (GUID minuscule) ; le nom du
     * fichier multipart peut alors déjà être chiffré (`enc:v1:`).
     */
    upload(
        file: File,
        options: FetchFormOptions = {},
        vault: { encrypted?: boolean; publicId?: string; kind?: FileKind; family?: boolean } = {}
    ) {
        const form = new FormData();
        form.append(FILE_UPLOAD_FIELD, file);
        if (vault.family) form.append('family', 'true');
        if (vault.encrypted) form.append(FILE_UPLOAD_ENCRYPTED_FIELD, 'true');
        // contenu chiffré : le serveur ne peut pas le lire, le type est déclaré (`pdf` s'il manque)
        if (vault.encrypted && vault.kind) form.append(FILE_UPLOAD_KIND_FIELD, vault.kind);
        if (vault.publicId) form.append(FILE_UPLOAD_PUBLIC_ID_FIELD, vault.publicId);
        return fetchWrapper.postForm('/api/files', form, options) as Promise<FileDto>;
    },

    update(publicId: string, body: UpdateFileRequest) {
        return fetchWrapper.patch(`/api/files/${encodeURIComponent(publicId)}`, body) as Promise<FileDto>;
    },

    /** Changements depuis `since` (le `serverTime` du dernier appel) ; sans `since`, tous les fichiers actifs. */
    changes(since?: string | null) {
        const query = since ? `?since=${encodeURIComponent(since)}` : '';
        return fetchWrapper.get(`/api/files/changes${query}`) as Promise<FileChangesDto>;
    },

    /** Fichier gardé sur ce poste : métadonnées seules, rattachées à l'appareil de la session. */
    registerLocal(body: RegisterLocalFileRequest) {
        return fetchWrapper.post('/api/files/local', body) as Promise<FileDto>;
    },

    /** Met en ligne le blob d'un fichier gardé en local (empreinte vérifiée par l'API, quota appliqué). */
    uploadContent(publicId: string, blob: Blob) {
        const form = new FormData();
        form.append(FILE_UPLOAD_FIELD, blob, `${publicId}.bin`);
        return fetchWrapper.putForm(`/api/files/${encodeURIComponent(publicId)}/content`, form) as Promise<FileDto>;
    },

    /** Fichiers du Coffre devenus la pièce d'un élément du foyer : à ouvrir par leur propriétaire (`open`). */
    toOpen() {
        return fetchWrapper.get('/api/files/to-open') as Promise<{ publicIds: string[] }>;
    },

    /**
     * Ouvre un fichier du Coffre pour le foyer : son contenu déchiffré remplace le contenu scellé, sous son nom lisible.
     * Même identifiant, mêmes liens. L'API vérifie le type et la taille.
     */
    open(publicId: string, content: Blob, name: string, description: string | null) {
        const form = new FormData();
        form.append(FILE_UPLOAD_FIELD, content, 'contenu');
        form.append('name', name);
        if (description) form.append('description', description);
        return fetchWrapper.postForm(`/api/files/${encodeURIComponent(publicId)}/open`, form) as Promise<FileDto>;
    },

    /** Retire la copie en ligne : le fichier ne reste que sur ce poste. */
    removeOnlineContent(publicId: string) {
        return fetchWrapper.delete(`/api/files/${encodeURIComponent(publicId)}/content`) as Promise<FileDto>;
    },

    remove(publicId: string) {
        return fetchWrapper.delete(`/api/files/${encodeURIComponent(publicId)}`) as Promise<void>;
    }
};
