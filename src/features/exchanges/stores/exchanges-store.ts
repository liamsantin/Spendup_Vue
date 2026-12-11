import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { useNotificationsStore } from '@/features/notifications';
import type { ExchangeChangedPayload } from '@/features/notifications';
import { AppError } from '@/utils/errors/app-error';
import { exchangesApi } from '@/features/exchanges/api';
import { exchangeBadgeCount, mergeExchangeEntries } from '@/features/exchanges/format';
import {
    EXCHANGE_THREAD_PAGE_SIZE,
    type ExchangeAck,
    type ExchangeEntry,
    type ExchangeOnDuplicate,
    type ExchangeSummaryItem,
    type ExchangeThread,
    type SendExchangeRequest
} from '@/features/exchanges/types';

/**
 * Fil d’échanges (roadmap Échanges, phase 2) : fiche d’une personne et pastilles de la liste d’amis.
 * `exchangeChanged` et `sharedDebtChanged` rechargent le fil ouvert et les compteurs.
 */
export const useExchangesStore = defineStore('exchanges', () => {
    const thread = ref<ExchangeThread | null>(null);
    const withUserPublicId = ref<string | null>(null);
    const loading = ref(false);
    const loadingMore = ref(false);
    const acting = ref<string | null>(null);
    const notFound = ref(false);
    const error = ref<string | null>(null);
    const summary = ref<ExchangeSummaryItem[]>([]);

    const hasMore = computed(() => !!thread.value && thread.value.items.length < thread.value.totalCount);
    const summaryByUser = computed(() => new Map(summary.value.map((item) => [item.userPublicId, item])));

    let requestSeq = 0;
    let unsubscribers: (() => void)[] = [];

    function badgeFor(userPublicId: string): number {
        return exchangeBadgeCount(summaryByUser.value.get(userPublicId));
    }

    async function openThread(publicId: string) {
        ensureRealtimeBridge();
        const seq = ++requestSeq;
        if (withUserPublicId.value !== publicId) thread.value = null;
        withUserPublicId.value = publicId;
        loading.value = true;
        notFound.value = false;
        error.value = null;
        try {
            const result = await exchangesApi.thread(publicId, 1, EXCHANGE_THREAD_PAGE_SIZE);
            if (seq !== requestSeq) return;
            thread.value = result;
        } catch (e) {
            if (seq !== requestSeq) return;
            const appError = AppError.fromUnknown(e);
            if (appError.status === 404) {
                notFound.value = true;
                thread.value = null;
            } else {
                error.value = appError.message;
            }
        } finally {
            if (seq === requestSeq) loading.value = false;
        }
    }

    async function loadMore() {
        const current = thread.value;
        if (!current || !withUserPublicId.value || loadingMore.value || !hasMore.value) return;
        loadingMore.value = true;
        try {
            const next = await exchangesApi.thread(withUserPublicId.value, current.page + 1, current.pageSize);
            if (thread.value !== current) return;
            thread.value = { ...next, items: mergeExchangeEntries(current.items, next.items) };
        } catch (e) {
            error.value = AppError.fromUnknown(e).message;
        } finally {
            loadingMore.value = false;
        }
    }

    async function ack(exchangePublicId: string, value: ExchangeAck | null) {
        acting.value = exchangePublicId;
        error.value = null;
        try {
            const updated = await exchangesApi.ack(exchangePublicId, value);
            if (thread.value) {
                thread.value = {
                    ...thread.value,
                    items: thread.value.items.map((entry) => (entry.publicId === updated.publicId ? updated : entry))
                };
            }
            return updated;
        } catch (e) {
            error.value = AppError.fromUnknown(e).message;
            throw e;
        } finally {
            acting.value = null;
        }
    }

    /** Remplace l’entrée dans le fil ouvert, ou l’ajoute en tête si elle concerne la personne ouverte. */
    function upsert(entry: ExchangeEntry) {
        if (!thread.value || entry.withUserPublicId !== withUserPublicId.value) return;
        const exists = thread.value.items.some((item) => item.publicId === entry.publicId);
        thread.value = {
            ...thread.value,
            items: exists
                ? thread.value.items.map((item) => (item.publicId === entry.publicId ? entry : item))
                : mergeExchangeEntries(thread.value.items, [entry]),
            totalCount: exists ? thread.value.totalCount : thread.value.totalCount + 1
        };
    }

    async function respond(exchangePublicId: string, call: (id: string) => Promise<ExchangeEntry>) {
        acting.value = exchangePublicId;
        error.value = null;
        try {
            const updated = await call(exchangePublicId);
            upsert(updated);
            void fetchSummary();
            return updated;
        } catch (e) {
            error.value = AppError.fromUnknown(e).message;
            throw e;
        } finally {
            acting.value = null;
        }
    }

    /** Envoie une copie ; l’erreur est relancée pour la modale d’envoi. */
    async function send(request: SendExchangeRequest) {
        const created = await exchangesApi.send(request);
        upsert(created);
        return created;
    }

    const accept = (exchangePublicId: string, onDuplicate?: ExchangeOnDuplicate) =>
        respond(exchangePublicId, (id) => exchangesApi.accept(id, onDuplicate));
    const refuse = (exchangePublicId: string) => respond(exchangePublicId, exchangesApi.refuse);
    const withdraw = (exchangePublicId: string) => respond(exchangePublicId, exchangesApi.withdraw);

    async function fetchSummary() {
        ensureRealtimeBridge();
        try {
            summary.value = (await exchangesApi.summary()).items;
        } catch {
            // pastilles facultatives : la liste d’amis s’affiche sans elles
        }
    }

    function refreshOpenThread(withUser?: string | null) {
        const open = withUserPublicId.value;
        if (!open || (withUser && withUser !== open)) return;
        void openThread(open);
    }

    function handleExchangeChanged(payload: ExchangeChangedPayload) {
        refreshOpenThread(payload.withUserPublicId);
        void fetchSummary();
    }

    function ensureRealtimeBridge() {
        if (unsubscribers.length) return;
        const notifications = useNotificationsStore();
        unsubscribers = [
            notifications.subscribeToExchangeChanged(handleExchangeChanged),
            notifications.subscribeToSharedDebtChanged(() => {
                refreshOpenThread();
                void fetchSummary();
            })
        ];
        const resync = notifications.subscribeToResync?.(() => {
            refreshOpenThread();
            void fetchSummary();
        });
        if (resync) unsubscribers.push(resync);
    }

    function closeThread() {
        requestSeq++;
        thread.value = null;
        withUserPublicId.value = null;
        loading.value = false;
        notFound.value = false;
        error.value = null;
    }

    function reset() {
        closeThread();
        summary.value = [];
        acting.value = null;
        loadingMore.value = false;
        unsubscribers.forEach((off) => off());
        unsubscribers = [];
    }

    return {
        thread,
        withUserPublicId,
        loading,
        loadingMore,
        acting,
        notFound,
        error,
        summary,
        hasMore,
        badgeFor,
        openThread,
        loadMore,
        ack,
        send,
        accept,
        refuse,
        withdraw,
        fetchSummary,
        handleExchangeChanged,
        closeThread,
        reset
    };
});
