<script setup lang="ts">
/**
 * Objectif d'épargne dédié à un événement à budget (phase 5). Sans objectif : la proposition du serveur
 * (budget prévu d'ici la veille, effort mensuel) se crée d'un clic, ou un objectif existant de même devise se lie.
 * Avec objectif : progression et retrait du lien (l'objectif est conservé).
 */
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import { calendarApi } from '@/features/calendar/api';
import { formatOccurrenceAmount } from '@/features/calendar/occurrences';
import type { CalendarEventSavingsGoal } from '@/features/calendar/types';
import { savingsGoalsApi } from '@/features/savings-goals/api';
import type { SavingsGoal } from '@/features/savings-goals/types';
import { getErrorMessage } from '@/utils/errors/app-error';
import { resolveFormatLocale, userCurrency } from '@/features/user-settings/display-preferences';

const props = defineProps<{ eventPublicId: string }>();

const { t, locale } = useI18n();

const state = ref<CalendarEventSavingsGoal | null>(null);
const goals = ref<SavingsGoal[]>([]);
const loading = ref(true);
const acting = ref(false);
const error = ref<string | null>(null);
const picked = ref<string | null>(null);

const goal = computed(() => state.value?.goal ?? null);
const linkable = computed(() =>
    goals.value
        .filter((g) => g.currency === state.value?.currency && g.status === 'active')
        .map((g) => ({ title: g.name, value: g.publicId }))
);
const percent = computed(() => Math.min(100, Math.max(0, goal.value?.percentReached ?? 0)));

function money(amount: number): string {
    return formatOccurrenceAmount(amount, state.value?.currency ?? userCurrency(), false);
}

function day(ymd: string | null): string {
    if (!ymd) return '';
    const [y, m, d] = ymd.split('-').map(Number);
    return new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { dateStyle: 'medium' }).format(new Date(y!, m! - 1, d!));
}

async function load() {
    loading.value = true;
    error.value = null;
    try {
        state.value = await calendarApi.eventSavingsGoal(props.eventPublicId);
        goals.value = state.value.goal ? [] : (await savingsGoalsApi.list({ status: 'active' })).items;
    } catch (e) {
        error.value = getErrorMessage(e);
    } finally {
        loading.value = false;
    }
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

function create() {
    void run(async () => {
        state.value = await calendarApi.createEventSavingsGoal(props.eventPublicId);
    });
}

function link() {
    const id = picked.value;
    if (!id) return;
    void run(async () => {
        state.value = await calendarApi.linkEventSavingsGoal(props.eventPublicId, id);
        picked.value = null;
    });
}

function unlink() {
    void run(async () => {
        await calendarApi.unlinkEventSavingsGoal(props.eventPublicId);
        await load();
    });
}

onMounted(() => void load());
watch(
    () => props.eventPublicId,
    () => void load()
);
</script>

<template>
    <div class="cal-goal">
        <h4 class="cal-goal__sub">{{ t('calendarPage.goal.title') }}</h4>
        <AppAlert v-if="error" type="error" class="mb-2" closable @dismiss="error = null">{{ error }}</AppAlert>
        <AppLoading v-if="loading" />

        <template v-else-if="state && goal">
            <p class="cal-goal__figures">
                <strong>{{ goal.name }}</strong>
                <span>{{ money(goal.currentAmount) }} / {{ money(goal.targetAmount) }}</span>
            </p>
            <span class="su-gauge" role="progressbar" :aria-valuenow="Math.round(percent)" aria-valuemin="0" aria-valuemax="100">
                <span class="su-gauge__fill su-gauge__fill--blue" :style="{ width: `${percent}%` }" />
            </span>
            <p v-if="state.monthlyNeeded != null && state.monthlyNeeded > 0" class="cal-goal__hint">
                {{ t('calendarPage.goal.monthly', { amount: money(state.monthlyNeeded), date: day(goal.targetDate) }) }}
            </p>
            <button type="button" class="su-link" :disabled="acting" @click="unlink">{{ t('calendarPage.goal.unlink') }}</button>
        </template>

        <template v-else-if="state">
            <template v-if="state.suggestedTargetDate">
                <p class="cal-goal__hint">
                    {{
                        t('calendarPage.goal.suggestion', {
                            amount: money(state.suggestedTarget),
                            date: day(state.suggestedTargetDate),
                            monthly: money(state.monthlyNeeded ?? state.suggestedTarget)
                        })
                    }}
                </p>
                <button type="button" class="su-btn" :disabled="acting" @click="create">{{ t('calendarPage.goal.create') }}</button>
            </template>
            <p v-else class="cal-goal__hint">{{ t('calendarPage.goal.started') }}</p>

            <div v-if="linkable.length" class="cal-goal__link">
                <AppSelect
                    v-model="picked"
                    :items="linkable"
                    item-title="title"
                    item-value="value"
                    :label="t('calendarPage.goal.existing')"
                    hide-details
                />
                <button type="button" class="su-btn su-btn--ghost" :disabled="acting || !picked" @click="link">
                    {{ t('calendarPage.goal.link') }}
                </button>
            </div>
        </template>
    </div>
</template>

<style scoped>
.cal-goal__sub {
    margin: 16px 0 8px;
    font-size: 14px;
    font-weight: 600;
}

.cal-goal__figures {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    margin: 0 0 6px;
    font-variant-numeric: tabular-nums;
}

.cal-goal__hint {
    margin: 6px 0;
    font-size: 13px;
    opacity: 0.75;
}

.cal-goal__link {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px;
    align-items: center;
    margin-top: 12px;
}
</style>
