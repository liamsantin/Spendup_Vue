<script setup lang="ts">
/** Bouton « Lire le document » : la lecture se fait sur l'appareil ; le bouton montre qu'elle est en cours. */
defineOptions({ name: 'DocumentReadButton' });

import { useI18n } from 'vue-i18n';

const props = defineProps<{ reading?: boolean; disabled?: boolean; label?: string }>();
const emit = defineEmits<{ read: [] }>();

const { t } = useI18n();
</script>

<template>
    <button
        type="button"
        class="su-btn su-btn--ghost"
        :disabled="props.disabled || props.reading"
        :aria-busy="props.reading"
        @click="emit('read')"
    >
        {{ props.reading ? t('ocr.reading') : (props.label ?? t('ocr.read')) }}
    </button>
</template>
