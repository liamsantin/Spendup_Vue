<script setup lang="ts">
/**
 * Création / édition d’un passif (`AppModalBase`). En édition : devise figée, interrupteur « Annulé ».
 */
import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';
import { todayYmdInTimeZone } from '@/features/accounts/format';
import { useAssetsStore } from '@/features/assets';
import FamilyShareSwitch from '@/features/family/components/FamilyShareSwitch.vue';
import { inScope } from '@/features/family/scope';
import { formatLiabilityAmount } from '@/features/liabilities/format';
import { useLiabilitiesStore } from '@/features/liabilities/stores/liabilities-store';
import { formatPlannedAmount } from '@/features/recurring-payments/format';
import { useRecurringPaymentsStore } from '@/features/recurring-payments/stores/recurring-payments-store';
import {
    buildCreateLiabilityPayload,
    buildUpdateLiabilityPayload,
    emptyLiabilityFormFields,
    isLiabilityFormDirty,
    liabilityToFormFields,
    type LiabilityFormFields,
    type LiabilityPayloadErrorCode
} from '@/features/liabilities/payload';
import type { Liability } from '@/features/liabilities/types';
import type { LoanReading } from '@/features/ocr/readers/loan-contract';
import { useUserSettingsStore } from '@/features/user-settings';
import DocumentReadButton from '@/features/ocr/components/DocumentReadButton.vue';
import DocumentCapture from '@/features/ocr/components/DocumentCapture.vue';
import DocumentDemoSample from '@/features/ocr/components/DocumentDemoSample.vue';
import ReadValueHint from '@/features/ocr/components/ReadValueHint.vue';
import { readLoanContract } from '@/features/ocr/readers/loan-contract';
import { useDocumentReading } from '@/features/ocr/useDocumentReading';
import { applyLoanToForm } from '@/features/liabilities/document-reading';
import { matchTier } from '@/features/recurring-payments/document-reading';
import { emptyTierFormFields } from '@/features/tiers/payload';
import { useTiersStore } from '@/features/tiers/stores/tiers-store';
import LiabilityForm, { type LiabilityFormFieldErrors } from '@/features/liabilities/components/forms/LiabilityForm.vue';

const props = defineProps<{
    modelValue: boolean;
    liability?: Liability | null;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    saved: [liability: Liability];
}>();

const { t, locale } = useI18n();
const store = useLiabilitiesStore();
const assetsStore = useAssetsStore();
const recurringStore = useRecurringPaymentsStore();
const settings = useUserSettingsStore();
const tiersStore = useTiersStore();

const isEditSession = ref(false);
const editTarget = ref<Liability | null>(null);
const isEdit = computed(() => isEditSession.value || !!props.liability);

const localError = reactive({ message: null as string | null });
const fieldErrors = reactive<LiabilityFormFieldErrors>({});
const form = reactive<LiabilityFormFields>(emptyLiabilityFormFields());

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const liveLiability = computed(() => {
    const id = editTarget.value?.publicId;
    if (!id) return editTarget.value;
    return store.findByPublicId(id) ?? editTarget.value;
});

/** Actifs actifs du user (+ l’actif déjà lié, même vendu) : « nom · type ». */
const assetItems = computed(() => {
    const none = [{ title: t('liabilitiesPage.form.noAsset'), value: '' }];
    const currentId = form.assetPublicId;
    // l’actif logique d’abord : un bien pour une hypothèque, un véhicule pour un leasing
    const preferred = form.type === 'hypotheque' ? 'immobilier' : form.type === 'leasing' ? 'vehicule' : null;
    const items = assetsStore
        .allKnownItems()
        .filter(
            (asset) => (form.family ? asset.isFamily === true : asset.isFamily !== true) && (asset.isActive || asset.publicId === currentId)
        )
        .sort((a, b) => Number(b.type === preferred) - Number(a.type === preferred) || a.name.localeCompare(b.name))
        .map((asset) => ({ title: `${asset.name} · ${t(`assetsPage.types.${asset.type}`)}`, value: asset.publicId }));
    return [...none, ...items];
});

/** Charges récurrentes actives, dans la devise du passif (+ celle déjà liée) : celles de type leasing ou crédit d’abord. */
const expenseItems = computed(() => {
    const none = [{ title: t('liabilitiesPage.form.noRecurringExpense'), value: '' }];
    // liée à l'ouverture : elle reste proposée, même arrêtée
    const linkedId = editTarget.value?.recurringExpensePublicId ?? null;
    const currency = form.currency || settings.current.defaultCurrency;
    const rank = (type: string) => (type === 'leasing' || type === 'credit' ? 0 : 1);
    const items = [...recurringStore.expenses]
        .filter(
            (expense) =>
                (form.family ? expense.isFamily === true : expense.isFamily !== true) &&
                (expense.publicId === linkedId || (expense.isActive && expense.currency === currency))
        )
        .sort((a, b) => rank(a.expenseType) - rank(b.expenseType) || a.name.localeCompare(b.name))
        .map((expense) => ({
            title: `${expense.name} · ${formatPlannedAmount(expense.plannedAmount, expense.currency, locale.value)}`,
            value: expense.publicId
        }));
    return [...none, ...items];
});

const currencyHint = computed(() => {
    if (isEdit.value) return t('liabilitiesPage.form.currencyLockedHint');
    return t('liabilitiesPage.form.currencyDefaultHint', { currency: settings.current.defaultCurrency });
});

const remainingHint = computed(() => {
    const current = liveLiability.value;
    if (!isEdit.value || !current) return t('liabilitiesPage.form.remainingCreateHint');
    return t('liabilitiesPage.form.remainingEditHint', {
        repaid: formatLiabilityAmount(current.repaidAmount, current.currency, locale.value)
    });
});

const canSave = computed(() => {
    if (!isEdit.value || !editTarget.value) return true;
    return isLiabilityFormDirty(editTarget.value, form);
});

const modalTitle = computed(() => {
    if (!isEdit.value) return t('liabilitiesPage.form.createTitle');
    return liveLiability.value?.name || t('liabilitiesPage.form.editTitle');
});

// --- Lecture d'un contrat de prêt ou d'un contrat hypothécaire (lot 4, phase 6), sur l'appareil seulement.
const fileInput = ref<HTMLInputElement | null>(null);
const documentReading = useDocumentReading<File, LoanReading>((file, signal) => readLoanContract(file, { locale: locale.value, signal }));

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
    const loan = documentReading.result.value;
    if (!loan) return null;
    const currency = form.currency || settings.current.defaultCurrency;
    const parts: string[] = [t(`liabilitiesPage.form.read.kinds.${loan.kind}`)];
    if (loan.lender) parts.push(loan.lender);
    if (loan.amount !== null) parts.push(formatLiabilityAmount(loan.amount, currency, locale.value));
    if (loan.interestRate !== null) parts.push(t('liabilitiesPage.form.read.rate', { rate: loan.interestRate }));
    if (loan.endDate) parts.push(t('liabilitiesPage.form.read.end', { date: loan.endDate }));
    if (loan.tranches.length > 1) parts.push(t('liabilitiesPage.form.read.tranches', { n: loan.tranches.length }, loan.tranches.length));
    if (loan.monthlyPayment !== null)
        parts.push(t('liabilitiesPage.form.read.monthly', { amount: formatLiabilityAmount(loan.monthlyPayment, currency, locale.value) }));
    if (loan.yearlyAmortization !== null)
        parts.push(
            t('liabilitiesPage.form.read.amortization', { amount: formatLiabilityAmount(loan.yearlyAmortization, currency, locale.value) })
        );
    return t('liabilitiesPage.form.read.found', { values: parts.join(' · ') });
});

/** Prêteur : retrouvé par nom, sinon créé au clic « Appliquer ». */
async function lenderTierFor(name: string | null): Promise<string | null> {
    if (!name) return null;
    // dans l'annuaire du foyer pour un passif commun, sinon dans le sien
    const find = async (term: string) =>
        matchTier(
            (await tiersStore.searchForPicker(term)).filter((tier) => inScope(tier, form.family)),
            name,
            null
        );
    const known = (await find(name)) ?? (await find(''));
    if (known) return known.publicId;
    const created = await tiersStore.createTier({ ...emptyTierFormFields('company'), name, family: form.family });
    return created.publicId;
}

async function applyDocument() {
    const loan = documentReading.result.value;
    if (!loan) return;
    try {
        applyLoanToForm(form, loan, await lenderTierFor(loan.lender));
        documentReading.clear();
    } catch (e: unknown) {
        localError.message = getErrorMessage(AppError.fromUnknown(e));
    }
}

function clearFieldErrors() {
    for (const key of Object.keys(fieldErrors) as (keyof LiabilityFormFieldErrors)[]) fieldErrors[key] = null;
}

function applyPayloadError(code: LiabilityPayloadErrorCode, field?: string) {
    const message = t(`liabilitiesPage.form.errors.${code}`);
    if (field) {
        (fieldErrors as Record<string, string | null>)[field] = message;
        return;
    }
    localError.message = message;
}

function resetForm() {
    localError.message = null;
    clearFieldErrors();
    const current = editTarget.value;
    if (current) {
        Object.assign(form, liabilityToFormFields(current));
        return;
    }
    Object.assign(
        form,
        emptyLiabilityFormFields({
            currency: settings.current.defaultCurrency,
            startDate: todayYmdInTimeZone(settings.current.timezone)
        })
    );
}

watch(
    () => props.modelValue,
    (value) => {
        if (!value) return;
        isEditSession.value = !!props.liability;
        editTarget.value = props.liability ?? null;
        documentReading.clear();
        resetForm();
        if (!assetsStore.initialized) {
            void assetsStore.loadList({ active: true }).catch(() => undefined);
        }
        if (!recurringStore.initializedExpenses) {
            void recurringStore.loadExpenses().catch(() => undefined);
        }
    }
);

function setFamilyShared(value: boolean) {
    form.family = value;
    if (!assetItems.value.some((item) => item.value === form.assetPublicId)) form.assetPublicId = '';
    if (!expenseItems.value.some((item) => item.value === form.recurringExpensePublicId)) form.recurringExpensePublicId = '';
    form.lenderTierPublicId = '';
}

// une charge d'une autre devise ne rembourse pas ce passif : l'API la refuse
watch(
    () => form.currency,
    () => {
        if (!recurringStore.initializedExpenses) return;
        if (!expenseItems.value.some((item) => item.value === form.recurringExpensePublicId)) form.recurringExpensePublicId = '';
    }
);

async function onSave() {
    if (isEdit.value && !canSave.value) return;
    localError.message = null;
    clearFieldErrors();
    const built = isEdit.value
        ? buildUpdateLiabilityPayload(form, { lockedCurrency: editTarget.value?.currency ?? null })
        : buildCreateLiabilityPayload(form);
    if (!built.ok) {
        applyPayloadError(built.code, built.field);
        return;
    }
    try {
        const saved =
            isEdit.value && editTarget.value
                ? await store.updateLiability(editTarget.value.publicId, form, { lockedCurrency: editTarget.value.currency })
                : await store.createLiability(form);
        emit('saved', saved);
        open.value = false;
    } catch (e: unknown) {
        const err = AppError.fromUnknown(e);
        localError.message = err.status === 404 ? t('liabilitiesPage.errors.notFound') : getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="modalTitle"
        :subtitle="t('liabilitiesPage.form.subtitle')"
        :max-width="640"
        :height="800"
        scrollable
        mobile-layout="fullscreen"
    >
        <AppAlert v-if="localError.message" type="error" class="mb-4" closable @dismiss="localError.message = null">
            {{ localError.message }}
        </AppAlert>

        <div v-if="!isEdit" class="liability-read-document">
            <DocumentReadButton
                :reading="documentReading.reading.value"
                :label="t('liabilitiesPage.form.read.button')"
                @read="pickDocument"
            />
            <DocumentDemoSample kind="loan" :disabled="documentReading.reading.value" @pick="documentReading.read" />
            <DocumentCapture :disabled="documentReading.reading.value" @pick="documentReading.read" />
            <span class="liability-read-document__hint">{{ t('liabilitiesPage.form.read.hint') }}</span>
            <input
                ref="fileInput"
                type="file"
                accept="image/*,application/pdf"
                hidden
                :aria-label="t('liabilitiesPage.form.read.button')"
                @change="onDocumentPicked"
            />
        </div>
        <ReadValueHint
            :reading="documentReading.reading.value"
            :found="documentProposalText"
            :failed="documentReading.failed.value"
            :reading-text="t('ocr.reading')"
            :nothing-text="t('liabilitiesPage.form.read.nothing')"
            @apply="applyDocument"
            @dismiss="documentReading.clear()"
        />
        <FamilyShareSwitch v-if="!isEdit" :model-value="form.family" kind="liability" @update:model-value="setFamilyShared" />
        <LiabilityForm
            :form="form"
            :is-edit="isEdit"
            :asset-items="assetItems"
            :expense-items="expenseItems"
            :field-errors="fieldErrors"
            :currency-hint="currencyHint"
            :remaining-hint="remainingHint"
        />

        <template #footer="{ close }">
            <button type="button" class="su-btn" :disabled="store.acting" @click="close">
                {{ t('common.cancel') }}
            </button>
            <button type="button" class="su-btn su-btn--ink" :disabled="store.acting || !canSave" @click="onSave">
                {{ t('common.save') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.liability-read-document {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    margin-bottom: 16px;
}

.liability-read-document__hint {
    color: var(--gray);
    font-size: 13px;
}
</style>
