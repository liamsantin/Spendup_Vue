<script setup lang="ts">
/** Étape « Identité » : en-tête de la déclaration et identité des deux personnes. */
defineOptions({ name: 'TaxHeaderForm' });

import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AppForm from '@/components/shared/form/AppForm.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import AppSwitch from '@/components/shared/switch/AppSwitch.vue';
import TaxIdentityFields from '@/features/tax/components/TaxIdentityFields.vue';
import { isCipher } from '@/features/vault/crypto';
import type { TaxHeaderState } from '@/features/tax/identity';
import { TAX_CIVIL_STATUSES } from '@/features/tax/types';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import GlossaryTip from '@/features/glossary/components/GlossaryTip.vue';

const header = defineModel<TaxHeaderState>({ required: true });

defineProps<{
    cantonItems: { title: string; value: string }[];
    statusItems: { title: string; value: string }[];
    /** Le canton se fige dès qu'une case est remplie. */
    cantonLocked: boolean;
    /** Dossier commun figé ou pas encore accepté : aucune action d'écriture proposée. */
    readonly?: boolean;
}>();

const emit = defineEmits<{ submit: [] }>();

const { t } = useI18n();

const civilItems = computed(() => [
    { title: t('taxPage.civilStatuses.none'), value: '' },
    ...TAX_CIVIL_STATUSES.map((value) => ({ title: t(`taxPage.civilStatuses.${value}`), value }))
]);
const taxationItems = computed(() =>
    (['ordinaire', 'source'] as const).map((value) => ({ title: t(`taxPage.taxationModes.${value}`), value }))
);
</script>

<template>
    <AppForm class="tax-form" :readonly="readonly" @submit.prevent="emit('submit')">
        <div class="tax-form__row">
            <label class="tax-form__label" for="tax-name">{{ t('taxPage.name') }}</label>
            <div class="tax-form__field">
                <AppTextField
                    id="tax-name"
                    v-model="header.name"
                    color="primary"
                    variant="outlined"
                    hide-details="auto"
                    maxlength="80"
                    :placeholder="t('taxPage.namePlaceholder')"
                />
            </div>
        </div>
        <div class="tax-form__row">
            <label class="tax-form__label" for="tax-status">{{ t('taxPage.status') }}</label>
            <div class="tax-form__field">
                <AppSelect
                    id="tax-status"
                    v-model="header.status"
                    :items="statusItems"
                    :label="t('taxPage.status')"
                    :disabled="readonly"
                    hide-details="auto"
                />
            </div>
        </div>
        <div class="tax-form__row">
            <label class="tax-form__label" for="tax-canton">{{ t('taxPage.canton') }}</label>
            <div class="tax-form__field">
                <AppSelect
                    id="tax-canton"
                    v-model="header.canton"
                    :items="cantonItems"
                    :label="t('taxPage.canton')"
                    :disabled="cantonLocked || readonly"
                    hide-details="auto"
                />
            </div>
        </div>
        <div class="tax-form__row">
            <label class="tax-form__label" for="tax-couple">{{ t('taxPage.couple') }}</label>
            <div class="tax-form__field">
                <AppSwitch id="tax-couple" v-model="header.couple" :disabled="readonly" />
            </div>
        </div>
        <div class="tax-form__row">
            <label class="tax-form__label" for="tax-civil">{{ t('taxPage.civilStatus') }}</label>
            <div class="tax-form__field">
                <AppSelect
                    id="tax-civil"
                    v-model="header.civilStatus"
                    :items="civilItems"
                    :label="t('taxPage.civilStatus')"
                    :disabled="readonly"
                    hide-details="auto"
                />
            </div>
        </div>
        <div class="tax-form__row">
            <div class="su-label-tip">
                <label class="tax-form__label" for="tax-taxation">{{ t('taxPage.taxationMode') }}</label>
                <GlossaryTip term="taxAtSource" />
            </div>
            <div class="tax-form__field">
                <AppSelect
                    id="tax-taxation"
                    v-model="header.taxationMode"
                    :items="taxationItems"
                    :label="t('taxPage.taxationMode')"
                    :disabled="readonly"
                    hide-details="auto"
                />
                <p v-if="header.taxationMode === 'source'" class="tax-line__hint">{{ t('taxPage.taxationSourceHint') }}</p>
            </div>
        </div>
        <div class="tax-form__row">
            <label class="tax-form__label" for="tax-taxpayer">{{ t('taxPage.taxpayerNumber') }}</label>
            <div class="tax-form__field">
                <!-- chiffré par le Coffre mais illisible (Coffre fermé) : affiché verrouillé, renvoyé tel quel -->
                <AppTextField
                    v-if="isCipher(header.taxpayerNumber)"
                    id="tax-taxpayer"
                    :model-value="`🔒 ${t('vault.unreadable')}`"
                    variant="outlined"
                    hide-details="auto"
                    disabled
                />
                <AppTextField
                    v-else
                    id="tax-taxpayer"
                    v-model="header.taxpayerNumber"
                    color="primary"
                    variant="outlined"
                    hide-details="auto"
                    maxlength="40"
                />
            </div>
        </div>
        <div class="tax-form__row">
            <label class="tax-form__label" for="tax-notes">{{ t('taxPage.notes') }}</label>
            <div class="tax-form__field tax-form__field--wide">
                <AppTextField
                    v-if="isCipher(header.notes)"
                    id="tax-notes"
                    :model-value="`🔒 ${t('vault.unreadable')}`"
                    variant="outlined"
                    hide-details="auto"
                    disabled
                />
                <AppTextarea
                    v-else
                    id="tax-notes"
                    v-model="header.notes"
                    color="primary"
                    variant="outlined"
                    hide-details="auto"
                    rows="2"
                    maxlength="4000"
                    auto-grow
                />
            </div>
        </div>

        <h2 class="tax-form__legend">{{ t('taxPage.persons.1') }}</h2>
        <TaxIdentityFields v-model="header.person1" id-prefix="tax-p1" />

        <template v-if="header.couple">
            <h2 class="tax-form__legend">{{ t('taxPage.persons.2') }}</h2>
            <TaxIdentityFields v-model="header.person2" id-prefix="tax-p2" />
        </template>
    </AppForm>
</template>
