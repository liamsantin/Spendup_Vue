<script setup lang="ts">
/** Étape 1 : les fichiers, lus sur l'appareil. */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { CloudUploadIcon, FileSpreadsheetIcon, FileTextIcon, LockIcon, XIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import { dataRows } from '@/features/data-imports/mapping';
import { DATA_FILE_ACCEPT } from '@/features/data-imports/reading/read-file';
import { DATA_TABLE_MAX_ROWS } from '@/features/data-imports/reading/table';
import { useDataImportDraftStore, type DraftTable } from '@/features/data-imports/stores/data-import-draft-store';
import { demoActive } from '@/features/demo/session';
import { getErrorMessage } from '@/utils/errors/app-error';

const emit = defineEmits<{ next: [] }>();

const { t } = useI18n();
const draft = useDataImportDraftStore();

const input = ref<HTMLInputElement | null>(null);
const dragging = ref(false);
const localError = ref<string | null>(null);

const files = computed(() => {
    const byName = new Map<string, DraftTable[]>();
    for (const item of draft.tables) byName.set(item.fileName, [...(byName.get(item.fileName) ?? []), item]);
    return [...byName].map(([name, tables]) => {
        const lines = tables.reduce((sum, { table, mapping }) => sum + dataRows(table, mapping).length, 0);
        return {
            name,
            excel: tables.some(({ table }) => table.kind === 'excel'),
            detail: [
                ...(tables.length > 1 ? [t('dataImport.filesStep.sheets', { count: tables.length }, tables.length)] : []),
                t('dataImport.filesStep.lines', { count: lines }, lines)
            ].join(' · ')
        };
    });
});

async function open(list: FileList | File[] | null | undefined) {
    const chosen = [...(list ?? [])];
    if (!chosen.length) return;
    localError.value = null;
    try {
        await draft.addFiles(chosen);
    } catch (error: unknown) {
        localError.value = getErrorMessage(error);
    }
}

function onSelected(event: Event) {
    const target = event.target as HTMLInputElement;
    const chosen = [...(target.files ?? [])];
    // Le même fichier peut être rechoisi après une correction.
    target.value = '';
    void open(chosen);
}

function onDrop(event: DragEvent) {
    dragging.value = false;
    void open(event.dataTransfer?.files);
}

async function openSample() {
    const { demoDataSampleFile } = await import('@/features/demo/data-imports-sample');
    await open([demoDataSampleFile(t('dataImport.filesStep.sampleName'))]);
}
</script>

<template>
    <section class="data-import-files">
        <AppAlert v-if="localError" type="error" closable @dismiss="localError = null">{{ localError }}</AppAlert>
        <AppAlert v-for="failure in draft.failures" :key="failure.fileName" type="error">
            {{ failure.fileName }} : {{ t(`dataImport.fileErrors.${failure.error.code}`, failure.error.params) }}
        </AppAlert>

        <!-- eslint-disable-next-line vuejs-accessibility/no-static-element-interactions -- zone de dépôt ; au clavier, le bouton de choix -->
        <div
            class="data-import-files__drop"
            :class="{ 'is-dragging': dragging }"
            @dragenter.prevent="dragging = true"
            @dragover.prevent="dragging = true"
            @dragleave.prevent="dragging = false"
            @drop.prevent="onDrop"
        >
            <button type="button" class="data-import-files__pick" :disabled="draft.reading" @click="input?.click()">
                <span v-if="draft.reading" class="su-spin" />
                <CloudUploadIcon v-else :size="24" stroke-width="1.5" aria-hidden="true" />
                <span class="data-import-files__pick-title">
                    {{
                        t(
                            draft.reading
                                ? 'dataImport.filesStep.reading'
                                : files.length
                                  ? 'dataImport.filesStep.pickMore'
                                  : 'dataImport.filesStep.pick'
                        )
                    }}
                </span>
                <span class="data-import-files__pick-hint">{{ t('dataImport.filesStep.formats', { max: DATA_TABLE_MAX_ROWS }) }}</span>
            </button>
            <input
                ref="input"
                type="file"
                multiple
                tabindex="-1"
                aria-hidden="true"
                class="d-none"
                :accept="DATA_FILE_ACCEPT"
                @change="onSelected"
            />
        </div>

        <p v-if="demoActive && !files.length" class="data-import-files__note">
            {{ t('dataImport.filesStep.sample') }}
            <button type="button" class="su-link" :disabled="draft.reading" @click="openSample">
                {{ t('dataImport.filesStep.useSample') }}
            </button>
        </p>

        <div v-if="files.length">
            <div v-for="file in files" :key="file.name" class="su-person data-import-files__file">
                <span class="su-person__avatar su-person__avatar--tile" :class="file.excel ? 'su-tile--green' : 'su-tile--blue'">
                    <component :is="file.excel ? FileSpreadsheetIcon : FileTextIcon" :size="18" stroke-width="1.7" aria-hidden="true" />
                </span>
                <div class="su-person__meta">
                    <p class="su-person__name">{{ file.name }}</p>
                    <p class="su-person__sub">{{ file.detail }}</p>
                </div>
                <div class="su-person__actions">
                    <button
                        type="button"
                        class="su-orb"
                        :disabled="draft.reading"
                        :aria-label="t('dataImport.filesStep.remove', { name: file.name })"
                        @click="draft.removeFile(file.name)"
                    >
                        <XIcon :size="16" stroke-width="1.7" aria-hidden="true" />
                    </button>
                </div>
            </div>
        </div>

        <p class="data-import-files__promise">
            <LockIcon :size="16" stroke-width="1.7" aria-hidden="true" />
            <span>{{ t('dataImport.filesStep.promise') }}</span>
        </p>

        <div class="data-import__footer">
            <button type="button" class="su-btn su-btn--ink" :disabled="!files.length || draft.reading" @click="emit('next')">
                {{ t('common.continue') }}
            </button>
        </div>
    </section>
</template>

<style scoped>
.data-import-files {
    display: flex;
    flex-direction: column;
    gap: 20px;
    max-width: 720px;
}

/* Même zone de dépôt que l'import de relevés. */
.data-import-files__drop {
    padding: 14px;
    border: 1px dashed var(--ink);
    transition:
        border-color 0.15s var(--ease),
        background 0.15s var(--ease);
}

.data-import-files__drop.is-dragging {
    border-color: var(--blue-btn);
    background: var(--blue-soft);
}

.data-import-files__pick {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 100%;
    min-height: 116px;
    border: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    cursor: pointer;
}

.data-import-files__pick:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
}

.data-import-files__pick:disabled {
    cursor: default;
}

.data-import-files__pick-title {
    font-size: 14px;
    font-weight: 700;
}

.data-import-files__pick-hint,
.data-import-files__note {
    margin: 0;
    color: var(--gray);
    font-size: 13px;
}

.data-import-files__file {
    cursor: default;
}

.data-import-files__promise {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: 0;
    font-size: 13.5px;
    line-height: 1.45;
}

.data-import-files__promise svg {
    flex: none;
    margin-top: 1px;
}
</style>
