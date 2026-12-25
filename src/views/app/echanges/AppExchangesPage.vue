<script setup lang="ts">
/**
 * Page Échanges : conversations à gauche (amis et membres du foyer), fil de la personne choisie à droite.
 * Chemins : `/app/echanges` et `/app/echanges/:publicId` (identifiant public de l’utilisateur). Dans un corps étroit, une
 * seule colonne à la fois : la liste, ou la conversation avec un retour.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { MessagesIcon } from 'vue-tabler-icons';
import AppPageShell from '@/components/shared/page-shell/AppPageShell.vue';
import { ExchangeChatView, ExchangeConversationList, useExchangesStore } from '@/features/exchanges';
import { loadExchangeContacts, type ExchangeContact } from '@/features/exchanges/contacts';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const store = useExchangesStore();

const publicId = computed(() => (typeof route.params.publicId === 'string' ? route.params.publicId : ''));
const contacts = ref<ExchangeContact[]>([]);
const loadingContacts = ref(true);

onMounted(async () => {
    void store.fetchSummary();
    try {
        contacts.value = await loadExchangeContacts();
    } finally {
        loadingContacts.value = false;
    }
});

watch(
    publicId,
    (id) => {
        if (id) void store.openThread(id);
        else store.closeThread();
    },
    { immediate: true }
);

onBeforeUnmount(() => store.closeThread());

/** Retour à la liste : même préfixe que la page courante (`/app` ou démo). */
function backToList() {
    void router.push(route.path.replace(/\/[^/]+$/, ''));
}
</script>

<template>
    <AppPageShell :title="t('exchanges.title')" :body-scroll="false">
        <div class="exchanges-page" :class="{ 'has-selection': !!publicId }">
            <ExchangeConversationList
                class="exchanges-page__list"
                :contacts="contacts"
                :selected-id="publicId || null"
                :loading="loadingContacts"
            />
            <div class="exchanges-page__chat">
                <ExchangeChatView v-if="publicId" :key="publicId" show-back @back="backToList" />
                <div v-else class="exchanges-page__placeholder">
                    <span class="exchanges-page__mark"><MessagesIcon :size="32" stroke-width="1.4" /></span>
                    <p class="exchanges-page__placeholder-title">{{ t('exchanges.chat.pickTitle') }}</p>
                    <p>{{ t('exchanges.chat.pickHint') }}</p>
                </div>
            </div>
        </div>
    </AppPageShell>
</template>

<style scoped>
/* la conversation prend toute la hauteur : titre et marges du corps resserrés sur cette page */
:global(.su-page:has(.exchanges-page) > .su-hero) {
    padding-bottom: 10px;
}

:global(.su-page:has(.exchanges-page) > .su-body) {
    container: exchanges / inline-size;
    padding: 10px 0 12px;
}

.exchanges-page {
    display: grid;
    grid-template-columns: minmax(240px, 320px) 1fr;
    height: 100%;
    min-height: 420px;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 0;
    background: var(--bg);
}

.exchanges-page__list,
.exchanges-page__chat {
    min-width: 0;
    min-height: 0;
}

.exchanges-page__placeholder {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 100%;
    padding: 24px;
    background: color-mix(in srgb, var(--soft) 45%, var(--bg));
    color: var(--gray);
    text-align: center;
}

.exchanges-page__placeholder p {
    margin: 0;
}

.exchanges-page__placeholder-title {
    color: var(--ink);
    font-weight: 600;
}

.exchanges-page__mark {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 64px;
    height: 64px;
    margin-bottom: 6px;
    border-radius: 0;
    background: var(--blue-soft);
    color: var(--blue-ink);
}

/* le bouton retour ne sert qu’en une colonne */
.exchanges-page :deep(.chat-head__back) {
    display: none;
}

/* une colonne dès que le corps est étroit : petit écran, ou menu latéral ouvert sur un écran moyen */
@container exchanges (max-width: 735.98px) {
    .exchanges-page {
        grid-template-columns: minmax(0, 1fr);
    }

    .exchanges-page.has-selection .exchanges-page__list,
    .exchanges-page:not(.has-selection) .exchanges-page__chat {
        display: none;
    }

    .exchanges-page :deep(.chat-head__back) {
        display: inline-flex;
    }
}

@media (max-width: 899px) {
    /* la conversation tient dans l’écran, barre d’envoi visible au-dessus de la barre d’onglets */
    .exchanges-page {
        height: calc(100dvh - var(--exchanges-chrome, 172px));
        min-height: 420px;
        border-radius: 0;
    }

    /* conversation ouverte : l’en-tête de la conversation remplace le titre de la page */
    :global(.su-page:has(.exchanges-page.has-selection) > .su-hero) {
        display: none;
    }
}
</style>
