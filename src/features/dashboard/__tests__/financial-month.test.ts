import { describe, expect, it } from 'vitest';
import {
    financialMonthOf,
    financialMonthRange,
    formatFinancialPeriod,
    normalizeStartDay,
    shiftMonthKey
} from '@/features/dashboard/financial-month';
import { monthToDateRanges } from '@/features/dashboard/format';
import { monthPageLocation, MONTH_PATH, parseMonthQuery } from '@/features/dashboard/month-page';

describe('mois financier', () => {
    it('S = 1 : le mois civil', () => {
        expect(financialMonthRange('2026-02', 1)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
        expect(financialMonthRange('2026-12', 1)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
        expect(financialMonthOf('2026-12-01', 1)).toBe('2026-12');
        expect(financialMonthOf('2026-12-31', 1)).toBe('2026-12');
    });

    it('S = 25 : du 25 au 24 du mois suivant ; avant le 25, le mois en cours est le précédent', () => {
        expect(financialMonthRange('2026-11', 25)).toEqual({ from: '2026-11-25', to: '2026-12-24' });
        expect(financialMonthRange('2026-12', 25)).toEqual({ from: '2026-12-25', to: '2027-01-24' });
        expect(financialMonthOf('2026-12-03', 25)).toBe('2026-11');
        expect(financialMonthOf('2026-12-24', 25)).toBe('2026-11');
        expect(financialMonthOf('2026-12-25', 25)).toBe('2026-12');
        expect(financialMonthOf('2027-01-10', 25)).toBe('2026-12');
    });

    it('jour de début hors bornes → mois civil ; décalage de mois', () => {
        expect(normalizeStartDay(29)).toBe(1);
        expect(normalizeStartDay(0)).toBe(1);
        expect(normalizeStartDay(28)).toBe(28);
        expect(shiftMonthKey('2026-01', -1)).toBe('2025-12');
        expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
    });

    it('libellé de période lisible', () => {
        expect(formatFinancialPeriod({ from: '2026-11-25', to: '2026-12-24' }, 'fr-CH')).toBe('25 nov. – 24 déc.');
        expect(formatFinancialPeriod({ from: '2026-11-25', to: '2026-12-24' }, 'fr-CH', true)).toBe('25 nov. – 24 déc. 2026');
        expect(formatFinancialPeriod({ from: '2026-12-25', to: '2027-01-24' }, 'fr-CH')).toBe('25 déc. 2026 – 24 janv. 2027');
    });
});

describe('tableau de bord : mois en cours jusqu’à aujourd’hui', () => {
    it('S = 1 : inchangé (du 1er au jour, même jour du mois précédent, borné)', () => {
        expect(monthToDateRanges('2026-10-10')).toEqual({
            current: { from: '2026-10-01', to: '2026-10-10' },
            previous: { from: '2026-09-01', to: '2026-09-10' }
        });
        expect(monthToDateRanges('2026-10-10', 1)).toEqual(monthToDateRanges('2026-10-10'));
        expect(monthToDateRanges('2026-03-31', 1).previous).toEqual({ from: '2026-02-01', to: '2026-02-28' });
        expect(monthToDateRanges('2026-01-15', 1).previous).toEqual({ from: '2025-12-01', to: '2025-12-15' });
    });

    it('S = 25 : période du 25 au jour, comparée au même nombre de jours de la période précédente', () => {
        expect(monthToDateRanges('2026-12-03', 25)).toEqual({
            current: { from: '2026-11-25', to: '2026-12-03' },
            previous: { from: '2026-10-25', to: '2026-11-02' }
        });
        expect(monthToDateRanges('2026-12-26', 25)).toEqual({
            current: { from: '2026-12-25', to: '2026-12-26' },
            previous: { from: '2026-11-25', to: '2026-11-26' }
        });
    });

    it('S = 28 : la comparaison reste dans la période précédente', () => {
        expect(monthToDateRanges('2026-03-27', 28).previous).toEqual({ from: '2026-01-28', to: '2026-02-24' });
        expect(monthToDateRanges('2026-04-27', 28).previous).toEqual({ from: '2026-02-28', to: '2026-03-27' });
    });
});

describe('vue Mois : mois en cours financier', () => {
    it('le mois par défaut et le lien sans paramètre suivent le mois financier donné', () => {
        expect(parseMonthQuery(undefined, '2026-11')).toBe('2026-11');
        expect(parseMonthQuery('2026-10', '2026-11')).toBe('2026-10');
        expect(monthPageLocation('2026-11', '2026-11')).toEqual({ path: MONTH_PATH, query: {} });
        expect(monthPageLocation('2026-12', '2026-11')).toEqual({ path: MONTH_PATH, query: { m: '2026-12' } });
    });
});
