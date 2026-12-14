<script setup lang="ts">
/**
 * Carte d'une projection : nom, « 6 mois dès le … », solde de départ → solde final, mini-courbe des fins de mois
 * (décorative : les chiffres sont écrits), alerte si le solde passe sous zéro, mention « terminée » si la fin est passée.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatAccountBalance } from '@/features/accounts/format';
import { formatProjectionDate } from '@/features/projections/format';
import type { ProjectionSummary } from '@/features/projections/types';

const props = defineProps<{ projection: ProjectionSummary }>();
const emit = defineEmits<{ open: [projection: ProjectionSummary] }>();

const { t, locale } = useI18n();

const SPARK_W = 120;
const SPARK_H = 36;

const money = (value: number) => formatAccountBalance(value, props.projection.currency, locale.value);
const date = (value: string) => formatProjectionDate(value, locale.value);

const span = computed(() =>
    t(
        'projections.card.span',
        { n: props.projection.horizonMonths, date: date(props.projection.startDate) },
        props.projection.horizonMonths
    )
);

const spark = computed(() => {
    const values = [props.projection.startBalance, ...props.projection.monthEndBalances];
    if (values.length < 2) return null;
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (min === max) {
        min -= 1;
        max += 1;
    }
    const x = (i: number) => 2 + ((SPARK_W - 4) * i) / (values.length - 1);
    const y = (v: number) => 2 + ((SPARK_H - 4) * (max - v)) / (max - min);
    return {
        path: values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' '),
        zero: min < 0 && max > 0 ? y(0) : null
    };
});

const negative = computed(() => props.projection.firstNegativeDate);
</script>

<template>
    <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events, vuejs-accessibility/no-static-element-interactions -- carte cliquable à la souris ; au clavier, le bouton du titre -->
    <article class="pj-card" :class="{ 'is-past': projection.isPast }" @click="emit('open', projection)">
        <p class="pj-card__head" :class="{ 'is-danger': negative }">
            <span v-if="negative" class="su-sq" aria-hidden="true" />
            <template v-if="negative">{{ t('projections.card.negative', { date: date(negative) }) }}</template>
            <template v-else-if="projection.isPast">{{ t('projections.card.ended', { date: date(projection.endDate) }) }}</template>
            <template v-else>{{ span }}</template>
        </p>
        <h3 class="pj-card__name">
            <button type="button" class="su-card-open" @click.stop="emit('open', projection)">{{ projection.name }}</button>
        </h3>
        <p class="pj-card__sub">
            {{ negative || projection.isPast ? span : t('projections.card.lines', { n: projection.lineCount }, projection.lineCount) }}
        </p>

        <svg v-if="spark" class="pj-card__spark" :viewBox="`0 0 ${SPARK_W} ${SPARK_H}`" preserveAspectRatio="none" aria-hidden="true">
            <line v-if="spark.zero !== null" class="pj-card__spark-zero" x1="0" :x2="SPARK_W" :y1="spark.zero" :y2="spark.zero" />
            <path class="pj-card__spark-line" :d="spark.path" />
        </svg>

        <div class="su-kv">
            <span>{{ t('projections.card.start') }}</span
            ><span>{{ money(projection.startBalance) }}</span>
        </div>
        <div class="su-kv su-kv--strong">
            <span>{{ t('projections.card.final') }}</span
            ><span>{{ money(projection.finalBalance) }}</span>
        </div>
        <div class="su-kv">
            <span>{{ t('projections.card.lowest') }}</span
            ><span :class="{ 'su-neg': projection.lowestBalance < 0 }">{{ money(projection.lowestBalance) }}</span>
        </div>
    </article>
</template>

<style scoped>
.pj-card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 18px 20px 16px;
    border: 1px solid var(--line);
    background: var(--bg);
    color: var(--ink);
    font-size: 14px;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    transition: border-color 0.15s var(--ease);
}

.pj-card:hover,
.pj-card:focus-within {
    border-color: var(--ink);
}

.pj-card .su-card-open:focus-visible {
    outline: none;
}

.pj-card:has(.su-card-open:focus-visible) {
    outline: 2px solid var(--ink);
    outline-offset: 4px;
}

.pj-card.is-past > :not(.pj-card__head) {
    opacity: 0.6;
}

.pj-card__head {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 24px;
    margin: 0;
    color: var(--gray);
    font-size: 14px;
    --sq-color: var(--gray);
}

.pj-card__head.is-danger {
    color: var(--danger);
    font-weight: 700;
    --sq-color: var(--danger);
}

.pj-card__name {
    margin: 6px 0 0;
    font-size: 16px;
    font-weight: 700;
    letter-spacing: -0.025em;
    line-height: 1.25;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.pj-card__sub {
    margin: 2px 0 10px;
    color: var(--gray);
    font-size: 13px;
}

.pj-card__spark {
    display: block;
    width: 100%;
    height: 36px;
    margin-bottom: 10px;
}

.pj-card__spark-line {
    fill: none;
    stroke: var(--blue);
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
    stroke-linejoin: round;
}

.pj-card__spark-zero {
    stroke: var(--gray);
    stroke-width: 1;
    stroke-dasharray: 2 3;
    vector-effect: non-scaling-stroke;
}

.pj-card > .su-kv:last-of-type {
    border-bottom: 1px solid var(--line);
}
</style>
