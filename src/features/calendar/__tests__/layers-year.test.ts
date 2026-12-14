import { describe, expect, it } from 'vitest';
import { visibleLayersParam } from '@/features/calendar/layers';
import { demoYear } from '@/features/demo/calendar';

describe('vue Année : filtres de couches (phase 7)', () => {
    it('rien de masqué : toutes les couches ; sinon la liste des couches visibles', () => {
        expect(visibleLayersParam(['events', 'recurringExpense'], new Set())).toBeUndefined();
        expect(visibleLayersParam(['events', 'recurringExpense', 'tax'], new Set(['recurringExpense']))).toBe('events,tax');
        expect(visibleLayersParam(['events'], new Set(['events']))).toBe('');
    });

    it('démo : une couche vide ne garde aucun jour', () => {
        expect(demoYear(2026, '').days).toEqual([]);
        expect(demoYear(2026).days.length).toBeGreaterThanOrEqual(demoYear(2026, 'events').days.length);
    });
});
