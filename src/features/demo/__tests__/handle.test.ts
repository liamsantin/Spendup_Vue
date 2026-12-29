import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleDemoRequest } from '@/features/demo/handle';
import { demoDb, resetDemoDb } from '@/features/demo/db';
import { DEMO_REFERENCE_TODAY } from '@/features/demo/sliding';

describe('handleDemoRequest', () => {
    beforeEach(() => {
        // le jour du jeu d'exemple : la période d'un budget est celle d'aujourd'hui
        vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${DEMO_REFERENCE_TODAY}T12:00:00`) });
        resetDemoDb();
    });
    afterEach(() => vi.useRealTimers());

    it('sert le foyer de démo et filtre les transactions du mois', () => {
        const accounts = handleDemoRequest('GET', '/api/accounts') as { items: { publicId: string }[] };
        expect(accounts.items.map((item) => item.publicId)).toEqual(['ACCCOUR', 'ACCSAVE', 'ACCCASH', 'ACCINV1', 'ACCEURO']);

        const november = handleDemoRequest('GET', '/api/transactions?from=2026-11-01&to=2026-11-30&page=1&pageSize=50') as {
            items: { label: string }[];
            totalCount: number;
        };
        expect(november.totalCount).toBe(10);
        expect(november.items.some((item) => item.label === 'Salaire octobre')).toBe(false);
    });

    it('renvoie une copie : un changement en mémoire ne modifie pas une réponse déjà affichée', () => {
        const before = handleDemoRequest('GET', '/api/categorization-rules') as { items: unknown[] };
        handleDemoRequest('POST', '/api/categorization-rules', { name: 'Migros', labelContains: 'migros' });
        const after = handleDemoRequest('GET', '/api/categorization-rules') as { items: unknown[] };
        expect(before.items).toHaveLength(0);
        expect(after.items).toHaveLength(1);
        expect(after.items).not.toBe(before.items);
    });

    it('filtre les transactions d’une récurrence, comme l’API', () => {
        const labels = (query: string) =>
            (handleDemoRequest('GET', `/api/transactions?page=1&pageSize=50&${query}`) as { items: { label: string }[] }).items.map(
                (item) => item.label
            );
        expect(labels('recurringExpensePublicId=REXLOYR')).toEqual(['Loyer', 'Loyer']);
        expect(labels('recurringIncomePublicId=RINSAL1')).toEqual(['Salaire novembre', 'Salaire octobre']);
        expect(labels('recurringExpensePublicId=REXNFL1')).toEqual([]);
    });

    it('n’écrit aucun échange daté après le jour de référence', () => {
        const future = demoDb().exchanges.filter((entry) => entry.createdAt.slice(0, 10) > DEMO_REFERENCE_TODAY);
        expect(future).toEqual([]);
        expect(demoDb().sharedDebts.every((debt) => (debt.declaredRepayment?.date ?? '') <= DEMO_REFERENCE_TODAY)).toBe(true);
    });

    it('crée une règle du foyer et réserve leur application à un compte', () => {
        expect(handleDemoRequest('GET', '/api/categorization-rules')).toEqual({ items: [], totalCount: 0 });
        const created = handleDemoRequest('POST', '/api/categorization-rules', {
            name: 'Migros',
            labelContains: 'migros',
            family: true
        }) as { name: string; isFamily: boolean };
        expect(created).toMatchObject({ name: 'Migros', isFamily: true });
        expect(() => handleDemoRequest('POST', '/api/categorization-rules/apply', { dryRun: true })).toThrow(/compte/);
    });

    it('réserve la ventilation d’une dépense à un vrai compte', () => {
        expect(() => handleDemoRequest('PUT', '/api/transactions/tx-1/split', { parts: [] })).toThrow(/compte/);
        expect(() => handleDemoRequest('DELETE', '/api/transactions/tx-1/split')).toThrow(/compte/);
    });

    it('filtre montant, moyen de paiement, objectif, budget et tri avant la pagination, comme l’API (C-F4)', () => {
        type Page = {
            items: {
                type: string;
                amount: number | null;
                categoryPublicId: string | null;
                savingsGoalPublicId: string | null;
                paymentMethodPublicId: string | null;
            }[];
            totalCount: number;
        };
        const list = (params: string) => handleDemoRequest('GET', `/api/transactions?page=1&pageSize=200&${params}`) as Page;
        const db = demoDb();

        const big = list('minAmount=100&sort=amountDesc');
        expect(big.totalCount).toBe(db.transactions.filter((tx) => tx.amount != null && Math.abs(tx.amount) >= 100).length);
        const amounts = big.items.map((item) => Math.abs(item.amount ?? 0));
        expect(amounts).toEqual([...amounts].sort((a, b) => b - a));

        const goal = list('savingsGoalPublicId=GOALVAC');
        expect(goal.totalCount).toBeGreaterThan(0);
        expect(goal.items.every((item) => item.savingsGoalPublicId === 'GOALVAC')).toBe(true);

        const method = db.transactions.find((tx) => tx.paymentMethodPublicId)?.paymentMethodPublicId;
        if (method) {
            const byMethod = list(`paymentMethodPublicId=${method}`);
            expect(byMethod.items.every((item) => item.paymentMethodPublicId === method)).toBe(true);
        }

        const budget = db.budgets.find((row) => !row.isFamily && row.categoryPublicId);
        expect(budget).toBeDefined();
        const inside = list(`budgetPublicId=${budget!.publicId}`);
        const outside = list(`budgetPublicId=${budget!.publicId}&budgetScope=out`);
        expect([...inside.items, ...outside.items].every((item) => item.type === 'depense')).toBe(true);
        const insideCategories = new Set(inside.items.map((item) => item.categoryPublicId));
        expect(outside.items.some((item) => insideCategories.has(item.categoryPublicId))).toBe(false);
        expect(() => list('budgetPublicId=inconnu')).toThrow('Budget introuvable.');
    });

    it('pose, écarte et réinitialise la nature fiscale d’une transaction', () => {
        const confirmed = handleDemoRequest('PUT', '/api/transactions/TXN0011/tax-nature', { taxNature: 'medicalExpense' }) as {
            taxNature: string | null;
            taxNatureStatus: string | null;
        };
        expect(confirmed).toMatchObject({ taxNature: 'medicalExpense', taxNatureStatus: 'confirmee' });

        const dismissed = handleDemoRequest('PUT', '/api/transactions/TXN0011/tax-nature', { taxNature: null, dismissed: true });
        expect(dismissed).toMatchObject({ taxNature: null, taxNatureStatus: 'ecartee' });

        const reset = handleDemoRequest('PUT', '/api/transactions/TXN0011/tax-nature', { taxNature: null });
        expect(reset).toMatchObject({ taxNature: null, taxNatureStatus: null });
    });

    it('crée une dépense et met à jour le solde et le budget', () => {
        const before = demoDb().accounts.find((item) => item.publicId === 'ACCCOUR')?.currentBalance ?? 0;
        const created = handleDemoRequest('POST', '/api/transactions', {
            type: 'depense',
            accountPublicId: 'ACCCOUR',
            label: 'Café',
            amount: 4.5,
            operationDate: '2026-11-14',
            categoryPublicId: 'CATFOOD'
        }) as { publicId: string; amount: number };

        expect(created.publicId).toHaveLength(7);
        expect(demoDb().accounts.find((item) => item.publicId === 'ACCCOUR')?.currentBalance).toBeCloseTo(before - 4.5);

        const budgets = handleDemoRequest('GET', '/api/budgets?isActive=true') as {
            items: { publicId: string; spentAmount: number }[];
        };
        // 35.53 : l'achat en euros de la démo, converti
        expect(budgets.items.find((item) => item.publicId === 'BDGFOOD')?.spentAmount).toBeCloseTo(86.4 + 35.53 + 4.5);
    });

    it('sert les tiers banque, le référentiel et un moyen de paiement', () => {
        const banks = handleDemoRequest('GET', '/api/tiers?isBank=true&page=1&pageSize=20') as { items: { name: string }[] };
        expect(banks.items.map((item) => item.name).sort()).toEqual(['PostFinance', 'Raiffeisen', 'UBS']);

        const registry = handleDemoRequest('GET', '/api/banks?q=vaudoise&page=1&pageSize=20') as { items: { iid: string }[] };
        expect(registry.items.map((item) => item.iid)).toEqual(['00788']);

        const created = handleDemoRequest('POST', '/api/payment-methods', {
            accountPublicId: 'ACCCOUR',
            type: 'cash',
            label: 'Espèces'
        }) as { label: string };
        expect(created.label).toBe('Espèces');
    });

    it('sert des tiers variés et les récurrences du foyer', () => {
        const tiers = handleDemoRequest('GET', '/api/tiers?page=1&pageSize=50') as { items: { nature: string; name: string }[] };
        expect(tiers.items.map((item) => item.nature)).toEqual(
            expect.arrayContaining(['person', 'organization', 'administration', 'company'])
        );
        expect(tiers.items.some((item) => item.name === 'Marie Dubois')).toBe(true);

        const expenses = handleDemoRequest('GET', '/api/recurring-expenses?page=1&pageSize=20') as { items: { name: string }[] };
        expect(expenses.items.map((item) => item.name)).toEqual(expect.arrayContaining(['Loyer', 'Assurance maladie', 'Abonnement CFF']));
        const incomes = handleDemoRequest('GET', '/api/recurring-incomes?page=1&pageSize=20') as {
            items: { name: string; tierPublicId: string | null }[];
        };
        expect(incomes.items.find((item) => item.name === 'Salaire')?.tierPublicId).toBe('TIEREMP');
    });

    it('liste des amis et en trouve d’autres dans la recherche', () => {
        const friends = handleDemoRequest('GET', '/api/friends?page=1&pageSize=20') as { items: { user: { firstName: string } }[] };
        expect(friends.items.map((item) => item.user.firstName).sort()).toEqual(['Adam', 'Chloé', 'Marc']);

        const incoming = handleDemoRequest('GET', '/api/friends/requests/incoming?page=1&pageSize=20') as { totalCount: number };
        expect(incoming.totalCount).toBe(2);

        const found = handleDemoRequest('GET', '/api/friends/search?q=lea&page=1&pageSize=20') as {
            items: { firstName: string; friendshipStatus: string | null }[];
        };
        expect(found.items.map((item) => item.firstName)).toEqual(['Léa']);
        expect(found.items[0]?.friendshipStatus).toBeNull();

        const known = handleDemoRequest('GET', '/api/friends/search?q=chlo&page=1&pageSize=20') as {
            items: { friendshipStatus: string | null }[];
        };
        expect(known.items[0]?.friendshipStatus).toBe('accepted');
    });

    it('accepte trois fichiers puis refuse le quatrième', () => {
        function upload(name: string) {
            const form = new FormData();
            form.append('file', new File(['%PDF-1.4'], name, { type: 'application/pdf' }));
            return handleDemoRequest('POST', '/api/files', form) as { publicId: string; nameOriginal: string };
        }

        const first = upload('loyer.pdf');
        upload('facture.pdf');
        upload('contrat.pdf');
        expect(first.nameOriginal).toBe('loyer.pdf');
        const usage = handleDemoRequest('GET', '/api/files/usage') as { fileCount: number; remainingBytes: number };
        expect(usage.fileCount).toBe(3);
        expect(usage.remainingBytes).toBe(0);
        expect(() => upload('trop.pdf')).toThrow(/quota/i);

        const content = handleDemoRequest('GET', `/api/files/${first.publicId}/content`);
        expect(content).toBeInstanceOf(Blob);
    });

    it('ouvre le patrimoine : dettes, placements et immobilier', () => {
        const debts = handleDemoRequest('GET', '/api/liabilities') as { items: { name: string }[] };
        expect(debts.items.map((item) => item.name)).toEqual(expect.arrayContaining(['Hypothèque Lausanne', 'Leasing Golf']));

        const positions = handleDemoRequest('GET', '/api/accounts/ACCINV1/positions') as { items: { instrument: { symbol: string } }[] };
        expect(positions.items.map((item) => item.instrument.symbol).sort()).toEqual(['CHSPI', 'NESN']);

        const units = handleDemoRequest('GET', '/api/assets/ASTFLAT/real-estate/units') as { items: { name: string }[] };
        expect(units.items.map((item) => item.name)).toEqual(['Appartement']);

        const loans = handleDemoRequest('GET', '/api/personal-loans') as { items: { counterpartName: string | null }[] };
        expect(loans.items[0]?.counterpartName).toBe('Marie Dubois');
    });

    it('crée un véhicule et enregistre un relevé', () => {
        const created = handleDemoRequest('POST', '/api/assets', {
            name: 'Vélo cargo',
            type: 'vehicule',
            estimatedValue: 2200,
            currency: 'CHF',
            vehicle: {
                brand: 'Riese',
                model: 'Load',
                vehicleType: 'velo',
                fuel: null,
                firstRegistrationYear: 2024,
                plate: null,
                currentMileage: 400
            }
        }) as { publicId: string; type: string; vehicle: { currentMileage: number | null } };

        expect(created.type).toBe('vehicule');
        handleDemoRequest('POST', `/api/assets/${created.publicId}/vehicle/mileages`, {
            statementDate: '2026-11-14',
            kilometrage: 860
        });
        const again = handleDemoRequest('GET', `/api/assets/${created.publicId}`) as {
            vehicle: { currentMileage: number | null };
            estimatedValue: number;
        };
        expect(again.vehicle.currentMileage).toBe(860);

        handleDemoRequest('POST', `/api/assets/${created.publicId}/valuations`, {
            valuationDate: '2026-11-14',
            value: 2000
        });
        const valued = handleDemoRequest('GET', `/api/assets/${created.publicId}`) as { estimatedValue: number };
        expect(valued.estimatedValue).toBe(2000);
    });
});
