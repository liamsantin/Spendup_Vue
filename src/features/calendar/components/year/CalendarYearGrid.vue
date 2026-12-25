<script setup lang="ts">
/**
 * Vue Année (phase 7) : douze mini-mois en carte de chaleur des dépenses (`GET /api/calendar/year`).
 * Intensité = total sortant du jour rapporté au plus gros jour de l'année ; sans montant (mode discret, année sans
 * dépense), nombre d'éléments. Clic sur un jour : vue Jour ; sur un mois : vue Mois.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { YEAR_AMOUNTS, type YearAmounts } from '@/features/calendar/layers';
import { formatOccurrenceAmount } from '@/features/calendar/occurrences';
import { HEAT_LEVELS, heatLevel, heatScale, monthTotals, yearMonthCells } from '@/features/calendar/year';
import type { CalendarYear, CalendarYearDay } from '@/features/calendar/types';
import { parseYmd } from '@/features/calendar/dates';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';

const props = defineProps<{
    year: number;
    data: CalendarYear | null;
    loading?: boolean;
    today: string;
    weekStartsOn?: number;
    label: string;
    /** Montants affichés : tout, prévus seulement, réels seulement. */
    amounts?: YearAmounts;
}>();

const emit = defineEmits<{ day: [ymd: string]; month: [month: number]; 'update:amounts': [amounts: YearAmounts] }>();

const { t, locale } = useI18n();

const byDate = computed(() => new Map<string, CalendarYearDay>((props.data?.days ?? []).map((d) => [d.date, d])));
const scale = computed(() => heatScale(props.data));
const totals = computed(() => monthTotals(props.data));
const currency = computed(() => props.data?.currency ?? null);
const yearOutgoing = computed(() => totals.value.reduce((sum, m) => sum + m.outgoing, 0));
const yearIncoming = computed(() => totals.value.reduce((sum, m) => sum + m.incoming, 0));
const isEmpty = computed(() => !props.loading && !!props.data && props.data.days.length === 0);

const weekdays = computed(() => {
    const start = (props.weekStartsOn ?? 1) % 7;
    // 2023-01-01 est un dimanche : on part de là pour nommer les jours dans l'ordre de la semaine.
    return Array.from({ length: 7 }, (_, i) =>
        new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { weekday: 'narrow' }).format(new Date(2023, 0, 1 + ((start + i) % 7)))
    );
});

const months = computed(() =>
    Array.from({ length: 12 }, (_, month) => ({
        month,
        name: new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { month: 'long' }).format(new Date(props.year, month, 1)),
        cells: yearMonthCells(props.year, month, props.weekStartsOn ?? 1),
        total: totals.value[month]!
    }))
);

function money(amount: number): string {
    return formatOccurrenceAmount(amount, currency.value ?? '', false).trim();
}

function dayLabel(ymd: string): string {
    const date = new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { weekday: 'long', day: 'numeric', month: 'long' }).format(
        parseYmd(ymd)
    );
    const day = byDate.value.get(ymd);
    if (!day) return `${date} : ${t('calendarPage.year.items', { n: 0 }, 0)}`;
    const parts = [t('calendarPage.year.items', { n: day.count }, day.count)];
    if (day.outgoing > 0 && currency.value) parts.push(t('calendarPage.year.out', { amount: money(day.outgoing) }));
    if (day.incoming > 0 && currency.value) parts.push(t('calendarPage.year.in', { amount: money(day.incoming) }));
    return `${date} : ${parts.join(', ')}`;
}
</script>

<template>
    <section class="cal-year" :aria-label="label" :aria-busy="loading">
        <header class="cal-year__head">
            <p v-if="scale.byAmount && currency" class="cal-year__totals">
                <span
                    >{{ t('calendarPage.year.totalOut') }} <strong>{{ money(yearOutgoing) }}</strong></span
                >
                <span
                    >{{ t('calendarPage.year.totalIn') }} <strong>{{ money(yearIncoming) }}</strong></span
                >
            </p>
            <p v-else-if="data && !isEmpty" class="cal-year__totals">{{ t('calendarPage.year.byCount') }}</p>
            <label class="cal-year__amounts">
                <span class="d-sr-only">{{ t('calendarPage.year.amounts.label') }}</span>
                <select
                    class="su-input su-input--sm"
                    :value="amounts ?? 'all'"
                    data-test="cal-year-amounts"
                    :aria-label="t('calendarPage.year.amounts.label')"
                    @change="emit('update:amounts', ($event.target as HTMLSelectElement).value as YearAmounts)"
                >
                    <option v-for="value in YEAR_AMOUNTS" :key="value" :value="value">{{ t(`calendarPage.year.amounts.${value}`) }}</option>
                </select>
            </label>
            <div class="cal-year__legend" aria-hidden="true">
                <span>{{ t('calendarPage.year.less') }}</span>
                <i v-for="level in HEAT_LEVELS + 1" :key="level" class="cal-year__swatch" :class="`lv-${level - 1}`" />
                <span>{{ t('calendarPage.year.more') }}</span>
            </div>
        </header>
        <p v-if="data?.otherCurrencies.length" class="cal-year__note">
            {{ t('calendarPage.year.otherCurrencies', { list: data.otherCurrencies.join(', ') }) }}
        </p>
        <p v-if="isEmpty" class="cal-year__note">{{ t('calendarPage.year.empty') }}</p>

        <div class="cal-year__months">
            <article v-for="m in months" :key="m.month" class="cal-year__month">
                <button
                    type="button"
                    class="cal-year__month-head"
                    :title="t('calendarPage.year.openMonth')"
                    @click="emit('month', m.month)"
                >
                    <span class="cal-year__month-name">{{ m.name }}</span>
                    <span v-if="scale.byAmount && currency && m.total.outgoing > 0" class="cal-year__month-total">
                        −{{ money(m.total.outgoing) }}
                    </span>
                </button>
                <div class="cal-year__grid">
                    <span v-for="(w, i) in weekdays" :key="`w${i}`" class="cal-year__weekday" aria-hidden="true">{{ w }}</span>
                    <template v-for="(ymd, i) in m.cells" :key="ymd ?? `e${i}`">
                        <span v-if="!ymd" class="cal-year__blank" aria-hidden="true" />
                        <button
                            v-else
                            type="button"
                            class="cal-year__day"
                            :class="[
                                `lv-${heatLevel(byDate.get(ymd), scale)}`,
                                { 'is-today': ymd === today, 'has-items': byDate.has(ymd) }
                            ]"
                            :data-date="ymd"
                            :aria-label="dayLabel(ymd)"
                            :title="dayLabel(ymd)"
                            @click="emit('day', ymd)"
                        >
                            {{ Number(ymd.slice(8, 10)) }}
                        </button>
                    </template>
                </div>
            </article>
        </div>
    </section>
</template>

<style scoped>
.cal-year {
    --heat: var(--blue);
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
}

.cal-year__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
}

.cal-year__totals {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    margin: 0;
    color: var(--gray);
    font-size: 13px;
}

.cal-year__totals strong {
    color: var(--ink);
    font-weight: 600;
}

.cal-year__legend {
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--gray);
    font-size: 12px;
}

.cal-year__note {
    margin: 0;
    color: var(--gray);
    font-size: 13px;
}

.cal-year__months {
    display: grid;
    /* 186 px : un jour fait au moins 24 px de côté (WCAG 2.5.8) */
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 186px), 1fr));
    gap: 20px 24px;
}

.cal-year__month {
    min-width: 0;
}

.cal-year__month-head {
    appearance: none;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0 8px;
    width: 100%;
    margin-bottom: 6px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font: inherit;
    cursor: pointer;
}

.cal-year__month-head:hover .cal-year__month-name {
    text-decoration: underline;
}

.cal-year__month-name {
    font-size: 14px;
    font-weight: 600;
    text-transform: capitalize;
}

.cal-year__month-total {
    color: var(--gray);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
}

.cal-year__grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 3px;
}

.cal-year__weekday {
    color: var(--gray);
    font-size: 11px;
    text-align: center;
}

.cal-year__day {
    appearance: none;
    aspect-ratio: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    border-radius: 4px;
    color: var(--ink);
    font: inherit;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
}

.cal-year__day:focus-visible,
.cal-year__month-head:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 1px;
}

.cal-year__day.is-today {
    box-shadow: inset 0 0 0 2px var(--ink);
    font-weight: 700;
}

.cal-year__swatch {
    width: 12px;
    height: 12px;
    border-radius: 3px;
}

.lv-0 {
    background: var(--soft);
}

.cal-year__day.lv-0.has-items {
    background: color-mix(in srgb, var(--heat) 8%, var(--soft));
}

.lv-1 {
    background: color-mix(in srgb, var(--heat) 22%, var(--bg));
}

.lv-2 {
    background: color-mix(in srgb, var(--heat) 45%, var(--bg));
}

.lv-3 {
    background: color-mix(in srgb, var(--heat) 70%, var(--bg));
}

/* encre foncée dans les deux thèmes : sur ce bleu, le blanc n'est pas lisible */
.lv-4 {
    background: var(--heat);
}

[class*='app-theme--DARK_'] .lv-4 {
    color: var(--on-ink);
}
</style>
