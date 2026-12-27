import { computed, type Component, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/features/auth';
import { formatAccountBalance, sensitiveAmountsHidden } from '@/features/accounts/format';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import type { Currency } from '@/features/accounts/types';
import { resolveCategoryIcon } from '@/features/categories/icons';
import { useCategoriesStore } from '@/features/categories/stores/categories-store';
import { useTiersStore } from '@/features/tiers/stores/tiers-store';
import {
    displayCurrency,
    formatSignedAmountDelta,
    movementForAccount,
    recurrenceAmountVariance,
    resolveTransactionAmountDisplay,
    signedAmountForSens,
    sourceAccountPublicId,
    targetAccountPublicId
} from '@/features/transactions/format';
import { plannedAmountForRecurrenceTransaction } from '@/features/transactions/recurrence-planned';
import { TRANSACTION_TYPE_ICONS, transactionTypeTint } from '@/features/transactions/typeUi';
import type { Transaction } from '@/features/transactions/types';

/** Vrai signe moins (U+2212), jamais le trait d’union. */
export const MINUS_SIGN = '−';

/**
 * Montant signé d’une transaction pour l’affichage : revenu positif, dépense négative,
 * virement neutre (`null`) hors relevé ; sur un relevé de compte, le sens du mouvement fait foi.
 * `null` aussi quand le montant est masqué.
 */
export function signedTransactionAmount(transaction: Transaction, statementAccountPublicId?: string | null): number | null {
    if (statementAccountPublicId) {
        const movement = movementForAccount(transaction, statementAccountPublicId);
        if (movement) return signedAmountForSens(movement.amount, movement.sens);
    }
    const amount = transaction.amount;
    if (amount == null) return null;
    if (transaction.type === 'revenu') return Math.abs(amount);
    if (transaction.type === 'depense') return -Math.abs(amount);
    return null;
}

/**
 * Totaux signés d'une liste, un par devise : des montants de devises différentes ne s'additionnent pas. Vide si aucun
 * montant n'est lisible.
 */
export function signedTotalsByCurrency(
    transactions: readonly Transaction[],
    statementAccountPublicId?: string | null
): [currency: string, total: number][] {
    const totals = new Map<string, number>();
    for (const transaction of transactions) {
        const signed = signedTransactionAmount(transaction, statementAccountPublicId);
        if (signed == null) continue;
        const currency = displayCurrency(transaction, statementAccountPublicId);
        totals.set(currency, (totals.get(currency) ?? 0) + signed);
    }
    return [...totals];
}

/** Préfixe de signe d’un montant signé : « + » bleu, « − » noir, rien pour zéro / neutre. */
export function amountSignOf(value: number | null | undefined): '+' | '−' | '' {
    if (value == null || value === 0) return '';
    return value > 0 ? '+' : MINUS_SIGN;
}

/** Libellés et montants d’une ligne de transaction (liste groupée par jour). */
export function useTransactionRowDisplay(transaction: Ref<Transaction>, statementAccountPublicId: Ref<string | null | undefined>) {
    const { t, locale } = useI18n();
    const auth = useAuthStore();
    const accountsStore = useAccountsStore();
    const categoriesStore = useCategoriesStore();
    const tiersStore = useTiersStore();

    const typeIcon = computed(() => TRANSACTION_TYPE_ICONS[transaction.value.type]);

    const category = computed(() => {
        const id = transaction.value.categoryPublicId;
        return id ? (categoriesStore.findByPublicId(id) ?? null) : null;
    });

    /** Pictogramme du carré : celui de la catégorie si elle en a un, sinon celui du type. */
    const tileIcon = computed<Component>(() => {
        const icon = category.value?.icone;
        return icon ? resolveCategoryIcon(icon) : typeIcon.value;
    });

    /** Teinte du carré : bleu pour revenu / virement, couleur de catégorie pour une dépense, gris sinon. */
    const tileTint = computed<'blue' | 'gray' | 'custom'>(() => {
        const base = transactionTypeTint(transaction.value.type);
        if (base === 'blue') return 'blue';
        return category.value?.color ? 'custom' : 'gray';
    });

    const tileStyle = computed(() => {
        if (tileTint.value !== 'custom' || !category.value?.color) return undefined;
        return { '--tile-color': category.value.color };
    });

    const categoryColor = computed(() => category.value?.color ?? null);

    const statementMovement = computed(() =>
        statementAccountPublicId.value ? movementForAccount(transaction.value, statementAccountPublicId.value) : undefined
    );

    const hidden = computed(() => {
        if (statementAccountPublicId.value && statementMovement.value) return statementMovement.value.amount == null;
        return transaction.value.amount == null;
    });

    const signedAmount = computed(() => signedTransactionAmount(transaction.value, statementAccountPublicId.value));

    /** Montant absolu formaté (le signe est porté par `amountSign`). */
    const amountDisplay = computed(() => {
        const currency = displayCurrency(transaction.value, statementAccountPublicId.value);
        if (hidden.value) return resolveTransactionAmountDisplay(null, currency, locale.value);
        const raw = signedAmount.value ?? transaction.value.amount ?? 0;
        return resolveTransactionAmountDisplay(Math.abs(raw), currency, locale.value);
    });

    // Montant masqué (champ caché ou réglage « masquer les montants ») : pas de signe non plus.
    const amountSign = computed(() => (hidden.value || sensitiveAmountsHidden() ? '' : amountSignOf(signedAmount.value)));

    const amountText = computed(() => `${amountSign.value}${amountDisplay.value.text}`);

    const amountTone = computed(() => {
        if (hidden.value) return '';
        if (statementAccountPublicId.value && statementMovement.value) {
            return statementMovement.value.sens === 'debit' ? 'is-debit' : 'is-credit';
        }
        if (transaction.value.type === 'depense') return 'is-debit';
        if (transaction.value.type === 'revenu') return 'is-credit';
        return '';
    });

    const amountVariance = computed(() => {
        if (hidden.value) return null;
        return recurrenceAmountVariance(
            transaction.value.amount,
            plannedAmountForRecurrenceTransaction(transaction.value),
            transaction.value.type
        );
    });

    const plannedAmountLabel = computed(() => {
        const variance = amountVariance.value;
        if (!variance) return '';
        return resolveTransactionAmountDisplay(variance.planned, transaction.value.currency, locale.value).text;
    });

    const deltaAmountLabel = computed(() => {
        const variance = amountVariance.value;
        if (!variance) return '';
        return formatSignedAmountDelta(variance.delta, transaction.value.currency, locale.value);
    });

    function accountName(publicId: string | null): string {
        if (!publicId) return t('transactionsPage.unknownAccount');
        return accountsStore.accounts.find((a) => a.publicId === publicId)?.name ?? t('transactionsPage.unknownAccount');
    }

    /** Jambe absente d'un transfert : celle du compte d'une autre personne (foyer quitté ou dissous, compte rendu ou effacé). */
    function transferAccountName(publicId: string | null): string {
        return publicId ? accountName(publicId) : t('transactionsPage.otherAccount');
    }

    const accountLine = computed(() => {
        if (transaction.value.type === 'transfert') {
            return t('transactionsPage.list.transferLine', {
                from: transferAccountName(sourceAccountPublicId(transaction.value)),
                to: transferAccountName(targetAccountPublicId(transaction.value))
            });
        }
        return accountName(sourceAccountPublicId(transaction.value));
    });

    /**
     * Autre montant d'un transfert entre devises (« reçu 107.45 EUR », ou « débité 105.00 CHF » sur le relevé du compte
     * crédité), puis les frais. `null` sans change ou si un montant est masqué.
     */
    const exchangeLine = computed(() => {
        const { exchange, amount, currency } = transaction.value;
        if (!exchange || amount == null || exchange.counterpartyAmount == null) return null;
        const money = (value: number, code: string) => formatAccountBalance(value, code as Currency, locale.value);
        const parts = [
            statementMovement.value?.sens === 'credit'
                ? t('transactionsPage.list.exchangeDebited', { amount: money(amount, currency) })
                : t('transactionsPage.list.exchangeReceived', {
                      amount: money(exchange.counterpartyAmount, exchange.counterpartyCurrency)
                  })
        ];
        if (exchange.feeAmount) parts.push(t('transactionsPage.list.exchangeFee', { amount: money(exchange.feeAmount, currency) }));
        return parts.join(' · ');
    });

    /** Relevé de compte : opération déjà vue sur un relevé de la banque. */
    const isPointed = computed(() => !!statementMovement.value?.pointed);

    const isMine = computed(() => {
        const mine = auth.user?.userPublicId;
        return !!mine && transaction.value.createdByUserPublicId === mine;
    });

    const authorLabel = computed(() => {
        if (isMine.value) return t('transactionsPage.list.createdByMe');
        const name = transaction.value.createdByDisplayName?.trim();
        return name ? t('transactionsPage.list.createdBy', { name }) : t('transactionsPage.list.createdByUnknown');
    });

    /** Dépense ventilée : la catégorie principale, suivie du nombre d'autres parts (« Courses +1 »). */
    const categoryLabel = computed(() => {
        const name = category.value?.name ?? null;
        const others = (transaction.value.splits?.length ?? 0) - 1;
        return name && others > 0 ? `${name} +${others}` : name;
    });

    /** Contrepartie personnelle : `null` sur un compte partagé ≠ « sans contrepartie », juste « aucune à moi ». */
    const tierLabel = computed(() => {
        const id = transaction.value.tierPublicId;
        if (!id) return null;
        return tiersStore.findByPublicId(id)?.name ?? null;
    });

    return {
        typeIcon,
        tileIcon,
        tileTint,
        tileStyle,
        categoryColor,
        amountDisplay,
        amountSign,
        amountText,
        amountTone,
        amountVariance,
        plannedAmountLabel,
        deltaAmountLabel,
        accountLine,
        exchangeLine,
        isPointed,
        isMine,
        authorLabel,
        categoryLabel,
        tierLabel
    };
}
