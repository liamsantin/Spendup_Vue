<script setup lang="ts">
/** Étape 3 : tout ce que l'import va faire, ligne par ligne, avant d'enregistrer quoi que ce soit. */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { DATA_IMPORT_MAX_OPERATIONS } from '@/features/data-imports/api';
import DataImportLineModal from '@/features/data-imports/components/DataImportLineModal.vue';
import DataImportLineRow from '@/features/data-imports/components/DataImportLineRow.vue';
import { refusedElement, typeName } from '@/features/data-imports/format';
import type { LineStatus, PlanLine } from '@/features/data-imports/plan';
import { useDataImportDraftStore } from '@/features/data-imports/stores/data-import-draft-store';
import { DATA_TYPES, EXISTING_POLICIES, isDataType, type DataType, type ExistingPolicy } from '@/features/data-imports/types';
import { getErrorMessage } from '@/utils/errors/app-error';

const PAGE = 50;
const STATUSES: readonly LineStatus[] = ['new', 'update', 'present', 'error', 'excluded'];

const { t, locale } = useI18n();
const draft = useDataImportDraftStore();

const status = ref<LineStatus | ''>('');
const type = ref<DataType | ''>('');
const shown = ref(PAGE);
const editing = ref<PlanLine | null>(null);
const localError = ref<string | null>(null);

const lines = computed(() => draft.plan?.lines ?? []);
const presentTypes = computed(() => DATA_TYPES.filter((value) => lines.value.some((line) => line.type === value)));
const ofType = computed(() => (type.value ? lines.value.filter((line) => line.type === type.value) : lines.value));
const visible = computed(() => (status.value ? ofType.value.filter((line) => line.status === status.value) : ofType.value));

const tabs = computed(() => [
    { value: '' as const, label: t('dataImport.review.all'), count: ofType.value.length },
    ...STATUSES.map((value) => ({
        value,
        label: t(`dataImport.statuses.${value}`),
        count: ofType.value.filter((line) => line.status === value).length
    })).filter((tab) => tab.count > 0 || tab.value === status.value)
]);

const typeItems = computed(() => [
    { title: t('dataImport.review.allTypes'), value: '' },
    ...presentTypes.value.map((value) => ({ title: typeName(value, locale.value), value }))
]);

const policyItems = computed(() => EXISTING_POLICIES.map((value) => ({ title: t(`dataImport.policies.${value}`), value })));
const hasExisting = computed(() => lines.value.some((line) => line.existing));

const count = (value: LineStatus) => lines.value.filter((line) => line.status === value).length;
const toWrite = computed(() => count('new') + count('update'));
const errors = computed(() => count('error'));
const tooMany = computed(() => (draft.plan?.operations.length ?? 0) > DATA_IMPORT_MAX_OPERATIONS);

watch([status, type], () => {
    shown.value = PAGE;
});

/** La ligne ouverte suit le plan, recalculé à chaque choix. */
const edited = computed(() => lines.value.find((line) => line.id === editing.value?.id) ?? null);

async function submit() {
    localError.value = null;
    const sent = draft.plan;
    try {
        await draft.submit();
    } catch (error: unknown) {
        const refused = refusedElement(error, sent, locale.value);
        localError.value = [refused, getErrorMessage(error)].filter(Boolean).join(' — ');
    }
}
</script>

<template>
    <div class="data-import-review">
        <AppAlert v-if="localError" type="error" closable @dismiss="localError = null">
            {{ localError }} {{ t('dataImport.review.nothingSaved') }}
        </AppAlert>
        <AppAlert v-if="tooMany" type="error">{{ t('dataImport.review.tooMany', { max: DATA_IMPORT_MAX_OPERATIONS }) }}</AppAlert>

        <div class="data-import-review__bar">
            <AppSelect
                v-if="presentTypes.length > 1"
                :model-value="type"
                :items="typeItems"
                :label="t('dataImport.review.type')"
                float-label
                hide-details
                @update:model-value="type = isDataType($event) ? $event : ''"
            />
            <AppSelect
                v-if="hasExisting"
                :model-value="draft.policy"
                :items="policyItems"
                :label="t('dataImport.review.policy')"
                float-label
                hide-details
                @update:model-value="draft.setPolicy($event as ExistingPolicy)"
            />
        </div>

        <div class="su-tabs data-import-review__tabs" role="group" :aria-label="t('dataImport.review.status')">
            <button
                v-for="tab in tabs"
                :key="tab.value"
                type="button"
                class="su-tab"
                :class="{ 'is-active': status === tab.value }"
                :aria-pressed="status === tab.value"
                @click="status = tab.value"
            >
                <span class="su-tab__label" :data-label="tab.label">{{ tab.label }}</span>
                <span class="su-tab__chip">{{ tab.count }}</span>
            </button>
        </div>

        <p v-if="!visible.length" class="data-import-review__empty">{{ t('dataImport.review.empty') }}</p>
        <ul v-else class="data-import-review__list">
            <DataImportLineRow
                v-for="line in visible.slice(0, shown)"
                :key="line.id"
                :line="line"
                :show-type="!type && presentTypes.length > 1"
                @edit="editing = line"
                @exclude="draft.setExcluded([line.id], $event)"
                @policy="draft.setLinePolicy(line.id, $event)"
            />
        </ul>
        <div v-if="visible.length > shown" class="su-more">
            <button type="button" class="su-btn su-btn--ghost" @click="shown += PAGE">
                {{ t('dataImport.review.more', { count: visible.length - shown }) }}
            </button>
        </div>

        <div class="data-import__footer">
            <button type="button" class="su-btn su-btn--ghost" :disabled="draft.submitting" @click="draft.step = 'columns'">
                {{ t('common.back') }}
            </button>
            <button
                type="button"
                class="su-btn su-btn--ink"
                :disabled="!toWrite || tooMany || draft.submitting || draft.resolvingBanks"
                @click="submit"
            >
                <span v-if="draft.submitting || draft.resolvingBanks" class="su-spin" />
                {{ toWrite ? t('dataImport.review.submit', { count: toWrite }, toWrite) : t('dataImport.review.nothing') }}
            </button>
            <p v-if="errors" class="data-import__footer-note">{{ t('dataImport.review.errorsSkipped', { count: errors }, errors) }}</p>
        </div>

        <DataImportLineModal :line="edited" @close="editing = null" />
    </div>
</template>

<style scoped>
.data-import-review {
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.data-import-review__bar {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 360px));
    gap: 16px;
}

.data-import-review__tabs {
    flex-wrap: wrap;
}

.data-import-review__empty {
    margin: 0;
    color: var(--gray);
}

.data-import-review__list {
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
    list-style: none;
}
</style>
