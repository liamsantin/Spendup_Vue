<script setup lang="ts">
/**
 * Saisie : catégorie de dépense et moyen de paiement proposés pour une nouvelle transaction
 * (`defaultExpenseCategoryPublicId`, `defaultPaymentMethodPublicId`), période d'un nouveau budget (`defaultBudgetPeriod`).
 * Le moyen de paiement n'est proposé que sur son compte.
 */
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { filterCategoryTreeByType } from '@/features/categories/format';
import { categorySelectItems } from '@/features/categories/payload';
import { useCategoriesStore } from '@/features/categories/stores/categories-store';
import { usePaymentMethodsStore } from '@/features/payment-methods/stores/payment-methods-store';
import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import { BUDGET_PERIOD_OPTIONS, type UserSettings } from '@/features/user-settings/types';

const draft = defineModel<UserSettings>({ required: true });
const { t } = useI18n();
const categories = useCategoriesStore();
const paymentMethods = usePaymentMethodsStore();
const accounts = useAccountsStore();

onMounted(() => {
    void categories.loadTree().catch(() => undefined);
    void paymentMethods.loadList().catch(() => undefined);
});

const categoryItems = computed(() =>
    categorySelectItems(filterCategoryTreeByType(categories.tree, 'depense'), { noneTitle: t('userSettings.entry.none') })
);

/** Moyens actifs, suivis du nom de leur compte. */
const paymentMethodItems = computed(() => [
    { title: t('userSettings.entry.none'), value: '' },
    ...paymentMethods
        .allKnownItems()
        .filter((item) => item.isActive || item.publicId === draft.value.defaultPaymentMethodPublicId)
        .map((item) => {
            const account = accounts.accounts.find((a) => a.publicId === item.accountPublicId);
            return { title: account ? `${item.label} · ${account.name}` : item.label, value: item.publicId };
        })
]);

const budgetPeriodItems = computed(() =>
    BUDGET_PERIOD_OPTIONS.map((period) => ({ title: t(`userSettings.entry.budgetPeriods.${period}`), value: period }))
);

const category = computed({
    get: () => draft.value.defaultExpenseCategoryPublicId ?? '',
    set: (value: string | null) => (draft.value.defaultExpenseCategoryPublicId = value || null)
});

const paymentMethod = computed({
    get: () => draft.value.defaultPaymentMethodPublicId ?? '',
    set: (value: string | null) => (draft.value.defaultPaymentMethodPublicId = value || null)
});
</script>

<template>
    <section class="su-settings">
        <div class="su-settings__lead">
            <h2>{{ t('userSettings.entry.title') }}</h2>
            <p>{{ t('userSettings.entry.subtitle') }}</p>
        </div>
        <div class="su-settings__fields">
            <div class="su-field">
                <label class="su-field__label" for="pref-entry-category">{{ t('userSettings.entry.category') }}</label>
                <AppSelect
                    id="pref-entry-category"
                    v-model="category"
                    :items="categoryItems"
                    item-title="title"
                    item-value="value"
                    :label="t('userSettings.entry.category')"
                    hide-details
                />
            </div>
            <div class="su-field">
                <label class="su-field__label" for="pref-entry-payment">{{ t('userSettings.entry.paymentMethod') }}</label>
                <AppSelect
                    id="pref-entry-payment"
                    v-model="paymentMethod"
                    :items="paymentMethodItems"
                    item-title="title"
                    item-value="value"
                    :label="t('userSettings.entry.paymentMethod')"
                    hide-details
                />
                <p class="su-field__hint">{{ t('userSettings.entry.paymentMethodHint') }}</p>
            </div>
            <div class="su-field">
                <label class="su-field__label" for="pref-entry-budget-period">{{ t('userSettings.entry.budgetPeriod') }}</label>
                <AppSelect
                    id="pref-entry-budget-period"
                    v-model="draft.defaultBudgetPeriod"
                    :items="budgetPeriodItems"
                    item-title="title"
                    item-value="value"
                    :label="t('userSettings.entry.budgetPeriod')"
                    hide-details
                />
            </div>
        </div>
    </section>
</template>
