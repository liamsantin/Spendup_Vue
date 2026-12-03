<script setup lang="ts">
/**
 * Événements à budget d'une dépense, depuis sa fenêtre : ceux auxquels elle est rattachée (avec leur poste),
 * puis ceux dont la période couvre sa date. Rattacher ou détacher est enregistré tout de suite, à part du formulaire ;
 * un poste qui porte la catégorie de la dépense la reçoit seul. Section masquée s'il n'y a aucun événement.
 */
import { onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { calendarApi } from '@/features/calendar/api';
import type { CalendarTransactionBudgetEvent } from '@/features/calendar/types';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';

const props = defineProps<{ transactionPublicId: string; disabled?: boolean }>();

const { t, locale } = useI18n();
const items = ref<CalendarTransactionBudgetEvent[]>([]);
const busy = ref(false);
const failed = ref(false);

async function load() {
    try {
        items.value = (await calendarApi.transactionBudgetEvents(props.transactionPublicId)).items;
    } catch {
        items.value = [];
    }
}

async function run(action: () => Promise<unknown>) {
    if (busy.value) return;
    busy.value = true;
    failed.value = false;
    try {
        await action();
        await load();
    } catch {
        failed.value = true;
    } finally {
        busy.value = false;
    }
}

function attach(item: CalendarTransactionBudgetEvent) {
    void run(() => calendarApi.attachBudgetTransaction(item.eventPublicId, props.transactionPublicId));
}

function detach(item: CalendarTransactionBudgetEvent) {
    void run(() => calendarApi.detachBudgetTransaction(item.eventPublicId, props.transactionPublicId));
}

function period(item: CalendarTransactionBudgetEvent): string {
    const format = new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const day = (ymd: string) => format.format(new Date(`${ymd}T00:00:00Z`));
    return item.from === item.to ? day(item.from) : `${day(item.from)} – ${day(item.to)}`;
}

onMounted(load);
watch(() => props.transactionPublicId, load);
</script>

<template>
    <section v-if="items.length" class="tx-events" :aria-label="t('calendarPage.budget.txBudget.title')" data-test="tx-budget-events">
        <span class="tx-events__title">{{ t('calendarPage.budget.txBudget.title') }}</span>
        <ul class="tx-events__list">
            <li v-for="item in items" :key="item.eventPublicId" class="tx-events__item">
                <span class="tx-events__name">
                    {{ item.title }}
                    <span class="tx-events__meta">{{ period(item) }}</span>
                    <span v-if="item.attached" class="tx-events__meta">
                        {{
                            item.lineLabel
                                ? t('calendarPage.budget.txBudget.inLine', { line: item.lineLabel })
                                : t('calendarPage.budget.txBudget.attached')
                        }}
                    </span>
                </span>
                <button
                    v-if="item.attached"
                    type="button"
                    class="su-btn su-btn--ghost su-btn--sm"
                    :disabled="disabled || busy"
                    @click="detach(item)"
                >
                    {{ t('calendarPage.budget.txBudget.detach') }}
                </button>
                <button v-else type="button" class="su-btn su-btn--ink su-btn--sm" :disabled="disabled || busy" @click="attach(item)">
                    {{ t('calendarPage.budget.txBudget.attach') }}
                </button>
            </li>
        </ul>
        <p v-if="failed" class="tx-events__hint">{{ t('calendarPage.budget.txBudget.failed') }}</p>
    </section>
</template>

<style scoped>
.tx-events {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid var(--line);
}

.tx-events__title {
    font-size: 14px;
    color: var(--ink);
}

.tx-events__list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 13px;
    color: var(--ink);
}

.tx-events__item {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
}

.tx-events__name {
    flex: 1;
    min-width: 0;
}

.tx-events__meta {
    margin-left: 6px;
    font-size: 12px;
    color: var(--gray);
}

.tx-events__hint {
    margin: 0;
    font-size: 13px;
    color: var(--gray);
}
</style>
