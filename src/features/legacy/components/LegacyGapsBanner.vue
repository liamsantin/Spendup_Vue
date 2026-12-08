<script setup lang="ts">
/** Résumé des écarts entre le dossier et le compte (objectif O4) : entités disparues, renommées, autre établissement, nouvelles. */
defineOptions({ name: 'LegacyGapsBanner' });

import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import type { LegacyGapKind } from '@/features/legacy/prefill/gaps';

const props = defineProps<{
    counts: Record<LegacyGapKind, number>;
    newCount: number;
}>();

const { t } = useI18n();

const lines = computed(() => {
    const list: { key: string; text: string }[] = [];
    if (props.counts.removed)
        list.push({ key: 'removed', text: t('legacyPage.gaps.removed', { count: props.counts.removed }, props.counts.removed) });
    if (props.counts.renamed)
        list.push({ key: 'renamed', text: t('legacyPage.gaps.renamed', { count: props.counts.renamed }, props.counts.renamed) });
    if (props.counts.institutionChanged) {
        list.push({
            key: 'institutionChanged',
            text: t('legacyPage.gaps.institutionChanged', { count: props.counts.institutionChanged }, props.counts.institutionChanged)
        });
    }
    if (props.newCount) list.push({ key: 'new', text: t('legacyPage.gaps.new', { count: props.newCount }, props.newCount) });
    return list;
});
const hasChanges = computed(() => lines.value.some((line) => line.key !== 'new'));
</script>

<template>
    <AppAlert v-if="lines.length" :type="hasChanges ? 'warning' : 'info'" data-test="legacy-gaps">
        <strong>{{ t('legacyPage.gaps.title') }}</strong>
        <ul class="legacy-gaps__list">
            <li v-for="line in lines" :key="line.key" :data-test="`legacy-gaps-${line.key}`">{{ line.text }}</li>
        </ul>
    </AppAlert>
</template>

<style scoped>
.legacy-gaps__list {
    margin: 4px 0 0;
    padding-left: 18px;
}
</style>
