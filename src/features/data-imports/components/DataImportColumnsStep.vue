<script setup lang="ts">
/** Étape 2 : ce que contient chaque feuille, et où va chaque colonne. */
import { useI18n } from 'vue-i18n';
import DataImportTableMapping from '@/features/data-imports/components/DataImportTableMapping.vue';
import { useDataImportDraftStore } from '@/features/data-imports/stores/data-import-draft-store';

const emit = defineEmits<{ next: [] }>();

const { t } = useI18n();
const draft = useDataImportDraftStore();
</script>

<template>
    <div class="data-import-columns">
        <DataImportTableMapping v-for="item in draft.tables" :key="item.table.id" :item="item" />
        <div class="data-import__footer">
            <button type="button" class="su-btn su-btn--ghost" @click="draft.step = 'files'">{{ t('common.back') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="!draft.columnsReady" @click="emit('next')">
                {{ t('common.continue') }}
            </button>
            <p v-if="!draft.columnsReady" class="data-import__footer-note">{{ t('dataImport.columns.incomplete') }}</p>
        </div>
    </div>
</template>

<style scoped>
.data-import-columns {
    display: flex;
    flex-direction: column;
    gap: var(--section-gap);
}
</style>
