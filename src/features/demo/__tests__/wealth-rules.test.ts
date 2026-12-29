import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Asset } from '@/features/assets/types';
import { demoDb, periodBounds, resetDemoDb } from '@/features/demo/db';
import { handleDemoRequest } from '@/features/demo/handle';
import type { Instrument, InvestmentOperation, PositionsResult } from '@/features/investments/types';
import type { Liability } from '@/features/liabilities/types';
import type { NetWorthOverview } from '@/features/net-worth/types';
import type { PersonalLoan } from '@/features/personal-loans/types';
import type { RealEstateCharge, RealEstateDocument, RealEstateRental, RealEstateUnit } from '@/features/real-estate/types';
import type { RecurringDue, RecurringDueList, RecurringExpense } from '@/features/recurring-payments/types';
import type { SavingsGoal } from '@/features/savings-goals/types';
import { AppError } from '@/utils/errors/app-error';

const call = <T>(method: string, url: string, body?: unknown) => handleDemoRequest(method, url, body) as T;

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 28, 12));
    resetDemoDb();
});
afterEach(() => vi.useRealTimers());

const LIABILITY = {
    name: 'Leasing vélo',
    type: 'leasing',
    initialAmount: 1000,
    remainingAmount: 1000,
    currency: 'CHF',
    interestRate: null,
    startDate: null,
    plannedEndDate: null,
    lenderTierPublicId: null,
    assetPublicId: null,
    residualValue: null,
    recurringExpensePublicId: null as string | null,
    amortizationPerDue: null as number | null
};

const createExpense = (extra: object = {}) =>
    call<RecurringExpense>('POST', '/api/recurring-expenses', {
        name: 'Mensualité',
        expenseType: 'leasing',
        frequency: 'mensuel',
        plannedAmount: 250,
        startDate: '2027-01-10',
        endDate: null,
        isActive: true,
        accountPublicId: 'ACCCOUR',
        paymentMethodPublicId: null,
        categoryPublicId: null,
        tierPublicId: null,
        notes: null,
        ...extra
    });

const pay = (id: string, index: number, body: object = {}) => {
    const due = call<RecurringDueList>('GET', `/api/recurring-expenses/${id}/dues?pageSize=50`).items[index];
    return call<RecurringDue>('POST', `/api/recurring-expenses/${id}/dues/${due.publicId}/confirm`, body);
};

describe('passifs de la démo : même restant dû que l’API', () => {
    const show = (id: string) => call<Liability>('GET', `/api/liabilities/${id}`);

    it('les échéances payées depuis la saisie réduisent le restant, jusqu’à le solder', () => {
        const expense = createExpense();
        const created = call<Liability>('POST', '/api/liabilities', { ...LIABILITY, recurringExpensePublicId: expense.publicId });
        expect(created).toMatchObject({ remainingAmount: 1000, recurringExpenseName: 'Mensualité', lenderTierName: null });
        pay(expense.publicId, 0, { amount: 600 });
        // payée avant la saisie du restant : déjà comprise
        pay(expense.publicId, 1, { paymentDate: '2026-12-01' });
        expect(show(created.publicId)).toMatchObject({ remainingAmount: 400, repaidAmount: 600, status: 'active' });

        const last = pay(expense.publicId, 2, { amount: 400 });
        expect(show(created.publicId)).toMatchObject({ remainingAmount: 0, status: 'rembourse' });
        call('DELETE', `/api/transactions/${last.transactionPublicId}`);
        expect(show(created.publicId)).toMatchObject({ remainingAmount: 400, status: 'active' });
    });

    it('ce qui est saisi est ce qui s’affiche, et renommer ne change rien', () => {
        const expense = createExpense();
        pay(expense.publicId, 0);
        const body = { ...LIABILITY, recurringExpensePublicId: expense.publicId, remainingAmount: 800 };
        const { publicId } = call<Liability>('POST', '/api/liabilities', body);
        expect(show(publicId).remainingAmount).toBe(800);
        pay(expense.publicId, 1);
        expect(show(publicId).remainingAmount).toBe(550);
        expect(call<Liability>('PUT', `/api/liabilities/${publicId}`, { ...body, name: 'Vélo', remainingAmount: 550 })).toMatchObject({
            name: 'Vélo',
            remainingAmount: 550
        });
        expect(show(publicId).remainingAmount).toBe(550);
        expect(call<Liability>('POST', `/api/liabilities/${publicId}/remaining-amount`, { remainingAmount: 700 }).remainingAmount).toBe(
            700
        );
        expect(show(publicId).remainingAmount).toBe(700);
        // charge supprimée : le restant reste acquis
        call('DELETE', `/api/recurring-expenses/${expense.publicId}`);
        expect(show(publicId)).toMatchObject({ remainingAmount: 700, recurringExpensePublicId: null, recurringExpenseName: null });
    });

    it('prêteur retiré, réactivation, charge d’une autre devise ou déjà liée', () => {
        const mortgage = show('LIAHYPO');
        const edited = call<Liability>('PUT', '/api/liabilities/LIAHYPO', { ...mortgage, lenderTierPublicId: null, status: 'annule' });
        expect(edited).toMatchObject({ lenderTierName: null, status: 'annule' });
        expect(call<Liability>('PUT', '/api/liabilities/LIAHYPO', { ...mortgage, status: null }).status).toBe('active');

        const euro = createExpense({ accountPublicId: demoDb().accounts.find((item) => item.currency === 'EUR')!.publicId });
        expect(() => call('POST', '/api/liabilities', { ...LIABILITY, recurringExpensePublicId: euro.publicId })).toThrow(
            'Cette charge est payée en EUR : elle ne peut pas rembourser un passif en CHF.'
        );
        const expense = createExpense();
        call('POST', '/api/liabilities', { ...LIABILITY, recurringExpensePublicId: expense.publicId });
        expect(() => call('POST', '/api/liabilities', { ...LIABILITY, recurringExpensePublicId: expense.publicId })).toThrow(AppError);
    });

    it('un prêt entre personnes : notes et date de début vidées, réactivation', () => {
        const loan = call<PersonalLoan>('GET', '/api/personal-loans/LOANMAR');
        const put = (extra: object) => call<PersonalLoan>('PUT', '/api/personal-loans/LOANMAR', { ...loan, ...extra });
        put({ notes: 'Vacances' });
        expect(put({ notes: null, startDate: null, status: 'annule' })).toMatchObject({ notes: null, startDate: null, status: 'annule' });
        expect(put({ status: null }).status).toBe('active');
    });
});

describe('placements de la démo', () => {
    const operate = (instrumentPublicId: string, extra: object) =>
        call<InvestmentOperation>('POST', '/api/accounts/ACCINV1/operations', {
            instrumentPublicId,
            type: 'achat',
            operationDate: '2026-12-10',
            quantity: 1,
            unitPrice: 10,
            totalAmount: null,
            notes: null,
            ...extra
        });
    const instrument = (symbol: string, currency = 'CHF') =>
        call<Instrument>('POST', '/api/instruments', { symbol, name: symbol, type: 'action', currency }).publicId;
    const positions = () => call<PositionsResult>('GET', '/api/accounts/ACCINV1/positions');

    it('garde huit décimales au prix de revient, et n’additionne pas deux devises', () => {
        const id = instrument('TIERS');
        operate(id, { quantity: 3, unitPrice: 0.12345678 });
        operate(id, { quantity: 4, unitPrice: 0.5 });
        const mine = positions();
        expect(mine.items.find((item) => item.instrument.publicId === id)?.averagePrice).toBe(0.33862433);
        expect(mine).toMatchObject({ mixedCurrencies: false, totalCostBasis: 3552.37 });
        operate(instrument('DOLL', 'USD'), {});
        expect(positions()).toMatchObject({
            mixedCurrencies: true,
            totalCostBasis: null,
            totalMarketValue: null,
            totalUnrealizedGain: null
        });
    });

    it('rejoue un même jour dans l’ordre de saisie, et refuse de vendre plus que détenu', () => {
        const id = instrument('JOUR');
        operate(id, { quantity: 5 });
        const sale = operate(id, { type: 'vente', quantity: 5, unitPrice: 12 });
        expect(positions().items.some((item) => item.instrument.publicId === id)).toBe(false);
        expect(() => operate(id, { type: 'vente', quantity: 1 })).toThrow(
            'Quantité insuffisante au 10.12.2026 : la position passerait en négatif.'
        );
        expect(() =>
            call('PUT', `/api/accounts/ACCINV1/operations/${sale.publicId}`, {
                instrumentPublicId: id,
                type: 'vente',
                operationDate: '2026-12-10',
                quantity: 6,
                unitPrice: 12
            })
        ).toThrow(AppError);
        expect(call<InvestmentOperation>('GET', `/api/accounts/ACCINV1/operations/${sale.publicId}`).quantity).toBe(5);
    });
});

describe('patrimoine net, objectifs et budgets de la démo', () => {
    it('C8 : compte tous les types de comptes, les prêts et les dettes partagées', () => {
        const worth = () => call<NetWorthOverview>('GET', '/api/net-worth');
        const { accountsByType, assetsByType, totalAccounts, totalAssets, friendsBalance } = worth();
        expect(accountsByType.find((row) => row.type === 'investissement')?.total).toBe(3940);
        expect(accountsByType.reduce((sum, row) => sum + row.total, 0)).toBeCloseTo(totalAccounts, 2);
        expect(assetsByType).toContainEqual({ type: 'pretAccorde', count: 1, total: 200 });
        expect(assetsByType).toContainEqual({ type: 'dettePartagee', count: 1, total: 45 });
        expect(friendsBalance).toEqual({ receivable: 245, payable: 0 });
        call('POST', '/api/personal-loans', { direction: 'emprunt', counterpartTierPublicId: 'TIERMAR', initialAmount: 300 });
        expect(worth().liabilitiesByType).toContainEqual({ type: 'emprunt', count: 1, total: 300 });
        // l'épargne adossée à un compte est déjà dans le compte
        const savings = { accountPublicId: 'ACCSAVE', interestRate: null };
        call('POST', '/api/assets', { name: 'Livret', type: 'compteEpargne', estimatedValue: 0, savingsAccount: savings });
        expect(worth().totalAssets).toBe(totalAssets);
    });

    it('C9 : un objectif créé à sa cible est atteint, et l’abandon s’annule', () => {
        const goal = { name: 'Vélo', targetAmount: 500, openingAmount: 500, targetDate: null, accountPublicId: null, currency: 'CHF' };
        const created = call<SavingsGoal>('POST', '/api/savings-goals', goal);
        expect(created.status).toBe('atteint');
        const put = (body: object) => call<SavingsGoal>('PUT', `/api/savings-goals/${created.publicId}`, { ...goal, ...body });
        expect(put({ status: 'abandonne' }).status).toBe('abandonne');
        expect(put({ status: null, targetAmount: 900 }).status).toBe('active');
    });

    it('C10 : la période d’un budget est celle d’aujourd’hui, jusqu’à la fin du budget', () => {
        expect(periodBounds('mensuel', '2026-01-28', null, '2026-12-28')).toEqual({ periodStart: '2026-12-28', periodEnd: '2027-01-27' });
        expect(periodBounds('mensuel', '2026-01-31', null, '2026-02-28')).toEqual({ periodStart: '2026-02-28', periodEnd: '2026-03-30' });
        expect(periodBounds('hebdomadaire', '2026-12-01', null, '2026-12-28')).toEqual({
            periodStart: '2026-12-22',
            periodEnd: '2026-12-28'
        });
        expect(periodBounds('trimestriel', '2026-01-01', '2026-05-15', '2026-12-28')).toEqual({
            periodStart: '2026-04-01',
            periodEnd: '2026-05-15'
        });
        expect(periodBounds('annuel', '2027-02-01', null, '2026-12-28')).toEqual({ periodStart: '2027-02-01', periodEnd: '2028-01-31' });
        const budget = {
            name: 'Loisirs',
            limitAmount: 100,
            periode: 'mensuel',
            startDate: '2026-10-15',
            endDate: null,
            categoryPublicId: null
        };
        expect(call('POST', '/api/budgets', budget)).toMatchObject({
            periodStart: '2026-12-15',
            periodEnd: '2027-01-14',
            isCurrent: true
        });
    });
});

it('P11 : la recherche ne montre pas le solde d’un compte', () => {
    const { groups } = call<{ groups: { type: string; items: { title: string; amount: number | null }[] }[] }>(
        'GET',
        '/api/search?q=courant'
    );
    const accounts = groups.find((group) => group.type === 'accounts')!.items;
    expect(accounts.length).toBeGreaterThan(0);
    expect(accounts.every((item) => item.amount === null)).toBe(true);
});

describe('biens de la démo (E7, E9)', () => {
    const url = (rest: string) => `/api/assets/ASTFLAT/real-estate/${rest}`;
    const flat = () => call<Asset & { canManage: boolean }>('GET', '/api/assets/ASTFLAT');

    it('E7 : `canManage` dit si le bien se modifie', () => {
        expect(flat().canManage).toBe(true);
        const items = call<{ items: { canManage: boolean }[] }>('GET', '/api/assets').items;
        expect(items.every((item) => item.canManage === true)).toBe(true);
        demoDb().assets.find((item) => item.publicId === 'ASTFLAT')!.isFamily = true;
        demoDb().family = null;
        expect(flat().canManage).toBe(false);
    });

    it('E9 : la synthèse du bien se calcule depuis ses lignes', () => {
        const summary = () => flat().realEstate!.summary!;
        expect(summary()).toMatchObject({ monthlyCharges: 280, maintenanceTotal: 2400, unitsCount: 1, rentalsCount: 0, isRented: false });

        const charge = { name: 'Impôt foncier', chargeType: 'taxeFonciere', amount: 1200, periodicity: 'annuel', tierPublicId: 'TIERIMP' };
        const created = call<RealEstateCharge>('POST', url('charges'), { ...charge, startDate: null, endDate: null });
        expect(created).toMatchObject({ monthlyEquivalent: 100, isCurrent: true, tierName: 'Administration cantonale des impôts' });
        expect(summary().monthlyCharges).toBe(380);
        const ended = call<RealEstateCharge>('PUT', url(`charges/${created.publicId}`), {
            ...charge,
            periodicity: 'trimestriel',
            tierPublicId: null,
            startDate: null,
            endDate: '2026-11-30'
        });
        expect(ended).toMatchObject({ monthlyEquivalent: 400, isCurrent: false, tierName: null, createdAt: created.createdAt });
        expect(summary().monthlyCharges).toBe(280);
    });

    it('E9 : baux et documents sont gardés, avec leurs champs calculés', () => {
        const lease = {
            tenantTierPublicId: 'TIERMAR',
            unitPublicId: 'UNIT001',
            startDate: '2026-06-01',
            endDate: null,
            monthlyRent: 1500,
            monthlyCharges: 150,
            deposit: null,
            recurringIncomePublicId: null,
            notes: null
        };
        const rental = call<RealEstateRental>('POST', url('rentals'), lease);
        expect(rental).toMatchObject({ tenantName: 'Marie Dubois', status: 'active', storedStatus: 'active', currency: 'CHF' });
        expect(call<RealEstateUnit>('GET', url('units/UNIT001')).isOccupied).toBe(true);
        expect(flat().realEstate!.summary).toMatchObject({
            isRented: true,
            monthlyRent: 1500,
            monthlyRentalCharges: 150,
            activeRentalsCount: 1
        });
        expect(call<RealEstateRental>('PUT', url(`rentals/${rental.publicId}`), { ...lease, status: 'terminee' })).toMatchObject({
            status: 'terminee',
            endDate: '2026-12-28'
        });
        expect(call<{ totalCount: number }>('GET', `${url('rentals')}?status=active`).totalCount).toBe(0);

        demoDb().files.push({ publicId: 'FILBAIL', nameOriginal: 'bail.pdf', sizeBytes: 10, mimeType: 'application/pdf' } as never);
        const document = call<RealEstateDocument>('POST', url('documents'), {
            filePublicId: 'FILBAIL',
            documentType: 'contratBail',
            name: null
        });
        expect(document).toMatchObject({ name: 'bail.pdf', file: { publicId: 'FILBAIL', nameOriginal: 'bail.pdf' } });
        call('PUT', url(`documents/${document.publicId}`), { name: 'Bail', documentType: 'contratBail', documentDate: null });
        expect(call<{ items: RealEstateDocument[] }>('GET', url('documents')).items).toMatchObject([
            { name: 'Bail', file: { publicId: 'FILBAIL' } }
        ]);
        call('DELETE', url(`documents/${document.publicId}`));
        expect(flat().realEstate!.summary!.documentsCount).toBe(0);
    });
});
