<script setup lang="ts">
/**
 * Budget d'un événement (phase 5) : prévu / réel avec jauge, postes, dépenses rattachées (classées par poste), suggestions sur la période,
 * puis partage des frais, objectif d'épargne dédié et bilan PDF.
 * Chargé à l'ouverture d'un événement existant ; une absence de budget (404) affiche le formulaire d'ajout.
 */
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import { calendarApi } from '@/features/calendar/api';
import CalendarEventBudgetLines from '@/features/calendar/components/forms/CalendarEventBudgetLines.vue';
import CalendarEventGoal from '@/features/calendar/components/forms/CalendarEventGoal.vue';
import CalendarEventSplit from '@/features/calendar/components/forms/CalendarEventSplit.vue';
import { formatOccurrenceAmount } from '@/features/calendar/occurrences';
import { CALENDAR_BUDGET_TYPES, type CalendarBudgetTransaction, type CalendarEventBudget } from '@/features/calendar/types';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';
import { resolveFormatLocale, userCurrency } from '@/features/user-settings/display-preferences';

const props = defineProps<{ eventPublicId: string; title?: string }>();

const { t, locale } = useI18n();

const budget = ref<CalendarEventBudget | null>(null);
const suggestions = ref<CalendarBudgetTransaction[]>([]);
const loading = ref(true);
const acting = ref(false);
const error = ref<string | null>(null);
const editing = ref(false);
const splitRef = ref<{ reload: () => Promise<void> } | null>(null);
const draft = ref({ eventType: 'other', plannedBudget: '', notes: '' });

const typeItems = computed(() => CALENDAR_BUDGET_TYPES.map((value) => ({ title: t(`calendarPage.budget.types.${value}`), value })));
const barWidth = computed(() => Math.min(100, Math.max(budget.value?.percent ?? 0, budget.value && budget.value.spent > 0 ? 1 : 0)));
const planned = computed(() => Number(draft.value.plannedBudget.replace(',', '.')));
const canSaveBudget = computed(() => Number.isFinite(planned.value) && planned.value >= 0 && draft.value.plannedBudget.trim() !== '');

function money(amount: number, currency: string): string {
    return formatOccurrenceAmount(amount, currency, false);
}

function day(ymd: string): string {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { dateStyle: 'medium' }).format(new Date(y!, m! - 1, d!));
}

async function load() {
    loading.value = true;
    error.value = null;
    try {
        budget.value = await calendarApi.eventBudget(props.eventPublicId);
        suggestions.value = (await calendarApi.budgetSuggestions(props.eventPublicId)).items;
    } catch (e) {
        if (AppError.fromUnknown(e).status === 404) budget.value = null;
        else error.value = getErrorMessage(e);
    } finally {
        loading.value = false;
    }
}

function startEdit() {
    draft.value = {
        eventType: budget.value?.eventType ?? 'other',
        plannedBudget: budget.value ? String(budget.value.plannedBudget) : '',
        notes: budget.value?.notes ?? ''
    };
    editing.value = true;
}

async function run(action: () => Promise<void>) {
    if (acting.value) return;
    acting.value = true;
    error.value = null;
    try {
        await action();
    } catch (e) {
        error.value = getErrorMessage(e);
    } finally {
        acting.value = false;
    }
}

function saveBudget() {
    if (!canSaveBudget.value) return;
    void run(async () => {
        budget.value = await calendarApi.setEventBudget(props.eventPublicId, {
            eventType: draft.value.eventType,
            plannedBudget: planned.value,
            ...(budget.value ? { currency: budget.value.currency } : {}),
            notes: draft.value.notes.trim()
        });
        suggestions.value = (await calendarApi.budgetSuggestions(props.eventPublicId)).items;
        editing.value = false;
    });
}

function removeBudget() {
    void run(async () => {
        await calendarApi.deleteEventBudget(props.eventPublicId);
        budget.value = null;
        suggestions.value = [];
    });
}

function attach(transaction: CalendarBudgetTransaction) {
    void run(async () => {
        budget.value = await calendarApi.attachBudgetTransaction(props.eventPublicId, transaction.publicId);
        suggestions.value = suggestions.value.filter((item) => item.publicId !== transaction.publicId);
        await splitRef.value?.reload();
    });
}

function setLine(transaction: CalendarBudgetTransaction, linePublicId: string) {
    void run(async () => {
        budget.value = await calendarApi.setBudgetTransactionLine(props.eventPublicId, transaction.publicId, linePublicId || null);
    });
}

function detach(transaction: CalendarBudgetTransaction) {
    void run(async () => {
        budget.value = await calendarApi.detachBudgetTransaction(props.eventPublicId, transaction.publicId);
        suggestions.value = (await calendarApi.budgetSuggestions(props.eventPublicId)).items;
        await splitRef.value?.reload();
    });
}

onMounted(() => void load());
watch(
    () => props.eventPublicId,
    () => void load()
);
</script>

<template>
    <section class="cal-budget" :aria-label="t('calendarPage.budget.title')">
        <header class="cal-budget__head">
            <h3>{{ t('calendarPage.budget.title') }}</h3>
            <button v-if="budget && !editing" type="button" class="su-link" :disabled="acting" @click="startEdit">
                {{ t('calendarPage.budget.edit') }}
            </button>
        </header>

        <AppAlert v-if="error" type="error" class="mb-2" closable @dismiss="error = null">{{ error }}</AppAlert>
        <AppLoading v-if="loading" />

        <template v-else-if="editing || !budget">
            <p v-if="!budget && !editing" class="cal-budget__hint">{{ t('calendarPage.budget.empty') }}</p>
            <button v-if="!budget && !editing" type="button" class="su-btn" @click="startEdit">{{ t('calendarPage.budget.add') }}</button>
            <div v-if="editing" class="cal-budget__form">
                <AppSelect
                    v-model="draft.eventType"
                    :items="typeItems"
                    item-title="title"
                    item-value="value"
                    :label="t('calendarPage.budget.type')"
                    hide-details
                />
                <div class="su-field">
                    <label class="su-field__label" for="cal-budget-planned">{{ t('calendarPage.budget.planned') }}</label>
                    <input
                        id="cal-budget-planned"
                        v-model="draft.plannedBudget"
                        class="su-input"
                        inputmode="decimal"
                        :placeholder="budget?.currency ?? userCurrency()"
                        @keydown.enter.prevent="saveBudget"
                    />
                </div>
                <div class="cal-budget__actions">
                    <button type="button" class="su-btn" :disabled="acting" @click="editing = false">{{ t('common.cancel') }}</button>
                    <button type="button" class="su-btn su-btn--ink" :disabled="acting || !canSaveBudget" @click="saveBudget">
                        {{ t('common.save') }}
                    </button>
                </div>
            </div>
        </template>

        <template v-else-if="budget">
            <p class="cal-budget__figures">
                <strong :class="{ 'cal-budget__over': budget.exceeded }">{{ money(budget.spent, budget.currency) }}</strong>
                <span> / {{ money(budget.plannedBudget, budget.currency) }}</span>
                <span v-if="budget.percent != null" class="cal-budget__percent">{{ Math.round(budget.percent) }} %</span>
            </p>
            <span
                class="su-gauge"
                role="progressbar"
                :aria-label="t('calendarPage.budget.title')"
                :aria-valuenow="Math.round(barWidth)"
                aria-valuemin="0"
                aria-valuemax="100"
            >
                <span
                    class="su-gauge__fill su-gauge__fill--blue"
                    :class="{ 'su-gauge__fill--over': budget.exceeded }"
                    :style="{ width: `${barWidth}%` }"
                />
            </span>
            <p class="cal-budget__hint" :class="{ 'cal-budget__over': budget.exceeded, 'cal-budget__warn': budget.warning }">
                {{
                    budget.exceeded
                        ? t('calendarPage.budget.exceeded', { amount: money(Math.abs(budget.remaining), budget.currency) })
                        : budget.warning
                          ? t('calendarPage.budget.nearlyReached', { amount: money(budget.remaining, budget.currency) })
                          : t('calendarPage.budget.remaining', { amount: money(budget.remaining, budget.currency) })
                }}
            </p>

            <CalendarEventBudgetLines :event-public-id="eventPublicId" :budget="budget" @update="budget = $event" />

            <h4 class="cal-budget__sub">{{ t('calendarPage.budget.expenses') }}</h4>
            <p v-if="!budget.transactions.length" class="cal-budget__hint">{{ t('calendarPage.budget.noExpenses') }}</p>
            <ul v-else class="cal-budget__list">
                <li v-for="item in budget.transactions" :key="item.publicId">
                    <span class="cal-budget__date">{{ day(item.operationDate) }}</span>
                    <span class="cal-budget__label">{{ item.label }}</span>
                    <span class="cal-budget__amount">{{ money(item.amount, item.currency) }}</span>
                    <select
                        v-if="budget.lines?.length"
                        class="su-input su-input--sm cal-budget__line"
                        :value="item.linePublicId ?? ''"
                        :disabled="acting"
                        :aria-label="t('calendarPage.budget.lines.line')"
                        @change="setLine(item, ($event.target as HTMLSelectElement).value)"
                    >
                        <option value="">{{ t('calendarPage.budget.lines.none') }}</option>
                        <option v-for="line in budget.lines" :key="line.publicId" :value="line.publicId">{{ line.label }}</option>
                    </select>
                    <button type="button" class="su-link" :disabled="acting" @click="detach(item)">
                        {{ t('calendarPage.budget.detach') }}
                    </button>
                </li>
            </ul>

            <template v-if="suggestions.length">
                <h4 class="cal-budget__sub">{{ t('calendarPage.budget.suggestions') }}</h4>
                <ul class="cal-budget__list">
                    <li v-for="item in suggestions.slice(0, 8)" :key="item.publicId">
                        <span class="cal-budget__date">{{ day(item.operationDate) }}</span>
                        <span class="cal-budget__label">{{ item.label }}</span>
                        <span class="cal-budget__amount">{{ money(item.amount, item.currency) }}</span>
                        <button type="button" class="su-link" :disabled="acting" @click="attach(item)">
                            {{ t('calendarPage.budget.attach') }}
                        </button>
                    </li>
                </ul>
            </template>

            <CalendarEventSplit ref="splitRef" :event-public-id="eventPublicId" :title="title ?? ''" />
            <CalendarEventGoal :event-public-id="eventPublicId" />

            <button type="button" class="su-link cal-budget__remove" :disabled="acting" @click="removeBudget">
                {{ t('calendarPage.budget.remove') }}
            </button>
        </template>
    </section>
</template>

<style scoped>
.cal-budget {
    margin-top: 24px;
    padding-top: 16px;
    border-top: 1px solid var(--line, rgba(0, 0, 0, 0.1));
}

.cal-budget__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
}

.cal-budget__head h3,
.cal-budget__sub {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: 600;
}

.cal-budget__sub {
    margin-top: 16px;
}

.cal-budget__figures {
    display: flex;
    align-items: baseline;
    gap: 6px;
    margin: 0 0 6px;
    font-variant-numeric: tabular-nums;
}

.cal-budget__percent {
    margin-left: auto;
    opacity: 0.7;
}

.cal-budget__hint {
    margin: 6px 0;
    font-size: 13px;
    opacity: 0.75;
}

.cal-budget__over {
    color: var(--danger, #9b2c2c);
    opacity: 1;
}

.cal-budget__warn {
    color: var(--t-amber-ink);
    opacity: 1;
}

.cal-budget__form {
    display: flex;
    flex-direction: column;
    gap: 12px;
}

.cal-budget__actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
}

.cal-budget__list {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
}

.cal-budget__list li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 10px;
    padding: 6px 0;
    border-bottom: 1px solid var(--line, rgba(0, 0, 0, 0.1));
}

.cal-budget__date {
    min-width: 88px;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    opacity: 0.7;
}

.cal-budget__label {
    flex: 1 1 140px;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.cal-budget__amount {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}

.cal-budget__line {
    max-width: 160px;
}

.cal-budget__remove {
    margin-top: 16px;
}
</style>
