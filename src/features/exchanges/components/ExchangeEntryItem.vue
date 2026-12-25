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
    ArrowsSplitIcon,
    BellRingingIcon,
    CalculatorIcon,
    CashIcon,
    CategoryIcon,
    FileIcon,
    FileImportIcon,
    FileTextIcon,
    FilterIcon,
    MailIcon,
    RepeatIcon,
    ReportMoneyIcon,
    TagsIcon,
    TargetIcon
} from 'vue-tabler-icons';
import { formatSharedDebtAmount } from '@/features/shared-debts/format';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';
import { fileSizeParts } from '@/features/files/format';
import { tierDetailPath } from '@/features/tiers/paths';
import { budgetDetailPath } from '@/features/budgets/paths';
import { savingsGoalDetailPath } from '@/features/savings-goals/paths';
import { contractDetailPath } from '@/features/contracts/paths';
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
        case 'importTemplate':
            return FileImportIcon;
        case 'categorizationRules':
            return FilterIcon;
        case 'recurringExpense':
            return RepeatIcon;
        case 'expenseShare':
            return ArrowsSplitIcon;
        case 'savingsGoal':
            return TargetIcon;
        case 'tags':
            return TagsIcon;
        case 'toolResult':
            return CalculatorIcon;
        case 'contract':
            return FileTextIcon;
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

function money(amount: number, currency: string) {
    return formatSharedDebtAmount(amount, currency, resolveFormatLocale(locale.value));
}

function shortDate(value: string) {
    return new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { dateStyle: 'medium' }).format(new Date(`${value}T12:00:00`));
}

/** Règles de catégorisation : « coop » → Courses › Alimentation. */
const ruleLines = computed(() =>
    (props.entry.categorizationRules ?? []).map((rule, index) => ({
        id: index,
        name: rule.name,
        detail: `« ${rule.labelContains} » → ${budgetLinePathLabel(rule.categoryPath)}`
    }))
);

/** Charge récurrente : montant, périodicité, prochaine échéance, tiers et catégorie. */
const recurringDetail = computed(() => {
    const r = props.entry.recurringExpense;
    if (!r) return null;
    return [
        `${money(r.plannedAmount, r.currency)} · ${t(`exchanges.recurring.frequencies.${r.frequency}`)}`,
        r.nextDueDate ? t('exchanges.recurring.nextDue', { date: shortDate(r.nextDueDate) }) : null,
        r.tierName,
        r.categoryPath?.length ? budgetLinePathLabel(r.categoryPath) : null
    ].filter((part): part is string => !!part);
});

const shareDetail = computed(() => {
    const s = props.entry.expenseShare;
    if (!s) return null;
    return {
        share: money(s.shareAmount, s.currency),
        total: t('exchanges.expenseShare.total', { amount: money(s.totalAmount, s.currency), date: shortDate(s.date) }),
        due: s.dueDate ? t('exchanges.expenseShare.due', { date: shortDate(s.dueDate) }) : null
    };
});

const goalDetail = computed(() => {
    const g = props.entry.savingsGoal;
    if (!g) return null;
    const target = money(g.targetAmount, g.currency);
    return g.targetDate ? t('exchanges.savingsGoal.targetBy', { amount: target, date: shortDate(g.targetDate) }) : target;
});

/** Modèle de contrat : type et fournisseur, durée et reconduction, préavis. */
const contractDetail = computed(() => {
    const c = props.entry.contract;
    if (!c) return null;
    const notice = c.noticeValue != null ? t(`exchanges.contract.notice.${c.noticeUnit}`, { n: c.noticeValue }) : null;
    return [
        [t(`contractsPage.types.${c.type}`), c.tierName].filter(Boolean).join(' · '),
        [
            c.durationMonths ? t('exchanges.contract.duration', { n: c.durationMonths }) : null,
            c.renewalAuto && c.renewalMonths ? t('exchanges.contract.renewal', { n: c.renewalMonths }) : null
        ]
            .filter(Boolean)
            .join(' · '),
        notice ? (c.noticeTerm ? `${notice} · ${t(`contractsPage.noticeTerms.${c.noticeTerm}`)}` : notice) : null
    ].filter((part): part is string => !!part);
});

/** Lien vers ce que l’acceptation a créé chez moi. */
const copiedLink = computed<{ to: string; label: string } | null>(() => {
    const ref = props.entry.copiedRefPublicId;
    if (!ref) return null;
    switch (props.entry.kind) {
        case 'file':
            return { to: '/app/gestion/files', label: t('exchanges.actions.openFiles') };
        case 'tier':
            return { to: tierDetailPath(ref), label: t('exchanges.actions.openTier') };
        case 'categoryTemplate':
            return { to: '/app/gestion/categories', label: t('exchanges.actions.openCategories') };
        case 'budgetTemplate':
            return { to: budgetDetailPath(ref), label: t('exchanges.actions.openBudgets') };
        case 'importTemplate':
            return { to: '/app/finances/imports/modeles', label: t('exchanges.actions.openImportTemplates') };
        case 'categorizationRules':
            return { to: '/app/gestion/regles', label: t('exchanges.actions.openRules') };
        case 'recurringExpense':
            return { to: `/app/finances/recurrences/charges/${encodeURIComponent(ref)}`, label: t('exchanges.actions.openRecurring') };
        case 'expenseShare':
            return { to: `/app/patrimoine/dettes/amis/${encodeURIComponent(ref)}`, label: t('exchanges.actions.openDebt') };
        case 'savingsGoal':
            return { to: savingsGoalDetailPath(ref), label: t('exchanges.actions.openGoal') };
        case 'tags':
            return { to: '/app/gestion/tags', label: t('exchanges.actions.openTags') };
        case 'contract':
            return { to: contractDetailPath(ref), label: t('exchanges.actions.openContract') };
        default:
            return null;
    }
});

const TOOL_PATHS: Record<string, string> = {
    taxProvision: '/app/planning/provision-impots',
    lamal: '/app/planning/comparateur-lamal',
    repayment: '/app/planning/simulateur-remboursement',
    compoundInterest: '/app/planning/interets-composes',
    aids: '/app/planning/aides',
    retirement: '/app/planning/retraite'
};
/** L’outil, pour refaire le calcul avec ses propres chiffres. */
const toolPath = computed(() => (props.entry.toolResult ? (TOOL_PATHS[props.entry.toolResult.tool] ?? null) : null));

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
                    <template v-if="entry.importTemplate">
                        <p class="bubble__title">{{ entry.importTemplate.name }}</p>
                        <p class="bubble__hint">
                            {{ entry.importTemplate.sourceType.toUpperCase() }}
                            <template v-if="entry.importTemplate.bankName"> · {{ entry.importTemplate.bankName }}</template>
                        </p>
                        <p v-if="entry.canAccept" class="bubble__hint">{{ t('exchanges.importTemplate.hint') }}</p>
                    </template>
                    <ul v-if="ruleLines.length" class="bubble__lines" data-test="exchange-rules">
                        <li v-for="line in ruleLines" :key="line.id">
                            <strong>{{ line.name }}</strong>
                            <span>{{ line.detail }}</span>
                        </li>
                    </ul>
                    <p v-if="ruleLines.length && entry.canAccept" class="bubble__hint">{{ t('exchanges.rules.hint') }}</p>
                    <template v-if="entry.recurringExpense && recurringDetail">
                        <p class="bubble__title">{{ entry.recurringExpense.name }}</p>
                        <p v-for="part in recurringDetail" :key="part" class="bubble__hint">{{ part }}</p>
                    </template>
                    <template v-if="entry.expenseShare && shareDetail">
                        <p class="bubble__title">{{ entry.expenseShare.label }}</p>
                        <p class="bubble__share" data-test="exchange-share">
                            {{ t('exchanges.expenseShare.share', { amount: shareDetail.share }) }}
                        </p>
                        <p class="bubble__hint">{{ shareDetail.total }}</p>
                        <p v-if="shareDetail.due" class="bubble__hint">{{ shareDetail.due }}</p>
                        <p v-if="entry.canAccept" class="bubble__hint">{{ t('exchanges.expenseShare.hint', { name: personName }) }}</p>
                    </template>
                    <template v-if="entry.savingsGoal">
                        <p class="bubble__title">{{ entry.savingsGoal.name }}</p>
                        <p class="bubble__hint">{{ goalDetail }}</p>
                        <p v-if="entry.canAccept" class="bubble__hint">{{ t('exchanges.savingsGoal.hint') }}</p>
                    </template>
                    <template v-if="entry.contract && contractDetail">
                        <p class="bubble__title">{{ entry.contract.name }}</p>
                        <p v-for="part in contractDetail" :key="part" class="bubble__hint">{{ part }}</p>
                        <p v-if="entry.canAccept" class="bubble__hint" data-test="exchange-contract-hint">
                            {{ t('exchanges.contract.hint') }}
                        </p>
                    </template>
                    <ul v-if="entry.tags?.length" class="bubble__tags">
                        <li
                            v-for="tag in entry.tags"
                            :key="tag.name"
                            :style="tag.color ? { boxShadow: `inset 3px 0 0 ${tag.color}` } : undefined"
                        >
                            {{ tag.name }}
                        </li>
                    </ul>
                    <template v-if="entry.toolResult">
                        <p class="bubble__title">{{ entry.toolResult.title }}</p>
                        <dl class="bubble__facts bubble__facts--results" data-test="exchange-tool-results">
                            <template v-for="line in entry.toolResult.results" :key="`r-${line.label}`">
                                <dt>{{ line.label }}</dt>
                                <dd>{{ line.value }}</dd>
                            </template>
                        </dl>
                        <details v-if="entry.toolResult.params.length" class="bubble__params">
                            <summary>{{ t('exchanges.toolResult.params') }}</summary>
                            <dl class="bubble__facts">
                                <template v-for="line in entry.toolResult.params" :key="`p-${line.label}`">
                                    <dt>{{ line.label }}</dt>
                                    <dd>{{ line.value }}</dd>
                                </template>
                            </dl>
                        </details>
                        <RouterLink v-if="toolPath" class="bubble__hint" :to="toolPath">{{ t('exchanges.toolResult.open') }}</RouterLink>
                    </template>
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
                            v-else-if="entry.kind === 'budgetTemplate' || entry.kind === 'recurringExpense'"
                            type="button"
                            class="su-btn su-btn--ink"
                            :disabled="acting"
                            data-test="exchange-review"
                            @click="emit('review')"
                        >
                            {{ entry.kind === 'recurringExpense' ? t('exchanges.recurring.review') : t('exchanges.budget.review') }}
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

                <RouterLink v-if="copiedLink" class="bubble__link" :to="copiedLink.to">{{ copiedLink.label }}</RouterLink>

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
    border-radius: 0;
    background: var(--soft);
    color: var(--ink);
    overflow-wrap: anywhere;
}

.bubble-row--sent .bubble {
    background: var(--blue-btn);
    color: #fff;
}

/* la pièce jointe : carte claire posée dans la bulle */
.bubble__card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 10px;
    border-radius: 0;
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
    border-radius: 0;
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
    grid-template-columns: fit-content(60%) 1fr;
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
    border-radius: 0;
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

.bubble__share {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 700;
}

.bubble__facts--results dd {
    font-weight: 600;
}

.bubble__params summary {
    padding-block: 3px;
    cursor: pointer;
    font-size: 0.8rem;
    color: var(--gray);
}

a.bubble__hint {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    min-height: 24px;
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

/* « Choisir le compte et accepter » tient dans une bulle étroite */
.bubble__actions .su-btn {
    max-width: 100%;
    height: auto;
    line-height: 1.2;
    white-space: normal;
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
    border-radius: 0;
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
