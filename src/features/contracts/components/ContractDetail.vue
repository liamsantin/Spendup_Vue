<script setup lang="ts">
/**
 * Fiche d'un contrat : les trois dates qui comptent, la fiche, les charges liées, les documents (privés à chacun sur un
 * contrat du foyer). Les actions sont dans la page.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import { entityAttachmentSource } from '@/features/attachments/api';
import EntityAttachmentsPanel from '@/features/attachments/components/EntityAttachmentsPanel.vue';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';
import { formatPlannedAmount } from '@/features/recurring-payments/format';
import { recurrenceDetailPath } from '@/features/recurring-payments/paths';
import { deadlineTone, formatCalendarDate, monthlySummaryOf } from '@/features/contracts/format';
import { useContractsStore } from '@/features/contracts/stores/contracts-store';

const props = defineProps<{ contractPublicId: string }>();
const emit = defineEmits<{ 'not-found': [] }>();
const { t, locale } = useI18n();
const store = useContractsStore();
const loading = ref(false);
const localError = ref<string | null>(null);

const contract = computed(() => store.findByPublicId(props.contractPublicId));
const documents = computed(() => entityAttachmentSource('contract', props.contractPublicId));
const date = (value: string | null) => (value ? formatCalendarDate(value, locale.value) : '—');

async function load() {
    loading.value = true;
    localError.value = null;
    try {
        await store.fetchContract(props.contractPublicId, true);
    } catch (e: unknown) {
        if (AppError.fromUnknown(e).status === 404) emit('not-found');
        else localError.value = getErrorMessage(e);
    } finally {
        loading.value = false;
    }
}

watch(() => props.contractPublicId, load, { immediate: true });

const statusLine = computed(() => {
    const c = contract.value;
    if (!c) return null;
    if (c.status !== 'active') return { text: t(`contractsPage.statuses.${c.status}`), tone: null };
    if (c.cancellationEffectiveOn) {
        return {
            text: t('contractsPage.detail.cancelled', { sent: date(c.cancellationSentOn), end: date(c.cancellationEffectiveOn) }),
            tone: null
        };
    }
    const tone = deadlineTone(c);
    return { text: t('contractsPage.statuses.active'), tone };
});

const figures = computed(() => {
    const c = contract.value;
    if (!c) return [];
    const deadlineNote =
        c.cancellationDeadline && c.daysToDeadline !== null
            ? t('contractsPage.detail.inDays', { days: c.daysToDeadline }, c.daysToDeadline)
            : c.noticeValue === null && c.status === 'active' && !c.cancellationEffectiveOn
              ? t('contractsPage.detail.noticeUnknown')
              : null;
    return [
        { id: 'deadline', label: t('contractsPage.detail.figs.deadline'), value: date(c.cancellationDeadline), note: deadlineNote },
        { id: 'end', label: t('contractsPage.detail.figs.nextEnd'), value: date(c.nextPossibleEnd), note: null },
        {
            id: 'term',
            label: t('contractsPage.detail.figs.termEnd'),
            value: c.renewalAuto || c.endDate ? date(c.termEnd) : t('contractsPage.detail.openEnded'),
            note: c.renewalAuto ? t('contractsPage.detail.renews', { n: c.renewalMonths ?? 12 }, c.renewalMonths ?? 12) : null
        }
    ];
});

const facts = computed(() => {
    const c = contract.value;
    if (!c) return [];
    const monthly = monthlySummaryOf(c);
    const money = (amount: number) => formatPlannedAmount(amount, monthly?.currency ?? 'CHF', locale.value);
    const rows = [
        { id: 'type', label: t('contractsPage.form.fields.type'), value: t(`contractsPage.types.${c.type}`) },
        { id: 'tier', label: t('contractsPage.form.fields.tier'), value: c.tierName ?? '—' },
        { id: 'number', label: t('contractsPage.form.fields.contractNumber'), value: c.contractNumber ?? '—' },
        { id: 'start', label: t('contractsPage.form.fields.startDate'), value: date(c.startDate) },
        {
            id: 'notice',
            label: t('contractsPage.form.fields.notice'),
            value:
                c.noticeValue === null
                    ? t('contractsPage.detail.noticeUnknownShort')
                    : t(`contractsPage.noticeAmount.${c.noticeUnit}`, { n: c.noticeValue }, c.noticeValue)
        },
        { id: 'term', label: t('contractsPage.form.fields.noticeTerm'), value: t(`contractsPage.noticeTerms.${c.effectiveNoticeTerm}`) },
        {
            id: 'reminder',
            label: t('contractsPage.form.fields.reminder'),
            value:
                c.reminderDaysBefore === null
                    ? t('contractsPage.form.reminderDefault')
                    : t('contractsPage.detail.reminderDays', { n: c.reminderDaysBefore }, c.reminderDaysBefore)
        },
        {
            id: 'cost',
            label: t(`contractsPage.card.monthly.${monthly?.kind ?? 'cost'}`),
            value: !monthly
                ? '—'
                : monthly.kind === 'netCost' || monthly.kind === 'netIncome'
                  ? `${t('contractsPage.card.perMonth', { amount: money(monthly.amount) })} · ${t('contractsPage.card.breakdown', {
                        cost: money(monthly.cost),
                        income: money(monthly.income)
                    })}`
                  : t('contractsPage.card.perMonth', { amount: money(monthly.amount) })
        }
    ];
    if (c.isFamily) rows.push({ id: 'family', label: t('contractsPage.detail.scope'), value: t('contractsPage.family') });
    return rows;
});
</script>

<template>
    <div class="contract-detail">
        <AppAlert v-if="localError" type="error" class="su-alert" closable @dismiss="localError = null">
            {{ localError }}
            <button type="button" class="su-link contract-detail__retry" @click="load">{{ t('common.retry') }}</button>
        </AppAlert>

        <AppLoading v-if="!contract && loading" />

        <template v-else-if="contract">
            <p v-if="statusLine" class="contract-detail__status" :class="statusLine.tone ? `is-${statusLine.tone}` : null">
                <span class="su-sq" aria-hidden="true" />
                {{ statusLine.text }}
            </p>

            <div class="su-figs contract-detail__figs">
                <div v-for="fig in figures" :key="fig.id" class="su-fig">
                    <p class="su-fig__label">{{ fig.label }}</p>
                    <p class="su-fig__num">{{ fig.value }}</p>
                    <p v-if="fig.note" class="su-fig__note">{{ fig.note }}</p>
                </div>
            </div>

            <div class="contract-detail__sheet">
                <div v-for="fact in facts" :key="fact.id" class="su-kv">
                    <span>{{ fact.label }}</span
                    ><span>{{ fact.value }}</span>
                </div>
            </div>

            <section class="contract-detail__linked">
                <h2 class="contract-detail__title">{{ t('contractsPage.detail.expenses') }}</h2>
                <p v-if="!contract.expenses.length" class="contract-detail__muted">{{ t('contractsPage.detail.noExpenses') }}</p>
                <div v-for="expense in contract.expenses" :key="expense.publicId" class="su-kv">
                    <RouterLink :to="recurrenceDetailPath('expense', expense.publicId)" class="su-link">{{ expense.name }}</RouterLink>
                    <span>
                        {{ formatPlannedAmount(expense.amount, expense.currency, locale) }}
                        <template v-if="expense.endDate">
                            · {{ t('contractsPage.detail.until', { date: date(expense.endDate) }) }}</template
                        >
                    </span>
                </div>
                <div v-for="income in contract.incomes" :key="income.publicId" class="su-kv">
                    <RouterLink :to="recurrenceDetailPath('income', income.publicId)" class="su-link">{{ income.name }}</RouterLink>
                    <span>{{ formatPlannedAmount(income.amount, income.currency, locale) }}</span>
                </div>
            </section>

            <section class="contract-detail__documents" data-test="contract-documents">
                <h2 class="contract-detail__title">{{ t('contractsPage.detail.documents') }}</h2>
                <p v-if="contract.isFamily" class="contract-detail__muted">{{ t('contractsPage.detail.documentsPrivate') }}</p>
                <EntityAttachmentsPanel :source="documents" />
            </section>

            <p v-if="contract.notes" class="contract-detail__notes">{{ contract.notes }}</p>
            <p class="contract-detail__muted">{{ t('contractsPage.detail.disclaimer') }}</p>
        </template>
    </div>
</template>

<style scoped>
.contract-detail {
    display: flex;
    flex-direction: column;
    gap: 32px;
    min-width: 0;
    padding: 8px 0 24px;
}

.contract-detail__figs {
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
}

.contract-detail__figs .su-fig__num {
    font-size: 26px;
    white-space: normal;
}

.contract-detail__sheet {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 64px;
}

.contract-detail__sheet .su-kv:nth-child(-n + 2) {
    border-top: 0;
    padding-top: 0;
}

.contract-detail__status {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    color: var(--gray);
    font-size: 13px;
    font-weight: 700;
    --sq-color: var(--gray);
}

.contract-detail__status.is-warn {
    color: var(--blue-ink);
    --sq-color: var(--blue);
}

.contract-detail__status.is-danger {
    color: var(--danger);
    --sq-color: var(--danger);
}

.contract-detail__title {
    margin: 0 0 12px;
    font-size: 15px;
    font-weight: 700;
}

.contract-detail__muted,
.contract-detail__notes {
    margin: 0;
    color: var(--gray);
    font-size: 13px;
}

.contract-detail__notes {
    color: var(--ink);
    font-size: 14px;
    white-space: pre-line;
}

.contract-detail__retry {
    margin-left: 8px;
    border: 0;
    background: transparent;
    font: inherit;
    cursor: pointer;
}

@media (max-width: 767px) {
    .contract-detail {
        gap: 24px;
        padding: 0 0 16px;
    }

    .contract-detail__sheet {
        grid-template-columns: minmax(0, 1fr);
    }

    .contract-detail__sheet .su-kv:nth-child(2) {
        border-top: 1px solid var(--line);
        padding-top: 12px;
    }

    .contract-detail__figs .su-fig__num {
        font-size: 22px;
    }
}
</style>
