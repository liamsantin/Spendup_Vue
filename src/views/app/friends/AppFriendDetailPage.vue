<script setup lang="ts">
/**
 * Fiche d’une personne (roadmap Échanges, section 9) : ami ou membre du foyer, en-tête et fil des échanges.
 * Chemin : `/app/friends/:publicId` (identifiant public de l’utilisateur).
 */
import { computed, onBeforeUnmount, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeftIcon } from 'vue-tabler-icons';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import { ExchangeThreadView, exchangePersonName, useExchangesStore } from '@/features/exchanges';
import { readReturnTo } from '@/utils/helpers/navigation-helpers';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const store = useExchangesStore();

const publicId = computed(() => (typeof route.params.publicId === 'string' ? route.params.publicId : ''));
const title = computed(() =>
    store.thread && store.thread.person.publicId === publicId.value ? exchangePersonName(store.thread.person) : t('exchanges.title')
);

function goBack() {
    const origin = readReturnTo();
    if (origin) void router.push(origin);
    else void router.push({ path: '/app/friends', query: { tab: 'Friends' } });
}

watch(
    publicId,
    (id) => {
        if (id) void store.openThread(id);
    },
    { immediate: true }
);

onBeforeUnmount(() => store.closeThread());
</script>

<template>
    <AppPageShell :key="`friend-${publicId}`" :title="title" :subtitle="t('exchanges.subtitle')">
        <template #actions>
            <button type="button" class="su-btn" @click="goBack">
                <ArrowLeftIcon :size="16" stroke-width="1.6" />
                {{ t('common.back') }}
            </button>
        </template>
        <ExchangeThreadView />
    </AppPageShell>
</template>
