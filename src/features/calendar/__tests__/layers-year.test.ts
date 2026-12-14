import { describe, expect, it } from 'vitest';
import { visibleLayersParam, yearLayersParam } from '@/features/calendar/layers';
import { demoYear } from '@/features/demo/calendar';

describe('vue Année : filtres de couches (phase 7)', () => {
    it('rien de masqué : toutes les couches ; sinon la liste des couches visibles', () => {
        expect(visibleLayersParam(['events', 'recurringExpense'], new Set())).toBeUndefined();
        expect(visibleLayersParam(['events', 'recurringExpense', 'tax'], new Set(['recurringExpense']))).toBe('events,tax');
        expect(visibleLayersParam(['events'], new Set(['events']))).toBe('');
    });

    it('montants prévus seulement (sans les transactions) ou réels seulement (transactions)', () => {
        const keys = ['events', 'recurringExpense', 'transactions'];
        expect(yearLayersParam(keys, new Set(), 'all')).toBeUndefined();
        expect(yearLayersParam(keys, new Set(), 'planned')).toBe('events,recurringExpense');
        expect(yearLayersParam(keys, new Set(), 'actual')).toBe('transactions');
        expect(yearLayersParam(keys, new Set(['transactions']), 'actual')).toBe('');
        expect(yearLayersParam(keys, new Set(['events']), 'planned')).toBe('recurringExpense');
    });

    it('démo : une couche vide ne garde aucun jour', () => {
        expect(demoYear(2026, '').days).toEqual([]);
        expect(demoYear(2026).days.length).toBeGreaterThanOrEqual(demoYear(2026, 'events').days.length);
    });
});
