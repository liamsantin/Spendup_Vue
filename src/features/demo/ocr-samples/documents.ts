/**
 * Documents d'exemple de la démo pour les lecteurs de la phase 6 du lot 4 (principe 8 : « le mode démo lit aussi »).
 * Fabriqués dans l'onglet en PDF texte, datés depuis aujourd'hui, et accordés au foyer de démo : le relevé reprend les
 * opérations du CSV d'exemple, le titre acheté est un instrument connu (ISIN), la régie et la banque sont des tiers
 * existants, la hausse porte sur le loyer de démo. Aucune requête : le PDF est lu sur l'appareil comme un vrai.
 */
import { DEMO_SAMPLE_OPENING_BALANCE, demoSampleStatementRows, dmy } from '@/features/demo/imports/sample';
import { samplePageTokens, textPdfFile, type SampleLine, type SamplePage } from '@/features/demo/ocr-samples/pdf-writer';
import type { PageTokens } from '@/features/ocr/types';

export type DemoOcrSampleKind = 'statement' | 'loan' | 'execution' | 'lease' | 'rentIncrease';

/** Montant suisse : apostrophe des milliers, point décimal. */
function chf(value: number): string {
    const [whole, cents] = Math.abs(value).toFixed(2).split('.');
    return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, "'")}.${cents}`;
}

function day(today: Date, offsetDays: number): Date {
    return new Date(today.getFullYear(), today.getMonth(), today.getDate() + offsetDays);
}

/** Premier jour du mois, `months` mois après celui de `today`. */
function firstOfMonth(today: Date, months: number): Date {
    return new Date(today.getFullYear(), today.getMonth() + months, 1);
}

const title = (text: string): SampleLine => ({ cells: [[0, text]], size: 14, bold: true });
const heading = (text: string): SampleLine => ({ cells: [[0, text]], size: 12, bold: true });
const blank: SampleLine = { cells: [] };
/** Libellé à gauche, valeur dans la colonne de droite. */
const field = (label: string, value: string): SampleLine => ({
    cells: [
        [0, label],
        [260, value]
    ]
});

function statement(today: Date): SamplePage[] {
    const rows = demoSampleStatementRows(today);
    const from = day(rows[0].date, -1);
    const debit = rows.filter((row) => row.amount < 0).reduce((sum, row) => sum - row.amount, 0);
    const credit = rows.filter((row) => row.amount > 0).reduce((sum, row) => sum + row.amount, 0);
    return [
        {
            lines: [
                title('Banque du Léman'),
                heading('Relevé de compte'),
                { cells: [[0, `Compte courant · période du ${dmy(from)} au ${dmy(today)}`]] },
                blank,
                {
                    bold: true,
                    cells: [
                        [0, 'Date'],
                        [70, 'Texte'],
                        [290, 'Débit'],
                        [360, 'Crédit'],
                        [440, 'Solde']
                    ]
                },
                {
                    cells: [
                        [0, dmy(from)],
                        [70, 'Solde reporté'],
                        [440, chf(DEMO_SAMPLE_OPENING_BALANCE)]
                    ]
                },
                ...rows.map(
                    (row): SampleLine => ({
                        cells: [
                            [0, dmy(row.date)],
                            [70, row.label],
                            [row.amount < 0 ? 290 : 360, chf(row.amount)],
                            [440, chf(row.balance)]
                        ]
                    })
                ),
                {
                    bold: true,
                    cells: [
                        [70, 'Total des mouvements'],
                        [290, chf(debit)],
                        [360, chf(credit)]
                    ]
                },
                blank,
                { cells: [[0, 'Document d’exemple de la démo Spend.Up']], size: 8 }
            ]
        }
    ];
}

function loan(today: Date): SamplePage[] {
    return [
        {
            lines: [
                title('UBS'),
                heading('Contrat de crédit privé'),
                blank,
                field('Montant du crédit', `CHF ${chf(25000)}`),
                field('Taux annuel effectif', '5,9 %'),
                field('Durée', '60 mois'),
                field('Début du contrat', dmy(firstOfMonth(today, 1))),
                field('Mensualité', `CHF ${chf(482.15)}`),
                blank,
                { cells: [[0, 'Document d’exemple de la démo Spend.Up']], size: 8 }
            ]
        }
    ];
}

function execution(today: Date): SamplePage[] {
    return [
        {
            lines: [
                title('UBS'),
                heading('Avis d’exécution - Achat'),
                blank,
                { cells: [[0, 'Titre : iShares Core SPI ETF ISIN CH0237935652']] },
                field('Quantité', '10'),
                field('Cours d’exécution', `CHF ${chf(141.5)}`),
                field('Valeur brute', `CHF ${chf(1415)}`),
                field('Courtage', `CHF ${chf(9)}`),
                field('Droit de timbre fédéral', `CHF ${chf(1.06)}`),
                field('Montant net à débiter', `CHF ${chf(1425.06)}`),
                field('Date d’exécution', dmy(day(today, -3))),
                blank,
                { cells: [[0, 'Document d’exemple de la démo Spend.Up']], size: 8 }
            ]
        }
    ];
}

function lease(today: Date): SamplePage[] {
    return [
        {
            lines: [
                title('Régie du Lac'),
                heading('Contrat de bail à loyer pour place de parc'),
                blank,
                field('Bailleur :', 'Régie du Lac'),
                field('Début du bail', dmy(firstOfMonth(today, 1))),
                field('Loyer net mensuel', `CHF ${chf(140)}`),
                field('Acompte de charges', `CHF ${chf(10)}`),
                { cells: [[0, 'Délai de résiliation : 1 mois']] },
                blank,
                { cells: [[0, 'Document d’exemple de la démo Spend.Up']], size: 8 }
            ]
        }
    ];
}

function rentIncrease(today: Date): SamplePage[] {
    const row = (label: string, current: number, next: number): SampleLine => ({
        cells: [
            [0, label],
            [260, `CHF ${chf(current)}`],
            [380, `CHF ${chf(next)}`]
        ]
    });
    return [
        {
            lines: [
                title('Régie du Lac'),
                heading('Avis de majoration de loyer - formule officielle'),
                blank,
                row('Loyer net', 1700, 1740),
                row('Acompte de charges', 150, 155),
                row('Loyer mensuel total', 1850, 1895),
                blank,
                { cells: [[0, `La hausse prend effet dès le ${dmy(firstOfMonth(today, 4))}`]] },
                blank,
                { cells: [[0, 'Document d’exemple de la démo Spend.Up']], size: 8 }
            ]
        }
    ];
}

const BUILDERS: Record<DemoOcrSampleKind, (today: Date) => SamplePage[]> = { statement, loan, execution, lease, rentIncrease };

/** Pages du document d'exemple (format des lecteurs), pour les tests. */
export function demoOcrSamplePages(kind: DemoOcrSampleKind, today: Date = new Date()): PageTokens[] {
    return samplePageTokens(BUILDERS[kind](today));
}

/** Le document d'exemple comme PDF choisi par le visiteur. */
export function demoOcrSampleFile(kind: DemoOcrSampleKind, fileName: string, today: Date = new Date()): File {
    return textPdfFile(BUILDERS[kind](today), fileName);
}
