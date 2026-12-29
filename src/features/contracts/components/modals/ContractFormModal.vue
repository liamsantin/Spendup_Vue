<script setup lang="ts">
/**
 * Création / édition d'un contrat. Aperçu du dernier jour pour résilier calculé en direct (`computeTiming`, mêmes
 * règles que l'API). `prefill` : création depuis une charge récurrente.
 */
import { computed, reactive, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppDatePicker from '@/components/shared/date-picker/AppDatePicker.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';
import { todayYmdInTimeZone } from '@/features/accounts/format';
import FamilyShareSwitch from '@/features/family/components/FamilyShareSwitch.vue';
import { formatPlannedAmount } from '@/features/recurring-payments/format';
import { useRecurringPaymentsStore } from '@/features/recurring-payments/stores/recurring-payments-store';
import { TierPicker } from '@/features/tiers';
import { useUserSettingsStore } from '@/features/user-settings';
import { formatCalendarDate } from '@/features/contracts/format';
import {
    buildContractPayload,
    contractToFormFields,
    emptyContractFormFields,
    isContractFormDirty,
    type ContractFormFields
} from '@/features/contracts/payload';
import { computeTiming, daysBetween } from '@/features/contracts/schedule';
import { useContractsStore } from '@/features/contracts/stores/contracts-store';
import {
    CONTRACT_NAME_MAX,
    CONTRACT_NOTES_MAX,
    CONTRACT_NOTICE_TERMS,
    CONTRACT_NOTICE_UNITS,
    CONTRACT_NUMBER_MAX,
    CONTRACT_TYPES,
    type Contract
} from '@/features/contracts/types';
import AppSelectField from '@/components/shared/select-field/AppSelectField.vue';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const props = defineProps<{
    modelValue: boolean;
    contract?: Contract | null;
    prefill?: Partial<ContractFormFields> | null;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    saved: [contract: Contract];
}>();

const { t, locale } = useI18n();
const fieldId = useId();
const store = useContractsStore();
const recurringStore = useRecurringPaymentsStore();
const settings = useUserSettingsStore();

const editTarget = ref<Contract | null>(null);
const isEdit = computed(() => !!editTarget.value);
const localError = ref<string | null>(null);
const fieldErrors = reactive<Record<string, string | null>>({});
const form = reactive<ContractFormFields>(emptyContractFormFields());

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const today = computed(() => todayYmdInTimeZone(settings.current.timezone));

const typeItems = computed(() => CONTRACT_TYPES.map((value) => ({ title: t(`contractsPage.types.${value}`), value })));
const unitItems = computed(() => CONTRACT_NOTICE_UNITS.map((value) => ({ title: t(`contractsPage.noticeUnits.${value}`), value })));
const termItems = computed(() => [
    { title: t('contractsPage.form.termAuto'), value: '' },
    ...CONTRACT_NOTICE_TERMS.map((value) => ({ title: t(`contractsPage.noticeTerms.${value}`), value }))
]);

/** Charges du même périmètre, libres ou déjà liées à ce contrat (une charge n'a qu'un contrat). */
const expenseItems = computed(() => {
    const own = new Set(editTarget.value?.expenses.map((e) => e.publicId) ?? []);
    const taken = new Set(
        store.items.filter((c) => c.publicId !== editTarget.value?.publicId).flatMap((c) => c.expenses.map((e) => e.publicId))
    );
    return [...recurringStore.expenses]
        .filter((e) => (form.family ? e.isFamily === true : e.isFamily !== true))
        .filter((e) => own.has(e.publicId) || (!taken.has(e.publicId) && e.isActive))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((e) => ({ title: `${e.name} · ${formatPlannedAmount(e.plannedAmount, e.currency, locale.value)}`, value: e.publicId }));
});

/** Revenus du même périmètre, libres ou déjà liés à ce contrat (un revenu n'a qu'un contrat). */
const incomeItems = computed(() => {
    const own = new Set(editTarget.value?.incomes.map((i) => i.publicId) ?? []);
    const taken = new Set(
        store.items.filter((c) => c.publicId !== editTarget.value?.publicId).flatMap((c) => c.incomes.map((i) => i.publicId))
    );
    return [...recurringStore.incomes]
        .filter((i) => (form.family ? i.isFamily === true : i.isFamily !== true))
        .filter((i) => own.has(i.publicId) || (!taken.has(i.publicId) && i.isActive))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((i) => ({ title: `${i.name} · ${formatPlannedAmount(i.plannedAmount, i.currency, locale.value)}`, value: i.publicId }));
});

/** Aperçu : prochaine fin possible et dernier jour pour résilier, si le formulaire est lisible. */
const preview = computed(() => {
    const built = buildContractPayload(form, { create: true });
    if (!built.ok) return null;
    const p = built.payload;
    const timing = computeTiming(
        {
            startDate: p.startDate,
            endDate: p.endDate,
            renewalAuto: p.renewalAuto,
            renewalMonths: p.renewalMonths,
            noticeValue: p.noticeValue,
            noticeUnit: p.noticeUnit,
            noticeTerm: p.noticeTerm,
            status: 'active',
            cancellationEffectiveOn: editTarget.value?.cancellationEffectiveOn ?? null
        },
        today.value
    );
    if (timing.status === 'expire') return t('contractsPage.form.preview.expired');
    if (timing.cancellationDeadline) {
        return t('contractsPage.form.preview.deadline', {
            date: formatCalendarDate(timing.cancellationDeadline, locale.value),
            days: daysBetween(today.value, timing.cancellationDeadline),
            end: formatCalendarDate(timing.nextPossibleEnd, locale.value)
        });
    }
    if (timing.nextPossibleEnd) {
        return t('contractsPage.form.preview.end', { end: formatCalendarDate(timing.nextPossibleEnd, locale.value) });
    }
    return t('contractsPage.form.preview.unknown');
});

const canSave = computed(() => !isEdit.value || !editTarget.value || isContractFormDirty(editTarget.value, form));
const modalTitle = computed(() =>
    isEdit.value ? editTarget.value?.name || t('contractsPage.form.editTitle') : t('contractsPage.form.createTitle')
);

function clearErrors() {
    localError.value = null;
    for (const key of Object.keys(fieldErrors)) fieldErrors[key] = null;
}

watch(
    () => props.modelValue,
    (value) => {
        if (!value) return;
        editTarget.value = props.contract ?? null;
        clearErrors();
        Object.assign(
            form,
            editTarget.value
                ? contractToFormFields(editTarget.value)
                : emptyContractFormFields({ startDate: today.value, ...(props.prefill ?? {}) })
        );
        if (!recurringStore.initializedExpenses) void recurringStore.loadExpenses().catch(() => undefined);
        if (!recurringStore.initializedIncomes) void recurringStore.loadIncomes().catch(() => undefined);
        if (!store.initialized) void store.loadList().catch(() => undefined);
    }
);

function setFamily(value: boolean) {
    form.family = value;
    form.tierPublicId = '';
    form.expensePublicIds = form.expensePublicIds.filter((id) => expenseItems.value.some((item) => item.value === id));
    form.incomePublicIds = form.incomePublicIds.filter((id) => incomeItems.value.some((item) => item.value === id));
}

async function onSave() {
    if (!canSave.value) return;
    clearErrors();
    const built = buildContractPayload(form, { create: !isEdit.value });
    if (!built.ok) {
        const message = t(`contractsPage.form.errors.${built.code}`);
        if (built.field) fieldErrors[built.field] = message;
        else localError.value = message;
        return;
    }
    try {
        const saved =
            isEdit.value && editTarget.value
                ? await store.updateContract(editTarget.value.publicId, built.payload)
                : await store.createContract(built.payload);
        emit('saved', saved);
        open.value = false;
    } catch (e: unknown) {
        const err = AppError.fromUnknown(e);
        localError.value = err.status === 404 ? t('contractsPage.errors.notFound') : getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="modalTitle"
        :subtitle="t('contractsPage.form.subtitle')"
        :max-width="640"
        :height="820"
        scrollable
        mobile-layout="fullscreen"
    >
        <AppAlert v-if="localError" type="error" class="mb-4" closable @dismiss="localError = null">{{ localError }}</AppAlert>

        <FamilyShareSwitch v-if="!isEdit" :model-value="form.family" kind="contract" @update:model-value="setFamily" />

        <div class="contract-form">
            <div class="contract-form__row">
                <label class="contract-form__label" :for="`${fieldId}-name`">{{ t('contractsPage.form.fields.name') }} *</label>
                <div class="contract-form__field">
                    <AppTextField
                        :id="`${fieldId}-name`"
                        v-model="form.name"
                        color="primary"
                        variant="outlined"
                        hide-details="auto"
                        :maxlength="CONTRACT_NAME_MAX"
                        :error-messages="fieldErrors.name || undefined"
                    />
                </div>
            </div>

            <div class="contract-form__row">
                <label class="contract-form__label" :for="`${fieldId}-type`">{{ t('contractsPage.form.fields.type') }} *</label>
                <div class="contract-form__field">
                    <AppSelect
                        :id="`${fieldId}-type`"
                        v-model="form.type"
                        :items="typeItems"
                        :label="t('contractsPage.form.fields.type')"
                        hide-details="auto"
                        :error="!!fieldErrors.type"
                        :error-messages="fieldErrors.type || undefined"
                    />
                </div>
            </div>

            <div class="contract-form__row">
                <label class="contract-form__label" :for="`${fieldId}-tier`">{{ t('contractsPage.form.fields.tier') }}</label>
                <div class="contract-form__field">
                    <TierPicker
                        :id="`${fieldId}-tier`"
                        v-model="form.tierPublicId"
                        :family="form.family"
                        :label="t('contractsPage.form.fields.tier')"
                        :none-label="t('contractsPage.form.noTier')"
                        hide-details="auto"
                    />
                </div>
            </div>

            <div class="contract-form__row">
                <label class="contract-form__label" :for="`${fieldId}-number`">{{ t('contractsPage.form.fields.contractNumber') }}</label>
                <div class="contract-form__field">
                    <AppTextField
                        :id="`${fieldId}-number`"
                        v-model="form.contractNumber"
                        color="primary"
                        variant="outlined"
                        hide-details="auto"
                        :maxlength="CONTRACT_NUMBER_MAX"
                        :error-messages="fieldErrors.contractNumber || undefined"
                    />
                </div>
            </div>

            <div class="contract-form__row">
                <label class="contract-form__label" :for="`${fieldId}-start`">{{ t('contractsPage.form.fields.startDate') }} *</label>
                <div class="contract-form__field">
                    <AppDatePicker :id="`${fieldId}-start`" v-model="form.startDate" />
                    <p v-if="fieldErrors.startDate" class="text-caption text-error mt-1 mb-0">{{ fieldErrors.startDate }}</p>
                </div>
            </div>

            <div class="contract-form__row">
                <label class="contract-form__label" :for="`${fieldId}-end`">{{ t('contractsPage.form.fields.endDate') }}</label>
                <div class="contract-form__field">
                    <AppDatePicker :id="`${fieldId}-end`" v-model="form.endDate" placeholder="—" />
                    <p v-if="fieldErrors.endDate" class="text-caption text-error mt-1 mb-0">{{ fieldErrors.endDate }}</p>
                    <p v-else class="text-caption mb-0 mt-1">{{ t('contractsPage.form.endDateHint') }}</p>
                </div>
            </div>

            <div class="contract-form__row">
                <label class="contract-form__label" :for="`${fieldId}-renewal`">{{ t('contractsPage.form.fields.renewalAuto') }}</label>
                <div class="contract-form__field contract-form__inline">
                    <AppSwitch :id="`${fieldId}-renewal`" v-model="form.renewalAuto" />
                    <template v-if="form.renewalAuto">
                        <AppTextField
                            v-model="form.renewalMonths"
                            class="contract-form__short"
                            type="number"
                            min="1"
                            color="primary"
                            variant="outlined"
                            hide-details="auto"
                            :aria-label="t('contractsPage.form.fields.renewalMonths')"
                            :error-messages="fieldErrors.renewalMonths || undefined"
                        />
                        <span>{{ t('contractsPage.form.months') }}</span>
                    </template>
                </div>
            </div>

            <div class="contract-form__row">
                <label class="contract-form__label" :for="`${fieldId}-notice`">{{ t('contractsPage.form.fields.notice') }}</label>
                <div class="contract-form__field">
                    <div class="contract-form__inline">
                        <AppTextField
                            :id="`${fieldId}-notice`"
                            v-model="form.noticeValue"
                            class="contract-form__short"
                            type="number"
                            min="0"
                            color="primary"
                            variant="outlined"
                            hide-details="auto"
                            :error-messages="fieldErrors.noticeValue || undefined"
                        />
                        <AppSelect
                            v-model="form.noticeUnit"
                            class="contract-form__unit"
                            :items="unitItems"
                            :label="t('contractsPage.form.fields.noticeUnit')"
                            hide-details
                        />
                    </div>
                    <p class="text-caption mb-0 mt-1">{{ t('contractsPage.form.noticeHint') }}</p>
                </div>
            </div>

            <div class="contract-form__row">
                <label class="contract-form__label" :for="`${fieldId}-term`">{{ t('contractsPage.form.fields.noticeTerm') }}</label>
                <div class="contract-form__field">
                    <AppSelect
                        :id="`${fieldId}-term`"
                        v-model="form.noticeTerm"
                        :items="termItems"
                        :label="t('contractsPage.form.fields.noticeTerm')"
                        hide-details
                    />
                </div>
            </div>

            <p v-if="preview" class="contract-form__preview" data-test="contract-preview">{{ preview }}</p>

            <div class="contract-form__row">
                <label class="contract-form__label" :for="`${fieldId}-expenses`">{{ t('contractsPage.form.fields.expenses') }}</label>
                <div class="contract-form__field">
                    <AppSelectField
                        :id="`${fieldId}-expenses`"
                        v-model="form.expensePublicIds"
                        :items="expenseItems"
                        multiple
                        chips
                        closable-chips
                        :placeholder="t('contractsPage.form.noExpense')"
                        color="primary"
                        variant="outlined"
                        hide-details
                    />
                    <p class="text-caption mb-0 mt-1">{{ t('contractsPage.form.expensesHint') }}</p>
                </div>
            </div>

            <div class="contract-form__row">
                <label class="contract-form__label" :for="`${fieldId}-incomes`">{{ t('contractsPage.form.fields.incomes') }}</label>
                <div class="contract-form__field">
                    <AppSelectField
                        :id="`${fieldId}-incomes`"
                        v-model="form.incomePublicIds"
                        :items="incomeItems"
                        multiple
                        chips
                        closable-chips
                        :placeholder="t('contractsPage.form.noIncome')"
                        color="primary"
                        variant="outlined"
                        hide-details
                        data-test="contract-incomes"
                    />
                    <p class="text-caption mb-0 mt-1">{{ t('contractsPage.form.incomesHint') }}</p>
                </div>
            </div>

            <div class="contract-form__row">
                <label class="contract-form__label" :for="`${fieldId}-reminder`">{{ t('contractsPage.form.fields.reminder') }}</label>
                <div class="contract-form__field contract-form__inline">
                    <AppTextField
                        :id="`${fieldId}-reminder`"
                        v-model="form.reminderDaysBefore"
                        class="contract-form__reminder"
                        type="number"
                        min="0"
                        color="primary"
                        variant="outlined"
                        hide-details="auto"
                        :placeholder="t('contractsPage.form.reminderDefault')"
                        :error-messages="fieldErrors.reminderDaysBefore || undefined"
                    />
                    <span>{{ t('contractsPage.form.daysBefore') }}</span>
                </div>
            </div>

            <div class="contract-form__row contract-form__row--top">
                <label class="contract-form__label" :for="`${fieldId}-notes`">{{ t('contractsPage.form.fields.notes') }}</label>
                <div class="contract-form__field">
                    <AppTextarea
                        :id="`${fieldId}-notes`"
                        v-model="form.notes"
                        rows="3"
                        auto-grow
                        color="primary"
                        variant="outlined"
                        hide-details="auto"
                        :maxlength="CONTRACT_NOTES_MAX"
                        :error-messages="fieldErrors.notes || undefined"
                    />
                </div>
            </div>
        </div>

        <template #footer="{ close }">
            <button type="button" class="su-btn" :disabled="store.acting" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="store.acting || !canSave" @click="onSave">
                {{ t('common.save') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
/* même grille que les autres formulaires de modale : libellé 170 px | champ */
.contract-form {
    display: flex;
    flex-direction: column;
    gap: 14px;
}

.contract-form__row {
    display: grid;
    grid-template-columns: 170px minmax(0, 1fr);
    align-items: center;
    gap: 8px 16px;
}

.contract-form__row--top {
    align-items: start;
}

.contract-form__label {
    color: var(--ink);
    font-size: 14px;
    line-height: 1.3;
}

.contract-form__field {
    min-width: 0;
}

.contract-form__field :deep(.kit-field) {
    --kit-input-control-height: 42px;
}

.contract-form__field .text-caption {
    color: var(--gray) !important;
    font-size: 13px !important;
}

.contract-form__field .text-error {
    color: var(--danger) !important;
}

.contract-form__inline {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--gray);
    font-size: 14px;
}

.contract-form__short {
    flex: 0 0 96px;
}

.contract-form__reminder {
    flex: 0 0 130px;
}

.contract-form__unit {
    flex: 0 0 140px;
}

.contract-form__preview {
    margin: 0;
    padding: 12px 14px;
    border-left: 2px solid var(--ink);
    font-size: 14px;
}

@media (max-width: 599.98px) {
    .contract-form__row {
        grid-template-columns: minmax(0, 1fr);
        gap: 6px;
    }
}
</style>
