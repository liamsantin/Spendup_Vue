<script setup lang="ts">
/**
 * Champs du formulaire template récurrent. `form` est détenu par le parent.
 */
/* eslint-disable vue/no-mutating-props -- shared reactive form owned by parent */
defineOptions({ name: 'RecurringTemplateForm' });

import { computed, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { PlusIcon, TrashIcon } from 'vue-tabler-icons';
import AppDatePicker from '@/components/shared/date-picker/AppDatePicker.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import CategoryFormModal from '@/features/categories/components/modals/CategoryFormModal.vue';
import type { Category, CategoryType } from '@/features/categories/types';
import { inScope } from '@/features/family/scope';
import PaymentMethodFormModal from '@/features/payment-methods/components/modals/PaymentMethodFormModal.vue';
import { canWritePaymentMethods } from '@/features/payment-methods/rights';
import type { PaymentMethod } from '@/features/payment-methods/types';
import type { RecurringTemplateFormFields } from '@/features/recurring-payments/payload';
import {
    DEDUCTIBLE_INSURANCE_TYPES,
    INSURANCE_TYPES,
    RECURRING_PRICE_CHANGES_MAX,
    RECURRING_EXPENSE_NAME_MAX,
    RECURRING_INCOME_NAME_MAX,
    RECURRING_NOTES_MAX,
    type RecurringExpenseFrequency,
    type RecurringExpenseType,
    type RecurringIncomeFrequency,
    type RecurringIncomeType
} from '@/features/recurring-payments/types';
import TagPicker from '@/features/tags/components/forms/TagPicker.vue';
import TierPicker from '@/features/tiers/components/forms/TierPicker.vue';
import { formatCalendarDate } from '@/features/contracts/format';
import { contractDetailPath } from '@/features/contracts/paths';
import type { Contract } from '@/features/contracts/types';
import AppCheckboxField from '@/components/shared/checkbox/AppCheckboxField.vue';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import GlossaryTip from '@/features/glossary/components/GlossaryTip.vue';
import { INCOME_TYPE_TERMS, INSURANCE_TYPE_TERMS, termFor } from '@/features/glossary/placements';

// Ids des champs : chaque <label> visible est relié à son champ (WCAG 1.3.1, 3.3.2).
const fieldId = useId();

export type RecurringTemplateFormFieldErrors = {
    name?: string | null;
    paymentReference?: string | null;
    expenseType?: string | null;
    incomeType?: string | null;
    expenseFrequency?: string | null;
    incomeFrequency?: string | null;
    plannedAmount?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    accountPublicId?: string | null;
    paymentDay?: string | null;
    notes?: string | null;
    insuranceFranchise?: string | null;
    insuranceGrossPremium?: string | null;
    insurancePremiumSubsidy?: string | null;
    insurancePolicyNumber?: string | null;
    targetAccountPublicId?: string | null;
    priceChanges?: string | null;
};

const props = withDefaults(
    defineProps<{
        form: RecurringTemplateFormFields;
        isEdit: boolean;
        accountItems: { title: string; value: string }[];
        expenseTypeItems: { title: string; value: RecurringExpenseType }[];
        incomeTypeItems: { title: string; value: RecurringIncomeType }[];
        expenseFrequencyItems: { title: string; value: RecurringExpenseFrequency }[];
        incomeFrequencyItems: { title: string; value: RecurringIncomeFrequency }[];
        paymentMethodItems: { title: string; value: string }[];
        categoryItems: { title: string; value: string; indent?: number }[];
        fieldErrors?: RecurringTemplateFormFieldErrors;
        accountLocked?: boolean;
        targetLocked?: boolean;
        archivedHint?: string | null;
        pauseHint?: string | null;
        section?: 'template' | 'classification' | 'all';
        /** Contrat lié à la charge d'assurance (D1) : il porte le numéro de police et les dates, affichés à la place des champs. */
        insuranceContract?: Contract | null;
    }>(),
    {
        fieldErrors: () => ({}),
        accountLocked: false,
        targetLocked: false,
        archivedHint: null,
        pauseHint: null,
        section: 'all',
        insuranceContract: null
    }
);

const { t, locale } = useI18n();
const accountsStore = useAccountsStore();

const isExpense = computed(() => props.form.kind === 'expense');
const nameMax = computed(() => (isExpense.value ? RECURRING_EXPENSE_NAME_MAX : RECURRING_INCOME_NAME_MAX));
const showPaymentDay = computed(() => !isExpense.value && props.form.incomeFrequency !== 'hebdomadaire');
const categoryDefaultType = computed<CategoryType>(() => (isExpense.value ? 'depense' : 'revenu'));
const showTemplate = computed(() => props.section === 'all' || props.section === 'template');
const showClassification = computed(() => props.section === 'all' || props.section === 'classification');

/** Virement permanent : compte crédité parmi les autres comptes de même devise. */
const isTransfer = computed(() => isExpense.value && props.form.expenseType === 'virement');
const targetAccountItems = computed(() => {
    const source = account.value;
    return props.accountItems.filter((item) => {
        if (item.value === props.form.accountPublicId) return false;
        const target = accountsStore.accounts.find((row) => row.publicId === item.value);
        return !source || !target || target.currency === source.currency;
    });
});

function addPriceChange() {
    if (props.form.priceChanges.length >= RECURRING_PRICE_CHANGES_MAX) return;
    props.form.priceChanges.push({ effectiveFrom: '', amount: '' });
}

function onPriceAmountInput(index: number, value: string) {
    const row = props.form.priceChanges[index];
    if (row) row.amount = value.replace(/[^\d.,]/g, '');
}

const categoryCreateOpen = ref(false);
const categoryCreateName = ref('');
const paymentMethodCreateOpen = ref(false);
const paymentMethodCreateLabel = ref('');

const account = computed(() => accountsStore.accounts.find((item) => item.publicId === props.form.accountPublicId) ?? null);
const canCreatePaymentMethod = computed(() => !!account.value && canWritePaymentMethods(account.value));
/** Récurrence du foyer : ses catégories sont complétées par ses responsables. */
const canAddCategory = computed(() => !props.form.family || account.value?.familyCanManage === true);

const startDateModel = computed({
    get: () => props.form.startDate || null,
    set: (value: string | null) => {
        // Une seule échéance : la date de fin suit la date de début.
        if (props.form.startDate && props.form.endDate === props.form.startDate) props.form.endDate = value || null;
        props.form.startDate = value ?? '';
    }
});

/** Une seule échéance (facture) : la date de fin est la date de début. */
const oneOffModel = computed({
    get: () => !!props.form.startDate && props.form.endDate === props.form.startDate,
    set: (value: boolean) => {
        props.form.endDate = value ? props.form.startDate || null : null;
    }
});

const endDateModel = computed({
    get: () => props.form.endDate,
    set: (value: string | null) => {
        props.form.endDate = value;
    }
});

function onAmountInput(value: string) {
    props.form.plannedAmount = value.replace(/[^\d.,]/g, '');
}

function onPaymentDayInput(value: string) {
    props.form.paymentDay = value.replace(/\D/g, '').slice(0, 2);
}

function onCategoryCreated(category: Category) {
    if (inScope(category, props.form.family)) props.form.categoryPublicId = category.publicId;
}

function onPaymentMethodCreated(method: PaymentMethod) {
    if (method.accountPublicId !== props.form.accountPublicId) return;
    props.form.paymentMethodPublicId = method.publicId;
}

watch(
    () => props.form.incomeFrequency,
    (value) => {
        if (value === 'hebdomadaire') props.form.paymentDay = '';
    }
);

/** Fiche d'assurance : seulement pour une charge de type assurance, dans l'onglet principal. */
const showInsurance = computed(() => props.form.kind === 'expense' && props.form.expenseType === 'assurance');

const insuranceTypeItems = computed(() => [
    { title: t('recurrencesPage.form.insurance.typeNone'), value: '' },
    ...INSURANCE_TYPES.map((value) => ({ title: t(`recurrencesPage.insuranceTypes.${value}`), value }))
]);

const insuranceDeductibility = computed(() => {
    const type = props.form.insuranceType;
    if (!type) return t('recurrencesPage.form.insurance.deductibleUnknown');
    return (DEDUCTIBLE_INSURANCE_TYPES as readonly string[]).includes(type)
        ? t('recurrencesPage.form.insurance.deductible')
        : t('recurrencesPage.form.insurance.notDeductible');
});

const insuranceRenewalModel = computed({
    get: () => props.form.insuranceRenewalDate ?? '',
    set: (value: string | null) => {
        props.form.insuranceRenewalDate = value || null;
    }
});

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
    <div class="recurring-form">
        <p v-if="showTemplate && archivedHint" class="text-caption text-warning mb-2">{{ archivedHint }}</p>
        <div v-if="showTemplate" class="recurring-form__row">
            <label class="recurring-form__label" for="rec-form-active">{{ t('recurrencesPage.form.fields.isActive') }}</label>
            <div class="recurring-form__field">
                <AppSwitch id="rec-form-active" v-model="form.isActive" />
                <p v-if="pauseHint && !form.isActive" class="text-caption text-medium-emphasis mb-0 mt-1">{{ pauseHint }}</p>
            </div>
        </div>
        <div v-if="showTemplate" class="recurring-form__row">
            <label class="recurring-form__label" for="rec-form-account">{{ t('recurrencesPage.form.fields.account') }} *</label>
            <div class="recurring-form__field">
                <AppSelect
                    id="rec-form-account"
                    v-model="form.accountPublicId"
                    :items="accountItems"
                    :disabled="accountLocked"
                    :label="t('recurrencesPage.form.fields.account')"
                    hide-details="auto"
                    :error="!!fieldErrors.accountPublicId"
                    :error-messages="fieldErrors.accountPublicId || undefined"
                />
            </div>
        </div>
        <div v-if="showTemplate && isTransfer" class="recurring-form__row">
            <label class="recurring-form__label" for="rec-form-target-account"
                >{{ t('recurrencesPage.form.fields.targetAccount') }} *</label
            >
            <div class="recurring-form__field">
                <AppSelect
                    id="rec-form-target-account"
                    v-model="form.targetAccountPublicId"
                    :items="targetAccountItems"
                    :disabled="targetLocked"
                    :label="t('recurrencesPage.form.fields.targetAccount')"
                    :hint="t('recurrencesPage.form.transferHint')"
                    persistent-hint
                    hide-details="auto"
                    :error="!!fieldErrors.targetAccountPublicId"
                    :error-messages="fieldErrors.targetAccountPublicId || undefined"
                />
            </div>
        </div>
        <div v-if="showTemplate" class="recurring-form__row">
            <label class="recurring-form__label" for="rec-form-name">{{ t('recurrencesPage.form.fields.name') }} *</label>
            <div class="recurring-form__field">
                <AppTextField
                    id="rec-form-name"
                    v-model="form.name"
                    color="primary"
                    variant="outlined"
                    hide-details="auto"
                    :maxlength="nameMax"
                    :error="!!fieldErrors.name"
                    :error-messages="fieldErrors.name || undefined"
                />
            </div>
        </div>
        <div v-if="showTemplate && isExpense" class="recurring-form__row">
            <label class="recurring-form__label" for="rec-form-expense-type">{{ t('recurrencesPage.form.fields.expenseType') }} *</label>
            <div class="recurring-form__field">
                <AppSelect
                    id="rec-form-expense-type"
                    v-model="form.expenseType"
                    :items="expenseTypeItems"
                    :label="t('recurrencesPage.form.fields.expenseType')"
                    hide-details="auto"
                    :error="!!fieldErrors.expenseType"
                    :error-messages="fieldErrors.expenseType || undefined"
                />
            </div>
        </div>
        <div v-if="showTemplate && !isExpense" class="recurring-form__row">
            <div class="su-label-tip">
                <label class="recurring-form__label" for="rec-form-income-type">{{ t('recurrencesPage.form.fields.incomeType') }} *</label>
                <GlossaryTip :term="termFor(INCOME_TYPE_TERMS, form.incomeType)" />
            </div>
            <div class="recurring-form__field">
                <AppSelect
                    id="rec-form-income-type"
                    v-model="form.incomeType"
                    :items="incomeTypeItems"
                    :label="t('recurrencesPage.form.fields.incomeType')"
                    hide-details="auto"
                    :error="!!fieldErrors.incomeType"
                    :error-messages="fieldErrors.incomeType || undefined"
                />
            </div>
        </div>
        <div v-if="showTemplate" class="recurring-form__row">
            <label class="recurring-form__label" for="rec-form-frequency">{{ t('recurrencesPage.form.fields.frequency') }} *</label>
            <div class="recurring-form__field">
                <AppSelect
                    v-if="isExpense"
                    id="rec-form-frequency"
                    v-model="form.expenseFrequency"
                    :items="expenseFrequencyItems"
                    :label="t('recurrencesPage.form.fields.frequency')"
                    hide-details="auto"
                    :error="!!fieldErrors.expenseFrequency"
                    :error-messages="fieldErrors.expenseFrequency || undefined"
                />
                <AppSelect
                    v-else
                    id="rec-form-frequency"
                    v-model="form.incomeFrequency"
                    :items="incomeFrequencyItems"
                    :label="t('recurrencesPage.form.fields.frequency')"
                    hide-details="auto"
                    :error="!!fieldErrors.incomeFrequency"
                    :error-messages="fieldErrors.incomeFrequency || undefined"
                />
            </div>
        </div>
        <div v-if="showTemplate && showPaymentDay" class="recurring-form__row">
            <label class="recurring-form__label" for="rec-form-payment-day">{{ t('recurrencesPage.form.fields.paymentDay') }}</label>
            <div class="recurring-form__field">
                <AppTextField
                    id="rec-form-payment-day"
                    :model-value="form.paymentDay"
                    color="primary"
                    variant="outlined"
                    hide-details="auto"
                    inputmode="numeric"
                    :placeholder="t('recurrencesPage.form.paymentDayPlaceholder')"
                    :error="!!fieldErrors.paymentDay"
                    :error-messages="fieldErrors.paymentDay || undefined"
                    @update:model-value="onPaymentDayInput"
                />
            </div>
        </div>
        <div v-if="showTemplate" class="recurring-form__row">
            <label class="recurring-form__label" for="rec-form-amount">{{ t('recurrencesPage.form.fields.plannedAmount') }} *</label>
            <div class="recurring-form__field">
                <AppTextField
                    id="rec-form-amount"
                    :model-value="form.plannedAmount"
                    color="primary"
                    variant="outlined"
                    hide-details="auto"
                    inputmode="decimal"
                    :error="!!fieldErrors.plannedAmount"
                    :error-messages="fieldErrors.plannedAmount || undefined"
                    @update:model-value="onAmountInput"
                />
            </div>
        </div>
        <div v-if="showTemplate" class="recurring-form__row">
            <label :for="`${fieldId}-start-date`" class="recurring-form__label">{{ t('recurrencesPage.form.fields.startDate') }} *</label>
            <div class="recurring-form__field">
                <AppDatePicker
                    :id="`${fieldId}-start-date`"
                    v-model="startDateModel"
                    :label="t('recurrencesPage.form.fields.startDate')"
                    :error="!!fieldErrors.startDate"
                    :error-messages="fieldErrors.startDate || undefined"
                />
            </div>
        </div>
        <div v-if="showTemplate" class="recurring-form__row">
            <label :for="`${fieldId}-end-date`" class="recurring-form__label">{{ t('recurrencesPage.form.fields.endDate') }}</label>
            <div class="recurring-form__field">
                <AppDatePicker
                    :id="`${fieldId}-end-date`"
                    v-model="endDateModel"
                    clearable
                    :min="form.startDate || undefined"
                    :label="t('recurrencesPage.form.fields.endDate')"
                    :error="!!fieldErrors.endDate"
                    :error-messages="fieldErrors.endDate || undefined"
                />
                <AppCheckboxField
                    v-if="isExpense"
                    v-model="oneOffModel"
                    color="primary"
                    hide-details
                    density="compact"
                    :label="t('recurrencesPage.form.fields.oneOff')"
                    data-test="rec-form-one-off"
                />
            </div>
        </div>
        <div v-if="showTemplate && isExpense && !isEdit && form.paymentReference" class="recurring-form__row">
            <label :for="`${fieldId}-reference`" class="recurring-form__label">{{
                t('recurrencesPage.form.fields.paymentReference')
            }}</label>
            <div class="recurring-form__field">
                <AppTextField
                    :id="`${fieldId}-reference`"
                    v-model="form.paymentReference"
                    color="primary"
                    variant="outlined"
                    hide-details="auto"
                    spellcheck="false"
                    :error="!!fieldErrors.paymentReference"
                    :error-messages="fieldErrors.paymentReference || undefined"
                    data-test="rec-form-reference"
                />
            </div>
        </div>
        <div v-if="showTemplate && isExpense" class="recurring-form__row">
            <span class="recurring-form__label">{{ t('recurrencesPage.form.fields.priceChanges') }}</span>
            <div class="recurring-form__field recurring-form__prices" data-test="rec-form-prices">
                <p class="text-caption text-medium-emphasis mb-0">{{ t('recurrencesPage.form.priceChangesHint') }}</p>
                <div v-for="(row, index) in form.priceChanges" :key="index" class="recurring-form__price">
                    <AppDatePicker
                        v-model="row.effectiveFrom"
                        :min="form.startDate || undefined"
                        :max="form.endDate || undefined"
                        :label="t('recurrencesPage.form.priceFrom')"
                    />
                    <AppTextField
                        :model-value="row.amount"
                        color="primary"
                        variant="outlined"
                        hide-details
                        inputmode="decimal"
                        :label="t('recurrencesPage.form.priceAmount')"
                        @update:model-value="onPriceAmountInput(index, $event)"
                    />
                    <button
                        type="button"
                        class="su-orb su-orb--danger"
                        :aria-label="t('recurrencesPage.form.priceRemove')"
                        @click="form.priceChanges.splice(index, 1)"
                    >
                        <TrashIcon :size="16" stroke-width="1.6" />
                    </button>
                </div>
                <p v-if="fieldErrors.priceChanges" class="text-caption text-error mb-0" role="alert">{{ fieldErrors.priceChanges }}</p>
                <div>
                    <button
                        type="button"
                        class="su-btn su-btn--ghost su-btn--sm"
                        :disabled="form.priceChanges.length >= RECURRING_PRICE_CHANGES_MAX"
                        @click="addPriceChange"
                    >
                        <PlusIcon :size="16" stroke-width="1.6" />
                        {{ t('recurrencesPage.form.priceAdd') }}
                    </button>
                </div>
            </div>
        </div>
        <template v-if="showTemplate && showInsurance">
            <div class="recurring-form__row">
                <div class="su-label-tip">
                    <label class="recurring-form__label" for="rec-form-insurance-type">{{
                        t('recurrencesPage.form.insurance.type')
                    }}</label>
                    <GlossaryTip :term="termFor(INSURANCE_TYPE_TERMS, form.insuranceType)" />
                </div>
                <div class="recurring-form__field">
                    <AppSelect
                        id="rec-form-insurance-type"
                        v-model="form.insuranceType"
                        :items="insuranceTypeItems"
                        :label="t('recurrencesPage.form.insurance.type')"
                        hide-details="auto"
                        :hint="insuranceDeductibility"
                        persistent-hint
                    />
                </div>
            </div>
            <div class="recurring-form__row">
                <label class="recurring-form__label" for="rec-form-insurance-gross">{{
                    t('recurrencesPage.form.insurance.grossPremium')
                }}</label>
                <div class="recurring-form__field">
                    <AppTextField
                        id="rec-form-insurance-gross"
                        v-model="form.insuranceGrossPremium"
                        color="primary"
                        variant="outlined"
                        hide-details="auto"
                        inputmode="decimal"
                        :hint="t('recurrencesPage.form.insurance.perPeriodHint')"
                        :error="!!fieldErrors.insuranceGrossPremium"
                        :error-messages="fieldErrors.insuranceGrossPremium || undefined"
                    />
                </div>
            </div>
            <div class="recurring-form__row">
                <div class="su-label-tip">
                    <label class="recurring-form__label" for="rec-form-insurance-subsidy">{{
                        t('recurrencesPage.form.insurance.premiumSubsidy')
                    }}</label>
                    <GlossaryTip term="premiumReduction" />
                </div>
                <div class="recurring-form__field">
                    <AppTextField
                        id="rec-form-insurance-subsidy"
                        v-model="form.insurancePremiumSubsidy"
                        color="primary"
                        variant="outlined"
                        hide-details="auto"
                        inputmode="decimal"
                        :hint="t('recurrencesPage.form.insurance.subsidyHint')"
                        :error="!!fieldErrors.insurancePremiumSubsidy"
                        :error-messages="fieldErrors.insurancePremiumSubsidy || undefined"
                    />
                </div>
            </div>
            <div class="recurring-form__row">
                <div class="su-label-tip">
                    <label class="recurring-form__label" for="rec-form-insurance-franchise">{{
                        t('recurrencesPage.form.insurance.franchise')
                    }}</label>
                    <GlossaryTip term="franchise" />
                </div>
                <div class="recurring-form__field">
                    <AppTextField
                        id="rec-form-insurance-franchise"
                        v-model="form.insuranceFranchise"
                        color="primary"
                        variant="outlined"
                        hide-details="auto"
                        inputmode="decimal"
                        :error="!!fieldErrors.insuranceFranchise"
                        :error-messages="fieldErrors.insuranceFranchise || undefined"
                    />
                </div>
            </div>
            <div v-if="insuranceContract" class="recurring-form__row" data-test="insurance-contract">
                <span class="recurring-form__label">{{ t('recurrencesPage.form.insurance.contract') }}</span>
                <div class="recurring-form__field recurring-form__contract">
                    <RouterLink :to="contractDetailPath(insuranceContract.publicId)" class="su-link">{{
                        insuranceContract.name
                    }}</RouterLink>
                    <span v-if="insuranceContract.contractNumber"
                        >{{ t('recurrencesPage.form.insurance.policyNumber') }} : {{ insuranceContract.contractNumber }}</span
                    >
                    <span v-if="insuranceContract.termEnd"
                        >{{ t('recurrencesPage.form.insurance.renewalDate') }} :
                        {{ formatCalendarDate(insuranceContract.termEnd, locale) }}</span
                    >
                    <span class="recurring-form__contract-hint">{{ t('recurrencesPage.form.insurance.contractHint') }}</span>
                </div>
            </div>
            <div v-if="!insuranceContract" class="recurring-form__row">
                <label class="recurring-form__label" for="rec-form-insurance-policy">{{
                    t('recurrencesPage.form.insurance.policyNumber')
                }}</label>
                <div class="recurring-form__field">
                    <AppTextField
                        id="rec-form-insurance-policy"
                        v-model="form.insurancePolicyNumber"
                        color="primary"
                        variant="outlined"
                        hide-details="auto"
                        maxlength="100"
                        :error="!!fieldErrors.insurancePolicyNumber"
                        :error-messages="fieldErrors.insurancePolicyNumber || undefined"
                    />
                </div>
            </div>
            <div v-if="!insuranceContract" class="recurring-form__row">
                <label :for="`${fieldId}-renewal-date`" class="recurring-form__label">{{
                    t('recurrencesPage.form.insurance.renewalDate')
                }}</label>
                <div class="recurring-form__field">
                    <AppDatePicker
                        :id="`${fieldId}-renewal-date`"
                        v-model="insuranceRenewalModel"
                        clearable
                        :label="t('recurrencesPage.form.insurance.renewalDate')"
                    />
                </div>
            </div>
        </template>
        <div v-if="showClassification" class="recurring-form__row">
            <label :for="`${fieldId}-payment-method`" class="recurring-form__label">{{
                t('recurrencesPage.form.fields.paymentMethod')
            }}</label>
            <div class="recurring-form__field">
                <AppSelect
                    :id="`${fieldId}-payment-method`"
                    v-model="form.paymentMethodPublicId"
                    :items="paymentMethodItems"
                    searchable
                    :label="t('recurrencesPage.form.fields.paymentMethod')"
                    hide-details="auto"
                    :create-label="canCreatePaymentMethod ? t('recurrencesPage.form.createPaymentMethod') : undefined"
                    :create-named-label="
                        canCreatePaymentMethod ? t('transactionsPage.form.paymentMethodCreate', { name: '{name}' }) : undefined
                    "
                    @create="openPaymentMethodCreate"
                />
            </div>
        </div>
        <div v-if="showClassification" class="recurring-form__row">
            <label :for="`${fieldId}-category`" class="recurring-form__label">{{ t('recurrencesPage.form.fields.category') }}</label>
            <div class="recurring-form__field">
                <AppSelect
                    :id="`${fieldId}-category`"
                    v-model="form.categoryPublicId"
                    :items="categoryItems"
                    searchable
                    :label="t('recurrencesPage.form.fields.category')"
                    hide-details="auto"
                    :create-label="canAddCategory ? t('recurrencesPage.form.createCategory') : undefined"
                    :create-named-label="canAddCategory ? t('transactionsPage.form.categoryCreate', { name: '{name}' }) : undefined"
                    @create="openCategoryCreate"
                />
            </div>
        </div>
        <div v-if="showClassification && isExpense" class="recurring-form__row">
            <label :for="`${fieldId}-tags`" class="recurring-form__label">{{ t('recurrencesPage.form.fields.tags') }}</label>
            <div class="recurring-form__field">
                <TagPicker :id="`${fieldId}-tags`" v-model="form.tagPublicIds" />
            </div>
        </div>
        <div v-if="showClassification" class="recurring-form__row">
            <label :for="`${fieldId}-tier`" class="recurring-form__label">{{ t('recurrencesPage.form.fields.tier') }}</label>
            <div class="recurring-form__field">
                <TierPicker
                    :id="`${fieldId}-tier`"
                    v-model="form.tierPublicId"
                    :family="form.family"
                    :label="t('recurrencesPage.form.fields.tier')"
                />
            </div>
        </div>
        <div v-if="showClassification" class="recurring-form__row">
            <label class="recurring-form__label" for="rec-form-notes">{{ t('recurrencesPage.form.fields.notes') }}</label>
            <div class="recurring-form__field">
                <AppTextarea
                    id="rec-form-notes"
                    v-model="form.notes"
                    color="primary"
                    variant="outlined"
                    hide-details="auto"
                    rows="3"
                    :maxlength="RECURRING_NOTES_MAX"
                    :error="!!fieldErrors.notes"
                    :error-messages="fieldErrors.notes || undefined"
                />
            </div>
        </div>

        <CategoryFormModal
            v-if="showClassification"
            v-model="categoryCreateOpen"
            :default-type="categoryDefaultType"
            :default-name="categoryCreateName"
            :default-family="form.family"
            @saved="onCategoryCreated"
        />
        <PaymentMethodFormModal
            v-if="showClassification"
            v-model="paymentMethodCreateOpen"
            :default-account-public-id="form.accountPublicId"
            lock-account
            :default-label="paymentMethodCreateLabel"
            @saved="onPaymentMethodCreated"
        />
    </div>
</template>

<style scoped>
.recurring-form__contract {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 14px;
}

.recurring-form__contract-hint {
    color: var(--gray);
    font-size: 13px;
}

.recurring-form__prices {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.recurring-form__price {
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 4fr) auto;
    gap: 8px;
    align-items: center;
}

@media (max-width: 479px) {
    .recurring-form__price {
        grid-template-columns: minmax(0, 1fr) auto;
    }

    .recurring-form__price > :first-child {
        grid-column: 1 / -1;
    }
}

/* Formulaire de fenêtre modale (maquette 04) : libellé à gauche sur 170 px | champ carré. */
.recurring-form {
    display: flex;
    flex-direction: column;
    gap: 14px;
}

.recurring-form__row {
    display: grid;
    grid-template-columns: 170px minmax(0, 1fr);
    align-items: center;
    gap: 8px 16px;
}

.recurring-form__label {
    color: var(--ink);
    font-size: 14px;
    font-weight: 400;
    line-height: 1.3;
}

.recurring-form__field {
    min-width: 0;
}

/* champ texte : 42 px, carré (bordure et focus gérés par le kit) */
.recurring-form__field :deep(.kit-field) {
    --kit-input-control-height: 42px;
}

.recurring-form__field :deep(.kit-input--density-default .kit-field--variant-outlined) {
    --kit-input-control-height: 42px;
}

.recurring-form__field :deep(.app-text-field input) {
    min-height: 42px;
    padding-top: 0;
    padding-bottom: 0;
}

.recurring-form__field .text-caption {
    color: var(--gray) !important;
    font-size: 13px !important;
}

.recurring-form__field .text-error {
    color: var(--danger) !important;
}

@media (max-width: 599.98px) {
    .recurring-form__row {
        grid-template-columns: minmax(0, 1fr);
        gap: 6px;
    }
}
</style>
