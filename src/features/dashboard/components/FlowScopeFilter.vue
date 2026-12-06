<script setup lang="ts">
/**
 * Filtre personnel / foyer / visible. Affiché seulement quand l'utilisateur a un foyer.
 */
defineOptions({ name: 'FlowScopeFilter' });

import { useI18n } from 'vue-i18n';
import { FLOW_SCOPES, useFlowScope } from '@/features/dashboard/flow-scope';

const { t } = useI18n();
const { hasFamily, scope, setScope } = useFlowScope();
</script>

<template>
    <div v-if="hasFamily" class="flow-scope" role="group" :aria-label="t('flowScope.label')">
        <button
            v-for="item in FLOW_SCOPES"
            :key="item"
            type="button"
            class="su-btn su-btn--sm"
            :class="{ 'su-btn--ink': scope === item }"
            :aria-pressed="scope === item"
            @click="setScope(item)"
        >
            {{ t(`flowScope.${item}`) }}
        </button>
    </div>
</template>

<style scoped>
.flow-scope {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}
</style>
