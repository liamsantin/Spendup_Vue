<script setup lang="ts">
/** Glossaire complet : recherche, thèmes et fiches dépliables. `term` ouvre une fiche et y amène la page. */
defineOptions({ name: 'GlossaryList' });

import { computed, nextTick, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAccordion from '@/components/shared/accordion/AppAccordion.vue';
import AppLoading from '@/components/shared/progress/AppLoading.vue';
import AppTextField from '@/components/shared/text-field/AppTextField.vue';
import GlossaryEntryBody from '@/features/glossary/components/GlossaryEntryBody.vue';
import { glossaryEntry, groupGlossary, searchGlossary, useGlossary } from '@/features/glossary/glossary';

const props = defineProps<{ term?: string | null }>();

const { t } = useI18n();
const { language, texts } = useGlossary();

const query = ref('');
const expanded = reactive<Record<string, boolean>>({});
const root = ref<HTMLElement | null>(null);

const found = computed(() => (texts.value ? searchGlossary(texts.value, query.value) : []));
const groups = computed(() => groupGlossary(found.value));

async function reveal(id: string) {
    if (!glossaryEntry(id)) return;
    query.value = '';
    expanded[id] = true;
    await nextTick();
    const row = root.value?.querySelector<HTMLElement>(`[data-term="${id}"]`);
    row?.scrollIntoView?.({ block: 'center' });
    row?.querySelector('button')?.focus({ preventScroll: true });
}

watch(
    [() => props.term, () => !!texts.value],
    ([term, loaded]) => {
        if (term && loaded) void reveal(term);
    },
    { immediate: true, flush: 'post' }
);
</script>

<template>
    <AppLoading v-if="!texts" />
    <div v-else ref="root" class="glossary">
        <div class="su-field glossary__search">
            <label for="glossary-search" class="su-field__label">{{ t('glossary.search') }}</label>
            <AppTextField
                id="glossary-search"
                v-model="query"
                type="search"
                color="primary"
                variant="outlined"
                hide-details
                :placeholder="t('glossary.searchPlaceholder')"
            />
        </div>
        <p class="glossary__count" role="status">
            {{ found.length ? t('glossary.count', { count: found.length }, found.length) : t('glossary.empty') }}
        </p>

        <section v-for="group in groups" :key="group.topic" class="glossary__topic">
            <h3>{{ t(`glossary.topics.${group.topic}`) }}</h3>
            <AppAccordion
                v-for="entry in group.entries"
                :key="entry.id"
                v-model="expanded[entry.id]"
                :data-term="entry.id"
                :title="texts[entry.id].name"
                :subtitle="texts[entry.id].short"
            >
                <GlossaryEntryBody v-if="expanded[entry.id]" :entry="entry" :texts="texts" :language="language" @open="reveal" />
            </AppAccordion>
        </section>

        <p class="glossary__note">{{ t('glossary.note') }}</p>
    </div>
</template>

<style scoped>
.glossary {
    max-width: 860px;
}

.glossary__search {
    max-width: 420px;
}

.glossary__count,
.glossary__note {
    margin: 8px 0 0;
    color: var(--gray);
    font-size: 13px;
    line-height: 1.45;
}

.glossary__topic {
    margin-top: 28px;
}

.glossary__topic h3 {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: 700;
}

.glossary__topic :deep(.app-accordion__title) {
    font-weight: 700;
}

.glossary__topic :deep(.app-accordion__subtitle) {
    color: var(--gray);
    font-size: 13px;
    white-space: normal;
}

.glossary__note {
    margin-top: 28px;
}
</style>
