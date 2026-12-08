<script setup lang="ts">
/**
 * Lien d'un élément dans l'éditeur : un fichier de la bibliothèque (choisi parmi les fichiers du module des fichiers,
 * dans toute partie ; le fichier reste dans la bibliothèque) ou, pour un élément déjà lié à une autre entité, ce lien
 * avec « délier ».
 */
defineOptions({ name: 'LegacyItemLinkField' });

import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { UnlinkIcon } from 'vue-tabler-icons';
import AppSelect from '@/components/shared/select/AppSelect.vue';
import type { LegacyItemLink } from '@/features/legacy/payload';
import type { LegacyProposal } from '@/features/legacy/prefill/types';
import { parseLegacySnapshot, serializeLegacySnapshot } from '@/features/legacy/snapshot';

const props = defineProps<{
    modelValue: LegacyItemLink | null;
    /** Fichiers connus de la bibliothèque. */
    files: LegacyProposal[];
}>();

const emit = defineEmits<{ 'update:modelValue': [value: LegacyItemLink | null] }>();

const { t } = useI18n();
const fieldId = useId();
const NONE = '';

const otherLink = computed(() => (props.modelValue && props.modelValue.entityType !== 'file' ? props.modelValue : null));
const otherName = computed(() => parseLegacySnapshot(otherLink.value?.snapshot)?.name ?? null);

const fileItems = computed(() => {
    const items = props.files.map((file) => ({ title: file.title, value: file.entityPublicId }));
    const current = props.modelValue?.entityType === 'file' ? props.modelValue : null;
    if (current && !items.some((item) => item.value === current.entityPublicId)) {
        items.unshift({
            title: parseLegacySnapshot(current.snapshot)?.name ?? t('legacyPage.link.unknownFile'),
            value: current.entityPublicId
        });
    }
    return [{ title: t('legacyPage.link.noFile'), value: NONE }, ...items];
});

const selectedFile = computed({
    get: () => (props.modelValue?.entityType === 'file' ? props.modelValue.entityPublicId : NONE),
    set: (value: string) => {
        if (!value) {
            emit('update:modelValue', null);
            return;
        }
        if (props.modelValue?.entityType === 'file' && props.modelValue.entityPublicId === value) return;
        const file = props.files.find((entry) => entry.entityPublicId === value);
        emit('update:modelValue', {
            entityType: 'file',
            entityPublicId: value,
            snapshot: file ? serializeLegacySnapshot(file.snapshot) : null
        });
    }
});
</script>

<template>
    <div class="legacy-link" data-test="legacy-editor-link">
        <template v-if="otherLink">
            <p class="legacy-link__current">
                {{ t('legacyPage.link.linkedTo', { type: t(`legacyPage.entityTypes.${otherLink.entityType}`) }) }}
                <strong v-if="otherName">{{ otherName }}</strong>
            </p>
            <button type="button" class="su-btn su-btn--sm" data-test="legacy-editor-unlink" @click="emit('update:modelValue', null)">
                <UnlinkIcon size="14" aria-hidden="true" />
                {{ t('legacyPage.link.unlink') }}
            </button>
        </template>
        <template v-else>
            <AppSelect
                :id="`${fieldId}-file`"
                v-model="selectedFile"
                :items="fileItems"
                :label="t('legacyPage.link.file')"
                searchable
                hide-details="auto"
                :hint="t('legacyPage.link.fileHint')"
                persistent-hint
            />
        </template>
    </div>
</template>

<style scoped>
.legacy-link {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
}

.legacy-link > .su-btn {
    align-self: flex-start;
}

.legacy-link__current {
    margin: 0;
    font-size: 14px;
}
</style>
