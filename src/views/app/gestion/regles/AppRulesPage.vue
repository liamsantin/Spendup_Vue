<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { PlayerPlayIcon, PlusIcon } from 'vue-tabler-icons';
import AppBoard from '@/components/shared/board/AppBoard.vue';
import AppBoardSearch from '@/components/shared/board/AppBoardSearch.vue';
import { useBoardSearch } from '@/components/shared/board/useBoardSearch';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import RulesDirectory from '@/features/categorization-rules/components/RulesDirectory.vue';
import { RULE_NAME_MAX } from '@/features/categorization-rules/types';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const directoryRef = ref<{ openCreate: () => void; openApplyAll: () => void; hasActive: boolean } | null>(null);
const count = ref(0);

const query = computed(() => (typeof route.query.q === 'string' ? route.query.q : ''));

const search = useBoardSearch({
    read: () => query.value,
    commit: (value) => void router.replace({ path: '/app/gestion/regles', query: value ? { q: value.slice(0, RULE_NAME_MAX) } : {} }),
    max: RULE_NAME_MAX
});
</script>

<template>
    <AppPageShell class="rules-page" :title="t('rulesPage.title')" :subtitle="t('rulesPage.subtitle')" :body-scroll="false">
        <AppBoard>
            <template #bar>
                <AppBoardSearch
                    :model-value="search.input.value"
                    :maxlength="RULE_NAME_MAX"
                    :placeholder="t('rulesPage.searchPlaceholder')"
                    :search-label="t('rulesPage.actions.search')"
                    :clear-label="t('rulesPage.actions.clearSearch')"
                    @update:model-value="search.onInput"
                    @clear="search.clear"
                />
                <span v-if="count" class="su-toolbar__count app-board__count">{{ t('rulesPage.count', { count }, count) }}</span>
            </template>
            <template #actions>
                <button
                    type="button"
                    class="su-btn su-btn--ghost"
                    :disabled="!directoryRef?.hasActive"
                    :aria-label="t('rulesPage.actions.applyAll')"
                    @click="directoryRef?.openApplyAll()"
                >
                    <PlayerPlayIcon :size="16" stroke-width="1.6" />
                    <span class="app-board__label">{{ t('rulesPage.actions.applyAll') }}</span>
                </button>
                <button
                    type="button"
                    class="su-btn su-btn--ink app-board__primary"
                    :aria-label="t('rulesPage.actions.create')"
                    @click="directoryRef?.openCreate()"
                >
                    <PlusIcon :size="16" stroke-width="1.6" />
                    <span class="app-board__label">{{ t('rulesPage.actions.create') }}</span>
                </button>
            </template>
            <RulesDirectory ref="directoryRef" :search="query" @loaded="count = $event" />
        </AppBoard>
    </AppPageShell>
</template>
