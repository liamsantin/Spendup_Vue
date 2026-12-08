<script setup lang="ts">
/** Avertissement non bloquant quand un texte saisi ressemble à un secret d'accès (heuristique locale, principe 4). */
defineOptions({ name: 'LegacySecretWarning' });

import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import type { SecretHint } from '@/features/legacy/secret-check';

defineProps<{ hints: SecretHint[] }>();

const { t } = useI18n();
</script>

<template>
    <AppAlert v-if="hints.length" type="warning" class="legacy-secret" data-test="legacy-secret-warning" role="status">
        <strong class="legacy-secret__title">{{ t('legacyPage.secret.title') }}</strong>
        <ul class="legacy-secret__hints">
            <li v-for="hint in hints" :key="hint" :data-test="`legacy-secret-${hint}`">{{ t(`legacyPage.secret.hints.${hint}`) }}</li>
        </ul>
        <span>{{ t('legacyPage.secret.text') }}</span>
    </AppAlert>
</template>

<style scoped>
.legacy-secret__title {
    display: block;
}

.legacy-secret__hints {
    margin: 4px 0;
    padding-left: 20px;
}
</style>
