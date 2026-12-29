<script setup lang="ts">
/** Onglet « Données » des imports : fichiers à remplir, export de ses données, imports déjà faits. */
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { DownloadIcon, FileSpreadsheetIcon, FileTextIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppMenu from '@/components/shared/menu/AppMenu.vue';
import AppConfirmationModal from '@/components/shared/modal/AppConfirmationModal.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import AppSheet from '@/components/shared/sheet/AppSheet.vue';
import PeriodUnlockModal from '@/features/accounts/components/modals/PeriodUnlockModal.vue';
import { usePeriodUnlock } from '@/features/accounts/composables/usePeriodUnlock';
import type { DataImport, RevertDataImportResult } from '@/features/data-imports/api';
import DataImportListItem from '@/features/data-imports/components/DataImportListItem.vue';
import DataImportKept from '@/features/data-imports/components/DataImportKept.vue';
import { typeName } from '@/features/data-imports/format';
import { loadKnownData } from '@/features/data-imports/load';
import { useDataImportsStore } from '@/features/data-imports/stores/data-imports-store';
import { DATA_TYPES, type DataType } from '@/features/data-imports/types';
import { blankCsv, blankWorkbook, exportWorkbook } from '@/features/data-imports/writing/files';
import { WORKBOOK_MIME } from '@/features/data-imports/writing/workbook';
import { getErrorMessage } from '@/utils/errors/app-error';
import { saveBlob } from '@/utils/helpers/save-blob';

const { t, locale } = useI18n();
const store = useDataImportsStore();
const periodUnlock = usePeriodUnlock();

const localError = ref<string | null>(null);
const exporting = ref(false);
/** Champs du Coffre restés vides dans le dernier export. */
const unreadable = ref(0);
const revertTarget = ref<DataImport | null>(null);
const removeTarget = ref<DataImport | null>(null);
const reverted = ref<RevertDataImportResult | null>(null);

const types = computed(() => DATA_TYPES.map((value) => ({ value, title: typeName(value, locale.value) })));

const revertOpen = computed({
    get: () => !!revertTarget.value,
    set: (value: boolean) => {
        if (!value) revertTarget.value = null;
    }
});
const removeOpen = computed({
    get: () => !!removeTarget.value,
    set: (value: boolean) => {
        if (!value) removeTarget.value = null;
    }
});

async function attempt(action: () => Promise<unknown>) {
    localError.value = null;
    try {
        await action();
    } catch (error: unknown) {
        localError.value = getErrorMessage(error);
    }
}

onMounted(() => attempt(store.load));

function downloadBlankWorkbook() {
    saveBlob(new Blob([blankWorkbook(locale.value, t)], { type: WORKBOOK_MIME }), t('dataImport.files.blankName', { ext: 'xlsx' }));
}

function downloadBlankCsv(type: DataType) {
    const name = `${typeName(type, locale.value)}.csv`;
    saveBlob(new Blob([blankCsv(type, locale.value)], { type: 'text/csv;charset=utf-8' }), name);
}

async function exportData() {
    exporting.value = true;
    await attempt(async () => {
        const file = exportWorkbook(await loadKnownData(), locale.value);
        unreadable.value = file.unreadable;
        saveBlob(new Blob([file.bytes], { type: WORKBOOK_MIME }), t('dataImport.files.exportName', { ext: 'xlsx' }));
    });
    exporting.value = false;
}

async function confirmRevert() {
    const target = revertTarget.value;
    if (!target) return;
    await attempt(async () => {
        const done = await periodUnlock.run((unlockPeriod) => store.revert(target.publicId, unlockPeriod));
        if (done) reverted.value = done.value;
    });
    revertTarget.value = null;
}

async function confirmRemove() {
    const target = removeTarget.value;
    if (!target) return;
    await attempt(() => store.remove(target.publicId));
    removeTarget.value = null;
}
</script>

<template>
    <div class="data-imports">
        <AppAlert v-if="localError" type="error" class="su-alert" closable @dismiss="localError = null">{{ localError }}</AppAlert>
        <AppAlert v-if="unreadable" type="warning" class="su-alert" closable @dismiss="unreadable = 0">
            {{ t('dataImport.files.unreadable', { count: unreadable }, unreadable) }}
        </AppAlert>
        <DataImportKept v-if="reverted" :result="reverted" @dismiss="reverted = null" />

        <section class="su-section">
            <header class="su-section__head">
                <h2>{{ t('dataImport.files.title') }}</h2>
            </header>
            <p class="data-imports__intro">{{ t('dataImport.files.intro') }}</p>
            <div class="su-person data-imports__file">
                <span class="su-person__avatar su-person__avatar--tile su-tile--green">
                    <FileSpreadsheetIcon :size="18" stroke-width="1.7" aria-hidden="true" />
                </span>
                <div class="su-person__meta">
                    <p class="su-person__name">{{ t('dataImport.files.blank') }}</p>
                    <p class="su-person__sub">{{ t('dataImport.files.blankHint') }}</p>
                </div>
                <div class="su-person__actions">
                    <button type="button" class="su-btn su-btn--sm" @click="downloadBlankWorkbook">
                        <DownloadIcon :size="16" stroke-width="1.6" aria-hidden="true" />
                        {{ t('dataImport.files.downloadExcel') }}
                    </button>
                </div>
            </div>
            <div class="su-person data-imports__file">
                <span class="su-person__avatar su-person__avatar--tile su-tile--blue">
                    <FileTextIcon :size="18" stroke-width="1.7" aria-hidden="true" />
                </span>
                <div class="su-person__meta">
                    <p class="su-person__name">{{ t('dataImport.files.blankCsv') }}</p>
                    <p class="su-person__sub">{{ t('dataImport.files.blankCsvHint') }}</p>
                </div>
                <div class="su-person__actions">
                    <AppMenu location="bottom end" :offset="4">
                        <template #activator="{ props: menuProps }">
                            <button v-bind="menuProps" type="button" class="su-btn su-btn--sm">
                                <DownloadIcon :size="16" stroke-width="1.6" aria-hidden="true" />
                                {{ t('dataImport.files.downloadCsv') }}
                            </button>
                        </template>
                        <AppSheet class="su-menu">
                            <button
                                v-for="type in types"
                                :key="type.value"
                                type="button"
                                class="su-menu-item"
                                @click="downloadBlankCsv(type.value)"
                            >
                                <span class="su-menu-item__title">{{ type.title }}</span>
                            </button>
                        </AppSheet>
                    </AppMenu>
                </div>
            </div>
            <div class="su-person data-imports__file">
                <span class="su-person__avatar su-person__avatar--tile su-tile--green">
                    <FileSpreadsheetIcon :size="18" stroke-width="1.7" aria-hidden="true" />
                </span>
                <div class="su-person__meta">
                    <p class="su-person__name">{{ t('dataImport.files.export') }}</p>
                    <p class="su-person__sub">{{ t('dataImport.files.exportHint') }}</p>
                </div>
                <div class="su-person__actions">
                    <button type="button" class="su-btn su-btn--sm" :disabled="exporting" @click="exportData">
                        <span v-if="exporting" class="su-spin" />
                        <DownloadIcon v-else :size="16" stroke-width="1.6" aria-hidden="true" />
                        {{ t('dataImport.files.exportAction') }}
                    </button>
                </div>
            </div>
        </section>

        <section class="su-section">
            <header class="su-section__head">
                <h2>{{ t('dataImport.history.title') }}</h2>
            </header>
            <AppLoading v-if="store.loading && !store.items.length" />
            <p v-else-if="!store.items.length" class="data-imports__intro">{{ t('dataImport.history.empty') }}</p>
            <template v-else>
                <DataImportListItem
                    v-for="item in store.items"
                    :key="item.publicId"
                    :item="item"
                    :acting="store.acting"
                    @revert="revertTarget = item"
                    @remove="removeTarget = item"
                />
                <div v-if="store.hasMore" class="su-more">
                    <button type="button" class="su-btn su-btn--ghost" :disabled="store.loading" @click="attempt(store.loadMore)">
                        {{ t('importsPage.loadMore') }}
                    </button>
                </div>
            </template>
        </section>

        <AppConfirmationModal
            v-model="revertOpen"
            :title="t('dataImport.revertModal.title')"
            :message="t('dataImport.revertModal.body', { name: revertTarget?.fileName ?? '' })"
            :confirm-label="t('dataImport.actions.revert')"
            confirm-color="error"
            :loading="store.acting"
            @confirm="confirmRevert"
        />
        <AppConfirmationModal
            v-model="removeOpen"
            :title="t('dataImport.removeModal.title')"
            :message="t('dataImport.removeModal.body')"
            :confirm-label="t('dataImport.actions.remove')"
            confirm-color="error"
            :loading="store.acting"
            @confirm="confirmRemove"
        />
        <PeriodUnlockModal :unlock="periodUnlock" />
    </div>
</template>

<style scoped>
.data-imports {
    display: flex;
    flex-direction: column;
    gap: var(--section-gap);
}

.data-imports__intro {
    max-width: 70ch;
    margin: 0;
    padding: 4px 0 8px;
    color: var(--gray);
    font-size: 14px;
}

/* Lignes sans page à ouvrir. */
.data-imports__file {
    cursor: default;
}

.data-imports__file .su-person__sub {
    white-space: normal;
}

@media (max-width: 767px) {
    .data-imports__file {
        flex-wrap: wrap;
    }

    .data-imports__file .su-person__meta {
        flex-basis: calc(100% - 50px);
    }

    .data-imports__file .su-person__actions {
        width: 100%;
        padding-left: 50px;
    }
}
</style>
