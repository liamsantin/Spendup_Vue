<script setup lang="ts">
/**
 * Revue d’un modèle de budget reçu (roadmap Échanges, phase 5) : pour chaque ligne, créer ou non, la catégorie de mon
 * plan personnel (ou le chemin du modèle à reprendre), le montant et la devise. Rien n’est créé avant « Créer ».
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { getErrorMessage } from '@/utils/errors/app-error';
import { categoriesApi } from '@/features/categories/api';
import type { Category } from '@/features/categories/types';
import { budgetsApi } from '@/features/budgets/api';
import { BUDGET_CURRENCIES, type Budget } from '@/features/budgets/types';
import { useUserSettingsStore } from '@/features/user-settings';
import { todayInTimeZone } from '@/utils/helpers/today';
import { budgetCurrentPeriodStart, budgetLinePathLabel, defaultBudgetLineChoices, findBudgetConflict } from '@/features/exchanges/format';
import type { ExchangeAcceptChoice, ExchangeBudgetLine, ExchangeEntry } from '@/features/exchanges/types';
import AppCheckboxField from '@/components/shared/checkbox/AppCheckboxField.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';

const props = defineProps<{ modelValue: boolean; entry: ExchangeEntry | null; acting?: boolean }>();
const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    accept: [choice: ExchangeAcceptChoice];
}>();

const { t } = useI18n();
const settings = useUserSettingsStore();

/** Valeurs spéciales du choix de catégorie. */
const FROM_PATH = '__path__';
const GLOBAL = '__global__';

type Row = { line: ExchangeBudgetLine; create: boolean; category: string; limit: string; currency: string; startDate: string };

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});
const rows = ref<Row[]>([]);
const categories = ref<Category[]>([]);
/** Mes budgets, pour signaler avant validation une ligne qui existe déjà (même catégorie, période, début). */
const budgets = ref<Budget[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);

/** Mes catégories personnelles de dépense ou mixtes (un budget personnel ne vise que celles-là). */
const categoryItems = computed(() =>
    categories.value
        .filter((root) => !root.isFamily)
        .flatMap((root) => [root, ...(root.children ?? []).map((child) => ({ ...child, name: `${root.name} › ${child.name}` }))])
        .filter((category) => category.type === 'depense' || category.type === 'mixte')
        .map((category) => ({ title: category.name, value: category.publicId }))
);

function itemsFor(line: ExchangeBudgetLine) {
    const first = line.categoryPath?.length
        ? { title: t('exchanges.budget.fromPath', { path: budgetLinePathLabel(line.categoryPath) }), value: FROM_PATH }
        : { title: t('exchanges.budget.global'), value: GLOBAL };
    return [first, ...categoryItems.value];
}

watch(
    () => [props.modelValue, props.entry?.publicId] as const,
    async ([value]) => {
        if (!value || !props.entry?.budgetLines) return;
        error.value = null;
        loading.value = true;
        try {
            const [categoryList, budgetList] = await Promise.all([categoriesApi.list(), budgetsApi.list().catch(() => null)]);
            categories.value = categoryList.items ?? [];
            budgets.value = budgetList?.items ?? [];
        } catch (e) {
            categories.value = [];
            budgets.value = [];
            error.value = getErrorMessage(e);
        } finally {
            loading.value = false;
        }
        const lines = props.entry.budgetLines;
        const today = todayInTimeZone(settings.current.timezone);
        rows.value = defaultBudgetLineChoices(lines, categories.value).map((choice, i) => ({
            line: lines[i]!,
            create: true,
            category: choice.categoryPublicId ?? (choice.createFromPath ? FROM_PATH : GLOBAL),
            limit: String(choice.limitAmount ?? lines[i]!.limitAmount),
            currency: choice.currency ?? lines[i]!.currency,
            startDate: budgetCurrentPeriodStart(lines[i]!.periode, today)
        }));
    },
    { immediate: true }
);

/** Budget existant qui bloquerait la ligne ; une catégorie à créer depuis le chemin n'en a pas encore. */
function conflictFor(row: Row) {
    if (!row.create || row.category === FROM_PATH || !row.startDate) return null;
    return findBudgetConflict(budgets.value, {
        categoryPublicId: row.category === GLOBAL ? null : row.category,
        periode: row.line.periode,
        startDate: row.startDate
    });
}

const invalid = computed(() =>
    rows.value.some(
        (row) => row.create && (!(Number(row.limit) > 0) || !row.category || !row.currency || !row.startDate || !!conflictFor(row))
    )
);
const canSubmit = computed(() => !loading.value && !props.acting && !invalid.value && rows.value.length > 0);

function onSubmit() {
    if (!canSubmit.value) return;
    emit('accept', {
        lines: rows.value.map((row) =>
            row.create
                ? {
                      categoryPublicId: row.category === FROM_PATH || row.category === GLOBAL ? null : row.category,
                      createFromPath: row.category === FROM_PATH,
                      limitAmount: Number(row.limit),
                      currency: row.currency,
                      startDate: row.startDate
                  }
                : { skip: true }
        )
    });
}
</script>

<template>
    <AppModalBase v-model="open" :title="t('exchanges.budget.reviewTitle')" :max-width="640" scrollable mobile-layout="fullscreen">
        <div class="exchange-review">
            <AppAlert v-if="error" type="error" class="su-alert">{{ error }}</AppAlert>
            <p class="exchange-review__hint">{{ t('exchanges.budget.reviewHint') }}</p>
            <AppLoading v-if="loading" />
            <section
                v-for="(row, index) in rows"
                v-else
                :key="index"
                class="exchange-review__line"
                :class="{ 'is-skipped': !row.create }"
                :data-test="`exchange-review-line-${index}`"
            >
                <AppCheckboxField
                    v-model="row.create"
                    color="primary"
                    hide-details
                    density="compact"
                    :label="t('exchanges.budget.create', { name: row.line.name })"
                />
                <template v-if="row.create">
                    <AppSelect
                        :id="`exchange-review-category-${index}`"
                        v-model="row.category"
                        :items="itemsFor(row.line)"
                        :label="t('exchanges.budget.category')"
                        searchable
                        hide-details="auto"
                    />
                    <div class="exchange-review__amount">
                        <AppTextField
                            :id="`exchange-review-limit-${index}`"
                            v-model="row.limit"
                            type="number"
                            min="0"
                            step="0.01"
                            variant="outlined"
                            color="primary"
                            density="compact"
                            :label="t('exchanges.budget.limit')"
                            hide-details="auto"
                        />
                        <AppSelect
                            :id="`exchange-review-currency-${index}`"
                            v-model="row.currency"
                            :items="BUDGET_CURRENCIES.map((code) => ({ title: code, value: code }))"
                            :label="t('exchanges.budget.currency')"
                            hide-details="auto"
                        />
                    </div>
                    <div>
                        <label class="exchange-review__label" :for="`exchange-review-start-${index}`">
                            {{ t('exchanges.budget.start') }} · {{ t(`budgetsPage.periodes.${row.line.periode}`) }}
                        </label>
                        <input :id="`exchange-review-start-${index}`" v-model="row.startDate" class="exchange-review__date" type="date" />
                    </div>
                    <p
                        v-if="conflictFor(row)"
                        class="exchange-review__conflict"
                        role="alert"
                        :data-test="`exchange-review-conflict-${index}`"
                    >
                        {{ t('exchanges.budget.conflict', { name: conflictFor(row)!.name }) }}
                    </p>
                </template>
            </section>
        </div>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="acting" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="!canSubmit" data-test="exchange-review-submit" @click="onSubmit">
                {{ t('exchanges.budget.submit') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.exchange-review {
    display: flex;
    flex-direction: column;
    gap: 14px;
}

.exchange-review__hint,
.exchange-review__meta {
    margin: 0;
    font-size: 0.85rem;
    color: var(--t-gray-ink, inherit);
}

.exchange-review__line {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-top: 10px;
    border-top: 1px solid var(--line, rgba(0, 0, 0, 0.08));
}

.exchange-review__line.is-skipped {
    opacity: 0.7;
}

.exchange-review__label {
    display: block;
    margin-bottom: 4px;
    font-size: 0.85rem;
    color: var(--t-gray-ink, inherit);
}

.exchange-review__date {
    width: 100%;
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: 0;
    background: var(--bg);
    color: var(--ink);
}

.exchange-review__conflict {
    margin: 0;
    font-size: 0.85rem;
    color: var(--danger);
}

.exchange-review__amount {
    display: grid;
    grid-template-columns: 1fr 120px;
    gap: 8px;
}
</style>
