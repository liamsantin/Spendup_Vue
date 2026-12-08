import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import { clearDemoSession, markDemoSession } from '@/features/demo/session';
import { LEGACY_ITEMS_MAX, LEGACY_TITLE_MAX } from '@/features/legacy/payload';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';
import type { LegacyDossier, LegacyDossierEnvelope, LegacyItem } from '@/features/legacy/types';
import { AppError } from '@/utils/errors/app-error';
import DemoRoutes from '@/router/DemoRoutes';

const call = <T>(method: string, url: string, body?: unknown) => handleDemoRequest(method, url, body) as T;

function errorOf(action: () => unknown): { status: number; code?: string } {
    try {
        action();
    } catch (e) {
        return e instanceof AppError ? { status: e.status, code: e.code } : { status: -1 };
    }
    return { status: 0 };
}

const NEW_ID = '7a1e2b3c-4d5e-4f60-8a71-b2c3d4e5f601';
const OTHER_ID = '7a1e2b3c-4d5e-4f60-8a71-b2c3d4e5f602';

function seeded(): LegacyDossier {
    return call<LegacyDossierEnvelope>('GET', '/api/legacy/dossier').dossier!;
}

describe('dossier de la démo (API simulée)', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('lecture : un dossier d’exemple, éléments triés par partie puis par rang', () => {
        const envelope = call<LegacyDossierEnvelope>('GET', '/api/legacy/dossier');
        expect(envelope.exists).toBe(true);
        const items = envelope.dossier!.items;
        expect(items.length).toBeGreaterThan(0);
        expect(items[0]).toMatchObject({ section: 'essentials', sortOrder: 1 });
        expect(items[1]).toMatchObject({ section: 'essentials', sortOrder: 2 });
    });

    it('création du dossier : 409 s’il existe, GUID et clé emballée vérifiés', () => {
        expect(errorOf(() => call('POST', '/api/legacy/dossier', { publicId: NEW_ID, dkWrappedOwner: 'abc' }))).toEqual({
            status: 409,
            code: 'CONFLICT'
        });
        call('DELETE', '/api/legacy/dossier');
        expect(call<LegacyDossierEnvelope>('GET', '/api/legacy/dossier')).toEqual({ exists: false, dossier: null });

        expect(errorOf(() => call('POST', '/api/legacy/dossier', { publicId: 'pas-un-guid', dkWrappedOwner: 'abc' })).status).toBe(400);
        expect(errorOf(() => call('POST', '/api/legacy/dossier', { publicId: NEW_ID, dkWrappedOwner: 'a+b/c=' })).status).toBe(400);
        expect(errorOf(() => call('POST', '/api/legacy/dossier', { publicId: NEW_ID, dkWrappedOwner: 'A'.repeat(513) })).status).toBe(400);

        const created = call<LegacyDossier>('POST', '/api/legacy/dossier', { publicId: NEW_ID, dkWrappedOwner: 'demo' });
        expect(created).toMatchObject({ publicId: NEW_ID, intro: null, items: [] });
    });

    it('éléments : titre obligatoire et borné, partie connue, identifiant libre', () => {
        const base = { publicId: NEW_ID, section: 'accounts', title: 'Compte' };
        expect(errorOf(() => call('POST', '/api/legacy/items', { ...base, title: '  ' })).status).toBe(400);
        expect(errorOf(() => call('POST', '/api/legacy/items', { ...base, title: 'x'.repeat(LEGACY_TITLE_MAX + 1) })).status).toBe(400);
        expect(errorOf(() => call('POST', '/api/legacy/items', { ...base, section: 'will' })).status).toBe(400);
        expect(errorOf(() => call('POST', '/api/legacy/items', { ...base, publicId: 'X' })).status).toBe(400);
        expect(errorOf(() => call('POST', '/api/legacy/items', { ...base, publicId: seeded().publicId }))).toEqual({
            status: 409,
            code: 'CONFLICT'
        });

        const created = call<LegacyItem>('POST', '/api/legacy/items', base);
        const lastRank = Math.max(
            ...seeded()
                .items.filter((entry) => entry.section === 'accounts' && entry.publicId !== NEW_ID)
                .map((entry) => entry.sortOrder),
            0
        );
        expect(created).toMatchObject({ publicId: NEW_ID, section: 'accounts', sortOrder: lastRank + 1, body: null, location: null });

        const updated = call<LegacyItem>('PUT', `/api/legacy/items/${NEW_ID}`, {
            section: 'accounts',
            title: 'Compte joint',
            body: 'Détail'
        });
        expect(updated).toMatchObject({ title: 'Compte joint', body: 'Détail' });
        expect(errorOf(() => call('PUT', `/api/legacy/items/${OTHER_ID}`, { section: 'accounts', title: 'x' })).status).toBe(404);
        expect(call('DELETE', `/api/legacy/items/${NEW_ID}`)).toBeUndefined();
        expect(errorOf(() => call('DELETE', `/api/legacy/items/${NEW_ID}`)).status).toBe(404);
    });

    it('au plus 500 éléments', () => {
        const dossier = demoDb().legacyDossier!;
        const template = dossier.items[0];
        dossier.items = Array.from({ length: LEGACY_ITEMS_MAX }, (_, index) => ({
            ...template,
            publicId: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
            sortOrder: index + 1
        }));
        expect(errorOf(() => call('POST', '/api/legacy/items', { publicId: NEW_ID, section: 'debts', title: 'Prêt' })).status).toBe(400);
    });

    it('ordre : la liste doit reprendre exactement les éléments de la partie', () => {
        const essentials = seeded()
            .items.filter((entry) => entry.section === 'essentials')
            .map((entry) => entry.publicId);
        expect(essentials.length).toBeGreaterThanOrEqual(2);
        const reversed = [...essentials].reverse();

        expect(errorOf(() => call('PUT', '/api/legacy/items/order', { section: 'essentials', publicIds: reversed.slice(1) })).status).toBe(
            400
        );
        expect(
            errorOf(() => call('PUT', '/api/legacy/items/order', { section: 'essentials', publicIds: [...reversed, reversed[0]] })).status
        ).toBe(400);
        expect(errorOf(() => call('PUT', '/api/legacy/items/order', { section: 'pension', publicIds: reversed })).status).toBe(400);

        const reordered = call<LegacyItem[]>('PUT', '/api/legacy/items/order', { section: 'essentials', publicIds: reversed });
        expect(reordered.map((entry) => entry.publicId)).toEqual(reversed);
        expect(reordered.map((entry) => entry.sortOrder)).toEqual(reversed.map((_, index) => index + 1));
    });

    it('sans dossier : 404 sur toutes les écritures', () => {
        demoDb().legacyDossier = null;
        expect(errorOf(() => call('PUT', '/api/legacy/dossier', { intro: 'x' })).status).toBe(404);
        expect(errorOf(() => call('DELETE', '/api/legacy/dossier')).status).toBe(404);
        expect(errorOf(() => call('POST', '/api/legacy/items', { publicId: NEW_ID, section: 'debts', title: 'Prêt' })).status).toBe(404);
        expect(errorOf(() => call('PUT', '/api/legacy/items/order', { section: 'debts', publicIds: [] })).status).toBe(404);
    });
});

describe('store du dossier en démo', () => {
    beforeEach(() => {
        resetDemoDb();
        markDemoSession();
        setActivePinia(createPinia());
    });

    afterEach(() => {
        clearDemoSession();
    });

    it('charge le dossier d’exemple sans Coffre, ajoute, déplace et supprime un élément', async () => {
        const store = useLegacyStore();
        await store.load();
        expect(store.access).toBe('ready');
        expect(store.canWrite).toBe(true);
        expect(store.hasDossier).toBe(true);
        const before = store.items.length;
        expect(store.filledCount).toBeGreaterThan(0);

        const created = await store.createItem({ section: 'essentials', title: 'Nouvel élément', body: '', location: '' });
        expect(created).toMatchObject({ section: 'essentials', body: null, location: null });
        expect(store.items).toHaveLength(before + 1);

        expect(await store.moveItem(created.publicId, -1)).toBe(true);
        const essentials = store.items.filter((entry) => entry.section === 'essentials');
        expect(essentials.at(-2)?.publicId).toBe(created.publicId);
        expect(demoDb().legacyDossier!.items.find((entry) => entry.publicId === created.publicId)?.sortOrder).toBe(essentials.length - 1);

        await store.deleteItem(created.publicId);
        expect(store.items).toHaveLength(before);
        expect(store.error).toBeNull();
    });

    it('supprime le dossier puis en recrée un, avec une introduction', async () => {
        const store = useLegacyStore();
        await store.load();
        await store.deleteDossier();
        expect(store.hasDossier).toBe(false);
        expect(demoDb().legacyDossier).toBeNull();

        await store.createDossier('Bonjour');
        expect(store.dossier).toMatchObject({ intro: 'Bonjour', items: [] });
        expect(demoDb().legacyDossier?.dkWrappedOwner).toBe('demo');
        expect(await store.exportKey()).toBeNull();
    });
});

describe('route du dossier en démo', () => {
    it('ouvre la page dans la démo', () => {
        const page = (DemoRoutes.children ?? []).find((child) => child.path === 'planning/dossier-proches');
        expect(page?.name).toBe('DemoAppLegacy');
        expect(String(page?.component)).not.toContain('DemoLockedPage');
    });
});
