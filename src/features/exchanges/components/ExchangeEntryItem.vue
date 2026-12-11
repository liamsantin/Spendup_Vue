<script setup lang="ts">
/** Une entrée du fil : signe de dette (rappel, déclaration, contestation) ou envoi, avec l’accusé du destinataire. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import {
    AddressBookIcon,
    AlertTriangleIcon,
    BellRingingIcon,
    CashIcon,
    CategoryIcon,
    FileIcon,
    MailIcon,
    ReportMoneyIcon
} from 'vue-tabler-icons';
import { formatSharedDebtAmount } from '@/features/shared-debts/format';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';
import { fileSizeParts } from '@/features/files/format';
import { tierDetailPath } from '@/features/tiers/paths';
import { budgetDetailPath } from '@/features/budgets/paths';
import { budgetLinePathLabel, exchangeEntryMessageKey, exchangeStatusKey } from '@/features/exchanges/format';
import { EXCHANGE_ACKS, type ExchangeAcceptChoice, type ExchangeAck, type ExchangeEntry } from '@/features/exchanges/types';

const props = defineProps<{ entry: ExchangeEntry; personName: string; acting?: boolean }>();
const emit = defineEmits<{
    ack: [value: ExchangeAck | null];
    accept: [choice?: ExchangeAcceptChoice];
    /** Modèle de budget : ouvrir l’écran de revue avant d’accepter. */
    review: [];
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
        case 'tier':
            return AddressBookIcon;
        case 'categoryTemplate':
            return CategoryIcon;
        case 'budgetTemplate':
            return ReportMoneyIcon;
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

/** Lignes de la fiche tiers reçue ou envoyée : nature, contacts, IBAN, don. */
const tierFacts = computed(() => {
    const tier = props.entry.tier;
    if (!tier) return [];
    const facts: { id: string; label: string; value: string }[] = [
        { id: 'nature', label: t('exchanges.tier.nature'), value: t(`tiersPage.natures.${tier.nature}`) }
    ];
    if (tier.email) facts.push({ id: 'email', label: t('exchanges.tier.email'), value: tier.email });
    if (tier.phone) facts.push({ id: 'phone', label: t('exchanges.tier.phone'), value: tier.phone });
    if (tier.website) facts.push({ id: 'website', label: t('exchanges.tier.website'), value: tier.website });
    if (tier.iban) facts.push({ id: 'iban', label: t('exchanges.tier.iban'), value: tier.iban });
    if (tier.donationEligible) facts.push({ id: 'donation', label: t('exchanges.tier.donation'), value: t('common.yes') });
    return facts;
});

/** Lignes d’un modèle de budget : nom, montant, période, chemin de catégorie. */
const budgetLines = computed(() =>
    (props.entry.budgetLines ?? []).map((line, index) => ({
        id: index,
        name: line.name,
        detail: [
            formatSharedDebtAmount(line.limitAmount, line.currency, resolveFormatLocale(locale.value)),
            t(`budgetsPage.periodes.${line.periode}`),
            line.categoryPath?.length ? budgetLinePathLabel(line.categoryPath) : t('exchanges.budget.global')
        ].join(' · ')
    }))
);

/** Le destinataire a déjà un tiers à ce nom : il choisit entre « Nom (2) » et ne rien créer. */
const askDuplicate = computed(() => props.entry.kind === 'tier' && !!props.entry.tier?.nameTaken);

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
            <div v-if="entry.tier" class="exchange-entry__tier">
                <p class="exchange-entry__file">{{ entry.tier.name }}</p>
                <dl class="exchange-entry__facts">
                    <template v-for="fact in tierFacts" :key="fact.id">
                        <dt>{{ fact.label }}</dt>
                        <dd>{{ fact.value }}</dd>
                    </template>
                </dl>
                <p v-if="entry.tier.notes" class="exchange-entry__tier-notes">{{ entry.tier.notes }}</p>
                <p v-if="entry.tier.protectedOmitted" class="exchange-entry__status">{{ t('exchanges.tier.protectedOmitted') }}</p>
                <p v-if="entry.canAccept && askDuplicate" class="exchange-entry__status">
                    {{ t('exchanges.tier.nameTaken', { name: entry.tier.name }) }}
                </p>
            </div>
            <div v-if="entry.categoryTemplate" class="exchange-entry__tier">
                <p class="exchange-entry__file">{{ entry.categoryTemplate.name }}</p>
                <ul v-if="entry.categoryTemplate.children.length" class="exchange-entry__list">
                    <li v-for="child in entry.categoryTemplate.children" :key="child.name">{{ child.name }}</li>
                </ul>
                <p v-if="entry.canAccept" class="exchange-entry__status">{{ t('exchanges.categoryTemplate.hint') }}</p>
            </div>
            <ul v-if="budgetLines.length" class="exchange-entry__list exchange-entry__list--budgets">
                <li v-for="line in budgetLines" :key="line.id">
                    <strong>{{ line.name }}</strong>
                    <span class="exchange-entry__meta">{{ line.detail }}</span>
                </li>
            </ul>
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
                    <template v-if="askDuplicate">
                        <button
                            type="button"
                            class="su-btn su-btn--ink"
                            :disabled="acting"
                            @click="emit('accept', { onDuplicate: 'rename' })"
                        >
                            {{ t('exchanges.tier.rename') }}
                        </button>
                        <button
                            type="button"
                            class="su-btn su-btn--ghost"
                            :disabled="acting"
                            @click="emit('accept', { onDuplicate: 'skip' })"
                        >
                            {{ t('exchanges.tier.skip') }}
                        </button>
                    </template>
                    <button
                        v-else-if="entry.kind === 'budgetTemplate'"
                        type="button"
                        class="su-btn su-btn--ink"
                        :disabled="acting"
                        data-test="exchange-review"
                        @click="emit('review')"
                    >
                        {{ t('exchanges.budget.review') }}
                    </button>
                    <button v-else type="button" class="su-btn su-btn--ink" :disabled="acting" @click="emit('accept')">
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
            <RouterLink
                v-if="entry.copiedRefPublicId && entry.kind === 'tier'"
                class="exchange-entry__link"
                :to="tierDetailPath(entry.copiedRefPublicId)"
            >
                {{ t('exchanges.actions.openTier') }}
            </RouterLink>
            <RouterLink
                v-if="entry.copiedRefPublicId && entry.kind === 'categoryTemplate'"
                class="exchange-entry__link"
                to="/app/gestion/categories"
            >
                {{ t('exchanges.actions.openCategories') }}
            </RouterLink>
            <RouterLink
                v-if="entry.copiedRefPublicId && entry.kind === 'budgetTemplate'"
                class="exchange-entry__link"
                :to="budgetDetailPath(entry.copiedRefPublicId)"
            >
                {{ t('exchanges.actions.openBudgets') }}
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
            <p v-else-if="entry.ack && entry.direction !== 'sent'" class="exchange-entry__meta">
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

.exchange-entry__facts {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 2px 12px;
    margin: 4px 0 0;
    font-size: 0.9rem;
}

.exchange-entry__facts dt {
    color: var(--t-gray-ink, inherit);
}

.exchange-entry__facts dd {
    margin: 0;
    overflow-wrap: anywhere;
}

.exchange-entry__list {
    margin: 4px 0 0;
    padding-left: 18px;
    font-size: 0.9rem;
}

.exchange-entry__list--budgets li {
    display: flex;
    flex-direction: column;
}

.exchange-entry__tier-notes {
    margin: 4px 0 0;
    white-space: pre-line;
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
