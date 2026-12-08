import { describe, expect, it } from 'vitest';
import {
    emptyToNull,
    formatAccountBalance,
    formatAccountNumberLine,
    formatSnapshotDate,
    isAccountFieldHidden,
    isBalanceHidden,
    isValidAccountColor,
    isValidIbanFormat,
    normalizeAccountColor,
    parseAccountAmount,
    snapshotBalanceDiff,
    resolveAccountBalanceDisplay,
    safeAccountColor,
    isLightAccountColor,
    todayYmd,
    ymdToSnapshotIso,
    snapshotIsoToYmd,
    snapshotAtForUpdate
} from '@/features/accounts/format';

describe('snapshot date helpers', () => {
    it('ymdToSnapshotIso utilise l’heure actuelle pour aujourd’hui (local)', () => {
        const now = new Date(2026, 7, 26, 14, 30, 15, 123);
        const iso = ymdToSnapshotIso('2026-08-26', now);
        expect(iso).toBe(now.toISOString());
        expect(iso.endsWith('Z')).toBe(true);
    });

    it('ymdToSnapshotIso utilise midi UTC pour un jour passé', () => {
        const now = new Date(2026, 7, 26, 14, 30, 0);
        expect(ymdToSnapshotIso('2026-08-23', now)).toBe('2026-08-23T12:00:00.000Z');
        expect(ymdToSnapshotIso(' 2026-01-01 ', now)).toBe('2026-01-01T12:00:00.000Z');
    });

    it('ymdToSnapshotIso ne décale pas un jour passé vs minuit local → toISOString', () => {
        const now = new Date(2026, 7, 26, 14, 0, 0);
        const localMidnightIso = new Date(2026, 7, 23).toISOString();
        const fixed = ymdToSnapshotIso('2026-08-23', now);
        expect(fixed).toBe('2026-08-23T12:00:00.000Z');
        if (localMidnightIso.startsWith('2026-08-22')) {
            expect(fixed).not.toBe(localMidnightIso);
        }
    });

    it('ymdToSnapshotIso n’utilise jamais la fin de journée pour aujourd’hui', () => {
        const now = new Date(2026, 7, 26, 9, 0, 0);
        const iso = ymdToSnapshotIso(todayYmd(now), now);
        expect(iso).not.toMatch(/T23:59:59/);
        expect(iso).toBe(now.toISOString());
    });

    it('ymdToSnapshotIso clamp une date future à maintenant', () => {
        const now = new Date(2026, 7, 26, 14, 0, 0);
        expect(ymdToSnapshotIso('2026-08-30', now)).toBe(now.toISOString());
    });

    it('snapshotIsoToYmd lit le jour calendaire sans conversion locale', () => {
        expect(snapshotIsoToYmd('2026-08-18T09:00:00Z')).toBe('2026-08-18');
        expect(snapshotIsoToYmd('2026-08-18T00:00:00.000Z')).toBe('2026-08-18');
        expect(snapshotIsoToYmd(' 2026-01-02T12:00:00.000Z ')).toBe('2026-01-02');
    });

    it('snapshotAtForUpdate conserve l’heure si le jour n’a pas changé', () => {
        const now = new Date(2026, 8, 6, 19, 0, 0);
        expect(snapshotAtForUpdate('2026-08-18', '2026-08-18T09:00:00Z', now)).toBe('2026-08-18T09:00:00Z');
        expect(snapshotAtForUpdate('2026-08-10', '2026-08-18T09:00:00Z', now)).toBe('2026-08-10T12:00:00.000Z');
    });

    it('snapshotIsoToYmd rattache un relevé du jour à la date locale, même près de minuit', () => {
        const justAfterMidnight = new Date(2026, 7, 26, 0, 30, 0);
        expect(snapshotIsoToYmd(ymdToSnapshotIso('2026-08-26', justAfterMidnight))).toBe('2026-08-26');
        const lateEvening = new Date(2026, 7, 26, 23, 45, 0);
        expect(snapshotIsoToYmd(ymdToSnapshotIso('2026-08-26', lateEvening))).toBe('2026-08-26');
        expect(formatSnapshotDate(ymdToSnapshotIso('2026-08-26', justAfterMidnight), 'en-GB')).toMatch(/26/);
    });

    it('suit le fuseau des réglages plutôt que celui du navigateur', () => {
        // 23:30 UTC le 25 août = 26 août à Zurich, encore 25 août à New York.
        const now = new Date('2026-08-25T23:30:00.000Z');
        expect(ymdToSnapshotIso('2026-08-26', now, 'Europe/Zurich')).toBe(now.toISOString());
        expect(ymdToSnapshotIso('2026-08-26', now, 'America/New_York')).toBe(now.toISOString());
        expect(ymdToSnapshotIso('2026-08-25', now, 'Europe/Zurich')).toBe('2026-08-25T12:00:00.000Z');
        expect(ymdToSnapshotIso('2026-08-25', now, 'America/New_York')).toBe(now.toISOString());
        expect(snapshotIsoToYmd(now.toISOString(), now, 'Europe/Zurich')).toBe('2026-08-26');
        expect(snapshotIsoToYmd(now.toISOString(), now, 'America/New_York')).toBe('2026-08-25');
        expect(snapshotAtForUpdate('2026-08-26', now.toISOString(), now, 'Europe/Zurich')).toBe(now.toISOString());
        expect(formatSnapshotDate(now.toISOString(), 'en-GB', 'America/New_York')).toMatch(/25/);
    });

    it('todayYmd reflète la date locale fournie', () => {
        expect(todayYmd(new Date(2026, 7, 23, 23, 30))).toBe('2026-08-23');
    });

    it('formatSnapshotDate affiche le jour calendaire indépendamment du fuseau', () => {
        expect(formatSnapshotDate('2026-08-23T12:00:00.000Z', 'en-GB')).toMatch(/23/);
        expect(formatSnapshotDate('2026-08-23T00:00:00.000Z', 'en-GB')).toMatch(/23/);
        expect(formatSnapshotDate('2026-08-23', 'en-GB')).toMatch(/23/);
    });
});

describe('parseAccountAmount', () => {
    it('accepte 0 et les nombres finis (arrondi 2 décimales)', () => {
        expect(parseAccountAmount(0)).toBe(0);
        expect(parseAccountAmount('0')).toBe(0);
        expect(parseAccountAmount(-12.5)).toBe(-12.5);
        expect(parseAccountAmount('1,5')).toBe(1.5);
        expect(parseAccountAmount(' 42.10 ')).toBe(42.1);
        expect(parseAccountAmount(1.006)).toBe(1.01);
        expect(parseAccountAmount('1.999')).toBe(2);
    });

    it('refuse vide, NaN, Infinity et types / notations non décimales', () => {
        expect(parseAccountAmount('')).toBeNull();
        expect(parseAccountAmount('   ')).toBeNull();
        expect(parseAccountAmount(null)).toBeNull();
        expect(parseAccountAmount(undefined)).toBeNull();
        expect(parseAccountAmount('abc')).toBeNull();
        expect(parseAccountAmount(Number.NaN)).toBeNull();
        expect(parseAccountAmount(Number.POSITIVE_INFINITY)).toBeNull();
        expect(parseAccountAmount(Number('abc'))).toBeNull();
        expect(parseAccountAmount([])).toBeNull();
        expect(parseAccountAmount(true)).toBeNull();
        expect(parseAccountAmount(false)).toBeNull();
        expect(parseAccountAmount({ value: 1 })).toBeNull();
        expect(parseAccountAmount('0x10')).toBeNull();
        expect(parseAccountAmount('1e2')).toBeNull();
        expect(parseAccountAmount('1E3')).toBeNull();
        expect(parseAccountAmount('1.')).toBeNull();
        expect(parseAccountAmount('.5')).toBeNull();
    });

    it('refuse les montants hors plafond', () => {
        expect(parseAccountAmount(1_000_000_000_000)).toBe(1_000_000_000_000);
        expect(parseAccountAmount(1_000_000_000_000.01)).toBeNull();
        expect(parseAccountAmount(-1_000_000_000_001)).toBeNull();
    });
});

describe('emptyToNull (PUT owner — checklist §2)', () => {
    it('vide iban / accountNumber / color en null', () => {
        expect(emptyToNull('')).toBeNull();
        expect(emptyToNull('   ')).toBeNull();
        expect(emptyToNull(null)).toBeNull();
        expect(emptyToNull(undefined)).toBeNull();
        expect(emptyToNull('CH93…')).toBe('CH93…');
        expect(emptyToNull('  #4F46E5  ')).toBe('#4F46E5');
    });
});

describe('account color helpers', () => {
    it('accepte #RGB, #RRGGBB, #RRGGBBAA et refuse le reste', () => {
        expect(isValidAccountColor(null)).toBe(true);
        expect(isValidAccountColor('')).toBe(true);
        expect(isValidAccountColor('#FFF')).toBe(true);
        expect(isValidAccountColor('#4F46E5')).toBe(true);
        expect(isValidAccountColor('#4f46e5aa')).toBe(true);
        expect(isValidAccountColor('4F46E5')).toBe(false);
        expect(isValidAccountColor('#GG0000')).toBe(false);
        expect(isValidAccountColor('red')).toBe(false);
        expect(isValidAccountColor('#12345')).toBe(false);
    });

    it('normalise en majuscules avec #, ou null pour vider', () => {
        expect(normalizeAccountColor(null)).toBeNull();
        expect(normalizeAccountColor('')).toBeNull();
        expect(normalizeAccountColor('  #4f46e5  ')).toBe('#4F46E5');
        expect(normalizeAccountColor('#abc')).toBe('#ABC');
        expect(normalizeAccountColor('#4f46e5aa')).toBe('#4F46E5AA');
        expect(normalizeAccountColor('not-a-color')).toBeNull();
        expect(normalizeAccountColor('#GGHHII')).toBeNull();
    });

    it('safeAccountColor ignore les valeurs API invalides', () => {
        expect(safeAccountColor('#4F46E5')).toBe('#4F46E5');
        expect(safeAccountColor('red')).toBeNull();
        expect(safeAccountColor(null)).toBeNull();
        expect(safeAccountColor('')).toBeNull();
    });

    it('isLightAccountColor guide le contraste du texte avatar', () => {
        expect(isLightAccountColor(null)).toBe(true);
        expect(isLightAccountColor('#F59E0B')).toBe(true);
        expect(isLightAccountColor('#4F46E5')).toBe(false);
        expect(isLightAccountColor('#EF4444')).toBe(false);
    });
});

describe('formatAccountBalance', () => {
    it('affiche currentBalance / initialBalance avec la devise', () => {
        const formatted = formatAccountBalance(100, 'CHF', 'fr-CH');
        expect(formatted).toMatch(/100/);
        expect(formatted.toUpperCase()).toMatch(/CHF|FR\./);
    });
});

describe('hidden fields helpers', () => {
    it('masque dès que le champ est dans hiddenFields (même si valeur non-null)', () => {
        expect(isAccountFieldHidden({ hiddenFields: ['iban'] }, 'iban')).toBe(true);
        expect(isAccountFieldHidden({ hiddenFields: [] }, 'iban')).toBe(false);
        expect(isBalanceHidden({ hiddenFields: ['balance'] })).toBe(true);
        expect(resolveAccountBalanceDisplay(null, 'CHF', true)).toEqual({ text: '—', hidden: true });
        expect(resolveAccountBalanceDisplay(null, 'CHF', false)).toEqual({ text: '—', hidden: false });
        expect(resolveAccountBalanceDisplay(10, 'CHF', true)).toEqual({ text: '—', hidden: true });
        expect(resolveAccountBalanceDisplay(10, 'CHF', false).hidden).toBe(false);
        expect(resolveAccountBalanceDisplay(10, 'CHF', false).text).toMatch(/10/);
    });

    it('formatAccountNumberLine masque même si le numéro est présent', () => {
        const labels = {
            hidden: 'N° caché',
            visible: (n: string) => `N° ${n}`
        };
        expect(formatAccountNumberLine({ accountNumber: '42', hiddenFields: ['accountNumber'] }, labels)).toBe(' · N° caché');
        expect(formatAccountNumberLine({ accountNumber: '42', hiddenFields: [] }, labels)).toBe(' · N° 42');
        expect(formatAccountNumberLine({ accountNumber: null, hiddenFields: [] }, labels)).toBe('');
    });

    it('valide IBAN (longueur + checksum mod-97)', () => {
        expect(isValidIbanFormat('')).toBe(true);
        expect(isValidIbanFormat('CH93 0076 2011 6238 5295 7')).toBe(true);
        expect(isValidIbanFormat('ch9300762011623852957')).toBe(true);
        expect(isValidIbanFormat('GB82WEST12345698765432')).toBe(true);
        expect(isValidIbanFormat('CH9É0076')).toBe(false);
        expect(isValidIbanFormat('1234')).toBe(false);
        expect(isValidIbanFormat('CH00X')).toBe(false);
        expect(isValidIbanFormat('CH9300762011623852958')).toBe(false);
    });
});

describe('snapshotBalanceDiff', () => {
    it('compare le relevé au solde calculé à sa date, sinon au solde du jour', () => {
        expect(snapshotBalanceDiff({ balance: 900, computedBalance: 900 }, 850)).toBe(0);
        expect(snapshotBalanceDiff({ balance: 900, computedBalance: 910 }, 850)).toBe(10);
        expect(snapshotBalanceDiff({ balance: 900, computedBalance: null }, 850)).toBe(-50);
        expect(snapshotBalanceDiff({ balance: 900 }, null)).toBeNull();
        expect(snapshotBalanceDiff(null, 850)).toBeNull();
    });
});
