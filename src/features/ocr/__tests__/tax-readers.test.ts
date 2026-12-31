import { describe, expect, it } from 'vitest';
import manifest from './corpus/manifest.json';
import { readSalaryCertificateText } from '@/features/ocr/readers/salary-certificate';
import { readAttestationText } from '@/features/ocr/readers/tax-attestation';
import { salaryCertificateSuggestions } from '@/features/tax/salary-certificate';
import { attestationSuggestions } from '@/features/tax/attestation';

const chf = (value: number) => value.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, "'");
const LABELS: [string, string][] = [
    ['1.', 'Salaire / Rente'],
    ['2.1', 'Prestations salariales accessoires : pension et logement'],
    ['3.', 'Prestations non périodiques'],
    ['7.', 'Autres prestations'],
    ['8.', 'Salaire brut total / Rente'],
    ['9.', 'Cotisations AVS/AI/APG/AC/AANP'],
    ['10.1', 'Prévoyance professionnelle 2e pilier : cotisations ordinaires'],
    ['10.2', 'Prévoyance professionnelle 2e pilier : rachats'],
    ['11.', 'Salaire net'],
    ['13.1.1', 'Frais effectifs : voyage, repas, nuitées']
];
const LINES = [
    { code: 'income.employed', label: 'Salaire net', splitsCompetence: false },
    { code: 'deduction.pillar2BuyIn', label: 'Rachats LPP', splitsCompetence: true },
    { code: 'deduction.donations', label: 'Dons', splitsCompetence: false }
];

describe('certificat de salaire (phase 5)', () => {
    it('lit chaque case des certificats du corpus (texte) et recoupe le net', () => {
        for (const document of manifest.documents.filter((d) => d.kind === 'certificats-salaire')) {
            const expected = document.expected as { employer: string; boxes: Record<string, number> };
            const lines = [
                'Certificat de salaire',
                'Formulaire 11 — Année 2026',
                'Période du 01.01.2026 au 31.12.2026',
                ...LABELS.map(([box, label]) => {
                    const value = expected.boxes[box.replace(/\.$/, '')];
                    return `${box} ${label}${value ? ` ${chf(value)}` : ''}`;
                }),
                '15. Observations',
                `Employeur : ${expected.employer}, Rue Exemple 1, 2800 Delémont`
            ];
            const reading = readSalaryCertificateText(lines);
            expect(reading?.boxes, document.id).toEqual(expected.boxes);
            expect(reading).toMatchObject({ employer: expected.employer, year: 2026, netCheck: 'ok', fromOcr: false });
        }
    });

    it('signale un net qui ne recoupe pas, refuse un autre document', () => {
        const reading = readSalaryCertificateText([
            'Lohnausweis 2026',
            '8. Bruttolohn 80’000.00',
            '9. AHV 5’120.00',
            '11. Nettolohn 70’000.00'
        ]);
        expect(reading?.netCheck).toBe('mismatch');
        expect(readSalaryCertificateText(['Facture', '8. Article 12.00'])).toBeNull();
    });

    it('lit les francs entiers du formulaire 11, avec ou sans séparateur', () => {
        const lines = (format: (value: number) => string) => [
            'Certificat de salaire / Lohnausweis',
            'Formulaire 11, année 2026',
            'Employeur : Ingénierie Exemple Uri SA, 6460 Altdorf',
            `1. Salaire, sauf chiffres 2 à 7 ${format(88400)}`,
            `8. Salaire brut total ${format(88400)}`,
            `9. Cotisations AVS/AI/APG/AC/AANP ${format(6985)}`,
            `10.1 Prévoyance professionnelle 2e pilier : cotisations ordinaires ${format(6015)}`,
            '10.2 Prévoyance professionnelle 2e pilier : rachats',
            `11. Salaire net ${format(75400)}`,
            '13.1.1 Frais effectifs : voyage, repas, nuitées 640'
        ];
        const boxes = { '1': 88400, '8': 88400, '9': 6985, '10.1': 6015, '10.2': 0, '11': 75400, '13.1.1': 640 };
        const grouped = (separator: string) => (value: number) => String(value).replace(/\B(?=(\d{3})+$)/g, separator);
        for (const format of [grouped("'"), grouped('’'), grouped(''), (value: number) => `CHF ${grouped("'")(value)}`]) {
            const reading = readSalaryCertificateText(lines(format));
            expect(reading?.boxes).toEqual(boxes);
            expect(reading).toMatchObject({ employer: 'Ingénierie Exemple Uri SA', year: 2026, netCheck: 'ok' });
        }
    });

    it('lit les francs entiers séparés par une espace ou seuls sur la ligne suivante', () => {
        const reading = readSalaryCertificateText([
            'Lohnausweis, Jahr 2026',
            '8. Bruttolohn total 88 400',
            '9. Beiträge AHV/IV/EO/ALV/NBUV',
            '6 985',
            '10.1 Ordentliche Beiträge',
            "6'015",
            '11. Nettolohn 75 400'
        ]);
        expect(reading?.boxes).toEqual({ '8': 88400, '9': 6985, '10.1': 6015, '11': 75400 });
        expect(reading?.netCheck).toBe('ok');
    });

    it('ne prend pas pour un montant un nombre du libellé, une année, une date ou un taux', () => {
        const reading = readSalaryCertificateText([
            'Certificat de salaire, année 2026',
            '1. Salaire, sauf chiffres 2 à 7',
            '2.1 Pension, logement (chiffre 7)',
            '3. Prestations non périodiques, voir 10.1',
            '7. Autres prestations 2026',
            "8. Salaire brut total 88'400",
            "9. Cotisations AVS 5.30 % 6'985",
            '10.1 Cotisations ordinaires 2050',
            '10.2 Rachats au 31.12.2026',
            "11. Salaire net 79'365",
            '12. Impôt à la source 0',
            '14. Autres 102'
        ]);
        expect(reading?.boxes).toEqual({
            '1': 0,
            '2.1': 0,
            '3': 0,
            '7': 0,
            '8': 88400,
            '9': 6985,
            '10.1': 2050,
            '10.2': 0,
            '11': 79365,
            '12': 0,
            '14': 102
        });
        expect(reading?.netCheck).toBe('ok');
    });

    it('laisse absente une case illisible et ne valide jamais un brut ou un net à zéro', () => {
        const scan = readSalaryCertificateText(
            ['Lohnausweis, Jahr 2026', '8. Bruttolohn 8840000', "9. AHV 6'98500", '10.1 BVG 6 015 00', "11. Nettolohn 75'400.00"],
            true
        );
        expect(scan?.boxes).toEqual({ '11': 75400 });
        expect(scan?.netCheck).toBe('missing');

        const empty = readSalaryCertificateText(['Lohnausweis, Jahr 2026', '8. Bruttolohn', '9. AHV', '11. Nettolohn 0.00']);
        expect(empty?.boxes).toEqual({ '8': 0, '9': 0, '11': 0 });
        expect(empty?.netCheck).toBe('missing');
    });

    it('propose le net et les rachats LPP ; « vérifié » seulement si le net recoupe sur un PDF natif', () => {
        const reading = readSalaryCertificateText([
            'Certificat de salaire 2026',
            '8. Salaire brut 100’000.00',
            '9. Cotisations 6’400.00',
            '10.1 LPP 5’000.00',
            '10.2 Rachats 3’000.00',
            '11. Salaire net 85’600.00'
        ])!;
        const items = salaryCertificateSuggestions(reading, '1', LINES, (box) => `case ${box}`);
        expect(items.map((i) => [i.code, i.competence, i.amount, i.check])).toEqual([
            ['income.employed', 'both', 85600, 'verified'],
            ['deduction.pillar2BuyIn', 'cantonal', 3000, 'verified'],
            ['deduction.pillar2BuyIn', 'federal', 3000, 'verified']
        ]);
        expect(salaryCertificateSuggestions({ ...reading, fromOcr: true }, '2', LINES, String)[0]).toMatchObject({
            person: '2',
            check: 'toCheck'
        });
    });
});

describe('attestations fiscales (phase 5)', () => {
    it('reconnaît la sorte, le montant et l’année', () => {
        expect(readAttestationText(['Fondation Exemple', 'Attestation de don', 'Année 2026', 'Montant du don CHF 250.00'])).toEqual({
            kind: 'donation',
            issuer: 'Fondation Exemple',
            year: 2026,
            amount: 250,
            fromOcr: false
        });
        expect(readAttestationText(['Banque Exemple', 'Zinsbescheinigung 31.12.2026', 'Bezahlte Zinsen CHF 8’412.50'])).toMatchObject({
            kind: 'debtInterest',
            amount: 8412.5,
            year: 2026
        });
        expect(readAttestationText(['Crèche Les Lutins', 'Frais de garde 2026', 'Total CHF 9’600.00'])).toMatchObject({
            kind: 'childcare',
            amount: 9600
        });
        expect(readAttestationText(['Facture', 'Total CHF 12.00'])).toBeNull();
    });

    it('propose la déduction sur la ligne qui correspond, toujours à vérifier', () => {
        const reading = readAttestationText(['Fondation Exemple', 'Attestation de don', 'Total CHF 250.00'])!;
        expect(attestationSuggestions(reading, '1', LINES, 'Don')).toEqual([
            {
                code: 'deduction.donations',
                label: 'Dons',
                person: '1',
                competence: 'both',
                amount: 250,
                currency: 'CHF',
                originLabel: 'Don',
                check: 'toCheck'
            }
        ]);
        expect(attestationSuggestions({ ...reading, kind: 'childcare' }, '1', LINES, 'Garde')).toEqual([]);
    });
});
