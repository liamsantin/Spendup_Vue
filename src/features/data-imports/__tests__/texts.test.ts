import { describe, expect, it } from 'vitest';
import { fieldsOf } from '@/features/data-imports/definitions';
import type { DataType } from '@/features/data-imports/types';
import { readChoice } from '@/features/data-imports/values';
import de from '@/utils/locales/de.json';
import en from '@/utils/locales/en.json';
import fr from '@/utils/locales/fr.json';
import itMessages from '@/utils/locales/it.json';

const LOCALES = [fr, en, de, itMessages];
const at = (messages: unknown, path: string) =>
    path.split('.').reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], messages);

/** Où l'écran de chaque type garde les textes de ses listes. */
const LISTS: Record<string, string> = {
    'category.type': 'categoriesPage.types',
    'category.spendingKind': 'spendingKinds',
    'category.taxNature': 'taxNatures',
    'rule.taxNature': 'taxNatures',
    'rule.sens': 'rulesPage.sens',
    'account.type': 'comptesPage.types',
    'tier.nature': 'tiersPage.natures',
    'tier.roles': 'tiersPage.roles',
    'paymentMethod.type': 'paymentMethodsPage.types',
    'recurringExpense.expenseType': 'recurrencesPage.expenseTypes',
    'recurringExpense.expenseFrequency': 'recurrencesPage.expenseFrequencies',
    'recurringIncome.incomeType': 'recurrencesPage.incomeTypes',
    'recurringIncome.incomeFrequency': 'recurrencesPage.incomeFrequencies',
    'budget.periode': 'budgetsPage.periodes',
    'budget.rollover': 'budgetsPage.rollovers'
};

/** Une cellule vide dit la même chose. */
const EMPTY = ['nonClasse', 'none'];

describe('textes de l’import de données', () => {
    it.each(Object.entries(LISTS))('%s : l’import comprend chaque choix de l’écran, dans les 4 langues', (key, path) => {
        const [type, name] = key.split('.');
        const choices = fieldsOf(type as DataType).find((field) => field.key === name)?.choices ?? [];
        for (const messages of LOCALES) {
            const labels = Object.entries(at(messages, path) as Record<string, string>).filter(([value]) => !EMPTY.includes(value));
            expect(labels.map(([, label]) => readChoice(choices, label))).toEqual(labels.map(([value]) => value));
        }
    });
});
