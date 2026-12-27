<script setup lang="ts">
/**
 * Création ou modification d'une règle de catégorisation. `seed` pré-remplit la règle depuis une transaction
 * (« ranger toutes celles-ci pareil »).
 */
import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppCheckbox from '@/components/shared/checkbox/AppCheckbox.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { AppError, getErrorMessage } from '@/utils/errors/app-error';
import { TAX_NATURE_CODES, taxNatureCodesForType } from '@/features/categories/tax-natures';
import { categoriesInScope } from '@/features/categories/format';
import { useCategoriesStore } from '@/features/categories/stores/categories-store';
import FamilyShareSwitch from '@/features/family/components/FamilyShareSwitch.vue';
import TierPicker from '@/features/tiers/components/forms/TierPicker.vue';
import { categorizationRulesApi } from '@/features/categorization-rules/api';
import {
    buildRulePayload,
    emptyRuleFormFields,
    ruleFormFromSeed,
    ruleToFormFields,
    type RuleFormField,
    type RuleFormFields,
    type RuleSeed
} from '@/features/categorization-rules/payload';
import { RULE_LABEL_MAX, RULE_NAME_MAX, RULE_SENS, type CategorizationRule } from '@/features/categorization-rules/types';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const props = defineProps<{
    modelValue: boolean;
    rule?: CategorizationRule | null;
    seed?: RuleSeed | null;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    saved: [rule: CategorizationRule];
}>();

const { t } = useI18n();
const categoriesStore = useCategoriesStore();

const form = reactive<RuleFormFields>(emptyRuleFormFields());
const fieldErrors = reactive<Partial<Record<RuleFormField, string | null>>>({});
const error = ref<string | null>(null);
const saving = ref(false);
const editing = ref<CategorizationRule | null>(null);

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const sensItems = computed(() => RULE_SENS.map((value) => ({ title: t(`rulesPage.sens.${value}`), value })));

/** Catégories compatibles avec le sens choisi (les virements n'ont de sens que pour « tous »). */
const categoryItems = computed(() => {
    const fits = (type: string) =>
        type === 'mixte' ||
        (form.sens === 'debit' && type === 'depense') ||
        (form.sens === 'credit' && type === 'revenu') ||
        form.sens === 'tous';
    const items: { title: string; value: string }[] = [{ title: t('rulesPage.form.noCategory'), value: '' }];
    for (const root of categoriesInScope(categoriesStore.items, form.family)) {
        if (fits(root.type)) items.push({ title: root.name, value: root.publicId });
        for (const child of root.children ?? []) {
            if (fits(child.type)) items.push({ title: `↳ ${child.name}`, value: child.publicId });
        }
    }
    return items;
});

const taxNatureItems = computed(() => {
    const codes =
        form.sens === 'debit'
            ? taxNatureCodesForType('depense')
            : form.sens === 'credit'
              ? taxNatureCodesForType('revenu')
              : TAX_NATURE_CODES;
    return [
        { title: t('rulesPage.form.noTaxNature'), value: '' },
        ...codes.map((code) => ({ title: t(`taxNatures.${code}`), value: code }))
    ];
});

/** Une règle du foyer range dans les catégories et tiers du foyer : les choix de l'autre plan sont retirés. */
function setFamily(value: boolean) {
    if (value === form.family) return;
    form.family = value;
    form.categoryPublicId = '';
    form.tierPublicId = '';
}

function reset() {
    error.value = null;
    for (const key of Object.keys(fieldErrors) as RuleFormField[]) fieldErrors[key] = null;
    editing.value = props.rule ?? null;
    if (props.rule) Object.assign(form, ruleToFormFields(props.rule));
    else if (props.seed) Object.assign(form, ruleFormFromSeed(props.seed));
    else Object.assign(form, emptyRuleFormFields());
}

watch(
    () => props.modelValue,
    (value) => {
        if (!value) return;
        reset();
        void categoriesStore.loadList().catch(() => undefined);
    },
    { immediate: true }
);

async function onSave() {
    error.value = null;
    for (const key of Object.keys(fieldErrors) as RuleFormField[]) fieldErrors[key] = null;
    const built = buildRulePayload(form, { create: !editing.value });
    if (!built.ok) {
        const message = t(`rulesPage.form.errors.${built.code}`);
        if (built.field) fieldErrors[built.field] = message;
        else error.value = message;
        return;
    }
    saving.value = true;
    try {
        const saved = editing.value
            ? await categorizationRulesApi.update(editing.value.publicId, built.payload)
            : await categorizationRulesApi.create(built.payload);
        emit('saved', saved);
        open.value = false;
    } catch (e: unknown) {
        error.value = AppError.fromUnknown(e).status === 404 ? t('rulesPage.errors.notFound') : getErrorMessage(e);
    } finally {
        saving.value = false;
    }
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="editing ? t('rulesPage.form.editTitle') : t('rulesPage.form.createTitle')"
        :subtitle="t('rulesPage.form.subtitle')"
        :max-width="600"
        scrollable
        mobile-layout="fullscreen"
    >
        <AppAlert v-if="error" type="error" class="mb-4" closable @dismiss="error = null">{{ error }}</AppAlert>

        <FamilyShareSwitch v-if="!editing" :model-value="form.family" kind="rule" @update:model-value="setFamily" />

        <div class="rule-form">
            <p class="rule-form__section">{{ t('rulesPage.form.when') }}</p>
            <AppTextField
                v-model="form.labelContains"
                :label="`${t('rulesPage.form.labelContains')} *`"
                :hint="t('rulesPage.form.labelHint')"
                persistent-hint
                color="primary"
                variant="outlined"
                hide-details="auto"
                :maxlength="RULE_LABEL_MAX"
                :error="!!fieldErrors.labelContains"
                :error-messages="fieldErrors.labelContains || undefined"
            />
            <AppSelect v-model="form.sens" :items="sensItems" :label="t('rulesPage.form.sens')" float-label hide-details="auto" />
            <div class="rule-form__pair">
                <AppTextField
                    v-model="form.minAmount"
                    :label="t('rulesPage.form.minAmount')"
                    color="primary"
                    variant="outlined"
                    inputmode="decimal"
                    autocomplete="off"
                    hide-details="auto"
                    :error="!!fieldErrors.minAmount"
                    :error-messages="fieldErrors.minAmount || undefined"
                />
                <AppTextField
                    v-model="form.maxAmount"
                    :label="t('rulesPage.form.maxAmount')"
                    color="primary"
                    variant="outlined"
                    inputmode="decimal"
                    autocomplete="off"
                    hide-details="auto"
                    :error="!!fieldErrors.maxAmount"
                    :error-messages="fieldErrors.maxAmount || undefined"
                />
            </div>

            <p class="rule-form__section">{{ t('rulesPage.form.then') }}</p>
            <AppSelect
                v-model="form.categoryPublicId"
                :items="categoryItems"
                :label="t('rulesPage.form.category')"
                float-label
                hide-details="auto"
                searchable
                :search-placeholder="t('rulesPage.form.categorySearch')"
            />
            <TierPicker
                v-model="form.tierPublicId"
                :family="form.family"
                :label="t('rulesPage.form.tier')"
                float-label
                hide-details="auto"
            />
            <AppSelect
                v-model="form.taxNature"
                :items="taxNatureItems"
                :label="t('rulesPage.form.taxNature')"
                :hint="t('rulesPage.form.taxNatureHint')"
                persistent-hint
                float-label
                hide-details="auto"
            />

            <p class="rule-form__section">{{ t('rulesPage.form.settings') }}</p>
            <AppTextField
                v-model="form.name"
                :label="`${t('rulesPage.form.name')} *`"
                color="primary"
                variant="outlined"
                hide-details="auto"
                :maxlength="RULE_NAME_MAX"
                :error="!!fieldErrors.name"
                :error-messages="fieldErrors.name || undefined"
            />
            <AppTextField
                v-model="form.priority"
                :label="t('rulesPage.form.priority')"
                :hint="t('rulesPage.form.priorityHint')"
                persistent-hint
                color="primary"
                variant="outlined"
                inputmode="numeric"
                autocomplete="off"
                hide-details="auto"
                :error="!!fieldErrors.priority"
                :error-messages="fieldErrors.priority || undefined"
            />
            <AppCheckbox v-model="form.isActive" density="compact" :label="t('rulesPage.form.isActive')" />
        </div>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="saving" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" :disabled="saving" @click="onSave">{{ t('common.save') }}</button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.rule-form {
    display: flex;
    flex-direction: column;
    gap: 14px;
}

.rule-form__section {
    margin: 6px 0 -4px;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--gray);
}

.rule-form__pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
}

@media (max-width: 600px) {
    .rule-form__pair {
        grid-template-columns: 1fr;
    }
}
</style>
