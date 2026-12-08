<script setup lang="ts">
/**
 * Occurrences du jour sélectionné. En panneau flottant (Mois, bureau) : en-tête et pied fixes,
 * seule la liste défile ; le bouton de fermeture vit dans l'en-tête (slot `close`).
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import CalendarOccurrenceRow from '@/features/calendar/components/list/CalendarOccurrenceRow.vue';
import { formatOccurrenceAmount } from '@/features/calendar/occurrences';
import type { CalendarOccurrence } from '@/features/calendar/types';

const props = defineProps<{
    title: string;
    items: CalendarOccurrence[];
    floating?: boolean;
}>();

const emit = defineEmits<{ open: [occurrence: CalendarOccurrence]; viewAll: [] }>();

const { t } = useI18n();

/** Total du jour, seulement si tous les montants sont dans la même devise. */
const total = computed(() => {
    const priced = props.items.filter((item) => item.amount != null && item.currency);
    if (!priced.length) return null;
    const currency = priced[0].currency as string;
    if (priced.some((item) => item.currency !== currency)) return null;
    const amount = Math.round(priced.reduce((sum, item) => sum + (item.amount as number), 0) * 100) / 100;
    return { amount, currency };
});
</script>

<template>
    <section class="cal-day" :class="floating ? 'cal-day--floating' : 'su-section'">
        <header class="cal-day__head">
            <div class="cal-day__heading">
                <p class="cal-day__eyebrow">{{ t('calendarPage.selectedDay') }}</p>
                <h2 class="cal-day__title">{{ title }}</h2>
                <p v-if="items.length" class="cal-day__summary">
                    <span>{{ t('calendarPage.dayCount', items.length) }}</span>
                    <template v-if="total">
                        <span aria-hidden="true"> · </span>
                        <span :class="total.amount < 0 ? 'su-neg' : 'su-pos'">{{
                            formatOccurrenceAmount(total.amount, total.currency)
                        }}</span>
                    </template>
                </p>
            </div>
            <slot name="close" />
        </header>
        <div class="cal-day__body">
            <ul v-if="items.length" class="cal-list">
                <CalendarOccurrenceRow
                    v-for="occurrence in items"
                    :key="occurrence.id"
                    :occurrence="occurrence"
                    @open="emit('open', $event)"
                />
            </ul>
            <p v-else class="cal-side__empty">{{ t('calendarPage.emptyDay') }}</p>
        </div>
        <footer v-if="items.length" class="cal-day__foot">
            <button type="button" class="su-btn su-btn--ghost cal-day__all" @click="emit('viewAll')">
                {{ t('calendarPage.viewDay') }}
            </button>
        </footer>
    </section>
</template>

<style scoped>
.cal-day__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 12px;
}

.cal-day__heading {
    min-width: 0;
}

.cal-day__eyebrow {
    margin: 0 0 2px;
    color: var(--gray);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
}

.cal-day__title {
    margin: 0;
    font-size: 18px;
    font-weight: 700;
    letter-spacing: -0.025em;
    line-height: 1.25;
}

.cal-day__title::first-letter {
    text-transform: uppercase;
}

.cal-day__summary {
    margin: 4px 0 0;
    color: var(--gray);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
}

.cal-day__summary .su-neg,
.cal-day__summary .su-pos {
    font-weight: 700;
}

.cal-day__foot {
    margin-top: 12px;
}

/* panneau flottant : colonne à hauteur bornée, en-tête et pied fixes, seule la liste défile */
.cal-day--floating {
    display: flex;
    flex-direction: column;
    max-height: inherit;
    min-height: 0;
}

.cal-day--floating .cal-day__head {
    flex: none;
    margin: 0;
    padding: 16px 12px 14px 20px;
    border-bottom: 1px solid var(--line);
}

.cal-day--floating .cal-day__body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 4px 20px;
}

.cal-day--floating .cal-day__body :deep(.cal-list__item:first-child) {
    padding-top: 10px;
}

.cal-day--floating .cal-day__body > .cal-side__empty {
    padding: 16px 0;
}

.cal-day--floating .cal-day__foot {
    flex: none;
    margin: 0;
    padding: 12px 20px;
    border-top: 1px solid var(--line);
}

.cal-day--floating .cal-day__all {
    width: 100%;
}
</style>
