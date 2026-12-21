<script setup lang="ts">
/**
 * Champs d’un relevé de solde (création ou correction). Indépendant du shell modal.
 * `form` est un objet réactif détenu par le parent ; la mutation des champs est intentionnelle.
 */
/* eslint-disable vue/no-mutating-props -- shared reactive form owned by parent */
defineOptions({ name: 'AccountSnapshotForm' });

import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AppDatePicker from '@/components/shared/date-picker/AppDatePicker.vue';
import { useUserSettingsStore } from '@/features/user-settings/stores/user-settings-store';
import { useTodayYmd } from '@/utils/helpers/today';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

export type AccountSnapshotFormFields = {
    balance: number;
    snapshotAt: string;
    note: string;
};

const props = defineProps<{
    form: AccountSnapshotFormFields;
    balanceError?: string | null;
}>();

const { t } = useI18n();

const settings = useUserSettingsStore();
/** Pas de relevé dans le futur : « aujourd'hui » dans le fuseau des réglages. */
const maxSnapshotDate = useTodayYmd(() => settings.current.timezone);

const snapshotAtModel = computed({
    get: () => props.form.snapshotAt || null,
    set: (value: string | null) => {
        props.form.snapshotAt = value ?? maxSnapshotDate.value;
    }
});
</script>

<template>
    <div>
        <AppTextField
            v-model.number="form.balance"
            :label="t('comptesPage.snapshots.fields.balance')"
            type="number"
            step="0.01"
            variant="outlined"
            density="comfortable"
            class="mb-3"
            :error="!!balanceError"
            :error-messages="balanceError || undefined"
            hide-details="auto"
        />
        <div class="mb-3">
            <AppDatePicker
                v-model="snapshotAtModel"
                :label="t('comptesPage.snapshots.fields.snapshotAt')"
                :max="maxSnapshotDate"
                color="primary"
                hide-details
                :clearable="false"
            />
        </div>
        <AppTextField
            v-model="form.note"
            :label="t('comptesPage.snapshots.fields.note')"
            variant="outlined"
            density="comfortable"
            hide-details="auto"
        />
    </div>
</template>
