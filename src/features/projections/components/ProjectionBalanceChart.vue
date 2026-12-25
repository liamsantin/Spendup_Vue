<script setup lang="ts">
/**
 * Courbe du solde projeté : départ, puis pour chaque mois son point bas (s'il tombe avant la fin du mois) et son solde de
 * fin de mois. Ligne du zéro quand la courbe s'en approche, point bas de l'horizon marqué. Une seule série : pas de
 * légende. Survol / clavier : un repère vertical se cale sur la fin de mois la plus proche et affiche le détail.
 * Le SVG est tracé en pixels réels (largeur mesurée par `ResizeObserver`) ; tableau des données en alternative.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AppChartData from '@/components/shared/chart/AppChartData.vue';
import { formatAccountBalance } from '@/features/accounts/format';
import type { Currency } from '@/features/accounts/types';
import { formatProjectionDate, formatProjectionMonth } from '@/features/projections/format';
import type { ProjectionResult } from '@/features/projections/types';

const PADDING = { top: 28, right: 16, bottom: 30, left: 16 };
const GRID_LINES = 4;
const MARK_SIZE = 8;

const props = withDefaults(defineProps<{ result: ProjectionResult; currency: Currency; height?: number }>(), { height: 240 });

const { t, locale } = useI18n();

const hostRef = ref<HTMLElement | null>(null);
const width = ref(640);
let observer: ResizeObserver | null = null;

function measure() {
    const next = Math.round(hostRef.value?.clientWidth ?? 0);
    if (next > 0) width.value = next;
}

onMounted(() => {
    measure();
    if (typeof ResizeObserver !== 'undefined' && hostRef.value) {
        observer = new ResizeObserver(() => measure());
        observer.observe(hostRef.value);
    }
});

onBeforeUnmount(() => {
    observer?.disconnect();
    observer = null;
});

const dayMs = 86_400_000;
const dayOf = (ymd: string): number => {
    const [y, m, d] = ymd.split('-').map(Number);
    return Date.UTC(y, m - 1, d) / dayMs;
};

type Point = { date: string; balance: number };

/** Départ, puis point bas et fin de chaque mois (dans l'ordre des dates, sans doublon). */
const series = computed<Point[]>(() => {
    const r = props.result;
    const points: Point[] = [{ date: r.startDate, balance: r.startBalance }];
    for (const month of r.months) {
        const last = points[points.length - 1];
        if (
            month.lowestDate !== month.to &&
            month.lowestDate > last.date &&
            month.lowestBalance < Math.min(last.balance, month.closingBalance)
        ) {
            points.push({ date: month.lowestDate, balance: month.lowestBalance });
        }
        if (month.to > points[points.length - 1].date) points.push({ date: month.to, balance: month.closingBalance });
        else points[points.length - 1] = { date: month.to, balance: month.closingBalance };
    }
    return points;
});

const bounds = computed(() => {
    const values = series.value.map((p) => p.balance);
    let min = Math.min(...values);
    let max = Math.max(...values);
    // Le zéro reste visible quand il est proche (moins d'un tiers de l'écart) ou franchi.
    const span = max - min || Math.abs(max) || 1;
    if (min > 0 && min < span / 3) min = 0;
    if (max < 0) max = 0;
    if (min === max) {
        min -= 1;
        max += 1;
    }
    return { min, max };
});

const plot = computed(() => ({
    left: PADDING.left,
    right: width.value - PADDING.right,
    top: PADDING.top,
    bottom: props.height - PADDING.bottom
}));

const firstDay = computed(() => dayOf(props.result.startDate));
const lastDay = computed(() => Math.max(firstDay.value + 1, dayOf(props.result.endDate)));

function px(date: string): number {
    const { left, right } = plot.value;
    return left + ((right - left) * (dayOf(date) - firstDay.value)) / (lastDay.value - firstDay.value);
}

function py(amount: number): number {
    const { min, max } = bounds.value;
    return plot.value.bottom - ((plot.value.bottom - plot.value.top) * (amount - min)) / (max - min);
}

const linePath = computed(() =>
    series.value.map((p, i) => `${i === 0 ? 'M' : 'L'}${px(p.date).toFixed(1)},${py(p.balance).toFixed(1)}`).join(' ')
);

const zeroY = computed(() => (bounds.value.min <= 0 && bounds.value.max >= 0 ? py(0) : null));

const gridLines = computed(() =>
    Array.from({ length: GRID_LINES }, (_, i) => plot.value.top + ((plot.value.bottom - plot.value.top) * i) / (GRID_LINES - 1))
);

function money(value: number): string {
    return formatAccountBalance(value, props.currency, locale.value);
}

const lowest = computed(() => ({ date: props.result.lowestDate, balance: props.result.lowestBalance }));
const final = computed(() => series.value[series.value.length - 1]);

/** Demi-largeur d’une étiquette de mois (« sept. 2027 »), marge comprise. */
const LABEL_HALF = 32;

/** Étiquettes de mois, sans chevauchement : la deuxième s’efface si elle touche la première, la dernière reste dans le dessin. */
const axisLabels = computed(() => {
    const months = props.result.months;
    const step = Math.max(1, Math.ceil((72 * months.length) / Math.max(1, width.value - 32)));
    return months
        .map((m, i) => ({ m, i }))
        .filter(({ i }) => i % step === 0)
        .filter(({ m }, rank, list) => rank !== 1 || px(m.from) - px(list[0].m.from) >= 3 * LABEL_HALF)
        .map(({ m, i }) => {
            const atEdge = px(m.from) + LABEL_HALF > width.value;
            return {
                key: `${m.year}-${m.month}`,
                x: atEdge ? width.value - 2 : px(m.from),
                text: formatProjectionMonth(m.year, m.month, locale.value),
                anchor: i === 0 ? 'start' : atEdge ? 'end' : 'middle'
            };
        });
});

/* ── survol et clavier ── */
const active = ref<number | null>(null);

function onPointer(event: PointerEvent) {
    const svg = event.currentTarget as SVGElement;
    const x = event.clientX - svg.getBoundingClientRect().left;
    let best = 0;
    let bestGap = Number.POSITIVE_INFINITY;
    props.result.months.forEach((m, i) => {
        const gap = Math.abs(px(m.to) - x);
        if (gap < bestGap) {
            best = i;
            bestGap = gap;
        }
    });
    active.value = best;
}

function onKey(event: KeyboardEvent) {
    const count = props.result.months.length;
    if (!count) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        const delta = event.key === 'ArrowRight' ? 1 : -1;
        active.value = active.value === null ? 0 : Math.min(count - 1, Math.max(0, active.value + delta));
    } else if (event.key === 'Escape') {
        active.value = null;
    }
}

const activeMonth = computed(() => (active.value === null ? null : (props.result.months[active.value] ?? null)));

const tooltipStyle = computed(() => {
    const m = activeMonth.value;
    if (!m) return {};
    const x = px(m.to);
    const alignRight = x > width.value / 2;
    // La bulle tient entre le mois et le bord du graphique : son texte passe à la ligne sur un téléphone.
    const room = `${Math.round((alignRight ? x : width.value - x) - 10)}px`;
    return {
        ...(alignRight ? { right: `${width.value - x + 10}px` } : { left: `${x + 10}px` }),
        top: `${PADDING.top}px`,
        maxWidth: room,
        minWidth: `min(160px, ${room})`
    };
});

/** Résumé lu à la place du dessin (WCAG 1.1.1). */
const summary = computed(() =>
    t('projections.chart.summary', {
        start: money(props.result.startBalance),
        end: money(props.result.finalBalance),
        lowest: money(props.result.lowestBalance),
        date: formatProjectionDate(props.result.lowestDate, locale.value)
    })
);

const dataRows = computed(() =>
    props.result.months.map((m) => [
        formatProjectionMonth(m.year, m.month, locale.value),
        money(m.closingBalance),
        `${money(m.lowestBalance)} (${formatProjectionDate(m.lowestDate, locale.value)})`
    ])
);
</script>

<template>
    <div ref="hostRef" class="pj-chart">
        <!-- eslint-disable-next-line vuejs-accessibility/no-noninteractive-tabindex, vuejs-accessibility/no-static-element-interactions -- graphique parcouru au clavier (flèches), le détail est aussi dans le tableau -->
        <svg
            class="pj-chart__svg"
            :width="width"
            :height="height"
            :viewBox="`0 0 ${width} ${height}`"
            role="img"
            :aria-label="summary"
            tabindex="0"
            @pointermove="onPointer"
            @pointerleave="active = null"
            @keydown="onKey"
            @blur="active = null"
        >
            <line v-for="(y, i) in gridLines" :key="`g-${i}`" class="pj-chart__grid" :x1="plot.left" :x2="plot.right" :y1="y" :y2="y" />
            <line v-if="zeroY !== null" class="pj-chart__zero" :x1="plot.left" :x2="plot.right" :y1="zeroY" :y2="zeroY" />
            <text v-if="zeroY !== null" class="pj-chart__zero-label" :x="plot.left" :y="zeroY - 4">0</text>

            <path class="pj-chart__line" :d="linePath" />

            <line
                v-if="activeMonth"
                class="pj-chart__cross"
                :x1="px(activeMonth.to)"
                :x2="px(activeMonth.to)"
                :y1="plot.top"
                :y2="plot.bottom"
            />
            <circle
                v-if="activeMonth"
                class="pj-chart__hover-dot"
                :cx="px(activeMonth.to)"
                :cy="py(activeMonth.closingBalance)"
                :r="MARK_SIZE / 2"
            />

            <rect
                class="pj-chart__low"
                :class="{ 'is-negative': lowest.balance < 0 }"
                :x="px(lowest.date) - MARK_SIZE / 2"
                :y="py(lowest.balance) - MARK_SIZE / 2"
                :width="MARK_SIZE"
                :height="MARK_SIZE"
            />

            <template v-if="final">
                <rect
                    class="pj-chart__dot"
                    :x="px(final.date) - MARK_SIZE / 2"
                    :y="py(final.balance) - MARK_SIZE / 2"
                    :width="MARK_SIZE"
                    :height="MARK_SIZE"
                />
                <text class="pj-chart__value" :x="px(final.date)" :y="py(final.balance) - 10" text-anchor="end">
                    {{ money(final.balance) }}
                </text>
            </template>

            <text
                v-for="label in axisLabels"
                :key="label.key"
                class="pj-chart__month"
                :x="label.x"
                :y="height - 8"
                :text-anchor="label.anchor"
            >
                {{ label.text }}
            </text>
        </svg>

        <div v-if="activeMonth" class="pj-chart__tip" :style="tooltipStyle" aria-hidden="true">
            <p class="pj-chart__tip-value">{{ money(activeMonth.closingBalance) }}</p>
            <p class="pj-chart__tip-label">
                {{ t('projections.chart.monthEnd', { month: formatProjectionMonth(activeMonth.year, activeMonth.month, locale) }) }}
            </p>
            <p class="pj-chart__tip-label">
                {{
                    t('projections.chart.monthLow', {
                        amount: money(activeMonth.lowestBalance),
                        date: formatProjectionDate(activeMonth.lowestDate, locale)
                    })
                }}
            </p>
        </div>
        <p v-if="activeMonth" class="d-sr-only" aria-live="polite">
            {{ formatProjectionMonth(activeMonth.year, activeMonth.month, locale) }} : {{ money(activeMonth.closingBalance) }}
        </p>

        <p class="pj-chart__note">
            <span class="pj-chart__swatch" :class="{ 'is-negative': lowest.balance < 0 }" aria-hidden="true" />
            {{ t('projections.chart.lowestMark', { amount: money(lowest.balance), date: formatProjectionDate(lowest.date, locale) }) }}
        </p>
        <AppChartData
            :caption="t('projections.chart.label')"
            :columns="[t('projections.table.month'), t('projections.table.closing'), t('projections.table.lowest')]"
            :rows="dataRows"
        />
    </div>
</template>

<style scoped>
.pj-chart {
    position: relative;
    width: 100%;
    min-width: 0;
}

.pj-chart__svg {
    display: block;
    max-width: 100%;
    font-family: var(--font-ui);
    touch-action: pan-y;
}

.pj-chart__svg:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 4px;
}

.pj-chart__grid {
    stroke: var(--line);
    stroke-width: 1;
    stroke-dasharray: 2 4;
}

.pj-chart__zero {
    stroke: var(--gray);
    stroke-width: 1;
}

.pj-chart__zero-label {
    fill: var(--gray);
    font-size: 12px;
}

.pj-chart__line {
    fill: none;
    stroke: var(--blue);
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
}

.pj-chart__cross {
    stroke: var(--gray);
    stroke-width: 1;
}

.pj-chart__hover-dot {
    fill: var(--blue);
    stroke: var(--bg);
    stroke-width: 2;
}

.pj-chart__dot {
    fill: var(--blue);
}

.pj-chart__low {
    fill: var(--bg);
    stroke: var(--ink);
    stroke-width: 2;
}

.pj-chart__low.is-negative {
    stroke: var(--danger);
}

.pj-chart__value {
    fill: var(--ink);
    font-size: 13px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}

.pj-chart__month {
    fill: var(--gray);
    font-size: 12.5px;
}

.pj-chart__tip {
    position: absolute;
    z-index: 1;
    padding: 8px 10px;
    border: 1px solid var(--line);
    background: var(--bg);
    box-shadow: 0 4px 16px rgb(0 0 0 / 8%);
    pointer-events: none;
}

.pj-chart__tip p {
    margin: 0;
}

.pj-chart__tip-value {
    color: var(--ink);
    font-size: 14px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}

.pj-chart__tip-label {
    color: var(--gray);
    font-size: 12.5px;
}

.pj-chart__note {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 6px 0 0;
    color: var(--gray);
    font-size: 12.5px;
}

.pj-chart__swatch {
    display: inline-block;
    width: 8px;
    height: 8px;
    border: 2px solid var(--ink);
}

.pj-chart__swatch.is-negative {
    border-color: var(--danger);
}
</style>
