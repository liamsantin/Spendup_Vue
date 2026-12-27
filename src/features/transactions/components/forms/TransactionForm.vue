<script setup lang="ts">
/**
 * Champs du formulaire transaction. `form` est détenu par le parent.
 */
/* eslint-disable vue/no-mutating-props -- shared reactive form owned by parent */
defineOptions({ name: 'TransactionForm' });

import { computed, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import AppDatePicker from '@/components/shared/date-picker/AppDatePicker.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { formatAccountBalance, parseAccountAmount } from '@/features/accounts/format';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import type { Currency } from '@/features/accounts/types';
import CategoryFormModal from '@/features/categories/components/modals/CategoryFormModal.vue';
import type { Category } from '@/features/categories/types';
import { inScope } from '@/features/family/scope';
import { obtainedRate, proposedReceived, useExchangeRate, useExchangeRateText } from '@/features/exchange-rates';
import PaymentMethodFormModal from '@/features/payment-methods/components/modals/PaymentMethodFormModal.vue';
import { canWritePaymentMethods } from '@/features/payment-methods/rights';
import type { PaymentMethod } from '@/features/payment-methods/types';
import TierPicker from '@/features/tiers/components/forms/TierPicker.vue';
import TagPicker from '@/features/tags/components/forms/TagPicker.vue';
import { formatSignedAmountDelta, recurrenceAmountVariance, resolveTransactionAmountDisplay } from '@/features/transactions/format';
import { useUserSettingsStore } from '@/features/user-settings';
import { useTodayYmd } from '@/utils/helpers/today';
import { TRANSACTION_LABEL_MAX, type TransactionType } from '@/features/transactions/types';
import type { TransactionFormFields } from '@/features/transactions/payload';
import { userCurrency } from '@/features/user-settings/display-preferences';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

// Ids des champs : chaque <label> visible est relié à son champ (WCAG 1.3.1, 3.3.2).
const fieldId = useId();

export type TransactionFormFieldErrors = {
    type?: string | null;
    accountPublicId?: string | null;
    counterpartyAccountPublicId?: string | null;
    label?: string | null;
    amount?: string | null;
    counterpartyAmount?: string | null;
    feeAmount?: string | null;
    operationDate?: string | null;
    valueDate?: string | null;
    paymentMethodPublicId?: string | null;
    categoryPublicId?: string | null;
    tierPublicId?: string | null;
    recurrencePublicId?: string | null;
    savingsGoalPublicId?: string | null;
    assetPublicId?: string | null;
};

const props = withDefaults(
    defineProps<{
        form: TransactionFormFields;
        isEdit: boolean;
        accountItems: { title: string; value: string }[];
        counterpartyItems: { title: string; value: string }[];
        typeItems: { title: string; value: TransactionType }[];
        paymentMethodItems: { title: string; value: string }[];
        categoryItems: { title: string; value: string; indent?: number }[];
        recurrenceItems?: { title: string; value: string }[];
        savingsGoalItems?: { title: string; value: string }[];
        assetItems?: { title: string; value: string }[];
        fieldErrors?: TransactionFormFieldErrors;
        archivedHint?: string | null;
        counterpartyHint?: string | null;
        categoryHint?: string | null;
        tierHint?: string | null;
        savingsGoalHint?: string | null;
        assetHint?: string | null;
        tagsHint?: string | null;
        recurrencePlannedAmount?: number | null;
        /** Devises d'un transfert entre deux monnaies ; `null` pour tout le reste. */
        exchange?: { from: string; to: string } | null;
        section?: 'operation' | 'classification' | 'all';
    }>(),
    {
        recurrenceItems: () => [],
        savingsGoalItems: () => [],
        assetItems: () => [],
        fieldErrors: () => ({}),
        archivedHint: null,
        counterpartyHint: null,
        categoryHint: null,
        tierHint: null,
        savingsGoalHint: null,
        assetHint: null,
        tagsHint: null,
        recurrencePlannedAmount: null,
        exchange: null,
        section: 'all'
    }
);

const { t, locale } = useI18n();
const accountsStore = useAccountsStore();

const isTransfer = computed(() => props.form.type === 'transfert');
const showOperation = computed(() => props.section === 'all' || props.section === 'operation');
const showClassification = computed(() => props.section === 'all' || props.section === 'classification');
const showRecurrence = computed(() => showClassification.value && !isTransfer.value);
const userSettings = useUserSettingsStore();
// borne « pas dans le futur » dans le fuseau de l'utilisateur (règle de l'API), recalculée après minuit
const todayUtc = useTodayYmd(() => userSettings.current.timezone);
const hasCounterpartyOptions = computed(() => props.counterpartyItems.length > 0);
const counterpartySelectItems = computed(() =>
    hasCounterpartyOptions.value ? props.counterpartyItems : [{ title: t('transactionsPage.form.noCounterpartyOption'), value: '' }]
);

const categoryCreateOpen = ref(false);
const categoryCreateName = ref('');
const paymentMethodCreateOpen = ref(false);
const paymentMethodCreateLabel = ref('');

const account = computed(() => accountsStore.accounts.find((item) => item.publicId === props.form.accountPublicId) ?? null);
const canCreatePaymentMethod = computed(() => !!account.value && canWritePaymentMethods(account.value));
/** Compte commun : seuls les catégories et tiers du foyer valent, et seuls ses responsables les complètent. */
const common = computed(() => account.value?.isFamily === true);
const canAddCategory = computed(() => !common.value || account.value?.familyCanManage === true);

/** Devise affichée en suffixe gris du champ montant : celle du compte choisi (CHF par défaut). */
const amountCurrency = computed(() => account.value?.currency ?? userCurrency());

const recurrenceAmountHint = computed(() => {
    if (props.recurrencePlannedAmount == null) return null;
    const actual = parseAccountAmount(props.form.amount);
    const variance = recurrenceAmountVariance(actual, props.recurrencePlannedAmount, props.form.type);
    if (!variance) return null;
    const currency = amountCurrency.value;
    return {
        tone: variance.tone,
        text: t('transactionsPage.form.recurrenceAmountVariance', {
            delta: formatSignedAmountDelta(variance.delta, currency, locale.value),
            planned: resolveTransactionAmountDisplay(variance.planned, currency, locale.value).text
        })
    };
});

/** Cours de référence du jour de l'opération : il propose un montant reçu, le relevé de la banque fait foi. */
const { rate: referenceRate } = useExchangeRate(() => {
    const pair = showOperation.value ? props.exchange : null;
    const date = props.form.operationDate;
    return pair && date && date <= todayUtc.value ? { ...pair, date } : null;
});
const { quote, origin } = useExchangeRateText();

const debitedAmount = computed(() => parseAccountAmount(props.form.amount));
const receivedAmount = computed(() => parseAccountAmount(props.form.counterpartyAmount));
const feeAmount = computed(() => parseAccountAmount(props.form.feeAmount));

/** « 1 CHF = 1.0745 EUR (cours du 18 déc. 2026 · Source : BCE) » */
const referenceText = computed(() => {
    const rate = referenceRate.value;
    if (!rate || !props.exchange) return null;
    return `${quote(props.exchange.from, props.exchange.to, rate.rate)} (${origin(rate.rateDate, rate.source)})`;
});

/** Montant reçu proposé tant que le champ est vide. */
const receivedProposal = computed(() =>
    props.form.counterpartyAmount?.trim() ? null : proposedReceived(debitedAmount.value, feeAmount.value, referenceRate.value)
);

const receivedProposalText = computed(() => {
    if (receivedProposal.value == null || !props.exchange) return null;
    return t('transactionsPage.form.exchange.proposal', {
        amount: formatAccountBalance(receivedProposal.value, props.exchange.to as Currency, locale.value, { reveal: true }),
        reference: referenceText.value
    });
});

/** Taux de la banque, une fois les deux montants saisis. */
const obtainedText = computed(() => {
    const rate = obtainedRate(debitedAmount.value, feeAmount.value, receivedAmount.value);
    if (rate == null || !props.exchange) return null;
    const obtained = t('transactionsPage.form.exchange.obtained', { quote: quote(props.exchange.from, props.exchange.to, rate) });
    return referenceText.value
        ? `${obtained} ${t('transactionsPage.form.exchange.reference', { reference: referenceText.value })}`
        : obtained;
});

function applyReceivedProposal() {
    if (receivedProposal.value != null) props.form.counterpartyAmount = receivedProposal.value.toFixed(2);
}

const operationDateModel = computed({
    get: () => props.form.operationDate || null,
    set: (value: string | null) => {
        props.form.operationDate = value ?? '';
    }
});

const valueDateModel = computed({
    get: () => props.form.valueDate,
    set: (value: string | null) => {
        props.form.valueDate = value;
    }
});

function onAmountInput(value: string, field: 'amount' | 'counterpartyAmount' | 'feeAmount' = 'amount') {
    props.form[field] = value.replace(/[^\d.,]/g, '');
}

function onCategoryCreated(category: Category) {
    if (inScope(category, common.value)) props.form.categoryPublicId = category.publicId;
}

function onPaymentMethodCreated(method: PaymentMethod) {
    if (method.accountPublicId !== props.form.accountPublicId) return;
    props.form.paymentMethodPublicId = method.publicId;
}

function openCategoryCreate(name: string) {
    categoryCreateName.value = name;
    categoryCreateOpen.value = true;
}

function openPaymentMethodCreate(name: string) {
    paymentMethodCreateLabel.value = name;
    paymentMethodCreateOpen.value = true;
}
</script>

<template>
    <div class="transaction-form">
        <p v-if="showOperation && archivedHint" class="tx-form__hint is-warn">{{ archivedHint }}</p>
        <div v-if="showOperation" class="tx-form__row">
            <label class="tx-form__label" for="tx-form-type">
                {{ t('transactionsPage.form.fields.type') }}
                <span class="tx-form__req" aria-hidden="true">*</span>
            </label>
            <div class="tx-form__field">
                <AppSelect
                    id="tx-form-type"
                    v-model="form.type"
                    :items="typeItems"
                    :disabled="isEdit"
                    :label="t('transactionsPage.form.fields.type')"
                    hide-details="auto"
                    :error="!!fieldErrors.type"
                    :error-messages="fieldErrors.type || undefined"
                />
            </div>
        </div>
        <div v-if="showOperation" class="tx-form__row">
            <label class="tx-form__label" for="tx-form-account">
                {{ isTransfer ? t('transactionsPage.form.fields.sourceAccount') : t('transactionsPage.form.fields.account') }}
                <span class="tx-form__req" aria-hidden="true">*</span>
            </label>
            <div class="tx-form__field">
                <AppSelect
                    id="tx-form-account"
                    v-model="form.accountPublicId"
                    :items="accountItems"
                    :disabled="isEdit"
                    :label="t('transactionsPage.form.fields.account')"
                    hide-details="auto"
                    :error="!!fieldErrors.accountPublicId"
                    :error-messages="fieldErrors.accountPublicId || undefined"
                />
            </div>
        </div>
        <div v-if="showOperation && isTransfer" class="tx-form__row">
            <label class="tx-form__label" for="tx-form-counterparty">
                {{ t('transactionsPage.form.fields.counterpartyAccount') }}
                <span class="tx-form__req" aria-hidden="true">*</span>
            </label>
            <div class="tx-form__field">
                <AppSelect
                    id="tx-form-counterparty"
                    v-model="form.counterpartyAccountPublicId"
                    :items="counterpartySelectItems"
                    :disabled="isEdit || !hasCounterpartyOptions"
                    :label="t('transactionsPage.form.fields.counterpartyAccount')"
                    hide-details="auto"
                    :error="!!fieldErrors.counterpartyAccountPublicId || !!counterpartyHint"
                    :error-messages="fieldErrors.counterpartyAccountPublicId || counterpartyHint || undefined"
                />
            </div>
        </div>
        <div v-if="showOperation" class="tx-form__row">
            <label class="tx-form__label" for="tx-form-label">
                {{ t('transactionsPage.form.fields.label') }}
                <span class="tx-form__req" aria-hidden="true">*</span>
            </label>
            <div class="tx-form__field">
                <AppTextField
                    id="tx-form-label"
                    v-model="form.label"
                    color="primary"
                    variant="outlined"
                    hide-details="auto"
                    :maxlength="TRANSACTION_LABEL_MAX"
                    :error="!!fieldErrors.label"
                    :error-messages="fieldErrors.label || undefined"
                />
            </div>
        </div>
        <div v-if="showOperation" class="tx-form__row">
            <label class="tx-form__label" for="tx-form-amount">
                {{ exchange ? t('transactionsPage.form.exchange.debited') : t('transactionsPage.form.fields.amount') }}
                <span class="tx-form__req" aria-hidden="true">*</span>
            </label>
            <div class="tx-form__field">
                <AppTextField
                    id="tx-form-amount"
                    :model-value="form.amount"
                    color="primary"
                    variant="outlined"
                    hide-details="auto"
                    inputmode="decimal"
                    autocomplete="off"
                    :placeholder="t('transactionsPage.form.amountPlaceholder')"
                    :suffix="amountCurrency"
                    :error="!!fieldErrors.amount"
                    :error-messages="fieldErrors.amount || undefined"
                    @update:model-value="onAmountInput($event)"
                />
                <p v-if="recurrenceAmountHint" class="tx-form__hint" :class="`is-${recurrenceAmountHint.tone}`">
                    {{ recurrenceAmountHint.text }}
                </p>
                <p v-if="exchange" class="tx-form__hint">{{ t('transactionsPage.form.exchange.debitedHint') }}</p>
            </div>
        </div>
        <template v-if="showOperation && exchange">
            <div class="tx-form__row">
                <label class="tx-form__label" for="tx-form-received">
                    {{ t('transactionsPage.form.exchange.received') }}
                    <span class="tx-form__req" aria-hidden="true">*</span>
                </label>
                <div class="tx-form__field">
                    <AppTextField
                        id="tx-form-received"
                        :model-value="form.counterpartyAmount"
                        color="primary"
                        variant="outlined"
                        hide-details="auto"
                        inputmode="decimal"
                        autocomplete="off"
                        :suffix="exchange.to"
                        :error="!!fieldErrors.counterpartyAmount"
                        :error-messages="fieldErrors.counterpartyAmount || undefined"
                        @update:model-value="onAmountInput($event, 'counterpartyAmount')"
                    />
                    <p v-if="receivedProposalText" class="tx-form__hint tx-form__proposal" data-test="tx-exchange-proposal">
                        {{ receivedProposalText }}
                        <button type="button" class="su-btn su-btn--ghost su-btn--sm" @click="applyReceivedProposal">
                            {{ t('transactionsPage.form.exchange.useProposal') }}
                        </button>
                    </p>
                    <p v-else-if="obtainedText" class="tx-form__hint" data-test="tx-exchange-rate">{{ obtainedText }}</p>
                </div>
            </div>
            <div class="tx-form__row">
                <label class="tx-form__label" for="tx-form-fee">{{ t('transactionsPage.form.exchange.fee') }}</label>
                <div class="tx-form__field">
                    <AppTextField
                        id="tx-form-fee"
                        :model-value="form.feeAmount"
                        color="primary"
                        variant="outlined"
                        hide-details="auto"
                        inputmode="decimal"
                        autocomplete="off"
                        :suffix="exchange.from"
                        :error="!!fieldErrors.feeAmount"
                        :error-messages="fieldErrors.feeAmount || undefined"
                        @update:model-value="onAmountInput($event, 'feeAmount')"
                    />
                    <p class="tx-form__hint">{{ t('transactionsPage.form.exchange.feeHint') }}</p>
                </div>
            </div>
        </template>
        <div v-if="showOperation" class="tx-form__row">
            <label :for="`${fieldId}-operation-date`" class="tx-form__label">
                {{ t('transactionsPage.form.fields.operationDate') }}
                <span class="tx-form__req" aria-hidden="true">*</span>
            </label>
            <div class="tx-form__field">
                <AppDatePicker
                    :id="`${fieldId}-operation-date`"
                    v-model="operationDateModel"
                    color="primary"
                    hide-details="auto"
                    :max="todayUtc"
                    :placeholder="t('transactionsPage.form.operationDatePlaceholder')"
                />
                <p v-if="fieldErrors.operationDate" class="tx-form__hint is-error">{{ fieldErrors.operationDate }}</p>
            </div>
        </div>
        <div v-if="showOperation" class="tx-form__row">
            <label :for="`${fieldId}-value-date`" class="tx-form__label">
                {{ t('transactionsPage.form.fields.valueDate') }}
            </label>
            <div class="tx-form__field">
                <AppDatePicker
                    :id="`${fieldId}-value-date`"
                    v-model="valueDateModel"
                    color="primary"
                    hide-details="auto"
                    :min="form.operationDate || undefined"
                    :placeholder="t('transactionsPage.form.valueDatePlaceholder')"
                />
                <p v-if="fieldErrors.valueDate" class="tx-form__hint is-error">{{ fieldErrors.valueDate }}</p>
            </div>
        </div>
        <div v-if="showRecurrence" class="tx-form__row">
            <label class="tx-form__label" for="tx-form-recurrence">
                {{ t('transactionsPage.form.fields.recurrence') }}
            </label>
            <div class="tx-form__field">
                <AppSelect
                    id="tx-form-recurrence"
                    v-model="form.recurrencePublicId"
                    :items="recurrenceItems"
                    :label="t('transactionsPage.form.fields.recurrence')"
                    hide-details="auto"
                    :error="!!fieldErrors.recurrencePublicId"
                    :error-messages="fieldErrors.recurrencePublicId || undefined"
                    searchable
                    :search-placeholder="t('transactionsPage.form.recurrenceSearchPlaceholder')"
                    :no-results-label="t('transactionsPage.form.recurrenceNoResults')"
                />
            </div>
        </div>
        <div v-if="showClassification" class="tx-form__row">
            <label class="tx-form__label" for="tx-form-payment-method">
                {{ t('transactionsPage.form.fields.paymentMethod') }}
            </label>
            <div class="tx-form__field">
                <AppSelect
                    id="tx-form-payment-method"
                    v-model="form.paymentMethodPublicId"
                    :items="paymentMethodItems"
                    :label="t('transactionsPage.form.fields.paymentMethod')"
                    hide-details="auto"
                    :error="!!fieldErrors.paymentMethodPublicId"
                    :error-messages="fieldErrors.paymentMethodPublicId || undefined"
                    searchable
                    :search-placeholder="t('transactionsPage.form.paymentMethodSearchPlaceholder')"
                    :no-results-label="t('transactionsPage.form.paymentMethodNoResults')"
                    :create-label="canCreatePaymentMethod ? t('transactionsPage.form.paymentMethodCreateNew') : undefined"
                    :create-named-label="
                        canCreatePaymentMethod ? t('transactionsPage.form.paymentMethodCreate', { name: '{name}' }) : undefined
                    "
                    @create="openPaymentMethodCreate"
                />
            </div>
        </div>
        <div v-if="showClassification" class="tx-form__row">
            <label class="tx-form__label" for="tx-form-category">
                {{ t('transactionsPage.form.fields.category') }}
            </label>
            <div class="tx-form__field">
                <AppSelect
                    id="tx-form-category"
                    v-model="form.categoryPublicId"
                    :items="categoryItems"
                    :label="t('transactionsPage.form.fields.category')"
                    hide-details="auto"
                    :error="!!fieldErrors.categoryPublicId"
                    :error-messages="fieldErrors.categoryPublicId || undefined"
                    :hint="categoryHint || undefined"
                    :persistent-hint="!!categoryHint"
                    searchable
                    :search-placeholder="t('transactionsPage.form.categorySearchPlaceholder')"
                    :no-results-label="t('transactionsPage.form.categoryNoResults')"
                    :create-label="canAddCategory ? t('transactionsPage.form.categoryCreateNew') : undefined"
                    :create-named-label="canAddCategory ? t('transactionsPage.form.categoryCreate', { name: '{name}' }) : undefined"
                    @create="openCategoryCreate"
                />
            </div>
        </div>
        <div v-if="showClassification" class="tx-form__row">
            <label :for="`${fieldId}-tags`" class="tx-form__label">
                {{ t('transactionsPage.form.fields.tags') }}
            </label>
            <div class="tx-form__field">
                <TagPicker :id="`${fieldId}-tags`" v-model="form.tagPublicIds" :hint="tagsHint" />
            </div>
        </div>
        <div v-if="showClassification" class="tx-form__row">
            <label class="tx-form__label" for="tx-form-tier">
                {{ t('transactionsPage.form.fields.tier') }}
            </label>
            <div class="tx-form__field">
                <TierPicker
                    id="tx-form-tier"
                    v-model="form.tierPublicId"
                    :family="common"
                    :label="t('transactionsPage.form.fields.tier')"
                    hide-details="auto"
                    :error="!!fieldErrors.tierPublicId"
                    :error-messages="fieldErrors.tierPublicId || undefined"
                    :hint="tierHint || undefined"
                    :persistent-hint="!!tierHint"
                />
            </div>
        </div>
        <div v-if="showClassification" class="tx-form__row">
            <label class="tx-form__label" for="tx-form-savings-goal">
                {{ t('transactionsPage.form.fields.savingsGoal') }}
            </label>
            <div class="tx-form__field">
                <AppSelect
                    id="tx-form-savings-goal"
                    v-model="form.savingsGoalPublicId"
                    :items="savingsGoalItems"
                    :label="t('transactionsPage.form.fields.savingsGoal')"
                    hide-details="auto"
                    :error="!!fieldErrors.savingsGoalPublicId"
                    :error-messages="fieldErrors.savingsGoalPublicId || undefined"
                    :hint="savingsGoalHint || undefined"
                    :persistent-hint="!!savingsGoalHint"
                    searchable
                    :search-placeholder="t('transactionsPage.form.savingsGoalSearchPlaceholder')"
                    :no-results-label="t('transactionsPage.form.savingsGoalNoResults')"
                />
            </div>
        </div>
        <div v-if="showClassification" class="tx-form__row">
            <label class="tx-form__label" for="tx-form-asset">
                {{ t('transactionsPage.form.fields.asset') }}
            </label>
            <div class="tx-form__field">
                <AppSelect
                    id="tx-form-asset"
                    v-model="form.assetPublicId"
                    :items="assetItems"
                    :label="t('transactionsPage.form.fields.asset')"
                    hide-details="auto"
                    :error="!!fieldErrors.assetPublicId"
                    :error-messages="fieldErrors.assetPublicId || undefined"
                    :hint="assetHint || undefined"
                    :persistent-hint="!!assetHint"
                    searchable
                    :search-placeholder="t('transactionsPage.form.assetSearchPlaceholder')"
                    :no-results-label="t('transactionsPage.form.assetNoResults')"
                />
            </div>
        </div>

        <CategoryFormModal
            v-if="showClassification"
            v-model="categoryCreateOpen"
            :default-type="form.type"
            :default-name="categoryCreateName"
            :default-family="common"
            @saved="onCategoryCreated"
        />
        <PaymentMethodFormModal
            v-if="showClassification"
            v-model="paymentMethodCreateOpen"
            :default-account-public-id="form.accountPublicId"
            :default-label="paymentMethodCreateLabel"
            lock-account
            @saved="onPaymentMethodCreated"
        />
    </div>
</template>

<style scoped>
/* ── lignes libellé (170 px) | champ, sans section en boîte ── */
.transaction-form {
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.tx-form__row {
    display: grid;
    grid-template-columns: 170px minmax(0, 1fr);
    gap: 8px 16px;
    align-items: center;
}

.tx-form__label {
    display: block;
    min-width: 0;
    color: var(--ink);
    font-size: 14px;
    font-weight: 400;
    line-height: 1.35;
}

/* astérisque de champ obligatoire en bleu */
.tx-form__req {
    color: var(--blue-ink);
    margin-left: 2px;
}

.tx-form__field {
    min-width: 0;
}

/* suffixe d'unité (« CHF ») en gris dans le champ */
.tx-form__field :deep(.app-text-field__suffix) {
    color: var(--gray);
    font-size: 13px;
    opacity: 1;
}

.tx-form__hint {
    margin: 6px 0 0;
    color: var(--gray);
    font-size: 12.5px;
    line-height: 1.4;
}

.tx-form__hint.is-error {
    color: var(--danger);
}

/* montant reçu proposé : texte et bouton « Reprendre » sur la même ligne, ou l'un sous l'autre */
.tx-form__proposal {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
}

.tx-form__hint.is-warn,
.tx-form__hint.is-unfavorable {
    color: var(--violet-ink);
}

.tx-form__hint.is-favorable {
    color: var(--blue-ink);
}

@media (max-width: 599.98px) {
    /* mobile : libellé au-dessus du champ */
    .tx-form__row {
        grid-template-columns: minmax(0, 1fr);
        gap: 6px;
    }
}
</style>
