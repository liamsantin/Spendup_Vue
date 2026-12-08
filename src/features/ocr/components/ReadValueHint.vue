<script setup lang="ts">
/**
 * Proposition d'une lecture de document : « lecture en cours », « lu sur le document : … » avec « Appliquer », ou
 * « rien de lisible ». Commun à tous les lecteurs ; rien n'est appliqué sans un clic.
 */
defineOptions({ name: 'ReadValueHint' });

import { useI18n } from 'vue-i18n';
import AppAlert from '@/components/shared/alert/AppAlert.vue';

defineProps<{
    reading: boolean;
    /** Texte de la proposition (valeurs lues, déjà formatées), ou `null` s'il n'y en a pas. */
    found: string | null;
    failed: boolean;
    readingText: string;
    nothingText: string;
}>();

const emit = defineEmits<{ apply: []; dismiss: [] }>();

const { t } = useI18n();
</script>

<template>
    <AppAlert v-if="reading" type="info" class="mb-4">{{ readingText }}</AppAlert>
    <AppAlert v-else-if="found" type="info" class="mb-4" closable @dismiss="emit('dismiss')">
        <span class="read-value-hint">
            <span>{{ found }}</span>
            <button type="button" class="su-btn su-btn--ghost" @click="emit('apply')">{{ t('ocr.apply') }}</button>
        </span>
    </AppAlert>
    <AppAlert v-else-if="failed" type="warning" class="mb-4" closable @dismiss="emit('dismiss')">{{ nothingText }}</AppAlert>
</template>

<style scoped lang="scss">
.read-value-hint {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
}
</style>
