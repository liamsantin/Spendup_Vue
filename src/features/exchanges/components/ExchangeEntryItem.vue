<script setup lang="ts">
/**
 * Une entrée du fil, en bulle de conversation : à droite ce que j’ai envoyé, à gauche ce que j’ai reçu. La note de
 * l’expéditeur est le texte de la bulle ; l’objet (fiche, modèle, fichier, signal de dette) est la pièce jointe.
 */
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

const props = defineProps<{
    entry: ExchangeEntry;
    personName: string;
    acting?: boolean;
    /** Avatar de la personne, montré à côté des bulles reçues. */
    avatarSrc?: string | null;
    /** Bulle suivante du même côté : l’avatar ne se répète pas. */
    grouped?: boolean;
}>();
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

const isSignal = computed(() => ['debtReminder', 'repaymentDeclared', 'repaymentContested'].includes(props.entry.kind));
const isMine = computed(() => props.entry.direction === 'sent');

function formatTime(value: string) {
    return new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { timeStyle: 'short' }).format(new Date(value));
}

function formatFull(value: string) {
    return new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { dateStyle: 'full', timeStyle: 'short' }).format(new Date(value));
}

function toggle(value: ExchangeAck) {
    emit('ack', props.entry.ack === value ? null : value);
}
</script>

<template>
    <article
        class="bubble-row"
        :class="[`bubble-row--${entry.direction}`, { 'bubble-row--grouped': grouped }]"
        :data-exchange-id="entry.publicId"
    >
        <span v-if="!isMine" class="bubble-row__avatar" aria-hidden="true">
            <img v-if="avatarSrc && !grouped" :src="avatarSrc" width="32" height="32" alt="" />
        </span>
        <div class="bubble-row__stack">
            <div class="bubble" :class="{ 'bubble--signal': isSignal, 'bubble--pending': entry.status === 'pending' }">
                <div class="bubble__card">
                    <p class="bubble__caption">
                        <span class="bubble__icon"><component :is="icon" :size="16" stroke-width="1.7" /></span>
                        <span>{{ message }}</span>
                    </p>
                    <p v-if="fileLine" class="bubble__title">{{ fileLine }}</p>
                    <template v-if="entry.tier">
                        <p class="bubble__title">{{ entry.tier.name }}</p>
                        <dl class="bubble__facts">
                            <template v-for="fact in tierFacts" :key="fact.id">
                                <dt>{{ fact.label }}</dt>
                                <dd>{{ fact.value }}</dd>
                            </template>
                        </dl>
                        <p v-if="entry.tier.notes" class="bubble__pre">{{ entry.tier.notes }}</p>
                        <p v-if="entry.tier.protectedOmitted" class="bubble__hint">{{ t('exchanges.tier.protectedOmitted') }}</p>
                        <p v-if="entry.canAccept && askDuplicate" class="bubble__hint">
                            {{ t('exchanges.tier.nameTaken', { name: entry.tier.name }) }}
                        </p>
                    </template>
                    <template v-if="entry.categoryTemplate">
                        <p class="bubble__title">{{ entry.categoryTemplate.name }}</p>
                        <ul v-if="entry.categoryTemplate.children.length" class="bubble__tags">
                            <li v-for="child in entry.categoryTemplate.children" :key="child.name">{{ child.name }}</li>
                        </ul>
                        <p v-if="entry.canAccept" class="bubble__hint">{{ t('exchanges.categoryTemplate.hint') }}</p>
                    </template>
                    <ul v-if="budgetLines.length" class="bubble__lines">
                        <li v-for="line in budgetLines" :key="line.id">
                            <strong>{{ line.name }}</strong>
                            <span>{{ line.detail }}</span>
                        </li>
                    </ul>
                </div>

                <p v-if="entry.note" class="bubble__note">{{ entry.note }}</p>

                <p v-if="statusLabel" class="bubble__status">{{ statusLabel }}</p>
                <p v-else-if="waiting" class="bubble__status">{{ t('exchanges.status.waiting', { name: personName }) }}</p>

                <div v-if="entry.canAccept || entry.canWithdraw" class="bubble__actions">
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
                    <button
                        v-if="entry.canWithdraw"
                        type="button"
                        class="su-btn su-btn--ghost"
                        :disabled="acting"
                        @click="emit('withdraw')"
                    >
                        {{ t('exchanges.actions.withdraw') }}
                    </button>
                </div>

                <RouterLink v-if="entry.copiedRefPublicId && entry.kind === 'file'" class="bubble__link" to="/app/gestion/files">
                    {{ t('exchanges.actions.openFiles') }}
                </RouterLink>
                <RouterLink
                    v-if="entry.copiedRefPublicId && entry.kind === 'tier'"
                    class="bubble__link"
                    :to="tierDetailPath(entry.copiedRefPublicId)"
                >
                    {{ t('exchanges.actions.openTier') }}
                </RouterLink>
                <RouterLink
                    v-if="entry.copiedRefPublicId && entry.kind === 'categoryTemplate'"
                    class="bubble__link"
                    to="/app/gestion/categories"
                >
                    {{ t('exchanges.actions.openCategories') }}
                </RouterLink>
                <RouterLink
                    v-if="entry.copiedRefPublicId && entry.kind === 'budgetTemplate'"
                    class="bubble__link"
                    :to="budgetDetailPath(entry.copiedRefPublicId)"
                >
                    {{ t('exchanges.actions.openBudgets') }}
                </RouterLink>

                <time class="bubble__time" :datetime="entry.createdAt" :title="formatFull(entry.createdAt)">
                    {{ formatTime(entry.createdAt) }}
                </time>
            </div>

            <p v-if="entry.ack && entry.direction === 'sent'" class="bubble-row__reaction">
                {{ t('exchanges.ack.replied', { name: personName, ack: t(`exchanges.ack.values.${entry.ack}`) }) }}
            </p>
            <div v-if="entry.canAck" class="bubble-row__acks" role="group" :aria-label="t('exchanges.ack.label')">
                <button
                    v-for="value in EXCHANGE_ACKS"
                    :key="value"
                    type="button"
                    class="bubble-row__ack"
                    :class="{ 'is-active': entry.ack === value }"
                    :aria-pressed="entry.ack === value"
                    :disabled="acting"
                    @click="toggle(value)"
                >
                    {{ t(`exchanges.ack.values.${value}`) }}
                </button>
            </div>
            <p v-else-if="entry.ack && entry.direction !== 'sent'" class="bubble-row__reaction">
                {{ t('exchanges.ack.mine', { ack: t(`exchanges.ack.values.${entry.ack}`) }) }}
            </p>
        </div>
    </article>
</template>

<style scoped>
.bubble-row {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    margin-top: 14px;
}

.bubble-row--grouped {
    margin-top: 4px;
}

.bubble-row--sent {
    justify-content: flex-end;
}

.bubble-row__avatar {
    flex: none;
    width: 32px;
    height: 32px;
    align-self: flex-start;
}

.bubble-row__avatar img {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    object-fit: cover;
}

.bubble-row__stack {
    display: flex;
    flex-direction: column;
    min-width: 0;
    max-width: min(78%, 460px);
}

.bubble-row--sent .bubble-row__stack {
    align-items: flex-end;
}

.bubble {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 140px;
    padding: 8px 10px 6px;
    border-radius: 18px;
    background: var(--soft);
    color: var(--ink);
    overflow-wrap: anywhere;
}

.bubble-row--received .bubble {
    border-top-left-radius: 6px;
}

.bubble-row--received.bubble-row--grouped .bubble {
    border-top-left-radius: 18px;
    border-bottom-left-radius: 6px;
}

.bubble-row--sent .bubble {
    border-top-right-radius: 6px;
    background: var(--blue-btn);
    color: #fff;
}

.bubble-row--sent.bubble-row--grouped .bubble {
    border-top-right-radius: 18px;
    border-bottom-right-radius: 6px;
}

/* la pièce jointe : carte claire posée dans la bulle */
.bubble__card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 10px;
    border-radius: 12px;
    background: var(--bg);
    color: var(--ink);
}

.bubble--signal .bubble__card {
    box-shadow: inset 3px 0 0 var(--t-amber-ink, #b45309);
}

.bubble__caption {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: 0;
    font-size: 0.9rem;
}

.bubble__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 26px;
    height: 26px;
    border-radius: 8px;
    background: var(--blue-soft);
    color: var(--blue-ink);
}

.bubble--signal .bubble__icon {
    background: var(--t-amber-bg, rgba(245, 158, 11, 0.12));
    color: var(--t-amber-ink, #b45309);
}

.bubble__title {
    margin: 2px 0 0;
    font-weight: 600;
}

.bubble__facts {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 2px 12px;
    margin: 0;
    font-size: 0.85rem;
}

.bubble__facts dt {
    color: var(--gray);
}

.bubble__facts dd {
    margin: 0;
}

.bubble__tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 2px 0 0;
    padding: 0;
    list-style: none;
}

.bubble__tags li {
    padding: 1px 8px;
    border-radius: 999px;
    background: var(--soft);
    font-size: 0.8rem;
}

.bubble__lines {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 2px 0 0;
    padding: 0;
    list-style: none;
    font-size: 0.85rem;
}

.bubble__lines li {
    display: flex;
    flex-direction: column;
}

.bubble__lines span,
.bubble__hint {
    color: var(--gray);
    font-size: 0.8rem;
}

.bubble__hint,
.bubble__pre {
    margin: 0;
}

.bubble__pre {
    white-space: pre-line;
    font-size: 0.85rem;
}

.bubble__note {
    margin: 0 4px;
    white-space: pre-line;
    line-height: 1.4;
}

.bubble__status {
    margin: 0 4px;
    font-size: 0.8rem;
    opacity: 0.85;
}

.bubble__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 2px 2px 0;
}

.bubble-row--sent .bubble__actions .su-btn {
    color: #fff;
    border-color: rgba(255, 255, 255, 0.5);
}

.bubble__link {
    margin: 0 4px;
    font-size: 0.85rem;
    font-weight: 600;
    color: inherit;
}

.bubble__time {
    align-self: flex-end;
    margin: -2px 2px 0 auto;
    font-size: 0.7rem;
    opacity: 0.7;
}

.bubble-row__reaction {
    margin: 4px 6px 0;
    font-size: 0.78rem;
    color: var(--gray);
}

.bubble-row__acks {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 6px;
}

.bubble-row__ack {
    padding: 3px 10px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--bg);
    color: var(--ink);
    font-size: 0.78rem;
    cursor: pointer;
}

.bubble-row__ack:hover:not(:disabled) {
    border-color: var(--blue);
}

.bubble-row__ack.is-active {
    border-color: var(--blue);
    background: var(--blue-soft);
    color: var(--blue-ink);
    font-weight: 600;
}

.bubble-row__ack:disabled {
    cursor: default;
    opacity: 0.6;
}
</style>
