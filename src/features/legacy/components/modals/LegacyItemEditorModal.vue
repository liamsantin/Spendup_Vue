<script setup lang="ts">
/**
 * Création ou modification d'un élément du dossier. Les textes sont validés ici (limites en clair), puis chiffrés par
 * le store avant l'envoi. Un champ illisible sur cet appareil reste verrouillé et repart tel quel. Le lien vers un
 * fichier de la bibliothèque (ou vers l'entité déjà liée) se règle ici ; la copie de l'entité repart avec l'élément.
 */
defineOptions({ name: 'LegacyItemEditorModal' });

import { computed, reactive, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import PlanUpsell from '@/features/subscription/components/PlanUpsell.vue';
import LegacyItemLinkField from '@/features/legacy/components/LegacyItemLinkField.vue';
import LegacySecretWarning from '@/features/legacy/components/LegacySecretWarning.vue';
import { isLegacyCipher } from '@/features/legacy/cipher';
import {
    buildLegacyItemPlain,
    emptyLegacyItemFields,
    isLegacyItemDirty,
    LEGACY_BODY_MAX,
    LEGACY_LOCATION_MAX,
    LEGACY_TITLE_MAX,
    legacyItemToFields,
    type LegacyItemLink,
    type LegacyItemFields,
    type LegacyPayloadErrorCode
} from '@/features/legacy/payload';
import { LEGACY_SECTIONS } from '@/features/legacy/sections';
import { LEGACY_SNAPSHOT_MAX } from '@/features/legacy/snapshot';
import { secretHintsOf } from '@/features/legacy/secret-check';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';
import type { LegacyItem, LegacySection } from '@/features/legacy/types';
import { getErrorMessage } from '@/utils/errors/app-error';
import AppTextarea from '@/components/shared/textarea/AppTextarea.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';

const props = withDefaults(
    defineProps<{
        modelValue: boolean;
        /** Élément à modifier ; absent : création. */
        item?: LegacyItem | null;
        /** Partie proposée à la création. */
        section?: LegacySection;
    }>(),
    { item: null, section: 'essentials' }
);

const emit = defineEmits<{
    'update:modelValue': [value: boolean];
    saved: [item: LegacyItem];
}>();

const { t } = useI18n();
const store = useLegacyStore();
const fieldId = useId();

const form = reactive<LegacyItemFields>(emptyLegacyItemFields(props.section));
const fieldErrors = reactive<Record<'section' | 'title' | 'body' | 'location' | 'link', string | null>>({
    section: null,
    title: null,
    body: null,
    location: null,
    link: null
});
const localError = ref<string | null>(null);

const open = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit('update:modelValue', value)
});

const isEdit = computed(() => props.item != null);
const lockedLabel = computed(() => `🔒 ${t('legacyPage.locked')}`);
const sectionItems = computed(() => LEGACY_SECTIONS.map((value) => ({ title: t(`legacyPage.sections.${value}.label`), value })));
const hints = computed(() => secretHintsOf([form.title, form.location, form.body].filter((value) => !isLegacyCipher(value))));
const canSave = computed(() => !store.acting && (!props.item || isLegacyItemDirty(props.item, form)));

const ERROR_MAX: Partial<Record<LegacyPayloadErrorCode, number>> = {
    titleTooLong: LEGACY_TITLE_MAX,
    bodyTooLong: LEGACY_BODY_MAX,
    locationTooLong: LEGACY_LOCATION_MAX,
    snapshotTooLong: LEGACY_SNAPSHOT_MAX
};

function setLink(link: LegacyItemLink | null) {
    form.link = link;
}

function resetErrors() {
    fieldErrors.section = null;
    fieldErrors.title = null;
    fieldErrors.body = null;
    fieldErrors.location = null;
    fieldErrors.link = null;
    localError.value = null;
}

watch(
    () => props.modelValue,
    (isOpen) => {
        if (!isOpen) return;
        Object.assign(form, props.item ? legacyItemToFields(props.item) : emptyLegacyItemFields(props.section));
        resetErrors();
    },
    { immediate: true }
);

async function onSave() {
    resetErrors();
    const built = buildLegacyItemPlain(form);
    if (!built.ok) {
        const message = t(`legacyPage.errors.${built.code}`, { max: ERROR_MAX[built.code] ?? 0 });
        if (built.field && built.field in fieldErrors) fieldErrors[built.field as keyof typeof fieldErrors] = message;
        else localError.value = message;
        return;
    }
    try {
        const saved = props.item ? await store.updateItem(props.item.publicId, form) : await store.createItem(form);
        emit('saved', saved);
        open.value = false;
    } catch (e: unknown) {
        localError.value = store.planRequired ? null : getErrorMessage(e);
    }
}
</script>

<template>
    <AppModalBase
        v-model="open"
        :title="isEdit ? t('legacyPage.editor.editTitle') : t('legacyPage.editor.createTitle')"
        :max-width="640"
        :height="760"
        scrollable
        mobile-layout="fullscreen"
    >
        <AppAlert v-if="localError" type="error" class="mb-4" closable data-test="legacy-editor-error" @dismiss="localError = null">
            {{ localError }}
        </AppAlert>
        <PlanUpsell
            v-if="store.planRequired"
            compact
            class="mb-4"
            data-test="legacy-plan-upsell"
            :feature-code="store.planRequired.featureCode"
            :required-plan-code="store.planRequired.requiredPlanCode"
            :feature-name="t('legacyPage.plan.feature')"
        />

        <form class="legacy-editor" novalidate @submit.prevent="onSave">
            <div class="legacy-editor__row">
                <label :for="`${fieldId}-section`" class="legacy-editor__label">{{ t('legacyPage.editor.fields.section') }}</label>
                <AppSelect
                    :id="`${fieldId}-section`"
                    v-model="form.section"
                    :items="sectionItems"
                    :label="t('legacyPage.editor.fields.section')"
                    hide-details="auto"
                    :error="!!fieldErrors.section"
                    :error-messages="fieldErrors.section || undefined"
                />
            </div>

            <div class="legacy-editor__row">
                <label :for="`${fieldId}-title`" class="legacy-editor__label">{{ t('legacyPage.editor.fields.title') }} *</label>
                <AppTextField
                    v-if="isLegacyCipher(form.title)"
                    :id="`${fieldId}-title`"
                    :model-value="lockedLabel"
                    variant="outlined"
                    hide-details
                    disabled
                />
                <AppTextField
                    v-else
                    :id="`${fieldId}-title`"
                    v-model="form.title"
                    data-test="legacy-editor-title"
                    variant="outlined"
                    color="primary"
                    hide-details="auto"
                    :maxlength="LEGACY_TITLE_MAX"
                    counter
                    :error-messages="fieldErrors.title || undefined"
                />
            </div>

            <div class="legacy-editor__row">
                <label :for="`${fieldId}-location`" class="legacy-editor__label">{{ t('legacyPage.editor.fields.location') }}</label>
                <AppTextField
                    v-if="isLegacyCipher(form.location)"
                    :id="`${fieldId}-location`"
                    :model-value="lockedLabel"
                    variant="outlined"
                    hide-details
                    disabled
                />
                <AppTextarea
                    v-else
                    :id="`${fieldId}-location`"
                    v-model="form.location"
                    data-test="legacy-editor-location"
                    variant="outlined"
                    color="primary"
                    rows="2"
                    auto-grow
                    hide-details="auto"
                    :maxlength="LEGACY_LOCATION_MAX"
                    counter
                    :hint="t('legacyPage.editor.locationHint')"
                    persistent-hint
                    :error-messages="fieldErrors.location || undefined"
                />
            </div>

            <div class="legacy-editor__row">
                <label :for="`${fieldId}-body`" class="legacy-editor__label">{{ t('legacyPage.editor.fields.body') }}</label>
                <AppTextField
                    v-if="isLegacyCipher(form.body)"
                    :id="`${fieldId}-body`"
                    :model-value="lockedLabel"
                    variant="outlined"
                    hide-details
                    disabled
                />
                <AppTextarea
                    v-else
                    :id="`${fieldId}-body`"
                    v-model="form.body"
                    data-test="legacy-editor-body"
                    variant="outlined"
                    color="primary"
                    rows="5"
                    auto-grow
                    hide-details="auto"
                    :maxlength="LEGACY_BODY_MAX"
                    counter
                    :hint="t('legacyPage.editor.bodyHint')"
                    persistent-hint
                    :error-messages="fieldErrors.body || undefined"
                />
            </div>

            <div class="legacy-editor__row">
                <span class="legacy-editor__label">{{ t('legacyPage.editor.fields.link') }}</span>
                <div>
                    <LegacyItemLinkField :model-value="form.link ?? null" :files="store.fileEntities" @update:model-value="setLink" />
                    <p v-if="fieldErrors.link" class="legacy-editor__error" role="alert">{{ fieldErrors.link }}</p>
                </div>
            </div>

            <LegacySecretWarning :hints="hints" />
        </form>

        <template #footer="{ close }">
            <button type="button" class="su-btn" :disabled="store.acting" @click="close">
                {{ t('common.cancel') }}
            </button>
            <button type="button" class="su-btn su-btn--ink" data-test="legacy-editor-save" :disabled="!canSave" @click="onSave">
                {{ t('legacyPage.editor.save') }}
            </button>
        </template>
    </AppModalBase>
</template>

<style scoped>
.legacy-editor {
    display: flex;
    flex-direction: column;
    gap: 14px;
}

.legacy-editor__row {
    display: grid;
    grid-template-columns: 170px minmax(0, 1fr);
    align-items: start;
    gap: 8px 16px;
}

.legacy-editor__error {
    margin: 4px 0 0;
    color: var(--danger);
    font-size: 13px;
}

.legacy-editor__label {
    padding-top: 10px;
    color: var(--ink);
    font-size: 14px;
    line-height: 1.3;
}

@media (max-width: 599.98px) {
    .legacy-editor__row {
        grid-template-columns: minmax(0, 1fr);
        gap: 6px;
    }

    .legacy-editor__label {
        padding-top: 0;
    }
}
</style>
