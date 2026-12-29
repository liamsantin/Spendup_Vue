/**
 * Classeur d'exemple de l'import de données, fabriqué dans l'onglet : un budget tenu à la main. Il cite des éléments
 * déjà présents, d'autres à créer, et un montant illisible à corriger pendant la revue.
 */
import { buildWorkbook, WORKBOOK_MIME, type ColumnKind, type WorkbookSheetContent } from '@/features/data-imports/writing/workbook';
import { localYmd } from '@/features/demo/db';

function sheet(name: string, columns: readonly (readonly [header: string, kind: ColumnKind])[], rows: string[][]): WorkbookSheetContent {
    return { name, columns: columns.map(([header, kind]) => ({ header, kind, width: 22 })), rows };
}

export function demoDataSampleFile(fileName: string, today: Date = new Date()): File {
    const ago = (days: number) => localYmd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - days));
    const monthStart = localYmd(new Date(today.getFullYear(), today.getMonth(), 1));
    const bytes = buildWorkbook([
        sheet(
            'Comptes',
            [
                ['Nom', 'text'],
                ['Type', 'text'],
                ['Banque', 'text'],
                ['Solde', 'number']
            ],
            [
                ['Compte courant', 'Courant', 'UBS', ''],
                ['Épargne vacances', 'Épargne', 'PostFinance', '2500']
            ]
        ),
        sheet(
            'Charges fixes',
            [
                ['Nom', 'text'],
                ['Montant', 'number'],
                ['Fréquence', 'text'],
                ['Compte', 'text'],
                ['Catégorie', 'text'],
                ['Début', 'date']
            ],
            [
                ['Internet', '49.95', 'Mensuelle', 'Compte courant', 'Abonnements', monthStart],
                ['Assurance ménage', '28.5', 'Mensuelle', 'Compte courant', 'Logement', monthStart],
                ['Fitness', '69', 'Mensuelle', 'Compte courant', 'Loisirs', monthStart]
            ]
        ),
        sheet(
            'Budgets',
            [
                ['Catégorie', 'text'],
                ['Montant', 'number'],
                ['Période', 'text']
            ],
            [
                ['Restaurants', '250', 'Mensuel'],
                ['Loisirs', '120', 'Mensuel']
            ]
        ),
        sheet(
            'Opérations',
            [
                ['Date', 'date'],
                ['Libellé', 'text'],
                ['Montant', 'text'],
                ['Compte', 'text'],
                ['Catégorie', 'text']
            ],
            [
                [ago(21), 'Cinéma Capitole', '-38.00', 'Compte courant', 'Loisirs'],
                [ago(17), 'Marché de la Riponne', '-26.40', 'Espèces', 'Marché'],
                [ago(12), 'Pizzeria du Lac', '-54.00', 'Compte courant', 'Restaurants'],
                [ago(9), 'Anniversaire de Léa', 'environ 40', 'Compte courant', 'Cadeaux'],
                [ago(6), 'Vente d’un vélo', '180.00', 'Compte courant', ''],
                [ago(3), 'Boulangerie du Bourg', '-9.80', 'Espèces', 'Boulangerie']
            ]
        )
    ]);
    return new File([bytes], fileName, { type: WORKBOOK_MIME });
}
