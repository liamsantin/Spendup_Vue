<script setup lang="ts">
/**
 * Acceptation d’une charge récurrente reçue (roadmap Échanges, phase 8) : le compte prévu, un de mes comptes
 * personnels, et la première échéance (proposée : la prochaine échéance de l’expéditeur, ou aujourd’hui).
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { getErrorMessage } from '@/utils/errors/app-error';
import { accountsApi } from '@/features/accounts/api';
import type { ExchangeAcceptChoice, ExchangeEntry } from '@/features/exchanges/types';

const props = defineProps<{ modelValue: boolean; entry: ExchangeEntry | null; acting?: boolean }>();
const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    accept: [choice: ExchangeAcceptChoice];
}>();

const { t } = useI18n();

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});
const accountItems = ref<{ title: string; value: string; currency: string }[]>([]);
const accountPublicId = ref('');
const startDate = ref('');
const loading = ref(false);
const error = ref<string | null>(null);

function today(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

watch(
    () => [props.modelValue, props.entry?.publicId] as const,
    async ([value]) => {
        if (!value || !props.entry?.recurringExpense) return;
        const next = props.entry.recurringExpense.nextDueDate;
        startDate.value = next && next >= today() ? next : '';
        accountPublicId.value = '';
        error.value = null;
        loading.value = true;
        try {
            const list = await accountsApi.list();
            const currency = props.entry.recurringExpense.currency;
            // comptes dans la devise de la charge d'abord : l'API reprend le montant tel quel, sans conversion
            const personal = (list.items ?? [])
                .filter((account) => !account.isFamily)
                .sort((a, b) => Number(b.currency === currency) - Number(a.currency === currency));
            accountItems.value = personal.map((account) => ({
                title: `${account.name} · ${account.currency}`,
                value: account.publicId,
                currency: account.currency
            }));
            const sameCurrency = personal.filter((account) => account.currency === currency);
            accountPublicId.value =
                personal.length === 1 ? personal[0]!.publicId : sameCurrency.length === 1 ? sameCurrency[0]!.publicId : '';
        } catch (e) {
            error.value = getErrorMessage(e);
        } finally {
            loading.value = false;
        }
    },
    { immediate: true }
);

/** Devise du compte choisi quand elle diffère de celle de la charge (montant repris tel quel). */
const currencyMismatch = computed(() => {
    const expense = props.entry?.recurringExpense;
    const account = accountItems.value.find((item) => item.value === accountPublicId.value);
    return expense && account && account.currency !== expense.currency ? account.currency : null;
});

const canAccept = computed(() => !!accountPublicId.value && !props.acting && !loading.value);

function onAccept() {
    if (!canAccept.value) return;
    emit('accept', { accountPublicId: accountPublicId.value, startDate: startDate.value || null });
}
</script>

<template>
    <AppModalBase v-model="open" :title="t('exchanges.recurring.acceptTitle')" :max-width="460" mobile-layout="fullscreen">
        <div class="recurring-accept">
            <AppAlert v-if="error" type="error" class="su-alert">{{ error }}</AppAlert>
            <p v-if="entry?.recurringExpense" class="recurring-accept__name">{{ entry.recurringExpense.name }}</p>
            <AppSelect
                id="exchange-recurring-account"
                v-model="accountPublicId"
                :items="accountItems"
                :label="t('exchanges.recurring.account')"
                :disabled="loading"
                hide-details="auto"
            />
            <p v-if="!loading && !accountItems.length" class="recurring-accept__hint">{{ t('exchanges.recurring.noAccount') }}</p>
            <p
                v-if="currencyMismatch && entry?.recurringExpense"
                class="recurring-accept__warning"
                role="alert"
                data-test="recurring-currency-warning"
            >
                {{
                    t('exchanges.recurring.currencyMismatch', {
                        amount: entry.recurringExpense.plannedAmount,
                        currency: entry.recurringExpense.currency,
                        accountCurrency: currencyMismatch
                    })
                }}
            </p>
            <div>
                <label class="recurring-accept__label" for="exchange-recurring-start">{{ t('exchanges.recurring.start') }}</label>
                <input id="exchange-recurring-start" v-model="startDate" class="recurring-accept__date" type="date" />
                <p class="recurring-accept__hint">{{ t('exchanges.recurring.startHint') }}</p>
            </div>
        </div>
        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="acting" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="!canAccept" data-test="exchange-recurring-accept" @click="onAccept">
                {{ t('exchanges.recurring.submit') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.recurring-accept {
    display: flex;
    flex-direction: column;
    gap: 14px;
}

.recurring-accept__name {
    margin: 0;
    font-weight: 600;
}

.recurring-accept__label {
    display: block;
    margin-bottom: 4px;
    font-size: 0.9rem;
}

.recurring-accept__warning {
    margin: 0;
    font-size: 0.85rem;
    color: var(--orange, #b26a00);
}

.recurring-accept__date {
    width: 100%;
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: 0;
    background: var(--bg);
    color: var(--ink);
}

.recurring-accept__hint {
    margin: 4px 0 0;
    font-size: 0.85rem;
    color: var(--gray);
}
</style>
