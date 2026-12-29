import { uploadKindOf } from '@/features/files/kinds';
import { AppError } from '@/utils/errors/app-error';
import { filesApi } from '@/features/files/api';
import { isQuotaExceededMessage } from '@/features/files/format';
import { buildUpdateFileRequest, type FileFormFields } from '@/features/files/payload';
import { FILE_PAGE_SIZE_DEFAULT, type FileDto, type ListFilesQuery } from '@/features/files/types';
import { filesListKey, nextPageFromLoaded, type FilesState } from '@/features/files/stores/internal/files-state';
import { decryptFileFields, encryptFileUpdate } from '@/features/files/vault-fields';
import { FileContentLockedError, loadReadableFile } from '@/features/files/content';
import { isCipher } from '@/features/vault/crypto';
import { useVaultStore } from '@/features/vault/stores/vault-store';
import { generatePublicId, isConflictError } from '@/features/vault/public-id';
import { useFileSyncStore } from '@/features/files/sync/sync-store';
import { isTauri } from '@/utils/helpers/platform-helpers';
import { useFileContentIndexStore } from '@/features/files/content-index/content-index-store';

/** Store de synchro, seulement dans l'app de bureau (le navigateur n'a pas de dossier local). */
function desktopSync() {
    return isTauri() ? useFileSyncStore() : null;
}

/** Le texte gardé sur l'appareil pour la recherche part avec le fichier (lot 4, D2) ; un échec n'arrête pas la suppression. */
async function forgetIndexedContent(publicId: string): Promise<void> {
    try {
        await useFileContentIndexStore().remove(publicId);
    } catch {
        // index indisponible (pas de Pinia, IndexedDB refusée) : l'élagage de la liste le rattrapera
    }
}

/** Options de suppression dans l'app de bureau. */
export type DeleteFileOptions = {
    /**
     * Fichier en ligne et présent sur ce poste : `false` retire seulement la copie locale (le fichier reste en ligne).
     * Par défaut, suppression partout.
     */
    alsoOnline?: boolean;
};

/** Destination d'un envoi. Dans les deux cas, le fichier part en clair et directement en ligne : d'autres que la personne l'ouvrent. */
export type UploadFileOptions = {
    /** Range le fichier dans le dossier du foyer. */
    family?: boolean;
    /** Le fichier sera joint à un élément du foyer ; il reste dans les fichiers personnels. */
    household?: boolean;
};

/** Déchiffre nom et description (Coffre ouvert) d’une liste de fichiers. */
function prepareFiles(files: FileDto[]): Promise<FileDto[]> {
    return Promise.all(files.map(decryptFileFields));
}

export const FILE_NOT_FOUND_MESSAGE = 'Ce fichier n’est plus disponible.';

function payloadErrorMessage(code: string): string {
    switch (code) {
        case 'nameRequired':
            return 'Le nom du fichier est obligatoire.';
        case 'documentDateInvalid':
            return 'La date du document est invalide.';
        default:
            return 'Données invalides.';
    }
}

export function createFilesCrud(state: FilesState) {
    const {
        items,
        itemsByListKey,
        activeListKey,
        pageSize,
        totalCount,
        loading,
        loadingMore,
        error,
        cache,
        initialized,
        clearError,
        beginActing,
        endActing,
        setList,
        activateList,
        upsertItem,
        removeItemLocal,
        invalidateAllLists,
        usage
    } = state;

    let listRequestSeq = 0;

    function rememberNotFound() {
        error.value = FILE_NOT_FOUND_MESSAGE;
    }

    function touchHydratedListCaches() {
        for (const key of itemsByListKey.keys()) {
            cache.touch(key);
        }
    }

    async function loadList(query: ListFilesQuery & { force?: boolean } = {}) {
        const key = filesListKey(query.scope);
        const requestId = ++listRequestSeq;
        const force = !!query.force;
        // Un loadMore en vol est supplanté (sa réponse sera ignorée via le seq) : libérer le verrou.
        loadingMore.value = false;
        activateList(key);
        loading.value = true;
        clearError();

        async function fetchPage(ensureForce: boolean): Promise<boolean> {
            let applied = false;
            await cache.ensure(
                key,
                async () => {
                    try {
                        const result = await filesApi.list({
                            page: 1,
                            pageSize: query.pageSize ?? FILE_PAGE_SIZE_DEFAULT,
                            ...(query.scope === 'foyer' ? { scope: 'foyer' as const } : {})
                        });
                        if (requestId !== listRequestSeq) return;
                        const nextItems = await prepareFiles(Array.isArray(result?.items) ? result.items : []);
                        if (requestId !== listRequestSeq) return;
                        setList(key, nextItems, {
                            page: result?.page ?? 1,
                            pageSize: result?.pageSize ?? query.pageSize ?? FILE_PAGE_SIZE_DEFAULT,
                            totalCount: result?.totalCount ?? nextItems.length
                        });
                        applied = true;
                    } catch (e: unknown) {
                        if (requestId === listRequestSeq) {
                            error.value = AppError.fromUnknown(e).message;
                        }
                        throw e;
                    }
                },
                { force: ensureForce }
            );
            return applied;
        }

        try {
            const applied = await fetchPage(force);
            if (requestId === listRequestSeq && (force || !cache.isFresh(key)) && !applied) {
                await fetchPage(true);
            }
        } finally {
            if (requestId === listRequestSeq) {
                loading.value = false;
                initialized.value = true;
            }
        }
        if (requestId !== listRequestSeq) {
            cache.invalidate(key);
            return;
        }
        activateList(key);
    }

    function cancelPendingLoads() {
        listRequestSeq += 1;
        loading.value = false;
        loadingMore.value = false;
    }

    async function loadMore() {
        if (loading.value || loadingMore.value) return;
        if (items.value.length >= totalCount.value) return;
        const key = activeListKey.value;
        const requestId = ++listRequestSeq;
        loadingMore.value = true;
        clearError();
        try {
            const size = pageSize.value || FILE_PAGE_SIZE_DEFAULT;
            const prev = itemsByListKey.get(key)?.items ?? [];
            const nextPage = nextPageFromLoaded(prev.length, size);
            const result = await filesApi.list({
                page: nextPage,
                pageSize: size,
                ...(key === 'list:foyer' ? { scope: 'foyer' as const } : {})
            });
            if (requestId !== listRequestSeq) return;
            const incoming = await prepareFiles(Array.isArray(result?.items) ? result.items : []);
            if (requestId !== listRequestSeq) return;
            const byId = new Map<string, FileDto>();
            for (const item of prev) byId.set(item.publicId, item);
            for (const item of incoming) byId.set(item.publicId, item);
            const merged = [...byId.values()];
            setList(key, merged, {
                page: result?.page ?? nextPage,
                pageSize: result?.pageSize ?? size,
                // Page vide : plus rien côté serveur, on arrête hasMore.
                totalCount: incoming.length ? (result?.totalCount ?? totalCount.value) : merged.length
            });
            cache.touch(key);
        } catch (e: unknown) {
            if (requestId === listRequestSeq) {
                error.value = AppError.fromUnknown(e).message;
            }
            throw e;
        } finally {
            if (requestId === listRequestSeq) {
                loadingMore.value = false;
            }
        }
    }

    async function loadUsage() {
        try {
            usage.value = await filesApi.usage();
        } catch {
            /* La barre reste sur la dernière valeur connue ; ne pas écraser error liste. */
        }
    }

    async function fetchFile(publicId: string): Promise<FileDto | null> {
        try {
            const file = await decryptFileFields(await filesApi.get(publicId));
            upsertItem(file);
            return file;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            if (err.status === 404) {
                removeItemLocal(publicId);
                return null;
            }
            throw err;
        }
    }

    /** Nouveaux identifiants tirés après un 409 avant d’abandonner. */
    const UPLOAD_ID_RETRIES = 3;

    /**
     * Périmètre étendu ouvert : le client choisit le `publicId`, chiffre le fichier (PDF ou photo, type déclaré) (AAD `file:content:<publicId>`)
     * et son nom (`file:name_original:<publicId>`), puis envoie tout en un seul `POST` avec `encrypted=true`.
     * Un 409 `CONFLICT` sur l’identifiant fait retirer un identifiant et rechiffrer. Sinon, ou pour le foyer : upload en clair.
     */
    async function uploadWithVault(
        file: File,
        onProgress?: (percent: number) => void,
        { family = false, household = false }: UploadFileOptions = {}
    ): Promise<FileDto> {
        const progress = {
            onUploadProgress: (event: { loaded: number; total?: number }) => {
                if (!onProgress || !event.total) return;
                onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
            }
        };
        const vault = useVaultStore();
        const kind = await uploadKindOf(file);
        for (let attempt = 0; ; attempt += 1) {
            const publicId = generatePublicId();
            const sealed = family || household ? null : await vault.encryptFile(file, publicId);
            if (!sealed) {
                return decryptFileFields(await filesApi.upload(file, progress, { family }));
            }
            try {
                return await decryptFileFields(await filesApi.upload(sealed, progress, { encrypted: true, publicId, kind }));
            } catch (e: unknown) {
                if (!isConflictError(e) || attempt >= UPLOAD_ID_RETRIES) throw e;
            }
        }
    }

    async function uploadFile(file: File, onProgress?: (percent: number) => void, options: UploadFileOptions = {}) {
        beginActing();
        clearError();
        let refreshUsage = false;
        try {
            const sync = desktopSync();
            const created =
                !options.family && !options.household && sync?.ready
                    ? await sync.addFile(file)
                    : await uploadWithVault(file, onProgress, options);
            upsertItem(created);
            touchHydratedListCaches();
            refreshUsage = true;
            return created;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            error.value = err.message;
            if (err.status === 400 && isQuotaExceededMessage(err.message)) {
                refreshUsage = true;
            }
            throw err;
        } finally {
            endActing();
            if (refreshUsage) {
                await loadUsage();
            }
        }
    }

    async function updateFile(publicId: string, fields: FileFormFields) {
        beginActing();
        clearError();
        try {
            const current = state.findByPublicId(publicId);
            if (!current) {
                throw new AppError(FILE_NOT_FOUND_MESSAGE, 404);
            }
            const built = buildUpdateFileRequest(current, fields);
            if (!built.ok) {
                throw new AppError(payloadErrorMessage(built.code), 400, built.code);
            }
            if (!built.hasChanges) return current;
            // un fichier du dossier du foyer, ou joint à un élément du foyer, se lit à plusieurs : nom et description en clair
            const shared = current.isFamily || current.isHouseholdPiece;
            const body = shared ? built.request : await encryptFileUpdate(publicId, built.request);
            const updated = await decryptFileFields(await filesApi.update(publicId, body));
            upsertItem(updated);
            desktopSync()?.upsertRemote(updated);
            touchHydratedListCaches();
            return updated;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            if (err.status === 404) {
                rememberNotFound();
                removeItemLocal(publicId);
                invalidateAllLists();
            } else {
                error.value = err.message;
            }
            throw err;
        } finally {
            endActing();
        }
    }

    /**
     * Ouvre un fichier du Coffre pour le foyer : nom, description et contenu sont déchiffrés ici, puis enregistrés en clair.
     * Un contenu déjà en clair (fichier d'avant le Coffre) ne repart pas.
     * @returns `false` si le Coffre ne peut pas l'ouvrir sur cet appareil ; rien n'est alors changé.
     */
    async function openForHousehold(publicId: string): Promise<boolean> {
        const stored = await filesApi.get(publicId);
        const readable = await decryptFileFields(stored);
        if (isCipher(readable.nameOriginal)) return false;
        const description = isCipher(readable.description) ? null : readable.description;
        let updated: FileDto;
        if (stored.encrypted) {
            let content: Blob;
            try {
                content = await loadReadableFile(publicId, { keep: false });
            } catch (e: unknown) {
                if (e instanceof FileContentLockedError) return false;
                throw e;
            }
            updated = await decryptFileFields(await filesApi.open(publicId, content, readable.nameOriginal, description));
            await desktopSync()?.replaceLocalCopy(updated, content);
        } else {
            const body = { nameOriginal: readable.nameOriginal, ...(description ? { description } : {}) };
            updated = await decryptFileFields(await filesApi.update(publicId, body));
            desktopSync()?.upsertRemote(updated);
        }
        // la liste affichée suit ; un fichier hors de la page chargée n'y entre pas
        if (state.findByPublicId(publicId)) upsertItem(updated);
        return true;
    }

    async function deleteFile(publicId: string, options: DeleteFileOptions = {}) {
        beginActing();
        clearError();
        let refreshUsage = false;
        try {
            const sync = desktopSync();
            const current = state.findByPublicId(publicId);
            const onlineHere = !!sync && (current?.contentLocation ?? 'online') === 'online' && sync.isHere(publicId);
            if (sync && onlineHere && options.alsoOnline === false) {
                await sync.removeLocalCopy(publicId);
                return;
            }
            await filesApi.remove(publicId);
            await sync?.forget(publicId).catch(() => undefined);
            // le texte gardé pour la recherche part avec le fichier (lot 4, D2)
            await forgetIndexedContent(publicId);
            removeItemLocal(publicId);
            touchHydratedListCaches();
            refreshUsage = true;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            if (err.status === 404) {
                rememberNotFound();
                removeItemLocal(publicId);
                await forgetIndexedContent(publicId);
                invalidateAllLists();
            } else {
                error.value = err.message;
            }
            throw err;
        } finally {
            endActing();
            if (refreshUsage) {
                await loadUsage();
            }
        }
    }

    /**
     * Inclut ou exclut un fichier de la synchro. Exclure un fichier en ligne avec `removeOnline` le garde seulement
     * sur ce poste (copie locale vérifiée avant de retirer la copie en ligne) et libère le quota.
     */
    async function setSyncExcluded(publicId: string, excluded: boolean, removeOnline = false) {
        beginActing();
        clearError();
        try {
            const sync = desktopSync();
            let updated = await decryptFileFields(await filesApi.update(publicId, { syncExcluded: excluded }));
            if (sync && excluded && removeOnline && (updated.contentLocation ?? 'online') === 'online') {
                updated = await sync.keepOnlyHere(updated);
            }
            upsertItem(updated);
            sync?.upsertRemote(updated);
            touchHydratedListCaches();
            void sync?.run();
            await loadUsage();
            return updated;
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            error.value = err.message;
            throw err;
        } finally {
            endActing();
        }
    }

    async function refetchActive(force = true) {
        await loadList({ force }).catch(() => undefined);
    }

    return {
        loadList,
        loadMore,
        loadUsage,
        cancelPendingLoads,
        fetchFile,
        uploadFile,
        updateFile,
        openForHousehold,
        deleteFile,
        setSyncExcluded,
        invalidateAllLists,
        refetchActive
    };
}

export type FilesCrud = ReturnType<typeof createFilesCrud>;
