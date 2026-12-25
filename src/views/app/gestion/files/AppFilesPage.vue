<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import {
    AbcIcon,
    ArrowLeftIcon,
    ArrowsSortIcon,
    CalendarIcon,
    DownloadIcon,
    FileExportIcon,
    FileTextIcon,
    PencilIcon,
    ScaleIcon,
    TrashIcon,
    UploadIcon
} from 'vue-tabler-icons';
import AppBoard from '@/components/shared/board/AppBoard.vue';
import AppBoardSearch from '@/components/shared/board/AppBoardSearch.vue';
import { useBoardSearch } from '@/components/shared/board/useBoardSearch';
import AppDropdownFilter from '@/components/shared/dropdown-filter/AppDropdownFilter.vue';
import AppSortChoices from '@/components/shared/dropdown-filter/AppSortChoices.vue';
import type { AppSortGroup } from '@/components/shared/dropdown-filter/sort-choices';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import FilePreview from '@/features/files/components/FilePreview.vue';
import { FILE_SEARCH_MAX, FILE_SORT_DEFAULT, FilesDirectory, isFileSort, parseFileSort, useFilesStore } from '@/features/files';
import { useFamilyStore } from '@/features/family/stores/family-store';
import type { FileSort } from '@/features/files/format';
import type { FileDto } from '@/features/files/types';

const FILES_PATH = '/app/gestion/files';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const store = useFilesStore();
const familyStore = useFamilyStore();
void familyStore.ensureFamily();
const directoryRef = ref<{
    openPicker: () => void;
    openEdit: (file: FileDto) => void;
    requestDelete: (file: FileDto) => void;
    exportCsv: () => void;
    visibleCount: number;
} | null>(null);
const previewRef = ref<{ download: () => void } | null>(null);

function queryString(name: string): string {
    const raw = route.query[name];
    return typeof raw === 'string' ? raw : '';
}

const previewId = computed(() => {
    const raw = route.params.publicId;
    return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
});

const previewing = computed(() => !!previewId.value);

const previewFile = computed(() => {
    if (!previewId.value) return null;
    return store.findByPublicId(previewId.value);
});

const listSort = computed({
    get: () => parseFileSort(queryString('sort')),
    set: (value: string) => patchQuery({ sort: value === FILE_SORT_DEFAULT ? undefined : value })
});

const visibleCount = computed(() => directoryRef.value?.visibleCount ?? 0);
const folder = computed<'personnel' | 'foyer'>(() => (queryString('folder') === 'foyer' && familyStore.hasFamily ? 'foyer' : 'personnel'));

const sortCount = computed(() => (listSort.value === FILE_SORT_DEFAULT ? 0 : 1));

/** Critères de tri : une ligne par critère, le sens en segments (libellé complet pour l'a11y). */
const sortGroups = computed<AppSortGroup<FileSort>[]>(() => {
    const option = (value: FileSort) => ({
        value,
        label: t(`filesPage.sortShort.${value}`),
        ariaLabel: t(`filesPage.sort.${value}`)
    });
    return [
        { id: 'added', label: t('filesPage.sortGroups.added'), icon: CalendarIcon, options: [option('recent'), option('oldest')] },
        { id: 'name', label: t('filesPage.sortGroups.name'), icon: AbcIcon, options: [option('nameAsc'), option('nameDesc')] },
        { id: 'size', label: t('filesPage.sortGroups.size'), icon: ScaleIcon, options: [option('sizeAsc'), option('sizeDesc')] },
        {
            id: 'documentDate',
            label: t('filesPage.sortGroups.documentDate'),
            icon: FileTextIcon,
            options: [option('documentDateDesc'), option('documentDateAsc')]
        }
    ];
});

const pageTitle = computed(() => previewFile.value?.nameOriginal || t('filesPage.title'));

function patchQuery(patch: Record<string, string | undefined>) {
    const next: Record<string, string> = {};
    const q = 'q' in patch ? patch.q : queryString('q') || undefined;
    const sort = 'sort' in patch ? patch.sort : queryString('sort') || undefined;
    const folder = 'folder' in patch ? patch.folder : queryString('folder') || undefined;
    if (q) next.q = q.slice(0, FILE_SEARCH_MAX);
    if (sort && isFileSort(sort) && sort !== FILE_SORT_DEFAULT) next.sort = sort;
    if (folder === 'foyer') next.folder = 'foyer';
    const publicId = typeof route.params.publicId === 'string' ? route.params.publicId : '';
    void router.replace({ path: publicId ? `${FILES_PATH}/${publicId}` : FILES_PATH, query: next });
}

const search = useBoardSearch({
    read: () => queryString('q'),
    commit: (value) => patchQuery({ q: value }),
    max: FILE_SEARCH_MAX
});

function onUpload() {
    if (store.acting) return;
    directoryRef.value?.openPicker();
}

function closePreview() {
    void router.replace({ path: FILES_PATH, query: route.query });
}

function onPreviewDownload() {
    previewRef.value?.download();
}

function onPreviewEdit() {
    if (!previewFile.value) return;
    directoryRef.value?.openEdit(previewFile.value);
}

function onPreviewDelete() {
    if (!previewFile.value) return;
    directoryRef.value?.requestDelete(previewFile.value);
}

watch(
    () => queryString('upload'),
    async (upload) => {
        if (upload !== '1' || store.acting) return;
        await nextTick();
        directoryRef.value?.openPicker();
        const next = { ...route.query };
        delete next.upload;
        void router.replace({ path: FILES_PATH, query: next });
    },
    { immediate: true }
);
</script>

<template>
    <div class="files-page" :class="{ 'files-page--reader': previewing }">
        <AppPageShell :title="pageTitle" :body-scroll="false">
            <template v-if="previewing" #actions>
                <button type="button" class="su-btn su-btn--ghost" @click="closePreview">
                    <ArrowLeftIcon :size="16" stroke-width="1.6" />
                    {{ t('common.back') }}
                </button>
                <button type="button" class="su-btn" :disabled="!previewId" @click="onPreviewDownload">
                    <DownloadIcon :size="16" stroke-width="1.6" />
                    {{ t('filesPage.actions.download') }}
                </button>
                <button
                    v-if="previewFile?.canWithdraw !== false"
                    type="button"
                    class="su-btn"
                    :disabled="!previewFile || store.acting"
                    @click="onPreviewEdit"
                >
                    <PencilIcon :size="16" stroke-width="1.6" />
                    {{ t('filesPage.actions.edit') }}
                </button>
                <button
                    v-if="previewFile?.canWithdraw !== false"
                    type="button"
                    class="su-btn su-btn--danger"
                    :disabled="!previewFile || store.acting"
                    @click="onPreviewDelete"
                >
                    <TrashIcon :size="16" stroke-width="1.6" />
                    {{ t('filesPage.actions.delete') }}
                </button>
            </template>

            <FilePreview v-if="previewId" ref="previewRef" :public-id="previewId" :name-original="previewFile?.nameOriginal" />
            <!-- AppBoard a deux racines (tableau + feuille de filtres) : v-show doit porter sur un enveloppant -->
            <div v-show="!previewing" class="files-page__board">
                <AppBoard>
                    <template #filters>
                        <AppDropdownFilter
                            :label="t('filesPage.actions.sort')"
                            :icon="ArrowsSortIcon"
                            :min-width="340"
                            close-on-content-click
                            :count="sortCount"
                            :reset-disabled="listSort === FILE_SORT_DEFAULT"
                            @reset="listSort = FILE_SORT_DEFAULT"
                        >
                            <AppSortChoices v-model="listSort" :groups="sortGroups" :label="t('filesPage.actions.sort')" />
                        </AppDropdownFilter>
                    </template>
                    <template #bar>
                        <div
                            v-if="familyStore.hasFamily"
                            class="files-page__folders"
                            role="group"
                            :aria-label="t('filesPage.folder.label')"
                        >
                            <button
                                type="button"
                                class="su-btn"
                                :class="{ 'su-btn--ink': folder === 'personnel' }"
                                :aria-pressed="folder === 'personnel'"
                                @click="patchQuery({ folder: undefined })"
                            >
                                {{ t('filesPage.folder.personal') }}
                            </button>
                            <button
                                type="button"
                                class="su-btn"
                                :class="{ 'su-btn--ink': folder === 'foyer' }"
                                :aria-pressed="folder === 'foyer'"
                                @click="patchQuery({ folder: 'foyer' })"
                            >
                                {{ t('filesPage.folder.household') }}
                            </button>
                        </div>
                        <AppBoardSearch
                            :model-value="search.input.value"
                            :maxlength="FILE_SEARCH_MAX"
                            :placeholder="t('filesPage.searchPlaceholder')"
                            :search-label="t('filesPage.actions.search')"
                            :clear-label="t('filesPage.actions.clearSearch')"
                            @update:model-value="search.onInput"
                            @clear="search.clear"
                        />
                        <span v-if="visibleCount" class="su-toolbar__count app-board__count">
                            {{ t('filesPage.count', { count: visibleCount }, visibleCount) }}
                        </span>
                    </template>
                    <template #actions>
                        <button
                            type="button"
                            class="su-btn su-btn--ink"
                            :disabled="!visibleCount"
                            :aria-label="t('filesPage.actions.export')"
                            @click="directoryRef?.exportCsv()"
                        >
                            <FileExportIcon :size="16" stroke-width="1.6" />
                            <span class="app-board__label">{{ t('filesPage.actions.export') }}</span>
                        </button>
                        <button
                            type="button"
                            class="su-btn su-btn--ink app-board__primary"
                            :disabled="store.acting"
                            :aria-label="t('filesPage.actions.upload')"
                            @click="onUpload"
                        >
                            <UploadIcon :size="16" stroke-width="1.6" />
                            <span class="app-board__label">{{ t('filesPage.actions.create') }}</span>
                        </button>
                    </template>

                    <FilesDirectory
                        ref="directoryRef"
                        :search="queryString('q') || null"
                        :sort="listSort"
                        :scope="folder"
                        @sort="listSort = $event"
                    />
                </AppBoard>
            </div>
        </AppPageShell>
    </div>
</template>

<style scoped>
.files-page {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
    height: 100%;
}

.files-page :deep(.su-page) {
    flex: 1 1 auto;
    min-height: 0;
}

/* lecteur plein écran : le corps devient une colonne sans arrondi ni fond, le cadre du lecteur fait le reste */
.files-page--reader :deep(.su-body) {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 24px 0 0;
}

/* enveloppe neutre : le tableau garde sa mise en page d’origine */
.files-page__board {
    display: contents;
}

.files-page__folders {
    display: flex;
    gap: 8px;
}

/* téléphone : les dossiers sur leur ligne ; dessous, tri, recherche et actions */
@media (max-width: 767px) {
    .files-page__board :deep(.app-board__top) {
        flex-wrap: wrap;
        align-items: center;
    }

    .files-page__board :deep(.app-board__bar) {
        display: contents;
    }

    .files-page__folders {
        flex: 1 1 100%;
        flex-wrap: wrap;
        order: -1;
    }
}
</style>
