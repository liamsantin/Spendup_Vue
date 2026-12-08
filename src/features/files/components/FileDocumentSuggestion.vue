<script setup lang="ts">
/**
 * Proposition après le dépôt d'un fichier (lot 4, phase 7) : type reconnu, dossier, nom et date proposés, écran où
 * lire le document. Rien n'est appliqué sans clic ; une date déjà saisie n'est pas remplacée.
 */
defineOptions({ name: 'FileDocumentSuggestion' });

import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { suggestedFileName } from '@/features/ocr/classify';
import { kindOfExtension } from '@/features/files/kinds';
import { DOCUMENT_TARGETS, TARGET_ROUTES } from '@/features/files/content-index/destinations';
import type { FileAnalysis } from '@/features/files/content-index/analyze';
import type { FileFormFields } from '@/features/files/payload';
import type { FileDto } from '@/features/files/types';
import { formatDocumentDate } from '@/features/files/format';

const props = defineProps<{
    file: FileDto;
    analysis: FileAnalysis | null;
    reading: boolean;
    acting?: boolean;
    applied?: boolean;
}>();

const emit = defineEmits<{
    apply: [fields: FileFormFields];
    readOcr: [];
    dismiss: [];
}>();

const { t, locale } = useI18n();

const guess = computed(() => props.analysis?.guess ?? null);
const kindLabel = computed(() => (guess.value ? t(`filesPage.content.kinds.${guess.value.kind}`) : ''));
const target = computed(() => (guess.value ? DOCUMENT_TARGETS[guess.value.kind] : null));

const proposed = computed<FileFormFields | null>(() => {
    if (!guess.value) return null;
    return {
        nameOriginal: suggestedFileName(kindLabel.value, guess.value, kindOfExtension(props.file.extension)),
        description: props.file.description ?? '',
        documentDate: props.file.documentDate ?? guess.value.date
    };
});

const changes = computed(
    () =>
        !!proposed.value &&
        (proposed.value.nameOriginal !== props.file.nameOriginal || proposed.value.documentDate !== props.file.documentDate)
);
</script>

<template>
    <section class="file-suggestion" aria-live="polite">
        <p v-if="reading" class="file-suggestion__status">{{ t('filesPage.content.suggestion.reading') }}</p>

        <template v-else-if="guess && proposed">
            <p class="file-suggestion__title">{{ t('filesPage.content.suggestion.title', { kind: kindLabel }) }}</p>
            <dl class="file-suggestion__fields">
                <dt>{{ t('filesPage.content.suggestion.folder') }}</dt>
                <dd>{{ kindLabel }}</dd>
                <dt>{{ t('filesPage.content.suggestion.name') }}</dt>
                <dd>{{ proposed.nameOriginal }}</dd>
                <template v-if="proposed.documentDate">
                    <dt>{{ t('filesPage.content.suggestion.date') }}</dt>
                    <dd>{{ formatDocumentDate(proposed.documentDate, locale) }}</dd>
                </template>
            </dl>
            <div class="file-suggestion__actions">
                <button v-if="changes && !applied" type="button" class="su-btn" :disabled="acting" @click="emit('apply', proposed)">
                    {{ t('filesPage.content.suggestion.apply') }}
                </button>
                <span v-else-if="applied" class="file-suggestion__status">{{ t('filesPage.content.suggestion.applied') }}</span>
                <RouterLink v-if="target" class="su-btn su-btn--ghost" :to="{ name: TARGET_ROUTES[target] }">
                    {{ t(`filesPage.content.targets.${target}`) }}
                </RouterLink>
                <button type="button" class="su-link" @click="emit('dismiss')">{{ t('filesPage.content.suggestion.dismiss') }}</button>
            </div>
        </template>

        <template v-else>
            <p class="file-suggestion__status">
                {{ analysis?.unread ? t('filesPage.content.suggestion.unread') : t('filesPage.content.suggestion.none') }}
            </p>
            <div class="file-suggestion__actions">
                <button v-if="analysis?.unread" type="button" class="su-btn" :disabled="acting" @click="emit('readOcr')">
                    {{ t('filesPage.content.suggestion.readOcr') }}
                </button>
                <button type="button" class="su-link" @click="emit('dismiss')">{{ t('filesPage.content.suggestion.dismiss') }}</button>
            </div>
        </template>

        <p class="file-suggestion__hint">{{ t('filesPage.content.suggestion.hint') }}</p>
    </section>
</template>

<style scoped>
.file-suggestion {
    flex: none;
    margin: 0 0 24px;
    padding: 16px 24px;
    border: 1px solid var(--ink);
    border-radius: 0;
}

.file-suggestion__title {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: 700;
    color: var(--ink);
}

.file-suggestion__status {
    margin: 0;
    font-size: 13px;
    color: var(--gray);
}

.file-suggestion__fields {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 4px 16px;
    margin: 0 0 12px;
    font-size: 13px;
}

.file-suggestion__fields dt {
    color: var(--gray);
}

.file-suggestion__fields dd {
    margin: 0;
    min-width: 0;
    overflow-wrap: anywhere;
    color: var(--ink);
}

.file-suggestion__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
    margin-top: 8px;
}

.file-suggestion__hint {
    margin: 12px 0 0;
    font-size: 12px;
    color: var(--gray);
}
</style>
