<script setup lang="ts">
/**
 * « Envoyer à un ami » sur un outil (roadmap Échanges, phase 8) : le résultat affiché part pour information, avec ses
 * paramètres, à un ami ou à un membre du foyer. Rien n’est créé chez la personne.
 */
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { SendIcon } from 'vue-tabler-icons';
import ExchangeSendModal from '@/features/exchanges/components/ExchangeSendModal.vue';
import type { ExchangeTool, ExchangeToolLine, ExchangeToolResult } from '@/features/exchanges/types';

const props = defineProps<{
    tool: ExchangeTool;
    title: string;
    params: ExchangeToolLine[];
    results: ExchangeToolLine[];
    disabled?: boolean;
}>();

const { t } = useI18n();
const open = ref(false);
const sent = ref(false);
const snapshot = ref<ExchangeToolResult | null>(null);

/** Le résultat est figé à l’ouverture : ce qui part est ce qu’on voyait. */
function start() {
    snapshot.value = { tool: props.tool, title: props.title, params: [...props.params], results: [...props.results] };
    sent.value = false;
    open.value = true;
}
</script>

<template>
    <span class="tool-share">
        <button type="button" class="su-btn su-btn--ghost" :disabled="disabled || !results.length" data-test="tool-share" @click="start">
            <SendIcon :size="16" stroke-width="1.8" aria-hidden="true" />
            {{ t('exchanges.toolResult.sendButton') }}
        </button>
        <span v-if="sent" class="tool-share__ok" role="status">{{ t('exchanges.toolResult.sent') }}</span>
        <ExchangeSendModal v-if="snapshot" v-model="open" :tool-result="snapshot" @sent="sent = true" />
    </span>
</template>

<style scoped>
.tool-share {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
}

.tool-share .su-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}

.tool-share__ok {
    font-size: 0.85rem;
    color: var(--gray);
}
</style>
