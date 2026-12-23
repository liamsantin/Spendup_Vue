<script setup lang="ts">
/**
 * Création / modification d'une opération de placement (propriétaire du compte seulement).
 * Achat / vente / dépôt / retrait : quantité + prix (total auto = q × p, modifiable) ; dividende / frais : total seul.
 * `transactionPublicId` (jambe cash) n'a pas encore de sélecteur : `null` à la création, conservé tel quel en modification.
 */
import { computed, reactive, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppDatePicker from '@/components/shared/date-picker/AppDatePicker.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';
import { useTodayYmd } from '@/utils/helpers/today';
import { useUserSettingsStore } from '@/features/user-settings';
import { instrumentLabel, isOperationType, operationNeedsQuantity } from '@/features/investments/format';
import {
    buildSaveOperationPayload,
    emptyOperationFormFields,
    isOperationFormDirty,
    operationToFormFields,
    suggestedOperationTotal,
    type InvestmentPayloadErrorCode,
    type OperationFormFields
} from '@/features/investments/payload';
import { useInstrumentsStore } from '@/features/investments/stores/instruments-store';
import { useInvestmentsStore } from '@/features/investments/stores/investments-store';
import { OPERATION_NOTES_MAX, OPERATION_TYPES, type InstrumentCurrency, type InvestmentOperation } from '@/features/investments/types';
import InstrumentPicker from '@/features/investments/components/forms/InstrumentPicker.vue';
import {
    applyOperationToForm,
    matchInstrumentByIsin,
    operationProposal,
    pickPortfolioPosition,
    portfolioProposals,
    type OperationProposal
} from '@/features/investments/document-reading';
import type { Instrument } from '@/features/investments/types';
import DocumentReadButton from '@/features/ocr/components/DocumentReadButton.vue';
import DocumentCapture from '@/features/ocr/components/DocumentCapture.vue';
import DocumentDemoSample from '@/features/ocr/components/DocumentDemoSample.vue';
import ReadValueHint from '@/features/ocr/components/ReadValueHint.vue';
import { readSecurities } from '@/features/ocr/readers/securities';
import { useDocumentReading } from '@/features/ocr/useDocumentReading';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

// Ids des champs : chaque <label> visible est relié à son champ (WCAG 1.3.1, 3.3.2).
const fieldId = useId();

type FieldErrors = Partial<Record<keyof OperationFormFields, string | null>>;

const props = withDefaults(
    defineProps<{
        modelValue: boolean;
        accountPublicId: string;
        operation?: InvestmentOperation | null;
        /** Instrument présélectionné à la création. */
        defaultInstrumentPublicId?: string | null;
        /** Devise proposée pour un instrument créé à la volée. */
        defaultCurrency?: InstrumentCurrency | null;
    }>(),
    {
        operation: null,
        defaultInstrumentPublicId: null,
        defaultCurrency: null
    }
);

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    saved: [operation: InvestmentOperation];
}>();

const { t, locale } = useI18n();
const store = useInvestmentsStore();
const instruments = useInstrumentsStore();
const settings = useUserSettingsStore();

const form = reactive<OperationFormFields>(emptyOperationFormFields());
const fieldErrors = reactive<FieldErrors>({});
const localError = reactive({ message: null as string | null });
/** `true` dès que l'utilisateur saisit lui-même le total : on cesse alors de le recalculer. */
const totalTouched = ref(false);

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const isEdit = computed(() => !!props.operation);
const today = useTodayYmd(() => settings.current.timezone);
const canSave = computed(() => !props.operation || isOperationFormDirty(props.operation, form));
const needsQuantity = computed(() => isOperationType(form.type) && operationNeedsQuantity(form.type));

const typeItems = computed(() => OPERATION_TYPES.map((value) => ({ title: t(`investmentsPage.operationTypes.${value}`), value })));

const instrumentCurrency = computed(() => {
    const id = form.instrumentPublicId;
    if (!id) return null;
    if (props.operation?.instrument.publicId === id) return props.operation.currency;
    return instruments.findByPublicId(id)?.currency ?? null;
});

const fallbackInstrumentLabel = computed(() => {
    const op = props.operation;
    return op && op.instrument.publicId === form.instrumentPublicId ? instrumentLabel(op.instrument) : undefined;
});

const dateModel = computed({
    get: () => form.operationDate,
    set: (value: string | null) => {
        form.operationDate = value;
    }
});

// --- Lecture d'un avis d'exécution ou d'un relevé de portefeuille (lot 4, phase 6), sur l'appareil seulement.
type DocumentProposal = {
    proposal: OperationProposal;
    instrument: Instrument | null;
    positions: number;
    /** Relevé : positions à instrument connu, à créer d'un coup (plus d'une). */
    batch: { proposal: OperationProposal; instrument: Instrument }[];
};
const creatingBatch = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);

/** Instruments connus pour ces ISIN : la première page de la liste, puis une recherche par ISIN manquant (10 au plus). */
async function knownInstruments(isins: readonly string[]): Promise<Instrument[]> {
    const known = await instruments.searchForPicker('').catch(() => [] as Instrument[]);
    for (const isin of isins.filter((value) => !matchInstrumentByIsin(known, value)).slice(0, 10)) {
        known.push(...(await instruments.searchForPicker(isin).catch(() => [] as Instrument[])));
    }
    return known;
}

const documentReading = useDocumentReading<File, DocumentProposal>(async (file, signal) => {
    const reading = await readSecurities(file, { locale: locale.value, signal });
    if (!reading) return null;
    const isins = reading.kind === 'execution' ? (reading.isin ? [reading.isin] : []) : reading.positions.map((p) => p.isin);
    const known = await knownInstruments(isins);
    const selectedIsin = form.instrumentPublicId ? (instruments.findByPublicId(form.instrumentPublicId)?.isin ?? null) : null;
    const position = reading.kind === 'portfolio' ? pickPortfolioPosition(reading, known, selectedIsin) : null;
    const proposal = operationProposal(reading, position);
    if (!proposal) return null;
    return {
        proposal,
        instrument: matchInstrumentByIsin(known, proposal.isin),
        positions: reading.kind === 'portfolio' ? reading.positions.length : 1,
        batch: reading.kind === 'portfolio' ? portfolioProposals(reading, known) : []
    };
});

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
    const { proposal } = found;
    const currency = proposal.currency ?? '';
    const parts: string[] = [t(`investmentsPage.operationTypes.${proposal.type}`)];
    if (proposal.name) parts.push(proposal.name);
    if (proposal.isin) parts.push(proposal.isin);
    if (proposal.quantity !== null && proposal.price !== null)
        parts.push(`${proposal.quantity} × ${currency} ${proposal.price}`.replace(/\s+/g, ' '));
    else if (proposal.quantity !== null) parts.push(String(proposal.quantity));
    if (proposal.total !== null)
        parts.push(t('investmentsPage.operationForm.read.total', { amount: `${currency} ${proposal.total.toFixed(2)}`.trim() }));
    if (proposal.date) parts.push(proposal.date);
    if (found.positions > 1) parts.push(t('investmentsPage.operationForm.read.positions', { n: found.positions }, found.positions));
    if (!found.instrument) parts.push(t('investmentsPage.operationForm.read.unknownInstrument'));
    return t('investmentsPage.operationForm.read.found', { values: parts.join(' · ') });
});

function applyDocument() {
    const found = documentReading.result.value;
    if (!found) return;
    const totalSet = applyOperationToForm(form, found.proposal, found.instrument?.publicId ?? null, today.value, (fees) =>
        t('investmentsPage.operationForm.read.feesNote', { amount: fees.toFixed(2) })
    );
    totalTouched.value = totalSet;
    documentReading.clear();
}

/** Crée une opération « dépôt » par position reconnue du relevé ; s'arrête à la première erreur (les précédentes restent). */
async function createBatch() {
    const found = documentReading.result.value;
    if (!found || found.batch.length < 2 || store.acting || creatingBatch.value) return;
    clearErrors();
    creatingBatch.value = true;
    const context = { today: today.value };
    let last: InvestmentOperation | null = null;
    let created = 0;
    try {
        for (const item of found.batch) {
            const fields = emptyOperationFormFields({
                instrumentPublicId: item.instrument.publicId,
                type: 'depot',
                operationDate: today.value
            });
            applyOperationToForm(fields, item.proposal, item.instrument.publicId, today.value, () => '');
            fields.totalAmount = suggestedOperationTotal(fields);
            last = await store.createOperation(props.accountPublicId, fields, context);
            created += 1;
        }
        documentReading.clear();
        if (last) emit('saved', last);
        open.value = false;
    } catch (e: unknown) {
        localError.message = t('investmentsPage.operationForm.read.batchFailed', {
            done: created,
            total: found.batch.length,
            error: getErrorMessage(e)
        });
    } finally {
        creatingBatch.value = false;
    }
}

function clearErrors() {
    localError.message = null;
    for (const key of Object.keys(fieldErrors) as (keyof OperationFormFields)[]) fieldErrors[key] = null;
}

function applyError(code: InvestmentPayloadErrorCode, field?: string) {
    const message = t(`investmentsPage.errors.${code}`);
    if (field && field in form && field !== 'transactionPublicId') {
        fieldErrors[field as keyof OperationFormFields] = message;
        return;
    }
    localError.message = message;
}

function resetForm() {
    clearErrors();
    if (props.operation) {
        Object.assign(form, operationToFormFields(props.operation));
        const suggested = suggestedOperationTotal(form);
        totalTouched.value = !!form.totalAmount.trim() && Number(form.totalAmount) !== Number(suggested);
        return;
    }
    Object.assign(
        form,
        emptyOperationFormFields({
            instrumentPublicId: props.defaultInstrumentPublicId ?? '',
            type: 'achat',
            operationDate: today.value
        })
    );
    totalTouched.value = false;
}

watch(
    () => props.modelValue,
    (value) => {
        if (!value) return;
        documentReading.clear();
        resetForm();
    },
    { immediate: true }
);

// Total auto = quantité × prix tant que l'utilisateur ne l'a pas saisi lui-même.
watch(
    () => [form.quantity, form.unitPrice, form.type] as const,
    () => {
        if (!needsQuantity.value || totalTouched.value) return;
        form.totalAmount = suggestedOperationTotal(form);
    }
);

function onTotalInput(value: string) {
    form.totalAmount = value;
    totalTouched.value = !!value.trim();
    if (!totalTouched.value && needsQuantity.value) form.totalAmount = suggestedOperationTotal(form);
}

function onTypeChange(value: string) {
    if (!isOperationType(value)) return;
    const wasQuantity = needsQuantity.value;
    form.type = value;
    if (wasQuantity && !operationNeedsQuantity(value)) {
        // Dividende / frais : ni quantité ni prix, le total est saisi.
        form.quantity = '';
        form.unitPrice = '';
        form.totalAmount = '';
        totalTouched.value = false;
    } else if (!wasQuantity && operationNeedsQuantity(value)) {
        form.totalAmount = suggestedOperationTotal(form);
        totalTouched.value = false;
    }
}

async function onSave() {
    if (!canSave.value || store.acting) return;
    clearErrors();
    const context = { today: today.value };
    const built = buildSaveOperationPayload(form, context);
    if (!built.ok) {
        applyError(built.code, built.field);
        return;
    }
    try {
        const saved = props.operation
            ? await store.updateOperation(props.accountPublicId, props.operation.publicId, form, context)
            : await store.createOperation(props.accountPublicId, form, context);
        emit('saved', saved);
        open.value = false;
    } catch (e: unknown) {
        const err = AppError.fromUnknown(e);
        if (err.status === 404) {
            localError.message = props.operation
                ? t('investmentsPage.errors.operationNotFound')
                : t('investmentsPage.errors.accountNotFound');
            return;
        }
        localError.message = getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="isEdit ? t('investmentsPage.operationForm.editTitle') : t('investmentsPage.operationForm.createTitle')"
        :subtitle="t('investmentsPage.operationForm.subtitle')"
        :max-width="640"
        :height="760"
        scrollable
        mobile-layout="fullscreen"
    >
        <AppAlert v-if="localError.message" type="error" class="mb-4" closable @dismiss="localError.message = null">
            {{ localError.message }}
        </AppAlert>

        <div v-if="!isEdit" class="inv-read-document">
            <DocumentReadButton
                :reading="documentReading.reading.value"
                :label="t('investmentsPage.operationForm.read.button')"
                @read="pickDocument"
            />
            <DocumentDemoSample kind="execution" :disabled="documentReading.reading.value" @pick="documentReading.read" />
            <DocumentCapture :disabled="documentReading.reading.value" @pick="documentReading.read" />
            <span class="inv-read-document__hint">{{ t('investmentsPage.operationForm.read.hint') }}</span>
            <input
                ref="fileInput"
                type="file"
                accept="image/*,application/pdf"
                hidden
                :aria-label="t('investmentsPage.operationForm.read.button')"
                @change="onDocumentPicked"
            />
        </div>
        <ReadValueHint
            :reading="documentReading.reading.value"
            :found="documentProposalText"
            :failed="documentReading.failed.value"
            :reading-text="t('ocr.reading')"
            :nothing-text="t('investmentsPage.operationForm.read.nothing')"
            @apply="applyDocument"
            @dismiss="documentReading.clear()"
        />
        <p v-if="!documentReading.reading.value && (documentReading.result.value?.batch.length ?? 0) > 1" class="inv-read-batch">
            <button
                type="button"
                class="su-btn su-btn--ghost"
                data-test="operation-read-batch"
                :disabled="store.acting || creatingBatch"
                @click="createBatch"
            >
                {{ t('investmentsPage.operationForm.read.batch', { n: documentReading.result.value?.batch.length ?? 0 }) }}
            </button>
        </p>

        <div class="inv-form">
            <div class="inv-form__row">
                <label :for="`${fieldId}-instrument`" class="inv-form__label"
                    >{{ t('investmentsPage.operationForm.fields.instrument') }} *</label
                >
                <div class="inv-form__field">
                    <InstrumentPicker
                        :id="`${fieldId}-instrument`"
                        v-model="form.instrumentPublicId"
                        :label="t('investmentsPage.operationForm.fields.instrument')"
                        :fallback-label="fallbackInstrumentLabel"
                        :default-currency="defaultCurrency"
                        :error-messages="fieldErrors.instrumentPublicId || undefined"
                    />
                </div>
            </div>

            <div class="inv-form__row">
                <label :for="`${fieldId}-type`" class="inv-form__label">{{ t('investmentsPage.operationForm.fields.type') }} *</label>
                <div class="inv-form__field">
                    <AppSelect
                        :id="`${fieldId}-type`"
                        :model-value="form.type"
                        :items="typeItems"
                        :label="t('investmentsPage.operationForm.fields.type')"
                        hide-details="auto"
                        :error-messages="fieldErrors.type || undefined"
                        @update:model-value="onTypeChange"
                    />
                    <p class="inv-form__caption">{{ t(`investmentsPage.operationForm.typeHints.${form.type || 'achat'}`) }}</p>
                </div>
            </div>

            <div class="inv-form__row">
                <label :for="`${fieldId}-date`" class="inv-form__label">{{ t('investmentsPage.operationForm.fields.date') }} *</label>
                <div class="inv-form__field">
                    <AppDatePicker
                        :id="`${fieldId}-date`"
                        v-model="dateModel"
                        :label="t('investmentsPage.operationForm.fields.date')"
                        :max="today"
                        :clearable="false"
                    />
                    <p v-if="fieldErrors.operationDate" class="inv-form__caption inv-form__caption--error">
                        {{ fieldErrors.operationDate }}
                    </p>
                </div>
            </div>

            <template v-if="needsQuantity">
                <div class="inv-form__row">
                    <label class="inv-form__label" for="operation-form-quantity"
                        >{{ t('investmentsPage.operationForm.fields.quantity') }} *</label
                    >
                    <div class="inv-form__field">
                        <AppTextField
                            id="operation-form-quantity"
                            v-model="form.quantity"
                            inputmode="decimal"
                            color="primary"
                            variant="outlined"
                            hide-details="auto"
                            autocomplete="off"
                            :error-messages="fieldErrors.quantity || undefined"
                        />
                    </div>
                </div>

                <div class="inv-form__row">
                    <label class="inv-form__label" for="operation-form-price">
                        {{ t('investmentsPage.operationForm.fields.unitPrice') }} *
                        <span v-if="instrumentCurrency" class="inv-form__unit">{{ instrumentCurrency }}</span>
                    </label>
                    <div class="inv-form__field">
                        <AppTextField
                            id="operation-form-price"
                            v-model="form.unitPrice"
                            inputmode="decimal"
                            color="primary"
                            variant="outlined"
                            hide-details="auto"
                            autocomplete="off"
                            :error-messages="fieldErrors.unitPrice || undefined"
                        />
                    </div>
                </div>
            </template>

            <div class="inv-form__row">
                <label class="inv-form__label" for="operation-form-total">
                    {{ t('investmentsPage.operationForm.fields.totalAmount') }}{{ needsQuantity ? '' : ' *' }}
                    <span v-if="instrumentCurrency" class="inv-form__unit">{{ instrumentCurrency }}</span>
                </label>
                <div class="inv-form__field">
                    <AppTextField
                        id="operation-form-total"
                        :model-value="form.totalAmount"
                        inputmode="decimal"
                        color="primary"
                        variant="outlined"
                        hide-details="auto"
                        autocomplete="off"
                        :error-messages="fieldErrors.totalAmount || undefined"
                        @update:model-value="onTotalInput"
                    />
                    <p v-if="needsQuantity" class="inv-form__caption">{{ t('investmentsPage.operationForm.totalHint') }}</p>
                </div>
            </div>

            <div class="inv-form__row inv-form__row--top">
                <label class="inv-form__label" for="operation-form-notes">{{ t('investmentsPage.operationForm.fields.notes') }}</label>
                <div class="inv-form__field">
                    <AppTextarea
                        id="operation-form-notes"
                        v-model="form.notes"
                        color="primary"
                        variant="outlined"
                        hide-details="auto"
                        rows="2"
                        auto-grow
                        :maxlength="OPERATION_NOTES_MAX"
                        :error-messages="fieldErrors.notes || undefined"
                    />
                </div>
            </div>

            <p class="inv-form__hint">
                {{
                    form.transactionPublicId
                        ? t('investmentsPage.operationForm.transactionLinked')
                        : t('investmentsPage.operationForm.transactionHint')
                }}
            </p>
        </div>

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
.inv-read-document {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    margin-bottom: 16px;
}

.inv-read-document__hint {
    color: var(--gray);
    font-size: 13px;
}

/* grille libellé 170 px | champ (cf. formulaire objectif d'épargne) */
.inv-form {
    display: flex;
    flex-direction: column;
    gap: 14px;
}

.inv-form__row {
    display: grid;
    grid-template-columns: 170px minmax(0, 1fr);
    align-items: center;
    gap: 8px 16px;
}

.inv-form__row--top {
    align-items: start;
}

.inv-form__row--top .inv-form__label {
    padding-top: 11px;
}

.inv-form__label {
    color: var(--ink);
    font-size: 14px;
    font-weight: 400;
    line-height: 1.3;
}

.inv-form__unit {
    color: var(--gray);
    font-size: 13px;
}

.inv-form__field {
    min-width: 0;
}

.inv-form__field :deep(.kit-field) {
    --kit-input-control-height: 42px;
}

.inv-form__field :deep(.app-text-field input) {
    min-height: 42px;
    padding-top: 0;
    padding-bottom: 0;
    font-variant-numeric: tabular-nums;
}

.inv-form__hint {
    margin: 4px 0 0;
    color: var(--gray);
    font-size: 13px;
}

.inv-form__caption {
    margin: 4px 0 0;
    color: var(--gray);
    font-size: 13px;
}

.inv-form__caption--error {
    color: var(--danger);
}

@media (max-width: 599.98px) {
    .inv-form__row {
        grid-template-columns: minmax(0, 1fr);
        gap: 6px;
    }

    .inv-form__row--top .inv-form__label {
        padding-top: 0;
    }
}
</style>
