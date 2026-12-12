<script setup lang="ts">
/** Enregistrer une résiliation : envoyée le, fin effective (défaut : prochaine fin possible), arrêt des charges liées. */
import { computed, reactive, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppDatePicker from '@/components/shared/date-picker/AppDatePicker.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import { getErrorMessage } from '@/utils/errors/app-error';
import { todayYmdInTimeZone } from '@/features/accounts/format';
import { useUserSettingsStore } from '@/features/user-settings';
import { formatCalendarDate } from '@/features/contracts/format';
import { buildCancellationPayload, type ContractCancellationFields } from '@/features/contracts/payload';
import { useContractsStore } from '@/features/contracts/stores/contracts-store';
import type { Contract } from '@/features/contracts/types';

const props = defineProps<{ modelValue: boolean; contract: Contract | null }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; saved: [contract: Contract]; letter: [] }>();

const { t, locale } = useI18n();
const fieldId = useId();
const store = useContractsStore();
const settings = useUserSettingsStore();
const error = ref<string | null>(null);
const form = reactive<ContractCancellationFields>({ sentOn: null, effectiveOn: null, endRecurring: true, endIncomes: false });

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});
const today = computed(() => todayYmdInTimeZone(settings.current.timezone));
const activeExpenses = computed(() => props.contract?.expenses.filter((e) => e.isActive) ?? []);
const activeIncomes = computed(() => props.contract?.incomes.filter((i) => i.isActive) ?? []);
const defaultEnd = computed(() =>
    props.contract?.nextPossibleEnd ? formatCalendarDate(props.contract.nextPossibleEnd, locale.value) : null
);

watch(
    () => props.modelValue,
    (value) => {
        if (!value) return;
        error.value = null;
        Object.assign(form, {
            sentOn: today.value,
            effectiveOn: props.contract?.nextPossibleEnd ?? null,
            endRecurring: true,
            endIncomes: false
        });
    }
);

async function onSave() {
    if (!props.contract) return;
    error.value = null;
    const built = buildCancellationPayload(form, today.value);
    if (!built.ok) {
        error.value = t(`contractsPage.form.errors.${built.code}`);
        return;
    }
    try {
        emit('saved', await store.cancelContract(props.contract.publicId, built.payload));
        open.value = false;
    } catch (e: unknown) {
        error.value = getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalBase v-model="open" :title="t('contractsPage.cancel.title')" :subtitle="contract?.name" :max-width="520">
        <AppAlert v-if="error" type="error" class="mb-4" closable @dismiss="error = null">{{ error }}</AppAlert>
        <p class="contract-cancel__intro">
            {{ t('contractsPage.cancel.intro') }}
            <button type="button" class="su-link contract-cancel__letter" data-test="contract-cancel-letter" @click="emit('letter')">
                {{ t('contractsPage.cancel.prepareLetter') }}
            </button>
        </p>
        <div class="su-field">
            <label class="su-field__label" :for="`${fieldId}-sent`">{{ t('contractsPage.cancel.sentOn') }}</label>
            <AppDatePicker :id="`${fieldId}-sent`" v-model="form.sentOn" />
        </div>
        <div class="su-field">
            <label class="su-field__label" :for="`${fieldId}-effective`">{{ t('contractsPage.cancel.effectiveOn') }}</label>
            <AppDatePicker :id="`${fieldId}-effective`" v-model="form.effectiveOn" />
            <p v-if="defaultEnd" class="contract-cancel__hint">{{ t('contractsPage.cancel.effectiveHint', { date: defaultEnd }) }}</p>
        </div>
        <div v-if="activeExpenses.length" class="contract-cancel__switch">
            <AppSwitch :id="`${fieldId}-end`" v-model="form.endRecurring" />
            <label :for="`${fieldId}-end`">{{
                t('contractsPage.cancel.endRecurring', { count: activeExpenses.length }, activeExpenses.length)
            }}</label>
        </div>
        <div v-if="activeIncomes.length" class="contract-cancel__switch">
            <AppSwitch :id="`${fieldId}-end-incomes`" v-model="form.endIncomes" data-test="contract-cancel-end-incomes" />
            <label :for="`${fieldId}-end-incomes`">{{
                t('contractsPage.cancel.endIncomes', { count: activeIncomes.length }, activeIncomes.length)
            }}</label>
        </div>
        <template #footer="{ close }">
            <button type="button" class="su-btn" :disabled="store.acting" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="store.acting" @click="onSave">
                {{ t('contractsPage.cancel.confirm') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.contract-cancel__intro,
.contract-cancel__hint {
    margin: 0 0 16px;
    color: var(--gray);
    font-size: 14px;
}

.contract-cancel__hint {
    margin: 6px 0 0;
    font-size: 13px;
}

.su-field {
    margin-bottom: 16px;
}

.contract-cancel__letter {
    padding: 0;
    border: 0;
    background: transparent;
    font: inherit;
    cursor: pointer;
}

.contract-cancel__switch {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 14px;
}
</style>
