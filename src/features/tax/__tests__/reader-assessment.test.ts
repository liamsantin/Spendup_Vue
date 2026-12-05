import { describe, expect, it } from 'vitest';
import { findDate, parseSwissAmount, readAssessmentPages } from '@/features/tax/reader/assessment';
import type { PageTokens, Token } from '@/features/tax/reader/types';

/** Page fictive : chaque ligne est une suite de morceaux [texte, x] à la même hauteur. */
function page(lines: [string, number][][]): PageTokens[] {
    const tokens: Token[] = lines.flatMap((line, index) => line.map(([text, x]) => ({ text, x, w: text.length * 5, y: 800 - index * 20 })));
    return [{ page: 1, tokens }];
}

describe('parseSwissAmount', () => {
    it.each([
        ["1'234.50", 1234.5],
        ['1’234.50', 1234.5],
        ['1234.–', 1234],
        ['1 234,50', 1234.5],
        ['-120.00', -120],
        ['120.00-', -120],
        ["CHF 5'000.00", 5000],
        ['abc', null],
        ['12.345.6', null]
    ])('%s → %s', (raw, expected) => {
        expect(parseSwissAmount(raw)).toBe(expected);
    });
});

describe('findDate', () => {
    it('lit les dates chiffrées et en toutes lettres (fr, de, it)', () => {
        expect(findDate('delemont, le 12.03.2026')).toBe('2026-03-12');
        expect(findDate('le 1er avril 2026')).toBe('2026-04-01');
        expect(findDate('bern, 12. marz 2026')).toBe('2026-03-12');
        expect(findDate('bellinzona, 3 giugno 2026')).toBe('2026-06-03');
        expect(findDate('31.02.2026')).toBeNull();
    });
});

describe('readAssessmentPages', () => {
    it('lit une décision cantonale en français et vérifie le solde', () => {
        const read = readAssessmentPages(
            page([
                [['Impôts cantonaux et communaux', 40]],
                [
                    ['Décision de taxation', 40],
                    ['Période fiscale 2025', 300]
                ],
                [['Delémont, le 12 mars 2026', 40]],
                [
                    ['Revenu imposable', 40],
                    ["54'300", 480]
                ],
                [
                    ['Fortune imposable', 40],
                    ["120'000", 480]
                ],
                [
                    ['Impôt total', 40],
                    ["8'450.40", 480]
                ],
                [
                    ['Intérêts moratoires', 40],
                    ['12.30', 480]
                ],
                [
                    ['Acomptes versés', 40],
                    ["8'000.00", 480]
                ],
                [
                    ['Solde à payer', 40],
                    ['462.70', 480]
                ],
                [['Payable jusqu’au 11.04.2026', 40]],
                [['Vous pouvez faire une réclamation dans les 30 jours.', 40]]
            ])
        );
        expect(read).toEqual({
            competence: 'cantonal',
            kind: 'assessment',
            year: 2025,
            issuedAt: '2026-03-12',
            paymentDueDate: '2026-04-11',
            amounts: {
                taxableIncome: 54300,
                taxableWealth: 120000,
                totalTax: 8450.4,
                interest: 12.3,
                installmentsPaid: 8000,
                balance: 462.7
            },
            ambiguous: [],
            check: 'ok'
        });
    });

    it('lit un décompte IFD en allemand avec un solde en faveur de la personne', () => {
        const read = readAssessmentPages(
            page([
                [['Direkte Bundessteuer', 40]],
                [
                    ['Schlussabrechnung', 40],
                    ['Steuerperiode 2025', 300]
                ],
                [['Datum: 05.05.2026', 40]],
                [
                    ['Steuerbetrag', 40],
                    ['1’200.00', 480]
                ],
                [
                    ['Vergütungszins', 40],
                    ['4.20', 480]
                ],
                [
                    ['Vorauszahlungen', 40],
                    ['1’500.00', 480]
                ],
                [
                    ['Guthaben zu Ihren Gunsten', 40],
                    ['304.20', 480]
                ]
            ])
        );
        expect(read?.competence).toBe('federal');
        expect(read?.kind).toBe('finalStatement');
        expect(read?.issuedAt).toBe('2026-05-05');
        expect(read?.amounts).toEqual({ totalTax: 1200, interest: -4.2, installmentsPaid: 1500, balance: -304.2 });
        expect(read?.check).toBe('ok');
    });

    it('lit une décision en italien et signale un solde incohérent', () => {
        const read = readAssessmentPages(
            page([
                [
                    ['Imposta cantonale', 40],
                    ['Decisione di tassazione', 300]
                ],
                [
                    ['Reddito imponibile', 40],
                    ["70'000", 480]
                ],
                [
                    ['Imposta totale', 40],
                    ["9'000.00", 480]
                ],
                [
                    ['Acconti versati', 40],
                    ["8'000.00", 480]
                ],
                [
                    ['Saldo', 40],
                    ["2'000.00", 480]
                ]
            ])
        );
        expect(read?.competence).toBe('cantonal');
        expect(read?.kind).toBe('assessment');
        expect(read?.amounts.taxableIncome).toBe(70000);
        expect(read?.check).toBe('mismatch');
    });

    it('garde le premier montant et signale un champ lu deux fois avec des valeurs différentes', () => {
        const read = readAssessmentPages(
            page([
                [['Décision de taxation', 40]],
                [
                    ['Revenu imposable', 40],
                    ["50'000", 480]
                ],
                [
                    ['Revenu imposable', 40],
                    ["52'000", 480]
                ]
            ])
        );
        expect(read?.amounts.taxableIncome).toBe(50000);
        expect(read?.ambiguous).toEqual(['taxableIncome']);
        expect(read?.check).toBe('missing');
    });

    it("n'attribue pas un intérêt sur acomptes aux acomptes, ni une année à un montant", () => {
        const read = readAssessmentPages(
            page([
                [['Bordereau', 40]],
                [
                    ['Intérêt rémunératoire sur acomptes', 40],
                    ['15.00', 480]
                ],
                [['Revenu imposable 2025', 40]]
            ])
        );
        expect(read?.amounts).toEqual({ interest: -15 });
    });

    it('renvoie null pour un document sans rapport', () => {
        expect(
            readAssessmentPages(
                page([
                    [
                        ['Facture', 40],
                        ['120.00', 480]
                    ]
                ])
            )
        ).toBeNull();
    });
});
