/**
 * Transactions d'un import de données. Elles n'ont pas de définition comme les autres types : la lecture les prépare,
 * puis l'import de relevés les crée, un par compte, avec ses doublons, ses règles et son annulation.
 */
import { CURRENCIES } from '@/features/data-imports/definitions/choices';
import { access } from '@/features/data-imports/definitions/definition';
import type { DataField } from '@/features/data-imports/types';

export interface TransactionForm {
    date: string;
    label: string;
    amount: string;
    debit: string;
    credit: string;
    accountPublicId: string;
    categoryPublicId: string;
    tierPublicId: string;
    paymentMethodPublicId: string;
    valueDate: string;
    currency: string;
}

const transaction = access<TransactionForm>();

export const TRANSACTION_FIELDS: readonly DataField<TransactionForm>[] = [
    {
        key: 'date',
        labels: ['Date', 'Date', 'Datum', 'Data'],
        also: [
            'date d opération',
            'date de transaction',
            'transaction date',
            'operation date',
            'booking date',
            'buchungsdatum',
            'data operazione',
            'data di registrazione'
        ],
        kind: 'date',
        required: true,
        example: '2026-01-15',
        ...transaction.text('date')
    },
    {
        key: 'label',
        labels: ['Libellé', 'Label', 'Bezeichnung', 'Descrizione'],
        also: [
            'description',
            'texte',
            'détails',
            'memo',
            'mémo',
            'note',
            'notes',
            'details',
            'text',
            'buchungstext',
            'verwendungszweck',
            'beschreibung',
            'causale',
            'testo'
        ],
        kind: 'text',
        required: true,
        example: ['Courses de la semaine', 'Weekly groceries', 'Wocheneinkauf', 'Spesa settimanale'],
        ...transaction.text('label')
    },
    {
        key: 'amount',
        labels: ['Montant', 'Amount', 'Betrag', 'Importo'],
        also: ['somme', 'value', 'valeur', 'summe', 'wert', 'somma'],
        kind: 'amount',
        required: true,
        example: '-84.35',
        ...transaction.text('amount')
    },
    {
        key: 'debit',
        labels: ['Débit', 'Debit', 'Belastung', 'Addebito'],
        also: ['dépense', 'dépenses', 'sortie', 'outflow', 'expense', 'withdrawal', 'ausgabe', 'lastschrift', 'uscita', 'uscite'],
        kind: 'amount',
        ...transaction.text('debit')
    },
    {
        key: 'credit',
        labels: ['Crédit', 'Credit', 'Gutschrift', 'Accredito'],
        also: ['revenu', 'revenus', 'entrée', 'inflow', 'income', 'deposit', 'einnahme', 'entrata', 'entrate'],
        kind: 'amount',
        ...transaction.text('credit')
    },
    {
        key: 'accountPublicId',
        labels: ['Compte', 'Account', 'Konto', 'Conto'],
        also: ['nom du compte', 'account name', 'kontoname', 'nome del conto'],
        kind: 'link',
        link: 'account',
        required: true,
        example: ['Compte privé', 'Private account', 'Privatkonto', 'Conto privato'],
        ...transaction.text('accountPublicId')
    },
    {
        key: 'categoryPublicId',
        labels: ['Catégorie', 'Category', 'Kategorie', 'Categoria'],
        also: ['category group category', 'sous-catégorie', 'subcategory'],
        kind: 'link',
        link: 'category',
        example: ['Alimentation > Courses', 'Food > Groceries', 'Essen > Lebensmittel', 'Cibo > Spesa'],
        ...transaction.text('categoryPublicId')
    },
    {
        key: 'tierPublicId',
        labels: ['Tiers', 'Counterparty', 'Kontakt', 'Controparte'],
        also: ['tier', 'bénéficiaire', 'payee', 'merchant', 'commerçant', 'contrepartie', 'gegenpartei', 'empfänger', 'beneficiario'],
        kind: 'link',
        link: 'tier',
        example: 'Migros',
        ...transaction.text('tierPublicId')
    },
    {
        key: 'paymentMethodPublicId',
        labels: ['Moyen de paiement', 'Payment method', 'Zahlungsmittel', 'Mezzo di pagamento'],
        also: ['mode de paiement', 'zahlungsart'],
        kind: 'link',
        link: 'paymentMethod',
        ...transaction.text('paymentMethodPublicId')
    },
    {
        key: 'valueDate',
        labels: ['Date de valeur', 'Value date', 'Valutadatum', 'Data valuta'],
        also: ['valeur', 'valuta', 'wertstellung'],
        kind: 'date',
        ...transaction.text('valueDate')
    },
    {
        key: 'currency',
        labels: ['Devise', 'Currency', 'Währung', 'Valuta'],
        also: ['monnaie', 'moneta'],
        kind: 'choice',
        choices: CURRENCIES,
        ...transaction.text('currency')
    }
];

/** Colonnes qui peuvent en remplacer une obligatoire. */
export const TRANSACTION_INSTEAD: Readonly<Record<string, readonly string[]>> = {
    amount: ['debit', 'credit'],
    label: ['tierPublicId']
};

export function emptyTransactionForm(): TransactionForm {
    return {
        date: '',
        label: '',
        amount: '',
        debit: '',
        credit: '',
        accountPublicId: '',
        categoryPublicId: '',
        tierPublicId: '',
        paymentMethodPublicId: '',
        valueDate: '',
        currency: ''
    };
}
