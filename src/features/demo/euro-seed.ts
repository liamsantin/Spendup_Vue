import type { DemoDb } from '@/features/demo/db';
import { resolveDemoExchange } from '@/features/demo/exchange-rates';

/**
 * Compte en euros de Sacha : un change depuis le compte courant (frais compris) et une dépense en France voisine. Absent du
 * banc visuel, dont les références décrivent la démo sans lui.
 */
export function seedEuroAccount(db: DemoDb): void {
    const main = db.accounts.find((item) => item.publicId === 'ACCCOUR');
    const purchase = db.transactions.find((item) => item.publicId === 'TXN0003');
    const transfer = db.transactions.find((item) => item.publicId === 'TXN0006');
    if (!main || !purchase || !transfer) return;
    const euro = {
        ...main,
        publicId: 'ACCEURO',
        name: 'Compte en euros',
        currency: 'EUR' as const,
        initialBalance: 412.5,
        currentBalance: 412.5,
        iban: 'CH56 0483 5012 3456 7800 9',
        color: '#7C3AED',
        isPrimary: false
    };
    const exchange = resolveDemoExchange(main, euro, 205, { counterpartyAmount: 213.6, feeAmount: 5 });
    db.accounts.push(euro);
    db.transactions.push(
        {
            ...transfer,
            publicId: 'TXN0EU1',
            label: 'Change vers le compte en euros',
            amount: 205,
            exchange,
            operationDate: '2026-11-06',
            valueDate: '2026-11-06',
            createdAt: '2026-11-06T08:00:00.000Z',
            savingsGoalPublicId: null,
            movements: [
                { accountPublicId: 'ACCCOUR', amount: 205, sens: 'debit' },
                { accountPublicId: 'ACCEURO', amount: 213.6, sens: 'credit' }
            ]
        },
        {
            ...purchase,
            publicId: 'TXN0EU2',
            label: 'Marché d’Annecy',
            amount: 38.2,
            currency: 'EUR',
            operationDate: '2026-11-09',
            valueDate: '2026-11-09',
            createdAt: '2026-11-09T08:00:00.000Z',
            paymentMethodPublicId: null,
            categoryPublicId: 'CATMRKT',
            tierPublicId: null,
            tagPublicIds: [],
            movements: [{ accountPublicId: 'ACCEURO', amount: 38.2, sens: 'debit' }]
        }
    );
}
