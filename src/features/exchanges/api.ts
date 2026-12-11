import { fetchWrapper } from '@/utils/helpers/fetch-helpers';
import {
    EXCHANGE_THREAD_PAGE_SIZE,
    type ExchangeAck,
    type ExchangeEntry,
    type ExchangePendingList,
    type ExchangeSummary,
    type ExchangeThread
} from '@/features/exchanges/types';

export const exchangesApi = {
    /** Fiche d’une personne : en-tête et fil, plus récent d’abord. 404 hors paire sans entrée. */
    thread(withUserPublicId: string, page = 1, pageSize = EXCHANGE_THREAD_PAGE_SIZE) {
        const params = new URLSearchParams({ with: withUserPublicId, page: String(page), pageSize: String(pageSize) });
        return fetchWrapper.get(`/api/exchanges?${params.toString()}`) as Promise<ExchangeThread>;
    },

    /** Envois à recevoir, toutes personnes. */
    pending() {
        return fetchWrapper.get('/api/exchanges/pending') as Promise<ExchangePendingList>;
    },

    /** Compteurs par personne (pastilles de la liste d’amis). */
    summary() {
        return fetchWrapper.get('/api/exchanges/summary') as Promise<ExchangeSummary>;
    },

    /** Accusé du destinataire ; `null` l’efface. */
    ack(exchangePublicId: string, ack: ExchangeAck | null) {
        return fetchWrapper.put(`/api/exchanges/${encodeURIComponent(exchangePublicId)}/ack`, { ack }) as Promise<ExchangeEntry>;
    }
};
