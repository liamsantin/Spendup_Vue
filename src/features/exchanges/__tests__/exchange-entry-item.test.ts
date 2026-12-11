import { mount, RouterLinkStub } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

vi.mock('vue-i18n', async (importOriginal) => ({
    ...(await importOriginal<typeof import('vue-i18n')>()),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'fr' } })
}));

import ExchangeEntryItem from '@/features/exchanges/components/ExchangeEntryItem.vue';
import type { ExchangeEntry } from '@/features/exchanges/types';

function entry(overrides: Partial<ExchangeEntry>): ExchangeEntry {
    return {
        publicId: 'e1',
        kind: 'categoryTemplate',
        status: 'accepted',
        direction: 'sent',
        withUserPublicId: 'U1',
        note: null,
        debt: null,
        ack: null,
        ackAt: null,
        canAck: false,
        createdAt: '2026-12-11T10:00:00Z',
        respondedAt: null,
        expiresAt: null,
        erasesAt: '2027-01-10T10:00:00Z',
        categoryTemplate: { name: 'Alimentation', type: 'depense', color: null, icone: null, spendingKind: null, children: [] },
        ...overrides
    } as ExchangeEntry;
}

function render(value: ExchangeEntry) {
    return mount(ExchangeEntryItem, {
        props: { entry: value, personName: 'Alex' },
        global: { stubs: { RouterLink: RouterLinkStub } }
    }).text();
}

describe('ExchangeEntryItem', () => {
    it('côté expéditeur, l’accusé de l’autre n’est pas présenté comme « votre réponse »', () => {
        const text = render(entry({ ack: 'thanks' }));
        expect(text).toContain('exchanges.ack.replied');
        expect(text).not.toContain('exchanges.ack.mine');
    });

    it('côté destinataire sans accusé possible, sa réponse reste affichée', () => {
        const text = render(entry({ direction: 'received', ack: 'thanks', canAck: false }));
        expect(text).toContain('exchanges.ack.mine');
    });

    it('l’indice de fusion des catégories ne s’affiche qu’au destinataire qui peut accepter', () => {
        expect(render(entry({}))).not.toContain('exchanges.categoryTemplate.hint');
        expect(render(entry({ direction: 'received', status: 'accepted' }))).not.toContain('exchanges.categoryTemplate.hint');
        expect(render(entry({ direction: 'received', status: 'pending', canAccept: true }))).toContain('exchanges.categoryTemplate.hint');
    });
});
