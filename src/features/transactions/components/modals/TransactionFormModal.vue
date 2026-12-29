<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { FileDescriptionIcon, PaperclipIcon, TagsIcon, UnlinkIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalPanelScroll from '@/components/shared/modal/AppModalPanelScroll.vue';
import AppModalTabs from '@/components/shared/modal/AppModalTabs.vue';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';
import PeriodUnlockModal from '@/features/accounts/components/modals/PeriodUnlockModal.vue';
import { usePeriodUnlock } from '@/features/accounts/composables/usePeriodUnlock';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import { usePaymentMethodsStore } from '@/features/payment-methods/stores/payment-methods-store';
import { useCategoriesStore } from '@/features/categories/stores/categories-store';
import TransactionReimbursements from '@/features/transactions/components/forms/TransactionReimbursements.vue';
import TransactionInternalTransfer from '@/features/transactions/components/forms/TransactionInternalTransfer.vue';
import TransactionSplit from '@/features/transactions/components/forms/TransactionSplit.vue';
import type { TransactionSplitResult } from '@/features/transactions/split';
import { TransactionBudgetEvents } from '@/features/calendar';
import TransactionTaxNature from '@/features/transactions/components/forms/TransactionTaxNature.vue';
import { resolveTaxNature, type SetTransactionTaxNaturePayload } from '@/features/transactions/tax-nature';
import { categorySelectItems } from '@/features/categories/payload';
import { categoriesInScope, filterCategoryTreeByType } from '@/features/categories/format';
import { inScope } from '@/features/family/scope';
import { RECURRING_PAGE_SIZE_MAX, useRecurringPaymentsStore } from '@/features/recurring-payments';
import { useTiersStore } from '@/features/tiers/stores/tiers-store';
import { sanitizeTagPublicIds } from '@/features/tags/format';
import { useTagsStore } from '@/features/tags/stores/tags-store';
import { isSavingsGoalCompatibleWithTransactionForm } from '@/features/savings-goals/link-transactions';
import { useSavingsGoalsStore } from '@/features/savings-goals/stores/savings-goals-store';
import { useAssetsStore } from '@/features/assets/stores/assets-store';
import { ASSET_NOT_FOUND_MESSAGE } from '@/features/assets/types';
import { canSetTransactionTaxNature, canWriteTransaction, canWriteTransactions } from '@/features/transactions/rights';
import { sourceAccountPublicId, targetAccountPublicId } from '@/features/transactions/format';
import { useUserSettingsStore } from '@/features/user-settings';
import { todayInTimeZone } from '@/utils/helpers/today';
import { plannedAmountForRecurrenceTransaction } from '@/features/transactions/recurrence-planned';
import { useTransactionsStore } from '@/features/transactions/stores/transactions-store';
import {
    buildCreateTransactionPayload,
    buildUpdateTransactionPayload,
    exchangeToFormFields,
    isExchangeTransfer,
    isTransactionFormDirty,
    recurrencePublicIdFromTransaction,
    type TransactionFormFields,
    type TransactionPayloadErrorCode
} from '@/features/transactions/payload';
import {
    FILE_ALREADY_LINKED_MESSAGE,
    TRANSACTION_ASSET_ALREADY_LINKED_MESSAGE,
    TRANSACTION_FILES_MAX,
    TRANSACTION_MAX_FILES_MESSAGE,
    TRANSACTION_TYPES,
    type Transaction,
    type TransactionFile,
    type TransactionType
} from '@/features/transactions/types';
import TransactionForm, { type TransactionFormFieldErrors } from '@/features/transactions/components/forms/TransactionForm.vue';
import TransactionAttachments from '@/features/transactions/components/forms/TransactionAttachments.vue';
import TransactionFilePreviewModal from '@/features/transactions/components/modals/TransactionFilePreviewModal.vue';
import { useFilesStore } from '@/features/files/stores/files-store';
import { isQuotaExceededMessage, wouldExceedQuota } from '@/features/files/format';
import type { FileDto } from '@/features/files/types';
import RuleFormModal from '@/features/categorization-rules/components/RuleFormModal.vue';
import type { RuleSeed } from '@/features/categorization-rules/payload';
import { prepareUploadFile } from '@/features/files/validate-upload';
import ReadValueHint from '@/features/ocr/components/ReadValueHint.vue';
import { useReceiptReading } from '@/features/ocr/useReceiptReading';
import { useDocumentReading } from '@/features/ocr/useDocumentReading';
import { readBenefitStatement, type BenefitStatementReading } from '@/features/ocr/readers/benefit-statement';
import { transactionsApi } from '@/features/transactions/api';
import { receiptMismatch, receiptPaymentMethod, receiptSharedDebtAmount, receiptSplitRows } from '@/features/transactions/receipt-proposal';
import SharedDebtFormModal from '@/features/shared-debts/components/modals/SharedDebtFormModal.vue';
import type { ReceiptSuggestion } from '@/features/transactions/types';
import type { ReceiptLine } from '@/features/ocr/receipt-parse';

const props = defineProps<{
    modelValue: boolean;
    transaction?: Transaction | null;
    defaultAccountPublicId?: string | null;
    defaultType?: TransactionType | null;
    /** Préremplit l’actif (fiche patrimoine). */
    defaultAssetPublicId?: string | null;
    /** Préremplit le tiers (onglet Transactions d’une fiche de tiers). */
    defaultTierPublicId?: string | null;
    /** Préremplit la catégorie (onglet Transactions d’un budget). */
    defaultCategoryPublicId?: string | null;
    /** Préremplit la récurrence (onglet Transactions d’une récurrence). */
    defaultRecurrencePublicId?: string | null;
    /** Préremplit l’objectif d’épargne (onglet Transactions d’un objectif). */
    defaultSavingsGoalPublicId?: string | null;
    /** Liste budget : afficher « Délier la transaction ». */
    showUnlinkFromBudget?: boolean;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    saved: [transaction: Transaction];
    unlink: [];
}>();

const { t, locale } = useI18n();
const accountsStore = useAccountsStore();
const paymentMethodsStore = usePaymentMethodsStore();
const categoriesStore = useCategoriesStore();
const tiersStore = useTiersStore();
const tagsStore = useTagsStore();
const recurringStore = useRecurringPaymentsStore();
const store = useTransactionsStore();
const filesStore = useFilesStore();
const savingsGoalsStore = useSavingsGoalsStore();
const assetsStore = useAssetsStore();
const userSettings = useUserSettingsStore();
const periodUnlock = usePeriodUnlock();

/** Aujourd'hui dans le fuseau de l'utilisateur : celui que l'API applique pour refuser une date future. */
function todayForUser(): string {
    return todayInTimeZone(userSettings.current.timezone);
}

const isEdit = ref(false);
const editTransaction = ref<Transaction | null>(null);
const ruleOpen = ref(false);
/**
 * « Ranger toutes celles-ci pareil » : règle pré-remplie depuis la transaction ouverte (libellé, catégorie, tier). Sur un
 * compte commun c'est une règle du foyer, réservée à ses responsables.
 */
const ruleSeed = computed<RuleSeed | null>(() => {
    const tx = editTransaction.value;
    if (!tx || (familyOnly.value && sourceAccount.value?.familyCanManage !== true)) return null;
    return {
        label: tx.label,
        type: tx.type,
        categoryPublicId: tx.categoryPublicId,
        tierPublicId: tx.tierPublicId,
        family: familyOnly.value
    };
});
const recurrencePlannedAmount = computed(() =>
    editTransaction.value ? plannedAmountForRecurrenceTransaction(editTransaction.value) : null
);
const tierDeletedHint = ref(false);

/** `tierDeleted` (realtime ou local) : vider le sélecteur si ce tier était choisi. */
const unsubscribeTierDeleted = tiersStore.subscribeToDeleted((publicId) => {
    if (!props.modelValue || form.tierPublicId !== publicId) return;
    form.tierPublicId = '';
    tierDeletedHint.value = true;
});

/** Même hors onglet Classification : `app-window` ne monte pas le TagPicker tant qu’il est inactif. */
const unsubscribeTagDeleted = tagsStore.subscribeToDeleted((publicId) => {
    if (!form.tagPublicIds.includes(publicId)) return;
    form.tagPublicIds = form.tagPublicIds.filter((id) => id !== publicId);
});

const unsubscribeAssetDeleted = assetsStore.subscribeToDeleted((publicId) => {
    if (form.assetPublicId !== publicId) return;
    form.assetPublicId = '';
});

onUnmounted(() => {
    unsubscribeTierDeleted();
    unsubscribeTagDeleted();
    unsubscribeAssetDeleted();
});

const writableAccounts = computed(() => accountsStore.accounts.filter((a) => canWriteTransactions(a)));

const accountItems = computed(() => {
    if (isEdit.value && editTransaction.value) {
        const id = sourceAccountPublicId(editTransaction.value);
        if (!id) return [{ title: t('transactionsPage.otherAccount'), value: '' }];
        const account = accountsStore.accounts.find((a) => a.publicId === id);
        return [{ title: account?.name ?? t('transactionsPage.unknownAccount'), value: id }];
    }
    return writableAccounts.value.map((a) => ({ title: a.name, value: a.publicId }));
});

const typeItems = computed(() => TRANSACTION_TYPES.map((value) => ({ title: t(`transactionsPage.types.${value}`), value })));

/** Compte débité, ou compte crédité quand il ne reste que la part reçue d'un virement : l'opération suit ses règles. */
const sourceAccountId = computed(() => form.accountPublicId || form.counterpartyAccountPublicId);
const sourceAccount = computed(() => accountsStore.accounts.find((a) => a.publicId === sourceAccountId.value) ?? null);
/** Compte commun : l'opération ne prend que les catégories et tiers du foyer. */
const familyOnly = computed(() => sourceAccount.value?.isFamily === true);
/** Un des deux comptes est commun : les membres du foyer ouvrent les pièces de l'opération, elles partent en clair. */
const householdFiles = computed(
    () => familyOnly.value || accountsStore.accounts.some((a) => a.publicId === form.counterpartyAccountPublicId && a.isFamily === true)
);

const counterpartyItems = computed(() => {
    if (isEdit.value && editTransaction.value) {
        const id = targetAccountPublicId(editTransaction.value);
        if (!id) return [{ title: t('transactionsPage.otherAccount'), value: '' }];
        const account = accountsStore.accounts.find((a) => a.publicId === id);
        return [{ title: account?.name ?? t('transactionsPage.unknownAccount'), value: id }];
    }
    const source = sourceAccount.value;
    if (!source) return [];
    return writableAccounts.value
        .filter((a) => a.publicId !== source.publicId)
        .map((a) => ({ title: a.currency === source.currency ? a.name : `${a.name} (${a.currency})`, value: a.publicId }));
});

/** Devises d'un transfert entre deux monnaies : montant reçu, frais et cours s'affichent alors. */
const exchangePair = computed(() => {
    if (!isExchangeTransfer(form, accountsStore.accounts)) return null;
    const target = accountsStore.accounts.find((a) => a.publicId === form.counterpartyAccountPublicId);
    const from = sourceAccount.value?.currency ?? editTransaction.value?.currency;
    const to = target?.currency ?? editTransaction.value?.exchange?.counterpartyCurrency;
    return from && to ? { from, to } : null;
});

const paymentMethodItems = computed(() => {
    const none = [{ title: t('transactionsPage.form.noPaymentMethod'), value: '' }];
    const accountId = form.accountPublicId;
    if (!accountId) return none;
    const methods = paymentMethodsStore.allKnownItems().filter((item) => item.accountPublicId === accountId);
    const selected = form.paymentMethodPublicId;
    const options = methods
        .filter((item) => item.isActive || item.publicId === selected)
        .map((item) => ({ title: item.label, value: item.publicId }));
    return [...none, ...options];
});

// arbre complet filtré ici : le formulaire ne change plus la liste active du store (filtres de la page derrière)
const categoryItems = computed(() => {
    const roots = filterCategoryTreeByType(categoriesInScope(categoriesStore.tree, familyOnly.value), form.type);
    const items = categorySelectItems(roots, { noneTitle: t('transactionsPage.form.noCategory') });
    const selected = form.categoryPublicId;
    if (selected && !items.some((item) => item.value === selected)) {
        const known = categoriesStore.findByPublicId(selected);
        items.push({ title: known?.name ?? selected, value: selected });
    }
    return items;
});

/**
 * Catégorie de dépense proposée par les réglages (`defaultExpenseCategoryPublicId`), si elle existe encore parmi les
 * catégories de dépense que le compte accepte ; sinon rien.
 */
function settingsExpenseCategory(): string {
    const id = userSettings.current.defaultExpenseCategoryPublicId?.trim();
    if (!id) return '';
    const items = categorySelectItems(filterCategoryTreeByType(categoriesInScope(categoriesStore.tree, familyOnly.value), 'depense'));
    return items.some((item) => item.value === id) ? id : '';
}

/**
 * Nouvelle transaction sans moyen de paiement : celui des réglages (`defaultPaymentMethodPublicId`) s'il est actif sur le
 * compte choisi.
 */
function applySettingsPaymentMethod() {
    if (isEdit.value || form.paymentMethodPublicId) return;
    const id = userSettings.current.defaultPaymentMethodPublicId?.trim();
    if (id && paymentMethodItems.value.some((item) => item.value === id)) form.paymentMethodPublicId = id;
}

/** Modèles du type et du compte choisis : seuls candidats valables pour une nouvelle liaison. */
function recurrenceTemplatesForForm() {
    if (form.type === 'transfert') return [];
    const accountId = form.accountPublicId;
    return form.type === 'revenu'
        ? recurringStore.incomes.filter((item) => !accountId || item.accountPublicId === accountId)
        : recurringStore.expenses.filter((item) => !accountId || item.accountPublicId === accountId);
}

const recurrenceItems = computed(() => {
    const none = [{ title: t('transactionsPage.form.noRecurrence'), value: '' }];
    if (form.type === 'transfert') return none;
    const templates = recurrenceTemplatesForForm();
    const selected = form.recurrencePublicId;
    const options = templates
        .filter((item) => item.isActive || item.publicId === selected)
        .map((item) => ({ title: item.name, value: item.publicId }));
    if (selected && !options.some((item) => item.value === selected)) {
        const known =
            form.type === 'revenu'
                ? (recurringStore.incomes.find((item) => item.publicId === selected) ?? recurringStore.getDetail('income', selected))
                : (recurringStore.expenses.find((item) => item.publicId === selected) ?? recurringStore.getDetail('expense', selected));
        options.push({ title: known?.name ?? selected, value: selected });
    }
    return [...none, ...options];
});

const savingsGoalItems = computed(() => {
    const none = [{ title: t('transactionsPage.form.noSavingsGoal'), value: '' }];
    const compatible = savingsGoalsStore
        .allKnownItems()
        .filter((goal) => isSavingsGoalCompatibleWithTransactionForm(goal, form, accountsStore.accounts));
    const selected = form.savingsGoalPublicId.trim();
    if (selected && !compatible.some((goal) => goal.publicId === selected)) {
        const extra = savingsGoalsStore.findByPublicId(selected);
        if (extra) compatible.unshift(extra);
    }
    return [...none, ...compatible.map((goal) => ({ title: goal.name, value: goal.publicId }))];
});

const savingsGoalHint = computed(() => {
    if (!sourceAccountId.value) return t('transactionsPage.form.savingsGoalAccountHint');
    if (savingsGoalItems.value.length <= 1) return t('transactionsPage.form.savingsGoalEmptyHint');
    return t('transactionsPage.form.savingsGoalHint');
});

const assetItems = computed(() => {
    const none = [{ title: t('transactionsPage.form.noAsset'), value: '' }];
    const assets = assetsStore
        .allKnownItems()
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, locale.value));
    const selected = form.assetPublicId.trim();
    if (selected && !assets.some((asset) => asset.publicId === selected)) {
        const extra = assetsStore.findByPublicId(selected);
        if (extra) assets.unshift(extra);
    }
    return [
        ...none,
        ...assets.map((asset) => ({
            title: `${asset.name} · ${t(`assetsPage.types.${asset.type}`)}`,
            value: asset.publicId
        }))
    ];
});

const assetHint = computed(() => t('transactionsPage.form.assetHint'));

const isSharedAccount = computed(() => {
    const account = sourceAccount.value;
    return !!account && !account.isOwned;
});

const tierHint = computed(() => {
    if (tierDeletedHint.value) return t('transactionsPage.form.tierDeletedHint');
    return isSharedAccount.value ? t('transactionsPage.form.tierPersonalHint') : null;
});

const archivedHint = computed(() => {
    if (isEdit.value && sourceAccount.value && !sourceAccount.value.isActive) {
        return t('transactionsPage.form.archivedHint');
    }
    return null;
});

const counterpartyHint = computed(() => {
    if (isEdit.value || form.type !== 'transfert') return null;
    if (counterpartyItems.value.length) return null;
    return t('transactionsPage.form.noCounterpartyHint');
});

const localError = reactive({ message: null as string | null });
const fieldErrors = reactive<TransactionFormFieldErrors>({});
const pendingFiles = ref<TransactionFile[]>([]);
const uploadingFile = ref(false);
const previewFile = ref<TransactionFile | null>(null);
const previewOpen = ref(false);
const activeTab = ref<'operation' | 'classification' | 'attachments'>('operation');

const CLASSIFICATION_FIELDS = new Set([
    'paymentMethodPublicId',
    'categoryPublicId',
    'tierPublicId',
    'recurrencePublicId',
    'savingsGoalPublicId',
    'assetPublicId'
]);

const form = reactive<TransactionFormFields>({
    type: 'depense',
    accountPublicId: '',
    counterpartyAccountPublicId: '',
    label: '',
    amount: '',
    counterpartyAmount: '',
    feeAmount: '',
    operationDate: todayForUser(),
    valueDate: null,
    paymentMethodPublicId: '',
    categoryPublicId: '',
    tierPublicId: '',
    recurrencePublicId: '',
    savingsGoalPublicId: '',
    assetPublicId: '',
    tagPublicIds: []
});

/** Lecture d'une photo de ticket (OCR sur l'appareil) : montant et date proposés. */
const receipt = useReceiptReading();
/** Décompte de prestations joint à un remboursement : montant, date, facture à relier, nature proposée. */
const statement = useDocumentReading<File, BenefitStatementReading>((file, signal) =>
    readBenefitStatement(file, { locale: locale.value, signal })
);
/** Montant facturé du décompte, gardé après « Appliquer » pour proposer la facture à relier. */
const statementInvoiced = ref<number | null>(null);
/** Tier et catégorie proposés pour le commerçant lu (alias, règles, historique). */
const receiptSuggestion = ref<ReceiptSuggestion | null>(null);
/** Lignes du ticket à ventiler, gardées après « Appliquer » (la ventilation se fait sur la transaction enregistrée). */
const receiptLines = ref<ReceiptLine[]>([]);
/** Ticket lu sur une dépense enregistrée : total et commerçant, pour proposer une dette partagée (lot 4, phase 3). */
const receiptShare = ref<{ total: number; merchant: string | null } | null>(null);
const receiptShareOpen = ref(false);

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const canSave = computed(() => {
    if (archivedHint.value || counterpartyHint.value) return false;
    if (!isEdit.value || !editTransaction.value) return true;
    return isTransactionFormDirty(editTransaction.value, form);
});

const canEditFiles = computed(() => {
    if (archivedHint.value) return false;
    if (!isEdit.value) return writableAccounts.value.some((a) => a.publicId === form.accountPublicId);
    if (!editTransaction.value) return false;
    return canWriteTransaction(editTransaction.value, accountsStore.accounts);
});

const attachedFiles = computed((): TransactionFile[] => {
    if (isEdit.value && editTransaction.value) {
        const live = store.allKnownItems().find((item) => item.publicId === editTransaction.value?.publicId);
        return live?.files ?? editTransaction.value.files ?? [];
    }
    return pendingFiles.value;
});

const formTabs = computed(() => [
    { value: 'operation' as const, label: t('transactionsPage.form.tabs.operation'), icon: FileDescriptionIcon },
    { value: 'classification' as const, label: t('transactionsPage.form.tabs.classification'), icon: TagsIcon },
    {
        value: 'attachments' as const,
        label: t('transactionsPage.form.tabs.attachments'),
        icon: PaperclipIcon,
        chip: attachedFiles.value.length || undefined
    }
]);

function tabForField(field?: string): 'operation' | 'classification' | 'attachments' {
    if (field && CLASSIFICATION_FIELDS.has(field)) return 'classification';
    return 'operation';
}

function toTxFile(file: Pick<FileDto, 'publicId' | 'nameOriginal' | 'sizeBytes' | 'mimeType'>): TransactionFile {
    return {
        publicId: file.publicId,
        nameOriginal: file.nameOriginal,
        sizeBytes: file.sizeBytes,
        mimeType: file.mimeType
    };
}

function attachmentError(message: string): string {
    if (message === FILE_ALREADY_LINKED_MESSAGE) return t('transactionsPage.form.attachments.alreadyLinked');
    if (message === TRANSACTION_MAX_FILES_MESSAGE) return t('transactionsPage.form.attachments.maxReached', { max: TRANSACTION_FILES_MAX });
    if (isQuotaExceededMessage(message)) return t('filesPage.errors.quotaExceeded');
    return message;
}

function clearFieldErrors() {
    fieldErrors.type = null;
    fieldErrors.accountPublicId = null;
    fieldErrors.counterpartyAccountPublicId = null;
    fieldErrors.label = null;
    fieldErrors.amount = null;
    fieldErrors.counterpartyAmount = null;
    fieldErrors.feeAmount = null;
    fieldErrors.operationDate = null;
    fieldErrors.valueDate = null;
    fieldErrors.paymentMethodPublicId = null;
    fieldErrors.categoryPublicId = null;
    fieldErrors.tierPublicId = null;
    fieldErrors.recurrencePublicId = null;
    fieldErrors.savingsGoalPublicId = null;
    fieldErrors.assetPublicId = null;
}

function payloadErrorText(code: TransactionPayloadErrorCode): string {
    return t(`transactionsPage.form.errors.${code}`);
}

function applyPayloadErrors(code: TransactionPayloadErrorCode, field?: string) {
    const message = payloadErrorText(code);
    if (field) activeTab.value = tabForField(field);
    if (field && field in fieldErrors) {
        (fieldErrors as Record<string, string | null>)[field] = message;
        return;
    }
    localError.message = message;
}

function formatAmountInput(value: number | null | undefined): string {
    if (value == null) return '';
    return value.toFixed(2);
}

/** Vrai entre un `resetForm` qui change le type et le watcher de type qui s'ensuit. */
let typeSetByReset = false;

function resetForm() {
    receipt.clear();
    statement.clear();
    statementInvoiced.value = null;
    receiptSuggestion.value = null;
    receiptLines.value = [];
    receiptShare.value = null;
    receiptShareOpen.value = false;
    typeSetByReset = false;
    localError.message = null;
    tierDeletedHint.value = false;
    pendingFiles.value = [];
    previewFile.value = null;
    previewOpen.value = false;
    clearFieldErrors();
    const transaction = editTransaction.value;
    if (transaction) {
        form.type = transaction.type;
        form.accountPublicId = sourceAccountPublicId(transaction) ?? '';
        form.counterpartyAccountPublicId = targetAccountPublicId(transaction) ?? '';
        form.label = transaction.label;
        form.amount = formatAmountInput(transaction.amount);
        Object.assign(form, exchangeToFormFields(transaction));
        form.operationDate = transaction.operationDate;
        form.valueDate = transaction.valueDate;
        form.paymentMethodPublicId = transaction.paymentMethodPublicId ?? '';
        form.categoryPublicId = transaction.categoryPublicId ?? '';
        form.tierPublicId = transaction.tierPublicId ?? '';
        form.recurrencePublicId = recurrencePublicIdFromTransaction(transaction);
        form.savingsGoalPublicId = transaction.savingsGoalPublicId ?? '';
        form.assetPublicId = transaction.assetPublicId ?? '';
        form.tagPublicIds = sanitizeTagPublicIds(transaction.tagPublicIds);
        return;
    }
    const nextType = props.defaultType || 'depense';
    // Le watcher de type vide catégorie, récurrence et objectif quand la personne change de type :
    // ici le type vient des valeurs par défaut, posées avec lui, et elles doivent rester.
    typeSetByReset = nextType !== form.type;
    form.type = nextType;
    form.accountPublicId = props.defaultAccountPublicId?.trim() || firstAccount();
    form.counterpartyAccountPublicId = '';
    form.label = '';
    form.amount = '';
    form.counterpartyAmount = '';
    form.feeAmount = '';
    form.operationDate = todayForUser();
    form.valueDate = null;
    form.paymentMethodPublicId = '';
    form.categoryPublicId = props.defaultCategoryPublicId?.trim() || '';
    form.tierPublicId = props.defaultTierPublicId?.trim() || '';
    form.recurrencePublicId = props.defaultRecurrencePublicId?.trim() || '';
    form.savingsGoalPublicId = props.defaultSavingsGoalPublicId?.trim() || '';
    form.assetPublicId = props.defaultAssetPublicId?.trim() || '';
    form.tagPublicIds = [];
}

/** Premier compte où saisir ; depuis la page d'un tiers ou d'une catégorie du foyer, un compte commun. */
function firstAccount(): string {
    const source =
        tiersStore.findByPublicId(props.defaultTierPublicId?.trim() ?? '') ??
        categoriesStore.findByPublicId(props.defaultCategoryPublicId?.trim() ?? '');
    const matching = source && writableAccounts.value.find((account) => inScope(account, source.isFamily === true));
    return (matching ?? writableAccounts.value[0])?.publicId ?? '';
}

async function loadPaymentMethodsForAccount(accountPublicId: string | null) {
    const id = accountPublicId?.trim();
    if (!id) return;
    await paymentMethodsStore.loadList({ accountPublicId: id }).catch(() => undefined);
}

async function loadCategoryTree() {
    await categoriesStore.loadTree().catch(() => undefined);
}

async function loadRecurrences() {
    await Promise.all([
        recurringStore.loadExpenses({ pageSize: RECURRING_PAGE_SIZE_MAX }).catch(() => undefined),
        recurringStore.loadIncomes({ pageSize: RECURRING_PAGE_SIZE_MAX }).catch(() => undefined)
    ]);
}

function syncRecurrenceSelection() {
    if (form.type === 'transfert') {
        form.recurrencePublicId = '';
        return;
    }
    if (!form.recurrencePublicId) return;
    // une récurrence du compte A ne reste pas liée après le passage au compte B ; pas encore chargée, elle est gardée
    // (« Ajouter » depuis sa fiche) et l'API contrôle son compte
    const kind = form.type === 'revenu' ? 'income' : 'expense';
    const template =
        (kind === 'income' ? recurringStore.incomes : recurringStore.expenses).find((item) => item.publicId === form.recurrencePublicId) ??
        recurringStore.getDetail(kind, form.recurrencePublicId);
    if (template && template.accountPublicId !== form.accountPublicId) form.recurrencePublicId = '';
}

function syncSavingsGoalSelection() {
    if (!form.savingsGoalPublicId) return;
    const goal = savingsGoalsStore.findByPublicId(form.savingsGoalPublicId);
    if (!goal) return;
    if (!isSavingsGoalCompatibleWithTransactionForm(goal, form, accountsStore.accounts)) {
        form.savingsGoalPublicId = '';
    }
}

watch(
    () => props.modelValue,
    async (value) => {
        if (!value) return;
        isEdit.value = !!props.transaction;
        editTransaction.value = props.transaction ?? null;
        activeTab.value = 'operation';
        resetForm();
        await Promise.all([
            loadPaymentMethodsForAccount(form.accountPublicId),
            loadCategoryTree(),
            loadRecurrences(),
            filesStore.loadList().catch(() => undefined),
            filesStore.loadUsage(),
            savingsGoalsStore.loadList().catch(() => undefined),
            assetsStore.loadList().catch(() => undefined),
            tagsStore.loadList().catch(() => undefined)
        ]);
        // Saisie par défaut des réglages, une fois catégories et moyens de paiement chargés.
        if (!isEdit.value && form.type === 'depense' && !form.categoryPublicId) form.categoryPublicId = settingsExpenseCategory();
        applySettingsPaymentMethod();
    }
);

watch(
    () => form.type,
    (type) => {
        const fromReset = typeSetByReset;
        typeSetByReset = false;
        if (isEdit.value) return;
        if (fromReset) return;
        if (type !== 'transfert') {
            form.counterpartyAccountPublicId = '';
        } else if (form.counterpartyAccountPublicId === form.accountPublicId) {
            form.counterpartyAccountPublicId = '';
        }
        form.categoryPublicId = type === 'depense' ? settingsExpenseCategory() : '';
        form.recurrencePublicId = '';
        form.savingsGoalPublicId = '';
    }
);

watch(
    () => form.accountPublicId,
    async (accountId, previous) => {
        if (!accountId || accountId === previous) return;
        if (form.counterpartyAccountPublicId === accountId) {
            form.counterpartyAccountPublicId = '';
        }
        const allowed = new Set(counterpartyItems.value.map((item) => item.value));
        if (form.counterpartyAccountPublicId && !allowed.has(form.counterpartyAccountPublicId)) {
            form.counterpartyAccountPublicId = '';
        }
        await loadPaymentMethodsForAccount(accountId);
        // en édition le compte ne change pas : un GET des moyens de paiement en échec (ou qui n'inclut pas celui
        // de la transaction) ne doit pas retirer le moyen de paiement à l'enregistrement
        if (!isEdit.value) {
            const stillValid = paymentMethodItems.value.some((item) => item.value === form.paymentMethodPublicId);
            if (!stillValid) form.paymentMethodPublicId = '';
            applySettingsPaymentMethod();
            syncRecurrenceSelection();
        }
        syncSavingsGoalSelection();
    }
);

watch(
    () => form.counterpartyAccountPublicId,
    () => {
        syncSavingsGoalSelection();
    }
);

// Compte personnel ↔ compte commun : la catégorie et le tier de l'autre plan seraient refusés.
watch(familyOnly, (family) => {
    if (isEdit.value) return;
    const category = categoriesStore.findByPublicId(form.categoryPublicId ?? '');
    if (!form.categoryPublicId || (category && !inScope(category, family))) {
        form.categoryPublicId = form.type === 'depense' ? settingsExpenseCategory() : '';
    }
    const tier = tiersStore.findByPublicId(form.tierPublicId ?? '');
    if (tier && !inScope(tier, family)) form.tierPublicId = '';
});

// Montant reçu et frais saisis dans une autre monnaie : ils ne valent plus rien après un changement de compte.
watch(
    () => [exchangePair.value?.from, exchangePair.value?.to] as const,
    ([from, to], [previousFrom, previousTo]) => {
        if (isEdit.value) return;
        if (to !== previousTo) form.counterpartyAmount = '';
        if (from !== previousFrom) form.feeAmount = '';
    }
);

async function onSave() {
    if (isEdit.value && !canSave.value) return;
    localError.message = null;
    clearFieldErrors();
    const context = {
        accounts: accountsStore.accounts,
        savingsGoals: savingsGoalsStore.allKnownItems(),
        timeZone: userSettings.current.timezone ?? null
    };
    const built = isEdit.value ? buildUpdateTransactionPayload(form, context) : buildCreateTransactionPayload(form, context);
    if (!built.ok) {
        applyPayloadErrors(built.code, built.field);
        return;
    }
    const previousGoalId = editTransaction.value?.savingsGoalPublicId ?? null;
    try {
        const written = await periodUnlock.run((unlockPeriod) =>
            isEdit.value && editTransaction.value
                ? store.updateTransaction(editTransaction.value.publicId, form, { unlockPeriod })
                : store.createTransaction(form, { filePublicIds: pendingFiles.value.map((file) => file.publicId), unlockPeriod })
        );
        if (!written) return;
        const saved = written.value;
        const goalIds = new Set([previousGoalId, saved.savingsGoalPublicId].filter((id): id is string => !!id?.trim()));
        for (const id of goalIds) {
            void savingsGoalsStore.fetchSavingsGoal(id, true).catch(() => undefined);
        }
        emit('saved', saved);
        open.value = false;
    } catch (e: unknown) {
        const err = AppError.fromUnknown(e);
        if (err.status === 404 && err.message === ASSET_NOT_FOUND_MESSAGE) {
            fieldErrors.assetPublicId = t('assetsPage.errors.notFound');
            activeTab.value = 'classification';
            localError.message = t('assetsPage.errors.notFound');
            return;
        }
        if (err.message === TRANSACTION_ASSET_ALREADY_LINKED_MESSAGE) {
            fieldErrors.assetPublicId = t('transactionsPage.form.errors.assetAlreadyLinked');
            activeTab.value = 'classification';
            localError.message = t('transactionsPage.form.errors.assetAlreadyLinked');
            return;
        }
        if (err.status === 404) {
            localError.message = t('transactionsPage.errors.notFound');
            return;
        }
        localError.message = getErrorMessage(e);
    }
}

async function ensureCanAddFile(): Promise<boolean> {
    activeTab.value = 'attachments';
    if (attachedFiles.value.length >= TRANSACTION_FILES_MAX) {
        localError.message = t('transactionsPage.form.attachments.maxReached', { max: TRANSACTION_FILES_MAX });
        return false;
    }
    if (!canEditFiles.value) return false;
    return true;
}

async function onUploadAttachment(picked: File) {
    localError.message = null;
    if (!(await ensureCanAddFile())) return;
    const check = await prepareUploadFile(picked);
    if (!check.ok) {
        localError.message = t(`filesPage.errors.${check.code}`);
        return;
    }
    const file = check.file;
    if (filesStore.usage && wouldExceedQuota(filesStore.usage, file.size)) {
        localError.message = t('filesPage.errors.quotaExceeded');
        return;
    }
    uploadingFile.value = true;
    try {
        const uploaded = await filesStore.uploadFile(file, undefined, { household: householdFiles.value });
        if (isEdit.value && editTransaction.value) {
            const updated = await store.attachTransactionFile(editTransaction.value.publicId, uploaded.publicId);
            editTransaction.value = updated;
        } else {
            if (pendingFiles.value.some((item) => item.publicId === uploaded.publicId)) return;
            pendingFiles.value = [...pendingFiles.value, toTxFile(uploaded)];
        }
        // photo d'un ticket : montant et date lus sur l'appareil, proposés sans rien remplir d'office
        // remboursement : décompte de prestations (PDF ou photo) ; sinon photo d'un ticket
        if (form.type === 'revenu') void statement.read(file);
        else if (check.kind !== 'pdf') void receipt.read(file, locale.value, todayForUser());
    } catch (e: unknown) {
        localError.message = attachmentError(getErrorMessage(e));
    } finally {
        uploadingFile.value = false;
    }
}

// commerçant lu : tier et catégorie proposés par l'API (mêmes alias, règles et historique que l'import)
watch(
    () => receipt.result.value,
    async (found) => {
        receiptSuggestion.value = null;
        if (!found) return;
        receiptLines.value = found.lines;
        receiptShare.value = found.amount !== null ? { total: found.amount, merchant: found.merchant } : null;
        if (!found.merchant || !form.accountPublicId || form.type !== 'depense') return;
        try {
            const suggestion = await transactionsApi.receiptSuggestion({
                accountPublicId: form.accountPublicId,
                merchant: found.merchant,
                amount: found.amount
            });
            if (receipt.result.value === found) receiptSuggestion.value = suggestion;
        } catch {
            // une proposition qui échoue ne bloque rien : montant et date restent proposés
        }
    }
);

/** Valeurs du ticket à reprendre : tier, catégorie et moyen seulement si le champ est vide. */
const receiptFill = computed(() => {
    const suggestion = receiptSuggestion.value;
    const tier = !form.tierPublicId && suggestion?.tierPublicId ? tiersStore.findByPublicId(suggestion.tierPublicId) : null;
    const category =
        !form.categoryPublicId && suggestion?.categoryPublicId ? categoriesStore.findByPublicId(suggestion.categoryPublicId) : null;
    const method = form.paymentMethodPublicId
        ? null
        : receiptPaymentMethod(receipt.result.value?.paymentKind ?? null, paymentMethodsStore.allKnownItems(), form.accountPublicId);
    return { tier: tier ?? null, category: category ?? null, method };
});

/** Justificatif ajouté à une transaction enregistrée : montant ou date qui ne concordent pas. */
const receiptMismatchText = computed(() => {
    const saved = isEdit.value ? editTransaction.value : null;
    const diff = receiptMismatch(receipt.result.value, saved);
    if (!diff) return null;
    const parts: string[] = [];
    if (diff.amount !== null) parts.push(t('transactionsPage.form.receipt.amount', { amount: formatAmountInput(diff.amount) }));
    if (diff.date !== null) parts.push(t('transactionsPage.form.receipt.date', { date: receiptDate(diff.date) }));
    return t('transactionsPage.form.receipt.mismatch', { values: parts.join(' · ') });
});

function receiptDate(value: string): string {
    return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));
}

/** Libellé de la proposition lue sur le ticket. */
const receiptProposal = computed(() => {
    const found = receipt.result.value;
    if (!found) return '';
    const parts: string[] = [];
    if (found.amount !== null) parts.push(t('transactionsPage.form.receipt.amount', { amount: formatAmountInput(found.amount) }));
    if (found.date !== null) parts.push(t('transactionsPage.form.receipt.date', { date: receiptDate(found.date) }));
    const fill = receiptFill.value;
    if (fill.tier) parts.push(t('transactionsPage.form.receipt.tier', { name: fill.tier.name }));
    else if (found.merchant) parts.push(t('transactionsPage.form.receipt.merchant', { name: found.merchant }));
    if (fill.category) parts.push(t('transactionsPage.form.receipt.category', { name: fill.category.name }));
    if (fill.method) parts.push(t('transactionsPage.form.receipt.paymentMethod', { name: fill.method.label }));
    for (const vat of found.vat ?? [])
        parts.push(t('transactionsPage.form.receipt.vat', { rate: vat.rate, amount: formatAmountInput(vat.amount) }));
    return parts.join(' · ');
});

/** Reprend dans le formulaire ce qui est lu sur le ticket (tier, catégorie et moyen seulement dans un champ vide). */
function applyReceipt() {
    const found = receipt.result.value;
    if (!found) return;
    const fill = receiptFill.value;
    if (found.amount !== null) form.amount = formatAmountInput(found.amount);
    if (found.date !== null) form.operationDate = found.date;
    if (fill.tier) form.tierPublicId = fill.tier.publicId;
    if (fill.category) form.categoryPublicId = fill.category.publicId;
    if (fill.method) form.paymentMethodPublicId = fill.method.publicId;
    receipt.clear();
    activeTab.value = 'operation';
}

async function onPickAttachment(file: FileDto) {
    localError.message = null;
    if (!(await ensureCanAddFile())) return;
    if (attachedFiles.value.some((item) => item.publicId === file.publicId)) {
        localError.message = t('transactionsPage.form.attachments.alreadyLinked');
        return;
    }
    try {
        if (isEdit.value && editTransaction.value) {
            const updated = await store.attachTransactionFile(editTransaction.value.publicId, file.publicId);
            editTransaction.value = updated;
        } else {
            pendingFiles.value = [...pendingFiles.value, toTxFile(file)];
        }
    } catch (e: unknown) {
        localError.message = attachmentError(getErrorMessage(e));
    }
}

async function onDetachAttachment(file: TransactionFile) {
    localError.message = null;
    if (!canEditFiles.value) return;
    if (!isEdit.value) {
        pendingFiles.value = pendingFiles.value.filter((item) => item.publicId !== file.publicId);
        return;
    }
    if (!editTransaction.value) return;
    try {
        await store.detachTransactionFile(editTransaction.value.publicId, file.publicId);
        editTransaction.value = {
            ...editTransaction.value,
            files: attachedFiles.value.filter((item) => item.publicId !== file.publicId)
        };
    } catch (e: unknown) {
        const err = AppError.fromUnknown(e);
        localError.message = err.status === 404 ? t('transactionsPage.errors.notFound') : attachmentError(err.message);
    }
}

/** Transaction à jour (cache du store) : porte la nature fiscale après un geste. */
const liveTransaction = computed(() => {
    const current = editTransaction.value;
    if (!current) return null;
    return store.allKnownItems().find((item) => item.publicId === current.publicId) ?? current;
});

/** Dette partagée proposée depuis le ticket : moitié du montant enregistré (sinon du total lu), transaction liée. */
const receiptSharePrefill = computed(() => {
    const tx = liveTransaction.value;
    const read = receiptShare.value;
    if (!tx || !read || form.type !== 'depense') return null;
    const amount = receiptSharedDebtAmount(tx.amount ?? read.total);
    if (amount === null) return null;
    return { transactionPublicId: tx.publicId, label: (read.merchant ?? tx.label ?? '').slice(0, 200), amount, currency: tx.currency };
});

/** Nature par défaut de la catégorie choisie dans le formulaire (suggestion, jamais appliquée seule). */
const categoryTaxNature = computed(() => categoriesStore.findByPublicId(form.categoryPublicId ?? '')?.taxNature ?? null);

/** Nature fiscale effective de la transaction (confirmée, sinon suggérée par la catégorie). */
const effectiveTaxNature = computed(() => {
    const current = liveTransaction.value;
    if (!current) return null;
    return resolveTaxNature({ taxNature: current.taxNature, taxNatureStatus: current.taxNatureStatus }, categoryTaxNature.value).code;
});

/** Sur un compte reçu en partage, la nature fiscale appartient au propriétaire : le bloc n'est pas affiché. */
const canSetTaxNature = computed(
    () => !!liveTransaction.value && canSetTransactionTaxNature(liveTransaction.value, accountsStore.accounts)
);

async function onTaxNatureChange(payload: SetTransactionTaxNaturePayload) {
    localError.message = null;
    if (!editTransaction.value || !canEditFiles.value || !canSetTaxNature.value) return;
    try {
        await store.setTransactionTaxNature(editTransaction.value.publicId, payload);
    } catch (e: unknown) {
        const err = AppError.fromUnknown(e);
        localError.message = err.status === 404 ? t('transactionsPage.errors.notFound') : err.message;
    }
}

/** Proposition lue sur le décompte de prestations. */
const statementProposal = computed(() => {
    const found = statement.result.value;
    if (!found) return null;
    const parts: string[] = [];
    if (found.reimbursed !== null)
        parts.push(t('transactionsPage.form.statement.reimbursed', { amount: formatAmountInput(found.reimbursed) }));
    if (found.invoiced !== null) parts.push(t('transactionsPage.form.statement.invoiced', { amount: formatAmountInput(found.invoiced) }));
    if (found.date !== null) parts.push(t('transactionsPage.form.receipt.date', { date: receiptDate(found.date) }));
    if (statementSetsNature.value) parts.push(t('transactionsPage.form.statement.nature'));
    return t('transactionsPage.form.statement.found', { values: parts.join(' · ') });
});

/** La nature « remboursement de frais médicaux » n'est proposée que sur un remboursement enregistré sans nature. */
const statementSetsNature = computed(
    () => isEdit.value && !!liveTransaction.value && canSetTaxNature.value && !liveTransaction.value.taxNature
);

/** Reprend le décompte : montant et date (nouvelle saisie), libellé vide, facture proposée et nature. */
async function applyStatement() {
    const found = statement.result.value;
    if (!found) return;
    if (!isEdit.value) {
        if (found.reimbursed !== null) form.amount = formatAmountInput(found.reimbursed);
        if (found.date !== null) form.operationDate = found.date;
    }
    if (!form.label.trim() && found.insurer) form.label = found.insurer;
    statementInvoiced.value = found.invoiced;
    const setNature = statementSetsNature.value;
    statement.clear();
    activeTab.value = 'operation';
    if (setNature) await onTaxNatureChange({ taxNature: 'medicalReimbursement' });
}

/** La ventilation pose la catégorie de la plus grosse part : le formulaire la reprend, sinon l'enregistrer la retirerait. */
function onSplitChanged(result: TransactionSplitResult) {
    form.categoryPublicId = result.categoryPublicId ?? '';
}

function onOpenAttachment(file: TransactionFile) {
    previewFile.value = file;
    previewOpen.value = true;
}
</script>

<template>
    <AppModalTabs
        v-model="open"
        v-model:tab="activeTab"
        class="tx-form-modal"
        :title="isEdit ? t('transactionsPage.form.editTitle') : t('transactionsPage.form.createTitle')"
        :subtitle="t('transactionsPage.form.subtitle')"
        :tabs="formTabs"
        :height="720"
        :max-width="640"
    >
        <AppAlert v-if="localError.message" type="error" class="mb-4" closable @dismiss="localError.message = null">
            {{ localError.message }}
        </AppAlert>
        <ReadValueHint
            :reading="receipt.reading.value"
            :found="receipt.result.value ? t('transactionsPage.form.receipt.found', { values: receiptProposal }) : null"
            :failed="receipt.failed.value"
            :reading-text="t('transactionsPage.form.receipt.reading')"
            :nothing-text="t('transactionsPage.form.receipt.nothing')"
            @apply="applyReceipt"
            @dismiss="receipt.clear()"
        />
        <ReadValueHint
            :reading="statement.reading.value"
            :found="statementProposal"
            :failed="statement.failed.value"
            :reading-text="t('transactionsPage.form.statement.reading')"
            :nothing-text="t('transactionsPage.form.statement.nothing')"
            @apply="applyStatement"
            @dismiss="statement.clear()"
        />
        <AppAlert v-if="receiptMismatchText" type="warning" class="mb-4" data-test="tx-receipt-mismatch">
            {{ receiptMismatchText }}
        </AppAlert>

        <AppAlert v-if="sourceAccount?.isFamily" type="info" class="mb-4">
            {{ t('sharesPage.familyClass') }}
        </AppAlert>
        <template #panel-operation>
            <AppModalPanelScroll>
                <TransactionForm
                    section="operation"
                    :form="form"
                    :is-edit="isEdit"
                    :account-items="accountItems"
                    :counterparty-items="counterpartyItems"
                    :type-items="typeItems"
                    :payment-method-items="paymentMethodItems"
                    :category-items="categoryItems"
                    :recurrence-items="recurrenceItems"
                    :savings-goal-items="savingsGoalItems"
                    :asset-items="assetItems"
                    :field-errors="fieldErrors"
                    :archived-hint="archivedHint"
                    :counterparty-hint="counterpartyHint"
                    :recurrence-planned-amount="recurrencePlannedAmount"
                    :exchange="exchangePair"
                    :savings-goal-hint="savingsGoalHint"
                />
                <button
                    v-if="showUnlinkFromBudget"
                    type="button"
                    class="su-btn su-btn--danger su-btn--sm tx-form-modal__unlink"
                    :disabled="store.acting"
                    @click="emit('unlink')"
                >
                    <UnlinkIcon :size="16" stroke-width="1.6" />
                    {{ t('transactionsPage.envelope.unlinkLink') }}
                </button>
            </AppModalPanelScroll>
        </template>

        <template #panel-classification>
            <AppModalPanelScroll>
                <TransactionForm
                    section="classification"
                    :form="form"
                    :is-edit="isEdit"
                    :account-items="accountItems"
                    :counterparty-items="counterpartyItems"
                    :type-items="typeItems"
                    :payment-method-items="paymentMethodItems"
                    :category-items="categoryItems"
                    :recurrence-items="recurrenceItems"
                    :savings-goal-items="savingsGoalItems"
                    :asset-items="assetItems"
                    :field-errors="fieldErrors"
                    :category-hint="isSharedAccount ? t('transactionsPage.form.categoryPersonalHint') : null"
                    :tags-hint="isSharedAccount ? t('transactionsPage.form.tagsPersonalHint') : null"
                    :tier-hint="tierHint"
                    :savings-goal-hint="savingsGoalHint"
                    :asset-hint="assetHint"
                />
                <TransactionSplit
                    v-if="isEdit && liveTransaction && form.type === 'depense' && liveTransaction.amount !== null && canEditFiles"
                    :transaction="liveTransaction"
                    :disabled="store.acting"
                    :family="familyOnly"
                    :proposed-rows="receiptSplitRows(receiptLines, liveTransaction.amount)"
                    @changed="onSplitChanged"
                />
                <TransactionTaxNature
                    v-if="isEdit && liveTransaction && form.type !== 'transfert' && canSetTaxNature"
                    :tax-nature="liveTransaction.taxNature"
                    :tax-nature-status="liveTransaction.taxNatureStatus"
                    :tax-beneficiary="liveTransaction.taxBeneficiary"
                    :tier-public-id="liveTransaction.tierPublicId"
                    :transaction-public-id="liveTransaction.publicId"
                    :category-nature="categoryTaxNature"
                    :transaction-type="form.type"
                    :disabled="store.acting || !canEditFiles"
                    @change="onTaxNatureChange"
                />
                <TransactionReimbursements
                    v-if="isEdit && liveTransaction && (form.type === 'depense' || form.type === 'revenu')"
                    :public-id="liveTransaction.publicId"
                    :transaction-type="form.type"
                    :effective-nature="effectiveTaxNature"
                    :statement-invoiced="statementInvoiced"
                    :disabled="store.acting || !canEditFiles"
                />
                <TransactionInternalTransfer
                    v-if="isEdit && liveTransaction && (form.type === 'depense' || form.type === 'revenu')"
                    :public-id="liveTransaction.publicId"
                    :disabled="store.acting || !canEditFiles"
                />
                <TransactionBudgetEvents
                    v-if="isEdit && liveTransaction && form.type === 'depense'"
                    :transaction-public-id="liveTransaction.publicId"
                    :disabled="store.acting || !canEditFiles"
                />
                <p v-if="isEdit && receiptSharePrefill" class="tx-form__receipt-share">
                    <button
                        type="button"
                        class="su-btn su-btn--ghost su-btn--sm"
                        data-test="tx-receipt-share"
                        :disabled="store.acting"
                        @click="receiptShareOpen = true"
                    >
                        {{ t('transactionsPage.form.receipt.share', { amount: formatAmountInput(receiptSharePrefill.amount) }) }}
                    </button>
                </p>
                <button
                    v-if="showUnlinkFromBudget"
                    type="button"
                    class="su-btn su-btn--danger su-btn--sm tx-form-modal__unlink"
                    :disabled="store.acting"
                    @click="emit('unlink')"
                >
                    <UnlinkIcon :size="16" stroke-width="1.6" />
                    {{ t('transactionsPage.envelope.unlinkLink') }}
                </button>
            </AppModalPanelScroll>
        </template>

        <template #panel-attachments>
            <AppModalPanelScroll>
                <TransactionAttachments
                    :files="attachedFiles"
                    :library="filesStore.items"
                    :can-edit="canEditFiles"
                    :household="householdFiles"
                    :uploading="uploadingFile"
                    :acting="store.acting"
                    @upload="onUploadAttachment"
                    @pick="onPickAttachment"
                    @detach="onDetachAttachment"
                    @open="onOpenAttachment"
                />
            </AppModalPanelScroll>
        </template>

        <template #footer="{ close }">
            <button
                v-if="isEdit && ruleSeed"
                type="button"
                class="su-btn su-btn--ghost tx-form__rule"
                :disabled="store.acting"
                @click="ruleOpen = true"
            >
                {{ t('transactionsPage.actions.createRule') }}
            </button>
            <button type="button" class="su-btn" :disabled="store.acting" @click="close">
                {{ t('common.cancel') }}
            </button>
            <button type="button" class="su-btn su-btn--ink" :disabled="store.acting || !canSave" @click="onSave">
                {{ t('common.save') }}
            </button>
        </template>
    </AppModalTabs>

    <PeriodUnlockModal :unlock="periodUnlock" />
    <TransactionFilePreviewModal v-model="previewOpen" :file="previewFile" />
    <RuleFormModal v-model="ruleOpen" :seed="ruleSeed" />
    <SharedDebtFormModal v-if="receiptSharePrefill" v-model="receiptShareOpen" :prefill="receiptSharePrefill" />
</template>

<style scoped>
/* « Créer une règle » : action secondaire, poussée à gauche du pied de la modale */
.tx-form__rule {
    margin-right: auto;
}

/* « Délier la transaction » : bouton danger discret, aligné à gauche sous les champs */
.tx-form-modal__unlink {
    margin: 24px 0 4px;
}
</style>

<!-- Non scopé : la fenêtre est téléportée ; onglets de la modale en texte souligné (kit Swiss). -->
<style>
.tx-form-modal .app-modal-tabs__toolbar {
    padding: 0 24px 0;
    border-bottom: 1px solid var(--line);
}

.tx-form-modal .app-modal-tabs__nav {
    gap: 22px;
}

.tx-form-modal .app-modal-tabs__tab {
    height: 40px;
    padding: 0;
    border-radius: 0;
    background: transparent;
    color: var(--gray);
    font-size: 14px;
    font-weight: 400;
    letter-spacing: 0;
}

.tx-form-modal .app-modal-tabs__tab:hover:not(:disabled):not(.is-active) {
    background: transparent;
    color: var(--ink);
}

.tx-form-modal .app-modal-tabs__tab.is-active {
    background: transparent;
    color: var(--ink);
    font-weight: 700;
    box-shadow: inset 0 -2px 0 var(--ink);
}

.tx-form-modal .app-modal-tabs__tab svg {
    display: none;
}

.tx-form-modal .app-modal-tabs__chip,
.tx-form-modal .app-modal-tabs__tab.is-active .app-modal-tabs__chip {
    border-radius: 0;
    background: var(--blue-btn);
    color: #fff;
    font-weight: 700;
}

/* la toolbar porte déjà le filet 2 px : pas de second filet sous l'en-tête */
.tx-form-modal .app-modal-base__header + .app-divider {
    display: none;
}
</style>
