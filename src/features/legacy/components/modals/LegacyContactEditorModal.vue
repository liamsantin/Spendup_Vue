<script setup lang="ts">
/**
 * Invitation d'un proche (adresse et réglages) ou modification des réglages d'un proche : lien, parties ouvertes, délai,
 * motifs autorisés. L'invitation ne révèle jamais si un compte existe à cette adresse.
 */
defineOptions({ name: 'LegacyContactEditorModal' });

import { computed, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppCheckbox from '@/components/shared/checkbox/AppCheckbox.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import PlanUpsell from '@/features/subscription/components/PlanUpsell.vue';
import {
    defaultLegacyContactSettings,
    isPlausibleEmail,
    isValidLegacyContactSettings,
    LEGACY_RELATIONS,
    LEGACY_WAIT_DAYS,
    type LegacyContact,
    type LegacyContactSettings
} from '@/features/legacy/contacts';
import { LEGACY_SECTIONS } from '@/features/legacy/sections';
import { useLegacyContactsStore } from '@/features/legacy/stores/legacy-contacts-store';
import type { LegacySection } from '@/features/legacy/types';
import { getErrorMessage } from '@/utils/errors/app-error';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const props = defineProps<{ modelValue: boolean; contact: LegacyContact | null }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const { t } = useI18n();
const store = useLegacyContactsStore();
const fieldId = useId();

const email = ref('');
const settings = ref<LegacyContactSettings>(defaultLegacyContactSettings());
const emailError = ref<string | null>(null);
const localError = ref<string | null>(null);

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});
const inviting = computed(() => props.contact == null);
const relationItems = computed(() => LEGACY_RELATIONS.map((value) => ({ title: t(`legacyPage.contacts.relations.${value}`), value })));
const waitItems = computed(() =>
    LEGACY_WAIT_DAYS.map((value) => ({ title: t('legacyPage.contacts.days', { count: value }, value), value }))
);
const valid = computed(() => isValidLegacyContactSettings(settings.value));
const canSave = computed(() => !store.acting && valid.value && (!inviting.value || email.value.trim() !== ''));

watch(
    () => props.modelValue,
    (isOpen) => {
        if (!isOpen) return;
        const c = props.contact;
        email.value = '';
        settings.value = c
            ? {
                  relation: c.relation,
                  sections: [...c.sections],
                  waitDays: c.waitDays,
                  mayRequestDeath: c.mayRequestDeath,
                  mayRequestIncapacity: c.mayRequestIncapacity
              }
            : defaultLegacyContactSettings();
        emailError.value = null;
        localError.value = null;
        store.clearError();
    },
    { immediate: true }
);

function toggleSection(section: LegacySection, on: boolean | null) {
    const next = new Set(settings.value.sections);
    if (on) next.add(section);
    else next.delete(section);
    settings.value = { ...settings.value, sections: LEGACY_SECTIONS.filter((s) => next.has(s)) };
}

async function onSave() {
    emailError.value = null;
    localError.value = null;
    if (inviting.value && !isPlausibleEmail(email.value)) {
        emailError.value = t('legacyPage.contacts.editor.emailInvalid');
        return;
    }
    if (!valid.value) return;
    try {
        if (props.contact) await store.update(props.contact.publicId, settings.value);
        else await store.invite({ ...settings.value, email: email.value });
        open.value = false;
    } catch (e: unknown) {
        localError.value = store.planRequired ? null : getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="inviting ? t('legacyPage.contacts.editor.inviteTitle') : t('legacyPage.contacts.editor.editTitle')"
        :max-width="640"
        scrollable
        mobile-layout="fullscreen"
    >
        <AppAlert v-if="localError" type="error" class="mb-4" closable @dismiss="localError = null">{{ localError }}</AppAlert>
        <PlanUpsell
            v-if="store.planRequired"
            compact
            class="mb-4"
            :feature-code="store.planRequired.featureCode"
            :required-plan-code="store.planRequired.requiredPlanCode"
            :feature-name="t('legacyPage.plan.feature')"
        />
        <form class="legacy-contact-editor" novalidate @submit.prevent="onSave">
            <template v-if="inviting">
                <AppTextField
                    :id="`${fieldId}-email`"
                    v-model="email"
                    data-test="legacy-contact-email"
                    type="email"
                    autocomplete="email"
                    variant="outlined"
                    color="primary"
                    :label="t('legacyPage.contacts.editor.email')"
                    :hint="t('legacyPage.contacts.editor.emailHint')"
                    persistent-hint
                    :error-messages="emailError || undefined"
                />
            </template>
            <AppSelect
                :id="`${fieldId}-relation`"
                v-model="settings.relation"
                data-test="legacy-contact-relation"
                :items="relationItems"
                :label="t('legacyPage.contacts.editor.relation')"
                hide-details
            />
            <fieldset class="legacy-contact-editor__group">
                <legend>{{ t('legacyPage.contacts.editor.sections') }}</legend>
                <p class="legacy-contact-editor__hint">{{ t('legacyPage.contacts.editor.sectionsHint') }}</p>
                <div class="legacy-contact-editor__sections">
                    <AppCheckbox
                        v-for="section in LEGACY_SECTIONS"
                        :key="section"
                        density="compact"
                        :data-test="`legacy-contact-section-${section}`"
                        :model-value="settings.sections.includes(section)"
                        :label="t(`legacyPage.sections.${section}.label`)"
                        @update:model-value="toggleSection(section, $event)"
                    />
                </div>
                <p v-if="settings.sections.length === 0" class="legacy-contact-editor__error" data-test="legacy-contact-sections-error">
                    {{ t('legacyPage.contacts.editor.sectionsRequired') }}
                </p>
            </fieldset>
            <AppSelect
                :id="`${fieldId}-wait`"
                v-model="settings.waitDays"
                data-test="legacy-contact-wait"
                :items="waitItems"
                :label="t('legacyPage.contacts.editor.wait')"
                :hint="t('legacyPage.contacts.editor.waitHint')"
                persistent-hint
            />
            <fieldset class="legacy-contact-editor__group">
                <legend>{{ t('legacyPage.contacts.editor.reasons') }}</legend>
                <AppCheckbox
                    v-model="settings.mayRequestDeath"
                    density="compact"
                    data-test="legacy-contact-death"
                    :label="t('legacyPage.contacts.reasons.death')"
                />
                <AppCheckbox
                    v-model="settings.mayRequestIncapacity"
                    density="compact"
                    data-test="legacy-contact-incapacity"
                    :label="t('legacyPage.contacts.reasons.incapacity')"
                />
                <p v-if="!settings.mayRequestDeath && !settings.mayRequestIncapacity" class="legacy-contact-editor__error">
                    {{ t('legacyPage.contacts.editor.reasonsRequired') }}
                </p>
            </fieldset>
        </form>
        <template #footer="{ close }">
            <button type="button" class="su-btn" :disabled="store.acting" @click="close">{{ t('common.cancel') }}</button>
            <button type="button" class="su-btn su-btn--ink" data-test="legacy-contact-save" :disabled="!canSave" @click="onSave">
                {{ inviting ? t('legacyPage.contacts.editor.invite') : t('legacyPage.editor.save') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.legacy-contact-editor {
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.legacy-contact-editor__group {
    border: 0;
    margin: 0;
    padding: 0;
}

.legacy-contact-editor__group legend {
    color: var(--ink);
    font-size: 14px;
    font-weight: 600;
}

.legacy-contact-editor__hint {
    margin: 2px 0 6px;
    color: var(--gray);
    font-size: 13px;
}

.legacy-contact-editor__sections {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
}

.legacy-contact-editor__error {
    margin: 4px 0 0;
    color: rgb(var(--app-theme-error));
    font-size: 13px;
}
</style>
