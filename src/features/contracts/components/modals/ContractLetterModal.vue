<script setup lang="ts">
/**
 * Préparer la lettre de résiliation (D5) : langue, expéditeur, destinataire, lieu et fin souhaitée, puis la lettre en
 * A4 (« Imprimer / Enregistrer en PDF » du navigateur). Rien n'est enregistré ni envoyé au fournisseur.
 */
import { computed, reactive, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppDatePicker from '@/components/shared/date-picker/AppDatePicker.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import { todayYmdInTimeZone } from '@/features/accounts/format';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import LegacyPrintFrame from '@/features/legacy/components/print/LegacyPrintFrame.vue';
import { useUserSettingsStore } from '@/features/user-settings';
import {
    CONTRACT_LETTER_LANGS,
    buildCancellationLetter,
    contractLetterLangOf,
    senderBlockOf,
    type ContractLetterLang
} from '@/features/contracts/letter';
import type { Contract } from '@/features/contracts/types';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const props = defineProps<{ modelValue: boolean; contract: Contract | null }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const { t, locale } = useI18n();
const fieldId = useId();
const auth = useAuthStore();
const settings = useUserSettingsStore();
const printOpen = ref(false);
const form = reactive<{ lang: ContractLetterLang; sender: string; recipient: string; place: string; effectiveOn: string | null }>({
    lang: 'fr',
    sender: '',
    recipient: '',
    place: '',
    effectiveOn: null
});

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});
const langItems = CONTRACT_LETTER_LANGS.map((value) => ({ title: t(`contractsPage.letter.langs.${value}`), value }));

watch(
    () => props.modelValue,
    (value) => {
        if (!value || !props.contract) return;
        const c = props.contract;
        Object.assign(form, {
            lang: contractLetterLangOf(locale.value),
            sender: senderBlockOf(auth.user),
            recipient: c.tierName ?? '',
            place: '',
            effectiveOn: c.cancellationEffectiveOn ?? c.nextPossibleEnd ?? null
        });
    }
);

const letter = computed(() =>
    props.contract
        ? buildCancellationLetter({
              lang: form.lang,
              contractName: props.contract.name,
              contractNumber: props.contract.contractNumber,
              effectiveOn: form.effectiveOn,
              place: form.place,
              date: todayYmdInTimeZone(settings.current.timezone),
              senderName: form.sender.split('\n')[0] ?? ''
          })
        : null
);

function showLetter() {
    open.value = false;
    printOpen.value = true;
}
</script>

<template>
    <AppModalBase v-model="open" :title="t('contractsPage.letter.title')" :subtitle="contract?.name" :max-width="560">
        <p class="contract-letter__intro">{{ t('contractsPage.letter.intro') }}</p>
        <div class="su-field">
            <label class="su-field__label" :for="`${fieldId}-lang`">{{ t('contractsPage.letter.lang') }}</label>
            <AppSelect
                :id="`${fieldId}-lang`"
                v-model="form.lang"
                :items="langItems"
                :label="t('contractsPage.letter.lang')"
                hide-details
            />
        </div>
        <div class="su-field">
            <label class="su-field__label" :for="`${fieldId}-sender`">{{ t('contractsPage.letter.sender') }}</label>
            <AppTextarea
                :id="`${fieldId}-sender`"
                v-model="form.sender"
                rows="3"
                auto-grow
                color="primary"
                variant="outlined"
                hide-details="auto"
                :hint="t('contractsPage.letter.senderHint')"
                persistent-hint
            />
        </div>
        <div class="su-field">
            <label class="su-field__label" :for="`${fieldId}-recipient`">{{ t('contractsPage.letter.recipient') }}</label>
            <AppTextarea
                :id="`${fieldId}-recipient`"
                v-model="form.recipient"
                rows="3"
                auto-grow
                color="primary"
                variant="outlined"
                hide-details="auto"
                :hint="t('contractsPage.letter.recipientHint')"
                persistent-hint
            />
        </div>
        <div class="su-field">
            <label class="su-field__label" :for="`${fieldId}-place`">{{ t('contractsPage.letter.place') }}</label>
            <AppTextField
                :id="`${fieldId}-place`"
                v-model="form.place"
                color="primary"
                variant="outlined"
                hide-details="auto"
                maxlength="80"
            />
        </div>
        <div class="su-field">
            <label class="su-field__label" :for="`${fieldId}-effective`">{{ t('contractsPage.letter.effectiveOn') }}</label>
            <AppDatePicker :id="`${fieldId}-effective`" v-model="form.effectiveOn" clearable />
            <p class="contract-letter__hint">{{ t('contractsPage.letter.effectiveHint') }}</p>
        </div>
        <template #footer="{ close }">
            <button type="button" class="su-btn" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" data-test="contract-letter-show" @click="showLetter">
                {{ t('contractsPage.letter.show') }}
            </button>
        </template>
    </AppModalBase>

    <LegacyPrintFrame v-model="printOpen" :label="t('contractsPage.letter.title')" test-id="contract-letter-print">
        <template v-if="letter">
            <div class="contract-letter__addresses">
                <p class="contract-letter__block">{{ form.sender }}</p>
                <p class="contract-letter__block contract-letter__recipient">{{ form.recipient }}</p>
            </div>
            <p class="contract-letter__date">{{ letter.placeDate }}</p>
            <p class="contract-letter__subject">
                <strong>{{ letter.subject }}</strong>
                <template v-if="letter.reference"><br />{{ letter.reference }}</template>
            </p>
            <p>{{ letter.salutation }}</p>
            <p v-for="(paragraph, index) in letter.body" :key="index">{{ paragraph }}</p>
            <p>{{ letter.closing }}</p>
            <p class="contract-letter__signature">{{ letter.signature }}</p>
        </template>
    </LegacyPrintFrame>
</template>

<style scoped>
.contract-letter__intro,
.contract-letter__hint {
    margin: 0 0 16px;
    color: var(--gray);
    font-size: 14px;
}

.contract-letter__hint {
    margin: 6px 0 0;
    font-size: 13px;
}

.su-field {
    margin-bottom: 16px;
}
</style>

<style>
/* Lettre rendue dans le cadre d'impression (téléporté vers `body`) : styles non limités. */
.contract-letter__addresses {
    display: flex;
    flex-direction: column;
    gap: 14mm;
    margin-bottom: 14mm;
}

.contract-letter__block {
    white-space: pre-line;
}

.contract-letter__recipient {
    margin-left: 95mm !important;
}

/* aperçu sur un petit écran : la feuille est plus étroite que cette marge (l'impression garde 95 mm) */
@media screen and (max-width: 767px) {
    .contract-letter__recipient {
        margin-left: 40% !important;
    }
}

.contract-letter__date {
    margin: 0 0 10mm !important;
}

.contract-letter__subject {
    margin: 0 0 8mm !important;
}

.contract-letter__signature {
    margin-top: 18mm !important;
}
</style>
