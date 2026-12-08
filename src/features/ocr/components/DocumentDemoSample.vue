<script setup lang="ts">
/**
 * Démo seulement (lot 4, principe 8) : « Essayer avec un document d'exemple ». Le PDF est fabriqué dans l'onglet au clic
 * (module chargé à la demande) puis rendu au parent, qui le lit comme un fichier choisi.
 */
defineOptions({ name: 'DocumentDemoSample' });

import { useI18n } from 'vue-i18n';
import { demoActive } from '@/features/demo/session';
import type { DemoOcrSampleKind } from '@/features/demo/ocr-samples/documents';

const props = defineProps<{ kind: DemoOcrSampleKind; disabled?: boolean }>();
const emit = defineEmits<{ pick: [file: File] }>();

const { t } = useI18n();

async function useSample() {
    const { demoOcrSampleFile } = await import('@/features/demo/ocr-samples/documents');
    emit('pick', demoOcrSampleFile(props.kind, t('ocr.demoSample.fileName')));
}
</script>

<template>
    <button v-if="demoActive" type="button" class="su-link" :disabled="props.disabled" :title="t('ocr.demoSample.hint')" @click="useSample">
        {{ t('ocr.demoSample.use') }}
    </button>
</template>
