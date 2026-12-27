<script setup lang="ts">
/**
 * Bouton « ? » et son infobulle, à côté d'un libellé : l'aide s'ouvre au survol et au focus clavier, reste survolable et
 * se ferme avec Échap (WCAG 1.4.13). Rien n'est affiché si le texte est vide. `label` : nom du bouton, s'il doit dire
 * plus que l'aide elle-même.
 */
defineOptions({ name: 'AppHelpTip' });

import { HelpCircleIcon } from 'vue-tabler-icons';
import AppTooltip from '@/components/shared/tooltip/AppTooltip.vue';

defineProps<{ text: string; label?: string }>();
</script>

<template>
    <span v-if="text" class="help-tip">
        <button type="button" class="help-tip__btn" :aria-label="label ?? text">
            <HelpCircleIcon :size="16" stroke-width="1.8" aria-hidden="true" />
            <AppTooltip activator="parent" location="top" open-delay="100" interactive max-width="320">{{ text }}</AppTooltip>
        </button>
    </span>
</template>

<style scoped>
.help-tip {
    display: inline-flex;
    vertical-align: middle;
    margin-left: 4px;
}

.help-tip__btn {
    display: inline-flex;
    padding: 2px;
    border: 0;
    background: none;
    color: var(--gray);
    cursor: help;
}

.help-tip__btn:hover,
.help-tip__btn:focus-visible {
    color: var(--ink);
}
</style>
