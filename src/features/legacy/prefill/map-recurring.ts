/**
 * Charges récurrentes actives → une charge d'assurance en « assurances » (`insurance`), un leasing en « dettes »
 * (`leasing`), le loyer en « immobilier », les autres en « contrats » (`recurringExpense`). Un virement permanent
 * (vers un autre compte du compte) n'est pas un contrat : il n'est pas proposé. Une charge liée à un contrat (`covered`)
 * reste connue (lien, écarts) mais n'est plus proposée : son contrat l'est (roadmap Contrats, phase 6). Fonctions pures.
 */
import type { RecurringExpense } from '@/features/recurring-payments/types';
import { compact, legacyProposal } from '@/features/legacy/prefill/proposal';
import type { LegacyProposal } from '@/features/legacy/prefill/types';

/** Nom d'un tier par identifiant (organisme, bailleur, fournisseur). */
export type TierNames = ReadonlyMap<string, string>;

/** Charges déjà couvertes par un contrat. */
export type CoveredExpenses = ReadonlySet<string>;

const NONE: CoveredExpenses = new Set();

function isActive(expense: RecurringExpense): boolean {
    return expense.isActive !== false && expense.expenseType !== 'virement';
}

function institutionOf(expense: RecurringExpense, tiers: TierNames): string | null {
    return expense.tierPublicId ? (tiers.get(expense.tierPublicId) ?? null) : null;
}

/** Charges de type assurance (fiche d'assurance : numéro de police, échéance). */
export function mapInsurances(expenses: readonly RecurringExpense[], tiers: TierNames, covered: CoveredExpenses = NONE): LegacyProposal[] {
    return compact(
        expenses
            .filter((expense) => isActive(expense) && expense.expenseType === 'assurance')
            .map((expense) =>
                legacyProposal(
                    'insurance',
                    expense.publicId,
                    'insurance',
                    {
                        name: expense.name,
                        institution: institutionOf(expense, tiers),
                        reference: expense.insurance?.policyNumber ?? null,
                        amount: expense.plannedAmount,
                        currency: expense.currency,
                        details: { renewalDate: expense.insurance?.renewalDate ?? null }
                    },
                    !covered.has(expense.publicId)
                )
            )
    );
}

/** Charges de type leasing. */
export function mapLeasings(expenses: readonly RecurringExpense[], tiers: TierNames, covered: CoveredExpenses = NONE): LegacyProposal[] {
    return compact(
        expenses
            .filter((expense) => isActive(expense) && expense.expenseType === 'leasing')
            .map((expense) =>
                legacyProposal(
                    'leasing',
                    expense.publicId,
                    'debts',
                    {
                        name: expense.name,
                        institution: institutionOf(expense, tiers),
                        amount: expense.plannedAmount,
                        currency: expense.currency,
                        details: { endDate: expense.endDate }
                    },
                    !covered.has(expense.publicId)
                )
            )
    );
}

/** Autres charges actives : contrats et abonnements à résilier ou reprendre ; le loyer avec le logement. */
export function mapRecurringExpenses(
    expenses: readonly RecurringExpense[],
    tiers: TierNames,
    covered: CoveredExpenses = NONE
): LegacyProposal[] {
    return compact(
        expenses
            .filter((expense) => isActive(expense) && expense.expenseType !== 'assurance' && expense.expenseType !== 'leasing')
            .map((expense) =>
                legacyProposal(
                    'recurringExpense',
                    expense.publicId,
                    expense.expenseType === 'loyer' ? 'property' : 'contracts',
                    {
                        name: expense.name,
                        institution: institutionOf(expense, tiers),
                        amount: expense.plannedAmount,
                        currency: expense.currency,
                        details: { endDate: expense.endDate }
                    },
                    !covered.has(expense.publicId)
                )
            )
    );
}
