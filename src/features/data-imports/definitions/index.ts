import { anyDefinition, type AnyDefinition } from '@/features/data-imports/definitions/definition';
import { categoryDefinition, ruleDefinition, tagDefinition } from '@/features/data-imports/definitions/organisation';
import { accountDefinition, paymentMethodDefinition, tierDefinition } from '@/features/data-imports/definitions/people-and-accounts';
import {
    budgetDefinition,
    goalDefinition,
    recurringExpenseDefinition,
    recurringIncomeDefinition
} from '@/features/data-imports/definitions/planning';
import { TRANSACTION_FIELDS, TRANSACTION_INSTEAD } from '@/features/data-imports/definitions/transactions';
import type { DataField, DataType, ElementType, Labels } from '@/features/data-imports/types';

export const DEFINITIONS: Readonly<Record<ElementType, AnyDefinition>> = {
    category: anyDefinition(categoryDefinition),
    tag: anyDefinition(tagDefinition),
    account: anyDefinition(accountDefinition),
    tier: anyDefinition(tierDefinition),
    paymentMethod: anyDefinition(paymentMethodDefinition),
    rule: anyDefinition(ruleDefinition),
    recurringExpense: anyDefinition(recurringExpenseDefinition),
    recurringIncome: anyDefinition(recurringIncomeDefinition),
    budget: anyDefinition(budgetDefinition),
    goal: anyDefinition(goalDefinition)
};

/** Champ dont on ne fait que lire la description : libellés, format, valeurs acceptées. */
export type AnyField = DataField<unknown>;

export function fieldsOf(type: DataType): readonly AnyField[] {
    return type === 'transaction' ? (TRANSACTION_FIELDS as unknown as readonly AnyField[]) : DEFINITIONS[type].fields;
}

/** Colonnes qui peuvent en remplacer une obligatoire. */
export function insteadOf(type: DataType): Readonly<Record<string, readonly string[]>> {
    return (type === 'transaction' ? TRANSACTION_INSTEAD : DEFINITIONS[type].instead) ?? {};
}

/** Nom d'un type au pluriel : titre d'une feuille, et façon de la reconnaître. */
export const TYPE_NAMES: Readonly<Record<DataType, { labels: Labels; also: readonly string[] }>> = {
    category: {
        labels: ['Catégories', 'Categories', 'Kategorien', 'Categorie'],
        also: ['catégorie', 'category', 'kategorie', 'categoria']
    },
    tag: { labels: ['Tags', 'Tags', 'Tags', 'Tag'], also: ['étiquettes', 'labels', 'etiketten', 'etichette'] },
    account: { labels: ['Comptes', 'Accounts', 'Konten', 'Conti'], also: ['compte', 'account', 'konto', 'conto'] },
    tier: {
        labels: ['Tiers', 'Counterparties', 'Kontakte', 'Controparti'],
        also: ['contacts', 'bénéficiaires', 'payees', 'commerçants', 'merchants', 'gegenparteien', 'empfänger', 'beneficiari', 'contatti']
    },
    paymentMethod: {
        labels: ['Moyens de paiement', 'Payment methods', 'Zahlungsmittel', 'Mezzi di pagamento'],
        also: ['cartes', 'cards', 'karten', 'carte']
    },
    rule: { labels: ['Règles', 'Rules', 'Regeln', 'Regole'], also: ['règles de catégorisation', 'categorization rules'] },
    recurringExpense: {
        labels: ['Charges récurrentes', 'Recurring expenses', 'Wiederkehrende Ausgaben', 'Spese ricorrenti'],
        also: [
            'charges',
            'charges fixes',
            'abonnements',
            'fixed costs',
            'subscriptions',
            'bills',
            'fixkosten',
            'abos',
            'daueraufträge',
            'costi fissi',
            'abbonamenti'
        ]
    },
    recurringIncome: {
        labels: ['Revenus récurrents', 'Recurring income', 'Wiederkehrende Einnahmen', 'Entrate ricorrenti'],
        also: ['revenus', 'income', 'einnahmen', 'entrate', 'salaires']
    },
    budget: { labels: ['Budgets', 'Budgets', 'Budgets', 'Budget'], also: ['budgets mensuels', 'monthly budget'] },
    goal: {
        labels: ['Objectifs d’épargne', 'Savings goals', 'Sparziele', 'Obiettivi di risparmio'],
        also: ['objectifs', 'épargne', 'goals', 'savings', 'ziele', 'sparen', 'obiettivi', 'risparmi']
    },
    transaction: {
        labels: ['Transactions', 'Transactions', 'Transaktionen', 'Transazioni'],
        also: ['mouvements', 'opérations', 'relevé', 'register', 'statement', 'buchungen', 'bewegungen', 'movimenti', 'operazioni']
    }
};
