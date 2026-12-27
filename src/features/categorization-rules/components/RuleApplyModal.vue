<script setup lang="ts">
/**
 * Application des règles aux transactions existantes : simulation à l'ouverture (et à chaque changement de l'option
 * d'écrasement), aperçu des transactions concernées, puis application sur confirmation.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppCheckbox from '@/components/shared/checkbox/AppCheckbox.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import { getErrorMessage } from '@/utils/errors/app-error';
import { formatOperationDate } from '@/features/transactions/format';
import { useTransactionsStore } from '@/features/transactions/stores/transactions-store';
import { undoable } from '@/features/undo/undo';
import { categorizationRulesApi } from '@/features/categorization-rules/api';
import type { ApplyCategorizationRulesResult, CategorizationRule } from '@/features/categorization-rules/types';

const props = defineProps<{
    modelValue: boolean;
    /** Règle seule à appliquer ; absente : toutes les règles actives. */
    rule?: CategorizationRule | null;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    applied: [result: ApplyCategorizationRulesResult];
}>();

const { t, n } = useI18n();

const overwrite = ref(false);
const loading = ref(false);
const applying = ref(false);
const preview = ref<ApplyCategorizationRulesResult | null>(null);
const done = ref<ApplyCategorizationRulesResult | null>(null);
const error = ref<string | null>(null);
let seq = 0;

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const title = computed(() =>
    props.rule ? t('rulesPage.applyModal.titleOne', { name: props.rule.name }) : t('rulesPage.applyModal.title')
);

async function simulate() {
    const request = ++seq;
    loading.value = true;
    error.value = null;
    try {
        const result = await categorizationRulesApi.apply({
            rulePublicId: props.rule?.publicId ?? null,
            dryRun: true,
            overwrite: overwrite.value
        });
        if (request === seq) preview.value = result;
    } catch (e: unknown) {
        if (request === seq) error.value = getErrorMessage(e);
    } finally {
        if (request === seq) loading.value = false;
    }
}

watch(
    () => props.modelValue,
    (value) => {
        if (!value) return;
        overwrite.value = false;
        preview.value = null;
        done.value = null;
        void simulate();
    },
    { immediate: true }
);

watch(overwrite, () => {
    if (props.modelValue && !done.value) void simulate();
});

async function onApply() {
    if (!preview.value?.updated) return;
    applying.value = true;
    error.value = null;
    try {
        const body = { rulePublicId: props.rule?.publicId ?? null, dryRun: false, overwrite: overwrite.value };
        const result = await undoable(
            'rulesApplied',
            (undoId) => categorizationRulesApi.apply(body, undoId),
            () => {
                open.value = false;
                return useTransactionsStore().refetchActive();
            }
        );
        done.value = result;
        emit('applied', result);
    } catch (e: unknown) {
        error.value = getErrorMessage(e);
    } finally {
        applying.value = false;
    }
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="title"
        :subtitle="t('rulesPage.applyModal.subtitle')"
        :max-width="620"
        scrollable
        mobile-layout="fullscreen"
    >
        <AppAlert v-if="error" type="error" class="mb-4" closable @dismiss="error = null">{{ error }}</AppAlert>

        <AppAlert v-if="done" type="success" class="mb-4">
            {{ t('rulesPage.applyModal.done', { count: done.updated }, done.updated) }}
        </AppAlert>
        <template v-else>
            <AppCheckbox v-model="overwrite" density="compact" :disabled="applying" :label="t('rulesPage.applyModal.overwrite')" />

            <AppLoading v-if="loading && !preview" />
            <template v-else-if="preview">
                <p class="rule-apply__summary">
                    {{ t('rulesPage.applyModal.matched', { count: preview.matched }, preview.matched) }}
                    {{ t('rulesPage.applyModal.toUpdate', { count: preview.updated }, preview.updated) }}
                </p>
                <div v-if="preview.samples.length" class="rule-apply__samples">
                    <p class="rule-apply__caption">{{ t('rulesPage.applyModal.samples') }}</p>
                    <div v-for="sample in preview.samples" :key="sample.transactionPublicId" class="rule-apply__row">
                        <span class="rule-apply__date">{{ formatOperationDate(sample.operationDate) }}</span>
                        <span class="rule-apply__label">{{ sample.label }}</span>
                        <span class="rule-apply__amount">{{
                            n(sample.amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                        }}</span>
                    </div>
                </div>
            </template>
        </template>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="applying" @click="close">
                {{ done ? t('common.close') : t('common.cancel') }}
            </button>
            <button
                v-if="!done"
                type="button"
                class="su-btn su-btn--ink"
                :disabled="applying || loading || !preview?.updated"
                @click="onApply"
            >
                {{ t('rulesPage.applyModal.confirm', { count: preview?.updated ?? 0 }, preview?.updated ?? 0) }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.rule-apply__summary {
    margin: 12px 0;
    font-size: 14px;
}

.rule-apply__caption {
    margin: 0 0 6px;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--gray);
}

.rule-apply__samples {
    border-bottom: 1px solid var(--line);
}

.rule-apply__row {
    display: flex;
    gap: 12px;
    align-items: baseline;
    padding: 8px 0;
    border-top: 1px solid var(--line);
    font-size: 13px;
}

.rule-apply__date {
    flex: none;
    color: var(--gray);
    font-variant-numeric: tabular-nums;
}

.rule-apply__label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.rule-apply__amount {
    flex: none;
    font-variant-numeric: tabular-nums;
}
</style>
