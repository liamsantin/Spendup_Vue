<script setup lang="ts">
/** « ? » à côté d'un terme : sa définition courte en infobulle, sa fiche complète au clic. */
defineOptions({ name: 'GlossaryTip' });

import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AppHelpTip from '@/components/shared/tooltip/AppHelpTip.vue';
import GlossaryEntryModal from '@/features/glossary/components/GlossaryEntryModal.vue';
import { useGlossary } from '@/features/glossary/glossary';

const props = defineProps<{
    /** Identifiant du terme (`data/catalogue.ts`) ; sans terme, rien ne s'affiche. */
    term?: string | null;
}>();

const { t } = useI18n();
const { texts } = useGlossary();

const text = computed(() => (props.term && texts.value?.[props.term]) || null);
const opened = ref(false);
/** Montée au premier clic seulement : une page peut porter beaucoup de termes. */
const used = ref(false);

function open() {
    used.value = true;
    opened.value = true;
}
</script>

<template>
    <span v-if="term && text" class="glossary-tip">
        <!-- dans un <label>, le clic ne doit pas aussi activer le champ -->
        <AppHelpTip :text="text.short" :label="t('glossary.tip', { name: text.name, text: text.short })" @click.prevent.stop="open" />
        <GlossaryEntryModal v-if="used" v-model="opened" :term="term" />
    </span>
</template>
