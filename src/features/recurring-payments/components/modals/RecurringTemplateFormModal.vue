<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { FileDescriptionIcon, TagsIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppModalPanelScroll from '@/components/shared/modal/AppModalPanelScroll.vue';
import AppModalTabs from '@/components/shared/modal/AppModalTabs.vue';
import RecurringKindChoice from '@/features/recurring-payments/components/forms/RecurringKindChoice.vue';
import RecurringTypeChoice, { type RecurringTypePick } from '@/features/recurring-payments/components/forms/RecurringTypeChoice.vue';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import { useCategoriesStore } from '@/features/categories/stores/categories-store';
import { categorySelectItems } from '@/features/categories/payload';
import { usePaymentMethodsStore } from '@/features/payment-methods/stores/payment-methods-store';
import FamilyShareSwitch from '@/features/family/components/FamilyShareSwitch.vue';
import RecurringTemplateForm, {
    type RecurringTemplateFormFieldErrors
} from '@/features/recurring-payments/components/forms/RecurringTemplateForm.vue';
import {
    buildCreateExpensePayload,
    buildCreateIncomePayload,
    buildUpdateExpensePayload,
    buildUpdateIncomePayload,
    emptyRecurringForm,
    isExpenseFormDirty,
    priceChangeRows,
    isIncomeFormDirty,
    type RecurringPayloadErrorCode,
    type RecurringTemplateFormFields
} from '@/features/recurring-payments/payload';
import { canWriteRecurringOnAccount } from '@/features/recurring-payments/rights';
import { isDueSettled, isExpenseTemplate, todayLocalYmd } from '@/features/recurring-payments/format';
import { sanitizeTagPublicIds } from '@/features/tags/format';
import { useTagsStore } from '@/features/tags/stores/tags-store';
import { useRecurringPaymentsStore } from '@/features/recurring-payments/stores/recurring-payments-store';
import DocumentReadButton from '@/features/ocr/components/DocumentReadButton.vue';
import DocumentCapture from '@/features/ocr/components/DocumentCapture.vue';
import DocumentDemoSample from '@/features/ocr/components/DocumentDemoSample.vue';
import ReadValueHint from '@/features/ocr/components/ReadValueHint.vue';
import { useDocumentReading } from '@/features/ocr/useDocumentReading';
import { formatIban } from '@/features/ocr/parse/iban';
import { readBill, type BillReading } from '@/features/ocr/readers/bill';
import { readPolicy, type PolicyReading } from '@/features/ocr/readers/insurance-policy';
import { readLease, type LeaseReading } from '@/features/ocr/readers/lease';
import {
    applyBillToForm,
    applyLeaseToForm,
    applyPolicyToForm,
    applyRentChangeToForm,
    matchTier
} from '@/features/recurring-payments/document-reading';
import { emptyTierFormFields } from '@/features/tiers/payload';
import { useTiersStore } from '@/features/tiers/stores/tiers-store';
import { useContractsStore } from '@/features/contracts/stores/contracts-store';
import {
    RECURRING_EXPENSE_FREQUENCIES,
    RECURRING_EXPENSE_SETTLED_DUE_STATUS,
    RECURRING_EXPENSE_TYPES,
    RECURRING_INCOME_FREQUENCIES,
    RECURRING_INCOME_SETTLED_DUE_STATUS,
    RECURRING_INCOME_TYPES,
    type RecurringExpense,
    type RecurringExpenseType,
    type RecurringIncome,
    type RecurringIncomeType,
    type RecurringKind
} from '@/features/recurring-payments/types';

const props = defineProps<{
    modelValue: boolean;
    kind?: RecurringKind | null;
    /** Si défini, la création ouvre le choix de type (ce groupe en premier). */
    typeChoiceFirst?: RecurringKind | null;
    defaultType?: RecurringExpenseType | RecurringIncomeType | null;
    template?: RecurringExpense | RecurringIncome | null;
    defaultAccountPublicId?: string | null;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    saved: [template: RecurringExpense | RecurringIncome];
}>();

const { t, locale } = useI18n();
const tiersStore = useTiersStore();
const contractsStore = useContractsStore();

// --- Lecture d'un document (lot 4) : QR-facture / facture, police pour une assurance, bail ou avis de hausse pour un
// loyer (en modification : avis de hausse seulement, qui ajoute un tarif daté). Sur l'appareil seulement.
type DocumentProposal =
    | { kind: 'bill'; bill: BillReading }
    | { kind: 'policy'; policy: PolicyReading }
    | { kind: 'lease'; lease: LeaseReading };
const fileInput = ref<HTMLInputElement | null>(null);
const documentReading = useDocumentReading<File, DocumentProposal>(async (file, signal) => {
    if (form.expenseType === 'loyer') {
        const lease = await readLease(file, { locale: locale.value, signal });
        if (!lease || (isEdit.value && lease.kind !== 'increase')) return null;
        return { kind: 'lease', lease };
    }
    if (form.expenseType === 'assurance') {
        const policy = await readPolicy(file, { locale: locale.value, signal });
        return policy ? { kind: 'policy', policy } : null;
    }
    const bill = await readBill(file, { locale: locale.value, signal });
    return bill ? { kind: 'bill', bill } : null;
});
const canReadDocument = computed(() => resolvedKind.value === 'expense' && (!isEdit.value || form.expenseType === 'loyer'));
const readLabel = computed(() =>
    form.expenseType === 'loyer'
        ? isEdit.value
            ? t('recurrencesPage.form.read.rentIncrease')
            : t('recurrencesPage.form.read.lease')
        : form.expenseType === 'assurance'
          ? t('recurrencesPage.form.read.policy')
          : t('recurrencesPage.form.read.bill')
);

function pickDocument() {
    fileInput.value?.click();
}

function onDocumentPicked(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) void documentReading.read(file);
}

const documentProposalText = computed(() => {
    const found = documentReading.result.value;
    if (!found) return null;
    const parts: string[] = [];
    const money = (value: number, currency = 'CHF') => `${currency} ${value.toFixed(2)}`;
    if (found.kind === 'bill') {
        const bill = found.bill;
        if (bill.creditorName) parts.push(bill.creditorName);
        if (bill.amount !== null) parts.push(money(bill.amount, bill.currency ?? 'CHF'));
        if (bill.dueDate) parts.push(t('recurrencesPage.form.read.due', { date: bill.dueDate }));
        if (bill.reference) parts.push(t('recurrencesPage.form.read.reference', { reference: bill.reference }));
        if (bill.iban) parts.push(formatIban(bill.iban));
        const source = bill.source === 'qr' ? t('recurrencesPage.form.read.fromQr') : t('recurrencesPage.form.read.fromText');
        return t('recurrencesPage.form.read.found', { values: parts.join(' · '), source });
    }
    if (found.kind === 'lease') {
        const lease = found.lease;
        if (lease.landlord) parts.push(lease.landlord);
        if (lease.rent !== null) parts.push(t('recurrencesPage.form.read.rent', { amount: money(lease.rent) }));
        if (lease.netRent !== null && lease.charges !== null)
            parts.push(t('recurrencesPage.form.read.rentSplit', { net: money(lease.netRent), charges: money(lease.charges) }));
        if (lease.newRent !== null && lease.effectiveFrom)
            parts.push(t('recurrencesPage.form.read.newRent', { amount: money(lease.newRent), date: lease.effectiveFrom }));
        if (lease.startDate && lease.kind === 'lease') parts.push(t('recurrencesPage.form.read.leaseStart', { date: lease.startDate }));
        return t('recurrencesPage.form.read.found', { values: parts.join(' · '), source: t('recurrencesPage.form.read.fromText') });
    }
    const policy = found.policy;
    if (policy.insurer) parts.push(policy.insurer);
    if (policy.policyNumber) parts.push(policy.policyNumber);
    if (policy.premium !== null) parts.push(money(policy.premium));
    if (policy.endDate) parts.push(t('recurrencesPage.form.read.renewal', { date: policy.endDate }));
    if (policy.deductible !== null) parts.push(t('recurrencesPage.form.read.deductible', { amount: policy.deductible.toFixed(2) }));
    return t('recurrencesPage.form.read.found', { values: parts.join(' · '), source: t('recurrencesPage.form.read.fromText') });
});

/** Tiers du créancier ou de l'assureur : retrouvé par IBAN ou nom, sinon créé (avec son IBAN) au clic « Appliquer ». */
async function tierFor(name: string | null, iban: string | null): Promise<string | null> {
    if (!name && !iban) return null;
    const known =
        matchTier(await tiersStore.searchForPicker(name ?? ''), name, iban) ?? matchTier(await tiersStore.searchForPicker(''), name, iban);
    if (known) return known.publicId;
    if (!name) return null;
    const created = await tiersStore.createTier({ ...emptyTierFormFields('company'), name, iban: iban ?? '' });
    return created.publicId;
}

async function applyDocument() {
    const found = documentReading.result.value;
    if (!found) return;
    try {
        if (found.kind === 'bill') {
            applyBillToForm(form, found.bill, await tierFor(found.bill.creditorName, found.bill.iban));
        } else if (found.kind === 'lease') {
            const lease = found.lease;
            if (isEdit.value) {
                if (lease.newRent === null || !lease.effectiveFrom) return;
                if (!applyRentChangeToForm(form, lease.effectiveFrom, lease.newRent)) {
                    localError.message = t('recurrencesPage.form.read.priceChangesFull');
                    return;
                }
            } else {
                applyLeaseToForm(form, lease, await tierFor(lease.landlord, null), {
                    split: (net, charges) =>
                        t('recurrencesPage.form.read.rentSplitNote', { net: net.toFixed(2), charges: charges.toFixed(2) }),
                    notice: (months) => t('recurrencesPage.form.read.noticeNote', { months })
                });
            }
        } else {
            applyPolicyToForm(
                form,
                found.policy,
                await tierFor(found.policy.insurer, null),
                (months) => t('recurrencesPage.form.read.noticeNote', { months }),
                (model) => t('recurrencesPage.form.read.lamalModelNote', { model: t(`recurrencesPage.form.read.lamalModels.${model}`) })
            );
        }
        documentReading.clear();
    } catch (e: unknown) {
        localError.message = getErrorMessage(AppError.fromUnknown(e));
    }
}
const accountsStore = useAccountsStore();
const categoriesStore = useCategoriesStore();
const paymentMethodsStore = usePaymentMethodsStore();
const tagsStore = useTagsStore();
const store = useRecurringPaymentsStore();

const isEdit = ref(false);
const editExpense = ref<RecurringExpense | null>(null);
/** D1 : une charge d'assurance liée à un contrat lit son numéro de police et ses dates sur le contrat. */
const insuranceContract = computed(() => (editExpense.value ? contractsStore.findForExpense(editExpense.value.publicId) : null));
const editIncome = ref<RecurringIncome | null>(null);
const accountLocked = ref(false);
const resolvedKind = ref<RecurringKind>('expense');
const createStep = ref<'kind' | 'type' | 'form'>('form');
const pickingKind = computed(() => !isEdit.value && createStep.value === 'kind');
const pickingType = computed(() => !isEdit.value && createStep.value === 'type');
const pickingStart = computed(() => pickingKind.value || pickingType.value);

const writableAccounts = computed(() =>
    accountsStore.accounts.filter((item) => canWriteRecurringOnAccount(item) && (item.isFamily === true) === (form.family === true))
);
const accountItems = computed(() => {
    const items = writableAccounts.value.map((item) => ({ title: item.name, value: item.publicId }));
    const currentId = form.accountPublicId;
    if (currentId && !items.some((item) => item.value === currentId)) {
        const current = accountsStore.accounts.find((item) => item.publicId === currentId);
        if (current) items.unshift({ title: current.name, value: current.publicId });
    }
    return items;
});

const expenseTypeItems = computed(() =>
    RECURRING_EXPENSE_TYPES.map((value) => ({ title: t(`recurrencesPage.expenseTypes.${value}`), value }))
);
const incomeTypeItems = computed(() =>
    RECURRING_INCOME_TYPES.map((value) => ({ title: t(`recurrencesPage.incomeTypes.${value}`), value }))
);
const expenseFrequencyItems = computed(() =>
    RECURRING_EXPENSE_FREQUENCIES.map((value) => ({ title: t(`recurrencesPage.expenseFrequencies.${value}`), value }))
);
const incomeFrequencyItems = computed(() =>
    RECURRING_INCOME_FREQUENCIES.map((value) => ({ title: t(`recurrencesPage.incomeFrequencies.${value}`), value }))
);

const paymentMethodItems = computed(() => {
    const none = [{ title: t('recurrencesPage.form.noPaymentMethod'), value: '' }];
    return [
        ...none,
        ...paymentMethodsStore.items
            .filter((item) => item.accountPublicId === form.accountPublicId && item.isActive)
            .map((item) => ({ title: item.label, value: item.publicId }))
    ];
});

const categoryItems = computed(() => {
    // un virement permanent crée des virements : catégories de virement (ou mixtes)
    const allowed =
        resolvedKind.value === 'income'
            ? new Set(['revenu', 'mixte'])
            : form.expenseType === 'virement'
              ? new Set(['transfert', 'mixte'])
              : new Set(['depense', 'mixte']);
    const sameScope = (item: { isFamily?: boolean }) => (item.isFamily === true) === (form.family === true);
    const roots = categoriesStore.items.filter((item) => allowed.has(item.type) && sameScope(item));
    const filtered = roots.map((root) => ({
        ...root,
        children: (root.children ?? []).filter((child) => allowed.has(child.type) && sameScope(child))
    }));
    return categorySelectItems(filtered, { noneTitle: t('recurrencesPage.form.noCategory') });
});

const localError = reactive({ message: null as string | null });
const fieldErrors = reactive<RecurringTemplateFormFieldErrors>({});
const form = reactive<RecurringTemplateFormFields>(emptyRecurringForm(props.kind ?? 'expense'));

/** Même hors onglet Classification : le TagPicker n’est pas monté tant que l’onglet est inactif. */
const unsubscribeTagDeleted = tagsStore.subscribeToDeleted((publicId) => {
    if (!form.tagPublicIds.includes(publicId)) return;
    form.tagPublicIds = form.tagPublicIds.filter((id) => id !== publicId);
});

// passer de « virement » à une autre charge (ou l'inverse) change les catégories possibles : une catégorie devenue
// incompatible est retirée, l'API la refuserait
watch(
    () => form.expenseType,
    () => {
        const known = categoriesStore.items.length > 0;
        if (known && form.categoryPublicId && !categoryItems.value.some((item) => item.value === form.categoryPublicId)) {
            form.categoryPublicId = '';
        }
        if (form.expenseType !== 'virement') form.targetAccountPublicId = '';
    }
);

onUnmounted(() => {
    unsubscribeTagDeleted();
});
const activeTab = ref<'template' | 'classification'>('template');

const CLASSIFICATION_FIELDS = new Set(['paymentMethodPublicId', 'categoryPublicId', 'tierPublicId', 'notes']);

const formTabs = computed(() => [
    { value: 'template' as const, label: t('recurrencesPage.form.tabs.template'), icon: FileDescriptionIcon },
    { value: 'classification' as const, label: t('recurrencesPage.form.tabs.classification'), icon: TagsIcon }
]);

const modalTitle = computed(() => {
    if (pickingStart.value) return t('recurrencesPage.form.pickKindTitle');
    if (isEdit.value) {
        return resolvedKind.value === 'expense' ? t('recurrencesPage.form.editExpenseTitle') : t('recurrencesPage.form.editIncomeTitle');
    }
    return resolvedKind.value === 'expense' ? t('recurrencesPage.form.createExpenseTitle') : t('recurrencesPage.form.createIncomeTitle');
});

const modalSubtitle = computed(() =>
    pickingType.value
        ? t('recurrencesPage.form.pickTypeSubtitle')
        : pickingKind.value
          ? t('recurrencesPage.form.pickKindSubtitle')
          : t('recurrencesPage.form.subtitle')
);

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const canSave = computed(() => {
    if (pickingStart.value) return false;
    if (!isEdit.value) return true;
    if (resolvedKind.value === 'expense' && editExpense.value) return isExpenseFormDirty(editExpense.value, form);
    if (resolvedKind.value === 'income' && editIncome.value) return isIncomeFormDirty(editIncome.value, form);
    return true;
});

function payloadErrorText(code: RecurringPayloadErrorCode): string {
    return t(`recurrencesPage.form.errors.${code}`);
}

function applyPayloadErrors(code: RecurringPayloadErrorCode, field?: string) {
    const message = payloadErrorText(code);
    if (field) activeTab.value = CLASSIFICATION_FIELDS.has(field) ? 'classification' : 'template';
    if (field && field in fieldErrors) {
        (fieldErrors as Record<string, string | null>)[field] = message;
        return;
    }
    localError.message = message;
}

function clearFieldErrors() {
    fieldErrors.name = null;
    fieldErrors.expenseType = null;
    fieldErrors.incomeType = null;
    fieldErrors.expenseFrequency = null;
    fieldErrors.incomeFrequency = null;
    fieldErrors.plannedAmount = null;
    fieldErrors.startDate = null;
    fieldErrors.endDate = null;
    fieldErrors.accountPublicId = null;
    fieldErrors.paymentDay = null;
    fieldErrors.notes = null;
    fieldErrors.insuranceFranchise = null;
    fieldErrors.insuranceGrossPremium = null;
    fieldErrors.insurancePremiumSubsidy = null;
    fieldErrors.insurancePolicyNumber = null;
    fieldErrors.targetAccountPublicId = null;
    fieldErrors.priceChanges = null;
}

function fillFromExpense(item: RecurringExpense) {
    Object.assign(form, emptyRecurringForm('expense', item.accountPublicId));
    form.name = item.name;
    form.expenseType = item.expenseType as RecurringTemplateFormFields['expenseType'];
    form.expenseFrequency = item.frequency as RecurringTemplateFormFields['expenseFrequency'];
    form.plannedAmount = String(item.plannedAmount);
    form.startDate = item.startDate;
    form.endDate = item.endDate;
    form.isActive = item.isActive;
    form.paymentMethodPublicId = item.paymentMethodPublicId ?? '';
    form.categoryPublicId = item.categoryPublicId ?? '';
    form.tierPublicId = item.tierPublicId ?? '';
    form.tagPublicIds = sanitizeTagPublicIds(item.tagPublicIds);
    form.notes = item.notes ?? '';
    const insurance = item.insurance;
    form.insuranceType = insurance?.insuranceType ?? '';
    form.insuranceRenewalDate = insurance?.renewalDate ?? null;
    form.insuranceFranchise = insurance?.franchise == null ? '' : String(insurance.franchise);
    form.insuranceGrossPremium = insurance?.grossPremium == null ? '' : String(insurance.grossPremium);
    form.insurancePremiumSubsidy = insurance?.premiumSubsidy == null ? '' : String(insurance.premiumSubsidy);
    form.insurancePolicyNumber = insurance?.policyNumber ?? '';
    form.targetAccountPublicId = item.targetAccountPublicId ?? '';
    form.priceChanges = priceChangeRows(item.priceChanges);
    form.family = item.isFamily === true;
}

function fillFromIncome(item: RecurringIncome) {
    Object.assign(form, emptyRecurringForm('income', item.accountPublicId));
    form.name = item.name;
    form.incomeType = item.incomeType as RecurringTemplateFormFields['incomeType'];
    form.incomeFrequency = item.frequency as RecurringTemplateFormFields['incomeFrequency'];
    form.plannedAmount = String(item.plannedAmount);
    form.startDate = item.startDate;
    form.endDate = item.endDate;
    form.isActive = item.isActive;
    form.paymentMethodPublicId = item.paymentMethodPublicId ?? '';
    form.categoryPublicId = item.categoryPublicId ?? '';
    form.tierPublicId = item.tierPublicId ?? '';
    form.notes = item.notes ?? '';
    form.paymentDay = item.paymentDay == null ? '' : String(item.paymentDay);
    form.family = item.isFamily === true;
}

function setFamilyShared(value: boolean) {
    form.family = value;
    if (!writableAccounts.value.some((item) => item.publicId === form.accountPublicId)) {
        form.accountPublicId = writableAccounts.value[0]?.publicId ?? '';
        form.paymentMethodPublicId = '';
        form.targetAccountPublicId = '';
    }
    if (form.categoryPublicId && !categoryItems.value.some((item) => item.value === form.categoryPublicId)) {
        form.categoryPublicId = '';
    }
}

async function detectAccountLock(kind: RecurringKind, publicId: string) {
    try {
        const dues = await store.loadDues(kind, publicId, {
            status: kind === 'expense' ? RECURRING_EXPENSE_SETTLED_DUE_STATUS : RECURRING_INCOME_SETTLED_DUE_STATUS,
            pageSize: 1
        });
        accountLocked.value = dues.some((due) => isDueSettled(due, kind));
    } catch {
        accountLocked.value = false;
    }
}

function applyCreateDefaults(kind: RecurringKind) {
    resolvedKind.value = kind;
    Object.assign(form, emptyRecurringForm(kind, props.defaultAccountPublicId?.trim() || writableAccounts.value[0]?.publicId || ''));
    form.startDate = todayLocalYmd();
}

function pickKind(kind: RecurringKind) {
    applyCreateDefaults(kind);
    createStep.value = 'type';
    activeTab.value = 'template';
}

function pickType(pick: RecurringTypePick) {
    applyCreateDefaults(pick.kind);
    if (pick.kind === 'expense') form.expenseType = pick.type;
    else form.incomeType = pick.type;
    createStep.value = 'form';
    activeTab.value = 'template';
}

async function resetForm() {
    documentReading.clear();
    localError.message = null;
    clearFieldErrors();
    accountLocked.value = false;
    const expense = editExpense.value;
    const income = editIncome.value;
    if (expense) {
        resolvedKind.value = 'expense';
        createStep.value = 'form';
        fillFromExpense(expense);
        await detectAccountLock('expense', expense.publicId);
        return;
    }
    if (income) {
        resolvedKind.value = 'income';
        createStep.value = 'form';
        fillFromIncome(income);
        await detectAccountLock('income', income.publicId);
        return;
    }
    if (props.kind) {
        applyCreateDefaults(props.kind);
        if (props.defaultType) {
            if (props.kind === 'expense') form.expenseType = props.defaultType as RecurringExpenseType;
            else form.incomeType = props.defaultType as RecurringIncomeType;
            createStep.value = 'form';
            return;
        }
        createStep.value = 'type';
        return;
    }
    if (props.typeChoiceFirst) {
        createStep.value = 'type';
        applyCreateDefaults(props.typeChoiceFirst);
        return;
    }
    createStep.value = 'kind';
    applyCreateDefaults('expense');
}

watch(
    () => props.modelValue,
    async (value) => {
        if (!value) return;
        activeTab.value = 'template';
        isEdit.value = !!props.template;
        const template = props.template ?? null;
        editExpense.value = template && isExpenseTemplate(template) ? template : null;
        editIncome.value = template && !isExpenseTemplate(template) ? template : null;
        void categoriesStore.bootstrap();
        void tagsStore.loadList().catch(() => undefined);
        if (editExpense.value) void contractsStore.loadList().catch(() => undefined);
        void paymentMethodsStore.loadList({
            accountPublicId: props.template?.accountPublicId ?? props.defaultAccountPublicId ?? undefined
        });
        await resetForm();
    }
);

watch(
    () => form.accountPublicId,
    (accountPublicId) => {
        if (!accountPublicId) return;
        void paymentMethodsStore.loadList({ accountPublicId });
        if (!isEdit.value) form.paymentMethodPublicId = '';
    }
);

async function onSave() {
    if (pickingStart.value || (isEdit.value && !canSave.value)) return;
    localError.message = null;
    clearFieldErrors();
    const ctx = { accounts: accountsStore.accounts, requireWrite: true as const };
    const built =
        resolvedKind.value === 'expense'
            ? isEdit.value
                ? buildUpdateExpensePayload(form, ctx)
                : buildCreateExpensePayload(form, ctx)
            : isEdit.value
              ? buildUpdateIncomePayload(form, ctx)
              : buildCreateIncomePayload(form, ctx);
    if (!built.ok) {
        applyPayloadErrors(built.code, built.field);
        return;
    }
    try {
        const saved =
            resolvedKind.value === 'expense'
                ? isEdit.value && editExpense.value
                    ? await store.updateExpense(editExpense.value.publicId, form)
                    : await store.createExpense(form)
                : isEdit.value && editIncome.value
                  ? await store.updateIncome(editIncome.value.publicId, form)
                  : await store.createIncome(form);
        emit('saved', saved);
        open.value = false;
    } catch (e: unknown) {
        const err = AppError.fromUnknown(e);
        localError.message = err.status === 404 ? t('recurrencesPage.errors.notFound') : getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalBase
        v-if="pickingStart"
        v-model="open"
        :title="modalTitle"
        :subtitle="modalSubtitle"
        :max-width="480"
        :height="pickingType ? 640 : 420"
        :show-footer="false"
        scrollable
        mobile-layout="fullscreen"
    >
        <RecurringTypeChoice v-if="pickingType" :kind="typeChoiceFirst ?? resolvedKind" @select="pickType" />
        <RecurringKindChoice v-else @select="pickKind" />
    </AppModalBase>
    <AppModalTabs
        v-else
        v-model="open"
        v-model:tab="activeTab"
        :title="modalTitle"
        :subtitle="modalSubtitle"
        :tabs="formTabs"
        :height="720"
        :max-width="640"
    >
        <AppAlert v-if="localError.message" type="error" class="mb-4" closable @dismiss="localError.message = null">
            {{ localError.message }}
        </AppAlert>

        <template #panel-template>
            <AppModalPanelScroll>
                <div v-if="canReadDocument" class="recurring-read-document">
                    <DocumentReadButton :reading="documentReading.reading.value" :label="readLabel" @read="pickDocument" />
                    <DocumentDemoSample
                        v-if="form.expenseType === 'loyer'"
                        :kind="isEdit ? 'rentIncrease' : 'lease'"
                        :disabled="documentReading.reading.value"
                        @pick="documentReading.read"
                    />
                    <DocumentCapture :disabled="documentReading.reading.value" @pick="documentReading.read" />
                    <span class="recurring-read-document__hint">{{ t('recurrencesPage.form.read.hint') }}</span>
                    <input
                        ref="fileInput"
                        type="file"
                        accept="image/*,application/pdf"
                        hidden
                        :aria-label="readLabel"
                        @change="onDocumentPicked"
                    />
                </div>
                <ReadValueHint
                    :reading="documentReading.reading.value"
                    :found="documentProposalText"
                    :failed="documentReading.failed.value"
                    :reading-text="t('ocr.reading')"
                    :nothing-text="t('recurrencesPage.form.read.nothing')"
                    @apply="applyDocument"
                    @dismiss="documentReading.clear()"
                />
                <FamilyShareSwitch v-if="!isEdit" :model-value="form.family" kind="recurrence" @update:model-value="setFamilyShared" />
                <RecurringTemplateForm
                    section="template"
                    :form="form"
                    :is-edit="isEdit"
                    :account-items="accountItems"
                    :expense-type-items="expenseTypeItems"
                    :income-type-items="incomeTypeItems"
                    :expense-frequency-items="expenseFrequencyItems"
                    :income-frequency-items="incomeFrequencyItems"
                    :payment-method-items="paymentMethodItems"
                    :category-items="categoryItems"
                    :field-errors="fieldErrors"
                    :account-locked="accountLocked"
                    :pause-hint="t('recurrencesPage.form.pauseHint')"
                    :insurance-contract="insuranceContract"
                />
            </AppModalPanelScroll>
        </template>

        <template #panel-classification>
            <AppModalPanelScroll>
                <RecurringTemplateForm
                    section="classification"
                    :form="form"
                    :is-edit="isEdit"
                    :account-items="accountItems"
                    :expense-type-items="expenseTypeItems"
                    :income-type-items="incomeTypeItems"
                    :expense-frequency-items="expenseFrequencyItems"
                    :income-frequency-items="incomeFrequencyItems"
                    :payment-method-items="paymentMethodItems"
                    :category-items="categoryItems"
                    :field-errors="fieldErrors"
                    :account-locked="accountLocked"
                    :pause-hint="t('recurrencesPage.form.pauseHint')"
                />
            </AppModalPanelScroll>
        </template>

        <template #footer="{ close }">
            <button type="button" class="su-btn" :disabled="store.acting" @click="close">
                {{ t('common.cancel') }}
            </button>
            <button type="button" class="su-btn su-btn--ink" :disabled="store.acting || !canSave" @click="onSave">
                {{ t('common.save') }}
            </button>
        </template>
    </AppModalTabs>
</template>

<style scoped lang="scss">
.recurring-read-document {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    margin-bottom: 16px;
}

.recurring-read-document__hint {
    color: var(--gray);
    font-size: 0.8125rem;
}
</style>
