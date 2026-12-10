import { beforeEach, describe, expect, it } from 'vitest';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import { demoPublicKey } from '@/features/demo/legacy-contacts';
import type { LegacyContact, LegacyEntrusted, LegacyTask } from '@/features/legacy/contacts';
import { AppError } from '@/utils/errors/app-error';

const call = <T>(method: string, url: string, body?: unknown) => handleDemoRequest(method, url, body) as T;

function statusOf(action: () => unknown): number {
    try {
        action();
    } catch (e) {
        return e instanceof AppError ? e.status : -1;
    }
    return 0;
}

const invite = (email: string, extra: Record<string, unknown> = {}) =>
    call<LegacyContact>('POST', '/api/legacy/contacts', { email, relation: 'friend', ...extra });

describe('proches de confiance de la démo (API simulée)', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('liste : Marc accepté et scellé, Chloé invitée ; jamais d’enveloppe dans la réponse', () => {
        const contacts = call<LegacyContact[]>('GET', '/api/legacy/contacts');
        expect(contacts.map((c) => [c.contactName ?? c.inviteEmail, c.status, c.sealed])).toEqual([
            ['Marc', 'accepted', true],
            ['chloe@example.ch', 'invited', false]
        ]);
        expect(JSON.stringify(contacts)).not.toContain('envelope');
    });

    it('invitation : réglages par défaut, adresse normalisée, 409 en double, validations, 10 au plus', () => {
        const created = invite(' Ami@Example.CH ');
        expect(created).toMatchObject({ status: 'invited', inviteEmail: 'ami@example.ch', waitDays: 7, sealed: false });
        expect(created.sections).toHaveLength(14);
        expect(statusOf(() => invite('ami@example.ch'))).toBe(409);
        expect(statusOf(() => invite('pas-une-adresse'))).toBe(400);
        expect(statusOf(() => invite('a@example.ch', { relation: 'voisin' }))).toBe(400);
        expect(statusOf(() => invite('a@example.ch', { sections: [] }))).toBe(400);
        expect(statusOf(() => invite('a@example.ch', { waitDays: 5 }))).toBe(400);
        expect(statusOf(() => invite('a@example.ch', { mayRequestDeath: false, mayRequestIncapacity: false }))).toBe(400);
        for (let i = 0; i < 7; i++) invite(`f${i}@example.ch`);
        expect(statusOf(() => invite('trop@example.ch'))).toBe(400);
    });

    it('réglages, scellement (accepté et clé actuelle seulement), révocation ; suppression du dossier', () => {
        const [marc, chloe] = call<LegacyContact[]>('GET', '/api/legacy/contacts');
        const updated = call<LegacyContact>('PUT', `/api/legacy/contacts/${marc.publicId}`, {
            relation: 'partner',
            sections: ['wishes', 'essentials'],
            waitDays: 30,
            mayRequestIncapacity: false
        });
        expect(updated).toMatchObject({ sections: ['essentials', 'wishes'], waitDays: 30, mayRequestIncapacity: false });

        expect(
            statusOf(() => call('PUT', `/api/legacy/contacts/${chloe.publicId}/seal`, { dkWrappedContact: 'demo', contactPublicKey: 'x' }))
        ).toBe(400);
        expect(
            statusOf(() =>
                call('PUT', `/api/legacy/contacts/${marc.publicId}/seal`, { dkWrappedContact: 'demo', contactPublicKey: demoPublicKey(2) })
            )
        ).toBe(409);
        expect(
            call<LegacyContact>('PUT', `/api/legacy/contacts/${marc.publicId}/seal`, {
                dkWrappedContact: 'demo',
                contactPublicKey: demoPublicKey(1)
            }).sealed
        ).toBe(true);

        call('DELETE', `/api/legacy/contacts/${chloe.publicId}`);
        expect(call<LegacyContact[]>('GET', '/api/legacy/contacts')).toHaveLength(1);
        call('DELETE', '/api/legacy/dossier');
        expect(demoDb().legacyContacts).toEqual([]);
        expect(statusOf(() => invite('apres@example.ch'))).toBe(404);
    });

    it('dossiers confiés : accepter, puis se retirer ; refuser une invitation', () => {
        const [helene] = call<LegacyEntrusted[]>('GET', '/api/legacy/entrusted');
        expect(helene).toMatchObject({ ownerName: 'Hélène', status: 'invited' });
        expect(JSON.stringify(helene)).not.toMatch(/envelope|dkWrapped/i);
        expect(statusOf(() => call('POST', `/api/legacy/entrusted/${helene.publicId}/leave`))).toBe(404);

        expect(call<LegacyEntrusted>('POST', `/api/legacy/entrusted/${helene.publicId}/accept`).status).toBe('accepted');
        expect(statusOf(() => call('POST', `/api/legacy/entrusted/${helene.publicId}/decline`))).toBe(404);
        call('POST', `/api/legacy/entrusted/${helene.publicId}/leave`);
        expect(call<LegacyEntrusted[]>('GET', '/api/legacy/entrusted')).toEqual([]);

        resetDemoDb();
        call('POST', `/api/legacy/entrusted/${helene.publicId}/decline`);
        expect(call<LegacyEntrusted[]>('GET', '/api/legacy/entrusted')).toEqual([]);
    });

    it('accès : demande, rien à lire avant l’échéance, ouverture simulée, puis retrait immédiat par le propriétaire', () => {
        const [helene] = call<LegacyEntrusted[]>('GET', '/api/legacy/entrusted');
        call('POST', `/api/legacy/entrusted/${helene.publicId}/accept`);
        expect(statusOf(() => call('GET', `/api/legacy/entrusted/${helene.publicId}/content`))).toBe(404);

        const asked = call<{ status: string; opensAt: string }>('POST', `/api/legacy/entrusted/${helene.publicId}/request`, {
            reason: 'death'
        });
        expect(asked.status).toBe('pending');
        expect(asked.opensAt).toBeTruthy();
        expect(statusOf(() => call('GET', `/api/legacy/entrusted/${helene.publicId}/content`))).toBe(404);
        expect(statusOf(() => call('POST', `/api/legacy/entrusted/${helene.publicId}/request`, { reason: 'death' }))).toBe(409);

        const opened = call<{ status: string }>('POST', `/api/legacy/entrusted/${helene.publicId}/advance`);
        expect(opened.status).toBe('opened');
        const content = call<{
            items: { section: string; title: string }[];
            intro: string;
            dkWrappedContact: string;
            erasesAt: string | null;
        }>('GET', `/api/legacy/entrusted/${helene.publicId}/content`);
        expect(content.dkWrappedContact).toBe('demo');
        expect(content.intro).toContain('classeur');
        expect(content.items.map((item) => item.section)).toEqual(['essentials', 'originals', 'debts']);

        expect(content.erasesAt).toBeTruthy();
        expect(new Date(content.erasesAt!).getTime() - new Date(asked.opensAt).getTime()).toBeGreaterThan(360 * 86_400_000);

        // Phase 7 : liste « premiers jours » partagée, liste fermée, cocher puis décocher.
        const tasksUrl = `/api/legacy/entrusted/${helene.publicId}/tasks`;
        expect(call<LegacyTask[]>('GET', tasksUrl)).toEqual([]);
        const checked = call<LegacyTask[]>('PUT', `${tasksUrl}/testament`, { done: true });
        expect(checked).toMatchObject([{ task: 'testament', doneBy: 'Sacha', doneByMe: true }]);
        expect(call<LegacyTask[]>('PUT', `${tasksUrl}/testament`, { done: true })).toHaveLength(1);
        expect(statusOf(() => call('PUT', `${tasksUrl}/fleurs`, { done: true }))).toBe(400);
        expect(call<LegacyTask[]>('PUT', `${tasksUrl}/testament`, { done: false })).toEqual([]);

        const [marc] = call<LegacyContact[]>('GET', '/api/legacy/contacts');
        const direct = call<{ publicId: string; status: string }>('POST', `/api/legacy/contacts/${marc.publicId}/open`, {
            reason: 'incapacity'
        });
        expect(direct.status).toBe('opened');
        expect(call<{ status: string }>('POST', `/api/legacy/requests/${direct.publicId}/revoke`).status).toBe('revoked');
        expect(call<LegacyContact[]>('GET', '/api/legacy/contacts')[0].latestRequest?.status).toBe('revoked');
    });
});
