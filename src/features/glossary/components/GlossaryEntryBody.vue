<script setup lang="ts">
/** Contenu d'une fiche : explication, page officielle et termes voisins. */
defineOptions({ name: 'GlossaryEntryBody' });

import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { glossarySourceUrl } from '@/features/glossary/glossary';
import type { GlossaryEntry, GlossaryLanguage, GlossaryTexts } from '@/features/glossary/types';
import { resolveFormatLocale } from '@/features/user-settings/display-preferences';

const props = defineProps<{ entry: GlossaryEntry; texts: GlossaryTexts; language: GlossaryLanguage }>();
const emit = defineEmits<{ open: [id: string] }>();

const { t, locale } = useI18n();

const source = computed(() => glossarySourceUrl(props.entry, props.language));
const verifiedAt = computed(() =>
    new Intl.DateTimeFormat(resolveFormatLocale(locale.value), { dateStyle: 'long' }).format(
        new Date(`${props.entry.source.verifiedAt}T12:00:00`)
    )
);
const related = computed(() => props.entry.related.filter((id) => props.texts[id]));
</script>

<template>
    <div class="glossary-body">
        <p class="glossary-body__text">{{ texts[entry.id].long }}</p>
        <p class="glossary-body__source">
            <a class="su-link" :href="source.url" target="_blank" rel="noopener noreferrer">
                {{ t(`glossary.organizations.${entry.source.organization}`)
                }}<template v-if="source.inFrench"> {{ t('glossary.inFrench') }}</template>
            </a>
            <span>{{ t('glossary.verifiedAt', { date: verifiedAt }) }}</span>
        </p>
        <p v-if="related.length" class="glossary-body__related">
            <span>{{ t('glossary.related') }}</span>
            <button v-for="id in related" :key="id" type="button" class="su-chip" @click="emit('open', id)">{{ texts[id].name }}</button>
        </p>
    </div>
</template>

<style scoped>
.glossary-body {
    display: grid;
    gap: 12px;
}

.glossary-body p {
    margin: 0;
}

.glossary-body__text {
    max-width: 68ch;
    font-size: 14px;
    line-height: 1.55;
}

.glossary-body__source,
.glossary-body__related {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px 12px;
    color: var(--gray);
    font-size: 13px;
}

.glossary-body__source .su-link {
    white-space: normal;
}

.glossary-body__related .su-chip {
    border: 0;
    font-family: inherit;
    cursor: pointer;
}
</style>
