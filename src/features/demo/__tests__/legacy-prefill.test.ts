import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import { legacyReviewDueAt } from '@/features/demo/legacy';
import { clearDemoSession, markDemoSession } from '@/features/demo/session';
import { positionEntityId } from '@/features/legacy/prefill/map-accounts';
import { isLegacyAdvisorTier } from '@/features/legacy/prefill/map-people';
import { computeLegacyGaps } from '@/features/legacy/prefill/gaps';
import { loadLegacyEntities } from '@/features/legacy/prefill/loader';
import { legacyEntityKey, type LegacyProposal } from '@/features/legacy/prefill/types';
import { useLegacyStore } from '@/features/legacy/stores/legacy-store';
import type { LegacyDossier, LegacyDossierEnvelope, LegacyItem } from '@/features/legacy/types';
import { AppError } from '@/utils/errors/app-error';

const call = <T>(method: string, url: string, body?: unknown) => handleDemoRequest(method, url, body) as T;

function errorOf(action: () => unknown): { status: number; code?: string } {
    try {
        action();
    } catch (e) {
        return e instanceof AppError ? { status: e.status, code: e.code } : { status: -1 };
    }
    return { status: 0 };
}

const ID_A = '7a1e2b3c-4d5e-4f60-8a71-b2c3d4e5f611';
const ID_B = '7a1e2b3c-4d5e-4f60-8a71-b2c3d4e5f612';
const LABELS = { retirementProfile: 'label' };

describe('dossier de la démo, phase 2 (API simulée)', () => {
    beforeEach(() => resetDemoDb());

    it('lien vers une entité : nature connue, identifiant conforme, les deux ensemble ; copie seulement avec un lien', () => {
        const base = { publicId: ID_A, section: 'accounts', title: 'Item' };
        expect(errorOf(() => call('POST', '/api/legacy/items', { ...base, entityType: 'account' })).status).toBe(400);
        expect(errorOf(() => call('POST', '/api/legacy/items', { ...base, entityPublicId: 'X1' })).status).toBe(400);
        expect(errorOf(() => call('POST', '/api/legacy/items', { ...base, entityType: 'nope', entityPublicId: 'X1' })).status).toBe(400);
        expect(errorOf(() => call('POST', '/api/legacy/items', { ...base, entityType: 'account', entityPublicId: 'a b' })).status).toBe(
            400
        );
        expect(
            errorOf(() => call('POST', '/api/legacy/items', { ...base, entityType: 'account', entityPublicId: 'x'.repeat(37) })).status
        ).toBe(400);
        expect(errorOf(() => call('POST', '/api/legacy/items', { ...base, snapshot: '{}' })).status).toBe(400);

        const created = call<LegacyItem>('POST', '/api/legacy/items', {
            ...base,
            entityType: 'account',
            entityPublicId: 'ACCCOUR',
            snapshot: 's1'
        });
        expect(created).toMatchObject({ entityType: 'account', entityPublicId: 'ACCCOUR', snapshot: 's1' });
        expect(created.snapshotAt).toBeTruthy();
        const plain = call<LegacyItem>('POST', '/api/legacy/items', { ...base, publicId: ID_B, section: 'wishes' });
        expect(plain).toMatchObject({ entityType: null, entityPublicId: null, snapshot: null, snapshotAt: null });
    });

    it('409 si l’entité est déjà liée (création ou modification) ; délier efface la copie', () => {
        const base = { section: 'accounts', title: 'Item', entityType: 'account', entityPublicId: 'ACCCOUR', snapshot: 's1' };
        call('POST', '/api/legacy/items', { ...base, publicId: ID_A });
        expect(errorOf(() => call('POST', '/api/legacy/items', { ...base, publicId: ID_B }))).toEqual({ status: 409, code: 'CONFLICT' });
        call('POST', '/api/legacy/items', { publicId: ID_B, section: 'accounts', title: 'Other' });
        expect(errorOf(() => call('PUT', `/api/legacy/items/${ID_B}`, base))).toEqual({ status: 409, code: 'CONFLICT' });
        // même élément : pas de conflit avec lui-même
        expect(call<LegacyItem>('PUT', `/api/legacy/items/${ID_A}`, base).entityPublicId).toBe('ACCCOUR');

        const unlinked = call<LegacyItem>('PUT', `/api/legacy/items/${ID_A}`, { section: 'accounts', title: 'Item' });
        expect(unlinked).toMatchObject({ entityType: null, entityPublicId: null, snapshot: null, snapshotAt: null });
    });

    it('date de la copie : posée quand elle change, conservée sinon', () => {
        const base = { section: 'accounts', title: 'Item', entityType: 'account', entityPublicId: 'ACCCOUR', snapshot: 's1' };
        call('POST', '/api/legacy/items', { ...base, publicId: ID_A });
        const item = demoDb().legacyDossier!.items.find((entry) => entry.publicId === ID_A)!;
        item.snapshotAt = '2026-01-01T00:00:00.000Z';
        expect(call<LegacyItem>('PUT', `/api/legacy/items/${ID_A}`, { ...base, body: 'note' }).snapshotAt).toBe('2026-01-01T00:00:00.000Z');
        expect(call<LegacyItem>('PUT', `/api/legacy/items/${ID_A}`, { ...base, snapshot: 's2' }).snapshotAt).not.toBe(
            '2026-01-01T00:00:00.000Z'
        );
    });

    it('revue : période 6, 12, 24 ou aucune ; échéance calculée ; 404 sans dossier', () => {
        const before = call<LegacyDossierEnvelope>('GET', '/api/legacy/dossier').dossier!;
        expect(before.reviewMonths).toBe(12);
        expect(before.reviewedAt).toBeNull();
        expect(before.reviewDueAt).toBe(legacyReviewDueAt(before));

        expect(errorOf(() => call('POST', '/api/legacy/dossier/review', { reviewMonths: 3 })).status).toBe(400);
        const reviewed = call<LegacyDossier>('POST', '/api/legacy/dossier/review', { reviewMonths: 6 });
        expect(reviewed.reviewMonths).toBe(6);
        expect(reviewed.reviewedAt).toBeTruthy();
        const due = new Date(reviewed.reviewDueAt!);
        const from = new Date(reviewed.reviewedAt!);
        expect((due.getUTCFullYear() - from.getUTCFullYear()) * 12 + due.getUTCMonth() - from.getUTCMonth()).toBe(6);

        expect(call<LegacyDossier>('POST', '/api/legacy/dossier/review', { reviewMonths: null }).reviewDueAt).toBeNull();
        call('DELETE', '/api/legacy/dossier');
        expect(errorOf(() => call('POST', '/api/legacy/dossier/review', { reviewMonths: 12 })).status).toBe(404);
        const created = call<LegacyDossier>('POST', '/api/legacy/dossier', { publicId: ID_A, dkWrappedOwner: 'demo' });
        expect(created).toMatchObject({ reviewMonths: 12, reviewedAt: null });
    });

    it('échéance de fin de mois : dernier jour du mois visé', () => {
        expect(legacyReviewDueAt({ createdAt: '2026-08-31T12:00:00.000Z', reviewedAt: null, reviewMonths: 6 })).toBe(
            '2027-02-28T12:00:00.000Z'
        );
        expect(legacyReviewDueAt({ createdAt: '2026-08-31T12:00:00.000Z', reviewedAt: null, reviewMonths: null })).toBeNull();
    });
});

describe('propositions et écarts sur les données de la démo', () => {
    beforeEach(() => {
        resetDemoDb();
        markDemoSession();
        setActivePinia(createPinia());
    });

    afterEach(() => clearDemoSession());

    function keys(proposals: LegacyProposal[]): Set<string> {
        return new Set(proposals.map((proposal) => legacyEntityKey(proposal.entityType, proposal.entityPublicId)));
    }

    it('O3 : chaque compte, position, bien immobilier, passif, prêt, assurance, avoir de prévoyance, charge active et conseiller est proposé', async () => {
        const db = demoDb();
        const catalog = await loadLegacyEntities(LABELS);
        const found = keys(catalog.proposals);
        const expected: string[] = [
            ...db.accounts.map((account) => legacyEntityKey('account', account.publicId)),
            ...db.operations.map((operation) =>
                legacyEntityKey('investmentPosition', positionEntityId(operation.accountPublicId, operation.instrument.publicId))
            ),
            ...db.assets.filter((asset) => asset.type === 'immobilier').map((asset) => legacyEntityKey('asset', asset.publicId)),
            ...db.liabilities.filter((l) => l.status === 'active').map((l) => legacyEntityKey('liability', l.publicId)),
            ...db.personalLoans.filter((l) => l.status === 'active').map((l) => legacyEntityKey('personalLoan', l.publicId)),
            ...db.recurringExpenses.filter((r) => r.expenseType === 'assurance').map((r) => legacyEntityKey('insurance', r.publicId)),
            ...db.assets
                .filter((asset) => asset.savingsAccount?.savingsType === 'pilier3a' || asset.savingsAccount?.savingsType === 'pilier3b')
                .map((asset) => legacyEntityKey('asset', asset.publicId)),
            ...db.recurringExpenses
                .filter((r) => r.isActive && !['assurance', 'leasing', 'virement'].includes(r.expenseType))
                .map((r) => legacyEntityKey('recurringExpense', r.publicId)),
            ...db.tiers.filter(isLegacyAdvisorTier).map((tier) => legacyEntityKey('tier', tier.publicId))
        ];
        // le jeu de démo contient au moins une entité de chaque sorte de O3
        for (const prefix of [
            'account:',
            'investmentPosition:',
            'liability:',
            'personalLoan:',
            'insurance:',
            'recurringExpense:',
            'tier:'
        ]) {
            expect(
                expected.some((key) => key.startsWith(prefix)),
                prefix
            ).toBe(true);
        }
        expect(db.assets.some((asset) => asset.type === 'immobilier')).toBe(true);
        expect(db.assets.some((asset) => asset.savingsAccount?.savingsType === 'pilier3a')).toBe(true);
        for (const key of expected) expect(found.has(key), key).toBe(true);

        const sectionOf = new Map(catalog.proposals.map((p) => [legacyEntityKey(p.entityType, p.entityPublicId), p.section]));
        expect(sectionOf.get('asset:ASTP3A1')).toBe('pension');
        expect(sectionOf.get('asset:ASTFLAT')).toBe('property');
        expect(sectionOf.get('liability:LIAHYPO')).toBe('property');
        expect(catalog.loadedTypes).toEqual(expect.arrayContaining(['account', 'asset', 'liability', 'tier', 'file', 'retirementProfile']));
        expect(JSON.stringify(catalog.proposals)).not.toContain('enc:v1:');
    });

    it('O4 : renommage, changement d’établissement et disparition donnent l’écart attendu ; « mettre à jour » le résout', async () => {
        const store = useLegacyStore();
        await store.load();
        await store.loadEntities(LABELS);
        const take = (key: string) => store.proposals.find((p) => legacyEntityKey(p.entityType, p.entityPublicId) === key)!;
        const account = await store.addProposal(take('account:ACCCOUR'));
        const liability = await store.addProposal(take('liability:LIALEAS'));
        const loan = await store.addProposal(take('personalLoan:LOANMAR'));
        expect(store.gaps.byItem).toEqual({});
        expect(store.proposals.some((p) => p.entityPublicId === 'ACCCOUR')).toBe(false);

        const db = demoDb();
        db.accounts.find((entry) => entry.publicId === 'ACCCOUR')!.name = 'Renamed account';
        const leasing = db.liabilities.find((entry) => entry.publicId === 'LIALEAS')!;
        leasing.lenderTierPublicId = db.tiers.find(
            (tier) => tier.roles.includes('banque') && tier.publicId !== leasing.lenderTierPublicId
        )!.publicId;
        db.personalLoans = db.personalLoans.filter((entry) => entry.publicId !== 'LOANMAR');
        await store.loadEntities(LABELS);

        expect(store.gaps.byItem[account.publicId].kinds).toEqual(['renamed']);
        expect(store.gaps.byItem[liability.publicId].kinds).toEqual(['institutionChanged']);
        expect(store.gaps.byItem[loan.publicId]).toMatchObject({ kinds: ['removed'], proposal: null });
        expect(store.gaps.counts).toEqual({ removed: 1, renamed: 1, institutionChanged: 1 });

        await store.refreshItemSnapshot(account.publicId, store.gaps.byItem[account.publicId].proposal!);
        expect(store.items.find((entry) => entry.publicId === account.publicId)?.title).toBe('Renamed account');
        expect(store.gaps.byItem[account.publicId]).toBeUndefined();

        // calcul pur sur les mêmes données
        expect(computeLegacyGaps(store.items, [], []).byItem).toEqual({});
    });

    it('éléments d’exemple sans lien : ni écart, ni blocage', async () => {
        const store = useLegacyStore();
        await store.load();
        await store.loadEntities(LABELS);
        expect(store.items.length).toBeGreaterThan(0);
        expect(store.gaps.counts).toEqual({ removed: 0, renamed: 0, institutionChanged: 0 });
        expect(store.proposals.length).toBeGreaterThan(0);
        await store.reviewDossier(24);
        expect(store.dossier?.reviewMonths).toBe(24);
    });

    it('inactivité (phase 6) : désactivée par défaut, 6 ou 12 mois, autre durée refusée', async () => {
        const store = useLegacyStore();
        await store.load();
        expect(store.dossier?.inactivityMonths).toBeNull();
        await store.setInactivity(6);
        expect(store.dossier?.inactivityMonths).toBe(6);
        expect(call<LegacyDossierEnvelope>('GET', '/api/legacy/dossier').dossier?.inactivityMonths).toBe(6);
        expect(errorOf(() => call('PUT', '/api/legacy/dossier/inactivity', { months: 3 })).status).toBe(400);
        await store.setInactivity(null);
        expect(store.dossier?.inactivityMonths).toBeNull();
    });
});
