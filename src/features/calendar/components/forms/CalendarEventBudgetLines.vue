<script setup lang="ts">
/**
 * Postes d'un budget d'événement (transport, logement, repas…) : prévu / réel par poste avec jauge,
 * ajout, modification et suppression. Une catégorie facultative par poste (et jusqu'à 4 autres) y classe seules les
 * dépenses rattachées ; un seuil d'alerte propre au poste remplace celui de l'utilisateur.
 * Chaque action renvoie le budget à jour, transmis au parent par `update`.
 */
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import { calendarApi } from '@/features/calendar/api';
import { formatOccurrenceAmount } from '@/features/calendar/occurrences';
import type { CalendarBudgetLine, CalendarEventBudget } from '@/features/calendar/types';
import { flattenCategories } from '@/features/categories/format';
import { categorySelectItems } from '@/features/categories/payload';
import { useCategoriesStore } from '@/features/categories/stores/categories-store';
import { getErrorMessage } from '@/utils/errors/app-error';

const props = defineProps<{ eventPublicId: string; budget: CalendarEventBudget }>();
const emit = defineEmits<{ update: [budget: CalendarEventBudget] }>();

const { t } = useI18n();
const categoriesStore = useCategoriesStore();

onMounted(() => {
    if (!categoriesStore.initialized) void categoriesStore.loadList().catch(() => undefined);
});

const expenseTypes = new Set(['depense', 'mixte']);
const categoryItems = computed(() => {
    const roots = categoriesStore.items
        .filter((item) => expenseTypes.has(item.type))
        .map((root) => ({ ...root, children: (root.children ?? []).filter((child) => expenseTypes.has(child.type)) }));
    return categorySelectItems(roots, { noneTitle: t('calendarPage.budget.lines.noCategory') });
});
const categoryNames = computed(() => new Map(flattenCategories(categoriesStore.items).map((c) => [c.publicId, c.name])));

const acting = ref(false);
const error = ref<string | null>(null);
/** Poste en cours de modification (`new` : ajout). */
const editingId = ref<string | null>(null);
const draft = ref({ label: '', plannedAmount: '', categoryPublicId: '', extraCategoryPublicIds: [] as string[], warningThreshold: '' });
const extraItems = computed(() => categoryItems.value.filter((item) => item.value && item.value !== draft.value.categoryPublicId));
const thresholdValue = computed(() => (draft.value.warningThreshold.trim() === '' ? null : Number(draft.value.warningThreshold)));
const thresholdValid = computed(
    () =>
        thresholdValue.value === null ||
        (Number.isInteger(thresholdValue.value) && thresholdValue.value >= 50 && thresholdValue.value <= 100)
);

function categoryLabels(line: CalendarBudgetLine): string {
    return [line.categoryPublicId, ...(line.extraCategoryPublicIds ?? [])]
        .map((id) => (id ? categoryNames.value.get(id) : undefined))
        .filter(Boolean)
        .join(', ');
}

const lines = computed(() => props.budget.lines ?? []);
const linesTotal = computed(() => lines.value.reduce((sum, line) => sum + line.plannedAmount, 0));
const amount = computed(() => Number(draft.value.plannedAmount.replace(',', '.')));
const canSave = computed(
    () =>
        draft.value.label.trim() !== '' &&
        draft.value.plannedAmount.trim() !== '' &&
        Number.isFinite(amount.value) &&
        amount.value >= 0 &&
        thresholdValid.value
);

function money(value: number): string {
    return formatOccurrenceAmount(value, props.budget.currency, false);
}

function width(line: CalendarBudgetLine): number {
    return Math.min(100, Math.max(line.percent ?? 0, line.spent > 0 ? 1 : 0));
}

function start(line?: CalendarBudgetLine) {
    draft.value = {
        label: line?.label ?? '',
        plannedAmount: line ? String(line.plannedAmount) : '',
        categoryPublicId: line?.categoryPublicId ?? '',
        extraCategoryPublicIds: [...(line?.extraCategoryPublicIds ?? [])],
        warningThreshold: line?.warningThreshold != null ? String(line.warningThreshold) : ''
    };
    editingId.value = line?.publicId ?? 'new';
}

async function run(action: () => Promise<CalendarEventBudget>) {
    if (acting.value) return;
    acting.value = true;
    error.value = null;
    try {
        emit('update', await action());
        editingId.value = null;
    } catch (e) {
        error.value = getErrorMessage(e);
    } finally {
        acting.value = false;
    }
}

function save() {
    if (!canSave.value) return;
    const line = {
        label: draft.value.label.trim(),
        plannedAmount: Math.round(amount.value * 100) / 100,
        categoryPublicId: draft.value.categoryPublicId || null,
        extraCategoryPublicIds: draft.value.categoryPublicId
            ? draft.value.extraCategoryPublicIds.filter((id) => id && id !== draft.value.categoryPublicId).slice(0, 4)
            : [],
        warningThreshold: thresholdValue.value
    };
    const id = editingId.value;
    void run(() =>
        id && id !== 'new'
            ? calendarApi.updateBudgetLine(props.eventPublicId, id, line)
            : calendarApi.addBudgetLine(props.eventPublicId, line)
    );
}

function remove(line: CalendarBudgetLine) {
    void run(() => calendarApi.deleteBudgetLine(props.eventPublicId, line.publicId));
}
</script>

<template>
    <div class="cal-lines">
        <h4 class="cal-lines__title">{{ t('calendarPage.budget.lines.title') }}</h4>
        <AppAlert v-if="error" type="error" class="mb-2" closable @dismiss="error = null">{{ error }}</AppAlert>
        <p v-if="!lines.length && editingId !== 'new'" class="cal-lines__hint">{{ t('calendarPage.budget.lines.hint') }}</p>

        <ul v-if="lines.length" class="cal-lines__list">
            <li v-for="line in lines" :key="line.publicId" class="cal-lines__item">
                <template v-if="editingId !== line.publicId">
                    <div class="cal-lines__row">
                        <span class="cal-lines__label">
                            {{ line.label }}
                            <span v-if="categoryLabels(line)" class="cal-lines__category">{{ categoryLabels(line) }}</span>
                            <span v-if="line.warningThreshold != null" class="cal-lines__category" data-test="cal-line-threshold">
                                {{ t('calendarPage.budget.lines.thresholdShort', { value: line.warningThreshold }) }}
                            </span>
                        </span>
                        <span class="cal-lines__figures" :class="{ 'cal-lines__over': line.exceeded, 'cal-lines__near': line.warning }">
                            {{ t('calendarPage.budget.lines.spent', { spent: money(line.spent), planned: money(line.plannedAmount) }) }}
                        </span>
                        <button type="button" class="su-link" :disabled="acting" @click="start(line)">
                            {{ t('calendarPage.budget.lines.edit') }}
                        </button>
                        <button type="button" class="su-link" :disabled="acting" @click="remove(line)">
                            {{ t('calendarPage.budget.lines.remove') }}
                        </button>
                    </div>
                    <span
                        class="su-gauge"
                        role="progressbar"
                        :aria-label="line.label"
                        :aria-valuenow="Math.round(width(line))"
                        aria-valuemin="0"
                        aria-valuemax="100"
                    >
                        <span
                            class="su-gauge__fill su-gauge__fill--blue"
                            :class="{ 'su-gauge__fill--over': line.exceeded }"
                            :style="{ width: `${width(line)}%` }"
                        />
                    </span>
                </template>
                <form v-else class="cal-lines__form" @submit.prevent="save">
                    <input
                        v-model="draft.label"
                        class="su-input cal-lines__input-label"
                        maxlength="80"
                        :aria-label="t('calendarPage.budget.lines.label')"
                    />
                    <input
                        v-model="draft.plannedAmount"
                        class="su-input cal-lines__input-amount"
                        inputmode="decimal"
                        :aria-label="t('calendarPage.budget.lines.amount')"
                    />
                    <select
                        v-model="draft.categoryPublicId"
                        class="su-input cal-lines__input-category"
                        :aria-label="t('calendarPage.budget.lines.category')"
                    >
                        <option v-for="item in categoryItems" :key="item.value" :value="item.value">{{ item.title }}</option>
                    </select>
                    <select
                        v-if="draft.categoryPublicId"
                        v-model="draft.extraCategoryPublicIds"
                        multiple
                        class="su-input cal-lines__input-extra"
                        data-test="cal-line-extra"
                        :aria-label="t('calendarPage.budget.lines.extraCategories')"
                        :title="t('calendarPage.budget.lines.extraCategories')"
                    >
                        <option v-for="item in extraItems" :key="item.value" :value="item.value">{{ item.title }}</option>
                    </select>
                    <input
                        v-model="draft.warningThreshold"
                        class="su-input cal-lines__input-threshold"
                        inputmode="numeric"
                        data-test="cal-line-threshold-input"
                        :placeholder="t('calendarPage.budget.lines.threshold')"
                        :aria-label="t('calendarPage.budget.lines.threshold')"
                    />
                    <button type="button" class="su-btn" :disabled="acting" @click="editingId = null">
                        {{ t('calendarPage.budget.lines.cancel') }}
                    </button>
                    <button type="submit" class="su-btn su-btn--ink" :disabled="acting || !canSave">
                        {{ t('calendarPage.budget.lines.save') }}
                    </button>
                </form>
            </li>
        </ul>

        <form v-if="editingId === 'new'" class="cal-lines__form" @submit.prevent="save">
            <input
                v-model="draft.label"
                class="su-input cal-lines__input-label"
                maxlength="80"
                :placeholder="t('calendarPage.budget.lines.label')"
                :aria-label="t('calendarPage.budget.lines.label')"
            />
            <input
                v-model="draft.plannedAmount"
                class="su-input cal-lines__input-amount"
                inputmode="decimal"
                :placeholder="t('calendarPage.budget.lines.amount')"
                :aria-label="t('calendarPage.budget.lines.amount')"
            />
            <select
                v-model="draft.categoryPublicId"
                class="su-input cal-lines__input-category"
                :aria-label="t('calendarPage.budget.lines.category')"
            >
                <option v-for="item in categoryItems" :key="item.value" :value="item.value">{{ item.title }}</option>
            </select>
            <select
                v-if="draft.categoryPublicId"
                v-model="draft.extraCategoryPublicIds"
                multiple
                class="su-input cal-lines__input-extra"
                data-test="cal-line-extra"
                :aria-label="t('calendarPage.budget.lines.extraCategories')"
                :title="t('calendarPage.budget.lines.extraCategories')"
            >
                <option v-for="item in extraItems" :key="item.value" :value="item.value">{{ item.title }}</option>
            </select>
            <input
                v-model="draft.warningThreshold"
                class="su-input cal-lines__input-threshold"
                inputmode="numeric"
                data-test="cal-line-threshold-input"
                :placeholder="t('calendarPage.budget.lines.threshold')"
                :aria-label="t('calendarPage.budget.lines.threshold')"
            />
            <button type="button" class="su-btn" :disabled="acting" @click="editingId = null">
                {{ t('calendarPage.budget.lines.cancel') }}
            </button>
            <button type="submit" class="su-btn su-btn--ink" :disabled="acting || !canSave">
                {{ t('calendarPage.budget.lines.save') }}
            </button>
        </form>
        <button v-else-if="lines.length < 20" type="button" class="su-link cal-lines__add" :disabled="acting" @click="start()">
            {{ t('calendarPage.budget.lines.add') }}
        </button>

        <p v-if="lines.length && budget.unassignedSpent" class="cal-lines__hint">
            {{ t('calendarPage.budget.lines.unassigned', { amount: money(budget.unassignedSpent) }) }}
        </p>
        <p v-if="budget.linesExceedPlanned" class="cal-lines__hint cal-lines__warn">
            {{ t('calendarPage.budget.lines.exceedPlanned', { amount: money(linesTotal) }) }}
        </p>
    </div>
</template>

<style scoped>
.cal-lines__input-extra {
    min-height: 64px;
    max-width: 200px;
}
.cal-lines__input-threshold {
    width: 110px;
}
.cal-lines__title {
    margin: 16px 0 8px;
    font-size: 14px;
    font-weight: 600;
}

.cal-lines__hint {
    margin: 6px 0;
    font-size: 13px;
    opacity: 0.75;
}

.cal-lines__warn,
.cal-lines__over {
    color: var(--danger, #9b2c2c);
    opacity: 1;
}

.cal-lines__near {
    color: var(--t-amber-ink);
}

.cal-lines__list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0 0 8px;
    padding: 0;
    list-style: none;
}

.cal-lines__row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 10px;
    margin-bottom: 4px;
}

.cal-lines__label {
    flex: 1 1 140px;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.cal-lines__figures {
    font-variant-numeric: tabular-nums;
}

.cal-lines__form {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.cal-lines__input-label {
    flex: 2 1 140px;
}

.cal-lines__input-amount {
    flex: 1 1 90px;
}

.cal-lines__input-category {
    flex: 2 1 140px;
}

.cal-lines__category {
    margin-left: 6px;
    font-size: 12px;
    opacity: 0.7;
}
</style>
