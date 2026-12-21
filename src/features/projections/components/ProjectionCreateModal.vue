<script setup lang="ts">
/**
 * Création d'une projection, en deux étapes :
 * 1. nom, horizon (3 / 6 / 12 / 24 mois ou libre), date de départ, devise ;
 * 2. solde de départ : 0, montant saisi, ou solde de comptes cochés (somme en direct, capturée par l'API, date du jour).
 * Émet `created` avec la fiche renvoyée.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppCheckbox from '@/components/shared/checkbox/AppCheckbox.vue';
import AppDatePicker from '@/components/shared/date-picker/AppDatePicker.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppRadioButton from '@/components/shared/radio/AppRadioButton.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { formatAccountBalance } from '@/features/accounts/format';
import { CURRENCIES, type Currency } from '@/features/accounts/types';
import { projectionsApi } from '@/features/projections/api';
import { formatProjectionDate, horizonOf, parseProjectionAmount, previewEndDate, projectionFormIssue } from '@/features/projections/format';
import { useProjectionsStore } from '@/features/projections/stores/projections-store';
import {
    PROJECTION_AMOUNT_MAX,
    PROJECTION_DEFAULT_HORIZON,
    PROJECTION_DESCRIPTION_MAX,
    PROJECTION_HORIZON_PRESETS,
    PROJECTION_NAME_MAX,
    PROJECTION_START_BALANCE_SOURCES,
    type ProjectionDetail,
    type ProjectionStartBalanceAccount,
    type ProjectionStartBalanceSource
} from '@/features/projections/types';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';
import { getErrorMessage } from '@/utils/errors/app-error';
import { todayInTimeZone } from '@/utils/helpers/today';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; created: [projection: ProjectionDetail] }>();

const { t, locale } = useI18n();
const settings = useUserSettingsStore();
const store = useProjectionsStore();

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const step = ref<1 | 2>(1);
const name = ref('');
const description = ref('');
const horizonText = ref(String(PROJECTION_DEFAULT_HORIZON));
const startDate = ref('');
const currency = ref<Currency>('CHF');
const source = ref<ProjectionStartBalanceSource>('zero');
const amountText = ref('');
const accounts = ref<ProjectionStartBalanceAccount[]>([]);
const accountsCurrency = ref<string | null>(null);
const accountsLoading = ref(false);
const accountsError = ref<string | null>(null);
const checked = ref<string[]>([]);
const error = ref<string | null>(null);

const today = computed(() => todayInTimeZone(settings.current.timezone));

watch(
    () => props.modelValue,
    (isOpen) => {
        if (!isOpen) return;
        step.value = 1;
        name.value = '';
        description.value = '';
        horizonText.value = String(PROJECTION_DEFAULT_HORIZON);
        startDate.value = today.value;
        currency.value = (CURRENCIES as string[]).includes(settings.current.defaultCurrency)
            ? (settings.current.defaultCurrency as Currency)
            : 'CHF';
        source.value = 'zero';
        amountText.value = '';
        checked.value = [];
        error.value = null;
    }
);

const currencyItems = computed(() => CURRENCIES.map((value) => ({ title: value, value })));
const sourceItems = computed(() =>
    PROJECTION_START_BALANCE_SOURCES.map((value) => ({ title: t(`projections.source.choice.${value}`), value }))
);

const endPreview = computed(() => previewEndDate(startDate.value, horizonText.value));
const formIssue = computed(() => projectionFormIssue({ name: name.value, horizonText: horizonText.value, startDate: startDate.value }));

function next() {
    error.value = null;
    if (formIssue.value) {
        error.value = t(`projections.issue.${formIssue.value}`);
        return;
    }
    step.value = 2;
}

async function loadAccounts() {
    if (accountsCurrency.value === currency.value) return;
    accountsLoading.value = true;
    accountsError.value = null;
    try {
        const list = await projectionsApi.startBalanceAccounts(currency.value);
        accounts.value = list.items;
        accountsCurrency.value = currency.value;
        checked.value = checked.value.filter((id) => list.items.some((a) => a.publicId === id));
    } catch (e: unknown) {
        accountsError.value = getErrorMessage(e);
    } finally {
        accountsLoading.value = false;
    }
}

watch([source, currency, step], () => {
    if (step.value === 2 && source.value === 'accounts') void loadAccounts();
});

function toggle(publicId: string, value: boolean | null) {
    checked.value = value ? [...new Set([...checked.value, publicId])] : checked.value.filter((id) => id !== publicId);
}

const accountsSum = computed(
    () => accounts.value.filter((a) => checked.value.includes(a.publicId)).reduce((sum, a) => sum + Math.round(a.balance * 100), 0) / 100
);

const money = (value: number) => formatAccountBalance(value, currency.value, locale.value);

async function submit() {
    error.value = null;
    let startBalance: { source: ProjectionStartBalanceSource; amount?: number; accountPublicIds?: string[] } = { source: 'zero' };
    if (source.value === 'manual') {
        const amount = parseProjectionAmount(amountText.value);
        if (amount === null || Number.isNaN(amount) || Math.abs(amount) > PROJECTION_AMOUNT_MAX) {
            error.value = t('projections.issue.balanceInvalid');
            return;
        }
        startBalance = { source: 'manual', amount };
    } else if (source.value === 'accounts') {
        if (!checked.value.length) {
            error.value = t('projections.issue.accountsRequired');
            return;
        }
        startBalance = { source: 'accounts', accountPublicIds: [...checked.value] };
    }
    try {
        const created = await store.create({
            name: name.value.trim(),
            horizonMonths: horizonOf(horizonText.value) ?? PROJECTION_DEFAULT_HORIZON,
            description: description.value.trim() || null,
            currency: currency.value,
            startDate: startDate.value,
            startBalance
        });
        open.value = false;
        emit('created', created);
    } catch (e: unknown) {
        // refus faute d'offre (D10) : la page affiche l'invitation à l'offre
        if (store.planRequired) open.value = false;
        else error.value = getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="t('projections.create.title')"
        :subtitle="step === 1 ? t('projections.create.step1') : t('projections.create.step2')"
        :max-width="560"
        mobile-layout="fullscreen"
    >
        <AppAlert v-if="error" type="error" class="mb-3" closable @dismiss="error = null">{{ error }}</AppAlert>

        <div v-if="step === 1" class="pj-form">
            <div class="su-field">
                <label for="pj-create-name" class="su-field__label">{{ t('projections.fields.name') }}</label>
                <AppTextField
                    id="pj-create-name"
                    v-model="name"
                    variant="outlined"
                    color="primary"
                    hide-details
                    autofocus
                    :maxlength="PROJECTION_NAME_MAX"
                    :placeholder="t('projections.fields.namePlaceholder')"
                />
            </div>

            <div class="su-field">
                <span id="pj-create-horizon-label" class="su-field__label">{{ t('projections.fields.horizon') }}</span>
                <div class="pj-form__presets" role="group" aria-labelledby="pj-create-horizon-label">
                    <button
                        v-for="preset in PROJECTION_HORIZON_PRESETS"
                        :key="preset"
                        type="button"
                        class="su-btn su-btn--sm"
                        :class="{ 'su-btn--ink': horizonText === String(preset) }"
                        :aria-pressed="horizonText === String(preset)"
                        @click="horizonText = String(preset)"
                    >
                        {{ t('projections.horizon.months', { n: preset }, preset) }}
                    </button>
                    <AppTextField
                        v-model="horizonText"
                        class="pj-form__horizon"
                        inputmode="numeric"
                        variant="outlined"
                        color="primary"
                        density="compact"
                        hide-details
                        :aria-label="t('projections.fields.horizonCustom')"
                        :suffix="t('projections.horizon.unit')"
                    />
                </div>
                <p class="su-field__hint">
                    {{
                        endPreview
                            ? t('projections.create.endsOn', { date: formatProjectionDate(endPreview, locale) })
                            : t('projections.fields.horizonHint')
                    }}
                </p>
            </div>

            <div class="pj-form__row">
                <div class="su-field">
                    <span class="su-field__label">{{ t('projections.fields.startDate') }}</span>
                    <AppDatePicker v-model="startDate" :clearable="false" :aria-label="t('projections.fields.startDate')" />
                </div>
                <div class="su-field">
                    <label for="pj-create-currency" class="su-field__label">{{ t('projections.fields.currency') }}</label>
                    <AppSelect id="pj-create-currency" v-model="currency" :items="currencyItems" hide-details />
                </div>
            </div>

            <div class="su-field">
                <label for="pj-create-note" class="su-field__label">{{ t('projections.fields.description') }}</label>
                <AppTextarea
                    id="pj-create-note"
                    v-model="description"
                    variant="outlined"
                    color="primary"
                    rows="2"
                    auto-grow
                    hide-details
                    :maxlength="PROJECTION_DESCRIPTION_MAX"
                />
            </div>
        </div>

        <div v-else class="pj-form">
            <AppRadioButton v-model="source" :items="sourceItems" :aria-label="t('projections.fields.startBalance')" />

            <div v-if="source === 'manual'" class="su-field">
                <label for="pj-create-amount" class="su-field__label">{{ t('projections.fields.amount') }}</label>
                <AppTextField
                    id="pj-create-amount"
                    v-model="amountText"
                    inputmode="decimal"
                    variant="outlined"
                    color="primary"
                    hide-details
                    :suffix="currency"
                />
                <p class="su-field__hint">{{ t('projections.source.manualHint') }}</p>
            </div>

            <div v-else-if="source === 'accounts'" class="pj-form__accounts">
                <p class="su-field__hint">{{ t('projections.source.accountsHint', { date: formatProjectionDate(today, locale) }) }}</p>
                <p v-if="accountsLoading" class="su-field__hint">{{ t('projections.loading') }}</p>
                <AppAlert v-else-if="accountsError" type="error">{{ accountsError }}</AppAlert>
                <p v-else-if="!accounts.length" class="su-field__hint">{{ t('projections.source.noAccounts', { currency }) }}</p>
                <template v-else>
                    <AppCheckbox
                        v-for="account in accounts"
                        :key="account.publicId"
                        :model-value="checked.includes(account.publicId)"
                        density="compact"
                        @update:model-value="toggle(account.publicId, $event)"
                    >
                        <template #label>
                            <span class="pj-form__account">
                                <span>{{ account.name }}</span>
                                <span class="pj-form__account-balance">{{ money(account.balance) }}</span>
                            </span>
                        </template>
                    </AppCheckbox>
                    <div class="su-kv su-kv--strong" aria-live="polite">
                        <span>{{ t('projections.source.sum') }}</span
                        ><span>{{ money(accountsSum) }}</span>
                    </div>
                </template>
            </div>

            <p v-else class="su-field__hint">{{ t('projections.source.zeroHint') }}</p>
        </div>

        <template #footer="{ close }">
            <template v-if="step === 1">
                <button type="button" class="su-btn su-btn--ghost" @click="close">{{ t('common.cancel') }}</button>
                <button type="button" class="su-btn su-btn--ink" @click="next">{{ t('projections.create.next') }}</button>
            </template>
            <template v-else>
                <button type="button" class="su-btn su-btn--ghost" :disabled="store.acting" @click="step = 1">
                    {{ t('common.back') }}
                </button>
                <button type="button" class="su-btn su-btn--ink" :disabled="store.acting" @click="submit">
                    {{ t('projections.create.submit') }}
                </button>
            </template>
        </template>
    </AppModalBase>
</template>

<style scoped>
.pj-form {
    display: grid;
    gap: 16px;
}

.pj-form__row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 10rem);
    gap: 12px;
}

.pj-form__presets {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
}

.pj-form__horizon {
    max-width: 8rem;
}

.pj-form__accounts {
    display: grid;
    gap: 4px;
}

.pj-form__account {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    width: 100%;
}

.pj-form__account-balance {
    color: var(--gray);
    font-variant-numeric: tabular-nums;
}

@media (max-width: 600px) {
    .pj-form__row {
        grid-template-columns: minmax(0, 1fr);
    }
}
</style>
