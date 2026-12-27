import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import { clearDemoSession, markDemoSession } from '@/features/demo/session';
import type { Account } from '@/features/accounts/types';
import type { Budget } from '@/features/budgets/types';
import { useFamilyStore } from '@/features/family/stores/family-store';
import type { Family, FamilyInvitationCode, FamilyJoinPreview, FamilyMembers } from '@/features/family/types';
import type { Transaction } from '@/features/transactions/types';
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

describe('foyer de la démo (API simulée)', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('Sacha est propriétaire d’un foyer de trois membres', () => {
        const family = call<Family>('GET', '/api/family');
        expect(family).toMatchObject({ name: 'Famille Démo', myRole: 'chef', memberCount: 3, seatsUsed: 3, maxMembers: 5 });
        expect(family.permissions).toMatchObject({ canManageRoles: true, canLeave: false });

        const list = call<FamilyMembers>('GET', '/api/family/members');
        expect(list.members.map((m) => m.role)).toEqual(['chef', 'admin', 'membre']);
        expect(list.members[0].isMe).toBe(true);
    });

    it('offre toujours « ok » et foyer visible du calendrier, puis plus après dissolution', () => {
        expect(call<Family>('GET', '/api/family').plan).toEqual({ state: 'ok', readOnlyFrom: null, dissolvesAt: null });
        expect(call<{ familyName: string | null }>('GET', '/api/calendars').familyName).toBe('Famille Démo');

        call('DELETE', '/api/family');
        expect(call<{ familyName: string | null }>('GET', '/api/calendars').familyName).toBeNull();
    });

    it('invite un ami, refuse un non-ami, puis annule', () => {
        expect(statusOf(() => call('POST', '/api/family/invitations', { userPublicId: 'FRDELEN' }))).toBe(400);
        const pending = call<{ invitationPublicId: string }>('POST', '/api/family/invitations', { userPublicId: 'FRDADAM' });
        expect(call<Family>('GET', '/api/family').seatsUsed).toBe(4);
        expect(statusOf(() => call('POST', '/api/family/invitations', { userPublicId: 'FRDADAM' }))).toBe(409);

        call('DELETE', `/api/family/invitations/${pending.invitationPublicId}`);
        expect(call<FamilyMembers>('GET', '/api/family/members').pendingInvitations).toEqual([]);
    });

    it('change un rôle et exclut un membre', () => {
        const chloe = call<FamilyMembers>('GET', '/api/family/members').members.find((m) => m.user.publicId === 'FRDCHLO')!;
        expect(call<{ role: string }>('PATCH', `/api/family/members/${chloe.memberPublicId}`, { role: 'admin' }).role).toBe('admin');
        expect(statusOf(() => call('PATCH', `/api/family/members/${chloe.memberPublicId}`, { role: 'chef' }))).toBe(400);

        call('DELETE', `/api/family/members/${chloe.memberPublicId}`);
        expect(call<Family>('GET', '/api/family').memberCount).toBe(2);
    });

    it('le propriétaire ne quitte pas ; un rowVersion périmé est refusé', () => {
        expect(statusOf(() => call('POST', '/api/family/leave'))).toBe(400);
        const family = call<Family>('GET', '/api/family');
        const updated = call<Family>('PATCH', '/api/family', { rowVersion: family.rowVersion, name: 'Les Démo' });
        expect(updated).toMatchObject({ name: 'Les Démo', rowVersion: family.rowVersion + 1 });
        expect(statusOf(() => call('PATCH', '/api/family', { rowVersion: family.rowVersion, name: 'Autre' }))).toBe(409);
    });

    it('code : inactif au départ, activé avec expiration, aperçu, puis désactivé', () => {
        const initial = call<FamilyInvitationCode>('GET', '/api/family/code');
        expect(initial.isActive).toBe(false);
        expect(statusOf(() => call('GET', `/api/family/join/${initial.code}`))).toBe(404);

        const active = call<FamilyInvitationCode>('POST', '/api/family/code', { expiresInDays: 3 });
        expect(active.isActive).toBe(true);
        const days = (new Date(active.expiresAt!).getTime() - Date.now()) / 86_400_000;
        expect(Math.round(days)).toBe(3);

        const preview = call<FamilyJoinPreview>('GET', `/api/family/join/${active.code.toLowerCase().slice(0, 4)}-${active.code.slice(4)}`);
        expect(preview).toMatchObject({ familyName: 'Famille Démo', memberCount: 3, isFull: false });
        // déjà dans un foyer : on ne rejoint pas le sien
        expect(statusOf(() => call('POST', '/api/family/join', { code: active.code }))).toBe(400);

        const regenerated = call<FamilyInvitationCode>('POST', '/api/family/code', { regenerate: true });
        expect(statusOf(() => call('GET', `/api/family/join/${initial.code}`))).toBe(initial.code === regenerated.code ? 0 : 404);

        call('DELETE', '/api/family/code');
        expect(call<FamilyInvitationCode>('GET', '/api/family/code').isActive).toBe(false);
    });

    it('sans foyer : 204, puis création', () => {
        demoDb().family = null;
        expect(call('GET', '/api/family')).toBeUndefined();
        const created = call<Family>('POST', '/api/family', { name: '  Mon foyer ', currency: 'EUR' });
        expect(created).toMatchObject({ name: 'Mon foyer', currency: 'EUR', myRole: 'chef', memberCount: 1 });
        expect(statusOf(() => call('POST', '/api/family', { name: 'Deuxième' }))).toBe(409);
    });
});

describe('store du foyer en démo', () => {
    beforeEach(() => {
        resetDemoDb();
        markDemoSession();
        setActivePinia(createPinia());
    });

    afterEach(() => {
        clearDemoSession();
    });

    it('charge le foyer, ses membres et son code, puis invite un ami', async () => {
        const store = useFamilyStore();
        await store.load();
        expect(store.family?.name).toBe('Famille Démo');
        expect(store.members.map((m) => m.user.publicId)).toEqual(['DEMO001', 'FRDMARC', 'FRDCHLO']);
        expect(store.code?.isActive).toBe(false);
        expect(store.seatsLeft).toBe(2);

        await store.invite('FRDADAM');
        expect(store.pendingInvitations.map((p) => p.invitee.publicId)).toEqual(['FRDADAM']);
        expect(store.seatsLeft).toBe(1);

        await store.activateCode(false, 7);
        expect(store.code?.isActive).toBe(true);
    });

    it('expose l’erreur de l’API et la relance', async () => {
        const store = useFamilyStore();
        await store.load();
        await expect(store.leave()).rejects.toBeInstanceOf(AppError);
        expect(store.error).toContain('propriétaire');
    });
});

describe('gouvernance du foyer en démo (phase 4)', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('transfère la propriété : Sacha devient admin et peut quitter', () => {
        const marc = call<FamilyMembers>('GET', '/api/family/members').members.find((m) => m.user.publicId === 'FRDMARC')!;
        const after = call<Family>('POST', '/api/family/transfer', { memberPublicId: marc.memberPublicId });
        expect(after).toMatchObject({ myRole: 'admin', owner: { publicId: 'FRDMARC' } });
        expect(after.permissions).toMatchObject({ canDissolve: false, canLeave: true });
        expect(statusOf(() => call('DELETE', '/api/family'))).toBe(400);

        call('POST', '/api/family/leave');
        expect(call('GET', '/api/family')).toBeUndefined();
    });

    const joint = { type: 'courant', initialBalance: 1000, family: true };
    const move = (accountPublicId: string, counterpartyAccountPublicId: string, amount: number) =>
        call<Transaction>('POST', '/api/transactions', {
            type: 'transfert',
            accountPublicId,
            counterpartyAccountPublicId,
            label: 'Ma part',
            amount,
            operationDate: '2026-07-01'
        });
    const balance = (account: Account) => call<Account>('GET', `/api/accounts/${account.publicId}`).currentBalance;

    it('quitte le foyer : ce qui est commun y reste, chaque virement laisse à Sacha la part de son compte', () => {
        const shared = call<Account>('POST', '/api/accounts', { ...joint, name: 'Ménage' });
        const mine = call<Account>('POST', '/api/accounts', { name: 'Salaire', type: 'courant', initialBalance: 1000 });
        const sent = move(mine.publicId, shared.publicId, 300);
        const received = move(shared.publicId, mine.publicId, 50);
        const spent = call<Transaction>('POST', '/api/transactions', {
            type: 'depense',
            accountPublicId: shared.publicId,
            label: 'Courses',
            amount: 20,
            operationDate: '2026-07-01'
        });
        const marc = call<FamilyMembers>('GET', '/api/family/members').members.find((m) => m.user.publicId === 'FRDMARC')!;
        call('POST', '/api/family/transfer', { memberPublicId: marc.memberPublicId });

        call('POST', '/api/family/leave');

        expect(statusOf(() => balance(shared))).toBe(404);
        expect(statusOf(() => call('GET', `/api/transactions/${spent.publicId}`))).toBe(404);
        expect(balance(mine)).toBe(750);
        const read = (tx: Transaction) => call<Transaction>('GET', `/api/transactions/${tx.publicId}`);
        expect(read(sent)).toMatchObject({ label: 'Ma part', amount: 300, movements: [{ accountPublicId: mine.publicId, sens: 'debit' }] });
        expect(read(received)).toMatchObject({ amount: 50, movements: [{ accountPublicId: mine.publicId, sens: 'credit' }] });

        const correct = (tx: Transaction, amount: number) => call('PUT', `/api/transactions/${tx.publicId}`, { ...read(tx), amount });
        correct(sent, 310);
        correct(received, 60);
        expect(balance(mine)).toBe(750);
        expect(read(received).movements).toEqual([{ accountPublicId: mine.publicId, amount: 60, sens: 'credit' }]);
        call('DELETE', `/api/transactions/${received.publicId}`);
        expect(balance(mine)).toBe(690);
    });

    it('dissout le foyer : les comptes communs reviennent à Sacha avec leurs virements entiers, les budgets communs disparaissent', () => {
        const shared = call<Account>('POST', '/api/accounts', { ...joint, name: 'Ménage' });
        const mine = call<Account>('POST', '/api/accounts', { name: 'Ménage', type: 'courant', initialBalance: 1000 });
        const sent = move(mine.publicId, shared.publicId, 300);
        const category = call<{ publicId: string }>('POST', '/api/categories', { name: 'Fêtes du foyer', type: 'depense', family: true });
        const budget = call<Budget>('POST', '/api/budgets', {
            name: 'Fêtes',
            limitAmount: 100,
            periode: 'mensuel',
            startDate: '2026-07-01',
            categoryPublicId: category.publicId,
            family: true
        });

        call('DELETE', '/api/family');

        expect(call<Account>('GET', `/api/accounts/${shared.publicId}`)).toMatchObject({
            name: 'Ménage (foyer)',
            isFamily: false,
            familyCanManage: false,
            currentBalance: 1300
        });
        expect(call<Transaction>('GET', `/api/transactions/${sent.publicId}`).movements).toHaveLength(2);
        expect(demoDb().categories.find((item) => item.publicId === category.publicId)?.isFamily).toBe(false);
        expect(statusOf(() => call('GET', `/api/budgets/${budget.publicId}`))).toBe(404);
    });

    it('dissout le foyer : plus de foyer, on peut en recréer un', () => {
        call('DELETE', '/api/family');
        expect(call('GET', '/api/family')).toBeUndefined();
        expect(call<Family>('POST', '/api/family', { name: 'Nouveau foyer' }).myRole).toBe('chef');
    });
});

describe('ressources communes de la démo (phase 6)', () => {
    beforeEach(() => {
        resetDemoDb();
    });

    it('crée un compte, un budget et un objectif communs, puis met un compte en commun', () => {
        expect(call<Family>('GET', '/api/family').permissions.canManageResources).toBe(true);
        const account = call<{ publicId: string; isFamily: boolean }>('POST', '/api/accounts', {
            name: 'Commun',
            type: 'courant',
            initialBalance: 100,
            family: true
        });
        expect(account.isFamily).toBe(true);
        expect(
            call<{ isFamily: boolean }>('POST', '/api/budgets', {
                name: 'Ménage',
                limitAmount: 600,
                periode: 'mensuel',
                startDate: '2026-12-01',
                family: true
            }).isFamily
        ).toBe(true);
        expect(
            call<{ isFamily: boolean }>('POST', '/api/savings-goals', { name: 'Voiture', targetAmount: 5000, family: true }).isFamily
        ).toBe(true);

        const personal = demoDb().accounts.find((a) => !a.isPrimary && !a.isFamily && a.isActive)!;
        expect(call<{ isFamily: boolean }>('POST', `/api/accounts/${personal.publicId}/family`).isFamily).toBe(true);
        expect(statusOf(() => call('POST', `/api/accounts/${personal.publicId}/family`))).toBe(400);
        const primary = demoDb().accounts.find((a) => a.isPrimary)!;
        expect(statusOf(() => call('POST', `/api/accounts/${primary.publicId}/family`))).toBe(400);
    });

    it('budget commun : dépenses des comptes communs seulement ; les budgets personnels les ignorent', () => {
        const today = new Date();
        const ymd = (day: number) =>
            `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const joint = call<{ publicId: string; familyCanManage: boolean }>('POST', '/api/accounts', {
            name: 'Commun',
            type: 'courant',
            initialBalance: 0,
            family: true
        });
        expect(joint.familyCanManage).toBe(true);
        const shared = call<{ publicId: string }>('POST', '/api/budgets', {
            name: 'Ménage',
            limitAmount: 600,
            periode: 'mensuel',
            startDate: ymd(1),
            family: true
        });
        const personal = call<{ publicId: string }>('POST', '/api/budgets', {
            name: 'Divers',
            limitAmount: 600,
            periode: 'mensuel',
            startDate: ymd(1)
        });
        const spent = (id: string) =>
            call<{ items: { publicId: string; spentAmount: number }[] }>('GET', '/api/budgets').items.find((b) => b.publicId === id)!
                .spentAmount;
        const personalBefore = spent(personal.publicId);

        call('POST', '/api/transactions', {
            type: 'depense',
            accountPublicId: joint.publicId,
            label: 'Courses',
            amount: 75,
            operationDate: ymd(today.getDate())
        });

        expect(spent(shared.publicId)).toBe(75);
        expect(spent(personal.publicId)).toBe(personalBefore);
    });

    it('une opération modifiée garde le plan de son compte source', () => {
        const joint = call<{ publicId: string }>('POST', '/api/accounts', {
            name: 'Commun',
            type: 'courant',
            initialBalance: 0,
            family: true
        });
        const own = demoDb().accounts.find((item) => item.isPrimary)!;
        const shared = call<{ publicId: string }>('POST', '/api/categories', { name: 'Équilibre', type: 'mixte', family: true });
        const mine = call<{ publicId: string }>('POST', '/api/categories', { name: 'Ma part', type: 'mixte' });
        const move = (type: string, accountPublicId: string, counterpartyAccountPublicId?: string) =>
            call<Transaction>('POST', '/api/transactions', {
                type,
                accountPublicId,
                counterpartyAccountPublicId,
                label: 'Complément',
                amount: 50,
                operationDate: '2026-07-01'
            });
        const file = (tx: Transaction, categoryPublicId: string) =>
            call<Transaction>('PUT', `/api/transactions/${tx.publicId}`, { ...tx, categoryPublicId }).categoryPublicId;

        const sent = move('transfert', own.publicId, joint.publicId);
        expect(file(sent, mine.publicId)).toBe(mine.publicId);
        expect(statusOf(() => file(sent, shared.publicId))).toBe(400);

        const spent = move('depense', joint.publicId);
        expect(file(spent, shared.publicId)).toBe(shared.publicId);
        expect(statusOf(() => file(spent, mine.publicId))).toBe(400);
        expect(demoDb().transactions.find((item) => item.publicId === spent.publicId)?.categoryPublicId).toBe(shared.publicId);
    });

    it('sans foyer : rien n’est marqué commun et la mise en commun est refusée', () => {
        demoDb().family = null;
        expect(
            call<{ isFamily: boolean }>('POST', '/api/accounts', { name: 'Seul', type: 'courant', initialBalance: 0, family: true })
                .isFamily
        ).toBe(false);
        const personal = demoDb().accounts.find((a) => !a.isPrimary && a.isActive)!;
        expect(statusOf(() => call('POST', `/api/accounts/${personal.publicId}/family`))).toBe(400);
        expect(call<{ household: unknown }>('GET', '/api/net-worth').household).toBeNull();
        expect(statusOf(() => call('GET', '/api/net-worth?scope=foyer'))).toBe(404);
    });

    it('le patrimoine personnel exclut le compte du foyer, que le bloc foyer reprend', () => {
        call('POST', '/api/accounts', { name: 'Commun', type: 'courant', initialBalance: 1000, family: true });
        const worth = call<{ totalAccounts: number; household: { totalAccounts: number; netWorth: number } | null }>(
            'GET',
            '/api/net-worth'
        );
        const personal = call<{ totalAccounts: number }>('GET', '/api/net-worth?scope=personnel');
        expect(worth.household?.totalAccounts).toBe(1000);
        expect(personal.totalAccounts).toBe(worth.totalAccounts);
        expect(worth.totalAccounts).not.toBe(worth.household?.totalAccounts);
    });

    it('une dette envers un membre qui n’est pas un ami est acceptée', () => {
        demoDb().family?.members.push({
            memberPublicId: 'FAMMNEW',
            userPublicId: 'FRDNEW1',
            role: 'membre',
            status: 'active',
            joinedVia: 'code',
            joinedAt: '2026-04-01',
            invitedById: null,
            invitedAt: null
        });
        const debt = call<{ counterpart: { publicId: string } }>('POST', '/api/shared-debts', {
            debtorUserPublicId: 'FRDNEW1',
            label: 'Courses',
            amount: 40
        });
        expect(debt.counterpart.publicId).toBe('FRDNEW1');
    });
});
