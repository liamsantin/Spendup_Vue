<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';
import {
    FILE_SORT_DEFAULT,
    fileSizeParts,
    isFileLinkedToTransactionsMessage,
    isQuotaExceededMessage,
    matchesFileSearch,
    parseFileSort,
    sortFiles,
    wouldExceedQuota,
    type FileSort
} from '@/features/files/format';
import { downloadFileBlob } from '@/features/files/composables/useFileContentUrl';
import { useFilesStore } from '@/features/files/stores/files-store';
import { FILE_PAGE_SIZE_MAX, FILE_SEARCH_MAX, type FileDto } from '@/features/files/types';
import { FILE_UPLOAD_ACCEPT } from '@/features/files/kinds';
import { prepareUploadFile } from '@/features/files/validate-upload';
import FileListItem from '@/features/files/components/list/FileListItem.vue';
import FileTable from '@/features/files/components/list/FileTable.vue';
import FileEditModal from '@/features/files/components/modals/FileEditModal.vue';
import FileUsageMeter from '@/features/files/components/FileUsageMeter.vue';
import FileSyncPanel from '@/features/files/components/sync/FileSyncPanel.vue';
import FileSyncModal from '@/features/files/components/sync/FileSyncModal.vue';
import ExchangeSendModal from '@/features/exchanges/components/ExchangeSendModal.vue';
import { useFileSyncStore } from '@/features/files/sync/sync-store';
import { downloadCsv } from '@/utils/helpers/csv';
import { sensitiveExportValue } from '@/features/vault/display';
import { vAnnounce } from '@/app/a11y/announcer';
import FileDocumentSuggestion from '@/features/files/components/FileDocumentSuggestion.vue';
import { useFileContentIndexStore } from '@/features/files/content-index/content-index-store';
import type { FileAnalysis } from '@/features/files/content-index/analyze';
import type { FileFormFields } from '@/features/files/payload';
import { DOCUMENT_KINDS, type DocumentKind } from '@/features/ocr/classify';

const FILES_PATH = '/app/gestion/files';

const props = withDefaults(
    defineProps<{
        search?: string | null;
        sort?: FileSort;
        /** `foyer` : dossier du foyer. `personnel` : fichiers de la personne. */
        scope?: 'personnel' | 'foyer';
    }>(),
    { search: null, sort: FILE_SORT_DEFAULT, scope: 'personnel' }
);

const emit = defineEmits<{
    sort: [value: FileSort];
}>();

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const store = useFilesStore();
const fileSync = useFileSyncStore();
const contentIndex = useFileContentIndexStore();

/** Proposition pour le dernier fichier déposé (lot 4, phase 7). */
type Suggestion = { file: FileDto; blob: Blob; analysis: FileAnalysis | null; reading: boolean; applied: boolean };
const suggestion = ref<Suggestion | null>(null);
let suggestionController: AbortController | null = null;
/** Dossier affiché : type de document reconnu par l'index de l'appareil ; vide = tous. */
const folder = ref<DocumentKind | ''>('');

const fileInputRef = ref<HTMLInputElement | null>(null);
const dragging = ref(false);
const uploadProgress = ref(0);
const uploadingName = ref<string | null>(null);
const editTarget = ref<FileDto | null>(null);
const deleteTarget = ref<FileDto | null>(null);
const localError = ref<string | null>(null);
/** Fichier à envoyer à un ami ou à un membre du foyer (roadmap Échanges, phase 3). */
const sendTarget = ref<FileDto | null>(null);
const sendOpen = computed({
    get: () => !!sendTarget.value,
    set: (value: boolean) => {
        if (!value) sendTarget.value = null;
    }
});
const syncTarget = ref<FileDto | null>(null);

const syncOpen = computed({
    get: () => !!syncTarget.value,
    set: (value: boolean) => {
        if (!value) syncTarget.value = null;
    }
});

const editOpen = computed({
    get: () => !!editTarget.value,
    set: (value: boolean) => {
        if (!value) editTarget.value = null;
    }
});

const deleteOpen = computed({
    get: () => !!deleteTarget.value,
    set: (value: boolean) => {
        if (!value) deleteTarget.value = null;
    }
});

const filterSearch = computed(() => props.search?.trim().slice(0, FILE_SEARCH_MAX) || null);
const listSort = computed(() => parseFileSort(props.sort));
const previewId = computed(() => {
    const raw = route.params.publicId;
    return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
});

const visibleItems = computed(() => {
    const needle = filterSearch.value;
    const kind = folder.value;
    const items = store.items.filter(
        (file) =>
            (!kind || contentIndex.entryOf(file.publicId)?.kind === kind) &&
            (!needle || matchesFileSearch(file, needle, contentIndex.foldedTextOf(file.publicId)))
    );
    return sortFiles(items, listSort.value);
});

/** Dossiers présents : types reconnus parmi les fichiers chargés, dans l'ordre du classement. */
const folders = computed(() => {
    const present = new Set(store.items.map((file) => contentIndex.entryOf(file.publicId)?.kind));
    return DOCUMENT_KINDS.filter((kind) => present.has(kind));
});

/** Fichiers chargés dont le contenu n'est pas encore lu sur cet appareil. */
const unindexedCount = computed(() => store.items.filter((file) => !contentIndex.isIndexed(file.publicId)).length);
/** Scans et photos chargés, indexés sans texte : lisibles par OCR sur demande. */
const unreadCount = computed(() => store.items.filter((file) => contentIndex.isUnread(file.publicId)).length);

const emptyCopy = computed(() => (filterSearch.value ? t('filesPage.empty.filtered') : t('filesPage.empty.list')));
const hasSearched = ref(!!filterSearch.value);
const searchRevealKey = ref(0);
const searchReveals = computed(() => hasSearched.value || !!filterSearch.value);
const uploading = computed(() => !!uploadingName.value);

async function loadDirectory(force = false) {
    localError.value = null;
    try {
        await store.loadList({
            pageSize: filterSearch.value ? FILE_PAGE_SIZE_MAX : undefined,
            scope: props.scope,
            force
        });
        // liste complète du dossier : l'index oublie les fichiers supprimés ailleurs
        if (!store.hasMore) void contentIndex.prune(new Set(store.items.map((file) => file.publicId)), props.scope === 'foyer');
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
    }
}

function onVisibilityChange() {
    if (document.visibilityState !== 'visible' || !store.initialized) return;
    void loadDirectory(true).catch(() => undefined);
}

onMounted(() => {
    document.addEventListener('visibilitychange', onVisibilityChange);
    void contentIndex.load().catch(() => undefined);
    void store.loadUsage();
    void loadDirectory()
        .then(async () => {
            if (previewId.value && !store.findByPublicId(previewId.value)) {
                const file = await store.fetchFile(previewId.value);
                if (!file) {
                    localError.value = t('filesPage.errors.notFound');
                    void router.replace({ path: FILES_PATH, query: route.query });
                }
            }
        })
        .catch(() => undefined);
});

onUnmounted(() => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    suggestionController?.abort();
    contentIndex.cancelIndexing();
});

/**
 * Analyse sur l'appareil un fichier qui vient d'être déposé et propose type, dossier, nom et date.
 * @param ocr Lire aussi un scan ou une photo (moteur OCR chargé), sur demande.
 */
async function suggestFor(file: FileDto, blob: Blob, ocr = false) {
    suggestionController?.abort();
    const controller = (suggestionController = new AbortController());
    const previous = suggestion.value?.file.publicId === file.publicId ? suggestion.value.analysis : null;
    suggestion.value = { file, blob, analysis: previous, reading: true, applied: false };
    let analysis: FileAnalysis;
    try {
        analysis = await contentIndex.analyze(file, blob, { locale: locale.value, ocr, signal: controller.signal });
    } catch {
        analysis = { guess: null, text: '', unread: false, source: 'text' };
    }
    if (controller.signal.aborted || suggestion.value?.file.publicId !== file.publicId) return;
    suggestion.value = { ...suggestion.value, analysis, reading: false };
}

async function applySuggestion(fields: FileFormFields) {
    const current = suggestion.value;
    if (!current) return;
    localError.value = null;
    try {
        const updated = await store.updateFile(current.file.publicId, fields);
        if (suggestion.value?.file.publicId === updated.publicId) suggestion.value = { ...suggestion.value, file: updated, applied: true };
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
    }
}

function dismissSuggestion() {
    suggestionController?.abort();
    suggestion.value = null;
}

function prepareContentSearch() {
    void contentIndex.indexMissing(store.items, locale.value);
}

function readUnreadScans() {
    void contentIndex.readUnread(store.items, locale.value);
}

watch(
    () => props.scope,
    () => {
        void loadDirectory(true);
    }
);

watch(filterSearch, async (search, previousSearch) => {
    if (search && store.hasMore) {
        await loadDirectory(true).catch(() => undefined);
    }
    if (search) hasSearched.value = true;
    if (search !== previousSearch && (search || previousSearch)) {
        searchRevealKey.value += 1;
    }
});

watch(previewId, async (id) => {
    if (!id) return;
    if (store.findByPublicId(id)) return;
    try {
        const file = await store.fetchFile(id);
        if (!file) {
            localError.value = t('filesPage.errors.notFound');
            void router.replace({ path: FILES_PATH, query: route.query });
        }
    } catch (e: unknown) {
        localError.value = getErrorMessage(e);
    }
});

function exportCsv() {
    const header = (['name', 'documentDate', 'size', 'added', 'description'] as const).map((key) => t(`filesPage.columns.${key}`));
    // Coffre ouvert : valeurs en clair ; sinon un chiffré sort marqué « chiffré », jamais tel quel.
    const encrypted = t('vault.encrypted');
    const rows = visibleItems.value.map((file) => {
        const parts = fileSizeParts(file.sizeBytes);
        return [
            sensitiveExportValue(file.nameOriginal, encrypted) ?? '',
            file.documentDate ?? '',
            t(`filesPage.size.${parts.unit}`, { n: parts.n }),
            file.createdAt,
            sensitiveExportValue(file.description, encrypted) ?? ''
        ];
    });
    downloadCsv('fichiers', header, rows);
}

const visibleCount = computed(() => visibleItems.value.length);

function openPicker() {
    fileInputRef.value?.click();
}

defineExpose({
    openPicker,
    onFiles: (files: FileList | File[]) => void uploadFiles(files),
    openEdit: (file: FileDto) => {
        editTarget.value = file;
    },
    requestDelete,
    exportCsv,
    visibleCount
});

function openPreview(file: FileDto) {
    void router.push({ path: `${FILES_PATH}/${file.publicId}`, query: route.query });
}

async function onDownload(file: FileDto) {
    localError.value = null;
    try {
        await downloadFileBlob(file.publicId, file.nameOriginal);
    } catch (e: unknown) {
        const err = AppError.fromUnknown(e);
        localError.value = err.status === 404 ? t('filesPage.errors.notFound') : getErrorMessage(e);
    }
}

function requestDelete(file: FileDto) {
    deleteTarget.value = file;
}

/** Fichier en ligne et présent sur ce poste : demander s'il faut aussi le supprimer en ligne. */
const deleteAsksOnline = computed(() => {
    const target = deleteTarget.value;
    if (!target || !fileSync.ready) return false;
    return (target.contentLocation ?? 'online') === 'online' && fileSync.isHere(target.publicId);
});

async function confirmDelete(alsoOnline = true) {
    if (!deleteTarget.value) return;
    localError.value = null;
    const id = deleteTarget.value.publicId;
    try {
        await store.deleteFile(id, { alsoOnline });
        deleteTarget.value = null;
        if (suggestion.value?.file.publicId === id) dismissSuggestion();
        if (previewId.value === id) {
            void router.replace({ path: FILES_PATH, query: route.query });
        }
    } catch (e: unknown) {
        const err = AppError.fromUnknown(e);
        if (err.status === 404) {
            localError.value = t('filesPage.errors.notFound');
            deleteTarget.value = null;
            void loadDirectory(true).catch(() => undefined);
            return;
        }
        if (isFileLinkedToTransactionsMessage(err.message)) {
            localError.value = t('filesPage.errors.linkedToTransactions');
            return;
        }
        localError.value = getErrorMessage(e);
    }
}

async function uploadFiles(list: FileList | File[]) {
    const files = Array.from(list);
    if (!files.length || uploading.value) return;
    localError.value = null;
    store.clearError();

    // un fichier refusé n'arrête pas les suivants ; chaque refus est nommé dans le message final
    const failures: string[] = [];
    const fail = (file: File, message: string) => failures.push(`${file.name} : ${message}`);
    let lastUploaded: { file: FileDto; blob: Blob } | null = null;
    for (const picked of files) {
        const check = await prepareUploadFile(picked);
        if (!check.ok) {
            fail(picked, t(`filesPage.errors.${check.code}`));
            continue;
        }
        const file = check.file;
        const usage = store.usage;
        if (usage && wouldExceedQuota(usage, file.size)) {
            fail(file, t('filesPage.errors.quotaExceeded'));
            continue;
        }
        uploadingName.value = file.name;
        uploadProgress.value = 0;
        try {
            const created = await store.uploadFile(
                file,
                (percent) => {
                    uploadProgress.value = percent;
                },
                { family: props.scope === 'foyer' }
            );
            lastUploaded = { file: created, blob: file };
        } catch (e: unknown) {
            const err = AppError.fromUnknown(e);
            fail(file, isQuotaExceededMessage(err.message) ? t('filesPage.errors.quotaExceeded') : getErrorMessage(e));
        } finally {
            uploadingName.value = null;
            uploadProgress.value = 0;
        }
    }
    localError.value = failures.length ? failures.join(' · ') : null;
    if (lastUploaded) void suggestFor(lastUploaded.file, lastUploaded.blob);
}

function onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    // FileList est live : vider l’input avant la copie annule la sélection.
    const files = input.files ? Array.from(input.files) : [];
    input.value = '';
    if (files.length) void uploadFiles(files);
}

function isFileDrag(event: DragEvent) {
    return Array.from(event.dataTransfer?.types ?? []).includes('Files');
}

function onDragEnter(event: DragEvent) {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    dragging.value = true;
}

function onDragOver(event: DragEvent) {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    dragging.value = true;
}

function onDragLeave(event: DragEvent) {
    const next = event.relatedTarget as Node | null;
    if (next && (event.currentTarget as Node).contains(next)) return;
    dragging.value = false;
}

function onDrop(event: DragEvent) {
    event.preventDefault();
    dragging.value = false;
    const files = event.dataTransfer?.files;
    if (files?.length) void uploadFiles(files);
}
</script>

<template>
    <!-- eslint-disable-next-line vuejs-accessibility/no-static-element-interactions -- zone de dépôt ; au clavier, le bouton Parcourir -->
    <div class="files-panel" @dragenter="onDragEnter" @dragover="onDragOver" @dragleave="onDragLeave" @drop="onDrop">
        <input
            ref="fileInputRef"
            tabindex="-1"
            aria-hidden="true"
            class="files-panel__input"
            type="file"
            :accept="FILE_UPLOAD_ACCEPT"
            @change="onFileSelected"
        />

        <AppAlert
            v-if="localError || store.error"
            type="error"
            class="su-alert"
            closable
            @dismiss="
                localError = null;
                store.clearError();
            "
        >
            {{ localError || store.error }}
        </AppAlert>

        <!-- zone de dépôt : cadre 1 px noir pointillé, sans fond ; s’active au survol d’un fichier -->
        <div class="files-dropzone" :class="{ 'is-dragging': dragging, 'is-busy': uploading }">
            <div class="files-dropzone__copy">
                <p class="files-dropzone__title">{{ t('filesPage.drop.title') }}</p>
                <p class="files-dropzone__body">{{ t('filesPage.drop.body') }}</p>
            </div>
            <button type="button" class="su-btn" :disabled="store.acting || uploading" @click="openPicker">
                {{ t('filesPage.actions.upload') }}
            </button>
        </div>

        <div v-if="uploading" v-announce.once class="files-panel__progress">
            <p>{{ t('filesPage.upload.progress', { name: uploadingName, percent: uploadProgress }) }}</p>
            <div class="su-gauge files-panel__bar">
                <span class="su-gauge__fill su-gauge__fill--blue" :style="{ width: `${uploadProgress}%` }" />
            </div>
        </div>

        <FileDocumentSuggestion
            v-if="suggestion"
            :file="suggestion.file"
            :analysis="suggestion.analysis"
            :reading="suggestion.reading"
            :applied="suggestion.applied"
            :acting="store.acting"
            @apply="applySuggestion"
            @read-ocr="suggestFor(suggestion.file, suggestion.blob, true)"
            @dismiss="dismissSuggestion"
        />

        <FileUsageMeter v-if="store.usage" class="files-panel__usage" :usage="store.usage" />

        <FileSyncPanel v-if="scope !== 'foyer'" />

        <div v-if="store.items.length" class="files-content">
            <label v-if="folders.length" class="files-content__folder">
                <span>{{ t('filesPage.content.folder.label') }}</span>
                <select v-model="folder" class="su-input">
                    <option value="">{{ t('filesPage.content.folder.all') }}</option>
                    <option v-for="kind in folders" :key="kind" :value="kind">{{ t(`filesPage.content.kinds.${kind}`) }}</option>
                </select>
            </label>
            <template v-if="contentIndex.progress">
                <span v-announce.once class="files-content__status">
                    {{ t('filesPage.content.index.progress', contentIndex.progress) }}
                </span>
                <button type="button" class="su-link" @click="contentIndex.cancelIndexing()">
                    {{ t('filesPage.content.index.cancel') }}
                </button>
            </template>
            <template v-else>
                <button
                    v-if="unindexedCount"
                    type="button"
                    class="su-link"
                    :title="t('filesPage.content.index.hint')"
                    @click="prepareContentSearch"
                >
                    {{ t('filesPage.content.index.prepare', { n: unindexedCount }) }}
                </button>
                <button
                    v-if="unreadCount"
                    type="button"
                    class="su-link"
                    :title="t('filesPage.content.index.ocrHint')"
                    @click="readUnreadScans"
                >
                    {{ t('filesPage.content.index.ocr', { n: unreadCount }) }}
                </button>
            </template>
        </div>

        <div class="files-panel__scroll">
            <AppLoading v-if="store.loading && !store.items.length" />
            <div
                v-else-if="!visibleItems.length"
                :key="`empty-${searchRevealKey}`"
                class="su-empty"
                :class="{ 'is-search-reveal': searchReveals }"
            >
                <p>{{ emptyCopy }}</p>
            </div>
            <div v-else class="files-directory">
                <div :key="searchRevealKey" class="files-directory__list" :class="{ 'is-search-reveal': searchReveals }">
                    <FileListItem
                        v-for="(file, index) in visibleItems"
                        :key="file.publicId"
                        :file="file"
                        :acting="store.acting || uploading"
                        :style="{ '--i': index }"
                        @preview="openPreview"
                        @download="onDownload"
                        @edit="editTarget = $event"
                        @delete="requestDelete"
                        @sync="syncTarget = $event"
                        @send="sendTarget = $event"
                    />
                </div>
                <FileTable
                    class="files-directory__table"
                    :items="visibleItems"
                    :sort="listSort"
                    :acting="store.acting || uploading"
                    @preview="openPreview"
                    @download="onDownload"
                    @edit="editTarget = $event"
                    @delete="requestDelete"
                    @sync="syncTarget = $event"
                    @send="sendTarget = $event"
                    @sort="emit('sort', $event)"
                />
            </div>

            <div v-if="store.hasMore" class="su-more">
                <button type="button" class="su-btn su-btn--ghost" :disabled="store.loadingMore" @click="store.loadMore()">
                    {{ t('filesPage.loadMore') }}
                </button>
            </div>
        </div>

        <FileEditModal v-model="editOpen" :file="editTarget" />

        <AppConfirmationModal
            v-model="deleteOpen"
            :title="t('filesPage.deleteModal.title')"
            :message="deleteAsksOnline ? t('filesPage.sync.deleteModal.body') : t('filesPage.deleteModal.body')"
            :confirm-label="t('filesPage.actions.delete')"
            confirm-color="error"
            :loading="store.acting"
            @confirm="confirmDelete()"
        >
            <template v-if="deleteAsksOnline" #footer="{ close }">
                <button type="button" class="su-btn su-btn--ghost" :disabled="store.acting" @click="close">
                    {{ t('common.cancel') }}
                </button>
                <button type="button" class="su-btn su-btn--ink" :disabled="store.acting" @click="confirmDelete(false)">
                    {{ t('filesPage.sync.deleteModal.localOnly') }}
                </button>
                <button type="button" class="su-btn su-btn--danger" :disabled="store.acting" @click="confirmDelete(true)">
                    {{ t('filesPage.sync.deleteModal.everywhere') }}
                </button>
            </template>
        </AppConfirmationModal>

        <FileSyncModal v-model="syncOpen" :file="syncTarget" />
        <ExchangeSendModal v-model="sendOpen" :file="sendTarget" />
    </div>
</template>

<style scoped>
.files-panel {
    container: files / inline-size;
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
}

.files-panel__input {
    display: none;
}

/* ── zone de dépôt ──────────────────────────────────── */
.files-dropzone {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px 24px;
    margin: 0 0 24px;
    padding: 20px 24px;
    border: 1px dashed var(--ink);
    border-radius: 0;
    background: transparent;
    color: var(--gray);
    transition:
        border-color 0.15s var(--ease),
        color 0.15s var(--ease);
}

.files-dropzone.is-dragging {
    border-style: solid;
    border-color: var(--blue-btn);
    color: var(--blue-ink);
}

.files-dropzone.is-busy {
    opacity: 0.6;
}

.files-dropzone__copy {
    min-width: 0;
}

.files-dropzone__title {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    color: var(--ink);
}

.files-dropzone.is-dragging .files-dropzone__title {
    color: var(--blue-ink);
}

.files-dropzone__body {
    margin: 2px 0 0;
    font-size: 13px;
    color: inherit;
}

/* ── envoi en cours : texte + jauge carrée bleue ───── */
.files-panel__progress {
    flex: none;
    margin: 0 0 16px;
}

.files-panel__progress p {
    margin: 0 0 8px;
    font-size: 13px;
    color: var(--gray);
    font-variant-numeric: tabular-nums;
}

.files-panel__bar {
    height: 4px;
}

.files-panel :deep(.file-usage) {
    flex: none;
    margin: 0 0 24px;
}

/* ── dossiers et recherche dans le contenu (index de l'appareil) ── */
.files-content {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
    margin: 0 0 16px;
    font-size: 13px;
    color: var(--gray);
}

.files-content__folder {
    display: flex;
    align-items: center;
    gap: 8px;
}

.files-content__status {
    font-variant-numeric: tabular-nums;
}

.files-panel__scroll {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
}

.files-directory {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 0;
}

.files-directory__list {
    display: flex;
    flex-direction: column;
    gap: 0;
    overflow: visible;
}

.files-directory__table {
    display: none;
}

@media (min-width: 768px) {
    .files-directory__list {
        display: none;
    }

    .files-directory__table {
        display: flex;
        flex: 1 1 auto;
        min-height: 0;
        flex-direction: column;
    }
}

/* panneau étroit (tablette, menu latéral ouvert) : la liste, où le nom et la date se lisent en entier */
@container files (max-width: 699.98px) {
    .files-panel__scroll {
        overflow: auto;
        scrollbar-width: thin;
    }

    .files-directory {
        flex: none;
    }

    .files-directory__list {
        display: flex;
    }

    .files-directory__table {
        display: none;
    }
}

@media (max-width: 767px) {
    .files-panel__scroll {
        display: block;
        overflow: auto;
        -webkit-overflow-scrolling: touch;
    }

    .files-directory {
        display: block;
        padding: 0;
    }

    .files-dropzone {
        margin-bottom: 16px;
        padding: 16px;
    }

    .files-panel :deep(.file-usage) {
        margin-bottom: 16px;
    }
}
</style>
