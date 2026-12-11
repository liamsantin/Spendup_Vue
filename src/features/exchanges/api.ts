import { fetchWrapper } from '@/utils/helpers/fetch-helpers';
import {
    EXCHANGE_THREAD_PAGE_SIZE,
    type ExchangeAck,
    type ExchangeEntry,
    type ExchangeOnDuplicate,
    type ExchangePendingList,
    type ExchangeSummary,
    type ExchangeThread,
    type SendExchangeRequest
} from '@/features/exchanges/types';

const entryPath = (publicId: string, suffix: string) => `/api/exchanges/${encodeURIComponent(publicId)}/${suffix}`;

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
        return fetchWrapper.put(entryPath(exchangePublicId, 'ack'), { ack }) as Promise<ExchangeEntry>;
    },

    /** Envoie une copie ; rien n’entre chez l’autre sans son accord. */
    send(request: SendExchangeRequest) {
        return fetchWrapper.post('/api/exchanges', request) as Promise<ExchangeEntry>;
    },

    /** Destinataire : crée sa copie. Tiers dont le nom est déjà pris chez moi : `onDuplicate` exigé. */
    accept(exchangePublicId: string, onDuplicate?: ExchangeOnDuplicate) {
        return fetchWrapper.post(entryPath(exchangePublicId, 'accept'), onDuplicate ? { onDuplicate } : {}) as Promise<ExchangeEntry>;
    },

    /** Destinataire : rien n’est créé. */
    refuse(exchangePublicId: string) {
        return fetchWrapper.post(entryPath(exchangePublicId, 'refuse'), {}) as Promise<ExchangeEntry>;
    },

    /** Expéditeur : retire un envoi encore en attente. */
    withdraw(exchangePublicId: string) {
        return fetchWrapper.post(entryPath(exchangePublicId, 'withdraw'), {}) as Promise<ExchangeEntry>;
    },

    /** Aperçu d’un fichier à recevoir (destinataire seul). */
    content(exchangePublicId: string) {
        return fetchWrapper.getBlob(entryPath(exchangePublicId, 'content'));
    }
};
