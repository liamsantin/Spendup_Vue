<script setup lang="ts">
/** Une entrée du fil : signe de dette (rappel, déclaration, contestation) ou envoi, avec l’accusé du destinataire. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { AlertTriangleIcon, BellRingingIcon, CashIcon, MailIcon } from 'vue-tabler-icons';
import { formatSharedDebtAmount } from '@/features/shared-debts/format';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';
import { exchangeEntryMessageKey } from '@/features/exchanges/format';
import { EXCHANGE_ACKS, type ExchangeAck, type ExchangeEntry } from '@/features/exchanges/types';

const props = defineProps<{ entry: ExchangeEntry; personName: string; acting?: boolean }>();
const emit = defineEmits<{ ack: [value: ExchangeAck | null] }>();
const { t, locale } = useI18n();

const icon = computed(() => {
    switch (props.entry.kind) {
        case 'debtReminder':
            return BellRingingIcon;
        case 'repaymentDeclared':
            return CashIcon;
        case 'repaymentContested':
            return AlertTriangleIcon;
        default:
            return MailIcon;
    }
});

const message = computed(() => {
    const debt = props.entry.debt;
    const amount = debt ? formatSharedDebtAmount(debt.amount, debt.currency, resolveFormatLocale(locale.value)) : '';
    return t(exchangeEntryMessageKey(props.entry), { name: props.personName, amount, label: debt?.label ?? '' });
});

function formatDate(value: string) {
    return new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function toggle(value: ExchangeAck) {
    emit('ack', props.entry.ack === value ? null : value);
}
</script>

<template>
    <article class="exchange-entry" :class="`exchange-entry--${entry.direction}`" :data-exchange-id="entry.publicId">
        <span class="exchange-entry__icon"><component :is="icon" :size="18" stroke-width="1.6" /></span>
        <div class="exchange-entry__body">
            <p class="exchange-entry__text">{{ message }}</p>
            <p class="exchange-entry__meta">
                <time :datetime="entry.createdAt">{{ formatDate(entry.createdAt) }}</time>
                <span v-if="entry.ack && entry.direction === 'sent'">
                    · {{ t('exchanges.ack.replied', { name: personName, ack: t(`exchanges.ack.values.${entry.ack}`) }) }}
                </span>
            </p>
            <div v-if="entry.canAck" class="exchange-entry__acks" role="group" :aria-label="t('exchanges.ack.label')">
                <button
                    v-for="value in EXCHANGE_ACKS"
                    :key="value"
                    type="button"
                    class="su-btn su-btn--ghost exchange-entry__ack"
                    :class="{ 'is-active': entry.ack === value }"
                    :aria-pressed="entry.ack === value"
                    :disabled="acting"
                    @click="toggle(value)"
                >
                    {{ t(`exchanges.ack.values.${value}`) }}
                </button>
            </div>
            <p v-else-if="entry.ack" class="exchange-entry__meta">
                {{ t('exchanges.ack.mine', { ack: t(`exchanges.ack.values.${entry.ack}`) }) }}
            </p>
        </div>
    </article>
</template>

<style scoped>
.exchange-entry {
    display: flex;
    gap: 12px;
    padding: 12px 16px;
}

.exchange-entry + .exchange-entry {
    border-top: 1px solid var(--line, rgba(0, 0, 0, 0.08));
}

.exchange-entry__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 32px;
    height: 32px;
    border-radius: 8px;
    background: var(--t-blue-bg, rgba(0, 0, 0, 0.05));
    color: var(--t-blue-ink, inherit);
}

.exchange-entry--sent .exchange-entry__icon {
    background: var(--t-gray-bg, rgba(0, 0, 0, 0.05));
    color: var(--t-gray-ink, inherit);
}

.exchange-entry__body {
    min-width: 0;
}

.exchange-entry__text {
    margin: 0;
}

.exchange-entry__meta {
    margin: 2px 0 0;
    font-size: 0.85rem;
    color: var(--t-gray-ink, inherit);
}

.exchange-entry__acks {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 8px;
}

.exchange-entry__ack.is-active {
    font-weight: 700;
}
</style>
