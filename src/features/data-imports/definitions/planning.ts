/** Récurrences, budgets et objectifs d'épargne. */
import {
    budgetToFormFields,
    buildCreateBudgetPayload,
    buildUpdateBudgetPayload,
    emptyBudgetFormFields,
    type BudgetFormFields
} from '@/features/budgets/payload';
import type { Budget } from '@/features/budgets/types';
import type { Category, CategoryType } from '@/features/categories/types';
import {
    BOOLEANS,
    BUDGET_PERIODS,
    BUDGET_ROLLOVERS,
    CURRENCIES,
    EXPENSE_FREQUENCIES,
    EXPENSE_TYPES,
    INCOME_FREQUENCIES,
    INCOME_TYPES
} from '@/features/data-imports/definitions/choices';
import { access, type TypeDefinition } from '@/features/data-imports/definitions/definition';
import { NOT_SAVED } from '@/features/data-imports/definitions/organisation';
import { matchKey, type World } from '@/features/data-imports/definitions/world';
import type { DataField } from '@/features/data-imports/types';
import {
    buildCreateExpensePayload,
    buildCreateIncomePayload,
    buildUpdateExpensePayload,
    buildUpdateIncomePayload,
    emptyRecurringForm,
    expenseToForm,
    incomeToForm,
    type RecurringTemplateFormFields
} from '@/features/recurring-payments/payload';
import type { RecurringExpense, RecurringIncome } from '@/features/recurring-payments/types';
import {
    buildCreateSavingsGoalPayload,
    buildUpdateSavingsGoalPayload,
    emptySavingsGoalFormFields,
    savingsGoalToFormFields,
    type SavingsGoalFormFields
} from '@/features/savings-goals/payload';
import type { SavingsGoal } from '@/features/savings-goals/types';

// ---- Récurrences ----------------------------------------------------------------------------

const recurring = access<RecurringTemplateFormFields>();

const recurringName: DataField<RecurringTemplateFormFields> = {
    key: 'name',
    labels: ['Nom', 'Name', 'Name', 'Nome'],
    also: ['libellé', 'label', 'description', 'bezeichnung', 'descrizione', 'abonnement', 'subscription', 'poste', 'facture', 'rechnung'],
    kind: 'text',
    required: true,
    example: ['Loyer', 'Rent', 'Miete', 'Affitto'],
    ...recurring.text('name')
};

const recurringAmount: DataField<RecurringTemplateFormFields> = {
    key: 'plannedAmount',
    labels: ['Montant', 'Amount', 'Betrag', 'Importo'],
    also: ['montant prévu', 'planned amount', 'prix', 'coût', 'price', 'cost', 'preis', 'kosten', 'prezzo', 'costo'],
    kind: 'amount',
    unsigned: true,
    required: true,
    example: '1650',
    ...recurring.text('plannedAmount')
};

const recurringAccount: DataField<RecurringTemplateFormFields> = {
    key: 'accountPublicId',
    labels: ['Compte', 'Account', 'Konto', 'Conto'],
    kind: 'link',
    link: 'account',
    required: true,
    example: ['Compte privé', 'Private account', 'Privatkonto', 'Conto privato'],
    ...recurring.text('accountPublicId')
};

const recurringLinks: readonly DataField<RecurringTemplateFormFields>[] = [
    {
        key: 'startDate',
        labels: ['Début', 'Start', 'Beginn', 'Inizio'],
        also: [
            'date de début',
            'première échéance',
            'prochaine échéance',
            'depuis',
            'start date',
            'first due date',
            'next due date',
            'since',
            'startdatum',
            'seit',
            'data di inizio',
            'dal'
        ],
        kind: 'date',
        example: '2026-01-01',
        ...recurring.text('startDate')
    },
    {
        key: 'endDate',
        labels: ['Fin', 'End', 'Ende', 'Fine'],
        also: ['date de fin', 'end date', 'enddatum', 'data di fine'],
        kind: 'date',
        ...recurring.text('endDate')
    },
    {
        key: 'categoryPublicId',
        labels: ['Catégorie', 'Category', 'Kategorie', 'Categoria'],
        kind: 'link',
        link: 'category',
        ...recurring.text('categoryPublicId')
    },
    {
        key: 'tierPublicId',
        labels: ['Tiers', 'Counterparty', 'Kontakt', 'Controparte'],
        also: ['tier', 'bénéficiaire', 'payee', 'payeur', 'payer', 'gegenpartei', 'empfänger', 'beneficiario'],
        kind: 'link',
        link: 'tier',
        ...recurring.text('tierPublicId')
    },
    {
        key: 'paymentMethodPublicId',
        labels: ['Moyen de paiement', 'Payment method', 'Zahlungsmittel', 'Mezzo di pagamento'],
        also: ['mode de paiement', 'zahlungsart'],
        kind: 'link',
        link: 'paymentMethod',
        ...recurring.text('paymentMethodPublicId')
    }
];

const recurringNotes: readonly DataField<RecurringTemplateFormFields>[] = [
    {
        key: 'notes',
        labels: ['Notes', 'Notes', 'Notizen', 'Note'],
        also: ['remarque', 'remarques', 'commentaire', 'comment', 'bemerkung', 'osservazioni'],
        kind: 'text',
        ...recurring.text('notes')
    },
    {
        key: 'isActive',
        labels: ['Active', 'Active', 'Aktiv', 'Attiva'],
        also: ['actif', 'enabled', 'attivo'],
        kind: 'boolean',
        choices: BOOLEANS,
        ...recurring.flag('isActive')
    }
];

function sameTemplate<Item extends RecurringExpense | RecurringIncome>(
    items: readonly Item[],
    form: RecurringTemplateFormFields
): Item | null {
    return (
        items.find(
            (item) => item.isFamily !== true && item.accountPublicId === form.accountPublicId && matchKey(item.name) === matchKey(form.name)
        ) ?? null
    );
}

/** Colonnes communes aux charges et aux revenus, une fois l'élément lu. */
function templateResult(form: RecurringTemplateFormFields, publicId: string) {
    return {
        publicId,
        name: form.name.trim(),
        plannedAmount: Number(form.plannedAmount) || 0,
        startDate: form.startDate,
        endDate: form.endDate || null,
        isActive: form.isActive,
        accountPublicId: form.accountPublicId,
        paymentMethodPublicId: form.paymentMethodPublicId || null,
        categoryPublicId: form.categoryPublicId || null,
        tierPublicId: form.tierPublicId || null,
        notes: form.notes || null
    };
}

const NEW_TEMPLATE = { ...NOT_SAVED, currency: '', nextDueDate: null, upcomingDues: [], files: [], tagPublicIds: [], paymentDay: null };

export const recurringExpenseDefinition: TypeDefinition<RecurringExpense, RecurringTemplateFormFields> = {
    type: 'recurringExpense',
    errors: 'recurrencesPage.form.errors',
    fields: [
        recurringName,
        recurringAmount,
        recurringAccount,
        {
            key: 'expenseType',
            labels: ['Type', 'Type', 'Typ', 'Tipo'],
            kind: 'choice',
            choices: EXPENSE_TYPES,
            ...recurring.text('expenseType')
        },
        {
            key: 'expenseFrequency',
            labels: ['Fréquence', 'Frequency', 'Häufigkeit', 'Frequenza'],
            also: ['cadence', 'périodicité', 'période', 'period', 'interval', 'intervall', 'rhythmus', 'periodicità'],
            kind: 'choice',
            choices: EXPENSE_FREQUENCIES,
            ...recurring.text('expenseFrequency')
        },
        ...recurringLinks,
        {
            key: 'targetAccountPublicId',
            labels: ['Vers le compte', 'To account', 'Auf Konto', 'Verso il conto'],
            also: ['compte crédité', 'target account', 'zielkonto', 'conto di destinazione'],
            kind: 'link',
            strict: true,
            link: 'account',
            ...recurring.text('targetAccountPublicId')
        },
        {
            key: 'tagPublicIds',
            labels: ['Tags', 'Tags', 'Tags', 'Tag'],
            also: ['étiquettes', 'labels', 'etiketten', 'etichette'],
            kind: 'links',
            link: 'tag',
            get: (form) => form.tagPublicIds,
            set: (form, value) => {
                form.tagPublicIds = value as string[];
            }
        },
        ...recurringNotes
    ],
    emptyForm: (world) => ({ ...emptyRecurringForm('expense'), expenseType: 'other', startDate: world.data.today }),
    toForm: expenseToForm,
    complete(form, given) {
        if (!given.has('expenseType') && form.targetAccountPublicId) form.expenseType = 'virement';
    },
    find: (form, _given, world) => sameTemplate(world.data.recurringExpense, form),
    build: (form, item, world) => (item ? buildUpdateExpensePayload : buildCreateExpensePayload)(form, { accounts: world.data.account }),
    result: (form, publicId, item) => ({
        ...(item ?? NEW_TEMPLATE),
        ...templateResult(form, publicId),
        expenseType: form.expenseType,
        frequency: form.expenseFrequency,
        tagPublicIds: form.tagPublicIds
    }),
    title: (form) => form.name,
    hint: (form) => ({ accountPublicId: form.accountPublicId, categoryType: 'depense' })
};

export const recurringIncomeDefinition: TypeDefinition<RecurringIncome, RecurringTemplateFormFields> = {
    type: 'recurringIncome',
    errors: 'recurrencesPage.form.errors',
    fields: [
        { ...recurringName, example: ['Salaire', 'Salary', 'Lohn', 'Stipendio'] },
        { ...recurringAmount, example: '5400' },
        recurringAccount,
        {
            key: 'incomeType',
            labels: ['Type', 'Type', 'Typ', 'Tipo'],
            kind: 'choice',
            choices: INCOME_TYPES,
            ...recurring.text('incomeType')
        },
        {
            key: 'incomeFrequency',
            labels: ['Fréquence', 'Frequency', 'Häufigkeit', 'Frequenza'],
            also: ['cadence', 'périodicité', 'période', 'period', 'interval', 'intervall', 'rhythmus', 'periodicità'],
            kind: 'choice',
            choices: INCOME_FREQUENCIES,
            ...recurring.text('incomeFrequency')
        },
        ...recurringLinks,
        {
            key: 'paymentDay',
            labels: ['Jour de versement', 'Payment day', 'Zahltag', 'Giorno di versamento'],
            also: ['jour', 'jour de paie', 'day', 'payday', 'tag', 'giorno'],
            kind: 'number',
            example: '25',
            ...recurring.text('paymentDay')
        },
        ...recurringNotes
    ],
    emptyForm: (world) => ({ ...emptyRecurringForm('income'), incomeType: 'other', startDate: world.data.today }),
    toForm: incomeToForm,
    find: (form, _given, world) => sameTemplate(world.data.recurringIncome, form),
    build: (form, item, world) => (item ? buildUpdateIncomePayload : buildCreateIncomePayload)(form, { accounts: world.data.account }),
    result: (form, publicId, item) => ({
        ...(item ?? NEW_TEMPLATE),
        ...templateResult(form, publicId),
        incomeType: form.incomeType,
        frequency: form.incomeFrequency,
        paymentDay: form.paymentDay ? Number(form.paymentDay) : null
    }),
    title: (form) => form.name,
    hint: (form) => ({ accountPublicId: form.accountPublicId, categoryType: 'revenu' })
};

// ---- Budgets --------------------------------------------------------------------------------

const budget = access<BudgetFormFields>();

function categoryTypes(world: World): Map<string, CategoryType> {
    const types = new Map<string, CategoryType>();
    const read = (item: Category) => {
        types.set(item.publicId, item.type);
        item.children.forEach(read);
    };
    world.data.category.forEach(read);
    return types;
}

export const budgetDefinition: TypeDefinition<Budget, BudgetFormFields> = {
    type: 'budget',
    errors: 'budgetsPage.form.errors',
    fields: [
        {
            key: 'name',
            labels: ['Nom', 'Name', 'Name', 'Nome'],
            also: ['budget', 'libellé', 'label', 'bezeichnung', 'descrizione'],
            kind: 'text',
            required: true,
            example: ['Courses', 'Groceries', 'Lebensmittel', 'Spesa alimentare'],
            ...budget.text('name')
        },
        {
            key: 'limitAmount',
            labels: ['Limite', 'Limit', 'Limite', 'Limite'],
            also: [
                'montant',
                'plafond',
                'montant budgété',
                'amount',
                'budgeted',
                'betrag',
                'budgetbetrag',
                'importo',
                'massimale',
                'budget'
            ],
            kind: 'amount',
            unsigned: true,
            required: true,
            example: '600',
            ...budget.text('limitAmount')
        },
        {
            key: 'periode',
            labels: ['Période', 'Period', 'Zeitraum', 'Periodo'],
            also: ['fréquence', 'frequency', 'cadence', 'periode', 'häufigkeit', 'frequenza'],
            kind: 'choice',
            choices: BUDGET_PERIODS,
            ...budget.text('periode')
        },
        {
            key: 'categoryPublicId',
            labels: ['Catégorie', 'Category', 'Kategorie', 'Categoria'],
            kind: 'link',
            strict: true,
            link: 'category',
            example: ['Alimentation', 'Food', 'Essen', 'Cibo'],
            ...budget.text('categoryPublicId')
        },
        {
            key: 'startDate',
            labels: ['Début', 'Start', 'Beginn', 'Inizio'],
            also: ['date de début', 'start date', 'startdatum', 'data di inizio'],
            kind: 'date',
            example: '2026-01-01',
            ...budget.text('startDate')
        },
        {
            key: 'endDate',
            labels: ['Fin', 'End', 'Ende', 'Fine'],
            also: ['date de fin', 'end date', 'enddatum', 'data di fine'],
            kind: 'date',
            ...budget.text('endDate')
        },
        {
            key: 'currency',
            labels: ['Devise', 'Currency', 'Währung', 'Valuta'],
            also: ['monnaie', 'moneta'],
            kind: 'choice',
            choices: CURRENCIES,
            fixed: true,
            ...budget.text('currency')
        },
        {
            key: 'rollover',
            labels: ['Report', 'Rollover', 'Übertrag', 'Riporto'],
            also: ['report du reste', 'carry over'],
            kind: 'choice',
            choices: BUDGET_ROLLOVERS,
            ...budget.text('rollover')
        },
        {
            key: 'isActive',
            labels: ['Actif', 'Active', 'Aktiv', 'Attivo'],
            also: ['active', 'enabled'],
            kind: 'boolean',
            choices: BOOLEANS,
            ...budget.flag('isActive')
        }
    ],
    emptyForm: (world) =>
        emptyBudgetFormFields({ periode: 'mensuel', currency: world.data.currency, startDate: `${world.data.today.slice(0, 8)}01` }),
    toForm: budgetToFormFields,
    instead: { name: ['categoryPublicId'] },
    complete(form, given, world) {
        if (!form.name.trim() && form.categoryPublicId) form.name = world.categoryById(form.categoryPublicId)?.name ?? '';
        if (form.periode === 'annuel' && !given.has('startDate')) form.startDate = `${world.data.today.slice(0, 4)}-01-01`;
    },
    find(form, given, world) {
        const same = world.data.budget
            .filter(
                (item) =>
                    item.isFamily !== true &&
                    matchKey(item.name) === matchKey(form.name) &&
                    (!given.has('periode') || item.periode === form.periode)
            )
            // De plusieurs budgets de même nom, le fichier désigne celui en cours, puis le plus récent.
            .sort((a, b) => Number(b.isActive) - Number(a.isActive) || b.startDate.localeCompare(a.startDate));
        return same[0] ?? null;
    },
    build(form, item, world) {
        const context = { categoryTypes: categoryTypes(world), knownBudgets: world.data.budget };
        return item
            ? buildUpdateBudgetPayload(form, { ...context, lockedCurrency: item.currency, excludePublicId: item.publicId })
            : buildCreateBudgetPayload(form, context);
    },
    result: (form, publicId, item, world) => ({
        ...(item ?? {
            ...NOT_SAVED,
            periodStart: '',
            periodEnd: '',
            spentAmount: 0,
            remainingAmount: 0,
            percentUsed: 0,
            isCurrent: false
        }),
        publicId,
        name: form.name.trim(),
        limitAmount: Number(form.limitAmount) || 0,
        currency: form.currency || world.data.currency,
        periode: form.periode,
        startDate: form.startDate,
        endDate: form.endDate || null,
        isActive: form.isActive,
        categoryPublicId: form.categoryPublicId || null,
        rollover: form.rollover
    }),
    title: (form) => form.name,
    hint: () => ({ categoryType: 'depense' })
};

// ---- Objectifs d'épargne --------------------------------------------------------------------

const goal = access<SavingsGoalFormFields>();

export const goalDefinition: TypeDefinition<SavingsGoal, SavingsGoalFormFields> = {
    type: 'goal',
    errors: 'savingsGoalsPage.form.errors',
    fields: [
        {
            key: 'name',
            labels: ['Nom', 'Name', 'Name', 'Nome'],
            also: ['objectif', 'goal', 'savings goal', 'sparziel', 'ziel', 'obiettivo', 'libellé'],
            kind: 'text',
            required: true,
            example: ['Vacances', 'Holidays', 'Ferien', 'Vacanze'],
            ...goal.text('name')
        },
        {
            key: 'targetAmount',
            labels: ['Montant visé', 'Target amount', 'Zielbetrag', 'Importo obiettivo'],
            also: ['cible', 'montant cible', 'montant', 'target', 'amount', 'betrag', 'importo', 'objectif', 'goal', 'ziel', 'obiettivo'],
            kind: 'amount',
            unsigned: true,
            required: true,
            example: '3000',
            ...goal.text('targetAmount')
        },
        {
            key: 'openingAmount',
            labels: ['Déjà de côté', 'Already saved', 'Bereits gespart', 'Già risparmiato'],
            also: [
                'montant de départ',
                'épargné',
                'déjà épargné',
                'opening amount',
                'saved',
                'current amount',
                'startbetrag',
                'gespart',
                'importo iniziale',
                'risparmiato'
            ],
            kind: 'amount',
            example: '500',
            ...goal.text('openingAmount')
        },
        {
            key: 'targetDate',
            labels: ['Date visée', 'Target date', 'Zieldatum', 'Data obiettivo'],
            also: ['échéance', 'date cible', 'date', 'deadline', 'due date', 'datum', 'data', 'scadenza'],
            kind: 'date',
            example: '2027-06-30',
            ...goal.text('targetDate')
        },
        {
            key: 'accountPublicId',
            labels: ['Compte', 'Account', 'Konto', 'Conto'],
            kind: 'link',
            link: 'account',
            ...goal.text('accountPublicId')
        },
        {
            key: 'currency',
            labels: ['Devise', 'Currency', 'Währung', 'Valuta'],
            also: ['monnaie', 'moneta'],
            kind: 'choice',
            choices: CURRENCIES,
            fixed: true,
            ...goal.text('currency')
        },
        {
            key: 'expectedReturnRate',
            labels: ['Rendement annuel (%)', 'Annual return (%)', 'Jahresrendite (%)', 'Rendimento annuo (%)'],
            also: ['rendement', 'taux', 'return', 'rate', 'rendite', 'rendimento'],
            kind: 'number',
            ...goal.text('expectedReturnRate')
        }
    ],
    emptyForm: (world) => emptySavingsGoalFormFields({ currency: world.data.currency }),
    toForm: savingsGoalToFormFields,
    complete(form, given, world) {
        const account = world.data.account.find((item) => item.publicId === form.accountPublicId);
        if (account && !given.has('currency')) form.currency = account.currency;
    },
    find: (form, _given, world) =>
        world.data.goal.find((item) => item.isFamily !== true && matchKey(item.name) === matchKey(form.name)) ?? null,
    build: (form, item) =>
        item ? buildUpdateSavingsGoalPayload(form, { lockedCurrency: item.currency }) : buildCreateSavingsGoalPayload(form),
    result: (form, publicId, item, world) => ({
        ...(item ?? {
            ...NOT_SAVED,
            contributedAmount: 0,
            currentAmount: 0,
            remainingAmount: 0,
            percentReached: 0,
            projectedDate: null,
            status: 'active',
            isOverdue: false,
            contributions: []
        }),
        publicId,
        name: form.name.trim(),
        targetAmount: Number(form.targetAmount) || 0,
        openingAmount: Number(form.openingAmount) || 0,
        expectedReturnRate: form.expectedReturnRate ? Number(form.expectedReturnRate) : null,
        targetDate: form.targetDate || null,
        accountPublicId: form.accountPublicId || null,
        currency: form.currency || world.data.currency
    }),
    title: (form) => form.name
};
