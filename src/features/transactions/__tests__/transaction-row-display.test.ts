import { mount } from '@vue/test-utils';
import { defineComponent, h, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@/plugins/i18n';
import { createTestPinia } from '@/test/pinia';

vi.mock('@/utils/helpers/fetch-helpers', () => ({ fetchWrapper: { get: vi.fn().mockResolvedValue({ items: [] }) } }));

import { useAccountsStore } from '@/features/accounts/stores/accounts-store';
import type { Account } from '@/features/accounts/types';
import { signedTotalsByCurrency, useTransactionRowDisplay } from '@/features/transactions/composables/useTransactionRowDisplay';
import type { Transaction } from '@/features/transactions/types';

/** 105.00 CHF débités (dont 5.00 de frais), 107.45 EUR reçus. */
const exchange = {
    publicId: 'tx-1',
    type: 'transfert',
    source: 'manuelle',
    label: 'Vers le compte en euros',
    amount: 105,
    currency: 'CHF',
    operationDate: '2026-12-18',
    movements: [
        { accountPublicId: 'acc-chf', amount: 105, sens: 'debit' },
        { accountPublicId: 'acc-eur', amount: 107.45, sens: 'credit', pointed: true }
    ],
    exchange: { counterpartyAmount: 107.45, counterpartyCurrency: 'EUR', feeAmount: 5, rate: 1.0745 }
} as unknown as Transaction;

function display(transaction: Transaction, statementAccount: string | null = null) {
    let result!: ReturnType<typeof useTransactionRowDisplay>;
    const Row = defineComponent({
        setup() {
            result = useTransactionRowDisplay(ref(transaction), ref(statementAccount));
            return () => h('div');
        }
    });
    mount(Row, { global: { plugins: [i18n] } });
    return result;
}

describe('ligne d’un transfert entre devises', () => {
    beforeEach(() => {
        createTestPinia();
        useAccountsStore().accounts = [
            { publicId: 'acc-chf', name: 'Courant', currency: 'CHF' },
            { publicId: 'acc-eur', name: 'Compte euros', currency: 'EUR' }
        ] as Account[];
    });

    it('montre le montant débité, ce qui est arrivé et les frais', () => {
        const row = display(exchange);
        expect(row.accountLine.value).toBe('Courant → Compte euros');
        expect(row.amountDisplay.value.text).toContain('CHF');
        expect(row.exchangeLine.value).toMatch(/^reçu .*107.45.* · frais .*5.00/);
        expect(row.exchangeLine.value).toContain('EUR');
    });

    it('sur le relevé du compte crédité, le montant est dans sa devise', () => {
        const row = display(exchange, 'acc-eur');
        expect(row.amountDisplay.value.text).toMatch(/107.45.*EUR/);
        expect(row.exchangeLine.value).toMatch(/^débité .*105.00/);
        expect(row.isPointed.value).toBe(true);
        expect(display(exchange, 'acc-chf').isPointed.value).toBe(false);
    });

    it('ne dit rien du change quand un montant est masqué, ni pour un transfert ordinaire', () => {
        const hidden = { ...exchange, exchange: { ...exchange.exchange!, counterpartyAmount: null } };
        expect(display(hidden).exchangeLine.value).toBeNull();
        expect(display({ ...exchange, exchange: null }).exchangeLine.value).toBeNull();
    });
});

describe('transfert dont l’autre personne a effacé son compte', () => {
    beforeEach(() => {
        createTestPinia();
        useAccountsStore().accounts = [{ publicId: 'acc-eur', name: 'Compte euros', currency: 'EUR' }] as Account[];
    });

    it('nomme la jambe partie, d’un côté comme de l’autre', () => {
        const received = { ...exchange, exchange: null, movements: [exchange.movements[1]] };
        expect(display(received).accountLine.value).toBe('Compte supprimé → Compte euros');
        const sent = { ...exchange, exchange: null, movements: [{ accountPublicId: 'acc-eur', amount: 105, sens: 'debit' as const }] };
        expect(display(sent as unknown as Transaction).accountLine.value).toBe('Compte euros → Compte supprimé');
    });

    it('garde « Compte » pour un compte qui existe mais qu’on ne voit pas', () => {
        expect(display({ ...exchange, exchange: null }).accountLine.value).toBe('Compte → Compte euros');
    });
});

describe('totaux signés', () => {
    const expense = (amount: number | null, currency: string) =>
        ({ type: 'depense', amount, currency, movements: [] }) as unknown as Transaction;

    it('ne mélange pas les devises', () => {
        expect(signedTotalsByCurrency([expense(10, 'CHF'), expense(20, 'EUR'), expense(5, 'CHF'), expense(null, 'CHF')])).toEqual([
            ['CHF', -15],
            ['EUR', -20]
        ]);
        expect(signedTotalsByCurrency([exchange])).toEqual([]);
        expect(signedTotalsByCurrency([exchange], 'acc-eur')).toEqual([['EUR', 107.45]]);
    });
});
