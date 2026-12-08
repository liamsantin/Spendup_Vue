<script setup lang="ts">
/**
 * Mention toujours visible sur la page (principe 3 de la roadmap) : le dossier n'est pas un acte juridique et ne
 * remplace pas les originaux ; il ne contient aucun secret d'accès (principe 4).
 */
defineOptions({ name: 'LegacyDisclaimer' });

import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';

const { t } = useI18n();
</script>

<template>
    <AppAlert type="info" class="legacy-disclaimer" data-test="legacy-disclaimer" role="note">
        <strong class="legacy-disclaimer__title">{{ t('legacyPage.disclaimer.title') }}</strong>
        <span class="legacy-disclaimer__text">{{ t('legacyPage.disclaimer.text') }}</span>
    </AppAlert>
</template>

<style scoped>
.legacy-disclaimer__title {
    display: block;
    margin-bottom: 4px;
}

.legacy-disclaimer__text {
    display: block;
}
</style>
