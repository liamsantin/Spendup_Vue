import { describe, expect, it } from 'vitest';
import { maskLongNumbers, readStatementPages } from '@/features/ocr/readers/account-statement';
import { addMonths, readLoanText } from '@/features/ocr/readers/loan-contract';
import { isinChecksumValid, readSecuritiesText } from '@/features/ocr/readers/securities';
import { readLeaseText } from '@/features/ocr/readers/lease';
import type { PageTokens, Token } from '@/features/ocr/types';

/** Page fabriquée : une ligne par entrée, morceaux `[x, texte]`, de haut en bas. */
function page(rows: [number, string][][], options: { confidence?: number } = {}): PageTokens {
    const tokens: Token[] = [];
    rows.forEach((row, index) => {
        const y = 800 - index * 14;
        for (const [x, text] of row) tokens.push({ text, x, w: text.length * 5, y, h: 10, confidence: options.confidence });
    });
    return { page: 1, tokens };
}

describe('relevé de compte en PDF (phase 6)', () => {
    it('lit les colonnes Débit, Crédit et Solde, ignore le report et rattache la ligne de suite', () => {
        const reading = readStatementPages([
            page([
                [[40, 'Banque Exemple SA']],
                [[40, 'Relevé de compte']],
                [
                    [40, 'Date'],
                    [110, 'Texte'],
                    [330, 'Débit'],
                    [400, 'Crédit'],
                    [470, 'Valeur'],
                    [540, 'Solde']
                ],
                [
                    [40, '30.11.2026'],
                    [110, 'Solde reporté'],
                    [540, "3'200.00"]
                ],
                [
                    [40, '02.12.2026'],
                    [110, 'Achat carte Magasin A'],
                    [330, '64.35'],
                    [470, '02.12.2026'],
                    [540, "3'135.65"]
                ],
                [[110, 'Lausanne']],
                [
                    [40, '05.12.2026'],
                    [110, 'Salaire'],
                    [400, "5'400.00"],
                    [470, '05.12.2026'],
                    [540, "8'535.65"]
                ],
                [
                    [40, '07.12.2026'],
                    [110, 'Loyer'],
                    [330, "1'650.00"],
                    [540, "6'885.65"]
                ],
                [
                    [110, 'Total'],
                    [330, "1'714.35"],
                    [400, "5'400.00"]
                ]
            ])
        ]);
        expect(reading.card).toBe(false);
        expect(reading.rows).toEqual([
            {
                date: '2026-12-02',
                label: 'Achat carte Magasin A Lausanne',
                amount: -64.35,
                balance: 3135.65,
                currency: null,
                doubtful: false
            },
            { date: '2026-12-05', label: 'Salaire', amount: 5400, balance: 8535.65, currency: null, doubtful: false },
            { date: '2026-12-07', label: 'Loyer', amount: -1650, balance: 6885.65, currency: null, doubtful: false }
        ]);
    });

    it('sans en-tête : signe du montant, sinon écart des soldes ; solde incohérent → à vérifier', () => {
        const reading = readStatementPages([
            page([
                [
                    [40, '01.12.2026'],
                    [110, 'Solde initial'],
                    [500, '1000.00']
                ],
                [
                    [40, '02.12.2026'],
                    [110, 'Virement reçu'],
                    [400, '200.00'],
                    [500, '1200.00']
                ],
                [
                    [40, '03.12.2026'],
                    [110, 'Retrait'],
                    [400, '-50.00'],
                    [500, '1150.00']
                ],
                [
                    [40, '04.12.2026'],
                    [110, 'Paiement'],
                    [400, '30.00'],
                    [500, '1100.00']
                ]
            ])
        ]);
        expect(reading.rows.map((row) => [row.amount, row.doubtful])).toEqual([
            [200, false],
            [-50, false],
            [-30, true]
        ]);
    });

    it('ignore un report ou un total seulement si tout le libellé en est un', () => {
        const labels = [
            'Solde au 30 novembre 2026',
            'Saldo per 30.11.26',
            'Übertrag Seite 2',
            'Total du mois',
            'Totalenergies Lausanne',
            'Übertrag auf Konto Sparen',
            'Total Station Service',
            'Summerfest Zürich'
        ];
        const reading = readStatementPages([
            page([
                [
                    [40, 'Date'],
                    [110, 'Texte'],
                    [400, 'Débit'],
                    [500, 'Crédit']
                ],
                ...labels.map((label, index): [number, string][] => [
                    [40, `${String(index + 1).padStart(2, '0')}.12.2026`],
                    [110, label],
                    [400, '80.00']
                ])
            ])
        ]);
        expect(reading.rows.map((row) => [row.label, row.doubtful])).toEqual([
            ['Totalenergies Lausanne', false],
            ['Übertrag auf Konto Sparen', true],
            ['Total Station Service', true],
            ['Summerfest Zürich', false]
        ]);
    });

    it('relevé de carte : montant sans signe = achat, « CR » = crédit ; numéro de carte masqué', () => {
        const reading = readStatementPages([
            page([
                [[40, 'Relevé de carte de crédit 5412 7512 3456 7890']],
                [
                    [40, 'Date'],
                    [110, 'Description'],
                    [400, 'Montant']
                ],
                [
                    [40, '03.11.2026'],
                    [110, 'Librairie'],
                    [400, '32.00']
                ],
                [
                    [40, '10.11.2026'],
                    [110, 'Remboursement'],
                    [400, '12.50'],
                    [430, 'CR']
                ],
                [
                    [40, '12.11.2026'],
                    [110, 'Hôtel carte 4111111111111111'],
                    [400, "1'250.00"]
                ]
            ])
        ]);
        expect(reading.card).toBe(true);
        expect(reading.rows.map((row) => [row.label, row.amount])).toEqual([
            ['Librairie', -32],
            ['Remboursement', 12.5],
            ['Hôtel carte **** 1111', -1250]
        ]);
        expect(JSON.stringify(reading)).not.toContain('4111111111111111');
    });

    it('montant coupé à l’espace des milliers, OCR peu sûr → à vérifier', () => {
        const reading = readStatementPages([
            page(
                [
                    [
                        [40, 'Date'],
                        [110, 'Libellé'],
                        [330, 'Débit'],
                        [400, 'Crédit']
                    ],
                    [
                        [40, '02.12.2026'],
                        [110, 'Garage'],
                        [325, '1'],
                        [332, '234.50']
                    ]
                ],
                { confidence: 60 }
            )
        ]);
        expect(reading.source).toBe('ocr');
        expect(reading.rows).toEqual([
            { date: '2026-12-02', label: 'Garage', amount: -1234.5, balance: null, currency: null, doubtful: true }
        ]);
    });

    it('masque les longs numéros, garde les montants et les dates', () => {
        expect(maskLongNumbers('Carte 5412-7512-3456-7890 du 01.12.2026, 12.50')).toBe('Carte **** 7890 du 01.12.2026, 12.50');
    });
});

describe('contrats de prêt et hypothèques (phase 6)', () => {
    it('hypothèque à deux tranches : montant total, taux moyen pondéré, dernière échéance', () => {
        const reading = readLoanText([
            'Banque Exemple',
            'Contrat hypothécaire',
            'Montant de l’hypothèque CHF 600’000.00',
            'Tranche 1 hypothèque fixe 10 ans CHF 400’000.00 1,50 % échéance 30.06.2036',
            'Tranche 2 SARON CHF 200’000.00 1,20 % échéance 30.06.2029',
            'Date de versement 01.07.2026',
            'Amortissement indirect CHF 6’000.00 par an'
        ]);
        expect(reading).toMatchObject({
            kind: 'mortgage',
            lender: 'Banque Exemple',
            interestRate: 1.4,
            startDate: '2026-07-01',
            endDate: '2036-06-30',
            yearlyAmortization: 6000
        });
        expect(reading!.tranches).toEqual([
            { amount: 400000, rate: 1.5, type: 'fixed', endDate: '2036-06-30' },
            { amount: 200000, rate: 1.2, type: 'saron', endDate: '2029-06-30' }
        ]);
    });

    it('crédit privé : durée en mois → échéance, mensualité', () => {
        const reading = readLoanText([
            'Crédit Exemple SA',
            'Contrat de crédit privé',
            'Montant du crédit CHF 20’000.00',
            'Taux annuel effectif 6,9 %',
            'Durée 48 mois',
            'Début du contrat 15.01.2027',
            'Mensualité CHF 476.80'
        ]);
        expect(reading).toEqual({
            kind: 'loan',
            lender: 'Crédit Exemple SA',
            amount: 20000,
            interestRate: 6.9,
            startDate: '2027-01-15',
            endDate: '2031-01-14',
            durationMonths: 48,
            monthlyPayment: 476.8,
            yearlyAmortization: null,
            tranches: []
        });
    });

    it('Darlehensvertrag en allemand ; document sans rapport → null', () => {
        expect(readLoanText(['Darlehensvertrag', 'Darlehensbetrag CHF 15 000.00', 'Zinssatz 2.5 %'])).toMatchObject({
            kind: 'loan',
            amount: 15000,
            interestRate: 2.5
        });
        expect(readLoanText(['Facture', 'Total CHF 12.00'])).toBeNull();
    });

    it('ajoute des mois en gardant la fin de mois', () => {
        expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
        expect(addMonths('2027-01-15', 48)).toBe('2031-01-15');
    });
});

describe('documents de placement (phase 6)', () => {
    it('ISIN : chiffre de contrôle', () => {
        expect(isinChecksumValid('CH0038863350')).toBe(true);
        expect(isinChecksumValid('US0378331005')).toBe(true);
        expect(isinChecksumValid('CH0038863351')).toBe(false);
    });

    it('avis d’exécution : achat, quantité, cours, frais additionnés, net, date', () => {
        expect(
            readSecuritiesText([
                'Banque Exemple',
                'Avis d’exécution — Achat',
                'Titre : Exemple SA nom. ISIN CH0038863350',
                'Quantité 25',
                'Cours d’exécution CHF 95.20',
                'Valeur brute CHF 2’380.00',
                'Courtage CHF 25.00',
                'Droit de timbre fédéral CHF 1.80',
                'Montant net à débiter CHF 2’406.80',
                'Date d’exécution 04.12.2026'
            ])
        ).toEqual({
            kind: 'execution',
            side: 'buy',
            isin: 'CH0038863350',
            name: 'Exemple SA nom.',
            quantity: 25,
            price: 95.2,
            fees: 26.8,
            total: 2406.8,
            date: '2026-12-04',
            currency: 'CHF'
        });
    });

    it('Börsenabrechnung Verkauf', () => {
        expect(
            readSecuritiesText([
                'Börsenabrechnung Verkauf',
                'Beispiel Inc. US0378331005',
                'Anzahl 10',
                'Kurs USD 190.5',
                'Nettobetrag USD 1’895.00'
            ])
        ).toMatchObject({
            kind: 'execution',
            side: 'sell',
            isin: 'US0378331005',
            quantity: 10,
            price: 190.5,
            total: 1895,
            currency: 'USD'
        });
    });

    it('relevé de portefeuille : une position par ISIN, date du relevé', () => {
        expect(
            readSecuritiesText([
                'Relevé de portefeuille au 31.12.2026',
                'Quantité Désignation ISIN Cours Valeur',
                '100 Exemple SA nom. CH0038863350 CHF 95.20 9’520.00',
                '12.5 Fonds Monde US0378331005 USD 190.50 2’381.25'
            ])
        ).toEqual({
            kind: 'portfolio',
            date: '2026-12-31',
            positions: [
                { isin: 'CH0038863350', name: 'Exemple SA nom.', quantity: 100, price: 95.2, value: 9520, currency: 'CHF' },
                { isin: 'US0378331005', name: 'Fonds Monde', quantity: 12.5, price: 190.5, value: 2381.25, currency: 'USD' }
            ]
        });
    });

    it('sans ISIN ni mot clé → null', () => {
        expect(readSecuritiesText(['Facture', 'Total CHF 12.00'])).toBeNull();
    });
});

describe('baux et avis de hausse (phase 6)', () => {
    it('bail : gérance, loyer net + charges, début, délai de résiliation', () => {
        expect(
            readLeaseText([
                'Contrat de bail à loyer pour locaux d’habitation',
                'Bailleur : Gérance Exemple SA',
                'Début du bail 01.04.2027',
                'Loyer net mensuel CHF 1’500.00',
                'Acompte de charges CHF 180.00',
                'Délai de résiliation : 3 mois'
            ])
        ).toEqual({
            kind: 'lease',
            landlord: 'Gérance Exemple SA',
            rent: 1680,
            netRent: 1500,
            charges: 180,
            startDate: '2027-04-01',
            noticeMonths: 3,
            newRent: null,
            effectiveFrom: null
        });
    });

    it('avis de hausse (formule officielle) : colonnes actuel / nouveau, date d’effet', () => {
        expect(
            readLeaseText([
                'Régie Exemple',
                'Avis de majoration de loyer — formule officielle',
                'Loyer net CHF 1’500.00 CHF 1’550.00',
                'Acompte de charges CHF 180.00 CHF 190.00',
                'Loyer mensuel total CHF 1’680.00 CHF 1’740.00',
                'La hausse prend effet dès le 01.04.2027'
            ])
        ).toMatchObject({ kind: 'increase', rent: 1680, netRent: 1500, charges: 180, newRent: 1740, effectiveFrom: '2027-04-01' });
    });

    it('Mietzinserhöhung en allemand ; document sans rapport → null', () => {
        expect(
            readLeaseText(['Mietzinserhöhung', 'Bisheriger Mietzins CHF 1’200.00', 'Neuer Mietzins CHF 1’260.00', 'gültig ab 01.10.2027'])
        ).toMatchObject({ kind: 'increase', rent: 1200, newRent: 1260, effectiveFrom: '2027-10-01' });
        expect(readLeaseText(['Facture', 'Total CHF 12.00'])).toBeNull();
    });
});

describe('relevé : dates sans année (lot 4, phase 6)', () => {
    it('complète « JJ.MM. » par l’année de la fin de période, décembre d’un relevé de janvier compris', () => {
        const reading = readStatementPages([
            page([
                [[40, 'Relevé du 15.12.2026 au 14.01.2027']],
                [
                    [40, 'Date'],
                    [110, 'Texte'],
                    [330, 'Débit'],
                    [400, 'Crédit'],
                    [470, 'Valeur']
                ],
                [
                    [40, '28.12.'],
                    [110, 'Achat Migros'],
                    [330, '45.10'],
                    [470, '29.12.']
                ],
                [
                    [40, '05.01.'],
                    [110, 'Salaire'],
                    [400, "5'000.00"],
                    [470, '05.01.']
                ]
            ])
        ]);
        expect(reading.rows.map((r) => [r.date, r.amount, r.doubtful])).toEqual([
            ['2026-12-28', -45.1, false],
            ['2027-01-05', 5000, false]
        ]);
    });

    it('sans date complète dans le document : année en cours, ligne « à vérifier »', () => {
        const reading = readStatementPages([
            page([
                [
                    [40, '03.02.'],
                    [110, 'Achat'],
                    [330, '-12.00']
                ]
            ])
        ]);
        expect(reading.rows).toHaveLength(1);
        expect(reading.rows[0]!.date.slice(5)).toBe('02-03');
        expect(reading.rows[0]!.doubtful).toBe(true);
    });
});

describe('relevé multi-devises (lot 4, phase 6)', () => {
    it('garde la devise de chaque ligne : préfixe du montant ou colonne Devise', () => {
        const reading = readStatementPages([
            page([
                [
                    [40, '02.12.2026'],
                    [110, 'Hôtel Milan'],
                    [330, 'EUR 120.00-']
                ],
                [
                    [40, '03.12.2026'],
                    [110, 'Librairie'],
                    [300, 'USD'],
                    [330, '15.00-']
                ],
                [
                    [40, '04.12.2026'],
                    [110, 'Migros'],
                    [330, '30.00-']
                ]
            ])
        ]);
        expect(reading.rows.map((r) => [r.label, r.amount, r.currency])).toEqual([
            ['Hôtel Milan', -120, 'EUR'],
            ['Librairie', -15, 'USD'],
            ['Migros', -30, null]
        ]);
    });
});
