import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPinia } from '@/test/pinia';
import { AppError } from '@/utils/errors/app-error';
import type { ExchangeEntry, ExchangeThread } from '@/features/exchanges/types';

const api = vi.hoisted(() => ({
    thread: vi.fn(),
    pending: vi.fn(),
    summary: vi.fn(),
    ack: vi.fn(),
    send: vi.fn(),
    accept: vi.fn(),
    refuse: vi.fn(),
    withdraw: vi.fn()
}));
const listeners = vi.hoisted(() => ({ exchange: [] as ((p: unknown) => void)[] }));

vi.mock('@/features/exchanges/api', () => ({
    exchangesApi: Object.fromEntries(Object.entries(api).map(([name, mock]) => [name, (...args: unknown[]) => mock(...args)]))
}));

vi.mock('@/features/notifications', () => ({
    useNotificationsStore: () => ({
        subscribeToExchangeChanged: (fn: (p: unknown) => void) => {
            listeners.exchange.push(fn);
            return () => undefined;
        },
        subscribeToSharedDebtChanged: () => () => undefined,
        subscribeToResync: () => () => undefined
    })
}));

import { useExchangesStore } from '@/features/exchanges/stores/exchanges-store';

const entry: ExchangeEntry = {
    publicId: 'E1',
    kind: 'repaymentDeclared',
    status: 'sent',
    direction: 'received',
    withUserPublicId: 'U1',
    note: null,
    debt: { sharedDebtPublicId: 'D1', label: 'Resto', amount: 20, currency: 'CHF' },
    ack: null,
    ackAt: null,
    canAck: true,
    createdAt: '2026-12-01T10:00:00Z',
    respondedAt: null,
    expiresAt: null,
    erasesAt: '2026-12-31T10:00:00Z'
};

const thread = (items: ExchangeEntry[], totalCount = items.length, page = 1): ExchangeThread => ({
    person: {
        publicId: 'U1',
        username: 'marc',
        firstName: 'Marc',
        name: null,
        profilePicture: null,
        nickname: null,
        isFriend: true,
        isHouseholdMember: false,
        canExchange: true
    },
    openDebtBalance: [],
    openDebtCount: 0,
    shareCount: 0,
    retentionDays: 30,
    items,
    page,
    pageSize: 20,
    totalCount
});

describe('exchanges-store', () => {
    beforeEach(() => {
        createTestPinia();
        Object.values(api).forEach((mock) => mock.mockReset());
        listeners.exchange = [];
    });

    it('ouvre le fil, signale un 404 et compte les pastilles', async () => {
        const store = useExchangesStore();
        api.thread.mockResolvedValueOnce(thread([entry]));
        await store.openThread('U1');
        expect(store.thread?.items).toHaveLength(1);

        api.thread.mockRejectedValueOnce(new AppError('Personne introuvable.', 404));
        await store.openThread('U2');
        expect(store.notFound).toBe(true);
        expect(store.thread).toBeNull();

        api.summary.mockResolvedValueOnce({ items: [{ userPublicId: 'U1', pendingCount: 1, repaymentsToConfirm: 1 }] });
        await store.fetchSummary();
        expect(store.badgeFor('U1')).toBe(2);
        expect(store.badgeFor('U9')).toBe(0);
    });

    it('charge la page suivante, accuse réception et se recharge sur exchangeChanged', async () => {
        const store = useExchangesStore();
        api.thread.mockResolvedValueOnce(thread([entry], 2));
        await store.openThread('U1');
        expect(store.hasMore).toBe(true);

        api.thread.mockResolvedValueOnce(thread([{ ...entry, publicId: 'E0', createdAt: '2026-11-30T10:00:00Z' }], 2, 2));
        await store.loadMore();
        expect(store.thread?.items.map((e) => e.publicId)).toEqual(['E1', 'E0']);

        api.ack.mockResolvedValueOnce({ ...entry, ack: 'thanks', ackAt: '2026-12-02T10:00:00Z' });
        await store.ack('E1', 'thanks');
        expect(api.ack).toHaveBeenCalledWith('E1', 'thanks');
        expect(store.thread?.items[0].ack).toBe('thanks');

        api.thread.mockResolvedValue(thread([entry]));
        api.summary.mockResolvedValue({ items: [] });
        listeners.exchange.forEach((fn) => fn({ change: 'exchangeCreated', exchangePublicId: 'E2', withUserPublicId: 'U1' }));
        await vi.waitFor(() => expect(api.thread).toHaveBeenCalledTimes(3));
        expect(api.summary).toHaveBeenCalled();
    });

    it('envoie un fichier, puis accepte, refuse et retire en remplaçant l’entrée du fil', async () => {
        const file = { name: 'ticket.pdf', extension: 'pdf', mimeType: 'application/pdf', sizeBytes: 1200, documentDate: null };
        const sent: ExchangeEntry = {
            ...entry,
            publicId: 'S1',
            kind: 'file',
            status: 'pending',
            direction: 'sent',
            debt: null,
            canAck: false,
            createdAt: '2026-12-03T10:00:00Z',
            file,
            canWithdraw: true
        };
        const received: ExchangeEntry = {
            ...sent,
            publicId: 'R1',
            direction: 'received',
            createdAt: '2026-11-29T10:00:00Z',
            canWithdraw: false,
            canAccept: true
        };
        const store = useExchangesStore();
        api.thread.mockResolvedValueOnce(thread([entry, received]));
        await store.openThread('U1');
        api.summary.mockResolvedValue({ items: [] });

        api.send.mockResolvedValueOnce(sent);
        await store.send({ recipientUserPublicId: 'U1', kind: 'file', filePublicId: 'F1', note: 'Pour toi' });
        expect(api.send).toHaveBeenCalledWith({ recipientUserPublicId: 'U1', kind: 'file', filePublicId: 'F1', note: 'Pour toi' });
        expect(store.thread?.items.map((e) => e.publicId)).toEqual(['S1', 'E1', 'R1']);
        expect(store.thread?.totalCount).toBe(3);

        api.withdraw.mockResolvedValueOnce({ ...sent, status: 'withdrawn', canWithdraw: false });
        await store.withdraw('S1');
        expect(store.thread?.items[0]).toMatchObject({ publicId: 'S1', status: 'withdrawn' });
        expect(store.thread?.totalCount).toBe(3);

        api.accept.mockResolvedValueOnce({ ...received, status: 'accepted', canAccept: false, copiedRefPublicId: 'FCOPY' });
        await store.accept('R1');
        expect(api.accept).toHaveBeenLastCalledWith('R1', undefined);
        expect(store.thread?.items.find((e) => e.publicId === 'R1')).toMatchObject({ status: 'accepted', copiedRefPublicId: 'FCOPY' });
        api.accept.mockResolvedValueOnce({ ...received, status: 'accepted', canAccept: false, copiedRefPublicId: null });
        await store.accept('R1', { onDuplicate: 'skip' });
        expect(api.accept).toHaveBeenLastCalledWith('R1', { onDuplicate: 'skip' });

        api.refuse.mockRejectedValueOnce(new AppError('Cet envoi n’attend plus de réponse.', 400));
        await expect(store.refuse('R1')).rejects.toThrow(/attend plus/);
        expect(store.error).toMatch(/attend plus/);
        expect(store.acting).toBeNull();

        api.send.mockResolvedValueOnce({ ...sent, publicId: 'X1', withUserPublicId: 'U9' });
        await store.send({ recipientUserPublicId: 'U9', kind: 'file', filePublicId: 'F1' });
        expect(store.thread?.items.some((e) => e.publicId === 'X1')).toBe(false);
    });
});
