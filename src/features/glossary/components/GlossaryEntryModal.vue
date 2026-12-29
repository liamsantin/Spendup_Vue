<script setup lang="ts">
/** Fiche d'un terme par-dessus la page en cours : la saisie commencée derrière n'est pas perdue. */
defineOptions({ name: 'GlossaryEntryModal' });

import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import GlossaryEntryBody from '@/features/glossary/components/GlossaryEntryBody.vue';
import { glossaryEntry, useGlossary } from '@/features/glossary/glossary';

const props = defineProps<{ term: string }>();
const open = defineModel<boolean>({ required: true });

const { t } = useI18n();
const { language, texts } = useGlossary();

/** Terme affiché : celui demandé, puis ceux suivis depuis « Voir aussi ». */
const current = ref(props.term);
watch(open, (value) => {
    if (value) current.value = props.term;
});

const entry = computed(() => glossaryEntry(current.value));
const text = computed(() => texts.value?.[current.value] ?? null);
</script>

<template>
    <AppModalBase v-if="entry && text && texts" v-model="open" :title="text.name" :persistent="false" mobile-layout="sheet">
        <GlossaryEntryBody :entry="entry" :texts="texts" :language="language" @open="current = $event" />
        <template #footer="{ close }">
            <button type="button" class="su-btn su-btn--ink" @click="close">{{ t('common.close') }}</button>
        </template>
    </AppModalBase>
</template>
