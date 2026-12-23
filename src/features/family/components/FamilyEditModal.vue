<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { FAMILY_CURRENCIES, FAMILY_DESCRIPTION_MAX_LENGTH, FAMILY_NAME_MAX_LENGTH } from '@/features/family/rules';
import { useFamilyStore } from '@/features/family/stores/family-store';
import { userCurrency } from '@/features/user-settings/display-preferences';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const { t } = useI18n();
const store = useFamilyStore();

const name = ref('');
const description = ref('');
const currency = ref<string>(userCurrency());
const currencyItems = FAMILY_CURRENCIES.map((value) => ({ title: value, value }));

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

watch(
    () => props.modelValue,
    (isOpen) => {
        if (!isOpen || !store.family) return;
        name.value = store.family.name;
        description.value = store.family.description ?? '';
        currency.value = store.family.currency;
    },
    { immediate: true }
);

const canSave = computed(() => name.value.trim().length > 0 && !store.acting);

async function save() {
    const current = store.family;
    if (!current || !canSave.value) return;
    const changes: { name?: string; description?: string | null; currency?: string } = {};
    if (name.value.trim() !== current.name) changes.name = name.value.trim();
    if ((description.value.trim() || null) !== (current.description ?? null)) changes.description = description.value.trim() || null;
    if (currency.value !== current.currency) changes.currency = currency.value;
    try {
        if (Object.keys(changes).length) await store.update(changes);
        open.value = false;
    } catch {
        // erreur via store.error (409 si un autre responsable a modifié le foyer)
    }
}
</script>

<template>
    <AppModalBase v-model="open" :title="t('familyPage.edit.title')" :max-width="480" :scrollable="false">
        <div class="family-edit">
            <p v-if="store.error" class="family-edit__error">{{ store.error }}</p>
            <label class="family-edit__label" for="family-edit-name">{{ t('familyPage.fields.name') }}</label>
            <AppTextField id="family-edit-name" v-model="name" variant="outlined" hide-details="auto" :maxlength="FAMILY_NAME_MAX_LENGTH" />
            <label class="family-edit__label" for="family-edit-description">{{ t('familyPage.fields.description') }}</label>
            <AppTextarea
                id="family-edit-description"
                v-model="description"
                variant="outlined"
                rows="2"
                auto-grow
                hide-details="auto"
                :maxlength="FAMILY_DESCRIPTION_MAX_LENGTH"
            />
            <AppSelect
                v-model="currency"
                :items="currencyItems"
                item-title="title"
                item-value="value"
                :label="t('familyPage.fields.currency')"
                hide-details
            />
        </div>

        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ghost" :disabled="store.acting" @click="close">
                {{ t('common.cancel') }}
            </button>
            <button type="button" class="su-btn su-btn--ink" :disabled="!canSave" @click="save">
                {{ t('familyPage.edit.save') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.family-edit {
    display: grid;
    gap: 10px;
}

.family-edit__label {
    color: var(--ink);
    font-size: 13px;
}

.family-edit__error {
    margin: 0;
    color: rgb(var(--app-theme-error));
    font-size: 13px;
}
</style>
