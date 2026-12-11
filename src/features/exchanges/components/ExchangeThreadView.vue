<script setup lang="ts">
/** Fiche d’une personne : en-tête puis fil des derniers jours (plus récent d’abord). */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { MessagesIcon, SendIcon } from 'vue-tabler-icons';
import AppAlert from '@/components/shared/alert/AppAlert.vue';
import AppModalBase from '@/components/shared/modal/AppModalBase.vue';
import FilePreview from '@/features/files/components/FilePreview.vue';
import { exchangesApi } from '@/features/exchanges/api';
import ExchangeSendModal from '@/features/exchanges/components/ExchangeSendModal.vue';
import ExchangeBudgetReviewModal from '@/features/exchanges/components/ExchangeBudgetReviewModal.vue';
import ExchangeEntryItem from '@/features/exchanges/components/ExchangeEntryItem.vue';
import ExchangePersonHeader from '@/features/exchanges/components/ExchangePersonHeader.vue';
import { exchangePersonName } from '@/features/exchanges/format';
import { useExchangesStore } from '@/features/exchanges/stores/exchanges-store';
import type { ExchangeAcceptChoice, ExchangeAck, ExchangeEntry } from '@/features/exchanges/types';

const { t } = useI18n();
const store = useExchangesStore();
const name = computed(() => (store.thread ? exchangePersonName(store.thread.person) : ''));

const sendOpen = ref(false);
const previewEntry = ref<ExchangeEntry | null>(null);
const previewOpen = computed({
    get: () => !!previewEntry.value,
    set: (value: boolean) => {
        if (!value) previewEntry.value = null;
    }
});
const reviewEntry = ref<ExchangeEntry | null>(null);
const reviewOpen = computed({
    get: () => !!reviewEntry.value,
    set: (value: boolean) => {
        if (!value) reviewEntry.value = null;
    }
});

async function onReviewAccept(choice: ExchangeAcceptChoice) {
    const entry = reviewEntry.value;
    if (!entry) return;
    try {
        await store.accept(entry.publicId, choice);
        reviewEntry.value = null;
    } catch {
        // erreur via store.error ; la revue reste ouverte
    }
}

const previewLoader = () => exchangesApi.content(previewEntry.value?.publicId ?? '');

async function run(action: (publicId: string) => Promise<unknown>, publicId: string) {
    try {
        await action(publicId);
        if (previewEntry.value?.publicId === publicId) previewEntry.value = null;
    } catch {
        // erreur via store.error
    }
}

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
            <div v-if="store.thread.person.canExchange" class="exchange-thread__actions">
                <button type="button" class="su-btn" @click="sendOpen = true">
                    <SendIcon :size="16" stroke-width="1.6" />
                    {{ t('exchanges.send.fromThread') }}
                </button>
            </div>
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
                    @accept="run((id) => store.accept(id, $event), entry.publicId)"
                    @refuse="run(store.refuse, entry.publicId)"
                    @withdraw="run(store.withdraw, entry.publicId)"
                    @preview="previewEntry = entry"
                    @review="reviewEntry = entry"
                />
                <div v-if="store.hasMore" class="su-more">
                    <button class="su-btn su-btn--ghost" type="button" :disabled="store.loadingMore" @click="store.loadMore()">
                        {{ t('exchanges.loadMore') }}
                    </button>
                </div>
            </div>
            <ExchangeSendModal v-model="sendOpen" :recipient-public-id="store.thread.person.publicId" :recipient-name="name" />
            <ExchangeBudgetReviewModal
                v-model="reviewOpen"
                :entry="reviewEntry"
                :acting="!!reviewEntry && store.acting === reviewEntry.publicId"
                @accept="onReviewAccept"
            />
            <AppModalBase
                v-model="previewOpen"
                :title="previewEntry?.file?.name || t('exchanges.actions.preview')"
                :max-width="920"
                :height="780"
                scrollable
                mobile-layout="fullscreen"
                :show-footer="false"
            >
                <FilePreview
                    v-if="previewEntry?.file"
                    :public-id="previewEntry.publicId"
                    :name-original="previewEntry.file.name"
                    :content-loader="previewLoader"
                />
            </AppModalBase>
        </template>
    </div>
</template>

<style scoped>
.exchange-thread {
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.exchange-thread__actions {
    display: flex;
    justify-content: flex-end;
}
</style>
