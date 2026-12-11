<script setup lang="ts">
/** Fiche d’une personne : en-tête puis fil des derniers jours (plus récent d’abord). */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { MessagesIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import ExchangeEntryItem from '@/features/exchanges/components/ExchangeEntryItem.vue';
import ExchangePersonHeader from '@/features/exchanges/components/ExchangePersonHeader.vue';
import { exchangePersonName } from '@/features/exchanges/format';
import { useExchangesStore } from '@/features/exchanges/stores/exchanges-store';
import type { ExchangeAck } from '@/features/exchanges/types';

const { t } = useI18n();
const store = useExchangesStore();
const name = computed(() => (store.thread ? exchangePersonName(store.thread.person) : ''));

async function onAck(publicId: string, value: ExchangeAck | null) {
    try {
        await store.ack(publicId, value);
    } catch {
        // erreur via store.error
    }
}
</script>

<template>
    <div class="exchange-thread">
        <AppAlert v-if="store.error" type="error" class="su-alert" closable @dismiss="store.error = null">
            {{ store.error }}
        </AppAlert>

        <div v-if="store.loading && !store.thread" class="su-loading"><span class="su-spin" /></div>
        <div v-else-if="store.notFound" class="su-empty">{{ t('exchanges.notFound') }}</div>
        <template v-else-if="store.thread">
            <ExchangePersonHeader :thread="store.thread" />
            <div v-if="!store.thread.items.length" class="su-empty">
                <span class="su-empty__mark"><MessagesIcon :size="24" stroke-width="1.5" /></span>
                {{ t('exchanges.empty') }}
            </div>
            <div v-else class="su-surface">
                <ExchangeEntryItem
                    v-for="entry in store.thread.items"
                    :key="entry.publicId"
                    :entry="entry"
                    :person-name="name"
                    :acting="store.acting === entry.publicId"
                    @ack="onAck(entry.publicId, $event)"
                />
                <div v-if="store.hasMore" class="su-more">
                    <button class="su-btn su-btn--ghost" type="button" :disabled="store.loadingMore" @click="store.loadMore()">
                        {{ t('exchanges.loadMore') }}
                    </button>
                </div>
            </div>
        </template>
    </div>
</template>

<style scoped>
.exchange-thread {
    display: flex;
    flex-direction: column;
    gap: 16px;
}
</style>
