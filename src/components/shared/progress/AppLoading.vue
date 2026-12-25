<script setup lang="ts">
/**
 * Chargement d'une zone : anneau tournant, avec son texte pour les lecteurs d'écran (« Chargement… » par défaut).
 * `bare` : l'anneau seul, sans la zone de 180 px de `su-loading`, dans un conteneur qui a déjà sa mise en page.
 */
defineOptions({ name: 'AppLoading' });

import { useI18n } from 'vue-i18n';

defineProps<{ label?: string; bare?: boolean }>();

const { t } = useI18n();
</script>

<template>
    <div :class="{ 'su-loading': !bare }" role="status">
        <span class="su-spin" aria-hidden="true" />
        <span class="d-sr-only">{{ label ?? t('common.loading') }}</span>
    </div>
</template>
