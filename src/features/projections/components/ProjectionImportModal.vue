<script setup lang="ts">
/**
 * Import de récurrences en lignes (copie figée, section 6.3) : liste à cocher groupée Revenus / Charges, rien de coché
 * d'office ; montant en vigueur et cadence, hausses datées (une ligne de plus chacune), charges partagées (montant
 * total), « déjà dans la projection » signalé sans être caché. Import tout ou rien.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppCheckbox from '@/components/shared/checkbox/AppCheckbox.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import { formatAccountBalance } from '@/features/accounts/format';
import { projectionsApi } from '@/features/projections/api';
import { cadenceText, formatProjectionDate, importKey, importLineCount, importPayload } from '@/features/projections/format';
import { useProjectionsStore } from '@/features/projections/stores/projections-store';
import { PROJECTION_MAX_LINES, type ProjectionDetail, type ProjectionImportCandidate } from '@/features/projections/types';
import { getErrorMessage } from '@/utils/errors/app-error';

const props = defineProps<{ modelValue: boolean; projection: ProjectionDetail | null }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const { t, locale } = useI18n();
const store = useProjectionsStore();

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const candidates = ref<ProjectionImportCandidate[]>([]);
const loading = ref(false);
const loadError = ref<string | null>(null);
const error = ref<string | null>(null);
const selected = ref<string[]>([]);
let seq = 0;

async function load(publicId: string) {
    const current = ++seq;
    loading.value = true;
    loadError.value = null;
    candidates.value = [];
    try {
        const list = await projectionsApi.importCandidates(publicId);
        if (current === seq) candidates.value = list.items;
    } catch (e: unknown) {
        if (current === seq) loadError.value = getErrorMessage(e);
    } finally {
        if (current === seq) loading.value = false;
    }
}

watch(
    () => props.modelValue,
    (isOpen) => {
        if (!isOpen || !props.projection) return;
        selected.value = [];
        error.value = null;
        void load(props.projection.publicId);
    }
);

const groups = computed(() => [
    { key: 'incomes', items: candidates.value.filter((c) => c.kind === 'recurringIncome') },
    { key: 'expenses', items: candidates.value.filter((c) => c.kind === 'recurringExpense') }
]);

const lineCount = computed(() => importLineCount(candidates.value, selected.value));
const room = computed(() => PROJECTION_MAX_LINES - (props.projection?.lines.length ?? 0));
const overLimit = computed(() => lineCount.value > room.value);

const money = (value: number) => formatAccountBalance(value, props.projection?.currency ?? 'CHF', locale.value);
const date = (value: string) => formatProjectionDate(value, locale.value);

function cadence(c: ProjectionImportCandidate): string | null {
    if (!c.firstDate || !c.recurrence) return null;
    return cadenceText(t, date, { recurrence: c.recurrence, intervalMonths: c.intervalMonths, firstDate: c.firstDate, endDate: c.endDate });
}

function toggle(c: ProjectionImportCandidate, value: boolean | null) {
    const key = importKey(c);
    selected.value = value ? [...new Set([...selected.value, key])] : selected.value.filter((k) => k !== key);
}

async function submit() {
    const p = props.projection;
    if (!p || !lineCount.value || overLimit.value) return;
    error.value = null;
    try {
        await store.importLines(p.publicId, importPayload(candidates.value, selected.value));
        open.value = false;
    } catch (e: unknown) {
        error.value = getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="t('projections.import.title')"
        :subtitle="t('projections.import.subtitle')"
        :max-width="620"
        mobile-layout="fullscreen"
    >
        <AppAlert v-if="error" type="error" class="mb-3" closable @dismiss="error = null">{{ error }}</AppAlert>

        <p v-if="loading" class="pj-import__muted">{{ t('projections.loading') }}</p>
        <AppAlert v-else-if="loadError" type="error">{{ loadError }}</AppAlert>
        <p v-else-if="!candidates.length" class="pj-import__muted">
            {{ t('projections.import.none', { currency: projection?.currency ?? '' }) }}
        </p>
        <div v-else class="pj-import">
            <template v-for="group in groups" :key="group.key">
                <section v-if="group.items.length" class="pj-import__group" :data-test="`import-${group.key}`">
                    <h3 class="pj-import__title">{{ t(`projections.import.${group.key}`) }}</h3>
                    <div v-for="c in group.items" :key="importKey(c)" class="pj-import__item" :class="{ 'is-disabled': !c.importable }">
                        <AppCheckbox
                            :model-value="selected.includes(importKey(c))"
                            :disabled="!c.importable || store.acting"
                            density="compact"
                            :data-test="`import-${c.publicId}`"
                            @update:model-value="toggle(c, $event)"
                        >
                            <template #label>
                                <span class="pj-import__row">
                                    <span class="pj-import__name">{{ c.name }}</span>
                                    <span v-if="c.importable" class="pj-import__amount" :class="c.isInflow ? 'su-pos' : null">
                                        {{ c.isInflow ? '+' : '−' }}{{ money(c.amount) }}
                                    </span>
                                </span>
                            </template>
                        </AppCheckbox>
                        <ul class="pj-import__notes">
                            <li v-if="c.importable && cadence(c)">{{ cadence(c) }}</li>
                            <li v-if="!c.importable && c.reason">{{ t(`projections.import.reason.${c.reason}`) }}</li>
                            <li v-for="change in c.priceChanges" :key="change.effectiveFrom">
                                {{
                                    t('projections.import.priceChange', { amount: money(change.amount), date: date(change.effectiveFrom) })
                                }}
                            </li>
                            <li v-if="c.isShared">{{ t('projections.import.shared') }}</li>
                            <li v-if="c.alreadyImported" class="pj-import__already">{{ t('projections.import.already') }}</li>
                        </ul>
                    </div>
                </section>
            </template>
            <p v-if="overLimit" class="pj-import__warn" role="alert">
                {{ t('projections.import.linesFull', { n: PROJECTION_MAX_LINES }) }}
            </p>
        </div>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" @click="close">{{ t('common.cancel') }}</button>
            <button
                type="button"
                class="su-btn su-btn--ink"
                data-test="import-submit"
                :disabled="store.acting || !lineCount || overLimit"
                @click="submit"
            >
                {{ t('projections.import.submit', { n: lineCount }, lineCount) }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.pj-import {
    display: grid;
    gap: 20px;
}

.pj-import__muted {
    margin: 0;
    color: var(--gray);
    font-size: 13px;
}

.pj-import__title {
    margin: 0 0 6px;
    font-size: 14px;
    font-weight: 700;
}

.pj-import__item {
    padding: 6px 0;
    border-top: 1px solid var(--line);
}

.pj-import__item.is-disabled .pj-import__name {
    color: var(--gray);
}

.pj-import__row {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    width: 100%;
}

.pj-import__amount {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}

.pj-import__notes {
    margin: 0;
    padding: 0 0 0 36px;
    list-style: none;
    color: var(--gray);
    font-size: 12.5px;
}

.pj-import__already {
    font-weight: 600;
}

.pj-import__warn {
    margin: 0;
    color: var(--danger);
    font-size: 13px;
}
</style>
