<script setup lang="ts">
/** Une entrée du fil : signe de dette (rappel, déclaration, contestation) ou envoi, avec l’accusé du destinataire. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { AlertTriangleIcon, BellRingingIcon, CashIcon, FileIcon, MailIcon } from 'vue-tabler-icons';
import { formatSharedDebtAmount } from '@/features/shared-debts/format';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';
import { fileSizeParts } from '@/features/files/format';
import { exchangeEntryMessageKey, exchangeStatusKey } from '@/features/exchanges/format';
import { EXCHANGE_ACKS, type ExchangeAck, type ExchangeEntry } from '@/features/exchanges/types';

const props = defineProps<{ entry: ExchangeEntry; personName: string; acting?: boolean }>();
const emit = defineEmits<{
    ack: [value: ExchangeAck | null];
    accept: [];
    refuse: [];
    withdraw: [];
    preview: [];
}>();
const { t, locale } = useI18n();

const icon = computed(() => {
    switch (props.entry.kind) {
        case 'debtReminder':
            return BellRingingIcon;
        case 'repaymentDeclared':
            return CashIcon;
        case 'repaymentContested':
            return AlertTriangleIcon;
        case 'file':
            return FileIcon;
        default:
            return MailIcon;
    }
});

const message = computed(() => {
    const debt = props.entry.debt;
    const amount = debt ? formatSharedDebtAmount(debt.amount, debt.currency, resolveFormatLocale(locale.value)) : '';
    return t(exchangeEntryMessageKey(props.entry), { name: props.personName, amount, label: debt?.label ?? '' });
});

const fileLine = computed(() => {
    const file = props.entry.file;
    if (!file) return null;
    const size = fileSizeParts(file.sizeBytes);
    return `${file.name} · ${file.extension.toUpperCase()} · ${t(`filesPage.size.${size.unit}`, { n: size.n })}`;
});

const statusLabel = computed(() => {
    const key = exchangeStatusKey(props.entry);
    return key ? t(key, { name: props.personName }) : null;
});

const waiting = computed(() => props.entry.status === 'pending' && props.entry.direction === 'sent' && props.entry.canWithdraw);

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
            <p v-if="fileLine" class="exchange-entry__file">{{ fileLine }}</p>
            <p v-if="entry.note" class="exchange-entry__note">« {{ entry.note }} »</p>
            <p v-if="statusLabel" class="exchange-entry__status">{{ statusLabel }}</p>
            <p v-else-if="waiting" class="exchange-entry__status">{{ t('exchanges.status.waiting', { name: personName }) }}</p>
            <div v-if="entry.canAccept || entry.canWithdraw" class="exchange-entry__acks">
                <template v-if="entry.canAccept">
                    <button
                        v-if="entry.kind === 'file'"
                        type="button"
                        class="su-btn su-btn--ghost"
                        :disabled="acting"
                        @click="emit('preview')"
                    >
                        {{ t('exchanges.actions.preview') }}
                    </button>
                    <button type="button" class="su-btn su-btn--ink" :disabled="acting" @click="emit('accept')">
                        {{ t('exchanges.actions.accept') }}
                    </button>
                    <button type="button" class="su-btn su-btn--ghost" :disabled="acting" @click="emit('refuse')">
                        {{ t('exchanges.actions.refuse') }}
                    </button>
                </template>
                <button v-if="entry.canWithdraw" type="button" class="su-btn su-btn--ghost" :disabled="acting" @click="emit('withdraw')">
                    {{ t('exchanges.actions.withdraw') }}
                </button>
            </div>
            <RouterLink v-if="entry.copiedRefPublicId && entry.kind === 'file'" class="exchange-entry__link" to="/app/gestion/files">
                {{ t('exchanges.actions.openFiles') }}
            </RouterLink>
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

.exchange-entry__file {
    margin: 4px 0 0;
    font-weight: 600;
    overflow-wrap: anywhere;
}

.exchange-entry__note {
    margin: 4px 0 0;
    font-style: italic;
    white-space: pre-line;
    overflow-wrap: anywhere;
}

.exchange-entry__status {
    margin: 4px 0 0;
    font-size: 0.85rem;
}

.exchange-entry__link {
    display: inline-block;
    margin-top: 6px;
    font-size: 0.85rem;
}

.exchange-entry__ack.is-active {
    font-weight: 700;
}
</style>
