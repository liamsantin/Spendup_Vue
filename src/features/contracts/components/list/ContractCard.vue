<script setup lang="ts">
/** Bloc d'un contrat : l'urgence en tête (dernier jour pour résilier), puis prochaine fin, préavis et coût lié. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatPlannedAmount } from '@/features/recurring-payments/format';
import { deadlineTone, formatCalendarDate, isContractOpen, monthlySummaryOf } from '@/features/contracts/format';
import type { Contract } from '@/features/contracts/types';

const props = defineProps<{ contract: Contract }>();
const emit = defineEmits<{ open: [contract: Contract] }>();
const { t, locale } = useI18n();

const date = (value: string | null) => (value ? formatCalendarDate(value, locale.value) : '—');

const head = computed(() => {
    const c = props.contract;
    if (c.status === 'suspendu') return t('contractsPage.card.suspended');
    if (!isContractOpen(c)) return t(`contractsPage.statuses.${c.status}`);
    if (c.cancellationEffectiveOn) return t('contractsPage.card.endsOn', { date: date(c.cancellationEffectiveOn) });
    if (c.cancellationDeadline && c.daysToDeadline !== null) {
        return t('contractsPage.card.deadline', { date: date(c.cancellationDeadline), days: c.daysToDeadline }, c.daysToDeadline);
    }
    return t('contractsPage.card.noDeadline');
});

const tone = computed(() => (props.contract.cancellationEffectiveOn ? null : deadlineTone(props.contract)));
const sub = computed(() =>
    [t(`contractsPage.types.${props.contract.type}`), props.contract.tierName, props.contract.isFamily ? t('contractsPage.family') : null]
        .filter(Boolean)
        .join(' · ')
);
const notice = computed(() => {
    const c = props.contract;
    if (c.noticeValue === null) return '—';
    return `${t(`contractsPage.noticeAmount.${c.noticeUnit}`, { n: c.noticeValue }, c.noticeValue)} · ${t(`contractsPage.noticeTerms.${c.effectiveNoticeTerm}`)}`;
});
const monthly = computed(() => monthlySummaryOf(props.contract));
const costLabel = computed(() => t(`contractsPage.card.monthly.${monthly.value?.kind ?? 'cost'}`));
const cost = computed(() => {
    const m = monthly.value;
    return m ? t('contractsPage.card.perMonth', { amount: formatPlannedAmount(m.amount, m.currency, locale.value) }) : '—';
});
</script>

<template>
    <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events, vuejs-accessibility/no-static-element-interactions -- carte cliquable à la souris ; au clavier, le bouton du titre -->
    <article class="contract-card" :class="{ 'is-closed': !isContractOpen(contract) }" @click="emit('open', contract)">
        <p class="contract-card__head" :class="tone ? `is-${tone}` : null">
            <span v-if="tone" class="su-sq" aria-hidden="true" />
            {{ head }}
        </p>
        <h3 class="contract-card__name">
            <button type="button" class="su-card-open" @click.stop="emit('open', contract)">{{ contract.name }}</button>
        </h3>
        <p class="contract-card__sub">{{ sub }}</p>
        <div class="su-kv su-kv--strong">
            <span>{{ t('contractsPage.card.nextEnd') }}</span
            ><span>{{ date(contract.nextPossibleEnd) }}</span>
        </div>
        <div class="su-kv">
            <span>{{ t('contractsPage.card.notice') }}</span
            ><span>{{ notice }}</span>
        </div>
        <div class="su-kv">
            <span>{{ costLabel }}</span
            ><span>{{ cost }}</span>
        </div>
    </article>
</template>

<style scoped>
.contract-card {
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

.contract-card:hover,
.contract-card:focus-within {
    border-color: var(--ink);
}

.contract-card .su-card-open:focus-visible {
    outline: none;
}

.contract-card:has(.su-card-open:focus-visible) {
    outline: 2px solid var(--ink);
    outline-offset: 4px;
}

.contract-card.is-closed > :not(.contract-card__head) {
    opacity: 0.55;
}

.contract-card__head {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 24px;
    margin: 0;
    color: var(--gray);
    font-size: 14px;
    --sq-color: var(--gray);
}

.contract-card__head.is-warn {
    color: var(--blue-ink);
    font-weight: 700;
    --sq-color: var(--blue);
}

.contract-card__head.is-danger {
    color: var(--danger);
    font-weight: 700;
    --sq-color: var(--danger);
}

.contract-card__name {
    margin: 6px 0 0;
    font-size: 16px;
    font-weight: 700;
    letter-spacing: -0.025em;
    line-height: 1.25;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.contract-card__sub {
    margin: 2px 0 14px;
    color: var(--gray);
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.contract-card > .su-kv:last-of-type {
    border-bottom: 1px solid var(--line);
}
</style>
