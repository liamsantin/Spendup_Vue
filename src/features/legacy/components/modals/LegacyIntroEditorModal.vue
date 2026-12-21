<script setup lang="ts">
/** Mot d'introduction du dossier (vide : effacé). Chiffré par le store avant l'envoi. */
defineOptions({ name: 'LegacyIntroEditorModal' });

import { computed, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import PlanUpsell from '@/features/subscription/components/PlanUpsell.vue';
import LegacySecretWarning from '@/features/legacy/components/LegacySecretWarning.vue';
import { buildLegacyIntro, LEGACY_INTRO_MAX } from '@/features/legacy/payload';
import { looksLikeSecret } from '@/features/legacy/secret-check';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';
import { getErrorMessage } from '@/utils/errors/app-error';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';

const props = defineProps<{ modelValue: boolean; intro: string | null }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; saved: [] }>();

const { t } = useI18n();
const store = useLegacyStore();
const fieldId = useId();

const text = ref('');
const fieldError = ref<string | null>(null);
const localError = ref<string | null>(null);

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const hints = computed(() => looksLikeSecret(text.value));
const canSave = computed(() => !store.acting && text.value.trim() !== (props.intro ?? '').trim());

watch(
    () => props.modelValue,
    (isOpen) => {
        if (!isOpen) return;
        text.value = props.intro ?? '';
        fieldError.value = null;
        localError.value = null;
    },
    { immediate: true }
);

async function onSave() {
    fieldError.value = null;
    localError.value = null;
    const built = buildLegacyIntro(text.value);
    if (!built.ok) {
        fieldError.value = t(`legacyPage.errors.${built.code}`, { max: LEGACY_INTRO_MAX });
        return;
    }
    try {
        await store.updateIntro(built.value);
        emit('saved');
        open.value = false;
    } catch (e: unknown) {
        localError.value = store.planRequired ? null : getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalBase v-model="open" :title="t('legacyPage.intro.title')" :max-width="640" scrollable mobile-layout="fullscreen">
        <AppAlert v-if="localError" type="error" class="mb-4" closable @dismiss="localError = null">{{ localError }}</AppAlert>
        <PlanUpsell
            v-if="store.planRequired"
            compact
            class="mb-4"
            :feature-code="store.planRequired.featureCode"
            :required-plan-code="store.planRequired.requiredPlanCode"
            :feature-name="t('legacyPage.plan.feature')"
        />
        <form class="legacy-intro" novalidate @submit.prevent="onSave">
            <label :for="`${fieldId}-intro`" class="legacy-intro__label">{{ t('legacyPage.intro.label') }}</label>
            <AppTextarea
                :id="`${fieldId}-intro`"
                v-model="text"
                data-test="legacy-intro-text"
                variant="outlined"
                color="primary"
                rows="5"
                auto-grow
                hide-details="auto"
                :maxlength="LEGACY_INTRO_MAX"
                counter
                :hint="t('legacyPage.intro.hint')"
                persistent-hint
                :error-messages="fieldError || undefined"
            />
            <LegacySecretWarning :hints="hints" />
        </form>
        <template #footer="{ close }">
            <button type="button" class="su-btn" :disabled="store.acting" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" data-test="legacy-intro-save" :disabled="!canSave" @click="onSave">
                {{ t('legacyPage.editor.save') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.legacy-intro {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.legacy-intro__label {
    color: var(--ink);
    font-size: 14px;
}
</style>
